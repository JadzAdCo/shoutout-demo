"use strict";
// s3.6.097 (ADR 0063): the server picks the ad, signs the decision, and counts each view and click once.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("./ad-server-core");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const NOW = Date.now();
const DAY = 86400000;
const KEYS = `k2:${"b".repeat(64)},k1:${"a".repeat(64)}`;
const keys = core.parseKeys(KEYS);

/** A running ad as the ads manager saves it. */
const saved = (changes = {}) => ({
  status: "active", paymentStatus: "paid", title: "Tequila night", advertiser: "Bar", sourceUrl: "https://bar.example/night?x=1", image: "https://img.example/a.png",
  slots: ["default", "clubs", "rydr", "mingl"], placementType: "inline", targetMode: "all", targetTags: [], genders: ["any"], minimumAge: null, maximumAge: null,
  startsAtMs: NOW - DAY, endsAtMs: NOW + DAY, publisherEmail: "x@example.com", publishedByUid: "u9", ...changes
});

test("the private copy leaves out the poster and payment, keeps only https links, and never touches the budget", () => {
  const copy = core.campaignRecord({...saved({sourceUrl: "javascript:alert(1)", image: "http://img.example/a.png", slots: ["clubs", "nowhere", "constructor"]}), stripeId: "s"});
  assert.doesNotMatch(JSON.stringify(copy), /x@example|u9|stripe/i);
  assert.deepEqual([copy.destinationUrl, copy.image, copy.slots], ["", "", ["clubs"]]);
  assert.equal(Object.keys(copy).some(key => /budget|pricing/i.test(key)), false);
  assert.deepEqual(["active", "live", "paused", "pending_approval", "rejected", undefined].map(status => core.campaignRecord({status}).status), ["active", "active", "paused", "off", "off", "off"]);
});

/* ---------- the same choices as the browser ---------- */

const ADS = {
  plain: {}, unpaid: {paymentStatus: "unpaid"}, clubsOnly: {slots: ["clubs"]}, gist: {placementType: "minglGist", slots: ["mingl-gist", "mingl"]},
  age21: {minimumAge: 21}, upTo30: {maximumAge: 30}, women: {genders: ["female"]}, tagged: {targetMode: "targeted", targetTags: ["Tequila", "Washington, DC"]},
  liked: {targetTags: ["tequila"]}, group: {requiredTargetGroups: [{label: "Music", fields: ["musicInterests"], tags: ["House", "Techno"]}]},
  future: {startsAtMs: NOW + DAY}, over: {endsAtMs: NOW - 1000}, waiting: {status: "pending_approval"}, venue: {venueOnly: true, clubLocationId: "v1"}
};
const PEOPLE = {
  yes: {age: 25, gender: "Woman", dataSharingConsent: true, beverageChoices: "tequila, rum", city: "Washington", musicInterests: ["House"]},
  older: {birthYear: 1970, gender: "male", dataSharingConsent: "1", favoriteBeverages: "Tequila"},
  usNoAnswer: {ageRange: "18-24", residenceCountry: "US", gender: "non-binary", musicInterests: "techno"},
  usNoTracking: {age: 40, residenceCountry: "US", analyticsConsent: false, beverageChoices: "tequila"},
  abroad: {age: 40, residenceCountry: "FR", beverageChoices: "tequila"},
  saidNo: {age: 40, dataSharingConsent: false, residenceCountry: "US", beverageChoices: "tequila"},
  doNotSell: {age: 40, dataSharingConsent: true, doNotSellOrShare: true, beverageChoices: "tequila"}
};

function browser(gpc = false) {
  const window = {navigator: {globalPrivacyControl: gpc}, localStorage: {getItem: () => null, setItem() {}}};
  const context = {window, console, document: {}, localStorage: window.localStorage, navigator: window.navigator};
  vm.runInNewContext(read("floqr-privacy-prefs.js"), context);
  vm.runInNewContext(read("ad-campaigns.js"), context);
  return window;
}

test("the server picks and scores ads as the browser does, for every kind of ad, person and slot", () => {
  let shown = 0;
  for (const gpc of [false, true]) {
    const window = browser(gpc);
    for (const [who, profile] of Object.entries(PEOPLE)) {
      const personal = core.mayPersonalize(profile, {gpc});
      assert.equal(personal, window.FLOQRPrivacyPrefs.allowsPersonalizedAds(profile), who);
      for (const [name, changes] of Object.entries(ADS)) for (const slot of Object.keys(core.SLOTS)) for (const venueId of ["", "v1"]) {
        const theirs = window.FLOQRAdCampaigns.scoreCampaign({...saved(changes), firestore: true}, profile, slot, {locationId: venueId});
        const ours = core.score(core.campaignRecord(saved(changes)), {slot, venueId, profile, personal, nowMs: NOW});
        assert.equal(ours, theirs, `${name} for ${who} in ${slot} at "${venueId}"${gpc ? " with GPC" : ""}`);
        shown += ours > 0;
      }
    }
  }
  assert.ok(shown > 200, `${shown} compared as shown`);
});

