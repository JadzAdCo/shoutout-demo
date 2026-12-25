/* Email sign-in that redirects to mobile sign-in (s3.5.092; ADR docs/adr/0037-email-to-sms-redirect.md).
 *   emailSignInRoute       {email} -> {route: "email"} or {route: "sms", hint, locked}. Only a VERIFIED email redirects.
 *   checkSmsRedirectNumber {email, phone} -> {ok:true} when the full number is the account's number; 3 wrong tries lock 24 h.
 * The SMS code itself is sent and checked by Firebase Auth (signInWithPhoneNumber), so signing in lands on the same account. */
"use strict";

const crypto = require("crypto");
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const dc = require("./data-classification-core");
const core = require("./sms-redirect-core");
const contact = require("./contact-verify-core");
const unifier = require("./account-unifier-core");

if (!admin.apps.length) admin.initializeApp();
const JOB = "smsRedirect";
const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const db = () => admin.firestore();
const col = name => { dc.systemJob(JOB, name); return db().collection(name); };

function deviceKey(request) {
  const ip = String(request.rawRequest?.headers?.["x-forwarded-for"] || request.rawRequest?.ip || "").split(",")[0].trim();
  return ip ? crypto.createHash("sha256").update(`smsRedirect|${ip}`).digest("hex").slice(0, 40) : "";
}

async function throttle(request) {
  const key = deviceKey(request);
  if (!key) return;
  const ref = col("smsRedirectThrottle").doc(key);
  const next = core.deviceCount((await ref.get()).data?.(), Date.now());
  await ref.set({...next.patch, expireAt: new Date(Date.now() + core.DEVICE_WINDOW_MS)});
  if (!next.allowed) throw new HttpsError("resource-exhausted", "Too many tries from this device. Try again in an hour.");
}

/** The live account that holds this verified email and signs in by mobile, or null. */
async function mobileOwner(email) {
  const id = contact.emailIndexId(email);
  if (!id) return null;
  const idx = await col("emailIndex").doc(id).get();
  const uid = idx.exists ? contact.text(idx.data()?.uid, 128) : "";
  if (!uid) return null;
  const row = (await col("users").doc(uid).get()).data?.() || {};
  if (row.accountStatus === "merged" || row.mergedInto) return null;
  let auth;
  try { auth = await admin.auth().getUser(uid); } catch (_) { return null; }
  return core.signsInByMobile(auth) ? {id, uid, phone: auth.phoneNumber} : null;
}

exports.emailSignInRoute = onCall(OPTS, async request => {
  await throttle(request);
  const email = contact.normalizeEmail(request.data?.email);
  const owner = email ? await mobileOwner(email) : null;
  if (!owner) return {route: "email"};
  const attempts = (await col("smsRedirectAttempts").doc(owner.id).get()).data?.() || {};
  return {route: "sms", hint: core.maskPhone(owner.phone), locked: Number(attempts.lockedUntilMs || 0) > Date.now()};
});

exports.checkSmsRedirectNumber = onCall(OPTS, async request => {
  await throttle(request);
  const email = contact.normalizeEmail(request.data?.email);
  const owner = email ? await mobileOwner(email) : null;
  if (!owner) throw new HttpsError("failed-precondition", "Use the email sign-in for this address.");
  const ref = col("smsRedirectAttempts").doc(owner.id);
  const now = Date.now();
  const result = core.tryNumber((await ref.get()).data?.() || {}, unifier.normalizePhoneE164(request.data?.phone), owner.phone, now);
  if (result.ok || result.patch.fails !== undefined) await ref.set({...result.patch, expireAt: new Date(now + core.LOCK_MS)}, {merge: true});
  if (!result.ok) {
    throw new HttpsError("permission-denied", result.code === "locked" ? "Too many tries. Try again in 24 hours." : "That does not match.", {code: result.code, attemptsLeft: result.attemptsLeft});
  }
  return {ok: true};
});
