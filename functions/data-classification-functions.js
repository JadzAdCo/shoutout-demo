/* Data classification register — Master Admin seed / edit / export log, SOS2FA-gated, on the shared audit chain.
   Design notes: .cursor/rules/design-notes-data-classification.mdc */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const core = require("./data-classification-core");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue} = admin.firestore;

const CALL_OPTS = {region: "us-central1", timeoutSeconds: 60, memory: "256MiB"};

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  if (error?.code === "invalid-argument") return new HttpsError("invalid-argument", error.message);
  console.error("data classification request failed", error?.message || error);
  return new HttpsError("internal", "Data classification request failed. Try again.");
}

function ref(collection) {
  return db.collection(core.COLLECTION).doc(core.docIdFor(collection));
}

function stored(row, request, email, reason, nowMs) {
  const doc = {collection: row.collection, description: row.description, scope: row.scope, classificationLevel: core.deriveLevel(row)};
  core.FLAGS.forEach(key => { doc[key] = row[key] ? 1 : 0; });
  return {
    ...doc,
    retentionDays: row.retentionDays || 0,
    revision: row.revision,
    lastChangeReason: reason,
    updatedAt: FieldValue.serverTimestamp(),
    updatedAtMs: nowMs,
    updatedByUid: request.auth.uid,
    updatedByEmail: email
  };
}

function snapshot(row) {
  const out = {classificationLevel: core.deriveLevel(row), retentionDays: row.retentionDays || 0, revision: row.revision || 0};
  core.FLAGS.forEach(key => { out[key] = row[key] ? 1 : 0; });
  return out;
}

