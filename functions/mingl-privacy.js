/* Mingl chats and Ringl Codes — data-subject requests. Called by privacy-dsar-functions.js.
 *   exportMingl(db, uid)                    Art. 15/20: what the patron sent, their matches, codes, saved Ringls, requests, reports they made.
 *                                           The other person's messages are that person's data and are not included.
 *   eraseMingl(db, {bucket, Timestamp}, uid) Art. 17: their messages, pictures and videos, codes, saved Ringls and requests go;
 *                                           their matches end and the chats close. A report about them ends within 90 days.
 * ADR: docs/adr/0066-mingl-messaging.md. */
"use strict";

const mm = require("./mingl-messaging-core");

const PAGE = 300;
const MAX_PAGES = 100;
const MEDIA_PREFIXES = ["mingl-chat/", "mingl-chat-backgrounds/"];
const INBOX_TYPES = new Set(["directRingl", "minglRequest", "mingl_request", "minglRequestAccepted", "minglRequestDenied", "unminglConfirm", "minglMissedCall"]);
const TWO_WAY = "array-contains";

async function rowsWhere(db, collection, field, uid, op = "==") {
  const out = [];
  let last = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    let q = db.collection(collection).where(field, op, uid);
    if (last) q = q.startAfter(last);
    const snap = await q.limit(PAGE).get();
    out.push(...snap.docs);
    if (snap.docs.length < PAGE) break;
    last = snap.docs[snap.docs.length - 1];
  }
  return out;
}

