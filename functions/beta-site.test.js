/* One beta program (s3.7.014, ADR 0068): both halves against an in-memory Firestore, with the project name switched between them. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {store, admin} = require("./test-support/memory-firestore");

const accounts = {live: new Map(), beta: new Map()};
let where = "live";
const at = name => { where = name; process.env.GCLOUD_PROJECT = name === "live" ? core.LIVE_PROJECT : name === "beta" ? core.BETA_PROJECT : name; };
const missing = () => Object.assign(new Error("none"), {code: "auth/user-not-found"});
const revoked = [];
const mine = () => accounts[where === "live" ? "live" : "beta"];
const authStub = {
  getUser: async uid => { if (!mine().has(uid)) throw missing(); return mine().get(uid); },
  createUser: async row => { mine().set(row.uid, {customClaims: {}, ...row}); return mine().get(row.uid); },
  deleteUser: async uid => { mine().delete(uid); },
  updateUser: async () => ({}),
  revokeRefreshTokens: async uid => { revoked.push(uid); },
  createCustomToken: async (uid, claims) => `token:${uid}:${JSON.stringify(claims)}`
};
admin.auth = () => authStub;
const core = require("./beta-site-core");
const features = require("./feature-services-core");
const fns = require("./beta-site-functions");
const {__betaSiteHelpers: helpers} = fns;

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const secret = () => crypto.randomBytes(32).toString("base64url");
const call = (name, uid, data) => fns[name].run({data, auth: uid ? {uid, token: {}} : undefined, rawRequest: {headers: {}}});
const refused = (promise, message) => assert.rejects(promise, error => { assert.equal(error.message, message); return true; });
const adult = (more = {}) => ({displayName: "Ana", residenceCountry: "US", ageBand: "18+", ageYears: 25, ageBandSetAtMs: Date.now(), email: "ana@example.com", ...more});

function setUp() {
  store.clear(); accounts.live.clear(); accounts.beta.clear(); revoked.length = 0;
  at("live");
  store.set("featureServices/betaSite", {featureKey: "betaSite", IsFeatureEnabled: 1, IsTestFeature: 1});
  store.set("betaTesters/ana", {IsBetaTester: 1, status: "active", features: {mingl: 1}});
  store.set("users/ana", adult());
  accounts.live.set("ana", {uid: "ana", email: "ana@example.com", emailVerified: true, customClaims: {}});
}
async function post(body, method = "POST") {
  const out = {status: 200, headers: {}};
  const res = {set: (k, v) => { out.headers[k] = v; return res; }, status: s => { out.status = s; return res; }, json: b => { out.body = b; return res; }, on() {}, getHeader() {}, setHeader() {}};
  await fns.betaSiteExchange({method, body, headers: {}, get: () => "", on() {}}, res);
  return out;
}
/* The two projects share one store here, so the live rows are kept aside while the beta half runs. */
const sent = [];
global.fetch = async (url, options) => {
  sent.push({url, options});
  const back = where;
  const betaRows = new Map(store);
  store.clear(); for (const [k, v] of liveRows) store.set(k, v);
  at("live");
  const out = await post(JSON.parse(options.body));
  liveRows = new Map(store);
  store.clear(); for (const [k, v] of betaRows) store.set(k, v);
  at(back);
  return {ok: out.status === 200, status: out.status, json: async () => out.body};
};
let liveRows = new Map();
function toBeta() { liveRows = new Map(store); store.clear(); at("beta"); }
async function code(uid = "ana") {
  const verifier = secret();
  const {redirect} = await call("issueBetaSiteCode", uid, {challenge: core.sha256(verifier), state: secret()});
  return {verifier, redirect, code: new URL(redirect).searchParams.get("code")};
}

