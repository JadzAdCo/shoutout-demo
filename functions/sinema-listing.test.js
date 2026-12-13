"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const core = require("./sinema-listing-core");

const NOW = Date.parse("2026-12-12T12:00:00.000Z");
const OWNER = "uid_biz";
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

const CTX = {
  posterKeys: ["business:uid_biz"],
  ownedStencilTags: ["golds_gym_dc"],
  media: {
    "adMedia/uid_biz/logo.png": { ok: true, kind: "image" },
    "adMedia/uid_biz/sign.jpg": { ok: true, kind: "image" },
    "adMedia/uid_biz/spot.mp4": { ok: true, kind: "video", durationSeconds: 15 }
  }
};

const IDENTITY = { posterKey: "business:uid_biz", businessName: "Gold Gym DC", description: "Neighbourhood gym in Shaw with 24 hour access and classes." };
const RULES = {
  categories: ["fitness"],
  cities: ["Washington DC"],
  exclusions: ["violence"],
  exclusionsConfirmed: true,
  competitorCategory: "fitness",
  tags: ["gym", "shaw"],
  restrictedConfirmed: true
};
const LICENCES = { trademarkLicence: true, locationLicence: true, signerName: "Pat Owner", signerRole: "Owner" };

function fresh(kind = "business") {
  return core.newListing({ kind, ownerUid: OWNER, nowMs: NOW }).listing;
}

function walkBusiness(overrides = {}) {
  let l = fresh();
  const steps = {
    identity: IDENTITY,
    stencil: { source: "capture", stencilTag: "golds_gym_dc", placementTypes: ["background", "location"] },
    rules: RULES,
    licences: LICENCES,
    pricing: { feeModel: "appearance_pack", packs: [{ key: "location", count: 5 }, { key: "background", count: 10 }] },
    ...overrides
  };
  for (const step of core.STEPS.business) {
    const r = core.saveStep(l, step, steps[step], CTX, NOW);
    assert.equal(r.ok, true, `${step}: ${JSON.stringify(r.errors || r.reason)}`);
    l = r.listing;
  }
  return l;
}

test("steps cannot be skipped", () => {
  const l = fresh();
  const r = core.saveStep(l, "rules", RULES, CTX, NOW);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "step_out_of_order:identity");
  const afterIdentity = core.saveStep(l, "identity", IDENTITY, CTX, NOW).listing;
  assert.equal(afterIdentity.workflowStep, "stencil");
  assert.equal(core.saveStep(afterIdentity, "pricing", {}, CTX, NOW).reason, "step_out_of_order:stencil");
});

test("required fields are enforced, including description and tags", () => {
  const l = fresh();
  const r = core.saveStep(l, "identity", { posterKey: "business:uid_biz", businessName: "Gym" }, CTX, NOW);
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors.map((e) => e.field), ["description"]);
  const r2 = core.saveStep(l, "identity", { ...IDENTITY, posterKey: "club:someone_else" }, CTX, NOW);
  assert.equal(r2.errors[0].code, "not_allowed");
  const withId = core.saveStep(l, "identity", IDENTITY, CTX, NOW).listing;
  const withStencil = core.saveStep(withId, "stencil", { source: "capture", stencilTag: "golds_gym_dc", placementTypes: ["background"] }, CTX, NOW).listing;
  const noTags = core.saveStep(withStencil, "rules", { ...RULES, tags: [] }, CTX, NOW);
  assert.equal(noTags.ok, false);
  assert.ok(noTags.errors.some((e) => e.field === "tags"));
  const noConfirm = core.saveStep(withStencil, "rules", { ...RULES, exclusions: [], exclusionsConfirmed: false }, CTX, NOW);
  assert.ok(noConfirm.errors.some((e) => e.field === "exclusionsConfirmed"));
});

test("stencil step: capture must be owned, location needs a capture, brand kit uploads must be verified", () => {
  const l = core.saveStep(fresh(), "identity", IDENTITY, CTX, NOW).listing;
  assert.equal(core.saveStep(l, "stencil", { source: "capture", stencilTag: "other_gym", placementTypes: ["background"] }, CTX, NOW).errors[0].code, "not_owned");
  const kit = core.saveStep(l, "stencil", { source: "brand_kit", logoPath: "adMedia/uid_biz/logo.png", assetPaths: ["adMedia/uid_biz/sign.jpg"], placementTypes: ["location"] }, CTX, NOW);
  assert.ok(kit.errors.some((e) => e.code === "location_needs_capture"));
  const unverified = core.saveStep(l, "stencil", { source: "brand_kit", logoPath: "adMedia/uid_biz/nope.png", assetPaths: ["adMedia/uid_biz/sign.jpg"], placementTypes: ["prop"] }, CTX, NOW);
  assert.equal(unverified.errors[0].code, "upload_not_verified");
  const ok = core.saveStep(l, "stencil", { source: "brand_kit", logoPath: "adMedia/uid_biz/logo.png", assetPaths: ["adMedia/uid_biz/sign.jpg"], placementTypes: ["prop", "background"] }, CTX, NOW);
  assert.equal(ok.ok, true);
});

