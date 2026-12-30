/* Checkout IP addresses and a person's data requests. Called by privacy-dsar-functions.js. ADR: docs/adr/0056-payment-ip-and-text-approvals.md. */
"use strict";

const core = require("./payment-ip-core");
const {DAY_MS} = require("./shoutout-evidence-core");

const PAGE = 400;

async function rowsOf(db, uid) {
  const out = [];
  let last = null;
  for (;;) {
    let q = db.collection(core.LOG).where("ownerUid", "==", uid).limit(PAGE);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    out.push(...snap.docs);
    if (snap.docs.length < PAGE) return out;
    last = snap.docs[snap.docs.length - 1];
  }
}

async function exportPaymentIps(db, uid) {
  const checkouts = (await rowsOf(db, uid)).map(doc => doc.data() || {}).map(row => ({
    orderId: row.orderId || "", atMs: row.checkoutMs || null, ipAddress: row.ip || "", browser: row.browser || "",
    keptUntilMs: row.held ? null : row.retainUntilMs || null, cardDisputeOpen: row.held === true
  }));
  return {checkouts, notice: "FLOQR keeps the IP address and browser used at checkout for 12 months, apart from your order, to answer card disputes. For something booked ahead, until 120 days after the event if that is later."};
}

/** After account deletion only the card dispute window is left, unless a dispute is open. */
async function erasePaymentIps(db, Timestamp, uid, nowMs = Date.now()) {
  const until = nowMs + core.DISPUTE_WINDOW_DAYS * DAY_MS;
  const counts = {shortened: 0, held: 0};
  for (const doc of await rowsOf(db, uid)) {
    const row = doc.data() || {};
    const retainUntilMs = Math.min(Number(row.retainUntilMs) || until, until);
    await doc.ref.update(row.held ? {retainUntilMs} : {retainUntilMs, expireAt: Timestamp.fromMillis(retainUntilMs)});
    counts[row.held ? "held" : "shortened"] += 1;
  }
  return counts;
}

module.exports = {exportPaymentIps, erasePaymentIps};
