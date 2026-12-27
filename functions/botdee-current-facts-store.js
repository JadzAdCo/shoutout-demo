/* BOT DEE current facts loader (s3.6.022). Reads botDeeKnowledge/BOT-DEE_currentFacts with a short cache.
   A failed read keeps the last list that loaded (and retries in 30 seconds) instead of quietly switching BOT DEE to the
   one built-in fact for five minutes. Pure logic is in ./botdee-current-facts-core. */
"use strict";

const core = require("./botdee-current-facts-core");

const OK_MS = 5 * 60 * 1000;
const RETRY_MS = 30 * 1000;

function createStore(getDb) {
  let cache = {row: null, atMs: 0, good: false};
  return {
    async load(nowMs = Date.now()) {
      if (cache.atMs && nowMs - cache.atMs < (cache.good ? OK_MS : RETRY_MS)) return cache.row;
      try {
        const snap = await getDb().collection(core.COLLECTION).doc(core.DOC_ID).get();
        cache = {row: snap.exists ? snap.data() : null, atMs: nowMs, good: true};
      } catch (err) {
        console.warn("BOT DEE current facts load failed; keeping the last good list", err?.message || err);
        cache = {row: cache.row, atMs: nowMs, good: false};
      }
      return cache.row;
    },
    reset() {
      cache = {row: null, atMs: 0, good: false};
    }
  };
}

// One shared copy per function instance, so the main chat and the web answer path see the same list and an owner's save
// clears both.
const shared = createStore(() => require("firebase-admin").firestore());

module.exports = {createStore, shared, OK_MS, RETRY_MS};
