/* Age gate (s3.4.026). FLOQR asks a patron's date of birth once and keeps only the band:
 *   "under18" — no BOT DEE, Translate or My Likeness (Gemini API terms: not for people under 18)
 *   "18-20"   — adult features, but no 21+ venue bookings, passes or 21+ ads
 *   "21+"     — everything
 *   "18+"     — s3.5.078: the patron confirmed they are of age (a certification, no birth date or year); adult features,
 *               age in years unknown, so 21+ items wait until they enter a year of birth in My Profile
 * The birth date itself is never stored. Door ID checks (21+) stay as the real proof.
 * s3.4.083 (board L5): the band alone can't apply per-country minimums (19 in Canada, 20 in Thailand), so setAgeBand
 * also keeps ageYears = whole years on the day it was entered, capped at AGE_CAP (25; the highest age a rule can
 * ask for). lowerBound() adds the whole years passed since, so a patron's age only ever counts up, never guessed up. */
"use strict";

const BANDS = Object.freeze(["under18", "18-20", "21+", "18+"]);
const ADULT_BANDS = Object.freeze(["18-20", "21+", "18+"]);
const CHANGE_WINDOW_MS = 15 * 60 * 1000;
const AGE_CAP = 25;
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;
// Lower bound for profiles saved before s3.4.083 (band only).
const LEGACY_FLOOR = Object.freeze({"under18": 0, "18-20": 18, "21+": 21, "18+": 18});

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

/** Age kept on the profile: whole years, capped at AGE_CAP. "" for a bad age. */
function cappedYears(age) {
  return Number.isFinite(age) && age >= 0 ? Math.min(Math.floor(age), AGE_CAP) : "";
}

/** Smallest age the patron can be now: the stored years (or the legacy band's floor) plus whole years since. NaN if unknown. */
function lowerBound(row, nowMs = Date.now()) {
  const r = row || {};
  const setAt = Number(r.ageBandSetAtMs || 0);
  const stored = Number.isInteger(r.ageYears) && r.ageYears >= 0 ? r.ageYears
    : (BANDS.includes(r.ageBand) ? LEGACY_FLOOR[r.ageBand] : NaN);
  if (!Number.isFinite(stored)) return NaN;
  const passed = setAt > 0 && nowMs > setAt ? Math.floor((nowMs - setAt) / YEAR_MS) : 0;
  return stored + passed;
}

/** Years to store for a profile stamped at setAtMs, given today's age: counted back so lowerBound() never overcounts. */
function yearsAtStamp(ageNow, setAtMs, nowMs = Date.now()) {
  const setAt = Number(setAtMs || 0);
  const passed = setAt > 0 && nowMs > setAt ? Math.ceil((nowMs - setAt) / YEAR_MS) : 0;
  return cappedYears(Math.max(0, ageNow - passed));
}

const COUNTRY_NAMES = Object.freeze({
  "UNITED STATES": "US", "USA": "US", "UNITED STATES OF AMERICA": "US", "CANADA": "CA", "UNITED KINGDOM": "GB",
  "UK": "GB", "GREAT BRITAIN": "GB", "ENGLAND": "GB", "FRANCE": "FR", "GERMANY": "DE", "SPAIN": "ES",
  "PORTUGAL": "PT", "GREECE": "GR", "ITALY": "IT", "BRAZIL": "BR", "MEXICO": "MX", "DOMINICAN REPUBLIC": "DO",
  "COLOMBIA": "CO", "JAMAICA": "JM", "UNITED ARAB EMIRATES": "AE", "UAE": "AE", "NIGERIA": "NG", "GHANA": "GH",
  "SOUTH AFRICA": "ZA", "KENYA": "KE", "MOROCCO": "MA", "THAILAND": "TH", "SINGAPORE": "SG", "NETHERLANDS": "NL",
  "POLAND": "PL", "IRELAND": "IE"
});

/** Two-letter country code from a profile or venue row (countryCode, or country as a code or an English name). */
function countryOf(row) {
  const r = row || {};
  for (const raw of [r.countryCode, r.country]) {
    const v = String(raw || "").trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(v)) return v;
    if (COUNTRY_NAMES[v]) return COUNTRY_NAMES[v];
  }
  return "";
}

/** {allowed, minAge, known}: allowed when the lower bound meets the minimum. Unknown age is never allowed. */
function check(row, minAge, nowMs = Date.now()) {
  const low = lowerBound(row, nowMs);
  const min = Number(minAge) || 18;
  return {allowed: Number.isFinite(low) && low >= min, minAge: min, known: Number.isFinite(low)};
}

/** A band may be set once; a typo can be corrected within 15 minutes, then it is fixed (support can reset). */
/** Birth year → whole years the patron is at least (a year alone leaves a one-year doubt; the low side is kept) and at most. */
function yearBounds(birthYear, nowYear) {
  const y = Number(birthYear);
  if (!Number.isInteger(y) || y > nowYear || y < nowYear - 120) return null;
  return {atLeast: Math.max(0, nowYear - y - 1), atMost: nowYear - y};
}

function mayChange(existing, nowMs) {
  if (!existing || !BANDS.includes(existing.ageBand)) return true;
  return nowMs - Number(existing.ageBandSetAtMs || 0) <= CHANGE_WINDOW_MS;
}

module.exports = {
  BANDS, ADULT_BANDS, CHANGE_WINDOW_MS, AGE_CAP, ageOn, bandFor, isAdult, is21, mayChange,
  cappedYears, yearsAtStamp, yearBounds, lowerBound, countryOf, check
};
