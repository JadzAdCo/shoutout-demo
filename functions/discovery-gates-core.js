/**
 * AI crawl import gates, establishment-duplicate matching, and club vs event kind.
 * Master Admin ticks which datapoints must be present before Approve / mass onboard.
 * Duplicates: same phone OR same physical address OR same club name (city aliases apply).
 */
"use strict";

const CONTACT_MODES = [
  {key: "phoneOrEmail", label: "Phone or Email (at least one)"},
  {key: "phone", label: "Phone required"},
  {key: "email", label: "Email required"},
  {key: "none", label: "Contact optional"}
];

const DISCOVERY_CSV_COLUMNS = [
  {key: "recordKind", header: "recordKind", sampleClub: "club", sampleEvent: "event"},
  {key: "crawlType", header: "crawlType", sampleClub: "nightclub", sampleEvent: "comedyShow"},
  {key: "name", header: "name", sampleClub: "Jimmy'z Monte-Carlo", sampleEvent: "Friday Comedy Night"},
  {key: "venueName", header: "venue", optional: true, sampleClub: "", sampleEvent: "Comedy House Paris"},
  {key: "genres", header: "genres", sampleClub: "Hip Hop, House", sampleEvent: "Comedy"},
  {key: "artistsOrDjs", header: "artistsOrDjs", sampleClub: "Resident DJs", sampleEvent: "Featured comics"},
  {key: "promoters", header: "promoters", sampleClub: "", sampleEvent: ""},
  {key: "address", header: "address", sampleClub: "26 Avenue Princesse Grace", sampleEvent: "12 Rue de la Gaite"},
  {key: "city", header: "city", sampleClub: "Monte Carlo", sampleEvent: "Paris"},
  {key: "country", header: "country", sampleClub: "Monaco", sampleEvent: "France"},
  {key: "phone", header: "phone", sampleClub: "+37798067000", sampleEvent: "+33144556677"},
  {key: "email", header: "email", sampleClub: "", sampleEvent: "comedy@example.com"},
  {key: "instagram", header: "instagram", sampleClub: "jimmyzmontecarlo", sampleEvent: ""},
  {key: "facebook", header: "facebook", sampleClub: "", sampleEvent: ""},
  {key: "website", header: "website", sampleClub: "https://www.montecarlosbm.com/en/jimmyz", sampleEvent: "https://www.example-comedy.fr"},
  {key: "date", header: "date", sampleClub: "", sampleEvent: "2026-12-18"},
  {key: "time", header: "time", sampleClub: "", sampleEvent: "21:00"},
  {key: "description", header: "description", sampleClub: "Iconic Monte-Carlo nightclub.", sampleEvent: "Stand-up comedy with featured artists."},
  {key: "ticketUrl", header: "ticketUrl", sampleClub: "", sampleEvent: "https://www.eventbrite.com/e/example"},
  {key: "sourceUrl", header: "sourceUrl", sampleClub: "https://www.montecarlosbm.com/en/jimmyz", sampleEvent: "https://www.example-comedy.fr/friday"},
  {key: "placesId", header: "placesId", sampleClub: "", sampleEvent: ""}
];

const IMPORT_GATE_FIELDS = [
  {key: "name", label: "Name", group: "identity", appliesTo: "both", defaultVenue: 1, defaultEvent: 1},
  {key: "genres", label: "Genre", group: "nightlife", appliesTo: "both", defaultVenue: 1, defaultEvent: 1},
  {key: "artistsOrDjs", label: "DJ(s)/Artist(s)", group: "nightlife", appliesTo: "venue", defaultVenue: 1, defaultEvent: 0},
  {key: "promoters", label: "Promoter(s)", group: "nightlife", appliesTo: "both", defaultVenue: 0, defaultEvent: 0},
  {key: "address", label: "Address", group: "location", appliesTo: "both", defaultVenue: 1, defaultEvent: 1},
  {key: "city", label: "City", group: "location", appliesTo: "both", defaultVenue: 1, defaultEvent: 1},
  {key: "country", label: "Country", group: "location", appliesTo: "both", defaultVenue: 1, defaultEvent: 1},
  {key: "phone", label: "Phone", group: "contact", appliesTo: "both", defaultVenue: 0, defaultEvent: 0},
  {key: "email", label: "Email", group: "contact", appliesTo: "both", defaultVenue: 0, defaultEvent: 0},
  {key: "instagram", label: "Instagram", group: "social", appliesTo: "both", defaultVenue: 0, defaultEvent: 0},
  {key: "date", label: "Date", group: "schedule", appliesTo: "event", defaultVenue: 0, defaultEvent: 1},
  {key: "time", label: "Time", group: "schedule", appliesTo: "event", defaultVenue: 0, defaultEvent: 1}
];

const NIGHTLIFE_VENUE_FIELDS = {
  name: 1, genres: 1, artistsOrDjs: 1, promoters: 0, address: 1, city: 1, country: 1,
  phone: 0, email: 0, instagram: 0, date: 0, time: 0
};
const NIGHTLIFE_EVENT_FIELDS = {
  name: 1, genres: 1, artistsOrDjs: 1, promoters: 0, address: 1, city: 1, country: 1,
  phone: 0, email: 0, instagram: 0, date: 1, time: 1
};
// A hall's acts belong to its shows, so the venue itself needs no DJ(s)/Artist(s).
const LIVE_VENUE_FIELDS = {...NIGHTLIFE_VENUE_FIELDS, artistsOrDjs: 0};
const DAYTIME_EVENT_FIELDS = {
  name: 1, genres: 1, artistsOrDjs: 0, promoters: 0, address: 1, city: 1, country: 1,
  phone: 0, email: 0, instagram: 0, date: 1, time: 1
};

const CRAWL_TYPE_CATALOG = [
  {key: "nightclub", label: "Nightclub", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "club", label: "Club", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "beachClub", label: "Beach Club", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "lounge", label: "Lounge", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "rooftopLounge", label: "Rooftop Lounge", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "rooftopBar", label: "Rooftop Bar", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "dayClub", label: "Day Club", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "bar", label: "Bar", family: "venue", fields: NIGHTLIFE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "liveVenue", label: "Live Venue", family: "venue", fields: LIVE_VENUE_FIELDS, contactMode: "phoneOrEmail"},
  {key: "comedyShow", label: "Comedy Show", family: "event", fields: NIGHTLIFE_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "concert", label: "Concert", family: "event", fields: NIGHTLIFE_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "ticketedShow", label: "Ticketed Show", family: "event", fields: NIGHTLIFE_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "promoterEvent", label: "Promoter Event", family: "event", fields: NIGHTLIFE_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "event", label: "Event", family: "event", fields: NIGHTLIFE_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "daytimeEvent", label: "Daytime Event", family: "event", fields: DAYTIME_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "fleaMarket", label: "Flea Market", family: "event", fields: DAYTIME_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "farmersMarket", label: "Farmers Market", family: "event", fields: DAYTIME_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "communityMarket", label: "Community Market", family: "event", fields: DAYTIME_EVENT_FIELDS, contactMode: "phoneOrEmail"},
  {key: "festival", label: "Festival", family: "event", fields: DAYTIME_EVENT_FIELDS, contactMode: "phoneOrEmail"}
];

