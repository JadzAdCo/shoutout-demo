/* "Publish to venue": FloqMedia Spatial Studio sends a floor plan to a FloqR venue as a draft.
   Studio calls floqrVenueFloorMap with its FloqR OIDC token (same pattern as floqrSpatialGrant).
   The venue admin page reads and discards drafts with Firebase Auth callables. Functions-only. */
"use strict";

const admin = require("firebase-admin");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const oidc = require("./floqr-oidc-core");
const {isServerAdminAuth} = require("./admin-trust");
const core = require("./venue-floormap-core");
const livePlans = require("./vip-live-plans");
const vipCore = require("./vip-core");
const betaCatalog = require("./vip-beta-catalog");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const FLOQR_OIDC_JWT_SECRET = defineSecret("FLOQR_OIDC_JWT_SECRET");
const CALL_OPTS = {region: "us-central1", cors: true, timeoutSeconds: 30, memory: "256MiB"};
const HTTP_OPTS = {region: "us-central1", cors: false, invoker: "public", timeoutSeconds: 30, memory: "256MiB", secrets: [FLOQR_OIDC_JWT_SECRET]};

function jwtSecret() {
  try {
    return String(FLOQR_OIDC_JWT_SECRET.value() || process.env.FLOQR_OIDC_JWT_SECRET || "").trim();
  } catch (_) {
    return String(process.env.FLOQR_OIDC_JWT_SECRET || "").trim();
  }
}

/** Clubs this uid manages (same sources as the ad network's managedClubsFor). */
async function managedClubsFor(uid, email) {
  const out = new Map();
  const queries = [
    db.collection("clubLocations").where("adminUids", "array-contains", uid).limit(40).get(),
    db.collection("clubLocations").where("masterAdminUids", "array-contains", uid).limit(40).get(),
    email ? db.collection("clubLocations").where("adminEmails", "array-contains", email).limit(40).get() : null,
    db.collection("clubAdminAssignments").where("patronUid", "==", uid).limit(40).get()
  ].filter(Boolean);
  const results = await Promise.allSettled(queries);
  const assigned = [];
  results.forEach((result, index) => {
    if (result.status !== "fulfilled") return;
    result.value.docs.forEach((doc) => {
      const data = doc.data() || {};
      if (index === queries.length - 1) {
        if (String(data.status || "").toLowerCase() === "active") assigned.push(core.venueRow(data.clubId || data.clubLocationId || "").id);
      } else {
        out.set(doc.id, core.venueRow(doc.id, data));
      }
    });
  });
  const missing = assigned.filter((id) => id && !out.has(id));
  const snaps = await Promise.all(missing.map((id) => db.collection("clubLocations").doc(id).get()));
  snaps.forEach((snap) => { if (snap.exists) out.set(snap.id, core.venueRow(snap.id, snap.data())); });
  return [...out.values()];
}

/** Who the caller is, from a verified uid: Master Admin by server claims or the server email list. */
async function callerFor(uid) {
  const user = await admin.auth().getUser(uid);
  const token = {...(user.customClaims || {}), email: user.email || "", email_verified: user.emailVerified === true};
  const isMasterAdmin = isServerAdminAuth({uid, token});
  const email = token.email_verified ? String(token.email).toLowerCase() : "";
  const managed = await managedClubsFor(uid, email);
  return {uid, isMasterAdmin, managed};
}

/** Canonical clubLocations id, resolved like the Club Admin page (lowercase, aliases, mergedInto). */
async function canonicalClubId(raw) {
  let key = core.clubKey(raw);
  if (!key) return "";
  const alias = await db.collection("clubLocationAliases").doc(key).get().catch(() => null);
  if (alias?.exists && alias.data()?.canonicalLocationId) key = core.clubKey(alias.data().canonicalLocationId) || key;
  const club = await db.collection("clubLocations").doc(key).get().catch(() => null);
  const data = club?.exists ? club.data() || {} : {};
  const merged = data.canonicalLocationId || data.aliasOf || data.mergedInto;
  return merged ? core.clubKey(merged) || key : key;
}

