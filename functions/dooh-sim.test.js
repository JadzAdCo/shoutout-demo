/* Simulated DOOH exchange: strict screen setup, OpenRTB 2.6 bid requests, auction, proof of play, wiring. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const core = require("./dooh-sim-core");

const NOW = Date.parse("2026-12-12T22:00:00.000Z");
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

const IDENTITY = { name: "Main bar wall", venueName: "Club Echo", city: "Washington DC", surfaceKind: "shoutout_display" };
const VENUE = { venueTypeId: 809, keywords: ["nightlife", "music"] };
const DISPLAY = { width: 1920, height: 1080, mimes: ["image/png", "video/mp4"], maxDurationSec: 15, allowAudio: false };
const AUDIENCE = { multiplier: 12.5, sourcetype: 2, basis: "Door count average of 250 guests a night, about 5 percent looking per play.", floorCpmCents: 500 };

function readyScreen(overrides = {}) {
  let s = core.newScreen({ ownerUid: "admin_uid", nowMs: NOW }).screen;
  for (const [step, input] of [["identity", IDENTITY], ["venue", VENUE], ["display", DISPLAY], ["audience", AUDIENCE]]) {
    const r = core.saveScreenStep(s, step, { ...input, ...(overrides[step] || {}) }, NOW);
    assert.ok(r.ok, `${step}: ${JSON.stringify(r)}`);
    s = r.screen;
  }
  return s;
}

function request(screen, extra = {}) {
  return core.buildBidRequest("screen_abc123", screen, { requestId: "req_abc123", nowMs: NOW, displayAtMs: NOW + 30000, ...extra });
}

test("screen setup: steps cannot be skipped and every required field is enforced", () => {
  const s = core.newScreen({ ownerUid: "admin_uid", nowMs: NOW }).screen;
  assert.equal(core.saveScreenStep(s, "display", DISPLAY, NOW).reason, "step_out_of_order:identity");
  const empty = core.saveScreenStep(s, "identity", {}, NOW);
  assert.equal(empty.reason, "invalid_input");
  assert.deepEqual(empty.errors.map((e) => e.field).sort(), ["city", "name", "surfaceKind", "venueName"]);
  const one = core.saveScreenStep(s, "identity", IDENTITY, NOW).screen;
  assert.equal(one.workflowStep, "venue");
  assert.equal(core.saveScreenStep(one, "audience", AUDIENCE, NOW).reason, "step_out_of_order:venue");
  const venue = core.saveScreenStep(one, "venue", { venueTypeId: 123, keywords: [] }, NOW);
  assert.deepEqual(venue.errors.map((e) => e.field).sort(), ["keywords", "venueTypeId"]);
});

test("display and audience: size, formats, sound choice, vendor when measured, and how the number was made", () => {
  const s = readyScreen();
  assert.equal(s.status, "ready");
  const display = core.saveScreenStep(s, "display", { width: 50, height: 1080, mimes: ["image/gif"], maxDurationSec: 90 }, NOW);
  assert.deepEqual(display.errors.map((e) => e.field).sort(), ["allowAudio", "maxDurationSec", "mimes", "width"]);
  const vendor = core.saveScreenStep(s, "audience", { ...AUDIENCE, sourcetype: 1 }, NOW);
  assert.ok(vendor.errors.some((e) => e.field === "vendor" && e.code === "required"));
  const basis = core.saveScreenStep(s, "audience", { ...AUDIENCE, basis: "guess" }, NOW);
  assert.ok(basis.errors.some((e) => e.field === "basis"));
  assert.ok(core.saveScreenStep(s, "audience", { ...AUDIENCE, sourcetype: 1, vendor: "measure.example.com" }, NOW).ok);
  // Blank numbers are refused as required, never read as 0 (code review).
  for (const blank of ["", null, undefined, false]) {
    const r = core.saveScreenStep(s, "audience", { ...AUDIENCE, floorCpmCents: blank, multiplier: blank }, NOW);
    assert.ok(r.errors.some((e) => e.field === "floorCpmCents" && e.code === "required"), `floor ${blank}`);
    assert.ok(r.errors.some((e) => e.field === "multiplier" && e.code === "required"), `multiplier ${blank}`);
  }
  assert.ok(core.saveScreenStep(s, "audience", { ...AUDIENCE, floorCpmCents: 0 }, NOW).ok, "an explicit 0 floor is allowed");
});

test("bid request follows OpenRTB 2.6 DOOH: dooh object, no site or app, qty multiplier, imp.dt, test flag", () => {
  const built = request(readyScreen());
  assert.ok(built.ok);
  const req = built.request;
  assert.equal(req.test, 1);
  assert.equal(req.site, undefined);
  assert.equal(req.app, undefined);
  assert.deepEqual(req.dooh.venuetype, ["809"]);
  assert.equal(req.dooh.venuetypetax, 5);
  assert.equal(req.dooh.publisher.domain, "floqr.app");
  assert.equal(req.imp[0].dt, NOW + 30000);
  assert.deepEqual(req.imp[0].qty, { multiplier: 12.5, sourcetype: 2 });
  assert.equal(req.imp[0].bidfloor, 5);
  assert.deepEqual(req.imp[0].banner, { w: 1920, h: 1080, mimes: ["image/png"] });
  assert.equal(req.imp[0].video.maxduration, 15);
  assert.ok(core.validateBidRequest(req).ok);
  // No patron data: nothing about a user or device.
  assert.equal(req.user, undefined);
  assert.equal(req.device, undefined);
});

test("bid request is refused for an unfinished screen or a display time outside 5 s to 10 min", () => {
  const draft = core.saveScreenStep(core.newScreen({ ownerUid: "a", nowMs: NOW }).screen, "identity", IDENTITY, NOW).screen;
  assert.equal(request(draft).reason, "screen_not_ready");
  assert.equal(request(readyScreen(), { displayAtMs: NOW + 1000 }).reason, "display_time_out_of_window");
  assert.equal(request(readyScreen(), { displayAtMs: NOW + 11 * 60 * 1000 }).reason, "display_time_out_of_window");
});

test("validator catches requests a real exchange would refuse", () => {
  const req = request(readyScreen()).request;
  assert.ok(core.validateBidRequest({ ...req, site: { id: "x" } }).problems.includes("dooh_must_not_have_site_or_app"));
  const noVendor = { ...req, imp: [{ ...req.imp[0], qty: { multiplier: 3, sourcetype: 1 } }] };
  assert.ok(core.validateBidRequest(noVendor).problems.includes("qty_vendor_required_for_vendor_source"));
  const noFormat = { ...req, imp: [{ id: "1", dt: NOW, qty: { multiplier: 1 } }] };
  assert.ok(core.validateBidRequest(noFormat).problems.includes("imp_needs_banner_or_video"));
  assert.equal(core.simulateExchange({ ...req, site: {} }).response.nbr, 2);
});

test("exchange: the highest eligible CPM wins; size, venue, keywords and floor all count", () => {
  const nightclub = core.simulateExchange(request(readyScreen()).request, { bidId: "bid_1" });
  assert.equal(nightclub.won, true);
  assert.equal(nightclub.campaign.id, "house-shoutout-1080p");
  assert.equal(nightclub.bid.price, 8);
  assert.equal(nightclub.response.seatbid[0].seat, "floqr-dooh-sim");
  const square = readyScreen({ display: { width: 1080, height: 1080 }, venue: { venueTypeId: 804, keywords: ["drinks", "nightlife"] } });
  assert.equal(core.simulateExchange(request(square).request).campaign.id, "house-bartr-square", "the $12 square beats the $5 square");
  const highFloor = readyScreen({ audience: { floorCpmCents: 5000 } });
  const none = core.simulateExchange(request(highFloor).request);
  assert.equal(none.won, false);
  assert.equal(none.reasons["house-shoutout-1080p"], "floor");
  const oddSize = core.simulateExchange(request(readyScreen({ display: { width: 800, height: 600 } })).request);
  assert.equal(oddSize.won, false);
  assert.equal(oddSize.reasons["house-shoutout-1080p"], "size");
  const videoOnly = core.simulateExchange(request(readyScreen({ display: { mimes: ["video/mp4"] } })).request);
  assert.equal(videoOnly.reasons["house-shoutout-1080p"], "mime");
});

test("cost per play: CPM is per thousand impressions and one play is multiplier impressions", () => {
  assert.equal(core.playCostMicros(8, 12.5), 100000); // $0.10
  assert.equal(core.playCostMicros(10, 14.5), 145000); // $0.145
});

test("proof of play: once, from the display time until 15 minutes after; unconfirmed plays are missed", () => {
  const play = { status: "won", displayAtMs: NOW + 30000, priceCpm: 8, multiplier: 12.5 };
  assert.equal(core.proofOfPlay(play, NOW).reason, "before_display_time");
  const ok = core.proofOfPlay(play, NOW + 31000);
  assert.ok(ok.ok);
  assert.deepEqual(ok.patch, { status: "played", playedAtMs: NOW + 31000, impressions: 12.5, costMicros: 100000 });
  assert.equal(core.proofOfPlay({ ...play, ...ok.patch }, NOW + 40000).reason, "already_played");
  assert.equal(core.proofOfPlay(play, NOW + 30000 + 16 * 60 * 1000).reason, "proof_of_play_window_closed");
  assert.equal(core.proofOfPlay({ status: "no_bid" }, NOW).reason, "no_ad_to_play");
  assert.equal(core.expireUnplayed(play, NOW + 30000 + 16 * 60 * 1000), true);
  assert.equal(core.expireUnplayed(play, NOW + 60000), false);
});

test("house test campaigns use only FLOQR's own brands and files that exist", () => {
  for (const c of core.TEST_CAMPAIGNS) {
    assert.match(c.advertiser, /\(house\)$/);
    assert.ok(["floqr.app", "floqmedia.com"].includes(c.adomain), c.id);
    assert.ok(fs.existsSync(path.join(__dirname, "..", c.creative.mediaPath)), c.creative.mediaPath);
    assert.ok(c.venueTypeIds.every((id) => core.VENUE_TYPE_IDS.includes(id)), c.id);
  }
});

test("retention: plays 90 days, screens 1 year", () => {
  assert.equal(core.retentionExpiresAtMs("play", NOW) - NOW, 90 * 86400000);
  assert.equal(core.retentionExpiresAtMs("screen", NOW) - NOW, 365 * 86400000);
});

test("wiring: Master Admin only, SOS2FA on writes, Functions-only rules, TTL, deploy tag, panel and i18n", () => {
  const fns = read("dooh-sim-functions.js");
  const names = ["doohSimCatalog", "doohSimScreens", "doohSimScreenSave", "doohSimRetireScreen", "doohSimRequestAd", "doohSimProofOfPlay", "doohSimPlayLog", "doohSimSetFeed"];
  for (const name of names) {
    assert.match(fns, new RegExp(`exports\\.${name} = onCall`), name);
    assert.match(read("index.js"), new RegExp(`${name}: require\\("\\./dooh-sim-functions"\\)`), name);
    assert.match(read("../.github/workflows/functions-ci.yml"), new RegExp(name), name);
    const body = fns.split(`exports.${name} = `)[1].split("exports.")[0];
    assert.match(body, /requireAdmin\(request\)/, `${name} admin only`);
  }
  for (const name of ["doohSimScreenSave", "doohSimRetireScreen", "doohSimRequestAd", "doohSimProofOfPlay", "doohSimSetFeed"]) {
    assert.match(fns.split(`exports.${name} = `)[1].split("exports.")[0], /assertSos2faSession\(request\)/, `${name} needs SOS2FA`);
  }
  assert.match(fns, /expireAt/);
  const retire = fns.split("exports.doohSimRetireScreen = ")[1].split("exports.")[0];
  assert.match(retire, /not-found/, "retiring a missing screen never creates a document");
  assert.match(retire, /expireAt/, "retiring restarts the retention clock");
  assert.match(fns, /audit\("doohSim\.adRequested"/);
  assert.match(fns, /audit\("doohSim\.playConfirmed"/);
  assert.doesNotMatch(fns, /email/i, "no email addresses are stored");
  const rules = read("../firestore.rules");
  assert.match(rules, /match \/doohSimScreens\/\{id\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/doohSimPlays\/\{id\} \{\s*allow read, write: if false;/);
  const groups = require("./retention-settings-core").TTL_GROUPS.map((g) => g.group);
  assert.ok(groups.includes("doohSimPlays") && groups.includes("doohSimScreens"));
  const html = read("../master-admin.html");
  assert.match(html, /<section id="doohSimFeed"/);
  assert.match(html, /data-panel="doohSimFeed"/);
  assert.match(read("../sos2fa.js"), /"doohSimFeed"/);
  assert.match(read("../master-admin-app.js"), /"doohSimFeed"/);
  const ui = read("../master-ad-management.js");
  for (const name of names) assert.match(ui, new RegExp(`"${name}"`), `UI calls ${name}`);
  assert.equal(read("../floqr-i18n.js").split('"master.doohSimFeed":').length - 1, 11);
});

/* ---------- app feed: venue search and ShoutOut splash ---------- */

