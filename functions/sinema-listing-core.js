/* Si-nema ad network listings: businesses and advertisers who pay FloqMedia to appear in
   patrons' films. Pure functions, no Firestore. See docs/SINEMA-AD-NETWORK.md and
   "Si-nema: Ad Models, Unit Costs & Patron Pricing" (FloqMedia ad network section).

   Two listing kinds:
   - business: a place or brand shown in films (premises captured as a stencil, or a brand kit
     applied to a generic stencil). Placement types: background, location, prop.
   - surface: an advertiser buying screen time on FloqMedia ad surface stencils (LED truck,
     coffee trailer, billboards, WindowAds ...). The creative is composited after generation.

   Strict workflow (owner rule, 12 Dec 2026): every step must be completed in order, required
   fields cannot be left blank, and nothing can be submitted until every step is complete.
   Fields the system knows (contact email, licence version, quote, timestamps) are filled by the
   server and are never taken from the client. */
"use strict";

const { SURFACE_CATALOG } = require("./sinema-stencil-core");

const KINDS = Object.freeze(["business", "surface"]);
const STEPS = Object.freeze({
  business: Object.freeze(["identity", "stencil", "rules", "licences", "pricing"]),
  surface: Object.freeze(["identity", "creative", "rules", "licences", "pricing"])
});
const STATUSES = Object.freeze([
  "draft", "awaiting_payment", "pending_approval", "active", "rejected", "cancelled", "expired"
]);
const LICENCE_VERSION = "sinema-ad-licence-2026-12";

const PLACEMENT_TYPES = Object.freeze(["background", "location", "prop"]);
const SCENE_CATEGORIES = Object.freeze([
  "automotive", "beauty", "coffee", "dining", "entertainment", "fashion", "fitness",
  "health_wellness", "home", "music", "nightlife", "office", "retail", "sports", "street", "travel"
]);
const EXCLUSION_THEMES = Object.freeze([
  "violence", "drugs", "alcohol", "strong_language", "sexual_content", "gambling", "horror", "crime", "politics"
]);
const PACK_SIZES = Object.freeze([5, 10, 25]);
const CPM_BUDGET_MIN_CENTS = 10000;
const CPM_BUDGET_MAX_CENTS = 5000000;

/* Starting prices from the pricing doc. They live here (one config), not in the UI. */
const LISTING_FEE_CENTS = 4900;
const BUSINESS_PRICES = Object.freeze({
  background: Object.freeze({ appearanceCents: 2500, cpmCents: 2000 }),
  location: Object.freeze({ appearanceCents: 7500, cpmCents: 3000 }),
  prop: Object.freeze({ appearanceCents: 4000, cpmCents: 2500 })
});
/* Surface keys are SURFACE_CATALOG kinds, or kind.appearance where the price differs. */
const SURFACE_PRICES = Object.freeze({
  arena_led_wall: Object.freeze({ appearanceCents: 6000, cpmCents: 3500 }),
  "led_truck.hero_pullup": Object.freeze({ appearanceCents: 4500, cpmCents: 3000 }),
  "led_truck.pass_by": Object.freeze({ appearanceCents: 2500, cpmCents: 1800 }),
  coffee_trailer: Object.freeze({ appearanceCents: 3500, cpmCents: 2500 }),
  shoutout_display: Object.freeze({ appearanceCents: 3500, cpmCents: 2500 }),
  digital_billboard: Object.freeze({ appearanceCents: 3000, cpmCents: 2000 }),
  window_ad: Object.freeze({ appearanceCents: 3000, cpmCents: 2000 }),
  delivery_car_led: Object.freeze({ appearanceCents: 2500, cpmCents: 1800 }),
  led_poster: Object.freeze({ appearanceCents: 2000, cpmCents: 1500 })
});
const SURFACE_KEYS = Object.freeze(Object.keys(SURFACE_PRICES));

