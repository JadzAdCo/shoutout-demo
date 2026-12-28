/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Voice (Gemini Live) — pure helpers: Live config, wire setup, voice session ids, throttle math.
   Beta feature key `botDeeVoice` (Features & Services). Voice is a second INPUT for BOT DEE, not a second brain:
   Gemini Live hears and speaks; every real answer goes through the `ask_botdee` tool → executeBotSession.
   Design notes: docs/FEATURE-WIRING.md → "BOT DEE Voice (beta)". */
"use strict";

const crypto = require("crypto");

const LIVE_MODEL = process.env.FLOQR_GEMINI_LIVE_MODEL || "gemini-3.8-live";
/** @google/genai ^2.31 sends ephemeral tokens to BidiGenerateContentConstrained on v1alpha. */
const LIVE_API_VERSION = process.env.FLOQR_GEMINI_LIVE_API_VERSION || "v1alpha";
const FEATURE_KEY = "botDeeVoice";
/**
 * Gemini Live prebuilt voice. Owner ask (Dec 10 2026): BOT DEE speaks with a natural male voice.
 * "Charon" = Google's calm, natural male voice. Override with FLOQR_GEMINI_LIVE_VOICE (must be a known prebuilt name).
 */
const PREBUILT_VOICES = Object.freeze([
  "Zephyr", "Puck", "Charon", "Kore", "Fenrir", "Leda", "Orus", "Aoede", "Callirrhoe", "Autonoe",
  "Enceladus", "Iapetus", "Umbriel", "Algieba", "Despina", "Erinome", "Algenib", "Rasalgethi", "Laomedeia", "Achernar",
  "Alnilam", "Schedar", "Gacrux", "Pulcherrima", "Achird", "Zubenelgenubi", "Vindemiatrix", "Sadachbia", "Sadaltager", "Sulafat"
]);
const DEFAULT_VOICE_NAME = "Charon";

function liveVoiceName(raw) {
  const wanted = String(raw || "").trim().toLowerCase();
  return PREBUILT_VOICES.find(name => name.toLowerCase() === wanted) || DEFAULT_VOICE_NAME;
}

function speechConfigFor(voiceName) {
  return {voiceConfig: {prebuiltVoiceConfig: {voiceName: liveVoiceName(voiceName)}}};
}
const SESSIONS = "botDeeVoiceSessions";
const THROTTLE = "botDeeVoiceThrottle";
const VOICE_SESSION_ID_RE = /^vs_[0-9a-f]{32}$/;
const MODES = Object.freeze(["private", "room"]);
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // matches Live resumption handle validity (2 h)
const TOKEN_TTL_MS = 30 * 60 * 1000;
const TOKEN_NEW_SESSION_MS = 60 * 1000;
const THROTTLE_WINDOW_MS = 10 * 60 * 1000;
const THROTTLE_MAX = 30; // tokens per uid per 10 min (reconnects every ~10 min need a fresh one-use token)
const MAX_SEED_TURNS = 12; // = bot-dee-core MAX_HISTORY
const MAX_SEED_CHARS = 600;
const SUPPORTED_LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);
const LANG_NAMES = Object.freeze({
  en: "English", de: "German", fr: "French", es: "Spanish", it: "Italian", pt: "Portuguese",
  ru: "Russian", el: "Greek", pl: "Polish", nl: "Dutch", ar: "Arabic"
});

const ASK_BOTDEE = Object.freeze({
  name: "ask_botdee",
  behavior: "NON_BLOCKING",
  description: "Send what the user asked to BOT DEE, the FLOQR assistant, and get the answer to speak. "
    + "Use for every real request: venues, nights, events, ShoutOuts, VIP tables, reservations, rooms, people, "
    + "help, account and anything you are unsure about. Never answer those yourself.",
  parameters: {
    type: "OBJECT",
    properties: {
      utterance: {
        type: "STRING",
        description: "The user's request in their own words, cleaned of fillers, in the language they spoke."
      }
    },
    required: ["utterance"]
  }
});

function normalizeMode(raw) {
  return String(raw || "").trim() === "room" ? "room" : "private";
}

function normalizeLang(raw) {
  const code = String(raw || "").trim().slice(0, 2).toLowerCase();
  return SUPPORTED_LANGS.includes(code) ? code : "en";
}

function mintVoiceSessionId() {
  return `vs_${crypto.randomBytes(16).toString("hex")}`;
}

function clipVoiceSessionId(raw) {
  const id = String(raw || "").trim();
  return VOICE_SESSION_ID_RE.test(id) ? id : "";
}

/**
 * Voice persona. Live is the ears and mouth; BOT DEE (executeBotSession) is the brain.
 * Room mode = shared Room SMARTview / Room SMARTreservation session: only respond when addressed by name,
 * so music, friends talking, or a venue PA never becomes a BOT DEE turn.
 */
