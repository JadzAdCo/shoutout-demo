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
const meter = require("./cloud-usage-meter");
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

/** A failed make (Gemini error, refusal, empty reply, save error) does not use up one of the day's portraits. */
async function refundThrottle(uid) {
  const ref = db().collection(pc.THROTTLE).doc(uid);
  try {
    await db().runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (snap.exists) tx.set(ref, pc.refundThrottle(snap.data()), {merge: true});
    });
  } catch (err) {
    console.warn("botDeePortrait refund failed", String(err?.message || err).slice(0, 200));
  }
}

function orThrow(fn, kind = "invalid-argument") {
  try {
    return fn();
  } catch (err) {
    throw new HttpsError(kind, err.code || "bad_request");
  }
}

/** Deletes one Storage file. Not-found counts as done; any other error is thrown so callers never report a false delete. */
async function removeFile(path) {
  if (!path) return;
  await admin.storage().bucket().file(path).delete({ignoreNotFound: true});
}

/** Best effort for files that are already replaced: returns the paths that could not be removed so they stay tracked. */
async function removeFiles(paths) {
  const left = [];
  for (const path of paths) {
    try {
      await removeFile(path);
    } catch (err) {
      console.warn("botDeePortrait file delete failed", path, String(err?.message || err).slice(0, 200));
      left.push(path);
    }
  }
  return left;
}

async function savePortrait(path, buffer, mimeType) {
  const bucket = admin.storage().bucket();
  const token = crypto.randomUUID();
  await bucket.file(path).save(buffer, {
    resumable: false,
    contentType: mimeType,
    metadata: {
      cacheControl: "private, max-age=3600",
      contentDisposition: `attachment; filename="${pc.downloadName(mimeType)}"`,
      metadata: {firebaseStorageDownloadTokens: token, floqrGeneratedBy: "botdee-portrait"}
    }
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${encodeURIComponent(token)}`;
}

function faceRef() {
  return db().collection(FACE_SETTINGS.collection).doc(FACE_SETTINGS.doc);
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
    meter.recordGeminiUsage("portrait", res);
    picked = pc.pickImage(res);
  } catch (err) {
    console.warn("makeBotDeePortrait gemini failed", String(err?.message || err).slice(0, 300));
    await refundThrottle(uid);
    throw new HttpsError("unavailable", "portrait_failed");
  }
  if (!picked.ok) {
    await refundThrottle(uid);
    throw new HttpsError("failed-precondition", picked.reason);
  }

  // Unique per call, so two overlapping makes (two tabs, double submit) never write the same file.
  const path = pc.storagePath(uid, nowMs, picked.mimeType).replace(/(\.[a-z]+)$/, `-${crypto.randomUUID().slice(0, 8)}$1`);
  let url;
  try {
    url = await savePortrait(path, Buffer.from(picked.data, "base64"), picked.mimeType);
  } catch (err) {
    await refundThrottle(uid);
    throw new HttpsError("unavailable", "portrait_failed");
  }

  // Swap the row in one transaction: the newest committed make wins, the previous file is queued for delete, and
  // when the old portrait is the live BOT DEE Face still, Face moves to the new URL instead of a deleted file.
  const ref = db().collection(pc.COLLECTION).doc(uid);
  let plan;
  let row;
  try {
    await db().runTransaction(async tx => {
      const [before, face] = await Promise.all([tx.get(ref), tx.get(faceRef())]);
      const old = before.exists ? before.data() : null;
      plan = pc.planReplace(uid, old, face.exists ? face.data().portraitUrl : "", path);
      row = {
        uid,
        url,
        storagePath: path,
        stalePaths: [],
        background,
        model: IMAGE_MODEL,
        createdAtMs: nowMs,
        consent: {...consent, agreedAtMs: nowMs},
        usedForBotDeeFace: plan.carryFace,
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      };
      tx.set(ref, row);
      if (plan.carryFace) {
        tx.set(faceRef(), {portraitUrl: url, portraitFromUid: uid, portraitSetAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true});
      }
    });
  } catch (err) {
    await removeFiles([path]);
    await refundThrottle(uid);
    throw new HttpsError("aborted", "portrait_failed");
  }
  const left = await removeFiles(plan.deletePaths);
  if (left.length) await ref.set({stalePaths: admin.firestore.FieldValue.arrayUnion(...left)}, {merge: true});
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
  const paths = pc.planReplace(uid, row, "", "").deletePaths;
  // Files first: if Storage refuses, the row stays so the file is still tracked, and the person is told.
  try {
    for (const path of paths) await removeFile(path);
  } catch (err) {
    console.warn("deleteBotDeePortrait file delete failed", String(err?.message || err).slice(0, 200));
    throw new HttpsError("unavailable", "portrait_delete_failed");
  }
  await db().runTransaction(async tx => {
    const face = await tx.get(faceRef());
    const f = face.exists ? face.data() : {};
    if (row.url && (f.portraitUrl === row.url || f.portraitFromUid === uid)) {
      tx.set(faceRef(), {portraitUrl: f.portraitUrl === row.url ? "" : f.portraitUrl || "", portraitFromUid: ""}, {merge: true});
    }
    tx.delete(ref);
  });
  return {deleted: true};
});

exports.useBotDeePortraitForFace = onCall(LIGHT_OPTS, async request => {
  const uid = await assertAccess(request);
  const viewer = await audit.viewerFor(request.auth);
  if (viewer.isMasterAdmin !== true) throw new HttpsError("permission-denied", "master_admin_only");
  const ref = db().collection(pc.COLLECTION).doc(uid);
  let url = "";
  await db().runTransaction(async tx => {
    const [snap, face] = await Promise.all([tx.get(ref), tx.get(faceRef())]);
    const portrait = snap.exists ? pc.publicPortrait(snap.data()) : null;
    if (!portrait) throw new HttpsError("failed-precondition", "portrait_missing");
    const previousUid = face.exists ? String(face.data().portraitFromUid || "") : "";
    // Only one row may say "Used for BOT DEE Face": clear the previous admin's flag.
    if (previousUid && previousUid !== uid) {
      const prevRef = db().collection(pc.COLLECTION).doc(previousUid);
      const prev = await tx.get(prevRef);
      if (prev.exists) tx.set(prevRef, {usedForBotDeeFace: false}, {merge: true});
    }
    url = portrait.url;
    tx.set(faceRef(), {portraitUrl: url, portraitFromUid: uid, portraitSetAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true});
    tx.set(ref, {usedForBotDeeFace: true}, {merge: true});
  });
  return {ok: true, portraitUrl: url};
});

exports.__portraitInternals = {IMAGE_MODEL, assertAccess};
