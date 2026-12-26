/* FLOQR Passes (beta) — QR door passes for VIP, guest entry, promoter clients.
   Design: docs/FEATURE-WIRING.md → Passes. Feature key: passes. */
"use strict";

const crypto = require("crypto");
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {__featureServiceHelpers: featureAccess} = require("./feature-services-functions");
const assertFeatureAccess = (auth, key, req = null) => featureAccess.assertFeatureAccess(auth, key, req);
const core = require("./passes-core");
const extra = require("./passes-extra");
const retention = require("./pass-retention-core");
const {sendTwilioMessagesApi} = require("./twilio-log");
const {sendSystemMail} = require("./mail-log");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const CALL_OPTS = {region: "us-central1", cors: true};
const TWILIO_ACCOUNT_SID = defineSecret("TWILIO_ACCOUNT_SID");
const TWILIO_AUTH_TOKEN = defineSecret("TWILIO_AUTH_TOKEN");
const TWILIO_FROM_NUMBER = defineSecret("TWILIO_FROM_NUMBER");
const TWILIO_WHATSAPP_FROM = defineSecret("TWILIO_WHATSAPP_FROM");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const PASS_FROM_EMAIL = "login@floqr.app";
const CALL_OPTS_MSG = {
  region: "us-central1",
  cors: true,
  secrets: [TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, TWILIO_WHATSAPP_FROM, SENDGRID_API_KEY]
};

const {
  text, newPassId, newQrToken, passQrToken, hashToken, passPublicUrl, publicPass,
  normalizeChannel, normalizeKind, passLifecycle, passExpiresAtMs, guestPassDeleteAtMs
} = core;

/** s3.5.071: the patron's mutual Mingl friends (blocked pairs are already left out). */
const listFriends = uid => require("./botdee-session-store").listMinglFriends(uid);

/* s3.5.080 (ADR 0034): the pass code key. Made once, kept where only Functions can read it (rules deny every client). */
let qrKeyCache = "";
async function passQrKey() {
  if (qrKeyCache) return qrKeyCache;
  const ref = db.collection("serverSecrets").doc("passQr");
  let snap = await ref.get();
  if (!snap.exists) {
    // create() fails if another instance got there first; the re-read picks up its key.
    await ref.create({key: crypto.randomBytes(32).toString("base64url"), createdAtMs: Date.now()}).catch(() => {});
    snap = await ref.get();
  }
  const key = String(snap.data()?.key || "");
  if (!key) throw new HttpsError("internal", "Pass codes are unavailable.");
  qrKeyCache = key;
  return key;
}

/** s3.4.015: refuse a pass that is Revoked or Expired, with the words the patron sees. */
function assertPassLive(row, {allowUsed = true} = {}) {
  const life = passLifecycle(row);
  if (life.state === "revoked") {
    throw new HttpsError("failed-precondition", life.reason === "cancelledRefunded"
      ? "This table was cancelled and refunded."
      : "This pass was revoked.");
  }
  if (life.state === "expired") throw new HttpsError("failed-precondition", "This pass has expired.");
  if (!allowUsed && life.state === "used") throw new HttpsError("failed-precondition", "This pass was already used.");
  return life;
}

const GUEST_ROWS_MAX = 500;

/* s3.5.080 (ADR 0034): tickets can be transferred unless the venue turned it off, for every date or for one. */
async function transferRules(clubLocationId) {
  const id = text(clubLocationId, 120);
  const snap = id ? await db.collection("passTransferSettings").doc(id).get() : null;
  const data = (snap?.exists && snap.data()) || {};
  return {off: data.off === true, offNights: Array.isArray(data.offNights) ? data.offNights : []};
}
const transferOn = (rules, night) => !rules.off && !rules.offNights.includes(text(night, 40));
const TRANSFERS_OFF = "Ticket transfers are off for this venue or date.";

function requireAuth(auth) {
  if (!auth?.uid) throw new HttpsError("unauthenticated", "Sign in required.");
  return auth.uid;
}

function isMasterAdminAuth(authContext) {
  const claims = authContext?.token || {};
  return !!(claims.masterAdmin || claims.floqrMasterAdmin || claims.admin === true);
}

async function isClubManagerAuth(authContext, clubId) {
  if (!authContext?.uid || !clubId) return false;
  if (isMasterAdminAuth(authContext)) return true;
  const snap = await db.collection("clubLocations").doc(clubId).get();
  if (!snap.exists) return false;
  const row = snap.data() || {};
  const uid = authContext.uid;
  const email = text(authContext.token?.email, 200).toLowerCase();
  if (Array.isArray(row.adminUids) && row.adminUids.includes(uid)) return true;
  if (Array.isArray(row.masterAdminUids) && row.masterAdminUids.includes(uid)) return true;
  if (email && Array.isArray(row.adminEmails) && row.adminEmails.map(e => String(e).toLowerCase()).includes(email)) return true;
  const assign = await db.collection("clubAdminAssignments").doc(`${clubId}_${uid}`).get();
  return assign.exists && text(assign.data()?.status, 40) === "active";
}

async function isClubPromoterAuth(authContext, clubId) {
  if (!authContext?.uid || !clubId) return false;
  if (await isClubManagerAuth(authContext, clubId)) return true;
  const uid = authContext.uid;
  const email = text(authContext.token?.email, 200).toLowerCase();
  const userSnap = await db.collection("users").doc(uid).get();
  const profile = userSnap.exists ? userSnap.data() || {} : {};
  const roles = []
    .concat(profile.roles || [])
    .concat(profile.serviceRoles || [])
    .concat(profile.electedRoles || [])
    .map(r => String(r || "").toLowerCase());
  const isPromoter = roles.some(r => r.includes("promoter")) || profile.IsPromoter === 1 || profile.isPromoter === true;
  if (!isPromoter) return false;
  const assocId = `${clubId}_${uid}`;
  const assoc = await db.collection("workerAssociations").doc(assocId).get().catch(() => null);
  if (assoc?.exists && ["active", "approved", "confirmed"].includes(text(assoc.data()?.status, 40))) return true;
  const des = await db.collection("clubEmployeeDesignations")
    .where("clubLocationId", "==", clubId)
    .where("uid", "==", uid)
    .limit(5)
    .get()
    .catch(() => null);
  if (des && !des.empty) {
    return des.docs.some(d => {
      const row = d.data() || {};
      const role = text(row.role || row.type || row.title, 40).toLowerCase();
      return role.includes("promoter") || text(row.status, 40) === "active";
    });
  }
  if (email) {
    const byEmail = await db.collection("clubLocations").doc(clubId).get();
    const promoters = byEmail.exists ? (byEmail.data()?.promoterEmails || []) : [];
    if (Array.isArray(promoters) && promoters.map(e => String(e).toLowerCase()).includes(email)) return true;
  }
  return false;
}