const REVIEW_CHECKS = Object.freeze({
  business: Object.freeze(["rightsVerified", "marksVerified", "stencilChecked"]),
  surface: Object.freeze(["rightsVerified", "marksVerified", "creativeChecked"])
});

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_DAYS = Object.freeze({
  draft: 90,
  awaiting_payment: 30,
  open: 3 * 365,
  closed: 2 * 365
});

const TAG = /^[a-z][a-z0-9_]{1,39}$/;
const STENCIL_TAG = /^[a-z][a-z0-9_]{1,39}$/;

function text(value, max = 200) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function isHttpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !!url.hostname;
  } catch (_) {
    return false;
  }
}

function uniq(list) {
  return [...new Set(list)];
}

function stepsFor(kind) {
  return STEPS[kind] || null;
}

/* ---------- per-step validation ----------
   Each validator returns { ok, value, errors: [{ field, code }] }.
   ctx (resolved by Functions before calling):
     posterKeys: string[]         identities the caller may list for
     ownedStencilTags: string[]   Si-nema place stencils the caller owns
     media: { [path]: {ok, kind, durationSeconds} }  uploads already checked server-side */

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

function pickList(c, raw, allowed, field, { min = 1, max = 20 } = {}) {
  const list = Array.isArray(raw) ? uniq(raw.map((v) => text(v, 60))) : [];
  const bad = list.filter((v) => !allowed.includes(v));
  if (bad.length) c.need(false, field, "invalid_option");
  c.need(list.length >= min, field, "required");
  c.need(list.length <= max, field, "too_many");
  return list.filter((v) => allowed.includes(v));
}

function validateIdentity(input = {}, ctx = {}) {
  const c = collector();
  const posterKey = text(input.posterKey, 200);
  c.need(posterKey, "posterKey") && c.need((ctx.posterKeys || []).includes(posterKey), "posterKey", "not_allowed");
  const businessName = textField(c, input, "businessName", 2, 80);
  const description = textField(c, input, "description", 20, 600);
  const website = text(input.website, 300);
  if (website) c.need(isHttpsUrl(website), "website", "invalid_url");
  return { ok: !c.errors.length, errors: c.errors, value: { posterKey, businessName, description, website } };
}

function validateStencil(input = {}, ctx = {}) {
  const c = collector();
  const source = text(input.source, 20);
  c.need(["capture", "brand_kit"].includes(source), "source", source ? "invalid_option" : "required");
  const value = { source, stencilTag: "", logoPath: "", assetPaths: [], placementTypes: [] };
  if (source === "capture") {
    value.stencilTag = text(input.stencilTag, 40);
    c.need(STENCIL_TAG.test(value.stencilTag), "stencilTag", value.stencilTag ? "invalid" : "required")
      && c.need((ctx.ownedStencilTags || []).includes(value.stencilTag), "stencilTag", "not_owned");
  }
  if (source === "brand_kit") {
    value.logoPath = text(input.logoPath, 300);
    c.need(value.logoPath, "logoPath") && c.need(ctx.media?.[value.logoPath]?.ok && ctx.media[value.logoPath].kind === "image", "logoPath", "upload_not_verified");
    value.assetPaths = Array.isArray(input.assetPaths) ? uniq(input.assetPaths.map((p) => text(p, 300)).filter(Boolean)).slice(0, 12) : [];
    c.need(value.assetPaths.length >= 1, "assetPaths");
    if (value.assetPaths.some((p) => !ctx.media?.[p]?.ok)) c.need(false, "assetPaths", "upload_not_verified");
  }
  value.placementTypes = pickList(c, input.placementTypes, PLACEMENT_TYPES, "placementTypes", { max: 3 });
  if (value.placementTypes.includes("location") && source !== "capture") c.need(false, "placementTypes", "location_needs_capture");
  return { ok: !c.errors.length, errors: c.errors, value };
}

