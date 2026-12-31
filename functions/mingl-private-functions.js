/* Private Mingl chats, callables. FloqR stores locked messages and public keys only; nothing here can open a message.
 *   minglPrivateDevice / minglPrivateRemoveDevice / minglPrivateAddPackages / minglPrivateClaimPackages    devices
 *   minglPrivateRoom / minglPrivateCommit                          the group behind a chat, one change at a time
 *   minglPrivateAskResend / minglPrivateResendDone                 a new phone could not open a message
 *   minglPrivateBackup / minglPrivateAddWay / minglPrivateResetBackup / minglPrivatePutHistory / minglPrivateGetHistory
 * All collections are Functions-only. Rules: ./mingl-private-core.js. ADR: docs/adr/0067-private-mingl-chats.md */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const core = require("./mingl-private-core");

if (!admin.apps.length) admin.initializeApp();
const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const {Timestamp} = admin.firestore;
const db = () => admin.firestore();
const col = name => db().collection(name);
const at = ms => Timestamp.fromMillis(ms);
const bad = () => new HttpsError("invalid-argument", "bad_request");

/** `open`: also for someone who lost access to the feature, so they can still remove a phone or read their own backup. */
async function person(request, {open = false} = {}) {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in to use Mingl.");
  if (!open) {
    await require("./feature-services-functions").__featureServiceHelpers.assertFeatureAccess(request.auth, core.FEATURE_KEY, request);
    await require("./age-gate-functions").__ageGateHelpers.assertAdult(uid);
  }
  return uid;
}

async function throttle(uid, kind) {
  const nowMs = Date.now();
  const limit = core.LIMITS[kind];
  const ref = col(core.THROTTLE).doc(`${uid}_${kind}`);
  const ok = await db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    const next = core.rateVerdict(snap.exists ? snap.data() : null, limit, nowMs);
    if (next.ok) tx.set(ref, {...next.row, uid, expireAt: at(next.row.startMs + limit.windowMs)});
    return next.ok;
  });
  if (!ok) throw new HttpsError("resource-exhausted", "too_many_tries");
}

const rowsOf = async (collection, field, value) => (await col(collection).where(field, "==", value).get()).docs;
const devicesOf = async uid => (await rowsOf(core.DEVICES, "uid", uid)).map(d => d.data());
const packagesOf = (uid, deviceId) => rowsOf(core.PACKAGES, "device", core.deviceName(uid, deviceId));
const live = docs => docs.filter(d => d.data().expiresAtMs > Date.now());

async function ownDevice(uid, deviceId) {
  if (!core.isId(deviceId)) throw bad();
  const snap = await col(core.DEVICES).doc(core.deviceName(uid, deviceId)).get();
  if (!snap.exists || snap.data().removed) throw new HttpsError("failed-precondition", "device_removed");
  return snap.data();
}

/** An open Mingl chat of this person with people they are still a match with. */
async function openRoom(roomId, uid) {
  if (!core.isRoomId(roomId)) throw bad();
  const snap = await col("chatRooms").doc(roomId).get();
  const room = snap.exists ? snap.data() : null;
  const people = room?.participants || [];
  if (!room || room.type !== "mingl" || !people.includes(uid) || people.length < 2) throw new HttpsError("not-found", "chat_not_found");
  const {friendGate} = require("./botdee-session-store");
  const gates = await Promise.all(people.filter(p => p !== uid).map(p => friendGate(uid, p)));
  if (room.status === "closed" || room.blocked || !gates.every(g => g.ok)) throw new HttpsError("failed-precondition", "chat_closed");
  return people;
}

