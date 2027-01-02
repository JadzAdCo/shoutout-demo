/* Mingl calls for two, callables. Feature key "minglCalls" (Off by default), 18+, only in a private Mingl chat.
 *   startMinglCall     ring the other person of a chat
 *   answerMinglCall    accept (the first phone wins) or decline
 *   minglCallAlive     both phones say every minute that they are there; also ends the call after an UnMingl or a block
 *   endMinglCall       hang up, or stop ringing
 * Sound and picture go through LiveKit, locked with a key the two phones agree on (their private chat's group, ADR 0067).
 * FLOQR and LiveKit never get that key. Nothing is recorded. Deploy tag: [firebase-deploy-mingl-messaging].
 * Rules: ./mingl-calls-core.js. ADR: docs/adr/0070-mingl-calls.md */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const core = require("./mingl-calls-core");
const mm = require("./mingl-messaging-core");

if (!admin.apps.length) admin.initializeApp();

const LIVEKIT_ENV = defineSecret("LIVEKIT_ENV"); // the three lines LiveKit's page offers to copy
const OPTS = {region: "us-central1", timeoutSeconds: 20, memory: "256MiB", secrets: [LIVEKIT_ENV]};
const {FieldValue, Timestamp} = admin.firestore;
const db = () => admin.firestore();
const col = name => db().collection(name);
const refused = (code, message) => new HttpsError(code, message);
const gone = () => refused("failed-precondition", "call_over");

async function person(request) {
  const uid = request.auth?.uid;
  if (!uid) throw refused("unauthenticated", "Sign in to use Mingl.");
  await require("./feature-services-functions").__featureServiceHelpers.assertFeatureAccess(request.auth, core.FEATURE_KEY, request);
  await require("./age-gate-functions").__ageGateHelpers.assertAdult(uid);
  return uid;
}

function server() {
  const found = core.readServer(LIVEKIT_ENV.value());
  if (!found) throw refused("failed-precondition", "calls_not_set_up");
  return found;
}

/** Still a match, the chat still open and private. */
async function openChat(roomId, uid) {
  const id = mm.text(roomId, 320);
  if (!/^mingl_[^/]+$/.test(id)) throw refused("not-found", "chat_not_found");
  const snap = await col("chatRooms").doc(id).get();
  const room = snap.exists ? snap.data() : null;
  const people = room?.participants || [];
  if (!room || room.type !== "mingl" || people.length !== 2 || !people.includes(uid)) throw refused("not-found", "chat_not_found");
  const other = people.find(p => p !== uid);
  if (room.status === "closed" || room.blocked || !(await require("./botdee-session-store").friendGate(uid, other)).ok) throw refused("failed-precondition", "chat_closed");
  if (!room.private) throw refused("failed-precondition", "call_needs_private");
  return {id, room, other};
}

async function throttle(uid, nowMs) {
  const ref = col(mm.THROTTLE).doc(`${uid}_call`);
  const ok = await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = mm.rateVerdict(snap.exists ? snap.data() : null, core.LIMITS.call, nowMs);
    if (next.ok) tx.set(ref, {...next.row, uid, expireAt: Timestamp.fromMillis(next.row.startMs + core.LIMITS.call.windowMs)});
    return next.ok;
  });
  if (!ok) throw refused("resource-exhausted", "too_many_tries");
}

const lineRow = (callId, call, nowMs) => ({
  callId, roomId: call.roomId, callerUid: call.callerUid, video: call.video, state: call.state, ringUntilMs: call.ringUntilMs,
  expireAt: Timestamp.fromMillis(nowMs + core.KEEP_MS)
});