test("a tester goes from live to beta under the same account id, and only the id and name cross", async () => {
  setUp();
  const one = await code();
  assert.ok(one.redirect.startsWith(`${core.BETA_PAGE}?`));
  const row = [...store].find(([k]) => k.startsWith("betaSiteCodes/"));
  assert.ok(!JSON.stringify([row[0], row[1]]).includes(one.code), "only the hash is stored");
  assert.ok(row[1].expireAt);
  toBeta();
  const out = await call("betaSiteSignIn", "", {code: one.code, verifier: one.verifier});
  assert.equal(out.customToken, 'token:ana:{"floqrBeta":true}');
  assert.deepEqual(accounts.beta.get("ana"), {customClaims: {}, uid: "ana", displayName: "Ana"});
  const copy = store.get("betaTesters/ana");
  assert.equal(features.isActiveBetaTester(copy), true);
  assert.deepEqual(Object.keys(features.betaGrantsFrom(copy)), [...features.BETA_ELIGIBLE_KEYS], "every beta feature on the beta site");
  assert.equal(features.isActiveBetaTester(copy, Date.now() + core.COPY_TTL_MS), false, "runs out within a day");
  assert.ok(core.COPY_TTL_MS <= 86400000);
  assert.equal(JSON.stringify([...store]).includes("example.com"), false, "no email reaches the beta site");
  assert.equal(sent.at(-1).url, core.EXCHANGE_URL);
  assert.equal(liveRows.has(row[0]), false, "a used code is gone");
  await refused(call("betaSiteSignIn", "", {code: one.code, verifier: one.verifier}), "expired");
});

test("the exchange answers with the id and name, and needs the right secret in time", async () => {
  setUp();
  const one = await code();
  assert.deepEqual((await post({code: one.code, verifier: one.verifier})).body, {uid: "ana", name: "Ana"});
  const two = await code();
  assert.deepEqual((await post({code: two.code, verifier: secret()})).body, {error: "expired"});
  assert.deepEqual((await post({code: two.code, verifier: two.verifier})).body, {error: "expired"}, "a wrong try uses the code up");
  const three = await code();
  const key = [...store.keys()].find(k => k.startsWith("betaSiteCodes/"));
  store.get(key).expiresAtMs = Date.now() - 1;
  assert.equal((await post({code: three.code, verifier: three.verifier})).status, 400);
  assert.equal((await post({code: {}, verifier: 1})).status, 400);
  assert.equal((await post(null)).status, 400);
  assert.equal((await post({}, "GET")).status, 405);
});

test("who is refused, and why", async () => {
  const attempt = async (reason, change) => { setUp(); change(); await refused(code(), reason); };
  await attempt("not_tester", () => store.delete("betaTesters/ana"));
  await attempt("not_tester", () => { store.get("betaTesters/ana").status = "revoked"; });
  await attempt("age", () => store.set("users/ana", adult({ageBand: "under18", ageYears: 16})));
  await attempt("age", () => store.set("users/ana", {displayName: "Ana", residenceCountry: "US"}));
  await attempt("country", () => store.set("users/ana", adult({residenceCountry: ""})));
  for (const country of ["DE", "GB", "CH", "NO", "France"]) await attempt("eu", () => store.set("users/ana", adult({residenceCountry: country})));
  await attempt("closed", () => store.set("users/ana", adult({offboarded: true})));
  await attempt("closed", () => { accounts.live.get("ana").disabled = true; });
  await attempt("unavailable", () => { store.get("featureServices/betaSite").IsFeatureEnabled = 0; });
  await attempt("unavailable", () => store.delete("featureServices/betaSite"));
  setUp();
  await assert.rejects(call("issueBetaSiteCode", "", {challenge: secret(), state: secret()}), {code: "unauthenticated"});
  await assert.rejects(call("issueBetaSiteCode", "ana", {challenge: "x", state: secret()}), {code: "invalid-argument"});
});

test("leaving the list between the code and the swap is caught", async () => {
  setUp();
  const one = await code();
  store.get("betaTesters/ana").status = "revoked";
  toBeta();
  await refused(call("betaSiteSignIn", "", {code: one.code, verifier: one.verifier}), "not_tester");
  assert.equal(accounts.beta.size, 0);
  assert.equal(store.size, 0);
});

