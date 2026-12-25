/* What a provider types on the update form, checked and turned into the fields of its public record. No Firebase.
 *   cleanValues()   checks every answer and says what to fix, field by field
 *   prefill()       the live record as form answers
 *   liveView()      the live record in the same shape as recordOf(), so changesOf() can compare the two
 *   livePatch()     Firestore update for the fields Master Admin approved */
"use strict";

const phones = require("libphonenumber-js");
const {FORMS, DAYS, fieldsOf} = require("./page-update-forms");
const {countryCode, normalizeHandle} = require("./discovery-normalize");
const {hoursBlurbFromStructured} = require("./venue-datapoint-extract");

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MONTHS = Array.from({length: 12}, (_, i) => String(i + 1).padStart(2, "0"));
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL = /^[a-z0-9.!#$%&'*+/=^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const SHARE = ["On our FloqR page", "On our own website", "On the DJ's page"];
const MAX_EVENTS = 5;
const MAX_DJS = 20;
const countries = new Intl.DisplayNames(["en"], {type: "region"});

const oneLine = value => String(value ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();
const block = value => String(value ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/[ \t]+/g, " ")
  .replace(/\n{3,}/g, "\n\n").trim();
const isCountry = code => typeof code === "string" && /^[A-Z]{2}$/.test(code) && phones.isSupportedCountry(code);
const countryName = code => (isCountry(code) ? countries.of(code) : "");

/** Calling codes for the phone field: [["FR", "33"], …]. */
const callingCodes = () => phones.getCountries().map(code => [code, phones.getCountryCallingCode(code)]);

function cleanUrl(value) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && /^[^.]+(\.[^.]+)+$/.test(url.hostname) ? url.href.replace(/^(https?:\/\/[^/?#]+)\/$/, "$1") : "";
  } catch (_) {
    return "";
  }
}

/** {value} or {error: [text, values]}; the number keeps the country it was entered for. */
function cleanPhone(input = {}) {
  const number = oneLine(input?.number).slice(0, 40);
  if (!number) return {value: null};
  const country = String(input.country || "");
  if (!isCountry(country)) return {error: ["Choose the country code first."]};
  const values = {country};
  const length = phones.validatePhoneNumberLength(number, country);
  if (length === "TOO_SHORT") return {error: ["This number is too short for {country}.", values]};
  if (length === "TOO_LONG") return {error: ["This number is too long for {country}.", values]};
  const parsed = phones.parsePhoneNumberFromString(number, country);
  if (!parsed || !parsed.isValid()) return {error: ["This number does not exist in {country}.", values]};
  return {value: {country, number: parsed.formatNational(), e164: parsed.number, shown: parsed.formatInternational()}};
}

/** Days that are not ticked are closed. */
function cleanHours(input = {}) {
  const out = {};
  for (const day of DAY_KEYS) {
    const row = input?.[day];
    if (!row) continue;
    if (!TIME.test(row.open) || !TIME.test(row.close)) return {error: ["Enter both times for each day you tick."]};
    out[day] = {open: row.open, close: row.close};
  }
  return {value: Object.keys(out).length ? out : null};
}

const cleanList = (value, max) => [...new Set((Array.isArray(value) ? value : String(value ?? "").split(/[,;\n]/)).map(oneLine).filter(Boolean))].slice(0, max);

/** One answer: {value} (null when left empty) or {error}. */
function cleanField(field, input) {
  if (field.kind === "phone") return cleanPhone(input);
  if (field.kind === "hours") return cleanHours(input);
  if (field.kind === "photos") return {value: null};
  if (field.kind === "many") {
    const picked = field.options.filter(option => Array.isArray(input) && input.includes(option));
    return {value: picked.length ? picked : null};
  }
  if (field.kind === "one") return {value: field.options.includes(input) ? input : null};
  if (field.kind === "list") {
    const items = cleanList(input, 30);
    return items.join(", ").length > field.max ? {error: ["This is too long."]} : {value: items.length ? items : null};
  }
  const text = field.kind === "area" ? block(input) : oneLine(input);
  if (!text) return field.required ? {error: ["Fill this in."]} : {value: null};
  if (text.length > field.max) return {error: ["This is too long."]};
  if (field.kind === "country") return {value: isCountry(text) ? text : null};
  if (field.kind === "month") return {value: MONTHS.includes(text) ? text : null};
  if (field.kind === "number") {
    const number = Number(text);
    return Number.isInteger(number) && number >= field.min && number <= field.maxValue ? {value: number} : {error: ["Enter a number."]};
  }
  if (field.kind === "email") return EMAIL.test(text) ? {value: text.toLowerCase()} : {error: ["Enter an email such as info@yourname.com"]};
  if (field.kind === "url") {
    const url = cleanUrl(text);
    return url ? {value: url} : {error: ["Enter the full web address, such as https://yourname.com"]};
  }
  if (field.kind === "handle") {
    const handle = normalizeHandle(text);
    return handle ? {value: handle} : {error: ["Enter an Instagram name such as @yourname"]};
  }
  return {value: text};
}

/** Checks the whole first step. `values` holds only what the form owns; unknown keys are dropped. */
function cleanValues(form, input = {}) {
  const values = {};
  const errors = {};
  for (const field of fieldsOf(form)) {
    const {value, error} = cleanField(field, input?.[field.key]);
    if (error) errors[field.key] = error;
    else if (field.kind !== "photos") values[field.key] = value;
  }
  return {values, errors};
}

/** "2026-12-31" that really exists and is not over anywhere on earth yet. */
function futureDate(value, now = Date.now()) {
  const text = String(value || "");
  const ms = Date.parse(`${text}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== text) return "";
  return ms + 36 * 3600000 > now && ms < now + 3 * 366 * 86400000 ? text : "";
}

/** Errors are keyed "event.{index}.{field}". An untouched row is dropped. */
function cleanEvents(input, now = Date.now()) {
  const events = [];
  const errors = {};
  (Array.isArray(input) ? input : []).slice(0, MAX_EVENTS).forEach((row, index) => {
    const raw = row || {};
    const event = {
      name: oneLine(raw.name).slice(0, 160), date: futureDate(raw.date, now), time: TIME.test(raw.time) ? raw.time : "",
      venue: oneLine(raw.venue).slice(0, 160), city: oneLine(raw.city).slice(0, 80), lineup: cleanList(raw.lineup, 20).map(name => name.slice(0, 80)),
      link: "", about: block(raw.about), flyer: /^[a-f0-9]{16}$/.test(raw.flyer || "") ? raw.flyer : ""
    };
    if (![event.name, raw.date, raw.time, event.venue, event.city, event.about, event.flyer, oneLine(raw.link)].some(Boolean) && !event.lineup.length) return;
    const fail = (key, text) => { errors[`event.${index}.${key}`] = [text]; };
    if (!event.name) fail("name", "Fill this in.");
    if (!event.date) fail("date", "Choose a date that has not passed.");
    if (event.about.length > 1200) fail("about", "This is too long.");
    if (oneLine(raw.link)) {
      event.link = cleanUrl(oneLine(raw.link));
      if (!event.link) fail("link", "Enter the full web address, such as https://yourname.com");
    }
    events.push(event);
  });
  return {events, errors};
}

/** Errors are keyed "dj.{index}.{field}". */
function cleanDjs(input = {}, now = Date.now()) {
  const rows = [];
  const errors = {};
  (Array.isArray(input?.rows) ? input.rows : []).slice(0, MAX_DJS).forEach((row, index) => {
    const raw = row || {};
    const weekly = raw.plays !== "One date";
    const dj = {
      name: oneLine(raw.name).slice(0, 80), kind: raw.kind === "Guest" ? "Guest" : "Resident", plays: weekly ? "Every week" : "One date",
      day: weekly && DAY_KEYS.includes(raw.day) ? raw.day : "", date: weekly ? "" : futureDate(raw.date, now),
      from: TIME.test(raw.from) ? raw.from : "", until: TIME.test(raw.until) ? raw.until : ""
    };
    if (!dj.name && !dj.day && !raw.date && !dj.from && !dj.until) return;
    const fail = (key, text) => { errors[`dj.${index}.${key}`] = [text]; };
    if (!dj.name) fail("name", "Fill this in.");
    if (weekly && !dj.day) fail("day", "Fill this in.");
    if (!weekly && !dj.date) fail("date", "Choose a date that has not passed.");
    rows.push(dj);
  });
  return {djs: {rows, share: SHARE.filter(option => Array.isArray(input?.share) && input.share.includes(option))}, errors};
}

/* ---- the public record ---- */

const text = value => (typeof value === "string" || typeof value === "number" ? oneLine(value) : "");

function hoursOf(structured) {
  const out = {};
  for (const day of DAY_KEYS) {
    const row = structured?.[day];
    if (row && !row.closed && TIME.test(row.open) && TIME.test(row.close)) out[day] = {open: row.open, close: row.close};
  }
  return Object.keys(out).length ? out : null;
}

function e164Of(value, country) {
  const parsed = value ? phones.parsePhoneNumberFromString(String(value), countryCode(country) || undefined) : null;
  return parsed?.isValid() ? parsed.number : text(value);
}

/** Every field of the form as it is on the live record; empty answers are null. */
function liveView(form, live = {}) {
  const type = FORMS[form].type;
  const venue = type === "venue";
  const known = {
    name: venue ? text(live.locationName || live.brandName || live.name) : text(live.displayName || live.name),
    street: text(live.streetAddress), city: text(live.city), postalCode: text(live.postalCode), country: text(live.country),
    phone: e164Of(live.telephone || live.phone, live.country), email: text(live.email).toLowerCase(),
    website: cleanUrl(text(live.officialWebsite || live.website)) || text(live.officialWebsite || live.website), instagram: normalizeHandle(text(live.instagramHandle || live.socialMediaHandles?.instagram)),
    about: block(live.description), hours: hoursOf(live.hoursStructured),
    genres: Array.isArray(live.genres) && live.genres.length ? live.genres.map(text).filter(Boolean) : null,
    minimumAge: Number((/\d{1,2}/.exec(text(live.agePolicy)) || [])[0]) || null
  };
  return Object.fromEntries(fieldsOf(form).filter(field => field.kind !== "photos").map(field => {
    const value = Object.hasOwn(known, field.key) ? known[field.key] : live.pageDetails?.[field.key];
    return [field.key, value === "" || value === undefined ? null : value];
  }));
}

/** Live record → answers the form shows on first opening. */
function prefill(form, live = {}) {
  const view = liveView(form, live);
  const original = live.pageText || {};
  return Object.fromEntries(fieldsOf(form).filter(field => view[field.key] != null).map(field => {
    const value = view[field.key];
    if (field.kind === "phone") {
      const parsed = phones.parsePhoneNumberFromString(value, countryCode(live.country) || undefined);
      return [field.key, {country: parsed?.country || countryCode(live.country), number: parsed ? parsed.formatNational() : value}];
    }
    if (field.kind === "country") return [field.key, countryCode(value)];
    if (field.kind === "many") return [field.key, field.options.filter(option => value.some(item => item.toLowerCase() === option.toLowerCase()))];
    if (field.prose && original[field.key]?.text) return [field.key, original[field.key].text];
    return [field.key, value];
  }));
}

/**
 * Checked answers → the values that will be public. A prose field becomes its English version; `texts` keeps the original.
 * Live music styles the form does not list are kept, because the provider never saw them.
 */
function recordOf(form, values, english = {}, lang = "en", live = {}) {
  const sent = {};
  const texts = {};
  for (const field of fieldsOf(form)) {
    if (!Object.hasOwn(values, field.key)) continue;
    let value = values[field.key];
    if (value != null && field.kind === "phone") value = value.e164;
    if (value != null && field.kind === "country") value = countryName(value);
    if (field.key === "genres") {
      const extra = (Array.isArray(live.genres) ? live.genres : []).filter(item => !field.options.some(option => option.toLowerCase() === text(item).toLowerCase()));
      value = [...(value || []), ...extra];
      if (!value.length) value = null;
    }
    if (value != null && field.prose) {
      texts[field.key] = englishOf(value, english[field.key], lang, field.max);
      value = texts[field.key].english;
    }
    sent[field.key] = value;
  }
  return {sent, texts};
}

/** how: "original" | "gemini" | "checked" | "own" */
function englishOf(original, answer, lang, max = 1200) {
  const english = block(answer?.english).slice(0, max * 2);
  const how = ["gemini", "checked", "own"].includes(answer?.how) && english ? answer.how : "original";
  return {lang, original, english: how === "original" ? original : english, how};
}

/** {patch, confirmed}: dotted Firestore paths, and the top-level fields a later crawl must leave alone. */
function livePatch(form, approved = {}, texts = {}, live = {}) {
  const venue = FORMS[form].type === "venue";
  const patch = {};
  for (const [key, value] of Object.entries(approved)) {
    const empty = value == null;
    const plain = empty ? "" : value;
    if (key === "name") Object.assign(patch, venue ? {locationName: plain, brandName: plain} : {displayName: plain, name: plain});
    else if (key === "street") patch.streetAddress = plain;
    else if (["city", "postalCode", "country", "email"].includes(key)) patch[key] = plain;
    else if (key === "phone") Object.assign(patch, {telephone: plain, phone: plain}, live.publicPhone ? {publicPhone: plain} : {});
    else if (key === "website") Object.assign(patch, {officialWebsite: plain, website: plain});
    else if (key === "instagram") Object.assign(patch, {"instagramHandle": plain, "socialMediaHandles.instagram": plain});
    else if (key === "about") patch.description = plain;
    else if (key === "genres") patch.genres = value || [];
    else if (key === "minimumAge") patch.agePolicy = empty ? "" : `${value}+`;
    else if (key === "hours") {
      const structured = Object.fromEntries(DAY_KEYS.map(day => [day, value?.[day] ? {closed: false, ...value[day]} : {closed: true, open: "", close: ""}]));
      Object.assign(patch, {hoursStructured: structured, hours: hoursBlurbFromStructured(structured)});
    } else patch[`pageDetails.${key}`] = value ?? null;
    if (texts[key]) patch[`pageText.${key}`] = texts[key].lang === "en" ? null : {lang: texts[key].lang, text: texts[key].original};
  }
  if (venue && ["street", "city", "postalCode", "country"].some(key => Object.hasOwn(approved, key))) {
    const now = {...liveView(form, live), ...approved};
    patch.fullAddress = [now.street, [now.postalCode, now.city].filter(Boolean).join(" "), now.country].filter(Boolean).join(", ");
  }
  const confirmed = [...new Set([...(live.ownerConfirmedFields || []), ...Object.keys(patch).map(path => path.split(".")[0])])].sort();
  return {patch, confirmed};
}

module.exports = {
  DAY_KEYS, DAYS, SHARE, MAX_EVENTS, callingCodes, countryName, isCountry, oneLine, block, cleanPhone, cleanUrl, isEmail: value => EMAIL.test(value),
  cleanValues, cleanEvents, cleanDjs, futureDate, liveView, prefill, recordOf, englishOf, livePatch
};
