/* Mingl messaging, phase 1 — callables. Feature key "minglMessaging" (Off by default), 18+.
 *   ringlHome / changeRinglCode / findRingl / saveRingl / sendDirectRingl / answerDirectRingl   Ringl Codes
 *   setMinglHelper                               a yes or no to translation or BOT DEE in one chat; on only while both say yes
 *   translateMinglMessages                       text translation; no copy is stored or logged
 *   askMinglBotDee                               BOT DEE answers one message
 *   reportMinglMessage                           always open to a signed-in member of the chat
 *   listMinglReports / resolveMinglReport        Master Admin; each opening and decision is in the audit log
 * Deploy tag: [firebase-deploy-mingl-messaging]. Pure rules: ./mingl-messaging-core.js. ADR: docs/adr/0066-mingl-messaging.md */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const mm = require("./mingl-messaging-core");
const tr = require("./translate-core");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB"};
const AI_OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "512MiB", secrets: [GEMINI_API_KEY]};
const {FieldValue, Timestamp} = admin.firestore;

const db = () => admin.firestore();
const col = name => db().collection(name);
const ai = () => require("./translate-functions").__translateHelpers;
const rooms = () => require("./botdee-session-store");
const NOT_FOUND = () => new HttpsError("not-found", "ringl_not_found");

async function assertAccess(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to use Mingl.");
  await audit.assertFeatureAccess(request.auth, mm.FEATURE_KEY, request);
  await require("./age-gate-functions").__ageGateHelpers.assertAdult(request.auth.uid);
  return request.auth.uid;
}

async function throttle(uid, kind, nowMs) {
  const limit = mm.LIMITS[kind];
  const ref = col(mm.THROTTLE).doc(`${uid}_${kind}`);
  const ok = await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = mm.rateVerdict(snap.exists ? snap.data() : null, limit, nowMs);
    if (next.ok) tx.set(ref, {...next.row, uid, expireAt: Timestamp.fromMillis(next.row.startMs + limit.windowMs)});
    return next.ok;
  });
  if (!ok) throw new HttpsError("resource-exhausted", "too_many_tries");
}

async function profiles(...uids) {
  const snaps = await db().getAll(...uids.map(uid => col("users").doc(uid)));
  return snaps.map(s => (s.exists ? s.data() || {} : {}));
}

// ---------------------------------------------------------------- Ringl Codes

/** The patron's codes; the number code is made on first use and never expires. */
async function ensureSettings(uid) {
  const ref = col(mm.SETTINGS).doc(uid);
  const snap = await ref.get();
  if (snap.exists && snap.data().numberKey) return snap.data();
  return writeNumberCode(uid);
}

/** A fresh number code. The old one stops working in the same step. */
async function writeNumberCode(uid, {replace = false} = {}) {
  const ref = col(mm.SETTINGS).doc(uid);
  for (let i = 0; i < 6; i += 1) {
    const code = mm.parseCode(mm.newNumberCode());
    const codeRef = col(mm.CODES).doc(code.key);
    const row = await db().runTransaction(async tx => {
      const [mine, taken] = await Promise.all([tx.get(ref), tx.get(codeRef)]);
      const have = mine.exists ? mine.data() : {};
      if (have.numberKey && !replace) return have;
      if (taken.exists) return null;
      if (have.numberKey) tx.delete(col(mm.CODES).doc(have.numberKey));
      const next = {...have, uid, open: have.open !== false, number: code.display, numberKey: code.key, updatedAtMs: Date.now()};
      tx.set(codeRef, {uid, kind: "number", display: code.display, createdAtMs: Date.now()});
      tx.set(ref, next);
      return next;
    });
    if (row) return row;
  }
  throw new HttpsError("unavailable", "try_again");
}

function publicSettings(row, chosenOpen) {
  return {number: row.number || "", chosen: row.chosen || "", open: row.open !== false, chosenOpen};
}

/** Who a code belongs to, for this caller. A closed, blocked, unknown or own code gives the same answer as no code. */
async function resolveCode(parsed, uid) {
  if (!parsed) throw NOT_FOUND();
  const snap = await col(mm.CODES).doc(parsed.key).get();
  const owner = snap.exists ? String(snap.data().uid || "") : "";
  if (owner && owner === uid) throw new HttpsError("failed-precondition", "own_code");
  if (!owner) throw NOT_FOUND();
  const [settings, blocked] = await Promise.all([col(mm.SETTINGS).doc(owner).get(), rooms().isBlockedPair(uid, owner)]);
  if (blocked || !settings.exists || settings.data().open === false) throw NOT_FOUND();
  return {owner, display: snap.data().display || parsed.display, key: parsed.key};
}

