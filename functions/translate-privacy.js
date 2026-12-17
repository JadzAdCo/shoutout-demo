/* Translate (beta) — GDPR data-subject requests (s3.4.033). Called by privacy-dsar-functions.js.
 *   exportTranslate(db, uid)            Art. 15/20: the patron's rooms (their own member row), what they said,
 *                                       invites sent to them and by them, and their rate-limit counter.
 *   eraseTranslate(db, FieldValue, uid) Art. 17: take the patron out of every room (end rooms they host),
 *                                       delete what they said, their invites and their rate-limit counter.
 * Retention backstop: every Translate record carries expireAt (24 h; invites expire with their room) and is
 * deleted by Firestore TTL. Turns spoken in a room the patron already left are found by that TTL, not here.
 * ADR: docs/adr/0001-translate.md. Classification: functions/data-classification-core.js. */
"use strict";

const tr = require("./translate-core");

const MAX_ROOMS = 100;
const MAX_ROWS = 500;

async function roomsFor(db, uid) {
  const snap = await db.collection(tr.ROOMS).where("memberUids", "array-contains", uid).limit(MAX_ROOMS).get();
  return snap.docs;
}

async function ownTurns(roomRef, uid) {
  const snap = await roomRef.collection(tr.TURNS).where("speakerUid", "==", uid).limit(MAX_ROWS).get();
  return snap.docs;
}

/** s3.5.025 (ADR 0019): BOT DEE's answers to this patron's questions are room turns too, marked askedByUid. */
async function ownBotTurns(roomRef, uid) {
  const snap = await roomRef.collection(tr.TURNS).where("askedByUid", "==", uid).limit(MAX_ROWS).get();
  return snap.docs;
}

/** s3.5.033 (ADR 0022): background offers this patron made in a room (a small picture or a link to their own public photo). */
async function ownBackgrounds(roomRef, uid) {
  const snap = await roomRef.collection(tr.BACKGROUNDS).where("byUid", "==", uid).limit(MAX_ROWS).get();
  return snap.docs;
}

const MAX_PAGES = 20;

/** Every Translate invite the patron received or sent. Filtered by type in the query (equality filters only,
 *  so no composite index is needed) and paged, so other Inbox rows can't push invites past the limit. */
async function invites(db, field, uid) {
  const out = [];
  let last = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    let q = db.collection("inboxNotifications").where(field, "==", uid).where("type", "==", "translateInvite");
    if (last) q = q.startAfter(last);
    const snap = await q.limit(MAX_ROWS).get();
    out.push(...snap.docs);
    if (snap.docs.length < MAX_ROWS) break;
    last = snap.docs[snap.docs.length - 1];
  }
  return out;
}

function plainTime(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  return value == null ? null : value;
}

async function exportTranslate(db, uid) {
  const rooms = [];
  for (const doc of await roomsFor(db, uid)) {
    const room = doc.data() || {};
    const said = await ownTurns(doc.ref, uid);
    const botAnswers = await ownBotTurns(doc.ref, uid);
    const offered = await ownBackgrounds(doc.ref, uid);
    rooms.push({
      roomId: doc.id,
      mode: room.mode || "",
      status: room.status || "",
      youHosted: room.hostUid === uid,
      you: room.members?.[uid] || {},
      createdAtMs: room.createdAtMs || null,
      expiresAtMs: room.expiresAtMs || null,
      scheduledStartMs: room.scheduledStartMs || null,
      whatYouSaid: said.map(t => {
        const row = t.data() || {};
        return {
          turnId: t.id,
          createdAtMs: row.createdAtMs || null,
          sourceLanguage: row.sourceLanguage || "",
          transcript: row.transcript || "",
          translations: row.translations || {},
          editedAtMs: row.editedAtMs || null
        };
      }),
      backgroundsYouOffered: offered.map(b => {
        const row = b.data() || {};
        return {id: b.id, createdAtMs: row.createdAtMs || null, source: row.source || "", pictureLink: row.url || null, pictureJpegBase64: row.image || null};
      }),
      botDeeAnswersYouAskedFor: botAnswers.map(t => {
        const row = t.data() || {};
        return {turnId: t.id, createdAtMs: row.createdAtMs || null, sourceLanguage: row.sourceLanguage || "", text: row.transcript || "", translations: row.translations || {}, fullSearch: row.searchFull || null};
      })
    });
  }
  const pickInvite = d => {
    const row = d.data() || {};
    return {id: d.id, title: row.title || "", body: row.body || "", read: !!row.read, createdAt: plainTime(row.createdAt), expireAt: plainTime(row.expireAt)};
  };
  const received = (await invites(db, "recipientUid", uid)).map(pickInvite);
  const sent = (await invites(db, "createdByUid", uid)).map(pickInvite);
  const throttleSnap = await db.collection(tr.THROTTLE).doc(uid).get();
  const t = throttleSnap.exists ? throttleSnap.data() || {} : null;
  // s3.4.036: create/join have their own counter (`{uid}_rooms`).
  const roomsSnap = await db.collection(tr.THROTTLE).doc(`${uid}_rooms`).get();
  const rt = roomsSnap.exists ? roomsSnap.data() || {} : null;
  return {
    rooms,
    invitesReceived: received,
    invitesSent: sent,
    rateLimit: t ? {windowStartMs: t.windowStartMs || null, count: t.count || 0} : null,
    roomsRateLimit: rt ? {windowStartMs: rt.windowStartMs || null, count: rt.count || 0} : null,
    notice: "Translate never stores audio. Room text and invites are deleted 24 hours after the room opens."
  };
}