test("a Master Admin may enter, as an ordinary patron; an admin account on the beta site can't be taken over", async () => {
  setUp();
  store.delete("betaTesters/ana");
  accounts.live.get("ana").customClaims = {masterAdmin: true};
  const one = await code();
  toBeta();
  assert.doesNotMatch((await call("betaSiteSignIn", "", one)).customToken, /admin/i);
  setUp();
  const two = await code();
  toBeta();
  accounts.beta.set("ana", {uid: "ana", customClaims: {masterAdmin: true}});
  await refused(call("betaSiteSignIn", "", two), "closed");
});

test("each half works in its own project only", async () => {
  setUp();
  const one = await code();
  await refused(call("betaSiteSignIn", "", one), "unavailable");
  await refused(helpers.sweep(), "unavailable");
  for (const project of ["beta", "floqr-stage-a759cb", ""]) {
    at(project);
    await refused(code(), "unavailable");
    assert.equal((await post(one)).status, 404);
  }
  assert.deepEqual([core.roleOf("shoutoutdemo-5b402"), core.roleOf("floqr-test-54ec91"), core.roleOf("other")], ["live", "beta", ""]);
});

test("the live service being away gives a clear answer", async () => {
  setUp(); at("beta");
  const keep = global.fetch;
  global.fetch = async () => { throw new Error("offline"); };
  await refused(call("betaSiteSignIn", "", {code: secret(), verifier: secret()}), "unavailable");
  global.fetch = async () => ({ok: true, json: async () => ({uid: "a/b"})});
  await refused(call("betaSiteSignIn", "", {code: secret(), verifier: secret()}), "unavailable");
  global.fetch = keep;
});

test("daily check: ends old sessions once, erases after 30 days, and leaves other rows alone", async () => {
  setUp(); store.clear(); at("beta");
  const now = Date.now();
  const row = days => ({...core.copyRow({mingl: 1}, now - days * 86400000)});
  store.set("betaTesters/fresh", row(0));
  store.set("betaTesters/old", row(2));
  store.set("betaTesters/gone", row(30));
  store.set("betaTesters/local", {IsBetaTester: 1, status: "active", lastSignInAtMs: 1});
  store.set("users/gone", {displayName: "Gone", residenceCountry: "US"});
  const dsar = require("./privacy-dsar-functions").__dsarHelpers;
  const erased = [];
  const real = dsar.eraseAccount;
  let complete = false;
  dsar.eraseAccount = async uid => { erased.push(uid); await helpers.eraseBetaSite(uid); return {complete}; };
  assert.deepEqual(await helpers.sweep(now), {closed: 1, erased: 0, failed: 1});
  assert.ok(store.has("betaTesters/gone"), "tried again tomorrow");
  complete = true;
  assert.deepEqual(await helpers.sweep(now), {closed: 0, erased: 1, failed: 0});
  dsar.eraseAccount = real;
  assert.deepEqual(revoked, ["old"]);
  assert.deepEqual(erased, ["gone", "gone"]);
  assert.deepEqual([...store.keys()].filter(k => k.startsWith("betaTesters/")).sort(), ["betaTesters/fresh", "betaTesters/local", "betaTesters/old"]);
});

test("the shared erasure clears the profile and the sign-in", async () => {
  setUp(); store.clear(); at("beta");
  accounts.beta.set("gone", {uid: "gone"});
  store.set("users/gone", {displayName: "Gone", residenceCountry: "US", ageBand: "18+"});
  await require("./privacy-dsar-functions").__dsarHelpers.eraseAccount("gone");
  assert.equal(store.get("users/gone").displayName, "Deleted user");
  assert.equal(store.get("users/gone").residenceCountry, undefined);
  assert.equal(accounts.beta.has("gone"), false);
});

test("export and erasure keep the live beta row, and drop the copy", async () => {
  setUp();
  await code();
  assert.equal((await helpers.exportBetaSite("ana")).tester.copiedFromLive, false);
  assert.deepEqual(await helpers.eraseBetaSite("ana"), {codes: 1});
  assert.ok(store.has("betaTesters/ana"));
  store.set("betaTesters/ana", core.copyRow({}, Date.now()));
  await helpers.eraseBetaSite("ana");
  assert.equal(store.has("betaTesters/ana"), false);
});

