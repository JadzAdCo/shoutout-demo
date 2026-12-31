/* Master Admin's older screens while the data access switch is on (ADR 0069, step 2). Every person here is made up. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {store, admin} = require("./test-support/memory-firestore");
const core = require("./admin-screens-core");
const fns = require("./admin-screens-functions");
const unifier = require("./account-unifier-functions");
const ages = require("./age-review-functions");
const features = require("./feature-services-functions");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const PRIVATE = ["Ana", "Example", "ana@example.com", "5555550101", "Gran Via", "secret words", "0199"];
const clean = value => PRIVATE.forEach(word => assert.ok(!JSON.stringify(value).includes(word), `${word} is in ${JSON.stringify(value)}`));
const ACCOUNT = {uid: "anaAccountId000000000001", email: "ana@example.com", phoneNumber: "+15555550101", customClaims: {}, providerData: [], emailVerified: true};
const notFound = () => Promise.reject(Object.assign(new Error("none"), {code: "auth/user-not-found"}));
admin.auth = () => ({
  getUser: async uid => (uid === ACCOUNT.uid ? ACCOUNT : notFound()),
  getUserByEmail: async email => (email === ACCOUNT.email ? ACCOUNT : notFound()),
  getUserByPhoneNumber: async phone => (phone === ACCOUNT.phoneNumber ? ACCOUNT : notFound())
});
const run = (fn, data = {}, token = {masterAdmin: true}, headers = {}) => fn.run({data, auth: token && {uid: "boss", token}, rawRequest: {headers}});
const list = (name, more = {}) => run(fns.adminScreenList, {list: name, ...more});
const refused = (promise, code) => assert.rejects(promise, error => { assert.equal(error.code, code); return true; });

function setUp(on = 1) {
  store.clear();
  store.set("featureServices/dataAccess", {IsFeatureEnabled: on, IsTestFeature: 1, IsTestOnly: 1});
  store.set(`users/${ACCOUNT.uid}`, {displayName: "Ana Example", firstName: "Ana", email: "ana@example.com", phone: "+15555550101", phoneE164: "+15555550101", floqrHandle: "@nightowl", taxiStreetName: "Gran Via", city: "Madrid", requestedRoles: ["DJ", "ana@example.com"], profileCompleted: true, status: "active", ageBand: "over21", aFieldAddedLater: "secret words"});
  store.set("users/twin", {displayName: "Ana Example", email: "ana@example.com", floqrHandle: "ana@example.com", city: "Madrid"});
  store.set("systemMailLogs/m1", {to: ["ana@example.com"], subject: "Ana, secret words", textBody: "secret words", htmlBody: "secret words", requestHeaders: {to: "ana@example.com"}, kind: "receipt", status: "failed", error: "550 <ana@example.com> unknown", events: [{event: "bounce", email: "ana@example.com", reason: "no ana@example.com here"}], createdAtMs: 5});
  store.set("twilioSmsLogs/t1", {to: "+15555550101", body: "secret words", diagnostic: {body: "secret words"}, status: "failed", error: "Bad number +1 555 555 0101", clubLocationId: "club1", createdAtMs: 5});
  store.set("paymentLedger/p1", {amountCents: 500, clubLocationId: "club1", patronEmail: "ana@example.com", customerName: "Ana Example", itemName: "ShoutOut", paidAt: admin.firestore.Timestamp.fromMillis(9000)});
  store.set("serviceOrders/o1", {ownerUid: ACCOUNT.uid, customerEmail: "ana@example.com", shippingAddress: {street: "Gran Via"}, amountCents: 700, paymentStatus: "paid"});
  store.set("pickupRequests/r1", {pickup: "Gran Via", booking: {mode: "onDemand", guest: "Ana"}, provider: "Taxi"});
  store.set(`betaTesters/${ACCOUNT.uid}`, {status: "active", IsBetaTester: 1, features: {mingl: 1}, emailMasked: "a***@example.com"});
  store.set("betaInvites/i1", {status: "pending", inviteId: "i1", targetUid: ACCOUNT.uid, targetName: "Ana Example"});
}

test("off, or not a Master Admin, or an AI agent: nothing is served", async () => {
  setUp(0);
  await refused(list("people"), "failed-precondition");
  setUp();
  await refused(run(fns.adminScreenList, {list: "people"}, {email: "x@example.com", email_verified: true}), "permission-denied");
  await refused(run(fns.adminScreenList, {list: "people"}, null), "permission-denied");
  await refused(run(fns.adminScreenList, {list: "people", clientKind: "agent"}), "permission-denied");
  await refused(run(fns.adminFindPerson, {query: "ana@example.com"}, {}), "permission-denied");
  await refused(list("constructor"), "invalid-argument");
  await refused(list("users"), "invalid-argument");
});

test("every list leaves out names, contact details, places and message text", async () => {
  setUp();
  for (const name of Object.keys(core.LISTS)) clean(await list(name));
  clean(await list("people", {uids: [ACCOUNT.uid, "twin", "none", "a/b"]}));
});

test("the screens keep what their jobs need", async () => {
  setUp();
  const [row, twin] = (await list("people", {uids: [ACCOUNT.uid, "twin"]})).rows;
  assert.equal(row.displayName, "@nightowl");
  assert.deepEqual([row.profileCompleted, row.status, row.requestedRoles[0]], [true, "active", "DJ"]);
  assert.equal(twin.displayName, "Account twin", "an email used as a handle isn't shown");
  const [mail] = (await list("mail")).rows;
  assert.deepEqual([mail.status, mail.kind, mail.to, mail.events[0].event], ["failed", "receipt", ["a***@example.com"], "bounce"]);
  const [text] = (await list("twilioSmsLogs", {clubLocationId: "club1"})).rows;
  assert.deepEqual([text.status, text.toMasked], ["failed", "***01"]);
  assert.equal((await list("twilioSmsLogs", {clubLocationId: "other"})).rows.length, 0);
  assert.deepEqual((({amountCents, paidAt}) => ({amountCents, paidAt}))((await list("payments")).rows[0]), {amountCents: 500, paidAt: {seconds: 9}});
  assert.equal((await list("orders")).rows[0].ownerUid, ACCOUNT.uid, "the buyer still gets the shipping message");
  assert.equal((await list("pickups")).rows[0].booking.mode, "onDemand");
  (await list("unpaid")).rows.forEach(row => assert.equal(row.paymentStatus, "unpaid"));
});

test("finding someone needs the full email, number, handle or ID, and is on record without it", async () => {
  setUp();
  for (const query of ["ana@example.com", "+1 555 555 0101", "@nightowl", ACCOUNT.uid]) {
    const {rows} = await run(fns.adminFindPerson, {query});
    assert.ok(rows.some(row => row.uid === ACCOUNT.uid), query);
    clean(rows);
  }
  for (const query of ["Ana Example", "example.com", "a", ""]) assert.deepEqual((await run(fns.adminFindPerson, {query})).rows, [], query);
  const logged = [...store.keys()].filter(key => key.startsWith("featureServiceAuditLogs/")).map(key => store.get(key)).filter(row => row.eventType === "admin_screens.find");
  assert.ok(logged.length >= 4);
  logged.forEach(row => clean(row.detail));
});

test("totals leave out small groups", () => {
  const people = [...Array(6)].map(() => ({city: "Madrid", marketingConsent: true})).concat([{city: "Tinyville", analyticsConsent: true, country: "ana@example.com"}]);
  const out = core.summary(people, 90);
  assert.equal(out.total, 90);
  assert.deepEqual(out.tops.City, [{value: "Madrid", n: 6}]);
  assert.deepEqual([out.marketing, out.analytics, out.publicProfiles], [6, null, 0]);
});

test("merge, beta search and age review follow the switch", async () => {
  setUp();
  const preview = await run(unifier.previewPatronAccountMerge, {survivorUid: ACCOUNT.uid, duplicateUid: "twin"});
  clean(preview);
  assert.equal(preview.same.email, true);
  clean(await run(unifier.lookupPatronAccounts, {query: "ana@example.com"}));
  clean(await run(ages.listAgeReviews, {lookup: "ana@example.com"}));
  store.get(`users/${ACCOUNT.uid}`).ageReview = {status: "pending", requestedAtMs: 1};
  assert.equal((await run(ages.listAgeReviews)).rows[0].email, "ana@example.com", "a patron who asked for a review gave these details for it");

  setUp(0);
  assert.equal((await run(unifier.lookupPatronAccounts, {query: "ana@example.com"})).people[0].email, "ana@example.com");
  assert.equal((await run(ages.listAgeReviews, {lookup: "ana@example.com"})).rows[0].email, "ana@example.com");
  assert.equal(typeof features.findBetaPatron.run, "function");
});

function page({on, answer, fail}) {
  const calls = [];
  const window = {firebase: {
    firestore: () => ({collection: () => ({doc: () => ({get: async () => ({exists: true, data: () => ({IsFeatureEnabled: on})})})})}),
    app: () => ({functions: () => ({httpsCallable: name => async data => { calls.push([name, data]); if (fail) throw Object.assign(new Error("no"), {code: fail}); return {data: answer}; }})})
  }};
  vm.runInNewContext(read("floqr-admin-screens.js"), {window, console});
  return {api: window.FLOQRAdminScreens, calls};
}

test("a page uses its own route while off, the server's while on, and never falls back to patron records", async () => {
  const off = page({on: 0});
  assert.equal(await off.api.rows("people", () => "direct"), "direct");
  assert.equal((await off.api.find("ana@example.com")).length, 0);
  assert.equal(off.calls.length, 0);
  const on = page({on: 1, answer: {rows: [1]}});
  assert.deepEqual(await on.api.rows("people", () => assert.fail("direct route used")), [1]);
  await assert.rejects(page({on: 1, fail: "functions/internal"}).api.rows("people", () => assert.fail("direct route used")));
  await assert.rejects(page({on: 1, fail: "functions/permission-denied"}).api.rows("people", () => assert.fail("direct route used")));
  assert.equal(await page({on: 1, fail: "functions/permission-denied"}).api.rows("payments", () => "venue", {clubLocationId: "club1"}), "venue");
});

test("the pages load the helper before they use it, and the deploy tag covers the change", () => {
  for (const [file, first] of [["master-admin.html", "entity-management.js"], ["admin.html", "admin-app.js"]]) {
    const html = read(file);
    assert.ok(html.indexOf("floqr-admin-screens.js") > 0 && html.indexOf("floqr-admin-screens.js") < html.indexOf(`./${first}?`), file);
  }
  const ci = read(".github/workflows/functions-ci.yml");
  const block = ci.slice(ci.indexOf("grep -q '\\[firebase-deploy-data-access\\]'")).split("\n          fi")[0];
  for (const name of [...Object.keys(fns), "findBetaPatron", "lookupPatronAccounts", "previewPatronAccountMerge", "listAgeReviews", "offboardEntity"]) assert.match(block, new RegExp(`\\b${name}\\b`));
});

test("a new log entry holds the account ID and no contact details", async () => {
  const saved = [];
  const box = {console: {info() {}, warn() {}, error() {}}, navigator: {userAgent: "x"}, location: {href: "https://floqr.app/a.html?email=ana%40example.com&t=1"}, sessionStorage: {getItem: () => "s", setItem() {}}, addEventListener() {}, document: {addEventListener() {}}};
  box.window = box;
  box.firebase = {auth: () => ({currentUser: {uid: "u1", email: "ana@example.com"}}), firestore: Object.assign(() => ({collection: () => ({add: async row => { saved.push(row); return {id: "1"}; }})}), {FieldValue: {serverTimestamp: () => 0}}), apps: [1]};
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require("node:path").join(__dirname, "../floqr-logger.js"), "utf8"), box);
  await box.FLOQRLog.write({level: "error", category: "test", message: "No account for ana@example.com or +1 555 555 0101 at 1798723793743", details: {to: "ana@example.com", club: "Club One", at: "2026-12-31 13:10"}});
  assert.equal(saved.length, 1);
  assert.equal(saved[0].uid, "u1");
  assert.doesNotMatch(JSON.stringify(saved), /ana|example\.com|0101/);
  assert.match(saved[0].message, /1798723793743/);
  assert.equal(saved[0].details.club, "Club One");
  assert.equal(saved[0].details.at, "2026-12-31 13:10");
});

test("a payment log entry holds no contact details either", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "commerce-functions.js"), "utf8");
  const block = src.slice(src.indexOf("const maskContacts"), src.indexOf("appLogs write failed"));
  assert.doesNotMatch(block, /entry\.email/);
  const mask = require("node:vm").runInNewContext(`${block.slice(0, block.indexOf("async function"))}; maskContacts`);
  assert.equal(mask("Card refused for ana@example.com, +1 555 555 0101, order o_1798723793743"), "Card refused for [email], [number], order o_1798723793743");
  assert.equal(mask(undefined), "");
});
