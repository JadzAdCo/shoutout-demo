/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Face (beta) — callable startBotDeeFace.
   Gates: Auth + botDee + botDeeVoice + botDeeFace, and the caller's own active BOT DEE Voice session.
   Returns a short-lived Anam session token (audio passthrough) and, when the admin voice switch is "donald",
   a short-lived Cartesia TTS token. API keys never leave Functions. Any provider failure returns a clear code
   so the browser stays voice-only (face) or uses Google's voice (Cartesia).
   Deploy only with the owner's OK: commit tag [firebase-deploy-face]. Secrets BOTDEE_ANAM_API_KEY and
   BOTDEE_CARTESIA_API_KEY must exist first (value "none" is fine for Cartesia until a voice is cloned).
   s3.4.022 callable startBotDeeCloneVoice (owner-approved Dec 10 2026): BOT DEE Voice on the owner's cloned Anam
   voice. Gates: Auth + botDee + botDeeVoice (botDeeFace only decides whether the face is shown). Opens or resumes
   the same botDeeVoiceSessions row as Gemini Live, then returns a short-lived Anam token in custom-LLM mode.
   s3.5.045 (owner-approved Dec 19 2026): Outfits stage 2. startBotDeeCloneVoice also takes localHour, localMonthDay and
   an optional outfit key, and builds the Anam token with that outfit's avatar (ADR 0026). A failure there never blocks
   the voice: BOT DEE keeps the default face avatar.
   Wiring: docs/FEATURE-WIRING.md → "BOT DEE Face (beta)". */
"use strict";

const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const admin = require("firebase-admin");
const face = require("./botdee-face-core");
const voice = require("./botdee-voice-core");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();

const ANAM_API_KEY = defineSecret("BOTDEE_ANAM_API_KEY");
const CARTESIA_API_KEY = defineSecret("BOTDEE_CARTESIA_API_KEY");
const FACE_OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB", secrets: [ANAM_API_KEY, CARTESIA_API_KEY]};

function db() {
  return admin.firestore();
}

function secretValue(secret, envName) {
  const fromEnv = face.usableKey(process.env[envName]);
  if (fromEnv) return fromEnv;
  try {
    return face.usableKey(secret.value());
  } catch (_) {
    return "";
  }
}

async function assertFaceAccess(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to talk to BOT DEE.");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  await audit.assertFeatureAccess(request.auth, voice.FEATURE_KEY, request);
  await audit.assertFeatureAccess(request.auth, face.FEATURE_KEY, request);
  return request.auth.uid;
}

async function consumeThrottle(uid, nowMs) {
  const ref = db().collection(face.THROTTLE).doc(uid);
  let allowed = false;
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = face.nextThrottle(snap.exists ? snap.data() : null, nowMs);
    allowed = next.allowed;
    tx.set(ref, next.row);
  });
  if (!allowed) throw new HttpsError("resource-exhausted", "face_busy");
}

async function loadSettings() {
  const snap = await db().collection(face.SETTINGS_COLLECTION).doc(face.SETTINGS_DOC).get();
  return face.normalizeFaceSettings(snap.exists ? snap.data() : {});
}

async function postForToken({url, init}, field) {
  const res = await fetch(url, {...init, signal: AbortSignal.timeout(face.PROVIDER_TIMEOUT_MS)});
  if (!res.ok) throw new Error(`http_${res.status}`);
  const token = face.pickToken(await res.json(), field);
  if (!token) throw new Error("token_missing");
  return token;
}

exports.startBotDeeFace = onCall(FACE_OPTS, async request => {
  const uid = await assertFaceAccess(request);
  const nowMs = Date.now();
  const voiceSessionId = voice.clipVoiceSessionId(request.data?.voiceSessionId);
  if (!voiceSessionId) throw new HttpsError("failed-precondition", "voice_session_required");
  const voiceSnap = await db().collection(voice.SESSIONS).doc(voiceSessionId).get();
  const voiceRow = voiceSnap.exists ? voiceSnap.data() : null;
  if (!face.voiceSessionUsable(voiceRow, uid, nowMs)) {
    throw new HttpsError("failed-precondition", "voice_session_required");
  }

  const settings = await loadSettings();
  const anamKey = secretValue(ANAM_API_KEY, "BOTDEE_ANAM_API_KEY");
  const blocked = face.blockedReason(settings, anamKey, voiceRow.mode);
  if (blocked) throw new HttpsError("failed-precondition", blocked);
  await consumeThrottle(uid, nowMs);

  let anamSessionToken;
  try {
    anamSessionToken = await postForToken(face.anamTokenRequest({apiKey: anamKey, settings}), "sessionToken");
  } catch (err) {
    console.error("BOT DEE face Anam token failed", err?.message || err);
    throw new HttpsError("unavailable", "face_unavailable");
  }

  const cartesiaKey = secretValue(CARTESIA_API_KEY, "BOTDEE_CARTESIA_API_KEY");
  let chosenVoice = face.effectiveVoice(settings, cartesiaKey);
  let cartesiaToken = "";
  if (chosenVoice === "donald") {
    try {
      cartesiaToken = await postForToken(face.cartesiaTokenRequest({apiKey: cartesiaKey}), "token");
    } catch (err) {
      console.warn("BOT DEE face Cartesia token failed; using Google voice", err?.message || err);
      chosenVoice = "google";
    }
  }

  await db().collection(face.SESSIONS).doc(voiceSessionId).set({
    uid,
    mode: voiceRow.mode === "room" ? "room" : "private",
    lastTokenAtMs: nowMs,
    tokenCount: admin.firestore.FieldValue.increment(1),
    voice: chosenVoice,
    expiresAtMs: nowMs + face.SESSION_TTL_MS,
    expiresAt: admin.firestore.Timestamp.fromMillis(nowMs + face.SESSION_TTL_MS)
  }, {merge: true});

  return face.clientPayload({settings, anamSessionToken, voice: chosenVoice, cartesiaToken});
});

