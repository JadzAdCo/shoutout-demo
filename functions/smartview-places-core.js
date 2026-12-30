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

function sanitizePlaceDoc(data, canonicalId) {
  const id = text(canonicalId || data.canonicalId || data.placeId, 64);
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)) return {ok: false, error: "canonical_id_invalid"};
  const displayName = text(data.displayName, 120) || id.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase());
  const typed = sanitizeTypedFields(data);
  if (!typed.ok) return {ok: false, error: typed.error};
  return {
    ok: true,
    row: {
      ...(typed.any ? {schemaV: SCHEMA_V, ...typed.fields} : {}),
      canonicalId: id,
      SMARTtype: SMART_TYPE,
      SMARTviewCategory: CATEGORY,
      displayName,
      fullName: text(data.fullName, 160),
      aliases: stringList(data.aliases, 32, 80),
      IsThingstodo: flag01(data.IsThingstodo, 1),
      thingsToDo: stringList(data.thingsToDo, 8, 240),
      Isbackground: flag01(data.Isbackground, 0),
      backgroundMedia: text(data.backgroundMedia, 120),
      smartViewCss: text(data.smartViewCss, 4000),
      securityDetails: text(data.securityDetails, 2000),
      commuteDetails: text(data.commuteDetails, 2000),
      venueList: String(data.venueList == null ? "" : data.venueList).split(/\n+/).map(line => text(line, 110)).filter(Boolean).slice(0, 24).join("\n"),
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