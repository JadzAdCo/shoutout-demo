/* Age reviews (s3.5.079; ADR docs/adr/0034-age-review.md).
 *   requestAgeReview   a patron blocked by the age check asks FLOQR to review their age
 *   listAgeReviews     Master Admin: pending requests, or one patron by email or id
 *   resetPatronAge     Master Admin: after FLOQR verified the patron, clear their age so the age check asks again
 *   declineAgeReview   Master Admin: close a request without changing the age
 * Pure logic: ./age-review-core.js. The age itself is cleared on users/{uid} (ageBand, ageYears, ageBandSetAtMs). */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const core = require("./age-review-core");
const ageGate = require("./age-gate-functions");
const {isServerAdminEmail} = require("./admin-trust");
const screens = require("./admin-screens-core");

if (!admin.apps.length) admin.initializeApp();

const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const db = () => admin.firestore();

function requireMaster(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const token = request.auth.token || {};
  const isMaster = token.masterAdmin === true || (token.email_verified === true && isServerAdminEmail(token.email));
  if (!isMaster) throw new HttpsError("permission-denied", "Master Admin required.");
  return {uid: request.auth.uid};
}

exports.requestAgeReview = onCall(OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const nowMs = Date.now();
  const status = await ageGate.__ageGateHelpers.appStatusFor(uid, nowMs);
  if (!status.profile.ageBand || status.allowed) throw new HttpsError("failed-precondition", "not_blocked");
  const ref = db().collection("users").doc(uid);
  let outcome = "";
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? snap.data().ageReview : null;
    const can = core.canRequest(existing, nowMs);
    if (!can.ok) { outcome = can.why; return; }
    tx.set(ref, {ageReview: core.requested(existing, nowMs)}, {merge: true});
    outcome = "pending";
  });
  if (outcome === "declined_recently") throw new HttpsError("failed-precondition", "declined_recently");
  return {status: "pending"};
});

function row(uid, d) {
  const u = d || {};
  return {
    uid,
    name: String(u.fullName || u.displayName || "").slice(0, 80),
    email: String(u.email || "").slice(0, 120),
    country: String(u.countryCode || u.country || "").slice(0, 40),
    ageBand: String(u.ageBand || ""),
    ageYears: Number.isInteger(u.ageYears) ? u.ageYears : null,
    review: u.ageReview ? {
      status: String(u.ageReview.status || ""), requestedAtMs: Number(u.ageReview.requestedAtMs || 0),
      resolvedAtMs: Number(u.ageReview.resolvedAtMs || 0), history: Array.isArray(u.ageReview.history) ? u.ageReview.history : []
    } : null
  };
}

exports.listAgeReviews = onCall(OPTS, async request => {
  requireMaster(request);
  const lookup = core.clean(request.data?.lookup, 160);
  if (lookup) {
    let uid = core.UID_RE.test(lookup) && !lookup.includes("@") && lookup.length >= 20 ? lookup : "";
    if (!uid && lookup.includes("@")) {
      try { uid = (await admin.auth().getUserByEmail(lookup)).uid; } catch (_) { uid = ""; }
      // s3.5.091: a patron who signs in by mobile has no email in Auth; match the email typed in the profile too.
      if (!uid) {
        const hit = await db().collection("users").where("email", "==", lookup.toLowerCase()).limit(2).get();
        if (hit.size === 1) uid = hit.docs[0].id;
      }
    } else if (!uid) {
      // username or @handle
      const handle = lookup.replace(/^@+/, "").toLowerCase();
      for (const [field, value] of [["username", handle], ["floqrHandle", `@${handle}`]]) {
        const hit = await db().collection("users").where(field, "==", value).limit(2).get();
        if (hit.size === 1) { uid = hit.docs[0].id; break; }
      }
    }
    if (!uid) return {rows: [], note: "No patron found for that email or id."};
    const snap = await db().collection("users").doc(uid).get();
    // ADR 0069: a patron who asked for the review gave their details for it. Anyone else shows as a handle or an account ID.
    const found = snap.exists ? row(uid, snap.data()) : null;
    if (found && found.review?.status !== "pending" && await screens.isOn(db())) Object.assign(found, {name: screens.labelOf(uid, snap.data()), email: ""});
    return {rows: found ? [found] : [], note: snap.exists ? "" : "No patron found for that email or id."};
  }
  const snap = await db().collection("users").where("ageReview.status", "==", "pending").limit(50).get();
  return {rows: snap.docs.map(d => row(d.id, d.data())), note: ""};
});

async function resolve(request, action) {
  const actor = requireMaster(request);
  const {errors, reason, uid} = core.validateResolve(request.data || {}, action);
  if (errors.length) throw new HttpsError("invalid-argument", errors.join(" "));
  const ref = db().collection("users").doc(uid);
  const nowMs = Date.now();
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "No such patron.");
    const d = snap.data();
    if (action === "reset") {
      if (!d.ageBand) throw new HttpsError("failed-precondition", "no_age_on_record");
      tx.set(ref, {
        ageBand: admin.firestore.FieldValue.delete(),
        ageYears: admin.firestore.FieldValue.delete(),
        ageBandSetAtMs: admin.firestore.FieldValue.delete(),
        ageReview: core.resolved(d.ageReview, "reset", actor.uid, reason, nowMs)
      }, {merge: true});
    } else {
      tx.set(ref, {ageReview: core.resolved(d.ageReview, "declined", actor.uid, reason, nowMs)}, {merge: true});
    }
  });
  return {ok: true, action};
}

exports.resetPatronAge = onCall(OPTS, request => resolve(request, "reset"));
exports.declineAgeReview = onCall(OPTS, request => resolve(request, "declined"));