async function requireClubIssuer(authContext, clubId, {promoterOk = true} = {}) {
  requireAuth(authContext);
  if (await isClubManagerAuth(authContext, clubId)) return {role: "clubAdmin"};
  if (promoterOk && await isClubPromoterAuth(authContext, clubId)) return {role: "promoter"};
  throw new HttpsError("permission-denied", "Club Admin or assigned Promoter access required.");
}

function pagesOrigin(request) {
  const h = request.rawRequest?.headers || {};
  const origin = text(h.origin || h.referer, 300);
  const site = require("./public-origin");
  if (origin.includes("jadzadco.github.io")) return site.LEGACY_PAGES_ORIGIN;
  const known = site.matchKnownBase(origin);
  if (known) return known;
  if (origin.startsWith("http://localhost") || origin.startsWith("http://127.0.0.1")) {
    try { return new URL(origin).origin; } catch (_) { /* ignore */ }
  }
  return site.publicOrigin();
}

async function writePass({
  kind, clubLocationId, venueName, night, label, guestName, guestPhone, guestEmail,
  patronUid, issuedByUid, issuedByRole, promoterId, sourceReservationId, passToken,
  ownerName, partySize, parentPassId, passId
}) {
  const id = passId || newPassId();
  const token = passToken || passQrToken(await passQrKey(), id);
  const now = Date.now();
  const row = {
    kind: normalizeKind(kind) || "guestEntry",
    status: "active",
    clubLocationId: text(clubLocationId, 120),
    venueName: text(venueName, 160),
    night: text(night, 40),
    label: text(label, 160),
    guestName: text(guestName, 120),
    guestPhone: text(guestPhone, 40),
    guestEmail: text(guestEmail, 160),
    patronUid: text(patronUid, 120),
    issuedByUid: text(issuedByUid, 120),
    issuedByRole: text(issuedByRole, 40),
    promoterId: text(promoterId, 120),
    sourceReservationId: text(sourceReservationId, 120),
    ownerName: text(ownerName, 120),
    partySize: Math.max(0, Math.min(40, Math.floor(Number(partySize) || 0))),
    parentPassId: text(parentPassId, 120),
    expiresAtMs: passExpiresAtMs(night),
    qrTokenHash: hashToken(token),
    qrStable: !passToken,
    createdAtMs: now,
    updatedAtMs: now,
    checkedInAtMs: 0,
    shareLog: [],
    beta: true
  };
  // s3.5.096 (ADR 0034): every pass holds a name, so Firestore TTL deletes it after the period in Master Admin.
  row.expireAt = admin.firestore.Timestamp.fromMillis(retention.passDeleteAtMs(row, await retention.readKeepDays(db), now));
  await db.collection("passes").doc(id).set(row);
  return {id, token, row};
}

/** Upsert a Passes row from a confirmed VIP reservation (idempotent by sourceReservationId). */
async function upsertPassFromVipReservation(reservationId, reservation = {}, passToken = "") {
  const sourceReservationId = text(reservationId, 120);
  if (!sourceReservationId) return null;
  const existing = await db.collection("passes")
    .where("sourceReservationId", "==", sourceReservationId)
    .limit(1)
    .get();
  const token = passToken || newQrToken();
  const now = Date.now();
  const ownerName = text(reservation.leadGuestName || reservation.ownerName || reservation.contactName, 120);
  if (!existing.empty) {
    const doc = existing.docs[0];
    const prev = doc.data() || {};
    // A revoked (void) or expired pass stays that way; a new QR never brings it back.
    const keep = ["void", "expired"].includes(text(prev.status, 40));
    const night = text(reservation.night, 40) || text(prev.night, 40);
    await doc.ref.set({
      qrTokenHash: hashToken(token),
      qrStable: false,
      status: keep ? text(prev.status, 40) : (text(reservation.status, 40) === "checkedIn" ? "checkedIn" : "active"),
      ownerName: ownerName || text(prev.ownerName, 120),
      partySize: Math.floor(Number(reservation.partySize) || 0) || Math.floor(Number(prev.partySize) || 0),
      expiresAtMs: passExpiresAtMs(night),
      expireAt: admin.firestore.Timestamp.fromMillis(retention.passDeleteAtMs(
        {...prev, night, expiresAtMs: passExpiresAtMs(night)}, await retention.readKeepDays(db), now)),
      updatedAtMs: now,
      venueName: text(reservation.venueName, 160) || text(doc.data()?.venueName, 160),
      night: text(reservation.night, 40) || text(doc.data()?.night, 40),
      label: text(reservation.sectionLabel || reservation.sectionId, 160) || text(doc.data()?.label, 160),
      patronUid: text(reservation.patronUid, 120) || text(doc.data()?.patronUid, 120)
    }, {merge: true});
    return {id: doc.id, token, row: {...(doc.data() || {}), ...(await doc.ref.get()).data()}};
  }
  return writePass({
    kind: "vipReservation",
    clubLocationId: reservation.clubLocationId,
    venueName: reservation.venueName,
    night: reservation.night,
    label: reservation.sectionLabel || reservation.sectionId || "VIP table",
    guestName: reservation.leadGuestName || reservation.contactEmail,
    guestEmail: reservation.contactEmail,
    patronUid: reservation.patronUid,
    issuedByUid: reservation.patronUid,
    issuedByRole: "system",
    sourceReservationId,
    passToken,
    ownerName,
    partySize: reservation.partySize
  });
}

/**
 * #230: when a VIP table is cancelled, refunded or marked no-show, its table pass and every guest
 * pass sent from it stop working. reason "cancelledRefunded" shows "Cancelled and Refunded" (Red);
 * anything else shows "Revoked" (Red). Passes already used at the door keep their record.
 */
