/**
 * Discovery crawl core upgrades (s3.1.101+):
 * - Bounded Places job concurrency (pool of 3)
 * - Per-host HTML crawl delay with jitter
 * - Deterministic queue doc ids (placesId / event hash)
 * - Event extraction from a venue's pages → child dated event records (discovery-event-pages.js)
 * - Provenance / legalCompliance metadata
 *
 * Architecture: venues stay identity-stable on placesId; dated events are
 * separate queue docs keyed by sha1(placesId|startIso|title).
 */

"use strict";

const crypto = require("crypto");
const normalizeGate = require("./discovery-normalize");
const {isConfirmedDuplicate, isHostPlace, countryCanonical, namesNearlyEqual} = require("./discovery-gates-core");
const eventPages = require("./discovery-event-pages");

const CRAWL_USER_AGENT = "FLOQR public discovery bot/1.0 (+https://floqr.app)";
const PLACES_JOB_CONCURRENCY = 3;
const HOST_MIN_DELAY_MS = 350;
const HOST_JITTER_MS = 250;
const SECONDARY_FOLLOW_LIMIT = 4;

const hostLastFetchAt = new Map();

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Lightweight p-limit style pool without an extra dependency. */
async function mapPool(items, limit, mapper) {
  const list = Array.isArray(items) ? items : [];
  const concurrency = Math.max(1, Math.min(Number(limit) || 1, list.length || 1));
  const results = new Array(list.length);
  let cursor = 0;
  async function worker() {
    while (cursor < list.length) {
      const index = cursor++;
      results[index] = await mapper(list[index], index);
    }
  }
  await Promise.all(Array.from({length: concurrency}, () => worker()));
  return results;
}

async function waitForHostBudget(url) {
  let host = "";
  try {
    host = new URL(String(url || "")).hostname.replace(/^www\./i, "").toLowerCase();
  } catch (_e) {
    host = "unknown";
  }
  const now = Date.now();
  const last = hostLastFetchAt.get(host) || 0;
  const wait = Math.max(0, HOST_MIN_DELAY_MS + Math.floor(Math.random() * HOST_JITTER_MS) - (now - last));
  if (wait > 0) await sleep(wait);
  hostLastFetchAt.set(host, Date.now());
  return host;
}

