"use strict";
/**
 * Ticketmaster Discovery API v2 as an event source (ADR 0067). Reading and mapping only, no Firestore.
 * Docs: https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2
 * - Limits: 5,000 calls a day; the docs say 5 a second, the FAQ says 2, so this keeps to 2.
 * - Deep paging: size * page must stay under 1,000, so a busy date range is split in half.
 * - Owner rule: a venue is any place that hosts events, and every event has a venue.
 */
const normalizeGate = require("./discovery-normalize");
const {normalizedKey, sha1Hex, buildLegalCompliance, sleep} = require("./discovery-crawl-core");

const API_ROOT = "https://app.ticketmaster.com/discovery/v2/events.json";
const SOURCE_NAME = "Ticketmaster";
const PAGE_SIZE = 200;
const MAX_RESULTS_PER_QUERY = 1000;
const DAYS_AHEAD = 180;
const WINDOW_DAYS = 30;
const RADIUS_MILES = 30;
const MIN_GAP_MS = 550;
const DAY_MS = 24 * 3600 * 1000;

/** Centres of the crawl cities. A radius finds suburbs too: the Fillmore is in Silver Spring, not Washington. */
const CITY_POINTS = {
  "US|washington": [38.9072, -77.0369], "US|seattle": [47.6062, -122.3321], "US|new york": [40.7128, -74.006],
  "US|los angeles": [34.0522, -118.2437], "US|miami": [25.7617, -80.1918], "US|las vegas": [36.1716, -115.1391],
  "US|chicago": [41.8781, -87.6298], "US|houston": [29.7604, -95.3698], "US|dallas": [32.7767, -96.797],
  "US|atlanta": [33.749, -84.388], "US|philadelphia": [39.9526, -75.1652], "US|baltimore": [39.2904, -76.6122],
  "US|boston": [42.3601, -71.0589], "US|san francisco": [37.7749, -122.4194], "US|new orleans": [29.9511, -90.0715],
  "ES|barcelona": [41.3874, 2.1686], "ES|madrid": [40.4168, -3.7038], "ES|ibiza": [38.9067, 1.4206],
  "ES|marbella": [36.5101, -4.8824], "DE|berlin": [52.52, 13.405], "DE|hamburg": [53.5511, 9.9937],
  "DE|munich": [48.1351, 11.582], "DE|cologne": [50.9375, 6.9603], "FR|paris": [48.8566, 2.3522],
  "FR|nice": [43.7102, 7.262], "FR|marseille": [43.2965, 5.3698], "GB|london": [51.5074, -0.1278],
  "GB|manchester": [53.4808, -2.2426], "GB|birmingham": [52.4862, -1.8904], "IE|dublin": [53.3498, -6.2603],
  "NL|amsterdam": [52.3676, 4.9041], "NL|rotterdam": [51.9244, 4.4777], "BE|brussels": [50.8503, 4.3517],
  "BE|antwerp": [51.2194, 4.4025], "IT|milan": [45.4642, 9.19], "IT|rome": [41.9028, 12.4964],
  "AE|dubai": [25.2048, 55.2708], "TR|istanbul": [41.0082, 28.9784]
};
const DEFAULT_MARKETS = [{city: "Washington, DC", country: "United States", stateRegion: "District of Columbia"}];

const clean = value => String(value ?? "").replace(/\s+/g, " ").trim();
const known = value => { const text = clean(value); return /^(undefined|other|miscellaneous)$/i.test(text) ? "" : text; };

/** The deploy job stores "not-configured" until the real key exists, and the import stays idle. */
function usableKey(value = "") {
  const key = String(value || "").trim();
  return /^[A-Za-z0-9]{16,64}$/.test(key) ? key : "";
}

function geohash(latitude, longitude, length = 7) {
  const alphabet = "0123456789bcdefghjkmnpqrstuvwxyz";
  const lat = [-90, 90];
  const lng = [-180, 180];
  let out = "";
  let bits = 0;
  let value = 0;
  let even = true;
  while (out.length < length) {
    const range = even ? lng : lat;
    const input = even ? longitude : latitude;
    const mid = (range[0] + range[1]) / 2;
    value *= 2;
    if (input >= mid) { value += 1; range[0] = mid; } else range[1] = mid;
    even = !even;
    bits += 1;
    if (bits === 5) { out += alphabet[value]; bits = 0; value = 0; }
  }
  return out;
}

