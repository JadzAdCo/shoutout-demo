/* Free ShoutOuts at bars: pure rules. I/O: ./free-shoutout-functions.js. ADR: docs/adr/0059-free-shoutouts.md. */
"use strict";

const xibo = require("./free-shoutout-xibo");
const crypto = require("node:crypto");

const SETTINGS = "freeShoutoutSettings";
const VENUES = "freeShoutoutVenues";
const TURNS = "freeShoutoutTurns";
const GUEST_CODES = "freeShoutoutGuestCodes";
const GUESTS = "freeShoutoutGuests";
const SENDS = "freeShoutoutSends";
const API_CALLS = "freeShoutoutApiCalls";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DOOR_MS = 2 * MINUTE;
const DOORS_AHEAD = 15; // a TV holds half an hour of codes, so it keeps working when the bar's internet drops
const SCAN_MS = HOUR;
const GUEST_MS = 2 * HOUR;
const SEND_DAYS = 30;
const SHOUTOUT_MONTHS = 12;
const PLAY_SECONDS = 60;
const XIBO_LEAD_SECONDS = 30; // time for Xibo to reach the TV and for the board page to load
const PLAY_WITHIN_MS = 3 * HOUR;
const WAITS = Object.freeze([15, 30, 60, 120, 240]);
const APPROVERS = Object.freeze(["person", "gemini", "venue"]);
const VENUE_APPROVERS = Object.freeze(["person", "gemini"]);
const APPROVE_DUTY = "approveShoutOuts";
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I, L, O, 0 or 1

/** FloqR's own templates that can be offered free. Templates with a price never are. */
const FREE_TEMPLATES = Object.freeze({
  blackwhite: {name: "Traditional Black and White ShoutOut", className: "classic-bw"},
  neon: {name: "Neon ShoutOut", className: "neon"},
  birthday: {name: "Birthday Glow", className: "neon"},
  gold: {name: "Gold Celebration", className: "gold"},
  latin: {name: "Latin Night", className: "gold"},
  ice: {name: "Ice Blue", className: "ice"},
  fire: {name: "Fire Night", className: "fire"},
  graduation: {name: "Graduation Night", className: "classic-bw"}
});

const text = (value, max = 200) => String(value == null ? "" : value).trim().slice(0, max);
const oneOf = (value, list, fallback) => (list.includes(value) ? value : fallback);
const mac = (secret, ...parts) => crypto.createHmac("sha256", secret).update(JSON.stringify(parts)).digest();
const newSecret = () => crypto.randomBytes(32).toString("base64url");
const tokenHash = token => crypto.createHash("sha256").update(String(token)).digest("hex");

