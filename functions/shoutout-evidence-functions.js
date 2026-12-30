/* ShoutOut evidence log: who posted, changed, approved or removed each ShoutOut, what it said and when.
 * Server-written and add-only. Logic: ./shoutout-evidence-core.js. ADR: docs/adr/0055-shoutout-evidence-log.md.
 * Recording never blocks a ShoutOut: callers use tryRecord, and the Firestore trigger retries on its own. */
"use strict";

const crypto = require("node:crypto");
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {onDocumentWrittenWithAuthContext} = require("firebase-functions/v2/firestore");
const core = require("./shoutout-evidence-core");
const {trustedClientIp} = require("./trusted-client-ip");
const {isServerAdminAuth} = require("./admin-trust");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue, Timestamp} = admin.firestore;
const {text} = core;

const COMPLIANCE = "shoutoutComplianceLogs";
const META = "shoutoutComplianceMeta";
const RETRY_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_MEDIA_BYTES = 60 * 1024 * 1024;
const CHECK_LIMIT = 5000;

const expiry = (row, held) => (held ? {held: true} : {expireAt: Timestamp.fromMillis(row.retainUntilMs)});

/** Adds one event to the chain. Safe to repeat: the same eventKey is written once. Returns the event id. */
async function record(input) {
  const id = core.entryId(input.eventKey);
  const ref = db.collection(core.EVIDENCE).doc(id);
  const headRef = db.collection(core.HEAD).doc("current");
  const complianceRef = db.collection(COMPLIANCE).doc(text(input.shoutoutId, 120) || "none");
  const written = await db.runTransaction(async tx => {
    const [existing, head, compliance] = await tx.getAll(ref, headRef, complianceRef);
    if (existing.exists) return null;
    const held = compliance.exists && compliance.data()?.legalHold === true;
    const built = core.buildEntry(input, head.exists ? head.data() : null);
    tx.create(ref, {...built.entry, ...expiry(built.entry, held)});
    tx.set(db.collection(core.DETAILS).doc(id), {...built.details, ...expiry(built.details, held)});
    if (built.source) tx.set(db.collection(core.SOURCES).doc(id), {...built.source, ...expiry(built.source, held)});
    tx.set(headRef, {hash: built.entry.hash, seq: built.entry.seq, eventId: id, updatedAtMs: built.entry.recordedAtMs});
    return built.entry;
  });
  // A copy of each link outside the database, so the stored chain can be compared with it.
  if (written) console.info("shoutoutEvidence link", {seq: written.seq, hash: written.hash});
  return id;
}

/** For callers in the middle of a ShoutOut: a logging problem is reported, never passed on. */
async function tryRecord(input) {
  try {
    return await record(input);
  } catch (error) {
    console.error("shoutoutEvidence write failed", {action: input?.action, shoutoutId: input?.shoutoutId, message: error?.message || String(error)});
    return "";
  }
}

/** The signed-in person behind a callable request, from their verified token. */
function actorFromRequest(request) {
  const token = request?.auth?.token || {};
  return {
    type: "person",
    uid: request?.auth?.uid || "",
    confirmed: !!request?.auth?.uid,
    authType: "callable",
    email: token.email,
    phone: token.phone_number,
    signInMethod: token.firebase?.sign_in_provider,
    signedInAtMs: Number(token.auth_time || 0) * 1000
  };
}

function requestSource(request) {
  return {ip: trustedClientIp(request), browser: String(request?.rawRequest?.headers?.["user-agent"] || "")};
}

/** A person's own request about a ShoutOut: who they are signed in as, and the address our server saw. */
function sessionInput(request, {shoutoutId, action, data = {}, eventKey = ""}) {
  const bucket = Math.floor(Date.now() / (10 * 60 * 1000));
  return {
    eventKey: eventKey || `session|${shoutoutId}|${action}|${request.auth.uid}|${bucket}`,
    shoutoutId,
    kind: "session",
    action,
    free: data.freeShoutout === true,
    referenceNumber: data.referenceNumber,
    clubLocationId: data.clubLocationId,
    ownerUid: data.submittedByUid || data.ownerUid,
    statusTo: data.status,
    content: data.mainText || data.template ? data : null,
    actor: actorFromRequest(request),
    ...requestSource(request)
  };
}

function recordSession(request, details) {
  return tryRecord(sessionInput(request, details));
}

/** SHA-256 of the uploaded photo or video itself, so the file shown can be matched later. */
async function mediaFingerprint(data = {}) {
  const path = text(data.mediaStoragePath, 500);
  if (!path) return data.mediaUrl ? {note: "linked media, not uploaded"} : null;
  if (!path.startsWith("shoutouts/")) return {note: "outside the ShoutOut folder"};
  try {
    const file = admin.storage().bucket().file(path);
    const [meta] = await file.getMetadata();
    const bytes = Number(meta.size) || 0;
    if (bytes > MAX_MEDIA_BYTES) return {bytes, note: "too large to fingerprint"};
    const hash = crypto.createHash("sha256");
    for await (const chunk of file.createReadStream()) hash.update(chunk);
    return {sha256: hash.digest("hex"), bytes};
  } catch (error) {
    return {note: Number(error?.code) === 404 ? "file not found" : "could not read the file"};
  }
}