function normalizedKey(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function sha1Hex(value = "") {
  return crypto.createHash("sha1").update(String(value || "")).digest("hex");
}

function placesDocId(placesId = "") {
  const id = String(placesId || "").replace(/^places\//i, "").trim();
  if (!id) return "";
  // Firestore doc ids cannot contain "/"
  return `place_${id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 700)}`;
}

function eventDocId({placesId = "", venueId = "", startIso = "", title = ""} = {}) {
  const venue = String(placesId || venueId || "unknown").replace(/^places\//i, "");
  const start = String(startIso || "").trim() || "undated";
  const headline = normalizedKey(title).slice(0, 120) || "untitled";
  return `evt_${sha1Hex(`${venue}|${start}|${headline}`)}`;
}

function websiteDocId(website = "", city = "") {
  let host = "";
  try {
    host = new URL(String(website || "")).hostname.replace(/^www\./i, "").toLowerCase();
  } catch (_e) {
    host = normalizedKey(website).slice(0, 80);
  }
  if (!host) return "";
  return `web_${sha1Hex(`${host}|${normalizedKey(city)}`)}`;
}

function resolveQueueDocId(record = {}) {
  if (record.queueDocId) return String(record.queueDocId);
  const isEvent = isTimedEventRecord(record);
  if (isEvent) {
    return eventDocId({
      placesId: record.placesId || record.parentPlacesId || "",
      venueId: record.venueId || record.onboardedListingId || "",
      startIso: record.eventStartIso || record.proposedDate || "",
      title: record.proposedTitle || record.eventName || ""
    });
  }
  const placeKey = placesDocId(record.placesId || "");
  if (placeKey) return placeKey;
  const webKey = websiteDocId(record.officialWebsite || record.website || record.sourceUrl || "", record.city || "");
  if (webKey) return webKey;
  return `tmp_${sha1Hex([
    record.proposedTitle || record.proposedLocationName || "",
    record.city || "",
    record.country || "",
    record.proposedDate || ""
  ].join("|"))}`;
}

function isTimedEventRecord(record = {}) {
  // A venue stays a venue, whatever search found it ("concert", "comedy show").
  if (record.entityKind === "venue" || isHostPlace(record)) return false;
  const type = String(record.proposedType || "");
  if (/daytimeEvent|comedyShow|^event$/i.test(type)) return true;
  if (record.eventStartIso || (record.proposedDate && /event|festival|party|market|show/i.test(type))) return true;
  return false;
}

function isEuUkCountry(country = "") {
  const key = normalizedKey(country);
  const euUk = new Set([
    "austria", "belgium", "bulgaria", "croatia", "cyprus", "czech republic", "czechia",
    "denmark", "estonia", "finland", "france", "germany", "greece", "hungary", "ireland",
    "italy", "latvia", "lithuania", "luxembourg", "malta", "netherlands", "poland",
    "portugal", "romania", "slovakia", "slovenia", "spain", "sweden",
    "united kingdom", "uk", "england", "scotland", "wales", "northern ireland",
    "iceland", "norway", "switzerland" // EEA-adjacent; flagged for downstream review
  ]);
  return euUk.has(key);
}

function buildLegalCompliance(record = {}, provenance = "") {
  return {
    userAgentUsed: CRAWL_USER_AGENT,
    dataProvenance: provenance || record.legalCompliance?.dataProvenance || "unknown",
    jurisdictionHints: {
      euUkLikely: isEuUkCountry(record.country || "")
    },
    // Explicitly NOT a GDPR compliance attestation — hint only for downstream policy.
    gdprTracked: isEuUkCountry(record.country || ""),
    fetchedAtIso: new Date().toISOString()
  };
}

function extractJsonLdNodes(html = "") {
  const blocks = [];
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(String(html || "")))) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const list = Array.isArray(parsed) ? parsed : [parsed];
      list.forEach(item => {
        if (!item || typeof item !== "object") return;
        if (Array.isArray(item["@graph"])) blocks.push(...item["@graph"]);
        blocks.push(item);
      });
    } catch (_e) {
      /* ignore malformed */
    }
  }
  return blocks;
}

function jsonLdTypeText(node = {}) {
  const type = node["@type"];
  return Array.isArray(type) ? type.join(" ") : String(type || "");
}

function isJsonLdEventType(typeText = "") {
  return /(?:^|\s)(Event|MusicEvent|ComedyEvent|TheaterEvent|Festival|SocialEvent|DanceEvent|FoodEvent)(?:\s|$)/i.test(typeText);
}

function performerNames(node = {}) {
  const performers = node.performer || node.performers || [];
  const list = Array.isArray(performers) ? performers : [performers];
  return list
    .map(item => (typeof item === "string" ? item : item?.name || ""))
    .map(value => String(value || "").trim())
    .filter(Boolean)
    .slice(0, 12);
}

function organizerNames(node = {}) {
  const organizers = node.organizer || node.organizers || [];
  const list = Array.isArray(organizers) ? organizers : [organizers];
  return list
    .map(item => (typeof item === "string" ? item : item?.name || ""))
    .map(value => String(value || "").trim())
    .filter(Boolean)
    .slice(0, 8);
}

function offerUrl(node = {}) {
  const offers = node.offers;
  if (!offers) return "";
  if (typeof offers === "string") return offers;
  if (Array.isArray(offers)) return offers.find(o => o?.url)?.url || offers[0]?.url || "";
  return offers.url || "";
}

