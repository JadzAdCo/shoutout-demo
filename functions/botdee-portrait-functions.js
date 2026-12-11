/* My AI portrait (beta, feature key "botDeePortrait") — callables.
 *   makeBotDeePortrait    → photo of yourself + consent → Gemini image edit → one clean portrait, stored per uid
 *   getBotDeePortrait     → your current portrait (or null)
 *   deleteBotDeePortrait  → removes your portrait file and row
 *   useBotDeePortraitForFace → Master Admin only: sets their own portrait as botDeeFaceSettings/default.portraitUrl
 * Gates: Auth + Features & Services "botDeePortrait" (test feature: Master Admins + granted beta testers), 18+ age band.
 * The uploaded photo is never stored. Deploy only with the owner's OK: commit tag [firebase-deploy-portrait].
 * Pure logic: ./botdee-portrait-core.js. Wiring: docs/FEATURE-WIRING.md → "My AI portrait (beta)". */
"use strict";

const crypto = require("crypto");
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {GoogleGenAI} = require("@google/genai");
const pc = require("./botdee-portrait-core");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const IMAGE_MODEL = process.env.FLOQR_PORTRAIT_IMAGE_MODEL || process.env.FLOQR_GEMINI_IMAGE_MODEL || "gemini-3.1-flash-image";
const MAKE_OPTS = {region: "us-central1", timeoutSeconds: 120, memory: "1GiB", secrets: [GEMINI_API_KEY]};
const LIGHT_OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB"};
const FACE_SETTINGS = {collection: "botDeeFaceSettings", doc: "default"};

function db() {
  return admin.firestore();
}

function apiKey() {
  const fromEnv = String(process.env.GEMINI_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  try {
    return String(GEMINI_API_KEY.value() || "").trim();
  } catch (_) {
    return "";
  }
}

async function assertAccess(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to make your portrait.");
  await audit.assertFeatureAccess(request.auth, pc.FEATURE_KEY, request);
  // 18+ only (Gemini API terms; age gate s3.4.026). Band comes from setAgeBand, never from the client.
  await require("./age-gate-functions").__ageGateHelpers.assertAdult(request.auth.uid);
  return request.auth.uid;
}

async function consumeThrottle(uid, nowMs) {
  const ref = db().collection(pc.THROTTLE).doc(uid);
  let allowed = false;
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = pc.nextThrottle(snap.exists ? snap.data() : null, nowMs);
    allowed = next.allowed;
    tx.set(ref, {...next.row, expireAt: admin.firestore.Timestamp.fromMillis(nowMs + pc.THROTTLE_WINDOW_MS)});
  });
  if (!allowed) throw new HttpsError("resource-exhausted", "portrait_busy");
}

function orThrow(fn, kind = "invalid-argument") {
  try {
    return fn();
  } catch (err) {
    throw new HttpsError(kind, err.code || "bad_request");
  }
}

async function removeFile(path) {
  if (!path) return;
  try {
    await admin.storage().bucket().file(path).delete({ignoreNotFound: true});
  } catch (_) {}
}

