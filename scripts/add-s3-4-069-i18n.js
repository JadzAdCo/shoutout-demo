/* s3.4.069: add the profile-page keys from scripts/i18n-data/s3-4-069-profile-required.js to every CHROME language
   block, after "pg.index.createYourProfile". Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const KEYS = require("./i18n-data/s3-4-069-profile-required");
const file = path.join(__dirname, "..", "floqr-i18n.js");
const lines = fs.readFileSync(file, "utf8").split("\n");
const start = lines.findIndex(l => /^\s*const CHROME = \{/.test(l));
const blocks = [];
lines.forEach((l, i) => {
  const m = i > start && l.match(/^ {4}"?([a-z]{2})"?: \{\s*$/);
  if (m && ORDER.includes(m[1]) && !blocks.some(b => b.lang === m[1])) blocks.push({lang: m[1], at: i});
});
if (blocks.length !== ORDER.length) throw new Error("chrome blocks " + blocks.length);
const vars = s => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(",");
for (const [key, vals] of Object.entries(KEYS)) {
  if (vals.length !== ORDER.length) throw new Error("bad list " + key);
  vals.forEach(v => { if (vars(v) !== vars(vals[0])) throw new Error("placeholders " + key); });
}
let added = 0;
for (let b = blocks.length - 1; b >= 0; b--) {
  const end = b + 1 < blocks.length ? blocks[b + 1].at : lines.length;
  const idx = ORDER.indexOf(blocks[b].lang);
  let anchor = -1;
  for (let i = blocks[b].at; i < end; i++) if (lines[i].includes('"pg.index.createYourProfile":')) { anchor = i; break; }
  if (anchor < 0) throw new Error("anchor missing " + blocks[b].lang);
  const fresh = Object.entries(KEYS).filter(([k]) => !lines.slice(blocks[b].at, end).some(l => l.includes(`"${k}":`)));
  const out = fresh.map(([k, v]) => `      ${JSON.stringify(k)}: ${JSON.stringify(v[idx])},`);
  lines.splice(anchor + 1, 0, ...out);
  added += out.length;
}
fs.writeFileSync(file, lines.join("\n"));
console.log("added", added, "lines");
