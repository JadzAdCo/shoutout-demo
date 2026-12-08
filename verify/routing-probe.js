#!/usr/bin/env node
/* BOT DEE routing probe — run from functions/ BEFORE and AFTER the fix:
     cd functions && node ../verify/routing-probe.js > ../verify/before.txt   (on PR #200)
     cd functions && node ../verify/routing-probe.js > ../verify/after.txt    (after Phase 1)
   Mirrors the server attach order (s3.3.098): ambiguous → venue (city-only) → people → gemini.
   On PR #200 the real order was venue → ambiguous → people; the BEFORE column shows
   what the classifiers produced under that order. Prints no patron data. */
"use strict";
const path = require("path");
const fn = path.resolve(process.cwd());
const req = require("module").createRequire(path.join(fn, "index.js"));
const cards = req("./botdee-smartcard-core");
const tools = req("./bot-dee-tools");
const places = req("./smartview-places-core");

const EXPECTED = [
  ["Tell me about paris", "place:paris"], ["Parle-moi de Paris", "place:paris"], ["Parle-moi d'Ibiza", "place:ibiza"],
  ["Cuéntame de París", "place:paris"], ["Erzähl mir über Paris", "place:paris"], ["Расскажи мне о Париже", "place:paris"],
  ["Opowiedz mi o Paryżu", "place:paris"], ["اخبرني عن ايبيزا", "place:ibiza"], ["حدثني عن اتلانتا", "place:atlanta"],
  ["Who is Paris", "ambiguous"], ["Who is Bali", "ambiguous"], ["من هو باريس", "ambiguous"], ["من هو باريس؟", "ambiguous"],
  ["Кто такой Париж", "ambiguous"], ["Ποιος είναι ο Παρίσι", "ambiguous"], ["Qui est Paris", "ambiguous"],
  ["Tell me about Paris Hilton", "people"], ["Tell me about Milan Kundera", "people"], ["Tell me about Denzel Washington", "people"],
  ["من هو أحمد", "people"], ["Кто такой Иван Петров", "people"], ["tell me about Don Papi", "people"],
  ["Parle-moi de moi", "self"], ["Háblame de mí", "self"], ["Qui suis-je ?", "self"]
];

function routeNew(q) {
  const p = cards.classifyPeopleSearchIntent(q);
  if (p.intent === "self") return "self";
  if (p.intent === "place_ambiguous") return "ambiguous";
  const pl = tools.classifyPlaceSearchFromConversation(q, [], {});
  if (pl.intent !== "none" && places.isCityOnlyPlaceExplore(pl, tools.placeAttachQuery(pl, q))) return `place:${pl.placeTokens[0]}`;
  if (p.intent === "person") return "people";
  return "gemini";
}

function routeOld(q) {
  const p = cards.classifyPeopleSearchIntent(q);
  if (p.intent === "self") return "self";
  const pl = tools.classifyPlaceSearchFromConversation(q, [], {});
  if (pl.intent !== "none" && places.isCityOnlyPlaceExplore(pl, tools.placeAttachQuery(pl, q))) return `place:${pl.placeTokens[0]}`;
  if (p.intent === "place_ambiguous") return "ambiguous";
  if (p.intent === "person") return p.needle && tools.needleResolvesToCatalogPlace && tools.needleResolvesToCatalogPlace(p.needle) ? "gemini" : "people";
  return "gemini";
}

const fixed = !!req("./botdee-lookup-phrases").foldText;
const route = fixed ? routeNew : routeOld;
let pass = 0;
console.log(`code: ${fixed ? "s3.3.098+" : "PR #200 (pre-fix)"}`);
for (const [q, want] of EXPECTED) {
  const got = route(q);
  const ok = got === want;
  if (ok) pass += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${q.padEnd(34)} expected ${want.padEnd(12)} got ${got}`);
}
console.log(`\n${pass}/${EXPECTED.length} pass`);
process.exitCode = pass === EXPECTED.length ? 0 : 1;
