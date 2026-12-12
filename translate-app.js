/* Translate (beta) — translate.html. Feature key "translate" (test feature: Master Admins + granted beta testers).
 * Modes: pair (Share earbuds, one phone) · p2p (Phone to phone) · meeting (Meeting room, up to 8).
 * Server: functions/translate-functions.js. Audio: translate-audio.js. Nothing spoken is stored. */
(function (global) {
  "use strict";

  const A = () => global.FLOQRTranslateAudio;
  const LANGS = [
    ["en", "English"], ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["it", "Italiano"], ["pt", "Português"],
    ["nl", "Nederlands"], ["pl", "Polski"], ["el", "Ελληνικά"], ["ru", "Русский"], ["ar", "العربية"], ["tr", "Türkçe"],
    ["hi", "हिन्दी"], ["ja", "日本語"], ["ko", "한국어"], ["zh", "中文"], ["yo", "Yorùbá"], ["sw", "Kiswahili"]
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

  function fn(name) {
    return firebase.app().functions("us-central1").httpsCallable(name);
  }
  async function call(name, data) {
    const res = await fn(name)(data || {});
    return res.data;
  }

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
      room_busy: t("translate.err.roomBusy", "You've opened or joined a lot of rooms in a short time. Wait a few minutes and try again."),
      translate_busy: t("translate.err.busy", "Too many translations in a short time. Wait a minute and try again."),
      audio_too_long: t("translate.err.tooLong", "That was too long to translate in one go. Pause a little more often."),
      translate_not_configured: t("translate.err.setup", "Translate isn't set up on the server yet."),
      age_required: t("ageGate.sub", "Enter your date of birth once. We only keep whether you're 18+ or 21+, never the date."),
      age_restricted: t("ageGate.under18", "This feature is for people 18 and over."),
      NotAllowedError: t("translate.err.mic", "Allow the microphone to use Translate.")
    };
    for (const [k, v] of Object.entries(map)) if (code.includes(k) || err?.name === k) return v;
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

  function showView(id) {
    ["trModes", "trPair", "trRoom"].forEach(v => show($(v), v === id));
    status("");
  }

  // ------------------------------------------------------------------ Mode 1 · Share earbuds

  const pair = {
    ears: {left: false, right: false},
    people: {left: null, right: null},
    mic: null,
    paused: false,
    busy: false,
    last: null,
    pendingClip: null
  };

  function pairStep(id) {
    ["trPairStart", "trPairEars", "trPairNames", "trPairLive"].forEach(s => show($(s), s === id));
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

  async function askName(side) {
    const audio = A();
    const card = $(side === "left" ? "trNameLeft" : "trNameRight");
    card.classList.add("tr-listening");
    $("trNamesPrompt").textContent = side === "left"
      ? t("translate.names.askLeft", "Who's wearing the LEFT earbud? Say your name.")
      : t("translate.names.askRight", "And the RIGHT earbud? Say your name, in your own language.");
    await audio.tone(side, 760, 220);
    let clip = null;
    try {
      clip = await audio.recordOnce({preferBuiltIn: true, timeoutMs: 12000});
    } finally {
      card.classList.remove("tr-listening");
    }
    if (!clip) throw new Error("no_speech");
    const intro = await call("translateIntro", {audio: clip.audio, mimeType: clip.mimeType, side});
    pair.people[side] = {
      name: intro.name || (side === "left" ? t("translate.left", "Left") : t("translate.right", "Right")),
      language: intro.language || (side === "left" ? hearLang : "es"),
      sample: clip.audio.length <= 520000 ? clip.audio : "",
      sampleType: clip.mimeType
    };
    paintPerson(side);
  }

  function paintPerson(side) {
    const p = pair.people[side];
    const card = $(side === "left" ? "trNameLeft" : "trNameRight");
    card.querySelector(".tr-name").textContent = p ? p.name : "—";
    card.querySelector(".tr-lang").textContent = p ? langName(p.language) : "";
    $("trNamesNext").disabled = !(pair.people.left && pair.people.right);
  }

  async function runIntroductions() {
    pair.people = {left: null, right: null};
    paintPerson("left");
    paintPerson("right");
    try {
      await askName("left");
      await askName("right");
      const l = pair.people.left;
      const r = pair.people.right;
      $("trNamesPrompt").textContent = t("translate.names.done", "Nice to meet you, {left} and {right}.", {left: l.name, right: r.name});
      if (l.language === r.language) status(t("translate.names.same", "You both speak {lang}. Translate works best with two different languages; tap Fix if that's wrong.", {lang: langName(l.language)}), "warn");
    } catch (err) {
      $("trNamesPrompt").textContent = err?.message === "no_speech"
        ? t("translate.names.noSpeech", "I didn't hear a name. Tap Ask again.")
        : errorText(err);
    }
  }

  function fixPerson(side) {
    const p = pair.people[side] || {name: "", language: side === "left" ? hearLang : "es"};
    const name = global.prompt(t("translate.fixName", "Name"), p.name || "");
    if (name === null) return;
    const codes = LANGS.map(l => l[0]).join(", ");
    const lang = global.prompt(t("translate.fixLang", "Language code ({codes})", {codes}), p.language || "");
    const code = String(lang || "").trim().toLowerCase().slice(0, 2);
    pair.people[side] = {...p, name: name.trim().slice(0, 40) || p.name, language: LANGS.some(l => l[0] === code) ? code : p.language};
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

  async function startPairListening() {
    if (pair.paused) return;
    pair.mic = new (A().Mic)({
      preferBuiltIn: true,
      onSpeechStart: () => pairState(t("translate.listening", "Listening…")),
      onUtterance: clip => handlePairClip(clip)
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
    if (pair.busy) return;
    pair.busy = true;
    stopPairListening(); // half-duplex: free the earbuds for stereo playback
    pairState(t("translate.translating", "Translating…"));
    try {
      const out = await call("translatePairTurn", {
        audio: clip.audio,
        mimeType: clip.mimeType,
        left: pair.people.left,
        right: pair.people.right,
        forceSpeaker: forceSpeaker || ""
      });
      if (out.empty) {
        pairState(t("translate.notHeard", "I didn't catch that."));
      } else if (!forceSpeaker && (out.speaker === "unknown" || out.confidence < LOW_CONFIDENCE)) {
        pair.pendingClip = clip;
        askWhoSpoke(out);
        return;
      } else {
        await deliverPair(out);
      }
    } catch (err) {
      pairState(errorText(err));
    } finally {
      if (!pair.pendingClip) {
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
    $("trWhoText").textContent = t("translate.who.text", "I heard “{text}” but couldn't tell who said it. Tap who spoke and I'll send it to the other ear.", {text: out.transcript});
    sheet.querySelector('[data-who="left"]').textContent = `${t("translate.left", "Left")} · ${pair.people.left.name}`;
    sheet.querySelector('[data-who="right"]').textContent = `${t("translate.right", "Right")} · ${pair.people.right.name}`;
    show(sheet, true);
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
    seen: new Set()
  };

  async function createRoom(mode) {
    status(t("translate.room.creating", "Opening your room…"));
    const out = await call("createTranslateRoom", {mode, hearLanguage: hearLang});
    await enterRoom(out.roomId, out.mode, out.code);
  }

  // #242: a friend invite link carries the room id (the server checks the invite), never the code.
  let inviteRoomId = "";

  async function joinRoom(code) {
    status(t("translate.room.joining", "Joining…"));
    const byInvite = !String(code || "").trim() && inviteRoomId;
    const out = await call("joinTranslateRoom", byInvite ? {roomId: inviteRoomId, hearLanguage: hearLang} : {code, hearLanguage: hearLang});
    await enterRoom(out.roomId, out.mode, "");
  }

  /** Server time this member joined (s3.4.031). Rules allow reading turns only from here on, and it avoids phone clock skew. */
  // -1 = not a member. A member row from before s3.4.031 has no joinedAtMs: treat it as 0 (every turn),
  // the same as the rules do (#248 fix).
  function serverJoinedAt(data) {
    const row = data?.members?.[user.uid];
    if (!row || !(data?.memberUids || []).includes(user.uid)) return -1;
    return Number(row.joinedAtMs || 0);
  }

  async function enterRoom(roomId, mode, code) {
    room.unsubRoom?.();
    room.unsubTurns?.();
    room.unsubRoom = null;
    room.unsubTurns = null;
    room.id = roomId;
    room.mode = mode;
    room.seen = new Set();
    showView("trRoom");
    await A().unlock();
    show($("trRoomInvite"), !!code);
    if (code) paintInvite(code);
    $("trRoomTitle").textContent = mode === "meeting" ? t("translate.modes.meeting", "Meeting room") : t("translate.modes.p2p", "Phone to phone");
    const db = firebase.firestore();
    const ref = db.collection("translateRooms").doc(roomId);
    const first = await ref.get();
    room.joinedAtMs = serverJoinedAt(first.data());
    if (room.joinedAtMs < 0) throw new Error("not_a_member");
    room.unsubRoom = ref.onSnapshot(snap => paintRoom(snap.data()), err => status(errorText(err), "error"));
    room.unsubTurns = ref.collection("turns").where("createdAtMs", ">=", room.joinedAtMs).orderBy("createdAtMs")
      .onSnapshot(snap => {
        snap.docChanges().forEach(ch => {
          if (ch.type === "added" && !room.seen.has(ch.doc.id)) {
            room.seen.add(ch.doc.id);
            onTurn(ch.doc.data());
          }
        });
      }, err => status(errorText(err), "error"));
    try { history.replaceState(null, "", "./translate.html?room=" + encodeURIComponent(roomId)); } catch (_) {}
    loadFriends();
  }

  async function loadFriends() {
    const card = $("trFriendsCard");
    try {
      const out = await call("listTranslateFriends", {roomId: room.id});
      const list = (out.friends || []).filter(f => !f.inRoom);
      show(card, list.length > 0 && out.seatsLeft > 0);
      $("trFriends").innerHTML = list.map(f => `<li class="tr-member"><strong>${esc(f.name)}</strong><button type="button" class="buttonlike" data-invite="${esc(f.uid)}">${esc(t("translate.friends.invite", "Invite"))}</button></li>`).join("");
    } catch (_) {
      show(card, false);
    }
  }

  async function inviteFriend(btn) {
    btn.disabled = true;
    try {
      await call("inviteTranslateFriend", {roomId: room.id, targetUid: btn.dataset.invite});
      btn.textContent = t("translate.friends.sent", "Invited");
    } catch (err) {
      btn.disabled = false;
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
    $("trRoomShare").onclick = async () => {
      const url = joinUrl(code);
      const text = t("translate.room.shareText", "Join me in FLOQR Translate. Code {code}", {code});
      try {
        if (navigator.share) await navigator.share({title: "FLOQR Translate", text, url});
        else await navigator.clipboard.writeText(url);
        status(t("translate.room.shared", "Link ready to send."));
      } catch (_) {}
    };
    $("trRoomCopy").onclick = async () => {
      try {
        await navigator.clipboard.writeText(code);
        status(t("translate.room.copied", "Code copied."));
      } catch (_) {}
    };
  }

  function paintRoom(data) {
    if (!data) return;
    room.data = data;
    const me = data.members?.[user.uid] || {};
    const isHost = data.hostUid === user.uid;
    $("trRoomHear").textContent = t("translate.room.youHear", "You hear {lang}", {lang: langName(me.hearLanguage || hearLang)});
    const uids = data.memberUids || [];
    $("trMembers").innerHTML = uids.map(uid => {
      const m = data.members?.[uid] || {};
      const cls = ["tr-member"];
      if (uid === data.floorUid) cls.push("tr-floor");
      if (m.handRaised) cls.push("tr-hand");
      if (m.muted) cls.push("tr-muted");
      const tag = uid === user.uid ? ` (${esc(t("translate.room.you", "you"))})` : "";
      return `<li class="${cls.join(" ")}"><strong>${esc(m.name)}${tag}</strong><span>${esc((m.hearLanguage || "").toUpperCase())}${uid === data.hostUid ? " · " + esc(t("translate.room.hostTag", "host")) : ""}</span></li>`;
    }).join("") + (data.mode === "meeting" ? `<li class="tr-member tr-count">${uids.length}/${data.cap}</li>` : "");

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

  function onTurn(turn) {
    const mine = turn.speakerUid === user.uid;
    const myLang = room.data?.members?.[user.uid]?.hearLanguage || hearLang;
    const text = mine ? turn.transcript : (turn.translations?.[myLang] || turn.transcript);
    const li = document.createElement("li");
    li.className = "tr-bubble " + (mine ? "tr-mine" : "tr-theirs");
    li.innerHTML = `<span class="tr-who">${esc(mine ? t("translate.room.you", "you") : turn.speakerName)}</span>`
      + `<span class="tr-said">${esc(text)}</span>`
      + (mine || text === turn.transcript ? "" : `<span class="tr-heard">${esc(turn.transcript)}</span>`);
    $("trRoomLog").appendChild(li);
    li.scrollIntoView({block: "end", behavior: "smooth"});
    if (!mine) {
      room.queue.push({text, lang: myLang});
      drainSpeech();
    }
  }

  async function drainSpeech() {
    if (room.speaking) return;
    room.speaking = true;
    while (room.queue.length) {
      const next = room.queue.shift();
      await A().speak(next.text, next.lang); // standard voice; the mic ignores speech while this plays
    }
    room.speaking = false;
  }

  async function startRoomMic() {
    if (room.micOn) return;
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
    } catch (err) {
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
      $("trRoomState").textContent = errorText(err);
    }
  }

  async function host(action, extra) {
    try {
      await call("hostTranslateRoom", {roomId: room.id, action, ...(extra || {})});
    } catch (err) {
      status(errorText(err), "error");
    }
  }

  async function leaveRoom() {
    stopRoomMic();
    A().stopSpeaking();
    room.unsubRoom?.();
    room.unsubTurns?.();
    try { await call("leaveTranslateRoom", {roomId: room.id}); } catch (_) {}
    room.id = "";
    try { history.replaceState(null, "", "./translate.html"); } catch (_) {}
    $("trRoomLog").innerHTML = "";
    $("trMicBtn").disabled = false;
    showView("trModes");
  }

  // ------------------------------------------------------------------ wiring

  function wait(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function bind() {
    fillLanguageSelect($("trHearLang"), hearLang);
    $("trHearLang").addEventListener("change", e => setHear(e.target.value));

    document.querySelectorAll(".tr-mode-card").forEach(btn => btn.addEventListener("click", async () => {
      const mode = btn.dataset.mode;
      try {
        await A().unlock();
        if (mode === "pair") {
          showView("trPair");
          pairStep("trPairStart");
        } else {
          await createRoom(mode);
        }
      } catch (err) {
        status(errorText(err), "error");
      }
    }));

    $("trJoinForm").addEventListener("submit", async e => {
      e.preventDefault();
      try {
        await A().unlock();
        await joinRoom($("trJoinCode").value);
      } catch (err) {
        status(errorText(err), "error");
      }
    });

    // Mode 1
    $("trPairBegin").addEventListener("click", async () => {
      await A().unlock();
      pairStep("trPairEars");
      runEarCheck();
    });
    document.querySelectorAll("#trPairEars [data-ear]").forEach(b => b.addEventListener("click", () => earHeard(b.dataset.ear)));
    $("trEarsBoth").addEventListener("click", () => show($("trMonoWarn"), true));
    $("trEarsAgain").addEventListener("click", () => runEarCheck());
    $("trEarsNext").addEventListener("click", () => {
      pairStep("trPairNames");
      runIntroductions();
    });
    $("trNamesRedo").addEventListener("click", () => runIntroductions());
    document.querySelectorAll("[data-fix]").forEach(b => b.addEventListener("click", () => fixPerson(b.dataset.fix)));
    $("trNamesNext").addEventListener("click", () => {
      pairStep("trPairLive");
      pairChips();
      pair.paused = false;
      startPairListening();
    });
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
      stopPairListening();
      $("trPairLog").innerHTML = "";
      pair.people = {left: null, right: null};
      showView("trModes");
    });
    document.querySelectorAll("#trWhoSheet [data-who]").forEach(b => b.addEventListener("click", () => resolveWho(b.dataset.who)));

    // Rooms
    document.querySelectorAll("input[name=trMicMode]").forEach(r => r.addEventListener("change", () => {
      room.holdMode = document.querySelector("input[name=trMicMode]:checked")?.value === "hold";
      stopRoomMic();
    }));
    const mic = $("trMicBtn");
    mic.addEventListener("click", () => {
      if (room.holdMode) return;
      if (room.micOn) stopRoomMic();
      else startRoomMic();
    });
    const holdStart = e => {
      if (!room.holdMode) return;
      e.preventDefault();
      startRoomMic();
    };
    const holdEnd = () => {
      if (!room.holdMode || !room.mic) return;
      room.mic.flush();
      setTimeout(stopRoomMic, 350);
    };
    mic.addEventListener("pointerdown", holdStart);
    mic.addEventListener("pointerup", holdEnd);
    mic.addEventListener("pointerleave", holdEnd);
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
      document.querySelectorAll(".tr-mode-card, #trJoinForm button").forEach(b => { b.disabled = true; });
      status(t("ageGate.under18", "This feature is for people 18 and over."), "error");
      return;
    }
    const params = new URLSearchParams(location.search);
    const join = params.get("join");
    const roomId = params.get("room");
    const invite = params.get("invite");
    if (invite && !join) {
      inviteRoomId = invite;
      status(t("translate.join.tap", "Pick the language you want to hear, then tap Join."));
    } else if (join) {
      $("trJoinCode").value = join;
      status(t("translate.join.tap", "Pick the language you want to hear, then tap Join."));
    } else if (roomId) {
      try {
        const snap = await firebase.firestore().collection("translateRooms").doc(roomId).get();
        if (snap.exists && snap.data().status === "open") {
          // #242: only the host can read the join code (host-only doc; older rooms kept it on the room).
          let code = "";
          if (snap.data().hostUid === u.uid) {
            code = snap.data().code || "";
            if (!code) {
              const secret = await snap.ref.collection("translateRoomPrivate").doc("host").get().catch(() => null);
              code = secret && secret.exists ? String(secret.data().code || "") : "";
            }
          }
          await enterRoom(roomId, snap.data().mode, code);
        }
      } catch (_) {}
    }
  }

  function boot() {
    hearLang = initialHear();
    bind();
    if (global.FLOQRNav?.applyGlobalBack) global.FLOQRNav.applyGlobalBack();
    if (!global.firebase) return status(t("translate.err.generic", "Something went wrong. Try again."), "error");
    if (!global.firebase.apps?.length && global.firebaseConfig) firebase.initializeApp(global.firebaseConfig);
    firebase.auth().onAuthStateChanged(u => {
      if (u) onSignedIn(u).catch(() => {});
    });
    global.addEventListener("pagehide", () => {
      stopPairListening();
      stopRoomMic();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
