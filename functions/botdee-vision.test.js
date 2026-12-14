/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Face + Vision (s3.4.022): owner's cloned Anam voice everywhere, camera snapshot to BOT DEE's own brain,
   never identify people, patron fallback choice. No network. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const vision = require("./botdee-vision-core");
const face = require("./botdee-face-core");
const prefs = require("./botdee-personalization");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const jpeg = "/9j/" + "A".repeat(4000);

function loadClone() {
  const sandbox = {window: {}};
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-clone-voice.js"), sandbox);
  return sandbox.window.FLOQRBotDeeCloneVoice;
}

test("vision frame: only a raw base64 JPEG of sane size is accepted", () => {
  assert.equal(vision.cleanVisionFrame(jpeg), jpeg);
  assert.equal(vision.cleanVisionFrame(`data:image/jpeg;base64,${jpeg}`), "", "data URL prefix must be stripped by the browser");
  assert.equal(vision.cleanVisionFrame("iVBORw0KGgo" + "A".repeat(4000)), "", "PNG is not a JPEG");
  assert.equal(vision.cleanVisionFrame("/9j/" + "A".repeat(10)), "", "too small");
  assert.equal(vision.cleanVisionFrame("/9j/" + "A".repeat(vision.MAX_FRAME_CHARS)), "", "too large");
  assert.equal(vision.cleanVisionFrame("/9j/" + "<script>".repeat(300)), "", "not base64");
  assert.equal(vision.cleanVisionFrame(null), "");
});

test("visual questions in all 11 languages go to the brain with the frame; bookings and people lookups do not", () => {
  const visual = [
    "What am I holding?", "what is this", "Can you see the pen?", "who is that guy", "read this label",
    "Was ist das?", "Qu’est-ce que c’est ?", "¿Qué es esto?", "Cos’è questo?", "O que é isso?",
    "Что это?", "Τι είναι αυτό;", "Co to jest?", "Wat is dit?", "ما هذا؟"
  ];
  visual.forEach(q => assert.equal(vision.isVisualPrompt(q), true, q));
  const notVisual = [
    "Book a table for 6 in Miami", "I am looking for a club tonight", "Who is Paris", "Send a ShoutOut to Don Papi",
    "Mira, quiero reservar", "thanks", "Tell me about Lisbon", "what time is it", ""
  ];
  notVisual.forEach(q => assert.equal(vision.isVisualPrompt(q), false, q));
});

test("vision instruction: owner rule — never identify a real person; read visible text; spoken length", () => {
  const text = vision.visionInstruction();
  assert.match(text, /Never identify a real person from their face/);
  assert.match(text, /never guess who someone is/);
  assert.match(text, /Do not look anyone up because of the picture/);
  assert.match(text, /read text that is plainly visible/);
  assert.match(text, /1–3 short sentences/);
  assert.doesNotMatch(text, /You are a helpful real-time visual assistant/, "no replacement persona");
});

test("frame rides in the latest user turn, before the patron's words", () => {
  const contents = [{role: "user", parts: [{text: "hi"}]}, {role: "model", parts: [{text: "hey"}]}, {role: "user", parts: [{text: "what is this"}]}];
  vision.attachFrame(contents, jpeg);
  assert.deepEqual(contents[2].parts[0], {inlineData: {mimeType: "image/jpeg", data: jpeg}});
  assert.equal(contents[2].parts[1].text, "what is this");
  assert.equal(contents[0].parts.length, 1);
  const modelLast = [{role: "model", parts: [{text: "x"}]}];
  vision.attachFrame(modelLast, jpeg);
  assert.equal(modelLast[0].parts.length, 1, "never attached to a model turn");
});

test("unavailable reply exists in all 11 languages", () => {
  ["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"].forEach(lang => {
    assert.ok(vision.UNAVAILABLE[lang], lang);
  });
  assert.equal(vision.unavailableReply("xx"), vision.UNAVAILABLE.en);
});