test("no profile is used under 18, with no known age, or for a visitor", () => {
  assert.equal(core.mayPersonalize({age: 17, dataSharingConsent: true}), false);
  assert.equal(core.mayPersonalize({dataSharingConsent: true}), false);
  assert.equal(core.mayPersonalize(null), false);
  const ad = changes => core.score(core.campaignRecord(saved(changes)), {slot: "clubs", profile: null, personal: false, nowMs: NOW});
  assert.ok(ad() > 0);
  assert.ok(ad(ADS.age21) < 0);
  assert.ok(ad(ADS.tagged) < 0);
});

test("choosing shares views among the best ads and leaves out a used-up budget", () => {
  const ads = ["a", "b", "c", "d"].map(id => ({...core.campaignRecord(saved(id === "c" ? {paymentStatus: "unpaid"} : {})), id, budgetPaused: id === "d"}));
  const picks = [0, 0.49, 0.5, 0.999].map(value => core.choose(ads, {slot: "clubs", nowMs: NOW}, () => value).id);
  assert.deepEqual(picks, ["a", "a", "b", "b"]);
  assert.equal(core.choose([], {slot: "clubs"}), null);
});

test("the server serves only a placement it was given, and only while nothing is stopped", () => {
  const given = {serverPlacements: ["search"]};
  assert.equal(core.mayServe(given, "clubs"), true);
  for (const [controls, slot] of [[null, "clubs"], [{}, "clubs"], [given, "rydr"], [given, "toString"], [{...given, stopped: true}, "clubs"], [{...given, stoppedPlacements: ["search"]}, "clubs"]]) {
    assert.equal(core.mayServe(controls, slot), false);
  }
  // The same slots go with the same switch on the page.
  const onPage = Object.fromEntries([...read("ad-campaigns.js").match(/PLACEMENT_OF = Object\.freeze\(\{([^}]*)\}/)[1].matchAll(/"?([\w-]+)"?: "(\w+)"/g)].map(match => [match[1], match[2]]));
  for (const [slot, placement] of Object.entries(core.SLOTS)) assert.equal(onPage[slot] || "search", placement, slot);
});

test("a decision can't be forged or altered, survives a key change, and expires", () => {
  const decision = core.newDecision({id: "c1"}, {slot: "clubs", nowMs: NOW});
  const token = core.sign(decision, keys);
  assert.equal(core.verify(token, keys, NOW).campaignId, "c1");
  assert.equal(core.verify(token, keys, NOW + core.DECISION_MS + 1).expired, true);
  assert.equal(core.verify(core.sign(decision, [keys[1]]), keys, NOW).campaignId, "c1", "signed with the older key");
  const [payload, id, signature] = token.split(".");
  const altered = Buffer.from(JSON.stringify({...decision, campaignId: "c2"})).toString("base64url");
  for (const bad of ["", null, "a.b.c", `${altered}.${id}.${signature}`, `${payload}.k1.${signature}`, `${payload}.${id}.`, `${token}.x`, `${payload}.${id}.${signature.slice(1)}`]) assert.equal(core.verify(bad, keys, NOW), null, String(bad));
  assert.deepEqual(core.parseKeys("not-configured"), []);
});

test("a click goes to the campaign's own address with one click id", () => {
  const decision = core.newDecision({id: "c1"}, {slot: "clubs"});
  const id = core.clickId(decision, keys);
  assert.equal(id, core.clickId({...decision}, keys));
  assert.equal(core.clickUrl({destinationUrl: "https://bar.example/night?x=1&fqc=old#top"}, id), `https://bar.example/night?x=1&fqc=${id}#top`);
  for (const destinationUrl of ["", "http://bar.example", "javascript:alert(1)", "https://me:pw@bar.example"]) assert.equal(core.clickUrl({destinationUrl}, id), "");
});

/* ---------- the requests, with a small stand-in for Firestore ---------- */