async function savedList(uid) {
  const snap = await col(mm.SAVED).where("uid", "==", uid).limit(mm.MAX_SAVED).get();
  const out = [];
  for (const d of snap.docs) {
    const row = d.data();
    try {
      const {owner, display} = await resolveCode({key: row.codeKey}, uid);
      const [user] = await profiles(owner);
      out.push({id: d.id, code: display, person: mm.personCard(owner, user), savedAtMs: row.savedAtMs || 0});
    } catch (_) {
      out.push({id: d.id, code: "", gone: true, savedAtMs: row.savedAtMs || 0}); // the code was changed or turned off
    }
  }
  return out.sort((a, b) => b.savedAtMs - a.savedAtMs);
}

async function incomingList(uid, nowMs) {
  const snap = await col(mm.REQUESTS).where("toUid", "==", uid).limit(100).get();
  const out = [];
  for (const d of snap.docs) {
    const row = d.data();
    if (mm.millis(row.expireAt) <= nowMs) continue;
    const conn = await col("minglConnections").doc(d.id).get();
    if (mm.ringlState(conn.exists ? conn.data() : null, uid, nowMs) !== "received") continue;
    const [user] = await profiles(row.fromUid);
    out.push({connectionId: d.id, person: mm.personCard(row.fromUid, user), text: row.text || "", createdAtMs: row.createdAtMs || 0});
  }
  return out.sort((a, b) => b.createdAtMs - a.createdAtMs);
}

exports.ringlHome = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  const [settings, feature, saved, incoming] = await Promise.all([
    ensureSettings(uid), audit.loadFeature(mm.FEATURE_KEY), savedList(uid), incomingList(uid, Date.now())
  ]);
  return {...publicSettings(settings, mm.chosenCodesOpen(feature)), saved, incoming};
});

exports.changeRinglCode = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  await throttle(uid, "change", Date.now());
  const chosenOpen = mm.chosenCodesOpen(await audit.loadFeature(mm.FEATURE_KEY));
  const action = String(request.data?.action || "");
  await ensureSettings(uid);
  const ref = col(mm.SETTINGS).doc(uid);
  if (action === "newNumber") return publicSettings(await writeNumberCode(uid, {replace: true}), chosenOpen);
  if (action === "open") {
    await ref.update({open: request.data?.value === true, updatedAtMs: Date.now()});
  } else if (action === "setChosen") {
    if (!chosenOpen) throw new HttpsError("failed-precondition", "code_subscription");
    const parsed = mm.parseCode(request.data?.code);
    const block = mm.chosenCodeBlock(parsed);
    if (block) throw new HttpsError("invalid-argument", block);
    const codeRef = col(mm.CODES).doc(parsed.key);
    await db().runTransaction(async tx => {
      const [mine, taken] = await Promise.all([tx.get(ref), tx.get(codeRef)]);
      if (taken.exists && taken.data().uid !== uid) throw new HttpsError("already-exists", "code_taken");
      const old = mine.data().chosenKey;
      if (old && old !== parsed.key) tx.delete(col(mm.CODES).doc(old));
      tx.set(codeRef, {uid, kind: "chosen", display: parsed.display, createdAtMs: Date.now()});
      tx.update(ref, {chosen: parsed.display, chosenKey: parsed.key, updatedAtMs: Date.now()});
    });
  } else if (action === "removeChosen") {
    await db().runTransaction(async tx => {
      const mine = await tx.get(ref);
      const old = mine.data().chosenKey;
      if (old) tx.delete(col(mm.CODES).doc(old));
      tx.update(ref, {chosen: FieldValue.delete(), chosenKey: FieldValue.delete(), updatedAtMs: Date.now()});
    });
  } else {
    throw new HttpsError("invalid-argument", "bad_action");
  }
  return publicSettings((await ref.get()).data(), chosenOpen);
});

async function lookUp(request, uid, nowMs) {
  await throttle(uid, "find", nowMs);
  const parsed = mm.parseCode(request.data?.code);
  if (mm.isBotDeeCode(parsed)) return {botDee: true};
  return resolveCode(parsed, uid);
}

