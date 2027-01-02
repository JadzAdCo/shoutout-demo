/* Translate (beta, feature key "translate") — callables for the three modes.
 *   translateIntro / translatePairTurn / translateSpeech  → Mode 1 "Share earbuds" (stateless, nothing stored)
 *   getTranslatePairConfig                                → Mode 1 voice/camera anchor switches (Master Admin)
 *   createTranslateRoom / joinTranslateRoom / translateRoomTurn / changeTranslateTurn / updateTranslateMember /
 *   hostTranslateRoom / leaveTranslateRoom                → Modes 2 "Phone to phone" and 3 "Meeting room"
 * Gates: Auth + Features & Services "translate" (test feature: Master Admins + granted beta testers only).
 * Audio is processed in memory and never stored. Room turns keep text only, for 24 h (expireAt).
 * Deploy only with the owner's OK: commit tag [firebase-deploy-translate].
 * Pure logic: ./translate-core.js. Wiring: docs/FEATURE-WIRING.md → "Translate (beta)". */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {GoogleGenAI} = require("@google/genai");
const tr = require("./translate-core");
const meter = require("./cloud-usage-meter");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const TEXT_MODEL = process.env.FLOQR_TRANSLATE_MODEL || process.env.FLOQR_GEMINI_TEXT_MODEL || "gemini-3.6-flash";
const TTS_MODEL = process.env.FLOQR_TRANSLATE_TTS_MODEL || "gemini-2.5-flash-preview-tts";
const TTS_VOICE = process.env.FLOQR_TRANSLATE_TTS_VOICE || "Kore";
const AI_OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "512MiB", secrets: [GEMINI_API_KEY]};
const ROOM_OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB"};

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
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to use Translate.");
  await audit.assertFeatureAccess(request.auth, tr.FEATURE_KEY, request);
  // 18+ only (Gemini API terms; age gate s3.4.026). Band comes from setAgeBand, never from the client.
  await require("./age-gate-functions").__ageGateHelpers.assertAdult(request.auth.uid);
  return request.auth.uid;
}

// #248 fix: opening and joining rooms has its own bucket, so a busy speaker can still join the next room and
// a code-guesser is still stopped.
const ROOM_BUCKET = {suffix: "_rooms", limit: 30, error: "room_busy"};

async function consumeThrottle(uid, nowMs, bucket = null) {
  const ref = db().collection(tr.THROTTLE).doc(bucket ? `${uid}${bucket.suffix}` : uid);
  let allowed = false;
  await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = tr.nextThrottle(snap.exists ? snap.data() : null, nowMs, bucket ? bucket.limit : undefined);
    allowed = next.allowed;
    tx.set(ref, {...next.row, expireAt: admin.firestore.Timestamp.fromMillis(nowMs + 2 * 60 * 60 * 1000)});
  });
  if (!allowed) throw new HttpsError("resource-exhausted", bucket ? bucket.error : "translate_busy");
}

/** Delete a room's join code only if it still points at this room (s3.4.031: codes are reused after 24 h). */
async function releaseCode(code, roomId) {
  const id = tr.normalizeCode(code);
  if (!id) return;
  const ref = db().collection(tr.CODES).doc(id);
  try {
    await db().runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (snap.exists && tr.codeBelongsTo(snap.data(), roomId)) tx.delete(ref);
    });
  } catch (err) {
    console.warn("Translate code release failed", err?.message || err);
  }
}

function audioOrThrow(base64, mimeType, maxBytes) {
  try {
    return tr.readAudio(base64, mimeType, maxBytes);
  } catch (err) {
    throw new HttpsError("invalid-argument", err.code || "bad_audio");
  }
}

function typedOrThrow(value) {
  try {
    return tr.readTyped(value);
  } catch (err) {
    throw new HttpsError("invalid-argument", err.code || "bad_text");
  }
}

/** s3.4.084: id of the open Phone-to-phone room these two patrons already share (other than `exceptRoomId`), or "".
 *  One single-field array-contains query on uidA, filtered in memory, so no composite index is needed. */
async function sharedPairRoomId(uidA, uidB, exceptRoomId, nowMs, tx = null) {
  const query = db().collection(tr.ROOMS).where("memberUids", "array-contains", uidA).limit(50);
  const snap = tx ? await tx.get(query) : await query.get();
  return tr.pairSessionRoomId(snap.docs.map(d => ({id: d.id, data: d.data()})), {roomId: exceptRoomId, uidA, uidB, nowMs});
}

function aiClient() {
  const key = apiKey();
  if (!key) throw new HttpsError("failed-precondition", "translate_not_configured");
  return new GoogleGenAI({apiKey: key});
}

/** One model call that must return a JSON object. s3.6.021: a failed call or an unreadable reply is tried once more
 *  before the patron sees an error. Only the error code and the attempt number are logged, never the speech or text. */
