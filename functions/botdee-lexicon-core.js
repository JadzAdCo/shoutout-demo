/* BOT DEE dialect lexicon skills (ADR 0012 update, s3.5.036). Pure module: no Firestore, no network.
   A lexicon skill is a skill row with skillType "dialect_lexicon": a table of words, phrases and greetings of one dialect
   or Pidgin (first one: West African Pidgin, code "pcm", Nigerian Naija and Cameroonian Kamtok), edited in
   Master Admin → Features Mgmt → BOT DEE → Skills, approved there, and compiled into BOT DEE's system instruction
   (main chat and the Translate chat). Existing text and website skills are unchanged: they keep their keyword match
   and verbatim reply, and a lexicon row never takes part in either.
   Public linguistic content only: no patron data is stored, so no new retention period. */
"use strict";

const crypto = require("crypto");

const SKILL_TYPE = "dialect_lexicon";
const REGIONS = Object.freeze(["general", "nigeria", "cameroon"]);
const ENTRY_TYPES = Object.freeze(["word", "phrase", "greeting"]);
const DIRECTIONS = Object.freeze(["both", "to_pidgin", "from_pidgin"]);
const REGION_TAG = Object.freeze({general: "", nigeria: "[NG]", cameroon: "[CM]"});
const MAX_ENTRIES = 300;
const MAX_TERM = 80;
const MAX_MEANING = 160;
const MAX_ALIASES = 8;
const MAX_ALIAS = 80;
const MAX_NOTE = 200;
const MAX_TITLE = 80;
const COMPILED_CAP = 6000; // characters of lexicon in one system instruction
const HOUSE_LEXICON_ID = "house_skill_west_african_pidgin";

function clip(value, max) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
}

function pick(value, allowed, fallback) {
  const v = String(value == null ? "" : value).trim().toLowerCase();
  return allowed.includes(v) ? v : fallback;
}

