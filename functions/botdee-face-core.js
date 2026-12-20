/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Face (beta) — pure helpers. Feature key `botDeeFace` (Features & Services), layered on `botDeeVoice`.
   The face is display only: Gemini Live still hears, thinks (via ask_botdee) and speaks. Anam renders a lip-synced
   video from the audio the browser forwards ("audio passthrough"); it gets no LLM, no tools and no mic.
   Optional cloned voice: Cartesia speaks Gemini's output transcript in the owner's consented voice; the admin
   switch `voice` = "google" | "donald" in botDeeFaceSettings/default picks it, and any failure falls back to Google.
   s3.4.022 (owner-approved, Dec 10 2026): voice "anam" (the default) = the owner's cloned voice hosted on Anam.
   BOT DEE Voice then runs through Anam's custom-LLM mode (llmId CUSTOMER_CLIENT_V1): Anam hears the patron and
   speaks in the clone, BOT DEE's own brain (executeBotSession) answers, and the patron's camera can ride along.
   Google's voice is only heard when Anam is not configured, or when a patron picks "backup voice" in My BOT DEE.
   Design: "BOT DEE Face: Talking Avatar Beta Design" (Claude Doc). Wiring: docs/FEATURE-WIRING.md → "BOT DEE Face". */
"use strict";

const FEATURE_KEY = "botDeeFace";
const SETTINGS_COLLECTION = "botDeeFaceSettings";
const SETTINGS_DOC = "default";
const SESSIONS = "botDeeFaceSessions";
const THROTTLE = "botDeeFaceThrottle";
const VOICES = Object.freeze(["anam", "google", "donald"]);
// Owner's cloned voice on Anam (voice ID from Anam Lab, given by the owner Dec 10 2026). Override: anamVoiceId.
const OWNER_ANAM_VOICE_ID = "7c242650-5ade-4545-9e41-9f7e127d6a92";
const CLONE_LLM_ID = "CUSTOMER_CLIENT_V1"; // Anam hears + speaks; BOT DEE's brain answers
const DEFAULT_AVATAR_MODEL = "cara-4.1-express";

const ANAM_TOKEN_URL = "https://api.anam.ai/v1/auth/session-token";
const CARTESIA_TOKEN_URL = "https://api.cartesia.ai/access-token";
const CARTESIA_VERSION = process.env.FLOQR_CARTESIA_VERSION || "2026-08-14";
const CARTESIA_MODELS = Object.freeze(["sonic-3.6", "sonic-3.5", "sonic-3", "sonic-latest"]);
const CARTESIA_TOKEN_TTL_S = 15 * 60;

const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // same as botDeeVoiceSessions
const THROTTLE_WINDOW_MS = 10 * 60 * 1000;
// The face sleeps after ~30 s without BOT DEE speaking and wakes on the next request, so a busy
// 10-minute talk can need several tokens. Anam Free also ends sessions at 3 minutes.
const THROTTLE_MAX = 40;
const DEFAULT_IDLE_SECONDS = 30;
const DEFAULT_MAX_SESSION_SECONDS = 180; // Anam Free plan conversation cap
const PROVIDER_TIMEOUT_MS = 6000;

const ID_RE = /^[A-Za-z0-9_-]{6,80}$/;
const MODEL_RE = /^[a-z0-9][a-z0-9.-]{1,40}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanUuid(raw) {
  const value = String(raw || "").trim().toLowerCase();
  return UUID_RE.test(value) ? value : "";
}

function cleanId(raw) {
  const value = String(raw || "").trim();
  return ID_RE.test(value) ? value : "";
}

