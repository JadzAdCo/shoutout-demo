/* Receipt retention + tokenization on account deletion (s3.4.033). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const rr = require("./receipt-retention-core");
const retention = require("./privacy-retention");
const {fakeDb} = require("./fake-firestore.test-helper");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = Date.parse("2026-12-11T12:00:00Z");
const TS = {fromMillis: ms => ({ms})};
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
    "inboxNotifications/r1": {recipientUid: "ana", recipientEmail: "ana@example.test", type: "paidShoutoutReceipt", body: RECEIPT_BODY, link: "x", paidAtIso: "2026-01-10T20:00:00Z", invoiceNumber: "INV-9"},
    "inboxNotifications/r2": {recipientUid: "ana", type: "paidVipReservReceipt", body: "Total: $50.00\nCard: Visa •••• 1111", paidAtIso: "2026-06-01T00:00:00Z"},
    "inboxNotifications/n1": {recipientUid: "ana", type: "suprstarPending", title: "hello"},
    "inboxNotifications/other": {recipientUid: "ben", type: "paidShoutoutReceipt", body: "Total: $1.00"}
  });
  const out = await retention.tokenizeAccountRecords(db, TS, "ana", {env: {}, nowMs: NOW, randomBytes: fixedBytes});
  const token = `ptk_${"ab".repeat(16)}`;
  assert.deepEqual(out, {receiptsTokenized: 2, inboxDeleted: 1, token, retentionYears: 6, policySource: "firestore", more: false});

  const r1 = db.docs.get("inboxNotifications/r1");
  assert.equal(r1.recipientUid, token);
  assert.equal(r1.recipientEmail, "");
  assert.equal(r1.link, "");
  assert.equal(r1.pseudonymized, true);
  assert.equal(r1.invoiceNumber, "INV-9", "financial reference kept");
  assert.equal(r1.body.includes("4242") || r1.body.includes("203.0.113.7"), false);
  assert.equal(new Date(r1.expireAt.ms).getUTCFullYear(), 2032, "paid 2026 + 6 configured years");
  assert.equal(db.docs.has("inboxNotifications/n1"), false, "non-receipt inbox rows are deleted");
  assert.equal(db.docs.get("inboxNotifications/other").recipientUid, "ben", "other patrons untouched");

  const map = db.docs.get(`privacyTokens/${token}`);
  assert.equal(map.uid, "ana");
  assert.equal(map.receiptCount, 2);
  assert.equal(map.expireAt.ms, Math.max(r1.expireAt.ms, db.docs.get("inboxNotifications/r2").expireAt.ms), "token map expires with the last receipt");

  const again = await retention.tokenizeAccountRecords(db, TS, "ana", {env: {}, nowMs: NOW});
  assert.deepEqual([again.receiptsTokenized, again.inboxDeleted, again.token], [0, 0, ""], "safe to run twice");
});

test("no receipts → no token map row", async () => {
  retention.resetCacheForTests();
  const db = fakeDb({"inboxNotifications/n1": {recipientUid: "ana", type: "hello"}});
  const out = await retention.tokenizeAccountRecords(db, TS, "ana", {env: {}, nowMs: NOW});
  assert.equal(out.token, "");
  assert.equal([...db.docs.keys()].some(k => k.startsWith("privacyTokens/")), false);
});

test("wiring: both delete paths tokenize; rules keep settings and tokens server-only", () => {
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /privacyRetention\.tokenizeAccountRecords\(db, admin\.firestore\.Timestamp, uid\)/);
  assert.equal((dsar.match(/await eraseFeatureData\(/g) || []).length, 2);
  const rules = read("firestore.rules");
  assert.match(rules, /match \/privacySettings\/\{docId\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/privacyTokens\/\{token\} \{\s*allow read, write: if false;/);
});
