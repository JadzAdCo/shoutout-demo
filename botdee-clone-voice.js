/* REVIEW LOCK: do not change without Claude review (owner rule .cursor/rules/botdee-voice-review-lock.mdc). */
/* BOT DEE Voice on the owner's cloned voice + BOT DEE Vision (beta, s3.4.022; owner-approved Dec 10 2026).
   BOT DEE is the owner's digital self, so he speaks in the owner's cloned voice (Anam voice id, set server-side)
   whenever voice is on — with or without the face, camera on or off.
   Pipeline (Anam custom LLM, llmId CUSTOMER_CLIENT_V1):
     ears  = Anam speech-to-text (Anam opens the mic)
     eyes  = optional phone camera: ONE snapshot when the patron finishes speaking (private chats only)
     brain = BOT DEE's own executeBotSession via FLOQRBotDeeChat.askFromVoice (same persona, tools, cards, thread)
     mouth = Anam talk stream in the cloned voice, lip-synced when the face is shown
   botdee-voice.js starts this first and keeps Gemini Live as the path when the clone is not configured, or as the
   patron's chosen backup voice (My BOT DEE → "If BOT DEE's voice can't start"). The default is captions only.
   Owner rule: BOT DEE never identifies a real person from the camera (server instruction, botdee-vision-core.js).
   No audio, video, frame or transcript is stored by this module.
   Wiring: docs/FEATURE-WIRING.md → "BOT DEE Face + Vision (beta)". */
