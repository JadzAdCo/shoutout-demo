/* Master Admin → Legal & Retention → Translate anchors (two-speaker isolation in Share earbuds).
 *   getTranslateAnchorSettings   read privacySettings/translateAnchors (+ the last 20 changes)
 *   saveTranslateAnchorSettings  switch voice / camera anchors on or off, set counsel review (reason required, audited)
 * Owner rule (Dec 2026): no attorney yet, so biometric use ships with a consent step and a
 * "Counsel review: later" flag the owner can change here. Nothing here stores a voice sample or photo.
 * Pure logic: ./translate-core.js (normalizeAnchorSettings, validateAnchorSave). ADR: docs/adr/0001-translate.md. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");

if (!admin.apps.length) admin.initializeApp();

const {isServerAdminEmail} = require("./admin-trust");
const tr = require("./translate-core");

const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const docRef = () => admin.firestore().collection(tr.ANCHOR_COLLECTION).doc(tr.ANCHOR_DOC);

function requireMaster(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  // Same test as isMasterAdmin() in firestore.rules and the Data Retention callables.
  const token = request.auth.token || {};
  const isMaster = token.masterAdmin === true || (token.email_verified === true && isServerAdminEmail(token.email));
  if (!isMaster) throw new HttpsError("permission-denied", "Master Admin required.");
  return {uid: request.auth.uid};
}

function plainTime(value) {
  return value && typeof value.toDate === "function" ? value.toDate().toISOString() : value || null;
}

exports.getTranslateAnchorSettings = onCall(OPTS, async request => {
  requireMaster(request);
  const snap = await docRef().get();
  const hist = await docRef().collection(tr.ANCHOR_HISTORY).orderBy("at", "desc").limit(20).get().catch(() => ({docs: []}));
  return {
    settings: tr.normalizeAnchorSettings(snap.exists ? snap.data() : null),
    saved: snap.exists,
    updatedAt: snap.exists ? plainTime(snap.data().updatedAt) : null,
    history: hist.docs.map(d => ({...d.data(), at: plainTime(d.data().at)}))
  };
});

exports.saveTranslateAnchorSettings = onCall(OPTS, async request => {
  const actor = requireMaster(request);
  const {doc, reason, errors} = tr.validateAnchorSave(request.data || {});
  if (errors.length) throw new HttpsError("invalid-argument", errors.join(" "));
  // One transaction: the history's "before" is exactly what this save replaced.
  await admin.firestore().runTransaction(async tx => {
    const snap = await tx.get(docRef());
    const before = snap.exists ? snap.data() : null;
    tx.set(docRef(), {...doc, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: actor.uid}, {merge: true});
    tx.set(docRef().collection(tr.ANCHOR_HISTORY).doc(), {
      action: "save",
      reason,
      byUid: actor.uid,
      at: admin.firestore.FieldValue.serverTimestamp(),
      expireAt: admin.firestore.Timestamp.fromMillis(Date.now() + tr.ANCHOR_HISTORY_TTL_MS),
      before: before ? tr.normalizeAnchorSettings(before) : null,
      after: doc
    });
  });
  return {ok: true, settings: tr.normalizeAnchorSettings(doc)};
});
