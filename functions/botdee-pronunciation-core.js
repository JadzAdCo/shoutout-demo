/* BOT DEE pronunciation list (s3.4.032, owner request Dec 11 2026).
   How BOT DEE SAYS names and words. Text on screen never changes: just before anything is spoken (owner's cloned
   Anam voice or the Gemini Live backup voice), each written form is swapped for a spelling the voice reads right.
   Stored in botDeeKnowledge/BOT-DEE_pronunciation (Functions-only, edited in Master Admin → BOT DEE →
   Pronunciation). Each patron can also set how their own name is said (My BOT DEE, personalization.namePronunciation).
   The browser copy of applyPronunciation lives in botdee-pronunciation.js; tests keep the two in step. */
"use strict";

const COLLECTION = "botDeeKnowledge";
const DOC_ID = "BOT-DEE_pronunciation";
const LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);
const MAX_ENTRIES = 200;
const MAX_FORMS = 12;
const MAX_WRITTEN = 60;
const MAX_SPOKEN = 80;

/* Owner's pronunciations (Dec 11 2026): FloqR = "Flock-ahhr" (from "Flocker"), BOT DEE = "bot'dee",
   FloqMedia = "Flock'Media", Don / Donald Banyong = "Don'Ban'nyiong". FloqAI was replaced by BOT DEE. */
const DEFAULT_ENTRIES = Object.freeze([
  {written: ["Donald Banyong"], spoken: "Donald Ban-nyong", langs: []},
  {written: ["Don Banyong"], spoken: "Don Ban-nyong", langs: []},
  {written: ["Banyong"], spoken: "Ban-nyong", langs: []},
  {written: ["FloqMedia", "Floq Media"], spoken: "Flock Media", langs: []},
  {written: ["FloqAI", "Floq AI"], spoken: "Bot-dee", langs: []},
  {written: ["BOT DEE", "BOTDEE", "BOT-DEE", "BotDee"], spoken: "Bot-dee", langs: []},
  {written: ["FloqR", "Floqr"], spoken: "Flocker", langs: []}
].map(Object.freeze));

function cleanForm(raw, max) {
  return String(raw || "").replace(/[\u0000-\u001f<>{}\\]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Valid entries only; duplicates (same written form) keep the first. */
function normalizeEntries(rows) {
  const out = [];
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach(row => {
    if (!row || typeof row !== "object" || out.length >= MAX_ENTRIES) return;
    const spoken = cleanForm(row.spoken, MAX_SPOKEN);
    const written = (Array.isArray(row.written) ? row.written : [row.written])
      .map(w => cleanForm(w, MAX_WRITTEN))
      .filter(w => w.length >= 2 && !seen.has(w.toLowerCase()))
      .slice(0, MAX_FORMS);
    if (!spoken || !written.length) return;
    written.forEach(w => seen.add(w.toLowerCase()));
    const langs = (Array.isArray(row.langs) ? row.langs : [])
      .map(l => String(l || "").trim().toLowerCase().slice(0, 2))
      .filter((l, i, all) => LANGS.includes(l) && all.indexOf(l) === i);
    out.push({written, spoken, langs, enabled: row.enabled !== false});
  });
  return out;
}

/** Firestore row → entries; a missing or empty doc gives the owner's defaults. */
function entriesFromDoc(raw) {
  const rows = raw && Array.isArray(raw.entries) ? normalizeEntries(raw.entries) : [];
  return rows.length ? rows : normalizeEntries(DEFAULT_ENTRIES);
}

/* Admin textarea format, one entry per line:  FloqR, Floqr = Flocker   or   … = Flocker [de, fr]
   A line starting with # is off (kept but not used). */
function parseLines(text) {
  const rows = [];
  const errors = [];
  String(text || "").split(/\r?\n/).forEach((line, index) => {
    let value = line.trim();
    if (!value) return;
    const enabled = !value.startsWith("#");
    if (!enabled) value = value.replace(/^#+\s*/, "");
    const m = /^(.+?)\s*(?:=|→|->)\s*(.+?)(?:\s*\[([^\]]*)\])?$/.exec(value);
    if (!m) {
      errors.push(index + 1);
      return;
    }
    rows.push({
      written: m[1].split(",").map(s => s.trim()).filter(Boolean),
      spoken: m[2].trim(),
      langs: m[3] ? m[3].split(",").map(s => s.trim()) : [],
      enabled
    });
  });
  return {entries: normalizeEntries(rows), errors};
}

function formatLines(entries) {
  return normalizeEntries(entries).map(e =>
    `${e.enabled ? "" : "# "}${e.written.join(", ")} = ${e.spoken}${e.langs.length ? ` [${e.langs.join(", ")}]` : ""}`
  ).join("\n");
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Spoken form of text. Longest written forms first ("Don Banyong" before "Banyong"), whole words only,
 * case-insensitive; entries with langs apply only in those languages.
 */
function applyPronunciation(text, entries, lang) {
  let out = String(text || "");
  if (!out) return out;
  const code = String(lang || "").slice(0, 2).toLowerCase();
  const exact = [];
  const loose = [];
  (Array.isArray(entries) ? entries : []).forEach(e => {
    if (!e || e.enabled === false) return;
    if (Array.isArray(e.langs) && e.langs.length && !e.langs.includes(code)) return;
    (e.written || []).forEach(w => { if (w) (e.caseSensitive ? exact : loose).push([String(w), String(e.spoken || "")]); });
  });
  // Case-sensitive entries (a patron's own name: "Will" but never "will") go first; then the list, where the
  // first entry for a written form wins, so a patron's choice is never overridden by a built-in one.
  const pass = (input, pairs, flags) => {
    if (!pairs.length) return input;
    const fold = flags.includes("i");
    const keyOf = w => (fold ? w.toLowerCase() : w).replace(/\s+/g, " ");
    const index = new Map();
    pairs.forEach(([w, s]) => { if (!index.has(keyOf(w))) index.set(keyOf(w), s); });
    const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length);
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${sorted.map(([w]) => escapeRe(w).replace(/\s+/g, "\\s+")).join("|")})(?![\\p{L}\\p{N}])`, flags);
    return input.replace(re, match => {
      const key = keyOf(match);
      return index.has(key) ? index.get(key) : match;
    });
  };
  return pass(pass(out, exact, "gu"), loose, "giu");
}

/** One short line for Gemini Live's own speech (it also reads our respelled tool results). */
function liveInstructionLine(entries) {
  const list = normalizeEntries(entries).filter(e => e.enabled).slice(0, 30)
    .map(e => `${e.written[0]} → "${e.spoken}"`);
  return list.length ? `Say these names exactly like this: ${list.join("; ")}.` : "";
}

module.exports = {
  COLLECTION,
  DOC_ID,
  LANGS,
  MAX_ENTRIES,
  DEFAULT_ENTRIES,
  normalizeEntries,
  entriesFromDoc,
  parseLines,
  formatLines,
  applyPronunciation,
  liveInstructionLine
};