test("app feed: each surface builds a valid OpenRTB 2.6 request and the right house ad wins", () => {
  const winners = { search: "house-bartr-square", shoutout: "house-shoutout-square-late" };
  for (const surface of core.FEED_SURFACE_KEYS) {
    const built = core.buildSurfaceRequest(surface, { requestId: `req_${surface}1`, nowMs: NOW });
    assert.ok(built.ok, surface);
    const r = built.request;
    assert.deepEqual(core.validateBidRequest(r), { ok: true, problems: [] }, surface);
    assert.equal(r.test, 1);
    assert.equal(r.imp[0].dt, NOW, "a splash shows at once");
    assert.deepEqual(r.imp[0].qty, { multiplier: 1, sourcetype: 2 }, "one person sees one splash");
    assert.equal(r.site, undefined);
    assert.equal(r.app, undefined);
    assert.equal(r.dooh.ext.surfacekind, "app_splash");
    assert.doesNotMatch(JSON.stringify(r), /uid|user|device|geo|email/i, "no patron data in the request");
    const res = core.simulateExchange(r, { bidId: "bid_1", mediaBase: "./" });
    assert.ok(res.won, surface);
    assert.equal(res.campaign.id, winners[surface], surface);
    assert.ok(core.FEED_SURFACES[surface].formats.some((f) => f.w === res.bid.w && f.h === res.bid.h), "creative fits a format");
    assert.match(res.bid.ext.mediaUrl, /^\.\/images\/[\w./-]+\.(png|jpe?g|webp)$/);
  }
  assert.equal(core.buildSurfaceRequest("billboard", { requestId: "req_x1", nowMs: NOW }).ok, false);
  assert.equal(core.surfaceForSlot("clubs"), "search");
  assert.equal(core.surfaceForSlot("beach-clubs"), "search");
  assert.equal(core.surfaceForSlot("shoutout"), "shoutout");
  assert.equal(core.surfaceForSlot("rydr"), "");
  assert.equal(core.feedAuction("search", { nowMs: NOW }).campaign.id, winners.search, "the server's auction gives the same winner");
  assert.equal(core.feedAuction("shoutout", { nowMs: NOW }).campaign.id, winners.shoutout);
});