async function searchClubs(query) {
  const variants = core.searchVariants(query);
  const rows = new Map();
  // An exact club id also works, for clubs named only by brand.
  const exact = core.clubKey(query);
  if (exact) {
    const snap = await db.collection("clubLocations").doc(exact).get().catch(() => null);
    if (snap?.exists) rows.set(snap.id, core.venueRow(snap.id, snap.data()));
  }
  for (const term of variants) {
    const snap = await db.collection("clubLocations")
      .where("locationName", ">=", term)
      .where("locationName", "<=", `${term}`)
      .limit(20)
      .get();
    snap.docs.forEach((doc) => rows.set(doc.id, core.venueRow(doc.id, doc.data())));
    if (rows.size >= 20) break;
  }
  return [...rows.values()].slice(0, 20);
}

function applyCors(req, res) {
  const origin = oidc.corsOrigin(req.get("origin") || "", {allowLocalhost: process.env.FLOQR_OIDC_ALLOW_LOCALHOST === "1"});
  if (origin) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", oidc.STUDIO_ALLOWED_HEADERS);
  }
}

exports.floqrVenueFloorMap = onRequest(HTTP_OPTS, async (req, res) => {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({error: "invalid_request"});
    return;
  }
  const token = oidc.bearerFromHeaders((name) => req.get(name));
  const verified = oidc.verifyJwt(token, jwtSecret(), {issuer: oidc.DEFAULT_ISSUER, audience: oidc.CLIENT_ID});
  if (!verified.ok) {
    res.status(401).json({error: "invalid_token", reason: verified.reason});
    return;
  }
  try {
    await handleVenueRequest(verified, req, res);
  } catch (err) {
    console.error("floqrVenueFloorMap failed", err?.code || err?.message || err);
    if (!res.headersSent) res.status(500).json({error: "server_error"});
  }
});

async function handleVenueRequest(verified, req, res) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  let caller;
  try {
    caller = await callerFor(String(verified.payload.sub || ""));
  } catch (_) {
    res.status(401).json({error: "unknown_account"});
    return;
  }
  if (body.action === "venues") {
    // Master Admin: search any club. Venue admin: only the venues they are linked to.
    const venues = caller.isMasterAdmin ? await searchClubs(body.q) : caller.managed;
    res.status(200).json({role: caller.isMasterAdmin ? "masterAdmin" : "venueAdmin", venues});
    return;
  }
  if (body.action === "publish") {
    const checked = core.validatePublishInput(body);
    if (!checked.ok) {
      res.status(400).json({error: checked.reason});
      return;
    }
    const input = {...checked.input, clubId: await canonicalClubId(checked.input.clubId)};
    if (!core.canPublishTo({isMasterAdmin: caller.isMasterAdmin, managedClubIds: caller.managed.map((v) => v.id.toLowerCase())}, input.clubId)) {
      res.status(403).json({error: "not_your_venue"});
      return;
    }
    const club = await db.collection("clubLocations").doc(input.clubId).get();
    if (!club.exists) {
      res.status(404).json({error: "venue_not_found"});
      return;
    }
    const draft = core.buildDraft(input, {role: caller.isMasterAdmin ? "masterAdmin" : "venueAdmin", clubName: core.venueRow(club.id, club.data()).name});
    // A new drawing keeps the admin's sections and currency so they are not redrawn from scratch.
    const before = await db.collection(core.COLLECTION).doc(input.clubId).get();
    const prior = before.exists ? before.data() || {} : {};
    if (Array.isArray(prior.sections)) draft.sections = prior.sections;
    if (prior.currency) draft.currency = prior.currency;
    await db.collection(core.COLLECTION).doc(input.clubId).set(draft);
    res.status(200).json({draft: {clubId: draft.clubId, clubName: draft.clubName, status: draft.status, publishedAt: draft.publishedAt}});
    return;
  }
  res.status(400).json({error: "invalid_action"});
}

