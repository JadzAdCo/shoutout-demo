"use strict";

const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

const smart = require("./botdee-smartview-core");

test("mock catalog action hrefs are relative app paths without ?v=", () => {
  const catalog = smart.mockCatalog();
  const hrefs = [];
  catalog.forEach(row => (row.actions || []).forEach(action => hrefs.push(action.href)));
  assert.ok(hrefs.length >= 3, "expected actionable SmartViews");
  hrefs.forEach(href => {
    assert.doesNotMatch(href, /[?&]v=/, href);
    if (href.startsWith("http://") || href.startsWith("https://")) return;
    assert.match(href, /^\.\//, href);
    assert.doesNotMatch(href, /^https:\/\/www\.floqr\.app\/images\//, href);
  });
});

test("mock catalog venue + event link club public page", () => {
  const catalog = smart.mockCatalog();
  const expected = "./club-profile.html?location=temp-democlub-1";
  ["venue", "event"].forEach(kind => {
    const row = catalog.find(item => item.kind === kind);
    assert.ok(row?.actions?.some(a => a.href === expected), kind);
  });
});

test("botdee-smartview-mock.json matches live mockCatalog()", () => {
  const file = path.join(root, "botdee-smartview-mock.json");
  assert.ok(fs.existsSync(file), "commit botdee-smartview-mock.json");
  const payload = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.deepEqual(payload.views, smart.mockCatalog());
});

test("client resolver and portal/master hosts wired", () => {
  assert.match(read("botdee-smartview.js"), /resolveSameOriginHref/);
  assert.match(read("botdee-smartview.js"), /wireActionLinks/);
  assert.match(read("botdee-upgrade-ui.js"), /botdee-smartview-mock\.json/);
  assert.match(read("patron-portal.html"), /id="botDeeSmartViewDemo"/);
  assert.match(read("master-admin.html"), /id="botDeeMasterSmartViewDemo"/);
  assert.match(read("master-admin-app.js"), /botDeeMasterSmartViewDemo/);
  assert.match(read("functions/botdee-upgrade-functions.js"), /isServerAdminAuth\(request\.auth\)/);
});

test("patron My BOT DEE shows real SMARTview; mocks stay on Master Admin", () => {
  const portal = read("patron-portal.html");
  const upgrade = read("botdee-upgrade-ui.js");
  const master = read("master-admin.html");
  const css = read("botdee-smartview.css");
  assert.match(portal, /data-i18n="botdee\.sv\.viewMine"/);
  assert.match(portal, /data-i18n="botdee\.sv\.editSummary"/);
  assert.match(portal, /class="[^"]*botdee-sv-bubble/);
  assert.match(portal, /class="botdee-upgrade-actions botdee-sv-mine-actions"/);
  assert.doesNotMatch(portal, /Show mock SmartViews/);
  assert.doesNotMatch(portal, /botdee\.libraryRefresh/);
  assert.doesNotMatch(portal, /Research Library and SmartViews/);
  assert.match(upgrade, /function loadMySmartView\(/);
  assert.match(upgrade, /getPeopleSmartView/);
  assert.match(upgrade, /call\("getPeopleSmartView", \{uiLanguage\}\)/);
  assert.match(upgrade, /botDeeLoadSmartViews[\s\S]*loadMySmartView/);
  assert.match(upgrade, /botDeeMasterLoadSmartViews[\s\S]*loadDemos\("botDeeMasterSmartViewDemo"\)/);
  assert.doesNotMatch(upgrade, /loadDemos\("botDeeSmartViewDemo"\)/);
  assert.match(upgrade, /function smartViewLoadCopy\(/);
  assert.match(upgrade, /botdee\.sv\.loadError/);
  assert.match(upgrade, /throw error;/);
  assert.match(css, /\.botdee-sv-mine-actions[\s\S]{0,120}flex-wrap:\s*nowrap/);
  assert.doesNotMatch(css, /\.portal-botdee-panel \.botdee-upgrade-actions\{[\s\S]*?flex-wrap:\s*nowrap/);
  assert.match(master, /id="botDeeMasterLoadSmartViews"/);
  assert.match(master, /botdee\.libraryRefresh/);
  assert.match(master, /data-botdee-page="smartviews"/);
  assert.match(master, /data-botdee-page="smartpreview"/);
  assert.match(master, /id="botDeeMasterSmartPreviewDemo"/);
  assert.match(master, /id="botDeeMasterLoadSmartPreview"/);
  assert.match(upgrade, /loadSmartPreviewDemos/);
});

test("headless SMARTview host is public and mounts compact cards", () => {
  const html = read("botdee-smartview-headless.html");
  assert.match(html, /data-floqr-public/);
  assert.match(html, /botdee-smartview-headless\.js\?v=/);
  assert.match(html, /FLOQRBotDeeSmartView\.mount/);
  assert.doesNotMatch(html, /data-floqr-feature=/);
  assert.doesNotMatch(html, /Load SPAAVS sample/);
  assert.doesNotMatch(html, /SPAAVS_SAMPLE/);
});

test("place cards are compact templates without chrome photo wells", () => {
  const catalog = smart.mockCatalog();
  const venue = catalog.find(row => row.kind === "venue");
  assert.equal((venue.images || []).length, 0);
  assert.equal(venue.floqrPublicData.smartBackgroundId, "bg-washington-dc");
  const restaurant = catalog.find(row => row.kind === "restaurant");
  assert.equal((restaurant.images || []).length, 0);
  assert.equal(restaurant.floqrPublicData.smartBackgroundId, "bg-dining");
  const js = read("botdee-smartview.js");
  assert.match(js, /function renderPlaceCard\(/);
  assert.doesNotMatch(js, /class="botdee-sv-place-chrome"/); // owner, Dec 30 2026: no BOT DEE badge on SMART cards
  assert.match(js, /function placeTabsHtml\(/);
  assert.match(js, /function bindPlaceTabs\(/);
  assert.match(js, /data-sv-place-tag-list/);
  assert.match(js, /botdee\.place\.tabThings/);
  assert.match(js, /hiddenPlaceTagsAttr\(visual\.tags\)/);
  assert.match(js, /\$\{placeTabsHtml\(payload\)\}/);
  assert.match(js, /botdee-sv-place-list/);
  assert.match(js, /club-profile\.html/);
  assert.doesNotMatch(js, /class="botdee-sv-images"/);
  assert.match(read("botdee-smartview.css"), /\.botdee-sv-place-tabs/);
  assert.match(read("botdee-smartview.css"), /\.botdee-sv-place-list/);
});

test("Place card tabs render onboarded items and stub empty panels", () => {
  const {createContext, runInContext} = require("vm");
  const ctx = createContext({
    window: {},
    location: {href: "https://jadzadco.github.io/shoutout-demo/botdee.html", origin: "https://jadzadco.github.io", pathname: "/shoutout-demo/botdee.html"},
    document: null,
    console,
    URL,
    URLSearchParams
  });
  ctx.window = ctx;
  ctx.global = ctx;
  ctx.FLOQRI18n = {t: (key, fallback) => fallback || key};
  runInContext(read("botdee-smartview.js"), ctx);
  const filled = ctx.FLOQRBotDeeSmartView.renderPlaceCard({
    kind: "venue",
    title: "KATA DC",
    summary: "Chinatown sushi",
    floqrPublicData: {
      placeTabs: {
        things: [{title: "Late Night Thu", blurb: "Thu–Sat 5 PM–2 AM"}],
        security: [{title: "21+", labelKey: "botdee.place.age"}],
        commute: [{title: "600 F Street NW", href: "./club-profile.html?location=kata-washington-dc"}]
      }
    },
    actions: [],
    sources: [{provider: "floqr", reuseRights: "club"}]
  });
  assert.match(filled, /Late Night Thu/);
  assert.match(filled, /21\+/);
  assert.match(filled, /600 F Street NW/);
  assert.match(filled, /botdee-sv-place-list/);
  assert.match(filled, /club-profile\.html\?location=kata-washington-dc/);
  assert.doesNotMatch(filled, /maps\.google|yelp/i);
  const empty = ctx.FLOQRBotDeeSmartView.renderPlaceCard({
    kind: "venue",
    title: "Milan",
    floqrPublicData: {placeTabs: {things: [], security: [], commute: []}},
    actions: [],
    sources: [{provider: "floqr", reuseRights: "place"}]
  });
  assert.match(empty, /Nothing here yet/);
  assert.doesNotMatch(empty, /botdee-sv-place-list/);
  const blocked = ctx.FLOQRBotDeeSmartView.renderPlaceCard({
    kind: "venue",
    title: "Bad",
    floqrPublicData: {
      placeTabs: {
        things: [{title: "Maps", href: "https://maps.google.com"}],
        security: [],
        commute: []
      }
    },
    actions: [],
    sources: [{provider: "floqr"}]
  });
  assert.match(blocked, /Maps/);
  assert.doesNotMatch(blocked, /maps\.google/);
});

test("smartViewLoadCopy uses sign-in copy only for unauthenticated", () => {
  const {createContext, runInContext} = require("vm");
  const src = read("botdee-upgrade-ui.js");
  const ctx = createContext({window: {}});
  ctx.window = ctx;
  runInContext(src, ctx);
  const copy = ctx.FLOQRBotDeeUpgradeUi.smartViewLoadCopy;
  assert.match(copy({code: "functions/unauthenticated"}), /Sign in to save/);
  assert.match(copy({code: "unauthenticated"}), /Sign in to save/);
  assert.match(copy({code: "unavailable"}), /could not load/);
  assert.match(copy({code: "failed-precondition"}), /could not load/);
  assert.match(copy(new Error("offline")), /could not load/);
});