/* Free ShoutOuts at bars (s3.6.079, ADR 0059), against an in-memory Firestore. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const {store, admin} = require("./test-support/memory-firestore");
const core = require("./free-shoutout-core");
const privacy = require("./free-shoutout-privacy");
const words = require("./free-shoutout-words");
const gemini = require("./free-shoutout-review");
const apiAuth = require("./api-client-auth");
const service = require("./free-shoutout-service");
const {handleApi, roleAt, scanHandler, sendHandler, screenHandler, saveHandler, decideHandler, queueHandler} = require("./free-shoutout-functions").__test;
const evidenceCore = require("./shoutout-evidence-core");
const {buildComplianceRecord} = require("./shoutout-compliance-functions");

const stamp = ms => admin.firestore.Timestamp.fromMillis(ms);
const NOW = Date.now();
const fine = async () => ({verdict: "fine", reason: "none"});
const says = (verdict, reason = "none") => async () => ({verdict, reason});
const secret = () => store.get("freeShoutoutVenues/joes").secret;
const proof = (ms = NOW) => core.newScan(secret(), "joes", ms).scan;
const ana = {phone: "+12025550101", email: "", uid: ""};
const refused = (promise, code) => assert.rejects(promise, error => { assert.equal(error.code, code); return true; });
const send = (more = {}, deps = {}) => service.send({clubId: "joes", scan: proof(deps.nowMs || NOW), templateId: "neon", message: "Lebron = GOAT", name: "Dana", person: ana, ...more}, {review: fine, nowMs: NOW, ...deps});

async function setUp({venue = {}, settings = {}, country = "United States"} = {}) {
  store.clear();
  store.set("clubLocations/joes", {locationName: "Joe's Bar", city: "Washington", country, adminUids: ["boss"]});
  store.set("displayBoardSecrets/joes", {primaryToken: "tv-key"});
  await service.saveSettings({on: true, ...settings});
  await service.saveBar("joes", {on: true, checked: true, approver: "gemini", ...venue}, {master: true});
}

test("nothing is open until Master Admin turns it on and has checked the bar", async () => {
  store.clear();
  store.set("clubLocations/joes", {locationName: "Joe's Bar", country: "US"});
  assert.equal((await service.publicBar("joes")).open, false);
  await service.saveSettings({on: true});
  await service.saveBar("joes", {on: true}, {master: true});
  assert.equal((await service.bar("joes")).closed, "not_checked");
  await service.saveBar("joes", {checked: true}, {master: true});
  assert.equal((await service.publicBar("joes")).open, true);
  assert.equal(JSON.stringify(await service.publicBar("joes")).includes(secret()), false, "the bar's secret stays inside");
  await service.saveBar("joes", {blocked: true}, {master: true});
  await refused(send(), "closed");
});

test("the code on the screen changes, belongs to one bar, and a scan lasts an hour", async () => {
  await setUp();
  const {codes} = await service.screenCodes("joes", "tv-key", NOW);
  assert.equal(codes.length, 15);
  const got = await service.scan("joes", codes[0].code.toLowerCase(), NOW);
  assert.ok(core.isScan(secret(), "joes", got.scan, NOW + core.HOUR - 1));
  assert.ok(!core.isScan(secret(), "joes", got.scan, NOW + core.HOUR));
  assert.ok(!core.isScan(secret(), "other", got.scan, NOW));
  await service.scan("joes", codes[0].code, codes[0].untilMs + 1); // the previous code still works
  await refused(service.scan("joes", codes[0].code, codes[0].untilMs + core.DOOR_MS), "old_code");
  await refused(service.scan("joes", codes[3].code, NOW), "old_code");
  await refused(service.screenCodes("joes", "wrong", NOW), "wrong_key");
  await refused(service.screenCodes("joes", "", NOW), "wrong_key");
  await refused(send({scan: "9999999999999.abc"}), "scan_again");
});

test("one free ShoutOut an hour per person and bar, counted by number, email and account", async () => {
  await setUp();
  const first = await send();
  assert.equal(first.nextFreeAtMs, NOW + 60 * core.MINUTE);
  await assert.rejects(send(), error => error.code === "wait" && /shoutout-search/.test(error.more.paid));
  await refused(send({person: {uid: "u1", phone: ana.phone}}), "wait");
  await send({person: {uid: "u2", phone: "", email: "b@x.com"}});
  await refused(send({person: {uid: "", phone: "", email: "B@x.com"}}), "wait");
  await send({}, {nowMs: NOW + 60 * core.MINUTE});
});

test("a refused second one saves nothing", async () => {
  await setUp({venue: {approver: "person"}});
  await send();
  const before = [...store.keys()].filter(key => key.startsWith("shoutouts/")).length;
  await refused(send(), "wait");
  assert.equal([...store.keys()].filter(key => key.startsWith("shoutouts/")).length, before);
});

test("a declined one gives the turn back, five times at most", async () => {
  await setUp();
  for (let i = 0; i < 5; i += 1) assert.equal((await send({}, {review: says("no", "hate")})).state, "declined");
  await refused(send(), "wait");
});

test("words that can't go up are refused before Gemini is asked", async () => {
  await setUp();
  const review = async () => assert.fail("asked Gemini");
  await refused(send({message: "f u c k this"}, {review}), "words");
  await refused(send({message: "call 202 555 0101"}, {review}), "contact_details");
  await refused(send({name: "a@b.com"}, {review}), "contact_details");
  await refused(send({message: " "}, {review}), "no_message");
  await refused(send({message: "x".repeat(60)}, {review}), "too_long");
  await refused(send({message: "extraordinarily celebrations unbelievable now"}, {review}), "too_long");
  await refused(send({templateId: "classicHalloween"}, {review}), "template_off");
  assert.ok(!words.hasBlockedWord("Happy birthday Dickson"));
});

test("who decides: Gemini only where allowed, a person whenever it is unsure, and never Gemini outside the US", async () => {
  await setUp();
  assert.equal((await send({}, {review: says("unsure")})).state, "checking");
  await setUp({venue: {approver: "person"}});
  assert.equal((await send()).state, "checking");
  await setUp({venue: {approver: "venue", venueApprover: "gemini"}});
  assert.equal((await send()).state, "playing");
  await setUp({country: "France"});
  assert.equal((await send({}, {review: async () => assert.fail("sent European words to Gemini")})).state, "checking");
});

test("what is stored has no contact details, and the evidence log has them for 12 months", async () => {
  await setUp();
  const {id} = await send({source: {ip: "203.0.113.9", browser: "test"}});
  const doc = store.get(`shoutouts/${id}`);
  assert.equal(doc.submittedByUid, `guest:${id}`);
  assert.equal(doc.template, "neon");
  assert.equal(doc.subText, "Dana");
  const year = core.addMonths(NOW, 12);
  assert.equal(doc.expireAt.toMillis(), year);
  for (const [path, row] of store) {
    const line = JSON.stringify(row);
    if (path.startsWith("shoutoutEvidenceSources/")) continue;
    assert.ok(!line.includes("203.0.113.9"), `an IP address is in ${path}`);
    if (!path.startsWith("shoutoutEvidenceDetails/")) assert.ok(!line.includes("2025550101"), `a number is in ${path}`);
  }
  const [details] = [...store].filter(([path]) => path.startsWith("shoutoutEvidenceDetails/")).map(([, row]) => row);
  assert.equal(details.actorPhone, ana.phone);
  assert.ok(details.retainUntilMs < year + core.DAY);
  assert.ok(evidenceCore.buildEntry({eventKey: "x"}).details.retainUntilMs > core.addMonths(NOW, 80), "paid ones keep 7 years");
  assert.ok(buildComplianceRecord("x", doc).retentionUntilMs < year + 3 * core.DAY);
});

test("free ones wait their turn, never replace what is on, and are dropped after three hours", async () => {
  await setUp();
  store.set("liveContent/joes", {status: "approved", approvedAt: stamp(NOW - 60000), displayDurationSeconds: 600, mainText: "PAID"});
  const {id, key} = await send();
  assert.equal(store.get("liveContent/joes").mainText, "PAID");
  assert.equal((await service.status(id, key, NOW)).state, "waiting");
  store.set("liveContent/joes", {status: "default"});
  assert.deepEqual(await service.playAll(NOW), {bars: 1, playing: 1});
  const live = store.get("liveContent/joes");
  assert.deepEqual([live.mainText, live.subText, live.displayDurationSeconds, live.template], ["Lebron = GOAT", "Dana", 60, "neon"]);
  assert.equal((await service.status(id, key, NOW)).state, "playing");
  assert.equal((await service.status(id, key, Date.now() + 61000)).state, "played");
  await refused(service.status(id, "wrong", NOW), "not_found");

  const later = await send({person: {phone: "+12025550102"}});
  assert.equal((await service.status(later.id, later.key, NOW)).state, "waiting", "one is on the screen");
  await service.playAll(NOW + 4 * core.HOUR);
  assert.equal((await service.status(later.id, later.key)).state, "dropped");
});

test("only the venue's people decide, and an approved one goes to the screen once", async () => {
  await setUp({venue: {approver: "person"}});
  const {id, key} = await send();
  const as = (uid, data) => ({auth: {uid, token: {firebase: {sign_in_provider: "phone"}}}, data, rawRequest: {headers: {}}});
  store.set("clubEmployeeDesignations/joes_server", {status: "active", rolePermissions: ["approveShoutOuts"]});
  store.set("clubEmployeeDesignations/joes_dj", {status: "active", rolePermissions: ["postAds"]});
  store.set("clubEmployeeDesignations/joes_left", {status: "rejected", rolePermissions: ["approveShoutOuts"]});
  for (const uid of ["dj", "left", "stranger"]) await assert.rejects(decideHandler(as(uid, {shoutoutId: id, action: "approve"})), /access/);
  await assert.rejects(decideHandler(as("stranger", {shoutoutId: "nope", action: "approve"})), /access/);
  assert.equal(await roleAt(as("boss").auth, "joes"), "manager");
  const {waiting} = await queueHandler(as("server", {clubLocationId: "joes"}));
  assert.deepEqual([waiting.length, waiting[0].review.verdict], [1, "fine"]);
  assert.ok(!JSON.stringify(waiting).includes("guest:"));
  assert.deepEqual(await decideHandler(as("server", {shoutoutId: id, action: "approve"})), {changed: true, state: "playing"});
  assert.equal((await decideHandler(as("server", {shoutoutId: id, action: "reject"}))).changed, false);
  assert.equal(store.get(`shoutouts/${id}`).approvedByUid, "server");
  assert.equal((await service.status(id, key)).state, "playing");
});

test("a paid ShoutOut decided the same way still goes straight up for ten minutes", async () => {
  await setUp();
  store.set("shoutouts/paid", {clubLocationId: "joes", status: "pending", mainText: "HI", template: "gold"});
  assert.equal(await service.decide("paid", "approve", {uid: "boss"}), "playing");
  assert.equal(store.get("liveContent/joes").displayDurationSeconds, 600);
});

test("a venue changes its own switches only", async () => {
  await setUp({venue: {approver: "person"}});
  const as = data => ({auth: {uid: "boss", token: {firebase: {sign_in_provider: "phone"}}}, data, rawRequest: {headers: {}}});
  const {saved} = await saveHandler(as({clubLocationId: "joes", change: {approver: "gemini", checked: false, sponsor: "Me", templateIds: ["gold", "nope", "ballersAlert"], on: false}}));
  assert.deepEqual([saved.approver, saved.checked, saved.sponsor, saved.on], ["person", true, "", false]);
  assert.deepEqual(saved.templateIds, ["gold"]);
  await assert.rejects(saveHandler(as({change: {on: true}})), /access/);
});

test("guest codes: right one works once, wrong ones lock, and sending is limited", async () => {
  await setUp();
  const sent = [];
  const deps = {pepper: "p", nowMs: NOW, deliver: async (channel, to, code) => { sent.push([channel, to, code]); return true; }};
  const ask = (to, more = {}) => service.askCode({clubId: "joes", scan: proof(), channel: "sms", to}, {...deps, ...more});
  await refused(service.askCode({clubId: "joes", scan: "x", channel: "sms", to: "2025550101"}, deps), "scan_again");
  for (const bad of ["+447700900123", "8765550101", "9005550101", "123"]) await refused(ask(bad), "bad_phone");
  await ask("(202) 555-0101");
  const [channel, to, code] = sent[0];
  assert.deepEqual([channel, to], ["sms", "+12025550101"]);
  assert.ok(![...store.values()].some(row => JSON.stringify(row).includes(code) && row.codeHash), "the code is stored only as a hash");
  await refused(ask("2025550101"), "too_many_codes");
  const check = given => service.checkCode({channel: "sms", to: "2025550101", code: given}, deps);
  const wrong = code === "000000" ? "111111" : "000000";
  await refused(check(wrong), "wrong_code");
  const {guest} = await check(code);
  assert.equal((await service.guestOf(guest, NOW)).phone, "+12025550101");
  await refused(service.guestOf(guest, NOW + core.GUEST_MS), "confirm_again");
  await refused(check(code), "code_expired");
  for (let i = 2; i <= 6; i += 1) await ask(`202555010${i}`);
  await refused(ask("2025550109"), "too_many_codes"); // one scan can't text a list of numbers
  for (let i = 0; i < 5; i += 1) await service.checkCode({channel: "sms", to: "2025550102", code: "x"}, deps).catch(() => {});
  await refused(service.checkCode({channel: "sms", to: "2025550102", code: sent[1][2]}, deps), "too_many_tries");
});

test("Gemini: only the words and name are sent, and anything odd is unsure", async () => {
  const reply = body => async (_url, options) => { reply.sent = options; return {ok: true, json: async () => body}; };
  const answer = text => ({candidates: [{finishReason: "STOP", content: {parts: [{text}]}}]});
  assert.equal((await gemini.review({key: "k", name: "Dana", message: "hi", fetchFn: reply(answer('{"verdict":"fine","reason":"none"}'))})).verdict, "fine");
  assert.equal(reply.sent.headers["x-goog-api-key"], "k");
  assert.deepEqual(JSON.parse(JSON.parse(reply.sent.body).contents[0].parts[0].text), {guest_name: "Dana", guest_message: "hi"});
  for (const fetchFn of [reply(answer("yes!")), reply({}), reply(answer('{"verdict":"ok","reason":"none"}')), async () => ({ok: false, status: 500}), async () => { throw new Error("down"); }]) {
    assert.equal((await gemini.review({key: "k", name: "", message: "hi", fetchFn})).verdict, "unsure");
  }
});

// ---------- the app's own sign-in ----------
const {publicKey, privateKey} = crypto.generateKeyPairSync("rsa", {modulusLength: 2048});
const TENANT = "11111111-1111-4111-8111-111111111111";
const OBJECT = "22222222-2222-4222-8222-222222222222";
const site = {id: "freeshoutout", tenantId: TENANT, objectId: OBJECT, audience: "api://floqr", enabled: true};
const jwks = async () => ({ok: true, json: async () => ({keys: [{...publicKey.export({format: "jwk"}), kid: "k1"}]})});
function token(claims = {}, {alg = "RS256", kid = "k1", key = privateKey} = {}) {
  const part = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const s = Math.floor(NOW / 1000);
  const body = `${part({alg, kid})}.${part({tid: TENANT, oid: OBJECT, aud: "api://floqr", iss: `https://login.microsoftonline.com/${TENANT}/v2.0`, nbf: s - 10, exp: s + 600, ...claims})}`;
  return `${body}.${crypto.sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
}

test("only our own registered app identity gets in", async () => {
  const who = (jwt, clients = [site]) => { apiAuth.resetKeys(); return apiAuth.clientOf(jwt, clients, {nowMs: NOW, fetchFn: jwks}); };
  assert.equal((await who(token())).id, "freeshoutout");
  const other = crypto.generateKeyPairSync("rsa", {modulusLength: 2048}).privateKey;
  const s = Math.floor(NOW / 1000);
  for (const bad of [
    "", "a.b.c", token({}, {key: other}), token({}, {alg: "none"}), token({}, {alg: "HS256"}), token({}, {kid: "k2"}),
    token({oid: TENANT}), token({tid: OBJECT}), token({aud: "api://else"}), token({iss: "https://evil.example"}), token({exp: s - 300}), token({nbf: s + 300}), token({exp: undefined})
  ]) assert.equal(await who(bad), null);
  assert.equal(await who(token(), [{...site, enabled: false}]), null);
  assert.equal(await who(token({oid: undefined}), [{...site, objectId: undefined}]), null, "an unfinished registration matches nobody");
  assert.equal(apiAuth.bearer({authorization: "Bearer gateway", "x-forwarded-authorization": "Bearer app"}), "app");
});

test("the API: sign-in, limits, plain answers and a guest's whole way through", async () => {
  await setUp({venue: {approver: "person"}});
  store.set("appApiClients/freeshoutout", {...site, callsPerMinute: 10000});
  const ask = async (method, path, body = {}, headers = {}, clientOf = async () => ({id: "freeshoutout", callsPerMinute: 10000})) => {
    const out = {};
    const res = {status(code) { out.code = code; return this; }, set() { return this; }, json(value) { out.body = value; return this; }};
    await handleApi({method, path, body, headers}, res, {clientOf});
    return out;
  };
  assert.equal((await ask("GET", "/v1/venues/joes", {}, {}, async () => null)).code, 401);
  assert.equal((await ask("GET", "/v1/venues/joes")).body.name, "Joe's Bar");
  assert.equal((await ask("GET", "/v1/venues/nowhere")).code, 404);
  assert.equal((await ask("GET", "/v1/venues/%E0%A4%A")).code, 400);
  assert.equal((await ask("DELETE", "/v1/venues/joes")).code, 404);
  const {codes} = await service.screenCodes("joes", "tv-key");
  const {body: {scan}} = await ask("POST", "/v1/scans", {venueId: "joes", code: codes[0].code});
  const guest = "guest-token";
  store.set(`freeShoutoutGuests/${core.tokenHash(guest)}`, {phone: "+12025550101", channel: "sms", atMs: NOW, untilMs: NOW + 60000});
  const order = {venueId: "joes", scan, templateId: "gold", message: "Happy 30th Ana", name: "Sam", guest, guestIp: "203.0.113.9"};
  assert.equal((await ask("POST", "/v1/shoutouts", {...order, guest: "x"})).body.error, "confirm_again");
  const sent = await ask("POST", "/v1/shoutouts", order);
  assert.equal(sent.code, 200, JSON.stringify(sent.body));
  assert.equal((await ask("GET", `/v1/shoutouts/${sent.body.id}`, {}, {"x-shoutout-key": sent.body.key})).body.state, "checking");
  const again = await ask("POST", "/v1/shoutouts", order);
  assert.equal(again.code, 429);
  assert.match(again.body.paidUrl, /^https:\/\/.+shoutout-search\.html\?.*location=joes/);
  const tight = async () => ({id: "tight", callsPerMinute: 10});
  let stopped = 0;
  for (let i = 0; i < 40; i += 1) stopped += (await ask("GET", "/v1/venues/joes", {}, {}, tight)).code === 429 ? 1 : 0;
  assert.ok(stopped >= 20, `${stopped} of 40 stopped`);
});

test("a FloqR user sends from floqr.app, and an unconfirmed email counts for nothing", async () => {
  await setUp({country: "France"});
  const {codes} = await service.screenCodes("joes", "tv-key");
  const as = (uid, data, token = {}) => ({auth: uid ? {uid, token: {firebase: {sign_in_provider: "google.com"}, ...token}} : null, data, rawRequest: {headers: {"x-forwarded-for": "203.0.113.9"}}});
  await assert.rejects(scanHandler(as("", {clubLocationId: "joes", code: codes[0].code})), /Sign in/);
  const {scan} = await scanHandler(as("u1", {clubLocationId: "joes", code: codes[0].code}));
  const order = {clubLocationId: "joes", scan, templateId: "ice", message: "Go team", name: ""};
  assert.equal((await sendHandler(as("u1", order, {email: "v@x.com", email_verified: false}))).state, "checking");
  await sendHandler(as("u2", order, {email: "v@x.com", email_verified: true}));
  await assert.rejects(sendHandler(as("u3", order, {email: "v@x.com", email_verified: true})), error => error.details.error === "wait");
  await assert.rejects(screenHandler({data: {clubLocationId: "joes", key: "no"}}), error => error.details.error === "wrong_key");
});

test("ShoutOut search lists only the bars taking free ones", async () => {
  await setUp();
  store.set("clubLocations/mug", {locationName: "Mug", country: "US"});
  await service.saveBar("mug", {on: true}, {master: true}); // not checked yet
  assert.deepEqual(await service.openBars(), ["joes"]);
  await service.saveSettings({on: false});
  assert.deepEqual(await service.openBars(), []);
});

test("ads: Xibo brings the board over them for each ShoutOut, and a free one Xibo refused goes back in line", async () => {
  const xibo = require("./free-shoutout-xibo");
  await setUp({venue: {xiboDisplayGroupId: "7", xiboCampaignId: 42}, settings: {xiboUrl: "https://bars.xibo.cloud/", xiboTimeZone: "America/New_York"}});
  const {id} = await send();
  const live = store.get("liveContent/joes");
  assert.equal(live.displayDurationSeconds, 90);
  const up = {...live, approvedAt: stamp(NOW)};
  const asked = [];
  const fetchFn = async (url, init) => { asked.push([url, Object.fromEntries(new URLSearchParams(init.body)), init.headers.Authorization]); return {ok: true, json: async () => (url.endsWith("access_token") ? {access_token: "t"} : {eventId: 5})}; };
  const deps = {secret: "id:se:cret", nowMs: NOW, showBoard: ask => xibo.showBoard({...ask, fetchFn})};
  assert.equal(await service.showOverAds("joes", undefined, up, deps), "shown");
  assert.deepEqual([asked[0][0], asked[0][1].client_secret], ["https://bars.xibo.cloud/api/authorize/access_token", "se:cret"]);
  assert.deepEqual([asked[1][1].campaignId, asked[1][1]["displayGroupIds[]"], asked[1][1].isPriority, asked[1][2]], ["42", "7", "10", "Bearer t"]);
  assert.equal(asked[1][1].toDt, xibo.localTime(NOW + 90000, "America/New_York"));
  assert.ok(!JSON.stringify(asked).includes("GOAT"), "the words stay in FloqR");
  assert.equal(await service.showOverAds("joes", up, {...up, updatedAt: 1}, deps), "nothing_new");
  assert.equal(await service.showOverAds("joes", up, {status: "default"}, deps), "nothing_new");
  assert.equal(await service.showOverAds("joes", undefined, up, {secret: "not-configured", nowMs: NOW}), "back_in_line");
  assert.equal(store.get(`shoutouts/${id}`).freePlay, "waiting");
  assert.equal(core.screenBusy(store.get("liveContent/joes"), NOW), false);
  assert.equal(await service.showOverAds("mug", undefined, up, deps), "no_xibo");
  assert.equal(xibo.localTime(Date.UTC(2027, 0, 2, 5), "America/New_York"), "2027-01-02 00:00:00");
  for (const bad of ["http://x.cloud", "https://localhost", "https://169.254.169.254", "https://a:b@x.cloud", "x"]) assert.equal(xibo.cleanUrl(bad), "", bad);
});

test("a person's data: their free ShoutOuts are in the export, and go with the account", async () => {
  await setUp();
  const me = {uid: "dana", email: "", phone: ""};
  const sent = await send({person: me});
  await send({person: ana, message: "Someone else"});
  const db = admin.firestore();
  const {shoutouts} = await privacy.exportFreeShoutouts(db, "dana");
  assert.deepEqual(shoutouts.map(row => [row.id, row.message, row.name]), [[sent.id, store.get(`shoutouts/${sent.id}`).mainText, "Dana"]]);
  assert.deepEqual(await privacy.eraseFreeShoutouts(db, "dana"), {deleted: 1});
  assert.equal(store.has(`shoutouts/${sent.id}`), false);
  assert.equal(store.has(`freeShoutoutSends/${sent.id}`), false);
  assert.equal([...store.keys()].filter(key => key.startsWith("shoutouts/")).length, 1, "nobody else's");
});

test("release wiring: deploy subset, privacy page in 11 languages, data requests", () => {
  const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  const ci = read(".github/workflows/functions-ci.yml");
  const block = ci.slice(ci.indexOf("'\\[firebase-deploy-free-shoutout\\]'"), ci.indexOf("Free ShoutOuts deploy tagged"));
  const names = Object.keys(require("./free-shoutout-functions")).filter(name => name !== "__test");
  assert.equal(names.length, 12);
  for (const name of [...names, "messagingInboundWebhook", "onShoutoutEvidenceWrite", "onShoutoutComplianceWrite"]) assert.match(block, new RegExp(`\\b${name}\\b`));
  assert.match(read("privacy.html"), /pg\.privacy\.freeShoutouts/);
  assert.equal(read("floqr-i18n.js").split('"pg.privacy.freeShoutouts":').length - 1, 11);
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /exportFreeShoutouts\(db, uid\)/);
  assert.match(dsar, /erased\.freeShoutouts\?\.error/);
});

test("pages: free ones are decided on the server, and the screen's code starts only after Display Security", () => {
  const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
  const queue = read("admin-app.js");
  assert.match(queue, /free \? decideFree\("approve"\) : approve\(doc\.id, item\)/);
  assert.match(queue, /free \? decideFree\("reject"\) : reject\(doc\.id\)/);
  assert.match(read("display-app.js"), /if \(!accessOk\) return;\s+window\.FLOQRFreeShoutoutCode\?\.start\(/);
  assert.match(read("admin-rep-extension.js"), new RegExp(`\\["${core.APPROVE_DUTY}",`));
  assert.match(read("master-admin.html"), /class="admin-l3tab" data-panel="freeShoutoutPanel"/);
  assert.doesNotMatch(read("display2.html"), /display-free-shoutout/, "FloqCAST boards don't take ShoutOuts");
});

test("the free ShoutOut pages start Firebase before they use it", () => {
  for (const file of ["free-shoutout-app.js", "approve-shoutouts-app.js", "free-shoutout-corner.js"]) {
    const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", file), "utf8");
    const start = src.indexOf("firebase.initializeApp(window.firebaseConfig)");
    assert.ok(start > 0, `${file} never starts Firebase`);
    assert.ok(!/firebase\.(auth|app|functions|firestore)\(/.test(src.slice(0, start)), `${file} uses Firebase before it starts it`);
  }
});
