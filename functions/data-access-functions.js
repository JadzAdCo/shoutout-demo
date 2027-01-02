/* Requests to see a patron's details (ADR docs/adr/0069-access-flags-and-data-access-requests.md). Feature "dataAccess", off by default.
 *   createDataAccessRequest, listDataAccessRequests, openDataAccess, checkDataAccess   Master Admin, SOS2FA
 *   myDataAccessRequests, answerDataAccessRequest                                      the patron, signed in
 *   stopDataAccess                                                                     either side
 * Only the patron can say yes, only here, and never through a link or a code in a message. The details are never stored or logged.
 * Deploy tag: [firebase-deploy-data-access]. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const core = require("./data-access-core");
const {textFor} = require("./data-access-text");
const notices = require("./notice-sender");
const optOut = require("./message-optout");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");
const features = require("./feature-services-core");
const {systemJob} = require("./data-classification-core");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue, Timestamp} = admin.firestore;
const OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB", maxInstances: 5};

const read = name => db.collection(systemJob("dataAccess", name).collection);
const requests = () => read(core.COLLECTION);
const refuse = (code, reason) => { throw new HttpsError(code, reason); };

function idOf(value) {
  const id = core.text(value, 128);
  if (!id || id.includes("/")) refuse("invalid-argument", "bad_request");
  return id;
}

/** Signed-in Master Admin with an SOS2FA unlock, never an AI agent (owner's firm rule). */
async function assertStaff(request, eventType) {
  const session = await audit.assertAdmin(request, eventType);
  if (audit.isAgentClient(request)) {
    await log(request, `${eventType}.denied`, "", {why: "ai_agent"}, "denied");
    refuse("permission-denied", "no_ai");
  }
  return session;
}

function log(request, eventType, id, detail = null, outcome = "success", role = undefined) {
  return audit.writeUnchainedAudit(audit.auditRecord(request, {eventType, outcome, target: {type: "dataAccessRequest", id}, detail, ...(role ? {actor: {uid: request.auth.uid, role}} : {})}));
}

/** Openings must be on record first: this one fails when the audit entry can't be written. */
function logOpening(request, id, detail) {
  return audit.writeChainedAudit(audit.auditRecord(request, {eventType: "data_access.open", target: {type: "dataAccessRequest", id}, detail}));
}

/** Off: nothing. Test and beta: only people on that list can be asked. */
async function assertFeature(patronUid, account) {
  const feature = await audit.loadFeature(core.FEATURE_KEY);
  const viewer = await audit.viewerFor({uid: patronUid, token: {...(account.customClaims || {}), email: account.email || "", email_verified: account.emailVerified === true}});
  if (!features.canAccessFeature(feature, viewer)) refuse("failed-precondition", "unavailable");
}

/** Confirmed contacts only, from the sign-in record: the profile's own email and phone can be edited by anyone who holds the account. */
async function contactFor(account, wanted) {
  const email = account.emailVerified === true ? account.email || "" : "";
  const phone = account.phoneNumber || "";
  const texts = phone && !(await optOut.isStopped(db, {phone}, "sms"));
  const options = [email && {channel: "email", to: email}, texts && {channel: "sms", to: phone}].filter(Boolean);
  return options.find(row => row.channel === wanted) || options[0] || null;
}

function inboxRow(patronUid, type, title, body, nowMs) {
  return {
    recipientUid: patronUid, type, title, body, link: "./patron-portal.html#portalPrivacy", read: false,
    createdAt: FieldValue.serverTimestamp(), expireAt: Timestamp.fromMillis(nowMs + 30 * core.DAY)
  };
}

