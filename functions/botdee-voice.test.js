/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Voice (Gemini Live) beta — config, session ids, throttle, client helpers, wiring. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const voice = require("./botdee-voice-core");
const featureCore = require("./feature-services-core");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function loadClient() {
  const sandbox = {
    window: {},
    btoa: s => Buffer.from(s, "binary").toString("base64"),
    atob: s => Buffer.from(s, "base64").toString("binary"),
    URL
  };
  sandbox.window.btoa = sandbox.btoa;
  sandbox.window.atob = sandbox.atob;
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-voice.js"), sandbox);
  return sandbox.window.FLOQRBotDeeVoice;
}

test("botDeeVoice is a beta-eligible test feature, off until a Master Admin enables it", () => {
  const row = featureCore.catalogEntry("botDeeVoice");
  assert.equal(row.IsFeatureEnabled, 0);
  assert.equal(row.IsTestFeature, 1);
  assert.ok(featureCore.BETA_ELIGIBLE_KEYS.includes("botDeeVoice"));
  const live = {botDeeVoice: {IsFeatureEnabled: 1, IsTestFeature: 1}};
  const patron = {isMasterAdmin: false, isBetaTester: false, betaFeatures: {}};
  const tester = {isMasterAdmin: false, isBetaTester: true, betaFeatures: {botDeeVoice: 1}};
  assert.equal(featureCore.canAccessFeature({key: "botDeeVoice", ...live.botDeeVoice}, patron), false);
  assert.equal(featureCore.canAccessFeature({key: "botDeeVoice", ...live.botDeeVoice}, tester), true);
});

test("Live config: audio out, ask_botdee non-blocking, transcription, resumption, compression, low start sensitivity", () => {
  const cfg = voice.buildLiveConfig({lang: "fr", mode: "private"});
  assert.deepEqual(cfg.responseModalities, ["AUDIO"]);
  assert.equal(cfg.tools[0].functionDeclarations[0].name, "ask_botdee");
  assert.equal(cfg.tools[0].functionDeclarations[0].behavior, "NON_BLOCKING");
  assert.deepEqual(cfg.inputAudioTranscription, {});
  assert.deepEqual(cfg.outputAudioTranscription, {});
  assert.deepEqual(cfg.contextWindowCompression, {slidingWindow: {}});
  const vad = cfg.realtimeInputConfig.automaticActivityDetection;
  assert.equal(vad.disabled, false);
  assert.equal(vad.startOfSpeechSensitivity, "START_SENSITIVITY_LOW");
  assert.match(cfg.systemInstruction, /Reply in French/);
  assert.match(cfg.systemInstruction, /never book, hold, pay, invite/i);
  assert.doesNotMatch(cfg.systemInstruction, /addresses you by name/);
});

