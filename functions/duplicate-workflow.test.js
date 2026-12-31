/* Duplicate workflow: a record marked duplicate never comes back, and a match points at the right club.
   Fixtures follow the real case: Zebbies Garden and The Mayflower DC share one address in Washington. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const gates = require("./discovery-gates-core");
const crawl = require("./discovery-crawl-core");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const place = {streetAddress: "1223 Connecticut Avenue NW", city: "Washington", country: "United States"};
const mayflower = {...place, id: "mayflower-washington-dc", collection: "clubLocations", locationName: "The Mayflower DC",
  telephone: "+12025550111", email: "info@mayflower.example", officialWebsite: "https://www.mayflower.example/"};
const zebbies = {...place, id: "zebbies-garden-washington-dc", collection: "clubLocations", locationName: "Zebbies Garden DC"};
const crawled = {...place, id: "place_z1", queueDocId: "place_z1", placesId: "z1", entityKind: "venue", proposedType: "nightclub", status: "pendingReview",
  proposedTitle: "Zebbie's Garden", proposedLocationName: "Zebbie's Garden", genres: ["House"], artistsOrDjs: ["DJ One"],
  telephone: "+12025550111", email: "info@mayflower.example", officialWebsite: "https://www.mayflower.example/"};
const stamp = (row, list) => gates.applyDuplicateStamp(row, gates.findDuplicates(row, list));

test("Zebbie's Garden matches Zebbies Garden, not the other club at its address", () => {
  const out = stamp({...crawled, crawlScope: "updates-only", onboardedListingId: mayflower.id}, [mayflower, zebbies]);
  assert.equal(out.duplicateMatch.matchId, zebbies.id);
  assert.equal(out.duplicateMatch.sure, true);
  assert.equal(out.onboardedListingId, zebbies.id);
});

test("shared address, phone, email and website under another name is only a possible match", () => {
  const out = stamp({...crawled, crawlScope: "updates-only", onboardedListingId: mayflower.id}, [mayflower]);
  assert.equal(out.duplicateFlag, true);
  assert.equal(out.duplicateMatch.sure, false);
  assert.equal(out.crawlScope, "full-new-listing", "untied from the wrong club");
  assert.equal(out.onboardedListingId, "");
  assert.equal(gates.publishBlockers(out).duplicateBlocks, true, "a person decides before it can go live");
});

test("email, website, Instagram and near spellings are compared", () => {
  const base = {city: "Paris", country: "France"};
  const reasons = (a, b) => gates.findDuplicates({id: "a", entityKind: "venue", ...base, ...a}, [{id: "b", collection: "clubLocations", ...base, ...b}])[0]?.reasons || [];
  assert.deepEqual(reasons({proposedTitle: "Alpha", email: "Hi@a.fr"}, {locationName: "Omega", email: "hi@a.fr"}), ["same-email"]);
  assert.deepEqual(reasons({proposedTitle: "Alpha", website: "http://a.fr"}, {locationName: "Omega", officialWebsite: "https://www.a.fr/"}), ["same-website"]);
  assert.deepEqual(reasons({proposedTitle: "Alpha", website: "https://facebook.com/x"}, {locationName: "Omega", website: "https://facebook.com/x"}), []);
  assert.deepEqual(reasons({proposedTitle: "Alpha", instagramHandle: "@AlphaClub"}, {locationName: "Omega", socialMediaHandles: {instagram: "https://instagram.com/alphaclub/"}}), ["same-instagram"]);
  assert.deepEqual(reasons({proposedTitle: "Moonlite Palace"}, {locationName: "Moonlight Palace"}), []);
  assert.deepEqual(reasons({proposedTitle: "Moonligt Palace"}, {locationName: "Moonlight Palace"}), ["similar-name"]);
  assert.deepEqual(reasons({proposedTitle: "Studio 54"}, {locationName: "Studio 55"}), []);
});

test("a record marked duplicate stays marked when a crawl finds it again, under the same or another id", () => {
  const legacy = {...crawled, collection: "aiDiscoveryQueue", duplicateMarked: true, duplicateFlag: true};
  assert.equal(gates.isConfirmedDuplicate(legacy), true, "rows marked before the new status count too");
  const again = stamp({...crawled, id: undefined}, [legacy]);
  assert.equal(again.status, "duplicate");
  const merged = crawl.mergeQueuePolicy(legacy, {...crawled, status: "pendingReview", duplicateFlag: false});
  assert.equal(merged.status, "duplicate");
  assert.equal(merged.duplicateFlag, true);
  const otherId = stamp({...crawled, id: "place_z2", queueDocId: "place_z2", placesId: "z2"}, [{...legacy, status: "duplicate"}]);
  assert.equal(otherId.status, "duplicate");
  const neighbour = stamp({...mayflower, id: "place_m", collection: undefined, placesId: "m", entityKind: "venue", status: "pendingReview"}, [{...legacy, status: "duplicate"}]);
  assert.notEqual(neighbour.status, "duplicate", "the other club in the building is not kept out");
});

test("Not a duplicate is remembered, also when a crawl finds the record again", () => {
  const saved = {...crawled, collection: "aiDiscoveryQueue", notDuplicateOf: [mayflower.id]};
  assert.equal(stamp(saved, [mayflower]).duplicateFlag, false);
  assert.equal(stamp({...crawled, id: undefined}, [mayflower, saved]).duplicateFlag, false);
});

test("a club merged into another does not come back", () => {
  const universe = gates.withMergedClubs([zebbies, {...zebbies, id: "old-copy", locationName: "Zebra Lawn", aliasOf: zebbies.id}]);
  const out = stamp({id: "q", entityKind: "venue", proposedTitle: "Zebra Lawn", city: "Washington", country: "United States"}, universe);
  assert.equal(out.duplicateMatch.matchId, zebbies.id);
  assert.equal(out.duplicateMatch.sure, true);
});

test("events: same party on the same day is a duplicate; another party or another day is not", () => {
  const event = {entityKind: "event", proposedLocationName: "Zebbies Garden", city: "Washington", country: "United States", placesId: "z1",
    proposedTitle: "New Year's Eve Gala", eventDate: "2026-12-31", status: "pendingReview"};
  const marked = {...event, id: "evt_1", queueDocId: "evt_1", collection: "aiDiscoveryQueue", status: "duplicate", duplicateMarked: true};
  assert.equal(stamp({...event, id: "evt_2", queueDocId: "evt_2", proposedTitle: "New Years Eve Gala"}, [marked]).status, "duplicate");
  assert.equal(stamp({...event, id: "evt_3", queueDocId: "evt_3", proposedTitle: "Jazz Brunch"}, [marked]).duplicateFlag, false);
  assert.equal(stamp({...event, id: "evt_4", queueDocId: "evt_4", eventDate: "2027-12-31"}, [marked]).duplicateFlag, false);
});

function discovery() {
  const sandbox = {console, Intl, Date, Math, JSON, Promise, Set, Map,
    sessionStorage: {getItem: () => null, setItem() {}},
    document: {readyState: "complete", querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, addEventListener() {}}};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  ["floqr-event-lifecycle.js", "floqr-discovery-gates.js", "ai-discovery-service.js"].forEach(file => vm.runInContext(read(file), sandbox));
  return sandbox.FLOQRAIDiscovery;
}

test("Duplicates page lists open matches and marked rows; Import never offers a marked one", () => {
  const api = discovery();
  const marked = {...crawled, collection: "aiDiscoveryQueue", duplicateMarked: true};
  const copy = {...crawled, id: "place_z2", queueDocId: "place_z2", placesId: "z2", collection: "aiDiscoveryQueue"};
  const universe = [mayflower, zebbies, copy];
  const lists = api.buildDuplicateLists([copy], universe);
  assert.equal(lists.possible.length, 1);
  assert.equal(lists.possible[0].duplicateMatch.matchId, zebbies.id);
  const after = api.buildDuplicateLists([marked, copy], [mayflower, zebbies, marked, copy]);
  assert.equal(after.possible.length, 0, "marking one keeps its copies out");
  assert.equal(after.marked.length, 2);
  assert.equal(api.buildImportRows([marked, copy], [mayflower, zebbies], []).length, 0);
  const possible = api.buildImportRows([copy], [mayflower], []);
  assert.equal(possible[0].status, "duplicate");
  assert.match(possible[0].reason, /Duplicates page/);
});

test("two copies that only match each other: one is kept out, the original stays open", () => {
  const api = discovery();
  const a = {...crawled, collection: "aiDiscoveryQueue"};
  const b = {...a, id: "place_z2", queueDocId: "place_z2", placesId: "z2"};
  const c = {...a, id: "place_z3", queueDocId: "place_z3", placesId: "z3"};
  const {possible} = api.buildDuplicateLists([a, b], [a, b]);
  assert.equal(possible.length, 2);
  const out = api.sureToKeepOut(possible);
  assert.equal(out.length, 1);
  const kept = {...out[0], status: "duplicate", duplicateMarked: true, duplicateOf: {id: out[0].duplicateMatch.matchId}};
  const original = [a, b].find(row => row.id !== kept.id);
  const after = stamp(original, [kept, original]);
  assert.equal(after.status, "pendingReview");
  assert.equal(after.duplicateFlag, false);
  const found = stamp({...original, id: undefined}, [kept, original]);
  assert.notEqual(found.status, "duplicate", "also when a crawl finds the original again");
  assert.equal(stamp(c, [kept, original, c]).status, "duplicate", "a third copy is still kept out");
});

test("Keep out all: many copies of one club leave exactly one open, the most complete", () => {
  const api = discovery();
  const club = (id, extra = {}) => ({id, queueDocId: id, collection: "aiDiscoveryQueue", entityKind: "venue", proposedType: "nightclub", status: "pendingReview",
    proposedTitle: "Cova", city: "Paris", country: "France", ...extra});
  const rows = [club("a", {telephone: "+33100000001"}), club("b", {telephone: "+33100000001", email: "x@cova.example", eventTime: "22:00"}),
    club("c", {proposedTitle: "Cova Club Paris", email: "x@cova.example"}), club("d"), club("e", {telephone: "+33100000001"})];
  const out = api.sureToKeepOut(api.buildDuplicateLists(rows, rows).possible);
  assert.deepEqual([...out].map(item => item.id).sort(), ["a", "c", "d", "e"]);
  assert.ok([...out].every(item => item.keepOutAs.id === "b"));
  const saved = rows.map(row => out.some(item => item.id === row.id) ? {...row, status: "duplicate", duplicateMarked: true, duplicateOf: {id: "b"}} : row);
  const after = api.buildDuplicateLists(saved, saved);
  assert.equal(after.possible.length, 0);
  assert.equal(after.marked.length, 4, "b stays in review");
});

test("a copy of a copy never hides the original", () => {
  const row = (id, extra = {}) => ({...crawled, id, queueDocId: id, placesId: id, collection: "aiDiscoveryQueue", ...extra});
  const a = row("a", {status: "duplicate", duplicateMarked: true, duplicateOf: {id: "b"}});
  const b = row("b", {status: "duplicate", duplicateMarked: true, duplicateOf: {id: "c"}});
  assert.equal(stamp(row("c"), [a, b, row("c")]).status, "pendingReview");
  assert.equal(stamp(row("d"), [a, b, row("c")]).status, "duplicate");
});

test("Not a duplicate counts for both records", () => {
  const other = {...crawled, id: "place_z2", queueDocId: "place_z2", placesId: "z2", collection: "aiDiscoveryQueue", notDuplicateOf: [crawled.id]};
  assert.equal(stamp(crawled, [other]).duplicateFlag, false);
});

test("crawl functions load every marked record and never publish one a person turned down", () => {
  const src = fs.readFileSync(path.join(__dirname, "ai-discovery-functions.js"), "utf8");
  assert.match(src, /where\("duplicateMarked", "==", true\)/);
  assert.match(src, /\["rejected", "deleted", "duplicate"\]\.includes\(String\(merged\.status \|\| ""\)\)\) return docId;/);
  assert.match(src, /bestScore < gatesCore\.SURE_DUPLICATE_SCORE\) return null/);
});

test("browser copy of the duplicate rules is the server file", () => {
  const body = file => { const s = read(file).replace(/\r\n/g, "\n"); return s.slice(s.indexOf("const CONTACT_MODES"), s.indexOf("function proposedTypeFromJobEventType")); };
  assert.equal(body("floqr-discovery-gates.js"), body("functions/discovery-gates-core.js"));
});
