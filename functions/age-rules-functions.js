/* Master Admin → Legal & Retention → Age Rules callables (s3.4.066).
 *   getAgeRules   read privacySettings/ageRules (or the defaults) and recent changes
 *   saveAgeRules  save the per-country minimum ages (reason required, audited with the admin uid)
 * Pure logic: ./age-rules-core.js. No patron data. ADR: docs/adr/0003-legal-documents.md. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const {isServerAdminEmail} = require("./admin-trust");
const core = require("./age-rules-core");

const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const docRef = () => db.collection("privacySettings").doc(core.DOC);
const historyCol = () => docRef().collection("history");

function requireMaster(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const token = request.auth.token || {};
  const isMaster = token.masterAdmin === true || (token.email_verified === true && isServerAdminEmail(token.email));
  if (!isMaster) throw new HttpsError("permission-denied", "Master Admin required.");
  return {uid: request.auth.uid};
}

const plainTime = v => (v && typeof v.toDate === "function" ? v.toDate().toISOString() : v || null);

exports.getAgeRules = onCall(OPTS, async request => {
  requireMaster(request);
  const snap = await docRef().get();
  const doc = snap.exists ? snap.data() : null;
  const hist = await historyCol().orderBy("at", "desc").limit(20).get().catch(() => ({docs: []}));
  return {
    ...core.resolve(doc),
    updatedAt: plainTime(doc?.updatedAt),
    defaults: core.DEFAULT_RULES,
    limits: {min: core.MIN_AGE, max: core.MAX_AGE},
    history: hist.docs.map(d => ({...d.data(), at: plainTime(d.data().at)}))
  };
});

exports.saveAgeRules = onCall(OPTS, async request => {
  const actor = requireMaster(request);
  const {rules, reason, errors} = core.validateSave(request.data || {});
  if (errors.length) throw new HttpsError("invalid-argument", errors.join(" "));
  const before = (await docRef().get()).data() || null;
  const batch = db.batch();
  batch.set(docRef(), {rules, updatedAt: admin.firestore.FieldValue.serverTimestamp(), updatedBy: actor.uid});
  batch.set(historyCol().doc(), {
    action: "save", reason, byUid: actor.uid, at: admin.firestore.FieldValue.serverTimestamp(),
    before: before?.rules || null, after: rules
  });
  await batch.commit();
  return {ok: true, ...core.resolve({rules})};
});
