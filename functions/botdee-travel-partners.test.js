"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const travel = require("./botdee-travel-partners");
const featureCore = require("./feature-services-core");
const manifest = require("./botdee-upgrade-manifest");
const slots = require("./botdee-provider-slots");
const research = require("./botdee-research");

test("roomTravel is a beta test feature, off until a Master Admin enables it", () => {
  const row = featureCore.catalogEntry("roomTravel");
  assert.ok(row);
  assert.equal(row.IsFeatureEnabled, 0);
  assert.equal(row.IsTestFeature, 1);
  assert.ok(featureCore.BETA_ELIGIBLE_KEYS.includes("roomTravel"));
  const live = {key: "roomTravel", IsFeatureEnabled: 1, IsTestFeature: 1};
  assert.equal(featureCore.canAccessFeature(live, {isMasterAdmin: false, isBetaTester: false, betaFeatures: {}}), false);
  assert.equal(featureCore.canAccessFeature(live, {isMasterAdmin: false, isBetaTester: true, betaFeatures: {roomTravel: 1}}), true);
  const client = fs.readFileSync(path.join(__dirname, "..", "floqr-feature-services.js"), "utf8");
  assert.match(client, /key: "roomTravel"[^}]*IsFeatureEnabled: 0, IsTestFeature: 1/);
});

test("legal gate lists the travel partners, all blocked and mock-only; generic slot is gone", () => {
  const ids = manifest.PROVIDER_GATES.map(row => row.id);
  for (const id of ["duffel_flights", "liteapi_hotels", "viator_experiences", "expedia_rapid", "booking_demand", "priceline_ppn"]) {
    const row = manifest.PROVIDER_GATES.find(r => r.id === id);
    assert.ok(row, id);
    assert.equal(row.status, "blocked", id);
    assert.equal(row.mode, "mock_only", id);
  }
  assert.ok(!ids.includes("hotels_flights"));
  assert.equal(research.canonicalProviderId("hotels_flights"), "liteapi_hotels");
  assert.equal(research.mayCallProvider(research.gateMatrix({}), "duffel_flights"), false);
  const approvedNoEvidence = research.normalizeGate({id: "duffel_flights", status: "approved"});
  assert.equal(approvedNoEvidence.status, "blocked");
  assert.equal(approvedNoEvidence.liveVendorHttp, false);
});

test("beta partners have fill slots; filled slots still never call HTTP; secrets rejected", () => {
  for (const id of ["duffel_flights", "liteapi_hotels", "viator_experiences"]) {
    const row = slots.normalizeSlot({id, enabled: 1, legalEvidenceRef: "memo-1"}, {[slots.catalogRow(id).secretName]: "present"}, 1);
    assert.equal(row.slotReady, true, id);
    assert.equal(row.httpAllowed, false, id);
    assert.equal(row.mode, "mock_only", id);
  }
  assert.equal(slots.sanitizeSlotWrite({legalEvidenceRef: "duffel_test_abc123"}, "duffel_flights").error, "secret_value_rejected");
  assert.equal(slots.sanitizeSlotWrite({legalEvidenceRef: "sand_0123456789abcdef0123"}, "liteapi_hotels").error, "secret_value_rejected");
  assert.equal(slots.sanitizeSlotWrite({legalEvidenceRef: "0f8fad5b-d9cb-469f-a165-70867728950e"}, "viator_experiences").error, "secret_value_rejected");
  assert.equal(slots.sanitizeSlotWrite({legalEvidenceRef: "counsel-memo-viator-1"}, "viator_experiences").ok, true);
});

test("mock search: beta partner per kind, no HTTP, instant payment and no hold for flights/hotels", () => {
  const flights = travel.mockSearch({kind: "flight", city: "Milan", partySize: 3, backgroundFor: () => "bg-milan"});
  assert.equal(flights.ok, true);
  assert.equal(flights.httpCalled, false);
  assert.equal(flights.providerId, "duffel_flights");
  flights.offers.forEach(offer => {
    assert.equal(offer.instantPayment, true);
    assert.equal(offer.holdAllowed, false);
    assert.equal(offer.units, 3);
    assert.equal(offer.mock, true);
  });
  assert.equal(travel.mockSearch({kind: "hotel", city: "Milan"}).providerId, "liteapi_hotels");
  const exp = travel.mockSearch({kind: "experience", city: "Milan"});
  assert.equal(exp.providerId, "viator_experiences");
  assert.equal(exp.offers[0].instantPayment, false);
  assert.equal(travel.mockSearch({kind: "car", city: "Milan"}).error, "phase2_only");
  assert.equal(travel.mockSearch({kind: "vacation_rental", city: "Milan"}).error, "phase2_only");
  assert.equal(travel.mockSearch({kind: "hotel", city: ""}).error, "city_required");
  assert.equal(travel.mockSearch({kind: "spaceship", city: "Milan"}).error, "unknown_kind");
});

