/* Lists for Master Admin's older screens while "dataAccess" is on (ADR 0069, step 2). Same trust as those screens: a Master Admin
 * sign-in. The rows carry a handle or an account ID, never a name, address, number, message or mail text. Off: nothing is served.
 * Deploy tag: [firebase-deploy-data-access]. */
"use strict";
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const core = require("./admin-screens-core");
const {isServerAdminAuth} = require("./admin-trust");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");
const {systemJob} = require("./data-classification-core");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "512MiB", maxInstances: 5};
const read = name => db.collection(systemJob("adminScreens", name).collection);
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function assertMaster(request) {
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
  if (audit.isAgentClient(request)) throw new HttpsError("permission-denied", "no_ai");
  if (!(await core.isOn(db))) throw new HttpsError("failed-precondition", "off");
}

exports.adminScreenList = onCall(OPTS, async request => {
  await assertMaster(request);
  const name = text(request.data?.list, 40);
  if (name === "summary") {
    const [snap, count] = await Promise.all([read("users").select(...core.SUMMARY_FIELDS).limit(5000).get(), read("users").count().get()]);
    return {summary: core.summary(snap.docs.map(doc => doc.data()), count.data().count)};
  }
  const uids = Array.isArray(request.data?.uids) ? [...new Set(request.data.uids.map(uid => text(uid, 128)).filter(uid => uid && !uid.includes("/")))].slice(0, 200) : null;
  if (name === "people" && uids) {
    const docs = await Promise.all(uids.map(uid => read("users").doc(uid).get()));
    return {rows: docs.filter(doc => doc.exists).map(doc => core.person(doc.id, doc.data()))};
  }
  const list = Object.hasOwn(core.LISTS, name) ? core.LISTS[name] : null;
  if (!list) throw new HttpsError("invalid-argument", "Unknown list.");
  const venue = text(request.data?.clubLocationId, 128);
  let query = read(list.collection);
  if (list.where) query = query.where(...list.where);
  if (venue) query = query.where("clubLocationId", "==", venue);
  // The ledger's venue view has no index for venue plus time, so that page sorts by itself.
  if (list.order && !(venue && name === "payments")) query = query.orderBy(list.order, "desc");
  const snap = await query.limit(list.max).get();
  return {rows: snap.docs.map(doc => list.row(doc.id, doc.data()))};
});

/** One person, by the full email, number, handle or account ID. On record, without what was typed. */
exports.adminFindPerson = onCall(OPTS, async request => {
  await assertMaster(request);
  const wanted = core.lookupKind(request.data?.query);
  if (!wanted) return {rows: []};
  const found = new Map();
  const add = doc => { if (doc.exists !== false && !found.has(doc.id)) found.set(doc.id, core.person(doc.id, doc.data())); };
  const byField = async (field, value) => (await read("users").where(field, "==", value).limit(5).get()).docs.forEach(add);
  const byAccount = async lookup => {
    const account = await lookup.catch(error => { if (/not-found|invalid/.test(String(error?.code))) return null; throw error; });
    if (account) add(await read("users").doc(account.uid).get());
  };
  if (wanted.kind === "uid") add(await read("users").doc(wanted.value).get());
  if (wanted.kind === "email") { await byAccount(admin.auth().getUserByEmail(wanted.value)); await byField("email", wanted.value); }
  if (wanted.kind === "phone") { await byAccount(admin.auth().getUserByPhoneNumber(wanted.value)); await byField("phoneE164", wanted.value); }
  if (wanted.kind === "handle") {
    for (const field of ["floqrHandle", "username"]) for (const value of new Set([wanted.value, `@${wanted.value}`, wanted.value.toLowerCase(), `@${wanted.value.toLowerCase()}`])) await byField(field, value);
  }
  const rows = [...found.values()].slice(0, 10);
  await audit.writeUnchainedAudit(audit.auditRecord(request, {eventType: "admin_screens.find", outcome: "success", target: {type: "patron", id: rows.length === 1 ? rows[0].uid : ""}, detail: {by: wanted.kind, found: rows.length}}));
  return {rows};
});
