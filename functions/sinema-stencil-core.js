/* Si-nema stencil library: place stencils, cast profiles, and shot records.
   Pure functions, no Firestore. See docs/SINEMA-STENCILS.md.

   Place stencil: a measured FloqMedia place pinned through a Si-nema grant, with
   named camera presets. FloqR stores tags and FloqMedia camera ids only. Poses,
   photos and geometry stay on FloqMedia (same rule as spatial-grant-core).

   Cast profile: one patron's own likeness. Reference photos are clothed
   (fitted clothing). Nude or underwear capture is refused. A profile needs a
   consent record and 18+ age assurance. It can only be used in a render once
   age is verified and consent is active.

   Shot record: which stencil, camera, cast and action a shot uses. It carries
   a scene_end flag (ad breaks sit only there), product-placement slots with the
   open → offered → sold → rendered → approved status, and an attempts[] cost
   meter. Fields follow "Si-nema: Ad Models, Unit Costs & Patron Pricing". */
"use strict";

const crypto = require("crypto");
const { grantIsUsable, pinFromGrant, text } = require("./spatial-grant-core");

const TAG_PART = "[a-z][a-z0-9_]{1,39}";
const STENCIL_TAG = new RegExp(`^${TAG_PART}$`);
const CAMERA_TAG = new RegExp(`^(${TAG_PART})\\.(cam_[a-z0-9_]{1,36})$`);
const CAST_TAG = new RegExp(`^(${TAG_PART})\\.profile$`);
const ID = /^[A-Za-z0-9_-]{1,80}$/;

const MAX_CAMERAS = 24;
const MAX_PHOTOS = 12;
const MAX_CAST_PER_SHOT = 6;
const MAX_SLOTS_PER_SHOT = 8;
const CONSENT_VERSION = "sinema-cast-2026-12";

const PROVENANCE = Object.freeze(["measured", "user-confirmed", "calibrated", "inferred", "estimated", "unknown"]);
const MEASURED = Object.freeze(["measured", "user-confirmed", "calibrated"]);
const PHOTO_KINDS = Object.freeze([
  "face_front", "face_left", "face_right", "face_up", "face_down",
  "body_front", "body_back", "body_left", "body_right"
]);
const ALLOWED_ATTIRE = Object.freeze(["fitted_clothing"]);
const CONSENT_SCOPES = Object.freeze([
  "likeness_in_own_films",
  "likeness_in_shared_films",
  "ads_in_own_films",
  "product_placement_in_own_films"
]);
const AGE_METHODS = Object.freeze(["self_attested", "id_verified"]);
const MEASUREMENTS_CM = Object.freeze({
  heightCm: [90, 250],
  shoulderCm: [25, 80],
  chestCm: [50, 200],
  waistCm: [40, 200],
  hipsCm: [50, 200],
  inseamCm: [40, 120],
  armCm: [30, 100]
});
const ACTIONS = Object.freeze([
  "idle", "wake_up", "get_out_of_bed", "walk", "run", "sit", "stand_up",
  "open_door", "close_door", "lie_down", "look_at", "talk", "drive", "workout"
]);
const SLOT_STATUSES = Object.freeze(["open", "offered", "sold", "rendered", "approved", "rejected"]);
const BREAK_CHANNELS = Object.freeze(["sitube", "youtube"]);
const SLOT_KINDS = Object.freeze(["billboard", "storefront", "prop", "vehicle_wrap", "screen", "wardrobe"]);
const MODEL_ROUTES = Object.freeze(["auto", "set_locked", "face_closeup"]);

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function fail(reason) {
  return { ok: false, reason };
}

/* ---------- Place stencils ---------- */

function normalizeCameraPresets(stencilTag, list) {
  if (!Array.isArray(list)) return fail("cameras_required");
  if (list.length === 0) return fail("cameras_required");
  if (list.length > MAX_CAMERAS) return fail("too_many_cameras");
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const tag = text(raw?.tag, 80);
    const match = CAMERA_TAG.exec(tag);
    if (!match || match[1] !== stencilTag) return fail("camera_tag_invalid");
    if (seen.has(tag)) return fail("camera_tag_duplicate");
    const cameraId = text(raw?.cameraId, 80);
    if (!ID.test(cameraId)) return fail("camera_id_invalid");
    seen.add(tag);
    out.push({ tag, cameraId, name: text(raw?.name, 80) || match[2] });
  }
  return { ok: true, cameras: out };
}

