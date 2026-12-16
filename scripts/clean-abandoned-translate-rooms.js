#!/usr/bin/env node
"use strict";
/* Delete Translate rooms nobody ever joined: still open, only the host in them, no messages, not scheduled for later,
   and older than --min-age-minutes (default 30). Also deletes what hangs off a room: its host-only code doc, its
   join-code entry, and the invite notifications sent for it. Rooms with a second member or any message are never touched.
   Prints room ids, mode and age only: no names, emails or codes (the Actions log is public).
   node scripts/clean-abandoned-translate-rooms.js                                (dry run, every abandoned room)
   node scripts/clean-abandoned-translate-rooms.js --rooms id1,id2                (dry run, only those rooms)
   node scripts/clean-abandoned-translate-rooms.js --execute --confirm-project shoutoutdemo-5b402 --reason "why" */
const {firestoreFromCli} = require("./firestore-adc");
const {NOTIFY_AFTER_START_MS, codeBelongsTo, normalizeCode} = require("../functions/translate-core");

const PROJECT = "shoutoutdemo-5b402";

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : "";
}

/** True for a room nobody joined and nothing was said in, old enough to be sure it was dropped. */
function isAbandoned(room, nowMs, minAgeMs) {
  if (!room || room.status !== "open") return false;
  if ((room.memberUids || []).length > 1) return false;
  if (Number(room.turnCount || 0) > 0) return false;
  const start = Number(room.scheduledStartMs || 0);
  if (start > 0) {
    if (nowMs <= start + NOTIFY_AFTER_START_MS) return false;
    if (nowMs - start < minAgeMs) return false;
  }
  return nowMs - Number(room.createdAtMs || 0) >= minAgeMs;
}

/** Re-check room state and turns inside a transaction before deleting, and only delete a join code still owned by it. */
async function deleteIfAbandoned(db, roomRef, nowMs, minAgeMs) {
  const deleted = await db.runTransaction(async tx => {
    const freshSnap = await tx.get(roomRef);
    if (!freshSnap.exists) return false;
    const room = freshSnap.data();
    if (!isAbandoned(room, nowMs, minAgeMs)) return false;
    const turnsSnap = await tx.get(roomRef.collection("turns").limit(1));
    if (!turnsSnap.empty) return false;
    const hostRef = roomRef.collection("translateRoomPrivate").doc("host");
    const hostSnap = await tx.get(hostRef);
    const code = normalizeCode((hostSnap.exists && hostSnap.data()?.code) || room.code || "");
    let ownedCodeRef = null;
    if (code) {
      const codeRef = db.collection("translateRoomCodes").doc(code);
      const codeSnap = await tx.get(codeRef);
      if (codeSnap.exists && codeBelongsTo(codeSnap.data(), roomRef.id)) ownedCodeRef = codeRef;
    }
    if (ownedCodeRef) tx.delete(ownedCodeRef);
    tx.delete(hostRef);
    tx.delete(roomRef);
    return true;
  });
  if (!deleted) return false;
  const invites = await db.collection("inboxNotifications")
    .where("type", "==", "translateInvite").where("link", "==", `./translate.html?invite=${encodeURIComponent(roomRef.id)}`).get();
  if (!invites.empty) {
    const batch = db.batch();
    invites.docs.forEach(i => batch.delete(i.ref));
    await batch.commit();
  }
  return true;
}

async function main() {
  const execute = process.argv.includes("--execute");
  const reason = arg("reason");
  const only = new Set(String(arg("rooms") || "").split(",").map(s => s.trim()).filter(Boolean).filter(s => s !== "all"));
  const minAgeMs = (Number(arg("min-age-minutes")) || 30) * 60 * 1000;
  if (execute && (arg("confirm-project") !== PROJECT || reason.length < 10)) {
    console.error(`--execute needs --confirm-project ${PROJECT} and --reason (10+ characters).`);
    process.exit(2);
  }
  const {db, cleanup} = await firestoreFromCli(PROJECT);
  try {
    const now = Date.now();
    const snap = await db.collection("translateRooms").where("status", "==", "open").get();
    const rooms = snap.docs.filter(d => (!only.size || only.has(d.id)) && isAbandoned(d.data(), now, minAgeMs));
    console.log(`${execute ? "EXECUTE" : "DRY RUN"}: ${rooms.length} abandoned room(s) of ${snap.size} open`);
    rooms.forEach(d => {
      const r = d.data();
      console.log(`  ${d.id}  ${r.mode || "?"}  ${Math.round((now - Number(r.createdAtMs || 0)) / 60000)} min old`);
    });
    if (!execute) return;
    let deleted = 0;
    let skipped = 0;
    for (const d of rooms) {
      if (await deleteIfAbandoned(db, d.ref, Date.now(), minAgeMs)) deleted++;
      else skipped++;
    }
    console.log(`Done: ${deleted} room(s) deleted${skipped ? `, ${skipped} skipped (no longer abandoned)` : ""}. Reason: ${reason}`);
  } finally {
    await cleanup?.();
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {isAbandoned, deleteIfAbandoned};
