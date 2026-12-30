/* Event tracking: the one way out to Twilio Segment (ADR docs/adr/0054-event-tracking.md).
 * An event leaves only if all of these hold:
 *   1. trackingSettings/global has on: true and does not list the event under blockedEvents.
 *   2. The person is 18 or over and said yes (My Privacy, or the question on Search). A patron who confirmed they live in
 *      the US is counted until they say no. For everyone else, visitors included, no answer means no.
 *   3. Every field is on the list below. There are no free-text fields; anything else is removed.
 * trackingIds/{uid}   a random id Segment sees instead of the account id. Deleting it cuts the link for good.
 * adClicks/{id}       which Google, Meta, Microsoft or TikTok ad brought a patron here, if they agreed to that. */
"use strict";

const crypto = require("crypto");
const age = require("./age-gate-core");

const DAY_MS = 24 * 60 * 60 * 1000;
const ID_KEEP_MS = 395 * DAY_MS;
const CLICK_KEEP_MS = 90 * DAY_MS;
const SETTINGS_MS = 60 * 1000;
const SEGMENT_URL = "https://api.segment.io/v1/batch";
const NO_KEY = "not-configured";

const oneOf = (...values) => value => values.includes(value);
const matches = pattern => value => typeof value === "string" && pattern.test(value);
const whole = (min, max) => value => Number.isInteger(value) && value >= min && value <= max;
const yesNo = value => typeof value === "boolean";
// An id needs a letter, so a bare phone number can't pass as one.
const id = matches(/^(?=.*[A-Za-z])[A-Za-z0-9_-]{4,80}$/);
const slug = matches(/^(?=.*[a-z])[a-z0-9-]{2,60}$/);
const lang = matches(/^[a-z]{2,3}(-[A-Za-z]{2,4})?$/);

const PAGES = Object.freeze({index: "home", "patron-portal": "patron-portal", translate: "translate", vip: "vip", pickup: "pickup", rydr: "rydr"});

/** Every event and field FloqR may send. browser: a page may send it; the rest come from the server. */
const EVENTS = Object.freeze({
  "Page Viewed": {
    browser: true, required: ["route"],
    fields: {route: oneOf(...Object.values(PAGES)), referrer_type: oneOf("direct", "search", "social", "freeshoutouts", "floqr", "ad", "other"), has_ad_click: yesNo}
  },
  "Event Searched": {
    browser: true, required: ["query_type", "result_count_bucket"],
    fields: {query_type: oneOf("event", "venue"), result_count_bucket: oneOf("0", "1_5", "6_20", "over_20")}
  },
  "Translation Session Completed": {
    required: ["source_language", "target_language", "duration_bucket"],
    fields: {source_language: lang, target_language: lang, duration_bucket: oneOf("under_30s", "30s_2m", "2m_10m", "over_10m"), turn_count: whole(0, 500), participant_count: whole(1, 50)}
  },
  "Shoutout Created": {
    required: ["template", "is_paid"],
    fields: {template: slug, is_paid: yesNo, venue_id: id}
  },
  "VIP Reservation Completed": {
    required: ["venue_id", "value", "currency", "is_test"],
    fields: {
      venue_id: id, value: value => typeof value === "number" && value > 0 && value <= 1000000, currency: matches(/^[A-Z]{3}$/),
      lead_time_bucket: oneOf("same_day", "1_7d", "over_7d"), click_id: id, is_test: yesNo
    }
  },
  "Rydr Requested": {required: ["is_simulated"], fields: {is_simulated: yesNo, venue_id: id}},
  // A count for a city and an hour. No person, pair or venue; below ten it is not sent.
  "Mingl Connection Initiated": {
    noPerson: true, required: ["city", "hour_start", "connection_count"],
    fields: {city: slug, hour_start: matches(/^\d{4}-\d{2}-\d{2}T\d{2}:00:00Z$/), connection_count: whole(10, 1000000)}
  }
});

/** The parameter each ad network adds to a link. */
const AD_CLICK_PARAMS = Object.freeze({gclid: "google", gbraid: "google", wbraid: "google", fbclid: "meta", msclkid: "microsoft", ttclid: "tiktok"});

/* Kept a day, apart from the account: a US patron was asked in Europe and has not answered, so the bookings and ShoutOuts
 * the server reads by itself wait too. Gone at the next page opened outside Europe. */
const PAUSE_KEEP_MS = 24 * 60 * 60 * 1000;
const pauseId = uid => `pause_${uid}`;

const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const bucket = (value, steps, last) => (steps.find(([max]) => value <= max) || [0, last])[1];

