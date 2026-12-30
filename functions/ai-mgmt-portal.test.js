/* s3.5.055: AI Crawling becomes the AI Mgmt Portal (nested pages) + Import to FloqR page. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function aiCrawlingSection() {
  const html = read("master-admin.html");
  const start = html.indexOf('<section id="aiCrawling"');
  const end = html.indexOf("</section>", start);
  return html.slice(start, end);
}

test("AI Portal: five areas, each page in exactly one area, 1 to 3 sections per page", () => {
  const section = aiCrawlingSection();
  assert.match(section, /AI Portal/);
  assert.doesNotMatch(section, /Mgmt/);
  const groups = [...section.matchAll(/class="ai-crawl-groups"[\s\S]*?<\/div>/g)][0][0];
  const groupKeys = [...groups.matchAll(/data-ai-crawl-group="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(groupKeys, ["home", "find", "review", "rules", "insights"]);
  const pageDivs = [...section.matchAll(/<div class="ai-crawl-page[^"]*" data-ai-crawl-page="([a-z]+)" data-ai-crawl-group="([a-z]+)"/g)];
  const pages = pageDivs.map(m => m[1]);
  assert.deepEqual(pages, ["overview", "run", "import", "review", "duplicates", "inventory", "handoff", "updates", "messages", "rules", "freshness", "insights", "contacts"]);
  pageDivs.forEach((m, i) => {
    const from = m.index;
    const to = i + 1 < pageDivs.length ? pageDivs[i + 1].index : section.length;
    const cards = (section.slice(from, to).match(/<div class="card[ "]/g) || []).length;
    assert.ok(cards >= 1 && cards <= 3, `${m[1]} has ${cards} sections`);
    assert.ok(groupKeys.includes(m[2]), `${m[1]} sits in a known area`);
    assert.match(section, new RegExp(`data-ai-crawl-group="${m[2]}" data-ai-crawl-page="${m[1]}"`), `${m[1]} has a nav button`);
  });
  // Every control the old flat page had is still on the portal.
  ["runInstantCrawlBtn", "aiDiscoveryQueueList", "crawlActivityReport", "aiDiscoveryCsvImportBtn", "extractSourceDetailsBtn",
    "generateClubProfileJsonBtn", "saveAiDiscoveryCriteriaBtn", "saveAiDiscoveryImportGatesBtn", "aiDiscoveryCleanPastBtn",
    "saveAiDiscoveryGeminiBtn", "crawlCollectedRecordsReport", "crawlAnalyticsInsights", "downloadCrawlContactsCsvBtn", "listingDeleteResults"
  ].forEach(id => assert.match(section, new RegExp(`id="${id}"`), id));
  assert.match(section, /id="aiImportList"/);
  assert.match(section, /id="aiImportHidePast" type="checkbox" checked/);
  assert.match(section, /id="aiImportHideDuplicates" type="checkbox" checked/);
});

test("portal page switcher knows every page and the old keys", () => {
  const src = read("ai-discovery-service.js");
  assert.match(src, /const CRAWL_GROUPS = \{/);
  ["overview", "run", "import", "review", "duplicates", "inventory", "handoff", "updates", "messages", "rules", "freshness", "insights", "contacts"].forEach(key => {
    assert.match(src, new RegExp(`\\b${key}: "`), key);
  });
  assert.match(src, /if \(next === "inventory"\) loadImportInventory\(\)/);
});

function loadDiscovery() {
  const noop = () => {};
  const element = () => null;
  const sandbox = {
    console,
    sessionStorage: {getItem: () => null, setItem: noop},
    document: {readyState: "complete", querySelectorAll: () => [], querySelector: element, getElementById: element, addEventListener: noop},
    Intl, Date, Math, JSON, Promise, Set, Map
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("floqr-event-lifecycle.js"), sandbox);
  vm.runInContext(read("floqr-discovery-gates.js"), sandbox);
  vm.runInContext(read("ai-discovery-service.js"), sandbox);
  return sandbox.FLOQRAIDiscovery;
}

test("Import to FloqR filters past events and duplicates, keeps tonight and other nights", () => {
  const api = loadDiscovery();
  assert.equal(typeof api.buildImportRows, "function");
  const now = Date.parse("2026-12-20T15:00:00Z");
  const base = {status: "pendingReview", entityKind: "event", proposedType: "music event", city: "Washington", country: "United States",
    proposedLocationName: "Decades", parentPlacesId: "places/decades", genres: ["Hip Hop"], artistsOrDjs: ["DJ One"],
    proposedAddress: "1219 Connecticut Ave NW", streetAddress: "1219 Connecticut Ave NW", telephone: "+12025550100"};
  const queue = [
    {...base, id: "q-past", proposedTitle: "Ladies Night", proposedDate: "2026-07-25", proposedTime: "21:30"},
    {...base, id: "q-tonight", proposedTitle: "Saturday Session", proposedDate: "2026-12-20", proposedTime: "09:00"},
    {...base, id: "q-next-week", proposedTitle: "Saturday Session", proposedDate: "2026-12-27", proposedTime: "22:00"},
    {...base, id: "q-twice", proposedTitle: "Saturday Session!", proposedDate: "2026-12-27", proposedTime: "22:00", sourceUrl: ""},
    {...base, id: "q-live", proposedTitle: "Holiday Party", proposedDate: "2026-12-24", proposedTime: "22:00"},
    {...base, id: "q-done", status: "approved", proposedTitle: "Old", proposedDate: "2026-12-28"}
  ];
  const events = [{id: "holiday-party-washington-2026-12-24", eventName: "Holiday Party", eventDate: "2026-12-24", city: "Washington", status: "active", placesId: "decades"}];
  const rows = api.buildImportRows(queue, [], events, now);
  const byId = Object.fromEntries(rows.map(v => [v.id, v]));
  assert.equal(byId["q-done"], undefined, "approved rows are not offered again");
  assert.equal(byId["q-past"].status, "past");
  assert.notEqual(byId["q-tonight"].status, "past", "an event that started this morning is still today's");
  assert.notEqual(byId["q-tonight"].status, "duplicate");
  assert.notEqual(byId["q-next-week"].status, "duplicate", "same weekly party on another night is not a duplicate");
  assert.equal(byId["q-twice"].status, "duplicate", "the same night found twice keeps one row");
  assert.match(byId["q-twice"].reason, /Found twice/);
  assert.equal(byId["q-live"].status, "duplicate");
  assert.match(byId["q-live"].reason, /Already in FloqR/);
});

test("Bugbot #371: same-named nights at different venues in one city are not duplicates", () => {
  const api = loadDiscovery();
  const now = Date.parse("2026-12-20T15:00:00Z");
  const base = {status: "pendingReview", entityKind: "event", proposedType: "music event", city: "Washington", country: "United States",
    genres: ["Hip Hop"], artistsOrDjs: ["DJ One"], proposedAddress: "1 Main St", streetAddress: "1 Main St", telephone: "+12025550100",
    proposedTitle: "NYE Party", proposedDate: "2026-12-31", proposedTime: "22:00"};
  const rows = api.buildImportRows([
    {...base, id: "a", proposedLocationName: "Decades", parentPlacesId: "places/decades"},
    {...base, id: "b", proposedLocationName: "Echostage", parentPlacesId: "places/echostage"}
  ], [], [{id: "nye-party-x", eventName: "NYE Party", eventDate: "2026-12-31", city: "Washington", placesId: "flash", status: "active"}], now);
  rows.forEach(v => assert.notEqual(v.status, "duplicate", `${v.id}: ${v.reason}`));
});

test("Bugbot #371: already-live clubs stay visible with Hide duplicates on, but are not auto-selected", () => {
  const src = read("ai-discovery-service.js");
  assert.match(src, /if \(f\.hideDuplicates && v\.status === "duplicate"\) return false;/);
  assert.match(src, /importRows\.filter\(v => v\.status === "ready" && importVisible\(v, f\)\)/);
});

test("duplicate detection treats different event days as different nights (browser + server)", () => {
  const gates = require("./discovery-gates-core");
  assert.equal(gates.differentEventDays({eventDate: "2026-12-26"}, {proposedDate: "2027-01-02"}), true);
  assert.equal(gates.differentEventDays({eventDate: "2026-12-26"}, {eventDate: "2026-12-26"}), false);
  assert.equal(gates.differentEventDays({eventDate: "2026-12-26"}, {}), false);
  const a = {id: "a", entityKind: "event", proposedTitle: "Saturdays at Decades", city: "Washington", placesId: "p1", proposedDate: "2026-12-26"};
  const b = {id: "b", collection: "events", entityKind: "event", eventName: "Saturdays at Decades", city: "Washington", placesId: "p1", eventDate: "2027-01-02"};
  assert.equal(gates.findDuplicates(a, [b]).length, 0);
  assert.equal(gates.findDuplicates(a, [{...b, eventDate: "2026-12-26"}]).length, 1);
  assert.match(read("floqr-discovery-gates.js"), /function differentEventDays/);
});

test("event dates read as dates, not YYYY-MM-DD, on patron cards and club pages", () => {
  const life = require("../floqr-event-lifecycle.js");
  const now = Date.parse("2026-12-20T15:00:00Z");
  assert.equal(life.displayDate({eventDate: "2026-12-26"}, "en-US", {}, now), "Sat, Dec 26");
  assert.equal(life.displayDate({eventDate: "2027-01-02"}, "en-US", {weekday: false}, now), "Jan 2, 2027");
  assert.equal(life.displayTime({eventTime: "21:30"}, "en-US"), "9:30 PM");
  assert.equal(life.displayTime({eventTime: "9:30 PM"}, "de"), "21:30");
  assert.doesNotMatch(read("patron-app.js"), /<span>\$\{esc\(e\.eventDate \|\| ""\)\}<\/span>/);
  assert.match(read("patron-app.js"), /eventDateLabel\(e, \{weekday:false\}\)/);
  assert.match(read("club-profile-app.js"), /life\.displayDate\(event, lang\)/);
});

test("Review queue freeze: duplicate check over 500 queue rows x 1,700 records stays fast (was over a minute)", () => {
  const gates = require("./discovery-gates-core");
  const cities = ["Washington", "Barcelona", "Miami", "Seattle", "Monaco", "Monte Carlo"];
  const mk = (i, collection) => ({id: `${collection}${i}`, collection, proposedTitle: `Club ${i % 300}`, locationName: `Club ${i % 300}`,
    city: cities[i % cities.length], country: "Spain", streetAddress: `${i % 250} Main Street`, telephone: `+34 600 ${100000 + (i % 400)}`,
    placesId: i % 5 ? "" : `p${i % 200}`});
  const queue = Array.from({length: 500}, (_, i) => mk(i, "aiDiscoveryQueue"));
  const universe = [...Array.from({length: 800}, (_, i) => mk(i + 1000, "clubLocations")), ...Array.from({length: 400}, (_, i) => ({...mk(i + 3000, "events"), entityKind: "event"})), ...queue];
  const started = Date.now();
  let matches = 0;
  queue.forEach(row => { matches += gates.findDuplicates(row, universe).length; });
  assert.ok(matches > 0);
  assert.ok(Date.now() - started < 5000, `took ${Date.now() - started} ms`);
  // Same answer as comparing every pair the slow way.
  const slow = (record, list) => list.filter(other => other && other !== record && other.id !== record.id
    && gates.isEventRecord(record) === gates.isEventRecord(other) && gates.sameEstablishment(record, other).match).length;
  queue.slice(0, 15).forEach(row => {
    const sameQueuePlaces = universe.filter(o => o.id !== row.id && row.placesId && o.placesId === row.placesId && o.collection === "aiDiscoveryQueue").length;
    assert.equal(gates.findDuplicates(row, universe).length, slow(row, universe) - sameQueuePlaces, row.id);
  });
});

test("duplicate index follows rows the crawl pushes into the same list", () => {
  const gates = require("./discovery-gates-core");
  const list = [{id: "a", collection: "clubLocations", locationName: "Alpha", telephone: "+12025550111"}];
  const probe = {id: "x", proposedTitle: "Probe", telephone: "+12025550199"};
  assert.equal(gates.findDuplicates(probe, list).length, 0);
  list.push({id: "b", collection: "aiDiscoveryQueue", proposedTitle: "Beta", telephone: "+12025550199"});
  assert.equal(gates.findDuplicates(probe, list).length, 1);
});

test("Review queue and Import to FloqR load in pages and never refetch on every keystroke", () => {
  const src = read("ai-discovery-service.js");
  assert.match(src, /const QUEUE_PAGE = 25;/);
  assert.match(src, /data-queue-more/);
  assert.match(src, /const IMPORT_PAGE = 150;/);
  assert.match(src, /data-import-more/);
  assert.match(src, /await yieldToBrowser\(\)/);
  assert.match(src, /cityTimer = setTimeout\(\(\) => loadDiscoveryQueue\(\), 350\)/);
  assert.doesNotMatch(src, /addEventListener\("input", loadDiscoveryQueue\)/);
  assert.match(read("floqr-discovery-gates.js"), /function duplicateCandidates/);
});
