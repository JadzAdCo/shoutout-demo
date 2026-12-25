#!/usr/bin/env node
"use strict";
/* Owner, Dec 25 2026: set one venue's VIP Door Pass price (the same field Club Admin > Passes writes). */
const {firestoreFromCli} = require("./firestore-adc");

const CLUB = "temp-democlub-1";
const CENTS = 5000;

(async () => {
  const {db, cleanup} = await firestoreFromCli("shoutoutdemo-5b402");
  try {
    const club = await db.collection("clubLocations").doc(CLUB).get();
    const name = String(club.data()?.locationName || club.data()?.name || "");
    if (!/aurelia/i.test(name)) throw new Error(`Expected Aurelia at ${CLUB}, found "${name}". Nothing written.`);
    const ref = db.collection("passTransferSettings").doc(CLUB);
    console.log("Venue:", name, "| price before (cents):", (await ref.get()).data()?.doorPriceCents || 0);
    await ref.set({doorPriceCents: CENTS, updatedAtMs: Date.now()}, {merge: true});
    console.log("Price now (cents):", (await ref.get()).data().doorPriceCents);
    const row = club.data() || {};
    console.log("Payment collector:", row.vipSettings?.paymentCollector || row.vipPosConnection?.paymentCollector || "(default)");
  } finally {
    await cleanup();
  }
})().catch(error => {
  console.error(error.message || error);
  process.exit(1);
});
