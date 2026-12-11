/* s3.4.023 runtime i18n: the home page's live status lines (patron-app.js), the door pass page
   (pass.html + pass-app.js), the Search help cards (intent-search.js) and the help pop-ups that
   had no translation yet or whose packs still held English.
   - New chrome keys go after "portal.minglRequests.title" in each CHROME language block.
   - New help pop-ups go at the top of each language pack in floqr-i18n-help.js, and their English
     goes into scripts/_help-en.json.
   - Help fixes overwrite a pack value only while it still holds the English text.
   Idempotent: running it again changes nothing. */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const HELP_LANGS = ORDER.slice(1);
const ANCHOR = "portal.minglRequests.title";
const KEYS = {
  ...require("./i18n-data/s3-4-023-home-a"),
  ...require("./i18n-data/s3-4-023-home-b"),
  ...require("./i18n-data/s3-4-023-pass"),
  ...require("./i18n-data/s3-4-023-help-cards-a"),
  ...require("./i18n-data/s3-4-023-help-cards-b")
};
const HELP = require("./i18n-data/s3-4-023-help-popups");

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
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
  for (const [id, byLang] of Object.entries(HELP.NEW)) {
    for (const lang of ORDER) {
      const row = byLang[lang];
      if (!Array.isArray(row) || row.length !== 2 || !row[0] || !row[1]) throw new Error(`help ${id} ${lang} missing`);
    }
  }
  for (const [id, byLang] of Object.entries(HELP.FIX)) {
    for (const lang of HELP_LANGS) if (!byLang[lang] || !byLang[lang].body) throw new Error(`help fix ${id} ${lang} missing`);
  }
  for (const [id, rep] of Object.entries(HELP.REPLACE)) {
    for (const lang of HELP_LANGS) if (!rep.to[lang]) throw new Error(`help replace ${id} ${lang} missing`);
  }
  for (const [id, byLang] of Object.entries(HELP.TITLE_FIX || {})) {
    if (Object.keys(byLang).some(lang => !HELP_LANGS.includes(lang) || !byLang[lang])) throw new Error(`help title fix ${id} bad`);
  }
}

function lineIndexes(lines, key) {
  const re = new RegExp(`^\\s*${JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:`);
  const out = [];
  lines.forEach((line, i) => { if (re.test(line)) out.push(i); });
  return out;
}

