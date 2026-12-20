/**
 * Past-event lifecycle for crawl + public venue pages.
 *
 * Policy:
 * - Upcoming events stay on venue/DJ/promoter public "upcoming" rails.
 * - When eventStartIso (or eventDate end-of-day) is in the past, mark
 *   lifecycleStatus="past" — still visible under publicProfileSections.pastEvents
 *   unless explicitly retired/removed.
 * - retirePastCrawledEvents moves past items to lifecycleStatus="retired"
 *   (hidden from public rails, retained for audit) or hard-deletes when asked.
 */

"use strict";

const {toIsoStart} = require("./discovery-crawl-core");
const normalizeGate = require("./discovery-normalize");

const PAGE_SIZE = 300;

function eventStartMs(record = {}) {
  const iso = toIsoStart(record.eventStartIso || record.startsAt || "");
  if (iso) return new Date(iso).getTime();
  const dateOnly = String(record.eventDate || record.proposedDate || record.date || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateOnly)) {
    return new Date(`${dateOnly}T23:59:59.000Z`).getTime();
  }
  return NaN;
}

/**
 * "upcoming" until the event has ended: eventEndIso when set (date-only events end at the
 * end of their local day), else start + 12 h — the same rule as floqr-event-lifecycle.js
 * (patron search, club page) and club-public-feed-core.js (club website feed).
 */
function classifyLifecycle(record = {}, now = Date.now()) {
  const start = eventStartMs(record);
  if (!Number.isFinite(start)) {
    return record.lifecycleStatus || (record.entityKind === "event" || record.proposedDate ? "undated" : "active");
  }
  if (String(record.lifecycleStatus || "") === "retired") return "retired";
  if (String(record.lifecycleStatus || "") === "removed") return "removed";
  let end = normalizeGate.eventEndMs(record);
  if (!Number.isFinite(end)) end = start;
  return end < now ? "past" : "upcoming";
}

/**
 * Walk a whole collection in document-id order, PAGE_SIZE at a time.
 * The old code read only the first N docs by id, so once a collection grew past N
 * the newest past events were never retired or removed.
 */
async function forEachPage(db, collection, handler, {maxDocs = 20000} = {}) {
  let last = null;
  let seen = 0;
  for (;;) {
    let query = db.collection(collection).orderBy(documentIdField()).limit(PAGE_SIZE);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    if (!snap.size) break;
    await handler(snap.docs);
    seen += snap.size;
    last = snap.docs[snap.docs.length - 1];
    if (snap.size < PAGE_SIZE || seen >= maxDocs) break;
  }
  return seen;
}

function documentIdField() {
  try {
    return require("firebase-admin").firestore.FieldPath.documentId();
  } catch (_e) {
    return "__name__";
  }
}

function publicEventVisible(record = {}, section = "upcoming") {
  const life = classifyLifecycle(record);
  if (life === "retired" || life === "removed" || String(record.status || "") === "deleted") return false;
  if (section === "upcoming") return life === "upcoming";
  if (section === "past") return life === "past";
  return false;
}

/**
 * Mark crawler date provenance on a record (human-readable + machine fields).
 */
function stampCrawlerDateSource(record = {}, source = "") {
  const eventStartIso = toIsoStart(record.eventStartIso || `${record.proposedDate || ""}T12:00:00.000Z`);
  return {
    ...record,
    eventStartIso: eventStartIso || record.eventStartIso || "",
    crawlerDateSource: source || record.crawlerDateSource || "manual-or-unknown",
    lifecycleStatus: classifyLifecycle({...record, eventStartIso}),
    dateMarkedByCrawler: true
  };
}

async function markPastInCollection(db, collection, {now = Date.now()} = {}) {
  let marked = 0;
  const scanned = await forEachPage(db, collection, async docs => {
    const batch = db.batch();
    let ops = 0;
    for (const doc of docs) {
      const data = doc.data() || {};
      const life = classifyLifecycle(data, now);
      if (life === "past" && data.lifecycleStatus !== "past") {
        batch.set(doc.ref, {
          lifecycleStatus: "past",
          markedPastAt: new Date().toISOString(),
          updatedAt: adminTimestamp(db)
        }, {merge: true});
        marked += 1;
        ops += 1;
      }
    }
    if (ops) await batch.commit();
  });
  return {collection, marked, scanned};
}

