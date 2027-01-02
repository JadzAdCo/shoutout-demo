"use strict";
/**
 * Puts Ticketmaster venues and events through FloqR's own crawl steps (ADR 0067): classify, duplicate check, queue,
 * auto-publish rules. `pipeline` is the crawler's own functions; nothing here decides on its own what goes live.
 *
 * Venue first: a venue that is not live yet goes to review with its shows listed on it. Once it is live, the next
 * import adds each show as an event tied to that venue.
 */
const core = require("./ticketmaster-core");
const gates = require("./discovery-gates-core");
const crawlCore = require("./discovery-crawl-core");

const NEW_VENUES_PER_RUN = 60;
const CLOSED = new Set(["rejected", "deleted", "duplicate"]);
const bare = id => String(id || "").replace(/^places\//i, "");
const isClosed = row => CLOSED.has(String(row?.status || "")) || gates.isConfirmedDuplicate(row);
const empty = value => value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length);

/** Only what the saved row is missing: another source's details and a person's edits stay. */
function gapsFor(existing = {}, incoming = {}, keys = []) {
  return Object.fromEntries(keys.filter(key => empty(existing[key]) && !empty(incoming[key])).map(key => [key, incoming[key]]));
}
const EVENT_GAPS = ["ticketUrl", "ticketProvider", "artistsOrDjs", "promoters", "genres", "extractedImages", "agePolicy", "ticketmasterEventId", "ticketmasterLinkId"];
const VENUE_GAPS = ["proposedAddress", "streetAddress", "postalCode", "latitude", "longitude", "telephone", "phone", "genres"];
const DATE_KEYS = ["eventDate", "eventTime", "eventDay", "eventTimeZone", "eventStartIso", "eventEndIso"];

/** Reads whole collections: the normal crawl's 800-row sample is too small to rule out a duplicate. */
async function readAll(db, name, documentId, maxDocs = 20000) {
  const rows = [];
  let last = null;
  while (rows.length < maxDocs) {
    let query = db.collection(name).orderBy(documentId).limit(500);
    if (last) query = query.startAfter(last);
    const snap = await query.get();
    snap.docs.forEach(doc => rows.push({...doc.data(), id: doc.id, collection: name}));
    if (snap.docs.length < 500) return rows;
    last = snap.docs[snap.docs.length - 1];
  }
  throw new Error(`${name} is larger than ${maxDocs} records: the duplicate check would be incomplete`);
}

async function loadUniverse(db, documentId) {
  const [clubs, events, queue] = await Promise.all(["clubLocations", "events", "aiDiscoveryQueue"].map(name => readAll(db, name, documentId)));
  return [
    ...gates.withMergedClubs(clubs).filter(row => row.status !== "deleted"),
    ...events.filter(row => row.status !== "deleted").map(row => ({
      ...row, entityKind: "event", proposedTitle: row.eventName || row.title || "",
      proposedLocationName: row.locationName || row.venueName || "", proposedAddress: row.fullAddress || row.address || ""
    })),
    // Turned-down rows stay in, so a show or venue a person said no to is recognised and left alone.
    ...queue
  ];
}

/** The live listing first, else the surest one waiting in the queue. */
function sureMatch(record, rows, collections) {
  return gates.findDuplicates(record, rows)
    .filter(match => match.score >= gates.SURE_DUPLICATE_SCORE && collections.includes(match.collection))
    .sort((a, b) => (b.collection !== "aiDiscoveryQueue") - (a.collection !== "aiDiscoveryQueue") || b.score - a.score)[0] || null;
}

