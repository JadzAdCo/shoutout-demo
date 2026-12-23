/**
 * Discovery normalization gate — runs before any crawl record is written to
 * aiDiscoveryQueue and before a live clubLocations / events doc is written.
 *
 * - Phones → E.164 using the record's country (libphonenumber-js). The text as
 *   found on the page is kept in telephoneRaw for review.
 * - Emails → trimmed, lower-case, validated.
 * - Social handles → lower-case, one leading "@" (Instagram, TikTok, X).
 * - Event dates → one canonical shape (see eventDateFields):
 *     eventStartIso  UTC instant ("…Z") used for ordering and past/future checks
 *     eventDate      local calendar date at the venue (YYYY-MM-DD)
 *     eventTime      local wall-clock time at the venue (HH:MM, 24h) or ""
 *     eventTimeZone  IANA zone used for the conversion
 *     eventEndIso    UTC instant; for date-only events the end of the local day
 *   A time written on the page without an offset ("2026-12-20T23:00") is the
 *   venue's local time, never UTC.
 * - Lists (DJs, promoters, genres) → de-duplicated case-insensitively.
 *
 * Design notes: .cursor/rules/design-notes-ai-discovery-crawl.mdc
 */

"use strict";

const {parsePhoneNumberFromString, getCountries} = require("libphonenumber-js");
const {artistNames, promoterNames} = require("./discovery-gates-core");

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const HANDLE_RE = /^[a-z0-9._]{1,30}$/;
const X_HANDLE_RE = /^[a-z0-9_]{1,15}$/;

function clean(value = "") {
  return String(value == null ? "" : value).normalize("NFC").trim();
}

