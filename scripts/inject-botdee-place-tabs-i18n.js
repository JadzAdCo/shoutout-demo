#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");

const KEYS = {
  en: {
    "botdee.place.age": "Age",
    "botdee.place.dress": "Dress",
    "botdee.place.hours": "Hours"
  },
  fr: {
    "botdee.place.age": "Âge",
    "botdee.place.dress": "Tenue",
    "botdee.place.hours": "Horaires"
  },
  de: {
    "botdee.place.age": "Alter",
    "botdee.place.dress": "Kleidung",
    "botdee.place.hours": "Öffnungszeiten"
  },
  es: {
    "botdee.place.age": "Edad",
    "botdee.place.dress": "Vestimenta",
    "botdee.place.hours": "Horario"
  },
  nl: {
    "botdee.place.age": "Leeftijd",
    "botdee.place.dress": "Kleding",
    "botdee.place.hours": "Openingstijden"
  },
  ru: {
    "botdee.place.age": "Возраст",
    "botdee.place.dress": "Дресс-код",
    "botdee.place.hours": "Часы"
  },
  it: {
    "botdee.place.age": "Età",
    "botdee.place.dress": "Abbigliamento",
    "botdee.place.hours": "Orari"
  },
  pt: {
    "botdee.place.age": "Idade",
    "botdee.place.dress": "Traje",
    "botdee.place.hours": "Horário"
  },
  el: {
    "botdee.place.age": "Ηλικία",
    "botdee.place.dress": "Εμφάνιση",
    "botdee.place.hours": "Ωράριο"
  },
  pl: {
    "botdee.place.age": "Wiek",
    "botdee.place.dress": "Strój",
    "botdee.place.hours": "Godziny"
  },
  ar: {
    "botdee.place.age": "العمر",
    "botdee.place.dress": "اللباس",
    "botdee.place.hours": "الساعات"
  }
};

const LANG_ORDER = ["en", "fr", "de", "es", "nl", "ru", "it", "pt", "el", "pl", "ar"];

function chromeBlock(lang) {
  return Object.entries(KEYS[lang]).map(([key, value]) =>
    `      ${JSON.stringify(key)}: ${JSON.stringify(value)},`
  ).join("\n");
}

function injectChrome(src) {
  let next = src;
  for (const lang of LANG_ORDER) {
    const marker = `"botdee.place.tabStub":`;
    // Each language pack has its own tabStub line. Replace the first remaining unmarked pack
    // by inserting after that language's tabStub value line.
    const re = new RegExp(`("botdee\\.place\\.tabStub":\\s*"[^"]*"\\s*,)\\n(?!\\s*"botdee\\.place\\.age")`);
    if (!re.test(next)) throw new Error(`tabStub insert failed for ${lang}`);
    next = next.replace(re, `$1\n${chromeBlock(lang)}\n`);
  }
  return next;
}

const i18nPath = path.join(root, "floqr-i18n.js");
const before = fs.readFileSync(i18nPath, "utf8");
if (before.includes('"botdee.place.age"')) {
  console.log("chrome keys already present");
} else {
  const after = injectChrome(before);
  fs.writeFileSync(i18nPath, after);
  console.log("injected chrome keys", Object.keys(KEYS.en).length);
}
