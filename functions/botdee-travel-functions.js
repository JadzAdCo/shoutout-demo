/* Room travel beta — callable searchRoomTravel.
   Gates: Auth + botDee + roomTravel (Features & Services, IsTestFeature). MOCK ONLY: no Duffel / LiteAPI / Viator
   HTTP until each provider's legal gate has evidence AND a later PR implements the live adapter with owner review.
   No payment is taken here. Orders and fees are planned by botdee-travel-partners.js and stay mock.
   Wiring: docs/FEATURE-WIRING.md → "Room travel (beta)". */
"use strict";

const {onCall, HttpsError} = require("firebase-functions/v2/https");
const travel = require("./botdee-travel-partners");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");

const OPTS = {region: "us-central1", timeoutSeconds: 15, memory: "256MiB"};

function cityBackgroundFor(tags) {
  try {
    const tools = require("./bot-dee-tools");
    return typeof tools.cityBackgroundIdFromPlaceTags === "function" ? tools.cityBackgroundIdFromPlaceTags(tags) : "";
  } catch (_) {
    return "";
  }
}

async function assertTravelAccess(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to use the Room.");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  await audit.assertFeatureAccess(request.auth, travel.FEATURE_KEY, request);
  return request.auth.uid;
}

exports.searchRoomTravel = onCall(OPTS, async request => {
  await assertTravelAccess(request);
  const data = request.data || {};
  const result = travel.mockSearch({
    kind: String(data.kind || ""),
    city: data.city,
    startDate: data.startDate,
    endDate: data.endDate,
    partySize: data.partySize,
    backgroundFor: cityBackgroundFor
  });
  if (!result.ok && (result.error === "unknown_kind" || result.error === "city_required")) {
    throw new HttpsError("invalid-argument", result.error);
  }
  return result;
});

exports.__roomTravelHelpers = {assertTravelAccess, cityBackgroundFor};
