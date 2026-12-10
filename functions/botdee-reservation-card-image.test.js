"use strict";

/* s3.4.014 — Room SMARTreservation card image set by Venue Admin / Master Admin (Dec 10 review). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const img = require("./botdee-reservation-card-image");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

const club = {coverPhotoUrl: "https://cdn.example/main.jpg", logoUrl: "https://cdn.example/logo.png"};

test("auto uses the main photo, then the logo, then nothing", () => {
  assert.deepEqual(img.resolveCardImage({club}), {url: "https://cdn.example/main.jpg", from: "auto-main"});
  assert.deepEqual(img.resolveCardImage({club: {logoUrl: club.logoUrl}}), {url: club.logoUrl, from: "auto-logo"});
  assert.deepEqual(img.resolveCardImage({club: {}}), {url: "", from: "none"});
});

test("venue setting wins over the Master default", () => {
  const out = img.resolveCardImage({club, venueSetting: {source: "logo"}, defaultSetting: {source: "url", imageUrl: "https://cdn.example/default.jpg"}});
  assert.deepEqual(out, {url: club.logoUrl, from: "venue"});
  const def = img.resolveCardImage({club, defaultSetting: {source: "url", imageUrl: "https://cdn.example/default.jpg"}});
  assert.deepEqual(def, {url: "https://cdn.example/default.jpg", from: "default"});
});

test("a venue choice with nothing behind it falls through; No image stops the fallback", () => {
  const fallThrough = img.resolveCardImage({club: {logoUrl: club.logoUrl}, venueSetting: {source: "main"}});
  assert.deepEqual(fallThrough, {url: club.logoUrl, from: "auto-logo"});
  assert.deepEqual(img.resolveCardImage({club, venueSetting: {source: "none"}}), {url: "", from: "venue"});
  assert.deepEqual(img.resolveCardImage({club, defaultSetting: {source: "none"}}), {url: "", from: "default"});
});

test("SMARTbackground resolves through the catalog lookup", () => {
  const out = img.resolveCardImage({club, defaultSetting: {source: "smartBackground", backgroundId: "bg-nyc"},
    backgroundUrlFor: id => `./smartvisuals/backgrounds/${id}.svg`});
  assert.deepEqual(out, {url: "./smartvisuals/backgrounds/bg-nyc.svg", from: "default"});
});

test("input validation: https only, known sources only", () => {
  assert.throws(() => img.validateCardImageInput({source: "url", imageUrl: "http://x.example/a.jpg"}), /https/);
  assert.throws(() => img.validateCardImageInput({source: "url", imageUrl: "javascript:alert(1)"}), /https/);
  assert.throws(() => img.validateCardImageInput({source: "weird"}), /Pick an image source/);
  assert.throws(() => img.validateCardImageInput({source: "smartBackground"}), /SMARTbackground/);
  assert.deepEqual(img.validateCardImageInput({source: "url", imageUrl: "https://x.example/a.jpg"}), {source: "url", imageUrl: "https://x.example/a.jpg"});
  assert.deepEqual(img.normalizeCardImage({source: "url", imageUrl: "https://x.example/a\".jpg"}), {source: "auto"});
});

function fakeDb(docs) {
  return {
    collection: name => ({
      doc: id => ({
        get: async () => {
          const data = docs[`${name}/${id}`];
          return {exists: !!data, data: () => data};
        }
      })
    })
  };
}

test("enrichReservationRoomView puts the chosen image on the card", async () => {
  const room = require("./botdee-reservation-room");
  const db = fakeDb({
    "clubLocations/temp-democlub-1": {...club, reservationCardImage: {source: "logo"}},
    "platformSettings/reservationCardImage": {source: "url", imageUrl: "https://cdn.example/default.jpg"}
  });
  const view = await room.enrichReservationRoomView({kind: "botDeeReservationRoom", clubLocationId: "temp-democlub-1"}, {db});
  assert.equal(view.heroUrl, club.logoUrl);
  assert.equal(view.cardImageFrom, "venue");

  const noneDb = fakeDb({"clubLocations/temp-democlub-1": {...club, reservationCardImage: {source: "none"}}});
  const none = await room.enrichReservationRoomView({kind: "botDeeReservationRoom", clubLocationId: "temp-democlub-1", clubImageUrl: "https://cdn.example/old.jpg"}, {db: noneDb});
  assert.equal(none.heroUrl, "");

  const autoDb = fakeDb({"clubLocations/temp-democlub-1": club});
  const auto = await room.enrichReservationRoomView({kind: "botDeeReservationRoom", clubLocationId: "temp-democlub-1"}, {db: autoDb});
  assert.equal(auto.heroUrl, "https://cdn.example/main.jpg");
});

test("card and full panel paint the image; an admin No image shows none", () => {
  const {createContext, runInContext} = require("vm");
  const ctx = createContext({window: {}, document: null, console, URL, URLSearchParams,
    location: {href: "https://jadzadco.github.io/shoutout-demo/botdee.html", origin: "https://jadzadco.github.io", pathname: "/shoutout-demo/botdee.html"}});
  ctx.window = ctx;
  ctx.global = ctx;
  ctx.FLOQRI18n = {t: (key, fallback) => fallback || key};
  runInContext(read("botdee-smartview.js"), ctx);
  const sv = ctx.FLOQRBotDeeSmartView;
  const html = sv.renderCard({kind: "botDeeReservationRoom", title: "Aurelia", miniLine: "Aurelia", heroUrl: "https://cdn.example/main.jpg"});
  assert.match(html, /--botdee-rsv-bg:url\('https:\/\/cdn\.example\/main\.jpg'\)/);
  const none = sv.renderCard({kind: "botDeeReservationRoom", title: "Aurelia", miniLine: "Aurelia", heroUrl: "", cardImageFrom: "venue", clubImageUrl: "https://cdn.example/old.jpg"});
  assert.doesNotMatch(none, /--botdee-rsv-bg/);
  assert.match(read("botdee-smartview.js"), /data-rsv-panel\$\{reservationHeroStyle\(view\)\}/);
});

test("admin portals and deploy lists carry the new callables", () => {
  const vip = read("functions/vip-functions.js");
  assert.match(vip, /exports\.getReservationCardImage = onCall/);
  assert.match(vip, /exports\.saveReservationCardImage = onCall/);
  assert.match(vip, /featureAccess\.assertAdmin\(request, "reservationCardImage\.default"\)/);
  assert.match(vip, /await requireClubManager\(request\.auth, clubLocationId\);\s*await db\.collection\("clubLocations"\)\.doc\(clubLocationId\)\.set\(\{\s*reservationCardImage/);
  const adminHtml = read("admin.html");
  assert.match(adminHtml, /id="vipCardImageCard"/);
  assert.match(adminHtml, /id="vipCardImageSource"/);
  const adminApp = read("admin-app.js");
  assert.match(adminApp, /vipCallable\("saveReservationCardImage"\)/);
  assert.match(adminApp, /vipCallable\("getReservationCardImage"\)/);
  const studio = read("smartview-studio-v2.js");
  assert.match(studio, /call\("saveReservationCardImage"/);
  assert.match(studio, /id="svsCardSource"/);
  const ci = read(".github/workflows/functions-ci.yml");
  assert.equal((ci.match(/^\s+getReservationCardImage \\\r?$/gm) || []).length, 2);
  assert.equal((ci.match(/^\s+saveReservationCardImage \\\r?$/gm) || []).length, 2);
});
