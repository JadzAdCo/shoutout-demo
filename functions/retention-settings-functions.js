/* Master Admin → Legal & Retention → Data Retention callables.
 *   getRetentionSettings   read privacySettings/retention, the policy in force, TTL policy states, recent changes
 *   saveRetentionSettings  set the receipt period + confirmedBy/confirmedAt/counselReview (reason required, audited)
 *   enableRetentionTtl     switch on the Firestore TTL policies on expireAt (Firestore Admin API; reason required)
 * Pure logic: ./retention-settings-core.js. ADR: docs/adr/0002-receipt-retention-tokenization.md. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const {isServerAdminEmail} = require("./admin-trust");
const rr = require("./receipt-retention-core");
const core = require("./retention-settings-core");
const privacyRetention = require("./privacy-retention");
const passRetention = require("./pass-retention-core");
const {euAiState} = require("./eu-ai-core");
const {onSchedule} = require("firebase-functions/v2/scheduler");

const OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "256MiB"};
const policyRef = () => db.collection(rr.POLICY_COLLECTION).doc(rr.POLICY_DOC);
const historyCol = () => policyRef().collection("history");

function requireMaster(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  // Same test as isMasterAdmin() in firestore.rules (masterAdmin claim or verified allow-listed email), so both
  // Legal & Retention sub-tabs accept the same people. A superAdmin-only claim is not enough here.
  const token = request.auth.token || {};
  const isMaster = token.masterAdmin === true || (token.email_verified === true && isServerAdminEmail(token.email));
  if (!isMaster) throw new HttpsError("permission-denied", "Master Admin required.");
  return {
    uid: request.auth.uid,
    email: String(request.auth.token?.email || ""),
    name: String(request.auth.token?.name || request.auth.token?.email || "")
  };
}

function projectId() {
  return process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || admin.app().options.projectId || "";
}

async function accessToken() {
  const credential = admin.app().options.credential || admin.credential.applicationDefault();
  const token = await credential.getAccessToken();
  return token.access_token;
}

async function adminApi(method, name, body) {
  const url = `https://firestore.googleapis.com/v1/${name}${method === "PATCH" ? "?updateMask=ttlConfig" : ""}`;
  const res = await fetch(url, {
    method,
    headers: {Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json"},
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 404 && method === "GET") return null;
  if (!res.ok) throw new Error(json?.error?.message || `Firestore Admin API ${res.status}`);
  return json;
}

async function readTtlStates() {
  const pid = projectId();
  return Promise.all(core.TTL_GROUPS.map(async row => {
    try {
      const field = await adminApi("GET", core.ttlFieldName(pid, row.group));
      return {...row, state: core.ttlState(field)};
    } catch (err) {
      return {...row, state: "UNKNOWN", error: String(err?.message || err).slice(0, 200)};
    }
  }));
}

function plainTime(value) {
  return value && typeof value.toDate === "function" ? value.toDate().toISOString() : value || null;
}

exports.getRetentionSettings = onCall(OPTS, async request => {
  requireMaster(request);
  const snap = await policyRef().get();
  const doc = snap.exists ? snap.data() : null;
  const resolved = rr.resolvePolicy(doc, process.env);
  const days = passRetention.keepDaysOf(doc);
  const ttl = (await readTtlStates()).map(row => row.group === "passes" ? {...row, period: `${days} days after the pass expires`} : row);
  const hist = await historyCol().orderBy("at", "desc").limit(20).get().catch(() => ({docs: []}));
  const routing = await db.collection("privacySettings").doc("aiRouting").get();
  return {
    doc: doc ? {...doc, updatedAt: plainTime(doc.updatedAt)} : null,
    summary: core.summarize(doc, resolved, ttl),
    euAi: euAiState(routing.exists ? routing.data() : null),
    ttl,
    history: hist.docs.map(d => ({...d.data(), at: plainTime(d.data().at)})),
    limits: {min: core.MIN_YEARS, max: core.MAX_YEARS}
  };
});

exports.saveRetentionSettings = onCall({...OPTS, timeoutSeconds: 300}, async request => {
  const actor = requireMaster(request);
  const {doc, reason, errors} = core.validateSave(request.data || {}, actor);
  if (errors.length) throw new HttpsError("invalid-argument", errors.join(" "));
  const before = (await policyRef().get()).data() || null;
  const batch = db.batch();
  batch.set(policyRef(), {...doc, updatedAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true});
  batch.set(historyCol().doc(), {
    action: "save",
    reason,
    byUid: actor.uid,
    at: admin.firestore.FieldValue.serverTimestamp(),
    before: before ? {receiptRetentionYears: before.receiptRetentionYears ?? null, passKeepDays: passRetention.keepDaysOf(before), confirmedBy: before.confirmedBy || "", confirmedAt: before.confirmedAt || "", counselReview: before.counselReview || ""} : null,
    after: {receiptRetentionYears: doc.receiptRetentionYears, passKeepDays: passRetention.keepDaysOf({...before, ...doc}), confirmedBy: doc.confirmedBy, confirmedAt: doc.confirmedAt, counselReview: doc.counselReview}
  });
  await batch.commit();
  privacyRetention.resetCacheForTests?.();
  // s3.5.096: a changed pass period applies to the passes already stored.
  const days = passRetention.keepDaysOf({...before, ...doc});
  const passes = days === passRetention.keepDaysOf(before) ? null : await passRetention.restampPasses(db, admin, days);
  return {ok: true, policy: rr.resolvePolicy(doc, process.env), passes};
});

/* s3.5.096: daily, so passes stored before this release get a delete date, and anything missed is retried. */
exports.passRetentionSweep = onSchedule({schedule: "every 24 hours", region: "us-central1", timeoutSeconds: 540, memory: "256MiB"}, async () => {
  const out = await passRetention.restampPasses(db, admin, await passRetention.readKeepDays(db));
  console.log("passRetentionSweep", JSON.stringify(out));
});

/* s3.5.096: the privacy page states the period in force. One number, no sign-in, no personal data. */
exports.getPublicRetention = onCall({...OPTS, cors: true}, async () => ({passKeepDays: await passRetention.readKeepDays(db)}));

exports.enableRetentionTtl = onCall({...OPTS, timeoutSeconds: 120}, async request => {
  const actor = requireMaster(request);
  const reason = String(request.data?.reason || "").trim().slice(0, core.REASON_MAX);
  if (reason.length < core.REASON_MIN) throw new HttpsError("invalid-argument", `Reason must be at least ${core.REASON_MIN} characters.`);
  const pid = projectId();
  if (!pid) throw new HttpsError("failed-precondition", "Project id is not set on the server.");
  const results = [];
  for (const row of core.TTL_GROUPS) {
    try {
      const op = await adminApi("PATCH", core.ttlFieldName(pid, row.group), {ttlConfig: {}});
      results.push({group: row.group, ok: true, operation: op?.name || ""});
    } catch (err) {
      results.push({group: row.group, ok: false, error: String(err?.message || err).slice(0, 300)});
    }
  }
  await historyCol().doc().set({
    action: "enableTtl",
    reason,
    byUid: actor.uid,
    at: admin.firestore.FieldValue.serverTimestamp(),
    results: results.map(r => ({group: r.group, ok: r.ok, error: r.error || ""}))
  });
  return {results, ttl: await readTtlStates()};
});