async function deleteAll(db, docs) {
  for (let i = 0; i < docs.length; i += PAGE) {
    const batch = db.batch();
    docs.slice(i, i + PAGE).forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
  return docs.length;
}

async function exportMingl(db, uid) {
  const [sent, answers, connections, settings, saved, from, to, reports] = await Promise.all([
    rowsWhere(db, "chatMessages", "senderUid", uid),
    rowsWhere(db, "chatMessages", "askedByUid", uid),
    rowsWhere(db, "minglConnections", "participants", uid, TWO_WAY),
    db.collection(mm.SETTINGS).doc(uid).get(),
    rowsWhere(db, mm.SAVED, "uid", uid),
    rowsWhere(db, mm.REQUESTS, "fromUid", uid),
    rowsWhere(db, mm.REQUESTS, "toUid", uid),
    rowsWhere(db, mm.REPORTS, "reporterUid", uid)
  ]);
  const s = settings.exists ? settings.data() || {} : null;
  return {
    messagesYouSent: sent.map(d => {
      const m = d.data() || {};
      return {id: d.id, chat: m.roomId || "", sentAtMs: mm.millis(m.createdAt), text: m.sealed ? "(private: save a copy from Chat settings on your own phone)" : m.body || "", picture: m.mediaUrl || "", edited: m.edited === true, unsent: m.unsent === true};
    }),
    botDeeAnswersYouAskedFor: answers.map(d => ({id: d.id, chat: d.data().roomId || "", atMs: mm.millis(d.data().createdAt), text: d.data().sealed ? "(private: save a copy from Chat settings on your own phone)" : d.data().body || ""})),
    matches: connections.map(d => {
      const c = d.data() || {};
      const other = (c.participants || []).find(p => p !== uid) || "";
      return {with: c.userSummaries?.[other]?.displayName || "", status: c.status || "", youAsked: c.requestedBy === uid, sinceMs: mm.millis(c.createdAt)};
    }),
    ringlCodes: s ? {number: s.number || "", chosen: s.chosen || "", open: s.open !== false} : null,
    ringlsYouSaved: saved.map(d => ({savedAtMs: d.data().savedAtMs || 0})),
    ringlsYouSent: from.map(d => ({text: d.data().text || "", atMs: d.data().createdAtMs || 0})),
    ringlsYouReceived: to.map(d => ({text: d.data().text || "", atMs: d.data().createdAtMs || 0})),
    reportsYouMade: reports.map(d => ({reason: d.data().reason || "", note: d.data().note || "", status: d.data().status || "", atMs: d.data().createdAtMs || 0})),
    notice: "Messages other people sent you are their data and are not in this file. FLOQR keeps no copy of translations."
  };
}

async function eraseMingl(db, {bucket = null, Timestamp}, uid, nowMs = Date.now()) {
  const out = {messages: 0, matches: 0, rooms: 0, codes: 0, saved: 0, requests: 0, notices: 0, reports: 0};
  const connections = await rowsWhere(db, "minglConnections", "participants", uid, TWO_WAY);
  const rooms = await rowsWhere(db, "chatRooms", "participants", uid, TWO_WAY);
  // The chat closes before anything is deleted, so nobody can write into it meanwhile.
  for (const d of rooms) {
    const room = d.data() || {};
    if (room.type !== "mingl") continue;
    const summaries = {...(room.userSummaries || {})};
    delete summaries[uid];
    const local = {...(room.localBackgrounds || {})};
    delete local[uid];
    const langs = {...(room.readLangs || {})};
    delete langs[uid];
    await d.ref.update({status: "closed", lastMessage: "", userSummaries: summaries, localBackgrounds: local, sharedBackgroundUrl: "", backgroundConsentUrl: "", botDee: {yes: {}, sinceMs: 0}, translate: {yes: {}, sinceMs: 0}, readLangs: langs, updatedAtMs: nowMs});
    out.rooms += 1;
  }
  out.matches = await deleteAll(db, connections);
  const [sent, answers, system, audit] = await Promise.all([
    rowsWhere(db, "chatMessages", "senderUid", uid),
    rowsWhere(db, "chatMessages", "askedByUid", uid),
    rowsWhere(db, "chatMessages", "participants", uid, TWO_WAY),
    rowsWhere(db, "minglAudit", "participants", uid, TWO_WAY)
  ]);
  const gone = new Map([...sent, ...answers, ...system.filter(d => d.data().senderUid === "system")].map(d => [d.id, d]));
  out.messages = await deleteAll(db, [...gone.values()]);
  await deleteAll(db, audit);
  if (bucket) for (const prefix of MEDIA_PREFIXES) await bucket.deleteFiles({prefix: `${prefix}${uid}/`, force: true});
  const codes = await rowsWhere(db, mm.CODES, "uid", uid);
  out.codes = await deleteAll(db, codes);
  await db.collection(mm.SETTINGS).doc(uid).delete();
  out.saved = await deleteAll(db, [...await rowsWhere(db, mm.SAVED, "uid", uid), ...await rowsWhere(db, mm.SAVED, "targetUid", uid)]);
  out.requests = await deleteAll(db, [...await rowsWhere(db, mm.REQUESTS, "fromUid", uid), ...await rowsWhere(db, mm.REQUESTS, "toUid", uid)]);
  out.notices = await deleteAll(db, (await rowsWhere(db, "inboxNotifications", "createdByUid", uid)).filter(d => INBOX_TYPES.has(d.data().type)));
  await deleteAll(db, await rowsWhere(db, mm.THROTTLE, "uid", uid));
  // A report made by them loses their id and note; a report about them is still needed for the other person's safety, for 90 days at most.
  const latest = nowMs + mm.REPORT_ERASED_TTL_MS;
  for (const d of await rowsWhere(db, mm.REPORTS, "reporterUid", uid)) {
    await d.ref.update({reporterUid: "", note: ""});
    out.reports += 1;
  }
  for (const d of await rowsWhere(db, mm.REPORTS, "senderUid", uid)) {
    const end = Math.min(mm.millis(d.data().expireAt) || latest, latest);
    await d.ref.update({senderName: "", mediaUrl: "", expireAt: Timestamp.fromMillis(end)});
    out.reports += 1;
  }
  return out;
}

/** Two accounts merged into one: the kept account keeps its own codes, or takes over the other's. */
async function mergeRingl(db, fromUid, toUid) {
  const [from, to] = await Promise.all([db.collection(mm.SETTINGS).doc(fromUid).get(), db.collection(mm.SETTINGS).doc(toUid).get()]);
  const codes = await rowsWhere(db, mm.CODES, "uid", fromUid);
  if (!from.exists && !codes.length) return [];
  const writes = [];
  if (to.exists) codes.forEach(d => writes.push(b => b.delete(d.ref)));
  else {
    codes.forEach(d => writes.push(b => b.update(d.ref, {uid: toUid})));
    writes.push(b => b.set(to.ref, {...from.data(), uid: toUid}));
  }
  writes.push(b => b.delete(from.ref));
  return writes;
}

module.exports = {exportMingl, eraseMingl, mergeRingl};
