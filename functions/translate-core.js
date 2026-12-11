/* Translate (beta, feature key "translate") — pure logic shared by translate-functions.js and tests.
 * Three modes (owner-approved Dec 11 2026):
 *   pair     — Mode 1 "Share earbuds": one phone, one pair of earbuds, Left/Right speaker. Stateless turns.
 *   p2p      — Mode 2 "Phone to phone": two patrons, each on their own phone, in a 2-seat room.
 *   meeting  — Mode 3 "Meeting room": up to 8 patrons, each picks the language they hear.
 * Privacy: audio is never stored. Room turns keep text only and expire after ROOM_TTL_MS.
 * Wiring: docs/FEATURE-WIRING.md → "Translate (beta)". */
"use strict";

const crypto = require("crypto");

const FEATURE_KEY = "translate";
const ROOMS = "translateRooms";
const CODES = "translateRoomCodes";
const TURNS = "turns";
const THROTTLE = "translateThrottle";

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 10 * 60 * 1000;
const MEETING_CAP = 8;
const P2P_CAP = 2;
const MAX_AUDIO_BYTES = 1500 * 1024;
const MAX_SAMPLE_BYTES = 400 * 1024;
const MAX_TEXT_CHARS = 1200;
const MAX_NAME_CHARS = 40;
const THROTTLE_WINDOW_MS = 60 * 60 * 1000;
const THROTTLE_LIMIT = 240;
const AUDIO_TYPES = Object.freeze(["audio/wav", "audio/x-wav", "audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/aac"]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Languages a patron can choose to hear. English names are for prompts; native names for the UI. */
const LANGUAGES = Object.freeze([
  {code: "en", name: "English", native: "English"},
  {code: "es", name: "Spanish", native: "Español"},
  {code: "fr", name: "French", native: "Français"},
  {code: "de", name: "German", native: "Deutsch"},
  {code: "it", name: "Italian", native: "Italiano"},
  {code: "pt", name: "Portuguese", native: "Português"},
  {code: "nl", name: "Dutch", native: "Nederlands"},
  {code: "pl", name: "Polish", native: "Polski"},
  {code: "el", name: "Greek", native: "Ελληνικά"},
  {code: "ru", name: "Russian", native: "Русский"},
  {code: "ar", name: "Arabic", native: "العربية"},
  {code: "tr", name: "Turkish", native: "Türkçe"},
  {code: "hi", name: "Hindi", native: "हिन्दी"},
  {code: "ja", name: "Japanese", native: "日本語"},
  {code: "ko", name: "Korean", native: "한국어"},
  {code: "zh", name: "Chinese (Mandarin)", native: "中文"},
  {code: "yo", name: "Yoruba", native: "Yorùbá"},
  {code: "sw", name: "Swahili", native: "Kiswahili"}
].map(row => Object.freeze(row)));
const LANGUAGE_CODES = Object.freeze(LANGUAGES.map(row => row.code));

function languageName(code) {
  const row = LANGUAGES.find(l => l.code === code);
  return row ? row.name : "";
}

/** "es-MX" → "es"; unknown → "" (callers decide the fallback). */
function normalizeLang(value) {
  const base = String(value || "").trim().toLowerCase().replace("_", "-").split("-")[0];
  return LANGUAGE_CODES.includes(base) ? base : "";
}

function cleanText(value, max = MAX_TEXT_CHARS) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanName(value) {
  const name = cleanText(value, MAX_NAME_CHARS).replace(/[<>"`]/g, "");
  return name;
}

/** Validate a base64 audio clip. Returns {data, mimeType, bytes} or throws Error(code). */
function readAudio(base64, mimeType, maxBytes = MAX_AUDIO_BYTES) {
  const type = String(mimeType || "").toLowerCase().split(";")[0].trim();
  if (!AUDIO_TYPES.includes(type)) throw codeError("bad_audio_type");
  const data = String(base64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw codeError("bad_audio");
  const bytes = Math.floor(data.length * 3 / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (bytes < 1000) throw codeError("audio_too_short");
  if (bytes > maxBytes) throw codeError("audio_too_long");
  return {data, mimeType: type === "audio/x-wav" ? "audio/wav" : type, bytes};
}

function codeError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

/** Pull the first JSON object out of a model reply (tolerates ```json fences). */
function parseJsonReply(text) {
  const raw = String(text || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch (_) {
    return null;
  }
}

const RULES = [
  "Translate naturally and faithfully, as a skilled human interpreter would, keeping the speaker's meaning, tone and register.",
  "Do not add, explain, censor or answer anything. Never reply to the speaker yourself.",
  "Keep names of people, venues and brands as they are.",
  "If there is no clear speech (silence, noise, music only), return an empty transcript."
].join(" ");

/** Mode 1 enrollment: the patron says their name. */
function introPrompt(side) {
  return [
    `This clip is a person wearing the ${side === "right" ? "right" : "left"} earbud introducing themselves.`,
    "Return JSON only: {\"name\": first name they said (or \"\"), \"language\": ISO 639-1 code of the language they spoke,",
    "\"transcript\": exactly what they said}.",
    `Use one of these codes when it fits: ${LANGUAGE_CODES.join(", ")}.`
  ].join(" ");
}

/** Mode 1 turn: decide who spoke (Left or Right) and translate into the other person's language. */
function pairPrompt(left, right, forceSpeaker = "") {
  const l = speakerLine("LEFT", left);
  const r = speakerLine("RIGHT", right);
  const forced = forceSpeaker === "left" || forceSpeaker === "right";
  return [
    "You are BOT DEE's interpreter for two people sharing one pair of earbuds.",
    l, r,
    "Reference voice clips may follow, each labelled. The last clip is the new speech to handle.",
    forced
      ? `The speaker is the ${forceSpeaker.toUpperCase()} earbud person (confirmed by tapping); set "speaker" to "${forceSpeaker}".`
      : "Decide who spoke, mainly from the language used and secondarily from the voice.",
    `Then translate what they said into the OTHER person's language. ${RULES}`,
    "Return JSON only: {\"speaker\": \"left\" | \"right\" | \"unknown\", \"sourceLanguage\": ISO 639-1 code,",
    "\"transcript\": what was said, in the original language, \"translation\": the translation, \"confidence\": 0 to 1}."
  ].join(" ");
}

function speakerLine(label, s) {
  const name = cleanName(s?.name) || (label === "LEFT" ? "Left" : "Right");
  const lang = normalizeLang(s?.language);
  return `${label} earbud: ${name}, speaks ${languageName(lang) || "an unknown language"} (${lang || "?"}).`;
}

/** Modes 2 + 3: transcribe once, translate into every language somebody in the room hears. */
function roomPrompt(speakerName, speakerLang, targets) {
  const list = targets.map(code => `"${code}" (${languageName(code)})`).join(", ");
  return [
    `You are BOT DEE's interpreter in a FLOQR Translate room. The speaker is ${cleanName(speakerName) || "a member"},`,
    `who usually speaks ${languageName(speakerLang) || "an unknown language"}.`,
    `Transcribe what they said and translate it into each of these languages: ${list}. ${RULES}`,
    "If the speech is already in a target language, copy it unchanged for that language.",
    "Return JSON only: {\"sourceLanguage\": ISO 639-1 code, \"transcript\": the original words,",
    "\"translations\": {\"<code>\": \"<text>\", ...} with exactly the codes listed}."
  ].join(" ");
}

function normalizeIntro(reply) {
  const row = reply && typeof reply === "object" ? reply : {};
  return {
    name: cleanName(row.name),
    language: normalizeLang(row.language),
    transcript: cleanText(row.transcript)
  };
}

function normalizePairResult(reply, left, right) {
  const row = reply && typeof reply === "object" ? reply : {};
  let speaker = String(row.speaker || "").toLowerCase();
  if (!["left", "right"].includes(speaker)) speaker = "unknown";
  const sourceLanguage = normalizeLang(row.sourceLanguage);
  const transcript = cleanText(row.transcript);
  const translation = cleanText(row.translation);
  const confidence = Math.max(0, Math.min(1, Number(row.confidence) || 0));
  const leftLang = normalizeLang(left?.language);
  const rightLang = normalizeLang(right?.language);
  const targetEarbud = speaker === "left" ? "right" : speaker === "right" ? "left" : "";
  const targetLanguage = speaker === "left" ? rightLang : speaker === "right" ? leftLang : "";
  return {speaker, targetEarbud, sourceLanguage, targetLanguage, transcript, translation, confidence, empty: !transcript};
}

function normalizeRoomResult(reply, targets) {
  const row = reply && typeof reply === "object" ? reply : {};
  const raw = row.translations && typeof row.translations === "object" ? row.translations : {};
  const transcript = cleanText(row.transcript);
  const translations = {};
  for (const code of targets) {
    const text = cleanText(raw[code]);
    if (text) translations[code] = text;
  }
  return {sourceLanguage: normalizeLang(row.sourceLanguage), transcript, translations, empty: !transcript};
}

/** Distinct languages members hear, sorted for stable prompts. */
function roomTargets(room) {
  const set = new Set();
  for (const m of Object.values(room?.members || {})) {
    const code = normalizeLang(m?.hearLanguage);
    if (code) set.add(code);
  }
  return [...set].sort();
}

function newCode(randomBytes = crypto.randomBytes) {
  const bytes = randomBytes(6);
  let out = "";
  for (let i = 0; i < 6; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

function normalizeCode(value) {
  const code = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === 6 && [...code].every(c => CODE_ALPHABET.includes(c)) ? code : "";
}

function normalizeMode(value) {
  return value === "meeting" ? "meeting" : "p2p";
}

function capFor(mode) {
  return mode === "meeting" ? MEETING_CAP : P2P_CAP;
}

function memberRow({name, hearLanguage, nowMs}) {
  return {
    name: cleanName(name) || "Guest",
    hearLanguage: normalizeLang(hearLanguage) || "en",
    handRaised: 0,
    handAtMs: 0,
    muted: 0,
    joinedAtMs: nowMs
  };
}

function newRoom({mode, hostUid, hostName, hearLanguage, code, nowMs}) {
  const m = normalizeMode(mode);
  return {
    mode: m,
    status: "open",
    hostUid,
    code,
    cap: capFor(m),
    oneSpeaker: m === "meeting" ? 1 : 0,
    floorUid: "",
    memberUids: [hostUid],
    members: {[hostUid]: memberRow({name: hostName, hearLanguage, nowMs})},
    turnCount: 0,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + ROOM_TTL_MS
  };
}

/** Returns the reason a join must fail, or "" when it may go ahead. */
function joinBlock(room, uid, nowMs) {
  if (!room) return "room_not_found";
  if (room.status !== "open") return "room_ended";
  if (Number(room.expiresAtMs || 0) <= nowMs) return "room_expired";
  if ((room.memberUids || []).includes(uid)) return "";
  if ((room.memberUids || []).length >= Number(room.cap || capFor(room.mode))) return "room_full";
  return "";
}

/** Returns the reason a member may not speak right now, or "". */
function speakBlock(room, uid, nowMs) {
  if (!room) return "room_not_found";
  if (room.status !== "open") return "room_ended";
  if (Number(room.expiresAtMs || 0) <= nowMs) return "room_expired";
  if (!(room.memberUids || []).includes(uid)) return "not_a_member";
  const me = room.members?.[uid] || {};
  if (Number(me.muted) === 1) return "muted";
  if (room.mode === "meeting" && Number(room.oneSpeaker) === 1 && uid !== room.hostUid) {
    if (room.floorUid && room.floorUid !== uid) return "not_your_turn";
    if (!room.floorUid) return "raise_hand";
  }
  return "";
}

function nextThrottle(row, nowMs, limit = THROTTLE_LIMIT) {
  const start = Number(row?.windowStartMs || 0);
  const fresh = !start || nowMs - start >= THROTTLE_WINDOW_MS;
  const count = fresh ? 1 : Number(row?.count || 0) + 1;
  return {allowed: count <= limit, row: {windowStartMs: fresh ? nowMs : start, count}};
}

/** A join code row may be deleted by a room only while it still points at that room (codes are reused after expiry). */
function codeBelongsTo(codeRow, roomId) {
  return !!codeRow && !!roomId && codeRow.roomId === roomId;
}

/** Invite text. Honest about storage: audio is never kept; room text is deleted after 24 hours. */
function inviteBody(inviterName) {
  return `${cleanName(inviterName) || "A Mingl friend"} invited you to FLOQR Translate. You'll hear everyone in your own language. Audio is never recorded; the room's text is deleted after 24 hours.`;
}

/** What the browser may see of a room (no codes for non-hosts). */
function publicRoom(room, uid) {
  const out = {
    mode: room.mode,
    status: room.status,
    hostUid: room.hostUid,
    isHost: room.hostUid === uid,
    cap: room.cap,
    oneSpeaker: room.oneSpeaker,
    floorUid: room.floorUid || "",
    memberUids: room.memberUids || [],
    members: room.members || {},
    expiresAtMs: room.expiresAtMs
  };
  if (room.hostUid === uid) out.code = room.code;
  return out;
}

module.exports = {
  FEATURE_KEY,
  ROOMS,
  CODES,
  TURNS,
  THROTTLE,
  ROOM_TTL_MS,
  CODE_TTL_MS,
  MEETING_CAP,
  P2P_CAP,
  MAX_AUDIO_BYTES,
  MAX_SAMPLE_BYTES,
  LANGUAGES,
  LANGUAGE_CODES,
  languageName,
  normalizeLang,
  cleanText,
  cleanName,
  readAudio,
  parseJsonReply,
  introPrompt,
  pairPrompt,
  roomPrompt,
  normalizeIntro,
  normalizePairResult,
  normalizeRoomResult,
  roomTargets,
  newCode,
  normalizeCode,
  normalizeMode,
  capFor,
  memberRow,
  newRoom,
  joinBlock,
  speakBlock,
  nextThrottle,
  codeBelongsTo,
  inviteBody,
  publicRoom
};