/**
 * Build a place stencil from a Si-nema grant. The owner must own the grant.
 * input: { tag, name, cameras:[{tag, cameraId, name}], scaleProvenance, scaleConfidence, stencilId? }
 */
function buildPlaceStencil(grant, input = {}, { ownerFloqrSubject, nowMs } = {}) {
  const owner = text(ownerFloqrSubject, 128);
  if (!owner) return fail("owner_required");
  if (!grant) return fail("grant_missing");
  if (grant.ownerFloqrSubject !== owner) return fail("not_owner");
  const usable = grantIsUsable(grant, { nowMs, needPermission: "use_in_sinema" });
  if (!usable.ok) return usable;
  if (grant.destinationType !== "sinema") return fail("destination_not_sinema");
  const pin = pinFromGrant(grant);
  if (!pin.pinRevisionId) return fail("pin_revision_required");

  const tag = text(input.tag, 40);
  if (!STENCIL_TAG.test(tag)) return fail("stencil_tag_invalid");
  const cams = normalizeCameraPresets(tag, input.cameras);
  if (!cams.ok) return cams;
  const scaleProvenance = PROVENANCE.includes(input.scaleProvenance) ? input.scaleProvenance : "unknown";
  const confidence = num(input.scaleConfidence);
  const stencilId = ID.test(text(input.stencilId, 80)) ? text(input.stencilId, 80) : newId("stn");
  const now = Number(nowMs) || Date.now();
  return {
    ok: true,
    stencil: {
      kind: "sinema-place-stencil",
      stencilId,
      tag,
      name: text(input.name, 80) || tag,
      ownerFloqrSubject: owner,
      grantId: grant.grantId,
      projectId: pin.projectId,
      pinRevisionId: pin.pinRevisionId,
      geometrySource: "floqmedia",
      geometryCopied: false,
      cameras: cams.cameras,
      scale: {
        provenance: scaleProvenance,
        confidence: confidence == null ? 0 : Math.max(0, Math.min(1, confidence)),
        measured: MEASURED.includes(scaleProvenance)
      },
      status: "active",
      updatedAtMs: now
    }
  };
}

/* ---------- Cast profiles ---------- */

function normalizeMeasurements(raw = {}) {
  const out = {};
  for (const [key, [lo, hi]] of Object.entries(MEASUREMENTS_CM)) {
    if (raw[key] == null || raw[key] === "") continue;
    const n = num(raw[key]);
    if (n == null || n < lo || n > hi) return fail(`measurement_out_of_range:${key}`);
    out[key] = Math.round(n * 10) / 10;
  }
  if (out.heightCm == null) return fail("height_required");
  return { ok: true, measurements: out };
}

function normalizePhotos(owner, castId, list) {
  if (!Array.isArray(list)) return { ok: true, photos: [] };
  if (list.length > MAX_PHOTOS) return fail("too_many_photos");
  const prefix = `sinema/cast/${owner}/${castId}/`;
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const attire = text(raw?.attire, 40);
    if (!ALLOWED_ATTIRE.includes(attire)) return fail("attire_not_allowed");
    const kind = text(raw?.kind, 30);
    if (!PHOTO_KINDS.includes(kind)) return fail("photo_kind_invalid");
    const photoId = text(raw?.photoId, 80);
    if (!ID.test(photoId) || seen.has(photoId)) return fail("photo_id_invalid");
    const storagePath = `${prefix}${photoId}`;
    if (raw?.storagePath != null && text(raw.storagePath, 300) !== storagePath) return fail("photo_path_invalid");
    seen.add(photoId);
    out.push({ photoId, kind, attire, storagePath });
  }
  return { ok: true, photos: out };
}

