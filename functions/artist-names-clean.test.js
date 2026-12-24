"use strict";

/* False DJ names saved by the crawler (found on 13 imported clubs, Dec 23 2026). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const gates = require("./discovery-gates-core");
const {enrichVenueRecord, clubLocationPayloadFromDiscovery} = require("./venue-datapoint-extract");
const {livePayloadFromDecision} = require("./discovery-auto-approve");

const browser = vm.createContext({});
browser.window = browser;
["floqr-venue-datapoints.js", "floqr-discovery-gates.js"].forEach(file =>
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), browser));

const FALSE_NAMES = [
  "Places hours", "N/A", "s r", "addon", "UrlBar", "Retry", "sets", "aux platines", "icon-padding-horizontal",
  "addOnEnd-margin-vertical", "QveUIvci9kSGJxdGRyRnZ1bi5qcwo", "bmwoKX0sZ2V0UG9pbnRzOmZ1bmN0aW9uKCl7cmV0d",
  "uster.style.height", "ust-bottom-margin ultimate-heading-71076a", "musiq-ALpPJXoDGQcbwBkx.jpg",
  "pierre-miss-djax-sarah-sommers-kilometre2", "the Yoast SEO plugin v28.7 - https", "exposed stone walls. 14 Rue St Denis",
  "DJs in a bi-level space with a pizza menu", "from Paris to international destinations.", "Asce. Your ticket grants exclusive entry",
  "a blue sky in the background", "the best user experience possible. Cookie"
];
const REAL_NAMES = [
  "DJ Snake", "deadmau5", "a-trak", "Peggy Gou", "Miss Djax", "The Martinez Brothers", "Carl Cox b2b Adam Beyer", "Âme",
  "will.i.am", "Kölsch", "Dimitri Vegas & Like Mike", "Jamie xx", "Resident DJs", "HUGEL"
];

test("page code and sentence pieces are not DJ names; real names stay (server and browser)", () => {
  for (const rule of [gates, browser.FLOQRDiscoveryGates]) {
    assert.deepEqual(Array.from(rule.artistNames([...FALSE_NAMES, ...REAL_NAMES])), REAL_NAMES);
  }
});

test("a page only gives names it labels as DJs or a line-up", () => {
  const read = (text, html = "") => enrichVenueRecord({proposedTitle: "Club"}, {text, html}).artistsOrDjs;
  assert.deepEqual(read("Localized venue discovery candidate with Places hours/summary when available."), []);
  assert.deepEqual(read("Dance with Riviera glamour. Our DJ booth. DJ sets every night."), []);
  assert.deepEqual(read("", "<style>.cluster-x{top:0}</style><script>var dj = 'Foo Bar'</script><img alt=\"with a blue sky\">"), []);
  assert.deepEqual(read("Residents: Peggy Gou, Honey Dijon. Tonight DJ Snake."), ["DJ Snake", "Peggy Gou", "Honey Dijon"]);
  assert.deepEqual(read("", "<p>Line-up: Âme / Kölsch</p><p>Doors 23:00</p>"), ["Âme", "Kölsch"]);
});

test("names already saved on a queue row are cleaned before the club or event goes live", () => {
  const row = {proposedTitle: "Club", city: "Paris", country: "France", artistsOrDjs: ["Places hours", "Peggy Gou"]};
  assert.deepEqual(enrichVenueRecord(row, {}).artistsOrDjs, ["Peggy Gou"]);
  assert.deepEqual(clubLocationPayloadFromDiscovery(row).artists, ["Peggy Gou"]);
  assert.deepEqual(Array.from(browser.FLOQRVenueDatapoints.clubLocationPayloadFromDiscovery(row).artistsOrDjs), ["Peggy Gou"]);
  const event = livePayloadFromDecision({sanitized: {...row, entityKind: "event", proposedDate: "2027-01-09"}});
  assert.deepEqual(event.payload.artists, ["Peggy Gou"]);
});

test("a false name does not satisfy a rule that requires a DJ", () => {
  assert.equal(gates.datapointPresent({artistsOrDjs: ["Places hours"]}, "artistsOrDjs"), false);
  assert.equal(gates.datapointPresent({artistsOrDjs: ["Peggy Gou"]}, "artistsOrDjs"), true);
});

// Seen in the crawls of Dec 23 and 24 2026, after the first clean-up.
test("DJ booths and a DJ name with the next words of the page attached are left out", () => {
  for (const rule of [gates, browser.FLOQRDiscoveryGates]) {
    const clean = list => Array.from(rule.artistNames(list));
    assert.deepEqual(clean(["DJ Booths", "DJ Booths Central DC", "Organization"]), []);
    assert.deepEqual(clean(["DJ RBI", "DJ RBI Teaches", "DJ Duchess Family Fun", "DJ Duchess", "DJ NARI", "DJ NARI The Howard"]),
      ["DJ RBI", "DJ Duchess", "DJ NARI"]);
    const real = ["DJ Snake", "DJ Snake b2b Peggy Gou", "DJ Jazzy Jeff", "DJ Trixie Mattel", "Temples", "Temples Live", "DJ", "DJ Mr.Cach"];
    assert.deepEqual(clean(real), real);
  }
  const row = enrichVenueRecord({proposedTitle: "Club", artistsOrDjs: ["DJ RBI"]}, {text: "Tonight DJ RBI Teaches scratching. Two DJ Booths."});
  assert.deepEqual(row.artistsOrDjs, ["DJ RBI"]);
});