async function askJson(parts, {systemInstruction = "", schema = null, meterAs = "translate"} = {}) {
  const ai = aiClient();
  const config = {temperature: 0.2, responseMimeType: "application/json"};
  if (systemInstruction) config.systemInstruction = systemInstruction;
  if (schema) config.responseJsonSchema = schema;
  const attempt = async n => {
    let response;
    try {
      response = await ai.models.generateContent({
        model: TEXT_MODEL,
        contents: [{role: "user", parts}],
        config
      });
    } catch (err) {
      console.warn("Translate Gemini call failed", {code: "translate_unavailable", attempt: n, status: err?.status || err?.code || ""});
      throw new HttpsError("unavailable", "translate_unavailable");
    }
    meter.recordGeminiUsage(meterAs, response);
    const body = (response?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("");
    const parsed = tr.parseJsonReply(body);
    if (!parsed) {
      console.warn("Translate Gemini reply unreadable", {code: "translate_unreadable", attempt: n});
      throw new HttpsError("unavailable", "translate_unreadable");
    }
    return parsed;
  };
  const {value} = await tr.withOneRetry(attempt, {retryable: err => err instanceof HttpsError && err.code === "unavailable"});
  return value;
}

// ---------------------------------------------------------------- Mode 1: Share earbuds

exports.translateIntro = onCall(AI_OPTS, async request => {
  const uid = await assertAccess(request);
  await consumeThrottle(uid, Date.now());
  const clip = audioOrThrow(request.data?.audio, request.data?.mimeType);
  const side = request.data?.side === "right" ? "right" : "left";
  const reply = await askJson([
    {text: tr.introPrompt(side)},
    {inlineData: {mimeType: clip.mimeType, data: clip.data}}
  ]);
  return tr.normalizeIntro(reply);
});

// Voice and camera anchors are biometric: in memory only, never stored, never logged (not even their size).
let anchorCache = {at: 0, value: null};
async function anchorSettings(nowMs = Date.now()) {
  if (anchorCache.value && nowMs - anchorCache.at < 60 * 1000) return anchorCache.value;
  try {
    const snap = await db().collection(tr.ANCHOR_COLLECTION).doc(tr.ANCHOR_DOC).get();
    anchorCache = {at: nowMs, value: tr.normalizeAnchorSettings(snap.exists ? snap.data() : null)};
    return anchorCache.value;
  } catch (_) {
    // Can't read the switch: keep the last value that loaded, or use no anchors at all. Never cache the fallback,
    // so an admin's "off" can't be overridden by a read error.
    return anchorCache.value || {voice: false, camera: false, counselReview: "later"};
  }
}

exports.getTranslatePairConfig = onCall(ROOM_OPTS, async request => {
  await assertAccess(request);
  const s = await anchorSettings();
  return {voice: s.voice, camera: s.camera, maxFrames: tr.MAX_FRAMES};
});

function optionalImage(base64, maxBytes) {
  if (!base64) return null;
  try {
    return tr.readImage(base64, maxBytes);
  } catch (_) {
    return null; // a bad photo or frame only weakens matching
  }
}

/** Speech for one piece of text: {audio, format, sampleRate}. Throws HttpsError("unavailable") when none can be made. */
async function synthesizeSpeech(text, lang) {
  const ai = aiClient();
  let response;
  try {
    response = await ai.models.generateContent({
      model: TTS_MODEL,
      contents: [{role: "user", parts: [{text: tr.speechPrompt(text, lang)}]}],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: TTS_VOICE}}}
      }
    });
  } catch (err) {
    console.error("Translate speech failed", err?.message || err);
    throw new HttpsError("unavailable", "speech_unavailable");
  }
  meter.recordGeminiUsage("translateSpeech", response);
  const part = (response?.candidates?.[0]?.content?.parts || []).find(p => p?.inlineData?.data);
  if (!part) throw new HttpsError("unavailable", "speech_unavailable");
  const mime = String(part.inlineData.mimeType || "");
  const rate = Number((mime.match(/rate=(\d+)/) || [])[1]) || 24000;
  return {audio: part.inlineData.data, format: "pcm16", sampleRate: rate};
}

exports.translatePairTurn = onCall(AI_OPTS, async request => {
  const uid = await assertAccess(request);
  await consumeThrottle(uid, Date.now());
  const typedText = request.data?.audio == null && request.data?.text != null ? typedOrThrow(request.data.text) : "";
  const clip = typedText ? null : audioOrThrow(request.data?.audio, request.data?.mimeType);
  const left = request.data?.left || {};
  const right = request.data?.right || {};
  if (!tr.normalizeLang(left.language) || !tr.normalizeLang(right.language)) {
    throw new HttpsError("invalid-argument", "languages_required");
  }
  // s3.4.084: face to face on one phone. The person who tapped their mic (or typed) is known, so nothing is guessed,
  // no voice or photo is used and nothing is kept.
  if (request.data?.duo === true) {
    const who = request.data?.forceSpeaker === "right" ? "right" : request.data?.forceSpeaker === "left" ? "left" : "";
    if (!who) throw new HttpsError("invalid-argument", "speaker_required");
    const duoParts = typedText
      ? [{text: "Typed message to translate:"}, {text: typedText}]
      : [{text: "New speech to handle:"}, {inlineData: {mimeType: clip.mimeType, data: clip.data}}];
    const duoReply = await askJson(duoParts, {
      systemInstruction: tr.duoSystemInstruction(left, right, {speaker: who, typed: !!typedText}) + await lexiconFor([left?.language, right?.language]),
      schema: tr.PAIR_SCHEMA
    });
    duoReply.speaker = `SPEAKER_${who.toUpperCase()}`;
    const duoOut = tr.normalizePairResult(duoReply, left, right);
    // s3.5.093: face to face asks for the voice in the same call, so the listener hears it one round trip sooner. If the
    // voice cannot be made the turn still returns the text, and the browser asks for the voice separately as before.
    if (request.data?.withSpeech === true && duoOut.translation && !duoOut.empty && !duoOut.ignored) {
      try { duoOut.speech = await synthesizeSpeech(tr.cleanText(duoOut.translation, 600), tr.normalizeLang(duoOut.targetLanguage)); } catch (_) { /* text only */ }
    }
    return duoOut;
  }
  if (typedText) throw new HttpsError("invalid-argument", "duo_only");
  const settings = await anchorSettings();
  const consent = request.data?.consent === true;
  const force = ["left", "right"].includes(request.data?.forceSpeaker) ? request.data.forceSpeaker : "";
  const parts = [];
  let voiceUsed = false;
  let cameraUsed = false;
  for (const [label, s] of [["LEFT", left], ["RIGHT", right]]) {
    const name = tr.cleanName(s.name) || label;
    if (consent && settings.voice && s.sample) {
      try {
        const ref = tr.readAudio(s.sample, s.sampleType || "audio/wav", tr.MAX_SAMPLE_BYTES);
        parts.push({text: `Reference voice: ${label} earbud (${name}).`});
        parts.push({inlineData: {mimeType: ref.mimeType, data: ref.data}});
        voiceUsed = true;
      } catch (_) {
        // A bad reference clip only weakens voice matching.
      }
    }
    const photo = consent && settings.camera ? optionalImage(s.photo, tr.MAX_PHOTO_BYTES) : null;
    if (photo) {
      parts.push({text: `Reference photo: ${label} earbud (${name}).`});
      parts.push({inlineData: {mimeType: photo.mimeType, data: photo.data}});
      cameraUsed = true;
    }
  }
  const frames = consent && settings.camera && Array.isArray(request.data?.frames)
    ? request.data.frames.slice(0, tr.MAX_FRAMES).map(f => optionalImage(f, tr.MAX_FRAME_BYTES)).filter(Boolean)
    : [];
  if (frames.length) {
    parts.push({text: `Camera frames taken while the new speech was recorded (${frames.length}, in order):`});
    for (const f of frames) parts.push({inlineData: {mimeType: f.mimeType, data: f.data}});
  }
  parts.push({text: "New speech to handle:"});
  parts.push({inlineData: {mimeType: clip.mimeType, data: clip.data}});
  const systemInstruction = tr.pairSystemInstruction(left, right, {
    voice: voiceUsed,
    camera: cameraUsed || frames.length > 0,
    forceSpeaker: force
  }) + await lexiconFor([left?.language, right?.language]);
  const reply = await askJson(parts, {systemInstruction, schema: tr.PAIR_SCHEMA});
  if (force) reply.speaker = `SPEAKER_${force.toUpperCase()}`;
  return tr.normalizePairResult(reply, left, right);
});

