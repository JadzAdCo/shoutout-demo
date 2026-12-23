"use strict";

/* Imported clubs (AI Crawling → Import to FloqR) must be found by a typed search on main Search,
   not only after a country / region / city filter is picked. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "patron-app.js"), "utf8").replace(/\r\n/g, "\n");
function between(from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, `${from} … ${to}`);
  return source.slice(start, end);
}
const block = between("  const LIVE_CATALOG_PAGE", "  function applyPackagedTemplates")
  + between("  /** Every page of a live query", "  /** Bounded geo fetch");

function fakeDb(data, log = []) {
  const make = (name, state) => ({
    where: (field, op, value) => make(name, {...state, filters: [...state.filters, [field, op, value]]}),
    orderBy: field => make(name, {...state, order: field}),
    startAfter: doc => make(name, {...state, after: doc.id}),
    limit: n => make(name, {...state, n}),
    async get() {
      log.push(name);
      if (data[name] instanceof Error) throw data[name];
      let rows = Object.entries(data[name] || {}).filter(([, row]) => state.filters.every(([field, op, value]) =>
        op === "==" ? row[field] === value : row[field] !== undefined && row[field] >= value));
      if (state.order) rows.sort((a, b) => (a[1][state.order] < b[1][state.order] ? -1 : 1));
      if (state.after) rows = rows.slice(rows.findIndex(([id]) => id === state.after) + 1);
      return {docs: rows.slice(0, state.n).map(([id, row]) => ({id, data: () => row}))};
    }
  });
  return {collection: name => make(name, {filters: [], n: Infinity})};
}

function boot(data, {listingOpen = true} = {}) {
  const calls = {refresh: 0, render: 0, reads: []};
  const context = vm.createContext({
    window: {FLOQREventLifecycle: require("../floqr-event-lifecycle.js")},
    console: {warn() {}},
    db: fakeDb(data, calls.reads),
    byId: () => ({classList: {contains: () => listingOpen}}),
    visibleLocationEntry: ([, row]) => row.active !== false && row.status !== "deleted",
    refreshFilterOptions: () => { calls.refresh += 1; },
    renderGrid: () => { calls.render += 1; }
  });
  vm.runInContext(`let locations = {packaged: {id: "packaged", locationName: "Packaged"}}; let events = {packagedNight: {eventName: "Packaged"}};\n${block}
    globalThis.api = {load: loadLiveCatalog, locations: () => locations, events: () => events};`, context);
  return {calls, api: context.api};
}

const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

test("live clubs join main search without a filter; packaged rows stay as they are", async () => {
  const {api, calls} = boot({clubLocations: {
    "boum-boum-paris-france": {locationName: "Boum Boum", active: true, status: "active"},
    packaged: {locationName: "Live copy", active: true},
    gone: {locationName: "Gone", active: true, status: "deleted"},
    off: {locationName: "Off", active: false}
  }});
  await api.load();
  assert.deepEqual(Object.keys(api.locations()).sort(), ["boum-boum-paris-france", "packaged"]);
  assert.equal(api.locations().packaged.locationName, "Packaged");
  assert.deepEqual([calls.refresh, calls.render], [1, 1]);
});

test("only current, future and recurring events join main search", async () => {
  const {api} = boot({events: {
    soon: {eventName: "Soon", eventDate: day(5), active: true},
    weekly: {eventName: "Weekly", eventDate: "Recurring Friday", active: true},
    past: {eventName: "Past", eventDate: day(-4), active: true},
    old: {eventName: "Old", eventDate: day(-90), active: true},
    removed: {eventName: "Removed", eventDate: day(5), status: "deleted"},
    off: {eventName: "Off", eventDate: day(5), active: false}
  }});
  await api.load();
  assert.deepEqual(Object.keys(api.events()).sort(), ["packagedNight", "soon", "weekly"]);
});

test("a packaged club or event that was deleted or switched off leaves search", async () => {
  const {api} = boot({
    clubLocations: {packaged: {active: false, status: "deleted"}, live: {active: true}},
    events: {packagedNight: {active: false, status: "deleted"}}
  });
  await api.load();
  assert.deepEqual(Object.keys(api.locations()), ["live"]);
  assert.deepEqual(Object.keys(api.events()), []);
});

test("reads every page once, and does not redraw a page the patron has left", async () => {
  const clubs = Object.fromEntries(Array.from({length: 1100}, (_, i) => [`club-${i}`, {active: true}]));
  const {api, calls} = boot({clubLocations: clubs}, {listingOpen: false});
  await Promise.all([api.load(), api.load()]);
  await api.load();
  assert.equal(Object.keys(api.locations()).length, 1101);
  assert.equal(calls.reads.filter(name => name === "clubLocations").length, 4); // 3 pages of active clubs + 1 of removed ones
  assert.equal(calls.render, 0);
});

test("a failed read keeps the rest of search working and is retried", async () => {
  const data = {clubLocations: new Error("offline"), events: {soon: {eventDate: day(2)}}};
  const {api} = boot(data);
  await api.load();
  assert.deepEqual(Object.keys(api.events()).sort(), ["packagedNight", "soon"]);
  data.clubLocations = {bounce: {active: true}};
  await api.load();
  assert.ok(api.locations().bounce);
});

test("catalog load starts it without blocking sign-in, and Search retries it", () => {
  assert.match(between("  async function loadSearchCatalog()", "  async function afterLogin()"), /void loadLiveCatalog\(\);/);
  assert.match(source, /function showListing\(\) \{[^\n]*void loadLiveCatalog\(\);/);
  assert.match(between("  function refreshFilterOptions()", "  function bindFilters()"), /el\.value = value/);
});