test("the tile: testers and Master Admins only, even if someone sets the feature live", () => {
  const row = features.normalizeFeature("betaSite", {IsFeatureEnabled: 1, IsTestFeature: 0});
  assert.equal(features.canAccessFeature(row, {}), false);
  assert.equal(features.canAccessFeature(row, {isBetaTester: true, betaFeatures: {mingl: 1}}), true);
  assert.equal(features.canAccessFeature(row, {isMasterAdmin: true}), true);
  assert.equal(features.canAccessFeature(features.normalizeFeature("betaSite", null), {isMasterAdmin: true}), false, "off by default");
  assert.ok(!features.BETA_ELIGIBLE_KEYS.includes("betaSite"));
  const sandbox = {console, document: {readyState: "complete", body: {dataset: {}}}, window: null};
  sandbox.window = sandbox;
  vm.runInNewContext(read("floqr-feature-services.js"), sandbox);
  const client = sandbox.FLOQRFeatureServices;
  const rows = {betaSite: client.normalize("betaSite", {IsFeatureEnabled: 1, IsTestFeature: 0})};
  assert.equal(client.linkState("betaSite", {surface: "search", who: {}, rows}).show, false);
  assert.equal(client.linkState("betaSite", {surface: "search", who: {isBetaTester: true, betaFeatures: {mingl: 1}}, rows}).show, true);
  assert.deepEqual(Object.keys(client.betaGrantsFrom({...core.copyRow({mingl: 1}, 0)})), [], "an old copy grants nothing");
});

/* One home page: live icons stay on this site, icons with the Beta label go to the beta site. */
async function homePage({betaSite = 1, tester = true, origin = "https://jadzadco.github.io", testOnly = [], user = {uid: "ana"}} = {}) {
  const tile = (tag, href) => {
    const el = {tagName: tag, dataset: {}, attrs: {href}, classes: new Set(["hidden"]), handlers: []};
    return Object.assign(el, {
      classList: {toggle: (name, on) => (on ? el.classes.add(name) : el.classes.delete(name))},
      setAttribute: (k, v) => { el.attrs[k] = v; },
      getAttribute: k => el.attrs[k] ?? null,
      addEventListener: (type, fn, capture) => { assert.equal(capture, true); el.handlers.push(fn); }
    });
  };
  const tiles = {
    shoutoutBtnCard: tile("A", "./shoutout-search.html?from=search"), intentSearchBtnCard: tile("A", "./botdee.html?from=search"),
    minglBtnCard: tile("BUTTON"), sinemaBtnCard: tile("A", "./sinema.html?from=search")
  };
  const rows = {shoutOut: [1, 0], botDee: [1, 1], mingl: [1, 1], sinema: [0, 1], betaSite: [betaSite, 1]};
  const went = [];
  const db = {collection: () => ({
    get: async () => Object.entries(rows).map(([id, [IsFeatureEnabled, IsTestFeature]]) => ({id, data: () => ({IsFeatureEnabled, IsTestFeature, IsTestOnly: Number(testOnly.includes(id))})})),
    doc: () => ({get: async () => ({exists: tester, data: () => ({IsBetaTester: 1, status: "active", features: {botDee: 1, mingl: 1}})})})
  })};
  const doc = {readyState: "complete", body: {dataset: {}}, getElementById: id => tiles[id] || null};
  const sandbox = {console, document: doc, location: {origin, assign: url => went.push(url)}};
  sandbox.window = sandbox;
  vm.runInNewContext(read("floqr-feature-services.js"), sandbox);
  const client = sandbox.FLOQRFeatureServices;
  await client.load({db, user});
  client.applySearchUi(doc);
  return {tiles, went, client};
}
const beta = page => `${core.BETA_PAGE}?back=${encodeURIComponent(page)}`;