exports.createDataAccessRequest = onCall({...OPTS, secrets: notices.secrets}, async request => {
  await assertStaff(request, "data_access.request");
  const patronUid = idOf(request.data?.patronUid);
  const groups = core.groupsIn(request.data?.groups);
  const reason = core.REASONS.includes(request.data?.reason) ? request.data.reason : "";
  const note = core.text(request.data?.note, 300);
  if (!groups.length || !reason || note.length < 10) refuse("invalid-argument", "incomplete");
  // Nobody approves their own request.
  if (patronUid === request.auth.uid) refuse("failed-precondition", "own_account");
  const account = await admin.auth().getUser(patronUid).catch(() => null);
  const profile = (await read("users").doc(patronUid).get()).data();
  if (!account || account.disabled || !profile) refuse("not-found", "no_account");
  await assertFeature(patronUid, account);
  const nowMs = Date.now();
  const ref = requests().doc();
  const row = {
    patronUid, requestedByUid: request.auth.uid, groups, reason, note, status: "pending", textVersion: core.TEXT_VERSION,
    createdAtMs: nowMs, answerByMs: nowMs + core.ANSWER_MS, expireAt: Timestamp.fromMillis(nowMs + core.KEEP_MS)
  };
  const words = textFor(profile);
  await db.runTransaction(async tx => {
    const before = await tx.get(requests().where("patronUid", "==", patronUid));
    const block = core.askBlock(before.docs.map(doc => doc.data()), nowMs);
    if (block) refuse("failed-precondition", block);
    tx.create(ref, row);
    tx.set(read("inboxNotifications").doc(), inboxRow(patronUid, "dataAccessRequest", words.title, words.body, nowMs));
  });
  await log(request, "data_access.request", ref.id, {groups, reason});
  const contact = await contactFor(account, request.data?.channel);
  const notice = contact
    ? await notices.sendNotice({...contact, kind: "data-access-request", subject: words.title, body: contact.channel === "sms" ? `${words.title}. ${words.body}` : words.body})
    : {channel: "", sender: "", sent: false};
  await ref.update({notice});
  return {request: core.publicRow(ref.id, {...row, notice}, nowMs, {staff: true})};
});

exports.listDataAccessRequests = onCall(OPTS, async request => {
  await assertStaff(request, "data_access.list");
  const nowMs = Date.now();
  const snap = await requests().where("requestedByUid", "==", request.auth.uid).limit(200).get();
  return {requests: snap.docs.map(doc => core.publicRow(doc.id, doc.data(), nowMs, {staff: true})).sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 50)};
});

/** A passkey unlock from the last 15 minutes. A passkey needs the person's finger, face or key, so an agent in their browser can't do it. */
async function assertFreshPasskey(sessionId, nowMs) {
  const session = (await db.collection("sos2faSessions").doc(sessionId).get()).data() || {};
  const startedAtMs = session.createdAt?.toMillis?.() || 0;
  if (session.via !== "passkey" || nowMs - startedAtMs > core.PASSKEY_MS) refuse("failed-precondition", "needs_passkey");
}

/** The request, for the staff member who made it. */
async function ownRequest(tx, id, uid) {
  const snap = await tx.get(requests().doc(id));
  if (!snap.exists || snap.data().requestedByUid !== uid) refuse("not-found", "no_request");
  return snap;
}

exports.openDataAccess = onCall(OPTS, async request => {
  const {sessionId} = await assertStaff(request, "data_access.open");
  const id = idOf(request.data?.id);
  const row = (await ownRequest({get: ref => ref.get()}, id, request.auth.uid)).data();
  const nowMs = Date.now();
  const first = core.openWindow(row, nowMs);
  if (!first) refuse("failed-precondition", "not_allowed");
  const account = await admin.auth().getUser(row.patronUid).catch(() => null);
  if (!account) refuse("not-found", "no_account");
  await assertFeature(row.patronUid, account);
  if (first.fresh) {
    await assertFreshPasskey(sessionId, nowMs);
    await logOpening(request, id, {groups: row.allowed});
  }
  const profile = (await read("users").doc(row.patronUid).get()).data() || {};
  // The last check comes after everything else, so a Stop pressed a moment ago still counts.
  const {openUntilMs} = await db.runTransaction(async tx => {
    const now = (await ownRequest(tx, id, request.auth.uid)).data();
    const window = core.openWindow(now, nowMs);
    if (!window || (window.fresh && !first.fresh)) refuse("failed-precondition", "not_allowed");
    if (window.fresh) {
      const words = textFor(profile);
      tx.update(requests().doc(id), {openUntilMs: window.openUntilMs, openedAtMs: [...(now.openedAtMs || []), nowMs].slice(-100)});
      tx.set(read("inboxNotifications").doc(), inboxRow(row.patronUid, "dataAccessOpened", words.openedTitle, words.openedBody, nowMs));
    }
    return window;
  });
  const {createdAt, ...rest} = profile;
  const users = {
    ...rest,
    phone: rest.phone || rest.phoneNumber || "",
    signInMethods: (account.providerData || []).map(item => item.providerId).join(", "),
    createdAt: account.metadata?.creationTime || "", lastSignInAt: account.metadata?.lastSignInTime || "", disabled: account.disabled === true
  };
  return {details: core.detailsFor(row, {users}), openUntilMs};
});