exports.findRingl = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  const found = await lookUp(request, uid, nowMs);
  if (found.botDee) return {botDee: true};
  const id = mm.pairId(uid, found.owner);
  const [[user], conn, saved] = await Promise.all([
    profiles(found.owner), col("minglConnections").doc(id).get(), col(mm.SAVED).doc(`${uid}_${found.owner}`).get()
  ]);
  const state = mm.ringlState(conn.exists ? conn.data() : null, uid, nowMs);
  return {
    code: found.display, person: mm.personCard(found.owner, user), saved: saved.exists,
    state: state === "wait" ? "sent" : state, connectionId: id, roomId: state === "mutual" ? `mingl_${id}` : ""
  };
});

exports.saveRingl = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  if (request.data?.removeId) {
    const ref = col(mm.SAVED).doc(mm.text(request.data.removeId, 300).replace(/\//g, ""));
    const snap = await ref.get();
    if (snap.exists && snap.data().uid === uid) await ref.delete();
    return {ok: true};
  }
  const found = await lookUp(request, uid, Date.now());
  if (found.botDee) return {botDee: true};
  const count = await col(mm.SAVED).where("uid", "==", uid).count().get();
  if (count.data().count >= mm.MAX_SAVED) throw new HttpsError("failed-precondition", "saved_full");
  await col(mm.SAVED).doc(`${uid}_${found.owner}`).set({uid, targetUid: found.owner, codeKey: found.key, savedAtMs: Date.now()});
  return {ok: true};
});

/** Ask the owner of a code to Mingl, with an optional short message. Accepting makes the match; nothing opens before that. */
exports.sendDirectRingl = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  const nowMs = Date.now();
  const found = await lookUp(request, uid, nowMs);
  if (found.botDee) return {botDee: true};
  await throttle(uid, "send", nowMs);
  const id = mm.pairId(uid, found.owner);
  const connRef = col("minglConnections").doc(id);
  const requestRef = col(mm.REQUESTS).doc(id);
  const [me, them] = await profiles(uid, found.owner);
  const mine = mm.personCard(uid, me);
  const theirs = mm.personCard(found.owner, them);
  const state = await db().runTransaction(async tx => {
    const conn = await tx.get(connRef);
    const now = mm.ringlState(conn.exists ? conn.data() : null, uid, nowMs);
    if (now === "not_found") throw NOT_FOUND();
    if (now !== "none") return now;
    tx.set(connRef, {
      connectionId: id, participants: [uid, found.owner], requestedBy: uid, requestedTo: found.owner, status: "pending", source: "ringl",
      userSummaries: {
        [uid]: {displayName: mine.displayName, photoURL: mine.photoURL},
        [found.owner]: {displayName: theirs.displayName, photoURL: theirs.photoURL}
      },
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    });
    const expireAt = Timestamp.fromMillis(nowMs + mm.REQUEST_TTL_MS);
    tx.set(requestRef, {fromUid: uid, toUid: found.owner, text: mm.text(request.data?.text, mm.MAX_TEXT), createdAtMs: nowMs, expireAt});
    tx.set(col("inboxNotifications").doc(), {
      recipientUid: found.owner, createdByUid: uid, type: "directRingl", title: `Direct Ringl from ${mine.displayName}`,
      body: "Open Mingl Chat to accept or decline.", connectionId: id, link: "./mingl-chat.html?ringls=1", read: false,
      createdAt: FieldValue.serverTimestamp(), expireAt
    });
    return "new";
  });
  return {state: state === "wait" ? "sent" : state, person: theirs, roomId: state === "mutual" ? `mingl_${id}` : "", connectionId: id};
});

