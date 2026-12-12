/* s3.4.028: translate the English left on the site-chrome pages (Club Admin and the smaller pages).
   1. New chrome keys from scripts/i18n-data/s3-4-028-*.js go after "portal.minglRequests.title" in
      each CHROME language block of floqr-i18n.js.
   2. Every page in scripts/site-chrome-pages.js (FULL + POPOUT) except Master Admin gets
      data-i18n / -placeholder / -aria / -tooltip on each English text that had none
      (scripts/s3-4-028-page-tagger.js). A text already translated under another key reuses that key.
   3. Nine keys Club Admin's messaging-log card already used but that were never added
      (scripts/i18n-data/s3-4-028-missing-keys.js) are added too.
   4. Older keys on these pages that still held English in some languages (Club Admin passes,
      VIP door / terms help, FloqCAST search hints …) are filled in (scripts/i18n-data/s3-4-028-repair.js).
   5. Text that stays English on purpose (brand names, sample input, file names, time zones, the
      …) is listed in scripts/i18n-data/s3-4-028-keep.js with its reason.
   s3.4.039: scripts/i18n-data/s3-4-039-*.js translate the beta agreement (English governs).
   s3.4.038: scripts/i18n-data/s3-4-038-*.js (pages added by the s3.4.029–037 builds) are read the same way.
   Idempotent: running it again changes nothing. */
"use strict";
const fs = require("fs");
const path = require("path");
const {scan} = require("./s3-4-028-page-tagger");
const PAGES_LIST = require("./site-chrome-pages");
const {KEEP, SKIP_INSIDE, RUNTIME_IDS} = require("./i18n-data/s3-4-028-keep");

const ROOT = path.join(__dirname, "..");
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const ANCHOR = "portal.minglRequests.title";
const DATA_DIR = path.join(__dirname, "i18n-data");
const DATA_FILES = fs.readdirSync(DATA_DIR)
  .filter(f => /^s3-4-0(?:28|38|39)-.*\.js$/.test(f) && !["s3-4-028-keep.js", "s3-4-028-missing-keys.js", "s3-4-028-repair.js"].includes(f)).sort();
const KEYS = Object.assign({}, ...DATA_FILES.map(f => require(path.join(DATA_DIR, f))));
// Keys a page already named in data-i18n but that never reached floqr-i18n.js (added, not used for tagging).
const MISSING = require("./i18n-data/s3-4-028-missing-keys");
const ALL = {...KEYS, ...MISSING};
// Older keys on these pages that still held English in some languages.
const REPAIR = require("./i18n-data/s3-4-028-repair");
// Master Admin (about 1,150 strings) is its own pass.
const PAGES = [...PAGES_LIST.FULL, ...PAGES_LIST.POPOUT].filter(p => p !== "master-admin.html");

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const vars = s => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(",");

function validate() {
  const seen = new Map();
  for (const [key, values] of Object.entries(ALL)) {
    if (!Array.isArray(values) || values.length !== ORDER.length || values.some(v => typeof v !== "string" || !v.trim())) {
      throw new Error(`bad value list for ${key}`);
    }
    values.forEach((v, i) => {
      if (vars(v) !== vars(values[0])) throw new Error(`${key} ${ORDER[i]} placeholders differ`);
    });
    if (key in KEYS && seen.has(values[0])) throw new Error(`${key} repeats the English of ${seen.get(values[0])}`);
    if (key in KEYS) seen.set(values[0], key);
  }
}

/* ---- chrome keys ---- */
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
  return {file, lines, blocks};
}

function keyLine(lines, block, key) {
  const re = new RegExp(`^\\s*${esc(JSON.stringify(key))}: (".*"),?\\s*$`);
  for (let i = block.at + 1; i < block.end; i += 1) {
    const m = lines[i].match(re);
    if (m) return {i, value: JSON.parse(m[1])};
  }
  return null;
}

function addChromeKeys() {
  const c = chromeLines();
  for (const [key, values] of Object.entries(ALL)) {
    const had = keyLine(c.lines, c.blocks[0], key);
    if (had && had.value !== values[0]) throw new Error(`${key} already means "${had.value}"`);
  }
  const fresh = Object.entries(ALL).filter(([key]) => !keyLine(c.lines, c.blocks[0], key));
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

/* Fill older keys where a language still holds the English text (other languages are left alone). */
function repairKeys() {
  const c = chromeLines();
  let fixed = 0;
  for (const [key, values] of Object.entries(REPAIR)) {
    const en = keyLine(c.lines, c.blocks[0], key);
    if (!en || en.value !== values[0]) throw new Error(`repair ${key}: English is "${en && en.value}"`);
    c.blocks.slice(1).forEach(block => {
      const row = keyLine(c.lines, block, key);
      if (!row || row.value !== values[0]) return;
      const value = values[ORDER.indexOf(block.lang)];
      c.lines[row.i] = c.lines[row.i].replace(/: ".*"(,?\s*)$/, (_, tail) => `: ${JSON.stringify(value)}${tail}`);
      fixed += 1;
    });
  }
  if (fixed) fs.writeFileSync(c.file, c.lines.join("\n"));
  return fixed;
}

/* ---- page tagging ---- */
/* English text -> key: this release's keys first, then an existing key whose text is the same and
   that every language translates (a language may keep a cognate such as "Status" or "Help"). */
function keyTable() {
  const {loadPacks} = require(path.join(ROOT, "functions", "i18n-page-scan"));
  const packs = loadPacks();
  const table = new Map();
  for (const [key, values] of Object.entries(KEYS)) table.set(values[0], key);
  for (const [key, en] of Object.entries(packs.en)) {
    if (typeof en !== "string" || table.has(en.trim()) || /^pg\.admin\./.test(key)) continue;
    const langs = ORDER.slice(1);
    if (langs.some(l => !packs[l]?.[key])) continue;
    if (langs.filter(l => packs[l][key] === en).length > 2) continue;
    table.set(en.trim(), key);
  }
  return table;
}

function tagPages() {
  const table = keyTable();
  const keep = new Set(KEEP.map(k => k.text));
  const left = {};
  let tagged = 0;
  for (const page of PAGES) {
    const file = path.join(ROOT, page);
    const src = fs.readFileSync(file, "utf8");
    const result = scan(src, {skipInside: new Set(SKIP_INSIDE[page] || []), runtimeIds: new Set(RUNTIME_IDS[page] || [])});
    const out = result.render(english => {
      if (keep.has(english)) return null;
      const key = table.get(english);
      if (key) tagged += 1;
      else (left[page] = left[page] || []).push(english);
      return key || null;
    });
    if (out !== src) fs.writeFileSync(file, out);
  }
  return {tagged, left};
}

function run() {
  validate();
  const chromeKeys = addChromeKeys();
  const repaired = repairKeys();
  return {chromeKeys, repaired, ...tagPages()};
}

if (require.main === module) {
  const r = run();
  console.log(JSON.stringify({chromeKeys: r.chromeKeys, repaired: r.repaired, tagged: r.tagged, left: r.left}, null, 1));
}
module.exports = {run, keyTable, KEYS, MISSING, REPAIR, ORDER, PAGES, KEEP, SKIP_INSIDE, RUNTIME_IDS};
