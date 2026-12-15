/* Master Admin → Diagnostics → Cloud Usage callable (s3.4.082).
 *   getCloudUsage  Gemini calls and tokens per feature (cloudUsageDaily counters) and Anam minutes against the plan.
 * Pure logic: ./cloud-usage-core.js. Counters hold no patron data. ADR: docs/adr/0016-cloud-usage.md. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const {isServerAdminEmail} = require("./admin-trust");
const core = require("./cloud-usage-core");

const ANAM_API_KEY = defineSecret("BOTDEE_ANAM_API_KEY");
const OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "256MiB", secrets: [ANAM_API_KEY]};

function requireMaster(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const token = request.auth.token || {};
  const isMaster = token.masterAdmin === true || (token.email_verified === true && isServerAdminEmail(token.email));
  if (!isMaster) throw new HttpsError("permission-denied", "Master Admin required.");
  return {uid: request.auth.uid};
}

exports.getCloudUsage = onCall(OPTS, async request => {
  requireMaster(request);
  const now = new Date();
  const days = Math.min(Math.max(Math.round(Number(request.data?.days)) || 30, 1), 90);
  const since = core.dayKey(new Date(now.getTime() - (days - 1) * 86400000));

  const [countersSnap, settingsSnap] = await Promise.all([
    db.collection(core.COLLECTION).where("day", ">=", since).get().catch(() => ({docs: []})),
    db.collection("cloudUsageSettings").doc("anam").get().catch(() => null)
  ]);
  const gemini = core.summarizeGemini(countersSnap.docs.map(d => d.data()), now, days);

  const settings = settingsSnap && settingsSnap.exists ? settingsSnap.data() : {};
  const anamCfg = {};
  if (Number(settings.planMinutes) > 0) anamCfg.planMinutes = Number(settings.planMinutes);
  if (Number(settings.resetDay) >= 1) anamCfg.resetDay = Number(settings.resetDay);
  const fetched = await core.fetchAnamSessions(ANAM_API_KEY.value());
  const anam = {
    ...core.summarizeAnam(fetched.sessions, now, anamCfg),
    available: fetched.ok,
    reason: fetched.reason,
    truncated: Boolean(fetched.truncated),
    source: "sessions API (approximate until Anam ships a usage API)"
  };
  return {generatedAt: now.toISOString(), gemini, anam};
});

