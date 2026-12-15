/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Face (beta) — gate, settings, provider requests, voice switch, client helpers, wiring. No network. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const face = require("./botdee-face-core");
const voice = require("./botdee-voice-core");
const featureCore = require("./feature-services-core");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function loadClient() {
  const sandbox = {window: {}, URL};
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-face.js"), sandbox);
  return sandbox.window.FLOQRBotDeeFace;
}

test("botDeeFace is a beta-eligible test feature, off until a Master Admin enables it", () => {
  const row = featureCore.catalogEntry("botDeeFace");
  assert.equal(row.IsFeatureEnabled, 0);
  assert.equal(row.IsTestFeature, 1);
  assert.ok(featureCore.BETA_ELIGIBLE_KEYS.includes("botDeeFace"));
  const live = {key: "botDeeFace", IsFeatureEnabled: 1, IsTestFeature: 1};
  assert.equal(featureCore.canAccessFeature(live, {isMasterAdmin: false, isBetaTester: false, betaFeatures: {}}), false);
  assert.equal(featureCore.canAccessFeature(live, {isMasterAdmin: false, isBetaTester: true, betaFeatures: {botDeeFace: 1}}), true);
  assert.match(read("floqr-feature-services.js"), /key: "botDeeFace", label: "BOT DEE Face", patronGate: "", buttonIds: \[\]/);
});

test("settings: safe defaults, owner's cloned voice unless switched, bad values dropped", () => {
  const empty = face.normalizeFaceSettings(null);
  // Owner rule (Dec 10 2026): BOT DEE speaks in the owner's cloned Anam voice at all times.
  assert.equal(empty.voice, "anam");
  assert.equal(empty.anamVoiceId, face.OWNER_ANAM_VOICE_ID);
  assert.equal(empty.vision, true);
  assert.equal(empty.avatarId, "");
  assert.equal(empty.faceInRooms, false, "rooms: face off unless the owner turns it on");
  assert.equal(face.normalizeFaceSettings({faceInRooms: true}).faceInRooms, true);
  assert.equal(empty.idleSeconds, 30);
  assert.equal(empty.maxSessionSeconds, 180);
  assert.equal(empty.cartesiaModel, "sonic-3");
  const s = face.normalizeFaceSettings({
    avatarId: "av_123-abc", voice: "donald", cartesiaVoiceId: "voice_42abc", cartesiaModel: "sonic-3.6",
    portraitUrl: "javascript:alert(1)", likenessName: "<b>Donald</b>", faceInRooms: false, idleSeconds: 2, maxSessionSeconds: 99999
  });
  assert.equal(s.avatarId, "av_123-abc");
  assert.equal(s.voice, "donald");
  assert.equal(s.cartesiaModel, "sonic-3.6");
  assert.equal(s.portraitUrl, "");
  assert.equal(s.likenessName, "bDonald/b");
  assert.equal(s.faceInRooms, false);
  assert.equal(s.idleSeconds, 10);
  assert.equal(s.maxSessionSeconds, 7200);
  assert.equal(face.normalizeFaceSettings({voice: "elvis"}).voice, "anam");
  assert.equal(face.normalizeFaceSettings({voice: "google"}).voice, "google");
  assert.equal(face.normalizeFaceSettings({portraitUrl: "./images/botdee/face.jpg"}).portraitUrl, "./images/botdee/face.jpg");
  assert.equal(face.normalizeFaceSettings({portraitUrl: "https://example.com/p.png"}).portraitUrl, "https://example.com/p.png");
  assert.equal(face.normalizeFaceSettings({avatarId: "../../etc"}).avatarId, "");
});

test("voice switch: Donald's voice needs the switch, a voice id and a real Cartesia key; else Google", () => {
  const donald = face.normalizeFaceSettings({voice: "donald", cartesiaVoiceId: "voice_42abc"});
  assert.equal(face.effectiveVoice(donald, "sk_car_x"), "donald");
  assert.equal(face.effectiveVoice(donald, ""), "google");
  assert.equal(face.effectiveVoice(donald, "none"), "google");
  assert.equal(face.effectiveVoice(face.normalizeFaceSettings({voice: "donald"}), "sk_car_x"), "google");
  assert.equal(face.effectiveVoice(face.normalizeFaceSettings({voice: "google", cartesiaVoiceId: "voice_42abc"}), "sk_car_x"), "google");
});

