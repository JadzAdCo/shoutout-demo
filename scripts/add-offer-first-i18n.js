/* BOT DEE offer-first (s3.5.0NN): offer, answers and decline line in all 11 FloqR languages.
   New keys are inserted after "botdee.place.tellAbout" in each CHROME language block. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");

const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const ANCHOR = "botdee.place.tellAbout";
const KEYS = {
  "botdee.offer.place": [
    "Want to see a Place SMARTview for {place}?", "Voulez-vous voir une SMARTview de lieu pour {place} ?",
    "Möchten Sie eine Ort-SMARTview für {place} sehen?", "¿Quieres ver una SMARTview de lugar para {place}?",
    "Wil je een plaats-SMARTview voor {place} zien?", "Показать SMARTview места для {place}?",
    "Vuoi vedere una SMARTview del luogo per {place}?", "Quer ver uma SMARTview de lugar para {place}?",
    "Θέλετε να δείτε μια SMARTview τοποθεσίας για {place};", "Chcesz zobaczyć SMARTview miejsca dla {place}?",
    "هل تريد رؤية SMARTview للمكان لـ {place}؟"],
  "botdee.offer.declined": [
    "No problem. Just ask whenever you want it.", "Pas de souci. Demandez-la quand vous voulez.",
    "Kein Problem. Fragen Sie einfach, wenn Sie sie sehen möchten.", "Sin problema. Pídela cuando quieras.",
    "Geen probleem. Vraag er gewoon naar wanneer je wilt.", "Без проблем. Просто попросите, когда она понадобится.",
    "Nessun problema. Chiedila quando vuoi.", "Sem problema. É só pedir quando quiser.",
    "Κανένα πρόβλημα. Ζητήστε την όποτε θέλετε.", "Nie ma sprawy. Poproś, kiedy będziesz chciał.",
    "لا مشكلة. اطلبها متى شئت."],
  "botdee.offer.yes": ["Yes", "Oui", "Ja", "Sí", "Ja", "Да", "Sì", "Sim", "Ναι", "Tak", "نعم"],
  "botdee.offer.no": ["No, thanks", "Non merci", "Nein danke", "No, gracias", "Nee, bedankt", "Нет, спасибо", "No, grazie", "Não, obrigado", "Όχι, ευχαριστώ", "Nie, dziękuję", "لا، شكرا"]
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
