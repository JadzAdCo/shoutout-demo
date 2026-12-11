/* s3.4.026 i18n for the pages moved onto the shared site chrome, plus two translation repairs.
   1. VIP reserV block fix: a run of page.vip.* / admin.passes* chrome keys had their language
      values shifted between packs (Russian under Italian, Greek under Portuguese, French and
      German swapped …). Each value is moved back to the pack whose language it is written in.
   2. New chrome keys from scripts/i18n-data/s3-4-026-pages.js go after "portal.minglRequests.title"
      in each CHROME language block.
   3. Help pop-ups that still name a button or tab by its English label inside translated text now
      use the label the page shows in that language (taken from the chrome packs), in quotes.
   Idempotent: running it again changes nothing. */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const HELP_LANGS = ORDER.slice(1);
const ANCHOR = "portal.minglRequests.title";
const KEYS = require("./i18n-data/s3-4-026-pages");

/* English button / tab / field labels that help pop-ups mention. Names that stay as written in
   every language (Room SMARTview, Mingl Chat, Mingl Gist, Venue Command Center, template names)
   are not listed. */
const HELP_LABELS = [
  "My Profile & Settings", "Profile & Settings", "My Profile →", "My Profile", "My Privacy", "Public Profile",
  "Club Public Profile", "Improve My ShoutOut", "Use Past ShoutOut", "Join Now", "Review BOT DEE invite", "My BOT DEE",
  "Open Room SMARTview", "Shared Itinerary", "End Room", "Invite sent", "Set a schedule", "Already in this session", "Hold it",
  "Profile Media", "Site chrome", "FloqR Inbox", "New Message", "Work Calendar", "Approve selected", "I agree", "Merged on",
  "Available since", "In development", "Explore 3D walk-through", "Open VIP reserV", "Paid this month", "Website ingest",
  "System Message", "Message templates", "Club Admin Scheduler", "Club Admin Scheduling", "Work Sheet",
  "Elect to become a service member", "Pending Worker Requests", "Bus Boys or Security", "Venue Manager", "Guest List",
  "Language Settings", "Preferred Language", "Translation Overrides", "Mingl Requests", "Show pass", "Features Mgmt",
  "Payment collector", "Save payment collector", "Refresh billing", "Release Control", "VIP reserV Door"
];
const QUOTES = {fr: ["« ", " »"], de: ["„", "“"], es: ["«", "»"], nl: ["‘", "’"], ru: ["«", "»"], it: ["«", "»"],
  pt: ["“", "”"], el: ["«", "»"], pl: ["„", "”"], ar: ["«", "»"]};
const QUOTE_CHARS = "\"'“”«»„‘’‚";

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const vars = s => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(",");

function validate() {
  for (const [key, values] of Object.entries(KEYS)) {
    if (!Array.isArray(values) || values.length !== ORDER.length || values.some(v => typeof v !== "string" || !v.trim())) {
      throw new Error(`bad value list for ${key}`);
    }
    values.forEach((v, i) => {
      if (vars(v) !== vars(values[0])) throw new Error(`${key} ${ORDER[i]} placeholders differ`);
    });
  }
}