function normalizeConsent(raw = {}, nowMs) {
  if (raw.accepted !== true) return fail("consent_required");
  if (text(raw.version, 40) !== CONSENT_VERSION) return fail("consent_version_mismatch");
  const scopes = [...new Set((Array.isArray(raw.scopes) ? raw.scopes : []).map((s) => text(s, 60)))]
    .filter((s) => CONSENT_SCOPES.includes(s));
  if (!scopes.includes("likeness_in_own_films")) return fail("consent_scope_required");
  return {
    ok: true,
    consent: {
      consentId: newId("cns"),
      version: CONSENT_VERSION,
      scopes,
      acceptedAtMs: Number(nowMs) || Date.now(),
      status: "active",
      withdrawnAtMs: 0
    }
  };
}

/** Active consent is kept (same id) when the request repeats the same version and scopes. */
function sameConsent(current, raw) {
  if (!current || current.status !== "active") return false;
  if (raw == null) return true;
  if (raw.accepted !== true || text(raw.version, 40) !== current.version) return false;
  const scopes = new Set((Array.isArray(raw.scopes) ? raw.scopes : []).map((s) => text(s, 60)).filter((s) => CONSENT_SCOPES.includes(s)));
  return scopes.size === current.scopes.length && current.scopes.every((s) => scopes.has(s));
}

function normalizeAge(raw = {}, previous = null, nowMs) {
  if (raw.over18 !== true) return fail("adult_required");
  // Only a server-side verifier may set id_verified. A client value is downgraded.
  const kept = previous && previous.method === "id_verified" ? previous : null;
  if (kept) return { ok: true, age: kept };
  return { ok: true, age: { over18: true, method: "self_attested", attestedAtMs: Number(nowMs) || Date.now(), verifiedAtMs: 0, verifier: "" } };
}

/**
 * Build or update a cast profile. The person depicted is the owner: FloqR does
 * not let one patron create a likeness profile for someone else.
 * input: { tag, displayName, measurements, photos, consent:{accepted,version,scopes}, age:{over18}, castId? }
 */
function buildCastProfile(input = {}, { ownerFloqrSubject, previous = null, nowMs } = {}) {
  const owner = text(ownerFloqrSubject, 128);
  if (!owner) return fail("owner_required");
  if (previous && previous.ownerFloqrSubject !== owner) return fail("not_owner");
  if (input.subjectFloqrUid != null && text(input.subjectFloqrUid, 128) !== owner) return fail("self_only");
  if (/nude|naked|underwear|lingerie|topless/i.test(JSON.stringify(input))) return fail("attire_not_allowed");
  const tag = text(input.tag, 60);
  if (!CAST_TAG.test(tag)) return fail("cast_tag_invalid");
  // Ids are minted here or taken from the owner's existing record, never from the client.
  const castId = previous?.castId || newId("cst");
  const measured = normalizeMeasurements(input.measurements || {});
  if (!measured.ok) return measured;
  const photos = normalizePhotos(owner, castId, input.photos);
  if (!photos.ok) return photos;
  const consent = sameConsent(previous?.consent, input.consent)
    ? { ok: true, consent: previous.consent }
    : normalizeConsent(input.consent || {}, nowMs);
  if (!consent.ok) return consent;
  const consentHistory = [...(previous?.consentHistory || [])];
  if (previous?.consent?.consentId && previous.consent.consentId !== consent.consent.consentId) {
    consentHistory.push({ ...previous.consent, supersededAtMs: Number(nowMs) || Date.now() });
  }
  const age = normalizeAge(input.age || {}, previous?.age || null, nowMs);
  if (!age.ok) return age;
  const now = Number(nowMs) || Date.now();
  return {
    ok: true,
    profile: {
      kind: "sinema-cast-profile",
      castId,
      tag,
      displayName: text(input.displayName, 80),
      ownerFloqrSubject: owner,
      measurements: measured.measurements,
      photos: photos.photos,
      consent: consent.consent,
      consentHistory,
      age: age.age,
      dataClass: "sensitive-likeness",
      dlpLabels: ["likeness", "body_measurements", `consent:${consent.consent.consentId}`],
      status: "active",
      createdAtMs: previous?.createdAtMs || now,
      updatedAtMs: now
    }
  };
}

