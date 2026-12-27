"use strict";
/* Club ads (s3.6.004, ADR 0040): drafted from the club record, free during launch, run in Translate, ShoutOut and VIP reserV.
   The server checks are in club-ad-server.test.js. */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const core = require("./ad-core");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// The slots: Translate (gate and lobby), ShoutOut, and "clubs" (the slot VIP reserV's ad uses).
assert.deepStrictEqual([...core.CLUB_AD_SLOTS], ["translate", "translate-lobby", "shoutout", "clubs"]);
assert.ok(core.PAYMENT_MODES.includes("free"));
assert.ok(!core.CLUB_AD_SLOTS.includes("botdee"), "club ads are not built for BOT DEE");

// The draft is made from the club record and is stable.
const win = {FLOQRI18n: {t: key => key}};
vm.runInNewContext(read("floqr-club-ad.js"), {window: win, document: {}});
const record = {brandName: "Heist", city: "Washington", activityDates: ["Friday Afro Beats", "Saturday International"], genres: ["EDM"]};
const d = win.FLOQRClubAd.draft(record);
assert.strictEqual(d.title, "Heist");
assert.strictEqual(d.body, "Friday Afro Beats · Saturday International — Washington");
assert.deepStrictEqual(win.FLOQRClubAd.draft(record), d);
assert.strictEqual(win.FLOQRClubAd.draft({locationName: "Zebbies Garden DC", genres: ["Hip Hop", "EDM"]}).body, "Hip Hop · EDM");
assert.ok(win.FLOQRClubAd.draft({brandName: "x".repeat(200)}).title.length <= 60);
assert.strictEqual(win.FLOQRClubAd.WIDTH / win.FLOQRClubAd.HEIGHT, 16 / 9, "Translate shows a 16:9 picture");

// The note, the plans and the subscription line follow what the server says about this club.
const {money, serviceNote, subscriptionHtml} = win.FLOQRClubAd;
assert.strictEqual(money(2500), "$25");
assert.strictEqual(money(1999), "$19.99");
assert.ok(/^Free now/.test(serviceNote({free: true})));
assert.ok(/^Included in your subscription/.test(serviceNote({free: false, subscribed: true})));
assert.ok(/data-club-ad-sub="cancel"/.test(subscriptionHtml({subscribed: true, canManage: true, periodEndMs: 1})));
assert.ok(/data-club-ad-sub="keep"/.test(subscriptionHtml({subscribed: true, canManage: true, cancelAtPeriodEnd: true, periodEndMs: 1})));
assert.strictEqual(subscriptionHtml({free: true}), "");
// Before the terms are accepted, a club admin goes to the terms page and a poster is told who can accept.
const box = {innerHTML: "", querySelector: () => ({addEventListener() {}}), querySelectorAll: () => []};
win.FLOQRClubAd.mount(box, {clubId: "c 1", club: {}, service: {canPost: false, canManage: true}});
assert.ok(/href="\.\/ad-service\.html\?club=c%201"/.test(box.innerHTML) && !/data-club-ad-send/.test(box.innerHTML));
win.FLOQRClubAd.mount(box, {clubId: "c1", club: {}, service: {canPost: false}});
assert.ok(!/ad-service\.html|data-club-ad-send/.test(box.innerHTML));
["clubAdMonthlyCents", "clubAdYearlyCents"].forEach(key => assert.ok(new RegExp(`data-s="${key}" data-s-dollars`).test(read("master-ad-management.js")), "prices are typed in dollars"));

// Club Admin has one Make an ad command; Master Admin has the prices.
const html = read("admin.html");
assert.strictEqual((html.match(/id="spotClubAdHost"/g) || []).length, 1);
assert.ok(/floqr-club-ad\.js/.test(html));
assert.ok(/mountClubAd/.test(read("admin-spot-ads.js")));
assert.strictEqual((read("floqr-club-ad.js").match(/data-club-ad-make/g) || []).length, 3, "one button in each state, one handler");
assert.ok(!/clubAdsPaid/.test(read("master-ad-management.js")), "the prices replace the paid switch");

// All 11 languages have every club ad string.
const i18n = read("floqr-i18n.js");
Object.keys(require("../scripts/i18n-data/club-ad")).forEach(key => {
  assert.strictEqual((i18n.match(new RegExp(`"${key.replace(/\./g, "\\.")}":`, "g")) || []).length, 11, key);
});

console.log("club-ad tests passed");
