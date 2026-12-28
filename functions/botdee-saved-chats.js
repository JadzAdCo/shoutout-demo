/* BOT DEE "Clr" and New chat (ADR 0046): save the current chat, then start a new one in the same session.
 * Clearing never deletes (owner, 27 Dec 2026). Every message stays in the chat history it was written to,
 * botDeeThreads/{uid}/events, and a cleared chat is one entry that points at its messages:
 *   botDeeThreads/{uid}/savedChats/{conversationId}  {uid, label, fromSeq, toSeq, savedAtMs}
 * No end date and no limit: same retention as the history, until the patron deletes it or the account.
 * Chats cleared under s3.6.027 hold their own `turns` instead; they are read as they are. */
"use strict";

const threads = require("./bot-dee-thread");
const bot = require("./bot-dee-core");

const COLLECTION = "savedChats";
const LABEL_MAX = 80;
const PAGE = 300; // messages sent to the browser per call; it asks again until the chat is complete
/* Unfinished work belongs to the chat it was started in. A table hold is its own record and runs out by itself. */
const FRESH_START_FIELDS = ["headlessShoutOutDraft", "headlessVipDraft", "headlessDoorDraft", "reservationRoomDraft",
  "sessionWorkflow", "joinedRoomId", "joinedRoomConversationId", "lastSummary"];

const threadRef = (db, uid) => db.collection("botDeeThreads").doc(bot.threadIdForUid(uid));
const whole = value => Math.max(0, Math.floor(Number(value) || 0));

function savedTurn(row) {
  const turn = {role: row.role === "model" ? "model" : "user", text: String(row.text || "")};
  if (Number(row.atMs)) turn.atMs = Number(row.atMs);
  const webAnswerId = turn.role === "model" ? bot.clipWebAnswerId(row.webAnswerId) : "";
  if (webAnswerId) turn.webAnswerId = webAnswerId;
  if (row.quiet === true) turn.quiet = true;
  return turn;
}

function labelFor(turns) {
  const first = turns.find(row => row.role === "user") || turns[0];
  return threads.clipChatTitle(first ? first.text : "").slice(0, LABEL_MAX);
}

const summaryRow = (id, row) => ({chatId: id, label: String(row.label || ""), savedAtMs: Number(row.savedAtMs) || 0});

/** Returns {ok, saved, conversationId, savedChats} or {ok: false, reason: "room"} inside a group chat. */
async function clearChat(db, uid, {nextId, nowMs = Date.now(), FieldValue}) {
  const ref = threadRef(db, uid);
  const conversationId = threads.clipConversationId(nextId) || threads.mintConversationId();
  const result = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const prev = snap.exists ? snap.data() || {} : {};
    const current = threads.clipConversationId(prev.currentConversationId);
    if (prev.joinedRoomId && prev.joinedRoomConversationId && prev.joinedRoomConversationId === current) {
      return {ok: false, reason: "room"};
    }
    const fromSeq = Math.max(1, whole(prev.retrievalFromSeq));
    const toSeq = whole(prev.eventCount);
    const first = await tx.get(ref.collection("events").where("seq", ">=", fromSeq).orderBy("seq", "asc").limit(10));
    const opening = first.docs.map(doc => doc.data()).filter(row => row.text);
    if (!opening.length || toSeq < fromSeq) return {ok: true, saved: false, conversationId: current || conversationId};

    // A new id when the current one already names a saved chat, so an earlier entry is never overwritten.
    const taken = current ? (await tx.get(ref.collection(COLLECTION).doc(current))).exists : true;
    const id = taken ? threads.mintConversationId() : current;
    tx.set(ref.collection(COLLECTION).doc(id), {uid, label: labelFor(opening), fromSeq, toSeq, savedAtMs: nowMs});

    const titles = threads.normalizeChatTitles(prev.chatTitles);
    if (current && id !== current && titles[current]) titles[id] = titles[current];
    tx.update(ref, {
      status: "fresh",
      turns: [],
      summary: "",
      conversationEpoch: Math.max(1, whole(prev.conversationEpoch)) + 1,
      currentConversationId: conversationId,
      archiveConversationId: id,
      retrievalFromSeq: toSeq + 1,
      lastMessageAtMs: 0,
      chatTitles: titles,
      revision: whole(prev.revision) + 1,
      updatedAtMs: nowMs,
      ...Object.fromEntries(FRESH_START_FIELDS.map(field => [field, FieldValue.delete()]))
    });
    return {ok: true, saved: true, conversationId, chatTitles: titles};
  });
  return result.ok ? {...result, savedChats: await listSavedChats(db, uid)} : result;
}

/** Every saved chat, newest first. */
async function listSavedChats(db, uid) {
  const snap = await threadRef(db, uid).collection(COLLECTION).orderBy("savedAtMs", "desc").get();
  return snap.docs.map(doc => summaryRow(doc.id, doc.data() || {}));
}

/** One page of a saved chat, oldest first. `nextSeq` is set while there is more. */
async function openSavedChat(db, uid, chatId, afterSeq = 0) {
  const id = threads.clipConversationId(chatId);
  if (!id) return null;
  const ref = threadRef(db, uid);
  const snap = await ref.collection(COLLECTION).doc(id).get();
  if (!snap.exists) return null;
  const row = snap.data() || {};
  const stamp = turn => ({...savedTurn(turn), conversationId: id});
  if (Array.isArray(row.turns)) return {...summaryRow(id, row), turns: row.turns.map(stamp), nextSeq: 0};
  const from = Math.max(whole(row.fromSeq), whole(afterSeq));
  const page = await ref.collection("events").where("seq", ">=", from).where("seq", "<=", whole(row.toSeq))
    .orderBy("seq", "asc").limit(PAGE).get();
  const rows = page.docs.map(doc => doc.data());
  const last = rows.length ? whole(rows[rows.length - 1].seq) : 0;
  return {
    ...summaryRow(id, row),
    turns: rows.filter(item => item.text).map(stamp),
    nextSeq: rows.length === PAGE && last < whole(row.toSeq) ? last + 1 : 0
  };
}

module.exports = {clearChat, listSavedChats, openSavedChat, COLLECTION, PAGE, FRESH_START_FIELDS};