async function voidPassesForReservation(reservationId, {reason = "revoked", byUid = "", note = ""} = {}) {
  const id = text(reservationId, 120);
  if (!id) return {tablePass: 0, guestPasses: 0};
  const voidReason = core.VOID_REASONS[reason] ? reason : "revoked";
  const now = Date.now();
  const patch = {
    status: "void",
    voidReason,
    revokedAtMs: now,
    revokedByUid: text(byUid, 120),
    revokeReason: text(note, 300),
    updatedAtMs: now
  };
  const found = await db.collection("passes").where("sourceReservationId", "==", id).limit(5).get();
  let tablePass = 0;
  let guestPasses = 0;
  for (const doc of found.docs) {
    if (text(doc.data()?.status, 40) === "active") {
      await doc.ref.set(patch, {merge: true});
      tablePass += 1;
    }
    const kids = await db.collection("passes").where("parentPassId", "==", doc.id).limit(GUEST_ROWS_MAX).get();
    for (const kid of kids.docs) {
      if (text(kid.data()?.status, 40) === "active") {
        await kid.ref.set(patch, {merge: true});
        guestPasses += 1;
      }
    }
  }
  return {tablePass, guestPasses};
}

/** The Passes row mirrored from a VIP reservation, or null. */
async function findPassForReservation(reservationId) {
  const id = text(reservationId, 120);
  if (!id) return null;
  const found = await db.collection("passes").where("sourceReservationId", "==", id).limit(1).get();
  return found.empty ? null : {id: found.docs[0].id, row: found.docs[0].data() || {}};
}

function ownerMaySend(auth, row) {
  return !!auth?.uid && text(row.patronUid, 120) === auth.uid && text(row.kind, 40) === "vipReservation" &&
    Math.floor(Number(row.partySize) || 0) > 1 && passLifecycle(row).state === "unused";
}

/** Public resolve for pass.html — token holders see venue/night/status (no PII dump). */
exports.resolvePassToken = onCall(CALL_OPTS, async request => {
  const token = text(request.data?.token, 200);
  if (!token) throw new HttpsError("invalid-argument", "token is required.");
  const found = await db.collection("passes").where("qrTokenHash", "==", hashToken(token)).limit(1).get();
  if (found.empty) throw new HttpsError("not-found", "Pass not recognized.");
  const doc = found.docs[0];
  const row = doc.data() || {};
  // s3.4.015: every state resolves so the pass page can show Unused / Used / Revoked / Expired.
  return {
    passId: doc.id,
    kind: text(row.kind, 40),
    status: text(row.status, 40),
    venueName: text(row.venueName, 160),
    night: text(row.night, 40),
    label: text(row.label, 160),
    guestName: text(row.guestName, 120),
    ownerName: text(row.ownerName, 120),
    partySize: Math.floor(Number(row.partySize) || 0),
    lifecycle: passLifecycle(row),
    // s3.5.071: only the signed-in table owner learns the reservation, to open "Send to friends".
    sendReservationId: ownerMaySend(request.auth, row) ? text(row.sourceReservationId, 120) : "",
    beta: true
  };
});

exports.listMyPasses = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const [mine, sent] = await Promise.all([
    db.collection("passes").where("patronUid", "==", uid).limit(GUEST_ROWS_MAX).get(),
    db.collection("passes").where("issuedByUid", "==", uid).limit(GUEST_ROWS_MAX).get()
  ]);
  const byId = new Map();
  const rulesBy = new Map();
  const key = await passQrKey();
  const logoBy = new Map();
  for (const d of mine.docs.concat(sent.docs)) {
    const row = d.data() || {};
    const club = text(row.clubLocationId, 120);
    if (!rulesBy.has(club)) rulesBy.set(club, await transferRules(club));
    if (!logoBy.has(club)) {
      const venue = club ? (await db.collection("clubLocations").doc(club).get()).data() : null;
      logoBy.set(club, require("./botdee-reservation-card-image").clubLogo(venue));
    }
    byId.set(d.id, {...publicPass(d.id, row), clubLogo: logoBy.get(club),transferable: transferOn(rulesBy.get(club), row.night), transferRequest: publicTransferRequest(row),
      claimCode: extra.claimCode(key, d.id, row.qrVersion), qrVersion: undefined});
  }
  const rows = Array.from(byId.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  return {passes: rows};
});

/** s3.5.071: the friends a table owner can pick in the send form. Names only. */
exports.listPassFriends = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const friends = await listFriends(uid);
  return {friends: friends.map(f => ({uid: f.uid, name: text(f.displayName || f.name, 120)})).filter(f => f.uid && f.name)};
});

exports.listClubPasses = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const clubLocationId = text(request.data?.clubLocationId, 120);
  if (!clubLocationId) throw new HttpsError("invalid-argument", "clubLocationId is required.");
  await requireClubIssuer(request.auth, clubLocationId, {promoterOk: true});
  const night = text(request.data?.night, 40);
  let query = db.collection("passes").where("clubLocationId", "==", clubLocationId);
  if (night) query = query.where("night", "==", night);
  const snap = await query.limit(120).get();
  const rows = snap.docs
    .map(d => publicPass(d.id, d.data() || {}))
    .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
  return {passes: rows};
});

exports.issuePass = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const clubLocationId = text(request.data?.clubLocationId, 120);
  if (!clubLocationId) throw new HttpsError("invalid-argument", "clubLocationId is required.");
  const issuer = await requireClubIssuer(request.auth, clubLocationId, {promoterOk: true});
  let kind = normalizeKind(request.data?.kind) || "guestEntry";
  if (issuer.role === "promoter") kind = "promoterClient";
  const clubSnap = await db.collection("clubLocations").doc(clubLocationId).get();
  const venueName = text(clubSnap.exists ? (clubSnap.data()?.brandName || clubSnap.data()?.name || clubLocationId) : clubLocationId, 160);
  const {id, token, row} = await writePass({
    kind,
    clubLocationId,
    venueName,
    night: request.data?.night,
    label: request.data?.label || (kind === "promoterClient" ? "Promoter guest" : "Guest entry"),
    guestName: request.data?.guestName,
    guestPhone: request.data?.guestPhone,
    guestEmail: request.data?.guestEmail,
    patronUid: request.data?.patronUid || "",
    issuedByUid: uid,
    issuedByRole: issuer.role,
    promoterId: issuer.role === "promoter" ? uid : text(request.data?.promoterId, 120),
    sourceReservationId: request.data?.sourceReservationId
  });
  const origin = pagesOrigin(request);
  return publicPass(id, row, {includePassToken: true, passToken: token, origin});
});