exports.startMinglCall = onCall(OPTS, async request => {
  const uid = await person(request);
  const lk = server();
  const nowMs = Date.now();
  const {id: roomId, room, other} = await openChat(request.data?.roomId, uid);
  const epoch = core.epochOf(request.data?.epoch);
  const callId = request.data?.callId; // made by the phone, because the call's key depends on it
  if (epoch === null || !core.isId(callId)) throw refused("invalid-argument", "bad_request");
  const [me, them] = (await db().getAll(col("users").doc(uid), col("users").doc(other))).map(s => (s.exists ? s.data() || {} : {}));
  // The test call server is in the US, so Europe waits for one there, as translation does.
  if (mm.countryBlock(me, them) || core.callsClosedIn(me) || core.callsClosedIn(them)) throw refused("failed-precondition", "country");
  await throttle(uid, nowMs);
  const callRef = col(core.CALLS).doc(callId);
  const lines = [uid, other].map(p => col(core.LINES).doc(p));
  const call = {
    roomId, participants: room.participants, callerUid: uid, video: request.data?.video === true, state: "ringing", epoch,
    server: core.newId(), seats: {[uid]: core.newId(), [other]: core.newId()},
    createdAtMs: nowMs, ringUntilMs: nowMs + core.RING_MS, expireAt: Timestamp.fromMillis(nowMs + core.KEEP_MS)
  };
  await db().runTransaction(async tx => {
    const [mine, theirs, taken] = await Promise.all([...lines.map(l => tx.get(l)), tx.get(callRef)]);
    if (taken.exists) throw refused("already-exists", "bad_request");
    const held = await Promise.all([mine, theirs].map(async line => {
      const now = line.exists ? await tx.get(col(core.CALLS).doc(line.data().callId)) : null;
      return now?.exists && core.live(now.data(), nowMs) ? now.data() : null;
    }));
    if (held[0]) throw refused("failed-precondition", held[0].participants.includes(other) && held[0].callerUid === other ? "call_waiting" : "in_a_call");
    if (held[1]) throw refused("failed-precondition", "line_busy");
    tx.set(callRef, call);
    lines.forEach(l => tx.set(l, lineRow(callId, call, nowMs)));
  });
  return {callId, url: lk.url, pass: core.joinPass(lk, call.server, call.seats[uid], nowMs), ringUntilMs: call.ringUntilMs};
});

/** The call, for one of its two people. */
async function callOf(request, uid, tx) {
  const callId = request.data?.callId;
  if (!core.isId(callId)) throw refused("invalid-argument", "bad_request");
  const ref = col(core.CALLS).doc(callId);
  const snap = await (tx ? tx.get(ref) : ref.get());
  if (!snap.exists || !snap.data().participants.includes(uid)) throw refused("not-found", "call_not_found");
  return {callId, ref, call: snap.data()};
}

/** End it for both, once. A decline looks like no answer to the caller. Leaves one line in the chat, and a note in the Inbox when nobody answered. */
async function finish(callId, reason) {
  const nowMs = Date.now();
  const ref = col(core.CALLS).doc(callId);
  const ended = await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const call = snap.exists ? snap.data() : null;
    if (!call || call.state === "ended") return null;
    const lines = await Promise.all(call.participants.map(p => tx.get(col(core.LINES).doc(p))));
    const chat = await tx.get(col("chatRooms").doc(call.roomId));
    tx.update(ref, {state: "ended", endedAtMs: nowMs, endReason: reason === "declined" ? "not_answered" : reason, expireAt: Timestamp.fromMillis(nowMs + core.KEEP_MS)});
    lines.forEach(l => { if (l.exists && l.data().callId === callId) tx.delete(l.ref); });
    if (!chat.exists || chat.data().status === "closed") return call;
    tx.set(col("chatMessages").doc(), {
      roomId: call.roomId, roomType: "mingl", messageType: "system", connectionId: chat.data().connectionId || "", participants: call.participants,
      senderUid: "system", senderName: "System Message", ...core.chatLine(call, nowMs), createdAt: FieldValue.serverTimestamp()
    });
    if (!call.answeredAtMs && reason !== "declined") {
      tx.set(col("inboxNotifications").doc(), {
        recipientUid: call.participants.find(p => p !== call.callerUid), createdByUid: call.callerUid, type: "minglMissedCall", title: "Missed Mingl call",
        body: "Open the chat to see who called.", link: `./mingl-chat.html?room=${encodeURIComponent(call.roomId)}`, read: false,
        createdAt: FieldValue.serverTimestamp(), expireAt: Timestamp.fromMillis(nowMs + mm.REQUEST_TTL_MS)
      });
    }
    return call;
  });
  if (ended?.answeredAtMs) await closeOnServer(ended.server);
}

/** Put both phones out of the call. Their own pages leave too, so a failure here only waits for the empty room to close. */
async function closeOnServer(room) {
  try {
    const lk = server();
    const reply = await fetch(`${lk.url.replace(/^ws/, "http")}/twirp/livekit.RoomService/DeleteRoom`, {
      method: "POST", signal: AbortSignal.timeout(5000), body: JSON.stringify({room}),
      headers: {"Content-Type": "application/json", Authorization: `Bearer ${core.closePass(lk, room, Date.now())}`}
    });
    if (!reply.ok && reply.status !== 404) console.warn("Mingl call server", reply.status);
  } catch (error) { console.warn("Mingl call server", error?.name || "failed"); }
}

