/* BOT DEE guest alerts, test only (ADR 0071). One page, three views, chosen by the address:
 *   guest-alerts.html                     staff
 *   guest-alerts.html#tv=<board>.<key>    the restaurant's TV
 *   guest-alerts.html#join=<board>.<key>  a guest who wants to hear about an open table
 *   guest-alerts.html#a=<alert>.<key>     a guest following one order or table
 * Keys sit after the # so they never reach a web server's log. */
(() => {
  "use strict";
  const {say, NAMES} = window.FLOQRGuestAlertWords;
  const $ = id => document.getElementById(id);
  const POLL_MS = 3000;
  if (!firebase.apps.length) firebase.initializeApp(window.firebaseConfig);
  const call = async (name, data) => (await firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};
  const link = hash => `${location.origin}${location.pathname}#${hash}`;
  const [, mode, id, key] = /^#(tv|join|a)=([a-f0-9]+)\.([a-f0-9]+)$/.exec(location.hash) || [];
  const gone = error => /not-found|permission-denied/.test(String(error?.code));

  /** Repeats a step every few seconds until it returns false. */
  function poll(step) {
    const run = async () => { if (await step().catch(() => true) !== false) setTimeout(run, POLL_MS); };
    run();
  }

  /** The browser's own voice. A stand-in: BOT DEE's licensed voice isn't used in this test. */
  function speak(words, lang) {
    if (!window.speechSynthesis) return;
    const line = new SpeechSynthesisUtterance(words);
    line.lang = lang;
    speechSynthesis.speak(line);
  }

  /** A ringing tone made in the browser. Returns how to stop it. */
  function ringTone(audio) {
    if (!audio) return () => {};
    const gain = audio.createGain();
    gain.gain.value = 0;
    gain.connect(audio.destination);
    const tones = [440, 480].map(hz => {
      const tone = audio.createOscillator();
      tone.frequency.value = hz;
      tone.connect(gain);
      tone.start();
      return tone;
    });
    const beat = () => { const now = audio.currentTime; gain.gain.setValueAtTime(0.12, now); gain.gain.setValueAtTime(0, now + 1.2); navigator.vibrate?.([600, 200, 400]); };
    beat();
    const timer = setInterval(beat, 2600);
    return () => { clearInterval(timer); tones.forEach(tone => tone.stop()); gain.disconnect(); navigator.vibrate?.(0); };
  }

  function staff() {
    $("staff").hidden = false;
    const note = text => { $("staffNote").textContent = text; };
    const KEY = "floqr.guestAlerts.board";
    let boardId = localStorage.getItem(KEY) || "", polling = false, open = "";
    const ask = (action, data = {}) => call("guestAlertsStaff", {action, boardId, ...data});

    const showCode = (title, hash) => {
      open = hash;
      $("code").hidden = false;
      $("codeTitle").textContent = title;
      $("codeLink").href = link(hash);
      FLOQRQr.render($("codeQr"), link(hash), {size: 200});
    };
    const button = (label, act, go) => {
      const el = Object.assign(document.createElement("button"), {type: "button", textContent: label, className: go ? "primary" : ""});
      el.addEventListener("click", () => press(el, act));
      return el;
    };
    async function press(el, act) {
      el.disabled = true;
      try { await act(); note(""); await refresh(); } catch (error) { note(error.message); } finally { el.disabled = false; }
    }
    const nameOf = one => (one.kind === "order" ? `Order ${one.number}` : one.kind === "table" ? `Party ${one.number}` : "Guest waiting for an open table");
    const stateOf = one => ({waiting: "waiting", ready: "marked ready", accepted: "took the open table"})[one.state];

    let drawn = "";
    async function refresh() {
      const board = await ask("list");
      $("staffStart").hidden = true;
      $("staffBoard").hidden = false;
      $("tvLink").href = link(`tv=${boardId}.${board.tvKey}`);
      $("offerNote").textContent = board.offer ? (board.offer.taken ? "The open table was taken." : "Open table offered. Waiting for the first guest to take it.") : "";
      const now = JSON.stringify(board.alerts);
      if (now === drawn) return;
      drawn = now;
      $("staffList").replaceChildren(...board.alerts.map(one => {
        const li = document.createElement("li");
        li.className = `card ${one.state}`;
        li.append(Object.assign(document.createElement("b"), {textContent: nameOf(one)}), Object.assign(document.createElement("span"), {className: "muted", textContent: one.coming ? "guest is on the way" : stateOf(one)}));
        if (one.kind !== "open") li.append(button("Guest's code", async () => showCode(`${nameOf(one)}: the guest scans this`, `a=${one.id}.${one.key}`)));
        if (one.kind !== "open" && one.state === "waiting") li.append(button("Ready", () => ask("ready", {alertId: one.id}), true));
        else li.append(button("Done", () => ask("done", {alertId: one.id})));
        return li;
      }));
      if (open && !board.alerts.some(one => open === `a=${one.id}.${one.key}`)) { $("code").hidden = true; open = ""; }
    }
    function leave(text) {
      localStorage.removeItem(KEY);
      boardId = drawn = "";
      $("staffBoard").hidden = true;
      $("staffStart").hidden = false;
      note(text);
    }
    const start = () => {
      if (polling) return;
      polling = true;
      poll(async () => {
        if (!boardId) return polling = false;
        try { await refresh(); } catch (error) { if (gone(error)) leave("That test has ended. Start a new one."); else note(error.message); }
        return true;
      });
    };

    $("createBoard").addEventListener("click", event => press(event.currentTarget, async () => {
      boardId = (await ask("create", {name: $("venueName").value})).boardId;
      localStorage.setItem(KEY, boardId);
      start();
    }));
    $("sampleOrder").addEventListener("click", event => press(event.currentTarget, () => ask("sampleOrder")));
    $("checkClover").addEventListener("click", event => press(event.currentTarget, () => call("guestAlertsClover", {boardId})));
    $("addParty").addEventListener("click", event => press(event.currentTarget, () => ask("add", {kind: "table"})));
    $("tableOpened").addEventListener("click", event => press(event.currentTarget, () => ask("tableOpened")));
    $("endBoard").addEventListener("click", () => leave(""));

    note("Checking your sign-in…");
    firebase.auth().onAuthStateChanged(user => {
      if (!user) { note("Sign in to FloqR as a Master Admin first, then open this page again."); return; }
      note("");
      if (boardId) start(); else $("staffStart").hidden = false;
    });
  }

  function tv() {
    $("tv").hidden = false;
    $("tvReadyTitle").textContent = say("en", "nowReady");
    $("tvWaitTitle").textContent = say("en", "preparing");
    $("tvSound").textContent = say("en", "soundOn");
    const heard = new Set();
    let sound = false, joinDrawn = false;
    // Browsers only speak after a tap.
    $("tvSound").addEventListener("click", () => { sound = true; $("tvSound").hidden = true; speak("BOT DEE", "en"); });
    const chips = (el, rows) => el.replaceChildren(...rows.map(one => Object.assign(document.createElement("li"), {textContent: one.kind === "table" ? `Party ${one.number}` : one.number})));
    poll(async () => {
      let board;
      try { board = await call("guestAlertsGuest", {action: "tv", boardId: id, key}); } catch (error) {
        if (!gone(error)) throw error;
        $("tvWords").textContent = say("en", "ended");
        return false;
      }
      if (!joinDrawn) {
        joinDrawn = true;
        FLOQRQr.render($("tvQr"), link(`join=${id}.${board.joinKey}`), {size: 130});
        $("tvJoin").textContent = "Waiting for a table? Scan this and I'll tell you when one opens.";
      }
      chips($("tvReady"), board.ready);
      chips($("tvWait"), board.preparing);
      for (const one of [...board.ready].reverse()) {
        if (heard.has(one.id)) continue;
        heard.add(one.id);
        const words = say(one.lang, one.kind === "table" ? "partyReady" : "orderReady", one.number);
        $("tvWords").textContent = words;
        $("tvWords").lang = one.lang;
        $("tvWords").dir = one.lang === "ar" ? "rtl" : "ltr";
        if (sound) speak(words, one.lang);
      }
      if (!board.ready.length) $("tvWords").textContent = board.name;
      return true;
    });
  }

  function guest() {
    $("guest").hidden = false;
    let lang = localStorage.getItem("floqr.guestAlerts.lang") || (navigator.language || "en").slice(0, 2).toLowerCase();
    if (!NAMES[lang]) lang = "en";
    let alertId = mode === "a" ? id : "", alertKey = mode === "a" ? key : "", view = null, last = "", problem = "";
    if (mode === "join") {
      // Someone who scans the TV again keeps their place.
      const [savedId, savedKey] = (sessionStorage.getItem(`floqr.guestAlerts.${id}`) || "").split(".");
      if (savedKey) { alertId = savedId; alertKey = savedKey; }
    }
    $("guestLang").append(...Object.entries(NAMES).map(([code, name]) => new Option(name, code, false, code === lang)));

    // The guest can ask BOT DEE to ring this page. The tap also lets the browser play sound later.
    let audio = null, wantsCall = false, stopRing = () => {}, onCall = "";
    const lineOf = () => `${say(lang, "hello")} ${say(lang, WORDS[view.kind][view.state][0], view.number)}. ${WORDS[view.kind][view.state][1] ? say(lang, WORDS[view.kind][view.state][1]) : ""}`.trim();
    const speakLine = text => { $("callWords").textContent = text; window.speechSynthesis?.cancel(); speak(text, lang); };
    function drawCall() {
      const open = !!onCall;
      $("call").hidden = !open;
      document.body.classList.toggle("in-call", open);
      if (!open) return;
      const talking = onCall === "talking";
      $("call").className = onCall;
      $("callState").textContent = talking ? view.venue : `${say(lang, "calling")} · ${view.venue}`;
      $("callWords").hidden = $("callDo").hidden = !talking;
      $("callYes").hidden = talking;
      $("callYes").lastElementChild.textContent = say(lang, "answer");
      $("callNo").lastElementChild.textContent = say(lang, talking ? "hangUp" : "decline");
      $("callMain").textContent = say(lang, view.state === "offered" ? "take" : "coming");
      $("callAgain").textContent = say(lang, "again");
    }
    function endCall() {
      stopRing();
      stopRing = () => {};
      onCall = "";
      window.speechSynthesis?.cancel();
      drawCall();
    }
    function ring() {
      stopRing();
      onCall = "ringing";
      stopRing = ringTone(audio);
      drawCall();
      $("callYes").focus();
    }
    $("callYes").addEventListener("click", () => { stopRing(); onCall = "talking"; drawCall(); speakLine(lineOf()); $("callMain").focus(); });
    $("callNo").addEventListener("click", endCall);
    $("callAgain").addEventListener("click", () => speakLine(lineOf()));
    $("callMain").addEventListener("click", async () => {
      $("callMain").disabled = true;
      try {
        if (view.state === "offered") {
          view = await call("guestAlertsGuest", {action: "takeTable", alertId, key: alertKey});
          speakLine(say(lang, WORDS[view.kind][view.state][0]));
        } else {
          await call("guestAlertsGuest", {action: "coming", alertId, key: alertKey});
          speakLine(say(lang, "comingSaid"));
        }
        setTimeout(() => { if (onCall === "talking") endCall(); draw(); }, 4500);
      } catch (error) { endCall(); if (gone(error)) problem = "ended"; draw(); }
      $("callMain").disabled = false;
    });
    $("guestCallMe").addEventListener("click", () => {
      const Context = window.AudioContext || window.webkitAudioContext;
      audio = Context ? new Context() : null;
      audio?.resume();
      speak(" ", lang);
      wantsCall = true;
      draw();
    });

    const WORDS = {
      order: {waiting: ["orderWaiting", "keepOpen"], ready: ["orderReady", "orderReadyDo"]},
      table: {waiting: ["tableWaiting", "keepOpen"], ready: ["tableReady", "tableReadyDo"]},
      open: {waiting: ["openWaiting", "keepOpen"], offered: ["offered", "", "take"], accepted: ["accepted", ""], missed: ["missed", "keepOpen"]}
    };
    function draw() {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      $("guestLangLabel").textContent = say(lang, "language");
      $("guestSays").textContent = say(lang, "says");
      const state = view?.state || "";
      const [title, todo, go] = problem ? ["ended", ""] : !alertId ? ["join", "", "joinDo"] : !view ? ["", ""] : state === "done" ? ["done", ""] : WORDS[view.kind][state];
      const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
      put($("guestTitle"), title ? say(lang, title, view?.number) : "");
      put($("guestDo"), todo ? say(lang, todo) : "");
      put($("guestVenue"), view?.venue || "");
      $("guestNumber").hidden = !(view?.number && state === "waiting");
      put($("guestNumber"), `${say(lang, "yourNumber")}: ${view?.number || ""}`);
      $("guestGo").hidden = !go;
      put($("guestGo"), go ? say(lang, go) : "");
      const waiting = !problem && (state === "waiting" || state === "missed");
      $("guestCallMe").hidden = !waiting || wantsCall;
      $("guestCallMe").textContent = say(lang, "callMe");
      if (waiting && wantsCall) put($("guestDo"), say(lang, "callOn"));
      if (onCall === "ringing" && !(state === "ready" || state === "offered")) endCall();
      const alerting = state === "ready" || state === "offered";
      $("guest").classList.toggle("alert", alerting);
      if (alerting && last !== state) {
        if (wantsCall) ring();
        else {
          navigator.vibrate?.([300, 150, 300]);
          speak(say(lang, title, view.number), lang);
        }
      }
      if (view) last = state;
    }
    const follow = () => poll(async () => {
      try { view = await call("guestAlertsGuest", {action: "follow", alertId, key: alertKey, lang}); } catch (error) {
        if (!gone(error)) throw error;
        problem = "ended";
      }
      draw();
      return !problem && view.state !== "done";
    });
    $("guestLang").addEventListener("change", event => { lang = event.target.value; localStorage.setItem("floqr.guestAlerts.lang", lang); draw(); });
    $("guestGo").addEventListener("click", async () => {
      $("guestGo").disabled = true;
      try {
        if (alertId) view = await call("guestAlertsGuest", {action: "takeTable", alertId, key: alertKey});
        else {
          const mine = await call("guestAlertsGuest", {action: "askForTable", boardId: id, key, lang});
          [alertId, alertKey] = [mine.alertId, mine.key];
          sessionStorage.setItem(`floqr.guestAlerts.${id}`, `${alertId}.${alertKey}`);
          follow();
        }
      } catch (error) { if (gone(error)) problem = "ended"; }
      $("guestGo").disabled = false;
      draw();
    });
    draw();
    if (alertId) follow();
  }

  // A new address after the # is a different view.
  window.addEventListener("hashchange", () => location.reload());
  if (mode === "tv") tv(); else if (mode) guest(); else staff();
})();