/** Keeps the listed fields. {properties, dropped} or {bad: field}. */
function clean(event, input = {}) {
  const spec = EVENTS[event];
  const properties = {};
  for (const [field, ok] of Object.entries(spec.fields)) {
    if (input[field] === undefined || input[field] === null) continue;
    if (ok(input[field])) properties[field] = input[field];
    else if (spec.required.includes(field)) return {bad: field};
  }
  const missing = spec.required.find(field => !(field in properties));
  return missing ? {bad: missing} : {properties, dropped: Object.keys(input).filter(field => !(field in properties))};
}

/** May this patron's activity be measured, and may FloqR remember the ad that brought them? */
/* europe: is the page's connection in Europe? null means the page didn't say; undefined means no page is involved.
 * Someone in Europe is asked first, whatever country they live in. A trip never marks the account, and the US rule
 * is back once they are (owner, Dec 30 2026). See consentOf for the records the server reads by itself. */
function patronConsent(profile, {gpc = false, nowMs = Date.now(), europe} = {}) {
  const row = profile || {};
  const no = reason => ({analytics: false, ads: false, reason});
  // Only the country the patron confirmed counts here. countryCode may be a guess.
  const home = row.residenceConfirmedAtMs > 0 ? row.residenceCountry : "";
  if (row.deletedAt || home === "CN" || age.countryOf(row) === "CN") return no("blocked");
  if (!age.check(row, 18, nowMs).allowed) return no("age");
  const us = home === "US" && europe !== true;
  if (us && europe === null && typeof row.analyticsConsent !== "boolean") return no("connection");
  const adsYes = typeof row.dataSharingConsent === "boolean" ? row.dataSharingConsent : us && row.analyticsConsent !== false;
  const ads = adsYes && row.doNotSellOrShare !== true && !gpc;
  if (typeof row.analyticsConsent !== "boolean") return {analytics: us, ads, reason: us ? "" : home ? "unanswered" : "country"};
  return {analytics: row.analyticsConsent, ads, reason: row.analyticsConsent ? "" : "no"};
}

/** A visitor who is not signed in answers on the page; the question itself says 18 or over. */
function visitorConsent(visitor) {
  if (visitor?.analytics !== true || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(visitor.id || "")) return {analytics: false, ads: false, reason: "unanswered"};
  return {analytics: true, ads: visitor.ads === true && visitor.gpc !== true, reason: ""};
}

