/* s3.7.013: apply ./i18n-data/s3-7-013-private-mingl.js to floqr-i18n.js.
   Each key occurs once per language, in ORDER; "replace" rewrites the value, "add" inserts after "translate.end".
   Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const DATA = require("./i18n-data/s3-7-013-private-mingl");
const file = path.join(__dirname, "..", "floqr-i18n.js");
let lines = fs.readFileSync(file, "utf8").split("\n");
const vars = s => [...new Set(String(s).match(/\{[a-z]+\}/gi) || [])].sort().join(",");
for (const group of [DATA.replace || {}, DATA.add]) {
  for (const [key, vals] of Object.entries(group)) {
    if (vals.length !== ORDER.length) throw new Error("bad list " + key);
    vals.forEach(v => { if (vars(v) !== vars(vals[0])) throw new Error("placeholders " + key); });
  }
}
const lineOf = key => lines.map((l, i) => (l.includes(`"${key}":`) ? i : -1)).filter(i => i >= 0);
for (const [key, vals] of Object.entries(DATA.replace || {})) {
  const at = lineOf(key);
  if (at.length !== ORDER.length) throw new Error(`${key}: ${at.length} occurrences`);
  at.forEach((i, n) => {
    const indent = lines[i].match(/^\s*/)[0];
    lines[i] = `${indent}${JSON.stringify(key)}: ${JSON.stringify(vals[n])},`;
  });
}
for (const [key, vals] of Object.entries(DATA.add)) {
  const have = lineOf(key);
  if (have.length === ORDER.length) {
    have.forEach((i, n) => { lines[i] = `${lines[i].match(/^\s*/)[0]}${JSON.stringify(key)}: ${JSON.stringify(vals[n])},`; });
    continue;
  }
  const at = lineOf("translate.end");
  if (at.length !== ORDER.length) throw new Error("anchor translate.end: " + at.length);
  for (let n = at.length - 1; n >= 0; n--) {
    const indent = lines[at[n]].match(/^\s*/)[0];
    lines.splice(at[n] + 1, 0, `${indent}${JSON.stringify(key)}: ${JSON.stringify(vals[n])},`);
  }
}
// The privacy line: its second sentence, then one more at the end. Runs once: after that the new sentence is there.
lineOf("pg.privacy.minglChats").forEach((i, n) => {
  const {stored, words} = DATA.privacy;
  if (lines[i].includes(words[n])) return;
  const value = JSON.parse(lines[i].slice(lines[i].indexOf(":") + 1).trim().replace(/,$/, ""));
  const parts = value.match(/^(.*?\.) (.*?\.) (.*)$/s);
  if (!/end|bout|Ende|extremo|сквозн|ponta|άκρο|طرف/.test(parts[2])) throw new Error("privacy sentence " + ORDER[n]);
  const next = `${parts[1]} ${stored[n]} ${parts[3]} ${words[n]}`;
  lines[i] = `${lines[i].match(/^\s*/)[0]}"pg.privacy.minglChats": ${JSON.stringify(next)},`;
  if (n === 0) {
    const page = path.join(__dirname, "..", "privacy.html");
    const html = fs.readFileSync(page, "utf8");
    if (!html.includes(value)) throw new Error("privacy.html differs from the English text");
    fs.writeFileSync(page, html.replace(value, () => next));
  }
});
fs.writeFileSync(file, lines.join("\n"));
console.log("ok");
