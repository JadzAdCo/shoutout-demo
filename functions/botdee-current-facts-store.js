/* BOT DEE current facts loader. Reads botDeeKnowledge/BOT-DEE_currentFacts with a short in-memory cache.

   How it behaves (s3.6.022, reworked s3.6.024):
   - Cache time: a good read is reused for 60 seconds (OK_MS). A failed read keeps the last list that loaded and is
     retried after 30 seconds (RETRY_MS), so a transient Firestore error never switches BOT DEE to the single built-in fact.
   - One read at a time: if several chats ask while the cache is empty or expired, they all wait for the same read
     (an in-flight promise), instead of each reading Firestore.
   - Owner saves: reset() clears this instance at once. Other running instances of the function keep their own memory and
     pick the change up within OK_MS (60 seconds). That bound is the trade-off for not running a listener or a message
     channel between instances: a facts list changes rarely, one read per instance per minute is cheap, and a minute of
     delay after an owner edit is acceptable. A read that started before reset() cannot write its older answer into the
     cache (generation counter).
   Pure logic is in ./botdee-current-facts-core. No personal data is read or cached. */
"use strict";

const core = require("./botdee-current-facts-core");

const OK_MS = 60 * 1000;
const RETRY_MS = 30 * 1000;

/** @param {() => {collection: Function}} getDb returns the Firestore instance (lazy, so tests can pass a stub) */
function createStore(getDb) {
  let cache = {row: null, atMs: 0, good: false};
  let inflight = null;
  let generation = 0;

  async function read(nowMs, startedGeneration) {
    try {
      const snap = await getDb().collection(core.COLLECTION).doc(core.DOC_ID).get();
      if (startedGeneration === generation) cache = {row: snap.exists ? snap.data() : null, atMs: nowMs, good: true};
    } catch (err) {
      console.warn("BOT DEE current facts load failed; keeping the last good list", err?.message || err);
      if (startedGeneration === generation) cache = {row: cache.row, atMs: nowMs, good: false};
    }
    return cache.row;
  }

  return {
    /** The saved facts row (or null: built-in facts apply). Never throws. */
    async load(nowMs = Date.now()) {
      if (cache.atMs && nowMs - cache.atMs < (cache.good ? OK_MS : RETRY_MS)) return cache.row;
      if (inflight) return inflight;
      const started = generation;
      inflight = read(nowMs, started).finally(() => { inflight = null; });
      return inflight;
    },
    /** Forget this instance's copy now (called after the owner saves). */
    reset() {
      generation += 1;
      cache = {row: null, atMs: 0, good: false};
      inflight = null;
    }
  };
}

// One shared copy per function instance, so the main chat and the web answer path see the same list and an owner's save
// clears both.
const shared = createStore(() => require("firebase-admin").firestore());

module.exports = {createStore, shared, OK_MS, RETRY_MS};
