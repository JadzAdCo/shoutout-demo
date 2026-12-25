/* Translate (beta) audio engine — window.FLOQRTranslateAudio.
 *   Mic       : microphone → voice activity detection → one 16 kHz mono WAV clip per utterance (base64).
 *   Ears      : plays 16-bit PCM into the LEFT (channel 0), RIGHT (channel 1) or BOTH earbuds via a ChannelMerger.
 *   speak()   : standard on-device voice (speechSynthesis) for Phone to phone and Meeting room.
 *   Camera    : front camera → small JPEG snapshots (enrollment photo + 1–3 frames per turn) for Share earbuds.
 *               Snapshots stay in page memory only; the stream is closed on stop().
 * iOS notes (research Dec 11 2026): Safari mixes page audio to mono while the mic is open (WebKit 311451), so
 * Share earbuds runs half-duplex: the mic closes while a translation plays, and navigator.audioSession is set to
 * "playback" when supported, then back to "play-and-record" before listening again. */
(function (global) {
  "use strict";

  const TARGET_RATE = 16000;
  const VAD = Object.freeze({
    minRms: 0.012,         // absolute floor so a silent room never triggers
    noiseFactor: 3.2,      // speech must be this much louder than the running noise floor
    startMs: 140,          // loud for this long → utterance starts
    endSilenceMs: 900,     // quiet for this long → utterance ends
    minUtteranceMs: 450,
    maxUtteranceMs: 25000
  });
  // Share earbuds in a loud place: louder than the room for longer before a turn starts, so chatter is skipped.
  // Keeps minUtteranceMs, so a short "Sí" or "OK" still counts in a quiet room.
  const VAD_NOISY = Object.freeze({...VAD, noiseFactor: 3.8, startMs: 200});

  let sharedCtx = null;
  function ctx() {
    if (!sharedCtx) {
      const Ctor = global.AudioContext || global.webkitAudioContext;
      sharedCtx = new Ctor();
    }
    return sharedCtx;
  }

  async function unlock() {
    const c = ctx();
    if (c.state === "suspended") {
      // s3.5.016: iPhone Safari never answers resume() on a page that opened without a tap (a Resume or join link),
      // which left "Opening your conversation…" on screen for good. Wait a moment at most; audio is switched on by the
      // next tap (mic, speak) anyway.
      try { await Promise.race([c.resume(), new Promise(done => setTimeout(done, 1200))]); } catch (_) {}
    }
    return c;
  }

  function setAudioSession(type) {
    try {
      if (global.navigator?.audioSession) global.navigator.audioSession.type = type;
    } catch (_) {}
  }

  // Keep the context alive across tab switches and calls (iOS suspends it).
  if (global.document) {
    global.document.addEventListener("visibilitychange", () => {
      if (global.document.visibilityState === "visible" && sharedCtx && sharedCtx.state !== "running") {
        sharedCtx.resume().catch(() => {});
      }
    });
  }

  function downsample(chunks, inRate) {
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const ratio = inRate / TARGET_RATE;
    const outLen = Math.floor(total / ratio);
    const out = new Int16Array(outLen);
    let chunkIdx = 0;
    let chunkPos = 0;
    let consumed = 0;
    for (let i = 0; i < outLen; i++) {
      const end = Math.floor((i + 1) * ratio);
      let sum = 0;
      let count = 0;
      while (consumed < end && chunkIdx < chunks.length) {
        sum += chunks[chunkIdx][chunkPos];
        count++;
        consumed++;
        chunkPos++;
        if (chunkPos >= chunks[chunkIdx].length) {
          chunkIdx++;
          chunkPos = 0;
        }
      }
      const v = count ? sum / count : 0;
      out[i] = Math.max(-1, Math.min(1, v)) * 0x7fff;
    }
    return out;
  }

  function wavBytes(pcm) {
    const buf = new ArrayBuffer(44 + pcm.length * 2);
    const v = new DataView(buf);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE");
    str(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, TARGET_RATE, true); v.setUint32(28, TARGET_RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, "data"); v.setUint32(40, pcm.length * 2, true);
    new Int16Array(buf, 44).set(pcm);
    return new Uint8Array(buf);
  }

  function bytesToBase64(bytes) {
    let bin = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    return global.btoa(bin);
  }

  function base64ToBytes(b64) {
    const bin = global.atob(String(b64 || ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /** Prefer the phone's own microphone over a Bluetooth headset mic (keeps earbuds out of hands-free mode). */
  async function openMicStream({preferBuiltIn = false} = {}) {
    const base = {echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1};
    const first = await global.navigator.mediaDevices.getUserMedia({audio: base});
    if (!preferBuiltIn) return first;
    try {
      const devices = await global.navigator.mediaDevices.enumerateDevices();
      const current = first.getAudioTracks()[0]?.getSettings?.().deviceId || "";
      const builtIn = devices.find(d => d.kind === "audioinput" && d.label && !/airpods|bluetooth|hands-?free|buds|headset|bt\b/i.test(d.label));
      if (!builtIn || builtIn.deviceId === current) return first;
      first.getTracks().forEach(t => t.stop());
      return await global.navigator.mediaDevices.getUserMedia({audio: {...base, deviceId: {exact: builtIn.deviceId}}});
    } catch (_) {
      return first;
    }
  }

  /**
   * Listen continuously and hand back one WAV clip per utterance.
   * opts: {preferBuiltIn, onLevel(0..1), onSpeechStart(), onUtterance({audio, mimeType, durationMs}), onError(err)}
   */
  function Mic(opts = {}) {
    this.opts = opts;
    this.stream = null;
    this.source = null;
    this.node = null;
    this.running = false;
  }

  Mic.prototype.start = async function () {
    if (this.running) return;
    setAudioSession("play-and-record");
    const c = await unlock();
    this.stream = await openMicStream({preferBuiltIn: !!this.opts.preferBuiltIn});
    this.source = c.createMediaStreamSource(this.stream);
    const node = c.createScriptProcessor(4096, 1, 1);
    const sink = c.createGain();
    sink.gain.value = 0;
    const vad = {...VAD, ...(this.opts.vad || {})};
    const st = {noise: 0.01, loudMs: 0, quietMs: 0, inSpeech: false, chunks: [], speechMs: 0, pre: [], flush: false};
    this.state = st;
    const frameMs = 4096 / c.sampleRate * 1000;
    node.onaudioprocess = (ev) => {
      if (!this.running) return;
      const data = ev.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      this.opts.onLevel?.(Math.min(1, rms * 8));
      const copy = new Float32Array(data);
      const threshold = Math.max(vad.minRms, st.noise * vad.noiseFactor);
      const loud = rms > threshold;
      if (!st.inSpeech) {
        st.noise = st.noise * 0.95 + rms * 0.05;
        st.pre.push(copy);
        if (st.pre.length > 3) st.pre.shift();
        st.loudMs = loud ? st.loudMs + frameMs : 0;
        if (st.loudMs >= vad.startMs) {
          st.inSpeech = true;
          st.chunks = st.pre.slice();
          st.pre = [];
          st.speechMs = st.chunks.length * frameMs;
          st.quietMs = 0;
          this.opts.onSpeechStart?.();
        }
        return;
      }
      st.chunks.push(copy);
      st.speechMs += frameMs;
      st.quietMs = loud ? 0 : st.quietMs + frameMs;
      if (st.flush || st.quietMs >= vad.endSilenceMs || st.speechMs >= vad.maxUtteranceMs) {
        st.flush = false;
        const chunks = st.chunks;
        const dur = st.speechMs;
        st.inSpeech = false;
        st.chunks = [];
        st.loudMs = 0;
        st.quietMs = 0;
        st.speechMs = 0;
        if (dur >= vad.minUtteranceMs) {
          const wav = wavBytes(downsample(chunks, c.sampleRate));
          this.opts.onUtterance?.({audio: bytesToBase64(wav), mimeType: "audio/wav", durationMs: Math.round(dur)});
        }
      }
    };
    this.source.connect(node);
    node.connect(sink);
    sink.connect(c.destination);
    this.node = node;
    this.running = true;
  };

  /** Hold-to-talk release: end the current utterance now instead of waiting for silence. */
  Mic.prototype.flush = function () {
    if (this.state?.inSpeech) this.state.flush = true;
  };

  /** Close the mic completely (releases the iPhone's record session so earbuds return to stereo). */
  Mic.prototype.stop = function () {
    this.running = false;
    try { this.node?.disconnect(); } catch (_) {}
    try { this.source?.disconnect(); } catch (_) {}
    try { this.stream?.getTracks().forEach(t => t.stop()); } catch (_) {}
    this.node = null;
    this.source = null;
    this.stream = null;
    setAudioSession("playback");
    setAudioSession("auto");
  };

  /** Record exactly one utterance (used for name introductions). Resolves with the clip or null on timeout. */
  function recordOnce({preferBuiltIn = false, timeoutMs = 12000, onLevel, onSpeechStart, vad} = {}) {
    return new Promise((resolve, reject) => {
      let done = false;
      const mic = new Mic({
        preferBuiltIn,
        vad,
        onLevel,
        onSpeechStart,
        onUtterance: clip => {
          if (done) return;
          done = true;
          mic.stop();
          resolve(clip);
        }
      });
      mic.start().catch(err => { done = true; reject(err); });
      setTimeout(() => {
        if (done) return;
        done = true;
        mic.stop();
        resolve(null);
      }, timeoutMs);
    });
  }

  /** Front camera for Share earbuds. Video only (the mic stays the phone's own). */
  function Camera() {
    this.stream = null;
    this.video = null;
  }

  Camera.prototype.start = async function (videoEl) {
    if (this.stream) return this;
    this.stream = await global.navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {facingMode: "user", width: {ideal: 640}, height: {ideal: 480}}
    });
    this.video = videoEl || global.document.createElement("video");
    this.video.setAttribute("playsinline", "");
    this.video.muted = true;
    this.video.srcObject = this.stream;
    try { await this.video.play(); } catch (_) {}
    return this;
  };

  /** One small JPEG as bare base64 (no data: prefix), or "" if the camera isn't ready. */
  Camera.prototype.snapshot = function (maxWidth = 320, quality = 0.6) {
    const v = this.video;
    if (!v || !v.videoWidth) return "";
    const scale = Math.min(1, maxWidth / v.videoWidth);
    const canvas = global.document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", quality);
    return url.startsWith("data:image/jpeg;base64,") ? url.slice("data:image/jpeg;base64,".length) : "";
  };

  Camera.prototype.stop = function () {
    try { this.stream?.getTracks().forEach(t => t.stop()); } catch (_) {}
    if (this.video) this.video.srcObject = null;
    this.stream = null;
  };

  /** Earbud router: channel 0 = Left, channel 1 = Right. */
  let merger = null;
  function ensureMerger() {
    const c = ctx();
    if (!merger) {
      merger = c.createChannelMerger(2);
      merger.connect(c.destination);
    }
    return merger;
  }

  function connectTo(source, target) {
    const m = ensureMerger();
    if (target === "left") source.connect(m, 0, 0);
    else if (target === "right") source.connect(m, 0, 1);
    else {
      source.connect(m, 0, 0);
      source.connect(m, 0, 1);
    }
  }

  function playBuffer(buffer, target) {
    return new Promise(resolve => {
      const c = ctx();
      const src = c.createBufferSource();
      src.buffer = buffer;
      connectTo(src, target);
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        try { src.disconnect(); } catch (_) {}
        resolve();
      };
      src.onended = done;
      // s3.5.093: never wait forever for a sound that did not play (the turn would stay "speaking" and block the mics).
      setTimeout(done, Math.ceil(buffer.duration * 1000) + 2500);
      src.start(0);
    });
  }

  async function playPcm16(base64, sampleRate, target = "both") {
    // s3.5.093: Mic.stop() leaves the iPhone's audio session on "auto", which follows the ring/silent switch and can
    // leave Web Audio silent. Playing a translation always asks for "playback".
    setAudioSession("playback");
    const c = await unlock();
    if (c.state !== "running") { try { await Promise.race([c.resume(), new Promise(done => setTimeout(done, 1500))]); } catch (_) {} }
    // A context that is still suspended plays nothing and never ends: say so, so the page uses the on-device voice.
    if (c.state !== "running") throw new Error("audio_suspended");
    const bytes = base64ToBytes(base64);
    const samples = Math.floor(bytes.length / 2);
    const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
    const buffer = c.createBuffer(1, samples, sampleRate || 24000);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++) ch[i] = view.getInt16(i * 2, true) / 0x8000;
    return playBuffer(buffer, target);
  }

  /** Short tone so each person can check which ear is theirs. */
  async function tone(target = "both", hz = 660, ms = 380) {
    const c = await unlock();
    const len = Math.floor(c.sampleRate * ms / 1000);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.min(1, i / 600, (len - i) / 600);
      ch[i] = Math.sin(2 * Math.PI * hz * i / c.sampleRate) * 0.25 * env;
    }
    return playBuffer(buffer, target);
  }

  function pickVoice(lang) {
    const voices = global.speechSynthesis?.getVoices?.() || [];
    const code = String(lang || "").toLowerCase();
    return voices.find(v => String(v.lang).toLowerCase() === code)
      || voices.find(v => String(v.lang).toLowerCase().startsWith(code + "-"))
      || voices.find(v => String(v.lang).toLowerCase().startsWith(code))
      || null;
  }

  /** Standard on-device voice. Resolves when finished (or immediately when unsupported). */
  // s3.5.029: iPhone Safari sometimes never fires onend (most often while the mic's record session is open). Without a
  // limit, the promise never settled, the page believed it was still speaking, and every clip from the mic was dropped.
  function speakLimitMs(text) {
    return Math.min(30000, 3000 + String(text || "").length * 90);
  }

  let activeSpeak = null; // the one utterance being read now, so stopSpeaking can settle it

  function speak(text, lang) {
    setAudioSession("playback");
    return new Promise(resolve => {
      const synth = global.speechSynthesis;
      if (!synth || !text) return resolve(false);
      const u = new global.SpeechSynthesisUtterance(text);
      u.lang = lang || "en";
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = 1;
      let done = false;
      let timer = null;
      const finish = ok => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (activeSpeak && activeSpeak.finish === finish) activeSpeak = null;
        resolve(ok);
      };
      activeSpeak = {finish};
      timer = setTimeout(() => {
        if (done) return; // already settled (finished or stopped): never cancel a later utterance
        try { synth.cancel(); } catch (_) {}
        finish(false);
      }, speakLimitMs(text));
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      try { synth.speak(u); } catch (_) { finish(false); }
    });
  }

  function stopSpeaking() {
    const current = activeSpeak;
    activeSpeak = null;
    try { global.speechSynthesis?.cancel(); } catch (_) {}
    if (current) current.finish(false); // settles the promise and clears its timer, even where cancel() fires no event
  }

  // Voices load late on some browsers; warm the list.
  try { global.speechSynthesis?.getVoices?.(); } catch (_) {}

  global.FLOQRTranslateAudio = {
    VAD,
    VAD_NOISY,
    unlock,
    Mic,
    Camera,
    recordOnce,
    playPcm16,
    tone,
    speak,
    speakLimitMs,
    stopSpeaking,
    setAudioSession,
    __test: {downsample, wavBytes, bytesToBase64, base64ToBytes}
  };
})(typeof window !== "undefined" ? window : globalThis);