exports.answerMinglCall = onCall(OPTS, async request => {
  const uid = await person(request);
  const {callId, call} = await callOf(request, uid);
  if (call.callerUid === uid) throw refused("failed-precondition", "own_call");
  if (request.data?.accept !== true) {
    if (call.state === "ringing") await finish(callId, "declined");
    return {state: "ended"};
  }
  const lk = server();
  const epoch = core.epochOf(request.data?.epoch);
  if (epoch === null) throw refused("invalid-argument", "bad_request");
  await openChat(call.roomId, uid);
  const nowMs = Date.now();
  await db().runTransaction(async tx => {
    const {ref, call: now} = await callOf(request, uid, tx);
    if (now.state === "active") throw refused("failed-precondition", "answered_elsewhere");
    if (!core.live(now, nowMs)) throw gone();
    const next = {state: "active", answeredAtMs: nowMs, aliveUntilMs: nowMs + core.ALIVE_MS, epoch: Math.max(now.epoch, epoch)};
    tx.update(ref, next);
    now.participants.forEach(p => tx.set(col(core.LINES).doc(p), lineRow(callId, {...now, ...next}, nowMs)));
  });
  return {state: "active", url: lk.url, pass: core.joinPass(lk, call.server, call.seats[uid], nowMs)};
});

exports.minglCallAlive = onCall(OPTS, async request => {
  const uid = await person(request);
  const nowMs = Date.now();
  const {callId, call} = await callOf(request, uid);
  if (call.state !== "active") return {state: call.state};
  if (!core.live(call, nowMs)) { await finish(callId, "time"); return {state: "ended"}; }
  try { await openChat(call.roomId, uid); } catch (error) {
    if (!["not-found", "failed-precondition"].includes(error?.code)) throw error;
    await finish(callId, "closed"); // UnMingled, blocked, or the chat is gone
    return {state: "ended"};
  }
  const epoch = core.epochOf(request.data?.epoch);
  await db().runTransaction(async tx => {
    const {ref, call: now} = await callOf(request, uid, tx);
    if (now.state === "active") tx.update(ref, {aliveUntilMs: nowMs + core.ALIVE_MS, epoch: Math.max(now.epoch, epoch ?? 0)});
  });
  return {state: "active"};
});

/** Always open to the call's two people, so nobody is stuck in a call because a switch changed. */
exports.endMinglCall = onCall(OPTS, async request => {
  const uid = request.auth?.uid;
  if (!uid) throw refused("unauthenticated", "Sign in to use Mingl.");
  const {callId, call} = await callOf(request, uid);
  if (call.state !== "ended") await finish(callId, call.state === "active" ? "hung_up" : call.callerUid === uid ? "not_answered" : "declined");
  return {state: "ended"};
});

/** Export and account deletion (privacy-dsar-functions.js). The lines in the chat go with the chat. */
async function exportCalls(uid) {
  const snap = await col(core.CALLS).where("participants", "array-contains", uid).get();
  return {
    callsOfTheLastDay: snap.docs.map(d => d.data()).map(c => ({
      youCalled: c.callerUid === uid, video: c.video, startedAtMs: c.createdAtMs, answeredAtMs: c.answeredAtMs || 0, endedAtMs: c.endedAtMs || 0
    })),
    notice: "Calls are never recorded. FLOQR keeps who called whom and when for one day; the chat keeps a line for each call."
  };
}
async function eraseCalls(uid) {
  const snap = await col(core.CALLS).where("participants", "array-contains", uid).get();
  for (const d of snap.docs) {
    if (d.data().state === "active") await closeOnServer(d.data().server);
    for (const p of d.data().participants) {
      const line = await col(core.LINES).doc(p).get();
      if (line.exists && line.data().callId === d.id) await line.ref.delete();
    }
    await d.ref.delete();
  }
  await col(core.LINES).doc(uid).delete();
  await col(mm.THROTTLE).doc(`${uid}_call`).delete();
  return {calls: snap.docs.length};
}

exports.__minglCallHelpers = {exportCalls, eraseCalls};
