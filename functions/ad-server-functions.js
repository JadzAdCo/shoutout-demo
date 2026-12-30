/* Ad server (ADR docs/adr/0063-ad-server.md). The rules are in ./ad-server-core.js.
 *   adServer          POST /v1/ad/serve, POST /v1/ad/impression, GET /v1/ad/click
 *   copyAdCampaign    keeps the private adCampaigns record in step with spotAdCampaigns
 *   copyAdCampaigns   the same for every running campaign, hourly: fills it the first time and repairs a missed copy
 *   totalAdHours      hourly: days from hours, and a pause for each campaign that used up its budget
 *   setAdBudget, getAdCountComparison   Master Admin
 * It serves nothing until adControls/global lists a placement under serverPlacements. */
"use strict";

const admin = require("firebase-admin");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onDocumentWritten} = require("firebase-functions/v2/firestore");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const core = require("./ad-server-core");
const {SERVABLE_STATUSES} = require("./ad-core");
const {trustedClientIp} = require("./trusted-client-ip");
const {assertAdmin, auditRecord, appendChainedAudit, headRef} = require("./feature-services-functions").__featureServiceHelpers;

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue, Timestamp} = admin.firestore;
const AD_SIGNING_KEYS = defineSecret("AD_SIGNING_KEYS");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const HOURS_KEPT_MS = 35 * DAY_MS;
const COMPARE_DAYS = 14;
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

/* ---------- totals and budget ---------- */

/** "20261230" for a day, "2026123007" for an hour, in UTC. */
const dayKey = ms => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
const hourKey = ms => new Date(ms).toISOString().slice(0, 13).replace(/\D/g, "");

/** Works from the saved hours each time, so running twice or missing an hour changes nothing. */
exports.totalAdHours = onSchedule({region: "us-central1", memory: "256MiB", schedule: "5 * * * *", timeZone: "Etc/UTC"}, async () => {
  const hours = await db.collection("adHourly").where("hour", ">=", `${dayKey(Date.now() - DAY_MS)}00`).get();
  const days = core.addUp(hours.docs.map(doc => doc.data()), row => `${row.campaignId}_${row.hour.slice(0, 8)}`);
  for (const [key, total] of days) {
    const cut = key.lastIndexOf("_");
    await db.collection("adDaily").doc(key).set({campaignId: key.slice(0, cut), day: key.slice(cut + 1), ...total});
  }
  const budgeted = await db.collection("adCampaigns").where("budgetMicros", ">", 0).get();
  for (const doc of budgeted.docs) await checkBudget(doc.ref);
});

/** Pauses a campaign that used up its budget, and lets it run again when the budget was raised. */
async function checkBudget(ref) {
  const rows = await db.collection("adDaily").where("campaignId", "==", ref.id).get();
  const total = core.addUp(rows.docs.map(doc => doc.data()), () => "all").get("all");
  await db.runTransaction(async tx => {
    const ad = (await tx.get(ref)).data();
    if (!ad) return;
    const spent = core.spentMicros(ad, total);
    tx.set(ref, {spentMicros: spent, budgetPaused: ad.budgetMicros > 0 && spent >= ad.budgetMicros}, {merge: true});
  });
}

exports.setAdBudget = onCall({region: "us-central1", timeoutSeconds: 30, memory: "256MiB"}, async request => {
  const {sessionId} = await assertAdmin(request, "ad.budget");
  const id = String(request.data?.campaignId || "");
  const reason = String(request.data?.reason || "").trim();
  const next = core.budgetOf(request.data);
  if (next.error) throw new HttpsError("invalid-argument", next.error);
  if (reason.length < 8) throw new HttpsError("invalid-argument", "Give a reason of at least 8 characters.");
  if (!/^[^/]{1,160}$/.test(id)) throw new HttpsError("invalid-argument", "Unknown campaign.");
  const ref = db.collection("adCampaigns").doc(id);
  await db.runTransaction(async tx => {
    const [head, ad] = await tx.getAll(headRef(), ref);
    if (!ad.exists) throw new HttpsError("not-found", "Unknown campaign.");
    const {pricing = null, budgetMicros = 0} = ad.data();
    tx.set(ref, next, {merge: true});
    appendChainedAudit(tx, head, auditRecord(request, {eventType: "ad.budget", target: {type: "adCampaign", id}, before: {pricing, budgetMicros}, after: next, reason, sessionId, nowMs: Date.now()}));
  });
  await checkBudget(ref);
  return next;
});

/** Today's counter beside the server's, day by day. Packaged FLOQR ads are left out, because the server doesn't count them. */
exports.getAdCountComparison = onCall({region: "us-central1", timeoutSeconds: 30, memory: "256MiB"}, async request => {
  await assertAdmin(request, "ad.compare");
  const since = dayKey(Date.now() - COMPARE_DAYS * DAY_MS);
  const [pageRows, serverRows] = await Promise.all(["adStatsDaily", "adDaily"].map(async name => (await db.collection(name).where("day", ">=", since).get()).docs.map(doc => doc.data())));
  const page = core.addUp(pageRows.filter(row => row.packaged !== true), row => row.day);
  const ours = core.addUp(serverRows, row => row.day);
  const none = {impressions: 0, clicks: 0};
  return {days: [...new Set([...page.keys(), ...ours.keys()])].sort().reverse().map(day => ({day, page: page.get(day) || none, server: ours.get(day) || none}))};
});

/* ---------- requests ---------- */

/** The signed-in person, or null. A bad sign-in token is a visitor. */
async function signedInUid(req) {
  const token = String(req.headers.authorization || "").match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  return admin.auth().verifyIdToken(token).then(user => user.uid, () => null);
}

async function serve(req, res, keys) {
  const {slot, venueId, shown} = req.body || {};
  if (!Object.hasOwn(core.SLOTS, String(slot))) return res.status(400).json({error: "Unknown slot."});
  const nowMs = Date.now();
  const {controls, ads} = await loadState(nowMs);
  const compare = typeof shown === "string";
  if (!(compare ? core.mayCompare : core.mayServe)(controls, slot)) return res.status(204).end();
  const uid = await signedInUid(req);
  const profile = uid ? (await db.collection("users").doc(uid).get()).data() || null : null;
  if (String(profile?.residenceCountry || "").toUpperCase() === "CN") return res.status(204).end();
  const context = {slot, venueId: String(venueId || "").slice(0, 160), profile, personal: core.mayPersonalize(profile, {gpc: req.headers["sec-gpc"] === "1", nowMs}), nowMs};
  const seen = compare ? ads.find(row => row.id === shown) : null;
  const ad = compare ? (seen && core.score(seen, {...context, venueId: seen.venueId}) > 0 ? seen : null) : core.choose(ads, context);
  if (!ad) return res.status(204).end();
  const decision = {...core.newDecision(ad, context), ...(compare ? {compare} : {})};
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
  const hour = hourKey(nowMs);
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
      {campaignId: decision.campaignId, slot: decision.slot, hour, [event === "click" ? "clicks" : "impressions"]: FieldValue.increment(1),
        expireAt: Timestamp.fromMillis(nowMs + HOURS_KEPT_MS)}, {merge: true});
    return true;
  });
}

async function impression(req, res, keys) {
  const decision = core.verify(req.body?.token, keys);
  if (!decision || decision.expired) return res.status(400).json({error: "This ad was not chosen by FLOQR, or it expired."});
  // While both counters run, the page opens the advertiser's link itself and reports the click here.
  const event = decision.compare && req.body.event === "click" ? "click" : "impression";
  const counted = await count(req, keys, decision, event, await signedInUid(req));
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
