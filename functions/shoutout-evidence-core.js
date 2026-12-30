/* ShoutOut evidence log: pure logic. I/O: ./shoutout-evidence-functions.js. ADR: docs/adr/0055-shoutout-evidence-log.md.
 * Each event is up to three records with the same id:
 *   shoutoutEvidence         what happened, linked to the entry before it by hash. No name, contact, message text or IP.
 *   shoutoutEvidenceDetails  who, and what was said (7 years; 12 months for a free ShoutOut, ADR 0059)
 *   shoutoutEvidenceSources  IP address and browser (12 months)
 * The first record holds a salted hash of the other two, so they can be deleted on time without breaking the chain. */
"use strict";

const crypto = require("node:crypto");
const {canonicalJson, chainHash, verifyChain, GENESIS_HASH} = require("./feature-services-core");

const EVIDENCE = "shoutoutEvidence";
const DETAILS = "shoutoutEvidenceDetails";
const SOURCES = "shoutoutEvidenceSources";
const HEAD = "shoutoutEvidenceHead";

const EVIDENCE_YEARS = 7;
const IP_MONTHS = 12;
const FREE_MONTHS = 12;
const AFTER_ACCOUNT_DELETION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Every field that changes what people see on the board. */
const CONTENT_FIELDS = Object.freeze([
  "mainText", "subText", "template", "jerseyPatronName", "jerseyName", "jerseyTeamLabel",
  "mediaUrl", "mediaStoragePath", "mediaType", "backgroundUrl", "clubLocationId"
]);
const STATE_FIELDS = Object.freeze(["status", "paymentStatus"]);
const IP_FIELDS = Object.freeze(["clientIp", "ipSource", "submitterIp", "actorIp"]);
const SESSION_EVENTS = Object.freeze(["submitted", "saved", "edited", "cancelled", "approved", "rejected", "reset"]);

function text(value, max = 240) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function addMonths(ms, months) {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.getTime();
}

const evidenceUntil = ms => addMonths(ms, EVIDENCE_YEARS * 12);
const ipUntil = ms => addMonths(ms, IP_MONTHS);

function contentOf(data = {}) {
  return Object.fromEntries(CONTENT_FIELDS.map(key => [key, text(data?.[key], 2000)]));
}

/** Full SHA-256 of everything shown on the board. */
function contentFingerprint(data = {}) {
  return sha256(canonicalJson(contentOf(data)));
}

/** What a write to shoutouts/{id} means, or null when nothing worth recording changed. */
function describeChange(before, after) {
  if (!before && !after) return null;
  if (!after) return {action: "deleted", changed: [], statusFrom: text(before.status, 40), statusTo: ""};
  const status = text(after.status, 40).toLowerCase();
  if (!before) return {action: status === "saved" || status === "draft" ? "saved" : "submitted", changed: [], statusFrom: "", statusTo: status};
  const changed = [...CONTENT_FIELDS, ...STATE_FIELDS].filter(key => text(before[key], 2000) !== text(after[key], 2000));
  if (!changed.length) return null;
  const statusFrom = text(before.status, 40).toLowerCase();
  const edited = changed.some(key => CONTENT_FIELDS.includes(key));
  const action = statusFrom !== status ? (status || "status-cleared") : edited ? "edited" : "payment-updated";
  return {action, changed, statusFrom, statusTo: status};
}

/** Who Firestore says made the write. A signed-in person's write carries their uid; server code carries a service account. */
function writerOf(event = {}) {
  const authType = text(event.authType, 40) || "unknown";
  const authId = text(event.authId, 200);
  if (authType === "service_account") return {type: "server", uid: "", confirmed: true, authType};
  if (authType === "system") return {type: "system", uid: "", confirmed: true, authType};
  if (authId && authType !== "unauthenticated") return {type: "person", uid: authId, confirmed: true, authType};
  return {type: "unknown", uid: "", confirmed: false, authType};
}

/** The person the record itself names for this action, kept beside the confirmed writer so a mismatch shows. */
function namedActor(action, data = {}) {
  if (action === "approved") return text(data.approvedByUid, 128);
  if (action === "rejected") return text(data.rejectedByUid, 128);
  if (["submitted", "saved", "edited", "cancelled", "canceled", "pending"].includes(action)) return text(data.submittedByUid, 128);
  return "";
}

function hasIp(data = {}) {
  return IP_FIELDS.some(key => key in (data || {})) || !!data?.receipt?.clientIp;
}

function seal(nonce, body) {
  return sha256(`${nonce}\n${canonicalJson(body)}`);
}

function entryId(eventKey) {
  return sha256(String(eventKey)).slice(0, 40);
}

