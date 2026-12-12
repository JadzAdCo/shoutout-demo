/* Simulated DOOH exchange (test only): FLOQR screens ask for ads the way a programmatic
 * digital-out-of-home exchange expects (OpenRTB 2.6 with the DOOH object, the Qty multiplier
 * and imp.dt), a built-in exchange answers from house test campaigns, and every play is
 * confirmed by a proof of play inside a fixed window. Pure logic, no Firebase.
 * Swapping the simulated exchange for a real SSP (Vistar first) changes the endpoint, not the screen setup.
 * ADR: docs/adr/0005-dooh-simulated-feed.md · Guide: docs/DOOH-TEST-FEED.md
 */
"use strict";

/* ---------- constants ---------- */

const STEPS = Object.freeze(["identity", "venue", "display", "audience"]);
const STATUSES = Object.freeze(["draft", "ready", "retired"]);

/* OpenOOH Venue Taxonomy 1.1 ids (venuetypetax = 5 in AdCOM's List: DOOH Venue Taxonomies). */
const VENUE_TAXONOMY = 5;
const VENUE_TYPES = Object.freeze({
  809: "Night clubs",
  804: "Bars",
  805: "Casual dining",
  810: "High-end dining",
  806: "Quick service restaurants",
  803: "Sports entertainment",
  802: "Movie theaters",
  807: "Hotels",
  205: "Malls",
  302: "Urban panels",
  301: "Billboards",
  104: "Taxi and rideshare top"
});
const VENUE_TYPE_IDS = Object.freeze(Object.keys(VENUE_TYPES).map(Number));

/* FLOQR surfaces a screen can be. Same names as the Si-nema surface stencils, so a brand can run on both. */
const SURFACE_KINDS = Object.freeze([
  "shoutout_display", "window_ad", "led_poster", "digital_billboard", "arena_led_wall", "delivery_car_led", "led_truck", "coffee_trailer"
]);

const MIMES = Object.freeze(["image/png", "image/jpeg", "video/mp4"]);
/* AdCOM List: DOOH Multiplier Measurement Source Types. */
const SOURCE_TYPES = Object.freeze({ 1: "Measurement vendor", 2: "Publisher", 3: "Exchange" });

const PUBLISHER = Object.freeze({ id: "floqr", name: "FLOQR", domain: "floqr.app" });
const SEAT = "floqr-dooh-sim";

/* A screen asks for an ad 5 s to 10 min before it plays it; proof of play is accepted from the
 * display time until 15 minutes after it (the window Vistar uses for one-to-many screens). */
const MIN_LEAD_MS = 5 * 1000;
const MAX_LEAD_MS = 10 * 60 * 1000;
const POP_WINDOW_MS = 15 * 60 * 1000;
const POP_EARLY_TOLERANCE_MS = 5 * 1000;
const TMAX_MS = 500;

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_DAYS = Object.freeze({ play: 90, screen: 365 });

/* House test campaigns. Only FLOQR's own brands, so the feed never shows a third-party mark.
 * Each creative is a placeholder image the player scales into the declared size. */
const TEST_CAMPAIGNS = Object.freeze([
  {
    id: "house-shoutout-1080p",
    advertiser: "ShoutOut (house)",
    adomain: "floqr.app",
    cpmCents: 800,
    venueTypeIds: [809, 804, 803, 302],
    keywords: ["nightlife", "music", "party"],
    creative: { id: "cr-shoutout-1080p", mime: "image/png", w: 1920, h: 1080, durationSec: 10, mediaPath: "images/heist/heist-courthouse-night.png" }
  },
  {
    id: "house-bartr-square",
    advertiser: "BartR (house)",
    adomain: "floqr.app",
    cpmCents: 1200,
    venueTypeIds: [804, 805, 806, 810, 205, 807],
    keywords: ["food", "drinks", "dining", "shopping"],
    creative: { id: "cr-bartr-square", mime: "image/png", w: 1080, h: 1080, durationSec: 8, mediaPath: "images/bartr-logo.png" }
  },
  {
    id: "house-floqmedia-portrait",
    advertiser: "FloqMedia Si-nema (house)",
    adomain: "floqmedia.com",
    cpmCents: 600,
    venueTypeIds: [809, 804, 802, 205, 302, 807],
    keywords: ["movies", "nightlife", "events"],
    creative: { id: "cr-floqmedia-portrait", mime: "image/png", w: 1080, h: 1920, durationSec: 10, mediaPath: "images/events/shoko-barcelona-nye-2027.png" }
  },
  {
    id: "house-shoutout-square-late",
    advertiser: "ShoutOut late night (house)",
    adomain: "floqr.app",
    cpmCents: 500,
    venueTypeIds: [809, 804, 104, 301, 302],
    keywords: ["nightlife", "late"],
    creative: { id: "cr-shoutout-square", mime: "image/png", w: 1080, h: 1080, durationSec: 6, mediaPath: "images/ShoutOut-logo.png" }
  }
]);

