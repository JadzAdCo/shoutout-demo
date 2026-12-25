/**
 * Master Admin entity enable/disable, offboard, and feature gates.
 */
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const {assertSos2faSession, writeEntityManagementAudit} = require("./sos2fa-functions");
const {SERVER_ADMIN_EMAILS, isServerAdminAuth} = require("./admin-trust");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

/* Master Admin = Super Admin */
const MASTER_ADMIN_EMAILS = SERVER_ADMIN_EMAILS;
const SUPER_ADMIN_EMAILS = SERVER_ADMIN_EMAILS;

/* s3.4.071: one patron switch per catalog feature (feature-services-core PATRON_GATE_KEYS), not just five. */
const featureCore = require("./feature-services-core");
const DEFAULT_PATRON_GATES = Object.freeze(Object.fromEntries(featureCore.PATRON_GATE_KEYS.map(key => [key, true])));
/* Keep in sync with feature-gates.js DEFAULT_VENUE_GATES (client).
 * vipReservations + passes are opt-in (default false). Older server catalogs
 * omitted them, so setVenueFeatureGates silently dropped VIP / Passes ticks. */
const DEFAULT_VENUE_GATES = {
  uberAds: true,
  windowAds: true,
  bartrStores: true,
  shoutOut: true,
  floqCast: true,
  vipReservations: false,
  passes: false
};

const CLUB_PUBLIC_CLEAR_FIELDS = [
  "logoUrl", "logoStoragePath", "mainMediaUrl", "mainMediaType", "mainMediaStoragePath",
  "mainMediaFilter", "description", "publicBio", "bio", "tagline", "about",
  "artists", "promoters", "djs", "staffHighlights", "profileMedia", "galleryUrls",
  "socialMediaHandles", "instagram", "facebook", "tiktok", "x", "twitter",
  "officialWebsite", "website", "phone", "customerEmail", "email",
  "reservationsUrl", "ticketUrl", "heroImageUrl", "coverImageUrl",
  "publicSectionSettings", "profileLayout", "profileBackgroundUrl"
];

/* Patron switches change rarely; a 30-second cache keeps every feature callable from re-reading them. */
let patronGateCache = {at: 0, gates: null};
async function loadPatronGatesCached() {
  const now = Date.now();
  if (patronGateCache.gates && now - patronGateCache.at < 30000) return patronGateCache.gates;
  const snap = await db.collection("platformSettings").doc("patronFeatureGates").get();
  patronGateCache = {at: now, gates: normalizePatronGates(snap.exists ? snap.data() : {})};
  return patronGateCache.gates;
}

