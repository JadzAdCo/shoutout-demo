"use strict";

/** Owner report, Dec 31 2026: the Fillmore Silver Spring was filed as an event and none of its 43 shows were saved. */

const test = require("node:test");
const assert = require("node:assert/strict");
const crawl = require("./discovery-crawl-core");
const gates = require("./discovery-gates-core");
const pages = require("./discovery-event-pages");
const {listSocialSecondaryUrls} = require("./venue-datapoint-extract");

const SITE = "https://www.hall.example/";
const YEAR = new Date().getUTCFullYear() + 1;
const hall = {
  placesId: "hall1", entityKind: "venue", proposedType: "liveVenue", proposedTitle: "The Hall Silver Spring", proposedLocationName: "The Hall Silver Spring",
  proposedAddress: "8656 Colesville Rd, Washington, DC", city: "Washington, DC", stateRegion: "District of Columbia", country: "United States",
  telephone: "+13015550100", officialWebsite: SITE, genres: ["Hip Hop"],
  categories: ["concert", "live_music_venue", "concert_hall", "night_club", "event_venue"]
};
const place = {
  "@type": "Place", name: "The Hall Silver Spring",
  address: {streetAddress: "8656 Colesville Road", addressLocality: "Silver Spring", addressRegion: "MD", postalCode: "20910", addressCountry: {"@type": "Country", name: "US"}},
  geo: {latitude: 38.997, longitude: -77.027}
};
const pad = n => String(n).padStart(2, "0");
const id = n => `1500654109${String(n).padStart(6, "0")}`;
const ticket = n => `https://www.ticketmaster.com/show-${n}/event/${id(n)}`;
const day = n => `${YEAR}-${pad(1 + Math.floor(n / 9))}-${pad(1 + (n % 9) * 3)}`;
const ld = n => `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "MusicEvent", name: `Show ${n}`, startDate: `${day(n)}T20:00:00-05:00`,
  image: "https://img.example/a.jpg", url: ticket(n), eventStatus: "https://schema.org/EventScheduled", location: place
})}</script>`;
const data = n => ({
  event_data_type: "discovery", tm_id: id(n), name: `Show ${n}`, url: ticket(n), type: "REGULAR",
  start_date_local: day(n), start_time_local: "20:00:00", start_datetime_utc: `${day(n)}T23:00:00Z`, status_code: "onsale", genre: "Rock",
  important_info: "This Show is for All Ages. Say &quot;hi&quot; {to} the band.",
  upsells: [{name: "Fast Lane", type: "FastLane Access", start_date_local: day(n)}],
  artists: [{name: `Band ${n}`, genre: "Rock"}, {name: "Opener", genre: "Rock"}],
  venue: {name: "The Hall Silver Spring", location: {country: "US", locality: "Silver Spring", region: "MD", postal_code: "20910", street_address: "8656 Colesville Road", latitude: 38.997, longitude: -77.027}}
});
/** Next.js cuts its data at any character, so the test does too. */
const flight = list => {
  const body = `5:${JSON.stringify(["$", "div", null, {events: list}])}\n`;
  const cut = Math.floor(body.length / 2);
  return [body.slice(0, cut), body.slice(cut)].map(part => `<script>self.__next_f.push(${JSON.stringify([1, part])})</script>`).join("");
};
const range = (from, to) => Array.from({length: to - from}, (_, i) => from + i);
const home = `<a href="/shows">Shows</a><a href="/private-events">Private</a><a href="/visit">Visit</a>${range(0, 27).map(ld).join("")}`;
const shows = `<a href="/shows/calendar/${YEAR - 1}-12">Calendar</a>${range(0, 36).map(ld).join("")}${flight(range(0, 36).map(data))}`;