test("face is blocked until configured, and can be kept out of rooms", () => {
  const s = face.normalizeFaceSettings({avatarId: "av_123abc"});
  assert.equal(face.blockedReason(s, "", "private"), "face_not_configured");
  assert.equal(face.blockedReason(s, "none", "private"), "face_not_configured");
  assert.equal(face.blockedReason(face.normalizeFaceSettings({}), "key", "private"), "face_not_configured");
  assert.equal(face.blockedReason(s, "key", "private"), "");
  assert.equal(face.blockedReason(s, "key", "room"), "face_off_in_rooms", "rooms: off by default");
  assert.equal(face.blockedReason({...s, faceInRooms: true}, "key", "room"), "");
  const css = require("fs").readFileSync(require("path").join(__dirname, "..", "bot-dee-chat.css"), "utf8");
  assert.match(css, /\.botdee-face\[data-face-mode="room"\] \.botdee-face-frame \{[^}]*width: 44px/);
  assert.match(require("fs").readFileSync(require("path").join(__dirname, "..", "botdee-face.js"), "utf8"), /panel\.dataset\.faceMode = /);
});

test("Anam token request: audio passthrough on, no Anam LLM / voice / mic config, key only in the header", () => {
  const s = face.normalizeFaceSettings({avatarId: "av_123abc", avatarModel: "cara-4.1-express"});
  const req = face.anamTokenRequest({apiKey: "anam_secret", settings: s});
  assert.equal(req.url, "https://api.anam.ai/v1/auth/session-token");
  assert.equal(req.init.headers.Authorization, "Bearer anam_secret");
  const body = JSON.parse(req.init.body);
  assert.deepEqual(Object.keys(body), ["personaConfig"]);
  assert.equal(body.personaConfig.avatarId, "av_123abc");
  assert.equal(body.personaConfig.enableAudioPassthrough, true);
  assert.equal(body.personaConfig.avatarModel, "cara-4.1-express");
  assert.equal(body.personaConfig.maxSessionLengthSeconds, 180);
  for (const banned of ["llmId", "systemPrompt", "voiceId", "personaId"]) assert.equal(banned in body.personaConfig, false);
  assert.doesNotMatch(req.init.body, /anam_secret/);
});

test("Cartesia token request: TTS-only grant, short-lived, versioned", () => {
  const req = face.cartesiaTokenRequest({apiKey: "sk_car_secret"});
  assert.equal(req.url, "https://api.cartesia.ai/access-token");
  assert.equal(req.init.headers["Cartesia-Version"], face.CARTESIA_VERSION);
  const body = JSON.parse(req.init.body);
  assert.deepEqual(body.grants, {tts: true});
  assert.ok(body.expires_in > 0 && body.expires_in <= 3600);
  assert.doesNotMatch(req.init.body, /sk_car_secret/);
});

test("client payload carries tokens and display settings, never API keys", () => {
  const s = face.normalizeFaceSettings({avatarId: "av_123abc", voice: "donald", cartesiaVoiceId: "voice_42abc", likenessName: "Donald"});
  const out = face.clientPayload({settings: s, anamSessionToken: "anam_tok_123", voice: "donald", cartesiaToken: "car_tok_123"});
  assert.equal(out.voice, "donald");
  assert.equal(out.cartesia.voiceId, "voice_42abc");
  assert.equal(out.likenessName, "Donald");
  assert.equal("avatarId" in out, false);
  const google = face.clientPayload({settings: s, anamSessionToken: "anam_tok_123", voice: "donald", cartesiaToken: ""});
  assert.equal(google.voice, "google");
  assert.equal(google.cartesia, null);
  assert.equal(face.pickToken({sessionToken: "short"}, "sessionToken"), "");
  assert.equal(face.pickToken({sessionToken: "long-enough-token"}, "sessionToken"), "long-enough-token");
});

test("face rides only on the caller's own active voice session; throttle caps tokens", () => {
  const now = 1_000_000;
  const row = {uid: "u1", status: "active", expiresAtMs: now + 1000};
  assert.equal(face.voiceSessionUsable(row, "u1", now), true);
  assert.equal(face.voiceSessionUsable(row, "u2", now), false);
  assert.equal(face.voiceSessionUsable({...row, status: "ended"}, "u1", now), false);
  assert.equal(face.voiceSessionUsable({...row, expiresAtMs: now - 1}, "u1", now), false);
  let prev = null;
  for (let i = 0; i < face.THROTTLE_MAX; i += 1) {
    const next = face.nextThrottle(prev, now + i);
    assert.equal(next.allowed, true);
    prev = next.row;
  }
  assert.equal(face.nextThrottle(prev, now + 50).allowed, false);
  assert.equal(face.nextThrottle(prev, now + face.THROTTLE_WINDOW_MS + 1).allowed, true);
});

