/* Si-nema stencil library API for FloqMedia Spatial Studio.
   One HTTP endpoint, called with the FloqR OIDC bearer in X-Floqr-Authorization.
   Every call verifies the bearer and the "sinema" feature gate (beta testers and
   Master Admins while the feature is in test). Records are Functions-write only. */
"use strict";

const admin = require("firebase-admin");
const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const oidc = require("./floqr-oidc-core");
const access = require("./floqr-studio-access");
const core = require("./sinema-stencil-core");
const renderFns = require("./sinema-render-functions");
const castFns = require("./sinema-cast-functions");
const { __featureServiceHelpers: featureAccess } = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const FLOQR_OIDC_JWT_SECRET = defineSecret("FLOQR_OIDC_JWT_SECRET");
// 120 s and 512 MiB for guide uploads (clip up to 16 MB) and one Luma status poll.
const HTTP_OPTS = { region: "us-central1", cors: false, invoker: "public", timeoutSeconds: 120, memory: "512MiB", secrets: [FLOQR_OIDC_JWT_SECRET, ...renderFns.RENDER_SECRETS] };
const C = Object.freeze({
  grants: "spatialGrantRefs",
  stencils: "sinemaStencils",
  cast: "sinemaCastProfiles",
  castTags: "sinemaCastTags",
  shots: "sinemaShots"
});

function jwtSecret() {
  try {
    return String(FLOQR_OIDC_JWT_SECRET.value() || process.env.FLOQR_OIDC_JWT_SECRET || "").trim();
  } catch (_) {
    return String(process.env.FLOQR_OIDC_JWT_SECRET || "").trim();
  }
}

function applyCors(req, res) {
  const origin = oidc.corsOrigin(req.get("origin") || "", {
    allowLocalhost: process.env.FLOQR_OIDC_ALLOW_LOCALHOST === "1"
  });
  if (origin) {
    res.set("Access-Control-Allow-Origin", origin);
    res.set("Vary", "Origin");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", oidc.STUDIO_ALLOWED_HEADERS);
  }
  return origin;
}

async function ownedByTag(collection, uid, tag) {
  const snap = await db.collection(collection)
    .where("ownerFloqrSubject", "==", uid).where("tag", "==", tag).limit(1).get();
  return snap.empty ? null : snap.docs[0].data();
}

async function listOwned(collection, uid, limit = 100) {
  const snap = await db.collection(collection).where("ownerFloqrSubject", "==", uid).limit(limit).get();
  return snap.docs.map((doc) => doc.data());
}

/** Set a document only when it is new or already owned by the caller. */
async function setOwned(collection, id, uid, row) {
  const ref = db.collection(collection).doc(id);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.data().ownerFloqrSubject !== uid) return false;
    tx.set(ref, row);
    return true;
  });
}

async function loadOwned(collection, idField, uid, id) {
  const clean = oidc.text(id, 80);
  if (!clean) return null;
  const snap = await db.collection(collection).doc(clean).get();
  const row = snap.exists ? snap.data() : null;
  return row && row.ownerFloqrSubject === uid && row[idField] === clean ? row : null;
}

