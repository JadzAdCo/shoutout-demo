/* Email sign-in that redirects to mobile sign-in (s3.5.092; ADR docs/adr/0037-email-to-sms-redirect.md).
 * Pure rules: masking, tries, lock, device throttle. */
"use strict";

const MAX_TRIES = 3;
const LOCK_MS = 24 * 60 * 60 * 1000;
const DEVICE_MAX = 12;
const DEVICE_WINDOW_MS = 60 * 60 * 1000;

/** Shows only the last two digits: "+15551234567" -> "••• ••• ••67". */
function maskPhone(e164) {
  const digits = String(e164 || "").replace(/\D/g, "");
  return digits.length < 4 ? "" : `••• ••• ••${digits.slice(-2)}`;
}

/** A patron "signs in by mobile" when the mobile is their only sign-in method. */
function signsInByMobile(authRecord) {
  const ids = (authRecord?.providerData || []).map(p => p.providerId);
  return !!authRecord?.phoneNumber && ids.length > 0 && ids.every(id => id === "phone");
}

/** Checks a typed number against the account's number. Three wrong tries lock the email for 24 hours. */
function tryNumber(record, typedE164, accountE164, nowMs) {
  if (Number(record?.lockedUntilMs || 0) > nowMs) return {ok: false, code: "locked", attemptsLeft: 0, patch: {}};
  if (typedE164 && accountE164 && typedE164 === accountE164) return {ok: true, code: "match", attemptsLeft: MAX_TRIES, patch: {fails: 0, lockedUntilMs: 0}};
  const fails = Number(record?.fails || 0) + 1;
  const left = Math.max(0, MAX_TRIES - fails);
  return {ok: false, code: left ? "mismatch" : "locked", attemptsLeft: left,
    patch: {fails, ...(left ? {} : {lockedUntilMs: nowMs + LOCK_MS})}};
}

/** Per-device throttle: at most DEVICE_MAX asks an hour. Returns the next counter state. */
function deviceCount(record, nowMs) {
  const fresh = !record || nowMs - Number(record.startedAtMs || 0) >= DEVICE_WINDOW_MS;
  const count = fresh ? 1 : Number(record.count || 0) + 1;
  return {allowed: count <= DEVICE_MAX, patch: {count, startedAtMs: fresh ? nowMs : record.startedAtMs}};
}

module.exports = {MAX_TRIES, LOCK_MS, DEVICE_MAX, DEVICE_WINDOW_MS, maskPhone, signsInByMobile, tryNumber, deviceCount};
