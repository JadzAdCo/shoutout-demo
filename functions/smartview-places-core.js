"use strict";
/* Place SMARTview Firestore docs (smartViewPlaces/{canonicalId}) — patron slices + Master Admin CRUD helpers. */

const city = require("./botdee-city-tokens");

const COLLECTION = "smartViewPlaces";
const SMART_TYPE = "SMARTview";
const CATEGORY = "Places";

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max || 400);
}

function flag01(value, defaultOne) {
  const n = Number(value);
  if (n === 0 || n === 1) return n;
  return defaultOne ? 1 : 0;
}

function stringList(raw, maxItems, maxLen) {
  const out = [];
  const rows = Array.isArray(raw) ? raw : (typeof raw === "string" ? raw.split(/\n|,/) : []);
  rows.forEach(row => {
    const value = text(row, maxLen || 200);
    if (!value) return;
    if (!out.includes(value) && out.length < (maxItems || 8)) out.push(value);
  });
  return out;
}

const SCHEMA_V = 2;
/* Closed lists (ADR 0060). Commute kinds are new; venue types are the ones the rotation already uses. */
const COMMUTE_KINDS = Object.freeze(["airport", "transit", "taxi", "late_night", "other"]);
const eventsCoreTypes = () => Object.keys(require("./place-events-core").VENUE_TYPES);

function entryId(raw) {
  const given = text(raw, 24).toLowerCase().replace(/[^a-z0-9]/g, "");
  return given || require("crypto").randomBytes(4).toString("hex");
}

/* A typed list: every entry has an id, text and (when the list has kinds) one value from a closed list.
   Unknown values are refused, never turned into "other". */
function typedList(raw, spec) {
  if (raw == null) return {ok: true, list: null};
  if (!Array.isArray(raw)) return {ok: false, error: `${spec.field}_not_a_list`};
  if (raw.length > spec.max) return {ok: false, error: `${spec.field}_too_many`};
  const list = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== "object") return {ok: false, error: `${spec.field}_entry_invalid`};
    const entry = {id: entryId(item.id)};
    if (seen.has(entry.id)) entry.id = entryId("");
    seen.add(entry.id);
    entry[spec.textKey] = text(item[spec.textKey], spec.textMax);
    if (!entry[spec.textKey]) return {ok: false, error: `${spec.field}_text_missing`};
    if (spec.kindKey) {
      const kind = text(item[spec.kindKey], 24).toLowerCase();
      if (!spec.kinds.includes(kind)) return {ok: false, error: `${spec.field}_${spec.kindKey}_unknown`};
      entry[spec.kindKey] = kind;
    }
    if (spec.extra) entry[spec.extra] = text(item[spec.extra], spec.extraMax);
    list.push(entry);
  }
  return {ok: true, list};
}

function sanitizeTypedFields(data) {
  const out = {};
  const specs = [
    {field: "things", max: 8, textKey: "text", textMax: 240},
    {field: "security", max: 12, textKey: "text", textMax: 240},
    {field: "commute", max: 6, textKey: "text", textMax: 240, kindKey: "kind", kinds: COMMUTE_KINDS},
    {field: "venues", max: 24, textKey: "name", textMax: 80, kindKey: "type", kinds: eventsCoreTypes(), extra: "address", extraMax: 160}
  ];
  let any = false;
  for (const spec of specs) {
    const res = typedList(data[spec.field], spec);
    if (!res.ok) return {ok: false, error: res.error};
    if (res.list) { out[spec.field] = res.list; any = true; }
  }
  return {ok: true, fields: out, any};
}

function resolveCanonicalPlaceId(needle, catalog) {
  const match = city.matchPlacesWithCatalog(needle, catalog || []);
  const tokens = match.tokens || [];
  if (!tokens.length) return "";
  for (const row of catalog || []) {
    if (row.enabled === 0) continue;
    if ((row.canonicalTokens || []).some(token => tokens.includes(token))) return row.placeId;
    if (tokens.some(token => (row.canonicalTokens || []).includes(token))) return row.placeId;
  }
  const packaged = city.findPackagedByAlias(tokens[0]);
  if (packaged) return packaged.placeId;
  return city.slugFromToken(tokens[0]);
}

