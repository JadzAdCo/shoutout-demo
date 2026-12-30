"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const places = require("./smartview-places-core");
const city = require("./botdee-city-tokens");
const bot = require("./bot-dee-core");
const version = require("./botdee-version-smartview");
const tools = require("./bot-dee-tools");

test("version meta: recently updated does not classify as place", () => {
  const samples = [
    "Hello, heard you been recently updated",
    "I heard you've been updated lately",
    "as-tu été mis à jour récemment",
    "kürzlich aktualisiert?"
  ];
  samples.forEach(line => {
    assert.equal(version.isRecentUpdateMetaPrompt(line), true, line);
    assert.equal(bot.isVersionPrompt(line), true, line);
    assert.equal(tools.classifyPlaceSearchIntent(line).intent, "none", line);
  });
});

test("classifyPlaceSearchFromConversation: no history walk without allowHistoryPlace", () => {
  const history = [
    {role: "user", text: "Milan"},
    {role: "model", text: "Place card"}
  ];
  const follow = tools.classifyPlaceSearchFromConversation("heard you been updated", history);
  assert.equal(follow.intent, "none");
  assert.equal(follow.placeTokens.length, 0);

  const meta = tools.classifyPlaceSearchFromConversation("what changed?", history);
  assert.equal(meta.intent, "none");
});

test("VIP follow-up may history-walk place when allowHistoryPlace", () => {
  const history = [
    {role: "user", text: "VIP reservations in Miami"},
    {role: "model", text: "Which club?"},
    {role: "user", text: "at Aurelia"}
  ];
  const follow = tools.classifyPlaceSearchFromConversation("at Aurelia", history, {allowHistoryPlace: true});
  assert.ok(follow.placeTokens.includes("miami"));
});

test("city-only Paris is explore; clubs in Paris is explicit venue", () => {
  const parisOnly = tools.classifyPlaceSearchIntent("Paris");
  assert.ok(parisOnly.placeTokens.includes("paris"));
  assert.equal(places.isCityOnlyPlaceExplore(parisOnly, "Paris"), true);
  assert.equal(places.isExplicitVenueOrDiningExplore(parisOnly, "Paris"), false);

  const clubs = tools.classifyPlaceSearchIntent("clubs in Paris");
  assert.equal(places.isCityOnlyPlaceExplore(clubs, "clubs in Paris"), false);
  assert.equal(places.isExplicitVenueOrDiningExplore(clubs, "clubs in Paris"), true);
});

test("monaco aliases resolve to same canonical id", () => {
  const catalog = city.mergeCatalog([]);
  const monte = places.resolveCanonicalPlaceId("Monte Carlo", catalog);
  const monaco = places.resolveCanonicalPlaceId("Monaco", catalog);
  assert.equal(monte, "monaco");
  assert.equal(monaco, "monaco");
  assert.equal(monte, monaco);
});

test("washington DC alias variants resolve to washington-dc", () => {
  const catalog = city.mergeCatalog([]);
  const ids = ["Washington DC", "Washington, D.C.", "District of Columbia", "DC"]
    .map(text => places.resolveCanonicalPlaceId(text, catalog));
  ids.forEach(id => assert.equal(id, "washington-dc"));
});

test("strict city gate: Saint-Tropez club does not rank for Paris token", () => {
  const classified = tools.classifyPlaceSearchIntent("Paris");
  const tropez = {
    id: "raspo-saint-tropez",
    data: {
      locationName: "RASPOUTINE Saint-Tropez",
      city: "Saint-Tropez",
      publicCity: "Saint-Tropez",
      categories: ["Clubs", "Nightlife"],
      type: "club",
      visibility: "public"
    }
  };
  assert.equal(tools.scoreClubForPlace(tropez.id, tropez.data, classified), 0);
});

test("placeTabsFromDoc maps things and security lists", () => {
  const tabs = places.placeTabsFromDoc({
    IsThingstodo: 1,
    thingsToDo: ["Louvre", "Seine walk"],
    securityDetails: "Pickpockets on Metro\nEmergency 112"
  });
  assert.equal(tabs.things.length, 2);
  assert.equal(tabs.security.length, 2);
});
test("Place record keeps commute lines and turns them into the Commute tab", () => {
  const sanitized = places.sanitizePlaceDoc({
    canonicalId: "paris",
    displayName: "Paris",
    commuteDetails: "CDG airport to centre: RER B, about 35 min\nLate night: Noctilien night buses\n\n"
  }, "paris");
  assert.equal(sanitized.ok, true);
  assert.match(sanitized.row.commuteDetails, /RER B/);
  const tabs = places.placeTabsFromDoc({commuteDetails: sanitized.row.commuteDetails});
  assert.equal(tabs.commute.length, 2);
  assert.equal(tabs.commute[0].title, "CDG airport to centre: RER B, about 35 min");
  const many = places.placeTabsFromDoc({commuteDetails: Array.from({length: 9}, (_, i) => `Line ${i + 1}`).join("\n")});
  assert.equal(many.commute.length, 6);
  assert.deepEqual(places.placeTabsFromDoc({}).commute, []);
});