const TAG = /^[a-z][a-z0-9_]{1,39}$/;
const ID = /^[A-Za-z0-9_-]{6,80}$/;

/* ---------- small helpers ---------- */

function text(value, max = 200) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function uniq(list) {
  return [...new Set(list)];
}

function collector() {
  const errors = [];
  return {
    errors,
    need(cond, field, code = "required") {
      if (!cond) errors.push({ field, code });
      return !!cond;
    }
  };
}

function textField(c, input, field, min, max) {
  const value = text(input?.[field], max);
  c.need(value.length >= min, field, value ? "too_short" : "required");
  return value;
}

function intIn(raw, min, max) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/* ---------- strict screen setup ---------- */

function validateIdentity(input = {}) {
  const c = collector();
  const name = textField(c, input, "name", 2, 80);
  const venueName = textField(c, input, "venueName", 2, 120);
  const city = textField(c, input, "city", 2, 60);
  const surfaceKind = text(input.surfaceKind, 40);
  c.need(SURFACE_KINDS.includes(surfaceKind), "surfaceKind", surfaceKind ? "invalid_option" : "required");
  return { ok: !c.errors.length, errors: c.errors, value: { name, venueName, city, surfaceKind } };
}

function validateVenue(input = {}) {
  const c = collector();
  const venueTypeId = intIn(input.venueTypeId, 1, 99999);
  c.need(venueTypeId !== null && VENUE_TYPE_IDS.includes(venueTypeId), "venueTypeId", input.venueTypeId ? "invalid_option" : "required");
  const keywords = Array.isArray(input.keywords) ? uniq(input.keywords.map((k) => text(k, 40).toLowerCase())) : [];
  if (keywords.some((k) => !TAG.test(k))) c.need(false, "keywords", "invalid");
  c.need(keywords.length >= 1, "keywords");
  c.need(keywords.length <= 10, "keywords", "too_many");
  return { ok: !c.errors.length, errors: c.errors, value: { venueTypeId, keywords: keywords.filter((k) => TAG.test(k)).slice(0, 10) } };
}

function validateDisplay(input = {}) {
  const c = collector();
  const width = intIn(input.width, 160, 7680);
  const height = intIn(input.height, 160, 7680);
  c.need(width !== null, "width", input.width ? "out_of_range" : "required");
  c.need(height !== null, "height", input.height ? "out_of_range" : "required");
  const mimes = Array.isArray(input.mimes) ? uniq(input.mimes.map((m) => text(m, 40))) : [];
  if (mimes.some((m) => !MIMES.includes(m))) c.need(false, "mimes", "invalid_option");
  c.need(mimes.length >= 1, "mimes");
  const maxDurationSec = intIn(input.maxDurationSec, 5, 60);
  c.need(maxDurationSec !== null, "maxDurationSec", input.maxDurationSec ? "out_of_range" : "required");
  c.need(typeof input.allowAudio === "boolean", "allowAudio");
  return {
    ok: !c.errors.length,
    errors: c.errors,
    value: { width, height, mimes: mimes.filter((m) => MIMES.includes(m)), maxDurationSec, allowAudio: input.allowAudio === true }
  };
}

