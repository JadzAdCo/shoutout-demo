/* BOT DEE What's New log — GDPR data-subject requests (s3.4.034). Called by privacy-dsar-functions.js.
 *   exportBotDee(db, uid)  Art. 15/20: when the patron last asked BOT DEE "what's new" and when he answered.
 *   eraseBotDee(db, uid)   Art. 17: delete that record.
 * Store: botDeeWhatsNewSeen/{uid} = {waslastlyRequested: {botdee|floqr: {askedAtMs, answeredAtMs}}, expireAt}.
 * Purpose: show only features added since the patron last asked. No message text is kept here.
 * Retention backstop: expireAt = 12 months after the last ask, deleted by Firestore TTL.
 * ADR: docs/adr/0003-botdee-knowledge.md. Classification: functions/data-classification-core.js. */
"use strict";

const {SEEN_COLLECTION} = require("./botdee-knowledge-core");

function plainTime(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  return value == null ? null : value;
}

async function exportBotDee(db, uid) {
  const snap = await db.collection(SEEN_COLLECTION).doc(uid).get();
  const row = snap.exists ? snap.data() || {} : null;
  return {
    whatsNewLastAsked: row ? (row.waslastlyRequested || {}) : null,
    expireAt: row ? plainTime(row.expireAt) : null,
    notice: "BOT DEE keeps only when you last asked what's new, so he can show what changed since. It is deleted 12 months after your last ask."
  };
}

async function eraseBotDee(db, uid) {
  const ref = db.collection(SEEN_COLLECTION).doc(uid);
  const snap = await ref.get();
  if (!snap.exists) return {whatsNewSeenDeleted: 0};
  await ref.delete();
  return {whatsNewSeenDeleted: 1};
}

module.exports = {exportBotDee, eraseBotDee};
