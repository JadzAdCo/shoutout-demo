/* s3.5.001 (ADR 0018): one ordered ad-source chain. FloqMedia Ads first; Google, Meta (app only),
 * the DOOH test feed and house ads fill what is left. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const S = require("../floqr-ad-sources.js");

const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const floq = {title: "Club night", image: "https://x/a.jpg", campaignId: "c1", packaged: false};
const house = {title: "Advertise here", image: "https://x/h.jpg", packaged: true};
const adapter = ad => ({chooseSplashAd: () => ad});

test("order is FloqMedia, Google, Meta, DOOH test, house", () => {
  assert.deepEqual(S.ORDER, ["floqmedia", "google", "meta", "dooh-test", "house"]);
  assert.ok(Object.isFrozen(S.SOURCES));
});

test("a FloqMedia campaign wins the slot even when Google and the test feed have ads", () => {
  const r = S.choose("default", floq, {google: adapter({gamTest: true}), dooh: adapter({doohFeed: true})});
  assert.deepEqual(r, {source: "floqmedia", ad: floq});
});

test("packaged, Google, DOOH and Meta ads are not FloqMedia campaigns", () => {
  assert.equal(S.isFloqMediaAd(house), false);
  assert.equal(S.isFloqMediaAd({...floq, gamTest: true}), false);
  assert.equal(S.isFloqMediaAd({...floq, doohFeed: true}), false);
  assert.equal(S.isFloqMediaAd({...floq, metaAd: true}), false);
  assert.equal(S.isFloqMediaAd(null), false);
});

test("Google fills what FloqMedia leaves, ahead of the test feed and house ads", () => {
  const g = {gamTest: true};
  assert.deepEqual(S.choose("default", house, {google: adapter(g), dooh: adapter({doohFeed: true})}), {source: "google", ad: g});
});

test("Meta is skipped on the web and used only inside the FLOQR app", () => {
  const m = {metaAd: true};
  assert.equal(S.choose("default", house, {meta: adapter(m)}).source, "house");
  assert.deepEqual(S.choose("default", house, {meta: adapter(m)}, {nativeApp: true}), {source: "meta", ad: m});
});

test("the DOOH test feed only counts when it replaces the pick; house ads come last; nothing gives none", () => {
  assert.equal(S.choose("default", house, {dooh: {chooseSplashAd: p => p}}).source, "house");
  assert.equal(S.choose("default", house, {dooh: adapter({doohFeed: true})}).source, "dooh-test");
  assert.equal(S.choose("default", house, {google: adapter(null)}).source, "house");
  assert.deepEqual(S.choose("default", null), {source: "none", ad: null});
});

test("status lists every source in order with a reason for anything off", () => {
  const rows = S.status({floqmediaActive: 2, gam: {enabled: false}, dooh: {enabled: true}, packagedAdsEnabled: false});
  assert.deepEqual(rows.map(r => r.id), S.ORDER);
  assert.equal(rows[0].on, true);
  assert.match(rows[0].state, /2 active campaigns/);
  assert.equal(rows[1].state, "Off");
  assert.equal(rows[2].on, false);
  assert.match(rows[2].next, /iOS and Android/);
  assert.equal(rows[3].on, true);
  assert.equal(rows[4].on, false);
  assert.match(S.status({floqmediaActive: 1})[0].state, /1 active campaign$/);
  rows.forEach(r => assert.ok(r.next.length > 10, r.id));
});

test("the splash slot and Translate's ad spots go through the chain", () => {
  const app = read("../patron-app.js");
  assert.match(app, /window\.FLOQRAdSources\s*\?\s*window\.FLOQRAdSources\.choose\(/);
  const index = read("../index.html");
  const at = f => index.indexOf(`./${f}?v=`);
  assert.ok(at("floqr-ad-sources.js") > at("ad-campaigns.js") && at("floqr-ad-sources.js") < at("patron-app.js"));
  const html = read("../translate.html");
  const tat = f => html.indexOf(`./${f}?v=`);
  for (const f of ["floqr-privacy-prefs.js", "dc-spot-ad-campaigns.js", "floqr-ad-pricing.js", "ad-campaigns.js", "floqr-ad-tracking.js", "floqr-gam-test.js", "floqr-ad-sources.js"]) {
    assert.ok(tat(f) > 0 && tat(f) < tat("translate-app.js"), `${f} loads before translate-app.js`);
  }
  assert.match(html, /id="trSlotMedia"/);
  const tr = read("../translate-app.js");
  const gate = tr.split("function playSessionAd(")[1].split("\n  }\n")[0];
  assert.ok(gate.indexOf("floqMediaAd(\"translate\")") < gate.indexOf("googleAdFor(\"translate\")"), "FloqMedia before Google in the gates");
  assert.match(tr, /floqMediaAd\("translate-lobby"\)/);
  // #320 Bugbot: a gate opened before campaigns finished loading must still give FloqMedia the slot.
  assert.match(gate, /floqMediaReady\(3000\)\.then\(\(\) => \{\s*if \(stale\(\)\) return null;\s*const fm = floqMediaAd\("translate"\);\s*if \(!fm\) return googleAdFor\("translate"\);/);
  assert.match(tr, /Promise\.race\(\[floq\.ready\.catch\(\(\) => \{\}\), new Promise\(done => setTimeout\(done, ms\)\)\]\)/);
  assert.match(tr, /loadFloqMediaAds\(u\)\.then\(\(\) => \{ if \(room\.id\) paintSlotAd\(\); \}\)/, "the lobby card repaints once campaigns load");
  assert.match(tr, /sources\.isFloqMediaAd\(picked\)/, "packaged demos never show in Translate");
  assert.match(tr, /rel = "noopener noreferrer sponsored"/);
  assert.match(tr, /FLOQRAdTracking\?\.impression\?\.\(ad, slot\)/);
  assert.match(tr, /\^https:/, "only https creatives and links");
});

test("ad event dedupe and throttle rows carry a TTL Timestamp", () => {
  const fns = read("ad-functions.js");
  const rec = fns.split("exports.recordAdEvent")[1].split("\nexports.")[0];
  assert.match(rec, /expireAt: admin\.firestore\.Timestamp\.fromMillis\(throttleUntil\)/);
  assert.match(rec, /expireAt: admin\.firestore\.Timestamp\.fromMillis\(dedupeUntil\)/);
});

test("Master Admin → Ad Management → Settings shows the ad-source order", () => {
  const ma = read("../master-ad-management.js");
  assert.match(ma, /sources\.status\(\{floqmediaActive: active, gam, dooh, packagedAdsEnabled: settings\.packagedAdsEnabled\}\)/);
  assert.match(ma, /<h4>Ad sources<\/h4>/);
  const html = read("../master-admin.html");
  assert.ok(html.indexOf("./floqr-ad-sources.js?v=") > 0 && html.indexOf("./floqr-ad-sources.js?v=") < html.indexOf("./master-ad-management.js?v="));
});