exports.revealPass = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const passId = text(request.data?.passId, 120);
  if (!passId) throw new HttpsError("invalid-argument", "passId is required.");
  const snap = await db.collection("passes").doc(passId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Pass not found.");
  const row = snap.data() || {};
  const isOwner = text(row.patronUid, 120) === uid;
  const isIssuer = text(row.issuedByUid, 120) === uid;
  const clubOk = await isClubManagerAuth(request.auth, text(row.clubLocationId, 120));
  if (!isOwner && !isIssuer && !clubOk && !isMasterAdminAuth(request.auth)) {
    throw new HttpsError("permission-denied", "Not allowed to reveal this pass.");
  }
  assertPassLive(row);
  // Showing a pass never changes its code, so a link already sent keeps working.
  const token = passQrToken(await passQrKey(), passId, row.qrVersion);
  if (row.qrTokenHash !== hashToken(token) || row.qrStable !== true) {
    await snap.ref.set({qrTokenHash: hashToken(token), qrStable: true, updatedAtMs: Date.now()}, {merge: true});
  }
  // Keep VIP reservation hash in sync when linked
  const resId = text(row.sourceReservationId, 120);
  if (resId) {
    await db.collection("vipReservations").doc(resId).set({
      qrTokenHash: hashToken(token),
      qrTokenIssuedAtMs: Date.now()
    }, {merge: true}).catch(() => {});
  }
  return publicPass(passId, row, {includePassToken: true, passToken: token, origin: pagesOrigin(request)});
});

exports.checkInPass = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  requireAuth(request.auth);
  const clubLocationId = text(request.data?.clubLocationId, 120);
  const token = text(request.data?.token, 200);
  const passId = text(request.data?.passId, 120);
  const id21Checked = request.data?.id21Checked === true || request.data?.id21Checked === 1;
  if (!clubLocationId) throw new HttpsError("invalid-argument", "clubLocationId is required.");
  await requireClubIssuer(request.auth, clubLocationId, {promoterOk: false});
  if (!id21Checked) throw new HttpsError("failed-precondition", "Confirm ID 21+ before check-in.");
  let snap = null;
  if (passId) {
    snap = await db.collection("passes").doc(passId).get();
  } else if (token) {
    const found = await db.collection("passes").where("qrTokenHash", "==", hashToken(token)).limit(1).get();
    if (!found.empty) snap = found.docs[0];
  }
  if (!snap || !snap.exists) throw new HttpsError("not-found", "Pass not found for this token.");
  const row = snap.data() || {};
  if (text(row.clubLocationId, 120) !== clubLocationId) {
    throw new HttpsError("permission-denied", "Pass belongs to a different venue.");
  }
  if (text(row.status, 40) === "checkedIn") {
    return publicPass(snap.id, row);
  }
  assertPassLive(row, {allowUsed: false});
  // #230: a guest pass is only as good as the table pass it came from.
  const parentId = text(row.parentPassId, 120);
  let tableReservationId = text(row.sourceReservationId, 120);
  if (parentId) {
    const parent = await db.collection("passes").doc(parentId).get();
    if (!parent.exists) throw new HttpsError("failed-precondition", "This pass was revoked.");
    assertPassLive(parent.data() || {});
    tableReservationId = tableReservationId || text(parent.data()?.sourceReservationId, 120);
  }
  // Backstop if the void on cancel did not land: a cancelled, refunded or no-show table admits no one.
  if (tableReservationId) {
    const res = await db.collection("vipReservations").doc(tableReservationId).get();
    const resRow = res.exists ? res.data() || {} : {};
    const resStatus = text(resRow.status, 40);
    if (["cancelled", "refunded", "noShow"].includes(resStatus)) {
      const refunded = resStatus === "refunded" || text(resRow.paymentStatus, 40) === "refunded";
      throw new HttpsError("failed-precondition", refunded ? "This table was cancelled and refunded." : "This pass was revoked.");
    }
  }
  const now = Date.now();
  await snap.ref.set({status: "checkedIn", checkedInAtMs: now, updatedAtMs: now, IsCheckedIn: 1}, {merge: true});
  // s3.5.096: keep proof of entry on the payment record. The door is never held up; the daily sweep retries.
  try {
    await retention.stampDoorCheckIn(db, snap.id, row, now);
    if (row.kind === "vipDoor") await snap.ref.set({checkInStamped: true}, {merge: true});
  } catch (error) {
    console.warn("door check-in stamp", error?.message || error);
  }
  const resId = text(row.sourceReservationId, 120);
  if (resId) {
    await db.collection("vipReservations").doc(resId).set({
      status: "checkedIn",
      IsCheckedIn: 1,
      checkedInAtMs: now,
      updatedAtMs: now
    }, {merge: true}).catch(() => {});
  }
  return publicPass(snap.id, {...row, status: "checkedIn", checkedInAtMs: now});
});

