/* s3.4.038 Si-nema ad listings i18n: patron listing stepper, payment return page, Master Admin tab label and the privacy.html line, in all 11 FloqR languages.
   New keys are inserted after "portal.minglRequests.title" in each CHROME language block; fixes
   overwrite a language's value only while it still equals the English text. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");

const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const ANCHOR = "portal.minglRequests.title";
const KEYS = {...require("./i18n-data/s3-4-038-sinema-ads-a"), ...require("./i18n-data/s3-4-038-sinema-ads-b")};
const FIXES = {};
const HELP = require("./i18n-data/s3-4-038-sinema-ads-help");
const HELP_LANGS = ORDER.slice(1);

function validate() {
  for (const [key, values] of Object.entries({...KEYS, ...FIXES})) {
    if (!Array.isArray(values) || values.length !== ORDER.length || values.some(v => typeof v !== "string" || !v)) {
      throw new Error(`bad value list for ${key}`);
    }
    const vars = s => (s.match(/\{[a-z]+\}/gi) || []).sort().join(",");
    values.forEach((v, i) => {
      if (vars(v) !== vars(values[0])) throw new Error(`${key} ${ORDER[i]} placeholders differ`);
    });
  }
}

function lineIndexes(lines, key) {
  const re = new RegExp(`^\\s*${JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:`);
  const out = [];
  lines.forEach((line, i) => { if (re.test(line)) out.push(i); });
  return out;
}

function run() {
  validate();
  const file = path.join(__dirname, "..", "floqr-i18n.js");
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const chromeStart = lines.findIndex(l => /^\s*const CHROME = \{/.test(l));
  const inChrome = idx => idx.filter(i => i > chromeStart);

  let fixed = 0;
  for (const [key, values] of Object.entries(FIXES)) {
    const at = inChrome(lineIndexes(lines, key));
    if (at.length !== ORDER.length) throw new Error(`expected ${ORDER.length} lines for ${key}, found ${at.length}`);
    const en = JSON.parse(`{${lines[at[0]].trim().replace(/,$/, "")}}`)[key];
    at.forEach((i, n) => {
      if (n === 0) return;
      const current = JSON.parse(`{${lines[i].trim().replace(/,$/, "")}}`)[key];
      if (current !== en) return;
      const indent = lines[i].match(/^\s*/)[0];
      const comma = /,\s*$/.test(lines[i]) ? "," : "";
      lines[i] = `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[n])}${comma}`;
      fixed += 1;
    });
  }

  const fresh = Object.entries(KEYS).filter(([key]) => !inChrome(lineIndexes(lines, key)).length);
  if (fresh.length) {
    const anchors = inChrome(lineIndexes(lines, ANCHOR));
    if (anchors.length !== ORDER.length) throw new Error(`expected ${ORDER.length} anchors, found ${anchors.length}`);
    for (let a = anchors.length - 1; a >= 0; a -= 1) {
      const at = anchors[a];
      const indent = lines[at].match(/^\s*/)[0];
      lines.splice(at + 1, 0, ...fresh.map(([key, values]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[a])},`));
    }
  }
  fs.writeFileSync(file, lines.join("\n"));
  return {added: fresh.length, fixed};
}

/* Help pop-ups: English into scripts/_help-en.json, the other ten at the top of each pack in floqr-i18n-help.js. */
function addHelp() {
  const root = path.join(__dirname, "..");
  const enFile = path.join(root, "scripts", "_help-en.json");
  const en = JSON.parse(fs.readFileSync(enFile, "utf8"));
  let added = 0;
  for (const [id, byLang] of Object.entries(HELP)) {
    for (const lang of ORDER) if (!Array.isArray(byLang[lang]) || !byLang[lang][0] || !byLang[lang][1]) throw new Error(`help ${id} ${lang} missing`);
    if (!en[id]) { en[id] = {title: byLang.en[0], body: byLang.en[1]}; added += 1; }
  }
  if (added) fs.writeFileSync(enFile, `${JSON.stringify(en, null, 2)}\n`);
  const file = path.join(root, "floqr-i18n-help.js");
  let src = fs.readFileSync(file, "utf8");
  const start = src.indexOf("const packs = ");
  const heads = [...src.matchAll(/^ {4}"?([a-z]{2})"?: \{\n/gm)].filter(m => m.index > start);
  if (heads.length !== HELP_LANGS.length) throw new Error(`help packs ${heads.map(m => m[1]).join(",")}`);
  for (const m of heads.reverse()) {
    const at = m.index + m[0].length;
    const end = src.indexOf("\n    }", at);
    const block = src.slice(at, end);
    const insert = Object.entries(HELP)
      .filter(([id]) => !block.includes(`      ${JSON.stringify(id)}: {`))
      .map(([id, byLang]) => `      ${JSON.stringify(id)}: {\n        title: ${JSON.stringify(byLang[m[1]][0])},\n        body: ${JSON.stringify(byLang[m[1]][1])}\n      },\n`)
      .join("");
    if (insert) { src = src.slice(0, at) + insert + src.slice(at); added += 1; }
  }
  fs.writeFileSync(file, src);
  return added;
}

if (require.main === module) console.log({...run(), help: addHelp()});
module.exports = {run, KEYS, FIXES, ORDER};
