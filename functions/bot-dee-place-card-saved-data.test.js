"use strict";
/* s3.6.066: the "show me the <city> place card" path must carry the Studio-saved record and look. */
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

const docs = new Map();
const snap = path => ({id: path.split("/")[1], exists: docs.has(path), data: () => docs.get(path)});
const collection = name => {
  const query = {
    doc: id => ({get: async () => snap(`${name}/${id}`)}),
    where: () => query,
    limit: () => query,
    get: async () => ({docs: [], size: 0})
  };
  return query;
};
const db = {collection};
const firestore = Object.assign(() => db, {FieldValue: {serverTimestamp: () => "now"}, Timestamp: {fromMillis: ms => ms}});
const load = Module._load;
Module._load = function (name, ...rest) {
  return name === "firebase-admin" ? {apps: [1], firestore} : load.call(this, name, ...rest);
};
const tools = require("./bot-dee-tools");
Module._load = load;

const savedDc = {
  displayName: "Washington, DC",
  fullName: "Washington, District of Columbia",
  IsThingstodo: 1,
  thingsToDo: ["National Mall monuments", "Smithsonian museums"],
  securityDetails: "Stay on busy streets after dark.\nUse licensed taxis or rideshare.",
  commuteDetails: "Reagan National is 15 minutes by Metro.",
  venueList: "Decades | Nightclub | 1219 Connecticut Ave NW",
  published: 1
};

test("a city card built from the catalog gets the saved Things to do, Security, Commute and Venues", async () => {
  docs.set("smartViewPlaces/washington-dc", savedDc);
  const [view] = tools.destinationPlaceViews("Washington DC", null, null);
  assert.ok(view, "catalog card exists");
  assert.equal(view.floqrPublicData.placeTabs, undefined, "catalog card starts without saved data");
  const out = await tools.applyPublishedPlaceData(view);
  const tabs = out.floqrPublicData.placeTabs;
  assert.equal(out.floqrPublicData.smartViewCanonicalId, "washington-dc");
  assert.equal(tabs.things.length, 2);
  assert.equal(tabs.security.length, 2);
  assert.equal(tabs.commute.length, 1);
  assert.ok(tabs.venues.length >= 1);
  assert.equal(out.floqrPublicData.placeFullName, "Washington, District of Columbia");
});

test("stampPublishedPlaceViews applies the saved record on the ask-intent path", async () => {
  docs.set("smartViewPlaces/washington-dc", savedDc);
  const views = await tools.stampPublishedPlaceViews(tools.destinationPlaceViews("Washington DC", null, null), null);
  assert.equal(views[0].floqrPublicData.placeTabs.things.length, 2);
});

test("an unpublished record, or none, leaves the card as it was", async () => {
  docs.set("smartViewPlaces/washington-dc", {...savedDc, published: 0});
  const [view] = tools.destinationPlaceViews("Washington DC", null, null);
  const out = await tools.applyPublishedPlaceData(view);
  assert.equal(out.floqrPublicData.placeTabs.things.length, 0);
  docs.clear();
  const [again] = tools.destinationPlaceViews("Paris", null, null);
  const none = await tools.applyPublishedPlaceData(again);
  assert.equal(none.floqrPublicData.placeTabs.things.length, 0);
});
