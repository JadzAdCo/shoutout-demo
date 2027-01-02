/**
 * Shows and events on a venue's own website.
 *
 * A venue site keeps its programme on /shows, /events or /calendar, often far more than the home
 * page has, and in two forms the crawler can read without a browser:
 *  - schema.org Event data (JSON-LD);
 *  - the data a Next.js page carries for itself (__next_f / __NEXT_DATA__), which also holds the
 *    line-up, genre, age rule and status.
 * A page that loads more shows while a person scrolls usually has month pages (/calendar/2027-05):
 * those are followed from the last month found.
 *
 * Rules: docs/adr/0068-venues-and-their-events.md. No network here: the caller passes fetchPage.
 */

"use strict";

const MAX_EVENTS_PER_VENUE = 100;
const MAX_EVENT_PAGES = 3;
const MAX_CALENDAR_PAGES = 6;

const EVENT_WORD_RE = /^(?:shows?|events?|upcoming(?:-(?:shows|events))?|whats-on|what-s-on|concerts?|gigs?|agenda|program(?:me|ma|m)?|programmation|veranstaltungen|eventos|evenements|calendar|calendario|kalender|schedule|line-?up|live-music|tour-dates|all-(?:shows|events)|events?-calendar)$/i;
const NOT_LISTING_RE = /private|corporate|wedding|hire|rental|book|policy|past|archive|gift/i;
const MONTH_PATH_RE = /\/(\d{4})[-/](\d{2})\/?$/;

const text = value => String(value == null ? "" : value).trim();

