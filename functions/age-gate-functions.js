/* Age gate callables (s3.4.026; country rules s3.4.083, board L5).
 *   getAgeBand   the patron's band, and whether they meet the minimum age to use FLOQR in their country
 *   setAgeBand   stores users/{uid}.ageBand + ageYears (whole years, capped at 25) + ageBandSetAtMs, never the date
 * Shared helpers: assertAdult (Translate, BOT DEE portrait) and assertBookingAge (VIP reserV holds).
 * Minimum ages come from Master Admin → Legal & Retention → Age Rules (privacySettings/ageRules, s3.4.066),
 * cached for 60 s. Pure logic: ./age-gate-core.js and ./age-rules-core.js. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const age = require("./age-gate-core");
const rulesCore = require("./age-rules-core");
const reviewCore = require("./age-review-core");

if (!admin.apps.length) admin.initializeApp();

const OPTS = {region: "us-central1", timeoutSeconds: 15, memory: "256MiB"};
const RULES_TTL_MS = 60 * 1000;

function db() {
  return admin.firestore();
}

let rulesCache = {at: 0, rules: null};

/** The age rules in force (saved, else defaults). A failed read keeps the last rules, else the defaults. */
async function loadRules(nowMs = Date.now()) {
  if (rulesCache.rules && nowMs - rulesCache.at < RULES_TTL_MS) return rulesCache.rules;
  try {
    const snap = await db().collection("privacySettings").doc(rulesCore.DOC).get();
    rulesCache = {at: nowMs, rules: rulesCore.resolve(snap.exists ? snap.data() : null).rules};
  } catch (err) {
    console.warn("Age rules read failed; using last known or defaults", err?.message || err);
    if (!rulesCache.rules) rulesCache = {at: nowMs, rules: rulesCore.resolve(null).rules};
  }
  return rulesCache.rules;
}

async function readProfile(uid) {
  const snap = await db().collection("users").doc(uid).get();
  const row = snap.exists ? snap.data() : {};
  return {
    ageBand: age.BANDS.includes(row.ageBand) ? row.ageBand : "",
    ageYears: Number.isInteger(row.ageYears) ? row.ageYears : null,
    ageBandSetAtMs: Number(row.ageBandSetAtMs || 0),
    countryCode: age.countryOf(row),
    review: reviewCore.patronView(row.ageReview) // s3.5.079
  };
}

/** Where the patron stands against their own country's minimum age to use FLOQR. */
async function appStatus(uid, nowMs = Date.now()) {
  const profile = await readProfile(uid);
  const rules = await loadRules(nowMs);
  const minAge = rulesCore.agesFor(rules, profile.countryCode).app;
  return {profile, ...age.check(profile, minAge, nowMs)};
}

/** Throws failed-precondition "age_required" (not answered yet) or permission-denied "age_restricted" (too young). */
async function assertAdult(uid) {
  const status = await appStatus(uid);
  if (!status.profile.ageBand) throw new HttpsError("failed-precondition", "age_required");
  if (!status.allowed) throw new HttpsError("permission-denied", "age_restricted", {minAge: status.minAge});
  return status.profile.ageBand;
}

/**
 * Bookings (venue, alcohol, nightlife): the venue's country decides the minimum, else the patron's country.
 * Blocks only a patron whose recorded age is known to be under it. An unknown age is let through, because door ID
 * checks stay the real proof and asking every booker for a date of birth is a separate decision for the owner.
 */
async function assertBookingAge(uid, venueRow, nowMs = Date.now()) {
  const profile = await readProfile(uid);
  const rules = await loadRules(nowMs);
  const country = age.countryOf(venueRow) || profile.countryCode;
  const minAge = rulesCore.agesFor(rules, country).bookings;
  // Profiles saved before s3.4.083 hold only a band, and no screen asks them again before a booking:
  // count them as unknown here, so the door check decides rather than a floor of 18 or 21.
  const result = Number.isInteger(profile.ageYears) ? age.check(profile, minAge, nowMs) : {known: false, allowed: false};
  if (result.known && !result.allowed) {
    throw new HttpsError("permission-denied", `This booking is for people ${minAge} and over in this country.`,
      {code: "age_restricted_booking", minAge});
  }
  return {minAge, known: result.known};
}

exports.getAgeBand = onCall(OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const status = await appStatus(request.auth.uid);
  // s3.5.078: My Profile shows the patron their own stored age (a lower bound, capped at 25).
  const low = age.lowerBound(status.profile, Date.now());
  return {
    ageBand: status.profile.ageBand, allowed: status.allowed, minAge: status.minAge,
    ageYears: Number.isFinite(low) ? Math.min(Math.floor(low), age.AGE_CAP) : null,
    review: status.profile.review // s3.5.079: {status, atMs} of a request to FLOQR to review the age, or null
  };
});

