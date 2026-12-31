/* s3.7.015: put ./i18n-data/s3-7-015-data-access.js in floqr-i18n.js, after "translate.end", and its privacy line in privacy.html. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");
const DATA = require("./i18n-data/s3-7-015-data-access").add;
const file = path.join(__dirname, "..", "floqr-i18n.js");
const lines = fs.readFileSync(file, "utf8").split("\n");
const lineOf = key => lines.map((l, i) => (l.includes(`"${key}":`) ? i : -1)).filter(i => i >= 0);
for (const [key, vals] of Object.entries(DATA)) {
  if (vals.length !== 11) throw new Error("bad list " + key);
  const row = (i, n) => `${lines[i].match(/^\s*/)[0]}${JSON.stringify(key)}: ${JSON.stringify(vals[n])},`;
  const have = lineOf(key);
  if (have.length === 11) { have.forEach((i, n) => { lines[i] = row(i, n); }); continue; }
  const at = lineOf("translate.end");
  if (have.length || at.length !== 11) throw new Error(`${key}: ${have.length}, anchor ${at.length}`);
  for (let n = 10; n >= 0; n--) lines.splice(at[n] + 1, 0, row(at[n], n));
}
fs.writeFileSync(file, lines.join("\n"));
const page = path.join(__dirname, "..", "privacy.html");
let html = fs.readFileSync(page, "utf8");
const item = `      <li data-i18n="pg.privacy.dataAccess">${DATA["pg.privacy.dataAccess"][0]}</li>`;
html = html.includes('data-i18n="pg.privacy.dataAccess"')
  ? html.replace(/^.*data-i18n="pg\.privacy\.dataAccess".*$/m, () => item)
  : html.replace(/^.*data-i18n="pg\.privacy\.betaSite".*$/m, line => `${line}\n${item}`);
fs.writeFileSync(page, html);
console.log("ok");