test("room mode answers only when addressed and is stricter about end of speech", () => {
  const cfg = voice.buildLiveConfig({lang: "en", mode: "room"});
  assert.match(cfg.systemInstruction, /addresses you by name \(BOT DEE/);
  assert.match(cfg.systemInstruction, /Ignore other conversation, lyrics, announcements/);
  const vad = cfg.realtimeInputConfig.automaticActivityDetection;
  assert.equal(vad.endOfSpeechSensitivity, "END_SENSITIVITY_LOW");
  assert.ok(vad.silenceDurationMs >= 800);
  assert.equal(voice.normalizeMode("room"), "room");
  assert.equal(voice.normalizeMode("anything"), "private");
  assert.equal(voice.normalizeLang("pt-BR"), "pt");
  assert.equal(voice.normalizeLang("xx"), "en");
});

test("wire setup mirrors the locked config for the raw WebSocket", () => {
  const cfg = voice.buildLiveConfig({lang: "en", mode: "private"});
  const {setup} = voice.toWireSetup("gemini-3.8-live", cfg, "");
  assert.equal(setup.model, "models/gemini-3.8-live");
  assert.deepEqual(setup.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(setup.systemInstruction.parts[0].text, cfg.systemInstruction);
  assert.deepEqual(setup.sessionResumption, {});
  assert.deepEqual(voice.toWireSetup("models/x", cfg, "h1").setup.sessionResumption, {handle: "h1"});
  assert.equal(voice.toWireSetup("models/x", cfg, "").setup.model, "models/x");
});

test("voice session ids, seed turns, throttle, resumable, end stats", () => {
  const id = voice.mintVoiceSessionId();
  assert.match(id, voice.VOICE_SESSION_ID_RE);
  assert.equal(voice.clipVoiceSessionId(id), id);
  assert.equal(voice.clipVoiceSessionId("vs_../../x"), "");

  const history = Array.from({length: 15}, (_, i) => ({role: i % 2 ? "model" : "user", text: `t${i}`}));
  history.push({role: "system", text: "nope"}, {role: "user", text: "  "});
  const seed = voice.seedTurns(history);
  assert.equal(seed.length, 12);
  assert.deepEqual(seed[0], {role: "model", parts: [{text: "t3"}]});

  let row = null;
  for (let i = 0; i < voice.THROTTLE_MAX; i += 1) {
    const next = voice.nextThrottle(row, 1000 + i);
    assert.equal(next.allowed, true);
    row = next.row;
  }
  assert.equal(voice.nextThrottle(row, 2000).allowed, false);
  assert.equal(voice.nextThrottle(row, 1000 + voice.THROTTLE_WINDOW_MS).allowed, true);

  const now = 10000;
  assert.equal(voice.sessionResumable({uid: "a", status: "active", expiresAtMs: now + 1}, "a", now), true);
  assert.equal(voice.sessionResumable({uid: "a", status: "active", expiresAtMs: now + 1}, "b", now), false);
  assert.equal(voice.sessionResumable({uid: "a", status: "ended", expiresAtMs: now + 1}, "a", now), false);
  assert.equal(voice.sessionResumable({uid: "a", status: "active", expiresAtMs: now}, "a", now), false);

  assert.deepEqual(voice.endStats({seconds: -5, askCount: "3", interruptions: 1e9, text: "secret"}),
    {seconds: 0, askCount: 3, interruptions: 1000, reconnects: 0});
  assert.equal(voice.endReason("idle"), "idle");
  assert.equal(voice.endReason("<script>"), "user");
});

test("client: spoken text drops markdown, links and paths and stays short", () => {
  const client = loadClient();
  assert.equal(
    client.toSpoken("**Aurelia** has tables. [Open](./club-profile.html?location=x) or https://x.y/z now."),
    "Aurelia has tables. Open or now."
  );
  assert.equal(client.toSpoken("- one\n- two"), "one two");
  const long = Array.from({length: 200}, (_, i) => (i === 120 ? "end." : "word")).join(" ");
  const out = client.toSpoken(long);
  assert.ok(out.split(" ").length <= 91);
  assert.equal(client.toSpoken(""), "");
});

test("client: room mode, constrained Live URL, PCM decode", () => {
  const client = loadClient();
  assert.equal(client.modeFor({roomId: "r1"}), "room");
  assert.equal(client.modeFor({popoutOpen: true}), "room");
  assert.equal(client.modeFor({}), "private");
  const url = client.liveUrl("v1alpha", "auth_tokens/abc");
  assert.equal(url, "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=auth_tokens%2Fabc");
  assert.match(client.liveUrl("evil", "t"), /\.v1alpha\./);
  const pcm = Buffer.alloc(4);
  pcm.writeInt16LE(16384, 0);
  pcm.writeInt16LE(-32768, 2);
  const floats = client.base64ToFloat32(pcm.toString("base64"));
  assert.equal(floats.length, 2);
  assert.equal(floats[0], 0.5);
  assert.equal(floats[1], -1);
});

test("wiring: callables exported, Functions-only rules + classification, page mic hidden by default", () => {
  const index = read("functions/index.js");
  assert.match(index, /startBotDeeVoice: require\("\.\/botdee-voice-functions"\)\.startBotDeeVoice/);
  assert.match(index, /endBotDeeVoice: require\("\.\/botdee-voice-functions"\)\.endBotDeeVoice/);
  const fns = read("functions/botdee-voice-functions.js");
  assert.match(fns, /assertFeatureAccess\(request\.auth, "botDee", request\)/);
  assert.match(fns, /assertFeatureAccess\(request\.auth, voice\.FEATURE_KEY, request\)/);
  assert.match(fns, /authTokens\.create\(\{config: voice\.buildTokenConfig\(\{config, nowMs\}\)\}\)/);
  assert.doesNotMatch(fns, /lockAdditionalFields/);
  assert.match(read("functions/botdee-voice-core.js"), /uses: 1,/);
  const rules = read("firestore.rules");
  assert.match(rules, /match \/botDeeVoiceSessions\/\{voiceSessionId\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/botDeeVoiceThrottle\/\{uid\} \{\s*allow read, write: if false;/);
  const dc = read("functions/data-classification-core.js");
  assert.match(dc, /\["botDeeVoiceSessions", "ownMaster", 0,/);
  assert.match(dc, /\["botDeeVoiceThrottle", "secret", 0,/);
  const html = read("botdee.html");
  assert.match(html, /<button id="botDeeVoiceBtn" class="botdee-voice-btn" type="button" hidden/);
  assert.match(html, /<script src="\.\/botdee-voice\.js\?v=/);
  const chat = read("bot-dee-chat.js");
  // s3.4.022: voice turns may carry one camera snapshot (BOT DEE Vision); still the same sendMessage pipeline.
  assert.match(chat, /askFromVoice: \(text, extra\) => sendMessage\(text, \{\s*source: "voice",/);
  assert.match(chat, /inputChannel: voiceTurn \? "voice" : undefined/);
  const exec = read("functions/bot-dee-functions.js");
  assert.match(exec, /channel: request\.data\?\.inputChannel === "voice" \? "voice" : ""/);
  const client = read("botdee-voice.js");
  assert.match(client, /linkState\(FEATURE_KEY, \{surface: "page"\}\)/);
  assert.doesNotMatch(client, /GEMINI_API_KEY|AIza/);
});

test("token request: SDK converts the Live config, sends no field_mask (regressions: frozen tool threw; invalid field_mask 400)", async () => {
  const {GoogleGenAI} = require("@google/genai");
  const ai = new GoogleGenAI({apiKey: "test-key", httpOptions: {apiVersion: voice.LIVE_API_VERSION}});
  let sent = null;
  ai.apiClient.request = async req => {
    sent = JSON.parse(req.body);
    return {json: async () => ({name: "auth_tokens/test"})};
  };
  for (const mode of ["private", "room"]) {
    const config = voice.buildTokenConfig({config: voice.buildLiveConfig({lang: "en", mode}), nowMs: Date.now()});
    assert.equal("lockAdditionalFields" in config, false);
    const token = await ai.authTokens.create({config});
    assert.equal(token.name, "auth_tokens/test");
    assert.equal(sent.uses, 1);
    assert.equal(sent.bidiGenerateContentSetup.model, `models/${voice.LIVE_MODEL}`);
    assert.equal(sent.bidiGenerateContentSetup.tools[0].functionDeclarations[0].name, "ask_botdee");
    // Google 400s on the SDK-built mask ("tools.0", "systemInstruction.role" ...): send none.
    assert.equal(sent.fieldMask, undefined);
    assert.equal(sent.bidiGenerateContentSetup.sessionResumption !== undefined, true);
  }
  assert.ok(Object.isFrozen(voice.ASK_BOTDEE), "shared constant stays frozen; config gets a copy");
});
