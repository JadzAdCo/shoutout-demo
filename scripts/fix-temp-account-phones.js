#!/usr/bin/env node
"use strict";
/* Give each temp_*@floqr-demo.com account its own made-up US number (202-555-01xx) instead of the shared SMS sink
   +12027330274, so "Patron accounts (same mobile)" stops matching them all. Demo SMS still goes to the sink.
   Dry run by default. Never touches Firebase Auth. Only temp_*@floqr-demo.com users are changed; any other user that
   holds the sink number (for example one with no email) is listed and left alone.
   node scripts/fix-temp-account-phones.js                      (dry run)
   node scripts/fix-temp-account-phones.js --execute --confirm-project shoutoutdemo-5b402 --reason "why" */
const path = require("path");
const {demoPhoneForEmail, isFloqrDemoEmail, DEMO_SMS_SINK} = require("../functions/demo-delivery");
const {firestoreFromCli} = require("./firestore-adc");

const PROJECT = "shoutoutdemo-5b402";
const SINK_INDEX_ID = `p${DEMO_SMS_SINK.replace(/\D/g, "")}`;

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : "";
}

function plan(users) {
  const changes = [];
  const skipped = [];
  const used = new Set();
  users.forEach(u => {
    const phone = String(u.phoneE164 || u.phone || "");
    if (phone !== DEMO_SMS_SINK) return;
    const to = isFloqrDemoEmail(u.email) ? demoPhoneForEmail(u.email) : "";
    if (!to || used.has(to)) { skipped.push(u); return; }
    used.add(to);
    changes.push({uid: u.uid, email: u.email, from: phone, to});
  });
  return {changes, skipped};
}

async function main() {
  const execute = process.argv.includes("--execute");
  const reason = arg("reason");
  if (execute && (arg("confirm-project") !== PROJECT || reason.length < 10)) {
    console.error(`--execute needs --confirm-project ${PROJECT} and --reason (10+ characters).`);
    process.exit(2);
  }
  const {db, cleanup} = await firestoreFromCli(PROJECT);
  try {
    const snap = await db.collection("users").where("phoneE164", "==", DEMO_SMS_SINK).get();
    const snap2 = await db.collection("users").where("phone", "==", DEMO_SMS_SINK).get();
    const byUid = new Map();
    [...snap.docs, ...snap2.docs].forEach(d => byUid.set(d.id, {uid: d.id, ...d.data()}));
    const {changes, skipped} = plan([...byUid.values()]);
    console.log(`${execute ? "EXECUTE" : "DRY RUN"}: ${changes.length} change(s), ${skipped.length} left alone`);
    changes.forEach(c => console.log(`  ${c.uid}  ${c.email}  ${c.from} -> ${c.to}`));
    skipped.forEach(u => console.log(`  LEFT ALONE ${u.uid}  email=${u.email || "-"}  (not a temp_ demo account)`));
    if (!execute) return;
    for (const c of changes) {
      const batch = db.batch();
      const patch = {phone: c.to, phoneE164: c.to, phoneNormalized: c.to.replace(/\D/g, ""), updatedAtMs: Date.now()};
      batch.set(db.collection("users").doc(c.uid), patch, {merge: true});
      batch.set(db.collection("userProfiles").doc(c.uid), {phone: c.to}, {merge: true});
      batch.set(db.collection("phoneIndex").doc(`p${c.to.replace(/\D/g, "")}`), {uid: c.uid, phoneE164: c.to, updatedAtMs: Date.now()}, {merge: true});
      await batch.commit();
    }
    const idx = await db.collection("phoneIndex").doc(SINK_INDEX_ID).get();
    if (idx.exists && changes.some(c => c.uid === idx.data().uid)) await idx.ref.delete();
    console.log(`Done. Reason: ${reason}`);
  } finally {
    await cleanup?.();
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {plan};