test("home page: a live icon stays on the live site, each beta icon has the label and opens the beta site", async () => {
  const {tiles, went} = await homePage();
  assert.equal(tiles.shoutoutBtnCard.attrs.href, "./shoutout-search.html?from=search");
  assert.equal(tiles.shoutoutBtnCard.dataset.betaLabel, undefined);
  assert.equal(tiles.intentSearchBtnCard.attrs.href, beta("botdee.html"));
  assert.equal(tiles.intentSearchBtnCard.dataset.betaLabel, "Beta");
  const event = {stopped: 0, preventDefault() {}, stopImmediatePropagation() { this.stopped += 1; }};
  tiles.minglBtnCard.handlers[0](event);
  assert.deepEqual([went, event.stopped], [[beta("?start=mingl")], 1], "the live Mingl screen doesn't open as well");
  assert.ok(tiles.sinemaBtnCard.classes.has("hidden"), "off in Master Admin: no icon");
});

test("home page: a feature in the Test stage shows only for Master Admins, says Test and opens the test version", async () => {
  const testOnly = ["botDee"];
  const {tiles: tester} = await homePage({testOnly});
  assert.ok(tester.intentSearchBtnCard.classes.has("hidden"), "a beta tester doesn't see it");
  const user = {uid: "boss", getIdTokenResult: async () => ({claims: {masterAdmin: true}})};
  const {tiles} = await homePage({testOnly, user});
  assert.equal(tiles.intentSearchBtnCard.dataset.betaLabel, "Test");
  assert.equal(tiles.intentSearchBtnCard.attrs.href, `${new URL(core.BETA_PAGE).origin}/botdee.html`);
  assert.equal(tiles.minglBtnCard.dataset.betaLabel, "Beta");
});

test("home page: nothing changes with the switch off, on the beta site itself, or for other patrons", async () => {
  for (const options of [{betaSite: 0}, {origin: new URL(core.BETA_PAGE).origin}]) {
    const {tiles} = await homePage(options);
    assert.equal(tiles.intentSearchBtnCard.attrs.href, "./botdee.html?from=search");
    assert.equal(tiles.intentSearchBtnCard.dataset.betaLabel, "Beta");
    assert.equal(tiles.minglBtnCard.handlers.length, 0);
  }
  const {tiles, client} = await homePage({tester: false});
  assert.ok(tiles.intentSearchBtnCard.classes.has("hidden"));
  assert.ok(!tiles.shoutoutBtnCard.classes.has("hidden"));
  assert.equal(client.betaHref("botDee"), "");
});

test("wiring", () => {
  const page = read("floqr-beta-site.js");
  assert.ok(page.includes(`const BETA = "${new URL(core.BETA_PAGE).origin}"`));
  assert.ok(read("floqr-nav.js").includes(new URL(core.BETA_PAGE).origin));
  assert.match(page, /ASK_AGAIN_MS = 12 \* 60 \* 60 \* 1000/);
  assert.equal(core.COPY_TTL_MS, 12 * 60 * 60 * 1000);
  assert.ok(read("floqr-feature-services.js").includes(`const BETA_SITE = "${new URL(core.BETA_PAGE).origin}"`));
  assert.match(read(".github/workflows/functions-ci.yml"), /firebase-deploy-beta-site/);
  assert.match(read("functions/feature-services-functions.js"), /isBetaSite\(\)/);
  assert.match(read("privacy.html"), /pg\.privacy\.betaSite/);
  assert.ok(!/console\.(log|warn|error)\([^)]*(code|verifier|customToken)/.test(read("functions/beta-site-functions.js")));
});

