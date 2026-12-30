/* Ad server: which ad fills a slot, and the signed decision that proves FLOQR chose it. Pure logic (ADR docs/adr/0063-ad-server.md).
 * I/O: ./ad-server-functions.js. The choosing rules follow ad-campaigns.js in the browser; ad-server.test.js compares the two. */
"use strict";

const crypto = require("node:crypto");
const {SERVABLE_STATUSES, PAID_STATUSES} = require("./ad-core");

/** Ad slots in the app, and the switch each belongs to (Master Admin → Ads → Switches). */
const SLOTS = Object.freeze({
  default: "search", clubs: "search", events: "search", lounges: "search", "lounge-club": "search", "beach-clubs": "search",
  shoutout: "shoutout", mingl: "mingl", "mingl-gist": "mingl", rydr: "rydr", translate: "translate", "translate-lobby": "translate"
});
const DECISION_MS = 15 * 60 * 1000;
const NEVER = -999;

const list = value => (Array.isArray(value) ? value : []);
const plain = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const tags = value => [value].flat(3).join(",").split(/[,;|/]+/).map(plain).filter(Boolean);
const overlaps = (wanted, have) => wanted.filter(tag => have.some(value => value.includes(tag) || tag.includes(value)));

function httpsUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
  } catch (_) {
    return "";
  }
}

/* ---------- the private campaign record ---------- */

/** adCampaigns/{id} from spotAdCampaigns/{id}. No poster, email or payment detail. Budget fields are not listed, so a copy never resets them. */
function campaignRecord(ad = {}) {
  return {
    status: SERVABLE_STATUSES.includes(ad.status) ? "active" : ad.status === "paused" ? "paused" : "off",
    title: String(ad.title || ""), body: String(ad.body || ""), badge: String(ad.badge || "Sponsored"), advertiser: String(ad.advertiser || ""),
    callToAction: String(ad.cta || ad.callToAction || "Learn more"),
    creativeType: ad.creativeType === "video" ? "video" : "image",
    image: httpsUrl(ad.image || ad.imageUrl), videoUrl: httpsUrl(ad.videoUrl), destinationUrl: httpsUrl(ad.sourceUrl || ad.linkUrl),
    placementType: String(ad.placementType || ""), slots: list(ad.slots).filter(slot => Object.hasOwn(SLOTS, slot)),
    venueOnly: ad.venueOnly === true, venueId: String(ad.clubLocationId || ""),
    minimumAge: Number(ad.minimumAge) || 0, maximumAge: Number(ad.maximumAge) || 0, genders: list(ad.genders).map(plain).filter(Boolean),
    targetMode: ad.targetMode === "targeted" ? "targeted" : "all", targetTags: tags(ad.targetTags || []),
    requiredTargetGroups: list(ad.requiredTargetGroups).map(group => ({fields: list(group?.fields).map(String), tags: tags(group?.tags || [])})),
    startsAtMs: Number(ad.startsAtMs || ad.proposedStartsAtMs) || 0, endsAtMs: Number(ad.endsAtMs || ad.proposedEndsAtMs) || 0,
    paid: PAID_STATUSES.includes(ad.paymentStatus)
  };
}

/* ---------- who is asking ---------- */

const yes = value => value === true || value === 1 || ["1", "true", "yes", "on"].includes(String(value ?? "").trim().toLowerCase());
const no = value => value === false || value === 0 || ["0", "false", "no", "off"].includes(String(value ?? "").trim().toLowerCase());

function ageOf(profile, nowMs) {
  const direct = Number(profile.age || profile.patronAge) || Number(String(profile.ageRange || "").match(/\d+/)?.[0]) || 0;
  if (direct > 0) return direct;
  const born = Number(profile.birthYear) || 0;
  return born > 1900 ? new Date(nowMs).getUTCFullYear() - born : 0;
}