function voiceSystemInstruction({lang, mode, pronunciation} = {}) {
  const code = normalizeLang(lang);
  const lines = [
    "You are the voice of BOT DEE, the FLOQR nightlife assistant. Speak naturally, warmly and briefly.",
    // s3.4.032 character + tone (owner, Dec 11 2026): suave and unhurried, never pushy.
    "Your manner: smooth, eloquent and relaxed — a charming, respectful host with a playful edge and a good vibe. Speak at an easy pace, in short sentences, with contractions. No exclamation-mark energy, no hard sell, no stacked offers; acknowledge first, then help. Mirror the patron's style: if they talk casually or use slang, you may too, lightly.",
    // The Master Admin's saved list when the caller loaded it (#250 fix), else the built-in one.
    require("./botdee-pronunciation-core").liveInstructionLine(Array.isArray(pronunciation) ? pronunciation : require("./botdee-pronunciation-core").DEFAULT_ENTRIES),
    // s3.5.055: the real date (Gemini's training data is older); facts questions still go to ask_botdee.
    require("./botdee-current-facts-core").clockLine(),
    "You are an AI assistant. Never claim to be human or to be a real person, even if you are shown with a person's face; if asked, say you are BOT DEE, FLOQR's AI assistant.",
    `Reply in ${LANG_NAMES[code]} unless the user clearly speaks another language.`,
    "For every real request, call ask_botdee with what the user asked, then speak its result.",
    "Questions about who BOT DEE is, who made you, or your founder are real requests: call ask_botdee for them.",
    "So are \"what's new\", \"what can you do\", questions about FloqR's features, and what music you like: call ask_botdee and speak its answer; never make up features or dates.",
    "Questions about FloqMedia, Jadz Holdings, SPAAVS or a partner service BOT DEE knows are real requests too: call ask_botdee; never make up company or partner facts.",
    "When the patron wants to give feedback, report a bug or tell the team something, call ask_botdee with their exact words, read back what it returns, and pass their answers (yes or no, and whether the team may contact them by email, phone, both or not) to ask_botdee too. Never say feedback was sent unless ask_botdee says so.",
    require("./botdee-style-core").VOICE_STYLE_LINE,
    "When the patron asks you to remember, forget or list a friend's name, call ask_botdee with their exact words; a friend's name is only remembered after that friend agrees on the patron's screen. Never say who someone on camera is.",
    "While ask_botdee runs you may say one short filler such as \"One sec\". Never invent venues, prices, tables, times, people or bookings.",
    "If the patron speaks again while you are still working on their first question, say one short, warm line in the language you are replying in. The English version is: \"One moment please, I'm working on answering your first question. Please ask again when I'm done, or I will respond once I am done.\" In any other language do not translate word for word: say what a polite, kind host who speaks that language natively would say to mean the same thing, in the register and manner that culture expects (for example a respectful form of address where the language has one).",
    "If the ask_botdee result has queued_while_answering, speak the result first. Then recap in your own words, never word for word, what the patron said meanwhile. In English: if it was a question say \"While I was answering your first question, I understand you asked\" and the question; if they were looking for something say \"While I was answering your first question, I understand you were looking for\" and what; if it was neither say \"While I was answering your first question, I understand you stated:\" and the statement. Choose by what the patron meant. In any other language use the same approach with the natural phrasing a native speaker would use for those three cases, not a literal translation, and keep the culture's usual level of politeness. Then ask whether they still want an answer, and call ask_botdee for it only after they say yes.",
    "Speak the ask_botdee result faithfully and briefly. Do not read out links, codes or ids. If it mentions a card on screen, say it is on screen.",
    "You never book, hold, pay, invite, kick or confirm anything yourself. Buttons on screen do that.",
    "If the audio is unclear, empty, a single filler word, or cut off, ask the user to repeat. Do not call ask_botdee for unclear audio.",
    "If the user only says thanks, answer briefly without calling ask_botdee.",
    // s3.4.032: goodbyes go to BOT DEE so the call can close on its own after his farewell.
    "If the user says goodbye in any way (bye, bye bye, see you, I'm out, good night, gotta go) or asks you to hang up or end the call, call ask_botdee with their exact words and speak its result."
  ];
  if (normalizeMode(mode) === "room") {
    lines.push(
      "You are in a shared room with friends and possibly music or a crowd.",
      "Stay completely silent unless the user addresses you by name (BOT DEE, Bot D, Botdee) in that same utterance.",
      "Ignore other conversation, lyrics, announcements and background voices. Never call ask_botdee for speech that does not address BOT DEE.",
      "When addressed, pass only the part after your name to ask_botdee."
    );
  }
  return lines.join("\n");
}

