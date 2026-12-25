/* Verified contact (s3.5.091; ADR docs/adr/0036-verified-contact.md).
 *   syncVerifiedContact  after a patron verified an email (link) or a mobile (code) with Firebase Auth, record it on
 *                        users/{uid}; keep one account per verified email; write a daily reminder while one is missing.
 * Nothing here sends an email or SMS: the link and the code are sent by Firebase Auth itself. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const dc = require("./data-classification-core");
const core = require("./contact-verify-core");
const unifier = require("./account-unifier-core");

if (!admin.apps.length) admin.initializeApp();
const JOB = "patronContactVerify";
const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const db = () => admin.firestore();
const col = name => { dc.systemJob(JOB, name); return db().collection(name); };

async function ownerOfEmail(indexId, selfUid) {
  const snap = await col("emailIndex").doc(indexId).get();
  const uid = snap.exists ? core.text(snap.data()?.uid, 128) : "";
  if (!uid || uid === selfUid) return "";
  const owner = await col("users").doc(uid).get();
  const row = owner.exists ? owner.data() : {};
  return row.accountStatus === "merged" || row.mergedInto ? "" : uid; // a merged-away account does not hold the email
}

exports.syncVerifiedContact = onCall(OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in first.");
  const uid = request.auth.uid;
  const nowMs = Date.now();
  const record = await admin.auth().getUser(uid);
  const userRef = col("users").doc(uid);
  const snap = await userRef.get();
  const row = snap.exists ? snap.data() : {};
  const state = core.contactState(row, record);
  const patch = {};
  const out = {emailVerified: state.emailVerified, phoneVerified: state.phoneVerified, conflict: ""};

  if (state.emailVerified) {
    const indexId = core.emailIndexId(state.email);
    if (await ownerOfEmail(indexId, uid)) {
      out.emailVerified = false; out.conflict = "email_in_use"; // another account already holds it: the duplicate link flow decides
    } else {
      await col("emailIndex").doc(indexId).set({uid, updatedAtMs: nowMs}, {merge: true});
      patch.email = state.email; patch.emailVerified = true; patch.emailVerifiedAtMs = Number(row.emailVerifiedAtMs) || nowMs;
    }
  } else if (row.emailVerified === true) {
    patch.emailVerified = false;
  }
  if (state.phoneVerified) {
    const phoneRef = col("phoneIndex").doc(unifier.phoneIndexId(state.phone));
    const idx = await phoneRef.get();
    const holder = idx.exists ? core.text(idx.data()?.uid, 128) : "";
    if (holder && holder !== uid) { out.phoneVerified = false; out.conflict = out.conflict || "phone_in_use"; }
    else {
      await phoneRef.set({uid, phoneE164: state.phone, updatedAtMs: nowMs}, {merge: true});
      Object.assign(patch, {phoneE164: state.phone, phone: state.phone, phoneNormalized: state.phone, phoneVerified: true, phoneVerifiedAtMs: Number(row.phoneVerifiedAtMs) || nowMs});
    }
  } else if (row.phoneVerified === true) {
    patch.phoneVerified = false;
  }

  const verifiedNow = {email: out.emailVerified, phone: out.phoneVerified};
  const needs = ["email", "phone"].filter(k => !verifiedNow[k]);
  const last = row.contactRemindedAtMs || {};
  const due = core.remindersDue({needs}, last, nowMs);
  for (const kind of due) {
    const {id, note} = core.reminderNote(uid, kind, nowMs);
    await col("inboxNotifications").doc(id).set({...note, createdAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true});
    patch.contactRemindedAtMs = {...(patch.contactRemindedAtMs || last), [kind]: nowMs};
  }
  for (const kind of ["email", "phone"]) {
    if (verifiedNow[kind]) await col("inboxNotifications").doc(`contactVerify_${uid}_${kind}`).delete().catch(() => {});
  }
  if (Object.keys(patch).length) await userRef.set(patch, {merge: true});
  return {...out, needs, email: state.email, phone: state.phone, emailPending: state.emailPending};
});