function text(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function isSuperAdminAuth(authContext = {}) {
  return isServerAdminAuth(authContext);
}

function normalizePatronGates(raw = {}) {
  return featureCore.normalizePatronGates(raw);
}

function normalizeVenueGates(raw = {}) {
  const out = {...DEFAULT_VENUE_GATES};
  Object.keys(DEFAULT_VENUE_GATES).forEach(key => {
    if (Object.prototype.hasOwnProperty.call(raw || {}, key)) out[key] = raw[key] !== false;
  });
  // Legacy clubLocations.featureGates.supRstar → floqCast for one release.
  if (Object.prototype.hasOwnProperty.call(raw || {}, "supRstar")
    && !Object.prototype.hasOwnProperty.call(raw || {}, "floqCast")) {
    out.floqCast = raw.supRstar !== false;
  }
  return out;
}

async function loadUserByIdOrEmail(entityId = "", entityEmail = "") {
  const id = text(entityId, 120);
  const email = text(entityEmail, 200).toLowerCase();
  if (id) {
    const snap = await db.collection("users").doc(id).get();
    if (snap.exists) return {uid:snap.id, ...(snap.data() || {})};
  }
  if (email) {
    const q = await db.collection("users").where("email", "==", email).limit(1).get();
    if (!q.empty) {
      const doc = q.docs[0];
      return {uid:doc.id, ...(doc.data() || {})};
    }
  }
  return null;
}

/** Super Admin = Auth custom claim or verified server-list email on the Auth record; users/{uid} fields are patron-editable. */
async function isSuperAdminUid(uid) {
  if (!uid) return false;
  try {
    const record = await admin.auth().getUser(uid);
    return isServerAdminAuth({uid, token: {...(record.customClaims || {}), email: record.email || "", email_verified: record.emailVerified === true}});
  } catch (_) {
    return false;
  }
}

async function protectSuperAdminEntity(row, entityType) {
  if (!row) return;
  if (await isSuperAdminUid(row.uid)) {
    throw new HttpsError("failed-precondition", `Super Admin cannot be ${entityType === "disable" ? "disabled" : "offboarded"} via this tool.`);
  }
}

exports.setPatronFeatureGates = onCall({region:"us-central1", timeoutSeconds:30, memory:"256MiB"}, async request => {
  const {email: actorEmail, sessionId} = await assertSos2faSession(request);
  // s3.4.071: every switch must be sent (a half-loaded form can't turn features back on), and the form must have
  // loaded the current settings (loadedUpdatedAtMs), so two admins can't overwrite each other unseen.
  const check = featureCore.validatePatronGateSave(request.data?.gates);
  if (!check.ok) throw new HttpsError("invalid-argument", "Reload Patron Access: the form did not have every feature switch.");
  const ref = db.collection("platformSettings").doc("patronFeatureGates");
  const current = await ref.get();
  const currentMs = Number(current.exists ? current.data()?.updatedAtMs || 0 : 0);
  if (Number(request.data?.loadedUpdatedAtMs || 0) !== currentMs) {
    throw new HttpsError("failed-precondition", "Patron Access changed since you opened it. Reload, check the switches and save again.");
  }
  const gates = check.gates;
  const nowMs = Date.now();
  const payload = {
    ...gates,
    updatedAtMs: nowMs,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedByUid: request.auth.uid,
    updatedByEmail: actorEmail
  };
  await ref.set(payload, {merge:true});
  patronGateCache = {at: 0, gates: null};
  await writeEntityManagementAudit({
    uid: request.auth.uid,
    email: actorEmail,
    action: "set_patron_feature_gates",
    detail: {gates},
    sessionId
  });
  return {ok:true, gates, updatedAtMs: nowMs};
});

exports.setEntityAppEnabled = onCall({region:"us-central1", timeoutSeconds:30, memory:"256MiB"}, async request => {
  const {email: actorEmail, sessionId} = await assertSos2faSession(request);
  const entityType = text(request.data?.entityType || "club", 40).toLowerCase();
  const entityId = text(request.data?.entityId, 120);
  const enabled = request.data?.enabled !== false;
  if (!entityId) throw new HttpsError("invalid-argument", "entityId is required.");

  if (entityType === "club" || entityType === "venue" || entityType === "location") {
    const ref = db.collection("clubLocations").doc(entityId);
    const snap = await ref.get();
    const row = snap.exists ? snap.data() || {} : {};
    if (row.offboarded === true || String(row.status || "").toLowerCase() === "offboarded") {
      throw new HttpsError("failed-precondition", "Offboarded clubs cannot be re-enabled from this switch. Recreate or restore manually.");
    }
    await ref.set({
      appEnabled: enabled,
      active: enabled ? (row.active !== false) : false,
      status: enabled ? "active" : "disabled",
      disabledAt: enabled ? null : admin.firestore.FieldValue.serverTimestamp(),
      disabledByUid: enabled ? null : request.auth.uid,
      disabledByEmail: enabled ? null : actorEmail,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    await writeEntityManagementAudit({
      uid: request.auth.uid,
      email: actorEmail,
      action: enabled ? "entity_enabled" : "entity_disabled",
      detail: {entityType: "club", entityId, appEnabled: enabled},
      sessionId
    });
    return {ok:true, entityType:"club", entityId, appEnabled:enabled};
  }

  if (entityType === "event") {
    const ref = db.collection("events").doc(entityId);
    await ref.set({
      appEnabled: enabled,
      active: enabled,
      status: enabled ? "active" : "disabled",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      disabledByEmail: enabled ? null : actorEmail
    }, {merge:true});
    await writeEntityManagementAudit({
      uid: request.auth.uid,
      email: actorEmail,
      action: enabled ? "entity_enabled" : "entity_disabled",
      detail: {entityType: "event", entityId, appEnabled: enabled},
      sessionId
    });
    return {ok:true, entityType:"event", entityId, appEnabled:enabled};
  }

  if (entityType === "user" || entityType === "patron" || entityType === "entity") {
    const user = await loadUserByIdOrEmail(entityId, request.data?.email);
    if (!user?.uid) throw new HttpsError("not-found", "Patron/entity not found.");
    await protectSuperAdminEntity(user, enabled ? "enable" : "disable");
    await db.collection("users").doc(user.uid).set({
      appEnabled: enabled,
      status: enabled ? (user.status === "offboarded" ? "offboarded" : "active") : "disabled",
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      disabledByUid: enabled ? null : request.auth.uid,
      disabledByEmail: enabled ? null : actorEmail
    }, {merge:true});
    await writeEntityManagementAudit({
      uid: request.auth.uid,
      email: actorEmail,
      action: enabled ? "entity_enabled" : "entity_disabled",
      detail: {entityType: "user", entityId: user.uid, appEnabled: enabled},
      sessionId
    });
    return {ok:true, entityType:"user", entityId:user.uid, appEnabled:enabled};
  }

  throw new HttpsError("invalid-argument", `Unsupported entityType: ${entityType}`);
});

exports.setVenueFeatureGates = onCall({region:"us-central1", timeoutSeconds:30, memory:"256MiB"}, async request => {
  const {email: actorEmail, sessionId} = await assertSos2faSession(request);
  const clubId = text(request.data?.clubId || request.data?.entityId, 120);
  if (!clubId) throw new HttpsError("invalid-argument", "clubId is required.");
  const clubRef = db.collection("clubLocations").doc(clubId);
  const clubSnap = await clubRef.get();
  if (!clubSnap.exists) throw new HttpsError("not-found", "Club not found.");
  const clubRow = clubSnap.data() || {};
  const status = text(clubRow.status, 40).toLowerCase();
  const canon = text(clubRow.canonicalLocationId || clubRow.mergedInto || clubRow.aliasOf, 120);
  if (status === "merged" || (clubRow.active === false && canon && canon !== clubId)) {
    throw new HttpsError(
      "failed-precondition",
      `This club id is a merged duplicate. Save feature gates on canonical venue "${canon || "unknown"}" instead.`
    );
  }
  const gates = normalizeVenueGates(request.data?.gates || request.data?.featureGates || {});
  await clubRef.set({
    featureGates: gates,
    featureGatesUpdatedAt: admin.firestore.FieldValue.serverTimestamp(),
    featureGatesUpdatedByUid: request.auth.uid,
    featureGatesUpdatedByEmail: actorEmail,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge:true});
  await writeEntityManagementAudit({
    uid: request.auth.uid,
    email: actorEmail,
    action: "set_venue_feature_gates",
    detail: {clubId, featureGates: gates},
    sessionId
  });
  return {ok:true, clubId, featureGates:gates};
});

exports.offboardEntity = onCall({region:"us-central1", timeoutSeconds:60, memory:"512MiB"}, async request => {
  const {email: actorEmail, sessionId} = await assertSos2faSession(request);
  const entityType = text(request.data?.entityType || "club", 40).toLowerCase();
  const entityId = text(request.data?.entityId, 120);
  const confirmName = text(request.data?.confirmName, 200);
  if (!entityId) throw new HttpsError("invalid-argument", "entityId is required.");
  if (!confirmName) throw new HttpsError("invalid-argument", "Type the entity name to confirm offboarding.");

  if (entityType === "club" || entityType === "venue" || entityType === "location") {
    const ref = db.collection("clubLocations").doc(entityId);
    const snap = await ref.get();
    // "Remove permanently" also covers a venue that only exists in the built-in catalogue (no record yet).
    const permanent = request.data?.permanent === true;
    if (!snap.exists && !permanent) throw new HttpsError("not-found", "Club not found.");
    const row = snap.data() || {};
    const expected = text(row.locationName || row.brandName || (permanent && request.data?.entityName) || entityId, 200);
    if (confirmName.toLowerCase() !== expected.toLowerCase() && confirmName.toLowerCase() !== entityId.toLowerCase()) {
      throw new HttpsError("failed-precondition", `Confirmation name must match "${expected}" or the club id.`);
    }
    const clearPayload = {};
    CLUB_PUBLIC_CLEAR_FIELDS.forEach(field => { clearPayload[field] = admin.firestore.FieldValue.delete(); });
    await ref.set({
      ...clearPayload,
      appEnabled: false,
      active: false,
      offboarded: true,
      ...(permanent ? {retired: true, retiredAt: admin.firestore.FieldValue.serverTimestamp()} : {}),
      publicVisible: false,
      publicProfileEnabled: false,
      status: "offboarded",
      offboardedAt: admin.firestore.FieldValue.serverTimestamp(),
      offboardedByUid: request.auth.uid,
      offboardedByEmail: actorEmail,
      offboardNote: text(request.data?.note || "Offboarded by Master Admin — public profile and datapoints removed from WebApp.", 400),
      locationName: expected,
      brandName: text(row.brandName || expected, 200),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge:true});

    try {
      const mediaSnap = await db.collection("clubMedia").where("clubLocationId", "==", entityId).limit(200).get();
      const batch = db.batch();
      mediaSnap.docs.forEach(doc => batch.set(doc.ref, {active:false, status:"offboarded", updatedAt:admin.firestore.FieldValue.serverTimestamp()}, {merge:true}));
      if (!mediaSnap.empty) await batch.commit();
    } catch (e) {}

    try {
      await db.collection("aiIndex").doc(`clubLocation_${entityId}`).set({
        active: false,
        publicVisible: false,
        status: "offboarded",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    } catch (e) {}

    await writeEntityManagementAudit({
      uid: request.auth.uid,
      email: actorEmail,
      action: permanent ? "entity_removed_permanently" : "entity_offboarded",
      detail: {entityType: "club", entityId},
      sessionId
    });
    return {ok:true, entityType:"club", entityId, offboarded:true, retired:permanent};
  }

  if (entityType === "user" || entityType === "patron" || entityType === "entity") {
    const user = await loadUserByIdOrEmail(entityId, request.data?.email);
    if (!user?.uid) throw new HttpsError("not-found", "Patron/entity not found.");
    await protectSuperAdminEntity(user, "offboard");
    const expected = text(user.displayName || user.fullName || user.floqrHandle || user.email || user.uid, 200);
    if (confirmName.toLowerCase() !== expected.toLowerCase() && confirmName.toLowerCase() !== text(user.email, 200).toLowerCase() && confirmName.toLowerCase() !== user.uid.toLowerCase()) {
      throw new HttpsError("failed-precondition", `Confirmation name must match "${expected}", email, or uid.`);
    }
    await db.collection("users").doc(user.uid).set({
      appEnabled: false,
      offboarded: true,
      status: "offboarded",
      publicVisible: false,
      profileCompleted: false,
      displayName: expected,
      publicBio: admin.firestore.FieldValue.delete(),
      bio: admin.firestore.FieldValue.delete(),
      photoURL: admin.firestore.FieldValue.delete(),
      profileMedia: admin.firestore.FieldValue.delete(),
      galleryUrls: admin.firestore.FieldValue.delete(),
      instagram: admin.firestore.FieldValue.delete(),
      socialMediaHandles: admin.firestore.FieldValue.delete(),
      offboardedAt: admin.firestore.FieldValue.serverTimestamp(),
      offboardedByUid: request.auth.uid,
      offboardedByEmail: actorEmail,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    await writeEntityManagementAudit({
      uid: request.auth.uid,
      email: actorEmail,
      action: "entity_offboarded",
      detail: {entityType: "user", entityId: user.uid},
      sessionId
    });
    return {ok:true, entityType:"user", entityId:user.uid, offboarded:true};
  }

  if (entityType === "event") {
    const ref = db.collection("events").doc(entityId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError("not-found", "Event not found.");
    const row = snap.data() || {};
    const expected = text(row.title || row.name || entityId, 200);
    if (confirmName.toLowerCase() !== expected.toLowerCase() && confirmName.toLowerCase() !== entityId.toLowerCase()) {
      throw new HttpsError("failed-precondition", `Confirmation name must match "${expected}" or the event id.`);
    }
    await ref.set({
      appEnabled: false,
      active: false,
      offboarded: true,
      publicVisible: false,
      status: "offboarded",
      description: admin.firestore.FieldValue.delete(),
      imageUrl: admin.firestore.FieldValue.delete(),
      ticketUrl: admin.firestore.FieldValue.delete(),
      offboardedAt: admin.firestore.FieldValue.serverTimestamp(),
      offboardedByEmail: actorEmail,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      title: expected
    }, {merge:true});
    await writeEntityManagementAudit({
      uid: request.auth.uid,
      email: actorEmail,
      action: "entity_offboarded",
      detail: {entityType: "event", entityId},
      sessionId
    });
    return {ok:true, entityType:"event", entityId, offboarded:true};
  }

  throw new HttpsError("invalid-argument", `Unsupported entityType: ${entityType}`);
});

/** Shared helpers for other callables. */
exports.__featureGateHelpers = {
  SUPER_ADMIN_EMAILS,
  MASTER_ADMIN_EMAILS,
  DEFAULT_PATRON_GATES,
  DEFAULT_VENUE_GATES,
  isSuperAdminAuth,
  normalizePatronGates,
  normalizeVenueGates,
  loadPatronGatesCached,
  async assertClubFeature(clubId, featureKey) {
    const snap = await db.collection("clubLocations").doc(String(clubId || "")).get();
    if (!snap.exists) return true;
    const row = snap.data() || {};
    if (row.offboarded === true || row.appEnabled === false || String(row.status || "").toLowerCase() === "offboarded") {
      throw new HttpsError("failed-precondition", "This venue is disabled or offboarded and cannot use FLOQR features.");
    }
    const gates = normalizeVenueGates(row.featureGates || {});
    if (gates[featureKey] === false) {
      throw new HttpsError("failed-precondition", `This venue does not have ${featureKey} enabled.`);
    }
    return true;
  },
  async assertPatronFeature(authContext, featureKey) {
    if (isSuperAdminAuth(authContext)) return true;
    const gates = await loadPatronGatesCached();
    if (featureCore.patronGateOpen(gates, featureKey)) return true;
    // Switch off: a beta tester granted this feature still gets through (owner, 14 Dec 2026).
    const key = featureCore.canonicalizeFeatureKey(featureKey);
    const uid = String(authContext?.uid || "");
    const beta = uid ? await db.collection(featureCore.COLLECTIONS.betaTesters).doc(uid).get().catch(() => null) : null;
    const grants = beta && beta.exists ? featureCore.betaGrantsFrom(beta.data()) : {};
    if (featureCore.flag(grants[key]) !== 1) {
      throw new HttpsError("failed-precondition", `${featureKey} is currently disabled for patrons.`);
    }
    return true;
  }
};