const ACTIONS = {
  async "stencil.save"(uid, data) {
    const grantId = oidc.text(data.grantId, 80);
    const grantSnap = grantId ? await db.collection(C.grants).doc(grantId).get() : null;
    const existing = await ownedByTag(C.stencils, uid, oidc.text(data.tag, 40));
    // The id comes from the caller's own stencil with this tag, or is minted; never from the client.
    const built = core.buildPlaceStencil(grantSnap?.exists ? grantSnap.data() : null, {
      ...data, stencilId: existing?.stencilId || ""
    }, { ownerFloqrSubject: uid });
    if (!built.ok) return [400, { error: built.reason }];
    if (!(await setOwned(C.stencils, built.stencil.stencilId, uid, built.stencil))) return [403, { error: "not_owner" }];
    return [200, { stencil: built.stencil }];
  },
  async "stencil.list"(uid) {
    return [200, { stencils: (await listOwned(C.stencils, uid)).filter((s) => s.status === "active") }];
  },
  async "stencil.archive"(uid, data) {
    const row = await loadOwned(C.stencils, "stencilId", uid, data.stencilId);
    if (!row) return [404, { error: "missing" }];
    await db.collection(C.stencils).doc(row.stencilId).set({ status: "archived", updatedAtMs: Date.now() }, { merge: true });
    return [200, { stencilId: row.stencilId, status: "archived" }];
  },
  async "cast.save"(uid, data) {
    let previous = null;
    if (data.castId) {
      previous = await loadOwned(C.cast, "castId", uid, data.castId);
      if (!previous) return [404, { error: "missing" }];
    } else {
      previous = await ownedByTag(C.cast, uid, oidc.text(data.tag, 60));
      // "New profile" never lands on an existing one that has the same tag.
      if (previous && data.create === true) return [409, { error: "cast_tag_taken", castId: previous.castId }];
    }
    // Built inside the transaction from the stored row, so a racing consent withdrawal
    // or photo upload is never overwritten by a stale copy.
    const id = previous?.castId || "";
    const ref = id ? db.collection(C.cast).doc(id) : null;
    const tag = oidc.text(data.tag, 60);
    // One lock document per (owner, tag), read and written in the transaction, so two
    // concurrent "New profile" saves can never both create a profile with the same tag.
    const lockId = require("crypto").createHash("sha256").update(`${uid}\u0000${tag}`).digest("hex");
    const lockRef = db.collection(C.castTags).doc(lockId);
    const out = await db.runTransaction(async (tx) => {
      const lock = id ? null : await tx.get(lockRef);
      const lockedId = lock?.exists ? String(lock.data().castId || "") : "";
      if (lockedId && data.create === true) return { status: 409, error: "cast_tag_taken", castId: lockedId };
      const docRef = ref || (lockedId ? db.collection(C.cast).doc(lockedId) : null);
      const snap = docRef ? await tx.get(docRef) : null;
      const current = snap?.exists ? snap.data() : null;
      if (current && current.ownerFloqrSubject !== uid) return { status: 403, error: "not_owner" };
      // Consent, age and photos change only through cast.consent / cast.photo.upload
      // (audited, transactional), so a save can neither activate a profile nor drop a photo.
      const fields = { ...data };
      delete fields.consent;
      delete fields.age;
      delete fields.photos;
      delete fields.create;
      // An existing profile keeps its tag; only its name and height change here.
      if (current) fields.tag = current.tag;
      const built = core.buildCastProfile(fields, { ownerFloqrSubject: uid, previous: current });
      if (!built.ok) return { status: 400, error: built.reason };
      tx.set(db.collection(C.cast).doc(built.profile.castId), built.profile);
      if (!current) tx.set(lockRef, { castId: built.profile.castId, ownerFloqrSubject: uid, tag: built.profile.tag, createdAtMs: Date.now() });
      return { profile: built.profile };
    });
    if (out.error) return [out.status, { error: out.error, ...(out.castId ? { castId: out.castId } : {}) }];
    return [200, { profile: out.profile, usable: core.castUsable(out.profile), needs: core.castNeeds(out.profile) }];
  },
  async "cast.list"(uid) {
    let rows = await listOwned(C.cast, uid, 20);
    // Owed storage sweeps (replaced photos or runs, withdrawals) run here too, a few per call.
    if (await castFns.sweepDue(uid, rows)) rows = await listOwned(C.cast, uid, 20);
    return [200, { profiles: rows.map((p) => castFns.withNeeds(p)) }];
  },
  // cast.withdrawConsent and cast.cleanup live in sinema-cast-functions.js.
  async "shot.save"(uid, data) {
    const [stencils, cast] = await Promise.all([listOwned(C.stencils, uid), listOwned(C.cast, uid, 20)]);
    const built = core.buildShotRecord(data, {
      stencilsByTag: new Map(stencils.map((s) => [s.tag, s])),
      castByTag: new Map(cast.map((p) => [p.tag, p]))
    });
    if (!built.ok) return [400, { error: built.reason }];
    let shotId = core.newShotId();
    if (data.shotId) {
      const previous = await loadOwned(C.shots, "shotId", uid, data.shotId);
      if (!previous) return [404, { error: "missing" }];
      shotId = previous.shotId;
    }
    const productionId = oidc.text(data.productionId, 80);
    // Merge inside the transaction: render.start, guide.upload and the render worker write
    // attempts and guide on this document at the same time, and a stale copy must not win.
    const ref = db.collection(C.shots).doc(shotId);
    const row = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() : null;
      if (current && current.ownerFloqrSubject !== uid) return null;
      const merged = core.mergeShotRecord(current, { ...built.shot, shotId });
      const next = { ...merged, ownerFloqrSubject: uid, productionId, updatedAtMs: Date.now() };
      tx.set(ref, next);
      return next;
    });
    if (!row) return [403, { error: "not_owner" }];
    return [200, { shot: row }];
  },
  ...renderFns.RENDER_ACTIONS,
  ...castFns.CAST_ACTIONS
};

exports.sinemaStudioApi = onRequest(HTTP_OPTS, async (req, res) => {
  applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "invalid_request" });
    return;
  }
  const caller = await access.verifyStudioCaller(req, "sinema", {
    secret: jwtSecret(),
    assertFeatureAccess: featureAccess.assertFeatureAccess
  });
  if (!caller.ok) {
    res.status(caller.status).json({ error: caller.error });
    return;
  }
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const handler = ACTIONS[oidc.text(body.action, 40)];
  if (!handler) {
    res.status(400).json({ error: "unknown_action" });
    return;
  }
  try {
    const [status, payload] = await handler(caller.uid, body.data && typeof body.data === "object" ? body.data : {}, caller.auth);
    res.status(status).json(payload);
  } catch (err) {
    console.error("sinemaStudioApi failed", { action: oidc.text(body.action, 40), message: String(err?.message || err).slice(0, 200) });
    res.status(500).json({ error: "server_error" });
  }
});