test("app plays: capped per minute across all users, and the count restarts each minute", () => {
  let rate = null;
  for (let i = 0; i < core.FEED_PLAYS_PER_MINUTE; i += 1) {
    const next = core.feedRateNext(rate, NOW);
    assert.ok(next.ok);
    rate = next.value;
  }
  assert.deepEqual(core.feedRateNext(rate, NOW), { ok: false, reason: "rate_limited" });
  assert.deepEqual(core.feedRateNext(rate, NOW + 60000).value.count, 1);
  assert.deepEqual(Object.keys(rate).sort(), ["count", "minute"], "the counter holds no uid");
});

test("audience: a multiplier that would round to 0 is refused", () => {
  const r = core.saveScreenStep(readyScreen(), "audience", { ...AUDIENCE, multiplier: 0.004 }, NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.field), ["multiplier"]);
});

test("app feed settings: off by default; turning on needs a surface and a reason", () => {
  assert.deepEqual(core.normalizeFeedSettings({}), { enabled: false, surfaces: [] });
  assert.deepEqual(core.normalizeFeedSettings({ enabled: true, surfaces: [] }), { enabled: false, surfaces: [] });
  assert.deepEqual(core.normalizeFeedSettings({ enabled: true, surfaces: ["search", "bogus"] }), { enabled: true, surfaces: ["search"] });
  const fields = (r) => r.errors.map((e) => `${e.field}:${e.code}`).sort();
  assert.deepEqual(fields(core.validateFeedSettings({})), ["enabled:required", "reason:required"]);
  assert.deepEqual(fields(core.validateFeedSettings({ enabled: true, surfaces: [], reason: "testing the feed" })), ["surfaces:required"]);
  assert.deepEqual(fields(core.validateFeedSettings({ enabled: true, surfaces: ["search"], reason: "short" })), ["reason:too_short"]);
  assert.deepEqual(fields(core.validateFeedSettings({ enabled: true, surfaces: ["nope"], reason: "testing the feed" })), ["surfaces:invalid_option"]);
  const ok = core.validateFeedSettings({ enabled: true, surfaces: ["search", "shoutout"], reason: "Testing venue search and ShoutOut" });
  assert.ok(ok.ok);
  assert.deepEqual(ok.value.surfaces, ["search", "shoutout"]);
  assert.ok(core.validateFeedSettings({ enabled: false, surfaces: [], reason: "Done testing" }).ok, "turning off needs no surface");
});