exports.answerDirectRingl = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  const id = mm.text(request.data?.connectionId, 300);
  if (!id || id.includes("/")) throw new HttpsError("invalid-argument", "bad_request");
  const accept = request.data?.accept === true;
  const connRef = col("minglConnections").doc(id);
  const requestRef = col(mm.REQUESTS).doc(id);
  const roomId = `mingl_${id}`;
  return db().runTransaction(async tx => {
    const [connSnap, reqSnap] = await Promise.all([tx.get(connRef), tx.get(requestRef)]);
    const conn = connSnap.exists ? connSnap.data() : null;
    if (conn && accept && conn.status === "mutual" && conn.participants?.includes(uid)) return {state: "mutual", roomId};
    if (!conn || mm.ringlState(conn, uid, Date.now()) !== "received") throw new HttpsError("failed-precondition", "ringl_gone");
    tx.delete(requestRef);
    if (!accept) {
      // The sender is not told: to them the Ringl stays "sent".
      tx.update(connRef, {status: "denied", deniedByUid: uid, deniedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()});
      return {state: "denied"};
    }
    const from = conn.requestedBy;
    const hello = reqSnap.exists ? mm.text(reqSnap.data().text, mm.MAX_TEXT) : "";
    const fromName = conn.userSummaries?.[from]?.displayName || "Member";
    tx.update(connRef, {status: "mutual", acceptedByUid: uid, acceptedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()});
    tx.set(col("chatRooms").doc(roomId), {
      id: roomId, type: "mingl", title: "Mingl Chat", connectionId: id, participants: conn.participants, userSummaries: conn.userSummaries || {},
      status: "open", blocked: false, lastMessage: hello, unreadCounts: {}, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp()
    }, {merge: true});
    if (hello) {
      tx.set(col("chatMessages").doc(), {
        roomId, roomType: "mingl", connectionId: id, participants: conn.participants, senderUid: from, senderName: fromName, body: hello,
        emojiEffect: "", edited: false, createdAt: FieldValue.serverTimestamp()
      });
    }
    tx.set(col("inboxNotifications").doc(), {
      recipientUid: from, createdByUid: uid, type: "minglRequestAccepted", title: "Your Direct Ringl was accepted",
      body: "You two are a Mingl match. Mingl Chat is open.", connectionId: id, link: `./mingl-chat.html?room=${encodeURIComponent(roomId)}`,
      read: false, createdAt: FieldValue.serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + mm.REQUEST_TTL_MS)
    });
    return {state: "mutual", roomId};
  });
});

// ---------------------------------------------------------------- chats

/** The room, only for a member of an open chat between two people who are still a match. */
async function openRoom(roomId, uid) {
  const id = mm.text(roomId, 320);
  if (!/^mingl_[^/]+$/.test(id)) throw new HttpsError("not-found", "chat_not_found");
  const ref = col("chatRooms").doc(id);
  const snap = await ref.get();
  const room = snap.exists ? snap.data() : null;
  if (!room || room.type !== "mingl" || !(room.participants || []).includes(uid) || room.participants.length !== 2) throw new HttpsError("not-found", "chat_not_found");
  const other = room.participants.find(p => p !== uid);
  if (room.status === "closed" || !(await rooms().friendGate(uid, other)).ok) throw new HttpsError("failed-precondition", "chat_closed");
  return {id, ref, room, other};
}

async function messagesById(ids) {
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(id => mm.text(id, 128)).filter(id => id && !id.includes("/")))].slice(0, mm.BATCH_MAX);
  if (!list.length) return [];
  const snaps = await db().getAll(...list.map(id => col("chatMessages").doc(id)));
  return snaps.filter(s => s.exists).map(s => ({id: s.id, ...s.data()}));
}

/** Translate messages the caller received. The words go to Gemini for this one call; no copy is kept on the server. */
exports.translateMinglMessages = onCall(AI_OPTS, async request => {
  const uid = await assertAccess(request);
  const to = tr.normalizeLang(request.data?.to);
  if (!to) throw new HttpsError("invalid-argument", "bad_language");
  const {id, room, other} = await openRoom(request.data?.roomId, uid);
  const state = mm.helperState(room, "translate");
  if (!state.on) throw new HttpsError("failed-precondition", "translate_off");
  const [me, them] = await profiles(uid, other);
  if (mm.countryBlock(me, them, await ai().aiRoutingSettings())) throw new HttpsError("failed-precondition", "country");
  const messages = mm.translatable(mm.withWords(await messagesById(request.data?.messageIds), request.data?.words), id, uid, state.sinceMs);
  if (!messages.length) return {translations: {}};
  await throttle(uid, "translate", Date.now());
  const reply = await ai().askJson([{text: JSON.stringify(messages.map((m, i) => ({n: i + 1, message: String(m.body).slice(0, 2000)})))}], {
    systemInstruction: mm.translatePrompt(tr.languageName(to)) + await ai().lexiconFor([to]), schema: mm.TRANSLATE_SCHEMA, meterAs: "minglTranslate"
  });
  return {translations: mm.normalizeTranslations(reply, messages, to)};
});