/** Speech for one earbud. Returns raw 24 kHz 16-bit mono PCM; the browser routes it to Left or Right. */
exports.translateSpeech = onCall(AI_OPTS, async request => {
  const uid = await assertAccess(request);
  await consumeThrottle(uid, Date.now());
  const text = tr.cleanText(request.data?.text, 600);
  const lang = tr.normalizeLang(request.data?.language);
  if (!text) throw new HttpsError("invalid-argument", "text_required");
  return synthesizeSpeech(text, lang);
});

// ---------------------------------------------------------------- Modes 2 + 3: rooms

async function loadRoom(roomId) {
  const id = String(roomId || "").trim();
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) throw new HttpsError("invalid-argument", "room_not_found");
  const ref = db().collection(tr.ROOMS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "room_not_found");
  return {ref, room: snap.data()};
}

// #242: the join code lives in a host-only doc, not on the room doc every member can read.
// The subcollection name is specific so a TTL policy on it touches nothing else.
function hostSecretRef(roomRef) {
  return roomRef.collection("translateRoomPrivate").doc("host");
}

/** The room's join code. Rooms opened before #242 kept it on the room doc: move it out on first use. */
async function roomCode(roomRef, room) {
  if (room && room.code) {
    const code = String(room.code);
    const expireAt = admin.firestore.Timestamp.fromMillis(Number(room.expiresAtMs || Date.now() + tr.ROOM_TTL_MS));
    const batch = db().batch();
    batch.set(hostSecretRef(roomRef), {code, hostUid: room.hostUid || "", expireAt});
    batch.update(roomRef, {code: admin.firestore.FieldValue.delete()});
    await batch.commit().catch(() => {});
    return code;
  }
  const snap = await hostSecretRef(roomRef).get().catch(() => null);
  return snap && snap.exists ? String(snap.data().code || "") : "";
}

async function profileName(uid, fallback) {
  // A name the client sends wins, unless it is a lone initial and the profile has a real first name (board T3).
  const given = tr.cleanName(fallback);
  if (given.length >= 2) return given;
  const given1 = given;
  try {
    const snap = await db().collection("users").doc(uid).get();
    const u = snap.exists ? snap.data() : {};
    return tr.pickName(u) || given1 || "Guest";
  } catch (_) {
    return given1 || "Guest";
  }
}

exports.createTranslateRoom = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs, ROOM_BUCKET); // s3.4.031: no unlimited room/code creation
  const mode = tr.normalizeMode(request.data?.mode);
  const hearLanguage = tr.normalizeLang(request.data?.hearLanguage) || "en";
  const name = await profileName(uid, request.data?.displayName);
  const ref = db().collection(tr.ROOMS).doc();
  let code = "";
  for (let i = 0; i < 5 && !code; i++) {
    const candidate = tr.newCode();
    const codeRef = db().collection(tr.CODES).doc(candidate);
    const free = await db().runTransaction(async tx => {
      const snap = await tx.get(codeRef);
      if (snap.exists && Number(snap.data().expiresAtMs || 0) > nowMs) return false;
      tx.set(codeRef, {
        roomId: ref.id,
        expiresAtMs: nowMs + tr.ROOM_TTL_MS,
        expireAt: admin.firestore.Timestamp.fromMillis(nowMs + tr.ROOM_TTL_MS)
      });
      return true;
    });
    if (free) code = candidate;
  }
  if (!code) throw new HttpsError("unavailable", "try_again");
  const {code: joinCode, ...room} = tr.newRoom({mode, hostUid: uid, hostName: name, hearLanguage, code, nowMs});
  const expireAt = admin.firestore.Timestamp.fromMillis(room.expiresAtMs);
  const batch = db().batch();
  batch.set(ref, {...room, expireAt});
  batch.set(hostSecretRef(ref), {code: joinCode, hostUid: uid, expireAt});
  await batch.commit();
  return {roomId: ref.id, code, mode, expiresAtMs: room.expiresAtMs};
});

