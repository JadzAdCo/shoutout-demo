/* BOT DEE Outfits (ADR 0024, owner request Dec 17 2026). Pure logic, no I/O.
   BOT DEE's face is an Anam avatar. Each outfit is another Anam avatar; the owner maps outfit → avatar id in
   Master Admin → Features Mgmt → BOT DEE → Outfits (stored in botDeeOutfits/default, no patron data).
   Which outfit shows is decided from the current conversation only (like the slang style, botdee-style-core):
     night (default 22:00–05:00 patron-local) .... Pajamas
     Pidgin / Naija talk ......................... African Outfit
     street-savvy English (Gen Z / Gen Alpha) .... Streetwear
     money / deal talk ........................... Business Outfit
     work / career talk .......................... Professional Outfit
     fashion / going-out talk .................... Chic Outfit
     Christmas season or Christmas talk .......... Christmas Outfit
     otherwise ................................... Default Outfit
   An outfit with no avatar id (or switched off) is skipped, so nothing changes until the owner maps it.
   Nothing about the patron is stored: the patron's recent words and local hour are used in memory for one decision. */
"use strict";

const style = require("./botdee-style-core");
const lexicon = require("./botdee-lexicon-core");

const COLLECTION = "botDeeOutfits";
const DOC = "default";
const DEFAULT_KEY = "default";

/** Order here = order in the admin tab. `signal` is the cue family that asks for it ("" = time or season based). */
const OUTFITS = Object.freeze([
  {key: "default", label: "Default Outfit", line: ""},
  {key: "african", label: "African Outfit", line: "Pardon me for a moment while I slip into something that suits this conversation."},
  {key: "christmas", label: "Christmas Outfit", line: "Excuse me one moment, it is the season, and I should dress for it."},
  {key: "professional", label: "Professional Outfit", line: "Excuse me a moment while I put on something more professional."},
  {key: "business", label: "Business Outfit", line: "One moment, please. Let me change into my business attire."},
  {key: "chic", label: "Chic Outfit", line: "Excuse me for a second, this calls for something chic."},
  {key: "streetwear", label: "Streetwear", line: "Hold up, let me switch the fit real quick."},
  {key: "pajamas", label: "Pajamas", line: "Pardon me, it is late, so let me get comfortable."}
]);
const KEYS = OUTFITS.map(o => o.key);

const DEFAULTS = Object.freeze({
  enabled: true,
  nightStartHour: 22,
  nightEndHour: 5,
  christmasFrom: "12-01",
  christmasTo: "12-26"
});

/** Fewest of BOT DEE's own turns between two outfit changes, so a face never flickers between looks. */
const MIN_TURNS_BETWEEN = 2;
/** A cue-based outfit stays this many turns after the cue fades, then BOT DEE returns to the time/season outfit. */
const HOLD_TURNS = 8;
const MAX_TEXTS = 6;
const MAX_TEXT_CHARS = 600;
const MAX_LINE = 160;

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const MMDD_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function labelOf(key) {
  const row = OUTFITS.find(o => o.key === key);
  return row ? row.label : "";
}

function clampHour(raw, fallback) {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) && n >= 0 && n <= 23 ? n : fallback;
}