/** Say yes or no to BOT DEE or to translation in this chat. It is on only while both people say yes, and both see every change. */
exports.setMinglHelper = onCall(OPTS, async request => {
  const uid = await assertAccess(request);
  const helper = Object.hasOwn(mm.HELPERS, String(request.data?.helper)) ? request.data.helper : "";
  if (!helper) throw new HttpsError("invalid-argument", "bad_helper");
  const {ref, other, id} = await openRoom(request.data?.roomId, uid);
  const on = request.data?.on === true;
  const [me, them] = await profiles(uid, other);
  if (on && mm.countryBlock(me, them, await ai().aiRoutingSettings())) throw new HttpsError("failed-precondition", "country");
  const name = mm.personCard(uid, me).displayName;
  return db().runTransaction(async tx => {
    const room = (await tx.get(ref)).data() || {};
    const before = mm.helperState(room, helper);
    const yes = Object.fromEntries(before.yes.filter(p => p !== uid).map(p => [p, true]));
    if (on) yes[uid] = true;
    const after = mm.helperState({...room, [helper]: {yes}}, helper);
    if (before.on === after.on && before.yes.length === after.yes.length) return {yes: before.yes, on: before.on};
    tx.update(ref, {[helper]: {yes, sinceMs: after.on ? Date.now() : 0}, updatedAt: FieldValue.serverTimestamp()});
    const step = after.on ? "on" : on ? "asked" : "off";
    const words = mm.HELPERS[helper];
    tx.set(col("chatMessages").doc(), {
      roomId: id, roomType: "mingl", messageType: "system", connectionId: room.connectionId || "", participants: room.participants,
      senderUid: "system", senderName: "System Message", systemKey: words.keys[step], systemName: name, body: words[step](name), createdAt: FieldValue.serverTimestamp()
    });
    return {yes: after.yes, on: after.on};
  });
});

/** BOT DEE answers one message of the caller. It may read only what was sent after both patrons turned it on. */
exports.askMinglBotDee = onCall({...AI_OPTS, timeoutSeconds: 120}, async request => {
  const uid = await assertAccess(request);
  const {id, ref, room, other} = await openRoom(request.data?.roomId, uid);
  const state = mm.helperState(room, "botDee");
  if (!state.on) throw new HttpsError("failed-precondition", "botdee_off");
  const [me, them] = await profiles(uid, other);
  if (mm.countryBlock(me, them, await ai().aiRoutingSettings())) throw new HttpsError("failed-precondition", "country");
  const words = request.data?.words;
  const [asked] = mm.withWords(await messagesById([request.data?.messageId]), words);
  if (!asked || asked.roomId !== id || asked.senderUid !== uid || !mm.readable(asked) || mm.millis(asked.createdAt) < state.sinceMs) throw new HttpsError("not-found", "message_not_found");
  const answerRef = col("chatMessages").doc(`botdee_${asked.id}`);
  if ((await answerRef.get()).exists) return {ok: true, messageId: answerRef.id};
  await throttle(uid, "botDee", Date.now());
  const recent = mm.withWords(await messagesById(request.data?.recentIds), words).filter(m => m.roomId === id && m.id !== asked.id);
  const lang = tr.normalizeLang(request.data?.lang) || "en";
  const question = tr.botQuestion(asked.body) || tr.cleanText(asked.body, 500);
  const inputs = await ai().groundingInputs();
  const grounding = require("./botdee-translate-grounding").groundingFor({whoamiRow: inputs.whoamiRow, knowledge: inputs.knowledge, lang, question, lexiconRows: inputs.lexiconRows});
  // Only the question itself is searched, with the same owner settings and safety gates as the main BOT DEE chat.
  let findings = "";
  try {
    const web = require("./botdee-web-functions").__webHelpers;
    const settings = await web.loadWebSettings();
    if (settings.enabled === 1) {
      const found = await web.runWebAnswer({apiKey: ai().apiKey(), query: question, lang, settings});
      if (found.status === "blocked") return {ok: false, blocked: true};
      if (found.status === "ok") findings = String(found.answer?.text || "");
    }
  } catch (err) {
    console.warn("askMinglBotDee web search skipped", err?.code || "");
  }
  const prompt = tr.botReplyPrompt({grounding, question, findings, targets: [lang], askerName: asked.senderName, askerLang: lang}) + mm.botDeeChatPrompt(mm.botDeeContext(recent, state.sinceMs));
  const reply = tr.normalizeBotReply(await ai().askJson([{text: prompt}], {meterAs: "minglBotDee"}), [lang]);
  if (reply.empty) return {ok: false, empty: true};
  if (asked.sealed) {
    // Private chat: the answer goes back to the phone, which locks it for both people. FLOQR keeps no readable copy.
    const [q, r] = await Promise.all([col("chatMessages").doc(asked.id).get(), ref.get()]);
    const still = q.exists && q.data().unsent !== true && mm.helperState(r.data(), "botDee").on;
    return still ? {ok: true, answer: reply.transcript} : {ok: false};
  }
  const written = await db().runTransaction(async tx => {
    const [q, r] = await Promise.all([tx.get(col("chatMessages").doc(asked.id)), tx.get(ref)]);
    // Unsent, or BOT DEE turned off, while it was thinking: nothing is written.
    if (!q.exists || !mm.readable(q.data()) || !mm.helperState(r.data(), "botDee").on) return false;
    tx.set(answerRef, {
      roomId: id, roomType: "mingl", connectionId: room.connectionId || "", participants: room.participants, senderUid: "botdee", senderName: "BOT DEE",
      messageType: "botdee", askedByUid: uid, forMessageId: asked.id, body: reply.transcript, edited: false, createdAt: FieldValue.serverTimestamp()
    });
    tx.update(ref, {lastMessage: "BOT DEE", [`unreadCounts.${other}`]: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp()});
    return true;
  });
  return {ok: written, messageId: written ? answerRef.id : ""};
});