test("licences: a captured place needs the location licence; brand kit does not", () => {
  const l = walkBusiness();
  assert.equal(l.data.licences.locationLicence, true);
  assert.equal(l.data.licences.version, core.LICENCE_VERSION);
  const atLicences = core.saveStep(core.saveStep(core.saveStep(fresh(), "identity", IDENTITY, CTX, NOW).listing, "stencil", { source: "capture", stencilTag: "golds_gym_dc", placementTypes: ["background"] }, CTX, NOW).listing, "rules", RULES, CTX, NOW).listing;
  const r = core.saveStep(atLicences, "licences", { ...LICENCES, locationLicence: false }, CTX, NOW);
  assert.ok(r.errors.some((e) => e.field === "locationLicence"));
});

test("completing every step produces a quote with the $49 listing fee and pack totals", () => {
  const l = walkBusiness();
  assert.equal(l.readyForCheckout, true);
  assert.equal(l.workflowStep, "checkout");
  assert.equal(l.quote.monthlyCents, 4900);
  assert.equal(l.quote.oneTimeCents, 5 * 7500 + 10 * 2500);
  assert.equal(l.quote.firstChargeCents, 4900 + 62500);
  assert.equal(core.canCheckout(l).ok, true);
  assert.equal(core.canCheckout(fresh()).reason, "step_incomplete:identity");
});

test("re-saving an earlier step reopens later steps that no longer pass", () => {
  const l = walkBusiness();
  // Drop "location": the location pack in pricing is no longer allowed, so pricing reopens.
  const r = core.saveStep(l, "stencil", { source: "capture", stencilTag: "golds_gym_dc", placementTypes: ["background"] }, CTX, NOW);
  assert.equal(r.ok, true);
  assert.ok(!r.listing.completedSteps.includes("pricing"));
  assert.equal(r.listing.workflowStep, "pricing");
  assert.equal(r.listing.readyForCheckout, false);
  assert.equal(r.listing.quote, null);
});

test("a submitted listing is locked", () => {
  const l = { ...walkBusiness(), status: "awaiting_payment" };
  assert.equal(core.saveStep(l, "identity", IDENTITY, CTX, NOW).reason, "listing_locked");
});

test("surface listing: creative, surfaces and LED truck appearance prices", () => {
  let l = fresh("surface");
  const steps = {
    identity: IDENTITY,
    creative: { title: "Cold brew launch", description: "Fifteen second spot for our new cold brew range.", mediaPath: "adMedia/uid_biz/spot.mp4", surfaceKinds: ["led_truck", "coffee_trailer"] },
    rules: { ...RULES, categories: ["coffee"], competitorCategory: "coffee" },
    licences: { trademarkLicence: true, creativeRights: true, signerName: "Pat Owner", signerRole: "Marketing lead" },
    pricing: { feeModel: "appearance_pack", packs: [{ key: "led_truck.hero_pullup", count: 5 }, { key: "coffee_trailer", count: 10 }] }
  };
  for (const step of core.STEPS.surface) {
    const r = core.saveStep(l, step, steps[step], CTX, NOW);
    assert.equal(r.ok, true, `${step}: ${JSON.stringify(r.errors || r.reason)}`);
    l = r.listing;
  }
  assert.equal(l.quote.oneTimeCents, 5 * 4500 + 10 * 3500);
  assert.deepEqual(core.allowedPriceKeys("surface", l.data), ["led_truck.hero_pullup", "led_truck.pass_by", "coffee_trailer"]);
  const bad = core.saveStep(l, "pricing", { feeModel: "appearance_pack", packs: [{ key: "arena_led_wall", count: 5 }] }, CTX, NOW);
  assert.equal(bad.ok, false);
  const missingRights = core.validateStep("surface", "licences", { trademarkLicence: true, signerName: "Pat", signerRole: "Lead" }, CTX, l.data);
  assert.ok(missingRights.errors.some((e) => e.field === "creativeRights"));
});

