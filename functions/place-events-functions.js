"use strict";

/* Master Admin: events shown on Place SMARTview cards (s3.5.088, ADR 0033).
   Public place events: no patron data. Writes need Master Admin + SOS2FA + a reason and are audited.
   Each event expires one day after it ends (expireAt, Firestore TTL group placeEvents). */

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {FieldValue, Timestamp} = admin.firestore;
const {__featureServiceHelpers: audit} = require("./feature-services-functions");
const {assertSos2faSession} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");
const core = require("./place-events-core");

const REASON_MIN = 8;

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const CALL_OPTS = {region: "us-central1", timeoutSeconds: 45, memory: "256MiB"};
const COL = core.COLLECTION;

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  return new HttpsError("internal", error?.message || "Request failed.");
}

function requireAdmin(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
}

function requireReason(request) {
  const reason = String(request.data?.reason || "").trim();
  if (reason.length < REASON_MIN) {
    throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters.`);
  }
  return reason.slice(0, 500);
}

function publicRow(id, data) {
  const d = data || {};
  return {
    eventId: id,
    placeId: d.placeId || "",
    artistName: d.artistName || "",
    eventName: d.eventName || "",
    venueName: d.venueName || "",
    startAtMs: Number(d.startAtMs || 0),
    endAtMs: Number(d.endAtMs || 0),
    timeZone: d.timeZone || "UTC",
    ticketUrl: d.ticketUrl || "",
    youtubeHandle: d.youtubeHandle || "",
    instagramHandle: d.instagramHandle || "",
    youtubeSubscribers: Number(d.youtubeSubscribers || 0),
    instagramFollowers: Number(d.instagramFollowers || 0),
    reachAsOf: d.reachAsOf || "",
    pinned: d.pinned === 1 ? 1 : 0,
    hidden: d.hidden === 1 ? 1 : 0,
    revision: Number(d.revision || 0)
  };
}

exports.listPlaceEvents = onCall(CALL_OPTS, async request => {
  try {
    requireAdmin(request);
    const placeId = core.text(request.data?.placeId, 64);
    let ref = db.collection(COL);
    if (placeId) ref = ref.where("placeId", "==", placeId);
    const snap = await ref.limit(200).get();
    const rows = snap.docs.map(doc => publicRow(doc.id, doc.data()));
    rows.sort((a, b) => a.startAtMs - b.startAtMs);
    return {ok: true, rows};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.savePlaceEvent = onCall(CALL_OPTS, async request => {
  try {
    requireAdmin(request);
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = requireReason(request);
    const sanitized = core.sanitizeEvent(request.data || {}, request.data?.eventId);
    if (!sanitized.ok) throw new HttpsError("invalid-argument", `Invalid event: ${sanitized.error}.`);
    const row = sanitized.row;
    const ref = row.eventId ? db.collection(COL).doc(row.eventId) : db.collection(COL).doc();
    const beforeSnap = await ref.get();
    const before = beforeSnap.exists ? beforeSnap.data() : null;
    const nowMs = Date.now();
    const {eventId: _ignored, expireAtMs, ...fields} = row;
    const after = {
      ...fields,
      expireAt: Timestamp.fromMillis(expireAtMs),
      revision: Number(before && before.revision || 0) + 1,
      updatedAtMs: nowMs,
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason,
      sos2faSessionHash: String(sessionId || "").slice(0, 16),
      updatedAt: FieldValue.serverTimestamp()
    };
    await ref.set(after, {merge: true});
    await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "smartview.place_event_saved",
      outcome: "success",
      targetType: COL,
      targetId: ref.id,
      before,
      after: {placeId: after.placeId, artistName: after.artistName, eventName: after.eventName, startAtMs: after.startAtMs},
      reason
    }));
    return {ok: true, row: publicRow(ref.id, after)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.deletePlaceEvent = onCall(CALL_OPTS, async request => {
  try {
    requireAdmin(request);
    const {sessionId} = await assertSos2faSession(request);
    const reason = requireReason(request);
    const eventId = core.text(request.data?.eventId, 64);
    if (!eventId) throw new HttpsError("invalid-argument", "eventId required.");
    const ref = db.collection(COL).doc(eventId);
    const snap = await ref.get();
    if (!snap.exists) return {ok: true, deleted: false};
    const before = snap.data() || {};
    await ref.delete();
    await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "smartview.place_event_deleted",
      outcome: "success",
      targetType: COL,
      targetId: eventId,
      before: {placeId: before.placeId, artistName: before.artistName, eventName: before.eventName},
      after: null,
      reason: `${reason} (session ${String(sessionId || "").slice(0, 8)})`
    }));
    return {ok: true, deleted: true};
  } catch (error) {
    throw asHttps(error);
  }
});