function withdrawCastConsent(profile, { ownerFloqrSubject, nowMs } = {}) {
  if (!profile) return fail("missing");
  if (profile.ownerFloqrSubject !== text(ownerFloqrSubject, 128)) return fail("not_owner");
  const now = Number(nowMs) || Date.now();
  return {
    ok: true,
    profile: {
      ...profile,
      consent: { ...profile.consent, status: "withdrawn", withdrawnAtMs: now },
      status: "withdrawn",
      updatedAtMs: now
    }
  };
}

/** Server-side verifier hook (e.g. an ID check run by a Master Admin or provider). */
function markAgeVerified(profile, { verifier, nowMs } = {}) {
  const who = text(verifier, 80);
  if (!profile) return fail("missing");
  if (!who) return fail("verifier_required");
  return {
    ok: true,
    profile: {
      ...profile,
      age: { ...profile.age, over18: true, method: "id_verified", verifiedAtMs: Number(nowMs) || Date.now(), verifier: who }
    }
  };
}

function castUsable(profile) {
  if (!profile || profile.status !== "active") return fail("cast_inactive");
  if (profile.consent?.status !== "active") return fail("consent_inactive");
  if (profile.age?.over18 !== true || profile.age?.method !== "id_verified") return fail("age_not_verified");
  return { ok: true };
}

/* ---------- Shot records (hooks for the Director) ---------- */

function normalizeSlots(stencilTag, list) {
  if (list == null) return { ok: true, slots: [] };
  if (!Array.isArray(list) || list.length > MAX_SLOTS_PER_SHOT) return fail("placement_slots_invalid");
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const kind = text(raw?.kind, 30);
    if (!SLOT_KINDS.includes(kind)) return fail("placement_kind_invalid");
    const slotId = ID.test(text(raw?.slotId, 80)) ? text(raw.slotId, 80) : newId("slt");
    if (seen.has(slotId)) return fail("placement_slot_duplicate");
    seen.add(slotId);
    const anchor = raw?.anchor || {};
    const x = num(anchor.x), y = num(anchor.y), z = num(anchor.z);
    if (x == null || y == null || z == null) return fail("placement_anchor_required");
    const widthM = num(raw?.widthM), heightM = num(raw?.heightM);
    if (!(widthM > 0 && widthM <= 50) || !(heightM > 0 && heightM <= 50)) return fail("placement_size_invalid");
    out.push({
      slotId,
      kind,
      stencilTag,
      anchor: { x, y, z, yaw: num(anchor.yaw) || 0 },
      widthM,
      heightM,
      // Filled by placementOffer / placementApprove. Unsold or refused slots render a fictional brand.
      status: "open",
      patronOptIn: null,
      campaignId: null,
      brand: null
    });
  }
  return { ok: true, slots: out };
}

/**
 * Validate a shot record against the caller's stencils and cast.
 * ctx: { stencilsByTag: Map|obj, castByTag: Map|obj }
 */
function buildShotRecord(input = {}, ctx = {}) {
  const get = (m, k) => (m instanceof Map ? m.get(k) : m?.[k]);
  const cameraTag = text(input.cameraTag, 80);
  const match = CAMERA_TAG.exec(cameraTag);
  if (!match) return fail("camera_tag_invalid");
  const stencil = get(ctx.stencilsByTag, match[1]);
  if (!stencil || stencil.status !== "active") return fail("stencil_missing");
  if (!stencil.cameras.some((c) => c.tag === cameraTag)) return fail("camera_missing");
  const castTags = [...new Set((Array.isArray(input.castTags) ? input.castTags : []).map((t) => text(t, 60)))];
  if (castTags.length > MAX_CAST_PER_SHOT) return fail("too_many_cast");
  for (const tag of castTags) {
    const usable = castUsable(get(ctx.castByTag, tag));
    if (!usable.ok) return { ok: false, reason: `${usable.reason}:${tag}` };
  }
  const action = text(input.action, 30) || "idle";
  if (!ACTIONS.includes(action)) return fail("action_invalid");
  const durationSec = num(input.durationSec);
  if (!(durationSec > 0 && durationSec <= 20)) return fail("duration_invalid");
  const route = MODEL_ROUTES.includes(input.modelRoute) ? input.modelRoute : "auto";
  const slots = normalizeSlots(stencil.tag, input.placementSlots);
  if (!slots.ok) return slots;
  return {
    ok: true,
    shot: {
      kind: "sinema-shot",
      shotId: ID.test(text(input.shotId, 80)) ? text(input.shotId, 80) : newId("sht"),
      sequence: Math.max(0, Math.floor(num(input.sequence) || 0)),
      stencilTag: stencil.tag,
      cameraTag,
      projectId: stencil.projectId,
      pinRevisionId: stencil.pinRevisionId,
      castTags,
      action,
      durationSec,
      direction: text(input.direction, 600),
      modelRoute: route,
      // Ad breaks may only follow a scene_end shot (see buildAdBreaks).
      sceneEnd: input.sceneEnd === true,
      placementSlots: slots.slots,
      // One row per generation, written by the model adapters (cost meter).
      attempts: []
    }
  };
}