const DEFAULT_PAST_EVENT_POLICY = {
  ignoreOnCrawl: 1,
  retireAfterDays: 14,
  removeAfterDays: 14
};

/** Cities people use interchangeably (Monaco / Monte Carlo is the owner example). */
const CITY_ALIAS_GROUPS = [
  {
    id: "monaco-monte-carlo",
    members: [
      "monaco", "monte carlo", "monte-carlo", "montecarlo",
      "monaco ville", "monaco-ville", "monacoville",
      "mc-monte-carlo", "monte carlo monaco"
    ]
  },
  {
    id: "washington-dc",
    members: [
      "washington", "washington dc", "washington d c", "wash dc",
      "district of columbia", "dc"
    ]
  }
];

const COUNTRY_ALIAS_GROUPS = [
  {id: "monaco", members: ["monaco", "mc", "principality of monaco", "monaco monte carlo"]},
  {id: "united states", members: ["united states", "usa", "us", "united states of america", "america"]},
  {id: "united kingdom", members: ["united kingdom", "uk", "great britain", "britain", "england"]}
];

const VENUE_TYPE_LABELS = {
  nightclub: "Nightclub",
  beachClub: "Beach Club",
  lounge: "Lounge",
  rooftopLounge: "Rooftop Lounge",
  rooftopBar: "Rooftop Bar",
  dayClub: "Day Club",
  bar: "Bar",
  club: "Club",
  liveVenue: "Live Venue"
};

const EVENT_TYPE_LABELS = {
  comedyShow: "Comedy Show",
  daytimeEvent: "Daytime Event",
  fleaMarket: "Flea Market",
  farmersMarket: "Farmers Market",
  communityMarket: "Community Market",
  festival: "Festival",
  concert: "Concert",
  promoterEvent: "Promoter Event",
  ticketedShow: "Ticketed Show",
  event: "Event"
};

function as01(value, fallback = 0) {
  if (value === 1 || value === "1" || value === true) return 1;
  if (value === 0 || value === "0" || value === false) return 0;
  return fallback;
}

function cloneFields(fields = {}) {
  const next = {};
  IMPORT_GATE_FIELDS.forEach(field => {
    next[field.key] = as01(fields[field.key], field.defaultVenue);
  });
  return next;
}

function defaultPublishingRules() {
  const rules = {};
  CRAWL_TYPE_CATALOG.forEach(type => {
    rules[type.key] = {
      fields: cloneFields(type.fields),
      contactMode: type.contactMode || "phoneOrEmail"
    };
  });
  return rules;
}

function normalizeContactMode(value, fallback = "phoneOrEmail") {
  const key = String(value || "").trim();
  return CONTACT_MODES.some(mode => mode.key === key) ? key : fallback;
}

function normalizePublishingRules(raw = {}) {
  const defaults = defaultPublishingRules();
  const source = raw && typeof raw === "object" ? raw : {};
  const next = {};
  CRAWL_TYPE_CATALOG.forEach(type => {
    const row = source[type.key] && typeof source[type.key] === "object" ? source[type.key] : {};
    const fieldsSrc = row.fields && typeof row.fields === "object" ? row.fields : row;
    next[type.key] = {
      fields: cloneFields({...defaults[type.key].fields, ...fieldsSrc}),
      contactMode: normalizeContactMode(row.contactMode, defaults[type.key].contactMode)
    };
  });
  return next;
}

function normalizePastEventPolicy(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  return {
    ignoreOnCrawl: as01(source.ignoreOnCrawl, DEFAULT_PAST_EVENT_POLICY.ignoreOnCrawl),
    retireAfterDays: Math.max(0, Number(source.retireAfterDays ?? DEFAULT_PAST_EVENT_POLICY.retireAfterDays) || 0),
    removeAfterDays: Math.max(0, Number(source.removeAfterDays ?? DEFAULT_PAST_EVENT_POLICY.removeAfterDays) || 0)
  };
}

function defaultImportGates() {
  const rules = defaultPublishingRules();
  return {
    venue: {...rules.nightclub.fields},
    event: {...rules.daytimeEvent.fields}
  };
}

function normalizeImportGates(raw = {}) {
  const defaults = defaultImportGates();
  const source = raw && typeof raw === "object" ? raw : {};
  const venueSrc = source.venue && typeof source.venue === "object" ? source.venue : source;
  const eventSrc = source.event && typeof source.event === "object" ? source.event : source;
  const venue = {};
  const event = {};
  IMPORT_GATE_FIELDS.forEach(field => {
    venue[field.key] = as01(venueSrc[field.key], defaults.venue[field.key]);
    event[field.key] = as01(eventSrc[field.key], defaults.event[field.key]);
  });
  return {venue, event};
}

function clean(value) {
  return String(value == null ? "" : value).trim();
}

function hasAny(value) {
  if (Array.isArray(value)) return value.some(item => clean(item));
  return clean(value).length > 0;
}