exports.joinTranslateRoom = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs, ROOM_BUCKET); // s3.4.031: every join attempt counts, so codes can't be guessed at speed
  const code = tr.normalizeCode(request.data?.code);
  const inviteRoomId = String(request.data?.roomId || "").trim();
  let roomRef = null;
  if (code) {
    const codeSnap = await db().collection(tr.CODES).doc(code).get();
    if (!codeSnap.exists || Number(codeSnap.data().expiresAtMs || 0) <= nowMs) throw new HttpsError("not-found", "bad_code");
    roomRef = db().collection(tr.ROOMS).doc(codeSnap.data().roomId);
  } else if (/^[A-Za-z0-9_-]{6,40}$/.test(inviteRoomId)) {
    // #242: a Mingl friend invite carries the room id, not the join code; only the invited uid may use it.
    roomRef = db().collection(tr.ROOMS).doc(inviteRoomId);
  } else {
    throw new HttpsError("invalid-argument", "bad_code");
  }
  const name = await profileName(uid, request.data?.displayName);
  const hearLanguage = tr.normalizeLang(request.data?.hearLanguage) || "en";
  const out = await db().runTransaction(async tx => {
    const snap = await tx.get(roomRef);
    const room = snap.exists ? snap.data() : null;
    const block = tr.joinBlock(room, uid, nowMs);
    if (block) throw new HttpsError("failed-precondition", block);
    if (!code && !room.memberUids.includes(uid) && !(room.invitedUids || []).includes(uid)) {
      throw new HttpsError("permission-denied", "not_invited");
    }
    // s3.4.084: two patrons keep one live Phone-to-phone conversation; the second try resumes the first.
    if (room.mode === "p2p" && !room.memberUids.includes(uid) && room.hostUid) {
      const existing = await sharedPairRoomId(room.hostUid, uid, roomRef.id, nowMs, tx);
      if (existing) throw new HttpsError("failed-precondition", "pair_session_exists", {roomId: existing});
    }
    if (!room.memberUids.includes(uid)) {
      tx.update(roomRef, {
        memberUids: admin.firestore.FieldValue.arrayUnion(uid),
        [`members.${uid}`]: tr.memberRow({name, hearLanguage, nowMs})
      });
    } else {
      tx.update(roomRef, {[`members.${uid}.hearLanguage`]: hearLanguage});
    }
    return {roomId: roomRef.id, mode: room.mode};
  });
  return out;
});

exports.translateRoomTurn = onCall(AI_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const {ref, room} = await loadRoom(request.data?.roomId);
  const block = tr.speakBlock(room, uid, nowMs);
  if (block) throw new HttpsError("failed-precondition", block);
  // s3.4.084: a typed message is an alternative to speaking: same translation path, same 24 hour text retention.
  const typedText = request.data?.audio == null && request.data?.text != null ? typedOrThrow(request.data.text) : "";
  const clip = typedText ? null : audioOrThrow(request.data?.audio, request.data?.mimeType);
  const me = room.members[uid] || {};
  const targets = tr.roomTargets(room);
  const reply = await askJson(typedText
    ? [{text: tr.roomPrompt(me.name, me.hearLanguage, targets, {typed: true}) + await lexiconFor([me.hearLanguage, ...targets])}, {text: typedText}]
    : [{text: tr.roomPrompt(me.name, me.hearLanguage, targets) + await lexiconFor([me.hearLanguage, ...targets])}, {inlineData: {mimeType: clip.mimeType, data: clip.data}}]);
  const result = tr.normalizeRoomResult(reply, targets);
  if (result.empty) return {empty: true};
  // s3.6.034: a language the model left out used to reach the reader as the ORIGINAL words with no sign anything failed.
  // Ask once more for just the missing languages; whatever is still missing is recorded (codes only) so the app can say so.
  let missing = tr.missingTranslations(result, targets);
  if (missing.length) {
    try {
      const again = tr.normalizeRoomResult(await askJson([
        {text: tr.roomPrompt(me.name, result.sourceLanguage || me.hearLanguage, missing, {typed: true}) + await lexiconFor([result.sourceLanguage, ...missing])},
        {text: result.transcript}
      ]), missing);
      for (const code of missing) if (again.translations[code]) result.translations[code] = again.translations[code];
    } catch (err) {
      console.warn("translateRoomTurn retry failed", err?.code || err?.message || "");
    }
    const first = missing;
    missing = tr.missingTranslations(result, targets);
    console.warn("translateRoomTurn missing translation", {firstMissing: first.length, stillMissing: missing.length, typed: !!typedText, source: result.sourceLanguage || ""});
  }
  // Board T4: skip another phone's loudspeaker replaying this speaker's own words (and exact double sends).
  // Typed messages never echo through a loudspeaker, so they skip this check (typing "ok" twice is real).
  if (!typedText) try {
    // Newest few turns by time (single-field index only), then this speaker's own.
    const recent = await ref.collection(tr.TURNS).orderBy("createdAtMs", "desc").limit(8).get();
    const own = recent.docs.map(d => d.data()).filter(t => t.speakerUid === uid);
    if (tr.isEchoTurn(result.transcript, own, nowMs)) return {empty: true, echo: true};
  } catch (err) {
    console.warn("translateRoomTurn echo check skipped", err?.code || "");
  }
  const turnRef = ref.collection(tr.TURNS).doc();
  await turnRef.set({
    speakerUid: uid,
    speakerName: me.name || "Guest",
    sourceLanguage: result.sourceLanguage,
    transcript: result.transcript,
    translations: result.translations,
    ...(missing.length ? {untranslated: missing} : {}),
    createdAtMs: nowMs,
    expireAt: admin.firestore.Timestamp.fromMillis(Number(room.expiresAtMs) || nowMs + tr.ROOM_TTL_MS)
  });
  await ref.update({turnCount: admin.firestore.FieldValue.increment(1), lastTurnAtMs: nowMs});
  return {turnId: turnRef.id, empty: false};
});

// ---------------------------------------------------------------- edit / unsend your own message (s3.5.031, ADR 0020)
/** Edit (within 5 minutes) or unsend (within 15 minutes) a message you sent. The server clock decides.
 *  Edit: the new text is translated again for everyone and the bubble changes in place, marked "(edited)".
 *  Unsend: the message is DELETED (text and every translation), together with any BOT DEE answer it asked for.
 *  Nothing is kept: no placeholder, no history of the old text. */