function server({stores = {}, secret = KEYS, broken = false} = {}) {
  const snap = (name, id) => ({id, exists: !!stores[name]?.[id], data: () => stores[name]?.[id]});
  const save = (name, id, row, merge) => {
    const next = merge ? {...stores[name]?.[id]} : {};
    for (const [key, value] of Object.entries(row)) next[key] = value?.add ? (next[key] || 0) + value.add : value;
    (stores[name] = stores[name] || {})[id] = next;
  };
  const query = (name, tests) => ({
    where: (field, op, value) => query(name, [...tests, row => (op === "in" ? value.includes(row[field]) : op === ">" ? row[field] > value : op === ">=" ? row[field] >= value : row[field] === value)]),
    select: () => query(name, tests),
    get: async () => ({docs: Object.entries(stores[name] || {}).filter(([, row]) => tests.every(ok => ok(row))).map(([id]) => ({...snap(name, id), ref: db.collection(name).doc(id)}))})
  });
  let queue = Promise.resolve();
  const db = {
    collection: name => ({...query(name, []), doc: id => ({name, id, set: async row => save(name, id, row), get: async () => { if (broken) throw new Error("down"); return snap(name, id); }})}),
    // One at a time, as Firestore behaves for transactions on the same records.
    runTransaction: fn => (queue = queue.then(async () => {
      const writes = [];
      const get = async ref => snap(ref.name, ref.id);
      const out = await fn({get, getAll: (...refs) => Promise.all(refs.map(get)), set: (ref, row, options) => writes.push(() => save(ref.name, ref.id, row, options?.merge)), delete: ref => writes.push(() => delete stores[ref.name]?.[ref.id])});
      writes.forEach(write => write());
      return out;
    }))
  };
  const firestore = Object.assign(() => db, {FieldValue: {increment: add => ({add})}, Timestamp: {fromMillis: ms => ({ms})}});
  const fakes = {
    "firebase-admin": {apps: [1], firestore, auth: () => ({verifyIdToken: async token => { if (!token.startsWith("ok-")) throw new Error("bad"); return {uid: token.slice(3)}; }})},
    "firebase-functions/v2/https": {onRequest: (_, fn) => fn, onCall: (_, fn) => fn, HttpsError: Error},
    "firebase-functions/v2/firestore": {onDocumentWritten: (_, fn) => fn},
    "firebase-functions/v2/scheduler": {onSchedule: (_, fn) => fn},
    "firebase-functions/params": {defineSecret: () => ({value: () => secret})}
  };
  const Module = require("node:module");
  const original = Module._load;
  delete require.cache[require.resolve("./ad-server-functions")];
  Module._load = function (request, ...rest) { return fakes[request] || original.call(this, request, ...rest); };
  let api;
  try { api = require("./ad-server-functions"); } finally { Module._load = original; }

  const call = async (method, url, {body, query: params = {}, headers = {}} = {}) => {
    const out = {status: 200, headers: {}};
    const res = {
      set: (key, value) => { out.headers[key] = value; return res; }, status: code => { out.status = code; return res; }, type: () => res,
      json: value => { out.body = value; }, send: value => { out.body = value; }, end: () => {}, redirect: (code, to) => { out.status = code; out.to = to; }
    };
    await api.adServer({method, path: url, body, query: params, headers: {"x-forwarded-for": "8.8.8.8", "user-agent": "UA", ...headers}}, res);
    return out;
  };
  return {
    stores, api, call,
    serve: (body = {slot: "clubs"}, headers) => call("POST", "/v1/ad/serve", {body, headers}),
    view: (token, headers) => call("POST", "/v1/ad/impression", {body: {token}, headers}),
    click: (t, more = {}, headers) => call("GET", "/v1/ad/click", {query: {t, ...more}, headers}),
    total: field => Object.values(stores.adHourly || {}).reduce((sum, row) => sum + (row[field] || 0), 0)
  };
}
const running = (more = {}) => ({adControls: {global: {serverPlacements: ["search"]}}, adCampaigns: {c1: core.campaignRecord(saved())}, ...more});

test("nothing is served until a placement is given to the server, or without a key, or when the database is down", async () => {
  assert.equal((await server({stores: running({adControls: {}})}).serve()).status, 204);
  assert.equal((await server({stores: running(), secret: "not-configured"}).serve()).status, 503);
  assert.equal((await server({stores: running(), broken: true}).serve()).status, 503);
  const s = server({stores: running()});
  assert.equal((await s.serve({slot: "rydr"})).status, 204);
  assert.equal((await s.serve({slot: "billboard"})).status, 400);
  assert.equal((await s.serve(undefined)).status, 200);
  assert.equal((await s.call("GET", "/v1/ad/serve")).status, 404);
});

