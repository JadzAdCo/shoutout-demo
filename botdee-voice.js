/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Voice (Gemini Live) — beta, feature key `botDeeVoice`.
   Small mic "Enable" toggle in the BOT DEE composer (private chat, Room SMARTview, Room SMARTreservation pop-out).
   Gemini Live = ears + mouth. Every real request goes through Live's ask_botdee tool → FLOQRBotDeeChat.askFromVoice
   → executeBotSession, so voice uses the same gates, cards, rooms and durable thread as typing.
   Room mode: Live only answers when addressed by name ("BOT DEE, …"); voice never books, holds, pays or invites —
   those stay on-screen buttons. No audio or transcript is stored by this module.
   s3.4.022 (owner-approved Dec 10 2026): BOT DEE speaks in the owner's cloned voice at all times. start() first tries
   botdee-clone-voice.js (Anam custom LLM, cloned voice, optional camera). Gemini Live below is used only when the
   clone is not configured, or when the clone fails and the patron chose "Use a backup voice" in My BOT DEE.
   Default when the clone fails: voice turns off and BOT DEE keeps answering in the chat (captions only).
   Wiring: docs/FEATURE-WIRING.md → "BOT DEE Voice (beta)". */
(function (global) {
  "use strict";

  const FEATURE_KEY = "botDeeVoice";
  const WS_BASE = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.";
  const OUTPUT_RATE = 24000;
  // Owner rule (Dec 10 2026, s3.4.022): voice turns off after 1 minute of silence; the patron is warned at 30 s
  // and can always turn the mic back on. BOT DEE speaking counts as activity.
  const IDLE_MS = 60 * 1000;
  const IDLE_WARN_MS = 30 * 1000;
  const MAX_RECONNECTS = 3;
  // s3.4.032 tone (owner): shorter spoken answers feel relaxed, not like a pitch. Details stay on screen.
  const MAX_SPOKEN_WORDS = 55;

  const SCRIPT_VERSION = (() => {
    try {
      return new URL(document.currentScript.src).searchParams.get("v") || "";
    } catch (_) {
      return "";
    }
  })();
  const byId = id => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const t = (key, fallback) => {
    const value = global.FLOQRI18n?.t?.(key);
    return value && value !== key ? value : fallback;
  };

  /* ---------- pure helpers (unit-tested from functions/botdee-voice.test.js) ---------- */

  /** BOT DEE reply (markdown, links, cards) → short plain text for Live to speak. */
  function toSpoken(raw, maxWords = MAX_SPOKEN_WORDS) {
    let text = String(raw || "");
    text = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/(^|\s)\.\/\S+/g, " ")
      .replace(/[*_`>#|~]+/g, " ")
      .replace(/^\s*[-•]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();
    // s3.4.032: say names the owner's way (FloqR = "Flocker"…) and the patron's own name their way. Screen text
    // is untouched; only what is spoken changes. botdee-pronunciation.js; built-in list until Master Admin's loads.
    try {
      if (global.FLOQRBotDeePronunciation?.apply) text = global.FLOQRBotDeePronunciation.apply(text);
    } catch (_) {}
    const words = text.split(" ").filter(Boolean);
    if (words.length <= maxWords) return text;
    const clipped = words.slice(0, maxWords).join(" ");
    const end = Math.max(clipped.lastIndexOf(". "), clipped.lastIndexOf("! "), clipped.lastIndexOf("? "));
    return end > clipped.length * 0.5 ? clipped.slice(0, end + 1) : `${clipped}…`;
  }

  /** Private chat vs shared session (joined Room SMARTview or Room / reservation pop-out). */
  function modeFor({roomId, popoutOpen} = {}) {
    return String(roomId || "").trim() || popoutOpen ? "room" : "private";
  }

  function liveUrl(apiVersion, token) {
    const version = /^v1(alpha|beta)$/.test(String(apiVersion || "")) ? apiVersion : "v1alpha";
    return `${WS_BASE}${version}.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(String(token || ""))}`;
  }

  function int16ToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return global.btoa(binary);
  }

  function base64ToFloat32(b64) {
    const binary = global.atob(String(b64 || ""));
    const samples = Math.floor(binary.length / 2);
    const out = new Float32Array(samples);
    for (let i = 0; i < samples; i += 1) {
      let v = binary.charCodeAt(2 * i) | (binary.charCodeAt(2 * i + 1) << 8);
      if (v >= 0x8000) v -= 0x10000;
      out[i] = v / 0x8000;
    }
    return out;
  }

  /* ---------- runtime ---------- */

  const state = {
    status: "off", // off | starting | live | reconnecting
    engine: "gemini", // gemini (Gemini Live, Google's voice) | clone (owner's cloned voice on Anam)
    mode: "private",
    ws: null,
    session: null,
    handle: "",
    stream: null,
    captureCtx: null,
    worklet: null,
    playCtx: null,
    playing: new Set(),
    nextPlayAt: 0,
    cancelled: new Set(),
    lastActivityAt: 0,
    startedAt: 0,
    stats: {askCount: 0, interruptions: 0, reconnects: 0},
    reconnectTries: 0,
    timers: [],
    inCaption: "",
    outCaption: ""
  };

  function callable(name) {
    try {
      return global.firebase?.app?.().functions("us-central1").httpsCallable(name) || null;
    } catch (_) {
      return null;
    }
  }

  function uiLanguage() {
    try {
      return String(global.FLOQRI18n?.getLanguage?.() || localStorage.getItem("floqr.uiLanguage") || "en").split(/[-_]/)[0] || "en";
    } catch (_) {
      return "en";
    }
  }

  function currentMode() {
    return modeFor({
      roomId: global.FLOQRBotDeeChat?.getGroupRoomId?.() || "",
      popoutOpen: !!global.FLOQRBotDeeSmartView?.sessionPopoutOpen?.()
    });
  }

  function setStatus(text) {
    const el = byId("botDeeChatStatus");
    if (el) el.textContent = text || "";
  }

  function listeningText() {
    return state.mode === "room"
      ? t("botdee.voice.listeningRoom", "Listening in this room — start with “BOT DEE”.")
      : t("botdee.voice.listening", "Listening…");
  }

  function renderButton() {
    const btn = byId("botDeeVoiceBtn");
    if (!btn) return;
    const on = state.status !== "off";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("is-on", on);
    btn.classList.toggle("is-busy", state.status === "starting" || state.status === "reconnecting");
    btn.dataset.voiceMode = state.mode;
    const label = on ? t("botdee.voice.disable", "Turn microphone off") : t("botdee.voice.enable", "Enable microphone");
    btn.setAttribute("aria-label", `${label} · ${t("botdee.voice.beta", "Voice beta")}`);
    btn.title = btn.getAttribute("aria-label");
  }

  /** BOT DEE Face (botdee-face.js) hooks. A face error must never break voice. */
  function faceHook(name, ...args) {
    const face = global.FLOQRBotDeeFace;
    if (!face || typeof face[name] !== "function") return undefined;
    try {
      return face[name](...args);
    } catch (error) {
      console.warn("BOT DEE face hook failed", name, error?.message || error);
      return undefined;
    }
  }

  function send(msg) {
    if (state.ws && state.ws.readyState === 1) state.ws.send(JSON.stringify(msg));
  }

  /** Activity resets the idle timer. aheadMs: BOT DEE is still speaking for about that long. */
  function touch(aheadMs) {
    const at = Date.now() + Math.max(0, Number(aheadMs) || 0);
    state.lastActivityAt = Math.max(state.lastActivityAt || 0, at);
    if (state.idleWarned) {
      state.idleWarned = false;
      if (state.status === "live") setStatus(listeningText());
    }
  }

  function idleWarnText() {
    return t("botdee.voice.idleWarn", "Still there? Voice turns off in 30 seconds. Say something to keep talking.");
  }

  /* playback (24 kHz PCM from Live) */
  /* ---------- goodbye (s3.4.032, owner rule Dec 11 2026) ----------
     After BOT DEE says "…bye now, unless you change your mind", the call ends once he has finished speaking and
     the patron has stayed silent for the server's afterMs (4 s). Anything the patron says cancels it. */
  function speakingMs(text) {
    const words = String(text || "").split(/\s+/).filter(Boolean).length;
    return Math.round((words / 2.5) * 1000);
  }

  function cancelGoodbyeClose() {
    if (state.goodbye?.timer) global.clearTimeout(state.goodbye.timer);
    state.goodbye = {timer: 0, pending: null};
  }

  function endCallAfterGoodbye() {
    cancelGoodbyeClose();
    if (state.status === "off") return;
    stop("goodbye");
    setStatus(t("botdee.voice.callEnded", "Call ended. Tap the mic to talk again."));
  }

  function armGoodbyeClose(delayMs) {
    if (state.goodbye?.timer) global.clearTimeout(state.goodbye.timer);
    state.goodbye = state.goodbye || {timer: 0, pending: null};
    state.goodbye.timer = global.setTimeout(endCallAfterGoodbye, Math.max(0, Math.round(delayMs)));
  }

  /** Gemini Live: called on turnComplete — audio still queued to play, or the rest of the estimate, plus afterMs. */
  function armGoodbyeAfterSpeech() {
    const pending = state.goodbye?.pending;
    if (!pending) return;
    const queuedMs = state.playCtx ? Math.max(0, (state.nextPlayAt - state.playCtx.currentTime) * 1000) : 0;
    const estimateLeftMs = Math.max(0, pending.estMs - (Date.now() - pending.atMs));
    armGoodbyeClose(Math.max(queuedMs, estimateLeftMs) + pending.afterMs);
  }

  function playChunk(b64) {
    if (!state.playCtx) return;
    const samples = base64ToFloat32(b64);
    if (!samples.length) return;
    const buffer = state.playCtx.createBuffer(1, samples.length, OUTPUT_RATE);
    buffer.copyToChannel(samples, 0);
    const src = state.playCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(state.playCtx.destination);
    const at = Math.max(state.playCtx.currentTime + 0.02, state.nextPlayAt);
    src.start(at);
    state.nextPlayAt = at + buffer.duration;
    state.playing.add(src);
    src.onended = () => state.playing.delete(src);
  }

  function flushPlayback() {
    state.playing.forEach(src => {
      try { src.stop(); } catch (_) {}
    });
    state.playing.clear();
    state.nextPlayAt = 0;
  }

  /* mic capture (16 kHz PCM to Live) */
  async function startCapture() {
    state.stream = await navigator.mediaDevices.getUserMedia({
      audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1}
    });
    state.captureCtx = new AudioContext();
    // Same cache-bust stamp as this script tag (no hardcoded version).
    await state.captureCtx.audioWorklet.addModule(`./botdee-voice-worklet.js${SCRIPT_VERSION ? `?v=${encodeURIComponent(SCRIPT_VERSION)}` : ""}`);
    const source = state.captureCtx.createMediaStreamSource(state.stream);
    state.worklet = new AudioWorkletNode(state.captureCtx, "botdee-voice-capture");
    state.worklet.port.onmessage = event => {
      if (state.status !== "live" || document.hidden) return;
      send({realtimeInput: {audio: {data: int16ToBase64(event.data), mimeType: "audio/pcm;rate=16000"}}});
    };
    source.connect(state.worklet);
    state.playCtx = new AudioContext();
  }

  function stopCapture() {
    try { state.worklet?.port && (state.worklet.port.onmessage = null); } catch (_) {}
    try { state.worklet?.disconnect(); } catch (_) {}
    state.stream?.getTracks?.().forEach(track => track.stop());
    try { state.captureCtx?.close(); } catch (_) {}
    flushPlayback();
    try { state.playCtx?.close(); } catch (_) {}
    state.stream = null;
    state.captureCtx = null;
    state.worklet = null;
    state.playCtx = null;
  }

  /* Live session */
  async function requestSession() {
    const fn = callable("startBotDeeVoice");
    if (!fn) throw new Error("functions_unavailable");
    const data = (await fn({
      mode: state.mode,
      uiLanguage: uiLanguage(),
      voiceSessionId: state.session?.voiceSessionId || undefined
    }))?.data || {};
    if (!data.token || !data.setup) throw new Error("token_missing");
    return data;
  }

  function openSocket(session) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(liveUrl(session.apiVersion, session.token));
      let ready = false;
      ws.onopen = () => {
        const setup = JSON.parse(JSON.stringify(session.setup));
        setup.setup.sessionResumption = state.handle ? {handle: state.handle} : {};
        ws.send(JSON.stringify(setup));
      };
      ws.onmessage = async event => {
        let msg;
        try {
          const raw = typeof event.data === "string" ? event.data : await event.data.text();
          msg = JSON.parse(raw);
        } catch (_) {
          return;
        }
        if (msg.setupComplete && !ready) {
          ready = true;
          diag("voice.ready", {ms: Date.now() - (state.connectT0 || Date.now())});
          resolve(ws);
        }
        onServerMessage(msg);
      };
      ws.onerror = () => {
        if (!ready) reject(new Error("socket_error"));
      };
      ws.onclose = () => {
        if (!ready) reject(new Error("socket_closed"));
        else if (state.ws === ws) onSocketLost();
      };
    });
  }

  async function connect() {
    state.connectT0 = Date.now();
    const session = await requestSession();
    diag("voice.session", {ms: Date.now() - state.connectT0, resumed: !!state.handle});
    state.session = session;
    const ws = await openSocket(session);
    state.ws = ws;
    const seed = Array.isArray(session.seedTurns) ? session.seedTurns : [];
    if (!session.resumed && !state.handle && seed.length) {
      send({clientContent: {turns: seed, turnComplete: false}});
    }
  }

  const diag = (event, fields) => { try { global.FLOQRBotDeeDiag?.add(event, fields); } catch (_) {} };

  async function reconnect() {
    if (state.status === "off") return;
    diag("voice.reconnect", {try: state.reconnectTries + 1, status: state.status});
    if (state.reconnectTries >= MAX_RECONNECTS) {
      stop("error");
      setStatus(t("botdee.voice.error", "Voice is unavailable right now. You can still type."));
      return;
    }
    state.reconnectTries += 1;
    state.stats.reconnects += 1;
    state.status = "reconnecting";
    renderButton();
    const old = state.ws;
    state.ws = null;
    try { old?.close(); } catch (_) {}
    try {
      await connect();
      state.status = "live";
      state.reconnectTries = 0;
      renderButton();
    } catch (error) {
      console.warn("BOT DEE voice reconnect failed", error?.message || error);
      global.setTimeout(reconnect, 1000 * state.reconnectTries);
    }
  }

  function onSocketLost() {
    if (state.status === "off") return;
    diag("voice.socketLost", {status: state.status});
    reconnect();
  }

  // s3.6.030: one question is answered at a time. Anything said meanwhile is queued; when the first answer is ready it goes out
  // (on the first call, or on the next live call if Gemini cancelled the first) with the queued words, and BOT DEE recaps them.
  function createAskQueue(ask, isCancelled) {
    let batch = null;
    const deliver = (b) => {
      if (b.delivered) return null;
      b.delivered = true;
      return {reply: b.answer.reply, voiceAction: b.answer.voiceAction, queued: b.queued.slice()};
    };
    async function handle(id, utterance) {
      if (batch) {
        const b = batch;
        b.queued.push(utterance);
        await b.done;
        return isCancelled(b.firstId) ? deliver(b) : null;
      }
      const b = {firstId: id, queued: [], delivered: false, answer: {reply: "", voiceAction: null}, done: null};
      batch = b;
      b.done = Promise.resolve().then(() => ask(utterance)).then(a => { b.answer = a || b.answer; }, () => {});
      await b.done;
      batch = null;
      return isCancelled(id) ? null : deliver(b);
    }
    return {handle};
  }

  async function askChat(utterance) {
    const chat = global.FLOQRBotDeeChat;
    const askT0 = Date.now();
    let busyRetries = 0;
    for (let i = 0; i < 20; i += 1) {
      const result = await chat?.askFromVoice?.(utterance);
      if (!result?.busy) {
        diag("voice.ask", {ms: Date.now() - askT0, busyRetries, answered: !!result?.reply, chars: utterance.length});
        return {reply: result?.reply || "", voiceAction: result?.voiceAction || null};
      }
      busyRetries += 1;
      await new Promise(r => global.setTimeout(r, 500));
    }
    diag("voice.ask", {ms: Date.now() - askT0, busyRetries, answered: false, chars: utterance.length});
    return {reply: "", voiceAction: null};
  }

  const askQueue = createAskQueue(askChat, id => state.cancelled.has(id));

  async function answerToolCall(call) {
    const id = call?.id;
    const name = call?.name;
    if (name !== "ask_botdee") {
      send({toolResponse: {functionResponses: [{id, name, response: {error: "unknown_tool"}}]}});
      return;
    }
    const utterance = String(call.args?.utterance || "").trim().slice(0, 2000);
    cancelGoodbyeClose(); // the patron spoke again: they changed their mind
    let reply = "";
    let voiceAction = null;
    let queued = [];
    if (utterance.length >= 2) {
      touch();
      state.stats.askCount += 1;
      const out = await askQueue.handle(id, utterance);
      if (out) {
        reply = out.reply;
        voiceAction = out.voiceAction;
        queued = out.queued;
      } else if (!state.cancelled.has(id)) {
        // Another call carries the answer (and the recap of what was said meanwhile): close this one without speech.
        send({toolResponse: {functionResponses: [{id, name, response: {result: "", scheduling: "SILENT"}}]}});
        return;
      }
    }
    if (state.cancelled.has(id)) return;
    const spoken = toSpoken(reply) || t("botdee.chatEmpty", "I am unsure about what happened. Can you please try again or ask the question in another way?");
    const response = {result: spoken, scheduling: "WHEN_IDLE"};
    // s3.6.031: what the patron said while this answer was being worked on. BOT DEE recaps it in its own words and asks first.
    if (queued.length) response.queued_while_answering = queued;
    send({toolResponse: {functionResponses: [{id, name, response}]}});
    if (voiceAction && voiceAction.type === "close") {
      const afterMs = Math.min(15000, Math.max(1000, Number(voiceAction.afterMs) || 4000));
      state.goodbye = {timer: 0, pending: {afterMs, estMs: speakingMs(spoken), atMs: Date.now()}};
      // Safety net if Live never reports turnComplete: estimated speech + afterMs + 2 s.
      armGoodbyeClose(speakingMs(spoken) + afterMs + 2000);
    }
  }

  function onServerMessage(msg) {
    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) {
      state.handle = String(msg.sessionResumptionUpdate.newHandle);
    }
    if (msg.goAway) {
      diag("voice.goAway", {});
      reconnect();
      return;
    }
    const sc = msg.serverContent;
    if (sc) {
      if (sc.interrupted) {
        flushPlayback();
        faceHook("onInterrupted");
        state.stats.interruptions += 1;
      }
      (sc.modelTurn?.parts || []).forEach(part => {
        const data = part?.inlineData?.data;
        if (data) touch(); // BOT DEE speaking is not silence
        if (data && faceHook("takeAudio", data) !== true) playChunk(data);
      });
      if (sc.inputTranscription?.text) {
        cancelGoodbyeClose();
        faceHook("onInputText", sc.inputTranscription.text);
        touch();
        state.inCaption += sc.inputTranscription.text;
        setStatus(`“${state.inCaption.trim().slice(-160)}”`);
      }
      if (sc.outputTranscription?.text) {
        state.outCaption += sc.outputTranscription.text;
        faceHook("onOutputText", sc.outputTranscription.text);
      }
      if (sc.turnComplete) {
        armGoodbyeAfterSpeech();
        faceHook("onTurnComplete");
        state.inCaption = "";
        state.outCaption = "";
        global.setTimeout(() => {
          if (state.status === "live") setStatus(listeningText());
        }, 1500);
      }
    }
    (msg.toolCall?.functionCalls || []).forEach(call => { answerToolCall(call); });
    (msg.toolCallCancellation?.ids || []).forEach(id => state.cancelled.add(id));
  }

  function clearTimers() {
    state.timers.forEach(id => global.clearInterval(id));
    state.timers = [];
  }

  function armWatchers() {
    clearTimers();
    state.timers.push(global.setInterval(() => {
      if (state.status === "off") return;
      const quietMs = Date.now() - state.lastActivityAt;
      if (quietMs > IDLE_MS) {
        stop("idle");
        setStatus(t("botdee.voice.idleOff", "Voice turned off after 1 minute of silence. Tap the mic to talk again."));
        return;
      }
      if (quietMs > IDLE_WARN_MS && !state.idleWarned && state.status === "live") {
        state.idleWarned = true;
        const warning = idleWarnText();
        setStatus(warning);
        // On the cloned voice BOT DEE also says it (not counted as activity).
        if (state.engine === "clone") global.FLOQRBotDeeCloneVoice?.say?.(warning);
      }
      // Entering or leaving a Room / reservation pop-out changes the locked Live persona → fresh session.
      const mode = currentMode();
      if (state.status === "live" && mode !== state.mode) restartForMode(mode);
    }, 2000));
  }

  async function restartForMode(mode) {
    if (state.engine === "clone") {
      state.mode = mode;
      state.status = "starting";
      renderButton();
      try {
        await global.FLOQRBotDeeCloneVoice.start({mode, voiceSessionId: state.session?.voiceSessionId || undefined, hooks: cloneHooks()});
        state.session = {voiceSessionId: global.FLOQRBotDeeCloneVoice.voiceSessionId()};
        state.status = "live";
        setStatus(listeningText());
      } catch (error) {
        console.warn("BOT DEE cloned voice mode switch failed", error?.message || error);
        stop("error");
        setStatus(cloneDownText());
      }
      renderButton();
      return;
    }
    stopSocket();
    state.mode = mode;
    state.session = null;
    state.handle = "";
    state.status = "starting";
    renderButton();
    try {
      await connect();
      state.status = "live";
      setStatus(listeningText());
      faceHook("onVoiceStart", {voiceSessionId: state.session?.voiceSessionId, mode: state.mode});
    } catch (error) {
      console.warn("BOT DEE voice mode switch failed", error?.message || error);
      stop("error");
      setStatus(t("botdee.voice.error", "Voice is unavailable right now. You can still type."));
    }
    renderButton();
  }

  function stopSocket() {
    const ws = state.ws;
    state.ws = null;
    try { ws?.close(); } catch (_) {}
    flushPlayback();
  }

  /** Patron choice (My BOT DEE): "captions" (default) or "google" when the cloned voice can't run. */
  function voiceFallback() {
    try {
      return global.FLOQRBotDeePersonalization?.get?.()?.voiceFallback === "google" ? "google" : "captions";
    } catch (_) {
      return "captions";
    }
  }

  function cloneDownText() {
    return t("botdee.voice.cloneDown", "BOT DEE’s voice is unavailable right now. His answers stay in the chat — keep typing, or tap the mic to try again.");
  }

  function cloneHooks() {
    return {
      onActivity: aheadMs => touch(aheadMs),
      onStatus: setStatus,
      onListening: () => { if (state.status === "live") setStatus(listeningText()); },
      onInterrupted: () => { state.stats.interruptions += 1; },
      onMicBlocked: () => {
        stop("error");
        setStatus(t("botdee.voice.micBlocked", "Microphone access is blocked. Allow it in your browser settings."));
      },
      onFailed: () => onCloneFailed(),
      onCloseRequested: () => endCallAfterGoodbye()
    };
  }

  /** Try the owner's cloned voice. true = voice is live on it; false = continue with Gemini Live. */
  async function startClone() {
    const clone = global.FLOQRBotDeeCloneVoice;
    if (!clone?.available?.()) return false;
    try {
      const res = await clone.start({
        mode: state.mode,
        voiceSessionId: state.session?.voiceSessionId || undefined,
        hooks: cloneHooks()
      });
      state.engine = "clone";
      state.session = {voiceSessionId: res.voiceSessionId};
      return true;
    } catch (error) {
      if (error?.code === "not_configured") return false; // owner has not set the clone up: today's voice
      if (error?.code === "mic_blocked") {
        const blocked = new Error("mic_blocked");
        blocked.code = "mic_blocked";
        throw blocked;
      }
      console.warn("BOT DEE cloned voice failed to start", error?.message || error);
      if (voiceFallback() === "google") return false;
      const down = new Error("clone_down");
      down.code = "clone_down";
      throw down;
    }
  }

  /** The cloned voice dropped mid-session and could not reconnect. */
  async function onCloneFailed() {
    if (state.status === "off" || state.engine !== "clone") return;
    if (voiceFallback() !== "google") {
      stop("error");
      setStatus(cloneDownText());
      return;
    }
    state.engine = "gemini";
    state.status = "starting";
    renderButton();
    try {
      await startCapture();
      await connect();
      state.status = "live";
      renderButton();
      setStatus(listeningText());
      faceHook("onVoiceStart", {voiceSessionId: state.session?.voiceSessionId, mode: state.mode});
    } catch (error) {
      console.warn("BOT DEE backup voice failed", error?.message || error);
      stop("error");
      setStatus(t("botdee.voice.error", "Voice is unavailable right now. You can still type."));
    }
  }

  async function start() {
    if (state.status !== "off") return;
    // Fresh pronunciation list for this call (never blocks the call for long; the built-in list is the fallback).
    try {
      const loading = global.FLOQRBotDeePronunciation?.load?.();
      if (loading) await Promise.race([loading, new Promise(r => global.setTimeout(r, 1500))]);
    } catch (_) {}
    state.mode = currentMode();
    state.status = "starting";
    state.stats = {askCount: 0, interruptions: 0, reconnects: 0};
    state.cancelled = new Set();
    state.handle = "";
    state.session = null;
    state.reconnectTries = 0;
    renderButton();
    setStatus(t("botdee.voice.connecting", "Starting voice…"));
    state.engine = "gemini";
    let onClone = false;
    try {
      onClone = await startClone();
    } catch (error) {
      state.status = "off";
      renderButton();
      setStatus(error?.code === "mic_blocked"
        ? t("botdee.voice.micBlocked", "Microphone access is blocked. Allow it in your browser settings.")
        : cloneDownText());
      return;
    }
    if (onClone) {
      state.status = "live";
      state.startedAt = Date.now();
      touch();
      armWatchers();
      renderButton();
      setStatus(listeningText());
      return;
    }
    try {
      await startCapture();
    } catch (error) {
      console.warn("BOT DEE voice mic failed", error?.name || error?.message || error);
      state.status = "off";
      stopCapture();
      renderButton();
      setStatus(t("botdee.voice.micBlocked", "Microphone access is blocked. Allow it in your browser settings."));
      return;
    }
    try {
      await connect();
    } catch (error) {
      console.warn("BOT DEE voice start failed", error?.code || error?.message || error);
      const code = String(error?.code || "");
      stop(code.includes("failed-precondition") ? "denied" : "error");
      setStatus(t("botdee.voice.error", "Voice is unavailable right now. You can still type."));
      return;
    }
    state.status = "live";
    state.startedAt = Date.now();
    touch();
    armWatchers();
    renderButton();
    setStatus(listeningText());
    faceHook("onVoiceStart", {voiceSessionId: state.session?.voiceSessionId, mode: state.mode});
  }

  function stop(reason) {
    if (state.status === "off" && !state.stream) return;
    const session = state.session;
    const seconds = state.startedAt ? Math.round((Date.now() - state.startedAt) / 1000) : 0;
    state.status = "off";
    state.idleWarned = false;
    cancelGoodbyeClose();
    state.lastActivityAt = 0;
    if (state.engine === "clone") {
      try { global.FLOQRBotDeeCloneVoice?.stop?.(); } catch (_) {}
      state.engine = "gemini";
    }
    faceHook("onVoiceStop");
    clearTimers();
    stopSocket();
    stopCapture();
    state.session = null;
    state.handle = "";
    state.startedAt = 0;
    renderButton();
    if (reason === "user") setStatus("");
    const fn = session?.voiceSessionId ? callable("endBotDeeVoice") : null;
    if (fn) {
      fn({voiceSessionId: session.voiceSessionId, reason: reason || "user", stats: {...state.stats, seconds}})
        .catch(error => console.warn("BOT DEE voice end log failed", error?.message || error));
    }
  }

  function toggle() {
    if (state.status === "off") start();
    else stop("user");
  }

  function supported() {
    return typeof navigator !== "undefined"
      && !!navigator.mediaDevices?.getUserMedia
      && typeof global.AudioWorkletNode === "function"
      && typeof global.WebSocket === "function";
  }

  /** Show the mic only for Master Admin QA or beta testers granted botDeeVoice (and botDee). */
  async function applyGate() {
    const btn = byId("botDeeVoiceBtn");
    const form = byId("botDeeChatForm");
    if (!btn || !supported()) return false;
    const fs = global.FLOQRFeatureServices;
    const auth = global.firebase?.auth?.();
    if (!fs || !auth) return false;
    try {
      const user = auth.currentUser || await fs.waitForUser(auth);
      if (!user) return false;
      await fs.ensureLoaded({user});
    } catch (error) {
      console.warn("BOT DEE voice gate check failed", error?.message || error);
      return false;
    }
    const link = fs.linkState(FEATURE_KEY, {surface: "page"});
    const ok = !!link.show && fs.canAccess("botDee");
    btn.hidden = !ok;
    form?.classList.toggle("has-voice", ok);
    btn.classList.toggle("is-beta", ok && !!link.beta);
    renderButton();
    return ok;
  }

  function bind() {
    const btn = byId("botDeeVoiceBtn");
    if (!btn || btn.dataset.voiceBound === "1") return;
    btn.dataset.voiceBound = "1";
    btn.addEventListener("click", event => {
      event.preventDefault();
      toggle();
    });
    global.addEventListener?.("pagehide", () => stop("pagehide"));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && state.status === "live") send({realtimeInput: {audioStreamEnd: true}});
    });
    applyGate();
    global.firebase?.auth?.().onAuthStateChanged?.(user => {
      if (!user) stop("user");
      applyGate();
    });
  }

  global.FLOQRBotDeeVoice = {
    bind,
    start,
    stop,
    toggle,
    applyGate,
    status: () => state.status,
    engine: () => state.engine,
    IDLE_MS,
    IDLE_WARN_MS,
    mode: () => state.mode,
    voiceSessionId: () => state.session?.voiceSessionId || "",
    toSpoken,
    createAskQueue,
    modeFor,
    liveUrl,
    base64ToFloat32
  };

  if (typeof document !== "undefined" && document.addEventListener) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
    else bind();
  }
})(typeof window !== "undefined" ? window : globalThis);
