/* SOS2FA with a passkey or security key instead of a texted or emailed code.
   Decision record: docs/adr/0065-sos2fa-passkeys.md */
"use strict";

const crypto = require("crypto");
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse
} = require("@simplewebauthn/server");
const core = require("./sos2fa-passkey-core");
const {defineSecret} = require("firebase-functions/params");
const {sendSystemMail} = require("./mail-log");
const {
  assertSuperAdmin, assertSos2faSession, writeEntityManagementAudit, openSos2faSession, countRecoveryAttempt, clearRecoveryAttempts
} = require("./sos2fa-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const OPTIONS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const MAIL_OPTIONS = {...OPTIONS, secrets: [SENDGRID_API_KEY]};

const text = (value, max) => String(value == null ? "" : value).trim().slice(0, max);
const accountRef = uid => db.collection(core.ACCOUNTS).doc(uid);

const DENIED = {
  full: ["resource-exhausted", "This account already has ten passkeys. Remove one first."],
  needs_passkey: ["permission-denied", "Unlock with a passkey you already have, then try again."],
  missing: ["not-found", "That passkey is no longer on this account."],
  keep_two: ["failed-precondition", "Keep at least two passkeys. Add another one before you remove this one."]
};
function check(result) {
  if (!result.ok) throw new HttpsError(...DENIED[result.reason]);
}

function siteOf(request) {
  const site = core.siteFor(request.rawRequest?.headers?.origin);
  if (!site) throw new HttpsError("failed-precondition", "Passkeys don't work on this address. Open Master Admin on the FloqR site.");
  return site;
}

async function sessionVia(sessionId) {
  const snap = await db.collection("sos2faSessions").doc(sessionId).get();
  return text(snap.data()?.via, 40);
}

async function saveChallenge(uid, kind, challenge, rpID) {
  const expiresAtMs = Date.now() + core.CHALLENGE_TTL_MS;
  await db.collection(core.CHALLENGES).doc(`${uid}_${kind}`).set({
    challenge, rpID, expiresAtMs, expireAt: admin.firestore.Timestamp.fromMillis(expiresAtMs)
  });
}

/** Each challenge works once: it is deleted as it is read, whatever the answer turns out to be. */
async function takeChallenge(uid, kind, rpID) {
  const ref = db.collection(core.CHALLENGES).doc(`${uid}_${kind}`);
  const row = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.exists) tx.delete(ref);
    return snap.data();
  });
  if (!row || row.rpID !== rpID || row.expiresAtMs < Date.now()) {
    throw new HttpsError("deadline-exceeded", "That took too long. Try again.");
  }
  return row.challenge;
}

async function failed(uid, email, action, error) {
  await writeEntityManagementAudit({uid, email, action, detail: {reason: text(error?.message || error, 200)}});
  throw new HttpsError("permission-denied", "The passkey could not be confirmed. Try again.");
}

/** Tells the account's own address. The change stands even if the mail can't be sent. */
async function alertByEmail(email, line) {
  const body = `${line} If this wasn't you, secure your FloqR sign-in and check your SOS2FA passkeys in Master Admin now.`;
  try {
    await sendSystemMail({
      apiKey: SENDGRID_API_KEY.value(), kind: "sos2fa", source: "sos2faRecoveryKey", trigger: "callable",
      to: email, subject: "Your FLOQR recovery key", textBody: body, htmlBody: `<p>${body}</p>`
    });
    return true;
  } catch (error) {
    console.warn("sos2fa recovery key alert not sent", text(error?.message, 200));
    return false;
  }
}

exports.getSos2faPasskeys = onCall(OPTIONS, async request => {
  await assertSuperAdmin(request);
  const site = core.siteFor(request.rawRequest?.headers?.origin);
  const snap = await accountRef(request.auth.uid).get();
  return {supportedHere: !!site, ...core.publicView(snap.data(), site?.rpID)};
});

exports.startSos2faPasskeyAdd = onCall(OPTIONS, async request => {
  const {email, sessionId} = await assertSos2faSession(request);
  const uid = request.auth.uid;
  const site = siteOf(request);
  const account = (await accountRef(uid).get()).data() || {};
  check(core.mayAdd(account, await sessionVia(sessionId)));
  // "other" skips this computer's own fingerprint, face or PIN, so Windows goes straight to a phone or a security key.
  const elsewhere = request.data?.where === "other";
  const options = await generateRegistrationOptions({
    timeout: core.PROMPT_MS,
    rpName: "FloqR Master Admin",
    rpID: site.rpID,
    userID: new TextEncoder().encode(uid),
    userName: email || uid,
    userDisplayName: email || uid, // some phones refuse an empty one
    supportedAlgorithmIDs: [-7, -257], // ES256 and RS256, which phones, Windows and security keys all know
    attestationType: "none",
    excludeCredentials: (account.passkeys || []).filter(row => row.rpID === site.rpID).map(row => ({id: row.id, transports: row.transports})),
    authenticatorSelection: {
      residentKey: "required", userVerification: "required", ...(elsewhere ? {authenticatorAttachment: "cross-platform"} : {})
    }
  });
  if (elsewhere) options.hints = ["hybrid", "security-key"];
  await saveChallenge(uid, "add", options.challenge, site.rpID);
  return {options};
});