exports.sharePass = onCall(CALL_OPTS_MSG, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const passId = text(request.data?.passId, 120);
  const channel = normalizeChannel(request.data?.channel);
  if (!passId) throw new HttpsError("invalid-argument", "passId is required.");
  if (!channel) throw new HttpsError("invalid-argument", "channel must be inbox, email, sms, or whatsapp.");
  const snap = await db.collection("passes").doc(passId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Pass not found.");
  const row = snap.data() || {};
  const clubOk = await isClubManagerAuth(request.auth, text(row.clubLocationId, 120));
  const issuerOk = text(row.issuedByUid, 120) === uid;
  const ownerOk = text(row.patronUid, 120) === uid;
  if (!clubOk && !issuerOk && !ownerOk && !isMasterAdminAuth(request.auth)) {
    throw new HttpsError("permission-denied", "Not allowed to share this pass.");
  }
  assertPassLive(row, {allowUsed: false});
  // A re-send keeps the code. Sending to someone other than the named guest changes it, so the earlier copy stops.
  const otherContact = [["toPhone", row.guestPhone], ["toEmail", row.guestEmail]]
    .some(([field, known]) => text(request.data?.[field], 160) && text(request.data?.[field], 160) !== text(known, 160));
  const moved = otherContact && !!row.shareLog?.length;
  if (moved && row.kind === "vipGuest" && !transferOn(await transferRules(row.clubLocationId), row.night)) {
    throw new HttpsError("failed-precondition", TRANSFERS_OFF);
  }
  const qrVersion = (Number(row.qrVersion) || 0) + (moved ? 1 : 0);
  const token = passQrToken(await passQrKey(), passId, qrVersion);
  if (row.qrTokenHash !== hashToken(token) || row.qrStable !== true) {
    await snap.ref.set({qrTokenHash: hashToken(token), qrStable: true, qrVersion, updatedAtMs: Date.now()}, {merge: true});
  }
  const origin = pagesOrigin(request);
  const passUrl = passPublicUrl(token, origin);
  const venue = text(row.venueName || row.clubLocationId, 160) || "the venue";
  const night = text(row.night, 40);
  const owner = text(row.ownerName, 120);
  const table = text(row.label, 160);
  const body = `Your FLOQR door pass for ${venue}${night ? ` on ${night}` : ""}${table ? `, ${table}` : ""}${owner ? ` (table of ${owner})` : ""}. Show the QR at the door with ID 21+: ${passUrl}`;
  const toPhone = text(request.data?.toPhone || row.guestPhone, 40);
  const toEmail = text(request.data?.toEmail || row.guestEmail, 160);
  // s3.5.071: an Inbox pass only ever goes to the account the pass was made for.
  const toUid = text(row.patronUid, 120);
  const delivery = {channel, ok: false, detail: ""};

  if (channel === "inbox") {
    if (!toUid) throw new HttpsError("invalid-argument", "Inbox share needs a recipient FLOQR user.");
    await db.collection("inboxNotifications").add({
      recipientUid: toUid,
      type: "door-pass",
      title: `Door pass · ${venue}`,
      body: `Open your pass for ${venue}${night ? ` on ${night}` : ""}.`,
      link: passUrl,
      linkLabel: "Open door pass",
      createdAtMs: Date.now(),
      read: false,
      from: "passes",
      expireAt: admin.firestore.Timestamp.fromMillis(guestPassDeleteAtMs(row, Date.now()))
    });
    delivery.ok = true;
    delivery.detail = "inbox";
  } else if (channel === "email") {
    if (!toEmail) throw new HttpsError("invalid-argument", "Email address required.");
    // s3.5.071: send for real. The body holds the pass link, so the mail log keeps no copy of it.
    try {
      await sendSystemMail({
        apiKey: String(SENDGRID_API_KEY.value() || "").trim(),
        kind: "door-pass", source: "passes-functions", trigger: "patron",
        to: toEmail, from: PASS_FROM_EMAIL, fromName: "FLOQR",
        subject: `[FLOQR] Door pass · ${venue}`, textBody: body, redactBody: true
      });
      delivery.ok = true;
      delivery.detail = "sent";
    } catch (error) {
      console.warn("sharePass email", error?.message || error);
      delivery.detail = "email-failed";
    }
  } else if (channel === "sms" || channel === "whatsapp") {
    if (!toPhone) throw new HttpsError("invalid-argument", "Phone number required.");
    const accountSid = TWILIO_ACCOUNT_SID.value();
    const authToken = TWILIO_AUTH_TOKEN.value();
    const fromNumber = TWILIO_FROM_NUMBER.value();
    const waFrom = TWILIO_WHATSAPP_FROM.value();
    const useWa = channel === "whatsapp";
    const from = useWa
      ? (String(waFrom || fromNumber || "").startsWith("whatsapp:") ? (waFrom || fromNumber) : `whatsapp:${waFrom || fromNumber}`)
      : fromNumber;
    const to = useWa
      ? (String(toPhone).startsWith("whatsapp:") ? toPhone : `whatsapp:${toPhone}`)
      : toPhone;
    const result = await sendTwilioMessagesApi({
      accountSid,
      authToken,
      to,
      from,
      body,
      channel: useWa ? "whatsapp" : "sms",
      purpose: "door-pass",
      source: "passes-functions",
      clubLocationId: text(row.clubLocationId, 120)
    });
    // s3.5.071: a dry run sends nothing, so it is not "sent".
    delivery.ok = !!result?.ok && !result?.dryRun;
    delivery.detail = result?.status || "";
  }

  const shareEntry = {channel, atMs: Date.now(), byUid: uid, ok: delivery.ok, detail: delivery.detail};
  await snap.ref.set({
    shareLog: admin.firestore.FieldValue.arrayUnion(shareEntry),
    updatedAtMs: Date.now()
  }, {merge: true});

  return {
    ...publicPass(passId, row, {includePassToken: true, passToken: token, origin}),
    delivery
  };
});

/** s3.4.015: Club Admin, the issuer, or the table owner revokes a pass. Revoking a table pass revokes the guest passes made from it. */
exports.revokePass = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const passId = text(request.data?.passId, 120);
  if (!passId) throw new HttpsError("invalid-argument", "passId is required.");
  const snap = await db.collection("passes").doc(passId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Pass not found.");
  const row = snap.data() || {};
  const clubOk = await isClubManagerAuth(request.auth, text(row.clubLocationId, 120));
  const issuerOk = text(row.issuedByUid, 120) === uid && text(row.issuedByRole, 40) !== "system";
  let ownerOk = false;
  const parentId = text(row.parentPassId, 120);
  if (parentId) {
    const parent = await db.collection("passes").doc(parentId).get();
    ownerOk = parent.exists && text(parent.data()?.patronUid, 120) === uid;
  }
  if (!clubOk && !issuerOk && !ownerOk && !isMasterAdminAuth(request.auth)) {
    throw new HttpsError("permission-denied", "Not allowed to revoke this pass.");
  }
  const life = passLifecycle(row);
  if (life.state === "revoked") return publicPass(passId, row);
  if (life.state === "used") throw new HttpsError("failed-precondition", "This pass was already used at the door.");
  const now = Date.now();
  const patch = {status: "void", voidReason: "revoked", revokedAtMs: now, revokedByUid: uid, revokeReason: text(request.data?.reason, 300), updatedAtMs: now};
  // s3.5.080 (ADR 0034): revoked by the table owner while transfers are off, so the seat stays used up.
  if (ownerOk && !clubOk && !transferOn(await transferRules(row.clubLocationId), row.night)) patch.seatLocked = true;
  await snap.ref.set(patch, {merge: true});
  let children = 0;
  const kids = await db.collection("passes").where("parentPassId", "==", passId).limit(GUEST_ROWS_MAX).get();
  for (const kid of kids.docs) {
    if (text(kid.data()?.status, 40) === "active") {
      await kid.ref.set({...patch, revokeReason: "Table pass revoked"}, {merge: true});
      children += 1;
    }
  }
  return {...publicPass(passId, {...row, ...patch}), revokedGuestPasses: children};
});