async function retire(uid, deviceIds) {
  for (const id of deviceIds) {
    await col(core.DEVICES).doc(core.deviceName(uid, id)).update({removed: true, removedAtMs: Date.now()});
    const batch = db().batch();
    (await packagesOf(uid, id)).forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
}

const publicDevices = rows => rows.filter(d => !d.removed).map(d => ({deviceId: d.deviceId, addedAtMs: d.addedAtMs, lastSeenAtMs: d.lastSeenAtMs}));

// ---------------------------------------------------------------- devices

exports.minglPrivateDevice = onCall(OPTS, async request => {
  const uid = await person(request);
  const {deviceId, key} = request.data || {};
  if (!core.isId(deviceId) || !core.isKey(key)) throw bad();
  const ref = col(core.DEVICES).doc(core.deviceName(uid, deviceId));
  const nowMs = Date.now();
  const before = await ref.get();
  if (before.exists) {
    if (before.data().key !== key) throw new HttpsError("already-exists", "device_taken"); // a device never changes its key
    if (before.data().removed) return {removed: true};
    await ref.update({lastSeenAtMs: nowMs});
  } else {
    await throttle(uid, "newDevice");
    await ref.set({uid, deviceId, key, addedAtMs: nowMs, lastSeenAtMs: nowMs, removed: false});
  }
  const rows = await devicesOf(uid);
  const old = core.toRetire(rows, deviceId, nowMs);
  await retire(uid, old);
  return {removed: false, packages: live(await packagesOf(uid, deviceId)).length, devices: publicDevices(rows.filter(d => !old.includes(d.deviceId)))};
});

exports.minglPrivateRemoveDevice = onCall(OPTS, async request => {
  const uid = await person(request, {open: true});
  await ownDevice(uid, request.data?.deviceId);
  await retire(uid, [request.data.deviceId]);
  return {devices: publicDevices(await devicesOf(uid))};
});

exports.minglPrivateAddPackages = onCall(OPTS, async request => {
  const uid = await person(request);
  const {deviceId, packages} = request.data || {};
  await ownDevice(uid, deviceId);
  if (!Array.isArray(packages) || !packages.length || packages.length > core.MAX_PACKAGES) throw bad();
  if (packages.some(p => !core.isId(p?.id) || !core.isBox(p.data, core.SIZE.package))) throw bad();
  const device = core.deviceName(uid, deviceId);
  if (live(await packagesOf(uid, deviceId)).length + packages.length > core.MAX_PACKAGES) throw new HttpsError("resource-exhausted", "too_many_packages");
  const expiresAtMs = Date.now() + core.PACKAGE_TTL_MS;
  const batch = db().batch();
  packages.forEach(p => batch.set(col(core.PACKAGES).doc(`${device}|${p.id}`), {uid, device, data: p.data, expiresAtMs, expireAt: at(expiresAtMs)}));
  await batch.commit();
  return {ok: true};
});

/** One package per device, each handed out once. */
exports.minglPrivateClaimPackages = onCall(OPTS, async request => {
  const uid = await person(request);
  const {roomId, devices} = request.data || {};
  const people = await openRoom(roomId, uid);
  if (!Array.isArray(devices) || !devices.length || devices.length > 60 || devices.some(d => !people.includes(d?.uid) || !core.isId(d.deviceId))) throw bad();
  await throttle(uid, "claim");
  const packages = [];
  for (const d of devices) {
    const row = await col(core.DEVICES).doc(core.deviceName(d.uid, d.deviceId)).get();
    if (!row.exists || row.data().removed) continue;
    for (const doc of live(await packagesOf(d.uid, d.deviceId))) {
      const data = await db().runTransaction(async tx => {
        const snap = await tx.get(doc.ref);
        if (!snap.exists) return ""; // someone else took it
        tx.delete(doc.ref);
        return snap.data().data;
      });
      if (data) { packages.push({uid: d.uid, deviceId: d.deviceId, data}); break; }
    }
  }
  return {packages};
});

// ---------------------------------------------------------------- the group behind a chat

exports.minglPrivateRoom = onCall(OPTS, async request => {
  const uid = await person(request);
  const {roomId, deviceId, since = -1} = request.data || {};
  if (!Number.isSafeInteger(since)) throw bad();
  const people = await openRoom(roomId, uid);
  await ownDevice(uid, deviceId);
  // Read before the changes, so a change made meanwhile is only seen next time.
  const snap = await col(core.ROOMS).doc(roomId).get();
  const group = snap.exists ? snap.data() : null;
  const [devices, welcome, resends] = await Promise.all([
    Promise.all(people.map(devicesOf)),
    col(core.WELCOMES).doc(`${roomId}|${core.deviceName(uid, deviceId)}`).get(),
    rowsOf(core.RESENDS, "roomId", roomId)
  ]);
  const epoch = group ? group.epoch : -1;
  const from = Math.max(since, welcome.exists && since < 0 ? welcome.data().epoch : since, 0);
  const refs = [];
  for (let e = Math.max(from, epoch - 200); e < epoch; e += 1) refs.push(col(core.COMMITS).doc(`${roomId}|${e}`));
  const commits = (await Promise.all(refs.map(r => r.get()))).filter(d => d.exists).map(d => ({epoch: d.data().epoch, by: d.data().by, data: d.data().data}));
  return {
    participants: people, epoch, groupInfo: group?.groupInfo || "", createdBy: group?.createdBy || "",
    devices: devices.flat().map(d => ({uid: d.uid, deviceId: d.deviceId, key: d.key, removed: d.removed === true})),
    commits, welcome: welcome.exists ? {epoch: welcome.data().epoch, data: welcome.data().data} : null,
    resend: resends.map(d => d.data()).filter(r => r.senderUid === uid).map(r => r.id)
  };
});

exports.minglPrivateCommit = onCall(OPTS, async request => {
  const uid = await person(request);
  const c = core.readCommit(request.data);
  if (!c) throw bad();
  const people = await openRoom(c.roomId, uid);
  await ownDevice(uid, c.deviceId);
  if (c.welcomeFor.some(name => !people.includes(name.split("|")[0]) || !core.isId(name.split("|")[1]))) throw bad();
  if (c.epoch === -1) {
    // A chat turns private only when everyone in it has a device that can read it. Until then it stays an ordinary chat.
    const able = await Promise.all(people.map(async p => (await devicesOf(p)).some(d => !d.removed)));
    if (!able.every(Boolean)) throw new HttpsError("failed-precondition", "other_not_ready");
  }
  await throttle(uid, "commit");
  const nowMs = Date.now();
  const by = core.deviceName(uid, c.deviceId);
  const ref = col(core.ROOMS).doc(c.roomId);
  const roomRef = col("chatRooms").doc(c.roomId);
  return db().runTransaction(async tx => {
    const [snap, chat] = await Promise.all([tx.get(ref), tx.get(roomRef)]);
    const epoch = snap.exists ? snap.data().epoch : -1;
    if (epoch !== c.epoch) return {ok: false, epoch};
    tx.set(ref, {
      participants: people, epoch: epoch + 1, groupInfo: c.groupInfo, createdBy: snap.exists ? snap.data().createdBy : by, updatedAtMs: nowMs
    });
    if (c.commit) tx.set(col(core.COMMITS).doc(`${c.roomId}|${epoch}`), {roomId: c.roomId, epoch, by, data: c.commit, expireAt: at(nowMs + core.COMMIT_TTL_MS)});
    c.welcomeFor.forEach(name => tx.set(col(core.WELCOMES).doc(`${c.roomId}|${name}`), {
      roomId: c.roomId, uid: name.split("|")[0], epoch: epoch + 1, data: c.welcome, expireAt: at(nowMs + core.WELCOME_TTL_MS)
    }));
    if (!chat.data()?.private) {
      // From here on the database rules refuse a readable message in this chat.
      tx.update(roomRef, {private: {sinceMs: nowMs}, lastMessage: ""});
      tx.set(col("chatMessages").doc(`private_${c.roomId}`), {
        roomId: c.roomId, roomType: "mingl", messageType: "system", connectionId: chat.data()?.connectionId || "", participants: people, senderUid: "system",
        senderName: "System Message", systemKey: "mm.privateOn", systemName: "", createdAt: at(nowMs),
        body: "This chat is private from here on. Only the two of you can read new messages. Earlier messages were not locked."
      });
    }
    return {ok: true, epoch: epoch + 1};
  });
});

// ---------------------------------------------------------------- messages a new phone could not open

exports.minglPrivateAskResend = onCall(OPTS, async request => {
  const uid = await person(request);
  const ids = core.readIds(request.data?.ids);
  if (!ids) throw bad();
  const roomId = request.data.roomId;
  await openRoom(roomId, uid);
  await throttle(uid, "resend");
  const snaps = await Promise.all(ids.map(id => col("chatMessages").doc(id).get()));
  const nowMs = Date.now();
  const batch = db().batch();
  snaps.filter(s => s.exists && s.data().roomId === roomId && s.data().senderUid !== uid).forEach(s => batch.set(col(core.RESENDS).doc(`${s.id}|${uid}`), {
    id: s.id, roomId, senderUid: s.data().senderUid, askedBy: uid, expireAt: at(nowMs + core.RESEND_TTL_MS)
  }));
  batch.update(col("chatRooms").doc(roomId), {privateAskedAtMs: nowMs}); // an open chat on the sender's phone sees this and answers
  await batch.commit();
  return {ok: true};
});

exports.minglPrivateResendDone = onCall(OPTS, async request => {
  const uid = await person(request);
  const ids = core.readIds(request.data?.ids, 500);
  if (!ids || !core.isRoomId(request.data.roomId)) throw bad();
  const mine = (await rowsOf(core.RESENDS, "senderUid", uid)).filter(d => d.data().roomId === request.data.roomId && ids.includes(d.data().id));
  const batch = db().batch();
  mine.forEach(d => batch.delete(d.ref));
  await batch.commit();
  return {ok: true};
});

// ---------------------------------------------------------------- the patron's locked backup

exports.minglPrivateBackup = onCall(OPTS, async request => {
  const uid = await person(request, {open: true});
  const snap = await col(core.BACKUPS).doc(uid).get();
  return snap.exists ? {on: true, keyId: snap.data().keyId, ways: snap.data().ways} : {on: false, keyId: "", ways: []};
});

exports.minglPrivateAddWay = onCall(OPTS, async request => {
  const uid = await person(request);
  const way = core.readWay(request.data?.way);
  const keyId = request.data?.keyId;
  if (!way || !core.isId(keyId)) throw bad();
  await throttle(uid, "way");
  const ref = col(core.BACKUPS).doc(uid);
  return db().runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.data().keyId !== keyId) return {ok: false};
    const ways = snap.exists ? snap.data().ways : [];
    // A new recovery key replaces the old one, which stops working.
    const next = [...ways.filter(w => way.kind !== "recovery" || w.kind !== "recovery"), {...way, addedAtMs: Date.now()}];
    if (next.length > core.MAX_WAYS) throw new HttpsError("resource-exhausted", "too_many_ways");
    tx.set(ref, {uid, keyId, ways: next, updatedAtMs: Date.now()});
    return {ok: true};
  });
});

