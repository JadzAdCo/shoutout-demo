"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {FieldValue} = admin.firestore;
const {__featureServiceHelpers: audit} = require("./feature-services-functions");
const {assertSos2faSession} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");
const {defineSecret} = require("firebase-functions/params");
const backup = require("./place-backup-core");
const PLACE_BACKUP_SAS_URL = defineSecret("PLACE_BACKUP_SAS_URL");

const REASON_MIN = 8;
const core = require("./smartview-places-core");
const city = require("./botdee-city-tokens");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const CALL_OPTS = {region: "us-central1", timeoutSeconds: 45, memory: "256MiB"};
const COL = core.COLLECTION;

async function loadCatalog() {
  const snap = await db.collection("botDeeCityTokens").limit(400).get();
  const docs = snap.docs.map(doc => ({placeId: doc.id, ...(doc.data() || {})}));
  return city.mergeCatalog(docs);
}

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  return new HttpsError("internal", error?.message || "Request failed.");
}

exports.listSmartViewPlaces = onCall(CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const snap = await db.collection(COL).orderBy("displayName").limit(200).get();
    const rows = snap.docs.map(doc => {
      const data = doc.data() || {};
      return {
        canonicalId: doc.id,
        displayName: data.displayName || doc.id,
        published: data.published === 1 ? 1 : 0,
        aliases: Array.isArray(data.aliases) ? data.aliases.slice(0, 12) : [],
        revision: Number(data.revision || 0)
      };
    });
    return {ok: true, rows};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.getSmartViewPlace = onCall(CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const canonicalId = core.text(request.data?.canonicalId, 64);
    if (!canonicalId) throw new HttpsError("invalid-argument", "canonicalId required.");
    const snap = await db.collection(COL).doc(canonicalId).get();
    if (!snap.exists) return {ok: true, row: null};
    return {ok: true, row: {canonicalId: snap.id, ...(snap.data() || {})}};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.saveSmartViewPlace = onCall(CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters.`);
    }
    const sanitized = core.sanitizePlaceDoc(request.data || {}, request.data?.canonicalId);
    if (!sanitized.ok) throw new HttpsError("invalid-argument", `Invalid place SMARTview fields: ${sanitized.error || "check the values"}.`);
    const ref = db.collection(COL).doc(sanitized.row.canonicalId);
    /* Version check (ADR 0060): a save that names the revision it read is refused if the record moved since. */
    const expectedRaw = request.data?.expectedRevision;
    const expectedRevision = expectedRaw == null || expectedRaw === "" ? null : Number(expectedRaw);
    if (expectedRevision != null && !Number.isInteger(expectedRevision)) {
      throw new HttpsError("invalid-argument", "expectedRevision must be a whole number.");
    }
    const beforeSnap = await ref.get();
    const before = beforeSnap.exists ? beforeSnap.data() : null;
    const nowMs = Date.now();
    const after = {
      ...sanitized.row,
      revision: Number(before && before.revision || 0) + 1,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16),
      updatedAt: FieldValue.serverTimestamp()
    };
    if (before && before.published === 1 && request.data?.published !== 1) {
      after.published = 1;
    }
    await db.runTransaction(async tx => {
      const current = await tx.get(ref);
      const currentRevision = current.exists ? Number(current.data().revision || 0) : 0;
      if (expectedRevision != null && currentRevision !== expectedRevision) {
        throw new HttpsError("failed-precondition",
          `This place was saved by someone else (revision ${currentRevision}, you had ${expectedRevision}). Reload it and make your change again.`);
      }
      after.revision = currentRevision + 1;
      tx.set(ref, after, {merge: true});
    });
    await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "smartview.place_saved",
      outcome: "success",
      targetType: COL,
      targetId: after.canonicalId,
      before,
      after: {canonicalId: after.canonicalId, published: after.published, displayName: after.displayName},
      reason: after.lastChangeReason
    }));
    return {ok: true, row: after};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.publishSmartViewPlace = onCall(CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters.`);
    }
    const canonicalId = core.text(request.data?.canonicalId, 64);
    if (!canonicalId) throw new HttpsError("invalid-argument", "canonicalId required.");
    const ref = db.collection(COL).doc(canonicalId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError("failed-precondition", "Save the place draft first.");
    const before = snap.data() || {};
    const nowMs = Date.now();
    const after = {
      ...before,
      published: 1,
      revision: Number(before.revision || 0) + 1,
      publishedAtMs: nowMs,
      publishedAtIso: new Date(nowMs).toISOString(),
      publishedByUid: request.auth.uid,
      publishedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16),
      updatedAt: FieldValue.serverTimestamp()
    };
    await ref.set(after, {merge: true});
    await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "smartview.place_published",
      outcome: "success",
      targetType: COL,
      targetId: canonicalId,
      before: {published: before.published},
      after: {published: 1},
      reason: after.lastChangeReason
    }));
    return {ok: true, row: after};
  } catch (error) {
    throw asHttps(error);
  }
});

/* ADR 0060 Phase 2: convert the old free-text fields of every place to the typed lists.
   Dry run by default: it returns what would be written and the lines a person should look at.
   Apply adds the typed lists next to the old fields (which stay as they are) and needs the flags acknowledged. */