test("published slice carries commute copy; drafts stay hidden", () => {
  const live = places.publicPatronSlice({canonicalId: "paris", displayName: "Paris", published: 1, commuteDetails: "RER B from CDG"});
  assert.equal(live.commuteDetails, "RER B from CDG");
  assert.equal(places.publicPatronSlice({canonicalId: "paris", published: 0, commuteDetails: "x"}), null);
});

test("Studio editors and the card merge are wired for commute", () => {
  const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.ok(read("smartview-studio-v2.js").includes("svsPlaceCommute"));
  assert.ok(read("smartvisuals-place-content.js").includes("svPlaceCommute"));
  assert.ok(read("functions/bot-dee-tools.js").includes("tabs.commute.length"));
});

test("typed place fields (ADR 0060): closed lists, ids, schemaV and the reader", () => {
  const ok = places.sanitizePlaceDoc({
    canonicalId: "washington-dc",
    things: [{text: "National Mall"}],
    security: [{text: "Stay on busy streets after dark."}],
    commute: [{kind: "airport", text: "Reagan National, 15 minutes by Metro."}, {kind: "late_night", text: "Rideshare after 1 AM."}],
    venues: [{name: "Decades", type: "club", address: "1219 Connecticut Ave NW"}]
  }, "washington-dc");
  assert.equal(ok.ok, true);
  assert.equal(ok.row.schemaV, places.SCHEMA_V);
  assert.match(ok.row.commute[0].id, /^[a-z0-9]+$/);
  assert.equal(ok.row.venues[0].address, "1219 Connecticut Ave NW");
  const tabs = places.placeTabsFromDoc({...ok.row, canonicalId: "washington-dc"});
  assert.equal(tabs.things[0].title, "National Mall");
  assert.equal(tabs.commute[0].kind, "airport");
  assert.equal(tabs.venues[0].title, "Decades");
  assert.equal(places.publicPatronSlice({...ok.row, canonicalId: "washington-dc", published: 1}).commute.length, 2);
  assert.equal(places.publicPatronSlice({...ok.row, canonicalId: "washington-dc", published: 0}), null);
});

test("typed place fields: unknown kinds and types are refused, not turned into other", () => {
  const badKind = places.sanitizePlaceDoc({commute: [{kind: "ferry", text: "x"}]}, "paris");
  assert.deepEqual([badKind.ok, badKind.error], [false, "commute_kind_unknown"]);
  const badType = places.sanitizePlaceDoc({venues: [{name: "A", type: "spaceport"}]}, "paris");
  assert.deepEqual([badType.ok, badType.error], [false, "venues_type_unknown"]);
  assert.equal(places.sanitizePlaceDoc({things: [{text: ""}]}, "paris").error, "things_text_missing");
  assert.equal(places.sanitizePlaceDoc({things: "a\nb"}, "paris").error, "things_not_a_list");
});

test("legacy text records still read the same, and a text-only save adds no schemaV", () => {
  const legacy = places.sanitizePlaceDoc({thingsToDo: ["Louvre"], commuteDetails: "CDG by train", venueList: "Rex | club"}, "paris");
  assert.equal(legacy.ok, true);
  assert.equal(legacy.row.schemaV, undefined);
  const tabs = places.placeTabsFromDoc({...legacy.row, IsThingstodo: 1});
  assert.equal(tabs.things[0].title, "Louvre");
  assert.equal(tabs.commute[0].title, "CDG by train");
  assert.equal(tabs.venues[0].title, "Rex");
});

test("saveSmartViewPlace checks the revision in a transaction, and Studio sends the one it loaded", () => {
  const fn = fs.readFileSync(path.join(__dirname, "smartview-places-functions.js"), "utf8");
  assert.match(fn, /expectedRevision/);
  assert.match(fn, /db\.runTransaction/);
  assert.match(fn, /failed-precondition/);
  const studio = fs.readFileSync(path.join(__dirname, "..", "smartview-studio-v2.js"), "utf8");
  assert.match(studio, /expectedRevision/);
});
