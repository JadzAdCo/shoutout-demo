/* One beta program (ADR 0068). On the live project: issueBetaSiteCode, betaSiteExchange. On the beta project:
 * betaSiteSignIn, sweepBetaSite. Each refuses to run anywhere else. Codes, verifiers and tokens are never logged. */
"use strict";

const admin = require("firebase-admin");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const core = require("./beta-site-core");
const features = require("./feature-services-core");
const {isServerAdminAuth} = require("./admin-trust");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {Timestamp} = admin.firestore;
const CALL_OPTS = {region: "us-central1", cors: true, timeoutSeconds: 30, memory: "256MiB", maxInstances: 5};
const TESTERS = features.COLLECTIONS.betaTesters;

const role = () => core.roleOf(process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || "");
const refuse = reason => { throw new HttpsError("failed-precondition", reason); };
function only(where) {
  if (role() !== where) refuse("unavailable");
}

/** The live answer for one account, read fresh each time: {reason, name}. */
async function liveStatus(uid) {
  const [feature, tester, profile, account] = await Promise.all([
    db.collection(features.COLLECTIONS.features).doc(core.FEATURE_KEY).get(),
    db.collection(TESTERS).doc(uid).get(),
    db.collection("users").doc(uid).get(),
    admin.auth().getUser(uid).catch(() => null)
  ]);
  const on = features.featureState(features.normalizeFeature(core.FEATURE_KEY, feature.exists ? feature.data() : null)) !== "off";
  if (!on) return {reason: "unavailable"};
  if (!account || account.disabled) return {reason: "closed"};
  const master = isServerAdminAuth({uid, token: {...(account.customClaims || {}), email: account.email || "", email_verified: account.emailVerified === true}});
  const row = profile.exists ? profile.data() : {};
  const reason = core.blockReason(row, master || features.isActiveBetaTester(tester.exists ? tester.data() : null));
  return {reason, name: core.clean(row.displayName || account.displayName, 80)};
}

/** Live: a signed-in tester gets a code that works once, for a minute, and only for the page that asked. */
exports.issueBetaSiteCode = onCall(CALL_OPTS, async request => {
  only("live");
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "Sign in with your FLOQR account.");
  const {challenge, state} = request.data || {};
  if (!core.isToken(challenge) || !core.isToken(state)) throw new HttpsError("invalid-argument", "expired");
  const {reason} = await liveStatus(uid);
  if (reason) refuse(reason);
  const code = core.newCode();
  await db.collection(core.CODES).doc(core.sha256(code)).set(core.codeRow({uid, challenge, nowMs: Date.now(), Timestamp}));
  // The address is fixed here, so a page can't ask for the code to go anywhere else.
  return {redirect: `${core.BETA_PAGE}?${new URLSearchParams({code, state})}`};
});

/** Live, server to server (no CORS): swaps the code for the account id and name. Nothing else leaves the live project. */
exports.betaSiteExchange = onRequest({region: "us-central1", cors: false, invoker: "public", timeoutSeconds: 30, memory: "256MiB", maxInstances: 5}, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (role() !== "live") return void res.status(404).json({error: "unavailable"});
  if (req.method !== "POST") return void res.status(405).json({error: "unavailable"});
  const {code, verifier} = req.body && typeof req.body === "object" ? req.body : {};
  if (!core.isToken(code) || !core.isToken(verifier)) return void res.status(400).json({error: "expired"});
  const ref = db.collection(core.CODES).doc(core.sha256(code));
  const row = await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (snap.exists) tx.delete(ref);
    return snap.exists ? snap.data() : null;
  });
  if (!core.codeWorks(row, verifier, Date.now())) return void res.status(400).json({error: "expired"});
  const {reason, name} = await liveStatus(row.uid);
  if (reason) return void res.status(403).json({error: reason});
  res.status(200).json({uid: row.uid, name});
});

