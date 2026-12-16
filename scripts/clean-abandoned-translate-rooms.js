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
function isAbandoned(room, nowMs, minAgeMs) {
  if (!room || room.status !== "open") return false;
  if ((room.memberUids || []).length > 1) return false;
  if (Number(room.turnCount || 0) > 0) return false;
  if (Number(room.scheduledStartMs || 0) > nowMs) return false;
  return nowMs - Number(room.createdAtMs || 0) >= minAgeMs;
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
    for (const d of rooms) {
      const r = d.data();
      const batch = db.batch();
      const turns = await d.ref.collection("turns").get(); // none expected; removed anyway
      turns.docs.forEach(t => batch.delete(t.ref));
      batch.delete(d.ref.collection("translateRoomPrivate").doc("host"));
      const code = (await d.ref.collection("translateRoomPrivate").doc("host").get()).data()?.code || r.code || "";
      if (code) batch.delete(db.collection("translateRoomCodes").doc(String(code)));
      const invites = await db.collection("inboxNotifications")
        .where("type", "==", "translateInvite").where("link", "==", `./translate.html?invite=${encodeURIComponent(d.id)}`).get();
      invites.docs.forEach(i => batch.delete(i.ref));
      batch.delete(d.ref);
      await batch.commit();
    }
    console.log(`Done: ${rooms.length} room(s) deleted. Reason: ${reason}`);
  } finally {
    await cleanup?.();
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {isAbandoned};
