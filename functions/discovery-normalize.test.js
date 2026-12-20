"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const norm = require("./discovery-normalize");
const autoApprove = require("./discovery-auto-approve");
const crawlCore = require("./discovery-crawl-core");
const pastEvents = require("./discovery-past-events");
const clubFeed = require("./club-public-feed-core");
const lifecycle = require("../floqr-event-lifecycle.js");

const DAY = 24 * 3600 * 1000;
const isoDay = ms => new Date(ms).toISOString().slice(0, 10);

test("phones become E.164 for the record's country", () => {
  assert.equal(norm.normalizePhone("01 44 55 66 77", "France").e164, "+33144556677");
  assert.equal(norm.normalizePhone("+377 98 06 70 00", "Monaco").e164, "+37798067000");
  assert.equal(norm.normalizePhone("(202) 555-0142", "United States").e164, "+12025550142");
  assert.equal(norm.normalizePhone("https://wa.me/33612345678", "").e164, "+33612345678");
  assert.equal(norm.normalizePhone("0033 1 44 55 66 77", "").e164, "+33144556677");
  assert.equal(norm.normalizePhone("12/12/2026", "France").e164, "");
});

test("a Paris number is no longer turned into a +1 number by auto-approve", () => {
  assert.equal(autoApprove.normalizePhoneE164("01 44 55 66 77", "France"), "+33144556677");
  assert.notEqual(autoApprove.normalizePhoneE164("01 44 55 66 77", "France"), "+10144556677");
});

test("emails and handles are lower-case and validated", () => {
  assert.equal(norm.normalizeEmail(" mailto:Contact@Club.FR "), "contact@club.fr");
  assert.equal(norm.normalizeEmail("logo@2x.png"), "");
  assert.equal(norm.normalizeEmail("info@example.com"), "");
  assert.equal(norm.normalizeHandle("https://www.instagram.com/GateClubParis/", "instagram"), "@gateclubparis");
  assert.equal(norm.normalizeHandle("@@Gate_Club", "x"), "@gate_club");
  assert.equal(norm.normalizeHandle("https://facebook.com/GateClub", "facebook"), "gateclub");
});

test("venue time zones: Monaco is not New York, bare Washington is DC", () => {
  assert.equal(norm.timeZoneFor({country: "Monaco", timeZone: "America/New_York"}), "Europe/Monaco");
  assert.equal(norm.timeZoneFor({country: "France"}), "Europe/Paris");
  assert.equal(norm.timeZoneFor({country: "United States", stateRegion: "Washington"}), "America/New_York");
  assert.equal(norm.timeZoneFor({country: "United States", stateRegion: "District of Columbia"}), "America/New_York");
  assert.equal(norm.timeZoneFor({country: "United States", stateRegion: "Washington State"}), "America/Los_Angeles");
  assert.equal(norm.timeZoneFor({country: "USA", city: "Los Angeles"}), "America/Los_Angeles");
});

test("a page time without an offset is venue-local, not UTC", () => {
  const paris = norm.parseEventStart("2026-12-20T23:30", "Europe/Paris");
  assert.equal(paris.eventStartIso, "2026-12-20T22:30:00.000Z");
  assert.equal(paris.eventDate, "2026-12-20");
  assert.equal(paris.eventTime, "23:30");
  assert.equal(paris.eventDay, "Sunday");
  const afterMidnight = norm.parseEventStart("2026-07-04T00:30:00+02:00", "Europe/Paris");
  assert.equal(afterMidnight.eventDate, "2026-07-04");
  assert.equal(afterMidnight.eventTime, "00:30");
});

test("date-only events stay current until the end of their local day", () => {
  const fields = norm.eventDateFields({country: "France", proposedDate: "2026-12-31"});
  assert.equal(fields.eventDate, "2026-12-31");
  assert.equal(fields.eventTime, "");
  assert.equal(fields.eventEndIso, "2026-12-31T22:59:59.000Z");
  const dc = norm.eventDateFields({country: "United States", stateRegion: "DC", proposedDate: "2026-12-31", proposedTime: "10:00 PM"});
  assert.equal(dc.eventStartIso, "2027-01-01T03:00:00.000Z");
  assert.equal(dc.eventTime, "22:00");
});