test("all 43 shows are read: the shows page holds 36, the rest are on its month pages", async () => {
  const asked = [];
  const site = {[`${SITE}shows`]: shows, [`${SITE}shows/calendar/${YEAR}-04`]: flight(range(30, 36).map(data)), [`${SITE}shows/calendar/${YEAR}-05`]: flight(range(36, 43).map(data))};
  const read = await pages.readEventPages({
    html: home, url: SITE, eventsOf: crawl.extractJsonLdEventsFromHtml,
    fetchPage: async url => { asked.push(url); return site[url] || "<p>No shows</p>"; }
  });
  assert.equal(asked[0], `${SITE}shows`);
  assert.ok(asked.length <= 7, `few pages per venue, asked ${asked.length}`);
  assert.deepEqual(read.failed, []);
  const {venue, childEvents} = crawl.attachEventsFromHtml(hall, [{url: SITE, html: home}, ...read.pages]);
  assert.equal(childEvents.length, 43);
  assert.equal(venue.relatedEvents.length, 43);
  assert.equal(new Set(childEvents.map(evt => evt.queueDocId)).size, 43);
  const first = childEvents[0];
  assert.deepEqual(first.artistsOrDjs, ["Band 0", "Opener"]);
  assert.deepEqual(first.genres, ["Rock"]);
  assert.equal(first.agePolicy, "All ages");
  assert.equal(first.proposedTime, "20:00");
  assert.equal(first.ticketUrl, ticket(0));
  assert.match(first.proposedDescription, /Say "hi" \{to\} the band/);
  childEvents.forEach(evt => {
    assert.equal(evt.entityKind, "event");
    assert.equal(evt.proposedLocationName, "The Hall Silver Spring");
    assert.equal(evt.parentPlacesId, "hall1");
    assert.equal(evt.city, "Silver Spring", "the show's own address, not the city that was searched");
    assert.deepEqual(gates.missingDatapoints(evt), []);
  });
});

test("a page that cannot be read is reported, never hidden", async () => {
  const read = await pages.readEventPages({html: home, url: SITE, eventsOf: crawl.extractJsonLdEventsFromHtml, fetchPage: async () => { throw new Error("HTTP 403"); }});
  assert.deepEqual(read.failed[0], {url: `${SITE}shows`, error: "HTTP 403"});
  assert.equal(read.pages.length, 0);
});

test("reading stops when the crawl runs out of time", async () => {
  let asked = 0;
  await pages.readEventPages({html: home, url: SITE, eventsOf: () => [], fetchPage: async () => { asked += 1; return ""; }, shouldStop: () => asked >= 1});
  assert.equal(asked, 1);
});

test("programme links are found; private hire, other sites and single shows are not", () => {
  const html = "<a href='/shows'>a</a><a href=\"/events/private-events\">b</a><a href='/events/big-night-2030'>c</a><a href='https://other.example/events'>d</a><a class='x' href='/whats-on/'>e</a>";
  assert.deepEqual(pages.listEventPageUrls(html, SITE), [`${SITE}shows`, `${SITE}whats-on`]);
  assert.equal(listSocialSecondaryUrls("<a href='/contact'>c</a><a href='/shows'>s</a>", SITE)[0], `${SITE}shows`);
});

test("a hall found by a concert search is a venue, never an event", () => {
  assert.equal(gates.proposedTypeFromJobEventType("concert"), "liveVenue");
  const {placesId, categories, proposedTitle} = hall;
  ["event", undefined].forEach(entityKind => {
    const saved = {placesId, categories, proposedTitle, proposedType: "event", entityKind};
    const kind = gates.classifyEntity(saved);
    assert.equal(kind.entityKind, "venue");
    assert.equal(kind.proposedType, "liveVenue");
    assert.equal(kind.kindLabel, "Live Venue");
    assert.equal(gates.isEventRecord(saved), false);
    assert.equal(crawl.isTimedEventRecord(saved), false);
  });
  assert.equal(gates.classifyEntity({categories: ["night_club", "live_music_venue"], proposedTitle: "Club X"}).venueCategory, "nightclub");
});

test("the kind a source gives stays final for a dated show", () => {
  const show = {entityKind: "event", proposedTitle: "Jazz at the Concert Hall Club", proposedDate: `${YEAR}-02-01`, categories: ["concert_hall", "night_club"]};
  assert.equal(gates.classifyEntity(show).entityKind, "event");
  assert.equal(gates.isEventRecord(show), true);
  assert.equal(gates.classifyEntity({entityKind: "venue", proposedType: "liveVenue", proposedTitle: "Concert Festival Hall"}).entityKind, "venue");
});

test("an event without a venue cannot be published; a hall needs no DJ", () => {
  const show = {entityKind: "event", proposedType: "concert", proposedTitle: "Big Show", genres: ["Rock"], proposedAddress: "1 Main St", city: "Paris", country: "France", proposedDate: `${YEAR}-02-01`, proposedTime: "20:00", email: "a@b.fr"};
  assert.deepEqual(gates.publishBlockers(show).missing, ["Venue"]);
  assert.equal(gates.publishBlockers({...show, proposedLocationName: "Le Hall"}).ok, true);
  assert.deepEqual(gates.missingDatapoints({...hall, artistsOrDjs: []}), []);
});

