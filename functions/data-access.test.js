/* Requests to see a patron's details, the two access flags, the notice senders and the Test stage (s3.7.015, ADR 0069).
 * The callables run against an in-memory Firestore. Every person here is made up. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {store, admin} = require("./test-support/memory-firestore");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");
const core = require("./data-access-core");
const {TEXT, textFor} = require("./data-access-text");
const fns = require("./data-access-functions");
const notices = require("./notice-sender");
const features = require("./feature-services-core");
const dc = require("./data-classification-core");
const {loosened} = require("../scripts/check-access-flags");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const stamp = ms => admin.firestore.Timestamp.fromMillis(ms);
const refused = (promise, message) => assert.rejects(promise, error => { assert.equal(error.message, message); return true; });
const MINUTE = 60000;
const HOUR = 60 * MINUTE;

const ACCOUNTS = {
  ana: {uid: "ana", email: "ana@example.com", emailVerified: true, phoneNumber: "+15555550101", customClaims: {}, providerData: [{providerId: "phone"}], metadata: {creationTime: "2026-01-02", lastSignInTime: "2026-12-30"}},
  boss: {uid: "boss", email: "boss@example.com", emailVerified: true, customClaims: {masterAdmin: true}, providerData: [], metadata: {}}
};
admin.auth = () => ({getUser: async uid => { if (!ACCOUNTS[uid]) throw new Error("none"); return ACCOUNTS[uid]; }});
audit.assertAdmin = async request => {
  if (!["boss", "other"].includes(request.auth?.uid)) throw Object.assign(new Error("Master Admin only."), {code: "permission-denied"});
  return {sessionId: `s-${request.auth.uid}`};
};
const run = (name, uid, data = {}) => fns[name].run({data, auth: uid ? {uid, token: {email: `${uid}@example.com`, email_verified: true}} : undefined, rawRequest: {headers: {}}});
const only = prefix => [...store.keys()].filter(key => key.startsWith(prefix)).map(key => store.get(key));
const audits = type => only("featureServiceAuditLogs/").filter(row => row.eventType === type);

function setUp({stage = {IsFeatureEnabled: 1, IsTestFeature: 1, IsTestOnly: 0}} = {}) {
  store.clear();
  store.set("featureServices/dataAccess", {featureKey: "dataAccess", ...stage});
  store.set("betaTesters/ana", {IsBetaTester: 1, status: "active", features: {dataAccess: 1}});
  store.set("users/ana", {displayName: "Ana Example", email: "typed@example.com", phone: "+15555550199", taxiCity: "Madrid", residenceCountry: "ES", uiLanguage: "es", stripeCustomerId: "cus_x"});
  store.set("users/boss", {displayName: "Boss"});
  for (const uid of ["boss", "other"]) store.set(`sos2faSessions/s-${uid}`, {uid, via: "passkey", createdAt: stamp(Date.now())});
}
const ASK = {patronUid: "ana", groups: ["contact", "address"], reason: "help", note: "Your booking doesn't load."};
const ask = (more = {}) => run("createDataAccessRequest", "boss", {...ASK, ...more}).then(result => result.request);
const answer = (id, allowed, more = {}) => run("answerDataAccessRequest", "ana", {id, allowed, textVersion: core.TEXT_VERSION, ...more});

test("nothing opens without a yes, and only what the patron ticked opens", async () => {
  setUp();
  const {id} = await ask();
  await refused(run("openDataAccess", "boss", {id}), "not_allowed");
  await answer(id, ["contact", "signIn"]);
  const {details, openUntilMs} = await run("openDataAccess", "boss", {id});
  assert.deepEqual(Object.keys(details), ["contact"], "address wasn't ticked and signIn wasn't asked for");
  assert.deepEqual(details.contact, {displayName: "Ana Example", email: "typed@example.com", phone: "+15555550199"});
  assert.ok(openUntilMs <= Date.now() + 15 * MINUTE);
  assert.equal((await run("checkDataAccess", "boss", {id})).open, true);
});

test("a no, silence, a stop and the end of the 24 hours all close it", async () => {
  setUp();
  const {id} = await ask();
  assert.equal((await answer(id, [])).request.state, "refused");
  await refused(run("openDataAccess", "boss", {id}), "not_allowed");
  await refused(answer(id, ["contact"]), "answered");
  await refused(ask(), "said_no");

  setUp();
  const silent = await ask();
  store.get(`dataAccessRequests/${silent.id}`).answerByMs = Date.now() - 1;
  await refused(answer(silent.id, ["contact"]), "answered");

  setUp();
  const stopped = await ask();
  await answer(stopped.id, ["contact"]);
  await run("openDataAccess", "boss", {id: stopped.id});
  assert.equal((await run("stopDataAccess", "ana", {id: stopped.id})).request.state, "stopped");
  assert.equal((await run("checkDataAccess", "boss", {id: stopped.id})).open, false, "the open page learns it at the next check");
  await refused(run("openDataAccess", "boss", {id: stopped.id}), "not_allowed");

  setUp();
  const old = await ask();
  await answer(old.id, ["contact"]);
  store.get(`dataAccessRequests/${old.id}`).consentUntilMs = Date.now() - 1;
  await refused(run("openDataAccess", "boss", {id: old.id}), "not_allowed");
});

test("only the patron answers, and only the person who asked opens", async () => {
  setUp();
  const {id} = await ask();
  for (const uid of ["boss", "eve"]) await refused(run("answerDataAccessRequest", uid, {id, allowed: ["contact"], textVersion: core.TEXT_VERSION}), "no_request");
  await assert.rejects(run("answerDataAccessRequest", "", {id, allowed: ["contact"]}), {code: "unauthenticated"});
  await refused(answer(id, ["contact"], {textVersion: "older"}), "reload");
  await answer(id, ["contact"]);
  await refused(run("openDataAccess", "other", {id}), "no_request");
  await assert.rejects(run("openDataAccess", "ana", {id}), {code: "permission-denied"});
  await refused(run("stopDataAccess", "eve", {id}), "no_request");
  await refused(ask({patronUid: "boss"}), "own_account");
});

test("an opening needs a passkey unlock from the last 15 minutes, and an AI agent is refused", async () => {
  setUp();
  const {id} = await ask();
  await answer(id, ["contact"]);
  const session = store.get("sos2faSessions/s-boss");
  session.via = "code";
  await refused(run("openDataAccess", "boss", {id}), "needs_passkey");
  Object.assign(session, {via: "passkey", createdAt: stamp(Date.now() - 16 * MINUTE)});
  await refused(run("openDataAccess", "boss", {id}), "needs_passkey");
  session.createdAt = stamp(Date.now());
  await refused(run("openDataAccess", "boss", {id, clientKind: "agent"}), "no_ai");
  await refused(run("createDataAccessRequest", "boss", {...ASK, clientKind: "agent"}), "no_ai");
  assert.equal(audits("data_access.open").length, 0);
  assert.equal(audits("data_access.open.denied").length, 1);
});

test("a second look inside the 15 minutes doesn't make them longer; a new opening is logged and told to the patron", async () => {
  setUp();
  const {id} = await ask();
  await answer(id, ["contact"]);
  const first = await run("openDataAccess", "boss", {id});
  assert.equal((await run("openDataAccess", "boss", {id})).openUntilMs, first.openUntilMs);
  assert.equal(audits("data_access.open").length, 1);
  store.get(`dataAccessRequests/${id}`).openUntilMs = Date.now() - 1;
  await run("openDataAccess", "boss", {id});
  assert.equal(audits("data_access.open").length, 2);
  const inbox = only("inboxNotifications/").filter(row => row.type === "dataAccessOpened");
  assert.equal(inbox.length, 2);
  assert.equal(inbox[0].title, TEXT.es.openedTitle, "in the patron's language");
  const [mine] = (await run("myDataAccessRequests", "ana")).requests;
  assert.equal(mine.openedAtMs.length, 2);
  assert.equal(JSON.stringify(mine).includes("boss"), false, "the patron isn't given the staff member's account");
});

test("no detail is written to the request, the log, the Inbox or the notice", async () => {
  setUp();
  const {id} = await ask();
  await answer(id, ["contact", "address"]);
  await run("openDataAccess", "boss", {id});
  const written = JSON.stringify([...only("dataAccessRequests/"), ...only("inboxNotifications/"), ...audits("data_access.open"), ...audits("data_access.answer"), ...audits("data_access.request")]);
  for (const secret of ["Ana Example", "typed@example.com", "ana@example.com", "5555550", "Madrid", "cus_x"]) assert.equal(written.includes(secret), false, secret);
  assert.equal(written.includes(ASK.note), true, "the reason stays on the request");
  assert.equal(JSON.stringify(only("featureServiceAuditLogs/")).includes(ASK.note), false, "and out of the log");
});

test("the message has no link, code, name or reason; nothing is sent while the sender is the stand-in", async () => {
  setUp();
  const {notice} = await ask();
  assert.deepEqual(notice, {channel: "email", sender: "stand-in", sent: false});
  setUp();
  assert.equal((await ask({channel: "sms"})).notice.channel, "sms");
  for (const [lang, words] of Object.entries(TEXT)) {
    assert.deepEqual(Object.keys(words), Object.keys(TEXT.en), lang);
    assert.doesNotMatch(Object.values(words).join(" "), /https?:|www\.|\.html|\{/, lang);
  }
  assert.equal(Object.keys(TEXT).length, 11);
  assert.equal(textFor({uiLanguage: "constructor"}), TEXT.en);
});

test("contacts come from the confirmed sign-in, and a stopped number isn't texted", async () => {
  setUp();
  const {email, emailVerified, phoneNumber} = ACCOUNTS.ana;
  try {
    ACCOUNTS.ana.emailVerified = false;
    assert.equal((await ask()).notice.channel, "sms", "an unconfirmed address isn't used");
    setUp();
    ACCOUNTS.ana.phoneNumber = "";
    assert.equal((await ask()).notice.channel, "", "the Inbox row is still there");
    assert.equal(only("inboxNotifications/").length, 1);
  } finally { Object.assign(ACCOUNTS.ana, {email, emailVerified, phoneNumber}); }
});

test("nobody can be worn down: one open request, and three in seven days", async () => {
  setUp();
  const {id} = await ask();
  await refused(ask(), "already_open");
  await run("stopDataAccess", "boss", {id});
  const now = Date.now();
  const row = (daysAgo, more = {}) => ({status: "stopped", createdAtMs: now - daysAgo * 24 * HOUR, answeredAtMs: now - daysAgo * 24 * HOUR, ...more});
  assert.equal(core.askBlock([row(2), row(3)], now), "");
  assert.equal(core.askBlock([row(2), row(3), row(4)], now), "too_many");
  assert.equal(core.askBlock([row(8), row(9), row(10)], now), "");
  for (const bad of [{groups: []}, {groups: ["chats"]}, {reason: "curious"}, {note: "short"}]) await refused(ask(bad), "incomplete");
});

test("off closes everything, also a yes that was already given; Test stage leaves patrons out", async () => {
  setUp();
  const {id} = await ask();
  await answer(id, ["contact"]);
  store.get("featureServices/dataAccess").IsFeatureEnabled = 0;
  await refused(run("openDataAccess", "boss", {id}), "unavailable");
  setUp({stage: {IsFeatureEnabled: 1, IsTestFeature: 1, IsTestOnly: 1}});
  await refused(ask(), "unavailable");
  store.clear();
  store.set("users/ana", {});
  await refused(ask(), "unavailable");
});

test("deletion ends access, drops the written reason and leaves the record 90 days; export has it all", async () => {
  setUp();
  const {id} = await ask();
  await answer(id, ["contact"]);
  await run("openDataAccess", "boss", {id});
  const {eraseDataAccess, exportDataAccess} = fns.__dataAccessHelpers;
  const [exported] = (await exportDataAccess("ana")).requests;
  assert.equal(exported.note, ASK.note);
  assert.equal(exported.openedAtMs.length, 1);
  await eraseDataAccess("ana");
  const row = store.get(`dataAccessRequests/${id}`);
  assert.equal(row.note, undefined);
  assert.equal(row.status, "stopped");
  assert.ok(row.expireAt.toMillis() <= Date.now() + core.ERASED_KEEP_MS);
  await refused(run("openDataAccess", "boss", {id}), "not_allowed");
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /eraseDataAccess\(uid\)/);
  assert.match(dsar, /exportDataAccess\(uid\)/);
  assert.match(dsar, /erased\.dataAccess\?\.error/);
  assert.match(read("firestore.rules"), /match \/dataAccessRequests\/\{id\} \{ allow read, write: if false; \}/);
});

test("flags: worked out from the label, missing counts as closed, AI never passes", () => {
  assert.deepEqual(dc.ACCESS_FLAGS, ["noAccessByAI", "noAccessByStaff"]);
  const email = dc.fieldRow("users", "email");
  assert.deepEqual(dc.accessFlags(email), {noAccessByAI: 1, noAccessByStaff: 1});
  assert.equal(dc.mayOpen(email, {who: "staff"}), false);
  assert.equal(dc.mayOpen(email, {who: "staff", consent: true}), true);
  assert.equal(dc.mayOpen(email, {who: "ai", consent: true}), false, "a patron's yes is never for an AI agent");
  assert.deepEqual(dc.accessFlags(null), {noAccessByAI: 1, noAccessByStaff: 1});
  assert.equal(dc.mayOpen({classificationLevel: "secret"}, {who: "staff", consent: true}), false);
});

test("release check: a flag can't go from 1 to 0 without a new approval", () => {
  const saved = JSON.parse(read("functions/access-flags.json"));
  assert.deepEqual(saved.flags, dc.accessFlagList(), "run node scripts/check-access-flags.js --write after changing the register");
  assert.equal(saved.flags["users.email"], "11");
  const before = {approvals: [], flags: {"users.email": "11", "users.city": "10"}};
  const looser = {flags: {"users.email": "10", "users.city": "10", "users.new": "00"}};
  assert.deepEqual(loosened(before, looser), [{name: "users.email", flag: "noAccessByStaff"}]);
  const yes = {name: "users.email", flag: "noAccessByStaff", approvedOn: "2027-01-31", why: "made up"};
  assert.deepEqual(loosened(before, {...looser, approvals: [yes]}), []);
  assert.equal(loosened({...before, approvals: [yes]}, {...looser, approvals: [yes]}).length, 1, "an old approval doesn't count twice");
  assert.deepEqual(loosened(before, {flags: {"users.email": "11", "users.city": "11"}}), [], "closing one needs nobody");
  assert.match(read(".github/workflows/functions-ci.yml"), /check-access-flags\.js/);
});

test("senders: chosen by name, secrets only for the chosen one, and the address never comes back or into the log", async () => {
  assert.deepEqual(notices.secretNames({}), []);
  assert.deepEqual(notices.secretNames({FLOQR_NOTICE_EMAIL: "twilio"}), ["SENDGRID_API_KEY"]);
  assert.throws(() => notices.chosen("email", {FLOQR_NOTICE_EMAIL: "pigeon"}));
  const calls = [];
  const env = {FLOQR_NOTICE_EMAIL: "microsoft365"};
  const reply = {ok: true, json: async () => ({access_token: "made-up"})};
  const message = {channel: "email", to: "ana@example.com", subject: "S", body: "B", kind: "k"};
  const options = {env, secret: name => name.toLowerCase(), fetchFn: async (url, init) => { calls.push({url, init}); return reply; }};
  assert.deepEqual(await notices.sendNotice(message, options), {channel: "email", sender: "microsoft365", sent: true});
  assert.match(calls[1].url, /graph\.microsoft\.com\/v1\.0\/users\/m365_sender\/sendMail$/);
  assert.equal(JSON.parse(calls[1].init.body).saveToSentItems, false);
  const warnings = [];
  const {warn} = console;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    const failed = await notices.sendNotice(message, {...options, fetchFn: async () => { throw new Error("refused for ana@example.com +15555550101"); }});
    assert.deepEqual(failed, {channel: "email", sender: "microsoft365", sent: false});
  } finally { console.warn = warn; }
  assert.doesNotMatch(warnings.join(" "), /ana@|5555550/);
});

test("stages: Off, Test, Beta, Production; Test is for Master Admins only", () => {
  const boss = {isMasterAdmin: true};
  const tester = {isBetaTester: true, betaFeatures: {mingl: 1}};
  const row = (IsFeatureEnabled, IsTestFeature, IsTestOnly) => features.normalizeFeature("mingl", {IsFeatureEnabled, IsTestFeature, IsTestOnly});
  const sees = feature => [boss, tester, {}].map(viewer => features.canAccessFeature(feature, viewer));
  assert.equal(features.featureState(row(1, 1, 1)), "testOnly");
  assert.deepEqual(sees(row(0, 1, 1)), [false, false, false]);
  assert.deepEqual(sees(row(1, 1, 1)), [true, false, false]);
  assert.deepEqual(sees(row(1, 1, 0)), [true, true, false]);
  assert.deepEqual(sees(row(1, 0, 1)), [true, true, true], "without IsTestFeature the third flag means nothing");
  assert.equal(row(1, 0, 1).IsTestOnly, 0);
  const reason = "testing the stage";
  assert.deepEqual(features.validateFlagChange({featureKey: "mingl", IsTestOnly: 1, reason}).next, {IsTestOnly: 1, IsTestFeature: 1});
  assert.equal(features.flagEventType(row(1, 1, 0), row(1, 1, 1)), "feature.test_only_on");
  assert.equal(features.normalizeFeature("mingl", {IsFeatureEnabled: 1, IsTestFeature: 1}).IsTestOnly, 0, "documents saved before this stay beta");
});

test("home page: Test icons say Test, and the client follows the server", async () => {
  const context = {console, URL, setTimeout, location: {origin: "https://live.example", pathname: "/"}, document: {}};
  context.window = context; context.self = context; context.globalThis = context;
  vm.runInNewContext(read("floqr-feature-services.js"), context);
  const client = context.FLOQRFeatureServices;
  const cases = [[0, 1, 1], [1, 1, 1], [1, 1, 0], [1, 0, 0], [1, 0, 1]];
  for (const [IsFeatureEnabled, IsTestFeature, IsTestOnly] of cases) {
    const raw = {IsFeatureEnabled, IsTestFeature, IsTestOnly};
    const mine = client.normalize("mingl", raw);
    const server = features.normalizeFeature("mingl", raw);
    assert.equal(client.stateOf(mine), features.featureState(server));
    for (const who of [{isMasterAdmin: true}, {isBetaTester: true, betaFeatures: {mingl: 1}}, {}]) {
      assert.equal(client.canAccess("mingl", who, {mingl: mine}), features.canAccessFeature(server, who));
    }
  }
  const link = client.linkState("mingl", {surface: "search", who: {isMasterAdmin: true}, rows: {mingl: client.normalize("mingl", {IsFeatureEnabled: 1, IsTestFeature: 1, IsTestOnly: 1})}});
  assert.equal(link.test, true);
  assert.equal(link.beta, false);
  assert.equal(features.featureState(features.normalizeFeature("dataAccess", null)), "off");
  assert.equal(client.stateOf(client.normalize("dataAccess", null)), "off");
});

test("pages: choices start unticked, wording versions match, and the details leave the page", () => {
  const patron = read("floqr-data-access.js");
  const staff = read("master-data-access.js");
  assert.ok(patron.includes(`TEXT_VERSION = "${core.TEXT_VERSION}"`));
  assert.doesNotMatch(patron, /type="checkbox"[^>]*checked/);
  for (const event of ["visibilitychange", "pagehide"]) assert.ok(staff.includes(event));
  assert.doesNotMatch(patron + staff, /localStorage|sessionStorage/);
  for (const group of core.GROUPS) assert.ok(patron.includes(`"group.${group}"`) && staff.includes(`${group}:`), group);
  for (const [, field] of Object.values(core.DETAILS).flat()) assert.ok(staff.includes(`${field}:`), field);
});
