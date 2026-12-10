/* s3.4.017 My Profile (patron portal) i18n: every label, placeholder and runtime message on the
   page in all 11 FloqR languages, plus fixes for existing keys whose packs still held English.
   New keys are inserted after "portal.minglRequests.title" in each CHROME language block; fixes
   overwrite a language's value only while it still equals the English text. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");

const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const ANCHOR = "portal.minglRequests.title";
const KEYS = {
  ...require("./i18n-data/s3-4-017-portal-a"),
  ...require("./i18n-data/s3-4-017-portal-b"),
  ...require("./i18n-data/s3-4-017-portal-c"),
  ...require("./i18n-data/s3-4-017-portal-d"),
  ...require("./i18n-data/s3-4-017-portal-e")
};
const FIXES = require("./i18n-data/s3-4-017-portal-fixes");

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

if (require.main === module) console.log(run());
module.exports = {run, KEYS, FIXES, ORDER};