test("age and ad choice come from the saved profile, not the request, and China gets no ad", async () => {
  const s = server({stores: running({adCampaigns: {c1: core.campaignRecord(saved(ADS.age21))}, users: {adult: {age: 30}, teen: {age: 18}, cn: {age: 30, residenceCountry: "CN"}}})});
  const as = uid => s.serve({slot: "clubs", profile: {age: 50}}, {authorization: `Bearer ${uid}`});
  assert.deepEqual(await Promise.all(["ok-adult", "ok-teen", "ok-cn", "bad-adult"].map(async uid => (await as(uid)).status)), [200, 204, 204, 204]);
});

test("ten copies of one view count once, and so does the same viewer with a new decision", async () => {
  const s = server({stores: running()});
  const {token} = (await s.serve()).body;
  const answers = await Promise.all(Array.from({length: 10}, () => s.view(token)));
  assert.equal(answers.filter(answer => answer.body.counted).length, 1);
  assert.equal((await s.view((await s.serve()).body.token)).body.counted, false);
  assert.equal((await s.view(token, {"x-forwarded-for": "9.9.9.9"})).body.counted, false, "one decision, another viewer");
  assert.equal((await s.view((await s.serve()).body.token, {"x-forwarded-for": "9.9.9.9"})).body.counted, true);
  assert.equal(s.total("impressions"), 2);
  assert.doesNotMatch(JSON.stringify(s.stores.adEventDedupe) + JSON.stringify(s.stores.adEventThrottle) + JSON.stringify(s.stores.adHourly), /8\.8\.8\.8|"UA"/);
  for (const row of [...Object.values(s.stores.adEventDedupe), ...Object.values(s.stores.adEventThrottle)]) assert.ok(row.expireAt.ms <= Date.now() + 3600000);
});

test("forged and expired decisions count zero, and one viewer can't pile up views", async () => {
  const s = server({stores: running()});
  const old = core.sign(core.newDecision({id: "c1"}, {slot: "clubs", nowMs: Date.now() - DAY}), keys);
  const forged = core.sign(core.newDecision({id: "c1"}, {slot: "clubs"}), [{id: "k2", secret: "c".repeat(64)}]);
  for (const token of [old, forged, undefined, {a: 1}]) assert.equal((await s.view(token)).status, 400);
  for (let i = 0; i < 130; i += 1) await s.view(core.sign(core.newDecision({id: `x${i}`}, {slot: "clubs"}), keys));
  assert.equal(s.total("impressions"), 120);
});

test("a click ignores an address added to the link, counts once, and still opens a late link", async () => {
  const s = server({stores: running()});
  const {token} = (await s.serve()).body;
  const first = await s.click(token, {url: "https://evil.example", fqc: "x"});
  assert.equal(first.status, 302);
  assert.match(first.to, /^https:\/\/bar\.example\/night\?x=1&fqc=fqc_[\w-]{22}$/);
  assert.equal((await s.click(token)).to, first.to);
  const late = await s.click(core.sign(core.newDecision({id: "c1"}, {slot: "clubs", nowMs: Date.now() - DAY}), keys));
  assert.equal(late.status, 302);
  assert.equal(s.total("clicks"), 1);
  assert.equal((await s.click("nonsense")).status, 400);
  assert.equal((await s.click(core.sign(core.newDecision({id: "gone"}, {slot: "clubs"}), keys))).status, 400);
});

test("the private copy follows the ad, keeps its budget, and goes when the ad goes", async () => {
  const s = server({stores: {spotAdCampaigns: {c1: saved(), c2: saved({status: "live"}), c3: saved({status: "expired"})}, adCampaigns: {c1: {status: "active", budgetMicros: 5}, gone: {status: "active"}}}});
  await s.api.copyAdCampaigns();
  assert.deepEqual(Object.keys(s.stores.adCampaigns).sort(), ["c1", "c2"]);
  assert.equal(s.stores.adCampaigns.c1.budgetMicros, 5);
  s.stores.spotAdCampaigns.c1.status = "paused";
  await s.api.copyAdCampaign({params: {id: "c1"}});
  assert.equal(s.stores.adCampaigns.c1.status, "paused");
});

/* ---------- side by side, totals and budget (s3.6.098) ---------- */