function validateAudience(input = {}) {
  const c = collector();
  const multiplierBlank = input.multiplier === undefined || input.multiplier === null || input.multiplier === "" || typeof input.multiplier === "boolean";
  const multiplier = multiplierBlank ? NaN : Number(input.multiplier);
  c.need(Number.isFinite(multiplier) && multiplier >= 0.01 && multiplier <= 500, "multiplier", multiplierBlank ? "required" : "out_of_range");
  const sourcetype = intIn(input.sourcetype, 1, 3);
  c.need(sourcetype !== null, "sourcetype", input.sourcetype ? "invalid_option" : "required");
  // OpenRTB 2.6 Qty: vendor is required when a measurement vendor provided the multiplier.
  const vendor = text(input.vendor, 120).toLowerCase();
  if (sourcetype === 1) c.need(/^[a-z0-9.-]+\.[a-z]{2,}$/.test(vendor), "vendor", vendor ? "invalid" : "required");
  // An estimate must say how it was made, so nobody mistakes it for an audited number.
  const basis = textField(c, input, "basis", 20, 400);
  // A blank floor is refused, not read as 0 (Number("") is 0).
  const floorBlank = input.floorCpmCents === undefined || input.floorCpmCents === null || input.floorCpmCents === "" || typeof input.floorCpmCents === "boolean";
  const floorCpmCents = floorBlank ? null : intIn(input.floorCpmCents, 0, 10000);
  c.need(floorCpmCents !== null, "floorCpmCents", floorBlank ? "required" : "out_of_range");
  return {
    ok: !c.errors.length,
    errors: c.errors,
    value: { multiplier: Number.isFinite(multiplier) ? Math.round(multiplier * 100) / 100 : 0, sourcetype, vendor: sourcetype === 1 ? vendor : "", basis, floorCpmCents }
  };
}

const VALIDATORS = Object.freeze({ identity: validateIdentity, venue: validateVenue, display: validateDisplay, audience: validateAudience });

function newScreen({ ownerUid, nowMs = Date.now() }) {
  if (!ownerUid) return { ok: false, reason: "owner_required" };
  return {
    ok: true,
    screen: { status: "draft", data: {}, completedSteps: [], workflowStep: STEPS[0], createdByUid: ownerUid, createdAtMs: nowMs, updatedAtMs: nowMs }
  };
}

/** Save one step. Steps go in order; a missing field or a skipped step is refused. */
function saveScreenStep(screen, step, input, nowMs = Date.now()) {
  if (!screen || !STATUSES.includes(screen.status)) return { ok: false, reason: "invalid_screen" };
  if (screen.status === "retired") return { ok: false, reason: "screen_retired" };
  const index = STEPS.indexOf(step);
  if (index < 0) return { ok: false, reason: "invalid_step" };
  const completed = (screen.completedSteps || []).filter((s) => STEPS.includes(s));
  const missing = STEPS.slice(0, index).find((s) => !completed.includes(s));
  if (missing) return { ok: false, reason: `step_out_of_order:${missing}` };
  const check = VALIDATORS[step](input || {});
  if (!check.ok) return { ok: false, reason: "invalid_input", errors: check.errors };
  const data = { ...(screen.data || {}), [step]: check.value };
  const done = STEPS.filter((s) => s === step || completed.includes(s));
  const next = STEPS.find((s) => !done.includes(s)) || null;
  return {
    ok: true,
    screen: { ...screen, data, completedSteps: done, workflowStep: next || "ready", status: next ? "draft" : "ready", updatedAtMs: nowMs }
  };
}

/* ---------- OpenRTB 2.6 bid request ---------- */

