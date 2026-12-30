/**
 * Close crawl runs that Google Cloud cut off (time or memory limit).
 *
 * A crawl marks its own aiCrawlRuns record "completed" or "failed". When the server ends the
 * function first, that last write never happens and the record says "running" for ever
 * (28 Dec 2026: out of memory after 7.5 s). The 5-minute Master Admin rollup calls this.
 * No new data: it only sets the outcome on a run record that already exists.
 */
"use strict";

/** Longer than any crawl can run: an HTTP function may take 60 minutes at most. */
const CUT_OFF_AFTER_MS = 65 * 60 * 1000;
const BATCH = 100;
const CUT_OFF_ERROR = "cut-off";
const CUT_OFF_NOTE = "The crawl stopped before it finished, usually at the time or memory limit. Records saved before that are kept.";

function startedMs(run = {}) {
  const at = run.startedAt;
  if (at && typeof at.toMillis === "function") return at.toMillis();
  return Number(run.startedAtMs || 0) || 0;
}

/** Only a run that still says "running" and started too long ago. No start time: leave it alone. */
function isCutOff(run = {}, now = Date.now()) {
  const started = startedMs(run);
  return run.status === "running" && started > 0 && now - started > CUT_OFF_AFTER_MS;
}

/** Marks cut-off runs failed. Returns how many. A run that changes meanwhile is left as it is. */
async function closeCutOffRuns(db, {now = Date.now(), serverTimestamp = null} = {}) {
  const snap = await db.collection("aiCrawlRuns").where("status", "==", "running").limit(BATCH).get();
  let closed = 0;
  for (const doc of snap.docs) {
    if (!isCutOff(doc.data(), now)) continue;
    try {
      await doc.ref.update({
        status: "failed",
        error: CUT_OFF_ERROR,
        note: CUT_OFF_NOTE,
        updatedAt: serverTimestamp || new Date(now)
      }, {lastUpdateTime: doc.updateTime});
      closed += 1;
    } catch (err) {
      console.warn("crawl run watch: run not closed", doc.id, err?.code || err?.message || err);
    }
  }
  return closed;
}

module.exports = {CUT_OFF_AFTER_MS, CUT_OFF_ERROR, CUT_OFF_NOTE, isCutOff, closeCutOffRuns};
