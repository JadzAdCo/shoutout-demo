/* Ad server (ADR docs/adr/0063-ad-server.md). The rules are in ./ad-server-core.js.
 *   adServer          POST /v1/ad/serve, POST /v1/ad/impression, GET /v1/ad/click
 *   copyAdCampaign    keeps the private adCampaigns record in step with spotAdCampaigns
 *   copyAdCampaigns   the same for every running campaign, hourly: fills it the first time and repairs a missed copy
 * It serves nothing until adControls/global lists a placement under serverPlacements. */
"use strict";

const admin = require("firebase-admin");
const {onRequest} = require("firebase-functions/v2/https");
const {onDocumentWritten} = require("firebase-functions/v2/firestore");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const core = require("./ad-server-core");
const {SERVABLE_STATUSES} = require("./ad-core");
const {trustedClientIp} = require("./trusted-client-ip");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue, Timestamp} = admin.firestore;
const AD_SIGNING_KEYS = defineSecret("AD_SIGNING_KEYS");

const HOUR_MS = 60 * 60 * 1000;
const CACHE_MS = 15 * 1000;
/* The same limits as recordAdEvent, so the old and new totals can be compared. */
const WINDOW_MS = {impression: 30 * 60 * 1000, click: 5 * 60 * 1000};
const THROTTLE_MS = 10 * 60 * 1000;
const THROTTLE_MAX = 120;
/* One counter takes about one write a second, so a busy campaign's hour is spread over a few. */
const SHARDS = 4;

/* ---------- campaigns ---------- */

async function copyCampaign(id) {
  await db.runTransaction(async tx => {
    const ad = await tx.get(db.collection("spotAdCampaigns").doc(id));
    const copy = db.collection("adCampaigns").doc(id);
    if (ad.exists) tx.set(copy, {...core.campaignRecord(ad.data()), copiedAtMs: Date.now()}, {merge: true});
    else tx.delete(copy);
  });
}

exports.copyAdCampaign = onDocumentWritten({region: "us-central1", memory: "256MiB", document: "spotAdCampaigns/{id}", retry: true}, event => copyCampaign(event.params.id));

exports.copyAdCampaigns = onSchedule({region: "us-central1", memory: "256MiB", schedule: "20 * * * *", timeZone: "Etc/UTC"}, async () => {
  const [running, copied] = await Promise.all([
    db.collection("spotAdCampaigns").where("status", "in", [...SERVABLE_STATUSES]).select().get(),
    db.collection("adCampaigns").where("status", "==", "active").select().get()
  ]);
  for (const id of new Set([...running.docs, ...copied.docs].map(doc => doc.id))) await copyCampaign(id);
});

let cached = {untilMs: 0, value: null};
/** Switches and running campaigns, read at most every 15 seconds. A failed read is not kept, and serves nothing. */
async function loadState(nowMs) {
  if (cached.untilMs > nowMs) return cached.value;
  const [controls, ads] = await Promise.all([
    db.collection("adControls").doc("global").get(),
    db.collection("adCampaigns").where("status", "==", "active").get()
  ]);
  cached = {untilMs: nowMs + CACHE_MS, value: {controls: controls.data() || null, ads: ads.docs.map(doc => ({...doc.data(), id: doc.id}))}};
  return cached.value;
}

/* ---------- requests ---------- */

/** The signed-in person, or null. A bad sign-in token is a visitor. */
async function signedInUid(req) {
  const token = String(req.headers.authorization || "").match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  return admin.auth().verifyIdToken(token).then(user => user.uid, () => null);
}

async function serve(req, res, keys) {
  const {slot, venueId} = req.body || {};
  if (!Object.hasOwn(core.SLOTS, String(slot))) return res.status(400).json({error: "Unknown slot."});
  const nowMs = Date.now();
  const {controls, ads} = await loadState(nowMs);
  if (!core.mayServe(controls, slot)) return res.status(204).end();
  const uid = await signedInUid(req);
  const profile = uid ? (await db.collection("users").doc(uid).get()).data() || null : null;
  if (String(profile?.residenceCountry || "").toUpperCase() === "CN") return res.status(204).end();
  const context = {slot, venueId: String(venueId || "").slice(0, 160), profile, personal: core.mayPersonalize(profile, {gpc: req.headers["sec-gpc"] === "1", nowMs}), nowMs};
  const ad = core.choose(ads, context);
  if (!ad) return res.status(204).end();
  const decision = core.newDecision(ad, context);
  return res.json({
    token: core.sign(decision, keys), expiresAtMs: decision.expiresAtMs, label: "Sponsored", campaignId: ad.id,
    title: ad.title, body: ad.body, badge: ad.badge, advertiser: ad.advertiser, callToAction: ad.callToAction,
    creativeType: ad.creativeType, image: ad.image, videoUrl: ad.videoUrl, hasLink: !!ad.destinationUrl
  });
}