/** Splits one event into its records. `prev` is the head of the chain ({hash, seq}) or null. */
function buildEntry(input = {}, prev = null, {nowMs = Date.now(), randomBytes = crypto.randomBytes} = {}) {
  const eventId = entryId(input.eventKey);
  const actor = input.actor || {};
  const shoutoutId = text(input.shoutoutId, 160);
  const details = {
    ownerUid: text(input.ownerUid, 128),
    actorUid: text(actor.uid, 128),
    actorEmail: text(actor.email, 200).toLowerCase(),
    actorPhone: text(actor.phone, 40),
    namedActorUid: text(input.namedActorUid, 128),
    signInMethod: text(actor.signInMethod, 120),
    signedInAtMs: Number(actor.signedInAtMs) || 0,
    messageId: text(input.messageId, 80),
    reason: text(input.reason, 500),
    content: input.content ? contentOf(input.content) : null
  };
  const detailsNonce = randomBytes(16).toString("hex");
  const ip = text(input.ip, 80);
  const browser = text(input.browser, 300);
  const source = ip || browser ? {ip, browser} : null;
  const sourceNonce = source ? randomBytes(16).toString("hex") : "";
  const body = {
    eventId,
    seq: Number(prev?.seq || 0) + 1,
    prevHash: prev?.hash || GENESIS_HASH,
    shoutoutId,
    referenceNumber: text(input.referenceNumber, 80),
    clubLocationId: text(input.clubLocationId, 120),
    kind: text(input.kind, 20) || "change",
    action: text(input.action, 60),
    outcome: "success",
    statusFrom: text(input.statusFrom, 40),
    statusTo: text(input.statusTo, 40),
    changed: (input.changed || []).map(key => text(key, 60)),
    actorType: text(actor.type, 20) || "unknown",
    actorConfirmed: actor.confirmed === true,
    actorAuthType: text(actor.authType, 40),
    contentSha256: input.content ? contentFingerprint(input.content) : "",
    mediaSha256: text(input.media?.sha256, 64),
    mediaBytes: Number(input.media?.bytes) || 0,
    mediaNote: text(input.media?.note, 80),
    detailsSeal: seal(detailsNonce, details),
    sourceSeal: source ? seal(sourceNonce, source) : "",
    occurredAtMs: Number(input.occurredAtMs) || nowMs,
    recordedAtMs: nowMs,
    retainUntilMs: evidenceUntil(nowMs)
  };
  return {
    eventId,
    entry: {...body, hash: chainHash(body.prevHash, body)},
    details: {shoutoutId, nonce: detailsNonce, recordedAtMs: nowMs, retainUntilMs: input.free === true ? addMonths(nowMs, FREE_MONTHS) : evidenceUntil(nowMs), ...details},
    source: source ? {shoutoutId, nonce: sourceNonce, recordedAtMs: nowMs, retainUntilMs: ipUntil(nowMs), personUid: details.actorUid, ...source} : null
  };
}

/** An entry without the two fields that are kept outside the hash. */
function hashedPart(row = {}) {
  const {expireAt, held, ...rest} = row;
  return rest;
}

function entryIntact(row = {}) {
  const {hash, ...body} = hashedPart(row);
  return !!hash && chainHash(body.prevHash, body) === hash;
}

function detailsBody(row = {}) {
  const {shoutoutId, nonce, recordedAtMs, retainUntilMs, expireAt, held, ...body} = row;
  return body;
}

/** "ok", "changed" or "deleted" for each record of one event ("none" when it never had a source). */
function checkEntry(entry, details, source) {
  return {
    entry: entryIntact(entry) ? "ok" : "changed",
    details: !details ? "deleted" : seal(details.nonce, detailsBody(details)) === entry.detailsSeal ? "ok" : "changed",
    source: !entry.sourceSeal ? "none" : !source ? "deleted"
      : seal(source.nonce, {ip: source.ip, browser: source.browser}) === entry.sourceSeal ? "ok" : "changed"
  };
}

/** Checks a run of entries, oldest first. With `head`, the last entry must also be the newest one written. */
function verifyRun(rowsAscending = [], head = null) {
  const result = verifyChain(rowsAscending.map(hashedPart));
  if (!result.ok || !head) return result;
  const last = rowsAscending[rowsAscending.length - 1];
  if (!last) return Number(head.seq) > 0 ? {...result, ok: false, issue: "missing"} : result;
  if (last.hash !== head.hash || Number(last.seq) !== Number(head.seq)) return {...result, ok: false, brokenAt: last.eventId, issue: "head"};
  return result;
}

module.exports = {
  EVIDENCE, DETAILS, SOURCES, HEAD, EVIDENCE_YEARS, IP_MONTHS, AFTER_ACCOUNT_DELETION_DAYS, DAY_MS,
  CONTENT_FIELDS, IP_FIELDS, SESSION_EVENTS, text, addMonths, evidenceUntil, ipUntil, contentOf, contentFingerprint,
  describeChange, writerOf, namedActor, hasIp, entryId, buildEntry, entryIntact, checkEntry, verifyRun
};
