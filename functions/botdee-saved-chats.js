/* BOT DEE "Clr" and New chat (ADR 0046): save the current chat, then start a new one in the same session.
 * Clearing never deletes (owner, 27 Dec 2026). Every message stays in the chat history it was written to,
 * botDeeThreads/{uid}/events, and a cleared chat is one entry that points at its messages:
 *   botDeeThreads/{uid}/savedChats/{conversationId}  {uid, label, fromSeq, toSeq, savedAtMs}
 * No end date and no limit: same retention as the history, until the patron deletes it or the account.
 * Loading (owner, 28 Dec 2026): a session starts with the last 5 days and at most 2,000 words. Anything older is
 * sent only when the patron taps "Load more": each tap brings another 5 days or 2,000 words, whichever comes first.
 * Chats cleared under s3.6.027 hold their own `turns` instead; they are read as they are. */
"use strict";

const threads = require("./bot-dee-thread");
const bot = require("./bot-dee-core");

const COLLECTION = "savedChats";
const LABEL_MAX = 80;
const RECENT_DAYS = 5;
const MAX_WORDS = 2000;
const READ_PAGE = 60; // messages read from the database at a time while filling a window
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
  return result.ok ? {...result, ...(await listSavedChats(db, uid, {nowMs}))} : result;
}

const recentSinceMs = nowMs => nowMs - RECENT_DAYS * 86400000;
const wordCount = text => (String(text || "").match(/\S+/g) || []).length;

/** Newest messages first from `readPage(beforeSeq)`, whole messages only, until 2,000 words or 5 days.
    The 5 days end now at session start (`sinceMs`); on "Load more" they end at the next older message, so a tap
    after a quiet month still brings something.
    `olderSeq`: ask for messages before this number to go further back; 0 when there are none. */
async function fillWindow(readPage, beforeSeq, sinceMs = 0) {
  const turns = [];
  let words = 0;
  let since = sinceMs;
  for (let before = beforeSeq; ;) {
    const rows = await readPage(before);
    for (const row of rows) {
      const count = wordCount(row.text);
      const at = Number(row.atMs) || 0;
      if (!since && at) since = recentSinceMs(at);
      const tooOld = at > 0 && at < since;
      if (tooOld || (turns.length && words + count > MAX_WORDS)) return {turns: turns.reverse(), olderSeq: whole(row.seq) + 1};
      words += count;
      if (row.text) turns.push(row);
    }
    if (rows.length < READ_PAGE) return {turns: turns.reverse(), olderSeq: 0};
    before = whole(rows[rows.length - 1].seq);
  }
}

const eventReader = (ref, fromSeq) => async before => {
  const page = await ref.collection("events").where("seq", ">=", fromSeq).where("seq", "<", before)
    .orderBy("seq", "desc").limit(READ_PAGE).get();
  return page.docs.map(doc => doc.data());
};

/** The current chat at session start: last 5 days, at most 2,000 words. */
async function recentChat(db, uid, state, nowMs = Date.now()) {
  const from = Math.max(1, whole(state.retrievalFromSeq));
  const got = await fillWindow(eventReader(threadRef(db, uid), from), whole(state.eventCount) + 1, recentSinceMs(nowMs));
  const newest = new Map((state.turns || []).map(turn => [whole(turn.seq), turn])); // the thread's own rows carry pictures
  return {...got, turns: got.turns.map(row => newest.get(whole(row.seq)) || {...savedTurn(row), seq: whole(row.seq)})};
}

/** Saved chats, newest first, 5 days at a time: up to now at session start, then on "Load more" the 5 days that end
    at the next older chat (`beforeMs` = the oldest one already shown). `olderChats`: there are more. */
async function listSavedChats(db, uid, {beforeMs = 0, nowMs = Date.now()} = {}) {
  const chats = threadRef(db, uid).collection(COLLECTION);
  const nextBefore = async ms => (await chats.where("savedAtMs", "<", ms).orderBy("savedAtMs", "desc").limit(1).get()).docs[0];
  let since = recentSinceMs(nowMs);
  let query = chats.where("savedAtMs", ">=", since);
  if (whole(beforeMs)) {
    const next = await nextBefore(whole(beforeMs));
    if (!next) return {savedChats: [], olderChats: false};
    since = recentSinceMs(whole(next.data().savedAtMs));
    query = chats.where("savedAtMs", ">=", since).where("savedAtMs", "<", whole(beforeMs));
  }
  const snap = await query.orderBy("savedAtMs", "desc").get();
  return {savedChats: snap.docs.map(doc => summaryRow(doc.id, doc.data() || {})), olderChats: !!(await nextBefore(since))};
}

/** 5 days or 2,000 words of a chat, ending before `beforeSeq` (or at its end). No chatId: the current chat. */
async function openChat(db, uid, chatId, beforeSeq = 0) {
  const ref = threadRef(db, uid);
  const id = threads.clipConversationId(chatId);
  const before = whole(beforeSeq);
  if (chatId && !id) return null;
  const snap = await (id ? ref.collection(COLLECTION).doc(id) : ref).get();
  if (!snap.exists) return null;
  const row = snap.data() || {};
  const conversationId = id || threads.clipConversationId(row.currentConversationId);
  let read;
  let end;
  if (id && Array.isArray(row.turns)) {
    const own = row.turns.map((turn, index) => ({...turn, seq: index + 1})).reverse();
    read = async limit => own.filter(turn => turn.seq < limit).slice(0, READ_PAGE);
    end = own.length + 1;
  } else {
    read = eventReader(ref, id ? whole(row.fromSeq) : Math.max(1, whole(row.retrievalFromSeq)));
    end = (id ? whole(row.toSeq) : whole(row.eventCount)) + 1;
  }
  const got = await fillWindow(read, before ? Math.min(before, end) : end);
  return {turns: got.turns.map(turn => ({...savedTurn(turn), conversationId})), olderSeq: got.olderSeq};
}

module.exports = {clearChat, listSavedChats, openChat, recentChat, COLLECTION, RECENT_DAYS, MAX_WORDS, READ_PAGE, FRESH_START_FIELDS};
