/* BOT DEE live city catalog — ONE cache for every server classifier.
   Packaged rows (botdee-city-tokens PACKAGED + inflections) merged with the
   Firestore overlay `botDeeCityTokens` (Master Admin adds / disables cities).

   Before s3.3.098 the cache lived inside bot-dee-tools.js, and
   botdee-place-needle.js used a packaged-only catalog, so admin-added cities
   reproduced the "No eligible public profile matched." bug and disabled cities
   still beat People. Every caller now reads active() from here.

   No firebase import at module load: prime() takes a Firestore handle so this
   module stays requireable from tests and from the browser-shared code paths. */
"use strict";

const city = require("./botdee-city-tokens");

const TTL_MS = 60 * 1000;
let cache = null;
let cachedAtMs = 0;
let revision = 0;

function packagedOnly() {
  return city.mergeCatalog([]);
}

/** Synchronous read for classifiers. Packaged rows until prime() has run once. */
function active() {
  return cache || packagedOnly();
}

/** Load the Firestore overlay (60 s TTL). Safe to await on every turn. */
async function prime(db) {
  if (cache && Date.now() - cachedAtMs < TTL_MS) return cache;
  let docs = [];
  try {
    const firestore = db || require("firebase-admin").firestore();
    const snap = await firestore.collection("botDeeCityTokens").limit(400).get();
    docs = snap.docs.map(doc => ({placeId: doc.id, ...(doc.data() || {})}));
  } catch (_) {
    /* packaged catalog still matches */
  }
  cache = city.mergeCatalog(docs);
  cachedAtMs = Date.now();
  revision = docs.reduce((max, row) => Math.max(max, Number(row.revision || 0)), 0);
  return cache;
}

function invalidate() {
  cache = null;
  cachedAtMs = 0;
}

/** Test hook: install a catalog directly (rows as returned by mergeCatalog). */
function __setForTests(rows) {
  cache = rows;
  cachedAtMs = Date.now();
}

function clientPayload() {
  return {revision, rows: city.clientCatalog(active())};
}

module.exports = {
  active,
  prime,
  invalidate,
  clientPayload,
  __setForTests,
  TTL_MS
};