/** Counts one view or click. False when this decision or this viewer was already counted, or the viewer sent too many. */
async function count(req, keys, decision, event, uid) {
  const nowMs = Date.now();
  // Only a keyed hash of the viewer is saved, for an hour at most. No address is.
  const viewer = uid || `${trustedClientIp({rawRequest: req})}|${String(req.headers["user-agent"] || "").slice(0, 300)}`;
  const keyOf = value => core.hmac(keys[0].secret, value).slice(0, 32);
  const seen = [`decision|${decision.id}|${event}`, `viewer|${decision.campaignId}|${viewer}|${event}|${Math.floor(nowMs / WINDOW_MS[event])}`]
    .map(value => db.collection("adEventDedupe").doc(keyOf(value)));
  const throttleRef = db.collection("adEventThrottle").doc(keyOf(`throttle|${viewer}`));
  const hour = new Date(nowMs).toISOString().slice(0, 13).replace(/\D/g, "");
  const shard = Math.floor(Math.random() * SHARDS);
  return db.runTransaction(async tx => {
    const [throttle, ...before] = await tx.getAll(throttleRef, ...seen);
    if (before.some(snap => snap.exists)) return false;
    const fresh = nowMs - (throttle.data()?.windowStartMs || 0) > THROTTLE_MS;
    const sent = fresh ? 0 : throttle.data().count;
    if (sent >= THROTTLE_MAX) return false;
    tx.set(throttleRef, {windowStartMs: fresh ? nowMs : throttle.data().windowStartMs, count: sent + 1, expireAt: Timestamp.fromMillis(nowMs + THROTTLE_MS)});
    seen.forEach(ref => tx.set(ref, {campaignId: decision.campaignId, event, expireAt: Timestamp.fromMillis(nowMs + HOUR_MS)}));
    tx.set(db.collection("adHourly").doc(`${decision.campaignId}_${decision.slot}_${hour}_${shard}`),
      {campaignId: decision.campaignId, slot: decision.slot, hour, [event === "click" ? "clicks" : "impressions"]: FieldValue.increment(1)}, {merge: true});
    return true;
  });
}

async function impression(req, res, keys) {
  const decision = core.verify(req.body?.token, keys);
  if (!decision || decision.expired) return res.status(400).json({error: "This ad was not chosen by FLOQR, or it expired."});
  const counted = await count(req, keys, decision, "impression", await signedInUid(req));
  return res.json({counted});
}

/** Someone who waited too long, or whose click can't be counted, still gets where the ad promised. */
async function click(req, res, keys) {
  const decision = core.verify(req.query.t, keys);
  const ad = decision && (await db.collection("adCampaigns").doc(decision.campaignId).get()).data();
  const url = decision ? core.clickUrl(ad, core.clickId(decision, keys)) : "";
  if (!url) return res.status(400).type("text/plain").send("This ad link no longer works.");
  if (!decision.expired) await count(req, keys, decision, "click", null).catch(error => console.warn("adServer click", error?.message || error));
  return res.set("Referrer-Policy", "no-referrer").redirect(302, url);
}

const ROUTES = {"POST /v1/ad/serve": serve, "POST /v1/ad/impression": impression, "GET /v1/ad/click": click};

exports.adServer = onRequest({
  region: "us-central1", memory: "256MiB", timeoutSeconds: 15, maxInstances: 20, secrets: [AD_SIGNING_KEYS],
  cors: require("./public-origin").knownOrigins().map(origin => new URL(origin).origin)
}, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const route = ROUTES[`${req.method} ${req.path.replace(/\/+$/, "")}`];
  if (!route) return res.status(404).json({error: "Not found."});
  const keys = core.parseKeys(AD_SIGNING_KEYS.value());
  if (!keys.length) return res.status(503).json({error: "The ad server has no signing key."});
  try {
    return await route(req, res, keys);
  } catch (error) {
    console.error("adServer", req.path, error?.message || error);
    return res.status(503).json({error: "Try again later."});
  }
});