/** The bid request a ready screen sends. `test: 1` marks it as not billable on any real exchange. */
function buildBidRequest(screenId, screen, { requestId, nowMs = Date.now(), displayAtMs } = {}) {
  if (!screen || screen.status !== "ready") return { ok: false, reason: "screen_not_ready" };
  if (!ID.test(String(screenId || ""))) return { ok: false, reason: "invalid_screen_id" };
  if (!ID.test(String(requestId || ""))) return { ok: false, reason: "invalid_request_id" };
  const lead = Number(displayAtMs) - nowMs;
  if (!Number.isFinite(lead) || lead < MIN_LEAD_MS || lead > MAX_LEAD_MS) return { ok: false, reason: "display_time_out_of_window" };
  const { identity, venue, display, audience } = screen.data;
  const images = display.mimes.filter((m) => m.startsWith("image/"));
  const videos = display.mimes.filter((m) => m.startsWith("video/"));
  const imp = {
    id: "1",
    dt: displayAtMs,
    exp: Math.round((displayAtMs - nowMs) / 1000) + POP_WINDOW_MS / 1000,
    bidfloor: audience.floorCpmCents / 100,
    bidfloorcur: "USD",
    qty: { multiplier: audience.multiplier, sourcetype: audience.sourcetype, ...(audience.vendor ? { vendor: audience.vendor } : {}) }
  };
  if (images.length) imp.banner = { w: display.width, h: display.height, mimes: images };
  if (videos.length) {
    imp.video = { w: display.width, h: display.height, mimes: videos, minduration: 1, maxduration: display.maxDurationSec, ...(display.allowAudio ? {} : { ext: { muted: 1 } }) };
  }
  return {
    ok: true,
    request: {
      id: requestId,
      test: 1,
      at: 1,
      tmax: TMAX_MS,
      cur: ["USD"],
      imp: [imp],
      dooh: {
        id: screenId,
        name: identity.name,
        venuetype: [String(venue.venueTypeId)],
        venuetypetax: VENUE_TAXONOMY,
        publisher: { id: PUBLISHER.id, name: PUBLISHER.name, domain: PUBLISHER.domain },
        domain: PUBLISHER.domain,
        keywords: venue.keywords.join(","),
        ext: { surfacekind: identity.surfaceKind, city: identity.city, maxduration: display.maxDurationSec }
      }
    }
  };
}

/** Checks a bid request against the OpenRTB 2.6 DOOH rules this feed relies on. */
function validateBidRequest(req) {
  const problems = [];
  const need = (cond, code) => { if (!cond) problems.push(code); };
  need(req && typeof req === "object", "not_an_object");
  if (!req || typeof req !== "object") return { ok: false, problems };
  need(typeof req.id === "string" && req.id.length > 0, "id_required");
  need(!req.site && !req.app, "dooh_must_not_have_site_or_app");
  need(req.dooh && (req.dooh.id || (Array.isArray(req.dooh.venuetype) && req.dooh.venuetype.length)), "dooh_id_or_venuetype_required");
  need(!req.dooh?.venuetypetax || [1, 2, 3, 4, 5].includes(req.dooh.venuetypetax), "venuetypetax_unknown");
  need(Array.isArray(req.imp) && req.imp.length >= 1, "imp_required");
  for (const imp of req.imp || []) {
    need(typeof imp.id === "string" && imp.id, "imp_id_required");
    need(imp.banner || imp.video, "imp_needs_banner_or_video");
    need(Number(imp.qty?.multiplier) > 0, "qty_multiplier_required");
    need(imp.qty?.sourcetype !== 1 || !!imp.qty?.vendor, "qty_vendor_required_for_vendor_source");
    need(Number.isFinite(Number(imp.dt)) && Number(imp.dt) > 0, "imp_dt_required");
    for (const fmt of [imp.banner, imp.video].filter(Boolean)) {
      need((Number(fmt.w) > 0 && Number(fmt.h) > 0) || (Array.isArray(fmt.format) && fmt.format.some((f) => Number(f.w) > 0 && Number(f.h) > 0)), "format_size_required");
      need(Array.isArray(fmt.mimes) && fmt.mimes.length > 0, "format_mimes_required");
    }
  }
  return { ok: !problems.length, problems };
}

/* ---------- simulated exchange ---------- */

function oneSizeFits(w, h, creative) {
  if (w === creative.w && h === creative.h) return true;
  // Same shape, scaled: the player letterboxes nothing.
  return Math.abs(w / h - creative.w / creative.h) <= 0.01 * (creative.w / creative.h);
}