test("normalizeDiscoveryRecord keeps the raw phone and de-duplicates DJs", () => {
  const out = norm.normalizeDiscoveryRecord({
    country: "France",
    telephone: "01 44 55 66 77",
    email: "Contact@Club.FR",
    socialMediaHandles: {instagram: "https://instagram.com/GateClubParis/"},
    artistsOrDjs: ["DJ Snake", "dj snake", "Tiësto"]
  });
  assert.equal(out.telephone, "+33144556677");
  assert.equal(out.phone, "+33144556677");
  assert.equal(out.telephoneRaw, "01 44 55 66 77");
  assert.equal(out.email, "contact@club.fr");
  assert.equal(out.instagramHandle, "@gateclubparis");
  assert.deepEqual(out.artistsOrDjs, ["DJ Snake", "Tiësto"]);
  assert.equal(out.timeZone, "Europe/Paris");
});

test("an unparseable phone is kept for the reviewer, never blanked", () => {
  const out = norm.normalizeDiscoveryRecord({country: "France", telephone: "call us"});
  assert.equal(out.telephone, "call us");
  assert.equal(out.phoneNormalized, false);
});

test("JSON-LD events read the page time at the venue's zone", () => {
  const future = isoDay(Date.now() + 30 * DAY);
  const html = `<script type="application/ld+json">${JSON.stringify({
    "@type": "MusicEvent", name: "Saturday Night Residents", startDate: `${future}T23:00`
  })}</script>`;
  const {childEvents} = crawlCore.attachEventsFromHtml({placesId: "places/abc", country: "France", city: "Paris"}, html);
  assert.equal(childEvents.length, 1);
  const evt = childEvents[0];
  assert.equal(evt.eventDate, future);
  assert.equal(evt.eventTime, "23:00");
  assert.equal(evt.eventTimeZone, "Europe/Paris");
  assert.doesNotMatch(evt.proposedTime, /UTC/);
  assert.equal(evt.lifecycleStatus, "upcoming");
});

test("auto-published events are linked to their club and show local date, time and DJs", () => {
  const future = isoDay(Date.now() + 10 * DAY);
  const decision = {
    confidence: 0.95,
    sanitized: {
      entityKind: "event",
      proposedTitle: "Saturday Night Residents",
      proposedDate: future,
      proposedTime: "23:00",
      country: "Monaco",
      city: "Monaco",
      artistsOrDjs: ["DJ A", "dj a", "DJ B"],
      parentPlacesId: "abc",
      queueDocId: "evt_1"
    }
  };
  const live = autoApprove.livePayloadFromDecision(decision, {locationId: "gate-club-monaco", eventId: "existing-id"});
  assert.equal(live.collection, "events");
  assert.equal(live.id, "existing-id");
  assert.equal(live.payload.locationId, "gate-club-monaco");
  assert.equal(live.payload.clubLocationId, "gate-club-monaco");
  assert.equal(live.payload.eventDate, future);
  assert.equal(live.payload.eventTime, "23:00");
  assert.equal(live.payload.eventTimeZone, "Europe/Monaco");
  assert.deepEqual(live.payload.artists, ["DJ A", "DJ B"]);
  assert.ok(live.payload.eventStartIso.endsWith("Z"));
});

test("an onboarded venue is never auto-published again as a new club", () => {
  const decision = autoApprove.processCrawledItem({
    proposedTitle: "Gate Club Paris Nightclub",
    proposedType: "nightclub",
    crawlScope: "updates-only",
    placesId: "abc",
    country: "France"
  });
  assert.equal(decision.route, "ADMIN_QUEUE");
  assert.ok(decision.failures.includes("already_onboarded_updates_only"));
});