/** Lower-case, no accents or punctuation: how terms and aliases are compared ("Ohh-ga" = "ohh ga"). */
function fold(value) {
  return String(value == null ? "" : value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

/** One table row from Master Admin (or a seed) → {entry, error}. Aliases may be an array or a comma/line list. */
function normalizeEntry(raw, defaultRegion = "general") {
  const row = raw && typeof raw === "object" ? raw : {};
  const term = clip(row.term, MAX_TERM);
  const meaning = clip(row.meaning, MAX_MEANING);
  if (term.length < 2) return {entry: null, error: "Each row needs a term of at least two letters."};
  if (!meaning) return {entry: null, error: `"${term}" needs a meaning.`};
  const list = Array.isArray(row.aliases) ? row.aliases : String(row.aliases || "").split(/[,\n]/);
  const aliases = [];
  for (const item of list) {
    const alias = clip(item, MAX_ALIAS);
    if (alias && fold(alias) && fold(alias) !== fold(term) && !aliases.some(a => fold(a) === fold(alias))) aliases.push(alias);
    if (aliases.length >= MAX_ALIASES) break;
  }
  const entry = {
    term,
    meaning,
    entryType: pick(row.entryType, ENTRY_TYPES, fold(term).includes(" ") ? "phrase" : "word"),
    region: pick(row.region, REGIONS, pick(defaultRegion, REGIONS, "general")),
    aliases,
    direction: pick(row.direction, DIRECTIONS, "both"),
    contextNote: clip(row.contextNote, MAX_NOTE)
  };
  return {entry, error: ""};
}

/** A lexicon skill from the Master Admin form → {skill, errors}. */
function normalizeLexiconInput(input = {}, {existing = null} = {}) {
  const errors = [];
  const house = !!(existing && existing.id === HOUSE_LEXICON_ID);
  const title = house ? existing.title : clip(input.title, MAX_TITLE);
  if (!title || title.length < 2) errors.push("Give the skill a name.");
  const languageCode = clip(input.languageCode || (existing && existing.lexicon && existing.lexicon.languageCode) || "pcm", 3).toLowerCase();
  if (!/^[a-z]{2,3}$/.test(languageCode)) errors.push("Enter the language code, for example pcm.");
  const region = pick(input.region, REGIONS, "general");
  const entries = [];
  const seen = new Set();
  for (const raw of Array.isArray(input.entries) ? input.entries : []) {
    const {entry, error} = normalizeEntry(raw, region);
    if (error) {
      errors.push(error);
      continue;
    }
    const key = `${fold(entry.term)}|${entry.region}`;
    if (seen.has(key)) {
      errors.push(`"${entry.term}" appears twice for the same region.`);
      continue;
    }
    seen.add(key);
    entries.push(entry);
  }
  if (!entries.length) errors.push("Add at least one term.");
  if (entries.length > MAX_ENTRIES) errors.push(`Keep it to ${MAX_ENTRIES} terms or fewer.`);
  const skill = {
    skillType: SKILL_TYPE,
    kind: house ? "house" : "partner",
    sourceKind: "lexicon",
    title,
    partnerName: house ? "" : title,
    keywords: [],
    lexicon: {languageCode, region, entries: entries.slice(0, MAX_ENTRIES)}
  };
  return {skill, errors};
}

function isLexicon(row) {
  return !!row && row.skillType === SKILL_TYPE;
}

/** Hash of a table that does not depend on key order: Firestore hands maps back with sorted keys, so the hash
 *  must pick the fields in a fixed order (a seed approved in code order must still equal its read-back). */
function hashLexicon(lex) {
  const l = lex || {};
  const rows = (l.entries || []).map(x => [x.term || "", x.meaning || "", x.entryType || "", x.region || "", (x.aliases || []).slice(), x.direction || "", x.contextNote || ""]);
  return crypto.createHash("sha256").update(JSON.stringify({c: l.languageCode || "", r: l.region || "", e: rows})).digest("hex").slice(0, 24);
}

/** What gets frozen when a Master Admin approves a lexicon; refused when empty. */
function lexiconSnapshot(row) {
  const lex = row && row.lexicon;
  if (!lex || !Array.isArray(lex.entries) || !lex.entries.length) {
    const error = new Error("nothing-to-approve");
    error.code = "nothing-to-approve";
    throw error;
  }
  const frozen = {languageCode: lex.languageCode, region: lex.region || "general", entries: lex.entries};
  return {lexicon: frozen, hash: hashLexicon(frozen)};
}

/** Status shown in Master Admin for a lexicon row. */
function lexiconStatus(row, house) {
  const r = row || {};
  if (r.paused) return "paused";
  const approved = r.approved && r.approved.lexicon && r.approved.lexicon.entries && r.approved.lexicon.entries.length;
  const pending = r.lexicon && r.lexicon.entries && r.lexicon.entries.length && hashLexicon(r.lexicon) !== (r.approved && r.approved.hash);
  if (approved) return pending ? "live-update-waiting" : "live";
  if (pending) return "awaiting-approval";
  return house ? "live-built-in" : "draft";
}

/* ---------- compiling for Gemini ---------- */

const LEXICON_RULES = Object.freeze([
  "Match the longest phrase first, then single words. Entries marked [NG] are Nigerian (Naija) and [CM] are Cameroonian (Kamtok); an unmarked entry is shared across West Africa.",
  "Use the region the speaker clearly uses, and do not mix Nigerian and Cameroonian forms in one reply unless the speaker does. If the region is unclear, use the shared forms.",
  "\"also heard as\" lists spelling and sound variants that speech recognition or typing may produce: treat each as the same term, and never correct the speaker.",
  "Translate meaning, not word for word. \"to Pidgin\" means use this term when writing Pidgin; \"from Pidgin\" means understand it when heard. Unmarked direction works both ways.",
  "Speaker greetings (voice or text): if the speaker greets you with an honorific greeting (for example \"Oga, na how\", \"Chief, na how\" or \"Madam na how\"), answer in kind in Pidgin with a short friendly reply (for example \"I dey ohh\"), and use the same honorific back only if they used it first.",
  "Honorifics are respectful, never mockery. Keep names of people, venues and brands as they are, and say plainly when you do not know a word."
]);

function sortEntries(entries) {
  const words = e => fold(e.term).split(" ").filter(Boolean).length;
  return entries.slice().sort((a, b) => (words(b) - words(a)) || (fold(b.term).length - fold(a.term).length) || fold(a.term).localeCompare(fold(b.term)));
}

function entryLine(e) {
  const tag = REGION_TAG[e.region] ? ` ${REGION_TAG[e.region]}` : "";
  const heard = e.aliases && e.aliases.length ? ` (also heard as: ${e.aliases.map(a => `"${a}"`).join(", ")})` : "";
  let body;
  if (e.direction === "to_pidgin") body = `to Pidgin: ${e.meaning} → "${e.term}"`;
  else if (e.direction === "from_pidgin") body = `from Pidgin: "${e.term}"${heard} = ${e.meaning}`;
  else body = `"${e.term}"${heard} = ${e.meaning}`;
  const kind = e.entryType === "word" ? "" : ` ${e.entryType}`;
  const note = e.contextNote ? ` — ${e.contextNote}` : "";
  return `- ${body}${tag}${kind}${note}`;
}

/** Approved lexicon of a row: the frozen snapshot only (edits stay invisible until a Master Admin approves them). */
function approvedLexicon(row) {
  if (!isLexicon(row) || row.paused) return null;
  const lex = row.approved && row.approved.lexicon;
  return lex && Array.isArray(lex.entries) && lex.entries.length ? lex : null;
}

/** The lexicon block of the system instruction for every live lexicon row, phrases first, within the cap. "" when none. */
function compileLexicon(rows, {maxChars = COMPILED_CAP, interpreter = false} = {}) {
  const live = (Array.isArray(rows) ? rows : []).map(row => ({row, lex: approvedLexicon(row)})).filter(x => x.lex);
  if (!live.length) return "";
  const out = [];
  let used = 0;
  let dropped = 0;
  // An interpreter translates and never answers: it gets the reference and the matching rules, not the "answer greetings" rule.
  const rules = interpreter ? LEXICON_RULES.filter(r => !/^Speaker greetings/.test(r)) : LEXICON_RULES;
  const intro = interpreter
    ? "DIALECT LEXICON (owner-approved reference for translating these languages; a greeting is translated like any other sentence, never answered):"
    : "DIALECT LEXICON (owner-approved; use it when the speaker uses, or you write, one of these languages):";
  const head = [intro, ...rules.map(r => `• ${r}`)].join("\n");
  used += head.length;
  for (const {row, lex} of live) {
    const title = `${row.title || lex.languageCode} (language code ${lex.languageCode}):`;
    const lines = [];
    for (const e of sortEntries(lex.entries)) {
      const line = entryLine(e);
      if (used + title.length + line.length + 2 > maxChars) {
        dropped += 1;
        continue;
      }
      lines.push(line);
      used += line.length + 1;
    }
    if (lines.length) {
      out.push(title, ...lines);
      used += title.length + 1;
    }
  }
  if (!out.length) return "";
  if (dropped) out.push(`(${dropped} more terms were left out to keep this short.)`);
  return [head, ...out].join("\n");
}

/* ---------- the built-in house lexicon: West African Pidgin (owner request, 17 Dec 2026) ---------- */

const e = (term, meaning, entryType, extra = {}) => ({term, meaning, entryType, region: "general", aliases: [], direction: "both", contextNote: "", ...extra});

const HOUSE_LEXICON = Object.freeze({
  id: HOUSE_LEXICON_ID,
  title: "West African Pidgin (Naija & Kamtok)",
  languageCode: "pcm",
  region: "general",
  entries: Object.freeze([
    // Honorifics
    e("Ohh-ga", "Sir", "word", {aliases: ["Oh-gah", "Oga"], contextNote: "Respectful way to address a man; spoken \"oh-gah\"."}),
    e("Chief", "Mister / Sir", "word", {contextNote: "Friendly, respectful address."}),
    e("Madam", "Ma'am", "word", {contextNote: "Respectful way to address a woman."}),
    // Conversational phrases
    e("ah say -eh", "I am saying", "phrase", {aliases: ["ah say eh", "a say eh"]}),
    e("this pickin", "this child", "phrase", {aliases: ["this pikin", "dis pikin", "dis pickin"]}),
    e("Weti be your agenda", "What is the plan", "phrase"),
    e("Where you di go", "Where are you going", "phrase", {region: "cameroon"}),
    e("Waietin you di chop", "What are you eating", "phrase", {region: "cameroon"}),
    e("Waietin you don chop", "What did you eat", "phrase"),
    // Regional food and hunger expressions
    e("chop", "food / eat", "word"),
    e("Damm-eh", "food / eat", "word", {aliases: ["Damme-eh", "dameh", "dammeh"], region: "cameroon"}),
    e("I want Damme-eh", "I want to eat / I am hungry", "phrase", {aliases: ["I want Damm-eh", "I di want dammeh"], region: "cameroon"}),
    // Greetings and avatar replies
    e("Oh-gah na how", "How are you, Sir", "greeting"),
    e("Chief, na how", "How are you, Sir", "greeting"),
    e("Madam na how", "How are you, Ma'am", "greeting"),
    e("How far?", "What's up?", "greeting"),
    e("I dey' ohh", "I am OK / I am doing well", "greeting")
  ])
});

/** The house lexicon as a skill row: live from the start (built in, approved by the owner's request), editable. */
function houseLexiconRow(stored) {
  const s = stored || {};
  const base = {languageCode: HOUSE_LEXICON.languageCode, region: HOUSE_LEXICON.region, entries: HOUSE_LEXICON.entries.map(x => ({...x, aliases: x.aliases.slice()}))};
  const lexicon = s.lexicon && Array.isArray(s.lexicon.entries) && s.lexicon.entries.length ? s.lexicon : base;
  const approved = s.approved && s.approved.lexicon ? s.approved : {lexicon: base, hash: hashLexicon(base), atIso: "", byEmail: "built-in (owner request 17 Dec 2026)"};
  return {...s, id: HOUSE_LEXICON_ID, skillType: SKILL_TYPE, kind: "house", sourceKind: "lexicon", title: HOUSE_LEXICON.title, keywords: [], lexicon, approved};
}

/** The document a first-time seed writes (create-if-absent in botdee-skills-functions). */
function houseSeedDoc(nowIso) {
  const row = houseLexiconRow(null);
  return {
    skillType: SKILL_TYPE, kind: "house", sourceKind: "lexicon", title: HOUSE_LEXICON.title, keywords: [], paused: false,
    lexicon: row.lexicon,
    approved: {...lexiconSnapshot(row), atIso: nowIso, byEmail: "seed (owner request 17 Dec 2026)"},
    createdAtIso: nowIso, createdByEmail: "seed"
  };
}

module.exports = {
  SKILL_TYPE,
  REGIONS,
  ENTRY_TYPES,
  DIRECTIONS,
  MAX_ENTRIES,
  COMPILED_CAP,
  HOUSE_LEXICON_ID,
  HOUSE_LEXICON,
  fold,
  normalizeEntry,
  normalizeLexiconInput,
  isLexicon,
  hashLexicon,
  lexiconSnapshot,
  lexiconStatus,
  approvedLexicon,
  compileLexicon,
  houseLexiconRow,
  houseSeedDoc
};