function resolveCanonicalFromPlaceTokens(placeTokens, catalog) {
  const tokens = Array.isArray(placeTokens) ? placeTokens.filter(Boolean) : [];
  if (!tokens.length) return "";
  for (const row of catalog || []) {
    if (row.enabled === 0) continue;
    if ((row.canonicalTokens || []).some(token => tokens.includes(token))) return row.placeId;
  }
  const needle = tokens.join(" ");
  return resolveCanonicalPlaceId(needle, catalog);
}

function aliasSetForCanonical(canonicalId, catalog) {
  const row = (catalog || []).find(entry => entry.placeId === canonicalId);
  if (!row) return new Set([normalizeCityKey(canonicalId)]);
  const aliases = new Set();
  (row.matchAliases || []).forEach(alias => {
    const key = normalizeCityKey(alias);
    if (key) aliases.add(key);
  });
  (row.canonicalTokens || []).forEach(token => {
    const key = normalizeCityKey(token);
    if (key) aliases.add(key);
  });
  aliases.add(normalizeCityKey(canonicalId.replace(/-/g, " ")));
  return aliases;
}

function normalizeCityKey(value) {
  return city.normalizePlaceNeedle(value).replace(/\s+/g, " ").trim();
}

function clubCityCanonicalId(data, catalog) {
  const cityRaw = [data.city, data.publicCity].filter(Boolean).join(" ");
  if (!cityRaw) return "";
  return resolveCanonicalPlaceId(cityRaw, catalog);
}

function clubMatchesPlaceCanonical(data, canonicalId, catalog) {
  if (!canonicalId) return false;
  const clubCanon = clubCityCanonicalId(data, catalog);
  if (clubCanon && clubCanon === canonicalId) return true;
  const aliases = aliasSetForCanonical(canonicalId, catalog);
  const hay = normalizeCityKey([data.city, data.publicCity, data.state, data.neighborhood].filter(Boolean).join(" "));
  if (!hay) return false;
  for (const alias of aliases) {
    if (!alias) continue;
    if (hay === alias) return true;
    if (city.placePhraseHit(hay, alias)) return true;
  }
  return false;
}

const MAX_BACKGROUNDS = 8;
const STORAGE_PREFIX = "placeBackgrounds/";

/**
 * Saved backgrounds of one place: a short list of {id, path, url} (ADR 0065).
 * path must sit under placeBackgrounds/<placeId>/ and url must be a Firebase Storage address,
 * so the record cannot point at anything else. Returns null when the list is not valid.
 */
function sanitizeBackgrounds(placeId, raw) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const item of raw) {
    if (out.length >= MAX_BACKGROUNDS) break;
    const id = text(item && item.id, 24);
    const path = text(item && item.path, 200);
    const url = text(item && item.url, 800);
    if (!id && !path && !url) continue;
    if (!/^[a-z0-9]{6,24}$/.test(id)) return null;
    if (!path.startsWith(`${STORAGE_PREFIX}${placeId}/`) || path.includes("..")) return null;
    if (!/^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//.test(url)) return null;
    if (!out.some(row => row.id === id)) out.push({id, path, url});
  }
  return out;
}

/** One saved background for this view. rng is injectable so tests can pin the pick. */
function pickBackground(list, rng) {
  const rows = Array.isArray(list) ? list.filter(row => row && row.id && row.url) : [];
  if (!rows.length) return null;
  const roll = typeof rng === "function" ? rng() : Math.random();
  return rows[Math.min(rows.length - 1, Math.floor(roll * rows.length))];
}

/* ---------- Convert the old free-text fields to the typed lists (ADR 0060 Phase 2) ---------- */