test("app feed wiring: patron callables need sign-in only, store no uid, and store a play only once shown", () => {
  const fns = read("dooh-sim-functions.js");
  for (const name of ["doohFeedSplashAd", "doohFeedSplashPlayed"]) {
    assert.match(read("index.js"), new RegExp(`${name}: require\\("\\./dooh-sim-functions"\\)`), name);
    assert.match(read("../.github/workflows/functions-ci.yml"), new RegExp(name), name);
    const body = fns.split(`exports.${name} = `)[1].split("exports.")[0];
    assert.match(body, /request\.auth\?\.uid/, `${name} needs sign-in`);
    assert.doesNotMatch(body, /uid:|Uid:|request\.auth\.uid/, `${name} stores no uid`);
  }
  const ad = fns.split("exports.doohFeedSplashAd = ")[1].split("exports.")[0];
  assert.match(ad, /if \(!feed\.enabled \|\| !feed\.surfaces\.includes\(surface\)\) return \{ enabled: false \}/);
  assert.doesNotMatch(ad, /\.set\(|\.add\(|runTransaction/, "fetching an ad stores nothing");
  const played = fns.split("exports.doohFeedSplashPlayed = ")[1].split("exports.")[0];
  assert.match(played, /runTransaction/);
  assert.match(played, /feedRateNext/, "app plays are rate limited");
  assert.match(played, /not_the_current_ad/, "only the surface's current house ad can be reported");
  assert.match(played, /C\.feedPlays/, "app plays live in their own collection");
  assert.match(played, /expireAt/);
  assert.match(fns.split("exports.doohSimPlayLog = ")[1], /appPlays/);
  const save = fns.split("exports.doohSimScreenSave = ")[1].split("exports.")[0];
  assert.match(save, /runTransaction/, "screen saves are read and written in one transaction");
  assert.match(save, /retired/, "a retired screen cannot be brought back by a save");
  assert.match(read("../firestore.rules"), /match \/doohFeedPlays\/\{id\} \{\s*allow read, write: if false;/);
  assert.ok(require("./retention-settings-core").TTL_GROUPS.some((g) => g.group === "doohFeedPlays"));
  assert.match(fns, /audit\("doohSim\.feedSet"/);
  assert.match(read("../firestore.rules"), /match \/doohSimSettings\/\{id\} \{\s*allow read, write: if false;/);
  const html = read("../index.html");
  const at = (f) => html.indexOf(`./${f}?v=`);
  assert.ok(at("floqr-dooh-feed.js") > at("ad-campaigns.js") && at("floqr-dooh-feed.js") < at("patron-app.js"), "feed loads after ad campaigns, before the app");
  const app = read("../patron-app.js");
  const splash = app.split("function renderSplashAd(")[1].split("\n  function ")[0];
  assert.match(splash, /FLOQRDoohFeed/);
  assert.match(splash, /FLOQRAdSources\.choose\(slot, picked, \{google: gam, dooh: window\.FLOQRDoohFeed\}/, "s3.5.001: the feed is one source in the ad-source chain");
  assert.match(read("../floqr-ad-sources.js"), /adapters\.dooh\.chooseSplashAd\(picked, slot\)/);
  assert.match(splash, /confirmPlay\?\.\(ad\)/);
  assert.match(splash, /if \(!ad\.doohFeed\) window\.FLOQRAdTracking/, "feed ads are counted by proof of play, not as in-app impressions");
  assert.match(splash, /setAttribute\("data-i18n", badgeKey\)/, "the badge's i18n key follows the ad");
  assert.match(app, /if \(!user\) \{\s*closeUserDropdown\(\);\s*window\.FLOQRDoohFeed\?\.reset\?\.\(\);/, "sign-out drops fetched test ads");
  assert.match(read("../master-ad-management.js"), /"doohSimSetFeed"/);
});

/* The app module runs in a sandbox with stubbed Firebase callables. */
function loadFeedModule({ enabled = true, signedIn = true } = {}) {
  const vm = require("node:vm");
  const calls = [];
  let n = 0;
  const callables = {
    doohFeedSplashAd: async ({ surface }) => {
      if (!enabled) return { data: { enabled: false } };
      n += 1;
      return { data: { enabled: true, ad: { n, surface, campaignId: `c_${surface}`, advertiser: `House ${surface}`, creativeType: "image", image: "./images/test.png", w: 1080, h: 1080, fetchedAtMs: 0, maxAgeMs: 600000 } } };
    },
    doohFeedSplashPlayed: async () => ({ data: { ok: true } })
  };
  const auth = { currentUser: signedIn ? { uid: "u1" } : null };
  const firebase = {
    auth: () => auth,
    app: () => ({ functions: () => ({ httpsCallable: (name) => (data) => { calls.push({ name, data }); return callables[name](data); } }) })
  };
  const sandbox = { firebase, Date, Promise, Set, WeakSet, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "floqr-dooh-feed.js"), "utf8"), sandbox);
  return { feed: sandbox.FLOQRDoohFeed, calls, auth };
}

const PACKAGED = { title: "Packaged demo", image: "./images/demo.png", packaged: true, paid: false };
const PAID = { title: "Paid", image: "https://cdn.example/paid.png", packaged: false, paid: true };
const REAL_UNPAID = { title: "Venue campaign awaiting payment", image: "https://cdn.example/v.png", packaged: false, paid: false };

test("app module: a test ad replaces the packaged demo on venue search and ShoutOut; paid ads still win", async () => {
  const { feed, calls } = loadFeedModule();
  await feed.prefetchAll();
  assert.deepEqual(calls.map((c) => [c.name, c.data.surface]), [["doohFeedSplashAd", "search"], ["doohFeedSplashAd", "shoutout"]]);
  assert.ok(Object.keys(calls[0].data).length === 1, "the request carries only the surface");
  assert.equal(feed.chooseSplashAd(PAID, "clubs"), PAID, "paid ad wins");
  assert.equal(feed.chooseSplashAd(REAL_UNPAID, "clubs"), REAL_UNPAID, "a real campaign wins even before it is paid");
  const search = feed.chooseSplashAd(PACKAGED, "clubs");
  assert.equal(search.doohFeed, true);
  assert.equal(search.badge, "Test ad");
  assert.equal(search.sourceUrl, "", "no click-through on a test ad");
  assert.equal(search.campaignId, "c_search");
  const shout = feed.chooseSplashAd(null, "shoutout");
  assert.equal(shout.campaignId, "c_shoutout", "works even when no packaged ad exists");
  assert.equal(feed.chooseSplashAd(PACKAGED, "rydr"), PACKAGED, "other splashes are untouched");
  assert.equal(await feed.confirmPlay(search), true);
  assert.equal(JSON.stringify(calls.find((c) => c.name === "doohFeedSplashPlayed").data), JSON.stringify({ surface: "search", campaignId: "c_search" }), "the report carries only surface and campaign");
  assert.equal(await feed.confirmPlay(search), false, "proof of play is sent once");
  assert.equal(await feed.confirmPlay(PACKAGED), false);
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(calls.filter((c) => c.name === "doohFeedSplashAd").length >= 4, "each splash refills its surface");
  const next = feed.chooseSplashAd(PACKAGED, "events");
  assert.notEqual(next, search, "a fetched ad is shown once");
  assert.equal(next.doohFeed, true);
});

test("app module: off means no further calls; signed out means none; unsafe media is refused", async () => {
  const off = loadFeedModule({ enabled: false });
  await off.feed.prefetchAll();
  assert.equal(off.calls.length, 2, "one check per surface");
  assert.equal(off.feed.chooseSplashAd(PACKAGED, "shoutout"), PACKAGED);
  await off.feed.prefetchAll();
  assert.equal(off.calls.length, 2, "after the server says off, the app stops asking for this session");
  const out = loadFeedModule({ signedIn: false });
  await out.feed.prefetchAll();
  assert.equal(out.calls.length, 0);
  const gone = loadFeedModule();
  await gone.feed.prefetchAll();
  gone.auth.currentUser = null;
  gone.feed.reset();
  assert.equal(gone.feed.chooseSplashAd(PACKAGED, "clubs"), PACKAGED, "after sign-out no cached test ad is shown");
  const bad = loadFeedModule();
  bad.feed._state.ready.search = { playId: "p1", image: "javascript:alert(1)", fetchedAtMs: Date.now(), maxAgeMs: 600000 };
  bad.feed._state.ready.shoutout = { playId: "p2", image: "./images/x.png", fetchedAtMs: Date.now() - 600000, maxAgeMs: 600000 };
  assert.equal(bad.feed.chooseSplashAd(PACKAGED, "clubs"), PACKAGED, "media outside ./images is never shown");
  assert.equal(bad.feed.chooseSplashAd(PACKAGED, "shoutout"), PACKAGED, "a stale ad is dropped");
});
