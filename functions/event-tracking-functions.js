/* Event tracking wiring (ADR docs/adr/0054-event-tracking.md). The rules are in ./event-tracking.js.
 *   trackEvent                    page views and searches, from the page
 *   saveAdClick                   the ad that brought a patron here
 *   trackShoutoutCreated, trackVipPaid, trackRideRequested, trackTranslateEnded   from the saved record, so a page can't fake them
 *   trackMinglHourly              city counts */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onDocumentCreated, onDocumentUpdated} = require("firebase-functions/v2/firestore");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const core = require("./event-tracking");
const {trustedClientIp} = require("./trusted-client-ip");

if (!admin.apps.length) admin.initializeApp();
const SEGMENT_WRITE_KEY = defineSecret("SEGMENT_WRITE_KEY");
const OPTS = {region: "us-central1", memory: "256MiB", timeoutSeconds: 30, maxInstances: 5, secrets: [SEGMENT_WRITE_KEY]};
const HOUR_MS = 60 * 60 * 1000;
const RETRY_FOR_MS = 24 * HOUR_MS;

let tracker = null;
const getTracker = () => (tracker = tracker || core.createTracker({db: admin.firestore(), writeKey: () => SEGMENT_WRITE_KEY.value()}));

/* At most 60 calls in 10 minutes from one address. Kept in memory only, so no address is stored. */
const WINDOW_MS = 10 * 60 * 1000;
let calls = {at: 0, counts: new Map()};
function assertNotFlooding(request) {
  if (Date.now() - calls.at > WINDOW_MS) calls = {at: Date.now(), counts: new Map()};
  const from = trustedClientIp(request) || "unknown";
  const count = (calls.counts.get(from) || 0) + 1;
  calls.counts.set(from, count);
  if (count > 60) throw new HttpsError("resource-exhausted", "Too many events.");
}

/** true or false from the page; null if it did not say, so the patron rule can ask for it. */
const fromPage = europe => (typeof europe === "boolean" ? europe : null);

exports.trackEvent = onCall(OPTS, async request => {
  assertNotFlooding(request);
  const {event, properties, visitor, gpc, europe} = request.data || {};
  if (!Object.hasOwn(core.EVENTS, String(event)) || !core.EVENTS[event].browser) throw new HttpsError("invalid-argument", "Unknown event.");
  try {
    return await getTracker().track({event, properties: properties && typeof properties === "object" ? properties : {}, uid: request.auth?.uid, visitor, gpc: gpc === true, europe: fromPage(europe)});
  } catch (error) {
    console.warn("trackEvent", error?.message || error);
    return {sent: false, reason: "failed"};
  }
});

exports.saveAdClick = onCall(OPTS, async request => {
  assertNotFlooding(request);
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in first.");
  const {param, value, gpc, europe} = request.data || {};
  return getTracker().saveClick({uid: request.auth.uid, param: String(param), value: String(value), gpc: gpc === true, europe: fromPage(europe)});
});

/** Sends what a saved record became. A failed send is tried again for a day; the key keeps it from counting twice. */
async function sendRecord(event, made) {
  const atMs = Date.parse(event.time);
  if (!made || Date.now() - atMs > RETRY_FOR_MS) return;
  await getTracker().track({...made, key: event.document, atMs});
}
const TRIGGER = {...OPTS, retry: true};
const created = (document, make) => onDocumentCreated({...TRIGGER, document}, event => (event.data ? sendRecord(event, make(event.data.data())) : null));

exports.trackShoutoutCreated = created("shoutouts/{id}", core.fromShoutout);
exports.trackVipPaid = created("vipReservations/{id}", core.fromReservation);
exports.trackRideRequested = created("pickupRequests/{id}", core.fromRide);
exports.trackTranslateEnded = onDocumentUpdated({...TRIGGER, document: "translateRooms/{id}"},
  event => sendRecord(event, core.fromTranslateRoom(event.data.before.data(), event.data.after.data())));

exports.trackMinglHourly = onSchedule({...OPTS, schedule: "10 * * * *", timeZone: "Etc/UTC"}, async () => {
  const db = admin.firestore();
  const settings = await db.collection("trackingSettings").doc("global").get();
  if (settings.data()?.on !== true) return;
  const end = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  const start = end - HOUR_MS;
  const rows = (await db.collection("minglConnections").where("createdAt", ">=", new Date(start)).where("createdAt", "<", new Date(end)).select("requestedBy").limit(2000).get()).docs;
  const uids = rows.map(doc => doc.data().requestedBy).filter(Boolean);
  if (uids.length < 10) return;
  const profiles = await db.getAll(...[...new Set(uids)].map(uid => db.collection("users").doc(uid)), {fieldMask: ["city"]});
  const cityOf = new Map(profiles.map(snap => [snap.id, snap.data()?.city]));
  for (const row of core.minglCounts(uids.map(uid => cityOf.get(uid)), start)) await getTracker().track({...row, atMs: start});
});
