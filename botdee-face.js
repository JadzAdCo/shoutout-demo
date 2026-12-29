/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Face (beta) — feature key `botDeeFace`, layered on BOT DEE Voice (`botDeeVoice`).
   Display only: Gemini Live (botdee-voice.js) still hears, thinks via ask_botdee and speaks. When the face is live,
   botdee-voice.js hands each Gemini audio chunk here instead of playing it, and Anam (audio passthrough) returns a
   lip-synced video of the consented likeness with the same audio. If anything fails, the face sleeps or stays off and
   voice keeps playing Gemini's audio itself, exactly as before.
   Optional cloned voice ("donald"): Gemini's output transcript is spoken by Cartesia and that audio drives the face.
   No first Cartesia audio within 2 s, or a socket error → Google's voice for the rest of the voice session.
   Room mode: the face sleeps (still portrait) until someone says "BOT DEE"; it also sleeps after idleSeconds without
   BOT DEE speaking, so no avatar minutes are billed while idle. The AI badge and caption are always visible.
   s3.4.022: when voice runs on the owner's cloned Anam voice (botdee-clone-voice.js), that module owns this panel
   and this audio-passthrough face stays off. loadSdk is shared so the pinned SDK + SRI live in one place.
   Wiring: docs/FEATURE-WIRING.md → "BOT DEE Face (beta)". */
