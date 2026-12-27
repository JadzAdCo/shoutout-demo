/* BOT DEE "Clr" (ADR 0046): save the current chat, then start a new one in the same session.
 * The thread keeps only the newest 24 events, so a cleared chat gets its own copy:
 *   botDeeThreads/{uid}/savedChats/{conversationId}  {uid, label, turns, savedAtMs, expireAt}
 * Newest 10 chats, 90 days (Firestore TTL on expireAt). One transaction: a chat is never cleared without being saved. */
"use strict";

const threads = require("./bot-dee-thread");
const bot = require("./bot-dee-core");

const COLLECTION = "savedChats";
const KEEP_DAYS = 90;
const MAX_SAVED = 10;
const LABEL_MAX = 80;
/* Unfinished work belongs to the chat it was started in. A table hold is its own record and runs out by itself. */
const FRESH_START_FIELDS = ["headlessShoutOutDraft", "headlessVipDraft", "headlessDoorDraft", "reservationRoomDraft",
  "sessionWorkflow", "joinedRoomId", "joinedRoomConversationId", "lastSummary"];

const threadRef = (db, uid) => db.collection("botDeeThreads").doc(bot.threadIdForUid(uid));

function savedTurn(row) {
  const turn = {role: row.role === "model" ? "model" : "user", text: String(row.text || "")};
  if (Number(row.atMs)) turn.atMs = Number(row.atMs);
  const webAnswerId = turn.role === "model" ? bot.clipWebAnswerId(row.webAnswerId) : "";
  if (webAnswerId) turn.webAnswerId = webAnswerId;
  if (row.quiet === true) turn.quiet = true;
  return turn;
}

/** The current chat: stored events since the last clear, oldest first. */
function currentTurns(rows, fromSeq) {
  return rows.filter(row => row && row.text && (Number(row.seq) || 0) >= fromSeq)
    .sort((a, b) => a.seq - b.seq).map(savedTurn);
}

function labelFor(turns) {
  const first = turns.find(row => row.role === "user" && !row.quiet) || turns[0];
  return threads.clipChatTitle(first ? first.text : "").slice(0, LABEL_MAX);
}

const summaryRow = (id, row) => ({chatId: id, label: String(row.label || ""), savedAtMs: Number(row.savedAtMs) || 0});

/** Returns {ok, saved, conversationId, savedChats} or {ok: false, reason: "room"} inside a group chat. */
async function clearChat(db, uid, {nextId, nowMs = Date.now(), FieldValue, Timestamp}) {
  const ref = threadRef(db, uid);
  const conversationId = threads.clipConversationId(nextId) || threads.mintConversationId();
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const prev = snap.exists ? snap.data() || {} : {};
    const current = threads.clipConversationId(prev.currentConversationId);
    if (prev.joinedRoomId && prev.joinedRoomConversationId && prev.joinedRoomConversationId === current) {
      return {ok: false, reason: "room"};
    }
    const events = await tx.get(ref.collection("events").orderBy("seq", "desc").limit(bot.MAX_STORED_EVENTS));
    const savedSnap = await tx.get(ref.collection(COLLECTION).orderBy("savedAtMs", "desc").limit(MAX_SAVED + 5));
    const live = savedSnap.docs.filter(doc => !isExpired(doc.data(), nowMs));
    const list = live.map(doc => summaryRow(doc.id, doc.data()));
    const turns = currentTurns(events.docs.map(doc => doc.data()), Math.max(1, Number(prev.retrievalFromSeq) || 0));
    if (!turns.length) return {ok: true, saved: false, conversationId: current || conversationId, savedChats: list.slice(0, MAX_SAVED)};

    // A new id when the current one was already saved once, so an older copy is never overwritten.
    const id = current && !savedSnap.docs.some(doc => doc.id === current) ? current : threads.mintConversationId();
    const row = {uid, label: labelFor(turns), turns, savedAtMs: nowMs, expireAt: Timestamp.fromMillis(nowMs + KEEP_DAYS * 86400000)};
    const savedChats = [summaryRow(id, row), ...list].slice(0, MAX_SAVED);
    const keep = new Set([...savedChats.map(item => item.chatId), conversationId]);
    savedSnap.docs.filter(doc => !keep.has(doc.id)).forEach(doc => tx.delete(doc.ref));
    tx.set(ref.collection(COLLECTION).doc(id), row);

    const titles = threads.normalizeChatTitles(prev.chatTitles);
    if (current && id !== current && titles[current]) titles[id] = titles[current];
    Object.keys(titles).forEach(key => { if (threads.clipConversationId(key) && !keep.has(key)) delete titles[key]; });
    tx.update(ref, {
      status: "fresh",
      turns: [],
      summary: "",
      conversationEpoch: Math.max(1, Math.floor(Number(prev.conversationEpoch) || 1)) + 1,
      currentConversationId: conversationId,
      archiveConversationId: id,
      retrievalFromSeq: Math.max(0, Math.floor(Number(prev.eventCount) || 0)) + 1,
      lastMessageAtMs: 0,
      chatTitles: titles,
      revision: Math.max(0, Math.floor(Number(prev.revision) || 0)) + 1,
      updatedAtMs: nowMs,
      ...Object.fromEntries(FRESH_START_FIELDS.map(field => [field, FieldValue.delete()]))
    });
    return {ok: true, saved: true, conversationId, savedChats, chatTitles: titles};
  });
}

/* TTL deletion can take a day; an expired chat is never listed or opened meanwhile. */
function isExpired(row, nowMs) {
  const at = row && row.expireAt && typeof row.expireAt.toMillis === "function" ? row.expireAt.toMillis() : 0;
  return !!at && at <= nowMs;
}

async function listSavedChats(db, uid, nowMs = Date.now()) {
  const snap = await threadRef(db, uid).collection(COLLECTION).orderBy("savedAtMs", "desc").limit(MAX_SAVED).get();
  return snap.docs.filter(doc => !isExpired(doc.data(), nowMs)).map(doc => summaryRow(doc.id, doc.data() || {}));
}

async function openSavedChat(db, uid, chatId, nowMs = Date.now()) {
  const id = threads.clipConversationId(chatId);
  if (!id) return null;
  const snap = await threadRef(db, uid).collection(COLLECTION).doc(id).get();
  if (!snap.exists || isExpired(snap.data(), nowMs)) return null;
  const row = snap.data() || {};
  return {...summaryRow(id, row), turns: (row.turns || []).map(turn => ({...savedTurn(turn), conversationId: id}))};
}

module.exports = {clearChat, listSavedChats, openSavedChat, COLLECTION, KEEP_DAYS, MAX_SAVED, FRESH_START_FIELDS};