/** A Ticketmaster venue id, such as KovZpZA6tFlA. */
const venueIdOf = value => (/^[A-Za-z0-9_-]{6,40}$/.test(clean(value)) ? clean(value) : "");

/** Every city of the saved crawl plan once, whatever number of genres and languages it is searched in. */
function marketsFromCriteria(criteria = {}) {
  const jobs = Array.isArray(criteria.structuredPlan?.jobs) ? criteria.structuredPlan.jobs : [];
  const markets = new Map();
  (jobs.length ? jobs : DEFAULT_MARKETS).forEach(job => {
    const countryCode = normalizeGate.countryCode(job.country);
    const washingtonState = countryCode === "US" && (/washington state/i.test(`${job.city} ${job.stateRegion}`) || job.marketId === "washington-state");
    const city = washingtonState && /^washington/i.test(clean(job.city)) ? "Seattle" : clean(job.city).replace(/,?\s*D\.?C\.?$/i, "");
    if (!countryCode || !city) return;
    const key = `${countryCode}|${normalizedKey(city)}`;
    if (!markets.has(key)) markets.set(key, {key, city, countryCode, point: CITY_POINTS[key] || null});
  });
  return [...markets.values()];
}

const apiTime = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");

function searchUrl({market, startMs, endMs, page = 0, apiKey}) {
  const url = new URL(API_ROOT);
  const params = {
    apikey: apiKey, locale: "*", size: PAGE_SIZE, page, sort: "date,asc", classificationName: "Music,Comedy",
    startDateTime: apiTime(startMs), endDateTime: apiTime(endMs), includeTest: "no"
  };
  if (market.venueId) params.venueId = market.venueId;
  else if (market.point) Object.assign(params, {geoPoint: geohash(...market.point), radius: RADIUS_MILES, unit: "miles"});
  else Object.assign(params, {city: market.city, countryCode: market.countryCode});
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  return url;
}

/** One reader per run. Errors never contain the address, because the key is part of it. */
function createClient({apiKey, fetchImpl = fetch, wait = sleep, now = Date.now, deadlineMs = Infinity}) {
  let last = 0;
  const stats = {calls: 0, remainingToday: null};
  async function getPage(args) {
    for (let attempt = 0; ; attempt += 1) {
      if (now() >= deadlineMs) throw Object.assign(new Error("Out of time for this run"), {code: "deadline"});
      const gap = MIN_GAP_MS - (now() - last);
      if (gap > 0) await wait(gap);
      last = now();
      stats.calls += 1;
      let response;
      try {
        response = await fetchImpl(searchUrl({...args, apiKey}).href, {
          headers: {accept: "application/json"}, redirect: "error", signal: AbortSignal.timeout(15000)
        });
      } catch (_error) {
        if (attempt < 1) { await wait(1500); continue; }
        throw Object.assign(new Error("Ticketmaster did not answer"), {code: "network"});
      }
      const left = Number(response.headers?.get?.("rate-limit-available") ?? NaN);
      if (Number.isFinite(left)) stats.remainingToday = left;
      if (response.ok) return response.json();
      if (response.status === 401 || response.status === 403) throw Object.assign(new Error("Ticketmaster refused the key"), {code: "key"});
      if (response.status === 429 && stats.remainingToday === 0) throw Object.assign(new Error("Today's Ticketmaster calls are used up"), {code: "quota"});
      if ((response.status === 429 || response.status >= 500) && attempt < 2) { await wait(2000 * (attempt + 1)); continue; }
      throw Object.assign(new Error(`Ticketmaster answered HTTP ${response.status}`), {code: response.status === 429 ? "quota" : "http"});
    }
  }
  async function readWindow(market, startMs, endMs, into) {
    const first = await getPage({market, startMs, endMs, page: 0});
    const total = Number(first.page?.totalElements || 0);
    if (total > MAX_RESULTS_PER_QUERY && endMs - startMs > DAY_MS) {
      const middle = startMs + Math.floor((endMs - startMs) / 2);
      await readWindow(market, startMs, middle, into);
      await readWindow(market, middle, endMs, into);
      return;
    }
    const add = body => (body._embedded?.events || []).forEach(event => { if (event?.id) into.set(event.id, event); });
    add(first);
    const pages = Math.min(Number(first.page?.totalPages || 1), Math.floor(MAX_RESULTS_PER_QUERY / PAGE_SIZE));
    for (let page = 1; page < pages; page += 1) add(await getPage({market, startMs, endMs, page}));
  }
  async function readMarket(market, {startMs = now(), daysAhead = DAYS_AHEAD} = {}) {
    const events = new Map();
    const endMs = startMs + daysAhead * DAY_MS;
    // One venue fits in one question; a city is asked month by month.
    const step = (market.venueId ? daysAhead : WINDOW_DAYS) * DAY_MS;
    for (let from = startMs; from < endMs; from += step) {
      await readWindow(market, from, Math.min(from + step, endMs), events);
    }
    return [...events.values()];
  }
  return {readMarket, stats};
}