function validateCreative(input = {}, ctx = {}) {
  const c = collector();
  const title = textField(c, input, "title", 2, 80);
  const description = textField(c, input, "description", 20, 600);
  const mediaPath = text(input.mediaPath, 300);
  const media = ctx.media?.[mediaPath];
  c.need(mediaPath, "mediaPath") && c.need(media?.ok, "mediaPath", "upload_not_verified");
  const surfaceKinds = pickList(c, input.surfaceKinds, Object.keys(SURFACE_CATALOG), "surfaceKinds", { max: 8 });
  return {
    ok: !c.errors.length,
    errors: c.errors,
    value: { title, description, mediaPath, mediaKind: media?.kind || "", durationSeconds: Number(media?.durationSeconds || 0), surfaceKinds }
  };
}

function validateRules(input = {}) {
  const c = collector();
  const categories = pickList(c, input.categories, SCENE_CATEGORIES, "categories", { max: 5 });
  const cities = Array.isArray(input.cities) ? uniq(input.cities.map((v) => text(v, 60)).filter((v) => v.length >= 2)).slice(0, 10) : [];
  c.need(cities.length >= 1, "cities");
  const exclusions = Array.isArray(input.exclusions) ? uniq(input.exclusions.map((v) => text(v, 40))) : [];
  if (exclusions.some((v) => !EXCLUSION_THEMES.includes(v))) c.need(false, "exclusions", "invalid_option");
  // An empty exclusion list is allowed, but only as an explicit choice.
  c.need(input.exclusionsConfirmed === true, "exclusionsConfirmed");
  const competitorCategory = text(input.competitorCategory, 40);
  c.need(SCENE_CATEGORIES.includes(competitorCategory), "competitorCategory", competitorCategory ? "invalid_option" : "required");
  const tags = Array.isArray(input.tags) ? uniq(input.tags.map((v) => text(v, 40).toLowerCase())) : [];
  if (tags.some((t) => !TAG.test(t))) c.need(false, "tags", "invalid");
  c.need(tags.length >= 1, "tags");
  c.need(tags.length <= 10, "tags", "too_many");
  const portrayalRules = text(input.portrayalRules, 400);
  c.need(input.restrictedConfirmed === true, "restrictedConfirmed");
  return {
    ok: !c.errors.length,
    errors: c.errors,
    value: {
      categories,
      cities,
      exclusions: exclusions.filter((v) => EXCLUSION_THEMES.includes(v)),
      competitorCategory,
      tags: tags.filter((t) => TAG.test(t)).slice(0, 10),
      portrayalRules,
      restrictedConfirmed: true,
      exclusionsConfirmed: true
    }
  };
}

function validateLicences(input = {}, ctx = {}, data = {}, kind = "business") {
  const c = collector();
  c.need(input.trademarkLicence === true, "trademarkLicence");
  const needsLocation = kind === "business" && data.stencil?.source === "capture";
  if (needsLocation) c.need(input.locationLicence === true, "locationLicence");
  if (kind === "surface") c.need(input.creativeRights === true, "creativeRights");
  const signerName = textField(c, input, "signerName", 2, 80);
  const signerRole = textField(c, input, "signerRole", 2, 60);
  return {
    ok: !c.errors.length,
    errors: c.errors,
    value: {
      trademarkLicence: true,
      locationLicence: needsLocation,
      creativeRights: kind === "surface",
      signerName,
      signerRole,
      version: LICENCE_VERSION
    }
  };
}

function priceRow(kind, key) {
  return kind === "business" ? BUSINESS_PRICES[key] : SURFACE_PRICES[key];
}

/** Surface keys a creative step allows: each chosen kind, expanded to its priced appearances. */
function allowedPriceKeys(kind, data = {}) {
  if (kind === "business") return data.stencil?.placementTypes || [];
  const kinds = data.creative?.surfaceKinds || [];
  return SURFACE_KEYS.filter((key) => kinds.includes(key.split(".")[0]));
}