const COMMUTE_RULES = [
  ["airport", /airport|terminal|\b(?:cdg|ory|jfk|lga|ewr|lax|lhr|lgw|mxp|lin|fco|ciu|bcn|mad|lis|dca|iad|bwi|mia|atl|sea|san|bkk|hkt|dxb)\b/i],
  ["taxi", /\btaxi|\buber\b|\blyft\b|\bbolt\b|\bcab\b|ride-?share|rideshare/i],
  ["late_night", /late[- ]night|after midnight|night bus|night service|last (?:train|metro|bus)|\b2 ?am\b|\b3 ?am\b/i],
  ["transit", /metro|subway|train|rail|tram|\bbus\b|\brer\b|tube|underground|transit|ferry|\bline \d/i]
];

function guessCommuteKind(line) {
  for (const [kind, re] of COMMUTE_RULES) if (re.test(line)) return kind;
  return "other";
}

function splitLines(value) {
  return String(value == null ? "" : value).split(/\n+/).map(line => text(line, 240)).filter(Boolean);
}

/**
 * Pure: turn one old place record into typed lists plus a list of lines a person should look at.
 * Nothing is dropped silently: lines past a list's limit, commute lines with no clear kind
 * and venues with no type are all flagged.
 */
function convertToTyped(row) {
  const src = row && typeof row === "object" ? row : {};
  const flags = [];
  const flag = (field, line, reason) => flags.push({field, line: text(line, 120), reason});
  const eventsCore = require("./place-events-core");

  const thingsRaw = Array.isArray(src.thingsToDo) ? src.thingsToDo.map(v => text(v, 240)).filter(Boolean) : [];
  thingsRaw.slice(8).forEach(line => flag("things", line, "over_limit"));
  const things = thingsRaw.slice(0, 8).map(value => ({id: entryId(""), text: value}));

  const securityRaw = splitLines(src.securityDetails);
  securityRaw.slice(12).forEach(line => flag("security", line, "over_limit"));
  const security = securityRaw.slice(0, 12).map(value => ({id: entryId(""), text: value}));

  const commuteRaw = splitLines(src.commuteDetails);
  commuteRaw.slice(6).forEach(line => flag("commute", line, "over_limit"));
  const commute = commuteRaw.slice(0, 6).map(value => {
    const kind = guessCommuteKind(value);
    if (kind === "other") flag("commute", value, "kind_unclear");
    return {id: entryId(""), text: value, kind};
  });

  let venueRows = [];
  const listLines = String(src.venueList == null ? "" : src.venueList).split(/\n+/).filter(line => line.trim());
  if (listLines.length) {
    const addressByName = new Map();
    listLines.forEach(line => {
      const parts = line.split("|");
      const name = text(parts[0], 80).toLowerCase();
      if (name && parts[2]) addressByName.set(name, text(parts[2], 160));
    });
    const parsed = eventsCore.parseVenueList(src.venueList);
    venueRows = parsed.map(row => ({name: row.name, type: row.type, address: addressByName.get(row.name.toLowerCase()) || ""}));
    listLines.slice(24).forEach(line => flag("venues", line, "over_limit"));
    venueRows.forEach(row => {
      const written = listLines.find(line => text(line.split("|")[0], 80).toLowerCase() === row.name.toLowerCase()) || "";
      const rawType = text(written.split("|")[1], 24).toLowerCase().replace(/[^a-z]/g, "");
      if (row.type === "other" && rawType !== "other") flag("venues", row.name, rawType ? "type_unknown" : "type_missing");
    });
  } else {
    venueRows = eventsCore.venuesFromClubsAndLounges(src.clubs, src.lounges).map(row => ({name: row.name, type: row.type, address: ""}));
  }
  const venues = venueRows.slice(0, 24).map(row => ({id: entryId(""), name: row.name, type: row.type, address: row.address || ""}));
  return {fields: {things, security, commute, venues}, flags};
}

/** The old text fields, rebuilt from the typed lists, so anything still reading them stays in step. */
function oldFieldsFromTyped(fields) {
  const out = {};
  if (Array.isArray(fields.things)) out.thingsToDo = fields.things.map(item => item.text);
  if (Array.isArray(fields.security)) out.securityDetails = fields.security.map(item => item.text).join("\n");
  if (Array.isArray(fields.commute)) out.commuteDetails = fields.commute.map(item => item.text).join("\n");
  if (Array.isArray(fields.venues)) {
    out.venueList = fields.venues.map(item => [item.name, item.type, item.address].filter((v, i) => i < 2 || v).join("|")).join("\n");
  }
  return out;
}