exports.finishSos2faPasskeyAdd = onCall(OPTIONS, async request => {
  const {email, sessionId} = await assertSos2faSession(request);
  const uid = request.auth.uid;
  const site = siteOf(request);
  const via = await sessionVia(sessionId);
  const expectedChallenge = await takeChallenge(uid, "add", site.rpID);
  let info;
  try {
    const result = await verifyRegistrationResponse({
      response: request.data?.response, expectedChallenge, expectedOrigin: site.origins, expectedRPID: site.rpID, requireUserVerification: true
    });
    if (!result.verified) throw new Error("not verified");
    info = result.registrationInfo;
  } catch (error) {
    await failed(uid, email, "sos2fa_passkey_add_failed", error);
  }
  const now = Date.now();
  const row = {
    id: info.credential.id,
    publicKey: Buffer.from(info.credential.publicKey).toString("base64url"),
    counter: info.credential.counter,
    transports: (info.credential.transports || []).slice(0, 8),
    rpID: site.rpID,
    synced: info.credentialDeviceType === "multiDevice",
    name: text(request.data?.name, 40) || "Passkey",
    createdAtMs: now,
    lastUsedAtMs: 0
  };
  const freshKey = core.newRecoveryKey();
  const {account, recoveryKey} = await db.runTransaction(async tx => {
    const before = (await tx.get(accountRef(uid))).data() || {};
    check(core.mayAdd(before, via));
    if ((before.passkeys || []).some(item => item.id === row.id)) throw new HttpsError("already-exists", "That passkey is already on this account.");
    const next = {...before, uid, passkeys: [...(before.passkeys || []), row], codesOff: before.codesOff === true, updatedAtMs: now};
    next.codesOff = core.codesOffAfter(next);
    const issue = next.codesOff && !before.recoveryKey;
    if (issue) next.recoveryKey = {hash: core.hashRecoveryKey(freshKey), createdAtMs: now};
    tx.set(accountRef(uid), next);
    return {account: next, recoveryKey: issue ? freshKey : ""};
  });
  // The person has just proved this passkey, so the next one can be added without another unlock.
  const session = await openSos2faSession({uid, email, via: "passkey"});
  if (account.codesOff) await closeCodeSessions(uid);
  await writeEntityManagementAudit({
    uid, email, action: "sos2fa_passkey_added", sessionId: session.sessionId,
    detail: {name: row.name, site: row.rpID, total: account.passkeys.length, codesOff: account.codesOff, recoveryKeyIssued: !!recoveryKey}
  });
  return {ok: true, ...session, ...core.publicView(account, site.rpID), recoveryKey};
});

/** When codes are turned off, end unlocks opened by a code or by the shared recovery code. */
async function closeCodeSessions(uid) {
  const snap = await db.collection("sos2faSessions").where("uid", "==", uid).get();
  const open = snap.docs.filter(doc => !core.isStrong(doc.data().via, true) && doc.data().expiresAtMs > Date.now());
  const batch = db.batch();
  open.slice(0, 400).forEach(doc => batch.update(doc.ref, {expiresAtMs: 0}));
  await batch.commit();
}

exports.startSos2faPasskeyUnlock = onCall(OPTIONS, async request => {
  await assertSuperAdmin(request);
  const uid = request.auth.uid;
  const site = siteOf(request);
  const account = (await accountRef(uid).get()).data() || {};
  const usable = (account.passkeys || []).filter(row => row.rpID === site.rpID);
  if (!usable.length) throw new HttpsError("failed-precondition", "No passkey is set up for this address yet.");
  const options = await generateAuthenticationOptions({
    timeout: core.PROMPT_MS,
    rpID: site.rpID,
    userVerification: "required",
    allowCredentials: usable.map(row => ({id: row.id, transports: row.transports}))
  });
  await saveChallenge(uid, "unlock", options.challenge, site.rpID);
  return {options};
});

