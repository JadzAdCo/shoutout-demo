/* Age gate (s3.4.026). FLOQR asks a patron's date of birth once and keeps only the band:
 *   "under18" — no BOT DEE, Translate or My Likeness (Gemini API terms: not for people under 18)
 *   "18-20"   — adult features, but no 21+ venue bookings, passes or 21+ ads
 *   "21+"     — everything
 * The birth date itself is never stored. Door ID checks (21+) stay as the real proof. */
"use strict";

const BANDS = Object.freeze(["under18", "18-20", "21+"]);
const ADULT_BANDS = Object.freeze(["18-20", "21+"]);
const CHANGE_WINDOW_MS = 15 * 60 * 1000;

/** Whole years between a YYYY-MM-DD birth date and `now` (UTC). Returns NaN for bad or future dates. */
function ageOn(birthDate, now = new Date()) {
  const m = String(birthDate || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const born = new Date(Date.UTC(y, mo - 1, d));
  if (born.getUTCFullYear() !== y || born.getUTCMonth() !== mo - 1 || born.getUTCDate() !== d) return NaN;
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (born > today) return NaN;
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() < mo - 1 || (today.getUTCMonth() === mo - 1 && today.getUTCDate() < d)) age--;
  return age > 120 ? NaN : age;
}

function bandFor(age) {
  if (!Number.isFinite(age)) return "";
  if (age < 18) return "under18";
  if (age < 21) return "18-20";
  return "21+";
}

function isAdult(band) {
  return ADULT_BANDS.includes(band);
}

function is21(band) {
  return band === "21+";
}

/** A band may be set once; a typo can be corrected within 15 minutes, then it is fixed (support can reset). */
function mayChange(existing, nowMs) {
  if (!existing || !BANDS.includes(existing.ageBand)) return true;
  return nowMs - Number(existing.ageBandSetAtMs || 0) <= CHANGE_WINDOW_MS;
}

module.exports = {BANDS, ADULT_BANDS, CHANGE_WINDOW_MS, ageOn, bandFor, isAdult, is21, mayChange};