function fold(value = "") {
  return clean(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/* ---------------------------------------------------------------- country */

const COUNTRY_ALIASES = {
  "usa": "US", "us": "US", "u s": "US", "u s a": "US", "america": "US", "united states of america": "US",
  "uk": "GB", "u k": "GB", "england": "GB", "scotland": "GB", "wales": "GB", "great britain": "GB", "britain": "GB",
  "uae": "AE", "emirates": "AE", "dubai": "AE", "abu dhabi": "AE",
  "monte carlo": "MC", "monaco ville": "MC", "principality of monaco": "MC",
  "holland": "NL", "the netherlands": "NL",
  "south korea": "KR", "korea": "KR", "russia": "RU", "czechia": "CZ", "czech republic": "CZ",
  "ivory coast": "CI", "cote d ivoire": "CI", "turkiye": "TR", "turkey": "TR"
};

let countryIndex = null;
function buildCountryIndex() {
  const index = {...COUNTRY_ALIASES};
  const codes = getCountries();
  ["en", "fr", "es", "de", "it", "pt", "nl"].forEach(locale => {
    let names;
    try { names = new Intl.DisplayNames([locale], {type: "region"}); } catch (_e) { return; }
    codes.forEach(code => {
      const name = names.of(code);
      if (name && name !== code) index[fold(name)] = index[fold(name)] || code;
    });
  });
  codes.forEach(code => { index[code.toLowerCase()] = index[code.toLowerCase()] || code; });
  return index;
}

/** "France" / "FR" / "Monte Carlo" → "FR" / "MC". Empty when unknown. */
function countryCode(country = "") {
  const key = fold(country);
  if (!key) return "";
  if (!countryIndex) countryIndex = buildCountryIndex();
  return countryIndex[key] || "";
}

/* ----------------------------------------------------------------- phones */

/**
 * @returns {{e164: string, raw: string, valid: boolean}}
 * e164 is "" when the number cannot be parsed for the record's country.
 */
function normalizePhone(value = "", country = "") {
  const raw = clean(value);
  if (!raw) return {e164: "", raw: "", valid: false};
  const waDigits = (raw.match(/(?:wa\.me|whatsapp\.com\/send\?phone=)\/?(\d{8,15})/i) || [])[1];
  const input = waDigits ? `+${waDigits}` : raw.replace(/^tel:/i, "").replace(/^00(?=[1-9])/, "+");
  const region = countryCode(country) || undefined;
  let parsed = null;
  try { parsed = parsePhoneNumberFromString(input, region); } catch (_e) { parsed = null; }
  if (!parsed || !parsed.isPossible()) return {e164: "", raw, valid: false};
  return {e164: parsed.number, raw, valid: parsed.isValid()};
}

/* ----------------------------------------------------------------- emails */

function normalizeEmail(value = "") {
  const email = clean(value).replace(/^mailto:/i, "").split("?")[0].trim().toLowerCase();
  if (!email || !EMAIL_RE.test(email)) return "";
  if (/\.(png|jpe?g|gif|webp|svg)$/i.test(email)) return "";
  if (/@(?:example|test|email|domain|localhost)\./.test(email)) return "";
  return email;
}

/* ---------------------------------------------------------------- handles */

function normalizeHandle(value = "", platform = "instagram") {
  let raw = clean(value);
  if (!raw) return "";
  const fromUrl = raw.match(/(?:instagram\.com|tiktok\.com|twitter\.com|x\.com|facebook\.com|fb\.com)\/(?:@)?([^/?#]+)/i);
  if (fromUrl) raw = fromUrl[1];
  const handle = raw.replace(/^@+/, "").replace(/\/+$/, "").toLowerCase();
  if (platform === "facebook") return /^[a-z0-9.\-]{2,80}$/.test(handle) ? handle : "";
  if (platform === "x") return X_HANDLE_RE.test(handle) ? `@${handle}` : "";
  if (!HANDLE_RE.test(handle) || /^\.|\.$|\.\./.test(handle)) return "";
  return `@${handle}`;
}

function normalizeSocials(socials = {}) {
  const src = socials && typeof socials === "object" ? socials : {};
  return {
    ...src,
    instagram: normalizeHandle(src.instagram, "instagram"),
    facebook: normalizeHandle(src.facebook, "facebook"),
    tiktok: normalizeHandle(src.tiktok, "tiktok"),
    x: normalizeHandle(src.x, "x"),
    floqrHandle: clean(src.floqrHandle)
  };
}

function uniqueFolded(values = [], max = 24) {
  const out = [];
  const seen = new Set();
  (Array.isArray(values) ? values : [values]).forEach(value => {
    const text = clean(typeof value === "string" ? value : value?.name).replace(/\s+/g, " ");
    const key = fold(text);
    if (!text || !key || seen.has(key)) return;
    seen.add(key);
    out.push(text);
  });
  return out.slice(0, max);
}

/* ------------------------------------------------------------- time zones */

const COUNTRY_TIME_ZONES = {
  FR: "Europe/Paris", MC: "Europe/Monaco", GB: "Europe/London", IE: "Europe/Dublin", DE: "Europe/Berlin",
  NL: "Europe/Amsterdam", BE: "Europe/Brussels", LU: "Europe/Luxembourg", CH: "Europe/Zurich", AT: "Europe/Vienna",
  ES: "Europe/Madrid", PT: "Europe/Lisbon", IT: "Europe/Rome", GR: "Europe/Athens", DK: "Europe/Copenhagen",
  SE: "Europe/Stockholm", NO: "Europe/Oslo", FI: "Europe/Helsinki", PL: "Europe/Warsaw", CZ: "Europe/Prague",
  HU: "Europe/Budapest", HR: "Europe/Zagreb", RO: "Europe/Bucharest", TR: "Europe/Istanbul", CY: "Asia/Nicosia",
  MT: "Europe/Malta", AE: "Asia/Dubai", QA: "Asia/Qatar", SA: "Asia/Riyadh", IL: "Asia/Jerusalem",
  SG: "Asia/Singapore", TH: "Asia/Bangkok", JP: "Asia/Tokyo", KR: "Asia/Seoul", HK: "Asia/Hong_Kong",
  CN: "Asia/Shanghai", IN: "Asia/Kolkata", ID: "Asia/Jakarta", PH: "Asia/Manila", MY: "Asia/Kuala_Lumpur",
  ZA: "Africa/Johannesburg", NG: "Africa/Lagos", GH: "Africa/Accra", KE: "Africa/Nairobi", MA: "Africa/Casablanca",
  EG: "Africa/Cairo", CI: "Africa/Abidjan", SN: "Africa/Dakar",
  PE: "America/Lima", CO: "America/Bogota", AR: "America/Argentina/Buenos_Aires", CL: "America/Santiago",
  DO: "America/Santo_Domingo", JM: "America/Jamaica", PR: "America/Puerto_Rico", NZ: "Pacific/Auckland",
  US: "America/New_York", CA: "America/Toronto", MX: "America/Mexico_City", BR: "America/Sao_Paulo", AU: "Australia/Sydney"
};

const US_STATE_ZONES = [
  [/\b(california|ca|nevada|nv|oregon|or|washington state|wa)\b/, "America/Los_Angeles"],
  [/\b(arizona|az)\b/, "America/Phoenix"],
  [/\b(colorado|co|utah|ut|new mexico|nm|wyoming|wy|montana|mt|idaho|id)\b/, "America/Denver"],
  [/\b(texas|tx|illinois|il|louisiana|la|minnesota|mn|missouri|mo|wisconsin|wi|tennessee|tn|alabama|al|mississippi|ms|oklahoma|ok|kansas|ks|nebraska|ne|iowa|ia|arkansas|ar|north dakota|nd|south dakota|sd)\b/, "America/Chicago"],
  [/\b(alaska|ak)\b/, "America/Anchorage"],
  [/\b(hawaii|hi)\b/, "Pacific/Honolulu"]
];
const US_CITY_ZONES = [
  [/\b(los angeles|san francisco|san diego|las vegas|seattle|portland)\b/, "America/Los_Angeles"],
  [/\b(phoenix|scottsdale)\b/, "America/Phoenix"],
  [/\b(denver|salt lake city)\b/, "America/Denver"],
  [/\b(chicago|houston|dallas|austin|new orleans|nashville|minneapolis|st louis|kansas city|san antonio)\b/, "America/Chicago"]
];

function validTimeZone(zone = "") {
  if (!zone) return false;
  try { new Intl.DateTimeFormat("en-US", {timeZone: zone}); return true; } catch (_e) { return false; }
}

/**
 * IANA zone for a venue. Single-zone countries always use their zone (older
 * crawl rows defaulted Monaco and others to America/New_York). Multi-zone
 * countries keep a valid record.timeZone, else use state / city hints.
 */
function timeZoneFor(record = {}) {
  const code = countryCode(record.country);
  const multiZone = ["US", "CA", "MX", "BR", "AU", "RU", "ID"].includes(code);
  if (code && !multiZone && COUNTRY_TIME_ZONES[code]) return COUNTRY_TIME_ZONES[code];
  if (code === "US") {
    const region = ` ${fold(record.stateRegion || record.region)} `;
    const city = ` ${fold(record.city)} `;
    // Bare "Washington" means Washington, DC (owner rule); only "Washington State" / WA is Pacific.
    if (/district of columbia|\bdc\b/.test(region) || /^ washington $/.test(region)) return "America/New_York";
    for (const [re, zone] of US_STATE_ZONES) if (re.test(region)) return zone;
    for (const [re, zone] of US_CITY_ZONES) if (re.test(city)) return zone;
  }
  if (validTimeZone(record.timeZone)) return record.timeZone;
  return COUNTRY_TIME_ZONES[code] || "UTC";
}

/* ------------------------------------------------------------------ dates */

function zoneOffsetMs(utcMs, zone) {
  const parts = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  }).formatToParts(new Date(utcMs)).forEach(p => { parts[p.type] = p.value; });
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

/** Local wall clock at `zone` → UTC ms (handles DST by re-checking the offset). */
function localToUtcMs(dateStr, timeStr, zone) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh = 0, mm = 0, ss = 0] = (timeStr || "00:00:00").split(":").map(n => Number(n) || 0);
  const guess = Date.UTC(y, m - 1, d, hh, mm, ss);
  let utc = guess - zoneOffsetMs(guess, zone);
  utc = guess - zoneOffsetMs(utc, zone);
  return utc;
}

function localParts(utcMs, zone) {
  const parts = {};
  new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  }).formatToParts(new Date(utcMs)).forEach(p => { parts[p.type] = p.value; });
  return {date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}`};
}

function to24h(timeText = "") {
  const m = clean(timeText).match(/^(\d{1,2})(?:[:h.](\d{2}))?(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return "";
  let hour = Number(m[1]);
  const minute = Number(m[2] || 0);
  const ampm = (m[4] || "").toLowerCase();
  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return "";
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * Parse one start value ("2026-12-20T23:00:00+01:00", "2026-12-20T23:00",
 * "2026-12-20") at the venue's zone.
 * @returns {{eventStartIso, eventEndIso, eventDate, eventTime, eventDay, eventTimeZone, dateOnly}|null}
 */
function parseEventStart(value = "", zone = "UTC", {endValue = "", timeText = ""} = {}) {
  const raw = clean(value);
  if (!raw) return null;
  const tz = validTimeZone(zone) ? zone : "UTC";
  const isoLocal = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{1,2}:\d{2}(?::\d{2})?)(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i);
  let startMs;
  let dateOnly = false;
  if (isoLocal && isoLocal[3]) {
    startMs = Date.parse(raw);
  } else if (isoLocal && isoLocal[2]) {
    startMs = localToUtcMs(isoLocal[1], isoLocal[2], tz);
  } else if (isoLocal) {
    const hhmm = to24h(timeText);
    if (hhmm) startMs = localToUtcMs(isoLocal[1], hhmm, tz);
    else { startMs = localToUtcMs(isoLocal[1], "00:00", tz); dateOnly = true; }
  } else {
    startMs = Date.parse(raw);
  }
  if (!Number.isFinite(startMs)) return null;
  const local = localParts(startMs, tz);
  let endMs = NaN;
  if (endValue) endMs = parseEventStart(endValue, tz)?.endMs ?? NaN;
  if (!Number.isFinite(endMs) && dateOnly) endMs = localToUtcMs(local.date, "23:59:59", tz);
  const weekday = WEEKDAYS[new Date(`${local.date}T12:00:00Z`).getUTCDay()];
  return {
    eventStartIso: new Date(startMs).toISOString(),
    eventEndIso: Number.isFinite(endMs) && endMs >= startMs ? new Date(endMs).toISOString() : "",
    eventDate: local.date,
    eventTime: dateOnly ? "" : local.time,
    eventDay: weekday,
    eventTimeZone: tz,
    dateOnly,
    endMs: Number.isFinite(endMs) ? endMs : startMs
  };
}

/**
 * Canonical date fields for a queue/event record. Prefers proposedDate +
 * proposedTime as typed by a reviewer, then eventStartIso. Returns {} when the
 * record carries no date.
 */
function eventDateFields(record = {}) {
  const zone = timeZoneFor(record);
  const typedDate = clean(record.proposedDate || record.eventDate);
  const typedTime = clean(record.proposedTime || record.eventTime).replace(/\s*UTC$/i, "");
  const startRaw = clean(record.eventStartRaw || record.eventStartIso);
  let parsed = null;
  if (startRaw) parsed = parseEventStart(startRaw, zone, {endValue: record.eventEndRaw || record.eventEndIso || ""});
  if (!parsed && /^\d{4}-\d{2}-\d{2}$/.test(typedDate)) {
    parsed = parseEventStart(typedDate, zone, {timeText: typedTime, endValue: record.eventEndIso || ""});
  }
  if (!parsed) return {};
  const {endMs, dateOnly, ...fields} = parsed;
  return {
    ...fields,
    proposedDate: fields.eventDate,
    proposedTime: fields.eventTime,
    eventDateOnly: dateOnly
  };
}

/** Last moment an event counts as current: its end, else start + grace (default 12h). */
function eventEndMs(record = {}, graceHours = 12) {
  const end = Date.parse(record.eventEndIso || "");
  if (Number.isFinite(end)) return end;
  const start = Date.parse(record.eventStartIso || "");
  if (Number.isFinite(start)) return start + graceHours * 3600 * 1000;
  const date = clean(record.eventDate || record.proposedDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    // No zone known: keep it visible until the day has ended everywhere (UTC-12).
    return Date.parse(`${date}T23:59:59Z`) + 12 * 3600 * 1000;
  }
  return NaN;
}

/* ----------------------------------------------------------------- record */

/**
 * Normalize a discovery record in place-safe fashion (returns a new object).
 * Never blanks a field it cannot parse: an unparseable phone stays in
 * telephoneRaw and the reviewer sees it.
 */
function normalizeDiscoveryRecord(record = {}) {
  const next = {...record};
  const country = record.country || "";
  const phoneIn = record.telephone || record.phone || "";
  if (phoneIn) {
    const phone = normalizePhone(phoneIn, country);
    next.telephoneRaw = record.telephoneRaw || phone.raw;
    next.telephone = phone.e164 || clean(phoneIn);
    next.phone = next.telephone;
    next.phoneNormalized = !!phone.e164;
  }
  if (record.email) next.email = normalizeEmail(record.email) || "";
  if (record.socialMediaHandles || record.instagramHandle) {
    next.socialMediaHandles = normalizeSocials({
      ...(record.socialMediaHandles || {}),
      instagram: record.socialMediaHandles?.instagram || record.instagramHandle || ""
    });
    next.instagramHandle = next.socialMediaHandles.instagram;
  }
  ["artistsOrDjs", "promoters", "genres", "categories"].forEach(key => {
    if (Array.isArray(record[key])) next[key] = uniqueFolded(key === "artistsOrDjs" ? artistNames(record[key]) : key === "promoters" ? promoterNames(record[key]) : record[key]);
  });
  next.timeZone = timeZoneFor(record);
  const isEventish = record.entityKind === "event" || record.eventStartIso || record.proposedDate || record.eventDate;
  if (isEventish) Object.assign(next, eventDateFields({...record, timeZone: next.timeZone}));
  return next;
}

module.exports = {
  countryCode,
  normalizePhone,
  normalizeEmail,
  normalizeHandle,
  normalizeSocials,
  uniqueFolded,
  timeZoneFor,
  parseEventStart,
  eventDateFields,
  eventEndMs,
  localToUtcMs,
  normalizeDiscoveryRecord
};