(function (global) {
  "use strict";

  const FEATURE_KEY = "botDeeFace";
  // Pinned Anam browser SDK (UMD global `anam`) with Subresource Integrity. Bump both together.
  const ANAM_SDK_URL = "https://unpkg.com/@anam-ai/js-sdk@4.30.1/dist/umd/anam.js";
  const ANAM_SDK_SRI = "sha384-uNVmoTgv6Xs4NBUiZ8+asn5i++IlMhDaDpcybv4ChuYIzXNirUFahfC3JT8Krfxt";
  const CARTESIA_WS = "wss://api.cartesia.ai/tts/websocket";
  const AUDIO_RATE = 24000; // Gemini Live output and Anam's native rate
  const CONNECT_TIMEOUT_MS = 5000;
  const CARTESIA_OPEN_TIMEOUT_MS = 3000;
  const CARTESIA_FIRST_AUDIO_MS = 2000;
  const MAX_FAILURES = 3; // per voice session, then voice-only until the mic is turned off and on
  const MAX_TURN_BUFFER = 600; // Gemini chunks kept per cloned-voice turn for a fallback replay in Google's voice
  const WAKE_RE = /\bbot\s*-?\s*d(?:ee|e|i)?\b|\bbotdee\b|\bbotdy\b/i;

  const byId = id => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const t = (key, fallback, vars) => {
    const value = global.FLOQRI18n?.t?.(key, vars);
    if (value && value !== key) return value;
    let text = fallback;
    Object.keys(vars || {}).forEach(name => { text = text.replace(`{${name}}`, String(vars[name])); });
    return text;
  };

  /* ---------- s3.6.035: on-device diagnostics (shared with botdee-voice.js as FLOQRBotDeeDiag) ----------
   * Event names, error codes, modes and millisecond timings only, never anything said or typed. It stays in this tab
   * (sessionStorage, last 120 events) and is never sent anywhere. Open botdee.html?diag=1 and tap the copy symbol to
   * paste it into a message. Built to answer two questions: why the avatar sometimes resets mid conversation, and
   * where the time goes before BOT DEE becomes audible. */
  const DIAG_KEY = "floqr.botdee.diag";
  const DIAG_MAX = 120;
  function diagRead() {
    try { return JSON.parse(global.sessionStorage.getItem(DIAG_KEY) || "[]"); } catch (_) { return []; }
  }
  function diag(event, fields) {
    try {
      const rows = diagRead();
      const clean = {};
      Object.keys(fields || {}).forEach(k => {
        const v = fields[k];
        if (typeof v === "number" || typeof v === "boolean") clean[k] = v;
        else if (v != null) clean[k] = String(v).slice(0, 60);
      });
      rows.push(Object.assign({at: new Date().toISOString(), event}, clean));
      global.sessionStorage.setItem(DIAG_KEY, JSON.stringify(rows.slice(-DIAG_MAX)));
    } catch (_) { /* never let logging break the call */ }
  }
  function diagText() {
    return JSON.stringify({page: "botdee", at: new Date().toISOString(), agent: String(global.navigator?.userAgent || "").slice(0, 120),
      online: global.navigator?.onLine !== false, events: diagRead()}, null, 1);
  }
  function mountDiagButton() {
    if (typeof document === "undefined" || !/[?&]diag=1(&|$)/.test(global.location?.search || "") || byId("botDeeDiagBtn")) return;
    const b = document.createElement("button");
    b.id = "botDeeDiagBtn";
    b.type = "button";
    b.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:50;padding:6px 10px;font-size:12px;border-radius:999px;border:1px solid currentColor;background:rgba(0,0,0,.6);color:#9fd;opacity:.85";
    b.textContent = "\u29c9"; // a copy symbol: this owner-only button has no words, so it needs no translations
    b.addEventListener("click", async () => {
      try { await global.navigator.clipboard.writeText(diagText()); b.textContent = "\u2713"; }
      catch (_) { b.textContent = "\u2715"; global.prompt("", diagText()); }
      global.setTimeout(() => { b.textContent = "\u29c9"; }, 2500);
    });
    document.body.appendChild(b);
  }
  global.FLOQRBotDeeDiag = {add: diag, read: diagRead, text: diagText};

  /* ---------- pure helpers (unit-tested from functions/botdee-face.test.js) ---------- */

  /** Did this bit of the input transcript address BOT DEE by name? */
  function isWakeWord(text) {
    return WAKE_RE.test(String(text || ""));
  }

  /** Who plays a new turn: the face only when it is live and Gemini's turn started after it went live. */
  function turnOwner(phase) {
    return phase === "live" ? "face" : "voice";
  }

  /** One Cartesia streaming message (transcript continuation within a context). */
  function cartesiaMessage(cfg, contextId, transcript, more) {
    const c = cfg || {};
    return {
      model_id: c.model || "sonic-3",
      transcript: String(transcript || ""),
      voice: {id: String(c.voiceId || "")},
      output_format: {container: "raw", encoding: "pcm_s16le", sample_rate: AUDIO_RATE},
      context_id: String(contextId || ""),
      continue: !!more
    };
  }

  function cartesiaUrl(cfg) {
    const c = cfg || {};
    return `${CARTESIA_WS}?access_token=${encodeURIComponent(String(c.token || ""))}&cartesia_version=${encodeURIComponent(String(c.version || ""))}`;
  }

  /** Map a startBotDeeFace error to what the browser does next. */
  function failureAction(error) {
    const text = `${error?.code || ""} ${error?.message || ""}`;
    if (/face_not_configured|face_off_in_rooms|permission-denied|voice_session_required/.test(text)) return "disable";
    return "sleep";
  }

  /* ---------- runtime ---------- */

  const state = {
    allowed: false,
    phase: "off", // off | sleeping | connecting | live | disabled
    voiceSessionId: "",
    mode: "private",
    conn: null,
    client: null,
    audioIn: null,
    voice: "google",
    failures: 0,
    lastSpokeAt: 0,
    timer: 0,
    turn: {active: false, owner: "voice", started: false, contextId: "", textSent: false},
    turnSeq: 0,
    heard: "", // rolling input transcript since the last turn (Gemini sends it in fragments)
    cartesia: {ws: null, failed: false, firstAudioTimer: 0, live: new Set(), pending: null}
  };

  function callable(name) {
    try {
      return global.firebase?.app?.().functions("us-central1").httpsCallable(name) || null;
    } catch (_) {
      return null;
    }
  }

  /* UI */
  function cloneOwnsPanel() {
    try {
      return !!global.FLOQRBotDeeCloneVoice?.isLive?.();
    } catch (_) {
      return false;
    }
  }

  function render() {
    const panel = byId("botDeeFace");
    if (!panel || cloneOwnsPanel()) return;
    const visible = state.allowed && ["sleeping", "connecting", "live"].includes(state.phase);
    panel.hidden = !visible;
    panel.dataset.facePhase = state.phase;
    panel.dataset.faceMode = state.mode === "room" ? "room" : "private";
    const video = byId("botDeeFaceVideo");
    const portrait = byId("botDeeFacePortrait");
    if (video) video.hidden = state.phase !== "live";
    if (portrait) {
      portrait.hidden = state.phase === "live";
      const src = state.conn?.portraitUrl || portrait.dataset.defaultSrc || "";
      if (src && portrait.getAttribute("src") !== src) portrait.setAttribute("src", src);
    }
    const likeness = byId("botDeeFaceLikeness");
    if (likeness) {
      const name = state.conn?.likenessName || "";
      likeness.textContent = name ? t("botdee.face.likeness", "Likeness used with consent: {name}", {name}) : "";
    }
  }

  /* Anam SDK, loaded only when a tester first wakes the face */
  let sdkPromise = null;
  function loadSdk() {
    if (global.anam?.createClient) return Promise.resolve(global.anam);
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = ANAM_SDK_URL;
      script.integrity = ANAM_SDK_SRI;
      script.crossOrigin = "anonymous";
      script.async = true;
      script.onload = () => (global.anam?.createClient ? resolve(global.anam) : reject(new Error("sdk_missing")));
      script.onerror = () => reject(new Error("sdk_load_failed"));
      document.head.appendChild(script);
    }).catch(error => {
      sdkPromise = null;
      throw error;
    });
    return sdkPromise;
  }

  function withTimeout(promise, ms, label) {
    let id = 0;
    return Promise.race([
      promise,
      new Promise((_, reject) => { id = global.setTimeout(() => reject(new Error(label)), ms); })
    ]).finally(() => global.clearTimeout(id));
  }

  /* Cartesia (cloned voice). Contexts outlive Gemini's turnComplete: the transcript lags the audio, so the
     cloned voice usually finishes after Gemini's turn ends. A context ends on Cartesia "done" or a barge-in. */
  function closeCartesia() {
    const c = state.cartesia;
    global.clearTimeout(c.firstAudioTimer);
    c.firstAudioTimer = 0;
    c.live.clear();
    c.pending = null;
    const ws = c.ws;
    c.ws = null;
    try { ws?.close(); } catch (_) {}
  }

  function failCartesia(reason) {
    const c = state.cartesia;
    if (state.voice !== "donald" || c.failed) return;
    console.warn("BOT DEE face: cloned voice failed, using Google's voice", reason);
    const p = c.pending;
    c.failed = true;
    state.voice = "google";
    closeCartesia();
    // Replay the latest turn's Gemini audio if the cloned voice never spoke it.
    if (p && !p.heard && state.audioIn) {
      p.chunks.forEach(chunk => sendToFace(chunk));
      if (p.completed) endFaceSequence();
    }
  }

  function openCartesia(cfg) {
    return new Promise((resolve, reject) => {
      const ws = new global.WebSocket(cartesiaUrl(cfg));
      let open = false;
      ws.onopen = () => { open = true; resolve(ws); };
      ws.onerror = () => { if (!open) reject(new Error("cartesia_socket_error")); else failCartesia("socket_error"); };
      ws.onclose = () => { if (!open) reject(new Error("cartesia_socket_closed")); else if (state.cartesia.ws === ws) failCartesia("socket_closed"); };
      ws.onmessage = event => {
        let msg;
        try { msg = JSON.parse(event.data); } catch (_) { return; }
        const c = state.cartesia;
        const ctx = msg.context_id;
        if (!c.live.has(ctx)) return; // cancelled, or from before a barge-in
        if (msg.type === "chunk" && msg.data) {
          if (c.pending?.ctx === ctx && !c.pending.heard) {
            c.pending.heard = true;
            c.pending.chunks = [];
            global.clearTimeout(c.firstAudioTimer);
            c.firstAudioTimer = 0;
          }
          sendToFace(msg.data);
        } else if (msg.type === "done") {
          c.live.delete(ctx);
          if (c.pending?.ctx === ctx) c.pending = null;
          endFaceSequence();
        } else if (msg.type === "error") {
          failCartesia(msg.title || msg.error_code || "error");
        }
      };
    });
  }

  function cartesiaSend(text, more) {
    const ws = state.cartesia.ws;
    if (!ws || ws.readyState !== 1) {
      failCartesia("not_open");
      return;
    }
    ws.send(JSON.stringify(cartesiaMessage(state.conn?.cartesia, state.turn.contextId, text, more)));
  }

  /** Gemini audio of the latest cloned-voice turn, kept until Cartesia speaks it (for a fallback replay). */
  function pendingFor(ctx) {
    const c = state.cartesia;
    if (c.pending?.ctx !== ctx) {
      global.clearTimeout(c.firstAudioTimer);
      c.firstAudioTimer = 0;
      c.pending = {ctx, chunks: [], heard: false, completed: false};
    }
    return c.pending;
  }

  function armFirstAudio(ctx) {
    const c = state.cartesia;
    const p = pendingFor(ctx);
    if (p.heard || c.firstAudioTimer) return;
    c.firstAudioTimer = global.setTimeout(() => {
      c.firstAudioTimer = 0;
      if (c.pending === p && !p.heard) failCartesia("first_audio_timeout");
    }, CARTESIA_FIRST_AUDIO_MS);
  }

  function usingClone() {
    return state.voice === "donald" && !state.cartesia.failed && !!state.cartesia.ws;
  }

  /* Anam */
  function sendToFace(b64) {
    try {
      state.audioIn?.sendAudioChunk(b64);
      state.lastSpokeAt = Date.now();
    } catch (error) {
      console.warn("BOT DEE face audio send failed", error?.message || error);
    }
  }

  function endFaceSequence() {
    try { state.audioIn?.endSequence(); } catch (_) {}
  }

  async function teardownClient() {
    closeCartesia();
    const client = state.client;
    state.client = null;
    state.audioIn = null;
    if (client) {
      try { await client.stopStreaming(); } catch (_) {}
    }
  }

  async function sleep(reason) {
    if (state.phase !== "live" && state.phase !== "connecting") return;
    diag("face.sleep", {reason: reason || "none", phase: state.phase, sinceSpokeMs: Date.now() - (state.lastSpokeAt || Date.now())});
    state.phase = "sleeping";
    render();
    await teardownClient();
    if (reason) console.info("BOT DEE face sleeping:", reason);
  }

  async function wake() {
    if (!state.allowed || !state.voiceSessionId) return;
    if (state.phase !== "sleeping") return;
    if (state.failures >= MAX_FAILURES) return;
    state.phase = "connecting";
    render();
    const sessionAtStart = state.voiceSessionId;
    const wakeT0 = Date.now();
    diag("face.wake.start", {failures: state.failures});
    try {
      const fn = callable("startBotDeeFace");
      if (!fn) throw new Error("functions_unavailable");
      const conn = (await fn({voiceSessionId: state.voiceSessionId}))?.data || {};
      if (!conn.anamSessionToken) throw new Error("token_missing");
      if (state.voiceSessionId !== sessionAtStart || state.phase !== "connecting") return;
      state.conn = conn;
      const anam = await withTimeout(loadSdk(), CONNECT_TIMEOUT_MS, "sdk_timeout");
      const client = anam.createClient(conn.anamSessionToken, {disableInputAudio: true});
      state.client = client;
      const closed = anam.AnamEvent?.CONNECTION_CLOSED;
      if (closed) client.addListener(closed, () => { if (state.client === client) sleep("connection_closed"); });
      await withTimeout(client.streamToVideoElement("botDeeFaceVideo"), CONNECT_TIMEOUT_MS, "face_timeout");
      state.audioIn = client.createAgentAudioInputStream({encoding: "pcm_s16le", sampleRate: AUDIO_RATE, channels: 1});
      state.voice = conn.voice === "donald" && conn.cartesia?.token && !state.cartesia.failed ? "donald" : "google";
      if (state.voice === "donald") {
        try {
          state.cartesia.ws = await withTimeout(openCartesia(conn.cartesia), CARTESIA_OPEN_TIMEOUT_MS, "cartesia_timeout");
        } catch (error) {
          failCartesia(error?.message || "cartesia_open_failed");
        }
      }
      if (state.phase !== "connecting" || state.voiceSessionId !== sessionAtStart) {
        await teardownClient();
        return;
      }
      state.phase = "live";
      state.lastSpokeAt = Date.now();
      diag("face.wake.live", {ms: Date.now() - wakeT0, voice: state.voice});
      render();
    } catch (error) {
      diag("face.wake.fail", {ms: Date.now() - wakeT0, code: error?.code || error?.message || "unknown"});
      state.failures += 1;
      const action = failureAction(error);
      console.warn("BOT DEE face start failed — voice only", error?.code || "", error?.message || error);
      await teardownClient();
      if (state.voiceSessionId !== sessionAtStart) return;
      state.phase = action === "disable" ? "disabled" : "sleeping";
      render();
    }
  }

  function startTimer() {
    global.clearInterval(state.timer);
    state.timer = global.setInterval(() => {
      if (state.phase !== "live" || state.turn.active) return;
      const idleMs = (Number(state.conn?.idleSeconds) || 30) * 1000;
      if (Date.now() - state.lastSpokeAt > idleMs) sleep("idle");
    }, 2000);
  }

  function resetTurn() {
    state.heard = "";
    state.turn = {active: false, owner: "voice", started: false, contextId: "", textSent: false};
  }

  function beginTurnIfNeeded() {
    if (state.turn.active) return;
    state.turnSeq += 1;
    state.turn = {
      active: true,
      owner: turnOwner(state.phase),
      started: true,
      contextId: `bd_${state.turnSeq}_${Date.now().toString(36)}`,
      textSent: false
    };
    state.turn.t0 = Date.now();
    state.turn.gotAudio = false;
    diag("turn.begin", {n: state.turnSeq, owner: state.turn.owner, phase: state.phase});
  }

  /* ---------- hooks called by botdee-voice.js (each wrapped in try/catch there) ---------- */

  function onVoiceStart({voiceSessionId, mode} = {}) {
    const id = String(voiceSessionId || "");
    if (!state.allowed || !id) return;
    if (state.voiceSessionId && state.voiceSessionId !== id) onVoiceStop();
    if (state.voiceSessionId === id && state.mode === mode && state.phase !== "off") return;
    const sameSession = state.voiceSessionId === id;
    if (sameSession) teardownClient();
    state.voiceSessionId = id;
    state.mode = mode === "room" ? "room" : "private";
    if (!sameSession) {
      state.failures = 0;
      state.cartesia.failed = false;
    }
    state.phase = "sleeping";
    diag("voice.start", {mode: state.mode, sameSession});
    resetTurn();
    startTimer();
    render();
    if (state.mode === "private") wake();
  }

  function onVoiceStop() {
    diag("voice.stop", {phase: state.phase});
    global.clearInterval(state.timer);
    state.timer = 0;
    state.voiceSessionId = "";
    state.phase = "off";
    state.conn = null;
    resetTurn();
    teardownClient();
    render();
  }

  function onInputText(text) {
    // Fragments ("BOT", " DEE") arrive separately; match the wake word on the rolling caption, like voice's status line.
    state.heard = `${state.heard}${String(text || "")}`.slice(-200);
    if (state.phase !== "sleeping") return;
    if (state.mode === "room" && !isWakeWord(text) && !isWakeWord(state.heard)) return;
    wake();
  }

  /** Gemini audio chunk. true = the face took it (voice must not play it). */
  function takeAudio(b64) {
    if (!state.turn.active) beginTurnIfNeeded();
    if (!state.turn.gotAudio) {
      state.turn.gotAudio = true;
      diag("turn.firstAudio", {n: state.turnSeq, ms: Date.now() - (state.turn.t0 || Date.now()), owner: state.turn.owner});
    }
    if (state.turn.owner !== "face" || state.phase !== "live" || !state.audioIn) return false;
    if (usingClone()) {
      // Keep Gemini's audio for a replay. The 2 s Cartesia timer starts only when transcript text is sent
      // (onOutputText): the transcript lags the audio, so timing from the first audio chunk would trip it early.
      const p = pendingFor(state.turn.contextId);
      if (p.chunks.length < MAX_TURN_BUFFER) p.chunks.push(b64);
      return true;
    }
    sendToFace(b64);
    return true;
  }

  function onOutputText(text) {
    if (!state.turn.active) beginTurnIfNeeded();
    if (state.turn.owner !== "face" || state.phase !== "live" || !usingClone()) return;
    const chunk = String(text || "");
    if (!chunk) return;
    state.turn.textSent = true;
    state.cartesia.live.add(state.turn.contextId);
    armFirstAudio(state.turn.contextId);
    cartesiaSend(chunk, true);
  }

  function onTurnComplete() {
    if (state.turn.active) diag("turn.complete", {n: state.turnSeq, ms: Date.now() - (state.turn.t0 || Date.now()), audio: !!state.turn.gotAudio});
    if (state.turn.active && state.turn.owner === "face" && state.phase === "live") {
      if (usingClone()) {
        const p = state.cartesia.pending;
        if (p?.ctx === state.turn.contextId) p.completed = true;
        // Cartesia "done" ends the Anam sequence. A turn with no transcript at all plays Gemini's own audio
        // (this turn only; the cloned voice stays on for the next one).
        if (state.turn.textSent) {
          cartesiaSend("", false);
        } else if (p?.ctx === state.turn.contextId) {
          p.chunks.forEach(chunk => sendToFace(chunk));
          endFaceSequence();
          state.cartesia.pending = null;
        }
      } else {
        endFaceSequence();
      }
    }
    resetTurn();
  }

  function onInterrupted() {
    diag("turn.interrupted", {n: state.turnSeq, active: !!state.turn.active});
    if (state.turn.active && state.turn.owner === "face") {
      try { state.client?.interruptPersona(); } catch (_) {}
      endFaceSequence();
    }
    // Barge-in also stops any cloned-voice context still speaking from an earlier turn.
    const c = state.cartesia;
    const ws = c.ws;
    if (ws && ws.readyState === 1) {
      c.live.forEach(ctx => {
        try { ws.send(JSON.stringify({context_id: ctx, cancel: true})); } catch (_) {}
      });
      if (c.live.size) {
        try { state.client?.interruptPersona(); } catch (_) {}
        endFaceSequence();
      }
    }
    c.live.clear();
    c.pending = null;
    global.clearTimeout(c.firstAudioTimer);
    c.firstAudioTimer = 0;
    resetTurn();
  }

  /* gate */
  async function applyGate() {
    const panel = byId("botDeeFace");
    if (!panel) return false;
    const fs = global.FLOQRFeatureServices;
    const auth = global.firebase?.auth?.();
    if (!fs || !auth) return false;
    try {
      const user = auth.currentUser || await fs.waitForUser(auth);
      if (!user) {
        state.allowed = false;
        render();
        return false;
      }
      await fs.ensureLoaded({user});
    } catch (error) {
      console.warn("BOT DEE face gate check failed", error?.message || error);
      return false;
    }
    const face = fs.linkState(FEATURE_KEY, {surface: "page"});
    const voice = fs.linkState("botDeeVoice", {surface: "page"});
    state.allowed = !!face.show && !!voice.show && fs.canAccess("botDee")
      && typeof global.WebSocket === "function" && typeof global.RTCPeerConnection === "function";
    if (!state.allowed && state.phase !== "off") onVoiceStop();
    render();
    // Voice may already be live when the gate resolves.
    const v = global.FLOQRBotDeeVoice;
    if (state.allowed && v?.status?.() === "live" && v.voiceSessionId?.() && v.engine?.() !== "clone") {
      onVoiceStart({voiceSessionId: v.voiceSessionId(), mode: v.mode()});
    }
    return state.allowed;
  }

  /* One "…more" link for both tiles (BOT DEE face + patron camera): opens or closes their captions. */
  function bindMore() {
    const btn = byId("botDeeTilesMoreBtn");
    const box = byId("botDeeTiles");
    if (!btn || !box || btn.dataset.moreBound === "1") return;
    btn.dataset.moreBound = "1";
    btn.addEventListener("click", () => {
      const open = box.dataset.more !== "open";
      const key = open ? "botdee.tiles.less" : "botdee.tiles.more";
      box.dataset.more = open ? "open" : "closed";
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("data-i18n", key);
      btn.textContent = t(key, open ? "less" : "…more");
    });
  }

  function bind() {
    mountDiagButton();
    bindMore();
    const panel = byId("botDeeFace");
    if (!panel || panel.dataset.faceBound === "1") return;
    panel.dataset.faceBound = "1";
    const portrait = byId("botDeeFacePortrait");
    if (portrait && !portrait.dataset.defaultSrc) portrait.dataset.defaultSrc = portrait.getAttribute("src") || "";
    applyGate();
    global.firebase?.auth?.().onAuthStateChanged?.(() => applyGate());
  }

  global.FLOQRBotDeeFace = {
    bind,
    applyGate,
    onVoiceStart,
    onVoiceStop,
    onInputText,
    onOutputText,
    onTurnComplete,
    onInterrupted,
    takeAudio,
    loadSdk,
    phase: () => state.phase,
    voice: () => state.voice,
    isWakeWord,
    turnOwner,
    cartesiaMessage,
    cartesiaUrl,
    failureAction,
    ANAM_SDK_URL,
    ANAM_SDK_SRI
  };

  if (typeof document !== "undefined" && document.addEventListener) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
    else bind();
  }
})(typeof window !== "undefined" ? window : globalThis);