function validatePricing(input = {}, ctx = {}, data = {}, kind = "business") {
  const c = collector();
  const feeModel = text(input.feeModel, 20);
  c.need(["appearance_pack", "cpm"].includes(feeModel), "feeModel", feeModel ? "invalid_option" : "required");
  const allowed = allowedPriceKeys(kind, data);
  const value = { feeModel, packs: [], cpmBudgetCents: 0, cpmKeys: [] };
  if (feeModel === "appearance_pack") {
    const raw = Array.isArray(input.packs) ? input.packs : [];
    const seen = new Set();
    for (const p of raw.slice(0, 9)) {
      const key = text(p?.key, 40);
      const count = Number(p?.count);
      if (!allowed.includes(key) || seen.has(key)) { c.need(false, "packs", "invalid_option"); continue; }
      if (!PACK_SIZES.includes(count)) { c.need(false, "packs", "invalid_count"); continue; }
      seen.add(key);
      value.packs.push({ key, count });
    }
    c.need(value.packs.length >= 1, "packs");
  }
  if (feeModel === "cpm") {
    const cents = Math.round(Number(input.cpmBudgetCents));
    c.need(Number.isFinite(cents) && cents >= CPM_BUDGET_MIN_CENTS && cents <= CPM_BUDGET_MAX_CENTS, "cpmBudgetCents", Number.isFinite(cents) && cents ? "out_of_range" : "required");
    value.cpmBudgetCents = Number.isFinite(cents) ? cents : 0;
    value.cpmKeys = allowed.slice();
    c.need(value.cpmKeys.length >= 1, "cpmKeys");
  }
  return { ok: !c.errors.length, errors: c.errors, value };
}

const VALIDATORS = Object.freeze({
  identity: validateIdentity,
  stencil: validateStencil,
  creative: validateCreative,
  rules: validateRules,
  licences: validateLicences,
  pricing: validatePricing
});

function validateStep(kind, step, input, ctx = {}, data = {}) {
  const fn = VALIDATORS[step];
  if (!fn || !(STEPS[kind] || []).includes(step)) return { ok: false, errors: [{ field: "step", code: "invalid_step" }], value: null };
  return fn(input || {}, ctx, data, kind);
}

/* ---------- workflow ---------- */

function firstIncomplete(kind, completed = []) {
  return (STEPS[kind] || []).find((s) => !completed.includes(s)) || null;
}

function newListing({ kind, ownerUid, nowMs = Date.now() }) {
  if (!KINDS.includes(kind)) return { ok: false, reason: "invalid_kind" };
  if (!ownerUid) return { ok: false, reason: "owner_required" };
  return {
    ok: true,
    listing: {
      kind,
      ownerUid,
      status: "draft",
      data: {},
      completedSteps: [],
      workflowStep: STEPS[kind][0],
      readyForCheckout: false,
      quote: null,
      createdAtMs: nowMs,
      updatedAtMs: nowMs
    }
  };
}

/**
 * Save one step. Refuses a step whose earlier steps are not complete, so the flow cannot be
 * skipped. Re-saving an earlier step re-checks every later completed step against the new data
 * and reopens any that no longer pass (for example pricing after placement types change).
 */
function saveStep(listing, step, input, ctx = {}, nowMs = Date.now()) {
  if (!listing || !KINDS.includes(listing.kind)) return { ok: false, reason: "invalid_listing" };
  if (listing.status !== "draft") return { ok: false, reason: "listing_locked" };
  const steps = STEPS[listing.kind];
  const index = steps.indexOf(step);
  if (index < 0) return { ok: false, reason: "invalid_step" };
  const completed = (listing.completedSteps || []).filter((s) => steps.includes(s));
  const missing = steps.slice(0, index).find((s) => !completed.includes(s));
  if (missing) return { ok: false, reason: `step_out_of_order:${missing}` };
  const data = { ...(listing.data || {}) };
  const check = validateStep(listing.kind, step, input, ctx, data);
  if (!check.ok) return { ok: false, reason: "invalid_input", errors: check.errors };
  data[step] = check.value;
  let done = uniq([...completed, step]);
  for (const later of steps.slice(index + 1)) {
    if (!done.includes(later)) continue;
    const recheck = validateStep(listing.kind, later, data[later], ctx, data);
    if (!recheck.ok) done = done.filter((s) => s !== later);
    else data[later] = recheck.value;
  }
  done = steps.filter((s) => done.includes(s));
  const next = firstIncomplete(listing.kind, done);
  const ready = next === null;
  return {
    ok: true,
    listing: {
      ...listing,
      data,
      completedSteps: done,
      workflowStep: ready ? "checkout" : next,
      readyForCheckout: ready,
      quote: ready ? quote(listing.kind, data) : null,
      updatedAtMs: nowMs
    }
  };
}