function normalizedKey(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function aliasIdFrom(value, groups) {
  const key = normalizedKey(value);
  if (!key) return "";
  for (const group of groups) {
    if (group.members.some(member => normalizedKey(member) === key)) return group.id;
  }
  return key;
}

function cityCanonical(value = "") {
  return aliasIdFrom(value, CITY_ALIAS_GROUPS);
}

function countryCanonical(value = "") {
  return aliasIdFrom(value, COUNTRY_ALIAS_GROUPS);
}

function citiesShareAlias(a = "", b = "") {
  const left = cityCanonical(a);
  const right = cityCanonical(b);
  if (!left || !right) return false;
  return left === right;
}

const NOT_ARTIST_NAMES = new Set([
  "n/a", "na", "none", "null", "undefined", "unknown", "tba", "tbc", "tbd", "places hours", "hours", "list", "sets", "retry",
  "mixer", "you", "menu", "home", "events", "event", "tickets", "ticket", "contact", "booking", "bookings", "reservations",
  "cookie", "cookies", "addon", "icon", "music", "curated music", "live music", "aux platines",
  "organization", "organisation"
]);

/**
 * A plausible DJ / artist name, not page code, a file name or part of a sentence.
 * Lower-case stage names ("deadmau5", "a-trak") and long line-ups ("DJ A b2b DJ B") are allowed.
 */
function isArtistName(value = "") {
  const name = String(value || "").replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name)) return false;
  if (NOT_ARTIST_NAMES.has(name.toLowerCase())) return false;
  if (/https?|www\.|[<>{}[\]=;_\\|]|\.(?:jpe?g|png|gif|webp|svg|js|css|html?|php|style)\b/i.test(name)) return false;
  if (/\b(?:plugin|cookies?|website|tickets?|entry|interface|background|entrance|20[12]\d)\b/i.test(name)) return false;
  if (/^\p{Ll}[^\s-]*(?:-[^\s-]+){2,}/u.test(name) || /\b[a-z]+(?:-[a-z]+)+-[a-z0-9]{5,}$/.test(name)) return false;
  if (/^dj (?:booths?|sets?|nights?|sessions?|line-?ups?|equipment|residents?|tables?)\b/i.test(name)) return false;
  const words = name.split(" ");
  if (words.some(word => word.length > 24)) return false;
  if (words.length === 1 && /^[a-z]+[A-Z]|^[A-Z][a-z]+(?:Bar|End|Start)$/.test(name)) return false;
  if (words.length === 2 && words.every(word => /^\p{Ll}$/u.test(word))) return false;
  if (/^(?:the|a|an|our|your|from|to|in|on|at|of|for|and|by|aux?|les?|la|des?|du) \p{Ll}/u.test(name)) return false;
  // A sentence: "word. Word", a closing full stop after a lower-case phrase, or a run of lower-case words.
  if (/\p{Ll}{3,}\. \p{Lu}/u.test(name) || (words.length > 2 && /^\p{Ll}.*\.$/u.test(name))) return false;
  return words.filter(word => /^\p{Ll}{2,}/u.test(word) && !/^(?:and|b2b|the|of|de|la|vs|feat|ft)\b/.test(word)).length < 3;
}

/**
 * Artist list with everything that is not a name taken out. Accepts an array or "A, B; C".
 * "DJ RBI Teaches" goes when "DJ RBI" is in the same list: it is the name plus the next words on the page.
 */
function artistNames(values = []) {
  const list = Array.isArray(values) ? values : String(values || "").split(/[,;|]/);
  return list.map(value => (typeof value === "string" ? value : value?.name || value?.displayName || "").trim()).filter(isArtistName)
    .filter((name, _, names) => !/^dj /i.test(name) || !names.some(other =>
      /^dj \S/i.test(other) && name.toLowerCase().startsWith(`${other.toLowerCase()} `) && !/^(?:b2b|&|and|vs\.?|x) /i.test(name.slice(other.length + 1))));
}

/** Website software and page widgets the crawler read as "powered by …" promoters. */
const NOT_PROMOTER_RE = /\b(?:cookies?|gdpr|plugin|slider revolution|wpbakery|page builder|drag and drop|wordpress|elementor|yoast|woocommerce|shopify|squarespace|wix|webflow|joomla|drupal|google|recaptcha|cloudflare|mailchimp|jquery|bootstrap|website|copyright)\b|https?:|www\.|[<>{}[\]=;_\\|]|\d+\.\d+\.\d+/i;

/** Promoter list without website software names. Accepts an array or "A, B; C". */
function promoterNames(values = []) {
  const list = Array.isArray(values) ? values : String(values || "").split(/[,;|]/);
  return list.map(value => (typeof value === "string" ? value : value?.name || value?.displayName || "").trim())
    .filter(name => name.length > 1 && /\p{L}/u.test(name) && !NOT_PROMOTER_RE.test(name));
}

function datapointPresent(record = {}, key = "") {
  switch (key) {
    case "name":
      return hasAny(record.proposedTitle || record.proposedLocationName || record.locationName || record.brandName);
    case "genres":
      return hasAny(record.genres);
    case "artistsOrDjs":
      return hasAny(artistNames(record.artistsOrDjs || record.artists || record.djs));
    case "promoters":
      return hasAny(promoterNames(record.promoters)) || hasAny(promoterNames(record.promotionGroup)) || hasAny(record.organizers);
    case "address":
      return hasAny(record.proposedAddress || record.address || record.streetAddress || record.fullAddress);
    case "city":
      return hasAny(record.city);
    case "country":
      return hasAny(record.country);
    case "phone":
      return hasAny(record.telephone || record.phone);
    case "email":
      return hasAny(record.email);
    case "instagram":
      return hasAny(record.socialMediaHandles?.instagram || record.instagramHandle);
    case "facebook":
      return hasAny(record.socialMediaHandles?.facebook || record.facebookHandle);
    case "date":
      return hasAny(record.proposedDate || record.eventStartIso);
    case "time":
      return hasAny(record.proposedTime || (record.eventStartIso && String(record.eventStartIso).length > 10));
    default:
      return hasAny(record[key]);
  }
}

/** Google place types of an establishment that hosts events. The first group is a hall even when it also counts as a club. */
const HALL_PLACE_TYPES = ["concert_hall", "auditorium", "performing_arts_theater", "opera_house", "philharmonic_hall", "amphitheatre", "arena"];
const HOST_PLACE_TYPES = [...HALL_PLACE_TYPES, "live_music_venue", "event_venue", "comedy_club", "dance_hall", "banquet_hall", "night_club", "convention_center", "cultural_center"];

function hasPlaceType(record = {}, types = []) {
  return [record.primaryType, ...(record.categories || []), ...(record.placesTypes || record.types || [])].some(type => types.includes(type));
}

function hasEventDate(record = {}) {
  return !!(record.eventStartIso || record.proposedDate || record.eventDate);
}

/**
 * Owner rule (Dec 31 2026): a venue is a club or any other establishment that hosts events.
 * A place that hosts events and carries no date is that establishment, never an event, even when a
 * "concert" search found it.
 */
function isHostPlace(record = {}) {
  return !hasEventDate(record) && !record.parentPlacesId && hasPlaceType(record, HOST_PLACE_TYPES);
}

/** Owner rule (Dec 31 2026): every event must have a venue. */
function eventHasVenue(record = {}) {
  return [record.proposedLocationName, record.venueName, record.locationName, record.parentPlacesId, record.locationId, record.clubLocationId]
    .some(value => clean(value));
}

/** Is this crawl type a kind of venue (nightclub, lounge, liveVenue…)? */
function isVenueType(type = "") {
  return CRAWL_TYPE_CATALOG.some(row => row.key === type && row.family === "venue");
}

function isEventRecord(record = {}) {
  if (isHostPlace(record)) return false;
  if (String(record.entityKind || "").toLowerCase() === "event") return true;
  if (String(record.entityKind || "").toLowerCase() === "venue") return false;
  const type = `${record.proposedType || ""} ${(record.categories || []).join(" ")} ${record.proposedTitle || ""}`;
  if (/daytime|comedy|festival|concert|flea|farmers|ticketed|music event/i.test(type) && !/club|lounge|bar/i.test(type)) {
    return true;
  }
  if (record.eventStartIso || (record.proposedDate && /event|show|festival|party|market/i.test(type))) return true;
  return false;
}

