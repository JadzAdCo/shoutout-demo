/* Simulated DOOH exchange (test only): Master Admin sets up test screens in strict steps, asks
 * for an ad with an OpenRTB 2.6 DOOH bid request, and confirms each play (proof of play).
 * Pure rules live in dooh-sim-core.js. Records are Functions-write only and hold no patron data.
 * ADR: docs/adr/0005-dooh-simulated-feed.md · Guide: docs/DOOH-TEST-FEED.md */
"use strict";

const admin = require("firebase-admin");
const crypto = require("crypto");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const core = require("./dooh-sim-core");
const { isServerAdminAuth } = require("./admin-trust");
const { assertSos2faSession } = require("./sos2fa-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;
const Timestamp = admin.firestore.Timestamp;

const CALL = { region: "us-central1", timeoutSeconds: 30, memory: "256MiB" };
const C = Object.freeze({ screens: "doohSimScreens", plays: "doohSimPlays", audit: "adAuditLogs" });
const MEDIA_BASE = "https://jadzadco.github.io/shoutout-demo/";
const text = core.text;

function requireAdmin(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
  return request.auth;
}

function invalid(result) {
  const fields = (result.errors || []).map((e) => `${e.field} (${e.code})`).join(", ");
  const reason = String(result.reason || "Request refused.");
  const message = reason === "invalid_input"
    ? `Complete the required fields: ${fields}.`
    : reason.startsWith("step_out_of_order:") ? `Finish the "${reason.split(":")[1]}" step first.` : reason;
  return new HttpsError("failed-precondition", message, { reason, errors: result.errors || [] });
}

async function audit(eventType, request, detail) {
  try {
    await db.collection(C.audit).add({
      eventType: text(eventType, 80),
      outcome: "success",
      actorUid: text(request?.auth?.uid, 128),
      detail: detail || null,
      createdAtMs: Date.now(),
      createdAtIso: new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("dooh sim audit failed", error?.message || error);
  }
}

function screenView(id, s = {}) {
  return {
    id,
    status: s.status,
    data: s.data || {},
    completedSteps: s.completedSteps || [],
    workflowStep: s.workflowStep,
    steps: core.STEPS,
    updatedAtMs: s.updatedAtMs || null
  };
}

function playView(id, p = {}) {
  return {
    id,
    screenId: p.screenId,
    screenName: p.screenName,
    status: p.status,
    requestedAtMs: p.requestedAtMs,
    displayAtMs: p.displayAtMs,
    playedAtMs: p.playedAtMs || null,
    campaignId: p.campaignId || "",
    advertiser: p.advertiser || "",
    creativeId: p.creativeId || "",
    priceCpm: p.priceCpm || 0,
    multiplier: p.multiplier || 0,
    impressions: p.impressions || 0,
    costMicros: p.costMicros || 0,
    noBidReasons: p.noBidReasons || null
  };
}

exports.doohSimCatalog = onCall(CALL, async (request) => {
  requireAdmin(request);
  return { catalog: core.catalog() };
});

exports.doohSimScreens = onCall(CALL, async (request) => {
  requireAdmin(request);
  // Retired screens are filtered before the limit, so they can never push an active screen out of the list.
  const snap = await db.collection(C.screens).orderBy("updatedAtMs", "desc").limit(300).get();
  const active = snap.docs.filter((d) => d.data()?.status !== "retired").slice(0, 50);
  return { screens: active.map((d) => screenView(d.id, d.data())) };
});

exports.doohSimScreenSave = onCall(CALL, async (request) => {
  requireAdmin(request);
  await assertSos2faSession(request);
  const nowMs = Date.now();
  const step = text(request.data?.step, 20);
  let id = text(request.data?.screenId, 80);
  let ref;
  let screen;
  if (id) {
    if (!core.ID.test(id)) throw new HttpsError("invalid-argument", "screenId is not valid.");
    ref = db.collection(C.screens).doc(id);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError("not-found", "Screen not found.");
    screen = snap.data();
  } else {
    const made = core.newScreen({ ownerUid: request.auth.uid, nowMs });
    ref = db.collection(C.screens).doc();
    id = ref.id;
    screen = made.screen;
  }
  const result = core.saveScreenStep(screen, step, request.data?.input || {}, nowMs);
  if (!result.ok) throw invalid(result);
  const expireAt = Timestamp.fromMillis(core.retentionExpiresAtMs("screen", nowMs));
  await ref.set({ ...result.screen, updatedByUid: request.auth.uid, expireAt });
  await audit("doohSim.screenSaved", request, { screenId: id, step, status: result.screen.status });
  return { screen: screenView(id, result.screen) };
});

exports.doohSimRetireScreen = onCall(CALL, async (request) => {
  requireAdmin(request);
  await assertSos2faSession(request);
  const id = text(request.data?.screenId, 80);
  if (!core.ID.test(id)) throw new HttpsError("invalid-argument", "screenId is not valid.");
  const nowMs = Date.now();
  const ref = db.collection(C.screens).doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new HttpsError("not-found", "Screen not found.");
    // Retiring is a change, so the 1-year retention restarts from now.
    tx.update(ref, { status: "retired", updatedAtMs: nowMs, updatedByUid: request.auth.uid, expireAt: Timestamp.fromMillis(core.retentionExpiresAtMs("screen", nowMs)) });
  });
  await audit("doohSim.screenRetired", request, { screenId: id });
  return { ok: true };
});

exports.doohSimRequestAd = onCall(CALL, async (request) => {
  requireAdmin(request);
  await assertSos2faSession(request);
  const screenId = text(request.data?.screenId, 80);
  if (!core.ID.test(screenId)) throw new HttpsError("invalid-argument", "screenId is not valid.");
  const snap = await db.collection(C.screens).doc(screenId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Screen not found.");
  const screen = snap.data();
  const nowMs = Date.now();
  const leadSec = Math.round(Number(request.data?.displayInSeconds ?? 30));
  const playRef = db.collection(C.plays).doc();
  const built = core.buildBidRequest(screenId, screen, { requestId: playRef.id, nowMs, displayAtMs: nowMs + leadSec * 1000 });
  if (!built.ok) throw invalid(built);
  const result = core.simulateExchange(built.request, { bidId: `${playRef.id}-b`, mediaBase: MEDIA_BASE });
  const audience = screen.data.audience;
  const play = {
    screenId,
    screenName: text(screen.data.identity?.name, 80),
    status: result.won ? "won" : "no_bid",
    requestedAtMs: nowMs,
    displayAtMs: built.request.imp[0].dt,
    multiplier: audience.multiplier,
    floorCpm: audience.floorCpmCents / 100,
    requestHash: crypto.createHash("sha256").update(JSON.stringify(built.request)).digest("hex").slice(0, 16),
    ...(result.won
      ? { campaignId: result.campaign.id, advertiser: result.campaign.advertiser, creativeId: result.bid.crid, priceCpm: result.bid.price }
      : { noBidReasons: result.reasons || null }),
    requestedByUid: request.auth.uid,
    expireAt: Timestamp.fromMillis(core.retentionExpiresAtMs("play", nowMs))
  };
  await playRef.set(play);
  await audit("doohSim.adRequested", request, { screenId, playId: playRef.id, won: result.won, campaignId: play.campaignId || "" });
  return { playId: playRef.id, won: result.won, request: built.request, response: result.response, play: playView(playRef.id, play) };
});

exports.doohSimProofOfPlay = onCall(CALL, async (request) => {
  requireAdmin(request);
  await assertSos2faSession(request);
  const playId = text(request.data?.playId, 80);
  if (!core.ID.test(playId)) throw new HttpsError("invalid-argument", "playId is not valid.");
  const ref = db.collection(C.plays).doc(playId);
  const out = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const play = snap.exists ? snap.data() : null;
    const verdict = core.proofOfPlay(play, Date.now());
    if (!verdict.ok) return verdict;
    tx.update(ref, { ...verdict.patch, confirmedByUid: request.auth.uid });
    return { ok: true, play: { ...play, ...verdict.patch } };
  });
  if (!out.ok) throw new HttpsError("failed-precondition", out.reason);
  await audit("doohSim.playConfirmed", request, { playId, impressions: out.play.impressions, costMicros: out.play.costMicros });
  return { play: playView(playId, out.play) };
});

exports.doohSimPlayLog = onCall(CALL, async (request) => {
  requireAdmin(request);
  const nowMs = Date.now();
  const snap = await db.collection(C.plays).orderBy("requestedAtMs", "desc").limit(100).get();
  const plays = snap.docs.map((d) => {
    const view = playView(d.id, d.data());
    if (core.expireUnplayed(d.data(), nowMs)) view.status = "missed";
    return view;
  });
  const played = plays.filter((p) => p.status === "played");
  return {
    plays,
    // Totals cover the plays returned (the newest 100), and the UI labels them that way.
    totals: {
      window: plays.length,
      requests: plays.length,
      won: plays.filter((p) => p.status !== "no_bid").length,
      played: played.length,
      missed: plays.filter((p) => p.status === "missed").length,
      impressions: Math.round(played.reduce((s, p) => s + p.impressions, 0) * 100) / 100,
      costMicros: played.reduce((s, p) => s + p.costMicros, 0)
    }
  };
});