test("CPM budget must be within range", () => {
  const l = walkBusiness();
  assert.equal(core.saveStep(l, "pricing", { feeModel: "cpm", cpmBudgetCents: 500 }, CTX, NOW).ok, false);
  const ok = core.saveStep(l, "pricing", { feeModel: "cpm", cpmBudgetCents: 25000 }, CTX, NOW);
  assert.equal(ok.ok, true);
  assert.equal(ok.listing.quote.firstChargeCents, 4900 + 25000);
});

test("approval needs payment and every review check; rejection needs a reason", () => {
  const l = walkBusiness();
  assert.equal(core.canApproveListing({ ...l, status: "awaiting_payment", paymentStatus: "unpaid" }, {}).ok, false);
  const paid = { ...l, status: "pending_approval", paymentStatus: "paid" };
  const partial = core.canApproveListing(paid, { rightsVerified: true, marksVerified: true });
  assert.equal(partial.ok, false);
  assert.equal(partial.checklist.stencilChecked, false);
  assert.equal(core.canApproveListing(paid, { rightsVerified: true, marksVerified: true, stencilChecked: true }).ok, true);
  assert.equal(core.rejectReason("no").ok, false);
  assert.equal(core.rejectReason("Logo is not yours").ok, true);
});

test("retention: drafts 90 days, open listings 3 years, closed listings 2 years after the last change", () => {
  const day = 24 * 60 * 60 * 1000;
  assert.equal(core.retentionExpiresAtMs({ status: "draft", updatedAtMs: NOW }), NOW + 90 * day);
  assert.equal(core.retentionExpiresAtMs({ status: "active", updatedAtMs: NOW }), NOW + 3 * 365 * day);
  assert.equal(core.retentionExpiresAtMs({ status: "rejected", updatedAtMs: NOW }), NOW + 2 * 365 * day);
});

test("public view hides private fields", () => {
  const view = core.publicView("lst_1", { ...walkBusiness(), reviewChecklist: { rightsVerified: true }, contactEmail: "x@y.z" });
  assert.equal(view.contactEmail, undefined);
  assert.equal(view.reviewChecklist, undefined);
  assert.deepEqual(view.steps, core.STEPS.business);
});

