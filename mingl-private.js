/* Private Mingl chats in the browser (feature key "minglPrivate", ADR 0067). mingl-chat-app.js owns the chat and calls in here.
 *   storage     this browser's keys and opened messages, locked in IndexedDB with a key the browser won't hand out
 *   messages    lock before sending, open after receiving, send again what a new phone could not open
 *   screens     Private in Chat settings: safety code, backup (passkey or recovery key), phones and computers, own copy
 * The locking itself is in mingl-private-core.js. */
(function (root) {
  "use strict";
  const core = root.FLOQRMinglPrivateCore;
  const doc = root.document;
  const NOTES_MAX = 20;

  let app = null;        // hooks of mingl-chat-app.js
  let ui = null;         // the dialog of mingl-messaging.js
  let engine = null;
  let api = null;
  let uid = "";
  let state = "off";     // off | starting | ready | unsupported | failed
  let started = null;
  let backup = {on: false, exists: false, ways: [], keyId: ""};
  let roomId = "";
  const files = new Map(); // opened pictures and videos of this tab: message id -> object URL

  const T = (key, fallback, vars) => app.T(`mm.${key}`, fallback, vars);
  const esc = value => app.esc(value);

  // ---------------------------------------------------------------- storage

  const ask = request => new Promise((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const dbName = who => `floqr-mingl-private-${who}`;

  async function openStore(who) {
    const opening = root.indexedDB.open(dbName(who), 1);
    opening.onupgradeneeded = () => { opening.result.createObjectStore("rows"); opening.result.createObjectStore("keys"); };
    const db = await ask(opening);
    const store = (name, mode = "readonly") => db.transaction(name, mode).objectStore(name);
    let key = await ask(store("keys").get("main"));
    if (!key) {
      const made = await crypto.subtle.generateKey({name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]); // can be used here, never read out
      const tx = db.transaction("keys", "readwrite");
      const keys = tx.objectStore("keys");
      const there = await ask(keys.get("main")); // another tab may have been first
      if (!there) keys.put(made, "main");
      key = there || made;
    }
    const aad = name => new TextEncoder().encode(name);
    const lock = async (name, value) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      return {iv, data: await crypto.subtle.encrypt({name: "AES-GCM", iv, additionalData: aad(name)}, key, new TextEncoder().encode(JSON.stringify(value)))};
    };
    const unlock = async (name, row) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: "AES-GCM", iv: row.iv, additionalData: aad(name)}, key, row.data)));
    return {
      async get(name) {
        const row = await ask(store("rows").get(name));
        return row ? unlock(name, row) : undefined;
      },
      async list(prefix) {
        const range = IDBKeyRange.bound(prefix, `${prefix}\uffff`);
        const rows = store("rows");
        const [names, values] = await Promise.all([ask(rows.getAllKeys(range)), ask(rows.getAll(range))]);
        return Promise.all(names.map(async (name, i) => [name, await unlock(name, values[i])]));
      },
      async write(list) {
        const ready = await Promise.all(list.map(async ([name, value]) => [name, value === null ? null : await lock(name, value)]));
        const tx = db.transaction("rows", "readwrite", {durability: "strict"});
        const rows = tx.objectStore("rows");
        ready.forEach(([name, row]) => { if (row) rows.put(row, name); else rows.delete(name); });
        await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error); });
      },
      close: () => db.close()
    };
  }

  let queue = Promise.resolve();
  function lock(name, work) {
    if (root.navigator.locks) return root.navigator.locks.request(`${name}-${uid}`, work);
    const run = queue.then(work); // an old browser without locks between tabs
    queue = run.catch(() => {});
    return run;
  }

  // ---------------------------------------------------------------- start

  let store = null;
  async function begin() {
    if (!core || !root.indexedDB || !await core.supported()) { state = "unsupported"; return; }
    store = await openStore(uid);
    api = core.apiFrom(async (name, data) => (await root.firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {});
    engine = core.createEngine({mls: root.FLOQRMls, store, api, uid, lock});
    await engine.start();
    await loadBackup();
    state = "ready";
    root.navigator.storage?.persist?.().catch(() => {});
    engine.backUp().catch(() => {});
  }

  /** Once per page, for a signed-in patron with the feature. Never throws. */
  function start(hooks, dialog) {
    app = hooks;
    ui = dialog;
    if (started) return started;
    if (!["minglPrivate", "minglMessaging"].every(key => root.FLOQRFeatureServices?.canAccess?.(key))) return Promise.resolve();
    uid = app.uid();
    return tryStart();
  }
  let triedAtMs = 0;
  function tryStart() {
    state = "starting";
    triedAtMs = Date.now();
    started = begin().catch(error => { state = "failed"; console.warn("Private chats", error?.code || error?.name || ""); });
    return started;
  }
  /** Ready, or tried again: the first try fails without a connection, or before the 18+ question is answered. */
  const settled = () => (state === "failed" && Date.now() - triedAtMs > 3000 ? tryStart() : started);
  const on = () => state !== "off";

  async function loadBackup() {
    const [mine, theirs] = await Promise.all([engine.backupState(), api.backup()]);
    backup = {on: mine.on && theirs.on, exists: theirs.on, ways: theirs.ways, keyId: theirs.keyId};
  }

  // ---------------------------------------------------------------- messages

  const locked = new Set(); // chats this phone has seen turn private, before the page's own list catches up
  const isPrivate = room => !!room?.private || locked.has(room?.id);

  /** Join the chat's group. False when the other person can't use private chats yet: then it stays an ordinary chat. */
  async function join(id) {
    try {
      const at = await engine.prepare(id);
      locked.add(id);
      await note(id, at.notices);
      return at;
    } catch (error) {
      if (/other_not_ready/.test(error?.message || "")) return false;
      throw error;
    }
  }
  /** Must the next message in this chat be locked? */
  async function locks(room) {
    if (isPrivate(room)) return true;
    if (!on()) return false;
    await settled();
    return state === "ready" && !!await join(room.id);
  }

  /** Notices about new phones stay on this device and show between the messages. */
  async function note(id, notices) {
    if (!notices?.length) return;
    const list = await store.get(`notes:${id}`) || [];
    notices.forEach(n => list.push({atMs: Date.now(), uid: n.uid}));
    await store.write([[`notes:${id}`, list.slice(-NOTES_MAX)]]);
  }

  const writeAgain = (id, sealed) => app.db.collection("chatMessages").doc(id).update({sealed, updatedAt: root.firebase.firestore.FieldValue.serverTimestamp()});

  /** A chat was opened: join its group (the first one makes it private) and send again what was asked for. */
  async function roomOpened(id) {
    roomId = id;
    if (!on()) return;
    await settled();
    if (state !== "ready") return;
    try {
      const at = await join(id);
      if (at && at.resend) await answerAgain(id);
    } catch (error) { console.warn("Private chat", error?.code || error?.name || ""); }
  }
  async function answerAgain(id) {
    if (state !== "ready") return;
    const {notices} = await engine.answerResends(id, writeAgain);
    await note(id, notices);
  }

  function lineFor(status) {
    if (state === "unsupported") return T("privUpdate", "This browser is too old to open private messages. Please update it.");
    if (state === "starting") return T("loading", "Loading…");
    if (status === "failed") return T("privFailed", "This message can't be shown, because it isn't genuine.");
    if (status === "waiting") {
      return backup.exists && !backup.on ? T("privLockedOld", "An older private message. Open your backup in Chat settings to read it.")
        : T("privWaiting", "Waiting for this message. It arrives when the other person next opens this chat.");
    }
    return T("privClosed", "This private message can't be opened here right now.");
  }

  /** The rows the chat draws: locked ones opened, and notices about new phones added. */
  async function openRows(id, rows) {
    const locked = rows.filter(m => m.sealed && !m.unsent);
    if (!locked.length && !on()) return rows;
    await settled();
    let results = {};
    let notes = [];
    if (state === "ready") {
      try {
        const oldestFirst = [...locked].sort((a, b) => (a.createdAt?.toMillis?.() ?? Infinity) - (b.createdAt?.toMillis?.() ?? Infinity) || 0);
        if (oldestFirst.length) {
          const done = await engine.open(id, oldestFirst);
          results = done.results;
          await note(id, done.notices);
        }
        await engine.markOpened(rows.filter(m => m.sealed && m.senderUid === uid && Object.keys(m.readBy || {}).some(who => who !== uid)).map(m => m.id));
        const gone = rows.filter(m => m.unsent || m.deletedAfterRead).map(m => m.id);
        if (gone.length) await engine.forget(gone);
        notes = await store.get(`notes:${id}`) || [];
        engine.backUp().catch(() => {});
      } catch (error) { console.warn("Private messages", error?.code || error?.name || ""); }
    }
    const out = rows.map(m => {
      if (!m.sealed || m.unsent) return m;
      const {status, payload} = results[m.id] || {};
      if (status !== "open") return {...m, body: lineFor(status), notOpened: true};
      return {...m, body: String(payload.body || ""), emojiEffect: payload.emojiEffect || "", media: payload.media || null, viaBotDee: payload.botDee === true};
    });
    notes.forEach((n, i) => out.push({
      id: `note_${i}_${n.atMs}`, senderUid: "system", messageType: "system", systemKey: "mm.privNewPhone", systemName: n.uid === uid ? T("you", "You") : app.nameOf(n.uid),
      body: "New phone or computer", createdAt: {toMillis: () => n.atMs, toDate: () => new Date(n.atMs), seconds: n.atMs / 1000}
    }));
    return out;
  }

  /** Calls (mingl-calls.js): the key both phones make for one call. Null when this chat or browser can't be private. */
  async function callKey(id, callId) {
    await settled();
    if (state !== "ready" || !await join(id)) return null;
    const made = await engine.callKey(id, callId);
    await note(id, made.notices);
    return made;
  }

  /** What to store for a private message instead of its words. `file` is a picture or video that is locked first. */
  async function lockMessage(id, messageId, {body = "", emojiEffect = "", file = null, media = null, botDee = false, rev = 0}, upload) {
    await settled();
    if (state !== "ready") throw new Error(lineFor());
    let sent = media;
    if (file) {
      const {data, open} = await core.sealFile(new Uint8Array(await file.arrayBuffer()));
      sent = {...await upload(new Blob([data], {type: "application/octet-stream"})), open, mime: file.type, type: file.type.startsWith("video/") ? "video" : "image", name: file.name};
    }
    const payload = {body, ...(emojiEffect ? {emojiEffect} : {}), ...(sent ? {media: sent} : {}), ...(botDee ? {botDee: true} : {})};
    const {sealed, notices} = await engine.seal(id, {id: messageId, rev, payload});
    await note(id, notices);
    engine.backUp().catch(() => {});
    return {sealed, body: ""};
  }

  /** Fill in locked pictures and videos after the messages are drawn. */
  function showMedia(rows, wrap) {
    rows.filter(m => m.media && !m.unsent).forEach(async m => {
      const slot = [...wrap.children].find(n => n.dataset.messageId === m.id)?.querySelector("[data-locked-media]");
      if (!slot) return;
      try {
        if (!files.has(m.id)) {
          const response = await fetch(m.media.url);
          if (!response.ok) throw new Error("missing");
          const plain = await core.openFile(new Uint8Array(await response.arrayBuffer()), m.media.open);
          const mime = /^(image\/(jpeg|png|gif|webp|avif|heic|heif)|video\/[\w.+-]+)$/.test(m.media.mime) ? m.media.mime : "application/octet-stream";
          files.set(m.id, URL.createObjectURL(new Blob([plain], {type: mime})));
        }
        slot.src = files.get(m.id);
      } catch (_) { slot.replaceWith(Object.assign(doc.createElement("em"), {textContent: T("privNoFile", "This picture or video can't be opened.")})); }
    });
  }

  /** The newest words of each private chat, for the chat list. They never leave this device. */
  async function previews() {
    if (state !== "ready") return {};
    const out = {};
    for (const m of await engine.exportAll()) if (!out[m.roomId] || out[m.roomId].atMs < m.atMs) out[m.roomId] = {atMs: m.atMs, body: m.payload.body || ""};
    return Object.fromEntries(Object.entries(out).map(([id, m]) => [id, m.body.slice(0, 80)]));
  }

  // ---------------------------------------------------------------- passkey

  /** A passkey gives this site a secret only it can make again. The secret never leaves this page. */
  async function passkeySecret(salt, credentialId) {
    const prf = {eval: {first: salt}};
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const read = async id => {
      const got = await root.navigator.credentials.get({publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)), userVerification: "required", allowCredentials: [{type: "public-key", id}], extensions: {prf}
      }});
      return got.getClientExtensionResults().prf?.results?.first;
    };
    if (credentialId) return {credentialId, secret: await read(core.bytes(credentialId.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - credentialId.length % 4) % 4)))};
    const user = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`floqr mingl private ${uid}`)));
    const made = await root.navigator.credentials.create({publicKey: {
      challenge, rp: {name: "FLOQR"}, user: {id: user, name: "FLOQR private chats", displayName: "FLOQR private chats"},
      pubKeyCredParams: [{type: "public-key", alg: -7}, {type: "public-key", alg: -257}],
      authenticatorSelection: {residentKey: "preferred", userVerification: "required"}, extensions: {prf}
    }});
    const results = made.getClientExtensionResults().prf;
    const secret = results?.results?.first || (results?.enabled ? await read(made.rawId) : null);
    return {credentialId: core.b64url(new Uint8Array(made.rawId)), secret};
  }

  // ---------------------------------------------------------------- screens

  const row = (attr, name, line) => `<button type="button" class="mm-row" ${attr}><span>${esc(name)}${line ? `<small>${esc(line)}</small>` : ""}</span></button>`;

  /** The Private part of Chat settings. */
  function settingsHtml(room, helpersOn) {
    if (!on() || !isPrivate(room)) return "";
    const line = helpersOn ? T("privLineShared", "Messages are locked on your phones. While translation or BOT DEE is on, new ones also go to Google Gemini for that job.")
      : T("privLine", "Only the two of you can read new messages. FLOQR can't.");
    return `<section class="mm-card"><h3>${esc(T("priv", "Private"))}</h3><p><small>${esc(state === "ready" ? line : lineFor())}</small></p>
      ${state === "ready" ? `${row("data-priv-backup", T("privBackup", "Get my chats back on a new phone"), backup.on ? T("privBackupOn", "On") : backup.exists ? T("privBackupClosed", "Your backup isn't open on this device yet") : T("privBackupOff", "Off. If you lose this phone, you lose these chats"))}
      ${row("data-priv-code", T("privCode", "Check who can read this chat"), "")}${row("data-priv-devices", T("privDevices", "My phones and computers"), "")}${row("data-priv-copy", T("privCopy", "Save a copy of my private chats"), "")}` : ""}</section>`;
  }
  function bindSettings(room, back) {
    ui.click("[data-priv-backup]", () => showBackup(back));
    ui.click("[data-priv-code]", () => showCode(room, back));
    ui.click("[data-priv-devices]", () => showDevices(back));
    ui.click("[data-priv-copy]", async () => {
      const mine = (await engine.exportAll()).sort((a, b) => a.atMs - b.atMs).map(m => ({
        chatWith: app.rooms().find(r => r.id === m.roomId)?.name || "", from: m.senderUid === uid ? T("you", "You") : app.nameOf(m.senderUid), seenAt: new Date(m.atMs).toISOString(),
        text: m.payload.body || "", file: m.payload.media?.name || ""
      }));
      const url = URL.createObjectURL(new Blob([JSON.stringify(mine, null, 2)], {type: "application/json"}));
      Object.assign(doc.createElement("a"), {href: url, download: "floqr-private-chats.json"}).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      ui.note(T("privCopyDone", "Saved on this device. Anyone who has that file can read it."));
    });
  }

  async function showCode(room, back) {
    const code = await engine.safetyCode(room.id);
    ui.open(T("privCode", "Check who can read this chat"), `<p>${esc(T("privCodeHow", "Compare these numbers with {name}, in person or on a call. If they match on both phones, nobody else is in this chat. They change when one of you uses a new phone.", {name: app.nameOf((room.participants || []).find(p => p !== uid))}))}</p>
      <p class="mm-safety" dir="ltr">${code.split(" ").map(n => `<span>${n}</span>`).join("")}</p>`, {back});
  }

  async function showDevices(back) {
    const {deviceId, devices} = await engine.start();
    const when = ms => new Date(ms).toLocaleDateString();
    ui.open(T("privDevices", "My phones and computers"), `<p>${esc(T("privDevicesHow", "These can read your new private messages. Remove any you don't use or don't know."))}</p>
      <div class="mm-list">${devices.sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs).map(d => `<div class="mm-person"><span class="mm-who"><strong>${esc(d.deviceId === deviceId ? T("privThis", "This one") : T("privAdded", "Added {date}", {date: when(d.addedAtMs)}))}</strong><small>${esc(T("privUsed", "Last used {date}", {date: when(d.lastSeenAtMs)}))}</small></span>
        <button type="button" data-drop="${esc(d.deviceId)}">${esc(T("remove", "Remove"))}</button></div>`).join("")}</div>`, {back});
    ui.click("[data-drop]", async b => {
      const own = b.dataset.drop === deviceId;
      if (!b.dataset.sure) {
        b.dataset.sure = "1";
        b.textContent = T("privSure", "Yes, remove");
        if (own) ui.note(backup.on ? T("privDropOwn", "This deletes your private chats from this device. Your backup keeps them.") : T("privDropOwnLost", "This deletes your private chats from this device. You have no backup, so they will be gone."));
        return;
      }
      await api.removeDevice({deviceId: b.dataset.drop});
      if (!own) { await showDevices(back); return; }
      store.close();
      await ask(root.indexedDB.deleteDatabase(dbName(uid)));
      root.location.reload();
    });
  }

  async function add(kind) {
    if (kind === "recovery") {
      const key = core.newRecoveryKey();
      ui.open(T("privKeyTitle", "Your recovery key"), `<p>${esc(T("privKeyHow", "Print it or write it down, and keep it somewhere safe. FLOQR can't see it and can't replace it."))}</p>
        <p class="mm-safety mm-key" dir="ltr">${key.split("-").map(n => `<span>${n}</span>`).join("")}</p>
        <div class="mm-buttons"><button type="button" data-print>${esc(T("privPrint", "Print"))}</button><button type="button" class="primary" data-kept>${esc(T("privKept", "I have saved it"))}</button></div>`, {back: () => showBackup()});
      ui.click("[data-print]", () => root.print());
      ui.click("[data-kept]", async () => { await engine.addWay({kind, secret: core.readRecoveryKey(key)}); await finish(); });
      return;
    }
    const salt = crypto.getRandomValues(new Uint8Array(32));
    let made;
    try { made = await passkeySecret(salt); } catch (error) {
      if (error?.name === "NotAllowedError") return; // closed by the patron
      made = {};
    }
    if (!made.secret) { ui.note(T("privNoPasskey", "A passkey on this device can't do this yet. Please use a recovery key.")); return; }
    await engine.addWay({kind, credentialId: made.credentialId, salt, secret: new Uint8Array(made.secret)});
    await finish();
  }
  async function finish() {
    await engine.backUp();
    await loadBackup();
    await showBackup();
    ui.note(T("privBackupDone", "Done. Your private chats can come back on a new phone."));
  }

  async function showBackup(back = settingsBack) {
    settingsBack = back;
    await loadBackup();
    const title = T("privBackup", "Get my chats back on a new phone");
    const buttons = `<div class="mm-buttons"><button type="button" data-add="recovery">${esc(T("privNewKey", "Make a recovery key"))}</button><button type="button" class="primary" data-add="passkey">${esc(T("privUsePasskey", "Use a passkey"))}</button></div>`;
    if (!backup.exists || backup.on) {
      const kinds = backup.ways.map(w => `<li>${esc(w.kind === "passkey" ? T("privPasskey", "Passkey") : T("privKeyTitle", "Your recovery key"))} <small>${esc(new Date(w.addedAtMs).toLocaleDateString())}</small></li>`).join("");
      ui.open(title, `<p>${esc(backup.on ? T("privBackupIs", "On. Any one of these opens your chats on a new phone:") : T("privBackupWhy", "FLOQR keeps a locked copy that only you can open, with your face, fingerprint or PIN, or with a key you print. Without it, losing this phone means losing these chats."))}</p>
        ${kinds ? `<ul class="mm-points">${kinds}</ul>` : ""}${backup.on ? `<p><small>${esc(T("privBackupBoth", "Two ways are safer than one. A new recovery key replaces the old one."))}</small></p>` : ""}${buttons}`, {back});
      ui.click("[data-add]", b => add(b.dataset.add));
      return;
    }
    const passkeys = backup.ways.filter(w => w.kind === "passkey");
    const recovery = backup.ways.find(w => w.kind === "recovery");
    ui.open(title, `<p>${esc(T("privOpenHow", "You have a locked backup from another phone. Open it to see your older private messages here."))}</p>
      ${passkeys.length ? `<div class="mm-buttons"><button type="button" class="primary" data-passkey>${esc(T("privOpenPasskey", "Open with my passkey"))}</button></div>` : ""}
      ${recovery ? `<form><label class="mm-say">${esc(T("privKeyTitle", "Your recovery key"))}<input id="mmRecovery" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60" dir="ltr"></label><div class="mm-buttons"><button type="submit">${esc(T("open", "Open"))}</button></div></form>` : ""}
      <button type="button" class="mm-row" data-lost><span>${esc(T("privLost", "I have lost them"))}<small>${esc(T("privLostNote", "Deletes the old backup. Those messages can't come back."))}</small></span></button>`, {back});
    const opened = async ok => {
      if (!ok) { ui.note(T("privWrong", "That isn't the right one. Check it and try again.")); return; }
      await engine.backUp();
      await loadBackup();
      app.redraw();
      await showBackup();
      ui.note(T("privOpened", "Your older messages are back."));
    };
    ui.click("[data-passkey]", async () => {
      for (const way of passkeys) {
        let made = null;
        try { made = await passkeySecret(core.bytes(way.salt), way.credentialId); } catch (error) { if (passkeys.length === 1 && error?.name !== "NotAllowedError") throw error; }
        if (made?.secret && await engine.unlockWith(way, backup.keyId, new Uint8Array(made.secret))) { await opened(true); return; }
      }
      await opened(false);
    });
    ui.dialog().querySelector("form")?.addEventListener("submit", event => {
      event.preventDefault();
      ui.run(event.target.querySelector("button"), async () => {
        const secret = core.readRecoveryKey(doc.getElementById("mmRecovery").value);
        await opened(!!secret && await engine.unlockWith(recovery, backup.keyId, secret));
      });
    });
    ui.click("[data-lost]", async b => {
      if (!b.dataset.sure) { b.dataset.sure = "1"; b.querySelector("span").firstChild.textContent = T("privLostSure", "Yes, delete my old backup"); return; }
      await api.resetBackup({confirm: "delete-my-backup"});
      await loadBackup();
      await showBackup();
    });
  }
  let settingsBack = null;

  root.FLOQRMinglPrivate = {
    start, on, isPrivate, locks, callKey, roomOpened, askedAgain: () => { if (roomId) answerAgain(roomId).catch(() => {}); },
    openRows, lockMessage, showMedia, previews, settingsHtml, bindSettings, needsBackup: () => state === "ready" && !backup.on, hasLockedBackup: () => backup.exists && !backup.on, showBackup
  };
})(window);