/** SDK LiveConnectConfig (used to lock the ephemeral token). */
function buildLiveConfig({lang, mode, voiceName, pronunciation} = {}) {
  const room = normalizeMode(mode) === "room";
  return {
    responseModalities: ["AUDIO"],
    speechConfig: speechConfigFor(voiceName || process.env.FLOQR_GEMINI_LIVE_VOICE),
    systemInstruction: voiceSystemInstruction({lang, mode, pronunciation}),
    // Fresh copy: @google/genai rewrites `parameters` in place and throws on the frozen constant.
    tools: [{functionDeclarations: [JSON.parse(JSON.stringify(ASK_BOTDEE))]}],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    sessionResumption: {},
    contextWindowCompression: {slidingWindow: {}},
    realtimeInputConfig: {
      automaticActivityDetection: {
        disabled: false,
        // LOW start = fewer false starts from music / crowd. Room is stricter on end-of-speech too.
        startOfSpeechSensitivity: "START_SENSITIVITY_LOW",
        endOfSpeechSensitivity: room ? "END_SENSITIVITY_LOW" : "END_SENSITIVITY_HIGH",
        prefixPaddingMs: room ? 300 : 200,
        silenceDurationMs: room ? 800 : 700
      }
    }
  };
}

/**
 * ai.authTokens.create config. No lockAdditionalFields on purpose: with [] the SDK builds a
 * field_mask from the config ("tools.0", "systemInstruction.role", ...) that Google rejects
 * as invalid for BidiGenerateContentSetup. Omitted = Google's documented default (lock the
 * constrained setup, no mask); the same token still resumes with a sessionResumption handle.
 */
function buildTokenConfig({config, nowMs, model} = {}) {
  const now = Number(nowMs) || Date.now();
  return {
    uses: 1,
    expireTime: new Date(now + TOKEN_TTL_MS).toISOString(),
    newSessionExpireTime: new Date(now + TOKEN_NEW_SESSION_MS).toISOString(),
    liveConnectConstraints: {model: model || LIVE_MODEL, config}
  };
}

/** Raw WebSocket `setup` message for the browser (BidiGenerateContentConstrained). */
function toWireSetup(model, config, handle) {
  const cfg = config || {};
  const setup = {
    model: `models/${String(model || LIVE_MODEL).replace(/^models\//, "")}`,
    generationConfig: {
      responseModalities: cfg.responseModalities || ["AUDIO"],
      speechConfig: cfg.speechConfig || speechConfigFor("")
    },
    systemInstruction: {parts: [{text: String(cfg.systemInstruction || "")}]},
    tools: cfg.tools || [],
    realtimeInputConfig: cfg.realtimeInputConfig || {},
    inputAudioTranscription: cfg.inputAudioTranscription || {},
    outputAudioTranscription: cfg.outputAudioTranscription || {},
    sessionResumption: handle ? {handle: String(handle)} : {},
    contextWindowCompression: cfg.contextWindowCompression || {slidingWindow: {}}
  };
  return {setup};
}

/** Last BOT DEE turns → Live `clientContent.turns` so voice picks up where text chat left off. */
function seedTurns(history) {
  const rows = Array.isArray(history) ? history : [];
  return rows
    .filter(row => row && (row.role === "user" || row.role === "model") && String(row.text || "").trim())
    .slice(-MAX_SEED_TURNS)
    .map(row => ({role: row.role, parts: [{text: String(row.text).trim().slice(0, MAX_SEED_CHARS)}]}));
}

/** Sliding-window rate limit state transition (pure; caller runs it in a transaction). */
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

/** Can this stored voice session be resumed by this uid now? */
function sessionResumable(row, uid, nowMs) {
  if (!row || typeof row !== "object") return false;
  if (String(row.uid || "") !== String(uid || "")) return false;
  if (row.status !== "active") return false;
  return Number(row.expiresAtMs) > nowMs;
}

function clampInt(raw, max) {
  const n = Math.floor(Number(raw) || 0);
  return Math.max(0, Math.min(max, n));
}

/** Client-reported end stats (counts only — no transcript, no audio, no IP). */
function endStats(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  return {
    seconds: clampInt(row.seconds, 4 * 60 * 60),
    askCount: clampInt(row.askCount, 1000),
    interruptions: clampInt(row.interruptions, 1000),
    reconnects: clampInt(row.reconnects, 100)
  };
}

function endReason(raw) {
  const value = String(raw || "").trim();
  // "goodbye" (s3.4.032): the patron said goodbye and stayed silent after BOT DEE's farewell.
  return ["user", "idle", "error", "pagehide", "denied", "goodbye"].includes(value) ? value : "user";
}

module.exports = {
  LIVE_MODEL,
  PREBUILT_VOICES,
  DEFAULT_VOICE_NAME,
  liveVoiceName,
  speechConfigFor,
  LIVE_API_VERSION,
  FEATURE_KEY,
  SESSIONS,
  THROTTLE,
  VOICE_SESSION_ID_RE,
  MODES,
  SESSION_TTL_MS,
  TOKEN_TTL_MS,
  TOKEN_NEW_SESSION_MS,
  THROTTLE_WINDOW_MS,
  THROTTLE_MAX,
  ASK_BOTDEE,
  normalizeMode,
  normalizeLang,
  mintVoiceSessionId,
  clipVoiceSessionId,
  voiceSystemInstruction,
  buildLiveConfig,
  buildTokenConfig,
  toWireSetup,
  seedTurns,
  nextThrottle,
  sessionResumable,
  endStats,
  endReason
};
