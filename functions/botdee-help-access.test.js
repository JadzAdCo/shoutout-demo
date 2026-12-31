"use strict";

/**
 * BOT DEE help access, run against the real browser and server code.
 * Owner rule (Dec 30 2026): service members are patrons first, so they read all patron help plus their own.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const dc = require("./data-classification-core");
const bot = require("./bot-dee-core");
const manifest = require("./botdee-content-classes.json");

const root = path.join(__dirname, "..");

function browser(files, extra = {}) {
  const win = {
    location: {href: "https://help.local/", pathname: "/"},
    localStorage: {getItem() { return null; }, setItem() {}},
    navigator: {language: "en"},
    addEventListener() {},
    document: null,
    URLSearchParams,
    URL,
    console,
    setTimeout,
    ...extra
  };
  win.window = win;
  const ctx = vm.createContext(win);
  files.forEach(file => vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, {filename: file}));
  return win;
}

const repo = browser(["botdee-help-repository.js"]).FLOQRHelpRepository;
const all = Array.from(repo.entries());
const labelled = audience => all.filter(entry => entry.audiences.includes(audience)).map(entry => entry.id);
const readable = flags => {
  repo.setViewerAccessFlags(flags);
  return new Set(Array.from(repo.entries("accessible"), entry => entry.id));
};
const missing = (ids, set) => ids.filter(id => !set.has(id));

test("a service member reads all patron help and all service-member help, with IsPatron 0 or 1", () => {
  assert.ok(labelled("patron").length > 100);
  for (const IsPatron of [0, 1]) {
    const seen = readable({IsPatron, IsServiceMember: 1});
    assert.deepEqual(missing(labelled("patron"), seen), []);
    assert.deepEqual(missing(labelled("serviceMember"), seen), []);
    assert.equal(seen.has("help-club-messaging-credit"), false, "venue-admin help stays with venue admins");
  }
});

test("a patron reads patron help only; a signed-out visitor reads none", () => {
  const seen = readable({IsPatron: 1});
  assert.deepEqual(missing(labelled("patron"), seen), []);
  assert.equal(seen.size, labelled("patron").length);
  assert.equal(readable({}).size, 0);
});

test("a venue admin reads patron, service-member and venue-admin help", () => {
  const seen = readable({IsVenueAdmin: 1});
  for (const audience of ["patron", "serviceMember", "venueAdmin"]) assert.deepEqual(missing(labelled(audience), seen), []);
});

test("master-only help stays with Master Admins", () => {
  const entry = {audiences: ["masterAdmin"]};
  assert.equal(repo.canAccessHelpEntry(entry, {IsPatron: 1, IsServiceMember: 1, IsVenueAdmin: 1}), false);
  assert.equal(repo.canAccessHelpEntry(entry, {IsMasterAdmin: 1}), true);
});

test("articles written for service members or patrons are not labelled venue-admin only", () => {
  for (const id of ["help-schedule-confirm", "help-staff-worksheet", "help-service-members", "help-role-profiles", "botdee-ask-floqr"]) {
    assert.ok(labelled("serviceMember").includes(id), id);
  }
  for (const id of ["help-service-members", "help-role-profiles", "botdee-ask-floqr"]) assert.ok(labelled("patron").includes(id), id);
});

test("server: an elected service member without a club reads the same help", () => {
  const facts = {signedIn: true, isServiceMember: true};
  assert.equal(dc.resolveHelpRole(facts), "regular");
  assert.equal(dc.resolveViewerRole(facts).role, "patron", "election alone opens no club records");
  const ids = Object.keys(manifest.help).filter(id => manifest.help[id].some(key => key === "patron" || key === "serviceMember"));
  const {denied} = dc.filterContent(ids.map(id => `help:${id}`), manifest, {role: dc.resolveHelpRole(facts)});
  assert.deepEqual(denied, []);
});

test("server: the help tier raises nobody else", () => {
  assert.equal(dc.resolveHelpRole({}), "anonymous");
  assert.equal(dc.resolveHelpRole({isServiceMember: true}), "anonymous");
  assert.equal(dc.resolveHelpRole({signedIn: true}), "patron");
  assert.equal(dc.resolveHelpRole({signedIn: true, isServiceMember: "1"}), "patron", "only a server-checked true counts");
  assert.equal(dc.resolveHelpRole({signedIn: true, isServiceMember: true, clubAdminClubIds: ["c1"]}), "clubAdmin");
  assert.equal(dc.resolveHelpRole({signedIn: true, isServiceMember: true, isMasterAdmin: true}), "master");
});

test("BOT DEE chat search finds service-member help for a service member, not for a patron", () => {
  const ids = role => bot.contextualSearch("confirm my assigned shifts", role).results.map(row => row.sourceId);
  assert.ok(ids("regular").includes("help:help-schedule-confirm"));
  assert.equal(ids("patron").includes("help:help-schedule-confirm"), false);
});

test("Search page: the service-member flag from the profile applies before any help pack loads", () => {
  const win = browser(["floqr-data-classification.js", "intent-search.js"], {
    document: {getElementById() { return null; }, querySelectorAll() { return []; }}
  });
  const search = win.FLOQRIntentSearch;
  const finds = () => Array.from(search.matchIntents("confirm shift"), intent => intent.id).includes("help-schedule-confirm");
  search.syncPatronCard({uid: "u1"}, {IsPatron: 0, IsServiceMember: 0});
  assert.equal(finds(), false);
  search.syncPatronCard({uid: "u1"}, {IsPatron: 0, IsServiceMember: 1});
  assert.equal(finds(), true);
  search.syncPatronCard(null);
  assert.equal(finds(), false);
});

test("Search page: help is found before any ? is opened, without the classification script", () => {
  assert.doesNotMatch(fs.readFileSync(path.join(root, "index.html"), "utf8"), /floqr-data-classification\.js/);
  const search = browser(["intent-search.js"], {
    document: {getElementById() { return null; }, querySelectorAll() { return []; }}
  }).FLOQRIntentSearch;
  const finds = (query, id) => Array.from(search.matchIntents(query), intent => intent.id).includes(id);
  search.syncPatronCard(null);
  assert.equal(finds("my profile", "help-my-profile"), false, "signed out");
  search.syncPatronCard({uid: "u1"}, {IsPatron: 1});
  assert.equal(finds("my profile", "help-my-profile"), true);
  assert.equal(finds("confirm shift", "help-schedule-confirm"), false);
  search.syncPatronCard({uid: "u1"}, {IsPatron: 0, IsServiceMember: 1});
  assert.equal(finds("my profile", "help-my-profile"), true);
  assert.equal(finds("confirm shift", "help-schedule-confirm"), true);
  assert.equal(finds("mail logging", "help-mail-logging"), false, "master help stays hidden");
});

test("Appearance says why Site chrome is locked instead of showing an empty box", () => {
  const portal = fs.readFileSync(path.join(root, "patron-portal.html"), "utf8");
  assert.match(portal, /data-floqr-theme-locked>[\s\S]{0,200}data-keep-visible="true" data-i18n="chrome\.lockedHint"/);
});

async function packsFor(audience, flags) {
  const loaded = [];
  const win = {location: {href: "https://help.local/"}, URL};
  win.document = {
    currentScript: {dataset: {floqrHelpAudience: audience}, src: ""},
    addEventListener() {},
    querySelectorAll() { return []; },
    createElement() { return {}; },
    head: {appendChild(el) { loaded.push(el.src); setImmediate(() => el.onload()); }}
  };
  win.FLOQRHelpRepository = {entries: () => [], getViewerAccessFlags: () => flags};
  win.FLOQRIntentSearch = {syncHelpAudienceFromAuth: async () => "patron"};
  win.window = win;
  vm.runInContext(fs.readFileSync(path.join(root, "floqr-help-loader.js"), "utf8"), vm.createContext(win));
  await win.FLOQRHelpLoader.ensure();
  await new Promise(resolve => setTimeout(resolve, 20));
  return loaded.filter(src => src.includes("pack"));
}

test("the loader adds the service-member pack for service members only", async () => {
  assert.deepEqual(await packsFor("patron", {IsServiceMember: 1}), ["./floqr-help-pack-patron.js", "./floqr-help-pack-service-member.js"]);
  assert.deepEqual(await packsFor("patron", {IsServiceMember: 0}), ["./floqr-help-pack-patron.js"]);
  assert.deepEqual(await packsFor("venueAdmin", {IsServiceMember: 1}), ["./floqr-help-pack-venue-admin.js"]);
});
