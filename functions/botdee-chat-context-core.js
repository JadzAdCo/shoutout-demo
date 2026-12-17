/* BOT DEE in Translate chat: what a patron's own consent lets BOT DEE use (s3.4.074, ADR 0015).
 *
 * One switch on users/{uid}: botDeeChatContext (boolean, absent = off). It lets BOT DEE use the patron's own
 * public food choices and city while the patron is in a Translate chat. Since s3.5.025 (ADR 0019) BOT DEE's answer
 * is shown to everyone in the chat, so the switch only counts when the patron ticked it under that wording: the second
 * field botDeeChatShared (written by the same checkbox) must be true too, and an older switch without it stays off.
 * It never covers anything the patron has not made public in "Public Datapoints for Mingl and Matching"
 * (publicMinglDatapoints), and never covers EU/UK/EEA patrons (or patrons whose country is unknown) until the
 * owner turns on the EU AI endpoint (Vertex AI) with setting euAiReady. Pure logic, no I/O. */
"use strict";

const {isEuUkCountry} = require("./discovery-crawl-core");

const SWITCH_FIELD = "botDeeChatContext";
const SHARED_FIELD = "botDeeChatShared";
const FOOD_MAX_ITEMS = 8;
const ITEM_MAX_CHARS = 40;
const CITY_MAX_CHARS = 80;

// ISO 3166-1 alpha-2 codes for the EU, the UK and the EEA/Switzerland neighbours that isEuUkCountry also names.
const EU_UK_CODES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT",
  "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "GB", "UK", "IS", "NO", "LI", "CH"
]);

function clean(value, max) {
  return String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** True for EU/UK/EEA/Switzerland, and also when the country is unknown: unknown is treated as covered, never as free. */
function isEuUkOrUnknown(profile = {}) {
  const raw = clean(profile.countryCode || profile.country || "", 80);
  if (!raw) return true;
  if (raw.length === 2) return EU_UK_CODES.has(raw.toUpperCase());
  return isEuUkCountry(raw);
}

function switchIsOn(profile = {}) {
  return profile[SWITCH_FIELD] === true && profile[SHARED_FIELD] === true;
}

/** Datapoints the patron made public. Never chosen (field missing) counts as none here, whatever Mingl search does by default. */
function chosenDatapoints(profile = {}) {
  return Array.isArray(profile.publicMinglDatapoints) ? profile.publicMinglDatapoints.map(String) : [];
}

function list(value) {
  const rows = Array.isArray(value) ? value : String(value == null ? "" : value).split(",");
  return rows.map(row => clean(row, ITEM_MAX_CHARS)).filter(Boolean).slice(0, FOOD_MAX_ITEMS);
}

/**
 * What BOT DEE may use for this patron in a Translate chat.
 * @param {object} profile users/{uid} data
 * @param {{euAiReady?: boolean}} settings owner settings; euAiReady true only once the EU AI endpoint is live
 * @returns {{allowed: boolean, reason: string, food: string[], city: string}}
 */
function chatContextFor(profile = {}, settings = {}) {
  const none = reason => ({allowed: false, reason, food: [], city: ""});
  if (!switchIsOn(profile)) return none("switch_off");
  if (isEuUkOrUnknown(profile) && settings.euAiReady !== true) return none("eu_ai_not_ready");
  const chosen = new Set(chosenDatapoints(profile));
  const food = chosen.has("food") ? list(profile.foodChoices) : [];
  const city = chosen.has("location") ? clean(profile.city, CITY_MAX_CHARS) : "";
  if (!food.length && !city) return none("nothing_public");
  return {allowed: true, reason: "ok", food, city};
}

module.exports = {SWITCH_FIELD, SHARED_FIELD, chatContextFor, isEuUkOrUnknown, switchIsOn, chosenDatapoints};
