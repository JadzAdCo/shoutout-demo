"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./ticketmaster-core");
const {importMarkets, rotate} = require("./ticketmaster-import");
const gates = require("./discovery-gates-core");

const NOW = Date.parse("2026-12-31T12:00:00Z");
const KEY = "abcdEFGH1234567890";
const market = {key: "US|washington", city: "Washington", countryCode: "US", point: [38.9072, -77.0369]};
const fillmore = {
  id: "KovZpZA1", name: "The Fillmore Silver Spring", timezone: "America/New_York", postalCode: "20910",
  city: {name: "Silver Spring"}, state: {name: "Maryland", stateCode: "MD"}, country: {name: "United States Of America", countryCode: "US"},
  address: {line1: "8656 Colesville Road"}, location: {longitude: "-77.0278", latitude: "38.9975"},
  boxOfficeInfo: {phoneNumberDetail: "Box office: (301) 960-9999"}
};
function show(id, name, over = {}) {
  return {
    id, name, url: `https://www.ticketmaster.com/some-show/event/15006541${id}`,
    images: [{ratio: "16_9", width: 1024, height: 576, url: "https://s1.ticketm.net/a.jpg"}, {ratio: "4_3", width: 100, url: "https://s1.ticketm.net/b.jpg"}],
    dates: {start: {localDate: "2027-01-15", localTime: "20:00:00", dateTime: "2027-01-16T01:00:00Z"}, status: {code: "onsale"}},
    classifications: [{primary: true, family: false, segment: {name: "Music"}, genre: {name: "Hip-Hop/Rap"}, subGenre: {name: "Undefined"}}],
    _embedded: {venues: [fillmore], attractions: [{name: "Night Act"}]},
    ...over
  };
}

test("a show becomes an event with its venue, local date, ticket link and line-up", () => {
  const row = core.eventRecord(show("AAA1", "Night Act Live"));
  assert.equal(row.entityKind, "event");
  assert.equal(row.proposedLocationName, "The Fillmore Silver Spring");
  assert.equal(row.eventDate, "2027-01-15");
  assert.equal(row.eventTime, "20:00");
  assert.equal(row.eventStartIso, "2027-01-16T01:00:00.000Z");
  assert.equal(row.country, "United States");
  assert.equal(row.telephone, "+13019609999");
  assert.deepEqual(row.genres, ["Hip Hop"]);
  assert.deepEqual(row.extractedImages, ["https://s1.ticketm.net/a.jpg"]);
  assert.equal(row.ticketmasterLinkId, "15006541AAA1");
  assert.equal(gates.classifyEntity(row).entityKind, "event");
});

test("no venue or no date: no event", () => {
  assert.equal(core.eventRecord(show("A", "X", {_embedded: {venues: []}})), null);
  assert.equal(core.eventRecord(show("A", "X", {_embedded: undefined})), null);
  assert.equal(core.eventRecord(show("A", "X", {dates: {start: {localDate: "2027-01-15", dateTBD: true}}})), null);
});

test("nightlife only", () => {
  const kind = (segment, genre, more = {}) => ({classifications: [{primary: true, segment: {name: segment}, genre: {name: genre}, ...more}]});
  assert.ok(core.isNightlifeEvent(show("A", "Rap night")));
  assert.ok(core.isNightlifeEvent(show("A", "Stand-up", kind("Arts & Theatre", "Comedy"))));
  assert.ok(!core.isNightlifeEvent(show("A", "Symphony", kind("Music", "Classical"))));
  assert.ok(!core.isNightlifeEvent(show("A", "Ballgame", kind("Sports", "Basketball"))));
  assert.ok(!core.isNightlifeEvent(show("A", "Kids", kind("Music", "Pop", {family: true}))));
  assert.ok(!core.isNightlifeEvent(show("A", "Parking: Night Act")));
});

test("the ticket link id reads Ticketmaster links only", () => {
  assert.equal(core.ticketLinkId("https://www.ticketmaster.com/event/1500654109527A6B?x=1"), "1500654109527A6B");
  assert.equal(core.ticketLinkId("https://ticketmaster.com.example.org/event/1500654109527A6B"), "");
  assert.equal(core.ticketLinkId("https://example.org/event/1500654109527A6B"), "");
});

test("Washington means DC, Washington State means Seattle, each city once", () => {
  const jobs = [
    {city: "Washington, DC", country: "United States", stateRegion: "District of Columbia"},
    {city: "Washington, DC", country: "United States", genre: "House"},
    {city: "Washington State", country: "United States", stateRegion: "Washington", marketId: "washington-state"},
    {city: "Lyon", country: "France"}
  ];
  const markets = core.marketsFromCriteria({structuredPlan: {jobs}});
  assert.deepEqual(markets.map(row => row.key), ["US|washington", "US|seattle", "FR|lyon"]);
  assert.equal(markets[2].point, null);
  assert.equal(core.geohash(57.64911, 10.40744, 8), "u4pruydq");
});