/** The open page asks this every few seconds and hides the details as soon as the answer is no. */
exports.checkDataAccess = onCall(OPTS, async request => {
  await assertStaff(request, "data_access.check");
  const row = (await ownRequest({get: ref => ref.get()}, idOf(request.data?.id), request.auth.uid)).data();
  const nowMs = Date.now();
  return {open: core.stateOf(row, nowMs) === "allowed" && Number(row.openUntilMs || 0) > nowMs};
});

function patronOf(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in required.");
  return request.auth.uid;
}

exports.myDataAccessRequests = onCall(OPTS, async request => {
  const uid = patronOf(request);
  const nowMs = Date.now();
  const snap = await requests().where("patronUid", "==", uid).limit(100).get();
  return {requests: snap.docs.map(doc => core.publicRow(doc.id, doc.data(), nowMs)).sort((a, b) => b.createdAtMs - a.createdAtMs)};
});

exports.answerDataAccessRequest = onCall(OPTS, async request => {
  const uid = patronOf(request);
  const id = idOf(request.data?.id);
  const nowMs = Date.now();
  const row = await db.runTransaction(async tx => {
    const snap = await tx.get(requests().doc(id));
    if (!snap.exists || snap.data().patronUid !== uid) refuse("not-found", "no_request");
    const before = snap.data();
    // One answer per request, in time, and only for what was asked and shown.
    if (core.stateOf(before, nowMs) !== "pending") refuse("failed-precondition", "answered");
    const allowed = core.groupsIn(request.data?.allowed).filter(key => before.groups.includes(key));
    if (allowed.length && request.data?.textVersion !== before.textVersion) refuse("failed-precondition", "reload");
    const patch = allowed.length
      ? {status: "allowed", allowed, answeredAtMs: nowMs, consentUntilMs: nowMs + core.CONSENT_MS}
      : {status: "refused", allowed: [], answeredAtMs: nowMs};
    tx.update(snap.ref, patch);
    return {...before, ...patch};
  });
  await log(request, "data_access.answer", id, {answer: row.status, allowed: row.allowed}, "success", "patron");
  return {request: core.publicRow(id, row, nowMs)};
});

exports.stopDataAccess = onCall(OPTS, async request => {
  const uid = patronOf(request);
  const id = idOf(request.data?.id);
  const nowMs = Date.now();
  const row = await db.runTransaction(async tx => {
    const snap = await tx.get(requests().doc(id));
    const before = snap.data() || {};
    if (!snap.exists || ![before.patronUid, before.requestedByUid].includes(uid)) refuse("not-found", "no_request");
    if (!["pending", "allowed"].includes(core.stateOf(before, nowMs))) return before;
    const patch = {status: "stopped", stoppedBy: before.patronUid === uid ? "patron" : "staff", answeredAtMs: nowMs, openUntilMs: 0};
    tx.update(snap.ref, patch);
    return {...before, ...patch};
  });
  const staff = row.patronUid !== uid;
  await log(request, "data_access.stop", id, {by: staff ? "staff" : "patron"}, "success", staff ? "masterAdmin" : "patron");
  return {request: core.publicRow(id, row, nowMs, {staff})};
});

/** Account deletion: access ends at once, the written reason goes, and the bare record stays 90 days as proof of who was allowed what. */
async function eraseDataAccess(uid) {
  const snap = await requests().where("patronUid", "==", uid).get();
  const nowMs = Date.now();
  await Promise.all(snap.docs.map(doc => {
    const row = doc.data();
    const active = ["pending", "allowed"].includes(core.stateOf(row, nowMs));
    return doc.ref.update({
      note: FieldValue.delete(), ...(active ? {status: "stopped", stoppedBy: "erasure", answeredAtMs: nowMs, openUntilMs: 0} : {}),
      expireAt: Timestamp.fromMillis(Math.min(row.expireAt?.toMillis?.() || Infinity, nowMs + core.ERASED_KEEP_MS))
    });
  }));
  return {requests: snap.size};
}

async function exportDataAccess(uid) {
  const nowMs = Date.now();
  const snap = await requests().where("patronUid", "==", uid).get();
  return {requests: snap.docs.map(doc => core.publicRow(doc.id, doc.data(), nowMs))};
}

exports.__dataAccessHelpers = {eraseDataAccess, exportDataAccess};