/** s3.4.015: the table owner sends guest passes from their VIP table pass (one per party seat after their own). */
exports.distributePass = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const parentPassId = text(request.data?.passId, 120);
  const reservationId = text(request.data?.reservationId, 120);
  let parent = null;
  if (parentPassId) {
    const snap = await db.collection("passes").doc(parentPassId).get();
    if (snap.exists) parent = {id: snap.id, row: snap.data() || {}};
  } else if (reservationId) {
    parent = await findPassForReservation(reservationId);
  }
  if (!parent) throw new HttpsError("not-found", "Open your table pass first, then send guest passes.");
  const row = parent.row;
  if (text(row.patronUid, 120) !== uid) throw new HttpsError("permission-denied", "Only the table owner can send guest passes.");
  if (text(row.kind, 40) !== "vipReservation") throw new HttpsError("failed-precondition", "Guest passes come from a VIP table pass.");
  assertPassLive(row);
  // s3.5.071: a FloqR friend is checked here, and their name comes from their profile, not the browser.
  const friendUid = text(request.data?.friendUid, 120);
  const party = Math.floor(Number(row.partySize) || 0);
  const sent = await db.collection("passes").where("parentPassId", "==", parent.id).limit(GUEST_ROWS_MAX).get();
  // s3.5.080 (ADR 0034): reassigning swaps one unused guest pass for a new one; the old one stops only once the new one exists.
  const replacePassId = text(request.data?.replacePassId, 120);
  const replaced = replacePassId ? sent.docs.find(d => d.id === replacePassId) : null;
  if (replacePassId && (!replaced || passLifecycle(replaced.data() || {}).state !== "unused")) {
    throw new HttpsError("failed-precondition", "Only an unused guest pass from this table can be reassigned.");
  }
  const transfers = transferOn(await transferRules(row.clubLocationId), row.night);
  if (replaced && !transfers) throw new HttpsError("failed-precondition", TRANSFERS_OFF);
  let friend = null;
  if (friendUid) {
    // A guest's approved hand-on names the guest's friend, who was checked when the guest asked.
    const asked = replaced ? replaced.data()?.transferRequest : row.transferRequest;
    friend = asked?.friendUid === friendUid ? {uid: friendUid, name: asked.guestName}
      : (await listFriends(uid)).find(f => f.uid === friendUid) || await publicPatron(friendUid);
    if (!friend) throw new HttpsError("permission-denied", "You can only send to FloqR friends or public profiles.");
  }
  const guestName = text(friend ? (friend.displayName || friend.name) : request.data?.guestName, 120);
  if (!guestName) throw new HttpsError("invalid-argument", "Guest name is required.");
  // With transfers off, a ticket the owner revoked stays used up, so revoke and re-send cannot move it.
  const live = sent.docs.filter(d => d.id !== replacePassId &&
    (text(d.data()?.status, 40) !== "void" || d.data()?.seatLocked === true)).length;
  if (party > 0 && live >= party - 1) {
    throw new HttpsError("failed-precondition", `Your party is ${party}; you have already sent ${live} guest pass${live === 1 ? "" : "es"}. Revoke one to send another.`);
  }
  const {id, token, row: child} = await writePass({
    kind: "vipGuest",
    clubLocationId: row.clubLocationId,
    venueName: row.venueName,
    night: row.night,
    label: row.label,
    guestName,
    guestPhone: request.data?.guestPhone,
    guestEmail: request.data?.guestEmail,
    patronUid: friendUid,
    issuedByUid: uid,
    issuedByRole: "tableOwner",
    ownerName: row.ownerName,
    partySize: party,
    parentPassId: parent.id
  });
  if (replaced) {
    const now = Date.now();
    await replaced.ref.set({status: "void", voidReason: "revoked", revokedAtMs: now, revokedByUid: uid, revokeReason: "Reassigned", transferRequest: admin.firestore.FieldValue.delete(), updatedAtMs: now}, {merge: true});
  }
  if (friendUid && row.transferRequest?.friendUid === friendUid) {
    await db.collection("passes").doc(parent.id).set({transferRequest: admin.firestore.FieldValue.delete(), updatedAtMs: Date.now()}, {merge: true});
  }
  return publicPass(id, child, {includePassToken: true, passToken: token, origin: pagesOrigin(request)});
});

async function publicPatron(uid) {
  const snap = await db.collection("users").doc(uid).get();
  const data = (snap.exists && snap.data()) || {};
  return snap.exists && require("./people-directory-core").isPublic(data) ? {uid, name: extra.nameOf(data) || "Member"} : null;
}

/** Scanning the code on a pass card: the signed-in patron asks for it, and its holder or table owner decides. */
async function claimPass(request, uid, {send}) {
  const parsed = extra.parseClaimCode(request.data?.code);
  const snap = parsed ? await db.collection("passes").doc(parsed.passId).get() : null;
  const row = snap?.exists ? snap.data() || {} : null;
  if (!row || !extra.claimMatches(await passQrKey(), parsed.passId, row.qrVersion, parsed.sig)) {
    throw new HttpsError("not-found", "Pass not recognized.");
  }
  const approver = extra.approverOf(row);
  const mine = row.patronUid === uid || approver === uid;
  const info = {
    passId: parsed.passId, kind: text(row.kind, 40), venueName: text(row.venueName, 160), night: text(row.night, 40),
    label: text(row.label, 160), lifecycle: passLifecycle(row), mine,
    asked: row.transferRequest?.friendUid === uid,
    open: !!approver && !mine && passLifecycle(row).state === "unused" &&
      transferOn(await transferRules(row.clubLocationId), row.night)
  };
  if (!send || info.asked) return info;
  if (!info.open) throw new HttpsError("failed-precondition", "This pass cannot be transferred.");
  if (row.transferRequest) throw new HttpsError("failed-precondition", "Someone is already waiting for an answer on this pass.");
  const me = (await db.collection("users").doc(uid).get()).data() || {};
  const guestName = extra.nameOf(me) || text(request.auth.token?.name, 120) || "A FloqR member";
  const now = Date.now();
  await snap.ref.set({transferRequest: {guestName, channel: "claim", friendUid: uid, to: "", askedAtMs: now}, updatedAtMs: now}, {merge: true});
  await transferNotice(request, parsed.passId, row, approver, `${guestName} scanned your pass and asks to have it.`, now);
  return {...info, asked: true};
}

