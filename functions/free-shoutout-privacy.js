/* Free ShoutOuts and a person's data requests. Called by privacy-dsar-functions.js. ADR: docs/adr/0059-free-shoutouts.md.
 * A guest has no account: their number or email is gone in 2 hours, and the evidence log is handled by a written request. */
"use strict";

const core = require("./free-shoutout-core");

const PAGE = 200;
const mine = (db, uid) => db.collection("shoutouts").where("submittedByUid", "==", uid).where("freeShoutout", "==", true).limit(PAGE);

async function exportFreeShoutouts(db, uid) {
  const rows = [];
  for (let last = null; ;) {
    const snap = await (last ? mine(db, uid).startAfter(last) : mine(db, uid)).get();
    rows.push(...snap.docs);
    if (snap.docs.length < PAGE) break;
    last = snap.docs[snap.docs.length - 1];
  }
  return {
    shoutouts: rows.map(doc => ({id: doc.id, row: doc.data() || {}})).map(({id, row}) => ({
      id, message: row.mainText || "", name: row.subText || "", venue: row.locationName || "", template: row.templateName || "",
      status: row.status || "", automaticCheck: row.freeReview?.verdict || "", sentAtMs: core.ms(row.submittedAt) || null,
      playedAtMs: core.ms(row.playedAt) || null, keptUntilMs: core.ms(row.expireAt) || null
    })),
    notice: "FLOQR keeps a free ShoutOut for 12 months."
  };
}

/** Deletes the person's free ShoutOuts. The evidence log has its own rule (shoutout-evidence-privacy.js). */
async function eraseFreeShoutouts(db, uid) {
  let deleted = 0;
  for (;;) {
    const snap = await mine(db, uid).get();
    if (!snap.docs.length) return {deleted};
    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
      batch.delete(db.collection(core.SENDS).doc(doc.id));
    }
    await batch.commit();
    deleted += snap.docs.length;
  }
}

module.exports = {exportFreeShoutouts, eraseFreeShoutouts};
