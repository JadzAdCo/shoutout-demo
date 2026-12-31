/* Mingl calls for two (feature key "minglCalls", ADR 0070). Works only in a private Mingl chat.
 *   ringing    minglCallLines/{uid} says who rings; the first phone to answer gets the call
 *   the call   sound and picture go through LiveKit, locked here with a key both phones make from their chat's group
 *   screens    ring, call, and a small window while the chat is open
 * The key never leaves this page. Nothing is recorded. */
(function (root) {
  "use strict";
  const doc = root.document;
  const ALIVE_EVERY_MS = 60000;
  const LOST_MS = 20000;
  const ICONS = {
    phone: '<path d="M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
    video: '<rect x="3" y="6" width="12" height="12" rx="3"/><path d="M15 11l6-4v10l-6-4z"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    flip: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 4v4h-4M4 20v-4h4"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    end: '<path d="M3 14c5-5 13-5 18 0l-2 3-4-1v-3c-2-1-4-1-6 0v3l-4 1z"/>', grow: '<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>'
  };
  const icon = name => `<svg class="mm-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  let app = null, ui = null, on = false;
  let call = null;       // the one call of this tab
  let ring = null;       // what rings for me now
  let screen = null;
  let openRoomId = "";
  let lineWatch = null;

  const priv = () => root.FLOQRMinglPrivate;
  const T = (key, fallback, vars) => app.T(`mm.${key}`, fallback, vars);
  const esc = value => app.esc(value);
  const server = async (name, data) => (await root.firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};
  const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  const ERRORS = {
    call_needs_private: ["callNeedsPrivate", "Calls work once this chat is private. That happens when you have both opened Mingl on an up-to-date phone or browser."],
    in_a_call: ["callBusyMe", "You are already in a call."],
    line_busy: ["callBusy", "They are in another call. Try again later."],
    call_waiting: ["callWaiting", "They are calling you right now."],
    calls_not_set_up: ["callNotSetUp", "Calls are not set up here yet."],
    country: ["callCountry", "Calls are not available yet where one of you lives."],
    chat_closed: ["errClosed", "This chat is closed."],
    too_many_tries: ["errTooMany", "That was a lot of tries. Wait a while, then try again."],
    call_over: ["callOver", "This call has ended."],
    answered_elsewhere: ["callElsewhere", "Answered on another device."],
    no_mic: ["callNoMic", "FLOQR can't use your microphone or camera. Allow them for this site in your browser, then try again."],
    old_browser: ["callOldBrowser", "This browser can't lock calls. Please update it or use another one."],
    not_locked: ["callNotLocked", "This call ended because it couldn't be locked."]
  };
  const say = code => { const known = ERRORS[code]; return known ? T(known[0], known[1]) : T("errAgain", "That didn't work. Try again."); };
  const failure = code => Object.assign(new Error(code), {ours: true});

  // ---------------------------------------------------------------- what a call needs

  let library = null;
  function loadLibrary() {
    library ||= new Promise((resolve, reject) => {
      const tag = Object.assign(doc.createElement("script"), {src: versioned("./mingl-calls-livekit.js"), onload: () => resolve(root.LivekitClient), onerror: () => { library = null; reject(new Error("library")); }});
      doc.head.append(tag);
    });
    return library;
  }
  const versioned = path => path + (new URL(doc.querySelector("script[src*='mingl-calls.js']")?.src || root.location.href).search || "");

  /** Microphone, and camera for a video call. Asked for before anyone's phone rings. */
  async function openDevices(video) {
    const LK = await loadLibrary();
    if (!LK.isE2EESupported()) throw failure("old_browser");
    try {
      return await LK.createLocalTracks({audio: {echoCancellation: true, noiseSuppression: true}, video: video ? {facingMode: "user", resolution: LK.VideoPresets.h720.resolution} : false});
    } catch (_) { throw failure("no_mic"); }
  }

  async function keyFor(roomId, callId) {
    const made = await priv().callKey(roomId, callId);
    if (!made) throw failure("call_needs_private");
    return made;
  }

  function newKeyHolder(LK) {
    class Holder extends LK.BaseKeyProvider {
      constructor() { super({sharedKey: true, ratchetWindowSize: 0}); }
      async put({key, epoch}) { this.onSetEncryptionKey(await LK.createKeyMaterialFromBuffer(key.slice().buffer), undefined, epoch % 16); }
    }
    return new Holder();
  }

  // ---------------------------------------------------------------- start, answer, end

  const nameIn = roomId => app.rooms().find(r => r.id === roomId)?.name || app.T("minglChat.member", "Member");

  async function begin(next) {
    if (call) throw failure("in_a_call");
    call = {...next, tracks: [], state: "starting", epoch: -1, startedAtMs: 0};
    const mine = call;
    mine.wake = root.navigator.wakeLock?.request("screen").catch(() => null);
    paint();
    mine.tracks = await openDevices(mine.video);
    if (call !== mine) { mine.tracks.forEach(t => t.stop()); throw failure("call_over"); }
    paint();
    const key = await keyFor(mine.roomId, mine.callId);
    if (call !== mine) throw failure("call_over");
    Object.assign(mine, {key, epoch: key.epoch});
    return mine;
  }

  async function start(roomId, video) {
    if (call) { full(true); return; }
    try {
      const mine = await begin({callId: b64url(crypto.getRandomValues(new Uint8Array(18))), roomId, video, caller: true});
      const made = await server("startMinglCall", {roomId, video, callId: mine.callId, epoch: mine.epoch});
      if (call !== mine) { server("endMinglCall", {callId: mine.callId}).catch(() => {}); return; }
      Object.assign(mine, {url: made.url, pass: made.pass, state: "ringing"});
      watch(mine);
      tone(true);
      mine.giveUp = setTimeout(() => { if (mine.state === "ringing") hangUp(T("callNoAnswer", "No answer.")); }, Math.max(1000, made.ringUntilMs - Date.now()));
      paint();
    } catch (error) { failed(error); }
  }

  async function answer(video) {
    const from = ring;
    if (!from) return;
    stopRinging();
    try {
      const mine = await begin({callId: from.callId, roomId: from.roomId, video, caller: false});
      const made = await server("answerMinglCall", {callId: mine.callId, accept: true, epoch: mine.epoch});
      if (call !== mine) { server("endMinglCall", {callId: mine.callId}).catch(() => {}); return; }
      Object.assign(mine, {url: made.url, pass: made.pass, state: "active"});
      watch(mine);
      await connect(mine);
    } catch (error) { failed(error); }
  }

  function decline() {
    const from = ring;
    stopRinging();
    if (from) server("answerMinglCall", {callId: from.callId, accept: false}).catch(() => {});
  }

  function failed(error) {
    const code = String(error?.message || "");
    if (!ERRORS[code]) console.warn("Mingl call", error?.code || error?.name || "");
    if (call) hangUp(say(code)); else app.status(say(code));
  }

  /** The other phone's answer, a newer key, or the end. */
  function watch(mine) {
    mine.stopWatch = app.db.collection("minglCalls").doc(mine.callId).onSnapshot(async snap => {
      if (call !== mine || !snap.exists) return;
      const now = snap.data();
      if (now.state === "ended") { leave(mine.startedAtMs ? T("callEnded", "Call ended.") : T("callNoAnswer", "No answer.")); return; }
      try {
        if (now.epoch > mine.epoch) await renewKey(mine);
        if (now.state === "active" && mine.state === "ringing" && call === mine) { mine.state = "active"; tone(false); await connect(mine); }
      } catch (error) { failed(error); }
    }, () => {});
  }

  /** The chat's group moved on, for example because one of us added a phone. Both then use its newest key. */
  async function renewKey(mine) {
    const key = await keyFor(mine.roomId, mine.callId);
    if (key.epoch === mine.epoch) return;
    Object.assign(mine, {key, epoch: key.epoch});
    await mine.holder?.put(key);
    if (mine.state === "active") await alive(mine);
  }
  async function alive(mine) {
    const {state} = await server("minglCallAlive", {callId: mine.callId, epoch: mine.epoch});
    if (state === "ended" && call === mine) leave(T("callEnded", "Call ended."));
  }

  async function connect(mine) {
    clearTimeout(mine.giveUp);
    paint();
    const LK = await loadLibrary();
    mine.holder = newKeyHolder(LK);
    mine.worker = new Worker(versioned("./mingl-calls-livekit-worker.js"));
    const room = mine.room = new LK.Room({encryption: {keyProvider: mine.holder, worker: mine.worker}, adaptiveStream: true, dynacast: true, disconnectOnPageLeave: true});
    const E = LK.RoomEvent;
    room.on(E.TrackSubscribed, (track, publication) => {
      if (!publication.isEncrypted) { hangUp(say("not_locked")); return; } // never play anything that isn't locked
      if (!mine.startedAtMs) { mine.startedAtMs = Date.now(); mine.clock = setInterval(paintTime, 1000); }
      mine.lost = clearTimeout(mine.lost);
      if (track.kind === "audio") mine.sound = track; else mine.picture = track;
      paint();
    });
    room.on(E.TrackUnsubscribed, track => { track.detach().forEach(node => node.remove()); if (mine.picture === track) mine.picture = null; paint(); });
    room.on(E.TrackMuted, paint).on(E.TrackUnmuted, paint);
    room.on(E.AudioPlaybackStatusChanged, paint);
    room.on(E.ParticipantDisconnected, () => { mine.lost = setTimeout(() => { if (call === mine) hangUp(T("callEnded", "Call ended.")); }, 4000); });
    room.on(E.ParticipantConnected, () => { mine.lost = clearTimeout(mine.lost); });
    room.on(E.Reconnecting, () => { mine.weak = true; paint(); }).on(E.Reconnected, () => { mine.weak = false; paint(); });
    room.on(E.Disconnected, () => { if (call === mine) hangUp(T("callEnded", "Call ended.")); });
    room.on(E.EncryptionError, error => console.warn("Mingl call lock", error?.name || ""));
    await mine.holder.put(mine.key);
    await room.setE2EEEnabled(true);
    await room.connect(mine.url, mine.pass);
    if (call !== mine) { room.disconnect(); return; }
    for (const track of mine.tracks) await room.localParticipant.publishTrack(track);
    mine.beat = setInterval(() => alive(mine).catch(() => {}), ALIVE_EVERY_MS);
    mine.lost = setTimeout(() => { if (call === mine && !mine.startedAtMs) hangUp(T("callNoConnect", "The call couldn't connect.")); }, LOST_MS);
    paint();
  }

  function hangUp(text = T("callEnded", "Call ended.")) {
    const mine = call;
    if (!mine) return;
    leave(text);
    if (mine.pass || !mine.caller) server("endMinglCall", {callId: mine.callId}).catch(() => {});
  }

  function leave(text) {
    const mine = call;
    if (!mine) return;
    call = null;
    tone(false);
    mine.stopWatch?.();
    [mine.beat, mine.clock].forEach(clearInterval);
    [mine.giveUp, mine.lost].forEach(clearTimeout);
    mine.wake?.then(lock => lock?.release()).catch(() => {});
    mine.tracks.forEach(t => t.stop());
    mine.room?.disconnect().catch(() => {}).finally(() => mine.worker?.terminate());
    mine.key?.key.fill(0);
    paint();
    if (text) app.status(text);
  }

  // ---------------------------------------------------------------- ringing

  function listen() {
    lineWatch?.();
    lineWatch = app.db.collection("minglCallLines").doc(app.uid()).onSnapshot(snap => {
      const line = snap.exists ? snap.data() : null;
      const rings = !!line && line.state === "ringing" && line.callerUid !== app.uid() && line.ringUntilMs > Date.now() && !call;
      if (!rings) { if (ring) stopRinging(); return; }
      if (ring?.callId === line.callId) return;
      stopRinging();
      ring = {...line, stop: setTimeout(stopRinging, line.ringUntilMs - Date.now())};
      tone(true, true);
      paint();
    }, () => {});
  }
  function stopRinging() {
    if (!ring) return;
    clearTimeout(ring.stop);
    ring = null;
    tone(false);
    paint();
  }

  let sound = null;
  /** A soft two-note ring. Browsers keep it silent until the patron has touched the page once. */
  function tone(start, incoming = false) {
    if (sound) { clearInterval(sound.timer); sound.context.close().catch(() => {}); sound = null; root.navigator.vibrate?.(0); }
    if (!start) return;
    try {
      const context = new root.AudioContext();
      const play = () => {
        [[0, incoming ? 740 : 440], [0.28, incoming ? 988 : 440]].forEach(([at, pitch]) => {
          const note = context.createOscillator(), volume = context.createGain();
          note.frequency.value = pitch;
          volume.gain.setValueAtTime(0, context.currentTime + at);
          volume.gain.linearRampToValueAtTime(incoming ? 0.16 : 0.05, context.currentTime + at + 0.03);
          volume.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + at + 0.26);
          note.connect(volume).connect(context.destination);
          note.start(context.currentTime + at);
          note.stop(context.currentTime + at + 0.28);
        });
        if (incoming) root.navigator.vibrate?.([300, 150, 300]);
      };
      sound = {context, timer: setInterval(play, 2600)};
      play();
    } catch (_) { sound = null; }
  }

  // ---------------------------------------------------------------- screens

  const round = (attr, name, label, more = "") => `<span class="mc-tool"><button type="button" ${attr} aria-label="${esc(label)}" ${more}>${icon(name)}</button><small aria-hidden="true">${esc(label)}</small></span>`;
  const wide = (attr, name, label, kind = "") => `<button type="button" class="mc-wide ${kind}" ${attr}>${icon(name)}<span>${esc(label)}</span></button>`;

  function face(roomId) {
    const {photoURL} = app.personIn(roomId);
    const name = nameIn(roomId);
    return photoURL ? `<img class="mc-face" src="${esc(photoURL)}" alt="">` : `<span class="mc-face" aria-hidden="true">${esc(name.slice(0, 1).toUpperCase())}</span>`;
  }

  /** Full: above everything, open dialogs and banners too. Small: beside the chat, which stays usable. */
  function full(yes) {
    if (!screen) return;
    screen.classList.toggle("mc-small", !yes);
    if (screen.open) screen.close();
    if (yes) screen.showModal(); else screen.show();
  }

  function paint() {
    const view = call ? "call" : ring ? "ring" : "";
    doc.body.classList.toggle("mc-open", !!view);
    if (!view) { screen?.remove(); screen = null; return; }
    if (!screen) {
      screen = doc.createElement("dialog");
      screen.id = "minglCall"; // the theme colours need an id to give way
      screen.addEventListener("cancel", event => event.preventDefault()); // Escape doesn't hang up
      doc.body.append(screen);
    }
    const id = `${view}|${(call || ring).callId}`;
    if (screen.dataset.for !== id) {
      screen.dataset.for = id;
      if (view === "ring") drawRing(); else drawCall();
      full(true);
      screen.querySelector("button")?.focus({preventScroll: true});
    }
    if (view === "call") paintCall();
  }

  function drawRing() {
    screen.className = "mc-screen mc-ringing";
    screen.setAttribute("aria-label", T("callIncoming", "Incoming call"));
    screen.innerHTML = `<div class="mc-who">${face(ring.roomId)}<h2>${esc(nameIn(ring.roomId))}</h2><p>${esc(ring.video ? T("callVideoOn", "Video call on Mingl") : T("callAudioOn", "Audio call on Mingl"))}</p></div>
      <div class="mc-answers">${ring.video ? wide("data-answer='video'", "video", T("callAnswerVideo", "Answer with video"), "yes") : ""}
        ${wide("data-answer='audio'", "phone", ring.video ? T("callAnswerAudio", "Answer with audio only") : T("callAnswer", "Answer"), ring.video ? "" : "yes")}
        ${wide("data-text", "chat", T("callReplyText", "Reply by text"))}${wide("data-decline", "end", T("decline", "Decline"), "no")}</div>`;
    screen.querySelectorAll("[data-answer]").forEach(b => b.addEventListener("click", () => answer(b.dataset.answer === "video")));
    screen.querySelector("[data-decline]").addEventListener("click", decline);
    screen.querySelector("[data-text]").addEventListener("click", () => { const {roomId} = ring; decline(); app.openRoomById(roomId); });
  }

  function drawCall() {
    screen.className = "mc-screen";
    screen.setAttribute("aria-label", T("call", "Call"));
    screen.innerHTML = `<div class="mc-picture"></div><div class="mc-back">${face(call.roomId)}</div>
      <header><div><h2>${esc(nameIn(call.roomId))}</h2><p class="mc-line" role="status"></p></div><button type="button" class="mc-grow" data-grow aria-label="${esc(T("callBack", "Back to the call"))}">${icon("grow")}</button></header>
      <div class="mc-self"></div><div class="mc-sound"></div>
      <button type="button" class="mc-hear" data-hear hidden>${esc(T("callHear", "Tap to hear them"))}</button>
      <div class="mc-tools">${round("data-mic", "mic", T("callMic", "Mic"))}${round("data-cam", "video", T("callCamera", "Camera"))}${round("data-flip", "flip", T("callFlip", "Flip"))}
        ${round("data-chat", "chat", T("callChat", "Chat"))}${round("data-end class='no'", "end", T("callEnd", "End"))}</div>`;
    const tap = (name, work) => screen.querySelector(`[data-${name}]`).addEventListener("click", event => ui.run(event.currentTarget, work));
    tap("end", async () => hangUp());
    tap("mic", async () => { const t = trackOf("audio"); if (t) await (t.isMuted ? t.unmute() : t.mute()); paint(); });
    tap("cam", switchCamera);
    tap("flip", flipCamera);
    tap("chat", async () => { const {roomId} = call; full(false); if (openRoomId !== roomId) await app.openRoomById(roomId); });
    tap("grow", async () => full(true));
    tap("hear", async () => { await call.room?.startAudio(); paint(); });
  }

  const trackOf = kind => call?.tracks.find(t => t.kind === kind);

  async function switchCamera() {
    const mine = call, track = trackOf("video");
    if (track) {
      await (track.isMuted ? track.unmute() : track.mute());
    } else {
      const LK = await loadLibrary();
      let made;
      try { made = await LK.createLocalVideoTrack({facingMode: "user", resolution: LK.VideoPresets.h720.resolution}); } catch (_) { tell(say("no_mic")); return; }
      if (call !== mine) { made.stop(); return; }
      mine.tracks.push(made);
      if (mine.room?.state === "connected") await mine.room.localParticipant.publishTrack(made);
    }
    paint();
  }
  async function flipCamera() {
    const track = trackOf("video");
    if (!track || track.isMuted) return;
    call.rear = !call.rear;
    await track.restartTrack({facingMode: call.rear ? "environment" : "user"}).catch(() => { call.rear = !call.rear; });
    paint();
  }

  let said = "";
  const tell = text => { said = text; paintTime(); setTimeout(() => { if (said === text) { said = ""; paintTime(); } }, 6000); };

  function show(slot, track) {
    const place = screen.querySelector(slot);
    const now = place.firstElementChild;
    if (now && now.dataset.track === track?.sid) return;
    if (now) { now.remove(); }
    if (!track) return;
    const node = track.attach();
    node.dataset.track = track.sid || "";
    node.setAttribute("playsinline", "");
    place.append(node);
  }

  function paintCall() {
    const camera = trackOf("video");
    const mineOn = !!camera && !camera.isMuted;
    const theirsOn = !!call.picture && !call.picture.isMuted;
    show(".mc-picture", theirsOn ? call.picture : null);
    show(".mc-self", mineOn ? camera : null);
    show(".mc-sound", call.sound || null);
    screen.classList.toggle("mc-seen", theirsOn);
    screen.querySelector(".mc-self").classList.toggle("mc-mirror", !call.rear);
    const state = (attr, yes) => { const b = screen.querySelector(attr); b.setAttribute("aria-pressed", String(yes)); b.classList.toggle("off", !yes); };
    const mic = trackOf("audio");
    state("[data-mic]", !mic || !mic.isMuted);
    state("[data-cam]", mineOn);
    screen.querySelector("[data-flip]").disabled = !mineOn;
    screen.querySelector("[data-hear]").hidden = !call.sound || call.room?.canPlaybackAudio !== false;
    paintTime();
  }
  function paintTime() {
    const line = screen?.querySelector(".mc-line");
    if (!line || !call) return;
    const s = Math.floor((Date.now() - call.startedAtMs) / 1000);
    const time = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const text = said || (call.weak ? T("callWeak", "Weak connection…") : call.startedAtMs ? `🔒 ${time}` : call.state === "ringing" ? T("callRinging", "Ringing…") : T("callConnecting", "Connecting…"));
    if (line.textContent !== text) line.textContent = text;
  }

  // ---------------------------------------------------------------- in the chat page

  const BUTTONS = [["audio", "phone", "callAudio", "Audio call"], ["video", "video", "callVideo", "Video call"]];
  /** Call buttons for a match, in New Ringl. Empty while calls are off. */
  const buttonsFor = (roomId, name = "") => (on && roomId ? BUTTONS.map(([kind, pic, key, text]) =>
    `<button type="button" class="mm-round" data-call="${kind}" data-call-room="${esc(roomId)}" aria-label="${esc(`${T(key, text)} ${name}`.trim())}">${icon(pic)}</button>`).join("") : "");
  function bindButtons(area) {
    area.querySelectorAll("[data-call]").forEach(b => b.addEventListener("click", () => { ui.dialog()?.close(); start(b.dataset.callRoom, b.dataset.call === "video"); }));
  }

  function roomOpened(room) {
    openRoomId = room?.id || "";
    const place = doc.getElementById("minglCallButtons");
    if (!place) return;
    place.innerHTML = buttonsFor(openRoomId);
    bindButtons(place);
  }
  function roomClosed(roomId = openRoomId) {
    openRoomId = "";
    doc.getElementById("minglCallButtons")?.replaceChildren();
    if (call && call.roomId === roomId && !app.rooms().some(r => r.id === roomId)) hangUp(); // UnMingled during the call
  }

  /** Once per page, for a signed-in patron with the feature. */
  function open(hooks, dialog) {
    app = hooks;
    ui = dialog;
    on = ["minglCalls", "minglPrivate", "minglMessaging"].every(key => root.FLOQRFeatureServices?.canAccess?.(key));
    if (!on) return;
    listen();
    root.addEventListener("pagehide", () => { if (call) hangUp(""); });
    if (app.openRoom()) roomOpened(app.openRoom());
  }

  root.FLOQRMinglCalls = {start: open, roomOpened, roomClosed, buttonsFor, bindButtons, on: () => on};
})(window);