/** One notice per pass: asking again replaces it. */
async function transferNotice(request, passId, row, recipientUid, body, now) {
  await db.collection("inboxNotifications").doc(`pass-transfer-${passId}`).set({
    recipientUid,
    type: "door-pass",
    title: `Ticket transfer request · ${text(row.venueName, 160) || "your table"}`,
    body: `${body} Approve or decline it in Passes Vault.`,
    link: `${pagesOrigin(request)}/patron-portal.html?tab=passes`,
    linkLabel: "Open Passes Vault",
    createdAtMs: now,
    read: false,
    from: "passes",
    expireAt: admin.firestore.Timestamp.fromMillis(guestPassDeleteAtMs(row, now))
  });
}

/** A guest list sign-up becomes one Guest Pass per person listed. Asking again returns the same passes. */
async function guestListPasses(request, uid) {
  const requestId = text(request.data?.requestId, 120);
  const snap = requestId ? await db.collection("guestListRequests").doc(requestId).get() : null;
  const row = snap?.exists ? snap.data() || {} : null;
  if (!row || row.submittedByUid !== uid) throw new HttpsError("not-found", "Guest list sign-up not found.");
  if (["rejected", "declined", "cancelled"].includes(text(row.status, 40))) {
    throw new HttpsError("failed-precondition", "This guest list sign-up was not accepted.");
  }
  const clubLocationId = text(row.clubLocationId, 120);
  const night = extra.guestListNight(row);
  // One set per patron, venue and night, however often the form is sent.
  const source = `gl:${uid}:${clubLocationId}:${night}`.slice(0, 120);
  const had = await db.collection("passes").where("sourceReservationId", "==", source).limit(GUEST_ROWS_MAX).get();
  const names = extra.guestListNames(row);
  const known = new Set(had.docs.map(d => text(d.data()?.guestName, 120).toLowerCase()));
  let issued = 0;
  for (const [i, name] of names.entries()) {
    if (known.has(name.toLowerCase()) || had.size + issued >= names.length) continue;
    await writePass({
      kind: "guestEntry", clubLocationId, venueName: row.locationName, night,
      label: text(row.campaignName || row.eventOrDay, 160), guestName: name,
      guestPhone: i ? "" : row.guestPhone, guestEmail: i ? "" : row.guestEmail,
      patronUid: uid, issuedByUid: uid, issuedByRole: "guestList", promoterId: row.promoterId,
      sourceReservationId: source
    });
    issued += 1;
  }
  return {issued, total: had.size + issued, night};
}

/** s3.5.090: the passes a paid VIP Door Pass order buys. Ids come from the order, so a repeat call adds nothing. */
async function issueDoorPasses(orderId, order = {}) {
  const door = order.door || {};
  const uid = text(order.ownerUid, 120);
  if (!uid || !door.night) return [];
  const me = (await db.collection("users").doc(uid).get()).data() || {};
  const ids = [];
  for (let i = 0; i < door.quantity; i += 1) {
    const passId = `pass_${crypto.createHash("sha256").update(`door:${orderId}:${i}`).digest("hex").slice(0, 20)}`;
    ids.push(passId);
    if ((await db.collection("passes").doc(passId).get()).exists) continue;
    await writePass({
      passId, kind: "vipDoor", clubLocationId: door.clubLocationId, venueName: order.venueName, night: door.night,
      label: "", guestName: extra.nameOf(me), patronUid: uid, issuedByUid: uid,
      issuedByRole: "doorPassSale", sourceReservationId: `order:${orderId}`
    });
  }
  return ids;
}

function publicTransferRequest(row) {
  const asked = row.transferRequest;
  if (!asked) return null;
  return {
    guestName: text(asked.guestName, 120), channel: text(asked.channel, 20), friendUid: text(asked.friendUid, 120),
    to: text(asked.to, 160), askedAtMs: Number(asked.askedAtMs) || 0
  };
}

/* s3.5.080 (ADR 0034): a guest asks to hand their ticket on; the table owner approves (distributePass) or declines.
   Venue managers read and set whether tickets can be transferred. */