/** Runs the real Release Control list on a made-up page. */
async function releaseControl(hostname, rows) {
  const els = {};
  const el = id => (els[id] ||= {id, innerHTML: "", textContent: "", classList: {toggle() {}, contains: () => false, add() {}, remove() {}}, setAttribute() {}, dataset: {}, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, querySelector: () => null, querySelectorAll: () => [], value: ""});
  const picked = {};
  const calls = [];
  const document = {
    readyState: "complete", body: {dataset: {}}, addEventListener() {}, getElementById: el, querySelectorAll: () => [],
    querySelector(selector) {
      const [, key] = /data-feature-stage="([^"]+)"/.exec(selector) || [];
      if (key) return el("featureServicesRows").innerHTML.includes(`data-feature-stage="${key}"`) ? {value: picked[key] || new RegExp(`data-feature-stage="${key}"[^]*?value="(\\w+)" selected`).exec(els.featureServicesRows.innerHTML)[1]} : null;
      return selector.includes("data-beta-icons") && el("betaIconsSwitch").innerHTML ? {checked: picked.betaSite ?? / checked/.test(els.betaIconsSwitch.innerHTML)} : null;
    }
  };
  const box = {console, document, URL, URLSearchParams, setTimeout, clearTimeout, CustomEvent: class {}, CSS: {escape: v => v}, location: {hostname, origin: `https://${hostname}`, href: `https://${hostname}/`}, addEventListener() {},
    FLOQRSOS2FA: {isUnlocked: () => true, getSessionId: () => "s"}, FLOQRReasonPrompt: {ask: async ({summary}) => { box.asked = summary; return "a good reason"; }},
    firebase: {
      firestore: () => ({collection: () => ({get: async () => { const docs = Object.entries(rows).map(([id, data]) => ({id, data: () => data})); return {docs, size: docs.length, forEach: fn => docs.forEach(fn)}; }})}),
      app: () => ({functions: () => ({httpsCallable: name => async data => { calls.push([name, data]); return {data: {ok: true}}; }})})
    }};
  box.window = box;
  vm.createContext(box);
  vm.runInContext(read("floqr-feature-services.js"), box);
  vm.runInContext(read("master-feature-services.js"), box);
  await box.FLOQRMasterFeatureServices.mount("featuresReleaseControl");
  await new Promise(resolve => setTimeout(resolve, 20));
  return {els, picked, calls, box, save: async () => { els.featuresReleaseControl.listeners.click({target: {closest: s => (s === "button" ? {id: "featureServicesSaveAllBtn", dataset: {}} : null)}}); await new Promise(resolve => setTimeout(resolve, 30)); }};
}

test("Release Control: one stage per feature, and the beta switch sits above the list on live only", async () => {
  const rows = {mingl: {IsFeatureEnabled: 1, IsTestFeature: 1}, dataAccess: {IsFeatureEnabled: 0, IsTestFeature: 1, IsTestOnly: 1}, betaSite: {IsFeatureEnabled: 0, IsTestFeature: 1}};
  const live = await releaseControl("floqr.app", rows);
  assert.match(live.els.betaIconsSwitch.innerHTML, /Beta icons open the beta version/);
  assert.doesNotMatch(live.els.featureServicesRows.innerHTML, /data-feature-stage="betaSite"|type="checkbox"/);
  Object.assign(live.picked, {mingl: "live", dataAccess: "testOnly", betaSite: true});
  await live.save();
  const sent = Object.fromEntries(live.calls.filter(([name]) => name === "setFeatureServiceFlags").map(([, d]) => [d.featureKey, [d.IsFeatureEnabled, d.IsTestFeature, d.IsTestOnly]]));
  assert.deepEqual(sent, {mingl: [1, 0, 0], dataAccess: [1, 1, 1], betaSite: [1, 1, 0]});
  assert.match(live.box.asked, /Beta → Production/);
  assert.match(live.box.asked, /Off → Test/);

  const onTest = await releaseControl("floqr-test-54ec91-web.web.app", rows);
  assert.equal(onTest.els.betaIconsSwitch.innerHTML, "");
  onTest.picked.mingl = "off";
  await onTest.save();
  assert.deepEqual(onTest.calls.filter(([name]) => name === "setFeatureServiceFlags").map(([, d]) => [d.featureKey, d.IsFeatureEnabled, d.IsTestFeature]), [["mingl", 0, 1]], "Off keeps the stage it had");
});