async function requireVenueAccess(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in with your FloqR account.");
  const clubId = await canonicalClubId(request.data?.clubId);
  if (!clubId) throw new HttpsError("invalid-argument", "club_required");
  const isMasterAdmin = isServerAdminAuth(request.auth);
  if (!isMasterAdmin) {
    const email = request.auth.token?.email_verified === true ? String(request.auth.token.email || "").toLowerCase() : "";
    const managed = await managedClubsFor(request.auth.uid, email);
    if (!core.canPublishTo({isMasterAdmin, managedClubIds: managed.map((v) => v.id.toLowerCase())}, clubId)) {
      throw new HttpsError("permission-denied", "not_your_venue");
    }
  }
  return clubId;
}

exports.getVenueFloorMapDraft = onCall(CALL_OPTS, async (request) => {
  const clubId = await requireVenueAccess(request);
  const [snap, liveSnap] = await Promise.all([
    db.collection(core.COLLECTION).doc(clubId).get(),
    db.collection(livePlans.COLLECTION).doc(clubId).get()
  ]);
  const live = liveSnap.exists ? liveSnap.data() || {} : {};
  const inUse = live.status === "live" ? live.catalog : betaCatalog[clubId] || null;
  return {
    clubId,
    // Table names guests book now; the editor asks to reuse them so bookings and event prices stay.
    inUseLabels: (inUse?.sections || []).map((s) => String(s.label || "")).filter(Boolean).slice(0, 200),
    // Event nights whose table prices carry over (same table name and same currency).
    eventNights: Object.entries(inUse?.nightPricing || {}).slice(0, 30).map(([night, row]) => ({
      night,
      name: String(row?.eventName || "").slice(0, 80),
      currency: String(row?.currency || inUse?.currency || "").slice(0, 3)
    })),
    draft: snap.exists ? snap.data() : null,
    live: live.status === "live" ? {turnedOnAt: live.turnedOnAt || "", sections: (live.catalog?.sections || []).length} : null,
    sectionTypes: core.SECTION_TYPES,
    currencies: core.CURRENCIES
  };
});

/** Keep the admin's work on the sections while they fill them in (not checked until Turn on). */
exports.saveVenueFloorMapSections = onCall(CALL_OPTS, async (request) => {
  const clubId = await requireVenueAccess(request);
  const ref = db.collection(core.COLLECTION).doc(clubId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "no_draft");
  const rows = Array.isArray(request.data?.sections) ? request.data.sections.slice(0, 200) : [];
  const keep = ["label", "type", "rect", "maxCapacity", "includedGuests", "minimumCents", "depositCents", "extraGuestFeeCents"];
  const sections = rows.map((row) => {
    const out = {};
    for (const key of keep) {
      const value = row?.[key];
      if (key === "rect") {
        if (value && typeof value === "object") out.rect = {x: Number(value.x) || 0, y: Number(value.y) || 0, w: Number(value.w) || 0, h: Number(value.h) || 0};
      } else if (key === "label" || key === "type") {
        out[key] = String(value || "").slice(0, 24);
      } else if (value !== undefined && value !== null && value !== "") {
        out[key] = Number(value);
      }
    }
    return out;
  });
  const currency = String(request.data?.currency || "").toUpperCase().slice(0, 3);
  await ref.set({sections, currency, sectionsSavedAt: new Date().toISOString()}, {merge: true});
  return {ok: true, saved: sections.length};
});

/** Reservation states that no longer hold a table. */
const ENDED = new Set(["cancelled", "refunded", "released", "expired", "converted"]);

/** A removed or renamed table must not have bookings from today on, or they would point at nothing.
    Queried per removed table (equality filters only, 30 ids per query), so old bookings elsewhere cannot crowd them out. */
async function assertNotBooked(clubId, removed, reason = "section_has_bookings") {
  if (!removed.length) return;
  const today = vipCore.localYmd(new Date());
  const ids = [...new Set(removed.map((r) => r.id))];
  const now = Date.now();
  const busy = new Set();
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    const [reservations, holds] = await Promise.all([
      db.collection("vipReservations").where("clubLocationId", "==", clubId).where("sectionId", "in", chunk).get(),
      db.collection("vipHolds").where("clubLocationId", "==", clubId).where("sectionId", "in", chunk).where("status", "==", "held").get()
    ]);
    reservations.docs.forEach((d) => {
      const r = d.data() || {};
      if (String(r.night || "") >= today && !ENDED.has(String(r.status || ""))) busy.add(r.sectionId);
    });
    holds.docs.forEach((d) => {
      const h = d.data() || {};
      if (Number(h.expiresAtMs || 0) > now) busy.add(h.sectionId);
    });
  }
  if (busy.size) {
    const labels = removed.filter((r) => busy.has(r.id)).map((r) => r.label);
    throw new HttpsError("failed-precondition", reason, {labels});
  }
}