function createTracker({db, writeKey, fetchImpl = fetch, now = Date.now, log = console}) {
  let cached = {at: 0, value: null};

  async function settings() {
    if (cached.value && now() - cached.at < SETTINGS_MS) return cached.value;
    const snap = await db.collection("trackingSettings").doc("global").get();
    const row = snap.exists ? snap.data() : {};
    cached = {at: now(), value: {on: row.on === true, blockedEvents: Array.isArray(row.blockedEvents) ? row.blockedEvents : []}};
    return cached.value;
  }

  const profileOf = async uid => {
    const snap = await db.collection("users").doc(uid).get();
    return snap.exists ? snap.data() : null;
  };

  /** The random id for a patron, made once and replaced after 13 months. */
  async function segmentId(uid) {
    const ref = db.collection("trackingIds").doc(uid);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      const row = snap.exists ? snap.data() : null;
      if (row && row.expireAtMs > now()) return row.segmentId;
      const expireAtMs = now() + ID_KEEP_MS;
      const segmentIdNew = `fq_${crypto.randomBytes(16).toString("hex")}`;
      tx.set(ref, {segmentId: segmentIdNew, expireAtMs, expireAt: new Date(expireAtMs)});
      return segmentIdNew;
    });
  }

  /** The latest ad click a patron let FloqR remember, for the sale it may have led to. */
  async function latestClick(uid) {
    const snap = await db.collection("adClicks").where("uid", "==", uid).limit(50).get();
    const rows = snap.docs.map(doc => ({id: doc.id, ...doc.data()})).filter(row => row.expireAt && now() - row.clickedAtMs < CLICK_KEEP_MS);
    return rows.sort((a, b) => b.clickedAtMs - a.clickedAtMs)[0]?.id;
  }

  async function send(message) {
    const res = await fetchImpl(SEGMENT_URL, {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: {"content-type": "application/json", authorization: `Basic ${Buffer.from(`${writeKey()}:`).toString("base64")}`},
      body: JSON.stringify({batch: [message]})
    });
    // A 400 will never pass on a retry. Anything else may.
    if (res.status === 400) log.warn("tracking: Segment refused an event", {event: message.event});
    else if (!res.ok) throw new Error(`Segment answered ${res.status}`);
    return res.ok;
  }

  async function consentOf(uid, {gpc, europe}) {
    const row = await profileOf(uid);
    const consent = patronConsent(row, {gpc, europe, nowMs: now()});
    // Only the US default depends on the connection; an answer of the patron's own holds everywhere.
    if (row?.residenceCountry !== "US" || typeof row.analyticsConsent === "boolean") return consent;
    const pause = db.collection("trackingIds").doc(pauseId(uid));
    if (europe === true && consent.reason === "unanswered") await pause.set({expireAt: new Date(now() + PAUSE_KEEP_MS), expireAtMs: now() + PAUSE_KEEP_MS});
    else if (europe === false) await pause.delete();
    else if (europe === undefined && consent.analytics) {
      const snap = await pause.get();
      if (snap.exists && snap.data().expireAtMs > now()) return patronConsent(row, {gpc, europe: true, nowMs: now()});
    }
    return consent;
  }

  /**
   * One event, for a patron ({uid}), a visitor ({visitor}) or nobody (noPerson events).
   * key makes a resend recognizable: the same key is counted once. withClick adds the ad click behind a sale.
   */
  async function track({event, properties, uid, visitor, gpc, europe, key, atMs = now(), withClick = false}) {
    const spec = Object.hasOwn(EVENTS, event) ? EVENTS[event] : null;
    if (!spec) return {sent: false, reason: "unknown_event"};
    const flags = await settings();
    if (!flags.on || flags.blockedEvents.includes(event) || !writeKey() || writeKey() === NO_KEY) return {sent: false, reason: "off"};

    let consent = {analytics: true, ads: false};
    if (!spec.noPerson) {
      consent = uid ? await consentOf(uid, {gpc, europe}) : visitorConsent(visitor);
      if (!consent.analytics) return {sent: false, reason: consent.reason};
    }
    const input = {...properties};
    if (withClick && uid && consent.ads) input.click_id = await latestClick(uid);
    const {bad, properties: fields, dropped} = clean(event, input);
    if (bad) {
      log.warn("tracking: event refused", {event, field: bad});
      return {sent: false, reason: "refused"};
    }
    if (dropped.some(field => input[field] !== undefined && input[field] !== null)) log.warn("tracking: fields removed", {event, fields: dropped.map(field => field.slice(0, 40)).slice(0, 10)});

    const who = spec.noPerson ? {anonymousId: "floqr-city-counts"} : uid ? {userId: await segmentId(uid)} : {anonymousId: visitor.id};
    const sent = await send({
      type: "track", event, ...who,
      messageId: `fq-${key ? hash(`${event}:${key}`).slice(0, 40) : crypto.randomUUID()}`,
      timestamp: new Date(atMs).toISOString(),
      // 0.0.0.0 stands in for an address, so none is filled in.
      context: {ip: "0.0.0.0", consent: {categoryPreferences: {Analytics: consent.analytics, Advertising: consent.ads}}},
      properties: {...fields, schema_version: 1}
    });
    return {sent, reason: sent ? "" : "refused"};
  }

  /** Remembers which ad brought a patron here, if they agreed to that. */
  async function saveClick({uid, param, value, gpc, europe}) {
    if (!Object.hasOwn(AD_CLICK_PARAMS, param) || !/^[A-Za-z0-9_.-]{10,500}$/.test(value || "")) return {saved: false, reason: "refused"};
    if (!(await settings()).on) return {saved: false, reason: "off"};
    const consent = await consentOf(uid, {gpc, europe});
    if (!consent.ads) return {saved: false, reason: consent.reason === "connection" ? "connection" : "no"};
    const ref = db.collection("adClicks").doc(`clk_${hash(`${uid}:${param}:${value}`).slice(0, 32)}`);
    if ((await ref.get()).exists) return {saved: true};
    await ref.set({uid, network: AD_CLICK_PARAMS[param], param, value, clickedAtMs: now(), expireAt: new Date(now() + CLICK_KEEP_MS)});
    return {saved: true};
  }

  return {track, saveClick};
}

/* ---------- what each saved record becomes ---------- */

function fromShoutout(row) {
  if (!row.submittedByUid || ["draft", "saved"].includes(row.status)) return null;
  return {
    event: "Shoutout Created", uid: row.submittedByUid,
    properties: {
      // A template name is one word. Anything else could be typed text, so it is not passed on.
      template: /^[A-Za-z][A-Za-z0-9]{1,40}$/.test(row.template || "") ? row.template.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase() : "other",
      is_paid: Number(row.priceCents || 0) > 0 || row.paymentStatus === "paid", venue_id: row.clubLocationId || undefined
    }
  };
}