test("client: wake word, turn owner, Cartesia message, failure handling, pinned SDK with SRI", () => {
  const c = loadClient();
  assert.equal(c.isWakeWord("BOT DEE, which tables are free?"), true);
  assert.equal(c.isWakeWord("hey bot d what's on"), true);
  assert.equal(c.isWakeWord("botdee play something"), true);
  assert.equal(c.isWakeWord("let's get a table by the bar"), false);
  assert.equal(c.isWakeWord("robotic dance"), false);
  assert.equal(c.turnOwner("live"), "face");
  assert.equal(c.turnOwner("connecting"), "voice");
  assert.equal(c.turnOwner("sleeping"), "voice");
  const msg = c.cartesiaMessage({model: "sonic-3", voiceId: "voice_42abc"}, "ctx1", "Hello there", true);
  assert.equal(msg.model_id, "sonic-3");
  assert.equal(msg.voice.id, "voice_42abc");
  assert.equal(msg.output_format.encoding, "pcm_s16le");
  assert.equal(msg.output_format.sample_rate, 24000);
  assert.equal(msg.context_id, "ctx1");
  assert.equal(msg.continue, true);
  assert.match(c.cartesiaUrl({token: "a b", version: "2026-08-14"}), /^wss:\/\/api\.cartesia\.ai\/tts\/websocket\?access_token=a%20b&cartesia_version=2026-08-14$/);
  assert.equal(c.failureAction({code: "functions/failed-precondition", message: "face_not_configured"}), "disable");
  assert.equal(c.failureAction({message: "face_timeout"}), "sleep");
  assert.match(c.ANAM_SDK_URL, /@anam-ai\/js-sdk@\d+\.\d+\.\d+\/dist\/umd\/anam\.js$/);
  assert.match(c.ANAM_SDK_SRI, /^sha384-[A-Za-z0-9+/=]{64}$/);
});

test("voice persona always discloses it is an AI", () => {
  for (const mode of ["private", "room"]) {
    assert.match(voice.voiceSystemInstruction({lang: "en", mode}), /Never claim to be human or to be a real person/);
  }
});

test("wiring: voice hands audio to the face first, face never breaks voice, page shows AI badge", () => {
  const v = read("botdee-voice.js");
  assert.match(v, /faceHook\("takeAudio", data\) !== true\) playChunk\(data\)/);
  assert.match(v, /function faceHook\(name, \.\.\.args\) \{[\s\S]*?try \{[\s\S]*?catch/);
  for (const hook of ["onInterrupted", "onInputText", "onOutputText", "onTurnComplete", "onVoiceStart", "onVoiceStop"]) {
    assert.match(v, new RegExp(`faceHook\\("${hook}"`));
  }
  const html = read("botdee.html");
  assert.match(html, /<section id="botDeeFace"[^>]*hidden/);
  assert.match(html, /class="botdee-face-badge" data-i18n="botdee.face.badge">AI</);
  assert.match(html, /data-i18n="botdee.face.caption"/);
  assert.ok(html.indexOf("./botdee-face.js") < html.indexOf("./botdee-voice.js"));
  assert.match(read("functions/index.js"), /startBotDeeFace: require\("\.\/botdee-face-functions"\)\.startBotDeeFace/);
  const rules = read("firestore.rules");
  for (const col of ["botDeeFaceSettings", "botDeeFaceSessions", "botDeeFaceThrottle"]) {
    assert.match(rules, new RegExp(`match /${col}/\\{[a-zA-Z]+\\} \\{\\s*allow read, write: if false;`));
    assert.match(read("functions/data-classification-core.js"), new RegExp(`\\["${col}"`));
    assert.match(read("floqr-data-classification.js"), new RegExp(`\\["${col}"`));
  }
  const ci = read(".github/workflows/functions-ci.yml");
  assert.match(ci, /\[firebase-deploy-face\\\]'; then\s+SUBSET=1\s+add_fns startBotDeeFace/);
  // Only its own tag deploys it: a full deploy must not fail on missing face secrets.
  assert.equal((ci.match(/startBotDeeFace/g) || []).length, 1);
  const fns = read("functions/botdee-face-functions.js");
  assert.match(fns, /assertFeatureAccess\(request\.auth, "botDee", request\)/);
  assert.match(fns, /assertFeatureAccess\(request\.auth, voice\.FEATURE_KEY, request\)/);
  assert.match(fns, /assertFeatureAccess\(request\.auth, face\.FEATURE_KEY, request\)/);
});

/* ---------- runtime simulation: fake DOM, fake Anam client, fake Cartesia socket ---------- */

function fakeEl() {
  return {hidden: false, dataset: {}, textContent: "", attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] || ""; }};
}

