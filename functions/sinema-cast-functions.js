/* Si-nema character step (actions merged into sinemaStudioApi).
   The person in a cast profile is always its owner. Consent and the 18+ check are
   asked at the time of use, not when the profile is made:
     cast.photo.upload       owner adds a clothed reference photo (JPEG/PNG, 8 MB max)
     cast.consent            owner accepts the consent text and confirms 18+ (self_attested)
     cast.withdrawConsent    owner withdraws; the generated reference set is deleted
     cast.pendingIdChecks    Master Admin: consented profiles still waiting for an ID check
     cast.verifyAge          a Master Admin who checked the ID marks it id_verified (audited)
     cast.reference.generate builds ONE reference view per call (face front, ¾ left, ¾ right,
                             full body) with Gemini image from the owner's photos, so each call
                             stays inside the function time limit; needs castUsable()
   Every profile write re-reads the stored row inside a transaction, so a racing upload or
   save can never undo a withdrawal. Refusals name what is missing (cast_needs: consent |
   adult | id_check) so Studio can ask for it in place. See docs/SINEMA-STENCILS.md. */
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
// Gemini caps one inline request at 20 MB; base64 adds a third, so raw photos stay under 14 MB.
const GEMINI_INLINE_BUDGET_BYTES = 14 * 1024 * 1024;
const IMAGE_MODEL = process.env.SINEMA_CAST_IMAGE_MODEL || "gemini-3.1-flash-image";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
// sinemaStudioApi has a 120 s limit; one view is one Gemini call with room to store it.
const GEMINI_CALL_MS = 80000;
const RUN_ID = /^ref_[a-z0-9]{4,20}$/;
const PENDING_PAGE = 100;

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

function castRef(castId) {
  const id = clean(castId);
  return id ? db.collection(C.cast).doc(id) : null;
}

function owned(snap, uid) {
  const row = snap?.exists ? snap.data() : null;
  return row && row.ownerFloqrSubject === uid ? row : null;
}

async function loadOwnedCast(uid, castId) {
  const ref = castRef(castId);
  return ref ? owned(await ref.get(), uid) : null;
}

/**
 * Read the stored profile, change it and write it in one transaction.
 * fn(profile) returns { profile } to write, or { status, error } / { reply } to stop.
 */
async function mutateCast(uid, castId, fn) {
  const ref = castRef(castId);
  if (!ref) return { status: 404, error: "missing" };
  return db.runTransaction(async (tx) => {
    const profile = owned(await tx.get(ref), uid);
    if (!profile) return { status: 404, error: "missing" };
    const out = fn(profile);
    if (out.profile) tx.set(ref, out.profile);
    return out;
  });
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

function referencePrefix(uid, castId) {
  return `sinema/cast/${uid}/${castId}/reference/`;
}

/**
 * Deletes a likeness file (path) or folder (prefix ending in "/"). A failed delete is
 * recorded on the profile in pendingStorageDeletes, so nothing is left untracked; every
 * later cast action on that profile retries them (sweepPendingDeletes).
 */
async function deleteOrTrack(castId, target) {
  const bucket = admin.storage().bucket();
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      if (target.endsWith("/")) await bucket.deleteFiles({ prefix: target });
      else await bucket.file(target).delete({ ignoreNotFound: true });
      return true;
    } catch (_) { /* retry once */ }
  }
  await castRef(castId).set({ pendingStorageDeletes: admin.firestore.FieldValue.arrayUnion(target), referenceCleanupPending: true }, { merge: true });
  return false;
}