test("side by side, the server signs only an ad it would allow there, and counts its view and click once", async () => {
  const stores = running({adControls: {global: {compareCounts: true}}});
  stores.adCampaigns.c21 = core.campaignRecord(saved(ADS.age21));
  stores.adCampaigns.bar = core.campaignRecord(saved(ADS.venue));
  const s = server({stores});
  assert.equal((await s.serve()).status, 204, "comparing does not make it serve");
  for (const shown of ["c21", "nope", ""]) assert.equal((await s.serve({slot: "clubs", shown})).status, 204, shown);
  assert.equal((await s.serve({slot: "clubs", shown: "bar"})).status, 200);
  const {token} = (await s.serve({slot: "clubs", shown: "c1"})).body;
  const send = event => s.call("POST", "/v1/ad/impression", {body: {token, event}});
  for (const event of ["impression", "impression", "click", "click"]) await send(event);
  assert.deepEqual([s.total("impressions"), s.total("clicks")], [1, 1]);
  assert.equal(core.mayCompare({compareCounts: true, stopped: true}, "clubs"), false);
  assert.equal(core.mayCompare({compareCounts: true, stoppedPlacements: ["search"]}, "clubs"), false);
  // A click on an ad the server chose counts only through its own link.
  const own = server({stores: running()});
  const chosen = (await own.serve()).body.token;
  await own.call("POST", "/v1/ad/impression", {body: {token: chosen, event: "click"}});
  assert.equal(own.total("clicks"), 0);
});

test("hours add up to days, the same however often it runs, and a used-up budget pauses until it is raised", async () => {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const row = (campaignId, impressions, clicks) => ({campaignId, slot: "clubs", hour: `${today}01`, impressions, clicks});
  const s = server({stores: {
    adHourly: {a: row("c_1", 600, 1), b: row("c_1", 400, 2), c: row("c2", 5, 0), old: {...row("c2", 9, 9), hour: "2020010101"}},
    adDaily: {"c_1_20200101": {campaignId: "c_1", day: "20200101", impressions: 1000, clicks: 0}},
    adCampaigns: {c_1: {status: "active", pricing: {model: "cpm", rateMicros: 5000000}, budgetMicros: 10000000}, c2: {status: "active", pricing: {model: "cpc", rateMicros: 1000000}, budgetMicros: 1000000}}
  }});
  await s.api.totalAdHours();
  await s.api.totalAdHours();
  assert.deepEqual(s.stores.adDaily[`c_1_${today}`], {campaignId: "c_1", day: today, impressions: 1000, clicks: 3});
  assert.equal(s.stores.adCampaigns.c_1.spentMicros, 10000000);
  assert.equal(s.stores.adCampaigns.c_1.budgetPaused, true);
  assert.equal(s.stores.adCampaigns.c2.budgetPaused, false);
  s.stores.adCampaigns.c_1.budgetMicros = 20000000;
  await s.api.totalAdHours();
  assert.equal(s.stores.adCampaigns.c_1.budgetPaused, false);
});

test("a budget needs a price above zero; a flat price has none", () => {
  assert.deepEqual(core.budgetOf({model: "flat", rateMicros: 9, budgetMicros: 9}), {pricing: {model: "flat", rateMicros: 0}, budgetMicros: 0});
  assert.deepEqual(core.budgetOf({model: "cpc", rateMicros: 2, budgetMicros: 3}), {pricing: {model: "cpc", rateMicros: 2}, budgetMicros: 3});
  for (const bad of [undefined, {model: "cpa"}, {model: "cpm", rateMicros: 0, budgetMicros: 5}, {model: "cpm", rateMicros: 1.5, budgetMicros: 5}, {model: "cpm", rateMicros: 5}]) assert.ok(core.budgetOf(bad).error);
});

test("the page tells the server about a paid ad only while side-by-side counting is on", async () => {
  const run = async ({on, packaged = false}) => {
    const sent = [];
    const window = {
      firebase: {app: () => ({functions: () => ({httpsCallable: () => async () => ({data: {}})})}), auth: () => ({currentUser: null})},
      FLOQRAdCampaigns: {isComparing: () => on},
      fetch: async (url, {body}) => { sent.push([url.split("/").pop(), JSON.parse(body)]); return {status: 200, json: async () => ({token: "t1"})}; }
    };
    vm.runInNewContext(read("floqr-ad-tracking.js"), {window});
    const ad = {campaignId: "c1", packaged};
    window.FLOQRAdTracking.impression(ad, "clubs");
    window.FLOQRAdTracking.click(ad, "clubs");
    await new Promise(done => setTimeout(done, 10));
    return JSON.parse(JSON.stringify(sent));
  };
  assert.deepEqual(await run({on: false}), []);
  assert.deepEqual(await run({on: true, packaged: true}), []);
  assert.deepEqual(await run({on: true}), [["serve", {slot: "clubs", shown: "c1"}], ["impression", {token: "t1", event: "impression"}], ["impression", {token: "t1", event: "click"}]]);
});
