/* Si-nema character step (actions merged into sinemaStudioApi).
   The person in a cast profile is always its owner. Consent and the 18+ check are
   asked at the time of use, not when the profile is made:
     cast.photo.upload       owner adds a clothed reference photo (JPEG/PNG, 8 MB max)
     cast.consent            owner accepts the consent text and confirms 18+ (self_attested)
     cast.verifyAge          a Master Admin who checked the ID marks it id_verified (audited)
     cast.reference.generate builds the reference set (face front, ¾ left, ¾ right, full body)
                             with Gemini image from the owner's photos; needs castUsable()
   Each refusal names what is missing (cast_needs: consent | adult | id_check) so Studio
   can ask for it in place. See docs/SINEMA-STENCILS.md. */
"use strict";

const crypto = require("crypto");
const admin = require("firebase-admin");
const { defineSecret } = require("firebase-functions/params");
const core = require("./sinema-stencil-core");
const { isServerAdminAuth } = require("./admin-trust");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const C = Object.freeze({ cast: "sinemaCastProfiles", audit: "sinemaCastAudit" });
const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
const MAX_REFERENCE_INPUTS = 4;
const IMAGE_MODEL = process.env.SINEMA_CAST_IMAGE_MODEL || "gemini-3.1-flash-image";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_CALL_MS = 90000;

/** The reference set: one image per view, all from the same photos. */
const REFERENCE_VIEWS = Object.freeze([
  { view: "face_front", ask: "head-and-shoulders portrait, facing the camera, neutral expression" },
  { view: "face_three_quarter_left", ask: "head-and-shoulders portrait, head turned three-quarters to the left, neutral expression" },
  { view: "face_three_quarter_right", ask: "head-and-shoulders portrait, head turned three-quarters to the right, neutral expression" },
  { view: "body_front", ask: "full-body standing pose facing the camera, arms relaxed at the sides" }
]);

function geminiKey() {
  try {
    return String(GEMINI_API_KEY.value() || process.env.GEMINI_API_KEY || "").trim();
  } catch (_) {
    return String(process.env.GEMINI_API_KEY || "").trim();
  }
}

function clean(value, max = 80) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function needsReply(profile, status = 409) {
  return [status, { error: "cast_needs", castId: profile?.castId || "", needs: core.castNeeds(profile) }];
}

/** JPEG or PNG by magic bytes; the client's media type is not trusted. */
function sniffImage(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length > 8 && buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return "";
}

function referencePrompt(view, displayName) {
  const who = displayName ? ` (${displayName})` : "";
  return [
    `Make a photorealistic character reference image of the same adult person${who} shown in the attached photos.`,
    `Pose: ${view.ask}.`,
    "Keep their identity exact: face shape, skin tone, hairline, hair, facial hair and eye colour as in the photos.",
    "Fully clothed in plain fitted everyday clothing. Plain light-grey studio background, soft even lighting, no props, no text, no logos.",
    "This is a reference sheet for the person's own film, made with their consent."
  ].join(" ");
}

async function loadOwnedCast(uid, castId) {
  const id = clean(castId);
  if (!id) return null;
  const snap = await db.collection(C.cast).doc(id).get();
  const row = snap.exists ? snap.data() : null;
  return row && row.ownerFloqrSubject === uid && row.castId === id ? row : null;
}

