"use strict";

/* Website software saved as promoters by the crawler ("powered by …", found Dec 23 2026). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const gates = require("./discovery-gates-core");
const {enrichVenueRecord, clubLocationPayloadFromDiscovery} = require("./venue-datapoint-extract");
const {livePayloadFromDecision} = require("./discovery-auto-approve");
const {normalizeDiscoveryRecord} = require("./discovery-normalize");

const browser = vm.createContext({});
browser.window = browser;
["floqr-venue-datapoints.js", "floqr-discovery-gates.js"].forEach(file =>
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), browser));

const SOFTWARE = ["WPBakery Page Builder", "Slider Revolution 6.5.8", "GDPR Cookie Compliance", "WordPress", "Shopify", "https://example.com", "12"];
const REAL = ["Insomniac", "Elrow", "SBM Events", "Live Nation", "Circoloco", "Theme Park Nights", "Âme Collective"];

test("website software is not a promoter; real promoters stay (server and browser)", () => {
  for (const rule of [gates, browser.FLOQRDiscoveryGates]) {
    assert.deepEqual(Array.from(rule.promoterNames([...SOFTWARE, ...REAL])), REAL);
    assert.deepEqual(Array.from(rule.promoterNames("Elrow; WordPress, Insomniac")), ["Elrow", "Insomniac"]);
  }
});

test("a page only gives promoters it credits", () => {
  const read = text => enrichVenueRecord({proposedTitle: "Club"}, {text}).promoters;
  assert.deepEqual(read("Powered by Slider Revolution"), []);
  assert.deepEqual(read("Powered by Acme Tickets"), []);
  assert.deepEqual(read("Presented by Elrow"), ["Elrow"]);
});

test("names already saved on a queue row are cleaned before the club or event goes live", () => {
  const row = {proposedTitle: "Club", city: "Paris", country: "France", promoters: ["WPBakery Page Builder", "Elrow"], promotionGroup: "WPBakery Page Builder"};
  assert.deepEqual(normalizeDiscoveryRecord(row).promoters, ["Elrow"]);
  for (const venue of [clubLocationPayloadFromDiscovery(row), browser.FLOQRVenueDatapoints.clubLocationPayloadFromDiscovery(row)]) {
    assert.deepEqual(Array.from(venue.promoters), ["Elrow"]);
    assert.equal(venue.promotionGroup, "");
  }
  const event = livePayloadFromDecision({sanitized: {...row, entityKind: "event", proposedDate: "2027-01-09"}});
  assert.deepEqual(event.payload.promoters, ["Elrow"]);
});

test("a software name does not satisfy a rule that requires a promoter", () => {
  assert.equal(gates.datapointPresent({promoters: ["WordPress"]}, "promoters"), false);
  assert.equal(gates.datapointPresent({promotionGroup: "Elrow"}, "promoters"), true);
  assert.equal(gates.datapointPresent({organizers: ["Elrow"]}, "promoters"), true);
});
