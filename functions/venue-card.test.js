"use strict";

/* Venue SMARTview card (s3.6.061): club showcase with Hours row and Featured staff / Commute / DJs tabs. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function loadSmartView(innerWidth = 1200) {
  const win = {
    addEventListener() {},
    innerWidth,
    sessionStorage: {getItem: () => null, setItem() {}},
    FLOQRFeatureServices: {canAccess: () => true}
  };
  win.window = win;
  vm.runInNewContext(read("botdee-smartview.js"), {window: win, URL, console});
  return win.FLOQRBotDeeSmartView;
}

const staff = n => Array.from({length: n}, (_, i) => ({name: `Person ${i + 1}`, title: i === 0 ? "Barman" : "Waitress", photoUrl: "https://cdn.example/p.jpg"}));

function venue(extra = {}) {
  return {
    kind: "venue",
    title: "Decades",
    summary: "Decades catch line",
    floqrPublicData: Object.assign({
      city: "Washington", genres: ["House", "Latin"], venueLogoUrl: "https://cdn.example/logo.png",
      venueHours: {tonight: "Tonight 10 PM to 3 AM", week: "Thu-Sat 10 PM to 3 AM"},
      djs: [{name: "DJ One"}],
      staff: staff(10),
      commute: {address: "1 Main St", metro: "Dupont Circle", walkMinutes: 6, rides: [{area: "Airport", range: "$30-45"}]}
    }, extra),
    actions: [{id: "open-public-page", href: "./club-profile.html?location=decades", label: "x"}]
  };
}

test("venue card: club header, own Hours row, three tabs, no BOT DEE chrome badge", () => {
  const html = loadSmartView().renderCard(venue());
  assert.match(html, /botdee-sv-venue-logo/);
  assert.match(html, /<h3>Decades<\/h3>/);
  assert.match(html, /Decades catch line/);
  assert.match(html, /Washington · House · Latin/);
  assert.match(html, /botdee-sv-venue-hours/);
  assert.match(html, /Full week/);
  for (const id of ["staff", "commute", "djs"]) assert.match(html, new RegExp(`data-place-tab="${id}"`));
  assert.doesNotMatch(html, /data-place-tab="hours"/);
  assert.doesNotMatch(html, /botdee-sv-place-chrome/);
  assert.match(html, /Dupont Circle · 6 min on foot/);
  assert.match(html, /Barman/);
});

test("venue card: featured staff is the default tab and pages by 8 on desktop, 4 on phone", () => {
  const desk = loadSmartView(1200).renderCard(venue());
  assert.match(desk, /data-place-tab="staff" aria-selected="true"/);
  assert.equal((desk.match(/data-staff-page="/g) || []).length, 2);
  assert.equal((desk.match(/class="botdee-sv-venue-staff"/g) || []).length, 10);
  assert.match(desk, /data-staff-page="0" style="--botdee-staff-cols:8"/);
  assert.match(desk, /Show more staff/);
  const phone = loadSmartView(390).renderCard(venue());
  assert.equal((phone.match(/data-staff-page="/g) || []).length, 3);
  assert.match(phone, /--botdee-staff-cols:4/);
});

test("venue card: tabs with no data are left out, so it never opens on an empty tab", () => {
  const html = loadSmartView().renderCard(venue({staff: [], djs: []}));
  assert.doesNotMatch(html, /data-place-tab="staff"/);
  assert.doesNotMatch(html, /data-place-tab="djs"/);
  assert.match(html, /data-place-tab="commute" aria-selected="true"/);
  const bare = loadSmartView().renderCard(venue({staff: [], djs: [], commute: {}, venueHours: {}}));
  for (const id of ["staff", "commute", "djs", "photos"]) assert.doesNotMatch(bare, new RegExp(`data-place-tab="${id}"`));
  assert.match(bare, /data-place-tab="vip" aria-selected="true"/, "only the action tabs are left, the first one is selected");
  assert.doesNotMatch(bare, /Nothing here yet/);
  assert.doesNotMatch(bare, /botdee-sv-venue-hours/);
});

test("venue card: only https staff photos are used", () => {
  const html = loadSmartView().renderCard(venue({staff: [{name: "Sam", title: "Barman", photoUrl: "javascript:alert(1)"}]}));
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /is-placeholder/);
});

test("venue mini card keeps its size and shows city and first genre", () => {
  const sv = loadSmartView();
  const mini = sv.renderCard(Object.assign({}, venue(), {}));
  assert.ok(mini.length > 0);
  const css = read("botdee-smartview.css");
  assert.match(css, /botdee-sv-venue-mini-hit[^}]*height: 88px/);
  const js = read("botdee-smartview.js");
  assert.match(js, /pd\.genres\[0\]/);
});

test("server: the venue SMARTview uses the club's own Featured staff and DJs, photos only with the club's photo consent", () => {
  const tools = require("./bot-dee-tools");
  const staffRows = [{name: "Sam", role: "Barman", uid: "u1", photoUrl: "https://cdn.example/sam.jpg"}, {name: "Lee", role: "Waitress"}];
  const club = {
    featuredStaff: staffRows,
    featuredDjs: [{name: "DJ One", role: "Fri 10 PM"}],
    hours: "Tonight 10 PM to 3 AM", nearestMetro: "Dupont Circle", metroWalkMinutes: 6,
    rideRates: [{area: "Airport", range: "$30-45"}]
  };
  const without = tools.clubSmartView(tools.publicClubCard("decades", club, 1));
  assert.equal(without.floqrPublicData.staff.length, 2);
  assert.equal(without.floqrPublicData.staff[0].title, "Barman");
  assert.equal(without.floqrPublicData.staff[0].photoUrl, "", "no photo without the club's photo consent");
  assert.deepEqual(without.floqrPublicData.djs, [{name: "DJ One", when: "Fri 10 PM"}]);
  assert.equal(without.floqrPublicData.commute.metro, "Dupont Circle");
  assert.equal(without.floqrPublicData.commute.rides[0].range, "$30-45");
  const consented = Object.assign({}, club, {featuredStaffPhotoConsent: {photoSignature: "uid:u1|https://cdn.example/sam.jpg"}});
  const withConsent = tools.clubSmartView(tools.publicClubCard("decades", consented, 1));
  assert.equal(withConsent.floqrPublicData.staff[0].photoUrl, "https://cdn.example/sam.jpg");
  const hidden = tools.clubSmartView(tools.publicClubCard("decades", Object.assign({}, consented, {publicProfileSections: {featuredStaff: false}}), 1));
  assert.equal(hidden.floqrPublicData.staff.length, 0, "the club's own section switch is honoured");
});

test("venue card: VIP ReserV, VIP Pass and Guest List tabs each have a chat action and an open-screen action", () => {
  const html = loadSmartView().renderCard(venue({reserveHref: "./vip.html?location=decades", guestHref: "./guest-list.html?location=decades"}));
  for (const id of ["vip", "pass", "guest"]) assert.match(html, new RegExp(`data-place-tab="${id}" aria-selected="false"`));
  assert.match(html, /data-place-tab="staff" aria-selected="true"/, "Featured staff stays the default");
  assert.match(html, /data-venue-prompt="Reserve a table at Decades"/);
  assert.match(html, /data-venue-prompt="Show my VIP pass for Decades"/);
  assert.match(html, /data-venue-prompt="Add me to the guest list at Decades"/);
  assert.match(html, /href="\.\/vip\.html\?location=decades"/);
  assert.match(html, /href="\.\/guest-list\.html\?location=decades"/);
  assert.match(html, /href="\.\/patron-portal\.html\?tab=passes"/);
  const noId = loadSmartView().renderCard(venue());
  assert.doesNotMatch(noId, /vip\.html/, "no link to a club screen without a link from the server");
  assert.match(noId, /data-venue-prompt="Reserve a table at Decades"/);
});

test("venue card: Photos tab is a carousel of the club's public gallery, https only, left out when empty", () => {
  const html = loadSmartView().renderCard(venue({photos: [{url: "https://cdn.example/a.jpg", title: "Dance floor"}, {url: "http://cdn.example/b.jpg"}, {url: "javascript:alert(1)"}, {url: "https://cdn.example/c.jpg"}]}));
  assert.match(html, /data-place-tab="photos"/);
  assert.match(html, /data-venue-car/);
  assert.equal((html.match(/botdee-sv-venue-slide/g) || []).length, 2);
  assert.match(html, /alt="Dance floor"/);
  assert.doesNotMatch(html, /b\.jpg|javascript:/);
  assert.doesNotMatch(loadSmartView().renderCard(venue()), /data-place-tab="photos"/);
});

test("server: Photos come only from the club's public gallery, images only, and its section switch is honoured", () => {
  const tools = require("./bot-dee-tools");
  const club = {publicGallery: [{url: "https://cdn.example/a.jpg", title: "Floor"}, {url: "https://cdn.example/v.mp4", mediaType: "video"}, {url: "http://cdn.example/no.jpg"}]};
  const on = tools.clubSmartView(tools.publicClubCard("aurelia", club, 1));
  assert.deepEqual(on.floqrPublicData.photos, [{url: "https://cdn.example/a.jpg", title: "Floor"}]);
  assert.equal(on.floqrPublicData.clubId, "aurelia");
  assert.equal(on.floqrPublicData.reserveHref, "./vip.html?location=aurelia");
  assert.equal(on.floqrPublicData.guestHref, "./guest-list.html?location=aurelia");
  const off = tools.clubSmartView(tools.publicClubCard("aurelia", Object.assign({}, club, {publicProfileSections: {gallery: false}}), 1));
  assert.deepEqual(off.floqrPublicData.photos, []);
});

test("venue card strings exist in all 11 languages", () => {
  const i18n = read("floqr-i18n.js");
  for (const key of ["botdee.venue.tabStaff", "botdee.venue.tabDjs", "botdee.venue.hours", "botdee.venue.fullWeek",
    "botdee.venue.staffMore", "botdee.venue.staffBack", "botdee.venue.metro", "botdee.venue.walkMin", "botdee.venue.ridesNote",
    "botdee.venue.tabVip", "botdee.venue.tabPass", "botdee.venue.tabGuest", "botdee.venue.tabPhotos", "botdee.venue.reserveChat", "botdee.venue.passChat",
    "botdee.venue.guestChat", "botdee.venue.openVip", "botdee.venue.openVault", "botdee.venue.openGuest", "botdee.venue.actionHint", "botdee.venue.photoOf"]) {
    assert.equal((i18n.match(new RegExp(`"${key.replace(/\./g, "\\.")}":`, "g")) || []).length, 11, key);
  }
});