exports.changeTranslateTurn = onCall(AI_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const action = request.data?.action === "unsend" ? "unsend" : request.data?.action === "edit" ? "edit" : "";
  if (!action) throw new HttpsError("invalid-argument", "bad_action");
  const turnId = tr.cleanTurnId(request.data?.turnId);
  if (!turnId) throw new HttpsError("invalid-argument", "bad_turn");
  const {ref, room} = await loadRoom(request.data?.roomId);
  const turnRef = ref.collection(tr.TURNS).doc(turnId);
  const snap = await turnRef.get();
  const turn = snap.exists ? snap.data() : null;
  const block = tr.turnChangeBlock(room, turn, uid, action, nowMs);
  if (block) throw new HttpsError(block === "not_a_member" || block === "not_your_message" ? "permission-denied" : "failed-precondition", block);
  if (action === "unsend") {
    // The message goes first. A BOT DEE answer that is still being written checks, inside a transaction, that its
    // question still exists, so it cannot appear after this delete (Cursor Bugbot, #350). Then the answers already written go.
    await turnRef.delete();
    const answers = await ref.collection(tr.TURNS).where("forTurnId", "==", turnId).get();
    const batch = db().batch();
    answers.docs.forEach(d => { if (d.data()?.isBot === true) batch.delete(d.ref); });
    if (answers.size) await batch.commit();
    return {ok: true, action, removed: 1 + answers.size};
  }
  const text = typedOrThrow(request.data?.text);
  if (text === turn.transcript) return {ok: true, action, unchanged: true};
  const me = room.members[uid] || {};
  const targets = tr.roomTargets(room);
  const reply = await askJson([{text: tr.roomPrompt(me.name, me.hearLanguage, targets, {typed: true}) + await lexiconFor([me.hearLanguage, ...targets])}, {text}]);
  const result = tr.normalizeRoomResult(reply, targets);
  if (result.empty) return {ok: false, empty: true};
  await turnRef.update({
    sourceLanguage: result.sourceLanguage,
    transcript: result.transcript,
    translations: result.translations,
    editedAtMs: nowMs
  });
  return {ok: true, action};
});

// ---------------------------------------------------------------- empty Phone to phone rooms (s3.5.035, ADR 0023)
/** Every 5 minutes: a Phone to phone room that nobody joined, with no message and no schedule, is deleted once it is 5 minutes
 *  old, with its host-only code doc, its join code and the invite notices sent for it. A room with a second member, a message
 *  (a prior chat) or a scheduled start is never touched. Nothing is logged but a count. */
exports.cleanTranslateEmptyRooms = onSchedule({region: "us-central1", schedule: "every 5 minutes", timeZone: "UTC", timeoutSeconds: 120, memory: "256MiB"}, async () => {
  const snap = await db().collection(tr.ROOMS).where("status", "==", "open").where("mode", "==", "p2p").limit(300).get();
  let deleted = 0;
  for (const d of snap.docs) {
    if (!tr.isEmptyUnlinkedRoom(d.data(), Date.now())) continue;
    try {
      const done = await db().runTransaction(async tx => {
        const fresh = await tx.get(d.ref);
        if (!fresh.exists || !tr.isEmptyUnlinkedRoom(fresh.data(), Date.now())) return false;
        const turns = await tx.get(d.ref.collection(tr.TURNS).limit(1));
        if (!turns.empty) return false;
        const hostRef = hostSecretRef(d.ref);
        const host = await tx.get(hostRef);
        const code = tr.normalizeCode(host.data()?.code || fresh.data().code || "");
        const codeRef = code ? db().collection(tr.CODES).doc(code) : null;
        const codeSnap = codeRef ? await tx.get(codeRef) : null;
        const invites = await tx.get(db().collection("inboxNotifications")
          .where("type", "==", "translateInvite").where("link", "==", `./translate.html?invite=${encodeURIComponent(d.id)}`));
        if (host.exists) tx.delete(hostRef);
        if (codeSnap?.exists && tr.codeBelongsTo(codeSnap.data(), d.id)) tx.delete(codeRef);
        invites.docs.forEach(i => tx.delete(i.ref));
        tx.delete(d.ref);
        return true;
      });
      if (done) deleted += 1;
    } catch (err) {
      console.warn("Translate empty-room cleanup skipped one room", err?.code || "");
    }
  }
  if (deleted) console.log(`Translate empty rooms deleted: ${deleted}`);
});

// ---------------------------------------------------------------- shared chat background (s3.5.033, ADR 0022)
/** Offer a background to the room: a photo taken or chosen on the phone (already shrunk to a small JPEG), or one of the
 *  patron's own public FLOQR pictures. The offer is stored with the room (deleted with it). Each other member then
 *  accepts or rejects it for themselves; nobody gets it without saying yes. Or, for the member who offered it, remove it. */
exports.proposeTranslateBackground = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const {ref, room} = await loadRoom(request.data?.roomId);
  const block = tr.backgroundBlock(room, uid, nowMs);
  if (block) throw new HttpsError(block === "not_a_member" ? "permission-denied" : "failed-precondition", block);
  const current = room.background || null;
  const source = request.data?.source;
  if (source === "remove") {
    if (!current || current.byUid !== uid) throw new HttpsError("failed-precondition", "not_your_background");
    await ref.collection(tr.BACKGROUNDS).doc(String(current.id)).delete();
    await ref.update({background: admin.firestore.FieldValue.delete()});
    return {ok: true, removed: true};
  }
  let payload;
  if (source === "upload") {
    try { payload = {image: tr.readBackgroundImage(request.data?.image)}; } catch (err) { throw new HttpsError("invalid-argument", err.code || "bad_image"); }
  } else if (source === "public") {
    const mine = await db().collection("users").doc(uid).get();
    const url = String(request.data?.url || "");
    if (!tr.ownPublicPhotos(mine.exists ? mine.data() : null).includes(url)) throw new HttpsError("invalid-argument", "bad_image");
    payload = {url};
  } else {
    throw new HttpsError("invalid-argument", "bad_action");
  }
  const me = room.members?.[uid] || {};
  const docRef = ref.collection(tr.BACKGROUNDS).doc();
  await docRef.set({
    byUid: uid,
    source,
    ...payload,
    responses: {},
    createdAtMs: nowMs,
    expireAt: admin.firestore.Timestamp.fromMillis(Number(room.expiresAtMs) || nowMs + tr.ROOM_TTL_MS)
  });
  // The room points at the new offer first; only then is the old picture deleted, so a failure never leaves a dangling pointer.
  await ref.update({background: {id: docRef.id, byUid: uid, byName: me.name || "Guest", source, atMs: nowMs}});
  if (current?.id) { try { await ref.collection(tr.BACKGROUNDS).doc(String(current.id)).delete(); } catch (_) { /* already gone */ } }
  return {ok: true, id: docRef.id};
});

