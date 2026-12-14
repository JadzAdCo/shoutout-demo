/* Receipt retention + tokenization (s3.4.033) — pure logic. I/O: ./privacy-retention.js.
 * Owner decision (11 Dec 2026): on account deletion, receipts are not deleted but tokenized: the patron's
 * identity is replaced by a random token and the receipt keeps only what tax/accounting needs. It is deleted
 * when the retention period ends (Firestore TTL on expireAt). The retention period is configurable:
 *   1. Firestore doc privacySettings/retention  {receiptRetentionYears, confirmedBy, confirmedAt, note}
 *   2. Functions env FLOQR_RECEIPT_RETENTION_YEARS
 *   3. DEFAULT_RECEIPT_RETENTION_YEARS (7, placeholder until the owner's accountant/counsel confirms)
 * Setup: docs/wiki/Data-Retention-Setup.md. ADR: docs/adr/0002-receipt-retention-tokenization.md. */
"use strict";

const crypto = require("crypto");

const RECEIPT_TYPES = Object.freeze(["paidShoutoutReceipt", "paidVipReservReceipt"]);
/** Kept (tokenized) on account deletion: receipts plus ShoutOut status rows, which compliance reporting reads. */
const RETAINED_TYPES = Object.freeze([...RECEIPT_TYPES, "shoutoutStatus"]);
/** IDs that point at docs which still name the patron (shoutouts, orders, reservations); removed on tokenization. */
const LINK_FIELDS = Object.freeze(["shoutoutId", "orderId", "reservationId", "createdByUid"]);
const GENERIC_TITLES = Object.freeze({
  paidShoutoutReceipt: "Paid ShoutOut receipt",
  paidVipReservReceipt: "VIP reserV receipt",
  shoutoutStatus: "ShoutOut status"
});
const DEFAULT_RECEIPT_RETENTION_YEARS = 7;
const MIN_YEARS = 1;
const MAX_YEARS = 15;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
const POLICY_COLLECTION = "privacySettings";
const POLICY_DOC = "retention";
const TOKENS = "privacyTokens";

/** Lines a tokenized receipt keeps (what was bought, where, when, how much, payment reference). */
const KEEP_LINE_PREFIXES = Object.freeze([
  "Service:", "Reference:", "Venue:", "Address:", "Date:", "Time:", "Template:", "Table / section:",
  "Screen size:", "Status:", "Paid at:", "Invoice:", "Total:", "Stripe payment:"
]);

function isReceipt(row) {
  return !!row && RECEIPT_TYPES.includes(String(row.type || ""));
}

/** Rows that are tokenized and kept instead of deleted. */
function isRetained(row) {
  return !!row && RETAINED_TYPES.includes(String(row.type || ""));
}

function validYears(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= MIN_YEARS && n <= MAX_YEARS ? Math.round(n * 100) / 100 : 0;
}

/**
 * The retention policy in force. `doc` is privacySettings/retention (or null), `env` is process.env.
 * Returns {receiptRetentionYears, source: "firestore"|"env"|"default", confirmed, warnings[]}.
 */
function resolvePolicy(doc, env = {}) {
  const warnings = [];
  const fromDoc = doc ? validYears(doc.receiptRetentionYears) : 0;
  if (doc && doc.receiptRetentionYears !== undefined && !fromDoc) {
    warnings.push(`privacySettings/retention.receiptRetentionYears must be ${MIN_YEARS}–${MAX_YEARS}; ignored`);
  }
  if (fromDoc) {
    return {receiptRetentionYears: fromDoc, source: "firestore", confirmed: !!(doc.confirmedBy && doc.confirmedAt), warnings};
  }
  const fromEnv = validYears(env.FLOQR_RECEIPT_RETENTION_YEARS);
  if (env.FLOQR_RECEIPT_RETENTION_YEARS !== undefined && env.FLOQR_RECEIPT_RETENTION_YEARS !== "" && !fromEnv) {
    warnings.push(`FLOQR_RECEIPT_RETENTION_YEARS must be ${MIN_YEARS}–${MAX_YEARS}; ignored`);
  }
  if (fromEnv) return {receiptRetentionYears: fromEnv, source: "env", confirmed: false, warnings};
  return {receiptRetentionYears: DEFAULT_RECEIPT_RETENTION_YEARS, source: "default", confirmed: false, warnings};
}

/** When a receipt may be deleted: paid date (or creation) + retention years. */
function receiptExpireMs(row, years, nowMs) {
  const paid = Date.parse(String(row?.paidAtIso || ""));
  const created = row?.createdAt && typeof row.createdAt.toMillis === "function" ? row.createdAt.toMillis() : NaN;
  const start = Number.isFinite(paid) ? paid : Number.isFinite(created) ? created : nowMs;
  return Math.round(start + years * YEAR_MS);
}

/** Keep only the financial lines; drops card digits, checkout IP, location, links and greetings. */
function scrubReceiptBody(body) {
  return String(body || "")
    .split("\n")
    .map(l => l.trim())
    .filter(l => KEEP_LINE_PREFIXES.some(p => l.startsWith(p)))
    .join("\n");
}

function newToken(randomBytes = crypto.randomBytes) {
  return `ptk_${randomBytes(16).toString("hex")}`;
}

/**
 * Field patch that turns a patron's receipt (or ShoutOut status row) into a tokenized retention copy.
 * The I/O layer must also delete every LINK_FIELDS entry (FieldValue.delete()).
 */
function tokenizedReceiptPatch(row, token, years, nowMs) {
  return {
    recipientUid: token,
    recipientEmail: "",
    // Titles can carry the ShoutOut text (names, greetings); keep a generic one.
    title: GENERIC_TITLES[String(row.type || "")] || "Receipt",
    body: scrubReceiptBody(row.body),
    link: "",
    read: true,
    pseudonymized: true,
    pseudonymizedAtMs: nowMs,
    retentionYears: years,
    retainUntilMs: receiptExpireMs(row, years, nowMs)
  };
}

module.exports = {
  RECEIPT_TYPES,
  RETAINED_TYPES,
  LINK_FIELDS,
  YEAR_MS,
  DEFAULT_RECEIPT_RETENTION_YEARS,
  MIN_YEARS,
  MAX_YEARS,
  POLICY_COLLECTION,
  POLICY_DOC,
  TOKENS,
  KEEP_LINE_PREFIXES,
  isReceipt,
  isRetained,
  resolvePolicy,
  receiptExpireMs,
  scrubReceiptBody,
  newToken,
  tokenizedReceiptPatch
};
