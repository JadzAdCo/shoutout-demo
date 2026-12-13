/* VIP reserV floor maps turned on by a venue admin from a Spatial Studio draft (s3.4.051).
   venueFloorMaps/{clubId} with status "live" holds the viewer plan and the pricing catalog.
   Only venues without a FloqR-made static plan can turn one on (turnOnVenueFloorMap refuses the
   static ones), so live and static catalogs never compete. BOT DEE's headless flow reads only static. */
"use strict";

const COLLECTION = "venueFloorMaps";
const CACHE_MS = 15 * 1000;

let cache = {loadedAt: 0, catalogs: new Map(), venues: new Map()};
let inflight = null;

async function load(db) {
  const snap = await db.collection(COLLECTION).where("status", "==", "live").limit(200).get();
  const catalogs = new Map();
  const venues = new Map();
  snap.docs.forEach((doc) => {
    const data = doc.data() || {};
    if (!data.catalog || !Array.isArray(data.catalog.sections) || !data.catalog.sections.length) return;
    catalogs.set(doc.id, data.catalog);
    venues.set(doc.id, {id: doc.id, name: data.catalog.venueName || doc.id, planFile: `live:${doc.id}`, city: data.city || "", pending: false, live: true});
  });
  return {loadedAt: Date.now(), catalogs, venues};
}

function start(db) {
  inflight = load(db)
    .then((next) => { cache = next; return cache; })
    .catch((err) => { console.warn("vip live plans", err?.message || err); return cache; })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Reload live maps at most every 15 s per instance. A failed read keeps the last good copy.
    force: read again even if a reload is running (that one may have read before a write). */
async function refresh(db, {force = false} = {}) {
  if (!force && Date.now() - cache.loadedAt < CACHE_MS) return cache;
  if (inflight) {
    if (!force) return inflight;
    await inflight.catch(() => null);
  }
  return start(db);
}

function liveCatalog(clubLocationId) {
  return cache.catalogs.get(String(clubLocationId || "")) || null;
}

function liveVenue(clubLocationId) {
  return cache.venues.get(String(clubLocationId || "")) || null;
}

function liveVenues() {
  return [...cache.venues.values()];
}

/** Tests only. */
function __setCache(next) {
  cache = {loadedAt: Date.now(), catalogs: new Map(next.catalogs || []), venues: new Map(next.venues || [])};
}

module.exports = {COLLECTION, refresh, liveCatalog, liveVenue, liveVenues, __setCache};