/** Only a booking the patron paid for. Tables without a deposit and tables the club books itself are not sales. */
function fromReservation(row) {
  const cents = Number(row.amounts?.chargedCents || 0);
  if (!row.patronUid || row.bookedByType !== "patron" || Number(row.paymentConfirmed) !== 1 || !(cents > 0)) return null;
  const nightMs = Date.parse(`${row.night}T00:00:00Z`);
  const days = Math.max(0, Math.ceil((nightMs - Number(row.createdAtMs)) / DAY_MS));
  return {
    event: "VIP Reservation Completed", uid: row.patronUid, withClick: true,
    properties: {
      venue_id: row.clubLocationId, value: cents / 100, currency: String(row.amounts?.currency || "").toUpperCase(),
      lead_time_bucket: Number.isFinite(days) ? bucket(days, [[0, "same_day"], [7, "1_7d"]], "over_7d") : undefined,
      is_test: String(row.stripe?.checkoutSessionId || "").startsWith("cs_test_")
    }
  };
}

function fromRide(row) {
  if (!row.ownerUid) return null;
  return {event: "Rydr Requested", uid: row.ownerUid, properties: {is_simulated: row.simulation === true, venue_id: row.clubLocationId || undefined}};
}

/** A Translate room that just ended, told for its host. Lengths and languages only. */
function fromTranslateRoom(before, after) {
  if (before.status === "ended" || after.status !== "ended" || !after.hostUid || !(Number(after.turnCount) > 0)) return null;
  // The guest may have left just before the host, so look at who was there before the end too.
  const members = {...before.members, ...after.members};
  const host = members[after.hostUid]?.hearLanguage;
  const guests = Object.entries(members).filter(([uid]) => uid !== after.hostUid);
  const other = guests.map(([, member]) => member.hearLanguage).find(language => language && language !== host);
  if (!host || !other) return null;
  const seconds = Math.max(0, (Number(after.endedAtMs) - Number(after.createdAtMs)) / 1000);
  return {
    event: "Translation Session Completed", uid: after.hostUid,
    properties: {
      source_language: host, target_language: other, duration_bucket: bucket(seconds, [[30, "under_30s"], [120, "30s_2m"], [600, "2m_10m"]], "over_10m"),
      turn_count: Math.min(500, Number(after.turnCount)), participant_count: Math.min(50, guests.length + 1)
    }
  };
}

/** One row per city with ten or more new connections in the hour. */
function minglCounts(cities, hourStartMs) {
  const counts = new Map();
  for (const city of cities) {
    const key = String(city || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  }
  const hour = `${new Date(hourStartMs).toISOString().slice(0, 13)}:00:00Z`;
  return [...counts].filter(([, count]) => count >= 10).map(([city, count]) => (
    {event: "Mingl Connection Initiated", key: `${city}:${hour}`, properties: {city, hour_start: hour, connection_count: count}}
  ));
}

/* ---------- My Privacy: download and delete ---------- */

async function clicksOf(db, uid) {
  return (await db.collection("adClicks").where("uid", "==", uid).limit(500).get()).docs;
}

async function exportTracking(db, uid) {
  const idSnap = await db.collection("trackingIds").doc(uid).get();
  const pause = await db.collection("trackingIds").doc(pauseId(uid)).get();
  return {segmentId: idSnap.exists ? idSnap.data().segmentId : "", pausedUntilMs: pause.exists ? pause.data().expireAtMs : null, adClicks: (await clicksOf(db, uid)).map(doc => ({id: doc.id, ...doc.data()}))};
}

/** Without trackingIds nobody can tell which Segment events were this person's. */
async function eraseTracking(db, uid) {
  await db.collection("trackingIds").doc(uid).delete();
  await db.collection("trackingIds").doc(pauseId(uid)).delete();
  let adClicks = 0;
  for (let docs = await clicksOf(db, uid); docs.length; docs = await clicksOf(db, uid)) {
    await Promise.all(docs.map(doc => doc.ref.delete()));
    adClicks += docs.length;
  }
  return {adClicks};
}

module.exports = {
  EVENTS, NO_KEY, PAGES, AD_CLICK_PARAMS, clean, patronConsent, visitorConsent, createTracker,
  fromShoutout, fromReservation, fromRide, fromTranslateRoom, minglCounts, exportTracking, eraseTracking
};