(function (global) {
  "use strict";

  const MAX_FRAME_WIDTH = 640;
  const JPEG_QUALITY = 0.7;
  const CONNECT_TIMEOUT_MS = 8000;
  const MAX_RECONNECTS = 3;
  const BUSY_RETRIES = 20;
  const WAKE_RE = /\bbot\s*-?\s*d(?:ee|e|i)?\b|\bbotdee\b|\bbotdy\b/i;

  const byId = id => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const t = (key, fallback) => {
    const value = global.FLOQRI18n?.t?.(key);
    return value && value !== key ? value : fallback;
  };

  /* ---------- pure helpers (unit-tested from functions/botdee-clone-voice.test.js) ---------- */

  /**
   * The newest user utterance that has not been answered yet, or "" when there is none.
   * Anam's message objects do not promise an id, so turns are counted instead: Anam's history only grows
   * within one session, and a new session starts the count again.
   */
  function newUserTurn(messages, answeredCount) {
    const list = Array.isArray(messages) ? messages : [];
    const userCount = list.filter(m => m && m.role === "user").length;
    const last = list[list.length - 1];
    if (!last || last.role !== "user" || userCount <= (Number(answeredCount) || 0)) {
      return {text: "", userCount};
    }
    return {text: String(last.content || "").trim(), userCount};
  }

  /** Room mode: only speech that names BOT DEE counts, and only the part after the name goes to BOT DEE. */
  function roomUtterance(text) {
    const value = String(text || "");
    const match = WAKE_RE.exec(value);
    if (!match) return "";
    return value.slice(match.index + match[0].length).replace(/^[\s,.:;!?-]+/, "").trim();
  }

  /** Snapshot size: at most 640 px wide, aspect kept, never upscaled. */
  function frameSize(width, height, maxWidth = MAX_FRAME_WIDTH) {
    const w = Number(width) || 0;
    const h = Number(height) || 0;
    if (!w || !h) return null;
    const scale = Math.min(1, maxWidth / w);
    return {width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale))};
  }

  /** Rough speaking time (~2.5 words a second) so a long answer is not mistaken for silence. */
  function speakingMs(text) {
    const words = String(text || "").split(/\s+/).filter(Boolean).length;
    return Math.round((words / 2.5) * 1000);
  }

  function stripDataUrl(dataUrl) {
    return String(dataUrl || "").replace(/^data:image\/jpeg;base64,/, "");
  }

  /* ---------- runtime ---------- */

  const state = {
    phase: "off", // off | starting | live | reconnecting
    conn: null,
    client: null,
    mode: "private",
    voiceSessionId: "",
    answered: 0,
    turnSeq: 0,
    reconnects: 0,
    outfit: "", // outfit key BOT DEE wears now (Outfits, ADR 0026); "" = server default
    swapFrom: "", // the outfit to go back to if a swap cannot connect
    swapping: false, // true from the moment a swap starts until it connects or rolls back (swapFrom may be "" = default face)
    failedOutfit: "", // an outfit whose swap could not connect: not asked for again this session
    sinceChange: 0, // turns since the last outfit change
    recent: [], // the patron's last few sentences, sent for one outfit decision and never kept
    notConfigured: false,
    hooks: {},
    goodbyeTimer: 0,
    camera: {stream: null, facing: "environment", canvas: null}
  };

  function callable(name) {
    try {
      return global.firebase?.app?.().functions("us-central1").httpsCallable(name) || null;
    } catch (_) {
      return null;
    }
  }

  function hook(name, ...args) {
    const fn = state.hooks[name];
    if (typeof fn !== "function") return undefined;
    try {
      return fn(...args);
    } catch (error) {
      console.warn("BOT DEE clone voice hook failed", name, error?.message || error);
      return undefined;
    }
  }

  function withTimeout(promise, ms, label) {
    let id = 0;
    return Promise.race([
      promise,
      new Promise((_, reject) => { id = global.setTimeout(() => reject(new Error(label)), ms); })
    ]).finally(() => global.clearTimeout(id));
  }

  function supported() {
    return typeof navigator !== "undefined"
      && !!navigator.mediaDevices?.getUserMedia
      && typeof global.RTCPeerConnection === "function";
  }

  /** Worth trying this page load (the server said "not configured" → Gemini Live until reload). */
  function available() {
    return supported() && !state.notConfigured && !!global.FLOQRBotDeeFace?.loadSdk;
  }

  /* face panel (shared markup with botdee-face.js; the passthrough face stays off while this runs) */
  function renderFace() {
    const panel = byId("botDeeFace");
    if (!panel) return;
    const show = !!state.conn?.showFace && state.phase !== "off";
    panel.hidden = !show;
    panel.dataset.facePhase = state.phase === "live" ? "live" : (state.phase === "off" ? "off" : "connecting");
    panel.dataset.faceEngine = state.phase === "off" ? "" : "anam";
    const video = byId("botDeeFaceVideo");
    const portrait = byId("botDeeFacePortrait");
    // The video element carries the cloned voice even when the face is hidden.
    if (video) video.hidden = !(show && state.phase === "live");
    if (portrait) {
      portrait.hidden = state.phase === "live";
      const src = state.conn?.portraitUrl || portrait.dataset.defaultSrc || portrait.getAttribute("src") || "";
      if (src && portrait.getAttribute("src") !== src) portrait.setAttribute("src", src);
    }
    const likeness = byId("botDeeFaceLikeness");
    if (likeness && show) {
      const name = state.conn?.likenessName || "";
      likeness.textContent = name
        ? t("botdee.face.likeness", "Likeness used with consent: {name}").replace("{name}", name)
        : "";
    }
  }

  /* ---------- camera ---------- */

  function cameraAllowed() {
    return state.phase === "live" && !!state.conn?.vision && state.mode === "private";
  }

  function renderCamera() {
    const btn = byId("botDeeCameraBtn");
    const dock = byId("botDeeCameraDock");
    const on = !!state.camera.stream;
    if (btn) {
      btn.hidden = !cameraAllowed();
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      btn.classList.toggle("is-on", on);
      const label = on ? t("botdee.camera.off", "Turn camera off") : t("botdee.camera.on", "Turn camera on");
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
    if (dock) dock.hidden = !on;
    const preview = byId("botDeeCameraPreview");
    preview?.classList.toggle("is-mirrored", on && state.camera.facing === "user");
  }

  async function openCamera(facing) {
    closeCamera();
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {facingMode: {ideal: facing}, width: {ideal: 1280}, height: {ideal: 720}},
      audio: false // Anam owns the microphone
    });
    state.camera.stream = stream;
    state.camera.facing = facing;
    const preview = byId("botDeeCameraPreview");
    if (preview) {
      preview.srcObject = stream;
      try { await preview.play(); } catch (_) {}
    }
    renderCamera();
  }

  function closeCamera() {
    state.camera.stream?.getTracks?.().forEach(track => track.stop());
    state.camera.stream = null;
    const preview = byId("botDeeCameraPreview");
    if (preview) preview.srcObject = null;
    renderCamera();
  }

  async function toggleCamera() {
    if (state.camera.stream) {
      closeCamera();
      return;
    }
    if (!cameraAllowed()) return;
    try {
      await openCamera("environment");
    } catch (error) {
      try {
        await openCamera("user");
      } catch (_) {
        console.warn("BOT DEE camera failed", error?.name || error?.message || error);
        hook("onStatus", t("botdee.camera.blocked", "Camera access is blocked. Allow it in your browser settings."));
      }
    }
  }

  async function flipCamera() {
    if (!state.camera.stream) return;
    const next = state.camera.facing === "environment" ? "user" : "environment";
    try {
      await openCamera(next);
    } catch (error) {
      console.warn("BOT DEE camera flip failed", error?.message || error);
      await openCamera(state.camera.facing === "user" ? "user" : "environment").catch(() => {});
    }
  }

  /** The current camera frame as raw base64 JPEG, or "" when the camera is off or has no frame yet. */
  function captureFrame() {
    const video = byId("botDeeCameraPreview");
    if (!state.camera.stream || !video) return "";
    const size = frameSize(video.videoWidth, video.videoHeight);
    if (!size) return "";
    const canvas = state.camera.canvas || (state.camera.canvas = document.createElement("canvas"));
    canvas.width = size.width;
    canvas.height = size.height;
    try {
      // Drawn unmirrored, so text the patron holds up stays readable.
      canvas.getContext("2d").drawImage(video, 0, 0, size.width, size.height);
      return stripDataUrl(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    } catch (error) {
      console.warn("BOT DEE camera snapshot failed", error?.message || error);
      return "";
    }
  }

  /* ---------- turns ---------- */

  /** {reply, voiceAction} from BOT DEE's brain (waits while a typed turn is still in flight). */
  async function askBotDee(text, visionFrame) {
    const chat = global.FLOQRBotDeeChat;
    for (let i = 0; i < BUSY_RETRIES; i += 1) {
      const result = await chat?.askFromVoice?.(text, visionFrame ? {visionFrame} : undefined);
      if (!result?.busy) return {reply: result?.reply || "", voiceAction: result?.voiceAction || null};
      await new Promise(resolve => global.setTimeout(resolve, 500));
    }
    return {reply: "", voiceAction: null};
  }

  /* Goodbye (s3.4.032): after "…bye now, unless you change your mind", close once BOT DEE has finished speaking and
     the patron stays silent for afterMs. A new utterance cancels it. */
  function cancelGoodbyeClose() {
    if (state.goodbyeTimer) global.clearTimeout(state.goodbyeTimer);
    state.goodbyeTimer = 0;
  }

  function armGoodbyeClose(spoken, voiceAction) {
    cancelGoodbyeClose();
    const afterMs = Math.min(15000, Math.max(1000, Number(voiceAction?.afterMs) || 4000));
    state.goodbyeTimer = global.setTimeout(() => {
      state.goodbyeTimer = 0;
      if (state.phase === "live") hook("onCloseRequested");
    }, speakingMs(spoken) + afterMs);
  }

  async function speak(text, seq) {
    const client = state.client;
    const spoken = String(text || "").trim();
    if (!client || !spoken) return;
    try {
      const stream = client.createTalkMessageStream(`bd_${seq}_${Date.now().toString(36)}`);
      // One finished reply per turn: no 15-second gap can occur between chunks.
      await stream.streamMessageChunk(spoken, true);
    } catch (error) {
      // INTERRUPTED / ENDED streams throw: the patron spoke over BOT DEE, which is fine.
      console.info("BOT DEE clone voice talk stream ended early", error?.message || error);
    }
  }

  async function onUserText(raw) {
    let text = String(raw || "").trim();
    if (state.mode === "room") text = roomUtterance(text);
    if (text.length < 2) return;
    cancelGoodbyeClose(); // they spoke again: they changed their mind
    state.recent = state.recent.concat(text.slice(0, 600)).slice(-6);
    hook("onActivity");
    const seq = ++state.turnSeq;
    const visionFrame = captureFrame(); // right as the patron stops talking
    hook("onStatus", `“${text.slice(-160)}”`);
    let reply = "";
    let voiceAction = null;
    try {
      ({reply, voiceAction} = await askBotDee(text, visionFrame));
    } catch (error) {
      console.warn("BOT DEE clone voice turn failed", error?.message || error);
    }
    // A newer utterance (or Stop) replaced this one: its answer is still in the chat, just not spoken.
    if (seq !== state.turnSeq || state.phase !== "live") return;
    const toSpoken = global.FLOQRBotDeeVoice?.toSpoken || (s => s);
    const spoken = toSpoken(reply) || t("botdee.chatEmpty", "No answer yet — try asking another way.");
    await speak(spoken, seq);
    // The talk stream returns once Anam has the text; BOT DEE keeps speaking for roughly this long.
    hook("onActivity", speakingMs(spoken));
    if (voiceAction && voiceAction.type === "close" && seq === state.turnSeq) armGoodbyeClose(spoken, voiceAction);
    hook("onListening");
    if (!voiceAction) await maybeChangeOutfit(seq, spoken);
  }

  /* Outfits (ADR 0026): after BOT DEE has answered, ask whether he should change. If so he excuses himself in his own
     words, then the face reconnects with the other avatar (the reconnect path below). Never blocks or fails a turn. */
  async function maybeChangeOutfit(seq, spoken) {
    state.sinceChange += 1;
    const fn = callable("chooseBotDeeOutfit");
    if (!fn || state.mode === "room") return;
    try {
      const data = (await fn({texts: state.recent, current: state.outfit || undefined, turnsSinceChange: state.sinceChange, ...clock()}))?.data || {};
      const next = typeof data.outfit === "string" ? data.outfit : "";
      if (!data.changed || !next || next === state.outfit || next === state.failedOutfit) return;
      if (seq !== state.turnSeq || state.phase !== "live") return;
      // Let the answer finish, say the change line, let that finish, then swap.
      await new Promise(resolve => global.setTimeout(resolve, speakingMs(spoken)));
      if (seq !== state.turnSeq || state.phase !== "live") return;
      const line = String(data.line || "").trim();
      if (line) {
        await speak(line, seq);
        await new Promise(resolve => global.setTimeout(resolve, speakingMs(line) + 300));
        if (seq !== state.turnSeq || state.phase !== "live") return;
      }
      state.swapFrom = state.outfit;
      state.swapping = true;
      state.outfit = next;
      state.sinceChange = 0;
      await onConnectionLost();
    } catch (error) {
      console.info("BOT DEE outfit change skipped", error?.message || error);
    }
  }

  function onHistory(messages) {
    if (state.phase !== "live") return;
    const turn = newUserTurn(messages, state.answered);
    state.answered = Math.max(state.answered, turn.userCount);
    if (turn.text) onUserText(turn.text);
  }

  /* ---------- session ---------- */

  /** The patron's own clock, for the night and Christmas outfits. Sent for one decision, never stored. */
  function clock() {
    const d = new Date();
    const two = n => String(n).padStart(2, "0");
    return {localHour: d.getHours(), localMonthDay: `${two(d.getMonth() + 1)}-${two(d.getDate())}`};
  }

  async function requestConnection() {
    const fn = callable("startBotDeeCloneVoice");
    if (!fn) throw new Error("functions_unavailable");
    const data = (await fn({mode: state.mode, voiceSessionId: state.voiceSessionId || undefined, ...clock(), outfit: state.outfit || undefined}))?.data || {};
    if (!data.anamSessionToken || !data.voiceSessionId) throw new Error("token_missing");
    return data;
  }

  async function teardownClient() {
    const client = state.client;
    state.client = null;
    if (client) {
      try { await client.stopStreaming(); } catch (_) {}
    }
  }

  async function connect() {
    const wanted = state.swapping ? state.outfit : "";
    const conn = await requestConnection();
    // Bugbot on #364: the server falls back to the default face when an outfit cannot be applied. A swap that did not
    // get the outfit it asked for counts as failed, so the caller rolls back instead of storing a wrong outfit.
    if (wanted && conn.outfit !== wanted) throw new Error("outfit_not_applied");
    state.conn = conn;
    state.voiceSessionId = conn.voiceSessionId;
    state.outfit = typeof conn.outfit === "string" ? conn.outfit : "";
    const anam = await withTimeout(global.FLOQRBotDeeFace.loadSdk(), CONNECT_TIMEOUT_MS, "sdk_timeout");
    const client = anam.createClient(conn.anamSessionToken);
    state.client = client;
    state.answered = 0;
    const events = anam.AnamEvent || {};
    if (events.MESSAGE_HISTORY_UPDATED) {
      client.addListener(events.MESSAGE_HISTORY_UPDATED, messages => {
        if (state.client === client) onHistory(messages);
      });
    }
    if (events.TALK_STREAM_INTERRUPTED) {
      client.addListener(events.TALK_STREAM_INTERRUPTED, () => hook("onInterrupted"));
    }
    if (events.MIC_PERMISSION_DENIED) {
      client.addListener(events.MIC_PERMISSION_DENIED, () => {
        if (state.client === client) hook("onMicBlocked");
      });
    }
    if (events.CONNECTION_CLOSED) {
      client.addListener(events.CONNECTION_CLOSED, () => {
        if (state.client === client && state.phase === "live") onConnectionLost();
      });
    }
    await withTimeout(client.streamToVideoElement("botDeeFaceVideo"), CONNECT_TIMEOUT_MS, "face_timeout");
  }

  /** Anam sessions end on their own (plan length cap, network). Reconnect quietly; then give up to the fallback. */
  async function onConnectionLost() {
    if (state.phase !== "live") return;
    state.phase = "reconnecting";
    renderFace();
    hook("onStatus", t("botdee.voice.reconnecting", "BOT DEE’s voice is reconnecting…"));
    await teardownClient();
    while (state.phase === "reconnecting" && state.reconnects < MAX_RECONNECTS) {
      state.reconnects += 1;
      try {
        await connect();
        if (state.phase !== "reconnecting") {
          await teardownClient();
          return;
        }
        state.phase = "live";
        state.reconnects = 0;
        state.swapFrom = "";
        state.swapping = false;
        renderFace();
        renderCamera();
        hook("onListening");
        return;
      } catch (error) {
        console.warn("BOT DEE clone voice reconnect failed", error?.message || error);
        if (state.swapping) { // the new outfit would not connect: go back to the one that worked, and do not ask for it again
          state.failedOutfit = state.outfit;
          state.outfit = state.swapFrom;
          state.swapFrom = "";
          state.swapping = false;
        }
        await teardownClient();
        await new Promise(resolve => global.setTimeout(resolve, 1000 * state.reconnects));
      }
    }
    if (state.phase === "reconnecting") {
      const voiceSessionId = state.voiceSessionId;
      await stop();
      hook("onFailed", {voiceSessionId});
    }
  }

  /**
   * Start voice on the cloned voice. Resolves {voiceSessionId}. Rejects with error.code:
   *   "not_configured" (owner has not set it up → Gemini Live), "mic_blocked", or "unavailable".
   */
  async function start({mode, voiceSessionId, hooks} = {}) {
    if (state.phase !== "off") await stop();
    state.hooks = hooks && typeof hooks === "object" ? hooks : {};
    state.mode = mode === "room" ? "room" : "private";
    state.voiceSessionId = String(voiceSessionId || "");
    state.reconnects = 0;
    state.turnSeq = 0;
    state.outfit = "";
    state.swapFrom = "";
    state.sinceChange = 0;
    state.recent = [];
    state.phase = "starting";
    renderFace();
    try {
      await connect();
    } catch (error) {
      const text = `${error?.code || ""} ${error?.message || ""} ${error?.name || ""}`;
      await teardownClient();
      state.phase = "off";
      state.conn = null;
      renderFace();
      renderCamera();
      const err = new Error(error?.message || "clone_voice_failed");
      if (/clone_voice_not_configured/.test(text)) {
        state.notConfigured = true;
        err.code = "not_configured";
      } else if (/NotAllowedError|PermissionDenied|mic/i.test(text)) {
        err.code = "mic_blocked";
      } else {
        err.code = "unavailable";
      }
      throw err;
    }
    state.phase = "live";
    renderFace();
    renderCamera();
    return {voiceSessionId: state.voiceSessionId};
  }

  async function stop() {
    cancelGoodbyeClose();
    state.phase = "off";
    state.turnSeq += 1; // drop any answer still on its way
    state.recent = [];
    state.swapFrom = "";
    state.swapping = false;
    closeCamera();
    await teardownClient();
    state.conn = null;
    renderFace();
    renderCamera();
  }

  function bind() {
    const btn = byId("botDeeCameraBtn");
    if (btn && btn.dataset.cameraBound !== "1") {
      btn.dataset.cameraBound = "1";
      btn.addEventListener("click", event => {
        event.preventDefault();
        toggleCamera();
      });
    }
    const flip = byId("botDeeCameraFlip");
    if (flip && flip.dataset.cameraBound !== "1") {
      flip.dataset.cameraBound = "1";
      flip.addEventListener("click", event => {
        event.preventDefault();
        flipCamera();
      });
    }
    // Leaving the page or hiding it turns the camera off (it is never left running in the background).
    document.addEventListener("visibilitychange", () => { if (document.hidden) closeCamera(); });
    renderCamera();
  }

  global.FLOQRBotDeeCloneVoice = {
    bind,
    available,
    start,
    stop,
    isLive: () => state.phase !== "off",
    phase: () => state.phase,
    voiceSessionId: () => state.voiceSessionId,
    cameraOn: () => !!state.camera.stream,
    // Idle warning in BOT DEE's (cloned) voice. Not a turn: does not reset the idle timer.
    say: text => (state.phase === "live" ? speak(text, state.turnSeq) : Promise.resolve()),
    speakingMs,
    newUserTurn,
    roomUtterance,
    frameSize,
    stripDataUrl
  };

  if (typeof document !== "undefined" && document.addEventListener) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
    else bind();
  }
})(typeof window !== "undefined" ? window : globalThis);