function sanitizePlaceDoc(data, canonicalId) {
  const id = text(canonicalId || data.canonicalId || data.placeId, 64);
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)) return {ok: false, error: "canonical_id_invalid"};
  const displayName = text(data.displayName, 120) || id.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  const typed = sanitizeTypedFields(data);
  if (!typed.ok) return {ok: false, error: typed.error};
  const derived = typed.any ? oldFieldsFromTyped(typed.fields) : {};
  const backgrounds = sanitizeBackgrounds(id, data.backgrounds);
  if (Array.isArray(data.backgrounds) && backgrounds === null) return {ok: false, error: "backgrounds_invalid"};
  return {
    ok: true,
    row: {
      ...(typed.any ? {schemaV: SCHEMA_V, ...typed.fields} : {}),
      ...(backgrounds ? {backgrounds} : {}),
      canonicalId: id,
      SMARTtype: SMART_TYPE,
      SMARTviewCategory: CATEGORY,
      displayName,
      fullName: text(data.fullName, 160),
      aliases: stringList(data.aliases, 32, 80),
      IsThingstodo: flag01(data.IsThingstodo, 1),
      thingsToDo: derived.thingsToDo || stringList(data.thingsToDo, 8, 240),
      Isbackground: flag01(data.Isbackground, 0),
      backgroundMedia: text(data.backgroundMedia, 120),
      smartViewCss: text(data.smartViewCss, 4000),
      securityDetails: derived.securityDetails != null ? text(derived.securityDetails, 2000) : text(data.securityDetails, 2000),
      commuteDetails: derived.commuteDetails != null ? text(derived.commuteDetails, 2000) : text(data.commuteDetails, 2000),
      venueList: String(derived.venueList != null ? derived.venueList : (data.venueList == null ? "" : data.venueList)).split(/\n+/).map(line => text(line, 110)).filter(Boolean).slice(0, 24).join("\n"),
      clubs: stringList(data.clubs, 4, 80),
      lounges: stringList(data.lounges, 4, 80),
      events: stringList(data.events, 4, 80),
      published: flag01(data.published, 0),
      revision: Number(data.revision || 0)
    }
  };
}

function placeTabsFromDoc(doc, nowMs) {
  const row = doc && typeof doc === "object" ? doc : {};
  const typedV2 = row.schemaV === SCHEMA_V;
  const things = (typedV2 && Array.isArray(row.things)
    ? row.things.map(item => item && item.text)
    : (row.IsThingstodo === 1 && Array.isArray(row.thingsToDo) ? row.thingsToDo : []))
    .map(title => ({title: text(title, 200)}))
    .filter(item => item.title);
  const security = [];
  const secText = typedV2 && Array.isArray(row.security) ? "" : text(row.securityDetails, 2000);
  if (typedV2 && Array.isArray(row.security)) {
    row.security.forEach(item => { const title = text(item && item.text, 240); if (title) security.push({title}); });
  }
  if (secText) {
    secText.split(/\n+/).forEach(line => {
      const title = text(line, 240);
      if (title) security.push({title});
    });
  }
  const commute = [];
  if (typedV2 && Array.isArray(row.commute)) {
    row.commute.forEach(item => {
      const title = text(item && item.text, 240);
      if (title && commute.length < 6) commute.push({title, kind: text(item.kind, 24)});
    });
  } else {
    text(row.commuteDetails, 2000).split(/\n+/).forEach(line => {
      const title = text(line, 240);
      if (title && commute.length < 6) commute.push({title});
    });
  }
  const eventsCore = require("./place-events-core");
  const events = (Array.isArray(row.topEvents) ? row.topEvents : []).slice(0, eventsCore.MAX_TOP_EVENTS).filter(item => item && item.title);
  let venueRows = typedV2 && Array.isArray(row.venues)
    ? row.venues.map(item => ({name: text(item && item.name, 80), type: text(item && item.type, 24)})).filter(item => item.name)
    : eventsCore.parseVenueList(row.venueList);
  if (!venueRows.length) venueRows = eventsCore.venuesFromClubsAndLounges(row.clubs, row.lounges);
  const picked = eventsCore.venueRows(venueRows, text(row.canonicalId, 64), Number(nowMs) || Date.now());
  return {things, security, commute, events, venues: picked.rows, venuesMore: picked.more};
}

