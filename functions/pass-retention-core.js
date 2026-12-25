/* s3.5.096 (ADR 0034): how long pass records are kept, and the door check-in proof on the payment record.
 * The number of days is set in Master Admin → Legal & Retention → Data Retention
 * (privacySettings/retention.passKeepDays). Deletion is the Firestore TTL policy on passes.expireAt. */
"use strict";

const {passExpiresAtMs} = require("./passes-core");

const DEFAULT_PASS_KEEP_DAYS = 30;
const MIN_PASS_KEEP_DAYS = 7;
const MAX_PASS_KEEP_DAYS = 365;
/* A pass issued without a date never expires, so it is treated as ending a year after it was made. A table
   guest pass keeps its earlier rule: counted from the day it was made. */
const NO_NIGHT_DAYS = 365;
const DAY_MS = 86400000;
const PAGE = 300;

function keepDaysOf(doc) {
  const n = Math.round(Number(doc?.passKeepDays));
  return n >= MIN_PASS_KEEP_DAYS && n <= MAX_PASS_KEEP_DAYS ? n : DEFAULT_PASS_KEEP_DAYS;
}

/** When a pass record is deleted: the days kept, counted from the end of the pass. */
function passDeleteAtMs(row = {}, keepDays = DEFAULT_PASS_KEEP_DAYS, nowMs = Date.now()) {
  const made = Number(row.createdAtMs) || Number(nowMs);
  const end = Number(row.expiresAtMs) || passExpiresAtMs(row.night) ||
    made + (row.kind === "vipGuest" ? 0 : NO_NIGHT_DAYS * DAY_MS);
  return end + keepDays * DAY_MS;
}

async function readKeepDays(db) {
  try {
    const snap = await db.collection("privacySettings").doc("retention").get();
    return keepDaysOf(snap.exists ? snap.data() : null);
  } catch (_) {
    return DEFAULT_PASS_KEEP_DAYS;
  }
}

/**
 * Copies a bought door pass's check-in time onto its order (pass id and time only), so the proof of entry
 * outlives the pass. True when there is nothing left to copy. Throws when the write fails for another reason.
 */
async function stampDoorCheckIn(db, passId, row, atMs) {
  const source = String(row?.sourceReservationId || "");
  if (row?.kind !== "vipDoor" || !source.startsWith("order:") || !(Number(atMs) > 0)) return true;
  try {
    await db.collection("serviceOrders").doc(source.slice(6)).update({[`doorCheckIns.${passId}`]: Number(atMs)});
  } catch (error) {
    if (error?.code !== 5) throw error; // 5 = NOT_FOUND: there is no order to keep it on.
  }
  return true;
}

/**
 * Brings every pass in line with the setting: records made before it had no delete date, and a changed
 * period applies to existing passes too. A door pass gets its check-in copied first, and is left alone
 * (to be retried) if that fails.
 */
async function restampPasses(db, admin, keepDays, nowMs = Date.now()) {
  const out = {checked: 0, updated: 0, failed: 0};
  let last = null;
  for (;;) {
    let query = db.collection("passes").orderBy(admin.firestore.FieldPath.documentId()).limit(PAGE);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    for (const doc of snap.docs) {
      const row = doc.data() || {};
      out.checked += 1;
      try {
        const patch = {};
        if (row.kind === "vipDoor" && row.checkedInAtMs > 0 && row.checkInStamped !== true) {
          await stampDoorCheckIn(db, doc.id, row, row.checkedInAtMs);
          patch.checkInStamped = true;
        }
        const want = passDeleteAtMs(row, keepDays, nowMs);
        if (row.expireAt?.toMillis?.() !== want) patch.expireAt = admin.firestore.Timestamp.fromMillis(want);
        if (!Object.keys(patch).length) continue;
        await doc.ref.update(patch);
        out.updated += 1;
      } catch (error) {
        out.failed += 1;
        console.warn("restampPasses", doc.id, error?.message || error);
      }
    }
    if (snap.docs.length < PAGE) return out;
    last = snap.docs[snap.docs.length - 1];
  }
}

module.exports = {
  DEFAULT_PASS_KEEP_DAYS, MIN_PASS_KEEP_DAYS, MAX_PASS_KEEP_DAYS, NO_NIGHT_DAYS,
  keepDaysOf, passDeleteAtMs, readKeepDays, stampDoorCheckIn, restampPasses
};
