/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Voice (Gemini Live) beta — callables.
   startBotDeeVoice: Auth + botDee + botDeeVoice gates → one-use Gemini Live ephemeral token, locked to BOT DEE's
   model / persona / ask_botdee tool, plus a voiceSessionId. The browser talks to Gemini Live directly; the Gemini
   API key never leaves Functions. Real answers still go through executeBotSession (same gates, tools, thread).
   endBotDeeVoice: closes the voice session with counts only (no transcript, no audio, no IP).
   Wiring: docs/FEATURE-WIRING.md → "BOT DEE Voice (beta)". */
"use strict";

const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const admin = require("firebase-admin");
const voice = require("./botdee-voice-core");
const threads = require("./bot-dee-thread");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const VOICE_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB", secrets: [GEMINI_API_KEY]};
const END_OPTS = {region: "us-central1", timeoutSeconds: 15, memory: "256MiB"};

function db() {
  return admin.firestore();
}

function geminiKey() {
  const fromEnv = String(process.env.GEMINI_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  try {
    return String(GEMINI_API_KEY.value() || "").trim();
  } catch (_) {
    return "";
  }
}

async function assertVoiceAccess(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to talk to BOT DEE.");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  await audit.assertFeatureAccess(request.auth, voice.FEATURE_KEY, request);
  return request.auth.uid;
}

async function consumeThrottle(uid, nowMs) {
  const ref = db().collection(voice.THROTTLE).doc(uid);
  let allowed = false;
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = voice.nextThrottle(snap.exists ? snap.data() : null, nowMs);
    allowed = next.allowed;
    tx.set(ref, next.row);
  });
  if (!allowed) throw new HttpsError("resource-exhausted", "Voice is busy. Try again in a few minutes.");
}

/** Reuse an active voice session (reconnect after ~10 min Live limit) or open a new one. */
async function openOrResume(uid, requestedId, mode, nowMs) {
  const wanted = voice.clipVoiceSessionId(requestedId);
  if (wanted) {
    const ref = db().collection(voice.SESSIONS).doc(wanted);
    const snap = await ref.get();
    if (snap.exists && voice.sessionResumable(snap.data(), uid, nowMs)) {
      await ref.set({lastTokenAtMs: nowMs, tokenCount: admin.firestore.FieldValue.increment(1)}, {merge: true});
      return {id: wanted, resumed: true};
    }
  }
  const id = voice.mintVoiceSessionId();
  await db().collection(voice.SESSIONS).doc(id).set({
    uid,
    mode,
    model: voice.LIVE_MODEL,
    status: "active",
    createdAtMs: nowMs,
    lastTokenAtMs: nowMs,
    tokenCount: 1,
    expiresAtMs: nowMs + voice.SESSION_TTL_MS,
    expiresAt: admin.firestore.Timestamp.fromMillis(nowMs + voice.SESSION_TTL_MS)
  });
  return {id, resumed: false};
}

async function loadSeedTurns(uid) {
  try {
    const settings = await threads.loadSettings();
    if (!settings.durableThreads) return [];
    const stored = await threads.loadThreadState(uid, settings);
    if (stored.idleEnded) return [];
    return voice.seedTurns(stored.history);
  } catch (err) {
    console.warn("BOT DEE voice seed failed", err?.message || err);
    return [];
  }
}

/** The Master Admin's pronunciation list for Gemini Live; the built-in list if it can't be read. */
async function savedPronunciation() {
  try {
    const pron = require("./botdee-pronunciation-core");
    const snap = await db().collection(pron.COLLECTION).doc(pron.DOC_ID).get();
    return pron.entriesFromDoc(snap.exists ? snap.data() || {} : null).filter(e => e.enabled);
  } catch (err) {
    console.warn("BOT DEE voice pronunciation load failed", err?.message || err);
    return null;
  }
}

exports.startBotDeeVoice = onCall(VOICE_OPTS, async request => {
  const uid = await assertVoiceAccess(request);
  const apiKey = geminiKey();
  if (!apiKey) throw new HttpsError("failed-precondition", "Voice is not configured yet.");
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);

  const mode = voice.normalizeMode(request.data?.mode);
  const lang = voice.normalizeLang(request.data?.uiLanguage);
  const session = await openOrResume(uid, request.data?.voiceSessionId, mode, nowMs);
  const config = voice.buildLiveConfig({lang, mode, pronunciation: await savedPronunciation()});

  let token;
  try {
    const {GoogleGenAI} = require("@google/genai");
    const ai = new GoogleGenAI({apiKey, httpOptions: {apiVersion: voice.LIVE_API_VERSION}});
    token = await ai.authTokens.create({config: voice.buildTokenConfig({config, nowMs})});
  } catch (err) {
    const reason = require("./botdee-face-core").providerReason(err);
    console.error("BOT DEE voice token failed", reason, err?.message || err);
    throw new HttpsError("unavailable", "Voice is unavailable right now. You can still type.", {reason});
  }
  if (!token?.name) throw new HttpsError("unavailable", "Voice is unavailable right now. You can still type.");

  return {
    ok: true,
    token: token.name,
    apiVersion: voice.LIVE_API_VERSION,
    model: voice.LIVE_MODEL,
    voiceSessionId: session.id,
    resumed: session.resumed,
    mode,
    setup: voice.toWireSetup(voice.LIVE_MODEL, config, ""),
    seedTurns: session.resumed ? [] : await loadSeedTurns(uid),
    tokenExpiresAtMs: nowMs + voice.TOKEN_TTL_MS
  };
});

exports.endBotDeeVoice = onCall(END_OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to talk to BOT DEE.");
  const id = voice.clipVoiceSessionId(request.data?.voiceSessionId);
  if (!id) return {ok: true, skipped: true};
  const ref = db().collection(voice.SESSIONS).doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data().uid !== request.auth.uid) return {ok: true, skipped: true};
  await ref.set({
    status: "ended",
    endedAtMs: Date.now(),
    endReason: voice.endReason(request.data?.reason),
    stats: voice.endStats(request.data?.stats)
  }, {merge: true});
  return {ok: true};
});

exports.__botDeeVoiceHelpers = {assertVoiceAccess, openOrResume};
