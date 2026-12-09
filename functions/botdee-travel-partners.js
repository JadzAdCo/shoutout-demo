/* BOT DEE Room travel partners — beta, feature key `roomTravel` (Features & Services, off by default).
   Pure helpers: partner catalog, MOCK search, per-payer order plans, bundle plans. No vendor HTTP here.
   Rules (Room logic boards 9, 11, 16 in the SMARTview Studio canvas):
   - The partner is the merchant of record. FLOQR never holds travel money and never marks up a fare.
   - FLOQR's Room service fee is a separate Stripe charge, divided equally between payers.
   - Flights, hotels and vacation rentals are instant payment: no hold.
   - One partner order per payer. A beta "bundle" is separate orders shown together, never one combined price.
   - If a provider sends no photo, the card uses the city's SMARTbackground.
   Wiring: docs/FEATURE-WIRING.md → "Room travel (beta)". Legal gate: docs/BOT-DEE-LEGAL-PROVIDER-GATE.md. */
"use strict";

const FEATURE_KEY = "roomTravel";

const KINDS = Object.freeze(["flight", "hotel", "experience", "vacation_rental", "car", "package"]);
const INSTANT_KINDS = Object.freeze(["flight", "hotel", "vacation_rental"]);

const TRAVEL_PARTNERS = Object.freeze([
  {
    id: "duffel_flights",
    partner: "Duffel",
    kinds: ["flight"],
    tier: "beta",
    merchantOfRecord: "airline",
    markupAllowed: false,
    orderUnit: "passenger",
    providesPhotos: false,
    betaMode: "mock_only",
    access: "Self-serve account with test mode."
  },
  {
    id: "liteapi_hotels",
    partner: "LiteAPI (Nuitee)",
    kinds: ["hotel"],
    tier: "beta",
    merchantOfRecord: "Nuitee",
    markupAllowed: false,
    orderUnit: "room",
    providesPhotos: true,
    betaMode: "mock_only",
    access: "Free account, sandbox key from Profile."
  },
  {
    id: "viator_experiences",
    partner: "Viator",
    kinds: ["experience"],
    tier: "beta",
    merchantOfRecord: "Viator",
    markupAllowed: false,
    orderUnit: "traveler",
    providesPhotos: true,
    betaMode: "mock_only",
    access: "Basic affiliate is instant (redirect). Full + Booking needs approval."
  },
  {
    id: "expedia_rapid",
    partner: "Expedia Rapid",
    kinds: ["hotel", "vacation_rental", "car"],
    tier: "phase2",
    merchantOfRecord: "Expedia or property",
    markupAllowed: false,
    orderUnit: "room",
    providesPhotos: true,
    betaMode: "not_available",
    access: "Partner application, reviewed case by case."
  },
  {
    id: "booking_demand",
    partner: "Booking.com Demand API",
    kinds: ["hotel", "car", "experience"],
    tier: "phase2",
    merchantOfRecord: "Booking.com",
    markupAllowed: false,
    orderUnit: "room",
    providesPhotos: true,
    betaMode: "not_available",
    access: "Managed Affiliate Partner approval."
  },
  {
    id: "priceline_ppn",
    partner: "Priceline Partner Network",
    kinds: ["hotel", "flight", "car", "package"],
    tier: "phase2",
    merchantOfRecord: "per partner agreement",
    markupAllowed: false,
    orderUnit: "booking",
    providesPhotos: true,
    betaMode: "not_available",
    access: "Partner agreement first."
  }
].map(row => Object.freeze({...row, kinds: Object.freeze(row.kinds.slice())})));

function partnerById(id) {
  return TRAVEL_PARTNERS.find(row => row.id === String(id || "").trim()) || null;
}

/** The beta partner for a kind, or null when the kind waits for Phase 2 (vacation_rental, car, package). */
function betaPartnerFor(kind) {
  return TRAVEL_PARTNERS.find(row => row.tier === "beta" && row.kinds.includes(kind)) || null;
}