test("past/upcoming uses the event's end, not its start", () => {
  const now = Date.parse("2026-12-31T20:00:00Z");
  assert.equal(pastEvents.classifyLifecycle({eventStartIso: "2026-12-30T23:00:00.000Z", eventEndIso: "2026-12-31T22:59:59.000Z"}, now), "upcoming");
  assert.equal(pastEvents.classifyLifecycle({eventStartIso: "2026-12-30T05:00:00.000Z"}, now), "past");
});

function fakeDb(collections) {
  const writes = [];
  const docsFor = name => Object.entries(collections[name] || {}).sort(([a], [b]) => a.localeCompare(b))
    .map(([id, data]) => ({id, data: () => data, ref: {id, collection: name}}));
  const query = (name, after = null, lim = Infinity) => ({
    orderBy: () => query(name, after, lim),
    limit: n => query(name, after, n),
    startAfter: doc => query(name, doc, lim),
    get: async () => {
      let docs = docsFor(name);
      if (after) docs = docs.filter(d => d.id > after.id);
      docs = docs.slice(0, lim);
      return {docs, size: docs.length, empty: !docs.length};
    }
  });
  return {
    writes,
    collection: name => ({
      ...query(name),
      doc: id => ({id, collection: name, get: async () => ({exists: !!(collections[name] || {})[id]})})
    }),
    batch: () => ({
      set: (ref, data) => writes.push({collection: ref.collection, id: ref.id, data}),
      commit: async () => {}
    })
  };
}

test("the cleanup job reaches every event, not only the first page", async () => {
  const events = {};
  const old = new Date(Date.now() - 40 * DAY).toISOString();
  for (let i = 0; i < 650; i += 1) {
    events[`evt-${String(i).padStart(4, "0")}`] = {eventName: `Night ${i}`, eventStartIso: old, status: "active"};
  }
  events["zzz-upcoming"] = {eventName: "Next week", eventStartIso: new Date(Date.now() + 7 * DAY).toISOString()};
  events["aiIndexed"] = {eventName: "Indexed", eventStartIso: old};
  const db = fakeDb({events, aiDiscoveryQueue: {}, aiIndex: {event_aiIndexed: {title: "Indexed"}}});
  const hidden = [];
  const summary = await pastEvents.retirePastCrawledEvents(db, {
    mode: "remove",
    olderThanHours: 14 * 24,
    onRemoved: async ids => { hidden.push(...ids); await pastEvents.hideRemovedFromSearchIndex(db, ids); }
  });
  assert.equal(summary.removed, 651);
  assert.ok(!db.writes.some(w => w.id === "zzz-upcoming"));
  assert.ok(hidden.includes("evt-0649"));
  const indexWrite = db.writes.find(w => w.collection === "aiIndex");
  assert.equal(indexWrite.id, "event_aiIndexed");
  assert.equal(indexWrite.data.visibility, "hidden");
  assert.equal(db.writes.filter(w => w.collection === "aiIndex").length, 1, "no stub index docs for events that were never indexed");
});

test("search and club pages share one current-event rule", () => {
  const now = Date.parse("2026-12-31T20:00:00Z");
  assert.equal(lifecycle.isCurrentOrUpcoming({eventDate: "2026-07-27", eventTime: "Late"}, now), false);
  assert.equal(lifecycle.isCurrentOrUpcoming({eventStartIso: "2026-12-30T23:00:00.000Z", eventEndIso: "2026-12-31T22:59:59.000Z"}, now), true);
  assert.equal(lifecycle.isCurrentOrUpcoming({eventStartIso: "2027-01-02T22:00:00.000Z", lifecycleStatus: "retired"}, now), false);
  assert.equal(lifecycle.isCurrentOrUpcoming({eventStartIso: "2027-01-02T22:00:00.000Z", status: "deleted"}, now), false);
  assert.equal(lifecycle.isCurrentOrUpcoming({eventStartIso: "2027-01-02T22:00:00.000Z", active: false}, now), false);
  const multiDay = {id: "fest", eventName: "Festival", eventStartIso: "2026-12-29T10:00:00.000Z", eventEndIso: "2027-01-01T02:00:00.000Z"};
  assert.equal(clubFeed.eventsView([multiDay], now, {}).length, 1, "a festival still running stays on the club website feed");
});