/** A format fits when its own size, or any size in its OpenRTB `format` list, has the creative's shape. */
function sizeFits(fmt, creative) {
  if (!fmt) return false;
  const sizes = [...(fmt.w && fmt.h ? [{ w: fmt.w, h: fmt.h }] : []), ...(Array.isArray(fmt.format) ? fmt.format : [])];
  return sizes.some((size) => Number(size.w) > 0 && Number(size.h) > 0 && oneSizeFits(Number(size.w), Number(size.h), creative));
}

function eligible(campaign, req) {
  const imp = req.imp[0];
  const cr = campaign.creative;
  const venueTypeId = Number(req.dooh?.venuetype?.[0]);
  const keywords = String(req.dooh?.keywords || "").split(",").filter(Boolean);
  const maxDuration = Number(imp.video?.maxduration || req.dooh?.ext?.maxduration || 0);
  const fmt = cr.mime.startsWith("video/") ? imp.video : imp.banner;
  if (!fmt || !fmt.mimes.includes(cr.mime)) return "mime";
  if (!sizeFits(fmt, cr)) return "size";
  if (maxDuration && cr.durationSec > maxDuration) return "duration";
  if (!campaign.venueTypeIds.includes(venueTypeId)) return "venue";
  if (!campaign.keywords.some((k) => keywords.includes(k))) return "keywords";
  if (campaign.cpmCents / 100 < Number(imp.bidfloor || 0)) return "floor";
  return "";
}

/** Answer a bid request the way an exchange would: the highest eligible CPM wins, or a no-bid with reasons. */
function simulateExchange(req, { campaigns = TEST_CAMPAIGNS, bidId, mediaBase = "" } = {}) {
  const check = validateBidRequest(req);
  if (!check.ok) return { won: false, response: { id: req?.id || "", nbr: 2, ext: { problems: check.problems } }, reasons: {} };
  const reasons = {};
  const ranked = campaigns
    .map((campaign) => ({ campaign, why: eligible(campaign, req) }))
    .filter(({ campaign, why }) => { if (why) reasons[campaign.id] = why; return !why; })
    .sort((a, b) => b.campaign.cpmCents - a.campaign.cpmCents || a.campaign.id.localeCompare(b.campaign.id));
  if (!ranked.length) return { won: false, response: { id: req.id, ext: { noBidReasons: reasons } }, reasons };
  const { campaign } = ranked[0];
  const cr = campaign.creative;
  const imp = req.imp[0];
  const bid = {
    id: bidId || `${req.id}-1`,
    impid: imp.id,
    price: campaign.cpmCents / 100,
    adomain: [campaign.adomain],
    cid: campaign.id,
    crid: cr.id,
    w: cr.w,
    h: cr.h,
    dur: cr.durationSec,
    // Proof of play is the billing notice; the play log callable stands in for the burl.
    burl: "floqr-sim://proof-of-play/${AUCTION_ID}?price=${AUCTION_PRICE}",
    ext: { mime: cr.mime, mediaUrl: `${mediaBase}${cr.mediaPath}`, advertiser: campaign.advertiser }
  };
  return { won: true, campaign, bid, response: { id: req.id, cur: "USD", seatbid: [{ seat: SEAT, bid: [bid] }] }, reasons };
}

/** What one play costs: CPM is per thousand audience impressions, and one play is `multiplier` impressions. */
function playCostMicros(priceCpm, multiplier) {
  return Math.round((Number(priceCpm) * 1e6 * Number(multiplier)) / 1000);
}

/* ---------- feed surfaces: venue search and ShoutOut splash in the FLOQR app ---------- */

/* The app's loading splash shown before venue search results and before a ShoutOut is started.
 * Each surface is a fixed, server-defined "screen": the request carries no patron, device or
 * location data, only the surface, its formats and the venue type its slot stands for. */
