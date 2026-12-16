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

const PROJECT = "shoutoutdemo-5b402";

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : "";
}

/** True for a room nobody joined and nothing was said in, old enough to be sure it was dropped. */
const SCHEDULED_GRACE_MS = 2 * 60 * 60 * 1000; // guests may still arrive well after a scheduled start

function isAbandoned(room, nowMs, minAgeMs) {
  if (!room || room.status !== "open") return false;
  if ((room.memberUids || []).length > 1) return false;
  if (Number(room.turnCount || 0) > 0) return false;
  const start = Number(room.scheduledStartMs || 0);
  if (start > nowMs) return false;
  // A scheduled room's clock starts after its start time plus a grace period, not when it was created.
  const since = start ? start + SCHEDULED_GRACE_MS : Number(room.createdAtMs || 0);
  return nowMs - since >= minAgeMs;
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
    for (const d of rooms) {
      // Re-check inside a transaction: the room may have gained a guest or a message since the list was made.
      const done = await db.runTransaction(async tx => {
        const fresh = await tx.get(d.ref);
        if (!fresh.exists || !isAbandoned(fresh.data(), Date.now(), minAgeMs)) return false;
        const turns = await tx.get(d.ref.collection("turns").limit(1));
        if (!turns.empty) return false; // someone spoke: never delete
        const hostRef = d.ref.collection("translateRoomPrivate").doc("host");
        const host = await tx.get(hostRef);
        const code = String(host.data()?.code || fresh.data().code || "");
        const codeRef = code ? db.collection("translateRoomCodes").doc(code) : null;
        const codeSnap = codeRef ? await tx.get(codeRef) : null;
        const invites = await tx.get(db.collection("inboxNotifications")
          .where("type", "==", "translateInvite").where("link", "==", `./translate.html?invite=${encodeURIComponent(d.id)}`));
        if (host.exists) tx.delete(hostRef);
        // Join codes are reused after they expire: only remove the entry if it still points at this room.
        if (codeSnap?.exists && codeSnap.data().roomId === d.id) tx.delete(codeRef);
        invites.docs.forEach(i => tx.delete(i.ref));
        tx.delete(d.ref);
        return true;
      });
      if (done) deleted++; else console.log(`  skipped ${d.id}: changed since the list was made`);
    }
    console.log(`Done: ${deleted} room(s) deleted. Reason: ${reason}`);
  } finally {
    await cleanup?.();
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {isAbandoned};
