"use strict";

/* Place SMARTview: top events of the week and venue rotation (s3.5.087, ADR 0033).
   Pure functions only: no Firestore, no clock of their own. The callers pass "now". */

const COLLECTION = "placeEvents";
const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_EVENT_MS = 6 * 60 * 60 * 1000;
const KEEP_AFTER_END_MS = DAY_MS;
const WEEK_MS = 7 * DAY_MS;
const MONTH_MS = 31 * DAY_MS;
const MAX_TOP_EVENTS = 4;
const MIN_WEEK_EVENTS = 2;
const MAX_VENUES_SHOWN = 4;
const MIN_VENUE_TYPES = 3;
const MAX_VENUES_LISTED = 24;

const VENUE_TYPES = Object.freeze({
  bigroom: "Big-room club",
  underground: "Underground",
  beach: "Beach or rooftop",
  lounge: "Lounge or cocktail bar",
  live: "Live music",
  club: "Club",
  other: "Venue"
});

function text(value, max) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
}

function count(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2000000000) : 0;
}

function validTimeZone(zone) {
  const name = text(zone, 64);
  if (!name) return "";
  try {
    new Intl.DateTimeFormat("en-US", {timeZone: name}).format(new Date(0));
    return name;
  } catch (_) {
    return "";
  }
}

function httpsUrl(value) {
  const raw = text(value, 300);
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString().slice(0, 300) : "";
  } catch (_) {
    return "";
  }
}

function handle(value) {
  return text(value, 80).replace(/^@+/, "").replace(/[^A-Za-z0-9._-]/g, "");
}

function timeMs(value) {
  if (typeof value === "number" && Number.isFinite(value)) return Math.floor(value);
  const ms = Date.parse(String(value || ""));
  return Number.isFinite(ms) ? ms : 0;
}

/** Clean one event the admin typed. Returns {ok, row} or {ok:false, error}. */
function sanitizeEvent(data, eventId) {
  const d = data || {};
  const placeId = text(d.placeId, 64);
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(placeId)) return {ok: false, error: "place_id_invalid"};
  const artistName = text(d.artistName, 120);
  const eventName = text(d.eventName, 160);
  if (!artistName && !eventName) return {ok: false, error: "name_required"};
  const startAtMs = timeMs(d.startAt != null ? d.startAt : d.startAtMs);
  if (!startAtMs) return {ok: false, error: "start_required"};
  let endAtMs = timeMs(d.endAt != null ? d.endAt : d.endAtMs);
  if (!endAtMs || endAtMs <= startAtMs) endAtMs = startAtMs + DEFAULT_EVENT_MS;
  const id = text(eventId || d.eventId, 64) || "";
  return {
    ok: true,
    row: {
      eventId: id,
      placeId,
      artistName,
      eventName,
      venueName: text(d.venueName, 120),
      startAtMs,
      endAtMs,
      timeZone: validTimeZone(d.timeZone) || "UTC",
      ticketUrl: httpsUrl(d.ticketUrl),
      youtubeHandle: handle(d.youtubeHandle),
      instagramHandle: handle(d.instagramHandle),
      youtubeSubscribers: count(d.youtubeSubscribers),
      instagramFollowers: count(d.instagramFollowers),
      reachAsOf: text(d.reachAsOf, 20),
      pinned: d.pinned === 1 || d.pinned === true ? 1 : 0,
      hidden: d.hidden === 1 || d.hidden === true ? 1 : 0,
      source: "manual",
      expireAtMs: endAtMs + KEEP_AFTER_END_MS
    }
  };
}

/** Artist reach: the larger of YouTube subscribers and Instagram followers. */
function reachOf(event) {
  return Math.max(count(event && event.youtubeSubscribers), count(event && event.instagramFollowers));
}

function artistKey(event) {
  return text((event && (event.artistName || event.eventName)) || "", 120).toLowerCase();
}

/** Up to four upcoming events for a place: this week, widening to the month when fewer than two; one per artist. */
function topEvents(events, nowMs, options) {
  const max = Math.min(MAX_TOP_EVENTS, Math.max(1, Number(options && options.max) || MAX_TOP_EVENTS));
  const live = (Array.isArray(events) ? events : []).filter(event => (
    event && event.hidden !== 1 && Number(event.endAtMs) > nowMs && Number(event.startAtMs) > 0
  ));
  const within = windowMs => live.filter(event => Number(event.startAtMs) <= nowMs + windowMs);
  let pool = within(WEEK_MS);
  if (pool.length < MIN_WEEK_EVENTS) pool = within(MONTH_MS);
  const rank = (a, b) => (
    (b.pinned === 1 ? 1 : 0) - (a.pinned === 1 ? 1 : 0)
    || reachOf(b) - reachOf(a)
    || Number(a.startAtMs) - Number(b.startAtMs)
  );
  const seen = new Set();
  const out = [];
  pool.slice().sort(rank).forEach(event => {
    const key = artistKey(event);
    if (!key || seen.has(key) || out.length >= max) return;
    seen.add(key);
    out.push(event);
  });
  return out;
}

