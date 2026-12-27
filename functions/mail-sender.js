/* The address every FLOQR email comes from (ADR 0044). One setting, mailSettings/sender, set in
   Master Admin → Features → Twilio / SendGrid → Email Sender. mail-log.js reads it for every email.
   SendGrid refuses an address it has not verified, so the check runs before saving, and a refused email goes out from DEFAULT_FROM. */
"use strict";

const COLLECTION = "mailSettings";
const DOC = "sender";
/** Verified in SendGrid (owner, Dec 26 2026). */
const DEFAULT_FROM = "login@floqr.app";
const CACHE_MS = 60 * 1000;
const EMAIL = /^[a-z0-9._%+-]{1,64}@([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,24})$/;

let cache = {atMs: 0, address: ""};

const clean = value => String(value == null ? "" : value).trim().toLowerCase().slice(0, 200);
const isAddress = value => EMAIL.test(clean(value));

/** The address in force. A change reaches every server within a minute. If the setting cannot be read, the last known one is used. */
async function current(db, nowMs = Date.now()) {
  if (cache.address && nowMs - cache.atMs < CACHE_MS) return cache.address;
  try {
    const snap = await db.collection(COLLECTION).doc(DOC).get();
    const saved = clean(snap.exists ? snap.data()?.fromEmail : "");
    cache = {atMs: nowMs, address: isAddress(saved) ? saved : DEFAULT_FROM};
  } catch (error) {
    console.warn("mail sender setting not read", error?.message || error);
    return cache.address || DEFAULT_FROM;
  }
  return cache.address;
}

const forget = () => { cache = {atMs: 0, address: ""}; };

/** SendGrid's answer when it does not know the sender. Other refusals (no credit, blocked account) are not about the address. */
const isSenderRefusal = (status, body) => status === 403 && /sender identity|from address/i.test(String(body || ""));

/**
 * Has SendGrid verified this address? {state: "verified" | "not-verified" | "unknown", domains}.
 * `get(path)` calls SendGrid and returns {status, body}. "unknown": SendGrid did not answer, for example while the account is under review.
 */
async function verify(address, get) {
  const ask = async path => {
    try {
      const res = await get(path);
      return res.status >= 200 && res.status < 300 ? JSON.parse(res.body || "null") : null;
    } catch (_) {
      return null;
    }
  };
  const [domainRows, senderRows] = await Promise.all([ask("/v3/whitelabel/domains?limit=200"), ask("/v3/verified_senders?limit=200")]);
  const domains = Array.isArray(domainRows) ? domainRows.filter(row => row?.valid === true).map(row => clean(row.domain)) : [];
  const senders = Array.isArray(senderRows?.results) ? senderRows.results.filter(row => row?.verified === true).map(row => clean(row.from_email)) : [];
  const domain = clean(address).split("@")[1] || "";
  if (domains.includes(domain) || senders.includes(clean(address))) return {state: "verified", domains};
  return {state: Array.isArray(domainRows) && senderRows ? "not-verified" : "unknown", domains};
}

module.exports = {COLLECTION, DOC, DEFAULT_FROM, clean, isAddress, current, forget, isSenderRefusal, verify};
