/* Receipt retention + tokenization on account deletion (s3.4.033). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const rr = require("./receipt-retention-core");
const retention = require("./privacy-retention");
const {FV, fakeDb} = require("./fake-firestore.test-helper");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = Date.parse("2026-12-11T12:00:00Z");
const TS = {fromMillis: ms => ({ms})};
const TOKEN = `ptk_${"ab".repeat(16)}`;
const fixedBytes = n => Buffer.alloc(n, 0xab);

const RECEIPT_BODY = [
  "Your paid ShoutOut receipt is ready.",
  "",
  "Service: Birthday ShoutOut",
  "Reference: SO-123",
  "Venue: Club One",
  "Paid at: 2026-01-10T20:00:00Z",
  "Invoice: INV-9",
  "Total: $20.00",
  "Card: Visa •••• 4242",
  "Checkout IP: 203.0.113.7",
  "Approx. location: Washington, DC",
  "Stripe payment: pi_123",
  "\nOpen: https://example.test/r/1"
].join("\n");

test("policy: Firestore doc wins, then env, then the 7-year placeholder; bad values are ignored with a warning", () => {
  assert.deepEqual(rr.resolvePolicy({receiptRetentionYears: 10, confirmedBy: "accountant", confirmedAt: "2026-12-12"}, {FLOQR_RECEIPT_RETENTION_YEARS: "6"}),
    {receiptRetentionYears: 10, source: "firestore", confirmed: true, warnings: []});
  assert.equal(rr.resolvePolicy({receiptRetentionYears: 10}, {}).confirmed, false, "not confirmed until confirmedBy + confirmedAt are set");
  assert.deepEqual(rr.resolvePolicy(null, {FLOQR_RECEIPT_RETENTION_YEARS: "6"}), {receiptRetentionYears: 6, source: "env", confirmed: false, warnings: []});
  assert.deepEqual(rr.resolvePolicy(null, {}), {receiptRetentionYears: 7, source: "default", confirmed: false, warnings: []});
  const bad = rr.resolvePolicy({receiptRetentionYears: 0}, {FLOQR_RECEIPT_RETENTION_YEARS: "99"});
  assert.equal(bad.receiptRetentionYears, 7);
  assert.equal(bad.source, "default");
  assert.equal(bad.warnings.length, 2);
  assert.equal(rr.resolvePolicy({receiptRetentionYears: "abc"}, {}).receiptRetentionYears, 7);
});

test("scrubbed receipt keeps the financial lines and drops card, IP, location, greeting and link", () => {
  const out = rr.scrubReceiptBody(RECEIPT_BODY);
  for (const keep of ["Service: Birthday ShoutOut", "Reference: SO-123", "Venue: Club One", "Invoice: INV-9", "Total: $20.00", "Stripe payment: pi_123", "Paid at:"]) {
    assert.ok(out.includes(keep), keep);
  }
  for (const drop of ["4242", "203.0.113.7", "Washington", "Open:", "receipt is ready"]) {
    assert.equal(out.includes(drop), false, drop);
  }
});

test("retention date counts from the paid date", () => {
  const ms = rr.receiptExpireMs({paidAtIso: "2026-01-10T20:00:00Z"}, 7, NOW);
  assert.equal(new Date(ms).getUTCFullYear(), 2033);
  assert.equal(new Date(rr.receiptExpireMs({}, 2, NOW)).getUTCFullYear(), 2028, "falls back to now when no paid date");
});

test("account deletion tokenizes receipts, deletes other inbox rows and writes one token map row", async () => {
  retention.resetCacheForTests();
  const db = fakeDb({
    "privacySettings/retention": {receiptRetentionYears: 6},
    "inboxNotifications/r1": {recipientUid: "ana", recipientEmail: "ana@example.test", type: "paidShoutoutReceipt", title: "Happy birthday Ana!", body: RECEIPT_BODY, link: "x", paidAtIso: "2026-01-10T20:00:00Z", invoiceNumber: "INV-9", referenceNumber: "SO-123", shoutoutId: "so1", orderId: "ord1", createdByUid: "admin1"},
    "inboxNotifications/r2": {recipientUid: "ana", type: "paidVipReservReceipt", body: "Total: $50.00\nCard: Visa •••• 1111", paidAtIso: "2026-06-01T00:00:00Z", reservationId: "rsv1", orderId: "ord2"},
    "inboxNotifications/s1": {recipientUid: "ana", recipientEmail: "ana@example.test", type: "shoutoutStatus", title: "ShoutOut pending", body: "Your ShoutOut status is now pending.\nCard: Visa •••• 4242\nVenue: Club One", status: "pending", clubLocationId: "club1", shoutoutId: "so2"},
    "inboxNotifications/n1": {recipientUid: "ana", type: "suprstarPending", title: "hello"},
    "inboxNotifications/other": {recipientUid: "ben", type: "paidShoutoutReceipt", body: "Total: $1.00"}
  });
  const out = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW, randomBytes: fixedBytes});
  const token = TOKEN;
  assert.deepEqual(out, {receiptsTokenized: 3, inboxDeleted: 1, tokenIssued: true, retentionYears: 6, policySource: "firestore", more: false});
  assert.equal(JSON.stringify(out).includes(token), false, "the token never leaves privacyTokens (not on the ticket, not to the admin)");

  const r1 = db.docs.get("inboxNotifications/r1");
  assert.equal(r1.recipientUid, token);
  assert.equal(r1.recipientEmail, "");
  assert.equal(r1.link, "");
  assert.equal(r1.pseudonymized, true);
  assert.equal(r1.invoiceNumber, "INV-9", "financial reference kept");
  assert.equal(r1.referenceNumber, "SO-123", "payment reference kept");
  assert.equal(r1.title, "Paid ShoutOut receipt", "title (may hold the ShoutOut text) replaced by a generic one");
  for (const f of ["shoutoutId", "orderId", "reservationId", "createdByUid"]) {
    assert.equal(f in r1, false, `${f} removed: its doc still names the patron`);
  }
  const r2 = db.docs.get("inboxNotifications/r2");
  assert.equal("reservationId" in r2 || "orderId" in r2, false);
  const s1 = db.docs.get("inboxNotifications/s1");
  assert.ok(s1, "ShoutOut status rows are kept, not deleted");
  assert.equal(s1.recipientUid, token);
  assert.equal(s1.recipientEmail, "");
  assert.equal(s1.status, "pending");
  assert.equal(s1.clubLocationId, "club1");
  assert.equal(s1.title, "ShoutOut status");
  assert.equal(s1.body, "Venue: Club One");
  assert.equal("shoutoutId" in s1, false);
  assert.equal(r1.body.includes("4242") || r1.body.includes("203.0.113.7"), false);
  assert.equal(new Date(r1.expireAt.ms).getUTCFullYear(), 2032, "paid 2026 + 6 configured years");
  assert.equal(db.docs.has("inboxNotifications/n1"), false, "non-receipt inbox rows are deleted");
  assert.equal(db.docs.get("inboxNotifications/other").recipientUid, "ben", "other patrons untouched");

  const map = db.docs.get(`privacyTokens/${token}`);
  assert.equal(map.uid, "ana");
  assert.equal(map.receiptCount, 3);
  assert.equal(map.expireAt.ms, Math.max(r1.expireAt.ms, r2.expireAt.ms, s1.expireAt.ms), "token map expires with the last receipt");

  const again = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW});
  assert.deepEqual([again.receiptsTokenized, again.inboxDeleted, again.tokenIssued], [0, 0, false], "safe to run twice");
});

test("no receipts → no token map row", async () => {
  retention.resetCacheForTests();
  const db = fakeDb({"inboxNotifications/n1": {recipientUid: "ana", type: "hello"}});
  const out = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW});
  assert.equal(out.tokenIssued, false);
  assert.equal([...db.docs.keys()].some(k => k.startsWith("privacyTokens/")), false);
});

test("wiring: both delete paths tokenize; rules keep settings and tokens server-only", () => {
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /privacyRetention\.tokenizeAccountRecords\(db, admin\.firestore\.Timestamp, admin\.firestore\.FieldValue, uid\)/);
  assert.equal((dsar.match(/await eraseFeatureData\(/g) || []).length, 2);
  assert.equal((dsar.match(/\.\.\.ticketStatus\(erased\)/g) || []).length, 2, "both delete paths set the ticket status from the result");
  assert.doesNotMatch(dsar, /status: "completed",[^}]*fulfilledBy/, "no delete path marks the ticket completed unconditionally");
  assert.match(dsar, /if \(r\.more \|\| r\.error \|\| erased\.translate\?\.error(?: \|\| erased\.\w+\?\.error)*\)/); // s3.4.044 adds botDee
  const rules = read("firestore.rules");
  assert.match(rules, /match \/privacySettings\/\{docId\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/privacyTokens\/\{token\} \{\s*allow read, write: if false;/);
});

test("more than 500 Inbox rows: pages until empty, so nothing is left behind", async () => {
  retention.resetCacheForTests();
  const seed = {};
  for (let i = 0; i < 1203; i += 1) {
    const id = String(i).padStart(5, "0");
    seed[`inboxNotifications/n${id}`] = i % 100 === 7
      ? {recipientUid: "ana", type: "paidShoutoutReceipt", body: "Total: $1.00"}
      : {recipientUid: "ana", type: "hello"};
  }
  const db = fakeDb(seed);
  const out = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW, randomBytes: fixedBytes});
  assert.equal(out.more, false);
  assert.equal(out.receiptsTokenized, 12);
  assert.equal(out.inboxDeleted, 1191);
  assert.equal([...db.docs.values()].some(r => r.recipientUid === "ana"), false, "no row still names the patron");
  assert.equal(db.docs.get(`privacyTokens/${TOKEN}`).receiptCount, 12);
});

test("more rows than one run handles: result says more, so the ticket stays pending", async () => {
  retention.resetCacheForTests();
  const seed = {};
  for (let i = 0; i < 10001; i += 1) seed[`inboxNotifications/n${String(i).padStart(5, "0")}`] = {recipientUid: "ana", type: "hello"};
  const db = fakeDb(seed);
  const out = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW});
  assert.equal(out.more, true);
  assert.equal(out.inboxDeleted, 10000);
  const rest = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW});
  assert.deepEqual([rest.inboxDeleted, rest.more], [1, false], "a re-run finishes the job");
});

test("crash part-way: the token map row already exists, and a re-run reuses the same token", async () => {
  retention.resetCacheForTests();
  const seed = {
    "inboxNotifications/a": {recipientUid: "ana", type: "paidShoutoutReceipt", body: "Total: $1.00", paidAtIso: "2026-01-01T00:00:00Z"},
    "inboxNotifications/b": {recipientUid: "ana", type: "paidVipReservReceipt", body: "Total: $2.00", paidAtIso: "2026-02-01T00:00:00Z"}
  };
  let crash = true;
  const db = fakeDb(seed, {beforeUpdate: p => { if (crash && p === "inboxNotifications/b") throw new Error("crash"); }});
  await assert.rejects(retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW, randomBytes: fixedBytes}), /crash/);
  const map = db.docs.get(`privacyTokens/${TOKEN}`);
  assert.equal(map.uid, "ana", "map row written before any receipt was rewritten");
  assert.equal(db.docs.get("inboxNotifications/a").recipientUid, TOKEN);
  assert.ok(map.expireAt.ms >= db.docs.get("inboxNotifications/a").expireAt.ms, "map never expires before a receipt it maps");

  crash = false;
  const out = await retention.tokenizeAccountRecords(db, TS, FV, "ana", {env: {}, nowMs: NOW, randomBytes: n => Buffer.alloc(n, 0xcd)});
  assert.equal(out.receiptsTokenized, 1);
  assert.equal(db.docs.get("inboxNotifications/b").recipientUid, TOKEN, "same token as the first run");
  assert.equal([...db.docs.keys()].filter(k => k.startsWith("privacyTokens/")).length, 1);
  assert.equal(db.docs.get(`privacyTokens/${TOKEN}`).receiptCount, 1, "count from the first run was never written; second run adds its own");
});
