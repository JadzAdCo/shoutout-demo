#!/usr/bin/env node
"use strict";
// s3.6.026: the Master Admin "Test grounding" button label, in all 11 languages.
const fs = require("fs");
const path = require("path");
const q = s => JSON.stringify(s);
const ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];
const KEY = "master.botDeeGroundingCheck";
const T = {
  en: "Test grounding", fr: "Tester l'ancrage", de: "Verankerung testen", es: "Probar fundamentación", nl: "Verankering testen",
  ru: "Проверить обоснованность", it: "Testa l'ancoraggio", pt: "Testar fundamentação", el: "Δοκιμή θεμελίωσης", pl: "Testuj ugruntowanie", ar: "اختبار الاستناد"
};
const file = path.join(__dirname, "..", "floqr-i18n.js");
let src = fs.readFileSync(file, "utf8");
if (!src.includes(`"${KEY}"`)) {
  let from = 0;
  ORDER.forEach(lang => {
    const idx = src.indexOf('"master.botDeeCurrentFactsLabel":', from);
    if (idx < 0) throw new Error(`label anchor missing for ${lang}`);
    const lineEnd = src.indexOf("\n", idx);
    const add = `\n      ${q(KEY)}: ${q(T[lang])},`;
    src = `${src.slice(0, lineEnd)}${add}${src.slice(lineEnd)}`;
    from = lineEnd + add.length;
  });
  fs.writeFileSync(file, src);
}
console.log("added the Test grounding label in 11 languages");
