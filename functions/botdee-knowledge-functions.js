/* BOT DEE knowledge callables (s3.4.044). Master Admin → Features Mgmt → BOT DEE → Knowledge.
   getBotDeeKnowledgeAdmin          read the six documents (three written here, three from the company websites — Release 3) (any Master Admin)
   processBotDeeKnowledge           save the English original, Gemini corrects + translates (SOS2FA + reason)
   saveBotDeeKnowledgeTranslation   hand-edit one language before approving (SOS2FA + reason)
   approveBotDeeKnowledge           publish the processed version (SOS2FA + reason)
   loadPublishedKnowledge(db)       server-side read for executeBotSession (5-minute cache)
   The documents hold product copy only — no personal data (data classification: public content). */
"use strict";

const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const core = require("./botdee-knowledge-core");
const hv = require("./help-verbiage-core");
const geminiLog = require("./gemini-api-access-log");
const {assertSos2faSession} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const ADMIN_CALL_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const PROCESS_CALL_OPTS = {region: "us-central1", timeoutSeconds: 180, memory: "512MiB", secrets: [GEMINI_API_KEY]};
const REASON_MIN = 8;
const CACHE_MS = 5 * 60 * 1000;

let cache = {rows: null, atMs: 0};

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  console.error("BOT DEE knowledge failed", error?.message || error);
  return new HttpsError("internal", "Could not complete that. Try again.");
}

function docKeyOf(raw) {
  const key = String(raw || "").trim();
  if (!core.DOCS[key]) throw new HttpsError("invalid-argument", "Unknown knowledge document.");
  return key;
}

function assertAdmin(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
}