/** Card row for one event. Dates stay as ISO plus zone so the card formats them in the patron's language. */
function eventRow(event) {
  const title = text(event.artistName || event.eventName, 120);
  const sub = [event.artistName && event.eventName ? event.eventName : "", event.venueName].filter(Boolean).join(" · ");
  const row = {
    title,
    blurb: text(sub, 200),
    startAt: new Date(Number(event.startAtMs)).toISOString(),
    timeZone: event.timeZone || "UTC"
  };
  if (event.ticketUrl) row.ticketUrl = event.ticketUrl;
  return row;
}

function titleCaseWords(value) {
  return String(value || "").split(/\s+/).filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** Parse "Name | type" lines. Unknown or missing types become "other". At most 24 venues. */
function parseVenueList(value) {
  const rows = [];
  const seen = new Set();
  String(value || "").split(/\n+/).forEach(line => {
    const parts = line.split("|");
    const name = text(parts[0], 80);
    if (!name || seen.has(name.toLowerCase()) || rows.length >= MAX_VENUES_LISTED) return;
    seen.add(name.toLowerCase());
    const rawType = text(parts[1], 24).toLowerCase().replace(/[^a-z]/g, "");
    rows.push({name, type: Object.prototype.hasOwnProperty.call(VENUE_TYPES, rawType) ? rawType : "other"});
  });
  return rows;
}

/** Same clubs and lounges the place record already holds, used until a typed venue list exists. */
function venuesFromClubsAndLounges(clubs, lounges) {
  const rows = [];
  (Array.isArray(clubs) ? clubs : []).forEach(name => name && rows.push({name: text(name, 80), type: "club"}));
  (Array.isArray(lounges) ? lounges : []).forEach(name => name && rows.push({name: text(name, 80), type: "lounge"}));
  return rows;
}

/* Small seeded random generator, so a place shows the same four venues all day. */
function seededRandom(seedText) {
  let h = 1779033703 ^ String(seedText).length;
  for (let i = 0; i < String(seedText).length; i += 1) {
    h = Math.imul(h ^ String(seedText).charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rng) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Four venues for today with at least three different types when the list has that many. */
function pickVenues(venues, seedText) {
  const list = Array.isArray(venues) ? venues.filter(v => v && v.name) : [];
  if (list.length <= MAX_VENUES_SHOWN) return list.slice();
  const rng = seededRandom(seedText);
  const byType = new Map();
  shuffled(list, rng).forEach(v => {
    if (!byType.has(v.type)) byType.set(v.type, []);
    byType.get(v.type).push(v);
  });
  const types = shuffled([...byType.keys()], rng);
  const picked = [];
  types.slice(0, Math.min(MIN_VENUE_TYPES, types.length)).forEach(type => picked.push(byType.get(type).shift()));
  const rest = shuffled(list.filter(v => !picked.includes(v)), rng);
  while (picked.length < MAX_VENUES_SHOWN && rest.length) picked.push(rest.shift());
  return picked.slice(0, MAX_VENUES_SHOWN);
}

function dayKey(nowMs, timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", {timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date(nowMs));
  } catch (_) {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

function venueRows(venues, placeId, nowMs) {
  const all = Array.isArray(venues) ? venues : [];
  const shown = pickVenues(all, `${placeId}|${dayKey(nowMs, "UTC")}`);
  const rows = shown.map(v => ({title: v.name, blurb: VENUE_TYPES[v.type] || VENUE_TYPES.other}));
  const more = all.length - shown.length;
  return {rows, more: more > 0 ? more : 0};
}

module.exports = {
  COLLECTION,
  DAY_MS,
  KEEP_AFTER_END_MS,
  MAX_TOP_EVENTS,
  MAX_VENUES_SHOWN,
  MAX_VENUES_LISTED,
  VENUE_TYPES,
  text,
  count,
  sanitizeEvent,
  reachOf,
  topEvents,
  eventRow,
  parseVenueList,
  venuesFromClubsAndLounges,
  pickVenues,
  venueRows,
  dayKey,
  titleCaseWords
};
