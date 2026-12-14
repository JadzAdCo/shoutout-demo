/* VIP reserV floor maps turned on by a venue admin from a Spatial Studio draft (s3.4.051).
   venueFloorMaps/{clubId} with status "live" holds the viewer plan and the pricing catalog.
   A live map wins over a FloqR-made static plan for the same venue (s3.4.052): turnOnVenueFloorMap keeps
   the static section ids when labels match, so booked tables keep their numbers. The app (catalogFor) and
   BOT DEE (headless-vip-core) both read this cache; call refresh() before reading it in a request. */
"use strict";

const COLLECTION = "venueFloorMaps";
const CACHE_MS = 15 * 1000;

let cache = {loadedAt: 0, catalogs: new Map(), venues: new Map(), plans: new Map()};
let inflight = null;

async function load(db) {
  // Only what pricing and BOT DEE need: not the drawing (getVipLivePlan reads that per request).
  const snap = await db.collection(COLLECTION).where("status", "==", "live").select("catalog", "plan", "city").limit(200).get();
  const catalogs = new Map();
  const venues = new Map();
  const plans = new Map();
  snap.docs.forEach((doc) => {
    const data = doc.data() || {};
    if (!data.catalog || !Array.isArray(data.catalog.sections) || !data.catalog.sections.length) return;
    catalogs.set(doc.id, data.catalog);
    // The viewer plan without the drawing (the svg stays in Firestore; getVipLivePlan serves it).
    if (data.plan && typeof data.plan === "object") plans.set(doc.id, data.plan);
    venues.set(doc.id, {id: doc.id, name: data.catalog.venueName || doc.id, planFile: `live:${doc.id}`, city: data.city || "", pending: false, live: true});
  });
  return {loadedAt: Date.now(), catalogs, venues, plans};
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

function livePlan(clubLocationId) {
  return cache.plans.get(String(clubLocationId || "")) || null;
}

function liveVenues() {
  return [...cache.venues.values()];
}

/** Tests only. */
function __setCache(next) {
  cache = {
    loadedAt: Date.now(),
    catalogs: new Map(next.catalogs || []),
    venues: new Map(next.venues || []),
    plans: new Map(next.plans || [])
  };
}

module.exports = {COLLECTION, refresh, liveCatalog, liveVenue, livePlan, liveVenues, __setCache};
