/* Account-deletion retention step (s3.4.033), called by privacy-dsar-functions.js after feature erasure.
 *   - Receipts (paidShoutoutReceipt / paidVipReservReceipt) in the patron's Inbox are TOKENIZED, not deleted:
 *     recipientUid → random token, email/link/card/IP/location/title and the shoutoutId/orderId/reservationId
 *     links removed, expireAt = paid date + retention years.
 *   - ShoutOut status rows are tokenized the same way and kept as an anonymous status history for the
 *     retention period (no longer deleted outright).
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

const MAX_PAGES = 20;
const TOKEN_PURPOSE = "Legal retention of receipts (tax / accounting); re-identify only for an audit, dispute or chargeback";

/** The patron's existing map row from an earlier (partial) run, so a re-run keeps one token per account. */
async function existingToken(db, uid) {
  const snap = await db.collection(rr.TOKENS).where("uid", "==", uid).limit(1).get();
  const doc = snap.docs[0];
  return doc ? {token: doc.id, row: doc.data() || {}} : null;
}

/**
 * `Timestamp` / `FieldValue` are admin.firestore.Timestamp / FieldValue (injected so tests can use fakes).
 * Pages through the patron's Inbox until it is empty (up to MAX_PAGES × MAX_ROWS rows); `more` is true when
 * rows are left, and the caller must not mark the deletion ticket completed. The token itself is never
 * returned: only privacyTokens/{token} (Functions-only) links it to the account.
 */
async function tokenizeAccountRecords(db, Timestamp, FieldValue, uid, {env = process.env, nowMs = Date.now(), randomBytes} = {}) {
  const policy = await loadPolicy(db, env, nowMs, {fresh: true});
  const years = policy.receiptRetentionYears;
  const out = {receiptsTokenized: 0, inboxDeleted: 0, tokenIssued: false, retentionYears: years, policySource: policy.source, more: false};
  const dropLinks = Object.fromEntries(rr.LINK_FIELDS.map(f => [f, FieldValue.delete()]));
  let mapRef = null;
  let prior = null;
  let lastExpireMs = 0;
  let token = "";
  for (let page = 0; ; page += 1) {
    const snap = await db.collection("inboxNotifications").where("recipientUid", "==", uid).limit(MAX_ROWS).get();
    if (!snap.docs.length) break;
    if (page >= MAX_PAGES) {
      out.more = true;
      break;
    }
    for (const doc of snap.docs) {
      const row = doc.data() || {};
      if (!rr.isRetained(row)) {
        await doc.ref.delete();
        out.inboxDeleted += 1;
        continue;
      }
      if (!mapRef) {
        // The map row is written BEFORE any receipt is rewritten, so a crash mid-run never leaves a
        // tokenized receipt that can't be traced back for an audit or chargeback. Its expireAt starts at
        // the latest any receipt could expire (now + years) and is tightened once the run finishes.
        prior = await existingToken(db, uid);
        token = prior ? prior.token : rr.newToken(randomBytes);
        mapRef = db.collection(rr.TOKENS).doc(token);
        if (!prior) {
          await mapRef.set({
            uid,
            purpose: TOKEN_PURPOSE,
            createdAtMs: nowMs,
            retentionYears: years,
            receiptCount: 0,
            expireAt: Timestamp.fromMillis(Math.round(nowMs + years * rr.YEAR_MS))
          });
        }
      }
      const patch = rr.tokenizedReceiptPatch(row, token, years, nowMs);
      lastExpireMs = Math.max(lastExpireMs, patch.retainUntilMs);
      await doc.ref.update({...patch, ...dropLinks, expireAt: Timestamp.fromMillis(patch.retainUntilMs)});
      out.receiptsTokenized += 1;
    }
  }
  if (mapRef) {
    const priorCount = Number(prior?.row?.receiptCount) || 0;
    const priorExpireMs = prior?.row?.expireAt && typeof prior.row.expireAt.toMillis === "function"
      ? prior.row.expireAt.toMillis()
      : Number(prior?.row?.expireAt?.ms) || 0;
    await mapRef.update({
      receiptCount: priorCount + out.receiptsTokenized,
      expireAt: Timestamp.fromMillis(Math.max(lastExpireMs, priorExpireMs)),
      updatedAtMs: nowMs
    });
    out.tokenIssued = true;
  }
  return out;
}

function resetCacheForTests() {
  cache = {atMs: 0, policy: null};
}

module.exports = {loadPolicy, tokenizeAccountRecords, resetCacheForTests};
