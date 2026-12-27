#!/usr/bin/env node
"use strict";
// s3.6.025: the Master Admin facts label now mentions the [expires YYYY-MM-DD] tag, in all 11 languages.
// The tag itself stays in English everywhere, because it is typed by the owner and read by the server.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const q = s => JSON.stringify(s);
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const OLD = {
  en: "Facts (one per line)", fr: "Faits (un par ligne)", de: "Fakten (eine pro Zeile)", es: "Datos (uno por línea)",
  nl: "Feiten (één per regel)", ru: "Факты (по одному в строке)", it: "Fatti (uno per riga)", pt: "Fatos (um por linha)",
  el: "Στοιχεία (ένα ανά γραμμή)", pl: "Fakty (jeden w wierszu)", ar: "الحقائق (واحدة في كل سطر)"
};
const NEW = {
  en: "Facts (one per line; end a line with [expires YYYY-MM-DD] to set when BOT DEE stops trusting it)",
  fr: "Faits (un par ligne ; terminez une ligne par [expires YYYY-MM-DD] pour fixer quand BOT DEE cesse de s'y fier)",
  de: "Fakten (eine pro Zeile; beenden Sie eine Zeile mit [expires YYYY-MM-DD], um festzulegen, ab wann BOT DEE ihr nicht mehr traut)",
  es: "Datos (uno por línea; termina una línea con [expires YYYY-MM-DD] para fijar cuándo BOT DEE deja de confiar en él)",
  nl: "Feiten (één per regel; sluit een regel af met [expires YYYY-MM-DD] om te bepalen wanneer BOT DEE hem niet meer vertrouwt)",
  ru: "Факты (по одному в строке; завершите строку тегом [expires YYYY-MM-DD], чтобы задать, когда BOT DEE перестанет ей доверять)",
  it: "Fatti (uno per riga; termina una riga con [expires YYYY-MM-DD] per stabilire quando BOT DEE smette di fidarsene)",
  pt: "Fatos (um por linha; termine uma linha com [expires YYYY-MM-DD] para definir quando o BOT DEE deixa de confiar nele)",
  el: "Στοιχεία (ένα ανά γραμμή· τελειώστε μια γραμμή με [expires YYYY-MM-DD] για να ορίσετε πότε το BOT DEE παύει να την εμπιστεύεται)",
  pl: "Fakty (jeden w wierszu; zakończ wiersz tagiem [expires YYYY-MM-DD], aby ustawić, kiedy BOT DEE przestaje mu ufać)",
  ar: "الحقائق (واحدة في كل سطر؛ أنهِ السطر بـ [expires YYYY-MM-DD] لتحديد متى يتوقف BOT DEE عن الوثوق بها)"
};

const file = path.join(ROOT, "floqr-i18n.js");
let src = fs.readFileSync(file, "utf8");
if (!src.includes(q(NEW.en))) {
  let from = 0;
  ORDER.forEach(lang => {
    const needle = `"master.botDeeCurrentFactsLabel": ${q(OLD[lang])}`;
    const idx = src.indexOf(needle, from);
    if (idx < 0) throw new Error(`label missing for ${lang}`);
    const replacement = `"master.botDeeCurrentFactsLabel": ${q(NEW[lang])}`;
    src = `${src.slice(0, idx)}${replacement}${src.slice(idx + needle.length)}`;
    from = idx + replacement.length;
  });
  fs.writeFileSync(file, src);
}
console.log("updated the facts label in 11 languages");