const FEED_SURFACES = Object.freeze({
  search: {
    name: "FLOQR app: venue search splash",
    slots: ["clubs", "events", "lounges", "lounge-club", "beach-clubs"],
    venueTypeId: 804,
    keywords: ["nightlife", "events", "drinks", "music", "dining"],
    formats: [{ w: 1080, h: 1920 }, { w: 1080, h: 1080 }]
  },
  shoutout: {
    name: "FLOQR app: ShoutOut splash",
    slots: ["shoutout"],
    venueTypeId: 809,
    keywords: ["nightlife", "party", "music", "late"],
    formats: [{ w: 1080, h: 1080 }]
  }
});
const FEED_SURFACE_KEYS = Object.freeze(Object.keys(FEED_SURFACES));
/* A fetched ad may wait in the app this long before it must be shown or dropped (inside the proof-of-play window). */
const FEED_AD_MAX_AGE_MS = 10 * 60 * 1000;

function surfaceForSlot(slot) {
  return FEED_SURFACE_KEYS.find((key) => FEED_SURFACES[key].slots.includes(String(slot || ""))) || "";
}

/** Feed settings: off unless a Master Admin turns it on for at least one surface. */
function normalizeFeedSettings(raw = {}) {
  const surfaces = Array.isArray(raw.surfaces) ? uniq(raw.surfaces.filter((k) => FEED_SURFACE_KEYS.includes(k))) : [];
  return { enabled: raw.enabled === true && surfaces.length > 0, surfaces };
}

function validateFeedSettings(input = {}) {
  const c = collector();
  c.need(typeof input.enabled === "boolean", "enabled");
  const surfaces = Array.isArray(input.surfaces) ? uniq(input.surfaces.map((k) => text(k, 20))) : [];
  if (surfaces.some((k) => !FEED_SURFACE_KEYS.includes(k))) c.need(false, "surfaces", "invalid_option");
  if (input.enabled === true) c.need(surfaces.length >= 1, "surfaces");
  // Turning the feed on is a decision someone must explain (kept in the audit log).
  const reason = textField(c, input, "reason", 8, 300);
  return { ok: !c.errors.length, errors: c.errors, value: { enabled: input.enabled === true, surfaces: surfaces.filter((k) => FEED_SURFACE_KEYS.includes(k)), reason } };
}

/** Bid request for an app splash surface. The ad shows at once, so dt is now; still `test: 1`. */
function buildSurfaceRequest(surfaceKey, { requestId, nowMs = Date.now() } = {}) {
  const surface = FEED_SURFACES[surfaceKey];
  if (!surface) return { ok: false, reason: "invalid_surface" };
  if (!ID.test(String(requestId || ""))) return { ok: false, reason: "invalid_request_id" };
  return {
    ok: true,
    request: {
      id: requestId,
      test: 1,
      at: 1,
      tmax: TMAX_MS,
      cur: ["USD"],
      imp: [{
        id: "1",
        dt: nowMs,
        exp: FEED_AD_MAX_AGE_MS / 1000,
        bidfloor: 0,
        bidfloorcur: "USD",
        qty: { multiplier: 1, sourcetype: 2 },
        banner: { format: surface.formats.map((f) => ({ w: f.w, h: f.h })), mimes: ["image/png", "image/jpeg"] }
      }],
      dooh: {
        id: `app-splash-${surfaceKey}`,
        name: surface.name,
        venuetype: [String(surface.venueTypeId)],
        venuetypetax: VENUE_TAXONOMY,
        publisher: { id: PUBLISHER.id, name: PUBLISHER.name, domain: PUBLISHER.domain },
        domain: PUBLISHER.domain,
        keywords: surface.keywords.join(","),
        ext: { surfacekind: "app_splash", surface: surfaceKey }
      }
    }
  };
}

/** The auction for an app splash surface (house campaigns only, so the winner is the same on every call). */
function feedAuction(surfaceKey, { nowMs = Date.now(), mediaBase = "./" } = {}) {
  const built = buildSurfaceRequest(surfaceKey, { requestId: `req_app_${surfaceKey}`, nowMs });
  if (!built.ok) return { won: false, reason: built.reason };
  return simulateExchange(built.request, { bidId: `bid_app_${surfaceKey}`, mediaBase });
}