/* ---------- pricing ---------- */

function quote(kind, data = {}) {
  const pricing = data.pricing || {};
  const lines = [{ code: "listing_fee", label: "Si-nema listing (monthly)", recurring: "month", cents: LISTING_FEE_CENTS }];
  if (pricing.feeModel === "appearance_pack") {
    for (const p of pricing.packs || []) {
      const row = priceRow(kind, p.key);
      if (!row) continue;
      lines.push({ code: `pack:${p.key}`, label: `${p.count} × ${p.key.replace(/[._]/g, " ")} appearances`, recurring: null, cents: row.appearanceCents * p.count, count: p.count, unitCents: row.appearanceCents });
    }
  }
  if (pricing.feeModel === "cpm" && pricing.cpmBudgetCents) {
    lines.push({ code: "cpm_budget", label: "CPM budget (prepaid, drawn down by views)", recurring: null, cents: pricing.cpmBudgetCents });
  }
  const oneTimeCents = lines.filter((l) => !l.recurring).reduce((sum, l) => sum + l.cents, 0);
  return {
    currency: "usd",
    lines,
    monthlyCents: LISTING_FEE_CENTS,
    oneTimeCents,
    firstChargeCents: LISTING_FEE_CENTS + oneTimeCents,
    // The listing fee is credited against appearances used in the same month (ledger, phase 4).
    listingFeeCreditable: true
  };
}

/* ---------- checkout and review ---------- */

function canCheckout(listing) {
  if (!listing) return { ok: false, reason: "invalid_listing" };
  if (listing.status !== "draft" && listing.status !== "awaiting_payment") return { ok: false, reason: "listing_locked" };
  const missing = firstIncomplete(listing.kind, listing.completedSteps || []);
  if (missing) return { ok: false, reason: `step_incomplete:${missing}` };
  if (!listing.quote || !(listing.quote.firstChargeCents > 0)) return { ok: false, reason: "quote_missing" };
  return { ok: true };
}

function reviewChecklist(kind, raw = {}) {
  const keys = REVIEW_CHECKS[kind] || [];
  const checklist = {};
  for (const key of keys) checklist[key] = raw?.[key] === true;
  return { checklist, complete: keys.every((k) => checklist[k]) };
}

function canApproveListing(listing, rawChecklist = {}, { waive = false } = {}) {
  if (!listing) return { ok: false, reason: "invalid_listing" };
  if (listing.status !== "pending_approval" && !(waive && listing.status === "awaiting_payment")) {
    return { ok: false, reason: "Only paid listings awaiting review can be approved." };
  }
  if (!waive && !["paid", "invoiced"].includes(listing.paymentStatus)) {
    return { ok: false, reason: "This listing is not paid yet." };
  }
  const { checklist, complete } = reviewChecklist(listing.kind, rawChecklist);
  if (!complete) return { ok: false, reason: "Complete every review check before approving.", checklist };
  return { ok: true, checklist, waived: waive };
}

function rejectReason(raw) {
  const reason = text(raw, 500);
  return reason.length >= 5 ? { ok: true, reason } : { ok: false, reason: "A reason of at least 5 characters is required." };
}


/* ---------- payment safety (one open checkout per listing; stray payments refunded) ---------- */

/** What a checkout request does, given the listing and the Stripe session of its current order (if any). */
function checkoutPlan(listing, session = null) {
  const verdict = canCheckout(listing);
  if (!verdict.ok) return { action: "refuse", reason: verdict.reason };
  if (listing.status === "awaiting_payment" && listing.serviceOrderId && session) {
    if (session.status === "open" && session.url) return { action: "reuse", url: session.url };
    if (session.status === "complete") return { action: "refuse", reason: "payment_processing" };
  }
  return { action: "create" };
}