async function eraseTranslate(db, FieldValue, uid, nowMs = Date.now()) {
  const counts = {roomsLeft: 0, roomsEnded: 0, turnsDeleted: 0, invitedRoomsCleared: 0, invitesDeleted: 0, throttleDeleted: 0, backgroundsDeleted: 0};
  for (const doc of await roomsFor(db, uid)) {
    const room = doc.data() || {};
    const said = await ownTurns(doc.ref, uid);
    for (const t of [...said, ...await ownBotTurns(doc.ref, uid)]) {
      await t.ref.delete();
      counts.turnsDeleted += 1;
    }
    // s3.5.033: the background pictures they offered go too, and the room stops pointing at one.
    for (const b of await ownBackgrounds(doc.ref, uid)) {
      await b.ref.delete();
      counts.backgroundsDeleted += 1;
    }
    if (room.background && room.background.byUid === uid) await doc.ref.update({background: FieldValue.delete()});
    if (room.hostUid === uid) {
      // The host's room ends; their own member row (first name) is removed too.
      await doc.ref.update({
        status: "ended",
        endedAtMs: nowMs,
        scheduledStartMs: 0, // s3.4.057: no Search notification for an erased host's room
        memberUids: FieldValue.arrayRemove(uid),
        [`members.${uid}`]: FieldValue.delete(),
        ...(room.floorUid === uid ? {floorUid: ""} : {})
      });
      // #242: the join code lives in the host-only doc; rooms opened before that kept it on the room doc.
      let rawCode = room.code;
      if (!rawCode) {
        const secret = await doc.ref.collection("translateRoomPrivate").doc("host").get();
        rawCode = secret.exists ? (secret.data() || {}).code : "";
      }
      const code = tr.normalizeCode(rawCode);
      if (code) {
        const codeRef = db.collection(tr.CODES).doc(code);
        const codeSnap = await codeRef.get();
        if (codeSnap.exists && tr.codeBelongsTo(codeSnap.data(), doc.id)) await codeRef.delete();
      }
      counts.roomsEnded += 1;
    } else {
      await doc.ref.update({
        memberUids: FieldValue.arrayRemove(uid),
        [`members.${uid}`]: FieldValue.delete(),
        ...(room.floorUid === uid ? {floorUid: ""} : {})
      });
      counts.roomsLeft += 1;
    }
  }
  // R1 review of #282: rooms the patron was only invited to (never joined) still list their uid in invitedUids,
  // which drives the Search SMARTnotification. Remove it so nothing names them after erasure.
  const invitedTo = await db.collection(tr.ROOMS).where("invitedUids", "array-contains", uid).limit(100).get();
  for (const doc of invitedTo.docs) {
    await doc.ref.update({invitedUids: FieldValue.arrayRemove(uid)});
    counts.invitedRoomsCleared += 1;
  }
  const seen = new Set();
  for (const d of [...await invites(db, "recipientUid", uid), ...await invites(db, "createdByUid", uid)]) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    await d.ref.delete();
    counts.invitesDeleted += 1;
  }
  for (const id of [uid, `${uid}_rooms`]) {
    const throttleRef = db.collection(tr.THROTTLE).doc(id);
    if ((await throttleRef.get()).exists) {
      await throttleRef.delete();
      counts.throttleDeleted += 1;
    }
  }
  return counts;
}

module.exports = {exportTranslate, eraseTranslate};