function primaryClassification(event = {}) {
  const rows = event.classifications || [];
  return rows.find(row => row.primary) || rows[0] || {};
}

/** Music and comedy nights. Leaves out family shows, classical, church and children's music, parking and add-ons. */
function isNightlifeEvent(event = {}) {
  const row = primaryClassification(event);
  const segment = clean(row.segment?.name);
  const genre = clean(row.genre?.name);
  if (event.test || row.family) return false;
  if (/upsell|parking|merchandise|voucher/i.test(`${row.type?.name || ""} ${row.subType?.name || ""}`)) return false;
  if (/\bparking\b|\bupgrade\b|not a concert ticket|\bseason tickets?\b|\bpremium seating\b|\bgift card\b/i.test(event.name || "")) return false;
  if (/^comedy$/i.test(genre)) return true;
  return /^music$/i.test(segment) && !/^(classical|religious|children'?s music)$/i.test(genre);
}

const GENRE_NAMES = {"hip-hop/rap": "Hip Hop", "dance/electronic": "EDM", "world": "World Music"};

function genresOf(event = {}) {
  const row = primaryClassification(event);
  return normalizeGate.uniqueFolded([row.genre?.name, row.subGenre?.name].map(known).filter(Boolean)
    .map(name => GENRE_NAMES[name.toLowerCase()] || name));
}

/** The id at the end of a ticketmaster.* event link: the same show on the venue's own website carries it too. */
function ticketLinkId(link = "") {
  const match = String(link || "").match(/^https?:\/\/(?:[a-z0-9-]+\.)*ticketmaster\.[a-z]{2,3}(?:\.[a-z]{2})?\/(?:.*\/)?event\/([A-Za-z0-9_-]{6,40})/i);
  return match ? match[1].toUpperCase() : "";
}

function httpsLink(value = "") {
  try { const url = new URL(value); return url.protocol === "https:" ? url.href : ""; } catch (_e) { return ""; }
}

function bestImages(event = {}) {
  return (event.images || []).filter(image => !image.fallback && httpsLink(image.url) && Number(image.width) >= 600)
    .sort((a, b) => (b.ratio === "16_9") - (a.ratio === "16_9") || Math.abs(a.width - 1024) - Math.abs(b.width - 1024))
    .slice(0, 2).map(image => httpsLink(image.url));
}

function countryNameOf(venue = {}) {
  const names = {US: "United States", GB: "United Kingdom"};
  return names[clean(venue.country?.countryCode).toUpperCase()] || clean(venue.country?.name);
}

function regionOf(venue = {}) {
  // FloqR reads a bare "Washington" as Washington, DC.
  if (venue.country?.countryCode === "US" && venue.state?.stateCode === "WA") return "Washington State";
  return clean(venue.state?.name || venue.state?.stateCode);
}

function numberOrNull(value) {
  const number = Number(value);
  return value !== null && value !== undefined && value !== "" && Number.isFinite(number) ? number : null;
}

function phoneOf(venue = {}) {
  const match = clean(venue.boxOfficeInfo?.phoneNumberDetail).match(/\+?\(?\d[\d ().-]{7,17}\d/);
  return match ? normalizeGate.normalizePhone(match[0], countryNameOf(venue)).e164 || "" : "";
}

/** Fields the venue row and its events share. */
function placeFields(venue = {}) {
  const country = countryNameOf(venue);
  const street = [venue.address?.line1, venue.address?.line2].map(clean).filter(Boolean).join(", ");
  const city = clean(venue.city?.name);
  const stateRegion = regionOf(venue);
  return {
    ticketmasterVenueId: clean(venue.id),
    proposedLocationName: clean(venue.name),
    streetAddress: street,
    proposedAddress: street ? [street, city, clean(venue.state?.stateCode), clean(venue.postalCode)].filter(Boolean).join(", ") : "",
    city, stateRegion, country,
    postalCode: clean(venue.postalCode),
    latitude: numberOrNull(venue.location?.latitude),
    longitude: numberOrNull(venue.location?.longitude),
    timeZone: clean(venue.timezone),
    telephone: phoneOf(venue),
    phone: phoneOf(venue)
  };
}

function provenance(country) {
  return {
    sourceName: SOURCE_NAME,
    extractionMethod: "ticketmaster-discovery-api",
    discoveryMode: "ticketmaster-import",
    status: "pendingReview",
    sourceConfirmations: {ticketmaster: true, googlePlaces: false, publicPage: false, eventbrite: false},
    legalCompliance: {...buildLegalCompliance({country}, "ticketmaster_discovery_api"), userAgentUsed: ""}
  };
}

/** Null when Ticketmaster names no venue or no date: FloqR never lists an event without its venue. */
function eventRecord(event = {}) {
  const venue = event._embedded?.venues?.[0];
  const start = event.dates?.start || {};
  if (!event.id || !clean(event.name) || !venue?.id || !clean(venue.name) || !clean(venue.city?.name)) return null;
  if (start.dateTBD || start.dateTBA || !/^\d{4}-\d{2}-\d{2}$/.test(start.localDate || "")) return null;
  const place = placeFields(venue);
  const timed = !!(start.dateTime && !start.timeTBA && !start.noSpecificTime);
  const dated = normalizeGate.eventDateFields({...place, eventStartRaw: timed ? start.dateTime : start.localDate});
  const artists = (event._embedded?.attractions || []).map(row => clean(row.name)).filter(Boolean).slice(0, 12);
  const promoters = [event.promoter, ...(event.promoters || [])].map(row => known(row?.name)).filter(Boolean);
  const isComedy = /^comedy$/i.test(clean(primaryClassification(event).genre?.name));
  const type = isComedy ? "comedyShow" : /\bfest(ival)?\b/i.test(event.name) ? "festival" : "concert";
  const note = clean([event.info, event.pleaseNote].filter(Boolean).join(" "));
  const age = note.match(/\b(21|18)\s*(?:\+|and (?:over|up|older)|& (?:over|up))/i)?.[1];
  const when = `${dated.eventDate || start.localDate}${timed && dated.eventTime ? ` at ${dated.eventTime}` : ""}`;
  const ticketUrl = httpsLink(event.url);
  return {
    ...place,
    ...dated,
    ...provenance(place.country),
    queueDocId: `tm_evt_${String(event.id).replace(/[^A-Za-z0-9_-]/g, "_")}`,
    entityKind: "event",
    proposedType: type,
    proposedTitle: clean(event.name).slice(0, 180),
    proposedDescription: [
      `${clean(event.name)} at ${place.proposedLocationName}, ${place.city}, on ${when}.`,
      artists.length ? `Line-up: ${artists.join(", ")}.` : "", note
    ].filter(Boolean).join(" ").slice(0, 700),
    artistsOrDjs: artists,
    promoters: normalizeGate.uniqueFolded(promoters),
    genres: genresOf(event),
    categories: [type, "ticketmaster"],
    ...(age ? {agePolicy: `${age}+`} : /\ball ages\b/i.test(note) ? {agePolicy: "Everyone"} : {}),
    ticketUrl,
    ticketProvider: SOURCE_NAME,
    sourceUrl: ticketUrl,
    extractedImages: bestImages(event),
    ticketmasterEventId: String(event.id),
    ticketmasterLinkId: ticketLinkId(ticketUrl),
    ticketmasterStatus: clean(event.dates?.status?.code).toLowerCase(),
    crawlerDateSource: "Ticketmaster dates.start",
    aiSummary: "Listed by Ticketmaster.",
    aiConfidenceScore: 0.9,
    aiStarRating: 4,
    aiRatingReasons: ["Listed by Ticketmaster", "Date and venue from Ticketmaster"]
  };
}

const HALTED = new Set(["canceled", "cancelled", "postponed"]);
const isHalted = record => HALTED.has(record.ticketmasterStatus);

function shortEvent(record) {
  return {
    queueDocId: record.queueDocId, proposedTitle: record.proposedTitle, eventStartIso: record.eventStartIso || "",
    ticketUrl: record.ticketUrl, artistsOrDjs: record.artistsOrDjs.slice(0, 4), lifecycleStatus: "upcoming"
  };
}

/** The venue row. Its upcoming shows travel with it until the venue is live, then each becomes an event. */
function venueRecord(events = []) {
  const first = events[0];
  const upcoming = events.filter(row => !isHalted(row)).sort((a, b) => String(a.eventStartIso).localeCompare(String(b.eventStartIso)));
  const genres = normalizeGate.uniqueFolded(upcoming.flatMap(row => row.genres)).slice(0, 6);
  const place = {};
  ["ticketmasterVenueId", "proposedLocationName", "streetAddress", "proposedAddress", "city", "stateRegion", "country",
    "postalCode", "latitude", "longitude", "timeZone", "telephone", "phone"].forEach(key => { place[key] = first[key]; });
  return {
    ...place,
    ...provenance(place.country),
    queueDocId: `tm_venue_${place.ticketmasterVenueId.replace(/[^A-Za-z0-9_-]/g, "_")}`,
    entityKind: "venue",
    proposedType: "liveVenue",
    proposedTitle: place.proposedLocationName,
    proposedDescription: `${place.proposedLocationName} hosts live music and shows in ${place.city}. ${upcoming.length} upcoming on Ticketmaster.`,
    genres,
    categories: ["liveVenue", "ticketmaster"],
    // Touring acts stay on their show: they are not the venue's own DJs.
    artistsOrDjs: [],
    promoters: [],
    relatedEvents: upcoming.slice(0, 100).map(shortEvent),
    relatedEventCount: upcoming.length,
    aiSummary: `Ticketmaster lists ${upcoming.length} upcoming nights here.`,
    aiConfidenceScore: 0.9,
    aiStarRating: 4,
    aiRatingReasons: ["Venue listed by Ticketmaster", `${upcoming.length} upcoming nights`]
  };
}

function groupByVenue(rawEvents = []) {
  const venues = new Map();
  let skipped = 0;
  rawEvents.forEach(raw => {
    const record = isNightlifeEvent(raw) ? eventRecord(raw) : null;
    if (!record) { skipped += 1; return; }
    if (!venues.has(record.ticketmasterVenueId)) venues.set(record.ticketmasterVenueId, []);
    venues.get(record.ticketmasterVenueId).push(record);
  });
  return {venues: [...venues.values()], skipped};
}

/** Changes only when Ticketmaster changed something, so an unchanged show costs no write. */
function fingerprint(record = {}) {
  return sha1Hex(JSON.stringify([
    record.proposedTitle, record.eventStartIso, record.ticketmasterStatus, record.ticketUrl, record.proposedLocationName,
    record.artistsOrDjs, record.extractedImages, (record.relatedEvents || []).map(row => [row.queueDocId, row.eventStartIso])
  ]));
}

module.exports = {
  venueIdOf,
  API_ROOT, SOURCE_NAME, DAYS_AHEAD, CITY_POINTS,
  usableKey, geohash, marketsFromCriteria, searchUrl, createClient, isNightlifeEvent, ticketLinkId,
  eventRecord, venueRecord, groupByVenue, fingerprint, isHalted
};