function crawlTypeOf(record = {}) {
  const classified = classifyEntity(record);
  if (classified.entityKind === "event") return classified.eventCategory || "event";
  return classified.venueCategory || "nightclub";
}

function publishingRuleFor(record = {}, bundle = null) {
  const rules = bundle && bundle.publishingRules
    ? normalizePublishingRules(bundle.publishingRules)
    : (bundle && (bundle.nightclub || bundle.daytimeEvent) ? normalizePublishingRules(bundle) : defaultPublishingRules());
  const type = crawlTypeOf(record);
  return rules[type] || (isEventRecord(record) ? rules.daytimeEvent : rules.nightclub);
}

function missingContact(record = {}, mode = "phoneOrEmail") {
  const phone = datapointPresent(record, "phone");
  const email = datapointPresent(record, "email");
  if (mode === "phone") return phone ? [] : ["Phone"];
  if (mode === "email") return email ? [] : ["Email"];
  if (mode === "phoneOrEmail") return (phone || email) ? [] : ["Phone or Email"];
  return [];
}

function missingDatapoints(record = {}, gates = null) {
  const event = isEventRecord(record);
  const missing = event && !eventHasVenue(record) ? ["Venue"] : [];
  const bundle = gates && typeof gates === "object" ? gates : null;
  const hasPublishing = !!(bundle && (bundle.publishingRules || bundle.nightclub || bundle.beachClub));
  if (hasPublishing || !bundle || (!bundle.venue && !bundle.event)) {
    const rule = publishingRuleFor(record, bundle);
    IMPORT_GATE_FIELDS.forEach(field => {
      if (field.appliesTo === "venue" && event) return;
      if (field.appliesTo === "event" && !event) return;
      if (rule.fields[field.key] !== 1) return;
      if (field.key === "phone" || field.key === "email") return;
      if (!datapointPresent(record, field.key)) {
        missing.push(event && field.key === "promoters" ? "Organizer(s) / Promoter(s)" : field.label);
      }
    });
    missing.push(...missingContact(record, rule.contactMode));
    return missing;
  }
  const normalized = normalizeImportGates(bundle);
  const map = event ? normalized.event : normalized.venue;
  IMPORT_GATE_FIELDS.forEach(field => {
    if (field.appliesTo === "venue" && event) return;
    if (field.appliesTo === "event" && !event) return;
    if (map[field.key] !== 1) return;
    if (!datapointPresent(record, field.key)) {
      missing.push(event && field.key === "promoters" ? "Organizer(s) / Promoter(s)" : field.label);
    }
  });
  const contactMode = bundle.contactMode || (event ? "phoneOrEmail" : "phoneOrEmail");
  if (!map.phone && !map.email) missing.push(...missingContact(record, contactMode));
  return missing;
}

function publishBlockers(record = {}, bundle = null) {
  const missing = missingDatapoints(record, bundle);
  const duplicateBlocks = isConfirmedDuplicate(record) || !!(record.duplicateFlag && record.crawlScope !== "updates-only");
  const past = isEventRecord(record) && /^(past|retired|removed)$/i.test(String(record.lifecycleStatus || ""));
  const blockers = [...missing];
  if (duplicateBlocks) {
    const who = record.duplicateOf?.name || record.duplicateMatch?.matchName || record.duplicateMatch?.matchId || "another listing";
    blockers.push(`Possible duplicate of ${who}`);
  }
  if (past) blockers.push("Past event");
  return {
    ok: blockers.length === 0,
    missing,
    duplicateBlocks,
    pastEvent: past,
    blockers
  };
}

function classifyEntity(record = {}) {
  const hay = [
    record.proposedType,
    record.primaryType,
    (record.categories || []).join(" "),
    (record.placesTypes || record.types || []).join(" "),
    record.proposedTitle,
    record.proposedLocationName,
    record.proposedDescription
  ].join(" ");
  const jsonLd = String(record.jsonLdType || record.schemaType || "");
  const timed = !!(record.eventStartIso || (record.proposedDate && /event|show|festival|party|market|concert/i.test(hay)));
  const eventHint = /music ?event|comedyevent|festival|concert|ticketed|daytime event|flea|farmers|standup|stand-up|^event$/i.test(`${hay} ${jsonLd}`);
  const venueHint = /night_club|nightclub|beach club|lounge|rooftop|day club|\bbar\b|\bclub\b|night club/i.test(hay)
    || /NightClub|BarOrPub|Nightclub/i.test(jsonLd);

  let entityKind = isHostPlace(record) ? "venue" : record.entityKind;
  if (entityKind !== "venue" && entityKind !== "event") {
    if (venueHint) entityKind = "venue";
    else if (eventHint || timed) entityKind = "event";
    else entityKind = "venue";
  }

  let venueCategory = "";
  let eventCategory = "";
  if (entityKind === "event") {
    if (/comedy|stand.?up/i.test(hay)) eventCategory = "comedyShow";
    else if (/flea/i.test(hay)) eventCategory = "fleaMarket";
    else if (/farmers/i.test(hay)) eventCategory = "farmersMarket";
    else if (/community market/i.test(hay)) eventCategory = "communityMarket";
    else if (/festival/i.test(hay)) eventCategory = "festival";
    else if (/concert/i.test(hay)) eventCategory = "concert";
    else if (/promoter/i.test(hay)) eventCategory = "promoterEvent";
    else if (/daytime|market|street fair/i.test(hay)) eventCategory = "daytimeEvent";
    else eventCategory = "event";
  } else {
    if (record.proposedType === "liveVenue" || hasPlaceType(record, HALL_PLACE_TYPES)) venueCategory = "liveVenue";
    else if (/beach/i.test(hay)) venueCategory = "beachClub";
    else if (/rooftop/i.test(hay) && /bar/i.test(hay)) venueCategory = "rooftopBar";
    else if (/rooftop/i.test(hay)) venueCategory = "rooftopLounge";
    else if (/day\s*club|dayclub/i.test(hay)) venueCategory = "dayClub";
    else if (/lounge/i.test(hay)) venueCategory = "lounge";
    else if (/night_club|nightclub|night club/i.test(hay)) venueCategory = "nightclub";
    else if (/\bbar\b/i.test(hay) && !/club/i.test(hay)) venueCategory = "bar";
    else if (hasPlaceType(record, HOST_PLACE_TYPES)) venueCategory = "liveVenue";
    else venueCategory = "nightclub";
  }

  const proposedType = entityKind === "event" ? eventCategory : venueCategory;
  const kindLabel = entityKind === "event"
    ? (EVENT_TYPE_LABELS[eventCategory] || "Event")
    : (VENUE_TYPE_LABELS[venueCategory] || "Club");
  return {
    entityKind,
    venueCategory: entityKind === "venue" ? venueCategory : "",
    eventCategory: entityKind === "event" ? eventCategory : "",
    proposedType,
    kindLabel,
    listingClass: entityKind === "event" ? "event" : "club"
  };
}

