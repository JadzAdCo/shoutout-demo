/* Age reviews (s3.5.079): patron request, Master Admin reset / decline, wiring, governance. ADR docs/adr/0034-age-review.md */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const core = require("./age-review-core");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

const DELETE = {__delete: true};
function loadCallables(users, emails = {}) {
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const put = (uid, v) => {
    const row = {...(users[uid] || {})};
    for (const [k, val] of Object.entries(v)) { if (val === DELETE) delete row[k]; else row[k] = val; }
    users[uid] = row;
  };
  const ref = id => ({uid: id, get: async () => ({exists: !!users[id], data: () => users[id]})});
  const dbObj = {
    collection: () => ({doc: ref, where: () => ({limit: () => ({get: async () => ({docs: Object.entries(users).filter(([, u]) => u.ageReview?.status === "pending").map(([id, u]) => ({id, data: () => u}))})})})}),
    runTransaction: async fnTx => fnTx({get: async r => ({exists: !!users[r.uid], data: () => users[r.uid]}), set: (r, v) => put(r.uid, v)})
  };
  const firestore = () => dbObj;
  firestore.FieldValue = {delete: () => DELETE, serverTimestamp: () => 1};
  const stubs = {
    "firebase-admin": {apps: [1], firestore, initializeApp() {}, auth: () => ({getUserByEmail: async e => { if (!emails[e]) throw new Error("none"); return {uid: emails[e]}; }})},
    "firebase-functions/v2/https": {onCall: (_o, h) => h, HttpsError}
  };
  const real = Module._load;
  Module._load = function (request, ...rest) { return stubs[request] || real.call(this, request, ...rest); };
  for (const f of ["./age-gate-functions", "./age-review-functions"]) delete require.cache[require.resolve(f)];
  try { return require("./age-review-functions"); } finally { Module._load = real; }
}
const asUser = (uid, data) => ({auth: {uid, token: {}}, data});
const asMaster = data => ({auth: {uid: "admin1", token: {masterAdmin: true}}, data});
const REASON = "Verified by FLOQR by video call";

test("a patron who is under the minimum can ask FLOQR for a review, once at a time", async () => {
  const users = {pat1234: {countryCode: "US", ageBand: "under18", ageYears: 0, ageBandSetAtMs: Date.now()}};
  const fns = loadCallables(users);
  assert.deepEqual(await fns.requestAgeReview(asUser("pat1234")), {status: "pending"});
  assert.equal(users.pat1234.ageReview.status, "pending");
  assert.equal(users.pat1234.ageBand, "under18"); // asking changes nothing about the age
  await fns.requestAgeReview(asUser("pat1234")); // a second ask does not throw or duplicate
  assert.equal(users.pat1234.ageReview.history.length, 1);
});

test("a patron who is allowed, or has no age on record, cannot open a review", async () => {
  const users = {adult12: {countryCode: "US", ageBand: "18+", ageBandSetAtMs: 1}, fresh12: {countryCode: "US"}};
  const fns = loadCallables(users);
  await assert.rejects(fns.requestAgeReview(asUser("adult12")), /not_blocked/);
  await assert.rejects(fns.requestAgeReview(asUser("fresh12")), /not_blocked/);
  await assert.rejects(fns.requestAgeReview({data: {}}), /Sign in/);
});

test("Master Admin reset clears the age so the patron is asked again, and is audited", async () => {
  const users = {pat1234: {countryCode: "US", ageBand: "under18", ageYears: 0, ageBandSetAtMs: Date.now(), ageReview: core.requested(null, 100)}};
  const fns = loadCallables(users);
  await assert.rejects(fns.resetPatronAge(asMaster({uid: "pat1234", reason: REASON})), /Confirm that FLOQR verified/);
  await assert.rejects(fns.resetPatronAge(asMaster({uid: "pat1234", reason: "short", verified: true})), /reason/);
  await assert.rejects(fns.resetPatronAge(asUser("pat1234", {uid: "pat1234", reason: REASON, verified: true})), /Master Admin/);
  assert.deepEqual(await fns.resetPatronAge(asMaster({uid: "pat1234", reason: REASON, verified: true})), {ok: true, action: "reset"});
  const u = users.pat1234;
  assert.equal("ageBand" in u, false);
  assert.equal("ageYears" in u, false);
  assert.equal("ageBandSetAtMs" in u, false);
  assert.equal(u.ageReview.status, "reset");
  assert.equal(u.ageReview.resolvedByUid, "admin1");
  assert.equal(u.ageReview.history.at(-1).reason, REASON);
  assert.equal(u.countryCode, "US"); // nothing else on the record is touched
});