/** Strict: every section complete and the admin confirms prices and capacity, then VIP reserV uses it. */
exports.turnOnVenueFloorMap = onCall(CALL_OPTS, async (request) => {
  const clubId = await requireVenueAccess(request);
  if (request.data?.confirmed !== true) throw new HttpsError("failed-precondition", "confirm_required");
  const snap = await db.collection(core.COLLECTION).doc(clubId).get();
  if (!snap.exists) throw new HttpsError("not-found", "no_draft");
  const draft = snap.data() || {};
  const checked = core.validateSections(request.data?.sections, {currency: request.data?.currency, clubId});
  if (!checked.ok) throw new HttpsError("invalid-argument", checked.reason, {index: checked.index});
  const liveRef = db.collection(livePlans.COLLECTION).doc(clubId);
  const previous = await liveRef.get();
  // The map guests book on right now: this venue's live map, else its FloqR-made map (s3.4.052).
  const staticCatalog = betaCatalog[clubId] || null;
  const inUse = previous.exists && previous.data()?.status === "live" ? previous.data()?.catalog : staticCatalog;
  // Tables whose label matches keep their id (bookings, holds, table numbers); event-night prices carry over.
  const keepIds = core.keepIdsFrom(inUse, staticCatalog, previous.exists ? previous.data()?.catalog : null);
  const carry = {nightPricing: inUse?.nightPricing, extraNights: inUse?.extraNights};
  const {plan, catalog, svg, tooLarge} = core.buildVipPlan(draft, checked, {keepIds, carry});
  if (tooLarge) throw new HttpsError("invalid-argument", "map_too_large");
  const removed = core.removedSectionIds(inUse, catalog);
  await assertNotBooked(clubId, removed);
  const club = await db.collection("clubLocations").doc(clubId).get();
  const isMasterAdmin = isServerAdminAuth(request.auth);
  const batch = db.batch();
  batch.set(liveRef, {
    status: "live",
    clubId,
    city: club.exists ? String((club.data() || {}).city || "").slice(0, 60) : "",
    plan,
    svg,
    catalog,
    source: draft.source || null,
    turnedOnAt: new Date().toISOString(),
    turnedOnByRole: isMasterAdmin ? "masterAdmin" : "venueAdmin"
  });
  batch.set(db.collection(core.COLLECTION).doc(clubId), {status: "live", sections: checked.sections, currency: checked.currency}, {merge: true});
  await batch.commit();
  await livePlans.refresh(db, {force: true});
  return {ok: true, sections: catalog.sections.length};
});

/** Back to the venue's previous VIP reserV map (or none). The live copy is kept as "off". */
exports.turnOffVenueFloorMap = onCall(CALL_OPTS, async (request) => {
  const clubId = await requireVenueAccess(request);
  const liveRef = db.collection(livePlans.COLLECTION).doc(clubId);
  const current = await liveRef.get();
  if (current.exists && current.data()?.status === "live") {
    // Going back to the FloqR-made map (or none) drops the tables only the live map has.
    await assertNotBooked(clubId, core.removedSectionIds(current.data()?.catalog, betaCatalog[clubId] || null), "off_has_bookings");
  }
  const now = Date.now();
  // Retention: a map left off is deleted 180 days later (Firestore TTL on expireAt).
  await liveRef.set({status: "off", turnedOffAt: new Date(now).toISOString(), expireAt: new Date(now + core.DRAFT_TTL_MS)}, {merge: true});
  await livePlans.refresh(db, {force: true});
  return {ok: true};
});

exports.discardVenueFloorMapDraft = onCall(CALL_OPTS, async (request) => {
  const clubId = await requireVenueAccess(request);
  await db.collection(core.COLLECTION).doc(clubId).delete();
  return {ok: true};
});