/** Whether an unpaid listing may be cancelled, given the Stripe session of its current order (if any). */
function cancelPlan(listing, session = null) {
  if (listing.status === "draft") return { ok: true, expireSession: false };
  if (listing.status !== "awaiting_payment") return { ok: false, reason: "not_cancellable" };
  if (session?.status === "complete") return { ok: false, reason: "payment_processing" };
  return { ok: true, expireSession: session?.status === "open" };
}

/** A paid order counts only for the listing's current order while it is awaiting payment; anything else is refunded. */
function fulfillmentDecision(listing, orderId) {
  if (!listing) return "stray";
  if (listing.serviceOrderId === orderId && ["paid", "refunded"].includes(listing.paymentStatus)) return "already";
  if (listing.status === "awaiting_payment" && listing.serviceOrderId === orderId && listing.paymentStatus !== "paid") return "fulfill";
  return "stray";
}

/* ---------- retention ---------- */

/** expireAt (ms) for a listing and its private record, from its status and last change. */
function retentionExpiresAtMs(listing = {}, nowMs = Date.now()) {
  const status = listing.status || "draft";
  const from = Number(listing.updatedAtMs || nowMs);
  let days = RETENTION_DAYS.closed;
  if (status === "draft") days = RETENTION_DAYS.draft;
  else if (status === "awaiting_payment") days = RETENTION_DAYS.awaiting_payment;
  else if (status === "pending_approval" || status === "active") days = RETENTION_DAYS.open;
  return from + days * DAY_MS;
}

/** What the owner sees: no private fields, no review notes beyond the outcome. */
function publicView(id, listing = {}) {
  return {
    id,
    kind: listing.kind,
    status: listing.status,
    paymentStatus: listing.paymentStatus || "unpaid",
    noRefund: listing.noRefund ? 1 : 0,
    data: listing.data || {},
    completedSteps: listing.completedSteps || [],
    workflowStep: listing.workflowStep,
    steps: STEPS[listing.kind] || [],
    readyForCheckout: !!listing.readyForCheckout,
    quote: listing.quote || null,
    rejectReason: listing.status === "rejected" ? text(listing.rejectReason, 500) : "",
    createdAtMs: listing.createdAtMs || null,
    updatedAtMs: listing.updatedAtMs || null
  };
}

function catalog() {
  return {
    kinds: KINDS,
    steps: STEPS,
    placementTypes: PLACEMENT_TYPES,
    sceneCategories: SCENE_CATEGORIES,
    exclusionThemes: EXCLUSION_THEMES,
    surfaceKinds: Object.keys(SURFACE_CATALOG),
    packSizes: PACK_SIZES,
    cpmBudgetMinCents: CPM_BUDGET_MIN_CENTS,
    cpmBudgetMaxCents: CPM_BUDGET_MAX_CENTS,
    listingFeeCents: LISTING_FEE_CENTS,
    businessPrices: BUSINESS_PRICES,
    surfacePrices: SURFACE_PRICES,
    reviewChecks: REVIEW_CHECKS,
    licenceVersion: LICENCE_VERSION
  };
}

module.exports = {
  KINDS,
  STEPS,
  STATUSES,
  LICENCE_VERSION,
  PLACEMENT_TYPES,
  SCENE_CATEGORIES,
  EXCLUSION_THEMES,
  PACK_SIZES,
  CPM_BUDGET_MIN_CENTS,
  CPM_BUDGET_MAX_CENTS,
  LISTING_FEE_CENTS,
  BUSINESS_PRICES,
  SURFACE_PRICES,
  SURFACE_KEYS,
  REVIEW_CHECKS,
  RETENTION_DAYS,
  text,
  stepsFor,
  validateStep,
  firstIncomplete,
  newListing,
  saveStep,
  allowedPriceKeys,
  quote,
  canCheckout,
  checkoutPlan,
  cancelPlan,
  fulfillmentDecision,
  reviewChecklist,
  canApproveListing,
  rejectReason,
  retentionExpiresAtMs,
  publicView,
  catalog
};