/** May this person's profile be used to choose an ad? Same answers as floqr-privacy-prefs.js, and never under 18 or with no known age. */
function mayPersonalize(profile, {gpc = false, nowMs = Date.now()} = {}) {
  if (!profile || gpc || yes(profile.doNotSellOrShare) || no(profile.dataSharingConsent) || ageOf(profile, nowMs) < 18) return false;
  return yes(profile.dataSharingConsent) || (String(profile.residenceCountry || "").trim().toUpperCase() === "US" && !no(profile.analyticsConsent));
}

const PROFILE_TAG_FIELDS = Object.freeze(["city", "state", "region", "province", "country", "ageRange", "gender", "favoriteGenres", "musicInterests",
  "nightlifeInterests", "foodChoices", "favoriteFoods", "beverageChoices", "favoriteBeverages", "hobbies", "generalHobbies", "travelInterests",
  "priorTravels", "futureTravelDestinations", "lookingToMeet"]);
const GENDER_WORDS = Object.freeze({woman: "female", women: "female", man: "male", men: "male", "non binary": "nonbinary"});

/* ---------- choosing ---------- */

function score(ad, {slot, venueId = "", profile = null, personal = false, nowMs = Date.now()}) {
  if (ad.status !== "active" || ad.budgetPaused === true) return NEVER;
  if ((ad.startsAtMs && nowMs < ad.startsAtMs) || (ad.endsAtMs && nowMs > ad.endsAtMs)) return NEVER;
  if (ad.venueOnly && ad.venueId !== venueId) return NEVER;
  // A legal limit (alcohol, 21+), so it holds whatever the ad choice is. No known age means no.
  const age = ageOf(profile || {}, nowMs);
  if (ad.minimumAge && age < ad.minimumAge) return NEVER;
  if (ad.placementType === "minglGist" && !["mingl", "mingl-gist"].includes(slot)) return NEVER;
  if (ad.placementType === "inline" && slot === "mingl-gist") return NEVER;
  const fits = ad.slots.includes(slot) ? 30 : ad.slots.includes("default") ? 8 : NEVER;
  if (fits === NEVER) return NEVER;

  const genders = ad.genders.includes("any") ? [] : ad.genders;
  const targeted = ad.targetMode === "targeted" && ad.targetTags.length > 0;
  let points = fits + 5 + (ad.paid ? 40 : 0);
  if (!personal) return targeted || genders.length || ad.maximumAge || ad.requiredTargetGroups.length ? NEVER : points;

  if (ad.maximumAge && age > ad.maximumAge) return NEVER;
  const gender = plain(profile.gender || profile.sex);
  if (genders.length && gender && !genders.includes(GENDER_WORDS[gender] || gender)) return NEVER;
  for (const group of ad.requiredTargetGroups) {
    const matched = overlaps(group.tags, tags(group.fields.map(field => profile[field] || "")));
    if (!matched.length) return NEVER;
    points += matched.length * 25;
  }
  const matched = overlaps(ad.targetTags, tags(PROFILE_TAG_FIELDS.map(field => profile[field] || "")));
  if (targeted && !matched.length) return NEVER;
  return points + matched.length * 20;
}

/** One of the best ads for the slot, at random among those within 10 points of the top, so one advertiser can't take every view. */
function choose(ads, context, random = Math.random) {
  const ranked = ads.map(ad => ({ad, points: score(ad, context)})).filter(row => row.points > 0);
  const top = Math.max(...ranked.map(row => row.points));
  const pool = ranked.filter(row => row.points >= top - 10);
  return pool.length ? pool[Math.floor(random() * pool.length)].ad : null;
}

/** The server fills a slot only when it was given that placement and nothing is stopped. An unreadable or missing record means no. */
function mayServe(controls, slot) {
  const placement = Object.hasOwn(SLOTS, slot) ? SLOTS[slot] : "";
  return !!placement && !!controls && controls.stopped !== true
    && list(controls.serverPlacements).includes(placement) && !list(controls.stoppedPlacements).includes(placement);
}

