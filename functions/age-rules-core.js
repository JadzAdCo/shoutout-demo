/* Country age rules (s3.4.066, owner 14 Dec 2026): the minimum ages FLOQR uses per launch market, kept as a setting
 * in Master Admin → Legal & Retention → Age Rules so they can be set before each launch.
 * Stored at privacySettings/ageRules {rules: {CC: {app, bookings}}, updatedAt}, history in .../history (reason + uid).
 * Not enforced yet: the age gate (age-gate-core.js) still uses 18 / 21 everywhere until the patron's market is known
 * at sign-up (a follow-up in the owner's "Things to do" list). Defaults are starting points to confirm with counsel. */
"use strict";

const DOC = "ageRules";
const MIN_AGE = 13;
const MAX_AGE = 25;
const COUNTRY_RE = /^[A-Z]{2}$/;
const MAX_RULES = 80;

// app = minimum age to use FLOQR; bookings = minimum age for venue/alcohol bookings and passes.
const DEFAULT_RULES = Object.freeze({
  US: {app: 18, bookings: 21}, CA: {app: 18, bookings: 19}, GB: {app: 18, bookings: 18},
  FR: {app: 18, bookings: 18}, DE: {app: 18, bookings: 18}, ES: {app: 18, bookings: 18}, PT: {app: 18, bookings: 18},
  GR: {app: 18, bookings: 18}, IT: {app: 18, bookings: 18}, BR: {app: 18, bookings: 18}, MX: {app: 18, bookings: 18},
  DO: {app: 18, bookings: 18}, CO: {app: 18, bookings: 18}, JM: {app: 18, bookings: 18}, AE: {app: 18, bookings: 21},
  NG: {app: 18, bookings: 18}, GH: {app: 18, bookings: 18}, ZA: {app: 18, bookings: 18}, KE: {app: 18, bookings: 18},
  MA: {app: 18, bookings: 18}, TH: {app: 18, bookings: 20}, SG: {app: 18, bookings: 18}
});

function cleanAge(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= MIN_AGE && n <= MAX_AGE ? n : null;
}

/** Validate a save. Returns {rules, reason, errors}. */
function validateSave(data) {
  const errors = [];
  const reason = String(data?.reason || "").trim();
  if (reason.length < 8) errors.push("Give a reason of at least 8 characters.");
  const input = data?.rules && typeof data.rules === "object" ? data.rules : null;
  if (!input) return {rules: null, reason, errors: [...errors, "Rules are missing."]};
  const keys = Object.keys(input);
  if (keys.length > MAX_RULES) errors.push(`At most ${MAX_RULES} countries.`);
  const rules = {};
  for (const raw of keys) {
    const cc = String(raw).trim().toUpperCase();
    if (!COUNTRY_RE.test(cc)) { errors.push(`"${raw}" is not a two-letter country code.`); continue; }
    const app = cleanAge(input[raw]?.app);
    const bookings = cleanAge(input[raw]?.bookings);
    if (app === null || bookings === null) { errors.push(`${cc}: ages must be whole numbers from ${MIN_AGE} to ${MAX_AGE}.`); continue; }
    if (bookings < app) { errors.push(`${cc}: the bookings age can't be lower than the app age.`); continue; }
    rules[cc] = {app, bookings};
  }
  return {rules, reason: reason.slice(0, 500), errors};
}

/** The rules in force: the saved doc, else the defaults. */
function resolve(doc) {
  const saved = doc?.rules && typeof doc.rules === "object" ? doc.rules : null;
  return {source: saved ? "saved" : "defaults", rules: saved ? {...saved} : {...DEFAULT_RULES}};
}

/** Minimum ages for one country; unknown countries fall back to the strictest everyday default (18 / 21). */
function agesFor(rules, country) {
  const r = (rules || {})[String(country || "").toUpperCase()];
  return r ? {app: r.app, bookings: r.bookings} : {app: 18, bookings: 21};
}

module.exports = {DOC, MIN_AGE, MAX_AGE, DEFAULT_RULES, validateSave, resolve, agesFor};