function loadRuntime({voice = "google", cartesiaFails = false, faceCode = ""} = {}) {
  const els = {botDeeFace: fakeEl(), botDeeFaceVideo: fakeEl(), botDeeFacePortrait: fakeEl(), botDeeFaceLikeness: fakeEl()};
  const log = {chunks: [], ends: 0, interrupts: 0, stops: 0, calls: 0, cartesiaSent: []};
  const sockets = [];
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.readyState = 0;
      sockets.push(this);
      setImmediate(() => { this.readyState = 1; this.onopen?.(); });
    }
    send(raw) {
      const msg = JSON.parse(raw);
      log.cartesiaSent.push(msg);
      if (cartesiaFails || msg.cancel) return;
      setImmediate(() => {
        if (msg.transcript) this.onmessage?.({data: JSON.stringify({type: "chunk", context_id: msg.context_id, data: `car:${msg.transcript}`})});
        if (!msg.continue) this.onmessage?.({data: JSON.stringify({type: "done", context_id: msg.context_id})});
      });
    }
    close() { this.readyState = 3; }
  }
  const client = {
    addListener() {},
    streamToVideoElement: async () => {},
    createAgentAudioInputStream: () => ({sendAudioChunk: c => log.chunks.push(c), endSequence: () => { log.ends += 1; }}),
    interruptPersona: () => { log.interrupts += 1; },
    stopStreaming: async () => { log.stops += 1; }
  };
  const window = {
    anam: {createClient: () => client, AnamEvent: {CONNECTION_CLOSED: "CONNECTION_CLOSED"}},
    WebSocket: FakeWS,
    RTCPeerConnection: function () {},
    firebase: {
      app: () => ({functions: () => ({httpsCallable: () => async () => {
        log.calls += 1;
        if (faceCode) throw Object.assign(new Error(faceCode), {code: "functions/failed-precondition"});
        return {data: {anamSessionToken: "anam_tok_123", voice, idleSeconds: 30,
          cartesia: voice === "donald" ? {token: "car_tok_123", voiceId: "voice_42abc", model: "sonic-3", version: "2026-08-14"} : null}};
      }})}),
      auth: () => ({currentUser: {uid: "u1"}, onAuthStateChanged() {}})
    },
    FLOQRFeatureServices: {waitForUser: async () => ({uid: "u1"}), ensureLoaded: async () => {}, linkState: () => ({show: true}), canAccess: () => true},
    setTimeout, clearTimeout, setInterval, clearInterval, console
  };
  const document = {readyState: "complete", addEventListener() {}, getElementById: id => els[id] || null, head: {appendChild() {}}};
  const sandbox = {window, document, URL, setTimeout, clearTimeout, setInterval, clearInterval, console};
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-face.js"), sandbox);
  return {f: window.FLOQRBotDeeFace, els, log, sockets};
}

const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));

test("runtime: private voice wakes the face; Gemini audio goes to Anam; barge-in interrupts; stop tears down", async () => {
  const {f, els, log} = loadRuntime();
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "a".repeat(32), mode: "private"});
  await tick();
  assert.equal(f.phase(), "live");
  assert.equal(els.botDeeFace.hidden, false);
  assert.equal(els.botDeeFaceVideo.hidden, false);
  assert.equal(f.takeAudio("g1"), true);
  assert.equal(f.takeAudio("g2"), true);
  f.onTurnComplete();
  assert.deepEqual(log.chunks, ["g1", "g2"]);
  assert.equal(log.ends, 1);
  f.takeAudio("g3");
  f.onInterrupted();
  assert.equal(log.interrupts, 1);
  f.onVoiceStop();
  await tick();
  assert.equal(f.phase(), "off");
  assert.equal(els.botDeeFace.hidden, true);
  assert.equal(log.stops, 1);
  assert.equal(f.takeAudio("g4"), false, "after stop, voice plays audio itself");
});

test("runtime: room mode sleeps until BOT DEE is named; a turn started before the face was live stays with voice", async () => {
  const {f, log} = loadRuntime();
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "b".repeat(32), mode: "room"});
  await tick();
  assert.equal(f.phase(), "sleeping");
  f.onInputText("let's grab a table by the bar");
  await tick();
  assert.equal(f.phase(), "sleeping");
  assert.equal(log.calls, 0, "no Anam token without the wake word");
  assert.equal(f.takeAudio("early"), false, "voice plays this turn");
  f.onInputText("BOT DEE, which tables are free?");
  await tick();
  assert.equal(f.phase(), "live");
  assert.equal(f.takeAudio("still-early-turn"), false, "same turn stays with voice");
  f.onTurnComplete();
  assert.equal(f.takeAudio("next"), true);
  assert.deepEqual(log.chunks, ["next"]);
  f.onVoiceStop();
});