exports.setAgeBand = onCall(OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const nowMs = Date.now();
  const data = request.data || {};
  const ref = db().collection("users").doc(uid);

  // s3.5.078: the age check asks for a confirmation (certify true/false) and My Profile an optional year of birth.
  // A full birthDate is still accepted (older pages), and is handled exactly as before.
  if (typeof data.certify === "boolean" || data.birthYear !== undefined) {
    const profile = await readProfile(uid);
    const minAge = rulesCore.agesFor(await loadRules(nowMs), profile.countryCode).app;
    const certified = Math.max(minAge, 18);
    await db().runTransaction(async tx => {
      const snap = await tx.get(ref);
      const existing = snap.exists ? snap.data() : null;
      const has = !!(existing && age.BANDS.includes(existing.ageBand));
      const wasAdult = has && age.isAdult(existing.ageBand);
      if (typeof data.certify === "boolean") {
        if (has) {
          // The confirmation is asked once. Answering the other way later, or "of age" after "under age", is refused,
          // so a person who said they are under age cannot simply try again.
          if (data.certify === wasAdult) return;
          throw new HttpsError("failed-precondition", "age_locked");
        }
        if (!data.certify) {
          tx.set(ref, {ageBand: "under18", ageYears: 0, ageBandSetAtMs: nowMs}, {merge: true});
        } else if (certified > 18) {
          tx.set(ref, {ageBand: age.bandFor(certified), ageYears: age.cappedYears(certified), ageBandSetAtMs: nowMs}, {merge: true});
        } else {
          tx.set(ref, {ageBand: "18+", ageBandSetAtMs: nowMs}, {merge: true});
        }
        return;
      }
      const bounds = age.yearBounds(data.birthYear, new Date(nowMs).getUTCFullYear());
      if (!bounds) throw new HttpsError("invalid-argument", "bad_birth_year");
      if (bounds.atMost < minAge) {
        // Even the oldest this year allows is under the minimum.
        if (has) throw new HttpsError("failed-precondition", "age_locked"); // already on record: only support changes it
        tx.set(ref, {ageBand: "under18", ageYears: age.cappedYears(bounds.atLeast), ageBandSetAtMs: nowMs}, {merge: true});
        return;
      }
      if (bounds.atLeast < minAge) return; // the birth year alone cannot tell; the confirmation decides
      const current = has ? age.lowerBound(existing, nowMs) : -1;
      if (has && !wasAdult) throw new HttpsError("failed-precondition", "age_locked"); // under age on record: no retry
      if (has && wasAdult && !(bounds.atLeast > current)) return; // a year only ever raises what is on record
      tx.set(ref, {ageBand: age.bandFor(bounds.atLeast), ageYears: age.cappedYears(bounds.atLeast), ageBandSetAtMs: nowMs}, {merge: true});
    });
    const status = await appStatus(uid, nowMs);
    return {ageBand: status.profile.ageBand, allowed: status.allowed, minAge: status.minAge,
      undecided: !status.profile.ageBand};
  }

  const years = age.ageOn(data.birthDate, new Date(nowMs));
  const band = age.bandFor(years);
  if (!band) throw new HttpsError("invalid-argument", "bad_birth_date");
  const ageYears = age.cappedYears(years);
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? snap.data() : null;
    if (existing && existing.ageBand === band) {
      // Same band: keep the original stamp, so the 15-minute window is never reopened. A profile saved before
      // s3.4.083 has no ageYears yet: record it once, counted back to the original stamp (which stays as it is).
      if (!Number.isInteger(existing.ageYears)) {
        tx.set(ref, {ageYears: age.yearsAtStamp(years, existing.ageBandSetAtMs, nowMs)}, {merge: true});
      }
      return;
    }
    if (!age.mayChange(existing, nowMs)) throw new HttpsError("failed-precondition", "age_locked");
    tx.set(ref, {ageBand: band, ageYears, ageBandSetAtMs: nowMs}, {merge: true});
  });
  const status = await appStatus(uid, nowMs);
  return {ageBand: band, allowed: status.allowed, minAge: status.minAge};
});

exports.__ageGateHelpers = {appStatusFor: appStatus, assertAdult, assertBookingAge, readProfile, readBand: readProfile, loadRules,
  resetRulesCache: () => { rulesCache = {at: 0, rules: null}; }};
