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
  const names = ["doohSimCatalog", "doohSimScreens", "doohSimScreenSave", "doohSimRetireScreen", "doohSimRequestAd", "doohSimProofOfPlay", "doohSimPlayLog"];
  for (const name of names) {
    assert.match(fns, new RegExp(`exports\\.${name} = onCall`), name);
    assert.match(read("index.js"), new RegExp(`${name}: require\\("\\./dooh-sim-functions"\\)`), name);
    assert.match(read("../.github/workflows/functions-ci.yml"), new RegExp(name), name);
    const body = fns.split(`exports.${name} = `)[1].split("exports.")[0];
    assert.match(body, /requireAdmin\(request\)/, `${name} admin only`);
  }
  for (const name of ["doohSimScreenSave", "doohSimRetireScreen", "doohSimRequestAd", "doohSimProofOfPlay"]) {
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