function same(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** One of Xibo's own numbers, or 0. */
const wholeNumber = value => (/^\d{1,9}$/.test(String(value ?? "").trim()) ? Number(value) : 0);

/** Does this bar's TV play ads through Xibo, so a ShoutOut has to be brought in front of them? */
const onXibo = venue => Boolean(venue?.xiboDisplayGroupId && venue.xiboCampaignId);

function cleanSettings(raw = {}) {
  return {
    on: raw.on === true,
    waitMinutes: oneOf(Number(raw.waitMinutes), WAITS, 60),
    newVenueApprover: oneOf(raw.newVenueApprover, APPROVERS, "person"),
    xiboUrl: xibo.cleanUrl(raw.xiboUrl),
    xiboTimeZone: xibo.cleanTimeZone(raw.xiboTimeZone)
  };
}

function cleanTemplates(ids) {
  return [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter(id => Object.hasOwn(FREE_TEMPLATES, id));
}

/** `checked`: Master Admin has confirmed it is the real bar. A bar that signed itself up plays nothing before that. */
function cleanVenue(raw = {}) {
  return {
    on: raw.on === true,
    checked: raw.checked === true,
    blocked: raw.blocked === true,
    approver: oneOf(raw.approver, APPROVERS, "person"),
    venueApprover: oneOf(raw.venueApprover, VENUE_APPROVERS, "person"),
    templateIds: raw.templateIds === undefined ? Object.keys(FREE_TEMPLATES) : cleanTemplates(raw.templateIds),
    sponsor: text(raw.sponsor, 40),
    xiboDisplayGroupId: wholeNumber(raw.xiboDisplayGroupId),
    xiboCampaignId: wholeNumber(raw.xiboCampaignId)
  };
}

/** Why a bar takes no free ShoutOuts now, or "" when it does. */
function closedReason(settings, venue) {
  if (!settings.on) return "off";
  if (!venue || !venue.on || venue.blocked) return "venue_off";
  if (!venue.checked) return "not_checked";
  if (!venue.templateIds.length) return "no_templates";
  return "";
}

const isUnitedStates = country => ["us", "usa", "united states", "united states of america"]
  .includes(text(country, 60).toLowerCase().replace(/\./g, ""));

/** "person" or "gemini". Outside the US a person decides, until the AI calls run in the EU (ADR 0015). */
function approverOf(venue, country) {
  if (!isUnitedStates(country)) return "person";
  return venue.approver === "venue" ? venue.venueApprover : venue.approver;
}

/** What happens to a new ShoutOut: "approved", "rejected" or "pending" (a person decides). */
function firstDecision(approver, verdict) {
  if (approver !== "gemini") return "pending";
  return {fine: "approved", no: "rejected"}[verdict] || "pending";
}

function doorCode(secret, clubId, window) {
  const bytes = mac(secret, "door", clubId, window);
  return Array.from({length: 6}, (_, i) => LETTERS[bytes.readUInt32BE(i * 4) % LETTERS.length]).join("");
}

function doorsAhead(secret, clubId, nowMs, count = DOORS_AHEAD) {
  const first = Math.floor(nowMs / DOOR_MS);
  return Array.from({length: count}, (_, i) => ({code: doorCode(secret, clubId, first + i), untilMs: (first + i + 1) * DOOR_MS}));
}

function isDoorCode(secret, clubId, given, nowMs) {
  const code = String(given || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const window = Math.floor(nowMs / DOOR_MS);
  return [window, window - 1].some(w => same(doorCode(secret, clubId, w), code));
}

/** Proof that someone was at this bar in the last hour. */
function newScan(secret, clubId, nowMs) {
  const untilMs = nowMs + SCAN_MS;
  return {scan: `${untilMs}.${mac(secret, "scan", clubId, untilMs).toString("base64url")}`, untilMs};
}

function isScan(secret, clubId, scan, nowMs) {
  const [until, sig] = String(scan || "").split(".");
  const untilMs = Number(until);
  return Number.isSafeInteger(untilMs) && untilMs > nowMs && untilMs <= nowMs + SCAN_MS
    && same(mac(secret, "scan", clubId, untilMs).toString("base64url"), sig || "");
}

/** One-way ids for a person's turn at one bar: one each for their number, email and account, so any of them counts. */
function turnIds(secret, clubId, person = {}) {
  const phone = text(person.phone, 40);
  const email = text(person.email, 200).toLowerCase();
  const uid = text(person.uid, 128);
  return [phone && ["phone", phone], email && ["email", email], uid && ["uid", uid]]
    .filter(Boolean)
    .map(([kind, value]) => mac(secret, "turn", clubId, kind, value).toString("hex"));
}

function addMonths(ms, months) {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.getTime();
}

const ms = value => value?.toMillis?.() || (typeof value === "number" ? value : 0);

/** Whether the screen is busy: any ShoutOut still inside its time. */
function screenBusy(live, nowMs) {
  if (!live || !["approved", "live"].includes(text(live.status, 40).toLowerCase())) return false;
  const seconds = Number(live.displayDurationSeconds) || 600;
  return ms(live.approvedAt) + seconds * 1000 > nowMs;
}

/** Staff duties: does this designation allow approving ShoutOuts? */
function mayApprove(designation) {
  const status = text(designation?.status, 40).toLowerCase();
  return ["active", "approved", "elected"].includes(status)
    && Array.isArray(designation.rolePermissions) && designation.rolePermissions.includes(APPROVE_DUTY);
}

module.exports = {
  SETTINGS, VENUES, TURNS, GUEST_CODES, GUESTS, SENDS, API_CALLS,
  MINUTE, HOUR, DAY, DOOR_MS, SCAN_MS, GUEST_MS, SEND_DAYS, SHOUTOUT_MONTHS, PLAY_SECONDS, XIBO_LEAD_SECONDS, PLAY_WITHIN_MS,
  WAITS, APPROVERS, VENUE_APPROVERS, APPROVE_DUTY, FREE_TEMPLATES,
  text, ms, same, newSecret, tokenHash, addMonths, cleanSettings, cleanVenue, cleanTemplates, closedReason,
  isUnitedStates, approverOf, firstDecision, doorCode, doorsAhead, isDoorCode, newScan, isScan, turnIds, screenBusy, mayApprove, onXibo
};