test("runtime: Donald's voice speaks the transcript through Cartesia; Gemini audio is not sent", async () => {
  const {f, log} = loadRuntime({voice: "donald"});
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "c".repeat(32), mode: "private"});
  await tick();
  assert.equal(f.phase(), "live");
  assert.equal(f.voice(), "donald");
  assert.equal(f.takeAudio("gemini1"), true);
  f.onOutputText("Two tables ");
  f.onOutputText("are free.");
  f.onTurnComplete();
  await tick();
  assert.deepEqual(log.chunks, ["car:Two tables ", "car:are free."]);
  assert.equal(log.ends, 1, "Cartesia done ends the Anam sequence");
  assert.equal(log.cartesiaSent.at(-1).continue, false);
  f.onVoiceStop();
});

test("runtime: Cartesia silent for 2 s → Google voice, replaying this turn's Gemini audio", async () => {
  const {f, log} = loadRuntime({voice: "donald", cartesiaFails: true});
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "d".repeat(32), mode: "private"});
  await tick();
  f.takeAudio("gemini1");
  f.onOutputText("Hello");
  f.takeAudio("gemini2");
  await tick(2200);
  assert.equal(f.voice(), "google");
  assert.deepEqual(log.chunks, ["gemini1", "gemini2"]);
  f.takeAudio("gemini3");
  assert.deepEqual(log.chunks, ["gemini1", "gemini2", "gemini3"]);
  f.onVoiceStop();
});

test("runtime: face not configured → face stays off for the session; voice keeps every chunk", async () => {
  const {f, els} = loadRuntime({faceCode: "face_not_configured"});
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "e".repeat(32), mode: "private"});
  await tick();
  assert.equal(f.phase(), "disabled");
  assert.equal(els.botDeeFace.hidden, true);
  assert.equal(f.takeAudio("g1"), false);
  f.onVoiceStop();
});

test("runtime (review fix): room wake word split across transcript fragments still wakes the face", async () => {
  const {f, log} = loadRuntime();
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "f".repeat(32), mode: "room"});
  await tick();
  f.onInputText("BOT");
  f.onInputText(" DEE, which tables");
  await tick();
  assert.equal(log.calls, 1);
  assert.equal(f.phase(), "live");
  f.onVoiceStop();
});

test("runtime (review fix): Gemini audio before the lagging transcript does not trip the clone fallback", async () => {
  const {f, log} = loadRuntime({voice: "donald"});
  await f.applyGate();
  f.onVoiceStart({voiceSessionId: "vs_" + "9".repeat(32), mode: "private"});
  await tick();
  f.takeAudio("gemini1");
  await tick(2300);
  assert.equal(f.voice(), "donald", "no transcript sent yet, so no timeout");
  f.onOutputText("Late transcript");
  f.onTurnComplete();
  await tick();
  assert.deepEqual(log.chunks, ["car:Late transcript"]);
  // A turn with audio but no transcript plays Gemini's audio for that turn only; the clone stays on.
  f.takeAudio("gemini2");
  f.onTurnComplete();
  assert.deepEqual(log.chunks, ["car:Late transcript", "gemini2"]);
  assert.equal(f.voice(), "donald");
  f.onVoiceStop();
});

test("providerReason tells credits and quota from a bad key, a provider outage and a timeout (s3.4.076)", () => {
  assert.equal(face.providerReason(new Error("http_402")), "quota_or_credits");
  assert.equal(face.providerReason(new Error("http_429")), "quota_or_credits");
  assert.equal(face.providerReason(new Error("RESOURCE_EXHAUSTED: prepayment credits are depleted")), "quota_or_credits");
  assert.equal(face.providerReason(new Error("http_401")), "key_or_access");
  assert.equal(face.providerReason(new Error("403 API key not valid")), "key_or_access");
  assert.equal(face.providerReason(new Error("http_503")), "provider_down");
  assert.equal(face.providerReason(new Error("The operation was aborted due to timeout")), "timeout");
  assert.equal(face.providerReason(new Error("token_missing")), "provider_changed");
  assert.equal(face.providerReason(new Error("boom")), "unknown");
  assert.equal(face.providerReason(null), "unknown");
});
