/* ShoutOut evidence log and a person's data requests. Called by privacy-dsar-functions.js. ADR: docs/adr/0055-shoutout-evidence-log.md.
 *   exportEvidence(db, uid)            what the log holds about this person; other people's identities are left out
 *   eraseEvidence(db, Timestamp, uid)  after account deletion the who, the words and the IP address go within 90 days
 *                                      (sooner if they were due sooner), unless a legal hold applies.
 * The hash-linked entries hold no name, contact, text or IP and stay for their 7 years. */
"use strict";

const core = require("./shoutout-evidence-core");

const PAGE = 400;
const MAX_PAGES = 25;

async function allWhere(db, collection, field, uid) {
  const out = [];
  let last = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    let q = db.collection(collection).where(field, "==", uid).limit(PAGE);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    out.push(...snap.docs);
    if (snap.docs.length < PAGE) return out;
    last = snap.docs[snap.docs.length - 1];
  }
  throw new Error(`more than ${PAGE * MAX_PAGES} ${collection} rows`);
}

/** Records about this person: what they did, and what was done to their ShoutOuts. */
async function detailsFor(db, uid) {
  const byId = new Map();
  for (const field of ["actorUid", "ownerUid"]) {
    for (const doc of await allWhere(db, core.DETAILS, field, uid)) byId.set(doc.id, doc);
  }
  return [...byId.values()];
}

async function exportEvidence(db, uid) {
  const events = [];
  for (const doc of await detailsFor(db, uid)) {
    const row = doc.data() || {};
    const mine = row.actorUid === uid;
    const snap = await db.collection(core.EVIDENCE).doc(doc.id).get();
    const entry = snap.exists ? snap.data() || {} : {};
    // Staff looking at a record, and holds, are not shown as the person's own activity.
    if (!mine && ["access", "hold"].includes(entry.kind)) continue;
    let source = null;
    if (mine) {
      const src = await db.collection(core.SOURCES).doc(doc.id).get();
      source = src.exists ? src.data() || {} : null;
    }
    events.push({
      id: doc.id,
      shoutoutId: row.shoutoutId || "",
      action: entry.action || "",
      atMs: entry.occurredAtMs || row.recordedAtMs || null,
      by: mine ? "you" : "venue staff or FLOQR",
      yourText: row.ownerUid === uid && row.content ? {main: row.content.mainText || "", sub: row.content.subText || ""} : null,
      yourEmail: mine ? row.actorEmail || "" : "",
      yourPhone: mine ? row.actorPhone || "" : "",
      signInMethod: mine ? row.signInMethod || "" : "",
      ipAddress: source?.ip || "",
      browser: source?.browser || "",
      ipKeptUntilMs: source?.retainUntilMs || null,
      keptUntilMs: row.retainUntilMs || null
    });
  }
  events.sort((a, b) => Number(a.atMs || 0) - Number(b.atMs || 0));
  return {events, notice: "FLOQR keeps a protected record of who posted each ShoutOut, what it said and who approved it for 7 years, and the IP address for 12 months."};
}

async function eraseEvidence(db, Timestamp, uid, nowMs = Date.now()) {
  const until = nowMs + core.AFTER_ACCOUNT_DELETION_DAYS * core.DAY_MS;
  const counts = {shortened: 0, held: 0};
  const docs = [...await detailsFor(db, uid), ...await allWhere(db, core.SOURCES, "personUid", uid)];
  for (const doc of docs) {
    const row = doc.data() || {};
    const retainUntilMs = Math.min(Number(row.retainUntilMs) || until, until);
    // On hold: the shorter date is saved and applies as soon as the hold ends.
    await doc.ref.update(row.held ? {retainUntilMs} : {retainUntilMs, expireAt: Timestamp.fromMillis(retainUntilMs)});
    counts[row.held ? "held" : "shortened"] += 1;
  }
  return counts;
}

module.exports = {exportEvidence, eraseEvidence};
