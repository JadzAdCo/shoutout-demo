/* Translate (beta) — translate.html. Feature key "translate" (test feature: Master Admins + granted beta testers).
 * Modes: pair (Share earbuds, one phone) · duo (Face to face, one phone, tap your own mic) · p2p (Phone to phone) · meeting (Meeting room, up to 8).
 * Server: functions/translate-functions.js. Audio: translate-audio.js. Nothing spoken is stored. */
(function (global) {
  "use strict";

  const A = () => global.FLOQRTranslateAudio;
  const LANGS = [
    ["en", "English"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["it", "Italiano"], ["pt", "Português"],
    ["nl", "Nederlands"], ["pl", "Polski"], ["el", "Ελληνικά"], ["ru", "Русский"], ["ar", "العربية"], ["tr", "Türkçe"],
    ["hi", "हिन्दी"], ["ja", "日本語"], ["ko", "한국어"], ["zh", "中文"], ["yo", "Yorùbá"], ["sw", "Kiswahili"], ["pcm", "Pidgin (Naijá)"]
  ];
  const LOW_CONFIDENCE = 0.45;
  const HEAR_KEY = "floqr.translate.hear";

  function t(key, fallback, vars) {
    let s = global.FLOQRI18n?.t?.(key);
    if (!s || s === key) s = fallback;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(v);
    return s;
  }
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c]));
  const langName = code => (LANGS.find(l => l[0] === code) || [code, code || "?"])[1];
  const show = (el, on) => el && el.classList.toggle("hidden", !on);
  const S = () => global.FLOQRTranslateShare;


  function fn(name) {
    return firebase.app().functions("us-central1").httpsCallable(name);
  }
  /** s3.6.034: an on-device diagnostics log, so a hiccup can be replayed afterwards. It keeps event names, error codes,
   *  languages, counts and times, NEVER anything said or typed, and it stays in this tab (never sent anywhere). The owner
   *  opens translate.html?diag=1 and taps "Copy diagnostics" to paste it into a message. Cleared when the tab closes. */
  const DIAG_KEY = "floqr.translate.diag";
  const DIAG_MAX = 80;
  function diagRead() {
    try { return JSON.parse(sessionStorage.getItem(DIAG_KEY) || "[]"); } catch (_) { return []; }
  }
  function diag(event, fields) {
    try {
      const rows = diagRead();
      const clean = {};
      for (const [k, v] of Object.entries(fields || {})) {
        if (typeof v === "number" || typeof v === "boolean") clean[k] = v;
        else if (v != null) clean[k] = String(v).slice(0, 60);
      }
      rows.push({at: new Date().toISOString(), event, ...clean});
      sessionStorage.setItem(DIAG_KEY, JSON.stringify(rows.slice(-DIAG_MAX)));
    } catch (_) { /* a full or blocked storage must never break Translate */ }
  }
  const diagCode = err => String(err?.code || err?.message || err || "unknown").slice(0, 60);
  async function call(name, data) {
    const t0 = Date.now();
    try {
      const res = await fn(name)(data || {});
      diag("call.ok", {name, ms: Date.now() - t0});
      return res.data;
    } catch (err) {
      diag("call.fail", {name, ms: Date.now() - t0, code: diagCode(err)});
      throw err;
    }
  }
  /** Only with ?diag=1: a small copy button (symbol only), so a person can paste the log into a message. */
  function mountDiagButton() {
    if (!/[?&]diag=1(&|$)/.test(location.search) || document.getElementById("trDiagBtn")) return;
    const b = document.createElement("button");
    b.id = "trDiagBtn";
    b.type = "button";
    b.className = "tr-diag-btn";
    b.textContent = "\u29c9"; // a copy symbol: this owner-only button has no words, so it needs no translations
    b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(diagText()); b.textContent = "\u2713"; }
      catch (_) { b.textContent = "\u2715"; window.prompt("", diagText()); }
      setTimeout(() => { b.textContent = "\u29c9"; }, 2500);
    });
    document.body.appendChild(b);
  }
  function diagText() {
    return JSON.stringify({page: "translate", at: new Date().toISOString(), agent: String(navigator.userAgent || "").slice(0, 120),
      online: navigator.onLine !== false, events: diagRead()}, null, 1);
  }
  global.FLOQRTranslateDiag = {read: diagRead, text: diagText, add: diag};

  function status(msg, kind) {
    const el = $("trStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.dataset.kind = kind || "";
  }

  function errorText(err) {
    const code = String(err?.message || err?.code || err || "");
    const map = {
      raise_hand: t("translate.err.raiseHand", "Raise your hand and wait for the host to give you the floor."),
      not_your_turn: t("translate.err.notYourTurn", "Someone else has the floor right now."),
      muted: t("translate.err.muted", "The host has muted you."),
      room_full: t("translate.err.full", "That room is full."),
      room_ended: t("translate.err.ended", "That room has ended."),
      room_expired: t("translate.err.ended", "That room has ended."),
      bad_code: t("translate.err.badCode", "That code didn't work. Check it and try again."),
      schedule_too_soon: t("translate.err.tooSoon", "Pick a time at least 5 minutes from now."),
      schedule_too_far: t("translate.err.tooFar", "Pick a time within the next 7 days."),
      bad_schedule: t("translate.err.badSchedule", "Pick a date and time first."),
      host_only: t("translate.err.hostOnly", "Only the host can do that."),
      pair_session_exists: t("translate.err.pairSession", "You and this person already have a conversation open. Taking you back to it."),
      text_too_long: t("translate.err.textTooLong", "That message is too long. Keep it under 500 characters."),
      bad_text: t("translate.err.badText", "Type a message first."),
      edit_window_over: t("translate.err.editOver", "You can edit a message for 5 minutes after sending it."),
      unsend_window_over: t("translate.err.unsendOver", "You can unsend a message for 15 minutes after sending it."),
      not_your_message: t("translate.err.notYours", "You can only change your own messages."),
      turn_not_found: t("translate.err.gone", "That message is already gone."),
      bad_image: t("translate.err.bgImage", "That picture could not be used. Try another one."),
      not_your_background: t("translate.err.bgNotYours", "Only the person who offered the background can remove it for everyone."),
      background_gone: t("translate.err.bgGone", "That background offer is over."),
      room_busy: t("translate.err.roomBusy", "You've opened or joined a lot of rooms in a short time. Wait a few minutes and try again."),
      translate_busy: t("translate.err.busy", "Too many translations in a short time. Wait a minute and try again."),
      audio_too_long: t("translate.err.tooLong", "That was too long to translate in one go. Pause a little more often."),
      translate_not_configured: t("translate.err.setup", "Translate isn't set up on the server yet."),
      translate_unavailable: t("translate.err.unavailable", "Translation isn't available right now. Try again in a moment."),
      translate_unreadable: t("translate.err.unreadable", "I couldn't make that out. Please say it again."),
      try_again: t("translate.err.unavailable", "Translation isn't available right now. Try again in a moment."),
      languages_required: t("translate.err.languages", "Pick a language for each person first."),
      text_required: t("translate.err.badText", "Type a message first."),
      age_required: t("ageGate.sub", "Enter your date of birth once. We keep only your age in years (up to 25) to apply your country's age rules, never the date."),
      age_restricted: global.FLOQRAgeGate?.blockedText?.(err?.details?.minAge) || t("ageGate.under18", "This feature is for people 18 and over."),
      NotAllowedError: t("translate.err.mic", "Allow the microphone to use Translate.")
    };
    for (const [k, v] of Object.entries(map)) if (code.includes(k) || err?.name === k) return v;
    // s3.6.021: the platform's own codes (a slow call, a dropped connection) say something more useful than "went wrong".
    const platform = `${err?.code || ""} ${code}`.toLowerCase();
    if (platform.includes("deadline-exceeded")) return t("translate.err.slow", "That took too long. Try again.");
    if (platform.includes("unavailable") || platform.includes("failed to fetch") || platform.includes("network") || platform.includes("internal")) {
      return t("translate.err.network", "Couldn't reach Translate. Check your connection and try again.");
    }
    return t("translate.err.generic", "Something went wrong. Try again.");
  }

  let user = null;
  let hearLang = "en";

  // ------------------------------------------------------------------ mode picker

  function fillLanguageSelect(select, value) {
    if (!select) return;
    select.innerHTML = LANGS.map(([code, name]) => `<option value="${code}"${code === value ? " selected" : ""}>${esc(name)}</option>`).join("");
  }

  function initialHear() {
    try {
      const saved = localStorage.getItem(HEAR_KEY);
      if (saved && LANGS.some(l => l[0] === saved)) return saved;
    } catch (_) {}
    const ui = String(global.FLOQRI18n?.getLanguage?.() || navigator.language || "en").slice(0, 2).toLowerCase();
    return LANGS.some(l => l[0] === ui) ? ui : "en";
  }

  function setHear(code) {
    hearLang = code;
    try { localStorage.setItem(HEAR_KEY, code); } catch (_) {}
  }

  // s3.5.022: in the chat the Back button sits in the header row with the title, settings and close, so they share one axis.
  // It goes back to its place under the page top everywhere else.
  const backHome = {parent: null, next: null};
  function placeBack(inBar) {
    const back = $("floqrGlobalBack"), bar = document.querySelector("#trRoom .tr-bar");
    if (!back || !bar) return;
    if (inBar) {
      if (back.parentNode === bar) return;
      backHome.parent = back.parentNode; backHome.next = back.nextSibling;
      bar.prepend(back);
    } else if (back.parentNode === bar && backHome.parent) {
      backHome.parent.insertBefore(back, backHome.next && backHome.next.parentNode === backHome.parent ? backHome.next : null);
    }
  }

  function showView(id) {
    ["trInviteLanding", "trJoinView", "trModes", "trPair", "trDuo", "trRoom"].forEach(v => show($(v), v === id));
    if (id !== "trRoom") placeBack(false);
    document.body.classList.toggle("tr-landing", id === "trInviteLanding"); // the ad gets the top of the screen
    // s3.5.097: one header row on every screen: Back, then the Translate icon with the screen's name, centred on the same axis.
    const top = $("trTopTitle");
    if (top) {
      top.textContent = id === "trPair" ? t("translate.modes.pair", "Share earbuds")
        : id === "trDuo" ? t("translate.modes.duo", "Face to face")
        : t("translate.title", "Translate");
    }
    status("");
  }

  // ------------------------------------------------------------------ Mode 1 · Share earbuds
  // Two-speaker isolation: strict setup (consent → ear check → language + voice + photo for each person), then
  // Gemini drops any speech that isn't one of the two enrolled people (UNKNOWN_IGNORE). Voice clips, photos and
  // camera frames live only in this object for this conversation and are wiped on End and page hide.

  const pair = {
    ears: {left: false, right: false},
    people: {left: null, right: null},
    consent: false,
    config: {voice: true, camera: true, maxFrames: 3},
    camera: null,
    cameraOk: false,
    mic: null,
    paused: false,
    busy: false,
    last: null,
    pendingClip: null,
    ignored: 0,
    lastIgnored: null,
    frames: [],
    frameTimer: null,
    session: 0 // bumped by wipePair; a reply from an earlier session is dropped
  };

  function pairStep(id) {
    ["trPairStart", "trPairConsent", "trPairEars", "trPairNames", "trPairLive"].forEach(s => show($(s), s === id));
  }

  async function loadPairConfig() {
    try {
      const cfg = await call("getTranslatePairConfig", {});
      pair.config = {voice: cfg.voice !== false, camera: cfg.camera !== false, maxFrames: Math.max(1, Math.min(3, Number(cfg.maxFrames) || 3))};
    } catch (_) {
      pair.config = {voice: true, camera: true, maxFrames: 3};
    }
  }

  function paintConsent() {
    $("trConsentNext").disabled = !($("trConsentLeft").checked && $("trConsentRight").checked);
  }

  async function runEarCheck() {
    pair.ears = {left: false, right: false};
    $("trEarLeftState").textContent = "—";
    $("trEarRightState").textContent = "—";
    $("trEarsNext").disabled = true;
    show($("trMonoWarn"), false);
    const audio = A();
    $("trEarsPrompt").textContent = t("translate.ears.both1", "Listen: a sound in both ears first.");
    await audio.tone("both", 520, 450);
    await wait(350);
    $("trEarsPrompt").textContent = t("translate.ears.left", "Now a sound only in the LEFT earbud. Left person, tap Left when you hear it.");
    await audio.tone("left", 660, 500);
    await wait(900);
    $("trEarsPrompt").textContent = t("translate.ears.right", "Now a sound only in the RIGHT earbud. Right person, tap Right when you hear it.");
    await audio.tone("right", 880, 500);
  }

  function earHeard(side) {
    pair.ears[side] = true;
    $(side === "left" ? "trEarLeftState" : "trEarRightState").textContent = "✓";
    $("trEarsNext").disabled = !(pair.ears.left && pair.ears.right);
  }

  function blankPerson(side) {
    return {name: "", language: side === "left" ? hearLang : "", sample: "", sampleType: "", photo: "", voiceDone: false, photoDone: false};
  }

  function personReady(p) {
    return !!(p && p.language && p.voiceDone && (!pair.config.camera || p.photoDone));
  }

  function fillEnrollSelect(select, value) {
    select.innerHTML = `<option value="">${esc(t("translate.enroll.pickLang", "Choose your language"))}</option>`
      + LANGS.map(([code, name]) => `<option value="${code}"${code === value ? " selected" : ""}>${esc(name)}</option>`).join("");
  }

  function paintPerson(side) {
    const p = pair.people[side];
    const card = $(side === "left" ? "trNameLeft" : "trNameRight");
    card.querySelector(".tr-name").textContent = p?.name || "—";
    const sel = card.querySelector("[data-lang]");
    if (sel && sel.value !== (p?.language || "")) sel.value = p?.language || "";
    const voiceBtn = card.querySelector("[data-voice]");
    const photoBtn = card.querySelector("[data-photo]");
    voiceBtn.disabled = !p?.language;
    voiceBtn.querySelector(".tr-done-mark").textContent = p?.voiceDone ? "✓" : "";
    show(photoBtn, pair.config.camera);
    photoBtn.disabled = !(p?.voiceDone && pair.cameraOk);
    photoBtn.querySelector(".tr-done-mark").textContent = p?.photoDone ? "✓" : "";
    $("trNamesNext").disabled = !(personReady(pair.people.left) && personReady(pair.people.right));
  }

  async function openCamera(videoEl) {
    if (!pair.config.camera) return false;
    try {
      if (!pair.camera) pair.camera = new (A().Camera)();
      if (pair.camera.stream) {
        // Same stream, new preview element (enrollment → live).
        videoEl.srcObject = pair.camera.stream;
        pair.camera.video = videoEl;
        try { await videoEl.play(); } catch (_) {}
      } else {
        await pair.camera.start(videoEl);
      }
      show(videoEl, true);
      pair.cameraOk = true;
    } catch (_) {
      // No camera (blocked or missing): carry on with voice anchors only for this conversation.
      pair.cameraOk = false;
      pair.config.camera = false;
      status(t("translate.err.camera", "The camera is off, so I'll tell you apart by voice only. To use it, allow the camera in Settings › Safari › Camera and start again."), "warn");
    }
    return pair.cameraOk;
  }

  function closeCamera() {
    stopFrames();
    try { pair.camera?.stop(); } catch (_) {}
    pair.camera = null;
    pair.cameraOk = false;
    show($("trEnrollVideo"), false);
    show($("trLiveVideo"), false);
  }

  async function runIntroductions() {
    pair.people = {left: blankPerson("left"), right: blankPerson("right")};
    document.querySelectorAll("[data-lang]").forEach(sel => fillEnrollSelect(sel, pair.people[sel.dataset.lang].language));
    if (pair.config.camera) await openCamera($("trEnrollVideo"));
    $("trNamesPrompt").textContent = pair.config.camera
      ? t("translate.enroll.lead", "Each of you: pick your language, say hello and your name, then take a photo. Every step is needed.")
      : t("translate.enroll.leadNoCam", "Each of you: pick your language, then say hello and your name. Every step is needed.");
    paintPerson("left");
    paintPerson("right");
  }

  async function recordVoice(side) {
    const p = pair.people[side];
    if (!p?.language || pair.busy) return;
    pair.busy = true;
    const lang = p.language;
    const session = pair.session;
    document.querySelectorAll("[data-lang]").forEach(sel => { sel.disabled = true; });
    const audio = A();
    const card = $(side === "left" ? "trNameLeft" : "trNameRight");
    card.classList.add("tr-listening");
    $("trNamesPrompt").textContent = side === "left"
      ? t("translate.names.askLeft", "Who's wearing the LEFT earbud? Say your name.")
      : t("translate.names.askRight", "And the RIGHT earbud? Say your name, in your own language.");
    try {
      await audio.tone(side, 760, 220);
      const clip = await audio.recordOnce({preferBuiltIn: true, timeoutMs: 12000});
      if (!clip) throw new Error("no_speech");
      const intro = await call("translateIntro", {audio: clip.audio, mimeType: clip.mimeType, side});
      if (session !== pair.session || pair.people[side] !== p || p.language !== lang) return; // setup was restarted
      p.name = intro.name || p.name || (side === "left" ? t("translate.left", "Left") : t("translate.right", "Right"));
      // The language they picked wins; the voice only fills a name.
      p.sample = pair.config.voice && clip.audio.length <= 520000 ? clip.audio : "";
      p.sampleType = clip.mimeType;
      p.voiceDone = true;
      $("trNamesPrompt").textContent = pair.config.camera
        ? t("translate.enroll.photoNext", "Thanks, {name}. Now look at the phone and tap Take photo.", {name: p.name})
        : t("translate.enroll.voiceDone", "Thanks, {name}.", {name: p.name});
    } catch (err) {
      $("trNamesPrompt").textContent = err?.message === "no_speech"
        ? t("translate.names.noSpeech", "I didn't hear a name. Tap Ask again.")
        : errorText(err);
    } finally {
      card.classList.remove("tr-listening");
      document.querySelectorAll("[data-lang]").forEach(sel => { sel.disabled = false; });
      pair.busy = false;
      if (pair.people[side]) {
        paintPerson(side);
        sameLanguageWarning();
      }
    }
  }

  function takePhoto(side) {
    const p = pair.people[side];
    if (!p?.voiceDone || !pair.camera) return;
    const shot = pair.camera.snapshot(320, 0.7);
    if (!shot) {
      status(t("translate.err.cameraNotReady", "The camera isn't ready yet. Try again in a second."), "warn");
      return;
    }
    p.photo = shot;
    p.photoDone = true;
    paintPerson(side);
  }

  function sameLanguageWarning() {
    const l = pair.people.left;
    const r = pair.people.right;
    if (personReady(l) && personReady(r)) {
      $("trNamesPrompt").textContent = t("translate.names.done", "Nice to meet you, {left} and {right}.", {left: l.name, right: r.name});
      if (l.language === r.language) status(t("translate.names.sameMenu", "You both picked {lang}. Translate works best with two different languages; change it in the language menu if that's wrong.", {lang: langName(l.language)}), "warn");
    }
  }

  function fixPerson(side) {
    const p = pair.people[side];
    if (!p) return;
    const name = global.prompt(t("translate.fixName", "Name"), p.name || "");
    if (name === null) return;
    p.name = name.trim().slice(0, 40) || p.name;
    paintPerson(side);
  }

  function pairChips() {
    const l = pair.people.left;
    const r = pair.people.right;
    $("trChipLeft").textContent = `L · ${l.name} · ${l.language.toUpperCase()}`;
    $("trChipRight").textContent = `R · ${r.name} · ${r.language.toUpperCase()}`;
  }

  function pairState(msg) {
    $("trPairState").textContent = msg;
  }

  function paintIgnored() {
    show($("trIgnoredRow"), pair.ignored > 0);
    $("trIgnoredCount").textContent = t("translate.ignored.count", "Ignored background speech: {n}", {n: String(pair.ignored)});
    $("trIgnoredClaim").disabled = !pair.lastIgnored;
  }

  // Camera frames while someone speaks: one at the start, then every 600 ms up to maxFrames.
  function startFrames() {
    stopFrames();
    pair.frames = [];
    if (!pair.cameraOk || !pair.camera) return;
    const grab = () => {
      const f = pair.camera?.snapshot(320, 0.55);
      if (f) pair.frames.push(f);
      if (pair.frames.length >= pair.config.maxFrames) stopFrames();
    };
    grab();
    pair.frameTimer = setInterval(grab, 600);
  }

  function stopFrames() {
    if (pair.frameTimer) clearInterval(pair.frameTimer);
    pair.frameTimer = null;
  }

  function wipePair() {
    pair.session += 1;
    pair.paused = true;
    pair.gate?.stop();
    pair.gate = null;
    show($("trSessGate"), false);
    stopPairListening();
    closeCamera();
    pair.people = {left: null, right: null};
    pair.consent = false;
    pair.ignored = 0;
    pair.lastIgnored = null;
    pair.pendingClip = null;
    pair.frames = [];
    pair.last = null;
    pair.busy = false;
    $("trConsentLeft").checked = false;
    $("trConsentRight").checked = false;
    paintConsent();
    paintIgnored();
  }

  async function startPairListening() {
    if (pair.paused) return;
    pair.mic = new (A().Mic)({
      preferBuiltIn: true,
      vad: A().VAD_NOISY,
      onSpeechStart: () => {
        pairState(t("translate.listening", "Listening…"));
        startFrames();
      },
      onUtterance: clip => {
        stopFrames();
        handlePairClip({...clip, frames: pair.frames.slice()});
      }
    });
    try {
      await pair.mic.start();
      pairState(t("translate.ready", "Go ahead, either of you."));
    } catch (err) {
      pairState(errorText(err));
    }
  }

  function stopPairListening() {
    try { pair.mic?.stop(); } catch (_) {}
    pair.mic = null;
  }

  async function handlePairClip(clip, forceSpeaker) {
    if (pair.busy || pair.paused) return;
    pair.busy = true;
    const session = pair.session;
    stopPairListening(); // half-duplex: free the earbuds for stereo playback
    pairState(t("translate.translating", "Translating…"));
    try {
      const person = p => ({name: p.name, language: p.language, sample: p.sample, sampleType: p.sampleType, photo: p.photo});
      const out = await call("translatePairTurn", {
        audio: clip.audio,
        mimeType: clip.mimeType,
        left: person(pair.people.left),
        right: person(pair.people.right),
        frames: clip.frames || [],
        consent: pair.consent,
        forceSpeaker: forceSpeaker || ""
      });
      if (session !== pair.session) return; // ended while waiting: keep nothing from this turn
      if (out.ignored && !forceSpeaker) {
        // A bystander, TV or music: drop it silently, keep only a count and this one clip for "That was one of us".
        // Pure noise (no words at all) isn't counted.
        if (!out.noise) {
          pair.ignored += 1;
          pair.lastIgnored = clip;
          paintIgnored();
        }
        pairState(t("translate.ready", "Go ahead, either of you."));
      } else if (out.empty || out.ignored) {
        pairState(t("translate.notHeard", "I didn't catch that."));
      } else if (!forceSpeaker && (out.speaker === "unknown" || out.confidence < LOW_CONFIDENCE)) {
        pair.pendingClip = clip;
        askWhoSpoke(out);
        return;
      } else {
        await deliverPair(out);
      }
    } catch (err) {
      if (session === pair.session) pairState(errorText(err));
    } finally {
      if (session !== pair.session) {
        // wipePair already reset busy and closed the mic
      } else if (!pair.pendingClip) {
        pair.busy = false;
        startPairListening();
      }
    }
  }

  async function deliverPair(out) {
    const from = pair.people[out.speaker];
    const to = pair.people[out.targetEarbud];
    logPair(out, from, to);
    pairState(t("translate.playing", "{name} hears it in the {side} ear.", {
      name: to.name,
      side: out.targetEarbud === "left" ? t("translate.leftWord", "left") : t("translate.rightWord", "right")
    }));
    pair.last = {text: out.translation, language: out.targetLanguage, target: out.targetEarbud};
    await playToEar(pair.last);
  }

  async function playToEar({text, language, target}) {
    try {
      const speech = await call("translateSpeech", {text, language});
      await A().playPcm16(speech.audio, speech.sampleRate, target);
    } catch (_) {
      // Fallback: standard voice in both ears; the on-screen line says who it's for.
      status(t("translate.fallbackVoice", "Private ear voice unavailable, so this one played in both ears."), "warn");
      await A().speak(text, language);
    }
  }

  function logPair(out, from, to) {
    const li = document.createElement("li");
    li.className = `tr-bubble tr-side-${out.speaker}`;
    li.innerHTML = `<span class="tr-who">${esc(from.name)}</span><span class="tr-said">${esc(out.transcript)}</span>`
      + `<span class="tr-heard">${esc(t("translate.toEar", "To {name}'s {side} ear:", {name: to.name, side: out.targetEarbud === "left" ? t("translate.leftWord", "left") : t("translate.rightWord", "right")}))} “${esc(out.translation)}”</span>`;
    $("trPairLog").appendChild(li);
    li.scrollIntoView({block: "end", behavior: "smooth"});
  }

  function askWhoSpoke(out) {
    const sheet = $("trWhoSheet");
    $("trWhoText").textContent = out.claim
      ? t("translate.ignored.who", "Tap who said the last thing I ignored, and I'll translate it for the other person.")
      : t("translate.who.text", "I heard “{text}” but couldn't tell who said it. Tap who spoke and I'll send it to the other ear.", {text: out.transcript});
    sheet.querySelector('[data-who="left"]').textContent = `${t("translate.left", "Left")} · ${pair.people.left.name}`;
    sheet.querySelector('[data-who="right"]').textContent = `${t("translate.right", "Right")} · ${pair.people.right.name}`;
    show(sheet, true);
  }

  function claimIgnored() {
    if (!pair.lastIgnored || pair.busy) return;
    pair.busy = true;
    stopPairListening();
    pair.pendingClip = pair.lastIgnored;
    pair.lastIgnored = null;
    paintIgnored();
    askWhoSpoke({claim: true});
  }

  async function resolveWho(choice) {
    show($("trWhoSheet"), false);
    const clip = pair.pendingClip;
    pair.pendingClip = null;
    pair.busy = false;
    if (clip && (choice === "left" || choice === "right")) await handlePairClip(clip, choice);
    else startPairListening();
  }

  // ------------------------------------------------------------------ Modes 2 + 3 · rooms

  const room = {
    id: "",
    mode: "",
    data: null,
    unsubRoom: null,
    unsubTurns: null,
    joinedAtMs: 0,
    mic: null,
    micOn: false,
    holdMode: false,
    speaking: false,
    queue: [],
    seen: new Set(),
    bg: {id: "", applied: "", cache: null, unsub: null, told: new Set()}, // s3.5.033: the shared chat background
    unsent: new Set(),  // ids of questions unsent here: a BOT DEE answer still queued for one is dropped
    turnEls: new Map(), // s3.5.031: turn id -> {li, turn}, so an edit changes the bubble in place and an unsend removes it
    phase: "lobby",     // "lobby" = room status, "chat" = the active conversation
    holdLobby: false,   // true while someone opened the invite screen from the chat: no automatic jump back
    code: "",           // join code, host only
    friends: [],
    invited: new Set(),
    acted: false,
    hearSaving: false   // board T2: true while a new "you hear" language is being saved
  };

  async function createRoom(mode) {
    status(t("translate.room.creating", "Opening your room…"));
    const out = await call("createTranslateRoom", {mode, hearLanguage: hearLang});
    await enterRoom(out.roomId, out.mode, out.code);
  }

  // #242: a friend invite link carries the room id (the server checks the invite), never the code.
  let inviteRoomId = "";

  /** s3.5.050 (Bugbot on #361): joining or resuming from the Phone to phone lobby must close the room you already opened. */
  async function leaveOpenRoomBeforeSwitch(nextRoomId) {
    const id = room.id;
    if (!id || id === nextRoomId) return;
    try { await call("leaveTranslateRoom", {roomId: id}); } catch (_) {}
  }

  async function joinRoom(code) {
    status(t("translate.room.joining", "Joining…"));
    const byInvite = !String(code || "").trim() && inviteRoomId;
    diag("join.start", {by: byInvite ? "link" : "code", hear: hearLang, signedIn: !!user});
    let out;
    try {
      out = await call("joinTranslateRoom", byInvite ? {roomId: inviteRoomId, hearLanguage: hearLang} : {code, hearLanguage: hearLang});
    } catch (err) {
      diag("join.fail", {by: byInvite ? "link" : "code", code: diagCode(err)});
      // s3.4.097: the two of you already have a conversation open; go back to it instead of starting a second one.
      const again = resumePairSession(err);
      if (again) { await again; return; }
      throw err;
    }
    diag("join.ok", {mode: out.mode});
    await leaveOpenRoomBeforeSwitch(out.roomId);
    await enterRoom(out.roomId, out.mode, "");
  }

  /** The server answers pair_session_exists with the id of the open room the two patrons already share. */
  function resumePairSession(err) {
    const id = String(err?.details?.roomId || "");
    if (!/pair_session_exists/.test(String(err?.message || err?.code || "")) || !/^[A-Za-z0-9_-]{6,40}$/.test(id)) return null;
    status(t("translate.err.pairSession", "You and this person already have a conversation open. Taking you back to it."), "warn");
    return leaveOpenRoomBeforeSwitch(id).then(() => enterRoom(id, "p2p", ""));
  }

  /** Server time this member joined (s3.4.031). Rules allow reading turns only from here on, and it avoids phone clock skew. */
  // -1 = not a member. A member row from before s3.4.031 has no joinedAtMs: treat it as 0 (every turn),
  // the same as the rules do (#248 fix).
  function serverJoinedAt(data) {
    const row = data?.members?.[user.uid];
    if (!row || !(data?.memberUids || []).includes(user.uid)) return -1;
    return Number(row.joinedAtMs || 0);
  }

  /** Host alone in a brand-new room sees the room status; everyone else goes straight to the chat. */
  function startPhase(data) {
    const alone = (data.memberUids || []).length < 2 && !Number(data.turnCount || 0);
    return data.hostUid === user.uid && alone ? "lobby" : "chat";
  }

  function setPhase(phase) {
    room.phase = phase;
    $("trRoom").dataset.phase = phase;
    placeBack(true); // s3.5.097: Back shares the header row in the lobby too
    closeSheet();
    paintStatusBtn();
    if (phase === "chat") {
      status(""); // the invite confirmation belongs to the room status, not the chat
      startAdGate();
      const log = $("trRoomLog");
      if (log.lastElementChild) log.lastElementChild.scrollIntoView({block: "end"});
    }
  }

  /** The pause before a session opens (owner, 14 Dec 2026): 20 seconds, once per person per session, in rooms and in
   *  Face to face. FLOQR's own ad for everyone; staff with the Translate slot switched on see a Google Ad Manager test ad
   *  instead, after allowing Google on the device (ADR 0006). Patrons get Google ads only after a consent platform is in
   *  place. Nothing is stored or tracked here. `ids` names the gate's elements; `holder` keeps the countdown. */
  /* s3.5.001 ad sources (ADR 0018): FloqMedia Ads fill Translate's ad spots first. Campaigns are the ones
   *  advertisers buy in FLOQR's ads manager; views and clicks are counted as totals by recordAdEvent. */
  const floq = {profile: null, ready: null};

  function loadFloqMediaAds(u) {
    const ads = global.FLOQRAdCampaigns;
    if (!ads || !u) return Promise.resolve();
    if (floq.ready) return floq.ready;
    const db = firebase.firestore();
    floq.ready = Promise.all([
      db.collection("users").doc(u.uid).get().then(snap => { floq.profile = snap.exists ? snap.data() || {} : {}; }).catch(() => {}),
      Promise.resolve(ads.loadAdSettings?.(db)).catch(() => {}),
      Promise.resolve(ads.loadFirestoreSpotAds?.(db)).catch(() => {})
    ]).then(() => {});
    return floq.ready;
  }

  /** Resolves when campaigns have loaded, or after `ms`, whichever comes first. */
  function floqMediaReady(ms) {
    if (!floq.ready) return Promise.resolve();
    return Promise.race([floq.ready.catch(() => {}), new Promise(done => setTimeout(done, ms))]);
  }

  /** FloqMedia's campaign for this Translate spot, or null (packaged demos never show here: Translate has its own). */
  function floqMediaAd(slot) {
    const ads = global.FLOQRAdCampaigns;
    const sources = global.FLOQRAdSources;
    if (!ads?.pickCampaign || !sources) return null;
    let picked = null;
    try { picked = ads.pickCampaign(slot, floq.profile || {}, {}); } catch (_) { picked = null; }
    if (!sources.isFloqMediaAd(picked)) return null;
    const media = picked.creativeType === "video" ? picked.videoUrl : picked.image;
    return /^https:\/\//.test(String(media || "")) ? picked : null;
  }

  /** Image or muted looping video, 16:9, plus the advertiser's link. Counts one view; a tap on the link counts a click. */
  function renderFloqMediaAd(host, ad, slot) {
    host.innerHTML = "";
    const box = document.createElement("div");
    box.className = "tr-fm-media";
    if (ad.creativeType === "video" && ad.videoUrl) {
      const video = document.createElement("video");
      video.src = ad.videoUrl;
      video.muted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.setAttribute("muted", "");
      box.appendChild(video);
      video.play?.()?.catch?.(() => {});
    } else {
      const img = document.createElement("img");
      img.src = ad.image;
      img.alt = ad.title || ad.advertiser || "";
      box.appendChild(img);
    }
    host.appendChild(box);
    if (/^https:\/\//.test(String(ad.sourceUrl || ""))) {
      const link = document.createElement("a");
      link.className = "tr-fm-cta";
      link.href = ad.sourceUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer sponsored";
      link.textContent = ad.callToAction || t("ad.splash.learnMore", "Learn more");
      host.appendChild(link);
      global.FLOQRAdTracking?.bindClick?.(link, ad, slot);
    }
    global.FLOQRAdTracking?.impression?.(ad, slot);
  }

  async function googleAdFor(slot) {
    const g = global.FLOQRGamTest;
    if (!g || !user) return null;
    try {
      await Promise.race([g.refresh(), new Promise(resolve => setTimeout(resolve, 1500))]);
      return g.chooseSplashAd(null, slot) || null;
    } catch (_) {
      return null;
    }
  }

  function playSessionAd(ids, holder, onDone) {
    const ads = global.FLOQRTranslateInviteAd;
    const gate = $(ids.gate);
    if (!ads || !gate) { if (onDone) onDone(); return; }
    const ad = ads.pick(Date.now() + 1);
    const house = [$(ids.mark), $(ids.title), $(ids.body)];
    const media = $(ids.gam);
    $(ids.title).textContent = t(ad.titleKey, ad.title);
    $(ids.body).textContent = t(ad.bodyKey, ad.body);
    $(ids.mark).dataset.mark = ad.mark;
    house.forEach(el => show(el, true));
    media.innerHTML = "";
    show(media, false);
    show(gate, true);
    holder.gate?.stop();
    const gateRef = holder.gate = ads.createCountdown({
      seconds: ads.GATE_SECONDS, max: ads.GATE_SECONDS,
      onTick: n => { $(ids.count).textContent = t("translate.r.gateCount", "{n}", {n}); },
      onDone: () => { show(gate, false); if (onDone) onDone(); }
    });
    gateRef.start();
    const stale = () => holder.gate !== gateRef || gate.classList.contains("hidden");
    // FloqMedia first (ADR 0018). Campaigns may still be loading when a session starts: wait up to 3 s for them,
    // with Translate's house ad showing meanwhile, then fill in order (#320 Bugbot).
    floqMediaReady(3000).then(() => {
      if (stale()) return null;
      const fm = floqMediaAd("translate");
      if (!fm) return googleAdFor("translate");
      house.forEach(el => show(el, false));
      $(ids.title).textContent = fm.title || "";
      $(ids.body).textContent = fm.body || "";
      show($(ids.title), !!fm.title);
      show($(ids.body), !!fm.body);
      show(media, true);
      renderFloqMediaAd(media, fm, "translate");
      return null;
    }).then(g => {
      if (!g || stale()) return;
      house.forEach(el => show(el, false));
      show(media, true);
      global.FLOQRGamTest.render(media, g, {
        t,
        onDecline: () => { media.innerHTML = ""; show(media, false); house.forEach(el => show(el, true)); }
      });
    });
  }

  const ROOM_GATE = {gate: "trAdGate", mark: "trGateMark", title: "trGateAdTitle", body: "trGateAdBody", gam: "trGateGam", count: "trGateCount"};
  const SESS_GATE = {gate: "trSessGate", mark: "trSessGateMark", title: "trSessGateAdTitle", body: "trSessGateAdBody", gam: "trSessGateGam", count: "trSessGateCount"};

  // s3.5.011: a conversation you reopen (Resume, reload, notification) goes straight to the chat; the 20-second ad
  // belongs to the start of a conversation. Before this, Resume looked like nothing happened for 20 seconds.
  let reopening = false;

  function startAdGate() {
    if (room.gateDone) return;
    room.gateDone = true;
    if (reopening) { reopening = false; return; }
    playSessionAd(ROOM_GATE, room);
  }

  function stopAdGate() {
    room.gate?.stop();
    room.gate = null;
    show($("trAdGate"), false);
  }

  async function enterRoom(roomId, mode, code) {
    room.unsubRoom?.();
    room.unsubTurns?.();
    room.unsubRoom = null;
    room.unsubTurns = null;
    room.id = roomId;
    room.mode = mode;
    room.seen = new Set();
    room.turnEls = new Map();
    room.unsent = new Set();
    stopBgWatch();
    room.bg = {id: "", applied: "", cache: null, unsub: null, told: new Set()};
    applyBackground("");
    room.code = code || "";
    room.holdLobby = false;
    room.friends = [];
    room.invited = new Set();
    room.acted = false;
    room.gateDone = false;
    stopAdGate();
    room.data = null;
    closeSheet();
    $("trFriendSearch").value = "";
    await A().unlock();
    const db = firebase.firestore();
    const ref = db.collection("translateRooms").doc(roomId);
    const first = await ref.get();
    room.joinedAtMs = serverJoinedAt(first.data());
    if (room.joinedAtMs < 0) throw new Error("not_a_member");
    room.data = first.data();
    setPhase(startPhase(first.data()));
    showView("trRoom");
    // s3.5.042: "You hear", "Got a code?" and your open conversations sit on the Phone to phone page
    show($("trLobbyLanding"), mode === "p2p");
    if (mode === "p2p") {
      $("trHearLang").value = first.data()?.members?.[user.uid]?.hearLanguage || hearLang;
      loadResumable(user).catch(() => {});
    }
    const label = mode === "meeting" ? t("translate.modes.meeting", "Meeting room") : t("translate.modes.p2p", "Phone to phone");
    $("trRoomTitle").textContent = label;
    // s3.5.018: in the chat the header shows the mode icon instead of the words (the lobby keeps the words).
    $("trRoomTitle").className = mode === "meeting" ? "tr-mode-icon-meeting" : "tr-mode-icon-p2p";
    $("trRoomTitle").setAttribute("role", "img");
    $("trRoomTitle").setAttribute("aria-label", label);
    $("trRoomTitle").title = label;
    if (room.code) paintInvite(room.code);
    paintSlotAd();
    room.unsubRoom = ref.onSnapshot(snap => paintRoom(snap.data()), err => { diag("room.watch.fail", {code: diagCode(err)}); status(errorText(err), "error"); });
    // s3.5.014: what is already in the chat when you open it is shown, not read aloud. Only turns that arrive
    // after the first server snapshot are spoken.
    let historyLoaded = false;
    room.unsubTurns = ref.collection("turns").where("createdAtMs", ">=", room.joinedAtMs).orderBy("createdAtMs")
      .onSnapshot({includeMetadataChanges: true}, snap => { // metadata events tell us when the server snapshot has arrived
        const history = !historyLoaded;
        const firstServer = !historyLoaded && !snap.metadata.fromCache;
        if (!snap.metadata.fromCache) historyLoaded = true;
        snap.docChanges().forEach(ch => {
          if (ch.type === "added" && !room.seen.has(ch.doc.id)) {
            room.seen.add(ch.doc.id);
            onTurn(ch.doc.data(), !history, ch.doc.id);
          } else if (ch.type === "modified") {
            onTurnChanged(ch.doc.id, ch.doc.data()); // s3.5.031: someone edited their message
          } else if (ch.type === "removed") {
            onTurnRemoved(ch.doc.id); // s3.5.031: someone unsent a message: it vanishes completely
          }
        });
        if (firstServer) setTimeout(() => { const l = $("trRoomLog"); if (l) l.scrollTop = l.scrollHeight; }, 50); // open on the newest message
      }, err => { diag("turns.watch.fail", {code: diagCode(err)}); status(errorText(err), "error"); });
    try { history.replaceState(null, "", "./translate.html?room=" + encodeURIComponent(roomId)); } catch (_) {}
    loadFriends();
  }

  async function loadFriends() {
    try {
      const out = await call("listTranslateFriends", {roomId: room.id});
      room.friends = (out.friends || []).filter(f => !f.inRoom);
    } catch (_) {
      room.friends = [];
    }
    renderFriends();
  }

  /** Patron search: nothing is listed until you type; at most six matches. */
  function renderFriends() {
    const query = $("trFriendSearch").value;
    const hits = S().filterFriends(room.friends, query);
    $("trFriends").innerHTML = hits.map(f => {
      const done = room.invited.has(f.uid);
      return `<li class="tr-member"><strong>${esc(f.name)}</strong><button type="button" class="buttonlike" data-invite="${esc(f.uid)}"${done ? " disabled" : ""}>${esc(done ? t("translate.friends.sent", "Invited") : t("translate.friends.invite", "Invite"))}</button></li>`;
    }).join("");
    const hint = $("trFriendHint");
    if (!query.trim()) hint.textContent = t("translate.friends.hint", "Type a name to find a friend.");
    else hint.textContent = hits.length ? "" : t("translate.friends.none", "No Mingl friend matches that.");
  }

  async function inviteFriend(btn) {
    btn.disabled = true;
    try {
      await call("inviteTranslateFriend", {roomId: room.id, targetUid: btn.dataset.invite});
      room.invited.add(btn.dataset.invite);
      btn.textContent = t("translate.friends.sent", "Invited");
      markActed();
      status(Number(room.data?.scheduledStartMs || 0) > Date.now()
        ? t("translate.friends.sentLater", "Invited. They'll see it on their search screen.")
        : t("translate.friends.sentNow", "Invited. When they join you'll move to the chat."));
    } catch (err) {
      btn.disabled = false;
      const again = resumePairSession(err);
      if (again) { await again; return; }
      status(String(err?.message || "").includes("not_mingl_friends") ? t("translate.friends.notFriends", "You can only invite mutual Mingl friends.") : errorText(err), "error");
    }
  }

  function joinUrl(code) {
    return new URL("./translate.html?join=" + encodeURIComponent(code), location.href).href;
  }

  function paintInvite(code) {
    $("trRoomCode").textContent = code;
    const qr = $("trRoomQr");
    qr.innerHTML = "";
    if (global.QRCode) {
      try {
        new global.QRCode(qr, {text: joinUrl(code), width: 148, height: 148, colorDark: "#000000", colorLight: "#ffffff"});
      } catch (_) {}
    }
    // s3.5.009: the QR picture is also a link (a desktop browser can't scan it).
    qr.setAttribute("role", "link");
    qr.tabIndex = 0;
    qr.style.cursor = "pointer";
    qr.setAttribute("aria-label", t("translate.r.shareQr", "Share join link"));
    const openJoinLink = () => { global.open(joinUrl(code), "_blank", WINDOW_FLAGS); };
    qr.onclick = openJoinLink;
    qr.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openJoinLink(); } };
    $("trRoomShare").onclick = async () => {
      const url = joinUrl(code);
      const text = t("translate.room.shareText", "Join me in FLOQR Translate. Code {code}", {code});
      try {
        if (navigator.share) await navigator.share({title: "FLOQR Translate", text, url});
        else await navigator.clipboard.writeText(url);
        status(t("translate.room.shared", "Link ready to send."));
        markActed();
      } catch (_) {}
    };
    $("trRoomCopy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(code);
        status(t("translate.room.copied", "Code copied."));
        markActed();
      } catch (_) {}
    };
  }

  /** Board T2: the language you hear is a menu in the room. Repainted from the room data unless you're using it. */
  function paintHearPick(code) {
    const sel = $("trRoomHear");
    if (!sel || document.activeElement === sel || room.hearSaving) return;
    if (!sel.options.length) fillLanguageSelect(sel, code);
    if (sel.value !== code) sel.value = code;
  }

  /** Save a new "you hear" language: on the member row (new turns are translated into it) and in this browser. */
  async function changeRoomHear(code) {
    if (!room.id || !LANGS.some(l => l[0] === code)) return;
    const before = room.data?.members?.[user.uid]?.hearLanguage || hearLang;
    if (code === before) return;
    room.hearSaving = true;
    setHear(code);
    try {
      await call("updateTranslateMember", {roomId: room.id, hearLanguage: code});
      $("trRoomState").textContent = t("translate.room.hearChanged", "New messages will be in {lang}.", {lang: langName(code)});
    } catch (err) {
      setHear(before);
      $("trRoomHear").value = before;
      $("trHearLang").value = before;
      status(errorText(err), "error");
    } finally {
      room.hearSaving = false;
    }
  }

  function paintRoom(data) {
    if (!data) return;
    room.data = data;
    syncBackground(data); // s3.5.033
    const me = data.members?.[user.uid] || {};
    const isHost = data.hostUid === user.uid;
    paintHearPick(me.hearLanguage || hearLang);
    const uids = data.memberUids || [];
    const chips = uids.map(uid => {
      const m = data.members?.[uid] || {};
      const cls = ["tr-member"];
      if (uid === data.floorUid) cls.push("tr-floor");
      if (m.handRaised) cls.push("tr-hand");
      if (m.muted) cls.push("tr-muted");
      const tag = uid === user.uid ? ` (${esc(t("translate.room.you", "you"))})` : "";
      return `<li class="${cls.join(" ")}"><strong>${esc(m.name)}${tag}</strong><span>${esc((m.hearLanguage || "").toUpperCase())}${uid === data.hostUid ? " · " + esc(t("translate.room.hostTag", "host")) : ""}</span></li>`;
    }).join("") + (data.mode === "meeting" ? `<li class="tr-member tr-count">${uids.length}/${data.cap}</li>` : "");
    $("trMembers").innerHTML = chips;
    $("trLobbyMembers").innerHTML = chips;
    paintLobby(data, isHost, uids);
    // The first friend to join moves everyone from the room status to the chat.
    if (room.phase === "lobby" && !room.holdLobby && uids.length >= 2 && data.status === "open") setPhase("chat");
    show($("trInviteMoreBtn"), data.status === "open" && uids.length < Number(data.cap || 0));

    const meeting = data.mode === "meeting";
    show($("trHandBtn"), meeting && !isHost && Number(data.oneSpeaker) === 1);
    $("trHandBtn").textContent = me.handRaised ? t("translate.room.lowerHand", "Lower hand") : t("translate.room.raiseHand", "Raise hand");
    show($("trHostBtn"), meeting && isHost);
    if (isHost) {
      $("trOneSpeaker").checked = Number(data.oneSpeaker) === 1;
      const hands = uids.filter(uid => data.members?.[uid]?.handRaised).sort((a, b) => (data.members[a].handAtMs || 0) - (data.members[b].handAtMs || 0));
      $("trHands").innerHTML = hands.length
        ? hands.map(uid => `<li class="tr-member"><strong>${esc(data.members[uid].name)}</strong><button type="button" class="buttonlike" data-floor="${esc(uid)}">${esc(t("translate.host.giveFloor", "Give floor"))}</button></li>`).join("")
        : `<li class="tr-empty">${esc(t("translate.host.noHands", "No hands raised."))}</li>`;
    }
    const floorName = data.floorUid ? data.members?.[data.floorUid]?.name : "";
    if (meeting) $("trRoomState").textContent = floorName ? t("translate.room.floor", "{name} has the floor.", {name: floorName}) : "";
    if (data.status !== "open") {
      stopRoomMic();
      status(t("translate.err.ended", "That room has ended."), "warn");
      $("trMicBtn").disabled = true;
    }
  }

  /** The room status: who is here, whether it is scheduled, and what the one status button does next. */
  function paintLobby(data, isHost, uids) {
    const start = Number(data.scheduledStartMs || 0);
    const scheduled = start > Date.now();
    const when = scheduled ? S().whenLabel(start, global.navigator?.language) : "";
    // Owner markup (13 Dec) and canvas (14 Dec): no long "Waiting for your friend…" sentence and no lone
    // "(you) · host" chip while the host waits alone; they come back once someone joins or a time is set.
    const alone = uids.length < 2;
    $("trLobbyLine").textContent = scheduled
      ? t("translate.lobby.scheduledLine", "Set for {when}. Friends you invite see it on their search screen.", {when})
      : (alone ? "" : t("translate.lobby.hereLine", "Everyone who joined is listed here."));
    show($("trLobbyLine"), scheduled || !alone);
    show($("trLobbyMembers"), !alone);
    paintStatusBtn();
  }

  // ---- One bottom sheet for QR, invites, scheduling and chat settings (s3.4.060) ----
  function sheetTitle(name) {
    switch (name) {
      case "qr": return t("translate.r.qrTitle", "QR code and join code");
      case "sms": return t("translate.r.smsTitle", "SMS (US and Canada)");
      case "wa": return t("translate.r.waTitle", "WhatsApp (rest of the world)");
      case "mail": return t("translate.r.mail", "Email");
      case "mingl": return t("translate.r.minglTitle", "Invite a Mingl friend");
      case "when": return t("translate.r.whenTitle", "When do you want to talk?");
      case "sched": return t("translate.r.scheduleSession", "Schedule Chat Session");
      case "settings": return t("translate.r.settingsBtn", "Chat settings");
      default: return t("translate.r.inviteBtn", "Invite a friend");
    }
  }

  function openSheet(name) {
    document.querySelectorAll("#trRoomSheet [data-rs]").forEach(el => show(el, el.dataset.rs === name));
    $("trRsTitle").textContent = sheetTitle(name);
    $("trRoomSheet").dataset.sheet = name;
    show($("trRoomSheet"), true);
    if (name === "mingl") loadFriends();
    if (name === "sched") prepareSchedule();
    const first = document.querySelector(`#trRoomSheet [data-rs="${name}"] input:not([type=radio]):not([type=checkbox])`);
    if (first) setTimeout(() => first.focus({preventScroll: true}), 50);
  }

  function closeSheet() {
    const sheet = $("trRoomSheet");
    if (sheet) show(sheet, false);
  }

  /** Any share, copy or invite counts: the status button then asks the host to connect or schedule. */
  function markActed() {
    room.acted = true;
    paintStatusBtn();
  }

  /** The one multi-role button: Getting ready (nothing to press) -> Click to Schedule (flashes) -> Connect Now / Schedule. */
  function paintStatusBtn() {
    const btn = $("trStatusBtn");
    if (!btn) return;
    const isHost = room.data?.hostUid === user?.uid;
    btn.classList.remove("tr-flash");
    btn.disabled = false;
    btn.dataset.mode = "ready";
    if (room.holdLobby) {
      btn.dataset.mode = "back";
      btn.textContent = t("translate.lobby.back", "Back to the chat");
    } else if (isHost && room.acted) {
      btn.dataset.mode = "schedule";
      btn.textContent = t("translate.r.schedule", "Click to Schedule");
      btn.classList.add("tr-flash");
    } else {
      btn.disabled = true;
      // s3.5.009: the host sees what to do (the Invite a friend button above); the guest just waits.
      btn.textContent = isHost ? t("translate.r.inviteFirst", "Invite your friend to begin") : t("translate.r.getting", "Getting ready");
    }
  }

  function prepareSchedule() {
    const input = $("trWhenAt");
    const now = Date.now();
    input.min = S().localInputValue(now + 6 * 60 * 1000);
    input.max = S().localInputValue(now + 7 * 24 * 60 * 60 * 1000);
    const start = Number(room.data?.scheduledStartMs || 0);
    input.value = S().localInputValue(start > now ? start : Math.ceil((now + 60 * 60 * 1000) / 900000) * 900000);
    show($("trSchedErr"), false);
  }

  async function scheduleRoom() {
    const ms = S().parseLocalInput($("trWhenAt").value);
    if (!Number.isFinite(ms) || ms < Date.now() + 5 * 60 * 1000) {
      $("trSchedErr").textContent = t("translate.r.badWhen", "Pick a time at least 6 minutes from now.");
      show($("trSchedErr"), true);
      return;
    }
    try {
      await call("scheduleTranslateRoom", {roomId: room.id, startMs: ms});
      closeSheet();
      status(t("translate.r.scheduled", "Scheduled. You and your friend will see it on your search screen."));
    } catch (err) {
      $("trSchedErr").textContent = errorText(err);
      show($("trSchedErr"), true);
    }
  }

  function inviteText() {
    return t("translate.room.shareText", "Join me in FLOQR Translate. Code {code}", {code: room.code});
  }

  /** SMS (US/Canada), WhatsApp (any country, +code) and email open the patron's own app. FLOQR keeps no number or address. */
  function sendInvite(kind) {
    const text = inviteText();
    const url = joinUrl(room.code);
    let href = "";
    const fail = (id, text) => { $(id).textContent = text; show($(id), true); };
    if (kind === "sms") {
      const num = S().usCaNumber($("trSmsNum").value);
      if (!num) return fail("trSmsErr", t("translate.r.badSms", "Enter a US or Canadian number: area code, then 7 digits."));
      href = S().smsHrefTo(num, text, url);
    } else if (kind === "wa") {
      const num = S().worldNumber($("trWaNum").value);
      if (!num) return fail("trWaErr", t("translate.r.badWa", "Start with + and the country code, then the number."));
      href = S().whatsAppHrefTo(num, text, url);
    } else {
      const addr = $("trMailAddr").value.trim();
      if (!S().isEmail(addr)) return fail("trMailErr", t("translate.r.badMail", "Enter a valid email address."));
      href = S().mailHref(addr, "FLOQR Translate", text, url);
    }
    ["trSmsErr", "trWaErr", "trMailErr"].forEach(id => show($(id), false));
    markActed();
    closeSheet();
    if (kind === "wa") global.open(href, "_blank", WINDOW_FLAGS);
    else location.href = href;
  }

  // ---- Chat settings: how the translation comes back, and whether your own words show ----
  const WINDOW_FLAGS = ["noopener", "noreferrer"].join(",");
  const OUT_KEY = "floqr.translate.out";
  const MINE_KEY = "floqr.translate.showMine";

  function loadChatSettings() {
    let out = "both", mine = true;
    try {
      const o = localStorage.getItem(OUT_KEY);
      if (["text", "voice", "both"].includes(o)) out = o;
      mine = localStorage.getItem(MINE_KEY) !== "0";
    } catch (_) {}
    room.out = out;
    room.showMine = mine;
    document.querySelectorAll("input[name=trOut]").forEach(r => { r.checked = r.value === out; });
    $("trShowMine").checked = mine;
    $("trRoomLog").classList.toggle("tr-hide-mine", !mine);
    $("trRoomLog").classList.toggle("tr-voice-only", out === "voice");
  }

  function saveChatSettings() {
    const picked = document.querySelector("input[name=trOut]:checked")?.value || "both";
    room.out = picked;
    room.showMine = $("trShowMine").checked;
    try {
      localStorage.setItem(OUT_KEY, picked);
      localStorage.setItem(MINE_KEY, room.showMine ? "1" : "0");
    } catch (_) {}
    $("trRoomLog").classList.toggle("tr-hide-mine", !room.showMine);
    $("trRoomLog").classList.toggle("tr-voice-only", picked === "voice");
    if (picked === "text") { room.queue.length = 0; A().stopSpeaking(); }
  }

  /** The lobby ad: a FloqMedia campaign first (ADR 0018), else the same house ads as the invite landing. Google ads for patrons wait on a consent platform (ADR 0006). */
  function paintSlotAd() {
    const ads = global.FLOQRTranslateInviteAd;
    if (!ads || !$("trSlotTitle")) return;
    const slotMedia = $("trSlotMedia");
    const fm = floqMediaAd("translate-lobby");
    if (fm && slotMedia) {
      $("trSlotTitle").textContent = fm.title || "";
      $("trSlotBody").textContent = fm.body || "";
      show($("trSlotMark"), false);
      show(slotMedia, true);
      renderFloqMediaAd(slotMedia, fm, "translate-lobby");
      return;
    }
    if (slotMedia) { slotMedia.innerHTML = ""; show(slotMedia, false); }
    show($("trSlotMark"), true);
    const ad = ads.pick(Date.now());
    $("trSlotTitle").textContent = t(ad.titleKey, ad.title);
    $("trSlotBody").textContent = t(ad.bodyKey, ad.body);
    $("trSlotMark").dataset.mark = ad.mark;
  }

  /** The words a patron sees in a human message: their own words, or the translation into the language they hear. */
  function turnText(turn, mine) {
    const myLang = room.data?.members?.[user.uid]?.hearLanguage || hearLang;
    return {myLang, text: mine ? turn.transcript : (turn.translations?.[myLang] || turn.transcript)};
  }

  /** s3.6.034: someone else's message that has no version in the language I hear. It used to show their original words
   *  with nothing to say the translation had failed. */
  function untranslatedFor(turn, mine) {
    if (mine || turn.isBot === true) return false;
    const myLang = room.data?.members?.[user.uid]?.hearLanguage || hearLang;
    return !turn.translations?.[myLang] && !!turn.sourceLanguage && turn.sourceLanguage !== myLang;
  }

  function turnBodyHtml(turn, mine) {
    const {text} = turnText(turn, mine);
    return `<span class="tr-who">${esc(mine ? t("translate.room.you", "you") : turn.speakerName)}</span>`
      + `<span class="tr-said">${esc(text)}</span>`
      + (untranslatedFor(turn, mine) ? `<span class="tr-failed" role="status">${esc(t("translate.untranslated", "Couldn't translate this one. Ask them to send it again."))}</span>` : "")
      + (mine || text === turn.transcript ? "" : `<span class="tr-heard">${esc(turn.transcript)}</span>`)
      + (turn.editedAtMs ? `<span class="tr-edited">${esc(t("translate.room.edited", "(edited)"))}</span>` : "");
  }

  function onTurn(turn, speak = true, id = "") {
    // s3.5.025: BOT DEE's answers are turns everyone in the room sees, in the language each person hears.
    if (turn.isBot === true) { onBotTurn(turn, speak, id); return; }
    const mine = turn.speakerUid === user.uid;
    const {myLang, text} = turnText(turn, mine);
    const li = document.createElement("li");
    li.className = "tr-bubble " + (mine ? "tr-mine" : "tr-theirs");
    if (id) li.dataset.turnId = id;
    li.innerHTML = turnBodyHtml(turn, mine);
    $("trRoomLog").appendChild(li);
    if (id) room.turnEls.set(id, {li, turn});
    if (mine && id) addMoreButton(li, id);
    li.scrollIntoView({block: "end", behavior: "smooth"});
    const failed = untranslatedFor(turn, mine);
    if (failed) {
      diag("turn.untranslated", {hear: myLang, source: turn.sourceLanguage, speak});
      return; // never read the original words aloud as if they were the translation
    }
    if (speak && !mine && room.out !== "text") {
      room.queue.push({text, lang: myLang});
      drainSpeech();
    }
  }

  function onBotTurn(turn, speak, id = "") {
    const myLang = room.data?.members?.[user.uid]?.hearLanguage || hearLang;
    const text = turn.translations?.[myLang] || turn.transcript;
    const li = document.createElement("li");
    li.className = "tr-bubble tr-bot";
    if (id) { li.dataset.turnId = id; room.turnEls.set(id, {li, turn}); }
    li.innerHTML = `<span class="tr-who">${esc(t("translate.idea.says", "BOT DEE (AI) says:"))}</span><span class="tr-said">${esc(text)}</span>`;
    if (turn.searchFull?.text) addFullSearchLink(li, turn.searchFull);
    $("trRoomLog").appendChild(li);
    li.scrollIntoView({block: "end", behavior: "smooth"});
    if (speak && room.out !== "text") {
      // s3.5.032: a list of results is read as its one-line intro only; the list stays on the screen.
      room.queue.push({text: String(text).split("\n")[0], lang: myLang});
      drainSpeech();
    }
  }

  // ---------------------------------------------------------------- s3.5.032 · the full search return (ADR 0021)
  // A BOT DEE answer built from a web search carries a link to everything the search found. Tapping it first says it opens
  // another window; "Open" then shows a bare window (no page chrome of ours) holding the full return, with an X at the top
  // right to close it. Everything shown is plain text; only https source links are clickable.

  function addFullSearchLink(li, full) {
    const wrap = document.createElement("div");
    wrap.className = "tr-fullsearch";
    const show = () => {
      wrap.innerHTML = `<button type="button" class="tr-link">${esc(t("translate.bot.fullSearch", "See the full search results"))}</button>`;
      wrap.querySelector("button").addEventListener("click", ask);
    };
    const ask = () => {
      wrap.innerHTML = `<span class="tr-fullsearch-note">${esc(t("translate.bot.opensWindow", "This opens a new window."))}</span>`
        + `<button type="button" class="tr-link tr-fullsearch-open">${esc(t("translate.bot.open", "Open"))}</button>`
        + `<button type="button" class="tr-link">${esc(t("translate.room.cancel", "Cancel"))}</button>`;
      const [openBtn, cancelBtn] = wrap.querySelectorAll("button");
      openBtn.addEventListener("click", () => { openFullSearchWindow(full); show(); }); // opened inside the tap, so it is not blocked
      cancelBtn.addEventListener("click", show);
    };
    // s3.5.037: the link appears only when the SEARCH RETURN is long: more than 10 listings, or more than 10 lines as measured on
    // this screen (its text laid out at the bubble's width). Anything shorter is answered in the bubble with no link.
    const fullText = String(full?.text || "");
    const listings = (fullText.match(/^\s*\d{1,2}[.)]\s/gm) || []).length;
    const linesOnScreen = () => {
      const said = li.querySelector(".tr-said") || li;
      const px = parseFloat(getComputedStyle(said).fontSize) || 15;
      const perLine = Math.max(8, Math.floor((said.getBoundingClientRect().width || 280) / (px * 0.5)));
      // Wide glyphs (Chinese, Japanese, Korean, full-width forms) take a full em, so they count double.
      const wide = /[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]/g;
      const width = (line) => line.length + (line.match(wide) || []).length;
      return fullText.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(width(line) / perLine)), 0);
    };
    li.appendChild(wrap);
    if (listings > 10) { show(); return; }
    requestAnimationFrame(() => { if (linesOnScreen() > 10) show(); else wrap.remove(); });
  }

  function openFullSearchWindow(full) {
    const w = global.open("", "_blank", "popup=yes,width=480,height=720,toolbar=no,location=no,menubar=no,status=no,scrollbars=yes,resizable=yes");
    if (!w) { $("trRoomState").textContent = t("translate.bot.popupBlocked", "Your browser blocked the new window. Allow pop-ups for this site and try again."); return; }
    try { w.opener = null; } catch (_) {}
    const d = w.document;
    d.title = t("translate.bot.fullTitle", "Full search results");
    const style = d.createElement("style");
    style.textContent = "html,body{margin:0;background:#0b1020;color:#f2f4ff;font:16px/1.55 system-ui,-apple-system,sans-serif}"
      + ".x{position:fixed;top:10px;right:10px;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.14);color:#fff;font-size:24px;line-height:1;cursor:pointer}"
      + "main{padding:62px 18px 30px;max-width:720px;margin:0 auto}h1{font-size:18px;margin:0 0 14px}"
      + "p{white-space:pre-wrap;margin:0 0 18px;overflow-wrap:anywhere}h2{font-size:14px;margin:0 0 8px;opacity:.8}"
      + "ul{padding-left:20px;margin:0}li{margin:0 0 8px;overflow-wrap:anywhere}a{color:#8fd3ff}";
    d.head.appendChild(style);
    const x = d.createElement("button");
    x.type = "button"; x.className = "x"; x.textContent = "\u00D7";
    x.setAttribute("aria-label", t("translate.bot.closeWindow", "Close"));
    x.addEventListener("click", () => w.close());
    const main = d.createElement("main");
    const h1 = d.createElement("h1"); h1.textContent = t("translate.bot.fullTitle", "Full search results");
    const p = d.createElement("p"); p.textContent = String(full.text || "");
    main.append(h1, p);
    const sources = (full.sources || []).filter(s => /^https:\/\//.test(String(s?.uri || "")));
    if (sources.length) {
      const h2 = d.createElement("h2"); h2.textContent = t("translate.bot.sources", "Sources");
      const ul = d.createElement("ul");
      sources.forEach(s => {
        const li = d.createElement("li"); const a = d.createElement("a");
        a.href = s.uri; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = String(s.title || s.uri);
        li.appendChild(a); ul.appendChild(li);
      });
      main.append(h2, ul);
    }
    d.body.append(x, main);
  }

  // ---------------------------------------------------------------- s3.5.033 · shared chat background (ADR 0022)
  // Anyone can offer a background: a photo from the camera or this device (shrunk here to a small JPEG), or one of their
  // own public FLOQR pictures. Each other person sees "wants to share a chat background" and chooses Accept or Reject for
  // themselves; the offer paints only behind the messages (#trRoomLog), never the header or the message bar.

  const BG_MAX_SIDE = 1024;
  const BG_MAX_BYTES = 240 * 1024;
  const bgKey = () => "floqrTrBg:" + room.id;
  function bgDecision(id) { try { const v = JSON.parse(localStorage.getItem(bgKey()) || "null"); return v && v.id === id ? v.mode : ""; } catch (_) { return ""; } }
  function bgRemember(id, mode) { try { localStorage.setItem(bgKey(), JSON.stringify({id, mode})); } catch (_) {} }

  function applyBackground(src) {
    const log = $("trRoomLog");
    if (!log) return;
    log.classList.toggle("tr-has-bg", !!src);
    log.style.backgroundImage = src ? `linear-gradient(rgba(7,12,32,.55),rgba(7,12,32,.7)), url("${String(src).replace(/"/g, "%22")}")` : "";
    room.bg.applied = src ? room.bg.id : "";
  }

  async function loadBackgroundDoc(id) {
    if (room.bg.cache?.id === id) return room.bg.cache;
    const snap = await firebase.firestore().collection("translateRooms").doc(room.id).collection("translateBackgrounds").doc(id).get();
    const d = snap.exists ? snap.data() : null;
    if (!d) return null;
    const src = d.image ? "data:image/jpeg;base64," + d.image : (/^https:\/\//.test(String(d.url || "")) ? d.url : "");
    room.bg.cache = {id, src, byUid: d.byUid};
    return room.bg.cache;
  }

  /** Called with every room snapshot: shows the offer to the people who have not answered, applies it for those who said yes. */
  async function syncBackground(data) {
    const bg = data?.background || null;
    const ask = $("trBgAsk");
    if (!bg) { room.bg.id = ""; applyBackground(""); show(ask, false); stopBgWatch(); return; }
    if (room.bg.id === bg.id) return;
    stopBgWatch(); // a replaced offer must not keep reporting answers for the old one
    room.bg.id = bg.id;
    show(ask, false);
    const mine = bg.byUid === user.uid;
    const decision = mine ? "accepted" : bgDecision(bg.id);
    try {
      const doc = await loadBackgroundDoc(bg.id);
      if (!doc) { room.bg.id = ""; return; } // not readable yet: try again on the next update
      if (room.bg.id !== bg.id) return;
      if (decision === "accepted") applyBackground(doc.src);
      else applyBackground("");
      if (mine) watchBgAnswers(bg.id);
      else if (!decision) {
        $("trBgAskThumb").src = doc.src;
        $("trBgAskText").textContent = t("translate.bg.ask", "{name} wants to share a chat background.", {name: bg.byName || ""});
        show(ask, true);
      }
    } catch (_) { room.bg.id = ""; /* the offer is optional: the chat works without it */ }
  }

  async function answerBackground(accept) {
    const id = room.bg.id;
    if (!id) return;
    show($("trBgAsk"), false);
    bgRemember(id, accept ? "accepted" : "declined");
    if (accept && room.bg.cache?.id === id) applyBackground(room.bg.cache.src);
    try { await call("respondTranslateBackground", {roomId: room.id, backgroundId: id, accept}); } catch (_) { /* the choice already applies here */ }
  }

  /** The person who offered it sees who accepted or declined (one line in the chat status). */
  function stopBgWatch() { try { room.bg.unsub?.(); } catch (_) {} room.bg.unsub = null; room.bg.told = new Set(); }
  function watchBgAnswers(id) {
    stopBgWatch();
    room.bg.unsub = firebase.firestore().collection("translateRooms").doc(room.id).collection("translateBackgrounds").doc(id)
      .onSnapshot(snap => {
        const responses = snap.data()?.responses || {};
        Object.keys(responses).forEach(uid => {
          if (room.bg.told.has(uid)) return;
          room.bg.told.add(uid);
          const r = responses[uid] || {};
          $("trRoomState").textContent = r.answer === "accepted"
            ? t("translate.bg.theyAccepted", "{name} accepted your background.", {name: r.name || ""})
            : t("translate.bg.theyDeclined", "{name} declined your background.", {name: r.name || ""});
        });
      }, () => {});
  }

  /** Shrinks a picked or photographed image to a small JPEG (longest side 1024 px, about 240 KB at most) and returns base64. */
  async function shrinkImage(file) {
    if (!file || !/^image\//.test(file.type || "")) throw new Error("bad_image");
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("bad_image")); i.src = url; });
      const scale = Math.min(1, BG_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.78;
      for (let tries = 0; tries < 6; tries++, quality -= 0.1) {
        const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", Math.max(0.3, quality)));
        if (blob && blob.size <= BG_MAX_BYTES) {
          return await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(",")[1] || ""); r.onerror = () => reject(new Error("bad_image")); r.readAsDataURL(blob); });
        }
      }
      throw new Error("bad_image");
    } finally { URL.revokeObjectURL(url); }
  }

  async function offerBackground(payload) {
    const state = $("trBgState");
    state.textContent = t("translate.bg.sending", "Sending…");
    try {
      const out = await call("proposeTranslateBackground", {roomId: room.id, ...payload});
      state.textContent = out.removed ? "" : t("translate.bg.sent", "Sent. The others choose whether to accept it.");
      show($("trBgLibrary"), false);
    } catch (err) {
      state.textContent = errorText(err);
    }
  }

  async function pickBackgroundFile(input) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try { await offerBackground({source: "upload", image: await shrinkImage(file)}); }
    catch (err) { $("trBgState").textContent = t("translate.err.bgImage", "That picture could not be used. Try another one."); }
  }

  async function showBackgroundLibrary() {
    const box = $("trBgLibrary");
    if (!box.classList.contains("hidden")) { show(box, false); return; }
    $("trBgState").textContent = "";
    try {
      const snap = await firebase.firestore().collection("users").doc(user.uid).get();
      const d = snap.data() || {};
      const urls = [];
      const add = u => { const v = String(u || ""); if (/^https:\/\//.test(v) && !urls.includes(v)) urls.push(v); };
      add(d.photoURL);
      (Array.isArray(d.profileMediaSlots) ? d.profileMediaSlots : []).forEach(slot => { if (slot && slot.type !== "video") add(slot.url); });
      box.innerHTML = "";
      if (!urls.length) { $("trBgState").textContent = t("translate.bg.noLibrary", "You have no public pictures yet. Add some on your FLOQR public page."); return; }
      urls.slice(0, 12).forEach(u => {
        const b = document.createElement("button"); b.type = "button";
        const img = document.createElement("img"); img.src = u; img.alt = ""; img.loading = "lazy";
        b.appendChild(img);
        b.addEventListener("click", () => offerBackground({source: "public", url: u}));
        box.appendChild(b);
      });
      show(box, true);
    } catch (err) { $("trBgState").textContent = errorText(err); }
  }

  /** One "Remove" for everyone: if you offered the current background it goes for all; otherwise it only hides it here. */
  async function removeBackground() {
    const bg = room.data?.background;
    if (!bg) { $("trBgState").textContent = ""; return; }
    if (bg.byUid === user.uid) { await offerBackground({source: "remove"}); return; }
    bgRemember(bg.id, "declined");
    applyBackground("");
    $("trBgState").textContent = "";
  }

  function bindBackground() {
    $("trBgCamera")?.addEventListener("click", () => $("trBgCameraInput").click());
    $("trBgDevice")?.addEventListener("click", () => $("trBgDeviceInput").click());
    $("trBgCameraInput")?.addEventListener("change", e => pickBackgroundFile(e.target));
    $("trBgDeviceInput")?.addEventListener("change", e => pickBackgroundFile(e.target));
    $("trBgLibraryBtn")?.addEventListener("click", showBackgroundLibrary);
    $("trBgRemove")?.addEventListener("click", removeBackground);
    $("trBgAccept")?.addEventListener("click", () => answerBackground(true));
    $("trBgReject")?.addEventListener("click", () => answerBackground(false));
  }

  // ---------------------------------------------------------------- s3.5.031 · edit / unsend your own message (ADR 0020)
  // A vertical "⋮" sits to the right of your own bubbles for 15 minutes. It opens one small menu: Edit (first 5 minutes)
  // and Unsend (15 minutes). Edit changes the words in place and marks "(edited)"; the new words are translated again for
  // everyone but are not read aloud again. Unsend deletes the message for everyone, with no placeholder.

  function addMoreButton(li, id) {
    const actions = S().turnActions(room.turnEls.get(id)?.turn, user.uid, Date.now());
    if (!actions.unsend || li.querySelector(".tr-more")) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tr-more";
    b.textContent = "\u22EE";
    b.setAttribute("aria-label", t("translate.room.msgOptions", "Message options"));
    b.setAttribute("aria-haspopup", "menu");
    b.addEventListener("click", e => { e.stopPropagation(); toggleMenu(li, id); });
    li.appendChild(b);
  }

  function closeMenus() { document.querySelectorAll(".tr-msg-menu").forEach(m => m.remove()); }

  function toggleMenu(li, id) {
    const open = li.querySelector(".tr-msg-menu");
    closeMenus();
    if (open) return;
    const entry = room.turnEls.get(id);
    const actions = S().turnActions(entry?.turn, user.uid, Date.now());
    if (!actions.unsend) { li.querySelector(".tr-more")?.remove(); return; } // the 15 minutes ran out while it was open
    const menu = document.createElement("div");
    menu.className = "tr-msg-menu";
    menu.setAttribute("role", "menu");
    menu.innerHTML = (actions.edit ? `<button type="button" role="menuitem" data-act="edit">${esc(t("translate.room.edit", "Edit"))}</button>` : "")
      + `<button type="button" role="menuitem" data-act="unsend">${esc(t("translate.room.unsend", "Unsend"))}</button>`;
    menu.addEventListener("click", e => {
      const act = e.target?.dataset?.act;
      if (!act) return;
      e.stopPropagation();
      closeMenus();
      if (act === "edit") startEdit(li, id);
      else unsendTurn(id);
    });
    li.appendChild(menu);
  }

  function startEdit(li, id) {
    const entry = room.turnEls.get(id);
    if (!entry || li.dataset.editing) return;
    li.dataset.editing = "1";
    const said = li.querySelector(".tr-said");
    const box = document.createElement("div");
    box.className = "tr-edit";
    box.innerHTML = `<textarea class="tr-edit-text" rows="2" maxlength="500" aria-label="${esc(t("translate.room.edit", "Edit"))}"></textarea>`
      + `<div class="tr-edit-row"><button type="button" class="tr-link" data-edit="cancel">${esc(t("translate.room.cancel", "Cancel"))}</button>`
      + `<button type="button" class="tr-link tr-edit-save" data-edit="save">${esc(t("translate.room.save", "Save"))}</button></div>`;
    said.replaceWith(box);
    const ta = box.querySelector("textarea");
    ta.value = entry.turn.transcript || "";
    ta.focus();
    const done = () => { delete li.dataset.editing; li.innerHTML = turnBodyHtml(entry.turn, true); addMoreButton(li, id); };
    box.querySelector("[data-edit=cancel]").addEventListener("click", done);
    box.querySelector("[data-edit=save]").addEventListener("click", async () => {
      const value = ta.value.trim();
      if (!value) { $("trRoomState").textContent = t("translate.err.badText", "Type a message first."); return; }
      if (value === entry.turn.transcript) { done(); return; }
      box.querySelectorAll("button,textarea").forEach(el => { el.disabled = true; });
      $("trRoomState").textContent = t("translate.translating", "Translating…");
      try {
        const out = await call("changeTranslateTurn", {roomId: room.id, turnId: id, action: "edit", text: value});
        $("trRoomState").textContent = out.empty ? t("translate.notHeard", "I didn't catch that.") : "";
        if (out.empty) box.querySelectorAll("button,textarea").forEach(el => { el.disabled = false; });
        else done(); // the live list then brings the new words (onTurnChanged)
      } catch (err) {
        $("trRoomState").textContent = errorText(err);
        box.querySelectorAll("button,textarea").forEach(el => { el.disabled = false; });
      }
    });
  }

  async function unsendTurn(id) {
    try {
      room.unsent.add(id); // a BOT DEE answer still queued for this message is dropped
      await call("changeTranslateTurn", {roomId: room.id, turnId: id, action: "unsend"});
      onTurnRemoved(id);
      $("trRoomState").textContent = "";
    } catch (err) {
      if (room.turnEls.has(id)) room.unsent.delete(id); // the unsend failed and the message stays: BOT DEE may still answer it
      $("trRoomState").textContent = errorText(err);
    }
  }

  function onTurnChanged(id, turn) {
    const entry = room.turnEls.get(id);
    if (!entry || turn.isBot === true) return;
    const same = entry.turn.transcript === turn.transcript && Number(entry.turn.editedAtMs || 0) === Number(turn.editedAtMs || 0);
    entry.turn = turn;
    if (same || entry.li.dataset.editing) return; // metadata-only change, or this phone is still typing its own edit
    const mine = turn.speakerUid === user.uid;
    entry.li.innerHTML = turnBodyHtml(turn, mine);
    if (mine) addMoreButton(entry.li, id);
  }

  function onTurnRemoved(id) {
    const entry = room.turnEls.get(id);
    if (!entry) return;
    entry.li.remove();
    room.turnEls.delete(id);
  }

  /** Drop the "⋮" from your own bubbles once their 15 minutes are over. */
  function expireMoreButtons() {
    room.turnEls.forEach((entry, id) => {
      if (!S().turnActions(entry.turn, user.uid, Date.now()).unsend) entry.li.querySelector(".tr-more")?.remove();
    });
  }
  setInterval(expireMoreButtons, 20000);
  document.addEventListener("click", closeMenus);

  async function drainSpeech() {
    if (room.speaking) return;
    room.speaking = true;
    try {
      while (room.queue.length) {
        const next = room.queue.shift();
        await A().speak(next.text, next.lang); // standard voice; the mic ignores speech while this plays (speak() always settles)
      }
    } finally {
      room.speaking = false; // s3.5.029: never left set, so a failed or hung voice cannot silence the mic
    }
  }

  async function startRoomMic() {
    if (room.micOn) return;
    // s3.5.029: turning the mic on starts clean: anything still queued to be read aloud is dropped.
    room.queue.length = 0;
    if (room.speaking) { A().stopSpeaking(); room.speaking = false; }
    room.mic = new (A().Mic)({
      onSpeechStart: () => {
        if (!room.speaking) $("trRoomState").textContent = t("translate.listening", "Listening…");
      },
      onUtterance: clip => sendRoomClip(clip)
    });
    try {
      await room.mic.start();
      room.micOn = true;
      $("trMicBtn").setAttribute("aria-pressed", "true");
      $("trMicBtn").classList.add("tr-mic-on");
      diag("mic.on", {});
    } catch (err) {
      diag("mic.fail", {code: diagCode(err)});
      status(errorText(err), "error");
    }
  }

  function stopRoomMic() {
    try { room.mic?.stop(); } catch (_) {}
    room.mic = null;
    room.micOn = false;
    $("trMicBtn").setAttribute("aria-pressed", "false");
    $("trMicBtn").classList.remove("tr-mic-on");
  }

  async function sendRoomClip(clip) {
    if (room.speaking) return; // don't translate our own loudspeaker
    $("trRoomState").textContent = t("translate.translating", "Translating…");
    try {
      const out = await call("translateRoomTurn", {roomId: room.id, audio: clip.audio, mimeType: clip.mimeType});
      $("trRoomState").textContent = out.empty ? t("translate.notHeard", "I didn't catch that.") : "";
    } catch (err) {
      diag("send.clip.fail", {code: diagCode(err)});
      $("trRoomState").textContent = errorText(err);
    }
  }

  /** s3.4.097: a typed message goes through the same translation as speech (and is kept the same 24 hours). */
  async function sendRoomText(text) {
    const value = String(text || "").trim();
    if (!value) { $("trRoomState").textContent = t("translate.err.badText", "Type a message first."); return false; }
    // s3.5.025: "@Bot Dee <question>" is sent like any message, then BOT DEE answers it for the whole room.
    const asksBot = S().mentionsBotDee(value);
    const question = asksBot ? S().botQuestion(value) : "";
    if (asksBot && !question) { $("trRoomState").textContent = t("translate.bot.needQuestion", "Type your question after @Bot Dee."); return false; }
    $("trRoomState").textContent = t("translate.translating", "Translating…");
    try {
      const out = await call("translateRoomTurn", {roomId: room.id, text: value});
      $("trRoomState").textContent = out.empty ? t("translate.notHeard", "I didn't catch that.") : "";
      if (asksBot && !out.empty) askBotDee(question, out.turnId || ""); // not awaited: the message box is free again at once
      return !out.empty;
    } catch (err) {
      diag("send.text.fail", {code: diagCode(err)});
      $("trRoomState").textContent = errorText(err);
      return false;
    }
  }

  /** BOT DEE speaks in the room (ADR 0019). With no question it gives one idea from your own public food choices and
   *  city (needs your switch in My Privacy); with a question (typed after "@Bot Dee") it answers anyone's question.
   *  Either way the answer is saved as a message that EVERYONE in the room sees, in the language each person hears, and
   *  it expires with the room. It arrives through the same live list as every other message. */
  // Asks go one after another: a second "@Bot Dee" while the first is thinking waits its turn instead of being dropped.
  let botChain = Promise.resolve();
  function askBotDee(question = "", forTurnId = "") {
    const roomId = room.id; // a queued ask belongs to the room it was typed in
    botChain = botChain.then(() => (room.id === roomId && !room.unsent.has(forTurnId) ? askBotDeeNow(question, roomId, forTurnId) : null)).catch(() => {});
    return botChain;
  }
  async function askBotDeeNow(question, roomId = room.id, forTurnId = "") {
    const btn = $("trIdeaBtn");
    if (btn) btn.disabled = true;
    $("trRoomState").textContent = t("translate.idea.thinking", "BOT DEE is thinking…");
    try {
      const out = await call("translateBotDeeIdea", question ? {roomId, question, ...(forTurnId ? {forTurnId} : {})} : {roomId});
      if (out.blocked) {
        $("trRoomState").textContent = t("translate.bot.blocked", "BOT DEE can't help with that one here.");
        return;
      }
      if (!out.allowed) {
        const why = {
          switch_off: t("translate.idea.off", "Turn on “Allow Bot Dee to join private chat” in My Privacy to get ideas from your public food choices and city."),
          nothing_public: t("translate.idea.nothing", "Make your food choices or city public in My Privacy first."),
          eu_ai_not_ready: t("translate.idea.region", "BOT DEE ideas aren't available in your region yet.")
        };
        $("trRoomState").textContent = why[out.reason] || why.switch_off;
        return;
      }
      $("trRoomState").textContent = out.empty ? t("translate.idea.empty", "BOT DEE has no idea right now. Try again.") : "";
    } catch (err) {
      $("trRoomState").textContent = errorText(err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // ------------------------------------------------------------------ Mode 4 · Face to face (s3.4.097)
  // One phone, two people. Each picks a language, then taps their own mic (or types). The mic that was tapped says who
  // is speaking, so no voice or photo is used and nothing is stored. The mic is only on while a seat's button is lit.

  const duo = {
    langs: ["en", "es"],
    names: ["", ""],
    seat: 0,          // 1 or 2 while that seat's mic is hot, else 0
    mic: null,
    busy: false,      // a translation is being fetched or played
    session: 0,       // bumped on End / page hide; late replies from an earlier session are dropped
    gate: null,
    live: false
  };
  const seatEl = n => document.querySelector(`#trDuoLive .tr-duo-seat[data-seat="${n}"]`);

  function duoOpen() {
    const first = LANGS.some(l => l[0] === hearLang) ? hearLang : "en";
    const second = first === "es" ? "en" : "es";
    fillLanguageSelect($("trDuoLang1"), first);
    fillLanguageSelect($("trDuoLang2"), second);
    show($("trDuoWarn"), false);
    show($("trDuoSetup"), true);
    show($("trDuoLive"), false);
    showView("trDuo");
  }

  function duoStart() {
    const a = $("trDuoLang1").value;
    const b = $("trDuoLang2").value;
    if (a === b) { show($("trDuoWarn"), true); return; }
    show($("trDuoWarn"), false);
    duo.langs = [a, b];
    duo.names = [t("translate.duo.one", "Speaker 1"), t("translate.duo.two", "Speaker 2")];
    duo.session += 1;
    const session = duo.session;
    show($("trDuoSetup"), false);
    playSessionAd(SESS_GATE, duo, () => { if (session === duo.session) duoGo(); });
  }

  function duoGo() {
    duo.live = true;
    [1, 2].forEach(n => {
      const el = seatEl(n);
      el.querySelector("[data-seat-label]").textContent = duo.names[n - 1];
      el.querySelector("[data-seat-lang]").textContent = langName(duo.langs[n - 1]);
    });
    $("trDuoLog").innerHTML = "";
    duoState("");
    show($("trDuoLive"), true);
  }

  function duoState(msg) {
    $("trDuoState").textContent = msg || "";
    document.querySelectorAll("#trDuoLive .tr-duo-seat.tr-err").forEach(el => el.classList.remove("tr-err"));
  }

  /** s3.6.021: an error is marked on the panel of the speaker whose turn failed (an outline, no extra space), and the
   *  message stays in the same status line. The next tap or turn clears it. Typed text is only cleared after a success. */
  function duoError(n, err) {
    duoState(errorText(err));
    seatEl(n)?.classList.add("tr-err");
  }

  function duoPaintSeats() {
    [1, 2].forEach(n => {
      const el = seatEl(n);
      const hot = duo.seat === n;
      el.classList.toggle("tr-hot", hot);
      const btn = el.querySelector(".tr-duo-mic");
      btn.setAttribute("aria-pressed", hot ? "true" : "false");
      btn.disabled = duo.busy;
      el.querySelector("[data-duo-mic-text]").textContent = hot ? t("translate.micHot", "Mic is live") : t("translate.duo.micTap", "Tap to talk");
      if (!hot) el.querySelector(".tr-meter i").style.width = "0";
    });
  }

  function duoStopMic() {
    try { duo.mic?.stop(); } catch (_) {}
    duo.mic = null;
    duo.seat = 0;
    duoPaintSeats();
  }

  async function duoToggleMic(n) {
    if (duo.busy) return;
    if (duo.seat === n) {
      // s3.5.093: tapping the lit mic while someone is talking SENDS what was said now; with no speech yet it just turns off.
      if (duo.mic?.state?.inSpeech) {
        duo.mic.flush();
        duoState(t("translate.translating", "Translating…"));
        setTimeout(() => { if (duo.seat === n && !duo.busy) duoState(t("translate.ready", "Go ahead.")); }, 900); // too short to count: stay live
        return;
      }
      duoStopMic(); duoState("");
      return;
    }
    duoStopMic();
    const session = duo.session;
    duo.seat = n;
    duo.mic = new (A().Mic)({
      preferBuiltIn: true,
      onLevel: level => {
        const bar = seatEl(n)?.querySelector(".tr-meter i");
        if (bar && duo.seat === n) bar.style.width = Math.round(Math.max(0, Math.min(1, level)) * 100) + "%";
      },
      onSpeechStart: () => duoState(t("translate.listening", "Listening…")),
      onUtterance: clip => { if (session === duo.session && duo.seat === n) duoSendClip(n, clip); }
    });
    duoPaintSeats();
    try {
      await duo.mic.start();
      duoState(t("translate.ready", "Go ahead."));
    } catch (err) {
      duoStopMic();
      duoError(n, err);
    }
  }

  function duoParties() {
    const person = i => ({name: duo.names[i], language: duo.langs[i]});
    return {left: person(0), right: person(1)};
  }

  async function duoSend(n, payload) {
    const session = duo.session;
    duoStopMic(); // half-duplex: the mic is off while BOT DEE talks
    duo.busy = true;
    duoPaintSeats();
    duoState(t("translate.translating", "Translating…"));
    try {
      const out = await call("translatePairTurn", {...payload, ...duoParties(), duo: true, forceSpeaker: n === 1 ? "left" : "right", withSpeech: true});
      if (session !== duo.session) return false;
      if (out.empty || out.ignored || !out.translation) {
        duoState(t("translate.notHeard", "I didn't catch that."));
        return false;
      }
      duoLog(n, out);
      await duoPlay(n === 1 ? 2 : 1, out);
      duoState("");
      return true;
    } catch (err) {
      if (session === duo.session) duoError(n, err);
      return false;
    } finally {
      if (session === duo.session) { duo.busy = false; duoPaintSeats(); }
    }
  }

  const duoSendClip = (n, clip) => duoSend(n, {audio: clip.audio, mimeType: clip.mimeType});
  const duoSendText = (n, text) => duoSend(n, {text});

  function duoLog(n, out) {
    const li = document.createElement("li");
    li.className = `tr-bubble tr-side-${n === 1 ? "left" : "right"}`;
    li.innerHTML = `<span class="tr-who">${esc(duo.names[n - 1])}</span><span class="tr-said">${esc(out.transcript)}</span>`
      + `<span class="tr-heard">${esc(out.translation)}</span>`;
    $("trDuoLog").appendChild(li);
    li.scrollIntoView({block: "end", behavior: "smooth"});
  }

  /** The listener's speaker graphic vibrates while BOT DEE plays the translation out loud. */
  async function duoPlay(listenerSeat, out) {
    const el = seatEl(listenerSeat);
    // s3.5.093: "BOT DEE is speaking" and the vibrating speaker start with the SOUND, not while the voice is still being made.
    const begin = () => { el.classList.add("tr-playing"); duoState(t("translate.duo.playing", "BOT DEE is speaking")); };
    try {
      const speech = out.speech?.audio ? out.speech : await call("translateSpeech", {text: out.translation, language: out.targetLanguage});
      begin();
      await A().playPcm16(speech.audio, speech.sampleRate, "both");
    } catch (_) {
      begin();
      try { await A().speak(out.translation, out.targetLanguage); } catch (__) {}
    } finally {
      el.classList.remove("tr-playing");
    }
  }

  function duoEnd() {
    duo.session += 1;
    duoStopMic();
    duo.gate?.stop();
    duo.gate = null;
    duo.busy = false;
    duo.live = false;
    show($("trSessGate"), false);
    $("trDuoLog").innerHTML = "";
    document.querySelectorAll("#trDuoLive .tr-duo-seat").forEach(el => el.classList.remove("tr-playing"));
    document.querySelectorAll("#trDuoLive .tr-text-input").forEach(i => { i.value = ""; });
    showView("trModes");
  }

  async function host(action, extra) {
    try {
      await call("hostTranslateRoom", {roomId: room.id, action, ...(extra || {})});
    } catch (err) {
      status(errorText(err), "error");
    }
  }

  async function leaveRoom() {
    stopAdGate();
    stopRoomMic();
    // Empty the queue first: cancelling the current utterance lets drainSpeech move on to the next turn.
    room.queue = [];
    A().stopSpeaking();
    room.unsubRoom?.();
    room.unsubTurns?.();
    try { await call("leaveTranslateRoom", {roomId: room.id}); } catch (_) {}
    room.id = "";
    room.code = "";
    room.data = null;
    room.friends = [];
    room.invited = new Set();
    room.holdLobby = false;
    try { history.replaceState(null, "", "./translate.html"); } catch (_) {}
    $("trRoomLog").innerHTML = "";
    room.turnEls = new Map();
    stopBgWatch();
    room.bg = {id: "", applied: "", cache: null, unsub: null, told: new Set()};
    applyBackground("");
    show($("trBgAsk"), false);
    $("trMicBtn").disabled = false;
    closeSheet();
    showView("trModes");
  }

  // ------------------------------------------------------------------ wiring

  function wait(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function bind() {
    fillLanguageSelect($("trHearLang"), hearLang);
    $("trHearLang").addEventListener("change", e => { setHear(e.target.value); changeRoomHear(e.target.value); }); // s3.5.042: the select lives on the Phone to phone page, so it also updates your language in that room
    fillLanguageSelect($("trRoomHear"), hearLang);
    $("trRoomHear").addEventListener("change", e => changeRoomHear(e.target.value));

    document.querySelectorAll(".tr-mode-card").forEach(btn => btn.addEventListener("click", async () => {
      const mode = btn.dataset.mode;
      try {
        await A().unlock();
        if (mode === "pair") {
          showView("trPair");
          pairStep("trPairStart");
        } else if (mode === "duo") {
          duoOpen();
        } else {
          await createRoom(mode);
        }
      } catch (err) {
        status(errorText(err), "error");
      }
    }));

    $("trJoinViewBtn").addEventListener("click", () => joinFromView());
    $("trJoinViewOwn").addEventListener("click", () => {
      inviteRoomId = "";
      $("trJoinCode").value = "";
      $("trJoinViewCode").value = "";
      try { history.replaceState(null, "", "./translate.html"); } catch (_) {}
      showView("trModes");
    });

    $("trJoinForm").addEventListener("submit", async e => {
      e.preventDefault();
      try {
        await A().unlock();
        await joinRoom($("trJoinCode").value);
      } catch (err) {
        status(errorText(err), "error");
      }
    });

    // Mode 1 — strict order: Start → consent → ear check → each person's language, voice and photo → live.
    $("trPairBegin").addEventListener("click", async () => {
      await A().unlock();
      await loadPairConfig();
      pairStep("trPairConsent");
      paintConsent();
    });
    $("trConsentLeft").addEventListener("change", paintConsent);
    $("trConsentRight").addEventListener("change", paintConsent);
    $("trConsentNext").addEventListener("click", () => {
      if (!($("trConsentLeft").checked && $("trConsentRight").checked)) return;
      pair.consent = true;
      pairStep("trPairEars");
      runEarCheck();
    });
    document.querySelectorAll("#trPairEars [data-ear]").forEach(b => b.addEventListener("click", () => earHeard(b.dataset.ear)));
    $("trEarsBoth").addEventListener("click", () => show($("trMonoWarn"), true));
    $("trEarsAgain").addEventListener("click", () => runEarCheck());
    $("trEarsNext").addEventListener("click", () => {
      if (!(pair.ears.left && pair.ears.right)) return;
      pairStep("trPairNames");
      runIntroductions();
    });
    $("trNamesRedo").addEventListener("click", () => runIntroductions());
    document.querySelectorAll("[data-lang]").forEach(sel => sel.addEventListener("change", () => {
      const side = sel.dataset.lang;
      const p = pair.people[side];
      if (!p) return;
      // A new language means a new voice sample and photo: no skipping steps.
      p.language = sel.value;
      p.voiceDone = false;
      p.photoDone = false;
      p.sample = "";
      p.photo = "";
      paintPerson(side);
    }));
    document.querySelectorAll("[data-voice]").forEach(b => b.addEventListener("click", () => recordVoice(b.dataset.voice)));
    document.querySelectorAll("[data-photo]").forEach(b => b.addEventListener("click", () => takePhoto(b.dataset.photo)));
    document.querySelectorAll("[data-fix]").forEach(b => b.addEventListener("click", () => fixPerson(b.dataset.fix)));
    $("trNamesNext").addEventListener("click", async () => {
      if (!pair.consent || !personReady(pair.people.left) || !personReady(pair.people.right)) return;
      pairStep("trPairNone"); // s3.4.097: the pause (ad) comes before the conversation opens, as in rooms and Face to face
      const session = pair.session;
      playSessionAd(SESS_GATE, pair, async () => {
        if (session !== pair.session) return;
        pairStep("trPairLive");
        pairChips();
        paintIgnored();
        if (pair.config.camera) {
          show($("trEnrollVideo"), false);
          await openCamera($("trLiveVideo"));
        }
        pair.paused = false;
        startPairListening();
      });
    });
    $("trIgnoredClaim").addEventListener("click", () => claimIgnored());
    $("trPairPause").addEventListener("click", () => {
      pair.paused = !pair.paused;
      $("trPairPause").textContent = pair.paused ? t("translate.resume", "Resume") : t("translate.pause", "Pause");
      if (pair.paused) {
        stopPairListening();
        pairState(t("translate.paused", "Paused."));
      } else startPairListening();
    });
    $("trPairRepeat").addEventListener("click", async () => {
      if (!pair.last || pair.busy) return;
      pair.busy = true;
      stopPairListening();
      await playToEar(pair.last);
      pair.busy = false;
      startPairListening();
    });
    $("trPairEnd").addEventListener("click", () => {
      pair.paused = true;
      $("trPairLog").innerHTML = "";
      wipePair(); // voice clips, photos and frames are gone; the next conversation enrolls from scratch
      showView("trModes");
    });
    document.querySelectorAll("#trWhoSheet [data-who]").forEach(b => b.addEventListener("click", () => resolveWho(b.dataset.who)));

    // Rooms
    // One switch: off = Hands-free, on = Hold to talk.
    $("trHoldSwitch").addEventListener("change", () => {
      room.holdMode = $("trHoldSwitch").checked;
      stopRoomMic();
    });
    $("trLetsTalk").addEventListener("click", letsTalk);
    $("trStatusBtn").addEventListener("click", () => {
      const mode = $("trStatusBtn").dataset.mode;
      if (mode === "back") { room.holdLobby = false; setPhase("chat"); }
      else if (mode === "schedule") openSheet("when");
    });
    $("trInviteMoreBtn").addEventListener("click", () => { room.holdLobby = true; setPhase("lobby"); openSheet("invite"); });
    $("trInviteBtn").addEventListener("click", () => openSheet("invite"));
    $("trQrBtn").addEventListener("click", () => openSheet("qr"));
    $("trSettingsBtn").addEventListener("click", () => openSheet("settings"));
    bindBackground();
    $("trRsClose").addEventListener("click", closeSheet);
    $("trRoomSheet").addEventListener("click", e => { if (e.target === $("trRoomSheet")) closeSheet(); });
    document.querySelectorAll("#trRoomSheet [data-rs-go]").forEach(b => b.addEventListener("click", () => openSheet(b.dataset.rsGo)));
    $("trSmsSend").addEventListener("click", () => sendInvite("sms"));
    $("trWaSend").addEventListener("click", () => sendInvite("wa"));
    $("trMailSend").addEventListener("click", () => sendInvite("mail"));
    $("trConnectNow").addEventListener("click", () => { closeSheet(); setPhase("chat"); });
    $("trSchedPick").addEventListener("click", () => openSheet("sched"));
    $("trSchedGo").addEventListener("click", scheduleRoom);
    document.querySelectorAll("input[name=trOut]").forEach(r => r.addEventListener("change", saveChatSettings));
    $("trShowMine").addEventListener("change", saveChatSettings);
    loadChatSettings();
    $("trFriendSearch").addEventListener("input", renderFriends);
    const mic = $("trMicBtn");
    mic.addEventListener("click", () => {
      if (room.holdMode) return;
      if (room.micOn) stopRoomMic();
      else startRoomMic();
    });
    const holdStart = e => {
      if (!room.holdMode) return;
      e.preventDefault();
      // s3.5.020: the mic is a small icon; keep the press with it even if the finger slides off the button.
      try { mic.setPointerCapture(e.pointerId); } catch (_) {}
      startRoomMic();
    };
    const holdEnd = () => {
      if (!room.holdMode || !room.mic) return;
      room.mic.flush();
      setTimeout(stopRoomMic, 350);
    };
    mic.addEventListener("pointerdown", holdStart);
    mic.addEventListener("pointerup", holdEnd);
    mic.addEventListener("pointercancel", holdEnd);
    $("trHandBtn").addEventListener("click", async () => {
      const up = !room.data?.members?.[user.uid]?.handRaised;
      try { await call("updateTranslateMember", {roomId: room.id, handRaised: up}); } catch (err) { status(errorText(err), "error"); }
    });
    $("trHostBtn").addEventListener("click", () => show($("trHostPanel"), $("trHostPanel").classList.contains("hidden")));
    $("trOneSpeaker").addEventListener("change", e => host("oneSpeaker", {value: e.target.checked}));
    $("trMuteAll").addEventListener("click", () => host("muteAll"));
    $("trEndRoom").addEventListener("click", () => host("end"));
    $("trHands").addEventListener("click", e => {
      const uid = e.target?.dataset?.floor;
      if (uid) host("giveFloor", {targetUid: uid});
    });
    $("trLeaveBtn").addEventListener("click", () => leaveRoom());
    $("trIdeaBtn").addEventListener("click", () => { if (!$("trIdeaBtn").disabled) askBotDee(); });
    // s3.5.010: one tap, one message. The box empties at once and Send waits, so a slow reply can't be sent twice.
    let textSending = false;
    $("trTextForm").addEventListener("submit", async e => {
      e.preventDefault();
      if (textSending) return;
      const input = $("trTextInput");
      const value = input.value.trim();
      if (!value) { $("trRoomState").textContent = t("translate.err.badText", "Type a message first."); return; }
      const send = $("trTextForm").querySelector(".tr-text-send");
      textSending = true;
      send.disabled = true;
      input.value = "";
      $("trRoomState").textContent = ""; // drop an old "Type a message first." line
      try {
        if (!(await sendRoomText(value)) && !input.value) input.value = value; // not sent: give the words back
      } finally {
        textSending = false;
        send.disabled = false;
      }
    });
    $("trDuoStart").addEventListener("click", async () => {
      try { await A().unlock(); } catch (_) {}
      duoStart();
    });
    $("trDuoEnd").addEventListener("click", () => duoEnd());
    document.querySelectorAll("#trDuoLive .tr-duo-seat").forEach(el => {
      const n = Number(el.dataset.seat);
      el.querySelector(".tr-duo-mic").addEventListener("click", () => duoToggleMic(n));
      el.querySelector("[data-seat-form]").addEventListener("submit", async e => {
        e.preventDefault();
        const input = el.querySelector(".tr-text-input");
        const value = input.value.trim();
        if (!value) { duoState(t("translate.err.badText", "Type a message first.")); return; }
        if (duo.busy) return;
        if (await duoSendText(n, value)) input.value = "";
      });
    });
    $("trFriends").addEventListener("click", e => {
      const btn = e.target?.closest?.("[data-invite]");
      if (btn) inviteFriend(btn);
    });
  }

  async function onSignedIn(u) {
    user = u;
    // 18+ only. Asks the date of birth once; the server keeps only the band.
    const adult = global.FLOQRAgeGate ? await global.FLOQRAgeGate.ensureAdult() : true;
    if (!adult) {
      document.querySelectorAll(".tr-mode-card, #trJoinForm button, #trJoinViewBtn").forEach(b => { b.disabled = true; });
      status(global.FLOQRAgeGate?.blockedText?.() || t("ageGate.under18", "This feature is for people 18 and over."), "error");
      return;
    }
    loadFloqMediaAds(u).then(() => { if (room.id) paintSlotAd(); }).catch(() => {}); // FloqMedia Ads first (ADR 0018)
    const params = new URLSearchParams(location.search);
    const join = params.get("join");
    const roomId = params.get("room");
    const invite = params.get("invite");
    if (invite && !join) {
      inviteRoomId = invite;
      if (!$("trInviteLanding").classList.contains("hidden")) startLandingCountdown();
      else if (!$("trJoinView").classList.contains("hidden")) showJoinView("");
    } else if (join) {
      $("trJoinCode").value = join;
      if (!$("trJoinView").classList.contains("hidden")) showJoinView(join);
    } else if (roomId) {
      // s3.4.069: a SMARTnotification or a reload opens the room itself. If it can't, say why instead of
      // silently showing the start page.
      let opened = false;
      try {
        const snap = await firebase.firestore().collection("translateRooms").doc(roomId).get();
        if (snap.exists && snap.data().status === "open" && Number(snap.data().expiresAtMs || 0) > Date.now()) {
          // #242: only the host can read the join code (host-only doc; older rooms kept it on the room).
          let code = "";
          if (snap.data().hostUid === u.uid) {
            code = snap.data().code || "";
            if (!code) {
              const secret = await snap.ref.collection("translateRoomPrivate").doc("host").get().catch(() => null);
              code = secret && secret.exists ? String(secret.data().code || "") : "";
            }
          }
          reopening = true;
          try { await enterRoom(roomId, snap.data().mode, code); } finally { reopening = false; } // a failed reopen must not skip the next new conversation's ad
          opened = true;
        }
      } catch (_) {}
      if (!opened) {
        try { history.replaceState(null, "", "./translate.html"); } catch (_) {}
        showView("trModes");
        status(t("translate.resume.gone", "That conversation has ended or you are no longer in it. Start a new one below."), "error");
      }
    }
    if (!roomId || !room.id) loadResumable(u).catch(() => {});
  }

  /** s3.4.069: open rooms this patron is a member of (rules allow members to read their rooms). */
  async function loadResumable(u) {
    const box = $("trResume");
    const list = $("trResumeList");
    if (!box || !list) return;
    const snap = await firebase.firestore().collection("translateRooms")
      .where("memberUids", "array-contains", u.uid).limit(20).get();
    const now = Date.now();
    const rows = snap.docs
      .map(d => ({id: d.id, ...d.data()}))
      .filter(r => r.status === "open" && Number(r.expiresAtMs || 0) > now)
      .filter(r => r.id !== room.id) // s3.5.042: not the room you are standing in
      .filter(r => !(r.mode === "p2p" && (r.memberUids || []).length <= 1 && !Number(r.turnCount || 0) && !Number(r.scheduledStartMs || 0) && now - Number(r.createdAtMs || 0) >= 5 * 60 * 1000)) // s3.5.035: empty Phone to phone rooms are dropped after 5 minutes
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
      .slice(0, 5);
    list.innerHTML = "";
    rows.forEach(r => {
      const li = document.createElement("li");
      li.className = "tr-resume-row";
      const label = r.mode === "meeting" ? t("translate.modes.meeting", "Meeting room") : t("translate.modes.p2p", "Phone to phone");
      const others = Object.entries(r.members || {}).filter(([uid]) => uid !== u.uid).map(([, m]) => m?.name).filter(Boolean);
      const who = " · " + (others.length ? others.slice(0, 3).join(", ") : t("translate.resume.waiting", "waiting for a friend"));
      // s3.5.009: say when the room was started, so two rooms with the same person can be told apart.
      const startedMs = Number(r.createdAtMs || 0);
      let when = "";
      if (startedMs) {
        const d = new Date(startedMs);
        const sameDay = d.toDateString() === new Date(now).toDateString();
        when = " · " + (sameDay ? d.toLocaleTimeString([], {hour: "numeric", minute: "2-digit"}) : d.toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}));
      }
      const scheduledMs = Number(r.scheduledStartMs || 0);
      if (scheduledMs > 0) { // s3.5.035: a scheduled room says so, with its start time
        const sd = new Date(scheduledMs);
        when = " · " + t("translate.resume.scheduled", "Scheduled") + " " + sd.toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
      }
      li.innerHTML = `<span>${esc(label + who + when)}</span>`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "buttonlike tr-primary";
      btn.textContent = t("translate.resume.go", "Resume");
      btn.addEventListener("click", () => { leaveOpenRoomBeforeSwitch(r.id).finally(() => { location.href = "./translate.html?room=" + encodeURIComponent(r.id); }); });
      li.appendChild(btn);
      list.appendChild(li);
    });
    show(box, rows.length > 0);
  }

  // A scanned room QR code, share link or invite opens straight on a Join card (code + language + Join),
  // not on the start page with the code hidden at the bottom. boot() shows it before sign-in finishes,
  // so the start page never flashes and can't be tapped in the meantime.
  // ---- Invited friend: house ad for 10 seconds, then "Let's Talk" (s3.4.058) ----
  let landing = {countdown: null, shown: false};

  function showInviteLanding() {
    showView("trInviteLanding");
    const ad = global.FLOQRTranslateInviteAd.pick(Date.now());
    $("trAdTitle").textContent = t(ad.titleKey, ad.title);
    $("trAdBody").textContent = t(ad.bodyKey, ad.body);
    $("trAdMark").dataset.mark = ad.mark;
    fillLanguageSelect($("trLandLang"), hearLang);
    paintCount(global.FLOQRTranslateInviteAd.COUNTDOWN_SECONDS);
    landing.shown = true;
  }

  function paintCount(left) {
    $("trCountdown").textContent = t("translate.landing.count", "Ready in {n}s", {n: left});
  }

  /** Start the wait once they are signed in and past the 18+ check, so the ten seconds are really on screen. */
  function startLandingCountdown() {
    if (!landing.shown || landing.countdown) return;
    landing.countdown = global.FLOQRTranslateInviteAd.createCountdown({
      onTick: paintCount,
      onDone() {
        show($("trCountdown"), false);
        show($("trLetsTalk"), true);
        $("trLandReady").textContent = t("translate.landing.ready", "Ready when you are");
        $("trLetsTalk").focus({preventScroll: true});
      }
    });
    landing.countdown.start();
  }

  async function letsTalk() {
    const btn = $("trLetsTalk");
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      setHear($("trLandLang").value || hearLang);
      fillLanguageSelect($("trHearLang"), hearLang);
      $("trJoinViewCode").value = "";
      await A().unlock();
      await joinRoom("");
    } catch (err) {
      showJoinView(""); // the plain join card, so a failed join is never an empty screen
      status(errorText(err), "error");
    } finally {
      btn.disabled = false;
    }
  }

  function showJoinView(code) {
    showView("trJoinView");
    const clean = String(code || "").trim().toUpperCase();
    if (clean) $("trJoinViewCode").value = clean;
    show($("trJoinViewCodeRow"), !!clean || !inviteRoomId);
    const sel = $("trJoinLang");
    fillLanguageSelect(sel, sel.value || hearLang); // keep a language they already picked
  }

  async function joinFromView() {
    const btn = $("trJoinViewBtn");
    if (btn.disabled) return;
    btn.disabled = true;
    const code = String($("trJoinViewCode").value || "").trim();
    try {
      setHear($("trJoinLang").value || hearLang);
      fillLanguageSelect($("trHearLang"), hearLang);
      $("trJoinCode").value = code;
      await A().unlock();
      await joinRoom(code);
    } catch (err) {
      showView("trJoinView"); // back to the card (code still there to fix), never an empty room screen
      status(errorText(err), "error");
    } finally {
      btn.disabled = false;
    }
  }

  function joinParams() {
    const params = new URLSearchParams(location.search);
    return {join: params.get("join") || "", invite: params.get("invite") || ""};
  }

  function boot() {
    hearLang = initialHear();
    bind();
    const early = joinParams();
    if (early.invite && !early.join) inviteRoomId = early.invite;
    if (early.join) showJoinView(early.join);
    else if (early.invite) showInviteLanding();
    else if (new URLSearchParams(location.search).get("room")) {
      // s3.4.069: reopening a room; keep the start page off screen until it opens (or we say why it can't).
      show($("trModes"), false);
      status(t("translate.resume.opening", "Opening your conversation…"));
    }
    // s3.5.010: the chat screen is as tall as what you can see, so the keyboard pushes the message bar up.
    if (global.visualViewport) {
      // s3.5.023: when the keyboard opens the newest messages stay in view, right above the message bar.
      const logEl = () => document.getElementById("trRoomLog");
      const toEnd = () => { const l = logEl(); if (l) l.scrollTop = l.scrollHeight; };
      let stickToEnd = false; // set while the message box is focused
      const fitHeight = () => {
        const root = document.documentElement.style;
        const l = logEl();
        const wasAtEnd = !!l && (stickToEnd || l.scrollHeight - l.scrollTop - l.clientHeight < 80);
        root.setProperty("--tr-vh", Math.round(global.visualViewport.height) + "px");
        root.setProperty("--tr-top", Math.round(global.visualViewport.offsetTop) + "px"); // iOS may pan the page when the keyboard opens
        // The chat screen is fixed to the screen: if iOS scrolled the page to reach the focused box, scroll it back.
        if (global.scrollY && document.getElementById("trRoom")?.dataset.phase === "chat") global.scrollTo(0, 0);
        if (wasAtEnd) toEnd();
      };
      global.visualViewport.addEventListener("resize", fitHeight);
      global.visualViewport.addEventListener("scroll", fitHeight);
      // iOS scrolls the page as the keyboard slides up; undo it while it settles.
      document.addEventListener("focusin", e => {
        if (e.target?.id !== "trTextInput") return;
        stickToEnd = true;
        toEnd();
        [60, 300, 700].forEach(ms => setTimeout(() => { fitHeight(); if (stickToEnd) toEnd(); }, ms)); // not after the box lost focus
      });
      document.addEventListener("focusout", e => { if (e.target?.id === "trTextInput") stickToEnd = false; });
      fitHeight();
    }
    if (global.FLOQRNav?.applyGlobalBack) global.FLOQRNav.applyGlobalBack();
    diag("page.open", {online: navigator.onLine !== false, link: !!new URLSearchParams(location.search).get("room")});
    mountDiagButton();
    if (!global.firebase) return status(t("translate.err.generic", "Something went wrong. Try again."), "error");
    if (!global.firebase.apps?.length && global.firebaseConfig) firebase.initializeApp(global.firebaseConfig);
    // s3.5.009: a join or invite link opened while signed out goes to sign-in first and comes back here.
    if ((early.join || early.invite) && global.FLOQRSessionShell?.bind) {
      try { global.FLOQRSessionShell.bind({auth: firebase.auth(), autoRedirect: true}); } catch (_) {}
    }
    firebase.auth().onAuthStateChanged(u => {
      if (u) onSignedIn(u).catch(() => {});
    });
    global.addEventListener("pagehide", () => {
      wipePair();
      stopRoomMic();
      duoStopMic();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