async function saveWithToken(path, buffer, contentType) {
  const token = crypto.randomUUID();
  const bucket = admin.storage().bucket();
  await bucket.file(path).save(buffer, {
    resumable: false,
    contentType,
    metadata: { metadata: { firebaseStorageDownloadTokens: token, floqrSource: "sinema-cast" } }
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${encodeURIComponent(token)}`;
}

async function audit(row) {
  await db.collection(C.audit).add({ ...row, createdAtMs: Date.now() });
}

async function callGeminiImage(key, prompt, images) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_CALL_MS);
  try {
    const response = await fetch(GEMINI_URL, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        model: IMAGE_MODEL,
        input: [{ type: "text", text: prompt }, ...images.map((img) => ({ type: "image", mime_type: img.mediaType, data: img.buffer.toString("base64") }))]
      })
    });
    const raw = await response.text();
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch (_) { body = {}; }
    if (!response.ok) return { ok: false, reason: `gemini_http_${response.status}` };
    return parseImageReply(body);
  } catch (err) {
    return { ok: false, reason: err?.name === "AbortError" ? "gemini_timeout" : "gemini_unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

/** Interactions and generateContent reply shapes both carry the image as inline data. */
function parseImageReply(body = {}) {
  const parts = [
    ...((body.candidates || []).flatMap((c) => c?.content?.parts || [])),
    ...(Array.isArray(body.output) ? body.output : []),
    ...(Array.isArray(body.outputs) ? body.outputs : [])
  ];
  const part = parts.find((p) => p?.inlineData?.data || p?.inline_data?.data || p?.data);
  const data = part?.inlineData || part?.inline_data || part;
  if (!data?.data) return { ok: false, reason: "gemini_no_image" };
  const buffer = Buffer.from(String(data.data), "base64");
  const mediaType = sniffImage(buffer);
  if (!mediaType) return { ok: false, reason: "gemini_image_invalid" };
  return { ok: true, buffer, mediaType };
}

const CAST_ACTIONS = {
  /** data: { castId, photoId, kind, dataBase64 } — the photo must show the owner in fitted clothing. */
  async "cast.photo.upload"(uid, data) {
    const profile = await loadOwnedCast(uid, data.castId);
    if (!profile) return [404, { error: "missing" }];
    const raw = String(data.dataBase64 || "");
    if (raw.length > PHOTO_MAX_BYTES * 1.4) return [413, { error: "photo_too_large" }];
    const buffer = Buffer.from(raw, "base64");
    if (!buffer.length || buffer.length > PHOTO_MAX_BYTES) return [413, { error: "photo_too_large" }];
    const mediaType = sniffImage(buffer);
    if (!mediaType) return [400, { error: "photo_type_invalid" }];
    const others = (profile.photos || []).filter((p) => p.photoId !== clean(data.photoId));
    const built = core.buildCastProfile({
      tag: profile.tag,
      displayName: profile.displayName,
      measurements: profile.measurements,
      photos: [...others, { photoId: clean(data.photoId), kind: clean(data.kind, 30), attire: "fitted_clothing" }]
    }, { ownerFloqrSubject: uid, previous: profile });
    if (!built.ok) return [400, { error: built.reason }];
    const photo = built.profile.photos.find((p) => p.photoId === clean(data.photoId));
    await saveWithToken(photo.storagePath, buffer, mediaType);
    await db.collection(C.cast).doc(profile.castId).set(built.profile);
    return [200, { castId: profile.castId, photo, photos: built.profile.photos.length }];
  },

  /** data: { castId, consent:{accepted,version,scopes}, age:{over18:true} } — the owner, at the time of use. */
  async "cast.consent"(uid, data) {
    const profile = await loadOwnedCast(uid, data.castId);
    const out = core.recordCastConsent(profile, data, { ownerFloqrSubject: uid });
    if (!out.ok) return [out.reason === "missing" ? 404 : 400, { error: out.reason }];
    await db.collection(C.cast).doc(out.profile.castId).set(out.profile);
    await audit({ event: "cast.consent", castId: out.profile.castId, ownerFloqrSubject: uid, consentId: out.profile.consent.consentId, ageMethod: out.profile.age.method });
    return [200, { profile: out.profile, needs: core.castNeeds(out.profile) }];
  },

  /** data: { castId, ownerFloqrSubject?, reason } — a Master Admin records that they checked the person's ID. */
  async "cast.verifyAge"(uid, data, auth) {
    if (!isServerAdminAuth(auth)) return [403, { error: "master_admin_only" }];
    const reason = clean(data.reason, 300);
    if (reason.length < 8) return [400, { error: "reason_required" }];
    const owner = clean(data.ownerFloqrSubject, 128) || uid;
    const profile = await loadOwnedCast(owner, data.castId);
    if (!profile) return [404, { error: "missing" }];
    if (profile.age?.over18 !== true) return needsReply(profile);
    const verifier = clean(auth?.token?.email, 80) || uid;
    const out = core.markAgeVerified(profile, { verifier });
    if (!out.ok) return [400, { error: out.reason }];
    await db.collection(C.cast).doc(out.profile.castId).set(out.profile);
    await audit({ event: "cast.verifyAge", castId: out.profile.castId, ownerFloqrSubject: owner, verifierUid: uid, verifier, selfVerified: owner === uid, reason });
    return [200, { profile: out.profile, needs: core.castNeeds(out.profile) }];
  },

  /** data: { castId } — builds the reference set from the owner's photos. */
  async "cast.reference.generate"(uid, data) {
    const profile = await loadOwnedCast(uid, data.castId);
    if (!profile) return [404, { error: "missing" }];
    if (!core.castUsable(profile).ok) return needsReply(profile);
    const sources = (profile.photos || []).slice(0, MAX_REFERENCE_INPUTS);
    if (!sources.length) return [400, { error: "photos_required" }];
    const key = geminiKey();
    if (!key) return [503, { error: "provider_not_configured" }];
    const bucket = admin.storage().bucket();
    const images = [];
    for (const photo of sources) {
      const [buffer] = await bucket.file(photo.storagePath).download();
      const mediaType = sniffImage(buffer);
      if (mediaType) images.push({ buffer, mediaType });
    }
    if (!images.length) return [400, { error: "photos_required" }];
    const runId = `ref_${Date.now().toString(36)}`;
    const views = [];
    const failed = [];
    for (const view of REFERENCE_VIEWS) {
      const out = await callGeminiImage(key, referencePrompt(view, profile.displayName), images);
      if (!out.ok) {
        failed.push({ view: view.view, reason: out.reason });
        continue;
      }
      const ext = out.mediaType === "image/png" ? "png" : "jpg";
      const storagePath = `sinema/cast/${uid}/${profile.castId}/reference/${runId}/${view.view}.${ext}`;
      const url = await saveWithToken(storagePath, out.buffer, out.mediaType);
      views.push({ view: view.view, storagePath, url, mediaType: out.mediaType, bytes: out.buffer.length });
    }
    if (!views.length) return [502, { error: "reference_failed", failed }];
    const referenceSet = { runId, model: IMAGE_MODEL, consentId: profile.consent.consentId, sourcePhotoIds: sources.map((p) => p.photoId), views, failed, generatedAtMs: Date.now() };
    await db.collection(C.cast).doc(profile.castId).set({ referenceSet, updatedAtMs: Date.now() }, { merge: true });
    await audit({ event: "cast.reference.generate", castId: profile.castId, ownerFloqrSubject: uid, runId, consentId: profile.consent.consentId, views: views.length, failed: failed.length });
    return [200, { castId: profile.castId, referenceSet }];
  }
};

module.exports = { CAST_ACTIONS, CAST_SECRETS: [GEMINI_API_KEY], REFERENCE_VIEWS, referencePrompt, sniffImage, parseImageReply };
