/* SMARTview refresh (s3.5.046): People card data labels in all 11 FloqR languages.
   New keys are inserted after "botdee.sv.location" in each CHROME language block. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");

const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const ANCHOR = "botdee.sv.location";
const KEYS = {
  "botdee.sv.ageRange": ["Age range", "Tranche d'âge", "Altersgruppe", "Rango de edad", "Leeftijdscategorie", "Возрастной диапазон", "Fascia di età", "Faixa etária", "Ηλικιακό εύρος", "Przedział wiekowy", "الفئة العمرية"],
  "botdee.sv.gender": ["Gender", "Genre", "Geschlecht", "Género", "Geslacht", "Пол", "Genere", "Gênero", "Φύλο", "Płeć", "الجنس"],
  "botdee.sv.cityState": ["City / State", "Ville / État", "Stadt / Bundesland", "Ciudad / Estado", "Stad / Staat", "Город / Штат", "Città / Stato", "Cidade / Estado", "Πόλη / Πολιτεία", "Miasto / Stan", "المدينة / الولاية"],
  "botdee.sv.socialMedia": ["Social media", "Réseaux sociaux", "Soziale Medien", "Redes sociales", "Sociale media", "Соцсети", "Social media", "Redes sociais", "Μέσα κοινωνικής δικτύωσης", "Media społecznościowe", "وسائل التواصل الاجتماعي"]
};

function lineIndexes(lines, key) {
  const re = new RegExp(`^\\s*${JSON.stringify(key).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:`);
  const out = [];
  lines.forEach((line, i) => { if (re.test(line)) out.push(i); });
  return out;
}

function run() {
  for (const [key, values] of Object.entries(KEYS)) {
    if (values.length !== ORDER.length || values.some(v => !v)) throw new Error(`bad value list for ${key}`);
  }
  const file = path.join(__dirname, "..", "floqr-i18n.js");
  const raw = fs.readFileSync(file, "utf8");
  const eol = raw.includes("\r\n") ? "\r\n" : "\n";
  const lines = raw.split(eol);
  const chromeStart = lines.findIndex(l => /^\s*const CHROME = \{/.test(l));
  const inChrome = idx => idx.filter(i => i > chromeStart);
  const anchors = inChrome(lineIndexes(lines, ANCHOR));
  if (anchors.length !== ORDER.length) throw new Error(`expected ${ORDER.length} anchors, found ${anchors.length}`);
  let added = 0;
  for (let n = anchors.length - 1; n >= 0; n -= 1) {
    const at = anchors[n];
    const indent = lines[at].match(/^\s*/)[0];
    const fresh = Object.entries(KEYS)
      .filter(([key]) => !inChrome(lineIndexes(lines, key)).some(i => i > at - 200 && i < at + 200))
      .map(([key, values]) => `${indent}${JSON.stringify(key)}: ${JSON.stringify(values[n])},`);
    lines.splice(at + 1, 0, ...fresh);
    added += fresh.length;
  }
  fs.writeFileSync(file, lines.join(eol));
  console.log(`added ${added} lines`);
}

run();
