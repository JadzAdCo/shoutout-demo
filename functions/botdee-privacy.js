/* BOT DEE patron data — GDPR data-subject requests. Called by privacy-dsar-functions.js.
 * s3.4.044 What's New log; s3.4.045 feedback copies and the feedback draft (botDeePatronFeedback, ADR 0008).
 *   exportBotDee(db, uid)  Art. 15/20: when the patron last asked BOT DEE "what's new" and when he answered.
 *   eraseBotDee(db, uid)   Art. 17: delete that record.
 * Store: botDeeWhatsNewSeen/{uid} = {waslastlyRequested: {botdee|floqr: {askedAtMs, answeredAtMs}}, expireAt}.
 * Purpose: show only features added since the patron last asked. No message text is kept here.
 * Retention backstop: expireAt = 12 months after the last ask, deleted by Firestore TTL.
 * ADR: docs/adr/0007-botdee-knowledge.md. Classification: functions/data-classification-core.js. */
"use strict";

const {SEEN_COLLECTION} = require("./botdee-knowledge-core");
const FEEDBACK_COLLECTION = require("./botdee-feedback-core").COLLECTION;

function plainTime(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  return value == null ? null : value;
}

async function exportBotDee(db, uid) {
  const snap = await db.collection(SEEN_COLLECTION).doc(uid).get();
  const row = snap.exists ? snap.data() || {} : null;
  const feedback = await db.collection(FEEDBACK_COLLECTION).where("uid", "==", uid).get();
  const sent = [];
  let draft = null;
  feedback.docs.forEach(doc => {
    const data = doc.data() || {};
    if (data.kind === "state") {
      draft = data.draft ? {stage: data.draft.stage || "", text: data.draft.text || "", lang: data.draft.lang || ""} : null;
      return;
    }
    sent.push({id: doc.id, text: data.text || "", lang: data.lang || "", channel: data.channel || "", sentAtMs: data.sentAtMs || null, expireAt: plainTime(data.expireAt)});
  });
  sent.sort((a, b) => Number(a.sentAtMs || 0) - Number(b.sentAtMs || 0));
  return {
    whatsNewLastAsked: row ? (row.waslastlyRequested || {}) : null,
    expireAt: row ? plainTime(row.expireAt) : null,
    notice: "BOT DEE keeps only when you last asked what's new, so he can show what changed since. It is deleted 12 months after your last ask.",
    feedbackSent: sent,
    feedbackDraft: draft,
    feedbackNotice: "Feedback you sent to the FloqR team through BOT DEE. Each copy is deleted 12 months after you sent it; the email itself went to feedback@floqmedia.com."
  };
}

async function eraseBotDee(db, uid) {
  const ref = db.collection(SEEN_COLLECTION).doc(uid);
  const snap = await ref.get();
  let whatsNewSeenDeleted = 0;
  if (snap.exists) {
    await ref.delete();
    whatsNewSeenDeleted = 1;
  }
  const feedback = await db.collection(FEEDBACK_COLLECTION).where("uid", "==", uid).get();
  for (const doc of feedback.docs) await doc.ref.delete();
  return {whatsNewSeenDeleted, feedbackDeleted: feedback.docs.length};
}

module.exports = {exportBotDee, eraseBotDee};