async function savePortrait(path, buffer, mimeType) {
  const bucket = admin.storage().bucket();
  const token = crypto.randomUUID();
  await bucket.file(path).save(buffer, {
    resumable: false,
    contentType: mimeType,
    metadata: {cacheControl: "private, max-age=3600", metadata: {firebaseStorageDownloadTokens: token, floqrGeneratedBy: "botdee-portrait"}}
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${encodeURIComponent(token)}`;
}

exports.makeBotDeePortrait = onCall(MAKE_OPTS, async request => {
  const uid = await assertAccess(request);
  const consent = orThrow(() => pc.checkConsent(request.data?.consent), "failed-precondition");
  const image = orThrow(() => pc.readImage(request.data?.imageBase64, request.data?.mimeType));
  const background = pc.cleanBackground(request.data?.background);
  const key = apiKey();
  if (!key) throw new HttpsError("failed-precondition", "portrait_not_configured");
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);

  let picked;
  try {
    const ai = new GoogleGenAI({apiKey: key});
    const res = await ai.models.generateContent({
      model: IMAGE_MODEL,
      contents: [{role: "user", parts: [{inlineData: {mimeType: image.mimeType, data: image.data}}, {text: pc.buildPrompt(background)}]}],
      config: {responseModalities: ["IMAGE", "TEXT"], imageConfig: {aspectRatio: "1:1"}}
    });
    picked = pc.pickImage(res);
  } catch (err) {
    console.warn("makeBotDeePortrait gemini failed", String(err?.message || err).slice(0, 300));
    throw new HttpsError("unavailable", "portrait_failed");
  }
  if (!picked.ok) throw new HttpsError("failed-precondition", picked.reason);

  const ref = db().collection(pc.COLLECTION).doc(uid);
  const before = await ref.get();
  const path = pc.storagePath(uid, nowMs, picked.mimeType);
  const url = await savePortrait(path, Buffer.from(picked.data, "base64"), picked.mimeType);
  const row = {
    uid,
    url,
    storagePath: path,
    background,
    model: IMAGE_MODEL,
    createdAtMs: nowMs,
    consent: {...consent, agreedAtMs: nowMs},
    usedForBotDeeFace: false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  };
  await ref.set(row);
  // Keep one portrait per person: the old file goes once the new one is saved.
  const oldPath = before.exists ? before.data().storagePath : "";
  if (oldPath && oldPath !== path && pc.ownsPath(uid, oldPath)) await removeFile(oldPath);
  return {portrait: pc.publicPortrait(row), consentVersion: pc.CONSENT_VERSION};
});

exports.getBotDeePortrait = onCall(LIGHT_OPTS, async request => {
  const uid = await assertAccess(request);
  const snap = await db().collection(pc.COLLECTION).doc(uid).get();
  const viewer = await audit.viewerFor(request.auth);
  return {
    portrait: snap.exists ? pc.publicPortrait(snap.data()) : null,
    consentVersion: pc.CONSENT_VERSION,
    canUseForFace: viewer.isMasterAdmin === true
  };
});

exports.deleteBotDeePortrait = onCall(LIGHT_OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  // No feature gate: anyone may always delete their own portrait, even after the beta is turned off.
  const uid = request.auth.uid;
  const ref = db().collection(pc.COLLECTION).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return {deleted: false};
  const row = snap.data();
  if (pc.ownsPath(uid, row.storagePath)) await removeFile(row.storagePath);
  if (row.usedForBotDeeFace === true) {
    const faceRef = db().collection(FACE_SETTINGS.collection).doc(FACE_SETTINGS.doc);
    const face = await faceRef.get();
    if (face.exists && face.data().portraitUrl === row.url) await faceRef.set({portraitUrl: ""}, {merge: true});
  }
  await ref.delete();
  return {deleted: true};
});

exports.useBotDeePortraitForFace = onCall(LIGHT_OPTS, async request => {
  const uid = await assertAccess(request);
  const viewer = await audit.viewerFor(request.auth);
  if (viewer.isMasterAdmin !== true) throw new HttpsError("permission-denied", "master_admin_only");
  const ref = db().collection(pc.COLLECTION).doc(uid);
  const snap = await ref.get();
  const portrait = snap.exists ? pc.publicPortrait(snap.data()) : null;
  if (!portrait) throw new HttpsError("failed-precondition", "portrait_missing");
  await db().collection(FACE_SETTINGS.collection).doc(FACE_SETTINGS.doc).set({
    portraitUrl: portrait.url,
    portraitFromUid: uid,
    portraitSetAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge: true});
  await ref.set({usedForBotDeeFace: true}, {merge: true});
  return {ok: true, portraitUrl: portrait.url};
});

exports.__portraitInternals = {IMAGE_MODEL, assertAccess};