exports.convertSmartViewPlaces = onCall({...CALL_OPTS, timeoutSeconds: 120}, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters.`);
    const apply = request.data?.apply === true;
    const acknowledge = request.data?.acknowledgeFlags === true;
    const only = Array.isArray(request.data?.only) ? request.data.only.map(v => core.text(v, 64)).filter(Boolean).slice(0, 100) : null;
    const snap = await db.collection(COL).limit(500).get();
    const report = [];
    for (const doc of snap.docs) {
      if (only && !only.includes(doc.id)) continue;
      const row = doc.data() || {};
      if (row.schemaV === core.SCHEMA_V) { report.push({canonicalId: doc.id, status: "already_typed", flags: []}); continue; }
      const converted = core.convertToTyped(row);
      const checked = core.sanitizePlaceDoc({...row, ...converted.fields, canonicalId: doc.id}, doc.id);
      if (!checked.ok) { report.push({canonicalId: doc.id, status: "refused", error: checked.error, flags: converted.flags}); continue; }
      const entry = {canonicalId: doc.id, status: "would_convert", flags: converted.flags,
        counts: Object.fromEntries(Object.entries(converted.fields).map(([k, v]) => [k, v.length]))};
      if (!apply) entry.preview = converted.fields;
      if (apply) {
        if (converted.flags.length && !acknowledge) {
          entry.status = "needs_review";
        } else {
          const nowMs = Date.now();
          const patch = {
            schemaV: core.SCHEMA_V,
            ...checked.row,
            revision: Number(row.revision || 0) + 1,
            updatedAtMs: nowMs,
            updatedAtIso: new Date(nowMs).toISOString(),
            updatedByUid: request.auth.uid,
            updatedByEmail: email || request.auth.token?.email || "",
            lastChangeReason: `Typed fields conversion: ${reason}`.slice(0, 500),
            sos2faSessionHash: String(sessionId || "").slice(0, 16),
            updatedAt: FieldValue.serverTimestamp()
          };
          /* Only the typed lists are added. The old fields, the published flag and the backgrounds stay as they are. */
          const typedOnly = {schemaV: patch.schemaV, things: patch.things, security: patch.security, commute: patch.commute, venues: patch.venues,
            revision: patch.revision, updatedAtMs: patch.updatedAtMs, updatedAtIso: patch.updatedAtIso, updatedByUid: patch.updatedByUid,
            updatedByEmail: patch.updatedByEmail, lastChangeReason: patch.lastChangeReason, sos2faSessionHash: patch.sos2faSessionHash, updatedAt: patch.updatedAt};
          await doc.ref.set(typedOnly, {merge: true});
          await audit.writeChainedAudit(audit.auditRecord(request, {
            eventType: "smartview.place_converted",
            outcome: "success",
            targetType: COL,
            targetId: doc.id,
            before: {schemaV: row.schemaV || 1},
            after: {schemaV: core.SCHEMA_V, counts: entry.counts, flags: converted.flags.length},
            reason: patch.lastChangeReason
          }));
          entry.status = "converted";
        }
      }
      report.push(entry);
    }
    return {ok: true, apply, report};
  } catch (error) {
    throw asHttps(error);
  }
});

/* ADR 0060 Phase 0: dated JSON backup of every place record, its look and the city catalog, written to a private Azure Blob container. */
exports.backupSmartViewPlaces = onCall({...CALL_OPTS, timeoutSeconds: 120, memory: "512MiB", secrets: [PLACE_BACKUP_SAS_URL]}, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters.`);
    const target = PLACE_BACKUP_SAS_URL.value();
    if (!backup.isConfigured(target)) {
      throw new HttpsError("failed-precondition", "The Azure backup location is not connected yet.");
    }
    const dump = async (name, limit, filter) => {
      const snap = await db.collection(name).limit(limit).get();
      return snap.docs.filter(doc => !filter || filter(doc.id)).map(doc => ({id: doc.id, data: doc.data() || {}}));
    };
    const places = await dump(COL, 500);
    const looks = await dump("smartVisualOverrides", 500, id => id.startsWith("placeSmartView"));
    const catalog = await dump("botDeeCityTokens", 500);
    const nowMs = Date.now();
    const out = backup.serialise(backup.buildSnapshot({places, looks, catalog, nowMs, by: email || ""}));
    const name = backup.backupName(nowMs);
    try {
      await backup.upload(target, name, out.body);
    } catch (error) {
      throw new HttpsError("unavailable", `The backup could not be written (${String(error.message || "").replace(/[^a-z0-9_]/gi, "")}).`);
    }
    await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "smartview.place_backup",
      outcome: "success",
      targetType: COL,
      targetId: name,
      after: {places: places.length, looks: looks.length, catalog: catalog.length, bytes: out.bytes, sha256: out.sha256},
      reason
    }));
    return {ok: true, name, counts: {places: places.length, looks: looks.length, catalog: catalog.length}, bytes: out.bytes, sha256: out.sha256, keepDays: backup.KEEP_DAYS};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.__smartViewPlacesHelpers = {
  loadCatalog,
  loadPublishedPlaceDoc: async canonicalId => {
    const id = core.text(canonicalId, 64);
    if (!id) return null;
    const snap = await db.collection(COL).doc(id).get();
    if (!snap.exists) return null;
    const slice = core.publicPatronSlice({canonicalId: snap.id, ...(snap.data() || {})});
    return slice;
  }
};