async function callerMaySeeFace(request) {
  try {
    await audit.assertFeatureAccess(request.auth, face.FEATURE_KEY, request);
    return true;
  } catch (_) {
    return false;
  }
}

/** Outfits (ADR 0026): which avatar this session opens with. The patron's hour and date are used once, never stored. */
async function outfitForSession(settings, data) {
  try {
    const outfits = require("./botdee-outfits-functions").__botDeeOutfitHelpers;
    const asked = require("./botdee-outfits-core").cleanKey(data?.outfit);
    let pick = null;
    if (asked) {
      const avatarId = await outfits.avatarForOutfit(db(), asked);
      if (avatarId) pick = {outfit: asked, avatarId};
    }
    if (!pick) pick = await outfits.openingOutfit(db(), data);
    if (!pick?.avatarId) return {outfit: "", tokenSettings: settings};
    return {outfit: pick.outfit, tokenSettings: {...settings, avatarId: pick.avatarId}};
  } catch (err) {
    console.warn("BOT DEE outfit not applied; default face used", err?.message || err);
    return {outfit: "", tokenSettings: settings};
  }
}

exports.startBotDeeCloneVoice = onCall(FACE_OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to talk to BOT DEE.");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  await audit.assertFeatureAccess(request.auth, voice.FEATURE_KEY, request);
  const uid = request.auth.uid;
  const nowMs = Date.now();

  const settings = await loadSettings();
  const anamKey = secretValue(ANAM_API_KEY, "BOTDEE_ANAM_API_KEY");
  // Not configured → the browser keeps today's Gemini Live voice. Not an error the patron sees.
  if (!face.cloneVoiceReady(settings, anamKey)) throw new HttpsError("failed-precondition", "clone_voice_not_configured");
  await consumeThrottle(uid, nowMs);

  const mode = voice.normalizeMode(request.data?.mode);
  const {openOrResume} = require("./botdee-voice-functions").__botDeeVoiceHelpers;
  const session = await openOrResume(uid, request.data?.voiceSessionId, mode, nowMs);

  const {outfit: pickedOutfit, tokenSettings} = await outfitForSession(settings, request.data);

  let anamSessionToken;
  let outfit = pickedOutfit;
  try {
    anamSessionToken = await postForToken(face.anamCloneTokenRequest({apiKey: anamKey, settings: tokenSettings}), "sessionToken");
  } catch (err) {
    if (outfit) {
      // Bugbot on #364: an outfit avatar the provider rejects must never take the voice down. Keep the default face and
      // report outfit "" so the browser sees the outfit was not applied (a swap rolls back to the previous outfit).
      console.warn("BOT DEE outfit avatar rejected; default face used", outfit, face.providerReason(err));
      outfit = "";
      try {
        anamSessionToken = await postForToken(face.anamCloneTokenRequest({apiKey: anamKey, settings}), "sessionToken");
      } catch (retryErr) {
        const reason = face.providerReason(retryErr);
        console.error("BOT DEE clone voice Anam token failed", reason, retryErr?.message || retryErr);
        throw new HttpsError("unavailable", "clone_voice_unavailable", {reason});
      }
    } else {
      const reason = face.providerReason(err);
      console.error("BOT DEE clone voice Anam token failed", reason, err?.message || err);
      throw new HttpsError("unavailable", "clone_voice_unavailable", {reason});
    }
  }

  const showFace = await callerMaySeeFace(request);
  await db().collection(face.SESSIONS).doc(session.id).set({
    uid,
    mode,
    lastTokenAtMs: nowMs,
    tokenCount: admin.firestore.FieldValue.increment(1),
    voice: "anam",
    showFace,
    expiresAtMs: nowMs + face.SESSION_TTL_MS,
    expiresAt: admin.firestore.Timestamp.fromMillis(nowMs + face.SESSION_TTL_MS)
  }, {merge: true});

  return face.cloneClientPayload({settings, anamSessionToken, voiceSessionId: session.id, mode, showFace, outfit});
});

exports.__botDeeFaceHelpers = {assertFaceAccess, loadSettings};
