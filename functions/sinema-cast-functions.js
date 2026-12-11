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
     cast.cleanup            owner: finish deleting likeness files that are no longer used
   Every profile write re-reads the stored row inside a transaction, so a racing upload or
   save can never undo a withdrawal. Storage files are never overwritten: every photo and
   every reference view gets its own new path. Cleanup is one idempotent sweep
   (sweepCastStorage) that lists the profile's folder and deletes only files the stored
   profile does not use; it never touches a current path. Refusals name what is missing (cast_needs: consent |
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
// An upload or a view is stored before its transaction commits; files younger than this
// are left for a later sweep unless they can no longer become current.
const SWEEP_GRACE_MS = 5 * 60 * 1000;
const SWEEP_PER_LIST = 3;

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
    if (out.profile) {
      // Housekeeping survives every rewrite of the profile.
      out.profile = {
        ...out.profile,
        sweepDueAtMs: Math.max(Number(profile.sweepDueAtMs) || 0, Number(out.profile.sweepDueAtMs) || 0),
        referenceSetDeletedAtMs: Math.max(Number(profile.referenceSetDeletedAtMs) || 0, Number(out.profile.referenceSetDeletedAtMs) || 0)
      };
      tx.set(ref, out.profile);
    }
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

function castPrefix(uid, castId) {
  return `sinema/cast/${uid}/${castId}/`;
}

function referencePrefix(uid, castId) {
  return `${castPrefix(uid, castId)}reference/`;
}

function uniqueSuffix() {
  return crypto.randomBytes(4).toString("hex");
}

/** Paths the stored profile uses right now; the sweep never deletes these. */
function livePaths(profile) {
  const live = new Set((profile.photos || []).map((p) => p.storagePath));
  // Only views made under the current consent are live.
  if (profile.consent?.status === "active") {
    for (const v of profile.referenceSet?.views || []) if (v.consentId === profile.consent.consentId) live.add(v.storagePath);
  }
  return live;
}

/**
 * Idempotent cleanup: lists the profile's folder and deletes files the stored profile does
 * not use. Reference images made before the current consent (or any, once consent is gone)
 * are deleted at once; anything else is deleted once it is older than SWEEP_GRACE_MS, since
 * an in-flight upload or view may still be about to commit it. sweepDueAtMs on the profile
 * says a sweep is owed; it is cleared only if no newer request for a sweep came in meanwhile.
 * Returns { ok, left } where ok=false means a delete failed.
 */
async function sweepCastStorage(uid, castId) {
  const ref = castRef(castId);
  const snap = ref ? await ref.get() : null;
  const profile = owned(snap, uid);
  if (!profile) return { ok: true, left: 0 };
  const readAtMs = Date.now();
  const live = livePaths(profile);
  const refPrefix = referencePrefix(uid, castId);
  const bucket = admin.storage().bucket();
  let failed = false;
  let nextDue = 0;
  let files = [];
  try {
    [files] = await bucket.getFiles({ prefix: castPrefix(uid, castId) });
  } catch (_) {
    return { ok: false, left: 1 };
  }
  for (const file of files) {
    if (live.has(file.name)) continue;
    const created = Date.parse(file.metadata?.timeCreated || "") || 0;
    // Once consent is no longer active no reference can be committed (every save checks the
    // same active consentId), so those go at once; anything else waits out the grace period.
    const deadNow = file.name.startsWith(refPrefix) && profile.consent?.status !== "active" && created < readAtMs;
    if (!deadNow && readAtMs - created < SWEEP_GRACE_MS) {
      nextDue = Math.max(nextDue, created + SWEEP_GRACE_MS);
      continue;
    }
    try {
      await file.delete({ ignoreNotFound: true });
    } catch (_) {
      failed = true;
    }
  }
  const seen = Number(profile.sweepDueAtMs) || 0;
  await db.runTransaction(async (tx) => {
    const now = (await tx.get(ref)).data() || {};
    const stored = Number(now.sweepDueAtMs) || 0;
    if (failed || nextDue) tx.set(ref, { sweepDueAtMs: Math.max(stored, failed ? readAtMs : nextDue) }, { merge: true });
    // Clear only the request this sweep saw; a newer one (a different value) stays owed.
    // A future value is a reservation for a file still being stored, so it is left alone.
    else if (stored && stored === seen && stored <= readAtMs) tx.set(ref, { sweepDueAtMs: 0 }, { merge: true });
  });
  return { ok: !failed, left: failed ? 1 : 0 };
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
function mergeReferenceView(profile, { runId, view, model, nowMs, startedAtMs, sourcePhotoIds }) {
  const current = profile.referenceSet && profile.referenceSet.runId === runId ? profile.referenceSet : null;
  const views = [...(current?.views || []).filter((v) => v.view !== view.view), view]
    .sort((a, b) => REFERENCE_VIEWS.findIndex((r) => r.view === a.view) - REFERENCE_VIEWS.findIndex((r) => r.view === b.view));
  return {
    runId,
    model,
    consentId: profile.consent.consentId,
    startedAtMs: Number(current?.startedAtMs) || Number(startedAtMs) || nowMs,
    sourcePhotoIds: current?.sourcePhotoIds || sourcePhotoIds || [],
    views: views.map((v) => (v.view === view.view ? { ...v, sourcePhotoIds: sourcePhotoIds || [] } : v)),
    complete: views.length === REFERENCE_VIEWS.length,
    generatedAtMs: nowMs
  };
}

function withNeeds(profile) {
  return { ...profile, usable: core.castUsable(profile), needs: core.castNeeds(profile), cleanupPending: Number(profile?.sweepDueAtMs) > 0 && Number(profile.sweepDueAtMs) <= Date.now() };
}

/** Best effort: a sweep failure never turns a successful action into an error. */
async function trySweep(uid, castId) {
  try {
    return await sweepCastStorage(uid, castId);
  } catch (_) {
    return { ok: false, left: 1 };
  }
}

/**
 * Before a file is stored, owe a sweep for when its grace period ends. If the function dies
 * between storing and recording the file, the sweep still finds and deletes the orphan.
 */
async function reserveSweep(castId, atMs = Date.now() + SWEEP_GRACE_MS) {
  const ref = castRef(castId);
  await db.runTransaction(async (tx) => {
    const stored = Number(((await tx.get(ref)).data() || {}).sweepDueAtMs) || 0;
    if (!stored || stored > atMs) tx.set(ref, { sweepDueAtMs: stored ? Math.min(stored, atMs) : atMs }, { merge: true });
  });
}

/** Stores a new file, then records it; a refused or failed record deletes the unused file. */
async function storeThenRecord(castId, path, buffer, mediaType, record) {
  await reserveSweep(castId);
  const url = await saveWithToken(path, buffer, mediaType);
  let out;
  try {
    out = await record(url);
  } catch (err) {
    await admin.storage().bucket().file(path).delete({ ignoreNotFound: true }).catch(() => {});
    throw err;
  }
  if (out.reply || out.error) await admin.storage().bucket().file(path).delete({ ignoreNotFound: true }).catch(() => {});
  return out;
}

/** For cast.list: run the sweeps that are due, a few per call. */
async function sweepDue(uid, profiles, nowMs = Date.now()) {
  const due = profiles.filter((p) => Number(p.sweepDueAtMs) > 0 && Number(p.sweepDueAtMs) <= nowMs).slice(0, SWEEP_PER_LIST);
  for (const p of due) await trySweep(uid, p.castId);
  return due.length;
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
    // The server mints the photo id, so every upload has its own path and none is overwritten.
    const kind = clean(data.kind, 30);
    const photoId = `${kind.replace(/[^a-z_]/g, "") || "photo"}_${Date.now().toString(36)}${uniqueSuffix()}`;
    // A new photo of the same kind replaces the old one; the old file is swept.
    const plan = (profile) => {
      const others = (profile.photos || []).filter((p) => p.kind !== kind);
      const built = core.buildCastProfile({
        tag: profile.tag,
        displayName: profile.displayName,
        measurements: profile.measurements,
        photos: [...others, { photoId, kind, attire: "fitted_clothing" }]
      }, { ownerFloqrSubject: uid, previous: profile });
      if (!built.ok) return { status: 400, error: built.reason };
      const replaced = (profile.photos || []).some((p) => p.kind === kind);
      return { profile: { ...built.profile, sweepDueAtMs: replaced ? Date.now() : 0 } };
    };
    const current = await loadOwnedCast(uid, data.castId);
    if (!current) return [404, { error: "missing" }];
    const check = plan(current);
    if (check.error) return [check.status, { error: check.error }];
    const photo = check.profile.photos.find((p) => p.photoId === photoId);
    // The path is new and unused until recorded, so a refused record deletes only it.
    const out = await storeThenRecord(current.castId, photo.storagePath, buffer, mediaType, () => mutateCast(uid, current.castId, plan));
    if (out.error) return [out.status, { error: out.error }];
    await trySweep(uid, current.castId);
    return [200, { castId: current.castId, photo, photos: out.profile.photos.length }];
  },

  /** data: { castId, consent:{accepted,version,scopes}, age:{over18:true} } — the owner, at the time of use. */
  async "cast.consent"(uid, data) {
    const out = await mutateCast(uid, data.castId, (profile) => {
      const next = core.recordCastConsent(profile, data, { ownerFloqrSubject: uid });
      if (!next.ok) return { status: 400, error: next.reason };
      // A new consent (for example a narrower scope) ends every view made under the old one:
      // the set is dropped and its images swept.
      const set = next.profile.referenceSet;
      if (set && next.profile.consent.consentId !== set.consentId) {
        const { referenceSet, ...rest } = next.profile;
        return { profile: { ...rest, referenceSetDeletedAtMs: referenceSet ? Date.now() : 0, sweepDueAtMs: Date.now() } };
      }
      return next;
    });
    if (out.error) return [out.status, { error: out.error }];
    if (out.profile.referenceSetDeletedAtMs && !out.profile.referenceSet) await trySweep(uid, out.profile.castId);
    await audit({ event: "cast.consent", castId: out.profile.castId, ownerFloqrSubject: uid, consentId: out.profile.consent.consentId, ageMethod: out.profile.age.method });
    return [200, { profile: withNeeds(out.profile), needs: core.castNeeds(out.profile) }];
  },

  /** data: { castId } — withdraws active consent; the reference set is removed and its files swept. */
  async "cast.withdrawConsent"(uid, data) {
    const out = await mutateCast(uid, data.castId, (profile) => {
      if (profile.consent?.status !== "active") return { status: 400, error: "consent_not_active" };
      const next = core.withdrawCastConsent(profile, { ownerFloqrSubject: uid });
      if (!next.ok) return { status: 400, error: next.reason };
      const { referenceSet, ...rest } = next.profile;
      return { profile: { ...rest, referenceSetDeletedAtMs: referenceSet ? Date.now() : 0, sweepDueAtMs: Date.now() } };
    });
    if (out.error) return [out.status, { error: out.error }];
    const swept = await trySweep(uid, out.profile.castId);
    await audit({ event: "cast.withdrawConsent", castId: out.profile.castId, ownerFloqrSubject: uid, referenceFilesDeleted: swept.ok });
    // The withdrawal succeeded either way; cleanupPending tells Studio if files are still owed.
    const profile = (await loadOwnedCast(uid, out.profile.castId).catch(() => null)) || out.profile;
    return [200, { profile: withNeeds(profile), cleanupPending: !swept.ok || withNeeds(profile).cleanupPending }];
  },

  /** data: { castId } — finishes deleting likeness files the profile no longer uses (safe to repeat). */
  async "cast.cleanup"(uid, data) {
    const profile = await loadOwnedCast(uid, data.castId);
    if (!profile) return [404, { error: "missing" }];
    const swept = await trySweep(uid, profile.castId);
    const after = (await loadOwnedCast(uid, profile.castId)) || profile;
    if (!swept.ok) return [503, { error: "reference_delete_failed", retry: true, profile: withNeeds(after) }];
    return [200, { profile: withNeeds(after) }];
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
    const runId = continuing ? clean(data.runId, 30) : `ref_${startedAtMs.toString(36)}${uniqueSuffix().slice(0, 4)}`;
    // Every view of one run is made from the same photos: a continued run uses the photos
    // its first view used, or stops if one of them was replaced.
    const sameRun = continuing && profile.referenceSet?.runId === runId ? profile.referenceSet : null;
    const runPhotoIds = Array.isArray(sameRun?.sourcePhotoIds) ? sameRun.sourcePhotoIds : null;
    const sources = runPhotoIds
      ? (profile.photos || []).filter((p) => runPhotoIds.includes(p.photoId))
      : (profile.photos || []).slice(0, MAX_REFERENCE_INPUTS);
    if (runPhotoIds && sources.length !== runPhotoIds.length) return [409, { error: "reference_sources_changed", runId }];
    if (!sources.length) return [400, { error: "photos_required" }];
    const consentId = profile.consent.consentId;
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
      images.push({ buffer, mediaType, photoId: photo.photoId });
    }
    if (!images.length) return [400, { error: missing.length ? "photo_missing" : "photos_required", missing }];
    if (runPhotoIds && images.length !== runPhotoIds.length) return [409, { error: "reference_sources_changed", runId }];
    const made = await callGeminiImage(key, referencePrompt(view, profile.displayName), images);
    if (!made.ok) return [502, { error: "reference_failed", view: view.view, reason: made.reason }];
    const ext = made.mediaType === "image/png" ? "png" : "jpg";
    // Each attempt has its own path, so a retry never replaces a stored image or its token.
    const storagePath = `${referencePrefix(uid, profile.castId)}${runId}/${view.view}-${uniqueSuffix()}.${ext}`;
    const sourcePhotoIds = images.map((img) => img.photoId);
    let entry = null;
    // Re-check consent in the transaction: the view is saved only under the same consent it
    // was made under, so a withdrawal (even one followed by a new consent) during the call wins.
    const out = await storeThenRecord(profile.castId, storagePath, made.buffer, made.mediaType, (url) => mutateCast(uid, profile.castId, (current) => {
      entry = { view: view.view, storagePath, url, mediaType: made.mediaType, bytes: made.buffer.length, consentId, sourcePhotoIds };
      if (!core.castUsable(current).ok) return { reply: needsReply(current) };
      if (current.consent?.consentId !== consentId) return { reply: [409, { error: "consent_changed" }] };
      // Every photo the view was made from must still be on the profile (not replaced or removed).
      const onFile = new Set((current.photos || []).map((p) => p.photoId));
      if (!sourcePhotoIds.every((id) => onFile.has(id))) return { reply: [409, { error: "reference_sources_changed", runId }] };
      const other = current.referenceSet && current.referenceSet.runId !== runId ? current.referenceSet : null;
      // Runs are ordered by when they started: a call continuing a run that is no longer the
      // current set, or a run that started before the current one, never replaces it.
      if (other && (continuing || Number(other.startedAtMs || other.generatedAtMs) > startedAtMs)) {
        return { reply: [409, { error: "reference_run_superseded", runId: other.runId }] };
      }
      const replacedView = !other && (current.referenceSet?.views || []).some((v) => v.view === view.view);
      return {
        profile: {
          ...current,
          referenceSet: mergeReferenceView(current, { runId, view: entry, model: IMAGE_MODEL, nowMs: Date.now(), startedAtMs, sourcePhotoIds }),
          sweepDueAtMs: other || replacedView ? Date.now() : 0,
          updatedAtMs: Date.now()
        }
      };
    }));
    if (out.reply || out.error) return out.reply || [out.status, { error: out.error }];
    // Best effort: a replaced run or view is swept now; current paths are never touched.
    if (out.profile.sweepDueAtMs) await trySweep(uid, profile.castId);
    await audit({ event: "cast.reference.generate", castId: profile.castId, ownerFloqrSubject: uid, runId, view: view.view, consentId });
    return [200, { castId: profile.castId, runId, view: entry, referenceSet: out.profile.referenceSet, nextView: REFERENCE_VIEWS.find((v) => !out.profile.referenceSet.views.some((d) => d.view === v.view))?.view || "" }];
  }
};

module.exports = { CAST_ACTIONS, CAST_SECRETS: [GEMINI_API_KEY], REFERENCE_VIEWS, referencePrompt, sniffImage, parseImageReply, mergeReferenceView, livePaths, sweepDue, withNeeds };
