"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./place-events-core");
const places = require("./smartview-places-core");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const NOW = Date.parse("2026-12-26T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

function ev(artist, startOffsetDays, extra) {
  return {
    placeId: "miami", artistName: artist, eventName: "", venueName: "Club Space", timeZone: "America/New_York",
    startAtMs: NOW + startOffsetDays * DAY, endAtMs: NOW + startOffsetDays * DAY + 6 * 3600 * 1000,
    youtubeSubscribers: 0, instagramFollowers: 0, pinned: 0, hidden: 0, ...extra
  };
}

test("sanitizeEvent keeps a clean record and sets the end and expiry", () => {
  const res = core.sanitizeEvent({
    placeId: "miami", artistName: "  Hugel ", venueName: "Club Space", startAt: "2026-12-27T03:00:00Z",
    timeZone: "America/New_York", ticketUrl: "https://tickets.example.com/hugel", youtubeHandle: "@hugel",
    youtubeSubscribers: "1200000", instagramFollowers: 800000, pinned: true
  });
  assert.equal(res.ok, true);
  assert.equal(res.row.artistName, "Hugel");
  assert.equal(res.row.youtubeHandle, "hugel");
  assert.equal(res.row.endAtMs, res.row.startAtMs + 6 * 3600 * 1000);
  assert.equal(res.row.expireAtMs, res.row.endAtMs + core.KEEP_AFTER_END_MS);
  assert.equal(res.row.pinned, 1);
  assert.equal(core.reachOf(res.row), 1200000);
});

test("sanitizeEvent rejects bad input and drops unsafe links and zones", () => {
  assert.equal(core.sanitizeEvent({placeId: "Bad Id", artistName: "x", startAt: "2026-12-27T03:00:00Z"}).ok, false);
  assert.equal(core.sanitizeEvent({placeId: "miami", startAt: "2026-12-27T03:00:00Z"}).ok, false);
  assert.equal(core.sanitizeEvent({placeId: "miami", artistName: "x"}).ok, false);
  const row = core.sanitizeEvent({placeId: "miami", artistName: "x", startAt: "2026-12-27T03:00:00Z", ticketUrl: "javascript:alert(1)", timeZone: "Mars/Base"}).row;
  assert.equal(row.ticketUrl, "");
  assert.equal(row.timeZone, "UTC");
  assert.equal(core.sanitizeEvent({placeId: "miami", artistName: "x", startAt: "2026-12-27T03:00:00Z", ticketUrl: "http://plain.example.com"}).row.ticketUrl, "");
});

test("topEvents ranks by the larger count, pinned first, one event per artist, never past or hidden", () => {
  const events = [
    ev("Small DJ", 1, {youtubeSubscribers: 5000}),
    ev("Hugel", 2, {instagramFollowers: 900000, youtubeSubscribers: 100000}),
    ev("Hugel", 1, {instagramFollowers: 900000}),
    ev("Local Star", 3, {pinned: 1}),
    ev("Hidden Act", 2, {instagramFollowers: 9000000, hidden: 1}),
    ev("Past Act", -2, {instagramFollowers: 9000000}),
    ev("Fifth", 4, {youtubeSubscribers: 4000})
  ];
  const top = core.topEvents(events, NOW);
  assert.deepEqual(top.map(e => e.artistName), ["Local Star", "Hugel", "Small DJ", "Fifth"]);
  assert.equal(top.filter(e => e.artistName === "Hugel")[0].startAtMs, NOW + DAY, "the earliest Hugel night is kept");
});

test("topEvents widens to the month when fewer than two events fall in the week", () => {
  const few = [ev("Week Act", 3, {youtubeSubscribers: 10}), ev("Month Act", 20, {youtubeSubscribers: 99999})];
  assert.deepEqual(core.topEvents(few, NOW).map(e => e.artistName), ["Month Act", "Week Act"]);
  const enough = [ev("A", 1, {youtubeSubscribers: 1}), ev("B", 2, {youtubeSubscribers: 2}), ev("Far", 20, {youtubeSubscribers: 99999})];
  assert.deepEqual(core.topEvents(enough, NOW).map(e => e.artistName), ["B", "A"]);
  assert.deepEqual(core.topEvents([ev("Too Far", 40, {youtubeSubscribers: 1})], NOW), []);
});

test("eventRow carries ISO time and zone for the card to format", () => {
  const row = core.eventRow({artistName: "Hugel", eventName: "Closing party", venueName: "Club Space", startAtMs: NOW, timeZone: "America/New_York", ticketUrl: "https://t.example.com/x"});
  assert.equal(row.title, "Hugel");
  assert.equal(row.blurb, "Closing party · Club Space");
  assert.equal(row.startAt, "2026-12-26T12:00:00.000Z");
  assert.equal(row.timeZone, "America/New_York");
  assert.equal(row.ticketUrl, "https://t.example.com/x");
});

test("parseVenueList reads Name | type lines and caps the list", () => {
  const rows = core.parseVenueList("Club Space | bigroom\nOutput | underground\nOutput | lounge\nNikki Beach | Beach\nMystery Bar\n | live\nBlue Note | live");
  assert.deepEqual(rows.map(r => [r.name, r.type]), [
    ["Club Space", "bigroom"], ["Output", "underground"], ["Nikki Beach", "beach"], ["Mystery Bar", "other"], ["Blue Note", "live"]
  ]);
  const many = Array.from({length: 40}, (_, i) => `Venue ${i} | club`).join("\n");
  assert.equal(core.parseVenueList(many).length, core.MAX_VENUES_LISTED);
});

test("pickVenues shows four with at least three types, steady within a day, different on another day", () => {
  const list = core.parseVenueList([
    "A1 | bigroom", "A2 | bigroom", "A3 | bigroom", "B1 | underground", "B2 | underground",
    "C1 | beach", "D1 | lounge", "D2 | lounge", "E1 | live"
  ].join("\n"));
  const day1 = core.pickVenues(list, "miami|2026-12-26");
  assert.equal(day1.length, 4);
  assert.ok(new Set(day1.map(v => v.type)).size >= 3);
  assert.deepEqual(core.pickVenues(list, "miami|2026-12-26"), day1);
  const seen = new Set();
  for (let d = 1; d <= 20; d += 1) seen.add(core.pickVenues(list, `miami|2026-12-${String(d).padStart(2, "0")}`).map(v => v.name).sort().join(","));
  assert.ok(seen.size > 1, "picks change from day to day");
  assert.equal(core.pickVenues(list.slice(0, 3), "x").length, 3);
});

test("venueRows says how many more venues there are", () => {
  const list = core.parseVenueList(Array.from({length: 9}, (_, i) => `V${i} | ${["bigroom", "underground", "lounge"][i % 3]}`).join("\n"));
  const out = core.venueRows(list, "miami", NOW);
  assert.equal(out.rows.length, 4);
  assert.equal(out.more, 5);
  assert.match(out.rows[0].blurb, /club|Underground|Lounge/i);
});

test("a place record carries venueList and the card tabs include events and venues", () => {
  const sanitized = places.sanitizePlaceDoc({displayName: "Miami", venueList: "Club Space | bigroom\n\nOutput | underground"}, "miami");
  assert.equal(sanitized.row.venueList, "Club Space | bigroom\nOutput | underground");
  const slice = places.publicPatronSlice({...sanitized.row, published: 1});
  assert.equal(slice.venueList, "Club Space | bigroom\nOutput | underground");
  const tabs = places.placeTabsFromDoc({...slice, topEvents: [{title: "Hugel", blurb: "Club Space", startAt: "2026-12-27T03:00:00.000Z", timeZone: "America/New_York"}]}, NOW);
  assert.equal(tabs.events.length, 1);
  assert.deepEqual(tabs.venues.map(v => v.title).sort(), ["Club Space", "Output"]);
  assert.equal(tabs.venuesMore, 0);
  const fallback = places.placeTabsFromDoc({canonicalId: "paris", clubs: ["Rex Club"], lounges: ["Silencio"], IsThingstodo: 0}, NOW);
  assert.deepEqual(fallback.venues.map(v => v.title).sort(), ["Rex Club", "Silencio"]);
  assert.deepEqual(places.placeTabsFromDoc({}, NOW).events, []);
});

test("events and venues are wired end to end", () => {
  const index = read("functions/index.js");
  ["listPlaceEvents", "savePlaceEvent", "deletePlaceEvent"].forEach(fn => {
    assert.match(index, new RegExp(`${fn}: require\\("./place-events-functions"\\)`));
    const ci = read(".github/workflows/functions-ci.yml");
    assert.equal((ci.match(new RegExp(`${fn} \\\\`, "g")) || []).length, 2, `${fn} is in both deploy subset lists`);
  });
  const fns = read("functions/place-events-functions.js");
  assert.match(fns, /assertSos2faSession/);
  assert.match(fns, /expireAt: Timestamp\.fromMillis\(expireAtMs\)/);
  assert.match(read("functions/retention-settings-core.js"), /group: "placeEvents"/);
  assert.match(read("firestore.rules"), /match \/placeEvents\/\{eventId\}[\s\S]{0,120}allow write: if false/);
  assert.match(read("floqr-data-classification.js"), /\["placeEvents", "public", 0,/);
  assert.match(read("functions/data-classification-core.js"), /\["placeEvents", "public", 0,/);
  const html = read("master-admin.html");
  assert.match(html, /data-panel="smartEvents"/);
  assert.match(html, /<section id="smartEvents"/);
  assert.match(html, /place-events-admin\.js/);
  assert.match(read("sos2fa.js"), /"smartEvents"/);
  assert.match(read("master-admin-app.js"), /"smartEvents"/);
  const tools = read("functions/bot-dee-tools.js");
  assert.match(tools, /loadTopEventRows/);
  assert.match(tools, /uniquePlaceTabItems\(next\.events, 4\)/);
});

test("the card shows Top events and Venues tabs only when they have rows, with dates in the patron's language", () => {
  const sv = read("botdee-smartview.js");
  assert.match(sv, /id: "events", key: "botdee\.place\.tabEvents"/);
  assert.match(sv, /id: "venues", key: "botdee\.place\.tabVenues"/);
  assert.match(sv, /placeTabItemsFrom\(payload, tab\.id\)\.length/);
  assert.match(sv, /new Intl\.DateTimeFormat\(viewerLanguage\(\)/);
  assert.match(sv, /rel="noopener noreferrer"/);
});