async function sweepPendingDeletes(profile) {
  const targets = Array.isArray(profile?.pendingStorageDeletes) ? profile.pendingStorageDeletes : [];
  if (!targets.length) {
    if (profile?.referenceCleanupPending) await castRef(profile.castId).set({ referenceCleanupPending: false }, { merge: true });
    return true;
  }
  const done = [];
  for (const target of targets) {
    if (await deleteOrTrack(profile.castId, target)) done.push(target);
  }
  if (done.length) {
    await castRef(profile.castId).set({ pendingStorageDeletes: admin.firestore.FieldValue.arrayRemove(...done) }, { merge: true });
  }
  const left = targets.length - done.length;
  if (!left) await castRef(profile.castId).set({ referenceCleanupPending: false }, { merge: true });
  return left === 0;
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

/** Adds one view to the profile's reference set; a new runId starts a fresh set. */
function mergeReferenceView(profile, { runId, view, model, nowMs }) {
  const current = profile.referenceSet && profile.referenceSet.runId === runId ? profile.referenceSet : null;
  const views = [...(current?.views || []).filter((v) => v.view !== view.view), view]
    .sort((a, b) => REFERENCE_VIEWS.findIndex((r) => r.view === a.view) - REFERENCE_VIEWS.findIndex((r) => r.view === b.view));
  return {
    runId,
    model,
    consentId: profile.consent.consentId,
    sourcePhotoIds: (profile.photos || []).slice(0, MAX_REFERENCE_INPUTS).map((p) => p.photoId),
    views,
    complete: views.length === REFERENCE_VIEWS.length,
    generatedAtMs: nowMs
  };
}

function withNeeds(profile) {
  return { ...profile, usable: core.castUsable(profile), needs: core.castNeeds(profile) };
}

const CAST_ACTIONS = {
  /** data: { castId, photoId, kind, dataBase64 } — the photo must show the owner in fitted clothing. */
  async "cast.photo.upload"(uid, data) {
    const raw = String(data.dataBase64 || "");
    if (raw.length > PHOTO_MAX_BYTES * 1.4) return [413, { error: "photo_too_large" }];
    const buffer = Buffer.from(raw, "base64");
    if (!buffer.length || buffer.length > PHOTO_MAX_BYTES) return [413, { error: "photo_too_large" }];
    const mediaType = sniffImage(buffer);
    if (!mediaType) return [400, { error: "photo_type_invalid" }];
    const photoId = clean(data.photoId);
    const kind = clean(data.kind, 30);
    // A new photo of the same kind replaces the old one (and its file).
    const plan = (profile) => {
      const others = (profile.photos || []).filter((p) => p.photoId !== photoId && p.kind !== kind);
      const built = core.buildCastProfile({
        tag: profile.tag,
        displayName: profile.displayName,
        measurements: profile.measurements,
        photos: [...others, { photoId, kind, attire: "fitted_clothing" }]
      }, { ownerFloqrSubject: uid, previous: profile });
      return built.ok ? built : { status: 400, error: built.reason };
    };
    // Validate first, store the file, then add it to the profile from the stored row.
    const current = await loadOwnedCast(uid, data.castId);
    if (!current) return [404, { error: "missing" }];
    const check = plan(current);
    if (check.error) return [check.status, { error: check.error }];
    const photo = check.profile.photos.find((p) => p.photoId === photoId);
    await saveWithToken(photo.storagePath, buffer, mediaType);
    let replaced = [];
    const out = await mutateCast(uid, current.castId, (profile) => {
      replaced = (profile.photos || []).filter((p) => p.photoId !== photoId && p.kind === kind);
      return plan(profile);
    });
    if (out.error) {
      await deleteOrTrack(current.castId, photo.storagePath);
      return [out.status, { error: out.error }];
    }
    for (const old of replaced) await deleteOrTrack(current.castId, old.storagePath);
    await sweepPendingDeletes(current);
    return [200, { castId: current.castId, photo, photos: out.profile.photos.length }];
  },

  /** data: { castId, consent:{accepted,version,scopes}, age:{over18:true} } — the owner, at the time of use. */
  async "cast.consent"(uid, data) {
    const out = await mutateCast(uid, data.castId, (profile) => {
      const next = core.recordCastConsent(profile, data, { ownerFloqrSubject: uid });
      return next.ok ? next : { status: 400, error: next.reason };
    });
    if (out.error) return [out.status, { error: out.error }];
    await audit({ event: "cast.consent", castId: out.profile.castId, ownerFloqrSubject: uid, consentId: out.profile.consent.consentId, ageMethod: out.profile.age.method });
    return [200, { profile: withNeeds(out.profile), needs: core.castNeeds(out.profile) }];
  },

  /** data: { castId } — withdraws consent and deletes the generated reference set. */
  async "cast.withdrawConsent"(uid, data) {
    const out = await mutateCast(uid, data.castId, (profile) => {
      // Calling again after a failed file delete retries the delete.
      if (profile.status === "withdrawn" && !profile.referenceSet) return { profile: { ...profile, referenceCleanupPending: true } };
      const next = core.withdrawCastConsent(profile, { ownerFloqrSubject: uid });
      if (!next.ok) return { status: 400, error: next.reason };
      const { referenceSet, ...rest } = next.profile;
      return { profile: { ...rest, referenceSetDeletedAtMs: referenceSet ? Date.now() : 0 } };
    });
    if (out.error) return [out.status, { error: out.error }];
    const deleted = (await deleteOrTrack(out.profile.castId, referencePrefix(uid, out.profile.castId)))
      && (await sweepPendingDeletes(out.profile));
    await audit({ event: "cast.withdrawConsent", castId: out.profile.castId, ownerFloqrSubject: uid, referenceFilesDeleted: deleted });
    if (!deleted) {
      return [503, { error: "reference_delete_failed", retry: true, profile: withNeeds(out.profile) }];
    }
    return [200, { profile: withNeeds(out.profile) }];
  },

  /** Master Admin: consented profiles waiting for an ID check (name and tag only, no photos). */
  async "cast.pendingIdChecks"(uid, data, auth) {
    if (!isServerAdminAuth(auth)) return [403, { error: "master_admin_only" }];
    // Only profiles still waiting (consented, self-attested 18+), a page at a time.
    let query = db.collection(C.cast)
      .where("status", "==", "active")
      .where("age.method", "==", "self_attested")
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PENDING_PAGE);
    const after = clean(data.after, 80);
    if (after) query = query.startAfter(after);
    const snap = await query.get();
    const rows = snap.docs.map((d) => d.data())
      .filter((p) => p.consent?.status === "active" && p.age?.over18 === true)
      .map((p) => ({ castId: p.castId, tag: p.tag, displayName: p.displayName, ownerFloqrSubject: p.ownerFloqrSubject, consentedAtMs: p.consent.acceptedAtMs }));
    return [200, { pending: rows, next: snap.size === PENDING_PAGE ? snap.docs[snap.size - 1].id : "" }];
  },

  /** data: { castId, ownerFloqrSubject?, reason } — a Master Admin records that they checked the person's ID. */
  async "cast.verifyAge"(uid, data, auth) {
    if (!isServerAdminAuth(auth)) return [403, { error: "master_admin_only" }];
    const reason = clean(data.reason, 300);
    if (reason.length < 8) return [400, { error: "reason_required" }];
    const owner = clean(data.ownerFloqrSubject, 128) || uid;
    const verifier = clean(auth?.token?.email, 80) || uid;
    const out = await mutateCast(owner, data.castId, (profile) => {
      if (core.castNeeds(profile).some((n) => n === "consent" || n === "adult")) return { reply: needsReply(profile) };
      const next = core.markAgeVerified(profile, { verifier });
      return next.ok ? next : { status: 400, error: next.reason };
    });
    if (out.reply) return out.reply;
    if (out.error) return [out.status, { error: out.error }];
    await audit({ event: "cast.verifyAge", castId: out.profile.castId, ownerFloqrSubject: owner, verifierUid: uid, verifier, selfVerified: owner === uid, reason });
    return [200, { profile: withNeeds(out.profile), needs: core.castNeeds(out.profile) }];
  },

  /** data: { castId, view, runId? } — builds one view; call once per REFERENCE_VIEWS entry with the same runId. */
  async "cast.reference.generate"(uid, data) {
    const profile = await loadOwnedCast(uid, data.castId);
    if (!profile) return [404, { error: "missing" }];
    if (!core.castUsable(profile).ok) return needsReply(profile);
    const view = REFERENCE_VIEWS.find((v) => v.view === clean(data.view, 40)) || REFERENCE_VIEWS[0];
    const startedAtMs = Date.now();
    const continuing = RUN_ID.test(clean(data.runId, 30));
    const runId = continuing ? clean(data.runId, 30) : `ref_${startedAtMs.toString(36)}`;
    const sources = (profile.photos || []).slice(0, MAX_REFERENCE_INPUTS);
    if (!sources.length) return [400, { error: "photos_required" }];
    const key = geminiKey();
    if (!key) return [503, { error: "provider_not_configured" }];
    const bucket = admin.storage().bucket();
    const images = [];
    const missing = [];
    let budget = GEMINI_INLINE_BUDGET_BYTES;
    for (const photo of sources) {
      let buffer;
      try {
        [buffer] = await bucket.file(photo.storagePath).download();
      } catch (_) {
        missing.push(photo.photoId);
        continue;
      }
      const mediaType = sniffImage(buffer);
      if (!mediaType || buffer.length > budget) continue;
      budget -= buffer.length;
      images.push({ buffer, mediaType });
    }
    if (!images.length) return [400, { error: missing.length ? "photo_missing" : "photos_required", missing }];
    const made = await callGeminiImage(key, referencePrompt(view, profile.displayName), images);
    if (!made.ok) return [502, { error: "reference_failed", view: view.view, reason: made.reason }];
    const ext = made.mediaType === "image/png" ? "png" : "jpg";
    const storagePath = `${referencePrefix(uid, profile.castId)}${runId}/${view.view}.${ext}`;
    const url = await saveWithToken(storagePath, made.buffer, made.mediaType);
    const entry = { view: view.view, storagePath, url, mediaType: made.mediaType, bytes: made.buffer.length };
    // Re-check consent in the transaction: a withdrawal during the Gemini call wins.
    let oldRunId = "";
    const out = await mutateCast(uid, profile.castId, (current) => {
      if (!core.castUsable(current).ok) return { reply: needsReply(current) };
      const other = current.referenceSet && current.referenceSet.runId !== runId ? current.referenceSet : null;
      // A slow older run never replaces a newer one: continuing a run that is no longer the
      // current set, or a new run that started before the current set was last written, stops here.
      if (other && (continuing || Number(other.generatedAtMs) > startedAtMs)) {
        return { reply: [409, { error: "reference_run_superseded", runId: other.runId }] };
      }
      oldRunId = other ? other.runId : "";
      return { profile: { ...current, referenceSet: mergeReferenceView(current, { runId, view: entry, model: IMAGE_MODEL, nowMs: Date.now() }), updatedAtMs: Date.now() } };
    });
    if (out.reply || out.error) {
      await deleteOrTrack(profile.castId, storagePath);
      return out.reply || [out.status, { error: out.error }];
    }
    // A new set replaces the old one: its images are deleted so they are not left online.
    if (oldRunId) await deleteOrTrack(profile.castId, `${referencePrefix(uid, profile.castId)}${oldRunId}/`);
    await sweepPendingDeletes(out.profile);
    await audit({ event: "cast.reference.generate", castId: profile.castId, ownerFloqrSubject: uid, runId, view: view.view, consentId: profile.consent.consentId });
    return [200, { castId: profile.castId, runId, view: entry, referenceSet: out.profile.referenceSet, nextView: REFERENCE_VIEWS.find((v) => !out.profile.referenceSet.views.some((d) => d.view === v.view))?.view || "" }];
  }
};

module.exports = { CAST_ACTIONS, CAST_SECRETS: [GEMINI_API_KEY], REFERENCE_VIEWS, referencePrompt, sniffImage, parseImageReply, mergeReferenceView };
