"use strict";

/* s3.4.015 — pass lifecycle from the owner's Dec 10 email: Unused/Used/Revoked/Expired with
   Green/SkyBlue/Red/Purple, revoke, guest passes carrying the table owner, night and a QR. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./passes-core");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const NIGHT = "2026-12-12";
const BEFORE = Date.UTC(2026, 11, 13, 9);
const AFTER = Date.UTC(2026, 11, 13, 11);

test("status words and colors match the owner's spec", () => {
  assert.deepEqual(
    Object.entries(core.PASS_STATES).map(([k, v]) => [k, v.label, v.colorName]),
    [["unused", "Unused", "Green"], ["used", "Used", "SkyBlue"], ["revoked", "Revoked", "Red"], ["expired", "Expired", "Purple"]]
  );
});

test("lifecycle: active, checked in, void, and past the night", () => {
  assert.equal(core.passLifecycle({status: "active", night: NIGHT}, BEFORE).state, "unused");
  assert.equal(core.passLifecycle({status: "active", night: NIGHT}, AFTER).state, "expired");
  assert.equal(core.passLifecycle({status: "checkedIn", night: NIGHT}, AFTER).state, "used");
  assert.equal(core.passLifecycle({status: "void", night: NIGHT}, BEFORE).state, "revoked");
  assert.equal(core.passLifecycle({status: "expired"}, BEFORE).state, "expired");
  assert.equal(core.passLifecycle({status: "active"}, AFTER).state, "unused", "no night → no automatic expiry");
  assert.equal(core.passExpiresAtMs(NIGHT), Date.UTC(2026, 11, 13, 10));
  assert.equal(core.passUsable({status: "active", night: NIGHT}, BEFORE), true);
  assert.equal(core.passUsable({status: "active", night: NIGHT}, AFTER), false);
});

test("public pass carries owner, party, parent and lifecycle", () => {
  const pub = core.publicPass("pass_2", {kind: "vipGuest", status: "active", night: NIGHT, ownerName: "Don B.", partySize: 4, parentPassId: "pass_1"}, {nowMs: BEFORE});
  assert.equal(pub.ownerName, "Don B.");
  assert.equal(pub.partySize, 4);
  assert.equal(pub.parentPassId, "pass_1");
  assert.equal(pub.lifecycle.state, "unused");
  assert.equal(pub.lifecycle.color, "#1fbf5b");
  assert.ok(core.PASS_KINDS.includes("vipGuest"));
});

test("browser chip agrees with the server rule", () => {
  const {createContext, runInContext} = require("vm");
  const ctx = createContext({});
  ctx.window = ctx;
  runInContext(read("floqr-pass-status.js"), ctx);
  const ps = ctx.FLOQRPassStatus;
  for (const [row, now] of [
    [{status: "active", night: NIGHT}, BEFORE], [{status: "active", night: NIGHT}, AFTER],
    [{status: "checkedIn", night: NIGHT}, AFTER], [{status: "void"}, BEFORE]
  ]) {
    assert.equal(ps.stateOf(row, now), core.passLifecycle(row, now).state, JSON.stringify(row));
  }
  assert.equal(ps.stateOf({lifecycle: {state: "revoked"}}), "revoked");
  assert.match(ps.chip({status: "void"}), /class="floqr-pass-chip is-revoked"[^>]*>Revoked</);
  const css = read("styles.css");
  assert.match(css, /\.floqr-pass-chip\.is-unused \{ background: #1fbf5b/);
  assert.match(css, /\.floqr-pass-chip\.is-used \{ background: #4fc3f7/);
  assert.match(css, /\.floqr-pass-chip\.is-revoked \{ background: #e53935/);
  assert.match(css, /\.floqr-pass-chip\.is-expired \{ background: #8e44ad/);
});

test("server: revoke, distribute, dead passes refused, revoked stays revoked", () => {
  const src = read("functions/passes-functions.js");
  assert.match(src, /exports\.revokePass = onCall/);
  assert.match(src, /exports\.distributePass = onCall/);
  assert.match(src, /where\("parentPassId", "==", passId\)/, "revoking a table pass revokes its guest passes");
  assert.match(src, /Only the table owner can send guest passes/);
  assert.match(src, /live >= party - 1/, "guest passes are capped by party size");
  assert.match(src, /const keep = \["void", "expired"\]\.includes/, "a new QR never revives a revoked pass");
  assert.match(src, /assertPassLive\(row, \{allowUsed: false\}\);[\s\S]{0,1600}?const now = Date\.now\(\);\s*await snap\.ref\.set\(\{status: "checkedIn"/);
  assert.match(src, /table of \$\{owner\}/, "shared pass text names the table owner");
  assert.doesNotMatch(src, /This pass is not active\./, "pass page resolves every state");
  const vip = read("functions/vip-functions.js");
  assert.match(vip, /passes\.assertPassLive\(mirrored\.row\)/);
  const index = read("functions/index.js");
  assert.match(index, /revokePass: require\("\.\/passes-functions"\)\.revokePass/);
  assert.match(index, /distributePass: require\("\.\/passes-functions"\)\.distributePass/);
  const ci = read(".github/workflows/functions-ci.yml");
  assert.equal((ci.match(/^\s+distributePass \\\r?$/gm) || []).length, 2);
  assert.equal((ci.match(/^\s+revokePass \\\r?$/gm) || []).length, 2);
});

test("every pass surface shows the chip", () => {
  ["pass.html", "admin.html", "patron-portal.html", "botdee.html", "botdee-vip-popout.html"].forEach(file => {
    assert.match(read(file), /floqr-pass-status\.js/, file);
  });
  assert.match(read("pass-app.js"), /FLOQRPassStatus/);
  assert.match(read("admin-passes.js"), /data-pass-revoke/);
  assert.match(read("patron-portal-app.js"), /vaultCall\("distributePass"\)/);
  assert.match(read("botdee-smartview.js"), /data-vip-pass-chip/);
});

test("status words exist in all 11 languages", () => {
  const src = read("floqr-i18n.js");
  ["pass.state.unused", "pass.state.used", "pass.state.revoked", "pass.state.expired", "botdee.vip.passOwner"].forEach(key => {
    assert.equal(src.split("\n").filter(line => line.trim().startsWith(`"${key}":`)).length, 11, key);
  });
});

test("#230: a voided pass says why, both in Red", () => {
  const revoked = core.passLifecycle({status: "void", voidReason: "revoked"}, BEFORE);
  assert.equal(revoked.state, "revoked");
  assert.equal(revoked.label, "Revoked");
  assert.equal(revoked.color, "#e53935");
  const refunded = core.passLifecycle({status: "void", voidReason: "cancelledRefunded"}, BEFORE);
  assert.equal(refunded.state, "revoked", "still dead for every check");
  assert.equal(refunded.reason, "cancelledRefunded");
  assert.equal(refunded.label, "Cancelled and Refunded");
  assert.equal(refunded.color, "#e53935");
  assert.equal(core.passLifecycle({status: "void"}, BEFORE).label, "Revoked", "older rows read Revoked");
  assert.equal(core.publicPass("p", {status: "void", voidReason: "cancelledRefunded"}).voidReason, "cancelledRefunded");

  const {createContext, runInContext} = require("vm");
  const ctx = createContext({});
  ctx.window = ctx;
  runInContext(read("floqr-pass-status.js"), ctx);
  const ps = ctx.FLOQRPassStatus;
  assert.match(ps.chip({status: "void", voidReason: "cancelledRefunded"}), /class="floqr-pass-chip is-revoked"[^>]*data-pass-reason="cancelledRefunded"[^>]*>Cancelled and Refunded</);
  assert.match(ps.chip({lifecycle: {state: "revoked", reason: "cancelledRefunded"}}), />Cancelled and Refunded</);
  assert.match(ps.chip({status: "void", voidReason: "revoked"}), /is-revoked[^>]*>Revoked</);
  assert.equal(ps.reasonOf({status: "active"}), "");
});

test("#230: cancel, refund and no-show void the table pass and its guest passes", () => {
  const fns = read("functions/passes-functions.js");
  assert.match(fns, /async function voidPassesForReservation/);
  assert.match(fns, /where\("parentPassId", "==", doc\.id\)/);
  assert.match(fns, /voidPassesForReservation,/);
  assert.match(fns, /voidReason: "revoked", revokedAtMs/);
  // a guest pass checks its table pass and the reservation behind it
  assert.match(fns, /assertPassLive\(parent\.data\(\) \|\| \{\}\)/);
  assert.match(fns, /\["cancelled", "refunded", "noShow"\]\.includes\(resStatus\)/);
  const vip = read("functions/vip-functions.js");
  assert.match(vip, /reason: refunded \? "cancelledRefunded" : "revoked"/);
  assert.match(vip, /voidReservationPasses\(reservationId, \{reason: "revoked", byUid: uid, note: "No-show"\}\)/);
});

test("#230: guest pass voiding works against a fake Firestore", async () => {
  const docs = new Map([
    ["table", {status: "active", sourceReservationId: "res1"}],
    ["g1", {status: "active", parentPassId: "table"}],
    ["g2", {status: "checkedIn", parentPassId: "table"}],
    ["other", {status: "active", parentPassId: "elsewhere"}]
  ]);
  const ref = id => ({id, set: async patch => docs.set(id, {...docs.get(id), ...patch})});
  const fakeDb = {collection: () => ({
    doc: id => ref(id),
    where: (field, _op, value) => ({limit: () => ({get: async () => ({
      docs: [...docs].filter(([, row]) => row[field] === value).map(([id, row]) => ({id, ref: ref(id), data: () => row}))
    })})})
  })};
  const Module = require("module");
  const realLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === "firebase-admin") return {apps: [1], initializeApp() {}, firestore: Object.assign(() => fakeDb, {FieldValue: {serverTimestamp: () => 0}})};
    return realLoad.apply(this, arguments);
  };
  let helpers;
  try {
    delete require.cache[require.resolve("./passes-functions")];
    helpers = require("./passes-functions").__passesHelpers;
  } finally {
    Module._load = realLoad;
    delete require.cache[require.resolve("./passes-functions")];
  }
  const out = await helpers.voidPassesForReservation("res1", {reason: "cancelledRefunded", byUid: "club"});
  assert.deepEqual(out, {tablePass: 1, guestPasses: 1});
  assert.equal(docs.get("table").status, "void");
  assert.equal(docs.get("table").voidReason, "cancelledRefunded");
  assert.equal(docs.get("g1").status, "void");
  assert.equal(docs.get("g1").voidReason, "cancelledRefunded");
  assert.equal(docs.get("g2").status, "checkedIn", "a pass used at the door keeps its record");
  assert.equal(docs.get("other").status, "active");
});

test("#230 review: cancelling or marking no-show again retries the void; a missing table pass refuses the guest", () => {
  const vip = read("functions/vip-functions.js");
  assert.match(vip, /alreadyCancelled: 1, passesVoided/);
  assert.match(vip, /alreadyNoShow: 1, passesVoided/);
  const fns = read("functions/passes-functions.js");
  assert.match(fns, /if \(!parent\.exists\) throw new HttpsError\("failed-precondition", "This pass was revoked\."\);/);
  assert.equal(core.publicPass("p", {status: "revoked", voidReason: "cancelledRefunded"}).voidReason, "cancelledRefunded");
});

test("s3.5.071: send to friends, text, WhatsApp and email", async () => {
  const core = require("./passes-core");
  const day = 86400000;
  assert.equal(core.guestPassDeleteAtMs({expiresAtMs: 10 * day}, 0), 40 * day);
  assert.equal(core.guestPassDeleteAtMs({expiresAtMs: day}, 5 * day), 35 * day);
  const src = read("functions/passes-functions.js");
  assert.match(src, /You can only send to your FloqR friends/);
  assert.match(src, /const toUid = text\(row\.patronUid, 120\);/, "Inbox passes go only to the pass holder");
  assert.match(src, /sendSystemMail\(/);
  assert.doesNotMatch(src, /mailOutbox/);
  assert.match(src, /!!result\?\.ok && !result\?\.dryRun/);
  assert.match(read("floqr-pass-send.js"), /METHODS = \["sms", "whatsapp", "email", "friend"\]/);
  assert.match(read("pass.html"), /id="passSend" class="buttonlike hidden"/);
});

test("s3.5.071: erasure removes guest passes and strips the table pass", async () => {
  const {erasePasses} = require("./passes-privacy");
  const rows = {g: {kind: "vipGuest", issuedByUid: "u"}, t: {kind: "vipReservation", patronUid: "u", ownerName: "A"}};
  const doc = id => ({id, data: () => rows[id], ref: {delete: async () => { delete rows[id]; }, set: async patch => Object.assign(rows[id], patch)}});
  const removed = [];
  const db = {collection: name => ({
    doc: id => ({delete: async () => { removed.push(`${name}/${id}`); }}),
    where: (field, _op, uid) => ({limit: () => ({get: async () => ({docs: Object.keys(rows).filter(id => rows[id][field] === uid).map(doc)})})})
  })};
  assert.deepEqual(await erasePasses(db, "u"), {deleted: 1, anonymised: 1});
  assert.equal(rows.t.ownerName, "");
  assert.equal(rows.t.status, "void");
  assert.deepEqual(removed, ["passGroups/u"], "saved groups go with the account");
});