test("cloned voice: Anam custom-LLM token with the owner's voice id, no Anam brain", () => {
  const s = face.normalizeFaceSettings({avatarId: "av_123abc"});
  assert.equal(face.cloneVoiceReady(s, "anam_key"), true);
  assert.equal(face.cloneVoiceReady(s, ""), false, "no key → Gemini Live");
  assert.equal(face.cloneVoiceReady(face.normalizeFaceSettings({}), "anam_key"), false, "no avatar → Gemini Live");
  // s3.4.024 regression: Face-beta settings saved voice "google"/"donald"; the clone must still run (owner rule).
  assert.equal(face.cloneVoiceReady(face.normalizeFaceSettings({avatarId: "av_123abc", voice: "google"}), "anam_key"), true);
  assert.equal(face.cloneVoiceReady(face.normalizeFaceSettings({avatarId: "av_123abc", voice: "donald"}), "anam_key"), true);
  assert.equal(face.cloneVoiceReady(face.normalizeFaceSettings({avatarId: "av_123abc", cloneVoice: false}), "anam_key"), false, "emergency off switch");
  const req = face.anamCloneTokenRequest({apiKey: "anam_key", settings: s});
  const body = JSON.parse(req.init.body);
  assert.equal(req.url, "https://api.anam.ai/v1/auth/session-token");
  assert.equal(req.init.headers.Authorization, "Bearer anam_key");
  assert.equal(body.personaConfig.llmId, "CUSTOMER_CLIENT_V1");
  assert.equal(body.personaConfig.voiceId, "7c242650-5ade-4545-9e41-9f7e127d6a92");
  assert.equal(body.personaConfig.avatarModel, "cara-4.1-express");
  assert.equal(body.personaConfig.avatarId, "av_123abc");
  assert.equal(body.personaConfig.enableAudioPassthrough, undefined);
  assert.equal(body.personaConfig.systemPrompt, undefined, "BOT DEE's persona lives in executeBotSession, not Anam");
  const custom = face.normalizeFaceSettings({anamVoiceId: "11111111-2222-4333-8444-555555555555"});
  assert.equal(custom.anamVoiceId, "11111111-2222-4333-8444-555555555555");
  assert.equal(face.normalizeFaceSettings({anamVoiceId: "nope"}).anamVoiceId, face.OWNER_ANAM_VOICE_ID);
});

test("cloned voice payload: face only with access, camera only in private chats, no keys", () => {
  const s = face.normalizeFaceSettings({avatarId: "av_123abc", likenessName: "Donald"});
  const priv = face.cloneClientPayload({settings: s, anamSessionToken: "tok_12345678", voiceSessionId: "vs_1", mode: "private", showFace: true});
  assert.equal(priv.engine, "anam");
  assert.equal(priv.showFace, true);
  assert.equal(priv.vision, true);
  assert.equal(JSON.stringify(priv).includes("anam_key"), false);
  const room = face.cloneClientPayload({settings: s, anamSessionToken: "tok_12345678", voiceSessionId: "vs_1", mode: "room", showFace: true});
  assert.equal(room.vision, false, "no camera in shared rooms");
  assert.equal(room.showFace, false, "rooms keep their space unless faceInRooms");
  const noFace = face.cloneClientPayload({settings: s, anamSessionToken: "t", voiceSessionId: "v", mode: "private", showFace: false});
  assert.equal(noFace.showFace, false, "voice-only patrons still hear the clone");
  const off = face.cloneClientPayload({settings: face.normalizeFaceSettings({vision: false}), mode: "private"});
  assert.equal(off.vision, false);
});

test("patron fallback: captions by default, Google's voice only when chosen", () => {
  assert.equal(prefs.normalizePersonalization({}).voiceFallback, "captions");
  assert.equal(prefs.normalizePersonalization({voiceFallback: "google"}).voiceFallback, "google");
  assert.equal(prefs.normalizePersonalization({voiceFallback: "elvis"}).voiceFallback, "captions");
  assert.equal(prefs.writePayload({voiceFallback: "google"}).voiceFallback, "google");
});

