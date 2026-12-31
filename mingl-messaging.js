/* Mingl messaging in Mingl Chat, phase 1 (feature key "minglMessaging", ADR 0066). mingl-chat-app.js owns the chat and calls in here.
 *   New Ringl        enter a Ringl Code, answer Direct Ringls, saved codes, my own codes and how to share them
 *   Translation      offered when the two people read different languages; on once both agree. The other person's messages show
 *                    in my language with their words under them; translations stay in this tab's memory only
 *   Chat settings    reading language, translation, BOT DEE in this chat, emoji skin tone
 *   Report           works even while the feature is off */
(function (root) {
  "use strict";
  const doc = root.document;
  const TRANSLATE_BATCH = 20;
  const REASONS = {harassment: "Harassment or hate", threat: "Threat or violence", sexual: "Unwanted sexual content", scam: "Scam or spam", underage: "Someone may be under 18", other: "Something else"};
  const TONE_NAMES = {"yellow": ["lang.emojiYellow", "Yellow/default"], "light": ["mm.toneLight", "Light"], "medium-light": ["mm.toneMediumLight", "Medium light"],
    "medium": ["mm.toneMedium", "Medium"], "medium-dark": ["mm.toneMediumDark", "Medium dark"], "dark": ["mm.toneDark", "Dark"]};
  const ICONS = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-4M14 20h.01"/>',
    right: '<path d="M9 5l7 7-7 7"/>', back: '<path d="M15 5l-7 7 7 7"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', mail: '<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>',
    phone: '<path d="M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 4 5a2 2 0 0 1 2-2z"/>', share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7"/>', star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z"/>'
  };
  const icon = name => `<svg class="mm-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

  const priv = root.FLOQRMinglPrivate;
  const calls = root.FLOQRMinglCalls;
  let app = null;          // what mingl-chat-app.js gives us
  let on = false;          // the feature, for this person
  let dialog = null;
  let home = null;         // {number, chosen, open, chosenOpen, saved, incoming}
  let watch = null;        // stops listening to the open chat's room
  let room = {};           // the open chat's room, live
  let rows = [];
  let retryAt = 0;
  let needAge = false;     // 18+: no birth date given yet
  const translated = new Map();
  const asking = new Set();

  const byId = id => doc.getElementById(id);
  const T = (key, fallback, vars) => app.T(`mm.${key}`, fallback, vars);
  const esc = value => app.esc(value);
  const store = {
    get(key) { try { return root.localStorage.getItem(key) || ""; } catch (_) { return ""; } },
    set(key, value) { try { root.localStorage.setItem(key, value); } catch (_) { /* private mode */ } }
  };
  const call = async (name, data = {}) => (await root.firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};

  const ERRORS = {
    ringl_not_found: ["errNoCode", "Nobody can be reached with this code. Check it, or scan their QR."],
    own_code: ["errOwnCode", "This is your own code."],
    too_many_tries: ["errTooMany", "That was a lot of tries. Wait a while, then try again."],
    code_taken: ["errTaken", "Someone already uses this code."],
    code_length: ["errLength", "Use 3 to 24 letters or numbers."],
    code_letters: ["errLetters", "Use letters, numbers, dots, hyphens and spaces, from one alphabet."],
    code_reserved: ["errReserved", "This code can't be used."],
    code_subscription: ["errSubscription", "Choosing your own code will be part of a subscription."],
    saved_full: ["errSavedFull", "Your saved list is full. Remove someone first."],
    ringl_gone: ["errGone", "This Direct Ringl is no longer open."],
    chat_closed: ["errClosed", "This chat is closed."],
    country: ["errCountry", "Not available yet for this chat. It needs both people to have a confirmed home country outside Europe for now."],
    botdee_off: ["errBotOff", "BOT DEE is off in this chat."]
  };
  function errorText(error) {
    const known = ERRORS[String(error?.message || "")] || ERRORS[String(error?.message || "") === "bad_code" ? "ringl_not_found" : ""];
    return known ? T(known[0], known[1]) : T("errAgain", "That didn't work. Try again.");
  }

  // ---------------------------------------------------------------- dialog

  function open(title, html, {back} = {}) {
    if (!dialog) {
      dialog = doc.createElement("dialog");
      dialog.className = "mm-dialog";
      dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
      doc.body.appendChild(dialog);
    }
    dialog.innerHTML = `<div class="mm-sheet"><header>${back ? `<button type="button" class="mm-round" data-back aria-label="${esc(T("back", "Back"))}">${icon("back")}</button>` : ""}<h2>${esc(title)}</h2>
      <button type="button" class="mm-round" data-close aria-label="${esc(T("close", "Close"))}">${icon("x")}</button></header>${html}<p class="mm-note" role="status" aria-live="polite"></p></div>`;
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    if (back) dialog.querySelector("[data-back]").addEventListener("click", back);
    if (!dialog.open) dialog.showModal();
    return dialog;
  }
  const note = text => { const el = dialog?.querySelector(".mm-note"); if (el) el.textContent = text || ""; };
  /** Run one action from a button: the button waits, a failure is said in words. */
  async function run(button, work) {
    if (button.disabled) return;
    button.disabled = true;
    try { await work(); } catch (error) { note(errorText(error)); } finally { button.disabled = false; }
  }
  const click = (selector, work) => dialog.querySelectorAll(selector).forEach(b => b.addEventListener("click", () => run(b, () => work(b))));

  function face(person) {
    return person.photoURL ? `<img class="mm-face" src="${esc(person.photoURL)}" alt="">` : `<span class="mm-face">${esc(person.displayName.slice(0, 1).toUpperCase())}</span>`;
  }
  const personRow = (person, line, tail = "") => `<div class="mm-person">${face(person)}<span class="mm-who"><strong>${esc(person.displayName)}</strong>${line ? `<small>${esc(line)}</small>` : ""}</span>${tail}</div>`;

  // ---------------------------------------------------------------- New Ringl

  async function refreshHome() {
    home = await call("ringlHome");
    paintBadge();
    return home;
  }
  function paintBadge() {
    const badge = byId("minglRinglCount");
    const n = home?.incoming?.length || 0;
    if (!badge) return;
    badge.textContent = n;
    badge.classList.toggle("hidden", !n);
  }

  /** 18+ like the server: the birth date is asked once, when someone first opens this. */
  async function adult() {
    if (!needAge) return true;
    if (!await root.FLOQRAgeGate.ensureAdult()) { app.status(root.FLOQRAgeGate.blockedText?.() || ""); return false; }
    needAge = false;
    repaint();
    return true;
  }

  async function showRingls(code = "") {
    if (!await adult()) return;
    const paint = () => {
      const {incoming, saved} = home;
      open(T("newRingl", "New Ringl"), `
        ${incoming.map(r => `<section class="mm-card mm-incoming">${personRow(r.person, T("usedCode", "Used your Ringl Code. Accepting makes you a Mingl match."))}
          ${r.text ? `<p>${esc(r.text)}</p>` : ""}
          <div class="mm-buttons"><button type="button" data-answer="${esc(r.connectionId)}">${esc(T("decline", "Decline"))}</button><button type="button" class="primary" data-answer="${esc(r.connectionId)}" data-yes="1">${esc(T("accept", "Accept"))}</button></div></section>`).join("")}
        <form class="mm-find"><label for="mmCode">${esc(T("enterCode", "Enter a Ringl Code"))}</label>
          <div><input id="mmCode" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="482*915#307" value="${esc(code)}"><button class="primary" type="submit">${esc(T("find", "Find"))}</button></div></form>
        <div class="mm-found"></div>
        ${saved.length ? `<h3>${esc(T("save", "Save for later"))}</h3><div class="mm-list">${saved.map(s => s.gone
          ? `<div class="mm-person"><span class="mm-who"><small>${esc(T("codeGone", "This code no longer works."))}</small></span><button type="button" data-remove="${esc(s.id)}">${esc(T("remove", "Remove"))}</button></div>`
          : personRow(s.person, s.code, `<button type="button" data-use="${esc(s.code)}">${esc(T("open", "Open"))}</button><button type="button" class="mm-round" data-remove="${esc(s.id)}" aria-label="${esc(T("removeName", "Remove {name}", {name: s.person.displayName}))}">${icon("x")}</button>`)).join("")}</div>` : ""}
        ${calls.on() && app.rooms().length ? `<h3>${esc(T("callMatch", "Or call a match"))}</h3><div class="mm-list">${app.rooms().map(r => personRow({displayName: r.name, photoURL: app.personIn(r.id).photoURL}, "", calls.buttonsFor(r.id, r.name))).join("")}</div>` : ""}
        <button type="button" class="mm-row" data-mine>${icon("qr")}<span>${esc(T("showMine", "Show my code"))}</span>${icon("right")}</button>`);
      calls.bindButtons(dialog);
      click("[data-mine]", () => showMine());
      click("[data-answer]", async b => {
        const answer = await call("answerDirectRingl", {connectionId: b.dataset.answer, accept: !!b.dataset.yes});
        if (answer.roomId) { dialog.close(); await app.openRoomById(answer.roomId); refreshHome().catch(() => {}); return; }
        await refreshHome(); paint(); note(T("declined", "Declined. They are not told."));
      });
      click("[data-use]", async b => { byId("mmCode").value = b.dataset.use; await find(b.dataset.use); });
      click("[data-remove]", async b => { await call("saveRingl", {removeId: b.dataset.remove}); await refreshHome(); paint(); });
      const form = dialog.querySelector(".mm-find");
      form.addEventListener("submit", event => {
        event.preventDefault();
        const value = byId("mmCode").value.trim();
        if (value) run(form.querySelector("button"), () => find(value));
      });
    };
    if (!home) { open(T("newRingl", "New Ringl"), `<p>${esc(T("loading", "Loading…"))}</p>`); }
    try { await refreshHome(); } catch (error) { if (!home) { note(errorText(error)); return; } }
    paint();
    if (code) dialog.querySelector(".mm-find").requestSubmit();
  }

  async function find(code) {
    const slot = dialog.querySelector(".mm-found");
    slot.innerHTML = "";
    note("");
    const found = await call("findRingl", {code});
    if (found.botDee) {
      slot.innerHTML = `<section class="mm-card"><div class="mm-person"><img class="mm-face" src="./images/botdee-chat-avatar.png" alt=""><span class="mm-who"><strong>BOT DEE</strong><small>ringl/BOT/DEE</small></span><a class="buttonlike" href="${esc(root.FLOQRNav?.intentSearchHome?.() || "./?start=intent")}">${esc(T("openBotDee", "Talk to BOT DEE"))}</a></div></section>`;
      return;
    }
    const {state, person} = found;
    const line = {none: T("notMatch", "Not a match yet"), sent: T("sent", "Direct Ringl sent"), received: T("answerAbove", "Sent you a Direct Ringl. Answer it above."), mutual: T("match", "Your Mingl match")}[state];
    slot.innerHTML = `<section class="mm-card">${personRow(person, line, state === "mutual" ? calls.buttonsFor(found.roomId, person.displayName) : "")}
      ${state === "none" ? `<label class="mm-say">${esc(T("sayHello", "Say hello (optional)"))}<input id="mmHello" type="text" maxlength="200"></label>` : ""}
      <div class="mm-buttons">${found.saved ? "" : `<button type="button" data-save>${esc(T("save", "Save for later"))}</button>`}
        ${state === "none" ? `<button type="button" class="primary" data-send>${esc(T("send", "Send Direct Ringl"))}</button>` : ""}
        ${state === "mutual" ? `<button type="button" class="primary" data-chat>${esc(T("openChat", "Open chat"))}</button>` : ""}</div></section>`;
    calls.bindButtons(slot);
    click("[data-save]", async b => { await call("saveRingl", {code}); b.remove(); note(T("savedNote", "Saved. {name} is not told.", {name: person.displayName})); });
    click("[data-chat]", async () => { dialog.close(); await app.openRoomById(found.roomId); });
    click("[data-send]", async b => {
      const sent = await call("sendDirectRingl", {code, text: byId("mmHello")?.value || ""});
      if (sent.state === "mutual") { dialog.close(); await app.openRoomById(sent.roomId); return; }
      if (sent.state === "received") { await showRingls(); return; }
      slot.querySelector(".mm-say")?.remove();
      b.remove();
      note(T("sentNote", "Sent. If {name} accepts, you are a Mingl match and the chat opens.", {name: person.displayName}));
    });
  }

  // ---------------------------------------------------------------- my codes

  const linkFor = code => `${new URL("./mingl-chat.html", root.location.href).href.split(/[?#]/)[0]}?ringl=${encodeURIComponent(code)}`;

  async function showMine() {
    if (!home) await refreshHome();
    const code = home.chosen || home.number;
    const link = linkFor(code);
    const words = T("shareText", "My Ringl Code on FLOQR is {code}. {link}", {code, link});
    const chats = app.rooms();
    open(T("myCode", "My Ringl Code"), `
      <div class="mm-code"><div class="mm-qr"></div><strong>${esc(code)}</strong>${home.chosen ? `<span>${esc(home.number)}</span>` : ""}<small>${esc(T("neverExpires", "Never expires"))}</small></div>
      <div class="mm-share">
        <a href="sms:?&body=${encodeURIComponent(words)}">${icon("chat")}SMS</a>
        <a href="mailto:?subject=${encodeURIComponent(T("myCode", "My Ringl Code"))}&body=${encodeURIComponent(words)}">${icon("mail")}${esc(T("email", "Email"))}</a>
        <a href="https://wa.me/?text=${encodeURIComponent(words)}" target="_blank" rel="noopener">${icon("phone")}WhatsApp</a>
        <button type="button" data-share>${icon("share")}${esc(root.navigator.share ? T("more", "More") : T("copy", "Copy"))}</button></div>
      ${chats.length ? `<label class="mm-say">${esc(T("sendInMingl", "Send it in a Mingl chat"))}<select id="mmSendTo"><option value="">${esc(T("chooseChat", "Choose a chat"))}</option>${chats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select></label>` : ""}
      <label class="mm-switch"><span>${esc(T("letReach", "People with my code can reach me"))}<small>${esc(T("letReachNote", "Off: only your matches can."))}</small></span><input type="checkbox" role="switch" data-open${home.open ? " checked" : ""}></label>
      ${home.chosenOpen || home.chosen ? `<button type="button" class="mm-row" data-choose>${icon("star")}<span>${esc(T("chooseOwn", "Choose your own code"))}<small>${esc(T("chooseOwnNote", "Free while we test. Later part of a subscription."))}</small></span>${icon("right")}</button>` : ""}
      <button type="button" data-new>${esc(T("newCode", "Get a new number code"))}</button>`, {back: () => showRingls()});
    root.FLOQRQr?.render(dialog.querySelector(".mm-qr"), link, {size: 168});
    click("[data-choose]", () => showChoose());
    click("[data-share]", async () => {
      if (root.navigator.share) { await root.navigator.share({text: words}).catch(() => {}); return; }
      await root.navigator.clipboard.writeText(words);
      note(T("copied", "Copied."));
    });
    click("[data-new]", async b => {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.textContent = T("newCodeSure", "Yes, replace my number code"); note(T("newCodeNote", "The old number code stops working at once.")); return; }
      home = {...home, ...await call("changeRinglCode", {action: "newNumber"})};
      await showMine();
      note(T("newCodeDone", "Done. The old number code no longer works."));
    });
    dialog.querySelector("[data-open]").addEventListener("change", async event => {
      const box = event.target;
      try { home = {...home, ...await call("changeRinglCode", {action: "open", value: box.checked})}; } catch (error) { box.checked = home.open; note(errorText(error)); }
    });
    byId("mmSendTo")?.addEventListener("change", async event => {
      if (!event.target.value) return;
      await app.sendTo(event.target.value, words);
      event.target.value = "";
      note(T("sentInChat", "Sent."));
    });
  }

  async function showChoose() {
    const now = home.chosen.replace(/^ringl\//i, "");
    open(T("chooseOwn", "Choose your own code"), `
      <p>${esc(T("chooseHow", "Type it the way you say it. Each space becomes a slash."))}</p>
      <form><label class="mm-prefix"><span>ringl/</span><input id="mmOwn" type="text" maxlength="40" autocomplete="off" spellcheck="false" aria-label="${esc(T("chooseOwn", "Choose your own code"))}" placeholder="Ms./Alina" value="${esc(now)}"></label>
      <p>${esc(T("chooseKeep", "Your number code keeps working too."))}</p>
      <div class="mm-buttons">${home.chosen ? `<button type="button" data-drop>${esc(T("remove", "Remove"))}</button>` : ""}<button type="submit" class="primary">${esc(T("useCode", "Use this code"))}</button></div></form>`, {back: () => showMine()});
    const input = byId("mmOwn");
    input.addEventListener("input", () => { input.value = input.value.replace(/^ringl[\s/]+/i, "").replace(/\s/g, "/"); });
    click("[data-drop]", async () => { home = {...home, ...await call("changeRinglCode", {action: "removeChosen"})}; await showMine(); });
    const form = dialog.querySelector("form");
    form.addEventListener("submit", event => {
      event.preventDefault();
      run(form.querySelector("[type=submit]"), async () => {
        home = {...home, ...await call("changeRinglCode", {action: "setChosen", code: `ringl/${input.value.trim()}`})};
        await showMine();
      });
    });
  }

  // ---------------------------------------------------------------- the open chat

  const otherUid = () => (room.participants || []).find(uid => uid !== app.uid()) || "";
  const readLang = () => store.get("mingl.readLang") || root.FLOQRI18n?.getLanguage?.() || "en";
  /** Where the two people stand on "translate" or "botDee" in this chat. */
  const helper = name => {
    const people = room.participants || [];
    const yes = people.filter(uid => room[name]?.yes?.[uid] === true);
    return {on: people.length === 2 && yes.length === 2, mine: yes.includes(app.uid()), theirs: yes.some(uid => uid !== app.uid())};
  };

  function roomOpened(next) {
    const same = next?.id === room.id ? rows : [];
    roomClosed();
    room = next || {};
    rows = same;
    if (!on) return;
    byId("minglChatSettingsBtn")?.classList.remove("hidden");
    watch = app.db.collection("chatRooms").doc(room.id).onSnapshot(snap => {
      if (snap.exists && snap.data().privateAskedAtMs !== room.privateAskedAtMs) priv.askedAgain(); // a new phone of theirs needs a message again
      if (snap.exists) { room = {...room, ...snap.data(), id: snap.id, botDee: snap.data().botDee, translate: snap.data().translate}; paintRoom(); repaint(); }
    }, () => {});
    paintRoom();
    repaint();
    tellLanguage();
  }
  /** The other person's phone needs my reading language to know when to offer translation. */
  function tellLanguage() {
    if (!room.id || room.readLangs?.[app.uid()] === readLang()) return;
    app.db.collection("chatRooms").doc(room.id).set({readLangs: {[app.uid()]: readLang()}}, {merge: true}).catch(() => {});
  }
  function roomClosed() {
    watch?.();
    watch = null;
    room = {};
    rows = [];
    byId("minglChatSettingsBtn")?.classList.add("hidden");
    byId("minglBotDeeAsk")?.classList.add("hidden");
    byId("minglTranslateOffer")?.classList.add("hidden");
    byId("minglBackupOffer")?.classList.add("hidden");
  }
  function paintRoom() {
    const state = helper("botDee");
    const words = helper("translate");
    byId("minglBotDeeAsk")?.classList.toggle("hidden", !state.on);
    const status = byId("minglStandaloneRoomStatus");
    if (status) {
      status.textContent = [words.on ? T("trOnShort", "Translated by Gemini") : "", state.on ? T("botOnShort", "BOT DEE is on") : ""].filter(Boolean).join(" · ")
        || (priv.isPrivate(room) ? `🔒 ${T("priv", "Private")}` : "") || app.T("minglChat.mutual", "Mutual Mingl chat");
    }
    byId("minglBackupOffer")?.classList.toggle("hidden", !priv.isPrivate(room) || !priv.needsBackup() || !!store.get("mingl.noBackup"));
    const offerWords = byId("minglBackupOffer")?.querySelector("span");
    if (offerWords && priv.hasLockedBackup()) offerWords.textContent = T("privOpenHow", "You have a locked backup from another phone. Open it to see your older private messages here.");
    const theirs = room.readLangs?.[otherUid()];
    const offer = byId("minglTranslateOffer");
    if (!offer) return;
    const show = !words.mine && !store.get(`mingl.noOffer.${room.id}`) && (words.theirs || (!!theirs && theirs !== readLang()));
    offer.classList.toggle("hidden", !show);
    if (show) offer.querySelector("span").textContent = words.theirs
      ? T("trAskedYou", "{name} would like Google Gemini to translate this chat.", {name: app.nameOf(otherUid())})
      : T("offer", "You and {name} use different languages. Google Gemini can translate this chat once you both agree.", {name: app.nameOf(otherUid())});
  }

  /** A private message's words are only on this phone, so it hands them over for this one job. */
  const wordsOf = list => Object.fromEntries(list.filter(m => m.sealed && !m.notOpened).map(m => [m.id, m.body]));
  const translatable = msg => !msg.notOpened && msg.senderUid !== app.uid() && msg.senderUid !== "system" && !msg.unsent && !["system", "backgroundConsent"].includes(msg.messageType) && /\p{L}/u.test(String(msg.body || ""));
  const keyOf = (msg, to) => `${msg.id}|${to}|${msg.body}`;

  /** Called after each paint of the messages. */
  function rendered(list, wrap) {
    rows = list;
    wrap.querySelectorAll("[data-theirs='1']").forEach(node => node.addEventListener("click", event => { if (!event.target.closest("a,button,video")) showReport(node.dataset.messageId, node); }));
    if (!on) return;
    paintTranslations(wrap);
    translateRecent(wrap);
  }

  function paintTranslations(wrap) {
    const to = readLang();
    const {on: allowed} = helper("translate");
    const original = store.get("mingl.hideOriginal") !== "1";
    rows.filter(translatable).forEach(msg => {
      const text = allowed && translated.get(keyOf(msg, to))?.text;
      const node = [...wrap.children].find(n => n.dataset.messageId === msg.id);
      if (!node) return;
      const p = node.querySelector("p");
      node.querySelector(".mm-original")?.remove();
      p.textContent = text || msg.body;
      if (text) p.lang = to; else p.removeAttribute("lang");
      if (!text || !original) return;
      const under = doc.createElement("small");
      under.className = "mm-original";
      under.textContent = T("wrote", "{name} wrote: {text}", {name: msg.senderName || "", text: msg.body});
      p.after(under);
    });
  }

  async function translateRecent(wrap) {
    const to = readLang();
    if (!helper("translate").on || needAge || Date.now() < retryAt || !room.id) return;
    const waiting = rows.filter(m => translatable(m) && (m.createdAt?.toMillis?.() || 0) >= room.translate.sinceMs && !translated.has(keyOf(m, to)) && !asking.has(keyOf(m, to))).slice(-TRANSLATE_BATCH);
    if (!waiting.length) return;
    const roomId = room.id;
    waiting.forEach(m => asking.add(keyOf(m, to)));
    try {
      const reply = await call("translateMinglMessages", {roomId, messageIds: waiting.map(m => m.id), words: wordsOf(waiting), to});
      waiting.forEach(m => translated.set(keyOf(m, to), reply.translations?.[m.id] || {same: true}));
    } catch (error) {
      retryAt = Date.now() + 30000;
      console.warn("Mingl translation", error?.code || "");
    } finally {
      waiting.forEach(m => asking.delete(keyOf(m, to)));
    }
    if (room.id === roomId) {
      const bottom = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 60;
      paintTranslations(wrap);
      if (bottom) wrap.scrollTop = wrap.scrollHeight;
    }
  }

  function repaint() {
    const wrap = byId("minglStandaloneMessages");
    if (!wrap) return;
    paintTranslations(wrap);
    translateRecent(wrap);
  }

  // ---------------------------------------------------------------- chat settings

  const agree = (name, yes) => call("setMinglHelper", {roomId: room.id, helper: name, on: yes});

  async function showSettings() {
    if (!await adult()) return;
    const other = app.nameOf(otherUid());
    const names = root.FLOQRI18n?.languageOptionsHtml?.(readLang()) || "";
    const tone = root.FLOQREmoji.get();
    const state = helper("botDee");
    const words = helper("translate");
    const wordsLine = words.on ? T("trLineOn", "On. Google Gemini translates messages sent from now on, and FLOQR keeps no copy of the translation. Either of you can turn it off.")
      : words.mine ? T("trLineWaiting", "{name} has been asked. Nothing goes to Google Gemini until {name} says yes too.", {name: other})
        : words.theirs ? T("trAskedYou", "{name} would like Google Gemini to translate this chat.", {name: other})
          : T("trLineOff", "Off. Nothing goes to Google Gemini until you both agree.");
    const botLine = state.on ? T("botLineOn", "On. It reads messages sent from now on, and answers when you write @Bot Dee. Either of you can turn it off.")
      : state.mine ? T("botLineWaiting", "{name} has been asked. BOT DEE sees nothing here until {name} says yes too.", {name: other})
        : state.theirs ? T("botLineAsked", "{name} would like BOT DEE here. It sees nothing until you say yes too.", {name: other})
          : T("botLineOff", "Off. BOT DEE sees nothing here until you both turn it on.");
    open(T("settings", "Chat settings"), `
      ${priv.settingsHtml(room, words.on || state.on)}
      <section class="mm-card"><label class="mm-switch"><span>${esc(T("translate", "Translate this chat"))}<small>${esc(wordsLine)}</small></span><input type="checkbox" role="switch" data-translate${words.mine ? " checked" : ""}></label>
        <label class="mm-inline"><span>${esc(T("iRead", "I read"))}</span><select data-lang>${names}</select></label>
        <label class="mm-switch"><span>${esc(T("original", "Show the original words"))}</span><input type="checkbox" role="switch" data-original${store.get("mingl.hideOriginal") === "1" ? "" : " checked"}></label></section>
      <section class="mm-card"><label class="mm-switch"><img class="mm-face" src="./images/botdee-chat-avatar.png" alt=""><span>${esc(T("botHere", "BOT DEE in this chat"))}<small>${esc(botLine)}</small></span><input type="checkbox" role="switch" data-bot${state.mine ? " checked" : ""}></label></section>
      <section class="mm-card"><h3>${esc(T("tone", "My emoji skin tone"))}</h3><div class="mm-tones">${Object.keys(root.FLOQREmoji.TONES).map(key => `<button type="button" data-tone="${key}" aria-pressed="${key === tone}" aria-label="${esc(app.T(...TONE_NAMES[key]))}">${root.FLOQREmoji.apply("👋", key)}</button>`).join("")}</div>
        <small>${esc(T("toneNote", "Used for every hand and person emoji you send in FLOQR. Never used for matches or ads."))}</small></section>`);
    priv.bindSettings(room, showSettings);
    const box = (selector, work) => dialog.querySelector(selector).addEventListener("change", async event => {
      const input = event.target;
      input.disabled = true;
      try { await work(input); } catch (error) { if (input.type === "checkbox") input.checked = !input.checked; note(errorText(error)); }
      input.disabled = false;
    });
    box("[data-translate]", async input => { await agree("translate", input.checked); dialog.close(); });
    box("[data-lang]", input => { store.set("mingl.readLang", input.value); tellLanguage(); repaint(); });
    box("[data-original]", input => { store.set("mingl.hideOriginal", input.checked ? "" : "1"); repaint(); });
    box("[data-bot]", async input => {
      if (input.checked && !state.mine) { input.checked = false; showBotNotice(other); return; }
      await agree("botDee", false);
      dialog.close();
    });
    click("[data-tone]", async b => {
      root.FLOQREmoji.set(b.dataset.tone);
      dialog.querySelectorAll("[data-tone]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      app.toneChanged();
      await app.db.collection("users").doc(app.uid()).set({languageSettings: {emojiSkinTone: b.dataset.tone}}, {merge: true});
    });
  }

  function showBotNotice(other) {
    open(T("botAskTitle", "Let BOT DEE into this chat?"), `
      <img class="mm-bot" src="./images/botdee-chat-avatar.png" alt="">
      <ul class="mm-points"><li>${esc(T("botPoint1", "It can read messages sent after you both say yes, never older ones."))}</li>
        <li>${esc(T("botPoint2", "Google Gemini processes them to write an answer. BOT DEE is an AI and can be wrong."))}</li>
        <li>${esc(T("botPoint3", "It starts only if {name} says yes too.", {name: other}))}</li>
        <li>${esc(T("botPoint4", "Either of you can turn it off at any time."))}</li></ul>
      <div class="mm-buttons"><button type="button" data-no>${esc(T("notNow", "Not now"))}</button><button type="button" class="primary" data-yes>${esc(T("agree", "I agree"))}</button></div>`, {back: showSettings});
    click("[data-no]", () => showSettings());
    click("[data-yes]", async () => { await agree("botDee", true); dialog.close(); });
  }

  /** After my message is saved: BOT DEE answers only when the message calls it. */
  async function sent(messageId, body) {
    if (!on || !messageId || !/@\s*bot[\s_-]*dee\b/i.test(body) || !helper("botDee").on) return;
    app.status(T("thinking", "BOT DEE is thinking…"));
    try {
      const roomId = room.id;
      // Only what was sent since BOT DEE was turned on; the server checks this again.
      const recent = rows.filter(m => m.id !== messageId && (m.createdAt?.toMillis?.() ?? 0) >= room.botDee.sinceMs && !m.deleteAfterRead).slice(-20);
      const reply = await call("askMinglBotDee", {roomId, messageId, recentIds: recent.map(m => m.id), words: {...wordsOf(recent), [messageId]: body}, lang: readLang()});
      if (reply.answer) await app.postBotDee(roomId, messageId, reply.answer);
      app.status(reply.ok ? "" : T("botNoAnswer", "BOT DEE has no answer for that one."));
    } catch (error) { app.status(errorText(error)); }
  }

  // ---------------------------------------------------------------- report

  function showReport(messageId) {
    const msg = rows.find(m => m.id === messageId);
    if (!msg || msg.unsent) return;
    const mineToDelete = (msg.senderUid === "botdee" || msg.viaBotDee) && msg.askedByUid === app.uid();
    open(T("report", "Report this message"), `
      <blockquote>${esc(String(msg.body || "").slice(0, 200))}</blockquote>
      <form><fieldset class="mm-reasons"><legend>${esc(T("reportWhy", "What is wrong?"))}</legend>${Object.entries(REASONS).map(([key, name], i) => `<label><input type="radio" name="reason" value="${key}"${i ? "" : " checked"}> ${esc(T(`reason.${key}`, name))}</label>`).join("")}</fieldset>
        <label class="mm-say">${esc(T("reportNote", "Anything we should know (optional)"))}<textarea name="note" maxlength="500" rows="2"></textarea></label>
        <p><small>${esc(T("reportPrivacy", "FLOQR staff will see this message and your note, not the rest of the chat. The other person is not told."))}</small></p>
        <div class="mm-buttons">${mineToDelete ? `<button type="button" data-delete>${esc(T("deleteAnswer", "Delete this answer"))}</button>` : ""}<button type="submit" class="primary">${esc(T("reportSend", "Send report"))}</button></div></form>`);
    click("[data-delete]", async () => { await app.db.collection("chatMessages").doc(messageId).delete(); dialog.close(); });
    const form = dialog.querySelector("form");
    form.addEventListener("submit", event => {
      event.preventDefault();
      run(form.querySelector("[type=submit]"), async () => {
        await call("reportMinglMessage", {messageId, words: wordsOf([msg])[messageId], reason: form.elements.reason.value, note: form.elements.note.value});
        form.remove();
        note(T("reportDone", "Thank you. FLOQR staff will look at it. In an emergency, call your local emergency number."));
      });
    });
  }

  // ---------------------------------------------------------------- start

  /** Once, before the chat page draws anything. */
  function attach(hooks) { app = hooks; }

  async function start() {
    const services = root.FLOQRFeatureServices;
    try {
      await services?.ensureLoaded?.({user: root.firebase.auth().currentUser});
      on = !!services?.canAccess?.("minglMessaging");
    } catch (_) { on = false; }
    if (!on) return;
    try { await refreshHome(); } catch (error) {
      if (error?.message === "age_restricted") { on = false; return; }
      needAge = error?.message === "age_required";
    }
    const button = byId("minglRinglBtn");
    button?.classList.remove("hidden");
    if (button) button.onclick = () => showRingls();
    if (app.openRoom()) roomOpened(app.openRoom()); // opened by a link before we knew the feature is on
    byId("minglChatSettingsBtn").onclick = showSettings;
    byId("minglBotDeeAsk").onclick = () => app.addToDraft("@Bot Dee ");
    byId("minglBackupOffer").onclick = event => {
      const {choice} = event.target.dataset;
      if (!choice) return;
      byId("minglBackupOffer").classList.add("hidden");
      if (choice === "no") store.set("mingl.noBackup", "1");
      else priv.showBackup(showSettings);
    };
    byId("minglTranslateOffer").onclick = async event => {
      const {choice} = event.target.dataset;
      if (!choice) return;
      byId("minglTranslateOffer").classList.add("hidden");
      if (choice === "no") { store.set(`mingl.noOffer.${room.id}`, "1"); return; }
      if (!await adult()) return;
      agree("translate", true).catch(error => app.status(errorText(error)));
    };
    const params = new URLSearchParams(root.location.search);
    if (params.get("ringl")) showRingls(params.get("ringl"));
    else if (params.get("ringls")) showRingls();
  }

  /** The words of a message FLOQR itself wrote, in the reader's language. */
  function systemText(msg) {
    const key = String(msg.systemKey || "");
    return key.startsWith("mm.") ? app.T(key, msg.body || "", {name: msg.systemName || "", time: msg.systemTime || ""}) : msg.body || "";
  }

  const ui = {open, note, run, click, dialog: () => dialog};
  root.FLOQRMinglMessaging = {attach, start, roomOpened, roomClosed, rendered, sent, systemText, ui};
})(window);