function decodeEntities(value = "") {
  let out = text(value);
  for (let i = 0; i < 2; i++) {
    out = out.replace(/&quot;|&#0?34;/gi, "\"").replace(/&#0?39;|&apos;|&rsquo;/gi, "'").replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&amp;/gi, "&");
  }
  return out;
}

function plain(value = "", max = 2000) {
  return decodeEntities(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Same-site pages that list the venue's programme, best first. Detail pages of one show are left out. */
function listEventPageUrls(html = "", baseUrl = "") {
  let origin;
  try { origin = new URL(baseUrl).origin; } catch (_e) { return []; }
  const found = new Map();
  for (const match of String(html || "").matchAll(/<a\b[^>]*?\bhref\s*=\s*["']([^"'#]+)/gi)) {
    let url;
    try { url = new URL(decodeEntities(match[1]), baseUrl); } catch (_e) { continue; }
    if (url.origin !== origin) continue;
    const parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length || parts.some(part => NOT_LISTING_RE.test(part))) continue;
    const month = MONTH_PATH_RE.test(url.pathname);
    const last = month ? parts.slice(0, -1).join("/").replace(/\/\d{4}$/, "").split("/").pop() : parts[parts.length - 1].replace(/\.(?:html?|php|aspx?)$/i, "");
    if (!EVENT_WORD_RE.test(last)) continue;
    const key = `${origin}${url.pathname.replace(/\/$/, "")}`;
    if (!found.has(key)) found.set(key, {url: key, rank: (month ? 10 : 0) + parts.length});
  }
  return [...found.values()].sort((a, b) => a.rank - b.rank || a.url.length - b.url.length).map(row => row.url);
}

/** Month pages from the last month already read onwards, built from one month link on the site. */
function calendarUrlsAfter(monthUrl = "", lastIso = "", count = MAX_CALENDAR_PAGES) {
  const match = text(monthUrl).match(MONTH_PATH_RE);
  const start = new Date(lastIso || "");
  if (!match || Number.isNaN(start.getTime())) return [];
  const separator = match[0].charAt(5);
  const prefix = monthUrl.slice(0, match.index);
  return Array.from({length: count}, (_, i) => {
    const month = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    return `${prefix}/${month.getUTCFullYear()}${separator}${String(month.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** Text a Next.js page carries for itself, decoded. "" on other sites. */
function embeddedPageText(html = "") {
  const source = String(html || "");
  let out = "";
  for (const match of source.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)\s*<\/script>/g)) {
    try {
      const chunk = JSON.parse(match[1])[1];
      if (typeof chunk === "string") out += chunk;
    } catch (_e) { /* not a data chunk */ }
  }
  const next = source.match(/<script[^>]+id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  return next ? `${out}\n${next[1]}` : out;
}

/** End index of the JSON object that starts at `from`, or -1. */
function objectEnd(source, from) {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === "\\") i += 1;
      else if (ch === "\"") quoted = false;
    } else if (ch === "\"") quoted = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

const START_KEYS = ["start_date_local", "startDate", "start_date", "startsAt", "starts_at", "start_datetime_utc", "eventDate"];

/** Objects in the page data that have a title and a start date. */
function embeddedEventObjects(html = "") {
  const source = embeddedPageText(html);
  if (!source) return [];
  const out = [];
  const keyRe = new RegExp(`"(?:${START_KEYS.join("|")})"\\s*:\\s*"\\d{4}-\\d{2}`, "g");
  const opens = [];
  let scanned = 0;
  let quoted = false;
  let done = -1;
  let match;
  while ((match = keyRe.exec(source)) && out.length < MAX_EVENTS_PER_VENUE * 2) {
    // Walk forward once, keeping the open braces, so the enclosing object is known at each date.
    for (; scanned < match.index; scanned++) {
      const ch = source[scanned];
      if (quoted) {
        if (ch === "\\") scanned += 1;
        else if (ch === "\"") quoted = false;
      } else if (ch === "\"") quoted = true;
      else if (ch === "{") opens.push(scanned);
      else if (ch === "}") opens.pop();
    }
    const from = opens[opens.length - 1];
    if (from === undefined || from <= done) continue;
    const to = objectEnd(source, from);
    if (to < 0) continue;
    try {
      const item = JSON.parse(source.slice(from, to + 1));
      if (text(item.name || item.title)) {
        out.push(item);
        done = to;
      }
    } catch (_e) { /* not one whole object */ }
  }
  return out;
}

function imageUrls(value) {
  return (Array.isArray(value) ? value : [value]).map(item => text(typeof item === "string" ? item : item?.url || item?.contentUrl))
    .filter(url => /^https?:\/\//i.test(url)).slice(0, 8);
}

function ageRule(value = "") {
  const match = String(value || "").match(/\ball ages\b|\b(?:18|19|21)\s*(?:\+|and (?:over|up|older)|& (?:over|up))/i);
  if (!match) return "";
  return /all/i.test(match[0]) ? "All ages" : `${match[0].match(/\d+/)[0]}+`;
}

const names = value => (Array.isArray(value) ? value : value ? [value] : [])
  .map(item => decodeEntities(typeof item === "string" ? item : item?.name || "")).filter(Boolean).slice(0, 12);

/** Where the source says an event takes place, or null. Accepts schema.org Place and page data. */
function placeOf(value) {
  const place = Array.isArray(value) ? value[0] : value;
  if (!place || typeof place !== "object" || !text(place.name)) return null;
  const address = place.address && typeof place.address === "object" ? place.address : place.location && typeof place.location === "object" ? place.location : {};
  const country = address.addressCountry || address.country || "";
  const geo = place.geo || address;
  const number = v => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  return {
    name: decodeEntities(place.name),
    street: text(address.streetAddress || address.street_address),
    city: text(address.addressLocality || address.locality || address.city),
    region: text(address.addressRegion || address.region),
    postalCode: text(address.postalCode || address.postal_code),
    country: text(typeof country === "string" ? country : country?.name),
    latitude: number(geo.latitude),
    longitude: number(geo.longitude)
  };
}

/** Page-data object → the raw fields the crawl core turns into an event, or null. */
function rawFromEmbedded(item = {}) {
  const status = text(item.status_code || item.eventStatus || item.status);
  if (/cancel/i.test(status) || /upsell|parking|fast ?lane/i.test(text(item.type))) return null;
  const day = text(item.start_date_local);
  const start = text(item.datetime_local) || (day ? [day, text(item.start_time_local)].filter(Boolean).join("T") : "")
    || text(START_KEYS.map(key => item[key]).find(Boolean));
  const title = plain(item.name || item.title, 180);
  if (!title || !start) return null;
  const info = plain(item.description || item.important_info || item.info || "");
  const link = text(item.url || item.ticketUrl || item.ticket_url);
  return {
    title, start, link,
    end: text(item.datetime_local_end || item.endDate || item.end_date),
    description: info,
    artists: names(item.artists || item.performers || item.lineup),
    genres: [text(typeof item.genre === "string" ? item.genre : item.genre?.name)].filter(genre => genre && !/^(?:other|undefined)$/i.test(genre)),
    images: imageUrls(item.image || (Array.isArray(item.images) ? item.images[0] : item.images)),
    age: ageRule(info),
    status: status.toLowerCase(),
    place: placeOf(item.venue)
  };
}

/**
 * Read the venue's programme pages.
 * @param {{html: string, url: string, fetchPage: (url: string) => Promise<string>, eventsOf: (html: string) => Object[], known?: {url: string, html: string}[], shouldStop?: () => boolean}} opts
 * @returns {Promise<{pages: {url: string, html: string}[], failed: {url: string, error: string}[]}>} programme pages only; `known` pages were read already and are not returned again
 */
async function readEventPages({html = "", url = "", fetchPage, eventsOf: parse, known = [], shouldStop = () => false} = {}) {
  const parsed = new Map();
  const eventsOf = body => {
    if (!parsed.has(body)) parsed.set(body, parse(body));
    return parsed.get(body);
  };
  const clean = value => text(value).replace(/\/$/, "");
  const pages = [];
  const failed = [];
  const seen = [];
  const tried = new Set([clean(url)]);
  const read = async (target, quiet = false) => {
    if (tried.has(target)) return null;
    tried.add(target);
    const before = known.find(page => clean(page.url) === target);
    if (before) {
      seen.push(before);
      return before;
    }
    if (shouldStop()) return null;
    try {
      const page = {url: target, html: String(await fetchPage(target) || "")};
      pages.push(page);
      seen.push(page);
      return page;
    } catch (error) {
      if (!quiet) failed.push({url: target, error: text(error?.message || error).slice(0, 160)});
      return null;
    }
  };
  let listed = listEventPageUrls(html, url);
  const guessed = !listed.length;
  if (guessed) {
    try { listed = ["/events", "/shows", "/calendar"].map(path => new URL(path, url).href); } catch (_e) { listed = []; }
  }
  for (const target of listed.filter(item => !MONTH_PATH_RE.test(item)).slice(0, MAX_EVENT_PAGES)) {
    const page = await read(target, guessed);
    // A guessed address that has events is the programme: no need to try the next guess.
    if (guessed && page && eventsOf(page.html).length) break;
  }
  const monthUrl = [html, ...seen.map(page => page.html)].flatMap(body => listEventPageUrls(body, url)).find(item => MONTH_PATH_RE.test(item));
  if (monthUrl) {
    const starts = [html, ...seen.map(page => page.html)].flatMap(body => eventsOf(body)).map(row => row.eventStartIso).filter(Boolean).sort();
    const from = starts.length ? starts[starts.length - 1] : new Date().toISOString();
    let empty = 0;
    for (const target of calendarUrlsAfter(monthUrl, from)) {
      const page = await read(target);
      if (!page) break;
      empty = eventsOf(page.html).length ? 0 : empty + 1;
      if (empty >= 2) break;
    }
  }
  return {pages, failed};
}

module.exports = {
  MAX_EVENTS_PER_VENUE,
  listEventPageUrls,
  calendarUrlsAfter,
  embeddedPageText,
  embeddedEventObjects,
  rawFromEmbedded,
  imageUrls,
  ageRule,
  placeOf,
  decodeEntities,
  plain,
  readEventPages
};