function phoneKey(row = {}) {
  const raw = String(row.telephone || row.phone || row.nationalPhoneNumber || row.internationalPhoneNumber || "");
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8) return "";
  if (digits.length === 11 && digits.startsWith("1")) return digits.slice(-10);
  return digits.slice(-8);
}

function expandStreet(value = "") {
  return String(value || "")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\bboulevard\b/g, "blvd")
    .replace(/\bdrive\b/g, "dr")
    .replace(/\broad\b/g, "rd")
    .replace(/\blane\b/g, "ln")
    .replace(/\bplace\b/g, "pl");
}

function addressKey(row = {}) {
  let street = normalizedKey(row.streetAddress || row.addressLine1 || "");
  if (!street) street = normalizedKey(row.proposedAddress || row.address || row.fullAddress || row.formattedAddress || "");
  if (!street) return "";
  const city = cityCanonical(row.city);
  const country = countryCanonical(row.country);
  const stripTokens = [row.city, row.country, row.stateRegion, row.postalCode]
    .concat(CITY_ALIAS_GROUPS.flatMap(group => group.members))
    .map(normalizedKey)
    .filter(token => token.length > 1);
  stripTokens.forEach(token => {
    street = street.replace(new RegExp(`\\b${token.replace(/\s+/g, "\\s+")}\\b`, "g"), " ");
  });
  street = expandStreet(street)
    .replace(/\b(apt|apartment|unit|suite|ste|floor|fl|#)\b.*$/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!street) return "";
  return [street, city, country].filter(Boolean).join("|");
}

function nameKey(row = {}) {
  // Apostrophes go first: "Zebbie's Garden" and "Zebbies Garden" are one name, not "zebbie s".
  let text = normalizedKey(String(
    row.proposedLocationName || row.locationName || row.brandName || row.proposedTitle || row.name || ""
  ).replace(/['\u2018\u2019`\u00b4]/g, ""));
  [row.city, row.country, row.stateRegion].filter(Boolean).forEach(part => {
    const key = normalizedKey(part);
    if (key.length > 2) text = text.replace(new RegExp(`\\b${key}\\b`, "g"), " ");
  });
  CITY_ALIAS_GROUPS.forEach(group => {
    group.members.forEach(member => {
      const key = normalizedKey(member);
      if (key) text = text.replace(new RegExp(`\\b${key}\\b`, "g"), " ");
    });
  });
  text = text
    .replace(/\b(beach club|night club|nightclub|day club|dayclub|club|lounge club|lounge|rooftop bar|rooftop lounge|bar|restaurant|venue|events?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^the (?=\S)/, "");
  return text;
}

function emailKey(row = {}) {
  const email = String(row.email || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

/** Sites that list many venues: sharing one says nothing about being the same place. */
const SHARED_SITE_RE = /(?:^|\.)(?:google\.[a-z.]+|goo\.gl|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|linktr\.ee|eventbrite\.[a-z.]+|ticketmaster\.[a-z.]+|opentable\.[a-z.]+|thefork\.[a-z.]+|tripadvisor\.[a-z.]+|yelp\.[a-z.]+|privateaser\.com|ra\.co|dice\.fm|posh\.vip|shotgun\.live)$/i;

function websiteKey(row = {}) {
  const match = String(row.officialWebsite || row.website || "").trim().toLowerCase()
    .match(/^(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})(\/[^?#]*)?/);
  if (!match || SHARED_SITE_RE.test(match[1])) return "";
  return `${match[1]}${(match[2] || "").replace(/\/+$/, "")}`;
}

function instagramKey(row = {}) {
  const raw = String(row.socialMediaHandles?.instagram || row.instagramHandle || "").trim().toLowerCase();
  const handle = raw.replace(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/[/?#].*$/, "");
  return /^[a-z0-9._]{3,30}$/.test(handle) ? handle : "";
}

function editDistance(a = "", b = "", max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = row;
  }
  return previous[b.length];
}

/** One or two letters apart. Names with different numbers ("Studio 54" / "Studio 55") are different. */
function namesNearlyEqual(a = "", b = "") {
  const x = a.replace(/ /g, "");
  const y = b.replace(/ /g, "");
  if (Math.min(x.length, y.length) < 6 || x[0] !== y[0]) return false;
  if (x.replace(/\D/g, "") !== y.replace(/\D/g, "")) return false;
  const max = Math.min(x.length, y.length) >= 10 ? 2 : 1;
  return editDistance(x, y, max) <= max;
}

function nameContains(a = "", b = "") {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 5 && ` ${long} `.includes(` ${short} `);
}

function eventTitleKey(row = {}) {
  return normalizedKey(String(row.proposedTitle || row.eventName || row.title || "").replace(/['\u2018\u2019`\u00b4]/g, ""))
    .replace(/\bthe\b/g, " ").replace(/\s+/g, " ").trim();
}

function sameEventName(a = {}, b = {}) {
  const x = eventTitleKey(a);
  const y = eventTitleKey(b);
  if (!x || !y) return false;
  return x === y || nameContains(x, y) || namesNearlyEqual(x, y);
}

/**
 * How sure a match is, 0 to 100. Contact details and address without a matching name stop at 60:
 * two venues can share a building, a phone and an owner (Zebbies Garden and The Mayflower DC).
 */
const DUPLICATE_POINTS = {
  "same-name": 70, "similar-name": 50, "same-address": 25, "same-phone": 25,
  "same-email": 20, "same-website": 20, "same-instagram": 20
};
const SURE_DUPLICATE_SCORE = 70;

function duplicateScoreOf(reasons = []) {
  if (reasons.includes("same-places-id") || reasons.includes("marked-duplicate")) return 100;
  if (reasons.includes("same-event-title")) return reasons.includes("same-day") ? 90 : 60;
  const points = reasons.reduce((sum, reason) => sum + (DUPLICATE_POINTS[reason] || 0), 0);
  return Math.min(reasons.some(reason => /-name$/.test(reason)) ? 99 : 60, points);
}

/** A club merged into another answers for the club it was merged into, so the merged copy never returns. */
function withMergedClubs(clubs = []) {
  return clubs.map(row => {
    const primary = String(row.aliasOf || row.mergedInto || "");
    return primary && primary !== row.id ? {...row, id: primary, aliasOf: "", mergedInto: "", mergedCopy: true} : row;
  });
}

/** A person (or an earlier crawl) settled that this queue row is a duplicate. */
function isConfirmedDuplicate(row = {}) {
  const status = String(row?.status || "pendingReview");
  if (status === "duplicate") return true;
  // Rows marked before s3.7 kept the status "pendingReview" and only got the flag.
  return row?.duplicateMarked === true && (status === "pendingReview" || status === "needsResearch");
}

function sameEstablishment(a = {}, b = {}) {
  if (!a || !b) return {match: false, reasons: []};
  if (a.id && b.id && String(a.id) === String(b.id)) return {match: false, reasons: []};
  if (a.placesId && b.placesId && String(a.placesId) === String(b.placesId)) {
    return {match: true, reasons: ["same-places-id"]};
  }
  const reasons = [];
  const phoneA = phoneKey(a);
  const phoneB = phoneKey(b);
  if (phoneA && phoneB && phoneA === phoneB) reasons.push("same-phone");
  const addrA = addressKey(a);
  const addrB = addressKey(b);
  if (addrA && addrB && addrA === addrB) reasons.push("same-address");
  const nameA = nameKey(a);
  const nameB = nameKey(b);
  const cityA = cityCanonical(a.city);
  const cityB = cityCanonical(b.city);
  const countryA = countryCanonical(a.country);
  const countryB = countryCanonical(b.country);
  const cityOk = (!cityA || !cityB || cityA === cityB);
  const countryOk = (!countryA || !countryB || countryA === countryB);
  if (emailKey(a) && emailKey(a) === emailKey(b)) reasons.push("same-email");
  if (websiteKey(a) && websiteKey(a) === websiteKey(b)) reasons.push("same-website");
  if (instagramKey(a) && instagramKey(a) === instagramKey(b)) reasons.push("same-instagram");
  if (nameA && nameB && cityOk && countryOk) {
    if (nameA === nameB) reasons.push("same-name");
    else if ((cityA && cityB && namesNearlyEqual(nameA, nameB)) || (reasons.length && nameContains(nameA, nameB))) reasons.push("similar-name");
  }
  return {
    match: reasons.length > 0,
    reasons,
    score: duplicateScoreOf(reasons),
    cityAliasApplied: cityA && cityB && cityA === cityB && normalizedKey(a.city) !== normalizedKey(b.city) ? cityA : ""
  };
}

/** Local event day (YYYY-MM-DD) from a queue row or a live event; "" when unknown. */
function eventDayOf(record = {}) {
  const raw = String(record.eventDate || record.proposedDate || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const iso = String(record.eventStartIso || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : "";
}

/** Two events on different known days are different nights: a weekly party is not a duplicate. */
function differentEventDays(a = {}, b = {}) {
  const x = eventDayOf(a);
  const y = eventDayOf(b);
  return !!(x && y && x !== y);
}

/*
 * Duplicate index (s3.5.055). sameEstablishment only matches on an equal Places id, phone, address
 * or name key, and nameKey / addressKey build dozens of RegExps per call. Comparing every queue row
 * with every club and event (500 x 1,700 pairs) froze Master Admin for over a minute. The keys are
 * now computed once per candidate and candidates are looked up by key, which finds exactly the same matches.
 */
// Keyed by the candidates array. The crawl pushes new rows into the same array as it goes,
// so the index grows with it; a shorter array (replaced contents) is re-indexed from scratch.
const DUPLICATE_INDEX_CACHE = typeof WeakMap === "function" ? new WeakMap() : null;

function duplicateKeysOf(row = {}) {
  return {
    places: row.placesId ? String(row.placesId) : "",
    phone: phoneKey(row),
    address: addressKey(row),
    name: nameKey(row),
    email: emailKey(row),
    website: websiteKey(row),
    instagram: instagramKey(row)
  };
}

function duplicateIndexFor(candidates = []) {
  let index = DUPLICATE_INDEX_CACHE ? DUPLICATE_INDEX_CACHE.get(candidates) : null;
  if (!index || index.size > candidates.length) {
    index = {size: 0, near: new Map()};
    DUPLICATE_KEY_KINDS.forEach(kind => { index[kind] = new Map(); });
    if (DUPLICATE_INDEX_CACHE) DUPLICATE_INDEX_CACHE.set(candidates, index);
  }
  for (let i = index.size; i < candidates.length; i += 1) {
    const row = candidates[i];
    if (!row) continue;
    const keys = duplicateKeysOf(row);
    const bucket = nearNameBucket(row, keys.name);
    if (bucket) {
      if (!index.near.has(bucket)) index.near.set(bucket, []);
      index.near.get(bucket).push([i, keys.name]);
    }
    DUPLICATE_KEY_KINDS.forEach(kind => {
      if (!keys[kind]) return;
      if (!index[kind].has(keys[kind])) index[kind].set(keys[kind], []);
      index[kind].get(keys[kind]).push(i);
    });
  }
  index.size = candidates.length;
  return index;
}

const DUPLICATE_KEY_KINDS = ["places", "phone", "address", "name", "email", "website", "instagram"];

/** Names in one city that start with the same letter: the only ones compared letter by letter. */
function nearNameBucket(row = {}, name = "") {
  const city = cityCanonical(row.city);
  return city && name.replace(/ /g, "").length >= 6 ? `${city}|${name[0]}` : "";
}

/** Only the candidates that share a Places id, phone, address or name key with the record, in list order. */
function duplicateCandidates(record = {}, candidates = []) {
  if (!Array.isArray(candidates) || !candidates.length) return [];
  const index = duplicateIndexFor(candidates);
  const keys = duplicateKeysOf(record);
  const hits = new Set();
  DUPLICATE_KEY_KINDS.forEach(kind => {
    if (keys[kind]) (index[kind].get(keys[kind]) || []).forEach(i => hits.add(i));
  });
  (index.near.get(nearNameBucket(record, keys.name)) || []).forEach(([i, name]) => {
    if (!hits.has(i) && namesNearlyEqual(keys.name, name)) hits.add(i);
  });
  return [...hits].sort((a, b) => a - b).map(i => candidates[i]);
}

function findDuplicates(record = {}, candidates = []) {
  const matches = [];
  const recordIsEvent = isEventRecord(record);
  const recordConfirmed = isConfirmedDuplicate(record);
  const found = duplicateCandidates(record, candidates || []).filter(Boolean);
  const collectionOf = row => String(row.collection || row._collection || "");
  const isLive = row => collectionOf(row) === "clubLocations" || collectionOf(row) === "events";
  const samePlacesId = row => !!(record.placesId && row.placesId && String(record.placesId) === String(row.placesId));
  const isOwnRow = row => !!((record.id && row.id && record.id === row.id)
    || (record.queueDocId && row.queueDocId && record.queueDocId === row.queueDocId)
    || (samePlacesId(row) && !isLive(row) && !recordIsEvent));
  // "Not a duplicate" answers, from the record or from its saved row when a crawl finds it again.
  const cleared = new Set([record, ...found.filter(isOwnRow)].flatMap(row => row.notDuplicateOf || []).map(String));
  const ownIds = [record, ...found.filter(isOwnRow)].flatMap(row => [row.id, row.queueDocId]).filter(Boolean).map(String);
  // The record a marked copy stands for, also through copies of copies (A of B, B of C: the original is C).
  const foundById = new Map(found.map(row => [String(row.id || row.queueDocId || ""), row]));
  const originalIdOf = row => {
    let id = String(row.duplicateOf?.id || "");
    for (let step = 0; step < 20 && foundById.has(id) && isConfirmedDuplicate(foundById.get(id)) && foundById.get(id).duplicateOf?.id; step += 1) {
      id = String(foundById.get(id).duplicateOf.id);
    }
    return id;
  };
  found.forEach(other => {
    const id = other.id || other.queueDocId || other.placesId || "";
    const confirmed = !isLive(other) && isConfirmedDuplicate(other);
    if (recordConfirmed && confirmed) return;
    if (recordIsEvent !== isEventRecord(other)) return;
    if (recordIsEvent && differentEventDays(record, other)) return;
    if (cleared.has(String(id))) return;
    if (ownIds.some(own => (other.notDuplicateOf || []).map(String).includes(own))) return;
    // A copy marked as a duplicate of this very record: this record is the original and stays.
    if (confirmed && ownIds.includes(originalIdOf(other))) return;
    const base = {
      id,
      collection: collectionOf(other),
      name: other.locationName || other.brandName || other.proposedTitle || other.proposedLocationName || other.eventName || other.id,
      cityAliasApplied: ""
    };
    if (isOwnRow(other)) {
      // Found again by a crawl after someone marked it: it stays marked.
      if (confirmed) matches.push({...base, reasons: ["marked-duplicate"], score: 100, confirmed: true, duplicateOf: other.duplicateOf || null});
      return;
    }
    const result = samePlacesId(other)
      ? {match: true, reasons: ["same-places-id"], cityAliasApplied: ""}
      : sameEstablishment(record, other);
    if (!result.match) return;
    let reasons = result.reasons;
    if (recordIsEvent) {
      // Two different parties at one venue on one night are two events.
      if (eventTitleKey(record) && eventTitleKey(other) && !sameEventName(record, other)) return;
      if (sameEventName(record, other)) reasons = [...reasons, "same-event-title"];
      if (eventDayOf(record) && eventDayOf(record) === eventDayOf(other)) reasons = [...reasons, "same-day"];
      if (!reasons.includes("same-event-title")) reasons = reasons.filter(reason => reason !== "same-places-id");
      base.name = other.eventName || other.proposedTitle || other.title || base.name;
    }
    matches.push({
      ...base,
      reasons,
      score: recordIsEvent ? Math.min(duplicateScoreOf(reasons.filter(reason => reason !== "same-places-id")), 90) : duplicateScoreOf(reasons),
      cityAliasApplied: result.cityAliasApplied || "",
      ...(confirmed ? {confirmed: true, duplicateOf: other.duplicateOf || null} : {})
    });
  });
  return matches;
}

function applyDuplicateStamp(record = {}, matches = []) {
  // One entry per listing, keeping its strongest match (a merged club answers for its primary too).
  const strongest = new Map();
  matches.forEach(match => {
    const id = String(match.id || "");
    if (!id) return;
    const next = {...match, score: match.score ?? duplicateScoreOf(match.reasons || [])};
    if (!strongest.has(id) || strongest.get(id).score < next.score) strongest.set(id, next);
  });
  const unique = [...strongest.values()];
  if (!unique.length) {
    return {
      ...record,
      duplicateFlag: false,
      duplicateCandidateIds: [],
      duplicateReasons: [],
      duplicateMatch: null
    };
  }
  // Best match first: the club with the same name, not the first one that shares the building.
  const byScore = (a, b) => b.score - a.score;
  const isLive = row => /clubLocations|events/i.test(row.collection || "");
  const live = unique.filter(isLive).sort(byScore)[0];
  const best = live || unique.slice().sort(byScore)[0];
  const sure = best.score >= SURE_DUPLICATE_SCORE;
  const reasons = [...new Set(best.reasons || [])];
  const stamp = {
    ...record,
    duplicateFlag: true,
    duplicateCandidateIds: unique.map(row => row.id),
    duplicateReasons: reasons,
    duplicateMatch: {
      kind: live ? "live" : "queue",
      matchId: best.id,
      matchName: best.name || "",
      collection: best.collection || "",
      reasons,
      score: best.score,
      sure,
      sureIds: unique.filter(row => row.score >= SURE_DUPLICATE_SCORE).map(row => row.id),
      cityAliasApplied: best.cityAliasApplied || ""
    }
  };
  if (live && sure && stamp.entityKind !== "event") {
    stamp.crawlScope = "updates-only";
    stamp.discoveryMode = "onboarded-update-scan";
    stamp.onboardedListingId = live.id;
    stamp.onboardedCollection = live.collection || "clubLocations";
  } else if (live && stamp.entityKind !== "event" && String(record.onboardedListingId || "") === String(live.id)) {
    // Tied earlier to a club that only shares its building or phone: untie, a person decides.
    stamp.crawlScope = "full-new-listing";
    stamp.onboardedListingId = "";
    stamp.onboardedCollection = "";
  }
  const settled = unique.filter(row => row.confirmed && row.score >= SURE_DUPLICATE_SCORE).sort(byScore)[0];
  const status = String(record.status || "pendingReview");
  if (settled && (status === "pendingReview" || status === "needsResearch")) {
    stamp.status = "duplicate";
    stamp.duplicateMarked = true;
    stamp.duplicateOf = settled.duplicateOf || (live && sure ? {id: live.id, collection: live.collection || "", name: live.name || ""} : null);
  }
  return stamp;
}

function proposedTypeFromJobEventType(eventType = "") {
  const text = String(eventType || "");
  // The search finds places, so a show search returns the venues that host shows.
  if (/comedy|concert|ticket/i.test(text)) return "liveVenue";
  if (/flea/i.test(text)) return "fleaMarket";
  if (/farmers/i.test(text)) return "farmersMarket";
  if (/community market/i.test(text)) return "communityMarket";
  if (/festival/i.test(text)) return "festival";
  if (/daytime/i.test(text)) return "daytimeEvent";
  if (/beach/i.test(text)) return "beachClub";
  if (/rooftop/i.test(text) && /bar/i.test(text)) return "rooftopBar";
  if (/rooftop/i.test(text)) return "rooftopLounge";
  if (/lounge/i.test(text)) return "lounge";
  if (/day\s*club|dayclub/i.test(text)) return "dayClub";
  if (/night\s*club|nightclub|club|bar|venue/i.test(text)) return "nightclub";
  return "nightclub";
}

function csvEscape(value = "") {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function splitCsvLine(line = "") {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function csvHeaderRow() {
  return DISCOVERY_CSV_COLUMNS.map(col => col.header).join(",");
}

function listCell(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join("; ");
  return String(value || "").replace(/,/g, "; ");
}

function csvRowFromRecord(record = {}) {
  const classified = classifyEntity(record);
  const kind = classified.entityKind === "event" ? "event" : "club";
  const crawlType = crawlTypeOf(record);
  const values = {
    recordKind: kind,
    crawlType,
    name: record.proposedTitle || record.proposedLocationName || record.locationName || record.eventName || "",
    venueName: kind === "event" ? record.proposedLocationName || record.locationName || "" : "",
    genres: listCell(record.genres),
    artistsOrDjs: listCell(record.artistsOrDjs || record.artists || record.djs),
    promoters: listCell(record.promoters || record.organizers),
    address: record.proposedAddress || record.address || record.fullAddress || record.streetAddress || "",
    city: record.city || "",
    country: record.country || "",
    phone: record.telephone || record.phone || "",
    email: record.email || "",
    instagram: record.socialMediaHandles?.instagram || record.instagramHandle || "",
    facebook: record.socialMediaHandles?.facebook || record.facebookHandle || "",
    website: record.officialWebsite || record.website || "",
    date: record.proposedDate || record.eventDate || (record.eventStartIso || "").slice(0, 10),
    time: record.proposedTime || record.eventTime || "",
    description: record.proposedDescription || record.aiSummary || record.description || "",
    ticketUrl: record.ticketUrl || "",
    sourceUrl: record.sourceUrl || "",
    placesId: record.placesId || ""
  };
  return DISCOVERY_CSV_COLUMNS.map(col => csvEscape(values[col.key] || "")).join(",");
}

function serializeDiscoveryCsv(records = []) {
  const lines = [csvHeaderRow()];
  (records || []).forEach(record => lines.push(csvRowFromRecord(record)));
  return `${lines.join("\r\n")}\r\n`;
}

function sampleDiscoveryCsv() {
  const club = {};
  const event = {};
  DISCOVERY_CSV_COLUMNS.forEach(col => {
    club[col.key] = col.sampleClub;
    event[col.key] = col.sampleEvent;
  });
  return serializeDiscoveryCsv([
    recordFromCsvRow(club),
    recordFromCsvRow(event)
  ]);
}

function recordFromCsvRow(row = {}) {
  const kind = String(row.recordKind || row.kind || "").toLowerCase() === "event" ? "event" : "club";
  const crawlType = String(row.crawlType || row.proposedType || (kind === "event" ? "event" : "nightclub")).trim();
  const genres = String(row.genres || "").split(/[;,]/).map(part => part.trim()).filter(Boolean);
  const artists = String(row.artistsOrDjs || "").split(/[;,]/).map(part => part.trim()).filter(Boolean);
  const promoters = String(row.promoters || "").split(/[;,]/).map(part => part.trim()).filter(Boolean);
  const instagram = String(row.instagram || "").replace(/^@/, "").trim();
  const facebook = String(row.facebook || "").replace(/^@/, "").trim();
  const record = {
    entityKind: kind === "event" ? "event" : "venue",
    proposedType: crawlType,
    proposedTitle: row.name || "",
    proposedLocationName: kind === "club" ? (row.name || "") : (row.venue || row.venueName || ""),
    genres,
    artistsOrDjs: artists,
    promoters,
    proposedAddress: row.address || "",
    streetAddress: row.address || "",
    city: row.city || "",
    country: row.country || "",
    telephone: row.phone || "",
    phone: row.phone || "",
    email: row.email || "",
    instagramHandle: instagram,
    facebookHandle: facebook,
    socialMediaHandles: {instagram, facebook},
    officialWebsite: row.website || "",
    website: row.website || "",
    proposedDate: row.date || "",
    proposedTime: row.time || "",
    eventStartIso: row.date ? `${row.date}T${row.time || "12:00"}` : "",
    proposedDescription: row.description || "",
    ticketUrl: row.ticketUrl || "",
    sourceUrl: row.sourceUrl || "",
    placesId: row.placesId || "",
    discoveryMode: "csv-import",
    status: "pendingReview"
  };
  return {...record, ...classifyEntity(record)};
}

function parseDiscoveryCsv(text = "") {
  const raw = String(text || "").replace(/^\uFEFF/, "");
  const lines = raw.split(/\r?\n/).filter(line => line.trim());
  if (!lines.length) return {headers: [], rows: [], records: [], errors: ["Empty CSV"]};
  const headers = splitCsvLine(lines[0]).map(h => h.trim());
  const expected = DISCOVERY_CSV_COLUMNS.filter(col => !col.optional).map(col => col.header);
  const missingHeaders = expected.filter(name => !headers.includes(name));
  const errors = [];
  if (missingHeaders.length) {
    errors.push(`CSV headers must match the template. Missing: ${missingHeaders.join(", ")}`);
  }
  const records = [];
  const rows = [];
  lines.slice(1).forEach((line, index) => {
    const cells = splitCsvLine(line);
    const row = {};
    headers.forEach((header, i) => { row[header] = cells[i] || ""; });
    rows.push(row);
    if (!String(row.name || "").trim()) {
      errors.push(`Row ${index + 2}: name is required`);
      return;
    }
    records.push(recordFromCsvRow(row));
  });
  return {headers, rows, records, errors, templateMatch: missingHeaders.length === 0};
}

module.exports = {
  IMPORT_GATE_FIELDS,
  CONTACT_MODES,
  DISCOVERY_CSV_COLUMNS,
  CRAWL_TYPE_CATALOG,
  CITY_ALIAS_GROUPS,
  COUNTRY_ALIAS_GROUPS,
  VENUE_TYPE_LABELS,
  EVENT_TYPE_LABELS,
  DEFAULT_PAST_EVENT_POLICY,
  defaultImportGates,
  normalizeImportGates,
  defaultPublishingRules,
  normalizePublishingRules,
  normalizePastEventPolicy,
  isArtistName,
  artistNames,
  promoterNames,
  datapointPresent,
  isEventRecord,
  isHostPlace,
  isVenueType,
  eventHasVenue,
  namesNearlyEqual,
  crawlTypeOf,
  publishingRuleFor,
  missingDatapoints,
  publishBlockers,
  classifyEntity,
  cityCanonical,
  countryCanonical,
  citiesShareAlias,
  phoneKey,
  addressKey,
  nameKey,
  sameEstablishment,
  duplicateScoreOf,
  isConfirmedDuplicate,
  withMergedClubs,
  SURE_DUPLICATE_SCORE,
  eventDayOf,
  differentEventDays,
  duplicateCandidates,
  findDuplicates,
  applyDuplicateStamp,
  proposedTypeFromJobEventType,
  normalizedKey,
  csvHeaderRow,
  csvRowFromRecord,
  serializeDiscoveryCsv,
  sampleDiscoveryCsv,
  parseDiscoveryCsv,
  recordFromCsvRow
};