test("a reset with no age on record is refused, and decline keeps the age", async () => {
  const users = {fresh12: {}, pat1234: {ageBand: "under18", ageYears: 0, ageBandSetAtMs: Date.now(), ageReview: core.requested(null, 100)}};
  const fns = loadCallables(users);
  await assert.rejects(fns.resetPatronAge(asMaster({uid: "fresh12", reason: REASON, verified: true})), /no_age_on_record/);
  await fns.declineAgeReview(asMaster({uid: "pat1234", reason: "Could not verify the patron"}));
  assert.equal(users.pat1234.ageBand, "under18");
  assert.equal(users.pat1234.ageReview.status, "declined");
  // a declined patron must wait a day before asking again
  await assert.rejects(fns.requestAgeReview(asUser("pat1234")), /declined_recently/);
  users.pat1234.ageReview.resolvedAtMs = Date.now() - core.REREQUEST_MS - 1000;
  assert.deepEqual(await fns.requestAgeReview(asUser("pat1234")), {status: "pending"});
});

test("the list shows pending requests, or one patron by email or id, to Master Admin only", async () => {
  const users = {pat1234: {email: "p@example.com", ageBand: "under18", ageYears: 0, ageReview: core.requested(null, 100)}, other12: {email: "o@example.com", ageBand: "18+"}};
  const fns = loadCallables(users, {"o@example.com": "other12"});
  await assert.rejects(fns.listAgeReviews(asUser("pat1234", {})), /Master Admin/);
  assert.deepEqual((await fns.listAgeReviews(asMaster({}))).rows.map(r => r.uid), ["pat1234"]);
  assert.deepEqual((await fns.listAgeReviews(asMaster({lookup: "o@example.com"}))).rows.map(r => r.uid), ["other12"]);
  assert.match((await fns.listAgeReviews(asMaster({lookup: "nobody@example.com"}))).note, /No patron/);
});

test("history keeps only the last events, and reasons are plain short text", () => {
  let r = null;
  for (let i = 0; i < 9; i += 1) r = core.requested(r, i);
  assert.equal(r.history.length, core.HISTORY_MAX);
  assert.equal(core.clean("a\u0000b\n" + "x".repeat(999), 300).length, 300);
  assert.equal(core.validateResolve({uid: "bad uid!", reason: REASON, verified: true}, "reset").errors.length, 1);
});

test("the client block, Master Admin tab, callable lists, rules and governance are wired", () => {
  assert.match(read("master-admin.html"), /data-panel="ageReviews"/);
  assert.match(read("master-admin.html"), /<section id="ageReviews" class="admin-panel-section">/);
  assert.match(read("master-admin-app.js"), /panelId === "ageReviews"[\s\S]{0,80}FLOQRMasterAgeReviews\?\.mount/);
  assert.match(read("master-admin.html"), /master-age-reviews\.js/);
  for (const page of ["index.html", "translate.html", "botdee-portrait.html"]) assert.match(read(page), /floqr-age-review\.js/);
  assert.match(read("floqr-age-gate.js"), /FLOQRAgeReview\.paint/);
  assert.match(read("floqr-profile-age.js"), /FLOQRAgeReview\.paint/);
  assert.match(read("functions/index.js"), /age-review-functions/);
  const ci = read(".github/workflows/functions-ci.yml");
  for (const name of ["requestAgeReview", "listAgeReviews", "resetPatronAge", "declineAgeReview"]) assert.match(ci, new RegExp(name));
  assert.equal((read("firestore.rules").match(/"ageReview"/g) || []).length, 2); // members cannot write it themselves
  assert.match(read("functions/data-classification-core.js"), /"ageReview"/);
  assert.match(read("floqr-data-classification.js"), /"ageReview"/);
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /ageReview/);
  assert.match(read("privacy.html"), /data-i18n="pg\.privacy\.ageReview"/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "docs/adr/0034-age-review.md")));
  assert.doesNotMatch(read("docs/adr/0033-profile-age-setting.md"), /Counsel should confirm/);
});

test("the client block shows a request button, a waiting note, or a decline note", () => {
  const win = {};
  new Function("window", read("floqr-age-review.js"))(win);
  const {plan} = win.FLOQRAgeReview;
  assert.deepEqual(plan(null), {note: "", canAsk: true});
  assert.deepEqual(plan({status: "pending"}), {note: "pending", canAsk: false});
  assert.deepEqual(plan({status: "declined"}), {note: "declined", canAsk: true});
});