test("a show at another place keeps that place as its venue", () => {
  const away = JSON.stringify({"@type": "MusicEvent", name: "Away Night", startDate: `${YEAR}-03-01T20:00:00-05:00`, location: {name: "Other Club", address: {streetAddress: "1 Main St", addressLocality: "Baltimore", addressRegion: "MD", addressCountry: "US"}}});
  const {venue, childEvents} = crawl.attachEventsFromHtml(hall, `<script type="application/ld+json">${away}</script>`);
  assert.equal(childEvents[0].proposedLocationName, "Other Club");
  assert.equal(childEvents[0].city, "Baltimore");
  assert.equal(childEvents[0].parentPlacesId, "");
  assert.equal(childEvents[0].telephone, "", "never another venue's phone");
  assert.equal(venue.relatedEvents.length, 0);
});

test("cancelled shows are left out", () => {
  const off = {"@type": "MusicEvent", name: "Off", startDate: `${YEAR}-03-01T20:00:00Z`, eventStatus: "https://schema.org/EventCancelled"};
  assert.equal(crawl.extractJsonLdEventsFromHtml(`<script type="application/ld+json">${JSON.stringify(off)}</script>`).length, 0);
});

test("CSV keeps an event's venue, and files made before the column still import", () => {
  const csv = gates.serializeDiscoveryCsv([{entityKind: "event", proposedType: "concert", proposedTitle: "Big Show", proposedLocationName: "Le Hall", proposedDate: `${YEAR}-02-01`}]);
  assert.equal(gates.parseDiscoveryCsv(csv).records[0].proposedLocationName, "Le Hall");
  const old = csv.split("\r\n").map(line => line.split(",").filter((_, i) => i !== 3).join(",")).join("\r\n");
  assert.deepEqual(gates.parseDiscoveryCsv(old).errors, []);
});

test("two nights of one tour are two events; the same night seen twice is one", () => {
  const night = {proposedTitle: "World Tour", eventDate: `${YEAR}-04-09`, ticketUrl: ticket(1)};
  assert.equal(crawl.differentShows(night, {...night, eventDate: `${YEAR}-04-10`, ticketUrl: ticket(2)}), true);
  assert.equal(crawl.differentShows(night, {...night, ticketUrl: ""}), false);
  assert.equal(crawl.differentShows({...night, eventDate: ""}, {...night, ticketUrl: ticket(2)}), true);
});

test("a suburb found by a city search keeps its own city, in the United States only", () => {
  const parts = (city, state) => [{longText: city, types: ["locality", "political"]}, {longText: state, types: ["administrative_area_level_1"]}];
  const dc = {city: "Washington, DC", stateRegion: "District of Columbia", country: "United States", language: "English"};
  assert.deepEqual(crawl.placeCity(parts("Silver Spring", "Maryland"), dc), {city: "Silver Spring", stateRegion: "Maryland"});
  assert.deepEqual(crawl.placeCity(parts("Washington", "District of Columbia"), dc), {city: "Washington, DC", stateRegion: "District of Columbia"});
  assert.deepEqual(crawl.placeCity(parts("München", "Bayern"), {city: "Munich", stateRegion: "Bavaria", country: "Germany", language: "German"}), {city: "Munich", stateRegion: "Bavaria"});
  assert.deepEqual(crawl.placeCity(undefined, dc), {city: "Washington, DC", stateRegion: "District of Columbia"});
});

test("a page that lists many shows at one place is that venue", () => {
  const found = crawl.venueFromProgrammePage(shows);
  assert.equal(found.entityKind, "venue");
  assert.equal(found.proposedTitle, "The Hall Silver Spring");
  assert.equal(found.city, "Silver Spring");
  assert.equal(crawl.venueFromProgrammePage(ld(1)), null, "one show is an event");
});

test("the crawl reads programme pages and records a website it could not read", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "ai-discovery-functions.js"), "utf8");
  assert.match(src, /attachEventsFromHtml\(next, \[\.\.\.pages, \.\.\.programme\.pages\]\)/);
  assert.match(src, /action: "website_read_failed"/);
  assert.match(src, /crawlCore\.placeCity\(place\.addressComponents, job\)/);
});

test("a programme page that was already read is not fetched again", async () => {
  const read = await pages.readEventPages({html: home, url: SITE, known: [{url: `${SITE}shows`, html: ld(1)}], eventsOf: crawl.extractJsonLdEventsFromHtml, fetchPage: async () => { throw new Error("must not fetch"); }});
  assert.deepEqual(read, {pages: [], failed: []});
});