/** Another member's answer to the offered background: accepted or declined. The page applies it only on "accepted". */
exports.respondTranslateBackground = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const {ref, room} = await loadRoom(request.data?.roomId);
  const block = tr.backgroundBlock(room, uid, nowMs);
  if (block) throw new HttpsError(block === "not_a_member" ? "permission-denied" : "failed-precondition", block);
  const current = room.background;
  const id = tr.cleanTurnId(request.data?.backgroundId);
  if (!current || current.id !== id || current.byUid === uid) throw new HttpsError("failed-precondition", "background_gone");
  const answer = request.data?.accept === true ? "accepted" : "declined";
  await ref.collection(tr.BACKGROUNDS).doc(id).update({[`responses.${uid}`]: {answer, atMs: nowMs, name: (room.members?.[uid] || {}).name || "Guest"}});
  return {ok: true, answer};
});

// ---------------------------------------------------------------- BOT DEE ideas in the chat (s3.4.097, ADR 0015)

// Owner setting privacySettings/aiRouting.euAiReady: true only once the AI calls for EU/UK patrons run on a Vertex AI EU
// endpoint (board L1). Absent or unreadable means false, so EU, UK, EEA and unknown-country patrons stay off.
let aiRoutingCache = {at: 0, value: {euAiReady: false}};
async function aiRoutingSettings(nowMs = Date.now()) {
  if (nowMs - aiRoutingCache.at < 60 * 1000) return aiRoutingCache.value;
  let value = {euAiReady: false};
  try {
    const snap = await db().collection("privacySettings").doc("aiRouting").get();
    value = {euAiReady: require("./eu-ai-core").euAiState(snap.exists ? snap.data() : null).ready};
  } catch (_) {
    value = {euAiReady: false};
  }
  aiRoutingCache = {at: nowMs, value};
  return value;
}

// BOT DEE's grounding in the chat (s3.5.025): the founder profile and the owner-approved knowledge, cached 5 minutes.
let groundingCache = {at: 0, whoamiRow: null, knowledge: {}, lexiconRows: []};
async function groundingInputs(nowMs = Date.now()) {
  if (groundingCache.at && nowMs - groundingCache.at < 5 * 60 * 1000) return groundingCache;
  const whoami = require("./botdee-whoami-core");
  let whoamiRow = null;
  let knowledge = {};
  try {
    const snap = await db().collection(whoami.COLLECTION).doc(whoami.DOC_ID).get();
    whoamiRow = snap.exists ? snap.data() : null;
  } catch (err) {
    console.warn("translate BOT DEE whoami load failed", err?.code || "");
  }
  try {
    knowledge = await require("./botdee-knowledge-functions").loadPublishedKnowledge(db(), nowMs);
  } catch (err) {
    console.warn("translate BOT DEE knowledge load failed", err?.code || "");
  }
  let lexiconRows = [];
  try {
    lexiconRows = await require("./botdee-skills-functions").loadLiveLexicons(db());
  } catch (err) {
    console.warn("translate BOT DEE lexicon load failed", err?.code || "");
  }
  groundingCache = {at: nowMs, whoamiRow, knowledge, lexiconRows};
  return groundingCache;
}

/** s3.5.036: the approved dialect lexicon (West African Pidgin) for an interpreter prompt, only when Pidgin is spoken or heard.
 *  "" otherwise, or when the lexicon cannot be read (the Pidgin guide in the prompt still applies). */
async function lexiconFor(codes) {
  if (!tr.pidginGuide(codes)) return "";
  try {
    const inputs = await groundingInputs();
    const text = require("./botdee-lexicon-core").compileLexicon(inputs.lexiconRows, {interpreter: true});
    return text ? `\n\n${text}` : "";
  } catch (err) {
    return "";
  }
}

/** BOT DEE speaks in the room (s3.5.025, ADR 0019). With no `question` it gives one idea from the asker's own public food
 *  choices and city (needs their switch). With a `question` (a message that had "@Bot Dee" in it) it answers anyone's
 *  question; the asker's details are used only if their switch is on, otherwise the answer is general.
 *  The answer is written to the room as a turn that EVERY member sees, in the language each one hears, and it expires
 *  with the room like any other turn. The details themselves are never stored or logged. */
exports.translateBotDeeIdea = onCall({...AI_OPTS, timeoutSeconds: 120}, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const question = request.data?.question != null ? typedOrThrow(request.data.question) : "";
  const {ref, room} = await loadRoom(request.data?.roomId);
  if (!(room.memberUids || []).includes(uid)) throw new HttpsError("permission-denied", "not_a_member");
  if (room.status !== "open" || Number(room.expiresAtMs || 0) <= nowMs) throw new HttpsError("failed-precondition", "room_ended");
  const block = tr.speakBlock(room, uid, nowMs); // a muted member, or someone without the floor, cannot post through BOT DEE
  if (block) throw new HttpsError("failed-precondition", block);
  const snap = await db().collection("users").doc(uid).get();
  const ctx = require("./botdee-chat-context-core").chatContextFor(snap.exists ? snap.data() : {}, await aiRoutingSettings(nowMs));
  if (!question && !ctx.allowed) return {allowed: false, reason: ctx.reason};
  const me = room.members?.[uid] || {};
  const targets = tr.roomTargets(room);
  const inputs = await groundingInputs(nowMs);
  const askerLang = tr.normalizeLang(me.hearLanguage) || "en";
  const grounding = require("./botdee-translate-grounding").groundingFor({whoamiRow: inputs.whoamiRow, knowledge: inputs.knowledge, lang: askerLang, question, lexiconRows: inputs.lexiconRows});
  // s3.5.032: a question is answered like any assistant that can search: BOT DEE searches the internet first (the same
  // owner-controlled Google Search path and safety gates as the main BOT DEE chat, Master Admin → Features Mgmt →
  // BOT DEE → Gemini), then curates what it found. Only the question itself is searched; no personal details.
  let findings = "";
  let searchFull = null;
  if (question) {
    try {
      const web = require("./botdee-web-functions").__webHelpers;
      const settings = await web.loadWebSettings();
      if (settings.enabled === 1) {
        const found = await web.runWebAnswer({apiKey: apiKey(), query: question, lang: askerLang, settings});
        if (found.status === "blocked") return {allowed: true, blocked: true};
        if (found.status === "ok") { findings = String(found.answer?.text || ""); searchFull = tr.searchFullRecord(found.answer); }
      }
    } catch (err) {
      console.warn("translateBotDeeIdea web search skipped", err?.message || err); // the answer then comes without a search
    }
  }
  const result = tr.normalizeBotReply(await askJson([{text: tr.botReplyPrompt({
    grounding,
    question,
    findings,
    food: ctx.allowed ? ctx.food : [],
    city: ctx.allowed ? ctx.city : "",
    targets,
    askerName: me.name,
    askerLang: me.hearLanguage
  })}]), targets);
  if (result.empty) return {allowed: true, empty: true};
  const turnRef = ref.collection(tr.TURNS).doc();
  const turnData = {
    speakerUid: "botdee",
    speakerName: "BOT DEE (AI)",
    isBot: true,
    askedByUid: uid,
    ...(tr.cleanTurnId(request.data?.forTurnId) ? {forTurnId: tr.cleanTurnId(request.data.forTurnId)} : {}),
    ...(searchFull && findings ? {searchFull} : {}), // s3.5.035: the page shows the link only for more than 10 listings or 10 lines
    sourceLanguage: result.sourceLanguage || tr.normalizeLang(me.hearLanguage) || "en",
    transcript: result.transcript,
    translations: result.translations,
    createdAtMs: Date.now(), // when the answer is written (after the search), so history keeps it after messages sent meanwhile
    expireAt: admin.firestore.Timestamp.fromMillis(Number(room.expiresAtMs) || nowMs + tr.ROOM_TTL_MS)
  };
  const forTurnId = tr.cleanTurnId(request.data?.forTurnId);
  if (forTurnId) {
    // The question may have been unsent while BOT DEE was thinking: then there is nothing to answer, and nothing is written.
    const written = await db().runTransaction(async tx => {
      const question = await tx.get(ref.collection(tr.TURNS).doc(forTurnId));
      if (!question.exists) return false;
      tx.set(turnRef, turnData);
      return true;
    });
    if (!written) return {allowed: true, empty: true, gone: true};
  } else {
    await turnRef.set(turnData);
  }
  await ref.update({turnCount: admin.firestore.FieldValue.increment(1), lastTurnAtMs: nowMs});
  return {allowed: true, empty: false, turnId: turnRef.id};
});