/* ---- chrome file helpers ---- */
function chromeLines() {
  const file = path.join(ROOT, "floqr-i18n.js");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const start = lines.findIndex(l => /^\s*const CHROME = \{/.test(l));
  const blocks = [];
  lines.forEach((l, i) => {
    const m = i > start && l.match(/^ {4}"?([a-z]{2})"?: \{\s*$/);
    if (m && ORDER.includes(m[1]) && !blocks.some(b => b.lang === m[1])) blocks.push({lang: m[1], at: i});
  });
  if (blocks.length !== ORDER.length) throw new Error(`chrome blocks ${blocks.map(b => b.lang).join(",")}`);
  blocks.forEach((b, i) => { b.end = i + 1 < blocks.length ? blocks[i + 1].at : lines.length; });
  return {file, lines, start, blocks};
}

function keyLine(lines, block, key) {
  const re = new RegExp(`^\\s*${esc(JSON.stringify(key))}: (".*"),?\\s*$`);
  for (let i = block.at + 1; i < block.end; i += 1) {
    const m = lines[i].match(re);
    if (m) return {i, value: JSON.parse(m[1])};
  }
  return null;
}

const DE_FR_SWAPPED = {
  "page.vip.eyebrow": "FLOQR · Tischreservierungen",
  "page.vip.restoring": "FLOQR-Sitzung wird wiederhergestellt…",
  "page.vip.googleSignIn": "Mit Google anmelden",
  "page.vip.floorMap": "Saalplan",
  "page.vip.mapLoading": "Saalplan wird geladen…",
  "page.vip.acceptRequired": "Alle erforderlichen Bedingungen akzeptieren",
  "page.vip.availabilityFailed": "Live-Inventar konnte nicht geladen werden.",
  "page.vip.requiredAccepted": "Erforderliche Bedingungen markiert — Marketing optional. Auf „Deposit zahlen“ tippen.",
  "page.vip.shellMissing": "Sitzungsmodul fehlt — bitte hart neu laden."
};
const CYR = /[Ѐ-ӿ]/;
const GRK = /[Ͱ-Ͽ]/;
function looksGerman(s) {
  return (s.match(/[äöüß]|\b(der|die|das|und|nicht|einen?|Tisch|Sie|du|wählen|laden)\b/gi) || []).length;
}
function looksFrench(s) {
  return (s.match(/[éèêàçù]|\b(le|la|les|des|du|une?|pour|est|vous|Touchez|chargé)\b/gi) || []).length;
}

/* 1. Undo the shifted page.vip.* / admin.passes* values. */
function fixShiftedVip() {
  const c = chromeLines();
  const by = Object.fromEntries(c.blocks.map(b => [b.lang, b]));
  const en = by.en;
  const keys = [];
  for (let i = en.at + 1; i < en.end; i += 1) {
    const m = c.lines[i].match(/^\s*"((?:page\.vip\.[\w.]+|admin\.passes[\w.]*|help\.vip\.[\w.]+))":/);
    if (m) keys.push(m[1]);
  }
  let fixed = 0;
  for (const key of keys) {
    const row = Object.fromEntries(ORDER.map(l => [l, keyLine(c.lines, by[l], key)]));
    if (ORDER.some(l => !row[l])) continue;
    const v = l => row[l].value;
    // Shift signature: Russian sits in the Italian pack and Greek in the Portuguese pack.
    if (!(CYR.test(v("it")) && !CYR.test(v("ru")) && GRK.test(v("pt")) && !GRK.test(v("el")))) continue;
    const want = {ru: v("it"), it: v("nl"), nl: v("pl"), pl: v("el"), el: v("pt"), pt: v("ru")};
    if (looksFrench(v("de")) > looksGerman(v("de")) && looksGerman(v("fr")) > looksFrench(v("fr"))) {
      want.de = v("fr");
      want.fr = v("de");
    }
    for (const [lang, value] of Object.entries(want)) {
      const line = c.lines[row[lang].i];
      c.lines[row[lang].i] = line.replace(/: ".*"(,?\s*)$/, (_, tail) => `: ${JSON.stringify(value)}${tail}`);
    }
    fixed += 1;
  }
  // Short labels the language check above cannot tell apart: German text that still sits in the
  // French pack (and French in the German pack) is swapped back.
  for (const [key, german] of Object.entries(DE_FR_SWAPPED)) {
    const de = keyLine(c.lines, by.de, key);
    const fr = keyLine(c.lines, by.fr, key);
    if (!de || !fr || fr.value !== german) continue;
    c.lines[de.i] = c.lines[de.i].replace(/: ".*"(,?\s*)$/, (_, tail) => `: ${JSON.stringify(fr.value)}${tail}`);
    c.lines[fr.i] = c.lines[fr.i].replace(/: ".*"(,?\s*)$/, (_, tail) => `: ${JSON.stringify(de.value)}${tail}`);
    fixed += 1;
  }
  if (fixed) fs.writeFileSync(c.file, c.lines.join("\n"));
  return fixed;
}

/* 2. New chrome keys. */
function addChromeKeys() {
  const c = chromeLines();
  const fresh = Object.entries(KEYS).filter(([key]) => !keyLine(c.lines, c.blocks[0], key));
  if (!fresh.length) return 0;
  const anchors = c.blocks.map(b => keyLine(c.lines, b, ANCHOR));
  if (anchors.some(a => !a)) throw new Error(`anchor ${ANCHOR} missing`);
  for (let b = c.blocks.length - 1; b >= 0; b -= 1) {
    const at = anchors[b].i;
    const lang = c.blocks[b].lang;
    const indent = c.lines[at].match(/^\s*/)[0];
    c.lines.splice(at + 1, 0, ...fresh.map(([key, values]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[ORDER.indexOf(lang)])},`));
  }
  fs.writeFileSync(c.file, c.lines.join("\n"));
  return fresh.length;
}

/* The label a page shows for an English chrome string, per language (most common translation). */
function labelTable() {
  const {loadPacks} = require(path.join(ROOT, "functions", "i18n-page-scan"));
  const S = loadPacks();
  const table = {};
  for (const label of HELP_LABELS) {
    const keys = Object.keys(S.en).filter(k => typeof S.en[k] === "string" && S.en[k].trim() === label);
    for (const lang of HELP_LANGS) {
      const counts = new Map();
      for (const k of keys) {
        const tr = String(S[lang]?.[k] || "").trim();
        if (tr && tr !== label) counts.set(tr, (counts.get(tr) || 0) + 1);
      }
      const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
      if (best) (table[lang] = table[lang] || {})[label] = best[0];
    }
  }
  return table;
}

function packRanges(src) {
  const start = src.indexOf("const packs = ");
  if (start < 0) throw new Error("const packs not found");
  const heads = [...src.matchAll(/^ {4}"?([a-z]{2})"?: \{\n/gm)].filter(m => m.index > start);
  return heads.map((m, i) => ({
    lang: m[1],
    start: m.index + m[0].length,
    end: i + 1 < heads.length ? heads[i + 1].index : src.indexOf("\n  };", m.index)
  }));
}

/* Replace English labels in one help string. Longer labels first, whole words only. */
function relabel(text, lang, table) {
  const labels = Object.keys(table[lang] || {}).sort((a, b) => b.length - a.length);
  let out = text;
  let count = 0;
  for (const label of labels) {
    const re = new RegExp(`(^|[^A-Za-z&])(${esc(label)})(?![A-Za-z])`, "g");
    out = out.replace(re, (all, before, _m, offset, whole) => {
      const at = offset + before.length;
      // Already quoted, French style included ("« Save »" with a space inside the quotes).
      const prev = (whole.slice(0, at).match(/(\S)[\s\u00a0\u202f]*$/) || [])[1] || "";
      const next = (whole.slice(at + label.length).match(/^[\s\u00a0\u202f]*(\S)/) || [])[1] || "";
      // Part of a longer English label ("Club Public Profile") that has no translation here.
      const word = whole.slice(0, at).match(/([A-Za-z]+) $/);
      if (word && HELP_LABELS.includes(`${word[1]} ${label}`)) return all;
      count += 1;
      const tr = table[lang][label];
      const quoted = QUOTE_CHARS.includes(prev) || QUOTE_CHARS.includes(next);
      return before + (quoted ? tr : `${QUOTES[lang][0]}${tr}${QUOTES[lang][1]}`);
    });
  }
  return {out, count};
}

/* 3. Help pop-ups: English labels inside translated text. */
function relabelHelp() {
  const table = labelTable();
  const file = path.join(ROOT, "floqr-i18n-help.js");
  let src = fs.readFileSync(file, "utf8");
  let changed = 0;
  for (const range of packRanges(src).reverse()) {
    if (!HELP_LANGS.includes(range.lang)) continue;
    const block = src.slice(range.start, range.end).replace(/^( {8}(?:title|body): )("(?:[^"\\]|\\.)*")/gm, (all, head, lit) => {
      const {out, count} = relabel(JSON.parse(lit), range.lang, table);
      changed += count;
      return count ? head + JSON.stringify(out) : all;
    });
    src = src.slice(0, range.start) + block + src.slice(range.end);
  }
  if (changed) fs.writeFileSync(file, src);
  return changed;
}

function run() {
  validate();
  return {vipShiftFixed: fixShiftedVip(), chromeKeys: addChromeKeys(), helpLabels: relabelHelp()};
}

if (require.main === module) console.log(run());
module.exports = {run, KEYS, ORDER, HELP_LABELS, labelTable, relabel};