exports.passTransfer = onCall(CALL_OPTS, async request => {
  await assertFeatureAccess(request.auth, "passes", request);
  const uid = requireAuth(request.auth);
  const action = text(request.data?.action, 20);

  if (action === "claimInfo" || action === "claim") return claimPass(request, uid, {send: action === "claim"});
  if (action === "guestPasses") return guestListPasses(request, uid);
  if (action === "search") return {patrons: await extra.findPatrons(db, request.data?.q, uid)};
  if (action === "groups") return {groups: await extra.listGroups(db, uid)};
  if (action === "saveGroup") return {groups: await extra.saveGroup(db, admin, uid, request.data?.name, request.data?.people)};
  if (action === "doorPass") return extra.doorPrice(db, request.data?.clubLocationId);

  if (action === "settings" || action === "setSettings") {
    const clubLocationId = text(request.data?.clubLocationId, 120);
    if (!clubLocationId) throw new HttpsError("invalid-argument", "clubLocationId is required.");
    await requireClubIssuer(request.auth, clubLocationId, {promoterOk: false});
    const night = text(request.data?.night, 40);
    const rules = await transferRules(clubLocationId);
    if (action === "setSettings") {
      if (typeof request.data?.off === "boolean") rules.off = request.data.off;
      if (night && typeof request.data?.nightOff === "boolean") {
        const rest = rules.offNights.filter(n => n !== night);
        rules.offNights = (request.data.nightOff ? rest.concat(night) : rest).sort().slice(-200);
      }
      const patch = {...rules, updatedAtMs: Date.now()};
      if (request.data?.doorPriceCents !== undefined) {
        const cents = Math.round(Number(request.data.doorPriceCents) || 0);
        if (cents && (cents < 50 || cents > extra.DOOR_MAX_CENTS)) {
          throw new HttpsError("invalid-argument", "The door pass price must be 0 (not sold) or between 0.50 and 1000.");
        }
        patch.doorPriceCents = cents;
      }
      await db.collection("passTransferSettings").doc(clubLocationId).set(patch, {merge: true});
    }
    const door = await extra.doorPrice(db, clubLocationId);
    return {off: rules.off, nightOff: rules.offNights.includes(night), doorPriceCents: door.priceCents, currency: door.currency};
  }

  const passId = text(request.data?.passId, 120);
  if (!passId) throw new HttpsError("invalid-argument", "passId is required.");
  const snap = await db.collection("passes").doc(passId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Pass not found.");
  const row = snap.data() || {};
  const holder = text(row.patronUid, 120) === uid;
  const owner = text(row.issuedByUid, 120) === uid;
  const approver = extra.approverOf(row) === uid;
  const claimant = row.transferRequest?.friendUid === uid;

  if (action === "cancel" || action === "decline") {
    if (action === "cancel" ? !(holder || claimant) : !approver) throw new HttpsError("permission-denied", "Not allowed to change this request.");
    await snap.ref.set({transferRequest: admin.firestore.FieldValue.delete(), updatedAtMs: Date.now()}, {merge: true});
    return {ok: true};
  }
  if (action === "give") {
    // s3.5.090: the holder sends their own door or guest pass. Table seats go through distributePass.
    if (!holder || ["vipReservation", "vipGuest"].includes(row.kind)) throw new HttpsError("permission-denied", "Not allowed to transfer this pass.");
    assertPassLive(row, {allowUsed: false});
    if (!transferOn(await transferRules(row.clubLocationId), row.night)) throw new HttpsError("failed-precondition", TRANSFERS_OFF);
    const toUid = text(request.data?.friendUid, 120);
    const friend = toUid ? (await listFriends(uid)).find(f => f.uid === toUid) || await publicPatron(toUid) : null;
    if (toUid && !friend) throw new HttpsError("permission-denied", "You can only send to FloqR friends or public profiles.");
    const guestName = text(friend ? (friend.displayName || friend.name) : request.data?.guestName, 120);
    if (!guestName) throw new HttpsError("invalid-argument", "Guest name is required.");
    const qrVersion = (Number(row.qrVersion) || 0) + 1;
    const now = Date.now();
    await snap.ref.set({
      patronUid: toUid || uid, guestName, guestPhone: text(request.data?.guestPhone, 40), guestEmail: text(request.data?.guestEmail, 160), shareLog: [],
      qrVersion, qrStable: true, qrTokenHash: hashToken(passQrToken(await passQrKey(), passId, qrVersion)),
      transferRequest: admin.firestore.FieldValue.delete(), updatedAtMs: now
    }, {merge: true});
    if (toUid) {
      await db.collection("inboxNotifications").doc(`pass-given-${passId}`).set({
        recipientUid: toUid, type: "door-pass", title: `Pass for ${text(row.venueName, 160) || "your night"}`,
        body: "A pass was sent to you. It is in your Passes Vault.",
        link: `${pagesOrigin(request)}/patron-portal.html?tab=passes`, linkLabel: "Open Passes Vault",
        createdAtMs: now, read: false, from: "passes",
        expireAt: admin.firestore.Timestamp.fromMillis(guestPassDeleteAtMs(row, now))
      });
    }
    return {ok: true};
  }
  if (action === "approve") {
    // Door and guest passes move whole. Table seats are approved with distributePass, which issues a new pass.
    const asked = row.transferRequest;
    if (!approver || !asked?.friendUid || ["vipReservation", "vipGuest"].includes(row.kind)) {
      throw new HttpsError("permission-denied", "Not allowed to approve this request.");
    }
    assertPassLive(row, {allowUsed: false});
    if (!transferOn(await transferRules(row.clubLocationId), row.night)) throw new HttpsError("failed-precondition", TRANSFERS_OFF);
    const qrVersion = (Number(row.qrVersion) || 0) + 1;
    await snap.ref.set({
      patronUid: asked.friendUid, guestName: text(asked.guestName, 120), guestPhone: "", guestEmail: "", shareLog: [],
      qrVersion, qrStable: true, qrTokenHash: hashToken(passQrToken(await passQrKey(), passId, qrVersion)),
      transferRequest: admin.firestore.FieldValue.delete(), updatedAtMs: Date.now()
    }, {merge: true});
    return {ok: true};
  }
  if (action !== "request") throw new HttpsError("invalid-argument", "Unknown action.");
  if (row.kind !== "vipGuest") throw new HttpsError("permission-denied", "Not allowed to transfer this pass.");
  if (!holder) throw new HttpsError("permission-denied", "Only the ticket holder can ask to hand it on.");
  assertPassLive(row, {allowUsed: false});
  if (!transferOn(await transferRules(row.clubLocationId), row.night)) throw new HttpsError("failed-precondition", TRANSFERS_OFF);
  const channel = text(request.data?.channel, 20);
  if (!["friend", "sms", "whatsapp", "email"].includes(channel)) throw new HttpsError("invalid-argument", "Choose how to reach them.");
  let friendUid = "";
  let guestName = text(request.data?.guestName, 120);
  let to = text(request.data?.to, 160);
  if (channel === "friend") {
    const toUid = text(request.data?.friendUid, 120);
    const friend = (await listFriends(uid)).find(f => f.uid === toUid) || (toUid ? await publicPatron(toUid) : null);
    if (!friend) throw new HttpsError("permission-denied", "You can only send to your FloqR friends.");
    friendUid = friend.uid;
    guestName = text(friend.displayName || friend.name, 120);
    to = "";
  } else if (!to) {
    throw new HttpsError("invalid-argument", "Add a phone number or email.");
  }
  if (!guestName) throw new HttpsError("invalid-argument", "Guest name is required.");
  const now = Date.now();
  await snap.ref.set({transferRequest: {guestName, channel, friendUid, to, askedAtMs: now}, updatedAtMs: now}, {merge: true});
  await transferNotice(request, passId, row, text(row.issuedByUid, 120),
    `${text(row.guestName, 120) || "A guest"} asks to give their ticket to ${guestName}.`, now);
  return {ok: true};
});

/** Internal helper for VIP fulfillment / getVipReservationPass. */
exports.__passesHelpers = {
  upsertPassFromVipReservation,
  findPassForReservation,
  voidPassesForReservation,
  assertPassLive,
  writePass,
  issueDoorPasses,
  publicPass,
  hashToken,
  newQrToken,
  passPublicUrl
};