exports.updateTranslateMember = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const {ref, room} = await loadRoom(request.data?.roomId);
  if (!(room.memberUids || []).includes(uid)) throw new HttpsError("permission-denied", "not_a_member");
  const patch = {};
  const lang = tr.normalizeLang(request.data?.hearLanguage);
  if (lang) patch[`members.${uid}.hearLanguage`] = lang;
  if (request.data?.handRaised !== undefined) {
    const up = request.data.handRaised ? 1 : 0;
    patch[`members.${uid}.handRaised`] = up;
    patch[`members.${uid}.handAtMs`] = up ? Date.now() : 0;
  }
  if (!Object.keys(patch).length) return {ok: true};
  await ref.update(patch);
  return {ok: true};
});

exports.hostTranslateRoom = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const {ref, room} = await loadRoom(request.data?.roomId);
  if (room.hostUid !== uid) throw new HttpsError("permission-denied", "host_only");
  const action = String(request.data?.action || "");
  const target = String(request.data?.targetUid || "");
  const patch = {};
  if (action === "giveFloor") {
    if (target && !(room.memberUids || []).includes(target)) throw new HttpsError("invalid-argument", "not_a_member");
    patch.floorUid = target;
    if (target) {
      patch[`members.${target}.handRaised`] = 0;
      patch[`members.${target}.handAtMs`] = 0;
    }
  } else if (action === "oneSpeaker") {
    patch.oneSpeaker = request.data?.value ? 1 : 0;
  } else if (action === "mute" || action === "unmute") {
    if (!(room.memberUids || []).includes(target) || target === uid) throw new HttpsError("invalid-argument", "not_a_member");
    patch[`members.${target}.muted`] = action === "mute" ? 1 : 0;
  } else if (action === "muteAll") {
    for (const m of room.memberUids || []) if (m !== uid) patch[`members.${m}.muted`] = 1;
    patch.floorUid = "";
  } else if (action === "end") {
    patch.status = "ended";
    patch.endedAtMs = Date.now();
    await releaseCode(await roomCode(ref, room), ref.id);
  } else {
    throw new HttpsError("invalid-argument", "bad_action");
  }
  await ref.update(patch);
  return {ok: true};
});

exports.leaveTranslateRoom = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const {ref, room} = await loadRoom(request.data?.roomId);
  if (!(room.memberUids || []).includes(uid)) return {ok: true};
  if (room.hostUid === uid) {
    await ref.update({status: "ended", endedAtMs: Date.now()});
    await releaseCode(await roomCode(ref, room), ref.id);
    return {ok: true, ended: true};
  }
  await ref.update({
    memberUids: admin.firestore.FieldValue.arrayRemove(uid),
    [`members.${uid}`]: admin.firestore.FieldValue.delete(),
    ...(room.floorUid === uid ? {floorUid: ""} : {})
  });
  return {ok: true};
});

// ---------------------------------------------------------------- Mingl friend invites (s3.4.026)
// Reuses the BOT DEE Room friend rules: mutual Mingl connection, never a blocked pair.

exports.listTranslateFriends = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const {room} = await loadRoom(request.data?.roomId);
  if (!(room.memberUids || []).includes(uid)) throw new HttpsError("permission-denied", "not_a_member");
  const store = require("./botdee-session-store");
  const friends = await store.listMinglFriends(uid);
  return {
    friends: friends.map(f => ({uid: f.uid, name: f.displayName || f.handle || "Mingl friend", inRoom: (room.memberUids || []).includes(f.uid)})),
    seatsLeft: Math.max(0, Number(room.cap || tr.capFor(room.mode)) - (room.memberUids || []).length)
  };
});