test("the placeholder is not a key, and errors never show the key", async () => {
  assert.equal(core.usableKey("not-configured"), "");
  assert.equal(core.usableKey(` ${KEY} `), KEY);
  const client = core.createClient({apiKey: KEY, wait: async () => {}, now: () => NOW, fetchImpl: async url => { throw new Error(`failed ${url}`); }});
  await assert.rejects(client.readMarket(market), error => !error.message.includes(KEY));
});

test("a range with more than 1,000 shows is split, and pages stay under the limit", async () => {
  const asked = [];
  const client = core.createClient({apiKey: KEY, wait: async () => {}, now: () => NOW, fetchImpl: async href => {
    const query = new URL(href).searchParams;
    const days = (Date.parse(query.get("endDateTime")) - Date.parse(query.get("startDateTime"))) / 86400000;
    const total = days > 20 ? 1500 : 900;
    asked.push({days, page: Number(query.get("page"))});
    return {ok: true, headers: new Map([["rate-limit-available", "4000"]]), json: async () => ({
      page: {totalElements: total, totalPages: Math.ceil(total / 200)},
      _embedded: {events: [show(`${query.get("startDateTime")}p${query.get("page")}`, "N")]}
    })};
  }});
  const events = await client.readMarket(market, {daysAhead: 30});
  assert.ok(asked.every(row => row.page * 200 < 1000));
  assert.equal(events.length, 10);
  assert.equal(client.stats.remainingToday, 4000);
});

/** A small in-memory Firestore: only what the import uses. */
function memoryDb(seed = {}) {
  const data = Object.fromEntries(["clubLocations", "events", "aiDiscoveryQueue"].map(name => [name, new Map(Object.entries(seed[name] || {}))]));
  return {data, collection: name => {
    const query = after => ({
      limit: () => query(after), startAfter: doc => query(doc.id),
      get: async () => ({docs: [...data[name].keys()].sort().filter(id => !after || id > after).slice(0, 500).map(id => ({id, data: () => ({...data[name].get(id)})}))})
    });
    return {orderBy: () => query(null), doc: id => ({
      get: async () => ({exists: data[name].has(id), data: () => data[name].get(id)}),
      set: async (patch, options) => { data[name].set(id, {...(options?.merge ? data[name].get(id) : {}), ...patch}); }
    })};
  }};
}
async function runImport(db, shows, extra = {}) {
  let universe = [];
  const pipeline = {
    setUniverse: rows => { universe = rows; },
    classify: async record => gates.applyDuplicateStamp(record, gates.findDuplicates(record, universe)),
    write: async record => { await db.collection("aiDiscoveryQueue").doc(record.queueDocId).set({status: "pendingReview", ...record}, {merge: true}); return record.queueDocId; }
  };
  return importMarkets({
    db, pipeline, markets: [market], documentId: "__name__", serverTime: () => "now", now: () => NOW,
    client: {readMarket: async () => shows, stats: {calls: 1, remainingToday: 4999}}, ...extra
  });
}
const liveFillmore = {
  locationName: "The Fillmore Silver Spring", city: "Silver Spring", stateRegion: "Maryland", country: "United States",
  fullAddress: "8656 Colesville Rd, Silver Spring, MD 20910", telephone: "+13019609999", email: "box@fillmore.example", status: "active"
};

test("a new venue goes to review as a venue, with its shows on it and no loose events", async () => {
  const db = memoryDb();
  const {counts} = await runImport(db, [show("AAA1", "Night Act Live"), show("BBB2", "Second Act")]);
  assert.equal(counts.venuesNew, 1);
  assert.equal(counts.waitingForVenue, 2);
  const rows = [...db.data.aiDiscoveryQueue.values()];
  assert.equal(rows.length, 1);
  assert.equal(rows[0].entityKind, "venue");
  assert.equal(rows[0].proposedType, "liveVenue");
  assert.equal(rows[0].relatedEvents.length, 2);
  const again = await runImport(db, [show("AAA1", "Night Act Live"), show("BBB2", "Second Act")]);
  assert.equal(again.counts.unchanged, 1);
  assert.equal(db.data.aiDiscoveryQueue.size, 1);
});

test("at a live venue each show becomes an event tied to it, with the venue's contact details", async () => {
  const db = memoryDb({clubLocations: {"fillmore": liveFillmore}});
  const {counts} = await runImport(db, [show("AAA1", "Night Act Live")]);
  assert.equal(counts.eventsAdded, 1);
  const [row] = db.data.aiDiscoveryQueue.values();
  assert.equal(row.entityKind, "event");
  assert.equal(row.onboardedListingId, "fillmore");
  assert.equal(row.email, "box@fillmore.example");
  assert.equal(row.duplicateFlag, false);
});