test("functions wire the strict workflow, Functions-only rules and DSAR", () => {
  const fns = read("sinema-listing-functions.js");
  for (const name of ["sinemaListingCatalog", "sinemaListingSave", "sinemaListingMine", "sinemaListingCheckout", "sinemaListingCancel", "sinemaListingAdminQueue", "sinemaListingReview"]) {
    assert.match(fns, new RegExp(`exports\\.${name} = onCall`), name);
    assert.match(read("index.js"), new RegExp(name), `index exports ${name}`);
    assert.match(read("../.github/workflows/functions-ci.yml"), new RegExp(name), `deploy subset lists ${name}`);
  }
  assert.match(fns, /core\.saveStep\(/);
  assert.match(fns, /assertFeatureAccess\(auth, "sinema"/);
  assert.match(fns, /assertSos2faSession\(request\)/);
  assert.match(fns, /expireAt/);
  const rules = read("../firestore.rules");
  assert.match(rules, /match \/sinemaAdListings\/\{id\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/sinemaAdListingPrivate\/\{id\} \{\s*allow read, write: if false;/);
  assert.match(read("commerce-functions.js"), /order\.orderType === "sinemaListing"/);
  const dsar = read("privacy-dsar-functions.js");
  assert.match(dsar, /sinemaListingPrivacy\.exportSinemaListings/);
  assert.match(dsar, /sinemaListingPrivacy\.eraseSinemaListings/);
});

/* ---------- DSAR export + erasure against the in-memory Firestore ---------- */
const { FV, fakeDb } = require("./fake-firestore.test-helper");
const privacy = require("./sinema-listing-privacy");

const DSAR_SEED = {
  "sinemaAdListings/draft1": { ownerUid: "ana", kind: "business", status: "draft", paymentStatus: "unpaid", data: { identity: { businessName: "Ana Cafe" } }, expireAt: 111 },
  "sinemaAdListingPrivate/draft1": { ownerUid: "ana", contactEmail: "ana@example.test", expireAt: 111 },
  "sinemaAdListings/live1": { ownerUid: "ana", kind: "surface", status: "active", paymentStatus: "paid", paidAtMs: 5, data: { identity: { businessName: "Ana Cafe" }, licences: { signerName: "Ana", version: "sinema-ad-licence-2026-12" } }, expireAt: 222 },
  "sinemaAdListingPrivate/live1": { ownerUid: "ana", contactEmail: "ana@example.test", stripeSubscriptionId: "sub_1", stripeCustomerId: "cus_1", expireAt: 222 },
  "sinemaAdListings/other": { ownerUid: "ben", kind: "business", status: "draft", paymentStatus: "unpaid", data: {} }
};

test("DSAR export: the patron's listings with contact email and Stripe references, nobody else's", async () => {
  const out = await privacy.exportSinemaListings(fakeDb(DSAR_SEED), "ana");
  assert.deepEqual(out.listings.map((l) => l.listingId).sort(), ["draft1", "live1"]);
  const live = out.listings.find((l) => l.listingId === "live1");
  assert.equal(live.contactEmail, "ana@example.test");
  assert.equal(live.stripeSubscriptionId, "sub_1");
});

test("DSAR erasure: unpaid listings deleted, paid listings reduced to a tombstone without personal data", async () => {
  const db = fakeDb(DSAR_SEED);
  const counts = await privacy.eraseSinemaListings(db, FV, "ana");
  assert.deepEqual(counts, { deleted: 1, tombstoned: 1 });
  assert.equal(db.docs.has("sinemaAdListings/draft1"), false);
  assert.equal(db.docs.has("sinemaAdListingPrivate/draft1"), false);
  const tomb = db.docs.get("sinemaAdListings/live1");
  assert.equal(tomb.status, "erased");
  assert.equal(tomb.ownerUid, undefined);
  assert.equal(JSON.stringify(tomb).includes("Ana"), false);
  assert.equal(tomb.licenceVersion, "sinema-ad-licence-2026-12");
  assert.equal(tomb.expireAt, 222);
  const privTomb = db.docs.get("sinemaAdListingPrivate/live1");
  assert.equal(privTomb.contactEmail, undefined);
  assert.equal(privTomb.cancelBillingRequired, true);
  assert.equal(db.docs.has("sinemaAdListings/other"), true);
});

test("screens: patron stepper and Master Admin review queue are wired and translated", () => {
  const ui = read("../floqr-sinema-listing.js");
  const portal = read("../patron-portal.html");
  const campaigns = read("../patron-ad-campaigns.js");
  const admin = read("../master-ad-management.js");
  const adminHtml = read("../master-admin.html");
  const adminApp = read("../master-admin-app.js");
  const sos = read("../sos2fa.js");
  const i18n = read("../floqr-i18n.js");
  const privacyHtml = read("../privacy.html");
  // Patron: one card, behind the server gate, calling only the listing callables.
  assert.match(portal, /id="sinemaListingCard"/);
  assert.match(portal, /floqr-sinema-listing\.js\?v=s3\.\d+\.\d+/);
  assert.match(campaigns, /FLOQRSinemaListing\.createListingManager/);
  for (const name of ["sinemaListingCatalog", "sinemaListingSave", "sinemaListingMine", "sinemaListingCheckout", "sinemaListingCancel"]) {
    assert.match(ui, new RegExp(`"${name}"`), name);
  }
  // Strict: only the current or a completed step can be opened, and server field errors are shown.
  assert.match(ui, /done\.includes\(step\) \|\| step === listing\.workflowStep/);
  assert.match(ui, /error\?\.details\?\.errors/);
  assert.match(ui, /data-error-for/);
  // Admin: SOS2FA panel, approve disabled until every check is ticked, reject needs a reason.
  assert.match(adminHtml, /<section id="sinemaListingQueue"/);
  assert.match(adminHtml, /data-panel="sinemaListingQueue"/);
  assert.match(adminApp, /"sinemaListingQueue"/);
  assert.match(sos, /"sinemaListingQueue"/);
  assert.match(admin, /"sinemaListingAdminQueue"/);
  assert.match(admin, /"sinemaListingReview"/);
  assert.match(admin, /approve\.disabled = !boxes\.every\(b => b\.checked\)/);
  // Every UI key exists in all 11 chrome languages.
  const keys = new Set([...ui.matchAll(/T\("(sinemalist\.[a-zA-Z0-9_.]+)"/g)].map((m) => m[1]));
  for (const prefix of ["status", "step", "err", "place", "surface", "cat", "excl", "appear", "kind"]) {
    assert.ok([...i18n.matchAll(new RegExp(`"sinemalist\\.${prefix}\\.`, "g"))].length >= 11, prefix);
  }
  for (const key of [...keys, "sinemalist.return.title", "master.sinemaListings", "pg.privacy.sinemaAdListings"]) {
    const count = i18n.split(`"${key}":`).length - 1;
    assert.equal(count, 11, `${key} in ${count} languages`);
  }
  assert.match(privacyHtml, /data-i18n="pg\.privacy\.sinemaAdListings"/);
});

/* ---------- payment safety (code review of #262) ---------- */

function readyListing(extra = {}) {
  let l = fresh("business");
  l = core.saveStep(l, "identity", IDENTITY, CTX, NOW).listing;
  l = core.saveStep(l, "stencil", { source: "capture", stencilTag: "golds_gym_dc", placementTypes: ["location"] }, CTX, NOW).listing;
  l = core.saveStep(l, "rules", RULES, CTX, NOW).listing;
  l = core.saveStep(l, "licences", LICENCES, CTX, NOW).listing;
  l = core.saveStep(l, "pricing", { feeModel: "appearance_pack", packs: [{ key: "location", count: 5 }] }, CTX, NOW).listing;
  return { ...l, ...extra };
}

test("checkout: an open session is reused, a completed one is refused, an expired one is replaced", () => {
  assert.equal(readyListing().readyForCheckout, true);
  assert.equal(core.checkoutPlan(readyListing(), null).action, "create");
  const waiting = readyListing({ status: "awaiting_payment", serviceOrderId: "order_1" });
  assert.deepEqual(core.checkoutPlan(waiting, { status: "open", url: "https://checkout.stripe.com/x" }), { action: "reuse", url: "https://checkout.stripe.com/x" });
  assert.deepEqual(core.checkoutPlan(waiting, { status: "complete" }), { action: "refuse", reason: "payment_processing" });
  assert.equal(core.checkoutPlan(waiting, { status: "expired" }).action, "create");
  assert.equal(core.checkoutPlan(readyListing({ status: "cancelled" }), null).action, "refuse");
});

test("cancel: an open session is expired first; a completed payment cannot be cancelled away", () => {
  assert.deepEqual(core.cancelPlan(readyListing(), null), { ok: true, expireSession: false });
  const waiting = readyListing({ status: "awaiting_payment", serviceOrderId: "order_1" });
  assert.deepEqual(core.cancelPlan(waiting, { status: "open" }), { ok: true, expireSession: true });
  assert.equal(core.cancelPlan(waiting, { status: "complete" }).ok, false);
  assert.equal(core.cancelPlan(readyListing({ status: "pending_approval" }), null).ok, false);
});

test("fulfillment: only the current order of an awaiting listing counts; anything else is a stray payment", () => {
  const waiting = readyListing({ status: "awaiting_payment", serviceOrderId: "order_2", paymentStatus: "unpaid" });
  assert.equal(core.fulfillmentDecision(waiting, "order_2"), "fulfill");
  assert.equal(core.fulfillmentDecision(waiting, "order_1"), "stray", "an older order paid after a retry");
  assert.equal(core.fulfillmentDecision({ ...waiting, status: "cancelled" }, "order_2"), "stray", "paid after cancel");
  assert.equal(core.fulfillmentDecision({ ...waiting, status: "pending_approval", paymentStatus: "paid" }, "order_2"), "already");
  assert.equal(core.fulfillmentDecision({ ...waiting, status: "pending_approval", paymentStatus: "paid" }, "order_3"), "stray", "a second paid order never overwrites the first");
});

test("functions: checkout claims the listing, cancel expires the session, stray payments are refunded, patron callables gated", () => {
  const fns = read("sinema-listing-functions.js");
  assert.match(fns, /core\.checkoutPlan\(listing, await currentSession\(listing\)\)/);
  assert.match(fns, /Checkout is already being opened/);
  assert.match(fns, /checkout\.sessions\.expire\(session\.id\)/);
  assert.match(fns, /core\.fulfillmentDecision\(listing, orderId\)/);
  assert.match(fns, /refundStrayPayment\(listingId, orderId, session\)/);
  assert.match(fns, /tx\.update\(ref, stepFields\)/);
  for (const name of ["sinemaListingCatalog", "sinemaListingSave", "sinemaListingMine", "sinemaListingCheckout", "sinemaListingCancel"]) {
    const body = fns.split(`exports.${name} = `)[1].split("exports.")[0];
    assert.match(body, /await assertSinema\(auth, request\)/, name);
  }
  assert.match(read("commerce-functions.js"), /sinemaResult\?\.strayPayment/);
});
