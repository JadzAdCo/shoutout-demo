/* BOT DEE knows Translate (s3.4.075): add the two help pop-ups from scripts/i18n-data/botdee-translate-help.js to every
   language pack in floqr-i18n-help.js. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");
const DATA = require("./i18n-data/botdee-translate-help");
const file = path.join(__dirname, "..", "floqr-i18n-help.js");
const lines = fs.readFileSync(file, "utf8").split("\n");
let added = 0;
for (const lang of Object.keys(DATA).filter(l => l !== "en")) {
  const start = lines.findIndex(l => new RegExp(`^    "${lang}": \\{\\s*$`).test(l));
  if (start < 0) throw new Error("no pack " + lang);
  let end = start + 1;
  while (end < lines.length && !/^    \},?\s*$/.test(lines[end])) end += 1;
  const block = lines.slice(start, end).join("\n");
  const fresh = Object.entries(DATA[lang]).filter(([id]) => !block.includes(JSON.stringify(id) + ": {"));
  if (!fresh.length) continue;
  // the last existing entry needs a trailing comma
  let last = end - 1;
  while (/^\s*$/.test(lines[last])) last -= 1;
  if (!/,\s*$/.test(lines[last])) lines[last] = lines[last].replace(/\s*$/, ",");
  const out = fresh.map(([id, row], i) =>
    `      ${JSON.stringify(id)}: {\n        title: ${JSON.stringify(row.title)},\n        body: ${JSON.stringify(row.body)}\n      }${i < fresh.length - 1 ? "," : ""}`);
  lines.splice(last + 1, 0, ...out.join("\n").split("\n"));
  added += fresh.length;
}
fs.writeFileSync(file, lines.join("\n"));
console.log("added", added, "entries");