/** Contact and sign-in methods on the account at the time, so the entry still says who after a profile change. */
async function accountOf(uid) {
  if (!uid) return {};
  try {
    const user = await admin.auth().getUser(uid);
    return {email: user.email, phone: user.phoneNumber, signInMethod: (user.providerData || []).map(row => row.providerId).join(",")};
  } catch (_error) {
    return {};
  }
}

/** IP addresses are kept only in the evidence log, so any left on a ShoutOut are taken off. */
async function removeIp(ref, data) {
  const patch = Object.fromEntries(core.IP_FIELDS.filter(key => key in data).map(key => [key, FieldValue.delete()]));
  if (data.receipt?.clientIp) patch["receipt.clientIp"] = FieldValue.delete();
  if (Object.keys(patch).length) await ref.update(patch);
}

async function handleShoutoutWrite(event) {
  const beforeSnap = event.data?.before;
  const afterSnap = event.data?.after;
  const before = beforeSnap?.exists ? beforeSnap.data() || {} : null;
  const after = afterSnap?.exists ? afterSnap.data() || {} : null;
  const occurredAtMs = Date.parse(event.time || "") || Date.now();
  const change = core.describeChange(before, after);
  if (change) {
    const data = after || before;
    const writer = core.writerOf(event);
    const free = data.freeShoutout === true; // set only by our server; the database rules stop anyone else
    const mediaChanged = !before || ["mediaStoragePath", "mediaUrl"].some(key => change.changed.includes(key));
    try {
      await record({
        eventKey: `write|${event.id}`,
        occurredAtMs,
        shoutoutId: event.params.shoutoutId,
        kind: "change",
        ...change,
        referenceNumber: data.referenceNumber,
        clubLocationId: data.clubLocationId,
        free,
        ownerUid: data.submittedByUid,
        namedActorUid: core.namedActor(change.action, data),
        content: free && change.action === "deleted" ? null : data, // a free one is deleted when its 12 months end
        media: after && mediaChanged ? await mediaFingerprint(data) : null,
        actor: {...writer, ...(await accountOf(writer.uid))}
      });
    } catch (error) {
      console.error("shoutoutEvidence write failed", {eventId: event.id, action: change.action, message: error?.message || String(error)});
      if (Date.now() - occurredAtMs < RETRY_WINDOW_MS) throw error;
    }
  }
  if (after && core.hasIp(after)) {
    await removeIp(afterSnap.ref, after).catch(error => {
      if (Number(error?.code) !== 5) throw error; // 5: the ShoutOut was deleted meanwhile
    });
  }
}

const onShoutoutEvidenceWrite = onDocumentWrittenWithAuthContext({
  document: "shoutouts/{shoutoutId}",
  region: "us-central1",
  memory: "512MiB",
  timeoutSeconds: 120,
  retry: true
}, handleShoutoutWrite);

function requireMaster(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin access is required.");
}

async function rowsFor(collection, shoutoutId) {
  const snap = await db.collection(collection).where("shoutoutId", "==", shoutoutId).limit(500).get();
  return new Map(snap.docs.map(doc => [doc.id, doc.data() || {}]));
}

/** Master Admin: every entry for one ShoutOut, whether each is unchanged, and the last check of the whole log. Opening it is logged. */
const getShoutoutEvidence = onCall({region: "us-central1", memory: "512MiB"}, async (request) => {
  requireMaster(request);
  const shoutoutId = text(request.data?.shoutoutId, 160);
  if (!shoutoutId) throw new HttpsError("invalid-argument", "shoutoutId is required.");
  const [entries, details, sources, meta] = await Promise.all([
    rowsFor(core.EVIDENCE, shoutoutId), rowsFor(core.DETAILS, shoutoutId), rowsFor(core.SOURCES, shoutoutId),
    db.collection(META).doc("evidence").get()
  ]);
  // No log of the viewing, no viewing.
  await record({...sessionInput(request, {shoutoutId, action: "evidence_viewed"}), kind: "access"});
  const rows = [...entries.values()].sort((a, b) => a.seq - b.seq).map(entry => {
    const d = details.get(entry.eventId);
    const s = sources.get(entry.eventId);
    return {
      eventId: entry.eventId, seq: entry.seq, kind: entry.kind, action: entry.action,
      occurredAtMs: entry.occurredAtMs, recordedAtMs: entry.recordedAtMs,
      statusFrom: entry.statusFrom, statusTo: entry.statusTo, changed: entry.changed,
      actorType: entry.actorType, actorConfirmed: entry.actorConfirmed,
      actorUid: d?.actorUid || "", actorEmail: d?.actorEmail || "", actorPhone: d?.actorPhone || "",
      namedActorUid: d?.namedActorUid || "", signInMethod: d?.signInMethod || "", messageId: d?.messageId || "", reason: d?.reason || "",
      mainText: d?.content?.mainText || "", subText: d?.content?.subText || "",
      contentSha256: entry.contentSha256, mediaSha256: entry.mediaSha256, mediaNote: entry.mediaNote,
      ip: s?.ip || "", browser: s?.browser || "",
      check: core.checkEntry(entry, d, s)
    };
  });
  return {ok: true, shoutoutId, rows, wholeLog: meta.exists ? meta.data() : null};
});