function clip(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function citySlug(city) {
  return clip(city, 80).toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Tag spellings the city resolver knows: "miami beach", "miami-beach", "miami", "new york", "new-york". */
function cityTags(city) {
  const slug = citySlug(city);
  if (!slug) return [];
  const spaced = slug.replace(/-/g, " ");
  const first = slug.split("-")[0];
  return Array.from(new Set([slug, spaced, first].filter(Boolean)));
}

/** Provider photo if present; otherwise the city SMARTbackground (resolver injected by the callable). */
function resolvePhoto(photoUrl, city, backgroundFor) {
  const url = clip(photoUrl, 600);
  if (/^https:\/\//i.test(url)) return {source: "provider", url};
  const slug = citySlug(city);
  const id = typeof backgroundFor === "function" ? clip(backgroundFor(cityTags(city)), 80) : "";
  return {source: "city_smartbackground", cityTag: slug, backgroundId: id};
}

function money(n) {
  return Math.round(Number(n) * 100) / 100;
}

const MOCK_ROWS = Object.freeze({
  flight: [
    {ref: "mock-off-1", title: "Nonstop · economy", detail: "Depart 18:10 · arrive 08:05 +1", unitPrice: 612.4, photo: ""},
    {ref: "mock-off-2", title: "1 stop · economy", detail: "Depart 21:30 · arrive 14:20 +1", unitPrice: 488.9, photo: ""}
  ],
  hotel: [
    {ref: "mock-htl-1", title: "Boutique hotel · city centre", detail: "Free cancellation until 48 h before check-in", unitPrice: 284, photo: ""},
    {ref: "mock-htl-2", title: "Design hotel · near the station", detail: "Non-refundable rate", unitPrice: 219.5, photo: ""}
  ],
  experience: [
    {ref: "mock-exp-1", title: "Evening food tour", detail: "3 h · small group", unitPrice: 89, photo: ""},
    {ref: "mock-exp-2", title: "Skip-the-line landmark entry", detail: "Timed entry · mobile ticket", unitPrice: 45, photo: ""}
  ]
});

/** MOCK search. Never opens a vendor socket. Prices are placeholders labelled as mock. */
function mockSearch({kind, city, startDate, endDate, partySize, backgroundFor} = {}) {
  const k = KINDS.includes(kind) ? kind : "";
  if (!k) return {ok: false, error: "unknown_kind"};
  const partner = betaPartnerFor(k);
  if (!partner) {
    return {ok: false, error: "phase2_only", kind: k, note: "This kind waits for a Phase 2 partner (Expedia Rapid, Booking.com or Priceline)."};
  }
  const place = clip(city, 80);
  if (!place) return {ok: false, error: "city_required"};
  const party = Math.max(1, Math.min(20, Math.floor(Number(partySize) || 1)));
  const offers = (MOCK_ROWS[k] || []).map(row => ({
    offerRef: row.ref,
    providerId: partner.id,
    partner: partner.partner,
    kind: k,
    title: row.title,
    detail: row.detail,
    city: place,
    startDate: clip(startDate, 10),
    endDate: clip(endDate, 10),
    unitPrice: money(row.unitPrice),
    currency: "USD",
    units: party,
    total: money(row.unitPrice * party),
    instantPayment: INSTANT_KINDS.includes(k),
    holdAllowed: false,
    merchantOfRecord: partner.merchantOfRecord,
    photo: resolvePhoto(partner.providesPhotos ? row.photo : "", place, backgroundFor),
    mock: true
  }));
  return {ok: true, mode: "mock_only", httpCalled: false, featureKey: FEATURE_KEY, providerId: partner.id, kind: k, offers};
}

/**
 * One partner order per payer. `payers` = [{uid, units}] where units are seats/rooms/tickets this card pays.
 * serviceFeeTotal is the Room fee for this item (from Master Admin Room fees); split equally, charged by FLOQR via Stripe.
 */
function orderPlan({offer, payers, hostUid, serviceFeeTotal} = {}) {
  if (!offer || !offer.providerId) return {ok: false, error: "offer_required"};
  const partner = partnerById(offer.providerId);
  if (!partner || partner.tier !== "beta") return {ok: false, error: "partner_not_in_beta"};
  const list = (Array.isArray(payers) ? payers : [])
    .map(row => ({uid: clip(row?.uid, 128), units: Math.floor(Number(row?.units) || 0)}))
    .filter(row => row.uid && row.units > 0);
  if (!list.length) return {ok: false, error: "payers_required"};
  const host = clip(hostUid, 128);
  if (!host || !list.some(row => row.uid === host)) return {ok: false, error: "host_must_be_a_payer"};
  const unitsPaid = list.reduce((sum, row) => sum + row.units, 0);
  if (unitsPaid !== Number(offer.units)) return {ok: false, error: "units_mismatch", unitsPaid, unitsNeeded: Number(offer.units)};
  const feeTotal = Math.max(0, money(serviceFeeTotal || 0));
  const feeEach = money(feeTotal / list.length);
  const feeRemainder = money(feeTotal - feeEach * list.length);
  // Host pays last (Room rule): everyone else first, host's button unlocks when the rest have paid.
  const ordered = list.filter(row => row.uid !== host).concat(list.filter(row => row.uid === host));
  const orders = ordered.map((row, index) => {
    const isHost = row.uid === host;
    return {
      payerUid: row.uid,
      isHost,
      payOrder: index + 1,
      partnerOrder: {
        providerId: partner.id,
        offerRef: clip(offer.offerRef, 80),
        units: row.units,
        amount: money(Number(offer.unitPrice) * row.units),
        currency: clip(offer.currency || "USD", 3),
        chargedBy: partner.merchantOfRecord,
        markup: 0
      },
      floqrFee: {
        amount: money(feeEach + (isHost ? feeRemainder : 0)),
        chargedBy: "FLOQR (Stripe, separate charge)"
      },
      refundTo: "the card that paid this order"
    };
  });
  return {
    ok: true,
    mode: "mock_only",
    httpCalled: false,
    instantPayment: INSTANT_KINDS.includes(offer.kind),
    holdAllowed: false,
    floqrHoldsTravelMoney: false,
    combinedPrice: false,
    orders
  };
}

/** Beta bundle: separate partner orders shown together. No package seller, no combined price. */
function bundlePlan(items) {
  const rows = (Array.isArray(items) ? items : []).filter(row => row && row.providerId);
  if (rows.length < 2) return {ok: false, error: "bundle_needs_two_items"};
  const providers = Array.from(new Set(rows.map(row => row.providerId)));
  return {
    ok: true,
    mode: "mock_only",
    packageSeller: null,
    combinedPrice: false,
    separateOrders: rows.length,
    providers,
    note: "Shown together in the Room; each item is its own partner order. True packages wait for Priceline Partner Network (Phase 2)."
  };
}

module.exports = {
  FEATURE_KEY,
  KINDS,
  INSTANT_KINDS,
  TRAVEL_PARTNERS,
  partnerById,
  betaPartnerFor,
  citySlug,
  cityTags,
  resolvePhoto,
  mockSearch,
  orderPlan,
  bundlePlan
};