// ---------------------------------------------------------------- reports

/** Not behind the feature switch: a member of a chat can always report. */
exports.reportMinglMessage = onCall(OPTS, async request => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in to report a message.");
  const nowMs = Date.now();
  const [msg] = mm.withWords(await messagesById([request.data?.messageId]), {[request.data?.messageId]: request.data?.words});
  // In a private chat the phone that asked BOT DEE also sends the answer.
  if (msg?.sealed && msg.senderUid === uid && msg.id.startsWith("botdee_")) msg.senderUid = "botdee";
  const block = mm.reportBlock(msg, uid);
  if (block) throw new HttpsError(block === "not_found" ? "not-found" : "failed-precondition", block);
  const ref = col(mm.REPORTS).doc(`${msg.id}_${uid}`);
  if ((await ref.get()).exists) return {ok: true, already: true};
  await throttle(uid, "report", nowMs);
  await ref.set({
    ...mm.reportRow(msg, {uid, reason: request.data?.reason, note: request.data?.note, nowMs}),
    expireAt: Timestamp.fromMillis(nowMs + mm.REPORT_OPEN_TTL_MS)
  });
  return {ok: true};
});

exports.listMinglReports = onCall(OPTS, async request => {
  await audit.assertAdmin(request, "mingl.reports_view");
  const status = request.data?.status === "closed" ? "closed" : "open";
  const snap = await col(mm.REPORTS).where("status", "==", status).limit(100).get();
  const reports = snap.docs.map(d => {
    const {expireAt, ...row} = d.data();
    return {id: d.id, ...row};
  }).sort((a, b) => b.createdAtMs - a.createdAtMs);
  if (reports.length) {
    await audit.writeUnchainedAudit(audit.auditRecord(request, {
      eventType: "mingl.reports_view", target: {type: "minglReports", id: status}, detail: {count: reports.length}
    }));
  }
  return {reports};
});

exports.resolveMinglReport = onCall(OPTS, async request => {
  await audit.assertAdmin(request, "mingl.report_resolve");
  const id = mm.text(request.data?.id, 300);
  const outcome = mm.OUTCOMES.includes(request.data?.outcome) ? request.data.outcome : "";
  if (!id || id.includes("/") || !outcome) throw new HttpsError("invalid-argument", "bad_request");
  const ref = col(mm.REPORTS).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "report_not_found");
  if (outcome === "removeMessage") {
    const msgRef = col("chatMessages").doc(snap.data().messageId);
    const msg = await msgRef.get();
    if (msg.exists) {
      await msgRef.update({
        body: "Message removed by FLOQR.", unsent: true, removedByFloqr: true, mediaUrl: FieldValue.delete(), mediaType: FieldValue.delete(),
        mediaFileName: FieldValue.delete(), sealed: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp()
      });
    }
  }
  const nowMs = Date.now();
  await ref.update({status: "closed", outcome, closedByUid: request.auth.uid, closedAtMs: nowMs, expireAt: Timestamp.fromMillis(nowMs + mm.REPORT_CLOSED_TTL_MS)});
  await audit.writeUnchainedAudit(audit.auditRecord(request, {
    eventType: "mingl.report_resolve", target: {type: "minglReport", id}, detail: {outcome}
  }));
  return {ok: true};
});