async function deleteHistory(uid) {
  let count = 0;
  for (;;) {
    const {docs} = await col(core.HISTORY).where("uid", "==", uid).limit(300).get();
    if (!docs.length) return count;
    const batch = db().batch();
    docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    count += docs.length;
  }
}

/** Both the passkey and the recovery key are lost: old chats are gone, and a new backup can start. */
exports.minglPrivateResetBackup = onCall(OPTS, async request => {
  const uid = await person(request, {open: true});
  if (request.data?.confirm !== "delete-my-backup") throw bad();
  await col(core.BACKUPS).doc(uid).delete();
  return {deleted: await deleteHistory(uid)};
});

async function backupIs(uid, keyId) {
  const snap = await col(core.BACKUPS).doc(uid).get();
  return snap.exists && snap.data().keyId === keyId;
}

exports.minglPrivatePutHistory = onCall(OPTS, async request => {
  const uid = await person(request);
  const items = core.readHistory(request.data?.items);
  if (!items) throw bad();
  if (!(await backupIs(uid, request.data.keyId))) return {ok: false};
  const refs = items.map(i => col(core.HISTORY).doc(`${uid}|${i.id}`));
  const old = await Promise.all(refs.map(r => r.get()));
  const batch = db().batch();
  items.forEach((item, i) => {
    const kept = old[i].exists ? old[i].data() : null;
    if (kept && kept.keyId === request.data.keyId && kept.rev >= item.rev) return;
    batch.set(refs[i], {uid, keyId: request.data.keyId, ...item, savedAtMs: Date.now()});
  });
  await batch.commit();
  return {ok: true};
});