function cleanLine(raw, fallback) {
  const text = String(raw == null ? "" : raw).replace(/[<>"`]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_LINE);
  return text || fallback;
}

/** Owner config → safe values. Unknown outfits are dropped; an outfit counts only with an avatar id. */
function normalizeConfig(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const input = row.outfits && typeof row.outfits === "object" ? row.outfits : {};
  const outfits = {};
  OUTFITS.forEach(def => {
    const o = input[def.key] && typeof input[def.key] === "object" ? input[def.key] : {};
    const avatarId = ID_RE.test(String(o.avatarId || "").trim()) ? String(o.avatarId).trim() : "";
    outfits[def.key] = {
      key: def.key,
      label: def.label,
      avatarId,
      enabled: o.enabled !== false,
      line: def.key === DEFAULT_KEY ? "" : cleanLine(o.line, def.line)
    };
  });
  return {
    enabled: row.enabled !== false,
    nightStartHour: clampHour(row.nightStartHour, DEFAULTS.nightStartHour),
    nightEndHour: clampHour(row.nightEndHour, DEFAULTS.nightEndHour),
    christmasFrom: MMDD_RE.test(String(row.christmasFrom || "")) ? row.christmasFrom : DEFAULTS.christmasFrom,
    christmasTo: MMDD_RE.test(String(row.christmasTo || "")) ? row.christmasTo : DEFAULTS.christmasTo,
    outfits
  };
}

/** Admin save input → normalized config, with readable errors. */
function normalizeAdminInput(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const errors = [];
  const rows = input.outfits && typeof input.outfits === "object" ? input.outfits : {};
  if (!Object.keys(rows).length) errors.push("Load the outfits before saving.");
  Object.keys(rows).forEach(key => {
    if (!KEYS.includes(key)) {
      errors.push(`Unknown outfit "${key}".`);
      return;
    }
    const id = String(rows[key]?.avatarId || "").trim();
    if (id && !ID_RE.test(id)) errors.push(`${labelOf(key)}: the avatar id has letters, digits, dashes and underscores only.`);
  });
  ["nightStartHour", "nightEndHour"].forEach(field => {
    if (input[field] != null && input[field] !== "" && clampHour(input[field], -1) < 0) errors.push(`${field === "nightStartHour" ? "Night starts" : "Night ends"} at an hour from 0 to 23.`);
  });
  ["christmasFrom", "christmasTo"].forEach(field => {
    if (input[field] != null && input[field] !== "" && !MMDD_RE.test(String(input[field]))) errors.push(`${field === "christmasFrom" ? "Christmas starts" : "Christmas ends"} as month-day, like 12-01.`);
  });
  return {config: normalizeConfig(input), errors};
}

/** The same avatar id on two outfits is allowed (owner may reuse one), but an empty default falls back to the face avatar. */
function avatarFor(config, key, fallbackAvatarId) {
  const cfg = normalizeConfig(config);
  const row = cfg.outfits[key];
  if (key === DEFAULT_KEY) return (row && row.avatarId) || String(fallbackAvatarId || "");
  return row && row.enabled && row.avatarId ? row.avatarId : "";
}

/** Outfit keys BOT DEE may wear right now: default always (face avatar), others only when mapped and switched on. */
function eligibleKeys(config, fallbackAvatarId) {
  return KEYS.filter(key => !!avatarFor(config, key, fallbackAvatarId));
}

function isNight(hour, startHour, endHour) {
  if (startHour === endHour) return false;
  return startHour > endHour ? hour >= startHour || hour < endHour : hour >= startHour && hour < endHour;
}

function inChristmas(mmdd, from, to) {
  return from <= to ? mmdd >= from && mmdd <= to : mmdd >= from || mmdd <= to;
}

/* ---------- cues in the patron's words ---------- */

// Weight 1 = clear; 0.5 = also an everyday English word.
const PIDGIN_MARKERS = Object.freeze({
  wetin: 1, abeg: 1, wahala: 1, oga: 1, "how far": 1, "no wahala": 1, "na wa": 1, sabi: 1, comot: 1, pikin: 1,
  jare: 1, abi: 0.5, shey: 1, naija: 1, nigeria: 0.5, lagos: 0.5, "e don do": 1, "i dey": 1, "we dey": 1, "dem dey": 1,
  "na so": 1, "na im": 1, "na me": 1, dey: 0.5, na: 0.5, chop: 0.5, "owambe": 1, "aso ebi": 1, ankara: 1, jollof: 0.5, "ah ah": 1
});
const BUSINESS_CUES = Object.freeze({
  invoice: 1, contract: 1, revenue: 1, investor: 1, investors: 1, pitch: 1, "term sheet": 1, valuation: 1, "profit margin": 1,
  "business plan": 1, quarterly: 1, acquisition: 1, negotiate: 1, negotiation: 1, "board meeting": 1, stakeholders: 1, deal: 0.5, roi: 1, "cash flow": 1
});
const PROFESSIONAL_CUES = Object.freeze({
  interview: 1, resume: 1, "cover letter": 1, career: 1, promotion: 1, linkedin: 1, presentation: 1, "job offer": 1,
  "performance review": 1, manager: 0.5, colleague: 1, coworker: 1, office: 0.5, networking: 1, conference: 0.5, client: 0.5
});
const CHIC_CUES = Object.freeze({
  "date night": 1, brunch: 1, gala: 1, fashion: 1, rooftop: 1, cocktail: 1, cocktails: 1, "wine bar": 1, runway: 1, stylish: 1,
  elegant: 1, glam: 1, "dress code": 1, "night out": 1, anniversary: 1, chic: 1
});
const CHRISTMAS_CUES = Object.freeze({
  christmas: 1, xmas: 1, santa: 1, "secret santa": 1, "christmas tree": 1, "merry christmas": 1, "holiday party": 1, "holiday season": 1, reindeer: 1, "boxing day": 1
});

function escapeRe(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const MATCHER_CACHE = new WeakMap();
function matcherFor(table) {
  if (!MATCHER_CACHE.has(table)) {
    MATCHER_CACHE.set(table, Object.keys(table).map(term => ({
      term,
      weight: table[term],
      re: new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(term).replace(/ /g, "\\s+")}(?![\\p{L}\\p{N}])`, "iu")
    })));
  }
  return MATCHER_CACHE.get(table);
}

/** Sum of weights of distinct cue terms found anywhere in the given texts. */
function cueScore(texts, table) {
  const matchers = matcherFor(table);
  if (!matchers.length) return 0;
  const seen = new Set();
  texts.forEach(text => matchers.forEach(m => { if (m.re.test(text)) seen.add(m.term); }));
  return [...seen].reduce((sum, term) => sum + table[term], 0);
}

function cleanTexts(raw) {
  return (Array.isArray(raw) ? raw : [raw]).map(t => String(t == null ? "" : t).normalize("NFC").slice(0, MAX_TEXT_CHARS)).filter(Boolean).slice(0, MAX_TEXTS);
}

let lastLexicon = {key: "", table: Object.freeze({})};
/** Pidgin terms from owner-approved lexicon rows that are two or more words (clear Pidgin, not one English word). */
function lexiconPhrases(rows) {
  const out = {};
  (Array.isArray(rows) ? rows : []).forEach(row => {
    const lex = lexicon.approvedLexicon(row);
    (lex ? lex.entries : []).forEach(e => {
      const term = String(e?.term || "").trim().toLowerCase();
      if (term.split(/\s+/).length >= 2 && term.length <= 40 && !(term in PIDGIN_MARKERS)) out[term] = 1;
    });
  });
  const key = Object.keys(out).sort().join("\0");
  if (key !== lastLexicon.key) lastLexicon = {key, table: Object.freeze(out)};
  return lastLexicon.table;
}

/**
 * What the patron's recent words ask for. texts = the newest first, up to MAX_TEXTS.
 * {african, streetwear, business, professional, chic, christmas} as scores, plus the winner order list.
 */
function detectSignals(texts, lexiconRows) {
  const list = cleanTexts(texts);
  const slang = style.detect({history: list.slice(1).map(text => ({role: "user", text})), prompt: list[0] || "", lang: "en"});
  const extra = lexiconPhrases(lexiconRows);
  return {
    african: cueScore(list, PIDGIN_MARKERS) + cueScore(list, extra),
    streetwear: slang.score,
    business: cueScore(list, BUSINESS_CUES),
    professional: cueScore(list, PROFESSIONAL_CUES),
    chic: cueScore(list, CHIC_CUES),
    christmas: cueScore(list, CHRISTMAS_CUES)
  };
}

// Score an outfit needs before it is asked for. Streetwear needs "some slang" (style level 1 = 1.5).
const THRESHOLD = Object.freeze({african: 2, streetwear: 1.5, business: 2, professional: 2, chic: 2, christmas: 1});
// First match wins when several cues are present.
const SIGNAL_ORDER = Object.freeze(["african", "streetwear", "business", "professional", "chic", "christmas"]);

/** Outfit from the clock and calendar alone. */
function baseOutfit(config, {hour, mmdd} = {}) {
  const cfg = normalizeConfig(config);
  if (Number.isInteger(hour) && isNight(hour, cfg.nightStartHour, cfg.nightEndHour)) return "pajamas";
  if (MMDD_RE.test(String(mmdd || "")) && inChristmas(mmdd, cfg.christmasFrom, cfg.christmasTo)) return "christmas";
  return DEFAULT_KEY;
}

/**
 * The outfit for this moment.
 * @param {{config, fallbackAvatarId, hour, mmdd, texts, lexiconRows, current, turnsSinceChange}} input
 *   current = key BOT DEE wears now ("" at the start of a session); turnsSinceChange counts BOT DEE's turns.
 * @returns {{outfit, changed, line, reason}}
 */
function pickOutfit(input = {}) {
  const cfg = normalizeConfig(input.config);
  const eligible = eligibleKeys(cfg, input.fallbackAvatarId);
  const worn = cleanKey(input.current);
  const start = !worn;
  const wornEligible = !start && eligible.includes(worn);
  const current = wornEligible ? worn : DEFAULT_KEY;
  const since = Number.isFinite(Number(input.turnsSinceChange)) ? Number(input.turnsSinceChange) : HOLD_TURNS;
  const base = baseOutfit(cfg, {hour: input.hour, mmdd: input.mmdd});
  const signals = detectSignals(input.texts, input.lexiconRows);

  let want = base;
  let reason = base === DEFAULT_KEY ? "default" : base === "pajamas" ? "night" : "season";
  const cue = SIGNAL_ORDER.find(key => signals[key] >= THRESHOLD[key] && eligible.includes(key));
  if (cue) {
    want = cue;
    reason = "talk";
  } else if (wornEligible && current !== base && !["pajamas", DEFAULT_KEY].includes(current) && since < HOLD_TURNS) {
    // A talk-based outfit lingers a few turns after the cue fades.
    want = current;
    reason = "hold";
  }
  if (!eligible.includes(want)) want = eligible.includes(base) ? base : DEFAULT_KEY;
  if (!cfg.enabled) want = wornEligible ? worn : DEFAULT_KEY;
  // No flicker: a change needs a few turns since the last one (never at session start, or when leaving an ineligible outfit).
  if (wornEligible && want !== worn && since < MIN_TURNS_BETWEEN) want = worn;

  const changed = !start && want !== worn;
  const row = cfg.outfits[want];
  return {outfit: want, changed, line: changed ? row.line : "", reason};
}

/** Only these outfit keys may be asked for by a client. */
function cleanKey(raw) {
  const key = String(raw || "").trim();
  return KEYS.includes(key) ? key : "";
}

/** Client-sent context for one decision: hour 0-23 and month-day, both used once and not stored. */
function cleanClock(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const hour = Number.isInteger(row.localHour) && row.localHour >= 0 && row.localHour <= 23 ? row.localHour : null;
  const mmdd = MMDD_RE.test(String(row.localMonthDay || "")) ? String(row.localMonthDay) : "";
  return {hour, mmdd};
}

module.exports = {
  COLLECTION, DOC, DEFAULT_KEY, OUTFITS, KEYS, DEFAULTS, MIN_TURNS_BETWEEN, HOLD_TURNS, THRESHOLD,
  labelOf, normalizeConfig, normalizeAdminInput, avatarFor, eligibleKeys, isNight, inChristmas,
  detectSignals, baseOutfit, pickOutfit, cleanKey, cleanClock, cleanTexts
};