/* App plays are capped across all users per minute (one counter document, no uid), so a script cannot fill the database. */
const FEED_PLAYS_PER_MINUTE = 60;

function feedRateNext(rate, nowMs = Date.now()) {
  const minute = Math.floor(nowMs / 60000);
  const count = rate && Number(rate.minute) === minute ? Number(rate.count) || 0 : 0;
  if (count >= FEED_PLAYS_PER_MINUTE) return { ok: false, reason: "rate_limited" };
  return { ok: true, value: { minute, count: count + 1 } };
}

/* ---------- proof of play ---------- */

/** Accepts a proof of play once, from the display time until the window closes. */
function proofOfPlay(play, nowMs = Date.now()) {
  if (!play) return { ok: false, reason: "play_not_found" };
  if (play.status === "played") return { ok: false, reason: "already_played" };
  if (play.status !== "won") return { ok: false, reason: "no_ad_to_play" };
  if (nowMs < Number(play.displayAtMs) - POP_EARLY_TOLERANCE_MS) return { ok: false, reason: "before_display_time" };
  if (nowMs > Number(play.displayAtMs) + POP_WINDOW_MS) return { ok: false, reason: "proof_of_play_window_closed" };
  return {
    ok: true,
    patch: { status: "played", playedAtMs: nowMs, impressions: Number(play.multiplier), costMicros: playCostMicros(play.priceCpm, play.multiplier) }
  };
}

/** A won play with no proof of play after the window is reported as missed (never billed). */
function expireUnplayed(play, nowMs = Date.now()) {
  return play && play.status === "won" && nowMs > Number(play.displayAtMs) + POP_WINDOW_MS;
}

/* ---------- retention and views ---------- */

function retentionExpiresAtMs(kind, fromMs) {
  return Number(fromMs) + (kind === "screen" ? RETENTION_DAYS.screen : RETENTION_DAYS.play) * DAY_MS;
}

function catalog() {
  return {
    steps: STEPS,
    venueTypes: VENUE_TYPES,
    venueTaxonomy: VENUE_TAXONOMY,
    surfaceKinds: SURFACE_KINDS,
    mimes: MIMES,
    sourceTypes: SOURCE_TYPES,
    popWindowMinutes: POP_WINDOW_MS / 60000,
    feedSurfaces: Object.fromEntries(FEED_SURFACE_KEYS.map((k) => [k, { name: FEED_SURFACES[k].name, slots: FEED_SURFACES[k].slots }])),
    minLeadSeconds: MIN_LEAD_MS / 1000,
    maxLeadSeconds: MAX_LEAD_MS / 1000,
    campaigns: TEST_CAMPAIGNS.map((c) => ({ id: c.id, advertiser: c.advertiser, cpmCents: c.cpmCents, venueTypeIds: c.venueTypeIds, keywords: c.keywords, creative: c.creative }))
  };
}

module.exports = {
  STEPS,
  STATUSES,
  VENUE_TAXONOMY,
  VENUE_TYPES,
  VENUE_TYPE_IDS,
  SURFACE_KINDS,
  MIMES,
  SOURCE_TYPES,
  PUBLISHER,
  TEST_CAMPAIGNS,
  MIN_LEAD_MS,
  MAX_LEAD_MS,
  POP_WINDOW_MS,
  RETENTION_DAYS,
  FEED_SURFACES,
  FEED_SURFACE_KEYS,
  FEED_AD_MAX_AGE_MS,
  surfaceForSlot,
  normalizeFeedSettings,
  validateFeedSettings,
  buildSurfaceRequest,
  feedAuction,
  feedRateNext,
  FEED_PLAYS_PER_MINUTE,
  ID,
  text,
  newScreen,
  saveScreenStep,
  buildBidRequest,
  validateBidRequest,
  simulateExchange,
  playCostMicros,
  proofOfPlay,
  expireUnplayed,
  retentionExpiresAtMs,
  catalog
};