/** An event at a live venue: the venue's own address and contact details win over Ticketmaster's. */
function tieToVenue(record, live) {
  const socials = live.socialMediaHandles || {};
  const phone = live.telephone || live.phone || record.telephone;
  const website = live.officialWebsite || live.website || "";
  return {
    ...record,
    onboardedListingId: live.id,
    onboardedCollection: "clubLocations",
    ...(live.placesId ? {parentPlacesId: bare(live.placesId)} : {}),
    proposedLocationName: live.locationName || live.brandName || record.proposedLocationName,
    proposedAddress: live.fullAddress || live.address || live.streetAddress || record.proposedAddress,
    city: live.city || record.city, stateRegion: live.stateRegion || live.region || record.stateRegion, country: live.country || record.country,
    latitude: record.latitude ?? live.latitude ?? null, longitude: record.longitude ?? live.longitude ?? null,
    telephone: phone, phone, email: live.email || "", officialWebsite: website, website,
    socialMediaHandles: socials, instagramHandle: live.instagramHandle || socials.instagram || ""
  };
}

/**
 * Cities first, then every known Ticketmaster venue that no city covered.
 * @param {Object} options db, pipeline, client, markets, venueIds, lookupPlace, documentId, serverTime, now, deadlineMs
 */
async function importMarkets(options) {
  const {db, pipeline, client, markets, documentId, serverTime, runId = "", now = Date.now, deadlineMs = Infinity} = options;
  const lookupPlace = options.lookupPlace || (async () => null);
  const counts = {
    marketsDone: 0, venuesRead: 0, showsFound: 0, leftOut: 0, venuesNew: 0, venuesUpdated: 0, eventsAdded: 0, eventsUpdated: 0,
    unchanged: 0, alreadyListed: 0, waitingForVenue: 0, canceled: 0, turnedDown: 0, venuesNextRun: 0, failed: 0
  };
  const universe = await loadUniverse(db, documentId);
  // What the crawler compares with, the same way as its own runs: without the rows a person turned down.
  const open = universe.filter(row => !(row.collection === "aiDiscoveryQueue" && ["deleted", "rejected"].includes(row.status)));
  pipeline.setUniverse(open);
  const queue = new Map();
  const byLink = new Map();
  const byVenueId = new Map();
  const note = row => {
    if (row.collection === "aiDiscoveryQueue") {
      queue.set(row.id, row);
      if (row.entityKind !== "event" && row.ticketmasterVenueId) byVenueId.set(row.ticketmasterVenueId, row);
    }
    const link = row.ticketmasterLinkId || core.ticketLinkId(row.ticketUrl);
    if (link && (row.collection === "events" || row.entityKind === "event")) byLink.set(link, [...(byLink.get(link) || []), row]);
  };
  universe.forEach(note);
  const queueRef = id => db.collection("aiDiscoveryQueue").doc(id);
  const patchQueue = async (row, patch) => {
    await queueRef(row.id).set({...patch, updatedAt: serverTime()}, {merge: true});
    Object.assign(row, patch);
  };
  const save = async (record, fingerprint) => {
    const id = await pipeline.write(await pipeline.classify({...record, crawlRunId: runId, ticketmasterFingerprint: fingerprint}));
    if (!id) return "";
    const row = {...record, id, queueDocId: id, collection: "aiDiscoveryQueue", ticketmasterFingerprint: fingerprint};
    if (!queue.has(id)) { universe.push(row); open.push(row); }
    note(row);
    return id;
  };

  async function handleEvent(record, live) {
    const own = queue.get(record.queueDocId);
    // Ticketmaster called it off earlier and it is on again: a person's "no" is never reopened this way.
    if (own?.status === "deleted" && /^Ticketmaster:/.test(own.removedReason || "") && !core.isHalted(record)) {
      await patchQueue(own, {status: "pendingReview", lifecycleStatus: "upcoming", removedReason: "", ticketmasterFingerprint: ""});
    }
    if (own && isClosed(own)) { counts.turnedDown += 1; return; }
    if (core.isHalted(record)) {
      if (!own) return;
      if (own.ticketmasterStatus === record.ticketmasterStatus) { counts.unchanged += 1; return; }
      // Only a live event this very row published. It is hidden, not erased.
      if (own.approvedCollection === "events" && own.approvedRecordId) {
        const ref = db.collection("events").doc(own.approvedRecordId);
        const snap = await ref.get();
        if (snap.exists && snap.data().approvedFromDiscoveryQueueId === own.id) {
          await ref.set({active: false, status: "deleted", lifecycleStatus: "removed", removedReason: `Ticketmaster: ${record.ticketmasterStatus}`, updatedAt: serverTime()}, {merge: true});
        }
      }
      await patchQueue(own, {status: "deleted", lifecycleStatus: "removed", ticketmasterStatus: record.ticketmasterStatus, removedReason: `Ticketmaster: ${record.ticketmasterStatus}`});
      counts.canceled += 1;
      return;
    }
    if (own && own.ticketmasterFingerprint === core.fingerprint(record)) { counts.unchanged += 1; return; }
    if (!own) {
      const linked = (byLink.get(record.ticketmasterLinkId) || [])[0];
      const match = linked ? {id: linked.id, collection: linked.collection} : sureMatch(tieToVenue(record, live), universe, ["events", "aiDiscoveryQueue"]);
      if (match) {
        const row = match.collection === "aiDiscoveryQueue" ? queue.get(match.id) : null;
        if (row && isClosed(row)) { counts.turnedDown += 1; return; }
        const patch = row ? gapsFor(row, record, EVENT_GAPS) : {};
        if (Object.keys(patch).length) await patchQueue(row, patch);
        counts.alreadyListed += 1;
        return;
      }
    }
    if (own?.status === "approved") {
      // Already live: follow a moved date or time, unless a person changed it in FloqR. Nothing else is touched.
      const ref = own.approvedRecordId ? db.collection("events").doc(own.approvedRecordId) : null;
      const snap = ref ? await ref.get() : null;
      const now = snap?.exists ? snap.data() : null;
      const dates = Object.fromEntries(DATE_KEYS.filter(key => record[key] !== undefined).map(key => [key, record[key]]));
      if (now && now.approvedFromDiscoveryQueueId === own.id && now.eventStartIso === own.eventStartIso && now.eventStartIso !== record.eventStartIso) {
        await ref.set({...dates, updatedAt: serverTime()}, {merge: true});
      }
      await patchQueue(own, {
        ...dates, proposedDate: record.proposedDate || "", proposedTime: record.proposedTime || "",
        ticketmasterStatus: record.ticketmasterStatus, ticketmasterFingerprint: core.fingerprint(record)
      });
      counts.eventsUpdated += 1;
      return;
    }
    const id = await save(tieToVenue(record, live), core.fingerprint(record));
    if (id) counts[own ? "eventsUpdated" : "eventsAdded"] += 1;
  }

  async function handleVenue(events) {
    let venue = core.venueRecord(events);
    const primary = id => universe.find(row => row.collection === "clubLocations" && row.id === id && !row.mergedCopy) || null;
    const liveMatch = sureMatch(venue, universe, ["clubLocations"]);
    let live = liveMatch ? primary(liveMatch.id) : null;
    let own = byVenueId.get(venue.ticketmasterVenueId) || queue.get(venue.queueDocId);
    if (!live && own?.approvedCollection === "clubLocations") {
      live = primary(own.approvedRecordId);
    }
    if (live) {
      for (const event of events) {
        try { await handleEvent(event, live); } catch (error) {
          counts.failed += 1;
          console.warn(`Ticketmaster event skipped (${event.ticketmasterEventId}):`, error.message);
        }
      }
      return;
    }
    if (!venue.relatedEventCount) return;
    counts.waitingForVenue += venue.relatedEventCount;
    const shows = {relatedEvents: venue.relatedEvents, relatedEventCount: venue.relatedEventCount, ticketmasterVenueId: venue.ticketmasterVenueId, ticketmasterFingerprint: core.fingerprint(venue)};
    if (!own) {
      const match = sureMatch(venue, universe, ["aiDiscoveryQueue"]);
      own = match ? queue.get(match.id) : null;
    }
    if (!own) {
      if (counts.venuesNew >= NEW_VENUES_PER_RUN) { counts.venuesNextRun += 1; return; }
      const place = await lookupPlace(venue);
      if (place) {
        venue = {...venue, ...place, queueDocId: crawlCore.placesDocId(place.placesId), sourceConfirmations: {...venue.sourceConfirmations, googlePlaces: true}};
        // The Google id can reveal a listing that goes by another name.
        const sameId = row => row.placesId && bare(row.placesId) === bare(place.placesId);
        const hit = universe.find(row => row.collection === "clubLocations" && sameId(row));
        const known = hit ? primary(hit.id) : null;
        if (known) { for (const event of events) await handleEvent(event, known); return; }
        own = queue.get(venue.queueDocId) || [...queue.values()].find(row => row.entityKind !== "event" && sameId(row));
      }
    }
    if (own) {
      if (isClosed(own)) { counts.turnedDown += 1; return; }
      if (own.ticketmasterFingerprint === shows.ticketmasterFingerprint) { counts.unchanged += 1; return; }
      await patchQueue(own, {...gapsFor(own, venue, VENUE_GAPS), ...shows});
      byVenueId.set(venue.ticketmasterVenueId, own);
      counts.venuesUpdated += 1;
      return;
    }
    if (await save(venue, shows.ticketmasterFingerprint)) counts.venuesNew += 1;
  }

  const problems = [];
  const seen = new Set();
  let stopped = false;
  /** False when the time ran out before the last venue. */
  async function handleShows(raw) {
    const {venues, skipped} = core.groupByVenue(raw);
    counts.showsFound += raw.length;
    counts.leftOut += skipped;
    // The busiest venues first, in case the run has to stop.
    venues.sort((a, b) => b.length - a.length);
    for (const events of venues) {
      if (now() >= deadlineMs) return false;
      seen.add(events[0].ticketmasterVenueId);
      try { await handleVenue(events); } catch (error) {
        counts.failed += 1;
        console.warn(`Ticketmaster venue skipped (${events[0].ticketmasterVenueId}):`, error.message);
      }
    }
    return true;
  }
  for (const market of markets) {
    if (now() >= deadlineMs) break;
    let raw;
    try { raw = await client.readMarket(market); } catch (error) {
      problems.push(`${market.city}: ${error.message}`);
      if (["key", "quota", "deadline"].includes(error.code)) { stopped = true; break; }
      counts.marketsDone += 1;
      continue;
    }
    if (!await handleShows(raw)) break;
    counts.marketsDone += 1;
  }
  const knownIds = markets.length ? [...byVenueId].filter(([, row]) => !isClosed(row)).map(([id]) => id) : [];
  for (const venueId of new Set([...(options.venueIds || []), ...knownIds].map(core.venueIdOf).filter(Boolean))) {
    if (stopped || now() >= deadlineMs) break;
    if (seen.has(venueId)) continue;
    try {
      if (!await handleShows(await client.readMarket({venueId}))) break;
      counts.venuesRead += 1;
    } catch (error) {
      problems.push(`Venue ${venueId}: ${error.message}`);
      stopped = ["key", "quota", "deadline"].includes(error.code);
    }
  }
  return {counts, problems, calls: client.stats.calls, remainingToday: client.stats.remainingToday};
}

/** Start where the last run stopped, so every city gets its turn. */
function rotate(markets = [], start = 0) {
  if (!markets.length) return [];
  const at = ((Number(start) || 0) % markets.length + markets.length) % markets.length;
  return [...markets.slice(at), ...markets.slice(0, at)];
}

module.exports = {importMarkets, rotate, gapsFor, tieToVenue, NEW_VENUES_PER_RUN};
