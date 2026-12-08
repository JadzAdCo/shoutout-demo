"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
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