test("Master Admin publish converts reviewer dates at the venue's zone", () => {
  const fields = lifecycle.localDateFields("2026-12-31", "11 PM", lifecycle.zoneFor({country: "Monaco", timeZone: "America/New_York"}));
  assert.equal(fields.eventStartIso, "2026-12-31T22:00:00.000Z");
  assert.equal(fields.eventTime, "23:00");
  const legacy = lifecycle.instantDateFields("2026-12-31T22:00:00.000Z", "Europe/Paris");
  assert.equal(legacy.eventTime, "23:00");
  assert.equal(legacy.eventDay, "Thursday");
});

test("patron search, club page and assistant load the shared event rule", () => {
  const root = path.join(__dirname, "..");
  ["index.html", "patron-portal.html", "master-admin.html", "club-profile.html"].forEach(file => {
    assert.match(fs.readFileSync(path.join(root, file), "utf8"), /floqr-event-lifecycle\.js/, file);
  });
  const search = fs.readFileSync(path.join(root, "ai-search-service.js"), "utf8");
  assert.match(search, /isSearchableEvent\(event\)/);
  const publish = fs.readFileSync(path.join(root, "ai-discovery-service.js"), "utf8");
  assert.match(publish, /locationId:liveClubId/);
  assert.match(publish, /eventStartIso:dates\.eventStartIso/);
});

test("a date-only event can still auto-publish on its own day (Bugbot)", () => {
  const today = new Date();
  const zone = "Europe/Paris";
  const day = new Intl.DateTimeFormat("en-CA", {timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"}).format(today);
  const fields = norm.eventDateFields({country: "France", proposedDate: day});
  assert.ok(Date.parse(fields.eventStartIso) <= Date.now(), "starts at local midnight, already past");
  assert.equal(autoApprove.eventStillCurrent(fields), true);
  const decision = autoApprove.processCrawledItem({
    proposedType: "daytimeEvent", entityKind: "event", proposedTitle: "Saint-Ouen Flea Market Day",
    country: "France", ...fields
  });
  assert.ok(!decision.failures.includes("start_iso_not_future"));
  assert.equal(decision.sanitized.lifecycleStatus, "upcoming");
  assert.equal(autoApprove.eventStillCurrent({eventStartIso: new Date(Date.now() - 3600e3).toISOString()}), false);
});

test("publishing onto a live club never unclaims it or overwrites its fields (Bugbot)", () => {
  const live = {clubOwnershipStatus: "claimed", status: "active", publicProfilePublished: true, telephone: "+33100000000", email: "", artistsOrDjs: ["Old DJ"]};
  const payload = {clubOwnershipStatus: "unclaimed", status: "active", active: true, telephone: "+33144556677", email: "hello@club.fr", artistsOrDjs: ["New DJ"], publicProfileSections: {about: true}};
  const out = autoApprove.protectLiveClub(payload, live);
  assert.equal(out.clubOwnershipStatus, undefined);
  assert.equal(out.status, undefined);
  assert.equal(out.publicProfileSections, undefined);
  assert.equal(out.telephone, undefined, "a filled live phone is kept");
  assert.equal(out.email, "hello@club.fr", "an empty live field is filled");
  assert.deepEqual(out.artistsOrDjs, ["New DJ"], "line-ups refresh");
  assert.deepEqual(autoApprove.protectLiveClub(payload, null), payload, "a new club gets the full payload");
  const src = fs.readFileSync(path.join(__dirname, "ai-discovery-functions.js"), "utf8");
  assert.match(src, /autoApprove\.protectLiveClub\(live\.payload, liveSnap\.data\(\) \|\| \{\}\)/);
  const client = fs.readFileSync(path.join(__dirname, "..", "ai-discovery-service.js"), "utf8");
  assert.match(client, /writePayload = protectLiveClub\(payload, liveSnap\.data\(\) \|\| \{\}\)/);
  assert.match(client, /"clubOwnershipStatus", "status", "active"/);
});