test("the same show from the venue's website is filled in, not added again", async () => {
  const site = {
    entityKind: "event", proposedType: "concert", status: "pendingReview", proposedTitle: "NIGHT ACT - tour", proposedLocationName: "The Fillmore Silver Spring",
    city: "Silver Spring", country: "United States", proposedDate: "2027-01-15", ticketUrl: "https://www.ticketmaster.com/event/15006541AAA1", artistsOrDjs: [], email: "kept@fillmore.example"
  };
  const db = memoryDb({clubLocations: {"fillmore": liveFillmore}, aiDiscoveryQueue: {"evt_site": site}});
  const {counts} = await runImport(db, [show("AAA1", "Night Act Live")]);
  assert.equal(counts.alreadyListed, 1);
  assert.equal(db.data.aiDiscoveryQueue.size, 1);
  const row = db.data.aiDiscoveryQueue.get("evt_site");
  assert.deepEqual(row.artistsOrDjs, ["Night Act"]);
  assert.equal(row.proposedTitle, "NIGHT ACT - tour");
  assert.equal(row.email, "kept@fillmore.example");
});

test("same venue, day and title without a link is also a duplicate; a live event is not added again", async () => {
  const live = {eventName: "Night Act Live", locationName: "The Fillmore Silver Spring", city: "Silver Spring", country: "United States", eventDate: "2027-01-15", status: "active"};
  const db = memoryDb({clubLocations: {"fillmore": liveFillmore}, events: {"e1": live}});
  const {counts} = await runImport(db, [show("AAA1", "Night Act Live")]);
  assert.equal(counts.alreadyListed, 1);
  assert.equal(db.data.aiDiscoveryQueue.size, 0);
  assert.deepEqual(db.data.events.get("e1"), live);
});

test("what a person turned down stays out", async () => {
  for (const status of ["rejected", "deleted", "duplicate"]) {
    const row = {entityKind: "venue", status, proposedLocationName: "The Fillmore Silver Spring", city: "Silver Spring", country: "United States"};
    const db = memoryDb({aiDiscoveryQueue: {"place_x": row}});
    const {counts} = await runImport(db, [show("AAA1", "Night Act Live")]);
    assert.equal(counts.turnedDown, 1, status);
    assert.deepEqual([...db.data.aiDiscoveryQueue.values()], [row], status);
  }
});

test("a called-off show is hidden when this import published it, and comes back when it is on again", async () => {
  const record = core.eventRecord(show("AAA1", "Night Act Live"));
  const queue = {...record, status: "approved", approvedCollection: "events", approvedRecordId: "e1", ticketmasterFingerprint: core.fingerprint(record)};
  const event = {eventName: "Night Act Live", status: "active", active: true, approvedFromDiscoveryQueueId: record.queueDocId, eventStartIso: record.eventStartIso, locationName: "The Fillmore Silver Spring"};
  const db = memoryDb({clubLocations: {"fillmore": liveFillmore}, events: {"e1": event}, aiDiscoveryQueue: {[record.queueDocId]: queue}});
  const off = show("AAA1", "Night Act Live");
  off.dates.status.code = "canceled";
  assert.equal((await runImport(db, [off])).counts.canceled, 1);
  assert.equal(db.data.events.get("e1").status, "deleted");
  assert.equal(db.data.events.get("e1").eventName, "Night Act Live");
  await runImport(db, [show("AAA1", "Night Act Live")]);
  assert.equal(db.data.aiDiscoveryQueue.get(record.queueDocId).status, "pendingReview");
});

test("a moved date follows to the live event, unless a person changed it", async () => {
  const record = core.eventRecord(show("AAA1", "Night Act Live"));
  const moved = show("AAA1", "Night Act Live");
  moved.dates.start = {localDate: "2027-02-20", dateTime: "2027-02-21T01:00:00Z"};
  for (const [start, expected] of [[record.eventStartIso, "2027-02-21T01:00:00.000Z"], ["2027-01-17T01:00:00.000Z", "2027-01-17T01:00:00.000Z"]]) {
    const queue = {...record, status: "approved", approvedCollection: "events", approvedRecordId: "e1", ticketmasterFingerprint: core.fingerprint(record)};
    const db = memoryDb({clubLocations: {"fillmore": liveFillmore}, aiDiscoveryQueue: {[record.queueDocId]: queue},
      events: {"e1": {eventName: "Night Act Live", status: "active", approvedFromDiscoveryQueueId: record.queueDocId, eventStartIso: start}}});
    await runImport(db, [moved]);
    assert.equal(db.data.events.get("e1").eventStartIso, expected);
    assert.equal(db.data.events.size, 1);
  }
});

