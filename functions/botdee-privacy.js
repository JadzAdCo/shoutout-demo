/* BOT DEE patron data — GDPR data-subject requests. Called by privacy-dsar-functions.js.
 * s3.4.044 What's New log; s3.4.046 feedback copies and the feedback draft (botDeePatronFeedback, ADR 0008);
 * Release 2 C friends' name consents the patron asked for (botDeeNameConsents + botDeeConsentProof, ADR 0010).
 *   exportBotDee(db, uid)  Art. 15/20: when the patron last asked BOT DEE "what's new" and when he answered.
 *   eraseBotDee(db, uid)   Art. 17: delete that record.
 * Store: botDeeWhatsNewSeen/{uid} = {waslastlyRequested: {botdee|floqr: {askedAtMs, answeredAtMs}}, expireAt}.
 * Purpose: show only features added since the patron last asked. No message text is kept here.
 * s3.5.077 also botDeeFounderTold/{uid} (ADR 0033): when the founder story was last told; 24 h TTL.
 * Retention backstop: expireAt = 12 months after the last ask, deleted by Firestore TTL.
 * ADR: docs/adr/0007-botdee-knowledge.md. Classification: functions/data-classification-core.js. */
"use strict";

const {SEEN_COLLECTION} = require("./botdee-knowledge-core");
const FEEDBACK_COLLECTION = require("./botdee-feedback-core").COLLECTION;
const NAME_CONSENT = require("./botdee-name-consent-core");
const FOUNDER_TOLD = require("./botdee-founder-told-core");

function plainTime(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  return value == null ? null : value;
}

async function exportBotDee(db, uid) {
  const snap = await db.collection(SEEN_COLLECTION).doc(uid).get();
  const row = snap.exists ? snap.data() || {} : null;
  const toldSnap = await db.collection(FOUNDER_TOLD.COLLECTION).doc(uid).get();
  const told = toldSnap.exists ? toldSnap.data() || {} : null;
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
  // s3.6.003: an unfinished VIP Door Pass order in the chat thread.
  const thread = await db.collection("botDeeThreads").doc(uid).get();
  const order = thread.exists ? (thread.data() || {}).headlessDoorDraft : null;
  return {
    ...(order ? {doorPassOrderDraft: {clubLocationId: order.clubLocationId || "", night: order.night || "", quantity: order.quantity || 0, updatedAtMs: order.updatedAtMs || null}} : {}),
    whatsNewLastAsked: row ? (row.waslastlyRequested || {}) : null,
    expireAt: row ? plainTime(row.expireAt) : null,
    notice: "BOT DEE keeps only when you last asked what's new, so he can show what changed since. It is deleted 12 months after your last ask.",
    founderStoryTold: told ? {highlightsAtMs: told.highlightsAtMs || null, moreAtMs: told.moreAtMs || null, expireAt: plainTime(told.expireAt)} : null,
    founderStoryNotice: "BOT DEE keeps only when he last told you the story of FLOQR's founder, so he does not repeat it. It is deleted 24 hours later.",
    feedbackSent: sent,
    feedbackDraft: draft,
    feedbackNotice: "Feedback you sent to the FloqR team through BOT DEE. Each copy is deleted 12 months after you sent it; the email itself went to feedback@floqmedia.com.",
    ...(await exportNameConsents(db, uid))
  };
}

/* Names the patron asked BOT DEE to remember. The friend's own consent proof (their words, and for verbal
   consent their voice clip) belongs to the friend, so the export lists it but does not include the clip. */
async function exportNameConsents(db, uid) {
  const snap = await db.collection(NAME_CONSENT.COLLECTION).where("patronUid", "==", uid).get();
  const rows = snap.docs.map(doc => {
    const data = doc.data() || {};
    return {
      id: doc.id,
      name: data.name || "",
      status: data.status || "",
      method: data.method || "",
      friendLanguage: data.lang || "",
      statementVersion: data.statementVersion || "",
      requestedAtMs: data.createdAtMs || null,
      grantedAtMs: data.grantedAtMs || null,
      expireAt: plainTime(data.expireAt)
    };
  }).sort((a, b) => Number(a.requestedAtMs || 0) - Number(b.requestedAtMs || 0));
  return {
    rememberedNames: rows,
    rememberedNamesNotice: "First names of friends you asked BOT DEE to remember. Each friend agreed (or has not yet) on their own; their proof of consent is kept for them and deleted with the name."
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
  const toldRef = db.collection(FOUNDER_TOLD.COLLECTION).doc(uid);
  const toldSnap = await toldRef.get();
  let founderToldDeleted = 0;
  if (toldSnap.exists) {
    await toldRef.delete();
    founderToldDeleted = 1;
  }
  const feedback = await db.collection(FEEDBACK_COLLECTION).where("uid", "==", uid).get();
  for (const doc of feedback.docs) await doc.ref.delete();
  // The patron's account is going: the names they asked BOT DEE to remember go too, with each friend's proof.
  const names = await db.collection(NAME_CONSENT.COLLECTION).where("patronUid", "==", uid).get();
  for (const doc of names.docs) {
    await db.collection(NAME_CONSENT.PROOF_COLLECTION).doc(doc.id).delete();
    await doc.ref.delete();
  }
  const threadRef = db.collection("botDeeThreads").doc(uid);
  const thread = await threadRef.get();
  let doorPassDraftDeleted = 0;
  if (thread.exists && (thread.data() || {}).headlessDoorDraft) {
    const {FieldValue} = require("firebase-admin/firestore");
    await threadRef.set({headlessDoorDraft: FieldValue.delete()}, {merge: true});
    doorPassDraftDeleted = 1;
  }
  return {...(doorPassDraftDeleted ? {doorPassDraftDeleted} : {}), whatsNewSeenDeleted, founderToldDeleted, feedbackDeleted: feedback.docs.length, nameConsentsDeleted: names.docs.length};
}

module.exports = {exportBotDee, eraseBotDee};