function clampInt(raw, min, max, fallback) {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/** Still portrait shown while the face sleeps: same-origin path or https only. */
function cleanPortraitUrl(raw) {
  const value = String(raw || "").trim();
  if (/^\.\/images\/[A-Za-z0-9/_.-]+\.(jpg|jpeg|png|webp)$/i.test(value)) return value;
  if (/^https:\/\/[^\s"'<>]+$/i.test(value) && value.length <= 500) return value;
  return "";
}

function cleanName(raw) {
  return String(raw || "").replace(/[<>"`]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Admin settings doc botDeeFaceSettings/default (Functions-only; edited in the Firebase console or
 * `scripts/seed-accounts-profile.js`). Unknown or bad values fall back to the safe default.
 */
function normalizeFaceSettings(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  // Owner rule (Dec 10 2026): BOT DEE speaks in the owner's cloned voice at all times → "anam" by default.
  const voice = VOICES.includes(String(row.voice || "").trim()) ? String(row.voice).trim() : "anam";
  const avatarModel = String(row.avatarModel || "").trim();
  const cartesiaModel = String(row.cartesiaModel || "").trim();
  return {
    avatarId: cleanId(row.avatarId),
    avatarModel: MODEL_RE.test(avatarModel) ? avatarModel : "",
    voice,
    anamVoiceId: cleanUuid(row.anamVoiceId) || OWNER_ANAM_VOICE_ID,
    // s3.4.024: the cloned voice runs whenever Anam is configured, whatever the older `voice` field says
    // (settings saved during the Face beta still say "google"/"donald"). Emergency off switch: cloneVoice: false.
    cloneVoice: row.cloneVoice !== false,
    // Patron camera (BOT DEE Vision) on the cloned-voice path. On unless the owner sets vision: false.
    vision: row.vision !== false,
    cartesiaVoiceId: cleanId(row.cartesiaVoiceId),
    cartesiaModel: CARTESIA_MODELS.includes(cartesiaModel) ? cartesiaModel : "sonic-3",
    portraitUrl: cleanPortraitUrl(row.portraitUrl),
    likenessName: cleanName(row.likenessName),
    // Owner rule (Dec 10 2026): rooms keep their space. Off unless set to true, and then only a member-size tile.
    faceInRooms: row.faceInRooms === true,
    idleSeconds: clampInt(row.idleSeconds, 10, 300, DEFAULT_IDLE_SECONDS),
    maxSessionSeconds: clampInt(row.maxSessionSeconds, 60, 2 * 60 * 60, DEFAULT_MAX_SESSION_SECONDS)
  };
}

/** A Firebase secret that is unset, empty or the placeholder "none" counts as missing. */
function usableKey(raw) {
  const value = String(raw || "").trim();
  return value && value.toLowerCase() !== "none" ? value : "";
}

/** Which voice this session gets. Donald's voice needs the switch, a voice id and a Cartesia key. */
function effectiveVoice(settings, cartesiaKey) {
  const s = settings || {};
  return s.voice === "donald" && s.cartesiaVoiceId && usableKey(cartesiaKey) ? "donald" : "google";
}

/**
 * The cloned-voice path (Anam custom LLM) can run: Anam key, avatar and voice id set, not switched off.
 * Owner rule (Dec 10 2026): BOT DEE speaks in the owner's cloned voice at all times, so the older `voice`
 * switch ("google" | "donald", used by the audio-passthrough face) does not turn the clone off.
 */
function cloneVoiceReady(settings, anamKey) {
  const s = settings || {};
  return s.cloneVoice !== false && !!usableKey(anamKey) && !!s.avatarId && !!s.anamVoiceId;
}

/** Why the face cannot start (empty = it can). Mode comes from the caller's active voice session. */
function blockedReason(settings, anamKey, mode) {
  const s = settings || {};
  if (!usableKey(anamKey) || !s.avatarId) return "face_not_configured";
  if (mode === "room" && s.faceInRooms === false) return "face_off_in_rooms";
  return "";
}

/** Anam session token (audio passthrough: the avatar only lip-syncs audio we send; no Anam LLM, voice or mic). */
function anamTokenRequest({apiKey, settings} = {}) {
  const s = settings || {};
  const personaConfig = {avatarId: s.avatarId, enableAudioPassthrough: true};
  if (s.avatarModel) personaConfig.avatarModel = s.avatarModel;
  if (s.maxSessionSeconds) personaConfig.maxSessionLengthSeconds = s.maxSessionSeconds;
  return {
    url: ANAM_TOKEN_URL,
    init: {
      method: "POST",
      headers: {"Content-Type": "application/json", Authorization: `Bearer ${apiKey}`},
      body: JSON.stringify({personaConfig})
    }
  };
}

/**
 * Anam session token for the cloned-voice path. llmId CUSTOMER_CLIENT_V1 turns Anam's own brain off: Anam does
 * speech-to-text, the owner's voice and lip-sync; the browser sends BOT DEE's replies with a talk stream.
 */
function anamCloneTokenRequest({apiKey, settings} = {}) {
  const s = settings || {};
  const personaConfig = {
    name: "BOT DEE",
    avatarId: s.avatarId,
    avatarModel: s.avatarModel || DEFAULT_AVATAR_MODEL,
    voiceId: s.anamVoiceId || OWNER_ANAM_VOICE_ID,
    llmId: CLONE_LLM_ID
  };
  if (s.maxSessionSeconds) personaConfig.maxSessionLengthSeconds = s.maxSessionSeconds;
  return {
    url: ANAM_TOKEN_URL,
    init: {
      method: "POST",
      headers: {"Content-Type": "application/json", Authorization: `Bearer ${apiKey}`},
      body: JSON.stringify({personaConfig})
    }
  };
}

/** Browser payload for the cloned-voice path. showFace = the caller may see the face (botDeeFace access). */
function cloneClientPayload({settings, anamSessionToken, voiceSessionId, mode, showFace, outfit} = {}) {
  const s = settings || {};
  const room = mode === "room";
  return {
    ok: true,
    engine: "anam",
    anamSessionToken,
    voiceSessionId,
    outfit: String(outfit || ""),
    mode: room ? "room" : "private",
    showFace: !!showFace && (!room || s.faceInRooms === true),
    // Camera: private chats only (a Room shares turns with friends).
    vision: !!s.vision && !room,
    portraitUrl: s.portraitUrl || "",
    likenessName: s.likenessName || "",
    maxSessionSeconds: s.maxSessionSeconds || DEFAULT_MAX_SESSION_SECONDS
  };
}

/** Cartesia short-lived access token, TTS only, for the browser's streaming connection. */
function cartesiaTokenRequest({apiKey} = {}) {
  return {
    url: CARTESIA_TOKEN_URL,
    init: {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cartesia-Version": CARTESIA_VERSION,
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({grants: {tts: true}, expires_in: CARTESIA_TOKEN_TTL_S})
    }
  };
}

/** Why a provider call failed, from the error text ("http_402", a 429 body, a timeout). Never contains a key or user data. */
function providerReason(err) {
  const text = String(err && (err.message || err) || "").toLowerCase();
  const status = (text.match(/http_(\d{3})/) || text.match(/\b(4\d\d|5\d\d)\b/) || [])[1] || "";
  if (/quota|credit|billing|resource_exhausted|prepay|exceeded|insufficient|limit/.test(text) || ["402", "429"].includes(status)) return "quota_or_credits";
  if (["401", "403"].includes(status) || /api key|unauthenticated|permission|forbidden/.test(text)) return "key_or_access";
  if (status.startsWith("5")) return "provider_down";
  if (/timeout|timed out|abort/.test(text)) return "timeout";
  if (/token_missing/.test(text)) return "provider_changed";
  return "unknown";
}

function pickToken(json, field) {
  const value = json && typeof json === "object" ? json[field] : "";
  return typeof value === "string" && value.length >= 8 && value.length <= 8192 ? value : "";
}

/** Sliding-window rate limit (pure; caller runs it in a transaction). */
function nextThrottle(prev, nowMs) {
  const row = prev && typeof prev === "object" ? prev : {};
  const start = Number(row.windowStartMs) || 0;
  const fresh = !start || nowMs - start >= THROTTLE_WINDOW_MS;
  const count = fresh ? 1 : (Number(row.count) || 0) + 1;
  return {
    allowed: count <= THROTTLE_MAX,
    row: {windowStartMs: fresh ? nowMs : start, count, updatedAtMs: nowMs}
  };
}

/** The face rides on the caller's own active voice session (same uid, active, not expired). */
function voiceSessionUsable(row, uid, nowMs) {
  if (!row || typeof row !== "object") return false;
  if (String(row.uid || "") !== String(uid || "")) return false;
  if (row.status !== "active") return false;
  return Number(row.expiresAtMs) > nowMs;
}

/** What the browser gets back. No API keys; tokens are short-lived and single-purpose. */
function clientPayload({settings, anamSessionToken, voice, cartesiaToken} = {}) {
  const s = settings || {};
  const donald = voice === "donald" && !!cartesiaToken;
  return {
    ok: true,
    anamSessionToken,
    voice: donald ? "donald" : "google",
    cartesia: donald
      ? {token: cartesiaToken, voiceId: s.cartesiaVoiceId, model: s.cartesiaModel, version: CARTESIA_VERSION}
      : null,
    portraitUrl: s.portraitUrl || "",
    likenessName: s.likenessName || "",
    idleSeconds: s.idleSeconds || DEFAULT_IDLE_SECONDS,
    maxSessionSeconds: s.maxSessionSeconds || DEFAULT_MAX_SESSION_SECONDS
  };
}

module.exports = {
  providerReason,
  FEATURE_KEY,
  SETTINGS_COLLECTION,
  SETTINGS_DOC,
  SESSIONS,
  THROTTLE,
  VOICES,
  OWNER_ANAM_VOICE_ID,
  CLONE_LLM_ID,
  DEFAULT_AVATAR_MODEL,
  ANAM_TOKEN_URL,
  CARTESIA_TOKEN_URL,
  CARTESIA_VERSION,
  CARTESIA_MODELS,
  SESSION_TTL_MS,
  THROTTLE_WINDOW_MS,
  THROTTLE_MAX,
  PROVIDER_TIMEOUT_MS,
  normalizeFaceSettings,
  usableKey,
  effectiveVoice,
  cloneVoiceReady,
  blockedReason,
  anamTokenRequest,
  anamCloneTokenRequest,
  cloneClientPayload,
  cleanUuid,
  cartesiaTokenRequest,
  pickToken,
  nextThrottle,
  voiceSessionUsable,
  clientPayload
};