exports.seedDataClassification = onCall(CALL_OPTS, async request => {
  const {email, sessionId} = await audit.assertAdmin(request, "dataClass.seed");
  try {
    const nowMs = Date.now();
    const reason = "Initial seed from packaged classification catalog";
    const created = await db.runTransaction(async tx => {
      const snaps = await Promise.all(core.COLLECTIONS.map(collection => tx.get(ref(collection))));
      const head = await tx.get(audit.headRef());
      const missing = core.COLLECTIONS.filter((_, i) => !snaps[i].exists);
      if (!missing.length) return [];
      missing.forEach(collection => {
        const row = {...core.normalize(collection, null), revision: 1};
        tx.set(ref(collection), stored(row, request, email, reason, nowMs));
      });
      audit.appendChainedAudit(tx, head, audit.auditRecord(request, {
        eventType: "dataClass.seeded",
        target: {type: "dataClassification", id: core.COLLECTION},
        after: {count: missing.length, collections: missing.slice(0, 200)},
        reason,
        sessionId,
        nowMs
      }));
      return missing;
    });
    return {ok: true, created};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.setDataClassification = onCall(CALL_OPTS, async request => {
  const {email, sessionId} = await audit.assertAdmin(request, "dataClass.change");
  try {
    const {collection, next, reason} = core.validateChange(request.data || {});
    const nowMs = Date.now();
    return await db.runTransaction(async tx => {
      const docRef = ref(collection);
      const snap = await tx.get(docRef);
      const head = await tx.get(audit.headRef());
      const before = core.normalize(collection, snap.exists ? snap.data() : null);
      const after = core.normalize(collection, {...next, revision: before.revision + 1});
      const changed = core.diff(before, after);
      if (!changed.length && snap.exists) throw new HttpsError("failed-precondition", "Nothing changed — the collection already has those values.");
      tx.set(docRef, stored(after, request, email, reason, nowMs), {merge: true});
      const eventId = audit.appendChainedAudit(tx, head, audit.auditRecord(request, {
        eventType: "dataClass.changed",
        target: {type: "dataClassification", id: collection},
        before: snapshot(before),
        after: snapshot(after),
        detail: {changed},
        reason,
        sessionId,
        nowMs
      }));
      return {ok: true, eventId, row: snapshot(after), changed};
    });
  } catch (error) {
    throw asHttps(error);
  }
});

/** One SOS2FA-gated save of every row as shown: creates never-saved rows, updates changed ones, one chained audit record. */
exports.saveAllDataClassifications = onCall(CALL_OPTS, async request => {
  const {email, sessionId} = await audit.assertAdmin(request, "dataClass.saveAll");
  try {
    const {next, reason} = core.validateSaveAll(request.data || {});
    const nowMs = Date.now();
    return await db.runTransaction(async tx => {
      const snaps = await Promise.all(core.COLLECTIONS.map(collection => tx.get(ref(collection))));
      const head = await tx.get(audit.headRef());
      const saved = {};
      core.COLLECTIONS.forEach((collection, i) => { if (snaps[i].exists) saved[collection] = snaps[i].data(); });
      const {writes, unchanged} = core.planSaveAll(next, saved);
      if (!writes.length) throw new HttpsError("failed-precondition", "Nothing to save — every row is already saved with these values.");
      const before = {};
      const after = {};
      writes.forEach(write => {
        tx.set(ref(write.collection), stored(write.after, request, email, reason, nowMs), {merge: true});
        if (!write.created) before[core.docIdFor(write.collection)] = snapshot(write.before);
        after[core.docIdFor(write.collection)] = snapshot(write.after);
      });
      const created = writes.filter(write => write.created).map(write => write.collection);
      const changed = writes.filter(write => !write.created).map(write => ({collection: write.collection, fields: write.changed}));
      const eventId = audit.appendChainedAudit(tx, head, audit.auditRecord(request, {
        eventType: "dataClass.savedAll",
        target: {type: "dataClassification", id: core.COLLECTION},
        before,
        after,
        detail: {created, changed, unchangedCount: unchanged.length},
        reason,
        sessionId,
        nowMs
      }));
      return {ok: true, eventId, created, changed: changed.map(row => row.collection), unchanged: unchanged.length};
    });
  } catch (error) {
    throw asHttps(error);
  }
});

// ---- BOT DEE enforcement: the caller's tier is resolved here, never taken from the request. ----

const BOTDEE_CONTENT = require("./botdee-content-classes.json");
const BOTDEE_JOB = "botDeeAccess";
const DENY_LOG_WINDOW_MS = 10 * 60 * 1000;
const DENY_LOG_MAX = 20;
const BOTDEE_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};

/** System reads are allowlisted per job (least privilege); systemJob throws for anything else. */
function systemCollection(collection) {
  core.systemJob(BOTDEE_JOB, collection);
  return db.collection(collection);
}

async function roleFactsFor(auth) {
  if (!auth?.uid) return {signedIn: false};
  const viewer = await audit.viewerFor(auth);
  if (viewer.isMasterAdmin) return {signedIn: true, isMasterAdmin: true};
  const uid = auth.uid;
  const email = String(auth.token?.email || "").trim().toLowerCase();
  const locations = systemCollection("clubLocations");
  const [byUid, byMasterUid, byEmail, assignments, designations, profile] = await Promise.allSettled([
    locations.where("adminUids", "array-contains", uid).limit(40).get(),
    locations.where("masterAdminUids", "array-contains", uid).limit(40).get(),
    email ? locations.where("adminEmails", "array-contains", email).limit(40).get() : Promise.resolve({docs: []}),
    systemCollection("clubAdminAssignments").where("patronUid", "==", uid).limit(40).get(),
    systemCollection("clubEmployeeDesignations").where("workerUid", "==", uid).limit(60).get(),
    systemCollection("users").doc(uid).get()
  ]);
  const docs = result => (result.status === "fulfilled" ? result.value.docs : []);
  const clubAdminClubIds = [
    ...[byUid, byMasterUid, byEmail].flatMap(docs).map(doc => doc.id),
    ...docs(assignments).map(doc => doc.data() || {})
      .filter(row => String(row.status || "").toLowerCase() === "active")
      .map(row => String(row.clubId || row.clubLocationId || ""))
  ].filter(Boolean);
  const electedServiceMember = profile.status === "fulfilled" && profile.value.exists
    && /^(1|true|yes)$/i.test(String((profile.value.data() || {}).IsServiceMember ?? ""));
  return {
    signedIn: true,
    isMasterAdmin: false,
    isServiceMember: electedServiceMember,
    clubAdminClubIds,
    designations: docs(designations).map(doc => {
      const row = doc.data() || {};
      return {clubId: row.clubLocationId || row.clubId || "", status: row.status, rolePermissions: row.rolePermissions, roleElectionType: row.roleElectionType};
    })
  };
}

async function denialLogAllowed(throttleKey, nowMs) {
  const throttleRef = systemCollection("botDeeAccessThrottle").doc(throttleKey);
  return db.runTransaction(async tx => {
    const snap = await tx.get(throttleRef);
    const row = snap.exists ? snap.data() || {} : {};
    const fresh = nowMs - Number(row.windowStartMs || 0) > DENY_LOG_WINDOW_MS;
    const count = fresh ? 0 : Number(row.count || 0);
    if (count >= DENY_LOG_MAX) return false;
    tx.set(throttleRef, {windowStartMs: fresh ? nowMs : Number(row.windowStartMs), count: count + 1, updatedAtMs: nowMs});
    return true;
  });
}

function anonymousThrottleKey(request) {
  const ip = String(request.rawRequest?.headers?.["x-forwarded-for"] || request.rawRequest?.ip || "").split(",")[0].trim();
  return `anon_${require("crypto").createHash("sha256").update(ip || "unknown").digest("hex").slice(0, 32)}`;
}

/** Shared by BOT DEE executeBotSession — same tier facts as getBotDeeAccess. */
exports.__botDeeHelpers = {roleFactsFor, BOTDEE_CONTENT, BOTDEE_OPTS};

exports.getBotDeeAccess = onCall(BOTDEE_OPTS, async request => {
  const sourceIds = core.sanitizeSourceIds(request.data?.sourceIds);
  await audit.assertFeatureAccess(request.auth || null, "botDee", request);
  try {
    const facts = await roleFactsFor(request.auth);
    const {role, clubIds} = core.resolveViewerRole(facts);
    const {allowed, denied} = core.filterContent(sourceIds, BOTDEE_CONTENT, {role: core.resolveHelpRole(facts)});
    const appCheck = request.app ? "verified" : "missing";
    console.info(JSON.stringify({event: "botdee.access", job: BOTDEE_JOB, purpose: core.SYSTEM_JOBS[BOTDEE_JOB].purpose, role, requested: sourceIds.length, denied: denied.length, appCheck}));
    const toLog = core.denialsToLog(denied);
    if (toLog.length) {
      const nowMs = Date.now();
      const key = request.auth?.uid || anonymousThrottleKey(request);
      if (await denialLogAllowed(key, nowMs)) {
        await audit.writeUnchainedAudit(audit.auditRecord(request, {
          role,
          eventType: "botdee.content_denied",
          outcome: "denied",
          target: {type: "botDeeContent", id: toLog[0].id},
          detail: {denied: toLog.slice(0, 20), deniedCount: toLog.length, requested: sourceIds.length, appCheck, surface: "server"},
          nowMs
        }));
      }
    }
    let hasUsedBotDee = 0;
    if (request.auth?.uid) {
      try {
        const threads = require("./bot-dee-thread");
        hasUsedBotDee = await threads.readHasUsedBotDee(request.auth.uid);
      } catch (err) {
        console.warn("BOT DEE hasUsedBotDee read failed", err?.message || err);
        hasUsedBotDee = 0;
      }
    }
    return {
      ok: true,
      role,
      clubCount: clubIds.length,
      allowed,
      denied: denied.map(row => row.id),
      appCheck,
      hasUsedBotDee: hasUsedBotDee === 1 ? 1 : 0
    };
  } catch (error) {
    throw asHttps(error);
  }
});

/** One-release alias — clients still calling getFloqAiAccess until Pages catch up. */
exports.getFloqAiAccess = exports.getBotDeeAccess;
/** One-release alias for executeBotSession helper require. */
exports.__floqAiHelpers = exports.__botDeeHelpers;

exports.logDataClassificationExport = onCall(CALL_OPTS, async request => {
  const {sessionId} = await audit.assertAdmin(request, "dataClass.export");
  try {
    const format = request.data?.format === "json" ? "json" : "csv";
    const rows = Math.min(Math.max(Math.floor(Number(request.data?.rows) || 0), 0), 1000);
    const eventId = await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "dataClass.exported",
      target: {type: "dataClassification", id: core.COLLECTION},
      detail: {format, rows},
      reason: "Register exported for review",
      sessionId,
      nowMs: Date.now()
    }));
    return {ok: true, eventId};
  } catch (error) {
    throw asHttps(error);
  }
});