exports.minglPrivateGetHistory = onCall(OPTS, async request => {
  const uid = await person(request, {open: true});
  const ids = core.readIds(request.data?.ids);
  if (!ids) throw bad();
  const snaps = await Promise.all(ids.map(id => col(core.HISTORY).doc(`${uid}|${id}`).get()));
  return {items: snaps.filter(s => s.exists && s.data().keyId === request.data.keyId).map(s => {
    const {id, rev, iv, data} = s.data();
    return {id, rev, iv, data};
  })};
});

// ---------------------------------------------------------------- data requests

/** What FloqR holds about a person's private chats. The words are locked: the patron's own phone exports those. */
async function exportPrivate(uid) {
  const [devices, backup] = await Promise.all([devicesOf(uid), col(core.BACKUPS).doc(uid).get()]);
  return {
    phonesAndComputers: devices.map(d => ({addedAtMs: d.addedAtMs, lastSeenAtMs: d.lastSeenAtMs, removed: d.removed === true})),
    backup: backup.exists ? {waysToOpen: backup.data().ways.map(w => ({kind: w.kind, addedAtMs: w.addedAtMs}))} : null,
    notice: "FLOQR can't open private chats. Export the words from Mingl Chat on your own phone or computer."
  };
}

/** Account deletion, or an account merged into another (`groups: false`: the chats go on under the kept account). The locked messages themselves are chatMessages and go with Mingl's own deletion. */
async function erasePrivate(uid, {groups = true} = {}) {
  const out = {};
  const gone = async (collection, field) => {
    const docs = await rowsOf(collection, field, uid);
    for (let i = 0; i < docs.length; i += 300) {
      const batch = db().batch();
      docs.slice(i, i + 300).forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
    return docs.length;
  };
  const rooms = !groups ? [] : (await col(core.ROOMS).where("participants", "array-contains", uid).get()).docs;
  for (const room of rooms) {
    for (const d of [...await rowsOf(core.COMMITS, "roomId", room.id), ...await rowsOf(core.WELCOMES, "roomId", room.id), ...await rowsOf(core.RESENDS, "roomId", room.id)]) await d.ref.delete();
    await room.ref.delete();
  }
  out.groups = rooms.length;
  out.packages = await gone(core.PACKAGES, "uid");
  out.devices = await gone(core.DEVICES, "uid");
  out.history = await deleteHistory(uid);
  await col(core.BACKUPS).doc(uid).delete();
  await gone(core.THROTTLE, "uid");
  return out;
}

exports.__minglPrivateHelpers = {exportPrivate, erasePrivate};