test("clone client helpers: count turns without Anam ids, room wake word, frame size", () => {
  const clone = loadClone();
  const h1 = [{role: "user", content: "what is this"}];
  assert.equal(clone.newUserTurn(h1, 0).text, "what is this");
  assert.equal(clone.newUserTurn(h1, 1).text, "", "already answered");
  const h2 = [...h1, {role: "persona", content: "A pen."}, {role: "user", content: "what colour is it"}];
  assert.equal(clone.newUserTurn(h2, 1).text, "what colour is it", "a second turn is not mistaken for the first");
  assert.equal(clone.newUserTurn([...h2, {role: "persona", content: "Blue."}], 2).text, "");
  assert.equal(clone.roomUtterance("BOT DEE, what is this?"), "what is this?");
  assert.equal(clone.roomUtterance("what is this"), "", "rooms: only when addressed by name");
  assert.deepEqual({...clone.frameSize(1280, 720)}, {width: 640, height: 360});
  assert.deepEqual({...clone.frameSize(320, 240)}, {width: 320, height: 240}, "never upscaled");
  assert.equal(clone.frameSize(0, 0), null);
  assert.equal(clone.stripDataUrl("data:image/jpeg;base64,/9j/AAA"), "/9j/AAA");
});

test("wiring: callable, CI subset, page markup, voice tries the clone first, brain takes the frame", () => {
  assert.match(read("functions/index.js"), /startBotDeeCloneVoice: require\("\.\/botdee-face-functions"\)\.startBotDeeCloneVoice/);
  assert.match(read(".github/workflows/functions-ci.yml"), /add_fns startBotDeeFace startBotDeeCloneVoice/);
  const fns = read("functions/botdee-face-functions.js");
  assert.match(fns, /exports\.startBotDeeCloneVoice = onCall\(FACE_OPTS/);
  assert.match(fns, /assertFeatureAccess\(request\.auth, voice\.FEATURE_KEY, request\)/);
  const html = read("botdee.html");
  assert.match(html, /<button id="botDeeCameraBtn" class="botdee-voice-btn botdee-camera-btn" type="button" hidden/);
  assert.match(html, /<video id="botDeeCameraPreview" class="botdee-camera-preview" autoplay playsinline muted>/);
  assert.match(html, /<script src="\.\/botdee-face\.js\?v=[^"]+"><\/script>\n<script src="\.\/botdee-clone-voice\.js\?v=/);
  ["botdee.html", "patron-portal.html"].forEach(file => {
    assert.match(read(file), /name="botDeePrefVoiceFallback" value="captions" checked/, file);
  });
  const voiceJs = read("botdee-voice.js");
  assert.match(voiceJs, /onClone = await startClone\(\);/);
  assert.match(voiceJs, /if \(error\?\.code === "not_configured"\) return false;/);
  const exec = read("functions/bot-dee-functions.js");
  assert.match(exec, /} else if \(visionTurn\) \{/);
  assert.match(exec, /routingHints: \{blockProfileLookup: true\},\s*visionFrame/);
  assert.match(exec, /request\.data\?\.inputChannel === "voice" && request\.data\?\.visionFrame && !stored\.joinedRoomId/);
});

test("new strings exist in all 11 languages", () => {
  const i18n = read("floqr-i18n.js");
  ["botdee.voiceFallbackAsk", "botdee.voiceFallbackCaptions", "botdee.voiceFallbackGoogle", "botdee.camera.on",
    "botdee.camera.off", "botdee.camera.flip", "botdee.camera.note", "botdee.camera.blocked",
    "botdee.voice.cloneDown", "botdee.voice.reconnecting"].forEach(key => {
    const count = i18n.split(`"${key}":`).length - 1;
    assert.equal(count, 11, key);
  });
});

test("idle: voice off after 1 minute of silence, warning at 30 seconds, BOT DEE speaking is not silence", () => {
  const voiceJs = read("botdee-voice.js");
  assert.match(voiceJs, /const IDLE_MS = 60 \* 1000;/);
  assert.match(voiceJs, /const IDLE_WARN_MS = 30 \* 1000;/);
  assert.match(voiceJs, /if \(data\) touch\(\); \/\/ BOT DEE speaking is not silence/);
  assert.match(voiceJs, /global\.FLOQRBotDeeCloneVoice\?\.say\?\.\(warning\)/);
  const clone = loadClone();
  assert.equal(clone.speakingMs("one two three four five"), 2000);
  assert.equal(clone.speakingMs(""), 0);
  const i18n = read("floqr-i18n.js");
  assert.equal(i18n.split('"botdee.voice.idleWarn":').length - 1, 11);
  assert.doesNotMatch(i18n, /"botdee\.voice\.idleOff": "Voice turned off after 5 minutes/);
});