exports.finishSos2faPasskeyUnlock = onCall(OPTIONS, async request => {
  const email = await assertSuperAdmin(request);
  const uid = request.auth.uid;
  const site = siteOf(request);
  const expectedChallenge = await takeChallenge(uid, "unlock", site.rpID);
  const response = request.data?.response;
  let used;
  try {
    used = await db.runTransaction(async tx => {
      const account = (await tx.get(accountRef(uid))).data() || {};
      const row = (account.passkeys || []).find(item => item.id === response?.id && item.rpID === site.rpID);
      if (!row) throw new Error("unknown passkey");
      const result = await verifyAuthenticationResponse({
        response, expectedChallenge, expectedOrigin: site.origins, expectedRPID: site.rpID, requireUserVerification: true,
        credential: {id: row.id, publicKey: Buffer.from(row.publicKey, "base64url"), counter: row.counter, transports: row.transports}
      });
      if (!result.verified) throw new Error("not verified");
      const passkeys = account.passkeys.map(item => (item.id === row.id
        ? {...item, counter: result.authenticationInfo.newCounter, lastUsedAtMs: Date.now(),
          synced: result.authenticationInfo.credentialDeviceType === "multiDevice"} : item));
      tx.update(accountRef(uid), {passkeys});
      return row;
    });
  } catch (error) {
    await failed(uid, email, "sos2fa_passkey_failed", error);
  }
  const session = await openSos2faSession({uid, email, via: "passkey"});
  await writeEntityManagementAudit({uid, email, action: "sos2fa_verified", detail: {via: "passkey", name: used.name}, sessionId: session.sessionId});
  return {ok: true, ...session};
});

exports.removeSos2faPasskey = onCall(OPTIONS, async request => {
  const {email, sessionId} = await assertSos2faSession(request);
  const uid = request.auth.uid;
  const id = text(request.data?.id, 1400);
  const via = await sessionVia(sessionId);
  const {account, name} = await db.runTransaction(async tx => {
    const before = (await tx.get(accountRef(uid))).data() || {};
    check(core.mayRemove(before, id, via));
    const next = {...before, passkeys: before.passkeys.filter(row => row.id !== id), updatedAtMs: Date.now()};
    tx.set(accountRef(uid), next);
    return {account: next, name: before.passkeys.find(row => row.id === id).name};
  });
  await writeEntityManagementAudit({uid, email, action: "sos2fa_passkey_removed", detail: {name, left: account.passkeys.length}, sessionId});
  return {ok: true, ...core.publicView(account, core.siteFor(request.rawRequest?.headers?.origin)?.rpID)};
});

/** Both passkeys lost: the saved key opens one unlock, stops working, and a new key takes its place. */
exports.useSos2faRecoveryKey = onCall(MAIL_OPTIONS, async request => {
  const email = await assertSuperAdmin(request);
  const uid = request.auth.uid;
  await countRecoveryAttempt(uid);
  const recoveryKey = core.newRecoveryKey();
  const now = Date.now();
  const used = await db.runTransaction(async tx => {
    const account = (await tx.get(accountRef(uid))).data() || {};
    if (!core.recoveryKeyMatches(account, text(request.data?.recoveryKey, 200))) return false;
    tx.update(accountRef(uid), {recoveryKey: {hash: core.hashRecoveryKey(recoveryKey), createdAtMs: now}, recoveryKeyUsedAtMs: now});
    return true;
  });
  if (!used) {
    await writeEntityManagementAudit({uid, email, action: "sos2fa_recovery_key_failed"});
    throw new HttpsError("permission-denied", "That recovery key doesn't match.");
  }
  await clearRecoveryAttempts(uid);
  const session = await openSos2faSession({uid, email, via: "recovery-key"});
  const alerted = await alertByEmail(email, "Your FloqR Master Admin recovery key was just used, and a new one replaced it.");
  await writeEntityManagementAudit({uid, email, action: "sos2fa_verified", detail: {via: "recovery-key", alerted}, sessionId: session.sessionId});
  return {ok: true, ...session, recoveryKey};
});

/** Paper lost or seen by someone else: make a new key, which cancels the old one. */
exports.replaceSos2faRecoveryKey = onCall(MAIL_OPTIONS, async request => {
  const {email, sessionId} = await assertSos2faSession(request);
  const uid = request.auth.uid;
  const via = await sessionVia(sessionId);
  const recoveryKey = core.newRecoveryKey();
  const account = await db.runTransaction(async tx => {
    const before = (await tx.get(accountRef(uid))).data() || {};
    if (before.codesOff !== true) throw new HttpsError("failed-precondition", "You get a recovery key when you add your second passkey.");
    if (!core.isStrong(via, true)) check({ok: false, reason: "needs_passkey"});
    const next = {...before, recoveryKey: {hash: core.hashRecoveryKey(recoveryKey), createdAtMs: Date.now()}};
    tx.set(accountRef(uid), next);
    return next;
  });
  const alerted = await alertByEmail(email, "A new FloqR Master Admin recovery key was made, and the old one stopped working.");
  await writeEntityManagementAudit({uid, email, action: "sos2fa_recovery_key_replaced", detail: {alerted}, sessionId});
  return {ok: true, ...core.publicView(account, core.siteFor(request.rawRequest?.headers?.origin)?.rpID), recoveryKey};
});