/** Side-by-side counting: the page chose the ad, and the server signs it only if its own rules allow that ad there. */
const mayCompare = (controls, slot) => Object.hasOwn(SLOTS, slot) && !!controls && controls.compareCounts === true
  && controls.stopped !== true && !list(controls.stoppedPlacements).includes(SLOTS[slot]);

/* ---------- money ---------- */

const PRICE_MODELS = Object.freeze(["flat", "cpm", "cpc"]);

/** A campaign's price and budget as saved, or {error}. Amounts are in millionths of a dollar. "flat" is today's price per week, with no budget to use up. */
function budgetOf({model, rateMicros, budgetMicros} = {}) {
  if (!PRICE_MODELS.includes(model)) return {error: "Pick flat, cpm or cpc."};
  if (model === "flat") return {pricing: {model, rateMicros: 0}, budgetMicros: 0};
  if (![rateMicros, budgetMicros].every(value => Number.isSafeInteger(value) && value > 0)) return {error: "Give a price and a budget above zero."};
  return {pricing: {model, rateMicros}, budgetMicros};
}

function spentMicros({pricing} = {}, {impressions = 0, clicks = 0} = {}) {
  if (pricing?.model === "cpm") return Math.round((impressions * pricing.rateMicros) / 1000);
  return pricing?.model === "cpc" ? clicks * pricing.rateMicros : 0;
}

/** Views and clicks added up by keyOf(row). */
function addUp(rows, keyOf) {
  const totals = new Map();
  for (const row of rows) {
    const key = keyOf(row);
    const sum = totals.get(key) || {impressions: 0, clicks: 0};
    totals.set(key, {impressions: sum.impressions + (Number(row.impressions) || 0), clicks: sum.clicks + (Number(row.clicks) || 0)});
  }
  return totals;
}

/* ---------- the signed decision ---------- */

/** Keys as "id:secret,id:secret". The first signs; all are accepted, so a key can be replaced while its last decisions run out. */
function parseKeys(value) {
  return String(value || "").split(",").map(pair => pair.trim().match(/^([a-z0-9]{1,12}):([0-9a-f]{64})$/)).filter(Boolean).map(([, id, secret]) => ({id, secret}));
}

const hmac = (secret, value) => crypto.createHmac("sha256", Buffer.from(secret, "hex")).update(value).digest("base64url");

function sign(decision, keys) {
  const body = `${Buffer.from(JSON.stringify(decision)).toString("base64url")}.${keys[0].id}`;
  return `${body}.${hmac(keys[0].secret, body)}`;
}

/** The decision, with `expired`, or null when FLOQR did not sign it. */
function verify(token, keys, nowMs = Date.now()) {
  const [payload, id, signature, ...rest] = String(token || "").slice(0, 2000).split(".");
  const key = keys.find(row => row.id === id);
  if (!key || !signature || rest.length) return null;
  const given = Buffer.from(signature);
  const wanted = Buffer.from(hmac(key.secret, `${payload}.${id}`));
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return null;
  const decision = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  return {...decision, expired: nowMs > decision.expiresAtMs};
}

function newDecision(ad, {slot, venueId = "", personal = false, nowMs = Date.now()}) {
  return {id: crypto.randomUUID(), campaignId: ad.id, slot, venueId, personal, issuedAtMs: nowMs, expiresAtMs: nowMs + DECISION_MS};
}

/** The same decision always gives the same click id. */
const clickId = (decision, keys) => `fqc_${hmac(keys[0].secret, `click|${decision.id}`).slice(0, 22)}`;

/** The campaign's own saved address, with only the click id added. "" when it has none. */
function clickUrl(ad, id) {
  const saved = httpsUrl(ad?.destinationUrl);
  if (!saved) return "";
  const url = new URL(saved);
  url.searchParams.set("fqc", id);
  return url.href;
}

module.exports = {SLOTS, DECISION_MS, PROFILE_TAG_FIELDS, campaignRecord, ageOf, mayPersonalize, score, choose, mayServe, mayCompare, budgetOf, spentMicros, addUp, parseKeys, hmac, sign, verify, newDecision, clickId, clickUrl};