function adminTimestamp(db) {
  try {
    const admin = require("firebase-admin");
    return admin.firestore.FieldValue.serverTimestamp();
  } catch (_e) {
    return new Date();
  }
}

/**
 * Retire or remove past events from events + discovery queue.
 * @param {"retire"|"remove"} mode retire = soft-hide; remove = status deleted
 */
async function retirePastCrawledEvents(db, {
  mode = "retire",
  olderThanHours = 0,
  limit = 0,
  now = Date.now(),
  onRemoved = null
} = {}) {
  const cutoff = now - Math.max(0, Number(olderThanHours) || 0) * 3600 * 1000;
  const collections = ["events", "aiDiscoveryQueue"];
  const summary = {mode, retired: 0, removed: 0, markedPast: 0, scanned: 0};
  const maxChanges = Number(limit) > 0 ? Number(limit) : Infinity;

  for (const collection of collections) {
    summary.scanned += await forEachPage(db, collection, async docs => {
      const batch = db.batch();
      let ops = 0;
      const removedIds = [];
      for (const doc of docs) {
        if (summary.retired + summary.removed >= maxChanges) break;
        const data = doc.data() || {};
        const isEventish = collection === "events"
          || data.entityKind === "event"
          || !!data.eventStartIso
          || !!data.proposedDate
          || !!data.eventDate;
        if (!isEventish) continue;
        const start = eventStartMs(data);
        if (!Number.isFinite(start)) continue;
        // Age is measured from the event's end, so a date-only or long event is never cut short.
        let end = normalizeGate.eventEndMs(data);
        if (!Number.isFinite(end)) end = start;
        if (end >= cutoff) continue;
        const life = classifyLifecycle(data, now);
        if (life === "upcoming") continue;

        if (mode === "remove") {
          if (data.lifecycleStatus === "removed" && data.status === "deleted") continue;
          batch.set(doc.ref, {
            lifecycleStatus: "removed",
            status: "deleted",
            active: false,
            visibility: "hidden",
            removedAt: new Date().toISOString(),
            updatedAt: adminTimestamp(db)
          }, {merge: true});
          summary.removed += 1;
          if (collection === "events") removedIds.push(doc.id);
        } else if (life === "past" || life === "retired") {
          if (data.lifecycleStatus === "retired" || data.lifecycleStatus === "removed") continue;
          batch.set(doc.ref, {
            lifecycleStatus: "retired",
            active: false,
            visibility: collection === "events" ? "past-archive" : data.visibility || "public",
            retiredAt: new Date().toISOString(),
            updatedAt: adminTimestamp(db)
          }, {merge: true});
          summary.retired += 1;
          if (collection === "events") removedIds.push(doc.id);
        } else {
          continue;
        }
        ops += 1;
      }
      if (ops) await batch.commit();
      if (removedIds.length && typeof onRemoved === "function") await onRemoved(removedIds);
    });
  }
  return summary;
}

/** Hide retired / removed events from the search index (aiIndex event_{id} / comedyShow_{id}). */
async function hideRemovedFromSearchIndex(db, eventIds = []) {
  if (!eventIds.length) return 0;
  const refs = eventIds.flatMap(id => ["event", "comedyShow"].map(prefix => db.collection("aiIndex").doc(`${prefix}_${id}`)));
  const snaps = await Promise.all(refs.map(ref => ref.get()));
  const batch = db.batch();
  let ops = 0;
  snaps.forEach((snap, i) => {
    if (!snap.exists) return;
    batch.set(refs[i], {
      visibility: "hidden",
      status: "deleted",
      lifecycleStatus: "removed",
      aiIndexExcluded: true,
      updatedAt: adminTimestamp(db)
    }, {merge: true});
    ops += 1;
  });
  if (ops) await batch.commit();
  return ops;
}

module.exports = {
  eventStartMs,
  classifyLifecycle,
  publicEventVisible,
  stampCrawlerDateSource,
  markPastInCollection,
  retirePastCrawledEvents,
  hideRemovedFromSearchIndex,
  forEachPage
};