/** Master Admin: keep everything about one ShoutOut past its end date, or let it go again. */
const setShoutoutLegalHold = onCall({region: "us-central1", memory: "512MiB"}, async (request) => {
  requireMaster(request);
  const shoutoutId = text(request.data?.shoutoutId, 120);
  const hold = request.data?.hold === true;
  const reason = text(request.data?.reason, 500);
  if (!shoutoutId) throw new HttpsError("invalid-argument", "shoutoutId is required.");
  if (reason.length < 8) throw new HttpsError("invalid-argument", "Give a reason of at least 8 characters.");
  const ref = db.collection(COMPLIANCE).doc(shoutoutId);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "No record of this ShoutOut.");
  await ref.update({legalHold: hold, updatedAt: FieldValue.serverTimestamp()});
  await record({...sessionInput(request, {shoutoutId, action: hold ? "hold_on" : "hold_off"}), kind: "hold", reason});
  let count = 0;
  for (const collection of [core.EVIDENCE, core.DETAILS, core.SOURCES]) {
    const writer = db.bulkWriter();
    const snap = await db.collection(collection).where("shoutoutId", "==", shoutoutId).get();
    snap.docs.forEach(doc => {
      const until = Timestamp.fromMillis(Number(doc.data().retainUntilMs) || Date.now());
      writer.update(doc.ref, hold ? {held: true, expireAt: FieldValue.delete()} : {held: FieldValue.delete(), expireAt: until});
      count += 1;
    });
    await writer.close();
  }
  return {ok: true, shoutoutId, legalHold: hold, records: count};
});

/** Reads the newest entries of the chain and says whether every link holds. */
async function checkWholeLog(nowMs = Date.now()) {
  const {head, rows} = await db.runTransaction(async tx => {
    const headSnap = await tx.get(db.collection(core.HEAD).doc("current"));
    const snap = await tx.get(db.collection(core.EVIDENCE).orderBy("seq", "desc").limit(CHECK_LIMIT));
    return {head: headSnap.exists ? headSnap.data() : null, rows: snap.docs.map(doc => doc.data() || {}).reverse()};
  }, {readOnly: true});
  // Entries near their end date are being deleted by design, so they are left out.
  const kept = rows.filter(row => Number(row.retainUntilMs) > nowMs + 30 * core.DAY_MS);
  const result = core.verifyRun(kept, head);
  const status = {ok: result.ok, checked: result.checked, issue: result.issue || "", brokenAt: result.brokenAt || "", headSeq: Number(head?.seq || 0), checkedAtMs: nowMs};
  await db.collection(META).doc("evidence").set(status);
  if (!result.ok) console.error("shoutoutEvidence chain check FAILED", status);
  return status;
}

/** Takes IP addresses off older records, where this log now keeps them. */
async function clearOldIps(nowMs = Date.now()) {
  const out = {shoutouts: 0, history: 0, compliance: 0};
  const shoutouts = await db.collection("shoutouts").where("clientIp", ">", "").limit(300).get();
  for (const doc of shoutouts.docs) {
    await removeIp(doc.ref, doc.data() || {});
    out.shoutouts += 1;
  }
  const history = await db.collection("shoutoutAudit").where("clientIp", ">", "").limit(300).get();
  for (const doc of history.docs) {
    await removeIp(doc.ref, doc.data() || {});
    out.history += 1;
  }
  // Addresses from before this log stay in the Master Admin record until they are 12 months old.
  const cutoff = core.addMonths(nowMs, -core.IP_MONTHS);
  const old = await db.collection(COMPLIANCE).where("eventAtMs", "<=", cutoff).orderBy("eventAtMs", "desc").limit(500).get();
  for (const doc of old.docs) {
    const row = doc.data() || {};
    if (!row.clientIp || row.legalHold) continue;
    await doc.ref.update({clientIp: "", ipSource: "", searchBlob: text(row.searchBlob, 2000).split(String(row.clientIp).toLowerCase()).join("").trim()});
    out.compliance += 1;
  }
  return out;
}

const checkShoutoutEvidence = onSchedule({
  region: "us-central1",
  schedule: "every 24 hours",
  timeZone: "America/New_York",
  timeoutSeconds: 300,
  memory: "512MiB"
}, async () => {
  const status = await checkWholeLog();
  const cleared = await clearOldIps();
  console.info("checkShoutoutEvidence", {...status, cleared});
});

module.exports = {
  record, tryRecord, recordSession, handleShoutoutWrite, checkWholeLog, clearOldIps,
  onShoutoutEvidenceWrite, getShoutoutEvidence, setShoutoutLegalHold, checkShoutoutEvidence
};
