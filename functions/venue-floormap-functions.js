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
  const snap = await db.collection(core.COLLECTION).doc(clubId).get();
  return {draft: snap.exists ? snap.data() : null};
});

exports.discardVenueFloorMapDraft = onCall(CALL_OPTS, async (request) => {
  const clubId = await requireVenueAccess(request);
  await db.collection(core.COLLECTION).doc(clubId).delete();
  return {ok: true};
});