test("a venue known to Google under another name is recognised by its Google id", async () => {
  const db = memoryDb({clubLocations: {"old-name": {...liveFillmore, locationName: "Silver Hall", fullAddress: "", telephone: "", placesId: "ChIJfill"}}});
  const {counts} = await runImport(db, [show("AAA1", "Night Act Live")], {lookupPlace: async () => ({placesId: "ChIJfill", telephone: "", phone: "", officialWebsite: "", website: ""})});
  assert.equal(counts.eventsAdded, 1);
  assert.equal([...db.data.aiDiscoveryQueue.values()][0].onboardedListingId, "old-name");
});

test("one venue is asked for by its Ticketmaster id, in one question", async () => {
  const asked = [];
  const client = core.createClient({apiKey: KEY, wait: async () => {}, now: () => NOW, fetchImpl: async href => {
    asked.push(new URL(href).searchParams);
    return {ok: true, headers: new Map(), json: async () => ({page: {totalElements: 1, totalPages: 1}, _embedded: {events: [show("AAA1", "N")]}})};
  }});
  assert.equal((await client.readMarket({venueId: "KovZpZA6tFlA"})).length, 1);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].get("venueId"), "KovZpZA6tFlA");
  assert.equal(asked[0].get("geoPoint") || asked[0].get("city"), null);
  assert.equal(core.venueIdOf("https://example.org/x"), "");
});

test("a known venue no city covered is read by its id; covered and turned-down venues are not", async () => {
  const row = (id, status) => ({entityKind: "venue", status, ticketmasterVenueId: id, proposedLocationName: `Hall ${id}`, city: "Reno", country: "United States"});
  const db = memoryDb({aiDiscoveryQueue: {a: row("KovFarAway1", "pendingReview"), b: row("KovRejected", "rejected")}});
  const asked = [];
  const client = {stats: {calls: 1}, readMarket: async place => { asked.push(place.venueId || place.city); return place.venueId ? [] : [show("AAA1", "Night Act Live")]; }};
  const {counts} = await runImport(db, [], {client, venueIds: ["KovZpZA1"]});
  assert.deepEqual(asked, ["Washington", "KovFarAway1"]);
  assert.equal(counts.venuesRead, 1);
  asked.length = 0;
  await runImport(memoryDb(), [], {client, markets: [], venueIds: ["KovZpZA1"]});
  assert.deepEqual(asked, ["KovZpZA1"]);
});

test("two nights under one title are two events", async () => {
  const db = memoryDb({clubLocations: {"fillmore": liveFillmore}});
  const second = show("BBB2", "Night Act Live", {dates: {start: {localDate: "2027-01-16", dateTime: "2027-01-17T01:00:00Z"}, status: {code: "onsale"}}});
  const {counts} = await runImport(db, [show("AAA1", "Night Act Live"), second]);
  assert.equal(counts.eventsAdded, 2);
  assert.deepEqual([...db.data.aiDiscoveryQueue.values()].map(row => row.eventDate).sort(), ["2027-01-15", "2027-01-16"]);
});

test("cities take turns, and a refused key stops the run", async () => {
  assert.deepEqual(rotate(["a", "b", "c"], 4), ["b", "c", "a"]);
  const refused = Object.assign(new Error("Ticketmaster refused the key"), {code: "key"});
  const result = await runImport(memoryDb(), [], {markets: [market, market], client: {stats: {calls: 1}, readMarket: async () => { throw refused; }}});
  assert.equal(result.counts.marketsDone, 0);
  assert.equal(result.problems.length, 1);
});

test("the crawler shares its real steps with the import, and none of them becomes a cloud function", async () => {
  process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "test-project";
  process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({projectId: "test-project", storageBucket: "test-bucket"});
  const index = require("./index");
  assert.equal(index.crawlPipeline, undefined);
  assert.ok(index.runTicketmasterImport && index.scheduledTicketmasterImport);
  const {crawlPipeline} = require("./ai-discovery-functions");
  ["begin", "setUniverse", "classify", "write", "log", "digest"].forEach(name => assert.equal(typeof crawlPipeline[name], "function", name));
  crawlPipeline.setUniverse([]);
  const event = core.eventRecord(show("AAA1", "Night Act Live"));
  const classified = await crawlPipeline.classify(event);
  assert.equal(classified.entityKind, "event");
  assert.equal(classified.queueDocId, event.queueDocId);
  assert.equal(classified.duplicateFlag, false);
  assert.equal((await crawlPipeline.classify(core.venueRecord([event]))).entityKind, "venue");
});
