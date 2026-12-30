/* Checkout IP addresses in their own log (s3.6.059, ADR 0056). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("./payment-ip-core");
const privacy = require("./payment-ip-privacy");
const receipts = require("./receipt-delivery");
const {fakeDb} = require("./fake-firestore.test-helper");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
const DAY = 86400000;
const CHECKOUT = Date.parse("2027-01-10T20:00:00Z");
const day = ms => new Date(ms).toISOString().slice(0, 10);
const TS = {fromMillis: ms => ({ms})};

test("kept 12 months, or 120 days after a booked event when that is later", () => {
  assert.equal(day(core.keepUntil({}, CHECKOUT)), "2028-01-10");
  assert.equal(day(core.keepUntil({night: "2027-02-01"}, CHECKOUT)), "2028-01-10");
  assert.equal(day(core.keepUntil({payload: {shoutout: {eventDate: "2027-12-31"}}}, CHECKOUT)), "2028-04-29");
  assert.equal(day(core.keepUntil({night: "not a date"}, CHECKOUT)), "2028-01-10");
  assert.ok(core.keepUntil({night: "2999-01-01"}, CHECKOUT) < CHECKOUT + 4 * 366 * DAY, "a wrong year can't keep it for ever");
});

test("a dispute counts as closed by event or by status", () => {
  assert.equal(core.isDisputeClosed("needs_response", "charge.dispute.created"), false);
  assert.equal(core.isDisputeClosed("under_review", "charge.dispute.updated"), false);
  assert.equal(core.isDisputeClosed("won", "charge.dispute.updated"), true);
  assert.equal(core.isDisputeClosed("", "charge.dispute.closed"), true);
});

test("receipts carry no IP address or location, even from an older draft", () => {
  const temp = receipts.buildTempShoutoutReceipt({shoutout: {templateName: "T"}, orderId: "o1", clientIp: "1.1.1.1"});
  const final = receipts.promoteShoutoutReceipt({...temp, clientIp: "1.1.1.1", clientGeo: "DC"}, {clientIp: "1.1.1.1"});
  assert.equal(/1\.1\.1\.1|"DC"/.test(JSON.stringify([temp, final])), false);
  assert.equal(final.orderId, "o1");
  assert.equal(core.cleanReceiptBody("Total: $5\nCheckout IP: 1.1.1.1\nApprox. location: DC\nStripe payment: pi"), "Total: $5\nStripe payment: pi");
  assert.equal(core.cleanReceiptBody("Total: $5\nCheckout IP: 1.1.1.1"), "Total: $5\n");
  assert.equal(core.ipOnOrder({receipt: {clientIp: "2.2.2.2"}}), "2.2.2.2");
});

test("export lists the person's own checkouts; deletion shortens them, and an open dispute keeps its hold", async () => {
  const now = CHECKOUT;
  const db = fakeDb({
    "paymentIpLog/o1": {orderId: "o1", ownerUid: "ana", ip: "1.1.1.1", retainUntilMs: now + 300 * DAY},
    "paymentIpLog/o2": {orderId: "o2", ownerUid: "ana", ip: "1.1.1.1", retainUntilMs: now + 300 * DAY, held: true},
    "paymentIpLog/o3": {orderId: "o3", ownerUid: "ana", ip: "1.1.1.1", retainUntilMs: now + 5 * DAY},
    "paymentIpLog/x": {orderId: "x", ownerUid: "ben", ip: "2.2.2.2", retainUntilMs: now + 300 * DAY}
  });
  assert.deepEqual((await privacy.exportPaymentIps(db, "ana")).checkouts.map(row => row.orderId), ["o1", "o2", "o3"]);
  assert.deepEqual(await privacy.erasePaymentIps(db, TS, "ana", now), {shortened: 2, held: 1});
  assert.equal(db.docs.get("paymentIpLog/o1").expireAt.ms, now + 120 * DAY);
  assert.equal(db.docs.get("paymentIpLog/o2").expireAt, undefined);
  assert.equal(db.docs.get("paymentIpLog/o2").retainUntilMs, now + 120 * DAY);
  assert.equal(db.docs.get("paymentIpLog/o3").retainUntilMs, now + 5 * DAY);
  assert.equal(db.docs.get("paymentIpLog/x").expireAt, undefined);
});

test("wiring: privacy page in 11 languages, exports, deploy list, data requests", () => {
  assert.match(read("privacy.html"), /pg\.privacy\.paymentIp/);
  assert.equal(read("floqr-i18n.js").split('"pg.privacy.paymentIp":').length - 1, 11);
  for (const name of ["getPaymentIp", "cleanPaymentIpsDaily"]) {
    assert.match(read("functions/index.js"), new RegExp(`${name}: require`));
    assert.match(read(".github/workflows/functions-ci.yml"), new RegExp(name));
  }
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /exportPaymentIps\(db, uid\)/);
  assert.match(dsar, /erasePaymentIps\(db, admin\.firestore\.Timestamp, uid\)/);
  assert.match(dsar, /erased\.paymentIps\?\.error/);
});
