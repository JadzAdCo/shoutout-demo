/* BOT DEE chat: GDPR export (Art. 15/20), "Delete saved history" and account erasure (Art. 17).
 * s3.6.007 (owner, Dec 25 2026): covers the whole chat, not only the opt-in archive.
 * Store: botDeeThreads/{uid} (recent turns, unfinished orders, settings) and its subcollections,
 * plus botDeeExecutions (action receipts). Classification: functions/data-classification-core.js. */
"use strict";

const THREADS = "botDeeThreads";
const EXECUTIONS = "botDeeExecutions";
const SUBCOLLECTIONS = ["events", "archive", "memories", "webAnswers", "research", "summaries", "executions", "savedChats"];
/* "Delete saved history" keeps what the patron manages separately: approved facts, research items and settings. */
const HISTORY = ["events", "archive", "webAnswers", "summaries", "executions", "savedChats"];
const HISTORY_FIELDS = ["turns", "history", "summary", "chatTitles", "currentConversationId", "archiveConversationId",
  "headlessShoutOutDraft", "headlessVipDraft", "headlessDoorDraft", "reservationRoomDraft", "sessionWorkflow",
  "joinedRoomId", "joinedRoomConversationId"];
const PAGE = 300;
const EXPORT_MAX = 3000;

function plain(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
}

const threadRef = (db, uid) => db.collection(THREADS).doc(uid);

async function exportBotDeeChat(db, uid) {
  const ref = threadRef(db, uid);
  const snap = await ref.get();
  const out = {thread: snap.exists ? plain(snap.data() || {}) : null};
  for (const name of SUBCOLLECTIONS) {
    const rows = await ref.collection(name).limit(EXPORT_MAX).get();
    out[name] = rows.docs.map(doc => ({id: doc.id, ...plain(doc.data() || {})}));
  }
  const receipts = await db.collection(EXECUTIONS).where("ownerUid", "==", uid).limit(EXPORT_MAX).get();
  out.actionReceipts = receipts.docs.map(doc => ({id: doc.id, ...plain(doc.data() || {})}));
  return out;
}

/** Deletes every document a query returns, a page at a time. */
async function drain(db, query) {
  let total = 0;
  for (;;) {
    const page = await query.limit(PAGE).get();
    if (!page.docs.length) return total;
    const batch = db.batch();
    page.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    total += page.docs.length;
    if (page.docs.length < PAGE) return total;
  }
}

/** `FieldValue` is needed for historyOnly, which keeps the thread document and its settings. */
async function eraseBotDeeChat(db, uid, {historyOnly = false, FieldValue} = {}) {
  const ref = threadRef(db, uid);
  let deleted = 0;
  for (const name of historyOnly ? HISTORY : SUBCOLLECTIONS) deleted += await drain(db, ref.collection(name));
  deleted += await drain(db, db.collection(EXECUTIONS).where("ownerUid", "==", uid));
  const snap = await ref.get();
  if (snap.exists) {
    if (historyOnly) await ref.set(Object.fromEntries(HISTORY_FIELDS.map(f => [f, FieldValue.delete()])), {merge: true});
    else await ref.delete();
  }
  return {deleted, threadDeleted: !historyOnly && snap.exists};
}

module.exports = {exportBotDeeChat, eraseBotDeeChat, SUBCOLLECTIONS, HISTORY, HISTORY_FIELDS};