exports.inviteTranslateFriend = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const {ref, room} = await loadRoom(request.data?.roomId);
  if (!(room.memberUids || []).includes(uid)) throw new HttpsError("permission-denied", "not_a_member");
  if (room.status !== "open" || Number(room.expiresAtMs || 0) <= nowMs) throw new HttpsError("failed-precondition", "room_ended");
  const targetUid = String(request.data?.targetUid || "").trim().slice(0, 80);
  if (!targetUid || targetUid === uid) throw new HttpsError("invalid-argument", "bad_target");
  if ((room.memberUids || []).includes(targetUid)) return {ok: true, alreadyIn: true};
  if ((room.memberUids || []).length >= Number(room.cap || tr.capFor(room.mode))) throw new HttpsError("failed-precondition", "room_full");
  const store = require("./botdee-session-store");
  const gate = await store.friendGate(uid, targetUid);
  if (!gate.ok) throw new HttpsError("permission-denied", "not_mingl_friends");
  if (room.mode === "p2p") {
    const existing = await sharedPairRoomId(uid, targetUid, ref.id, nowMs);
    if (existing) throw new HttpsError("failed-precondition", "pair_session_exists", {roomId: existing});
  }
  const me = room.members?.[uid] || {};
  // s3.4.057: a scheduled room invites for its start time ("Schedule"); otherwise it is "Chat now" and the
  // invite links straight into the room. A scheduled invite also shows as a Search SMARTnotification.
  const scheduled = Number(room.scheduledStartMs || 0) > nowMs;
  // #242: the invite names the friend and the room, never the join code, so members can invite
  // friends without ever holding the code.
  await ref.update({invitedUids: admin.firestore.FieldValue.arrayUnion(targetUid)});
  await db().collection("inboxNotifications").add({
    recipientUid: targetUid,
    createdByUid: uid,
    type: "translateInvite",
    title: scheduled
      ? (room.mode === "meeting" ? "A Translate meeting room is scheduled" : "A Translate conversation is scheduled")
      : (room.mode === "meeting" ? "You're invited to a Translate meeting room" : "You're invited to talk with Translate"),
    body: scheduled ? tr.scheduledInviteBody(me.name) : tr.inviteBody(me.name),
    ...(scheduled ? {scheduledStartMs: Number(room.scheduledStartMs)} : {}),
    link: `./translate.html?invite=${encodeURIComponent(ref.id)}`,
    read: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    // s3.4.033 retention: the invite (names + join link) is deleted with its room by the Firestore TTL on expireAt.
    expireAt: admin.firestore.Timestamp.fromMillis(Number(room.expiresAtMs) || nowMs + tr.ROOM_TTL_MS)
  });
  return {ok: true};
});

// ---------------------------------------------------------------- Scheduling + Search SMARTnotification (s3.4.057)

/** Host sets (or clears with startMs 0) the room's scheduled start. A schedule only ever extends how long the room lives. */
exports.scheduleTranslateRoom = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  await consumeThrottle(uid, nowMs);
  const {ref, room} = await loadRoom(request.data?.roomId);
  if (room.hostUid !== uid) throw new HttpsError("permission-denied", "host_only");
  if (room.status !== "open" || Number(room.expiresAtMs || 0) <= nowMs) throw new HttpsError("failed-precondition", "room_ended");
  const raw = request.data?.startMs;
  if (raw === undefined || raw === null || raw === "") throw new HttpsError("invalid-argument", "bad_schedule");
  const startMs = Math.round(Number(raw));
  const block = tr.scheduleBlock(startMs, nowMs);
  if (block) throw new HttpsError("invalid-argument", block);
  if (startMs === 0) {
    await ref.update({scheduledStartMs: 0});
    return {ok: true, scheduledStartMs: 0, expiresAtMs: Number(room.expiresAtMs)};
  }
  // Never shorten what the room already promised its members; only push the end out to cover the start.
  const expiresAtMs = Math.max(tr.scheduledExpiryMs(startMs, nowMs), Number(room.expiresAtMs || 0));
  const expireAt = admin.firestore.Timestamp.fromMillis(expiresAtMs);
  const code = tr.normalizeCode(await roomCode(ref, room));
  const secretRef = hostSecretRef(ref);
  const [secretSnap, codeSnap] = await Promise.all([
    secretRef.get(),
    code ? db().collection(tr.CODES).doc(code).get() : Promise.resolve(null)
  ]);
  // R1 review of #282: invites sent before the schedule was set carry the room's old expireAt, so the Firestore
  // TTL would delete them before the start. Move them with the room (equality filters only: no new index).
  const sentInvites = await db().collection("inboxNotifications")
    .where("type", "==", "translateInvite")
    .where("link", "==", `./translate.html?invite=${encodeURIComponent(ref.id)}`)
    .limit(50).get();
  const batch = db().batch();
  for (const inv of sentInvites.docs) batch.update(inv.ref, {expireAt, scheduledStartMs: startMs});
  batch.update(ref, {scheduledStartMs: startMs, expiresAtMs, expireAt});
  if (secretSnap.exists) batch.update(secretRef, {expireAt});
  if (codeSnap && codeSnap.exists && tr.codeBelongsTo(codeSnap.data(), ref.id)) {
    batch.update(codeSnap.ref, {expiresAtMs, expireAt});
  }
  await batch.commit();
  return {ok: true, scheduledStartMs: startMs, expiresAtMs};
});

/** Scheduled Translate rooms to show as the Search SMARTnotification: rooms the viewer hosts or was invited to. */
exports.listTranslateNotifications = onCall(ROOM_OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  const [hosted, invited] = await Promise.all([
    db().collection(tr.ROOMS).where("hostUid", "==", uid).limit(20).get(),
    db().collection(tr.ROOMS).where("invitedUids", "array-contains", uid).limit(20).get()
  ]);
  const rooms = new Map();
  for (const snap of [...hosted.docs, ...invited.docs]) if (!rooms.has(snap.id)) rooms.set(snap.id, snap.data());
  const notifications = [];
  for (const [id, room] of rooms) {
    const note = tr.scheduledNotification(id, room, uid, nowMs);
    if (note) notifications.push(note);
  }
  notifications.sort((a, b) => a.scheduledStartMs - b.scheduledStartMs);
  return {ok: true, notifications: notifications.slice(0, 5)};
});

// s3.7.012: Mingl chats use the same model call, EU lock, knowledge and Pidgin lexicon (mingl-messaging-functions.js).
exports.__translateHelpers = {askJson, aiRoutingSettings, groundingInputs, lexiconFor, apiKey, assertAccess, loadRoom, resetAnchorCache: () => { anchorCache = {at: 0, value: null}; }};