function publicPatronSlice(row) {
  if (!row || row.published !== 1) return null;
  return {
    canonicalId: row.canonicalId,
    displayName: row.displayName,
    fullName: text(row.fullName, 160),
    aliases: Array.isArray(row.aliases) ? row.aliases.slice(0, 32) : [],
    IsThingstodo: row.IsThingstodo === 1 ? 1 : 0,
    thingsToDo: row.IsThingstodo === 1 ? (row.thingsToDo || []).slice(0, 8) : [],
    Isbackground: row.Isbackground === 1 ? 1 : 0,
    backgroundMedia: row.Isbackground === 1 ? text(row.backgroundMedia, 120) : "",
    smartViewCss: text(row.smartViewCss, 4000),
    securityDetails: text(row.securityDetails, 2000),
    commuteDetails: text(row.commuteDetails, 2000),
    venueList: text(row.venueList, 3000),
    clubs: Array.isArray(row.clubs) ? row.clubs.slice(0, 4) : [],
    lounges: Array.isArray(row.lounges) ? row.lounges.slice(0, 4) : [],
    backgrounds: sanitizeBackgrounds(row.canonicalId, row.backgrounds) || [],
    ...(row.schemaV === SCHEMA_V ? {
      schemaV: SCHEMA_V,
      things: Array.isArray(row.things) ? row.things.slice(0, 8) : [],
      security: Array.isArray(row.security) ? row.security.slice(0, 12) : [],
      commute: Array.isArray(row.commute) ? row.commute.slice(0, 6) : [],
      venues: Array.isArray(row.venues) ? row.venues.slice(0, 24) : []
    } : {}),
    published: 1
  };
}

function isCityOnlyPlaceExplore(classified, raw) {
  if (!classified || classified.intent === "none") return false;
  if (!(classified.placeTokens || []).length) return false;
  const needle = city.normalizePlaceNeedle(raw) || "";
  if (/\b(?:room smart|smart\s*card|smartview|reservation room)\b/.test(needle)) return false;
  if (/\breservations?\b/.test(needle) && /\b(?:room|vip)\b/.test(needle)) return false;
  if (/\b(?:club|clubs|lounge|lounges|bar|bars|venue|venues|nightclub|restaurants?|dining|sushi|tapas|eat|food)\b/.test(needle)) {
    return false;
  }
  if (classified.intent === "dining") return false;
  if ((classified.cuisineTokens || []).length) return false;
  if ((classified.leftoverTokens || []).length) return false;
  return true;
}

function isExplicitVenueOrDiningExplore(classified, raw) {
  if (!classified || classified.intent === "none") return false;
  if (classified.intent === "dining") return true;
  if ((classified.cuisineTokens || []).length) return true;
  if ((classified.leftoverTokens || []).length) return true;
  const needle = city.normalizePlaceNeedle(raw) || "";
  return /\b(?:club|clubs|lounge|lounges|bar|bars|venue|venues|nightclub|restaurant|restaurants|dining|sushi|tapas|eat|food)\b/.test(needle);
}

module.exports = {
  COLLECTION,
  SCHEMA_V,
  COMMUTE_KINDS,
  SMART_TYPE,
  CATEGORY,
  text,
  stringList,
  sanitizePlaceDoc,
  sanitizeBackgrounds,
  convertToTyped,
  oldFieldsFromTyped,
  guessCommuteKind,
  pickBackground,
  MAX_BACKGROUNDS,
  resolveCanonicalPlaceId,
  resolveCanonicalFromPlaceTokens,
  aliasSetForCanonical,
  clubMatchesPlaceCanonical,
  clubCityCanonicalId,
  placeTabsFromDoc,
  publicPatronSlice,
  isCityOnlyPlaceExplore,
  isExplicitVenueOrDiningExplore
};