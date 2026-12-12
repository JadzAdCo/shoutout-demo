/* Google Ad Manager test slot (staff only): Master Admin switch and the app's config read.
 * Settings live in one Functions-only document. Nothing about patrons is stored; patrons always get
 * { enabled: false } and never load Google's script. ADR: docs/adr/0006-gam-test-slot.md */
"use strict";

const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const core = require("./ad-gam-test-core");
const { isServerAdminAuth } = require("./admin-trust");
const { assertSos2faSession } = require("./sos2fa-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;

const CALL = { region: "us-central1", timeoutSeconds: 30, memory: "256MiB" };
const SETTINGS = db.collection("adGamSettings").doc("test");

function requireAdmin(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
}

async function readSettings() {
  const snap = await SETTINGS.get();
  return snap.exists ? snap.data() : {};
}

/* The app asks once per sign-in. Staff get the slot while it is on; everyone else gets { enabled: false }.
 * Master Admin also gets the stored settings for the panel. */
exports.adGamTestConfig = onCall(CALL, async (request) => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in required.");
  const isStaff = isServerAdminAuth(request.auth);
  const raw = await readSettings();
  const config = core.configFor(raw, { isStaff });
  return isStaff ? { ...config, settings: core.normalizeSettings(raw), sampleAdUnit: core.SAMPLE_AD_UNIT, surfaces: core.SURFACES, enabledSurfaces: config.surfaces || [] } : config;
});

exports.adGamTestSet = onCall(CALL, async (request) => {
  requireAdmin(request);
  await assertSos2faSession(request);
  const check = core.validateSettings(request.data || {});
  if (!check.ok) {
    const fields = check.errors.map((e) => `${e.field} (${e.code})`).join(", ");
    throw new HttpsError("failed-precondition", `Complete the required fields: ${fields}.`, { reason: "invalid_input", errors: check.errors });
  }
  const nowMs = Date.now();
  await SETTINGS.set({ enabled: check.value.enabled, surfaces: check.value.surfaces, adUnitPath: check.value.adUnitPath, updatedAtMs: nowMs, updatedByUid: request.auth.uid });
  try {
    await db.collection("adAuditLogs").add({
      eventType: "adGamTest.set",
      outcome: "success",
      actorUid: String(request.auth.uid).slice(0, 128),
      detail: check.value,
      createdAtMs: nowMs,
      createdAtIso: new Date(nowMs).toISOString(),
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("gam test audit failed", error?.message || error);
  }
  return { settings: core.normalizeSettings(check.value) };
});