test("missing provider photo falls back to the city SMARTbackground", () => {
  const seen = [];
  const res = travel.mockSearch({kind: "hotel", city: "Milano Centrale", backgroundFor: tags => { seen.push(tags); return "bg-milan"; }});
  const photo = res.offers[0].photo;
  assert.equal(photo.source, "city_smartbackground");
  assert.equal(photo.cityTag, "milano-centrale");
  assert.equal(photo.backgroundId, "bg-milan");
  assert.deepEqual(travel.resolvePhoto("https://cdn.example/h.jpg", "Milan"), {source: "provider", url: "https://cdn.example/h.jpg"});
  assert.equal(travel.resolvePhoto("http://insecure/h.jpg", "Paris").source, "city_smartbackground");
});

test("order plan: one partner order per payer, partner charges, no markup, fee split, host last", () => {
  const offer = travel.mockSearch({kind: "flight", city: "Milan", partySize: 3}).offers[0];
  const plan = travel.orderPlan({
    offer,
    hostUid: "host",
    serviceFeeTotal: 10,
    payers: [{uid: "host", units: 1}, {uid: "g1", units: 1}, {uid: "g2", units: 1}]
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.floqrHoldsTravelMoney, false);
  assert.equal(plan.combinedPrice, false);
  assert.equal(plan.holdAllowed, false);
  assert.equal(plan.orders.length, 3);
  assert.equal(plan.orders[2].payerUid, "host");
  assert.equal(plan.orders[2].isHost, true);
  plan.orders.forEach(order => {
    assert.equal(order.partnerOrder.chargedBy, "airline");
    assert.equal(order.partnerOrder.markup, 0);
    assert.equal(order.partnerOrder.amount, offer.unitPrice);
  });
  const fees = plan.orders.map(o => o.floqrFee.amount);
  assert.equal(Math.round(fees.reduce((a, b) => a + b, 0) * 100), 1000);
  assert.equal(plan.orders[2].floqrFee.amount, 3.34);
  assert.equal(travel.orderPlan({offer, hostUid: "x", payers: [{uid: "g1", units: 3}]}).error, "host_must_be_a_payer");
  assert.equal(travel.orderPlan({offer, hostUid: "host", payers: [{uid: "host", units: 2}]}).error, "units_mismatch");
  assert.equal(travel.orderPlan({offer: {...offer, providerId: "priceline_ppn"}, hostUid: "host", payers: [{uid: "host", units: 3}]}).error, "partner_not_in_beta");
});

test("beta bundle is separate orders shown together, never one combined price", () => {
  const plan = travel.bundlePlan([{providerId: "duffel_flights"}, {providerId: "liteapi_hotels"}]);
  assert.equal(plan.ok, true);
  assert.equal(plan.packageSeller, null);
  assert.equal(plan.combinedPrice, false);
  assert.equal(plan.separateOrders, 2);
  assert.equal(travel.bundlePlan([{providerId: "duffel_flights"}]).error, "bundle_needs_two_items");
});

test("searchRoomTravel callable is exported and gated by botDee + roomTravel", () => {
  const index = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  assert.match(index, /searchRoomTravel: require\("\.\/botdee-travel-functions"\)\.searchRoomTravel/);
  const src = fs.readFileSync(path.join(__dirname, "botdee-travel-functions.js"), "utf8");
  assert.match(src, /assertFeatureAccess\(request\.auth, "botDee"/);
  assert.match(src, /assertFeatureAccess\(request\.auth, travel\.FEATURE_KEY/);
  assert.doesNotMatch(src, /fetch\(|https\.request|axios/);
});

test("Bugbot: multi-word cities reach the SMARTbackground resolver in every known spelling", () => {
  assert.deepEqual(travel.cityTags("Miami Beach"), ["miami-beach", "miami beach", "miami"]);
  assert.deepEqual(travel.cityTags("New York"), ["new-york", "new york", "new"]);
  assert.deepEqual(travel.cityTags("Milan"), ["milan"]);
  // Same rules as bot-dee-tools cityBackgroundIdFromPlaceTags.
  const resolver = tags => {
    const set = new Set(tags);
    if (set.has("miami") || set.has("miami beach")) return "bg-miami";
    if (set.has("new-york") || set.has("new york")) return "bg-new-york";
    return "";
  };
  assert.equal(travel.resolvePhoto("", "Miami Beach", resolver).backgroundId, "bg-miami");
  assert.equal(travel.resolvePhoto("", "New York", resolver).backgroundId, "bg-new-york");
});