function chrome() {
  const file = path.join(ROOT, "floqr-i18n.js");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const chromeStart = lines.findIndex(l => /^\s*const CHROME = \{/.test(l));
  const inChrome = idx => idx.filter(i => i > chromeStart);
  const fresh = Object.entries(KEYS).filter(([key]) => !inChrome(lineIndexes(lines, key)).length);
  if (fresh.length) {
    const anchors = inChrome(lineIndexes(lines, ANCHOR));
    if (anchors.length !== ORDER.length) throw new Error(`expected ${ORDER.length} anchors, found ${anchors.length}`);
    for (let a = anchors.length - 1; a >= 0; a -= 1) {
      const at = anchors[a];
      const indent = lines[at].match(/^\s*/)[0];
      lines.splice(at + 1, 0, ...fresh.map(([key, values]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[a])},`));
    }
    fs.writeFileSync(file, lines.join("\n"));
  }
  return fresh.length;
}

/* Returns [{lang, start, end}] for each help pack inside `const packs = {...}`. */
function packRanges(src) {
  const start = src.indexOf("const packs = ");
  if (start < 0) throw new Error("const packs not found");
  const heads = [...src.matchAll(/^ {4}"?([a-z]{2})"?: \{\n/gm)].filter(m => m.index > start);
  const langs = heads.map(m => m[1]);
  if (langs.length !== HELP_LANGS.length || HELP_LANGS.some(l => !langs.includes(l))) throw new Error(`help packs ${langs.join(",")}`);
  return heads.map((m, i) => ({
    lang: m[1],
    start: m.index + m[0].length,
    end: i + 1 < heads.length ? heads[i + 1].index : src.indexOf("\n  };", m.index)
  }));
}

function entryRe(id) {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`( {6}"${esc}": \\{\\n {8}title: )("(?:[^"\\\\]|\\\\.)*")(,\\n {8}body: )("(?:[^"\\\\]|\\\\.)*")(\\n {6}\\})`);
}

function helpPacks() {
  const file = path.join(ROOT, "floqr-i18n-help.js");
  let src = fs.readFileSync(file, "utf8");
  const en = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "_help-en.json"), "utf8"));
  let added = 0;
  let fixed = 0;
  // Work from the last pack to the first so earlier offsets stay valid.
  for (const range of packRanges(src).reverse()) {
    let block = src.slice(range.start, range.end);
    const lang = range.lang;
    for (const [id, byLang] of Object.entries(HELP.FIX)) {
      const re = entryRe(id);
      const m = block.match(re);
      if (!m) throw new Error(`${lang}: ${id} not found`);
      const want = byLang[lang];
      let title = JSON.parse(m[2]);
      let body = JSON.parse(m[4]);
      if (want.title && en[id] && same(title, en[id].title)) { title = want.title; fixed += 1; }
      if (en[id] && same(body, en[id].body)) { body = want.body; fixed += 1; }
      block = block.replace(re, (all, a, _t, c, _b, e) => `${a}${JSON.stringify(title)}${c}${JSON.stringify(body)}${e}`);
    }
    for (const [id, byLang] of Object.entries(HELP.TITLE_FIX || {})) {
      const re = entryRe(id);
      const m = block.match(re);
      if (!m) throw new Error(`${lang}: ${id} not found`);
      let title = JSON.parse(m[2]);
      if (byLang[lang] && en[id] && same(title, en[id].title)) { title = byLang[lang]; fixed += 1; }
      block = block.replace(re, (all, a, _t, c, b, e) => `${a}${JSON.stringify(title)}${c}${b}${e}`);
    }
    for (const [id, rep] of Object.entries(HELP.REPLACE)) {
      const re = entryRe(id);
      const m = block.match(re);
      if (!m) throw new Error(`${lang}: ${id} not found`);
      let title = JSON.parse(m[2]);
      let body = JSON.parse(m[4]);
      if (rep.title && en[id] && same(title, en[id].title)) { title = rep.title[lang]; fixed += 1; }
      if (body.includes(rep.from)) { body = body.split(rep.from).join(rep.to[lang]); fixed += 1; }
      block = block.replace(re, (all, a, _t, c, _b, e) => `${a}${JSON.stringify(title)}${c}${JSON.stringify(body)}${e}`);
    }
    const fresh = Object.keys(HELP.NEW).filter(id => !block.includes(`      ${JSON.stringify(id)}: {`));
    const insert = fresh.map(id => {
      const [title, body] = HELP.NEW[id][lang];
      return `      ${JSON.stringify(id)}: {\n        title: ${JSON.stringify(title)},\n        body: ${JSON.stringify(body)}\n      },\n`;
    }).join("");
    added += fresh.length;
    src = src.slice(0, range.start) + insert + block + src.slice(range.end);
  }
  fs.writeFileSync(file, src);
  return {added, fixed};
}

function englishHelp() {
  const file = path.join(ROOT, "scripts", "_help-en.json");
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  let added = 0;
  for (const [id, byLang] of Object.entries(HELP.NEW)) {
    if (json[id]) continue;
    json[id] = {title: byLang.en[0], body: byLang.en[1]};
    added += 1;
  }
  if (added) fs.writeFileSync(file, `${JSON.stringify(json, null, 2)}\n`);
  return added;
}

function run() {
  validate();
  return {chromeKeys: chrome(), help: helpPacks(), helpEnglish: englishHelp()};
}

if (require.main === module) console.log(run());
module.exports = {run, KEYS, HELP, ORDER};
