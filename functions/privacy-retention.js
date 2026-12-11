/* Account-deletion retention step (s3.4.032), called by privacy-dsar-functions.js after feature erasure.
 *   - Receipts (paidShoutoutReceipt / paidVipReservReceipt) in the patron's Inbox are TOKENIZED, not deleted:
 *     recipientUid → random token, email/link/card/IP/location removed, expireAt = paid date + retention years.
 *   - Every other Inbox row for the patron is deleted.
 *   - One privacyTokens/{token} row links the token back to the account (Functions-only; for audits and
 *     chargebacks) and expires with the last receipt, after which the receipts can't be linked to anyone.
 * Retention years: privacySettings/retention → env FLOQR_RECEIPT_RETENTION_YEARS → 7 (receipt-retention-core.js).
 * Setup: docs/wiki/Data-Retention-Setup.md. ADR: docs/adr/0002-receipt-retention-tokenization.md. */
"use strict";

const rr = require("./receipt-retention-core");

const MAX_ROWS = 500;
const CACHE_MS = 5 * 60 * 1000;
let cache = {atMs: 0, policy: null};

async function loadPolicy(db, env = process.env, nowMs = Date.now(), {fresh = false} = {}) {
  if (!fresh && cache.policy && nowMs - cache.atMs < CACHE_MS) return cache.policy;
  let doc = null;
  try {
    const snap = await db.collection(rr.POLICY_COLLECTION).doc(rr.POLICY_DOC).get();
    doc = snap.exists ? snap.data() : null;
  } catch (err) {
    console.warn("privacy retention policy read failed; using env/default", err?.message || err);
  }
  const policy = rr.resolvePolicy(doc, env);
  for (const w of policy.warnings) console.warn("privacy retention:", w);
  cache = {atMs: nowMs, policy};
  return policy;
}

/** `Timestamp` is admin.firestore.Timestamp (injected so tests can use a fake). */
async function tokenizeAccountRecords(db, Timestamp, uid, {env = process.env, nowMs = Date.now(), randomBytes} = {}) {
  const policy = await loadPolicy(db, env, nowMs, {fresh: true});
  const years = policy.receiptRetentionYears;
  const out = {receiptsTokenized: 0, inboxDeleted: 0, token: "", retentionYears: years, policySource: policy.source};
  const snap = await db.collection("inboxNotifications").where("recipientUid", "==", uid).limit(MAX_ROWS).get();
  let token = "";
  let lastExpireMs = 0;
  for (const doc of snap.docs) {
    const row = doc.data() || {};
    if (rr.isReceipt(row)) {
      token = token || rr.newToken(randomBytes);
      const patch = rr.tokenizedReceiptPatch(row, token, years, nowMs);
      lastExpireMs = Math.max(lastExpireMs, patch.retainUntilMs);
      await doc.ref.update({...patch, expireAt: Timestamp.fromMillis(patch.retainUntilMs)});
      out.receiptsTokenized += 1;
    } else {
      await doc.ref.delete();
      out.inboxDeleted += 1;
    }
  }
  if (token) {
    await db.collection(rr.TOKENS).doc(token).set({
      uid,
      purpose: "Legal retention of receipts (tax / accounting); re-identify only for an audit, dispute or chargeback",
      createdAtMs: nowMs,
      retentionYears: years,
      receiptCount: out.receiptsTokenized,
      expireAt: Timestamp.fromMillis(lastExpireMs)
    });
    out.token = token;
  }
  out.more = snap.docs.length >= MAX_ROWS;
  return out;
}

function resetCacheForTests() {
  cache = {atMs: 0, policy: null};
}

module.exports = {loadPolicy, tokenizeAccountRecords, resetCacheForTests};