async function assertChange(request) {
  assertAdmin(request);
  const {email, sessionId} = await assertSos2faSession(request);
  const reason = String(request.data?.reason || "").trim();
  if (reason.length < REASON_MIN) {
    throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`);
  }
  return {email: email || request.auth.token?.email || "", sessionHash: String(sessionId || "").slice(0, 16), reason: reason.slice(0, 500)};
}

function ref(db, docKey) {
  return db.collection(core.COLLECTION).doc(core.DOCS[docKey].docId);
}

/** Admin view: source, every language, status, and whether the approved version is current. */
function adminView(docKey, raw) {
  const doc = core.DOCS[docKey];
  const row = raw || {};
  const source = row.source_en || core.defaultSource(docKey);
  const languages = {};
  core.LANGS.forEach(lang => {
    const value = row[`${doc.prefix}${lang}`];
    languages[lang] = doc.kind === "text" ? String(value || "") : core.formatFeatureLines(value || []);
  });
  const approved = !!row.approvedHash && row.approvedHash === row.processedHash;
  return {
    docKey,
    label: doc.label,
    kind: doc.kind,
    docId: doc.docId,
    prefix: doc.prefix,
    sourceText: doc.kind === "text" ? String(source) : core.formatFeatureLines(source),
    isDefault: !row.source_en,
    languages,
    status: approved ? "approved" : (row.processedHash ? "awaiting-approval" : (row.source_en ? "not-processed" : "built-in")),
    missing: row.missing || [],
    revision: Number(row.revision) || 0,
    processedAtIso: String(row.processedAtIso || ""),
    approvedAtIso: String(row.approvedAtIso || ""),
    approvedByEmail: String(row.approvedByEmail || ""),
    website: doc.website || "",
    siteFetchedAtIso: String(row.siteFetchedAtIso || ""),
    siteUrls: Array.isArray(row.siteUrls) ? row.siteUrls.slice(0, 6) : [],
    refreshedBy: String(row.refreshedBy || ""),
    updatedByEmail: String(row.updatedByEmail || "")
  };
}

exports.getBotDeeKnowledgeAdmin = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    assertAdmin(request);
    const db = getFirestore();
    const docs = {};
    for (const key of Object.keys(core.DOCS)) {
      const snap = await ref(db, key).get();
      docs[key] = adminView(key, snap.exists ? snap.data() : null);
    }
    return {ok: true, docs, langs: core.LANGS, phases: core.PHASES};
  } catch (error) {
    throw asHttps(error);
  }
});

function geminiKey() {
  const fromEnv = String(process.env.GEMINI_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  try {
    return String(GEMINI_API_KEY.value() || "").trim();
  } catch (_) {
    return "";
  }
}

function sourceFromRequest(docKey, data) {
  const doc = core.DOCS[docKey];
  if (doc.kind === "text") {
    const value = core.normalizeSource(docKey, data?.sourceText);
    if (!value) throw new HttpsError("invalid-argument", "Write at least 40 characters.");
    return value;
  }
  const parsed = core.parseFeatureLines(data?.sourceText);
  if (parsed.errors.length) {
    throw new HttpsError("invalid-argument", `Check line ${parsed.errors.slice(0, 5).join(", ")}: use  Name | How it helps | YYYY-MM-DD | Testing, Beta or Live`);
  }
  if (!parsed.items.length) throw new HttpsError("invalid-argument", "Add at least one feature.");
  return parsed.items;
}

exports.processBotDeeKnowledge = onCall(PROCESS_CALL_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const docKey = docKeyOf(request.data?.docKey);
    const doc = core.DOCS[docKey];
    const source = sourceFromRequest(docKey, request.data);
    const db = getFirestore();
    const prevSnap = await ref(db, docKey).get();
    const prev = prevSnap.exists ? prevSnap.data() || {} : {};
    let result;
    let failure = "";
    try {
      result = await core.processSource(docKey, source, {apiKey: geminiKey(), fetchImpl: fetch});
    } catch (error) {
      failure = String(error?.message || error).slice(0, 200);
      if (error?.code === "no-key") throw new HttpsError("failed-precondition", "Gemini is not configured.");
      if (error?.code === "no-english") throw new HttpsError("unavailable", "Gemini could not correct the English. Try again.");
      throw error;
    } finally {
      try {
        await geminiLog.logGeminiApiAccess(db, {
          ok: !failure,
          operation: "botDeeKnowledge",
          model: hv.TEXT_MODEL,
          uid: request.auth.uid,
          email: actor.email,
          failureReason: failure || null,
          details: {docKey, missing: result ? result.missing : null}
        });
      } catch (_) {}
    }
    const nowMs = Date.now();
    const update = {
      source_en: source,
      missing: result.missing,
      processedHash: core.hashOf({source, values: result.values}),
      revision: (Number(prev.revision) || 0) + 1,
      processedAtMs: nowMs,
      processedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: actor.email,
      lastChangeReason: actor.reason,
      sos2faSessionHash: actor.sessionHash,
      updatedAt: FieldValue.serverTimestamp()
    };
    core.LANGS.forEach(lang => {
      update[`${doc.prefix}${lang}`] = result.values[lang] || FieldValue.delete();
    });
    await ref(db, docKey).set(update, {merge: true});
    console.info(JSON.stringify({event: "botdee.knowledge_processed", docKey, actorEmail: actor.email, revision: update.revision, missing: result.missing, reason: actor.reason}));
    const after = await ref(db, docKey).get();
    return {ok: true, doc: adminView(docKey, after.data())};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.saveBotDeeKnowledgeTranslation = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const docKey = docKeyOf(request.data?.docKey);
    const doc = core.DOCS[docKey];
    const lang = String(request.data?.lang || "");
    if (!core.LANGS.includes(lang)) throw new HttpsError("invalid-argument", "Unknown language.");
    const db = getFirestore();
    const snap = await ref(db, docKey).get();
    const prev = snap.exists ? snap.data() || {} : {};
    if (!prev.source_en) throw new HttpsError("failed-precondition", "Process the English original first.");
    let value;
    if (doc.kind === "text") {
      value = core.normalizeSource(docKey, request.data?.text);
      if (!value) throw new HttpsError("invalid-argument", "Write at least 40 characters.");
    } else {
      const parsed = core.parseFeatureLines(request.data?.text);
      // Same features, same order, same dates and phases as the English source; only names and texts change.
      const english = core.normalizeItems(prev.source_en);
      const same = parsed.items.length === english.length && !parsed.errors.length
        && parsed.items.every((item, i) => item.implementedAt === english[i].implementedAt && item.phase === english[i].phase);
      if (!same) throw new HttpsError("invalid-argument", "Keep the same features in the same order, with the English dates and phases.");
      value = parsed.items.map((item, i) => ({...item, id: english[i].id}));
    }
    const values = {};
    core.LANGS.forEach(l => {
      if (prev[`${doc.prefix}${l}`]) values[l] = prev[`${doc.prefix}${l}`];
    });
    values[lang] = value;
    const nowMs = Date.now();
    const update = {
      [`${doc.prefix}${lang}`]: value,
      missing: (prev.missing || []).filter(l => l !== lang),
      // Any hand edit needs a fresh approval.
      processedHash: core.hashOf({source: core.normalizeSource(docKey, prev.source_en), values}),
      revision: (Number(prev.revision) || 0) + 1,
      updatedByUid: request.auth.uid,
      updatedByEmail: actor.email,
      lastChangeReason: actor.reason,
      sos2faSessionHash: actor.sessionHash,
      updatedAtMs: nowMs,
      updatedAt: FieldValue.serverTimestamp()
    };
    await ref(db, docKey).set(update, {merge: true});
    console.info(JSON.stringify({event: "botdee.knowledge_translation_edited", docKey, lang, actorEmail: actor.email, reason: actor.reason}));
    const after = await ref(db, docKey).get();
    return {ok: true, doc: adminView(docKey, after.data())};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.approveBotDeeKnowledge = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const docKey = docKeyOf(request.data?.docKey);
    const db = getFirestore();
    const snap = await ref(db, docKey).get();
    const prev = snap.exists ? snap.data() || {} : {};
    if (!prev.processedHash) throw new HttpsError("failed-precondition", "Nothing to approve yet. Process the English original first.");
    if (prev.approvedHash === prev.processedHash) throw new HttpsError("failed-precondition", "Already approved.");
    const nowMs = Date.now();
    await ref(db, docKey).set({
      // Snapshot: patrons keep exactly this until the next approval, whatever is edited meanwhile.
      approved: core.approvalSnapshot(docKey, prev),
      approvedHash: prev.processedHash,
      approvedAtMs: nowMs,
      approvedAtIso: new Date(nowMs).toISOString(),
      approvedByUid: request.auth.uid,
      approvedByEmail: actor.email,
      approvalReason: actor.reason,
      sos2faSessionHash: actor.sessionHash,
      updatedAt: FieldValue.serverTimestamp()
    }, {merge: true});
    cache = {rows: null, atMs: 0};
    console.info(JSON.stringify({event: "botdee.knowledge_approved", docKey, actorEmail: actor.email, revision: Number(prev.revision) || 0, missing: prev.missing || [], reason: actor.reason}));
    const after = await ref(db, docKey).get();
    return {ok: true, doc: adminView(docKey, after.data())};
  } catch (error) {
    throw asHttps(error);
  }
});

/** {about, botdeeFeatures, floqrFeatures} raw rows (or null) for core.published(). Errors → built-in text. */
async function loadPublishedKnowledge(db, nowMs = Date.now()) {
  if (cache.rows && nowMs - cache.atMs < CACHE_MS) return cache.rows;
  const rows = {};
  try {
    const snaps = await Promise.all(Object.keys(core.DOCS).map(key => ref(db, key).get()));
    Object.keys(core.DOCS).forEach((key, i) => {
      rows[key] = snaps[i].exists ? snaps[i].data() : null;
    });
  } catch (error) {
    console.warn("BOT DEE knowledge read failed", error?.message || error);
    return Object.fromEntries(Object.keys(core.DOCS).map(key => [key, null]));
  }
  cache = {rows, atMs: nowMs};
  return rows;
}

exports.loadPublishedKnowledge = loadPublishedKnowledge;
exports.__test = {adminView, sourceFromRequest};
// Release 3: the company-knowledge refresh (botdee-company-knowledge-functions.js) reuses these checks and writes.
exports.__admin = {assertAdmin, assertChange, adminView, ref, resetCache: () => { cache = {rows: null, atMs: 0}; }};