function toIsoStart(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    // date-only YYYY-MM-DD → treat as local noon UTC for ordering
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T12:00:00.000Z`;
    return "";
  }
  return d.toISOString();
}

function splitDateTime(iso = "") {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return {proposedDate: "", proposedTime: ""};
  const proposedDate = d.toISOString().slice(0, 10);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return {proposedDate, proposedTime: `${hh}:${mm} UTC`};
}

/** Event nodes, also those nested in a Place ("event"), a series ("subEvent") or an ItemList. */
function jsonLdEventNodes(html = "") {
  const out = [];
  const visit = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 4) return;
    if (Array.isArray(node)) {
      node.forEach(item => visit(item, depth));
      return;
    }
    if (isJsonLdEventType(jsonLdTypeText(node))) out.push(node);
    ["event", "events", "subEvent", "itemListElement", "item", "mainEntity"].forEach(key => visit(node[key], depth + 1));
  };
  extractJsonLdNodes(html).forEach(node => visit(node, 0));
  return out;
}

function rawFromJsonLd(node = {}) {
  if (/cancel/i.test(String(node.eventStatus || ""))) return null;
  const description = eventPages.plain(node.description || "");
  return {
    title: eventPages.plain(node.name || "", 180),
    start: String(node.startDate || node.doorTime || "").trim(),
    end: String(node.endDate || "").trim(),
    link: offerUrl(node) || (typeof node.url === "string" ? node.url : ""),
    description,
    artists: performerNames(node).map(eventPages.decodeEntities),
    promoters: organizerNames(node).map(eventPages.decodeEntities),
    genres: [],
    images: eventPages.imageUrls(node.image),
    age: eventPages.ageRule(`${node.typicalAgeRange || ""} ${description}`),
    status: /reschedul/i.test(String(node.eventStatus || "")) ? "rescheduled" : "",
    place: eventPages.placeOf(node.location),
    typeText: jsonLdTypeText(node)
  };
}

function eventStub(raw, method, source) {
  const startIso = toIsoStart(raw?.start);
  if (!raw || !raw.title || !startIso) return null;
  // Provisional UTC reading; attachEventsFromHtml re-reads eventStartRaw at the venue's
  // time zone (a page time without an offset is local wall-clock, not UTC).
  const {proposedDate, proposedTime} = splitDateTime(startIso);
  const kindText = `${raw.typeText || ""} ${raw.title}`;
  let proposedType = "event";
  if (/comedy/i.test(`${kindText} ${(raw.genres || []).join(" ")}`)) proposedType = "comedyShow";
  else if (/festival|market|fair|flea/i.test(kindText)) proposedType = "daytimeEvent";
  else if (/MusicEvent/i.test(kindText)) proposedType = "concert";
  return {
    proposedType,
    proposedTitle: raw.title,
    proposedDescription: raw.description || "",
    eventStartIso: startIso,
    eventEndIso: toIsoStart(raw.end) || "",
    eventStartRaw: raw.start,
    eventEndRaw: raw.end || "",
    proposedDate,
    proposedTime,
    ticketUrl: raw.link || "",
    artistsOrDjs: raw.artists || [],
    promoters: raw.promoters || [],
    genres: raw.genres || [],
    agePolicy: raw.age || "",
    eventStatus: raw.status || "",
    extractedImages: raw.images || [],
    eventPlace: raw.place || null,
    crawlerDateSource: source,
    extractionMethod: method,
    lifecycleStatus: new Date(startIso).getTime() < Date.now() ? "past" : "upcoming"
  };
}

/** One show listed twice: the ticket link decides, else the title and the local day. */
function sameShowKey(evt = {}) {
  const ticketId = String(evt.ticketUrl || "").match(/\/event\/([A-Za-z0-9]{8,})/);
  if (ticketId) return `ticket|${ticketId[1].toUpperCase()}`;
  return `${normalizedKey(evt.proposedTitle)}|${String(evt.eventStartRaw || "").slice(0, 16)}`;
}

/** Keep the first copy and fill its blanks from the second. */
function fillEvent(target, extra) {
  Object.entries(extra).forEach(([key, value]) => {
    const current = target[key];
    if (current === "" || current == null || (Array.isArray(current) && !current.length)) target[key] = value;
  });
}

/**
 * Events in a page: Schema.org Event nodes, plus the data a Next.js page carries for itself.
 * Returns normalized event stubs (not full queue records) for the caller to attach a venue to.
 */
function extractJsonLdEventsFromHtml(html = "") {
  const stubs = [
    ...jsonLdEventNodes(html).map(node => eventStub(rawFromJsonLd(node), "html-jsonld-event", "schema.org JSON-LD Event.startDate")),
    ...eventPages.embeddedEventObjects(html).map(item => eventStub(eventPages.rawFromEmbedded(item), "html-page-data-event", "page data start date"))
  ].filter(Boolean);
  const byKey = new Map();
  stubs.forEach(stub => {
    const key = sameShowKey(stub);
    if (byKey.has(key)) fillEvent(byKey.get(key), stub);
    else byKey.set(key, stub);
  });
  // Coming shows first, so a long archive never pushes them out.
  return [...byKey.values()]
    .sort((a, b) => (a.lifecycleStatus === "past") - (b.lifecycleStatus === "past") || a.eventStartIso.localeCompare(b.eventStartIso))
    .slice(0, eventPages.MAX_EVENTS_PER_VENUE);
}

function streetStart(value = "") {
  const match = normalizedKey(value).match(/^(\d+[a-z]?) (?:(?:north|south|east|west|n|s|e|w|ne|nw|se|sw) )?([a-z0-9]+)/);
  return match ? `${match[1]} ${match[2]}` : "";
}

/** Is the place an event names the venue whose website lists it? */
function isSamePlace(venue = {}, place = null) {
  if (!place) return true;
  const strip = value => normalizedKey(value).replace(/^the /, "");
  const own = strip(venue.proposedLocationName || venue.proposedTitle || "");
  const other = strip(place.name);
  if (own && other && (own === other || own.startsWith(`${other} `) || other.startsWith(`${own} `) || namesNearlyEqual(own, other))) return true;
  const street = streetStart(venue.streetAddress || venue.proposedAddress);
  if (street && street === streetStart(place.street)) return true;
  if (place.latitude != null && place.longitude != null && venue.latitude != null && venue.longitude != null) {
    return Math.abs(place.latitude - venue.latitude) < 0.0015 && Math.abs(place.longitude - venue.longitude) < 0.002;
  }
  return false;
}

/**
 * Attach the events of one page, or of several ({url, html}[]), to the venue whose site they are on.
 * Every event leaves with a venue: this one, or the other place its own data names.
 */
function attachEventsFromHtml(venueRecord = {}, html = "") {
  const pages = Array.isArray(html) ? html : [{url: "", html}];
  const byKey = new Map();
  pages.forEach(page => extractJsonLdEventsFromHtml(page?.html || "").forEach(evt => {
    const key = sameShowKey(evt);
    if (byKey.has(key)) fillEvent(byKey.get(key), evt);
    else byKey.set(key, {...evt, sourceUrl: page.url || ""});
  }));
  const events = [...byKey.values()].slice(0, eventPages.MAX_EVENTS_PER_VENUE);
  if (!events.length) {
    return {
      venue: {
        ...venueRecord,
        relatedEvents: venueRecord.relatedEvents || [],
        legalCompliance: buildLegalCompliance(venueRecord, venueRecord.legalCompliance?.dataProvenance || "google_places+html")
      },
      childEvents: []
    };
  }
  const venuePlacesId = String(venueRecord.placesId || "").replace(/^places\//i, "");
  const childEvents = events.map(({eventPlace, ...rawEvt}) => {
    const here = isSamePlace(venueRecord, eventPlace);
    const sameCountry = !eventPlace?.country || countryCanonical(eventPlace.country) === countryCanonical(venueRecord.country);
    // The event's own address is exact; the venue record may carry the city that was searched.
    const where = {
      proposedLocationName: here ? (venueRecord.proposedLocationName || venueRecord.proposedTitle || eventPlace?.name || "") : eventPlace.name,
      proposedAddress: eventPlace?.street
        ? [eventPlace.street, eventPlace.city, [eventPlace.region, eventPlace.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", ")
        : (here ? venueRecord.proposedAddress || "" : ""),
      streetAddress: eventPlace?.street || (here ? venueRecord.streetAddress || "" : ""),
      city: eventPlace?.city || venueRecord.city || "",
      stateRegion: eventPlace?.region || (eventPlace?.city ? "" : venueRecord.stateRegion || ""),
      country: sameCountry ? venueRecord.country || eventPlace?.country || "" : eventPlace.country,
      latitude: eventPlace?.latitude ?? (here ? venueRecord.latitude ?? null : null),
      longitude: eventPlace?.longitude ?? (here ? venueRecord.longitude ?? null : null)
    };
    const parentPlacesId = here ? venuePlacesId : "";
    // Dates at the venue's zone: eventStartIso (UTC instant), eventDate / eventTime (local).
    const dated = normalizeGate.eventDateFields({...rawEvt, ...where, timeZone: here ? venueRecord.timeZone || "" : ""});
    const evt = {...rawEvt, ...dated};
    if (dated.eventStartIso) {
      evt.lifecycleStatus = normalizeGate.eventEndMs(evt) < Date.now() ? "past" : "upcoming";
    }
    const own = here ? venueRecord : {};
    const merged = {
      ...evt,
      ...where,
      parentPlacesId,
      placesId: parentPlacesId,
      ...(here ? {} : {venueId: `name_${normalizedKey(`${eventPlace.name} ${where.city}`).replace(/ /g, "-")}`}),
      telephone: own.telephone || own.phone || "",
      phone: own.phone || own.telephone || "",
      email: own.email || "",
      officialWebsite: own.officialWebsite || own.website || "",
      website: own.website || own.officialWebsite || "",
      socialMediaHandles: own.socialMediaHandles || {},
      instagramHandle: own.instagramHandle || own.socialMediaHandles?.instagram || "",
      genres: evt.genres?.length ? evt.genres : venueRecord.genres || [],
      categories: [evt.proposedType, "jsonld-event", ...(venueRecord.categories || []).slice(0, 4)],
      sourceUrl: evt.sourceUrl || venueRecord.officialWebsite || venueRecord.sourceUrl || "",
      sourceName: venueRecord.sourceName || "Google Places API",
      sourceConfirmations: {
        ...(venueRecord.sourceConfirmations || {}),
        publicPage: true,
        jsonLdEvent: true
      },
      discoveryMode: venueRecord.discoveryMode || "master-admin-refined-discovery-crawl",
      status: "pendingReview",
      entityKind: "event",
      legalCompliance: buildLegalCompliance(
        {...venueRecord, ...evt},
        "google_places+html+jsonld_event"
      )
    };
    merged.queueDocId = eventDocId({
      placesId: parentPlacesId,
      venueId: merged.venueId || "",
      startIso: evt.eventStartIso,
      title: evt.proposedTitle
    });
    return merged;
  });
  return {
    venue: {
      ...venueRecord,
      relatedEvents: childEvents.filter(e => e.lifecycleStatus !== "past" && e.parentPlacesId === venuePlacesId).map(e => ({
        queueDocId: e.queueDocId,
        proposedTitle: e.proposedTitle,
        eventStartIso: e.eventStartIso,
        ticketUrl: e.ticketUrl || "",
        lifecycleStatus: e.lifecycleStatus
      })),
      legalCompliance: buildLegalCompliance(
        venueRecord,
        "google_places+html+jsonld_event"
      )
    },
    childEvents
  };
}

/** A page with two or more shows, all at one named place, describes that venue. Null for any other page. */
function venueFromProgrammePage(html = "") {
  const events = extractJsonLdEventsFromHtml(html);
  const places = events.map(evt => evt.eventPlace).filter(Boolean);
  if (events.length < 2 || places.length !== events.length || places.some(place => normalizedKey(place.name) !== normalizedKey(places[0].name))) return null;
  const place = places[0];
  return {
    entityKind: "venue",
    proposedType: "liveVenue",
    proposedTitle: place.name,
    proposedLocationName: place.name,
    proposedDescription: "",
    proposedDate: "",
    proposedTime: "",
    ticketUrl: "",
    streetAddress: place.street,
    proposedAddress: [place.street, place.city, [place.region, place.postalCode].filter(Boolean).join(" ")].filter(Boolean).join(", "),
    city: place.city,
    stateRegion: place.region,
    ...(place.country ? {country: place.country} : {}),
    latitude: place.latitude,
    longitude: place.longitude,
    categories: ["live venue", "public-source-extracted"],
    genres: [...new Set(events.flatMap(evt => evt.genres || []))].slice(0, 6)
  };
}

/**
 * City and state of a Google place. A search for "Washington, DC" also returns the suburbs: the
 * Fillmore is in Silver Spring, Maryland. United States only, because elsewhere Google answers in
 * the search language ("München") and the searched name is the one FloqR uses.
 */
function placeCity(components = [], job = {}) {
  const searched = {city: job.city || "", stateRegion: job.stateRegion || ""};
  const part = type => (Array.isArray(components) ? components : []).find(item => (item?.types || []).includes(type))?.longText || "";
  const city = part("locality") || part("postal_town");
  if (!city || countryCanonical(job.country) !== "united states" || languageIsNotEnglish(job.language)) return searched;
  const wanted = ` ${normalizedKey(job.city)} `;
  if (wanted.includes(` ${normalizedKey(city)} `)) return searched;
  return {city, stateRegion: part("administrative_area_level_1") || searched.stateRegion};
}

function languageIsNotEnglish(language = "") {
  return !!language && !/^en(?:glish)?$/i.test(String(language).trim());
}

/** Same title, but not the same show: another local day, or another ticket page. */
function differentShows(a = {}, b = {}) {
  const day = row => String(row.eventDate || "").slice(0, 10);
  if (day(a) && day(b)) return day(a) !== day(b);
  const ticket = row => (sameShowKey(row).startsWith("ticket|") ? sameShowKey(row) : "");
  return !!(ticket(a) && ticket(b) && ticket(a) !== ticket(b));
}

function mergeQueuePolicy(existing = {}, incoming = {}) {
  const status = String(existing.status || "");
  const protectedStatuses = new Set(["approved", "rejected", "deleted", "duplicate"]);
  // Marked duplicate by a person: a later crawl never puts it back in review.
  const markedDuplicate = isConfirmedDuplicate(existing);
  const preserveHuman = protectedStatuses.has(status) || markedDuplicate || existing.crawlScope === "updates-only" || incoming.crawlScope === "updates-only";
  const dynamicKeys = [
    "artistsOrDjs", "promoters", "ticketUrl", "proposedDate", "proposedTime",
    "eventStartIso", "eventEndIso", "missingDatapoints", "aiSummary", "aiConfidenceScore",
    "aiStarRating", "aiRatingReasons", "relatedEvents", "legalCompliance", "lifecycleStatus",
    "crawlerDateSource", "extractedImages", "categories", "genres", "searchQuery",
    "placesRating", "placesUserRatingCount", "businessStatus", "socialPagesFetched",
    "autoApproveDecision", "publishConfidence",
    "duplicateFlag", "duplicateCandidateIds", "duplicateReasons", "duplicateMatch",
    "entityKind", "venueCategory", "eventCategory", "kindLabel", "listingClass",
    "importGatesSnapshot", "crawlResultStatus"
  ];
  const out = {...existing, ...incoming};
  if (preserveHuman) {
    // Protect contact / identity fields humans or prior approve already set.
    ["email", "telephone", "phone", "officialWebsite", "website", "proposedAddress",
      "streetAddress", "socialMediaHandles", "instagramHandle", "agePolicy"].forEach(key => {
      if (existing[key]) out[key] = existing[key];
    });
    if (existing.socialMediaHandles) {
      out.socialMediaHandles = {
        ...(incoming.socialMediaHandles || {}),
        ...existing.socialMediaHandles
      };
    }
    out.status = markedDuplicate ? "duplicate" : existing.status;
    out.approvedCollection = existing.approvedCollection || incoming.approvedCollection || "";
    out.approvedRecordId = existing.approvedRecordId || incoming.approvedRecordId || "";
    out.crawlScope = existing.crawlScope || incoming.crawlScope || "updates-only";
  }
  dynamicKeys.forEach(key => {
    if (incoming[key] !== undefined) out[key] = incoming[key];
  });
  if (markedDuplicate) {
    out.duplicateFlag = true;
    out.duplicateMarked = true;
    out.duplicateOf = existing.duplicateOf || incoming.duplicateOf || null;
  }
  out.updatedAt = incoming.updatedAt;
  out.lastCrawledAtIso = new Date().toISOString();
  return out;
}

module.exports = {
  CRAWL_USER_AGENT,
  PLACES_JOB_CONCURRENCY,
  HOST_MIN_DELAY_MS,
  SECONDARY_FOLLOW_LIMIT,
  mapPool,
  waitForHostBudget,
  sleep,
  normalizedKey,
  sha1Hex,
  placesDocId,
  eventDocId,
  websiteDocId,
  resolveQueueDocId,
  isTimedEventRecord,
  isEuUkCountry,
  buildLegalCompliance,
  extractJsonLdNodes,
  extractJsonLdEventsFromHtml,
  attachEventsFromHtml,
  venueFromProgrammePage,
  placeCity,
  differentShows,
  mergeQueuePolicy,
  toIsoStart
};
