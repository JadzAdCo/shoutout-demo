/* Age gate callables (s3.4.026). setAgeBand stores only users/{uid}.ageBand (+ ageBandSetAtMs), never the date.
 * assertAdult is shared by Translate (and next by BOT DEE / My Likeness). Pure logic: ./age-gate-core.js. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const age = require("./age-gate-core");

if (!admin.apps.length) admin.initializeApp();

const OPTS = {region: "us-central1", timeoutSeconds: 15, memory: "256MiB"};

function db() {
  return admin.firestore();
}

async function readBand(uid) {
  const snap = await db().collection("users").doc(uid).get();
  const row = snap.exists ? snap.data() : {};
  return {ageBand: age.BANDS.includes(row.ageBand) ? row.ageBand : "", ageBandSetAtMs: Number(row.ageBandSetAtMs || 0)};
}

/** Throws failed-precondition "age_required" (not answered yet) or permission-denied "age_restricted" (under 18). */
async function assertAdult(uid) {
  const {ageBand} = await readBand(uid);
  if (!ageBand) throw new HttpsError("failed-precondition", "age_required");
  if (!age.isAdult(ageBand)) throw new HttpsError("permission-denied", "age_restricted");
  return ageBand;
}

exports.getAgeBand = onCall(OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const {ageBand} = await readBand(request.auth.uid);
  return {ageBand};
});

exports.setAgeBand = onCall(OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const nowMs = Date.now();
  const years = age.ageOn(request.data?.birthDate, new Date(nowMs));
  const band = age.bandFor(years);
  if (!band) throw new HttpsError("invalid-argument", "bad_birth_date");
  const ref = db().collection("users").doc(uid);
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? snap.data() : null;
    if (!age.mayChange(existing, nowMs) && existing.ageBand !== band) throw new HttpsError("failed-precondition", "age_locked");
    tx.set(ref, {ageBand: band, ageBandSetAtMs: nowMs}, {merge: true});
  });
  return {ageBand: band};
});

exports.__ageGateHelpers = {assertAdult, readBand};