/**
 * Re-saving a shot keeps what other stages wrote: the attempts cost meter and,
 * for a slot that is still on the shot, its sale state (status, opt-in, campaign, brand).
 */
function mergeShotRecord(previous, next) {
  if (!previous) return next;
  const prior = new Map((previous.placementSlots || []).map((slot) => [slot.slotId, slot]));
  return {
    ...next,
    shotId: previous.shotId,
    attempts: Array.isArray(previous.attempts) ? previous.attempts : [],
    placementSlots: next.placementSlots.map((slot) => {
      const old = prior.get(slot.slotId);
      return old
        ? { ...slot, status: old.status, patronOptIn: old.patronOptIn, campaignId: old.campaignId, brand: old.brand }
        : slot;
    })
  };
}

/**
 * Episode ad-break markers. Breaks sit only after scene_end shots; atSec is
 * computed from shot order and durations. The same list feeds OTIO markers,
 * HLS EXT-X-DATERANGE cues (Si-tube) and YouTube manual mid-roll times.
 * input: [{ afterShotId, maxPodSec?, channels? }]
 */
function buildAdBreaks(shots = [], input = []) {
  if (!Array.isArray(input)) return fail("ad_breaks_invalid");
  const ordered = [...shots].sort((a, b) => a.sequence - b.sequence);
  const endAt = new Map();
  let t = 0;
  for (const shot of ordered) {
    t += Number(shot.durationSec) || 0;
    endAt.set(shot.shotId, { atSec: Math.round(t * 10) / 10, sceneEnd: shot.sceneEnd === true });
  }
  const out = [];
  const seen = new Set();
  for (const raw of input) {
    const afterShotId = text(raw?.afterShotId, 80);
    const at = endAt.get(afterShotId);
    if (!at) return fail("ad_break_shot_missing");
    if (!at.sceneEnd) return fail("ad_break_not_scene_end");
    if (seen.has(afterShotId)) return fail("ad_break_duplicate");
    if (at.atSec >= t) return fail("ad_break_at_end");
    seen.add(afterShotId);
    const maxPodSec = num(raw?.maxPodSec);
    const channels = [...new Set((Array.isArray(raw?.channels) ? raw.channels : BREAK_CHANNELS).map((c) => text(c, 20)))]
      .filter((c) => BREAK_CHANNELS.includes(c));
    out.push({
      breakId: ID.test(text(raw?.breakId, 80)) ? text(raw.breakId, 80) : newId("brk"),
      afterShotId,
      atSec: at.atSec,
      maxPodSec: maxPodSec > 0 && maxPodSec <= 180 ? maxPodSec : 60,
      channels: channels.length ? channels : [...BREAK_CHANNELS]
    });
  }
  return { ok: true, adBreaks: out.sort((a, b) => a.atSec - b.atSec) };
}

module.exports = {
  CONSENT_VERSION,
  CONSENT_SCOPES,
  PHOTO_KINDS,
  ALLOWED_ATTIRE,
  ACTIONS,
  SLOT_KINDS,
  SLOT_STATUSES,
  BREAK_CHANNELS,
  MODEL_ROUTES,
  MEASUREMENTS_CM,
  STENCIL_TAG,
  CAMERA_TAG,
  CAST_TAG,
  buildPlaceStencil,
  buildCastProfile,
  withdrawCastConsent,
  markAgeVerified,
  castUsable,
  buildShotRecord,
  mergeShotRecord,
  newShotId: () => newId("sht"),
  buildAdBreaks
};