async function askLive(code, verifier) {
  let reply;
  try {
    reply = await fetch(core.EXCHANGE_URL, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: {"Content-Type": "application/json"}, body: JSON.stringify({code, verifier})
    });
  } catch (_) {
    return refuse("unavailable");
  }
  const body = await reply.json().catch(() => ({}));
  if (!reply.ok) refuse(core.REASONS.includes(body.error) ? body.error : "unavailable");
  const uid = core.clean(body.uid, 128);
  if (!uid || uid.includes("/")) refuse("unavailable");
  return {uid, name: core.clean(body.name, 80)};
}

/** Beta: signs the person in here under the same account id. It never makes anyone a Master Admin. */
exports.betaSiteSignIn = onCall(CALL_OPTS, async request => {
  only("beta");
  const {code, verifier} = request.data || {};
  if (!core.isToken(code) || !core.isToken(verifier)) throw new HttpsError("invalid-argument", "expired");
  const {uid, name} = await askLive(code, verifier);
  const auth = admin.auth();
  let account = null;
  try {
    account = await auth.getUser(uid);
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    account = await auth.createUser({uid, ...(name ? {displayName: name} : {})});
  }
  if (account.disabled || isServerAdminAuth({uid, token: {...(account.customClaims || {}), email: account.email || "", email_verified: account.emailVerified === true}})) refuse("closed");
  const nowMs = Date.now();
  const grants = features.validateBetaFeatures([...features.BETA_ELIGIBLE_KEYS]);
  await db.collection(TESTERS).doc(uid).set(core.copyRow(grants, nowMs));
  return {customToken: await auth.createCustomToken(uid, {floqrBeta: true}), askAgainAtMs: nowMs + core.COPY_TTL_MS};
});

/** Beta, daily: ends sessions whose copy ran out, and erases the beta data of anyone away for 30 days. */
async function sweep(nowMs = Date.now()) {
  only("beta");
  const {eraseAccount} = require("./privacy-dsar-functions").__dsarHelpers;
  const rows = await db.collection(TESTERS).where("source", "==", core.COPY_SOURCE).get();
  const done = {closed: 0, erased: 0, failed: 0};
  for (const doc of rows.docs) {
    const action = core.sweepAction(doc.data(), nowMs);
    try {
      if (action === "close") {
        await admin.auth().revokeRefreshTokens(doc.id).catch(error => { if (error.code !== "auth/user-not-found") throw error; });
        await doc.ref.set({closedAtMs: nowMs}, {merge: true});
        done.closed += 1;
      } else if (action === "erase") {
        const {complete} = await eraseAccount(doc.id);
        // Erasing removes the row too. It is the reminder to try again tomorrow, so it comes back when something is left.
        if (!complete) {
          await doc.ref.set(doc.data());
          throw new Error("erasure not complete");
        }
        done.erased += 1;
      }
    } catch (error) {
      done.failed += 1;
      console.error("sweepBetaSite", action, error?.message || error);
    }
  }
  return done;
}
exports.sweepBetaSite = onSchedule({region: "us-central1", schedule: "every 24 hours", timeZone: "UTC", timeoutSeconds: 540, memory: "512MiB"}, async () => {
  if (role() === "beta") console.log("sweepBetaSite", await sweep());
});

/** Account deletion (functions/privacy-dsar-functions.js): unused codes, and the copied beta row. The live list keeps its own rules. */
async function eraseBetaSite(uid) {
  const codes = await db.collection(core.CODES).where("uid", "==", uid).get();
  await Promise.all(codes.docs.map(doc => doc.ref.delete()));
  const copy = db.collection(TESTERS).doc(uid);
  const row = await copy.get();
  if (row.exists && row.data().source === core.COPY_SOURCE) await copy.delete();
  return {codes: codes.size};
}

/** My Privacy export: the beta list row, on either site. */
async function exportBetaSite(uid) {
  const snap = await db.collection(TESTERS).doc(uid).get();
  if (!snap.exists) return {tester: null};
  const row = snap.data();
  return {tester: {status: row.status || "", features: row.features || {}, copiedFromLive: row.source === core.COPY_SOURCE, lastSignInAtMs: Number(row.lastSignInAtMs || 0)}};
}

exports.__betaSiteHelpers = {sweep, eraseBetaSite, exportBetaSite, isBetaSite: () => role() === "beta"};
