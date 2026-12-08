"use strict";

/* s3.3.098 BOT DEE Place vs People routing regression matrix.
   Covers every failure found in the PR #200 verification (Dec 2026):
   attach order, names containing cities, admin-added / disabled cities,
   non-Latin names, Arabic hamza + proclitics, Russian/Polish inflection,
   missing wrappers, multilingual self, article handling, Gemini guard, deploy path. */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const cards = require("./botdee-smartcard-core");
const tools = require("./bot-dee-tools");
const placeNeedle = require("./botdee-place-needle");
const city = require("./botdee-city-tokens");
const catalog = require("./botdee-city-catalog");
const lookup = require("./botdee-lookup-phrases");
const places = require("./smartview-places-core");

/** Mirrors the server attach order in bot-dee-functions.js (s3.3.098):
    ambiguous → venue (city-only) → people → Gemini. */
function route(prompt) {
  const people = cards.classifyPeopleSearchIntent(prompt);
  if (people.intent === "self") return "self";
  if (people.intent === "place_ambiguous") return "ambiguous";
  const place = tools.classifyPlaceSearchFromConversation(prompt, [], {});
  const cityOnly = place.intent !== "none" && places.isCityOnlyPlaceExplore(place, tools.placeAttachQuery(place, prompt));
  if (cityOnly) return `place:${place.placeTokens[0]}`;
  if (people.intent === "person") return "people";
  return "gemini";
}

test.beforeEach(() => catalog.invalidate());

const MATRIX = [
  // clear destination, 9 languages
  ["Tell me about paris", "place:paris"],
  ["Parle-moi de Paris", "place:paris"],
  ["Parle-moi d'Ibiza", "place:ibiza"],
  ["Dime sobre París", "place:paris"],
  ["Cuéntame de París", "place:paris"],
  ["Háblame sobre París", "place:paris"],
  ["Erzähl mir von Mailand", "place:milan"],
  ["Erzähl mir über Paris", "place:paris"],
  ["Parlami di Milano", "place:milan"],
  ["Расскажи про Париж", "place:paris"],
  ["Расскажи мне о Париже", "place:paris"],
  ["Opowiedz mi o Paryżu", "place:paris"],
  ["Πες μου για το Παρίσι", "place:paris"],
  ["Vertel me over Parijs", "place:paris"],
  ["حدثني عن باريس", "place:paris"],
  ["اخبرني عن ايبيزا", "place:ibiza"],
  ["حدثني عن اتلانتا", "place:atlanta"],
  ["Tell me about Las Vegas", "place:vegas"],
  ["Tell me about the Paris nightlife", "place:paris"],
  ["Paris", "place:paris"],
  // ambiguous city-or-person — never the full Place card
  ["Who is Paris", "ambiguous"],
  ["Who is Paris?", "ambiguous"],
  ["Who is Bali", "ambiguous"],
  ["Qui est Paris", "ambiguous"],
  ["Wer ist Paris", "ambiguous"],
  ["¿Quién es París?", "ambiguous"],
  ["Кто такой Париж", "ambiguous"],
  ["من هو باريس", "ambiguous"],
  ["من هو باريس؟", "ambiguous"],
  ["Ποιος είναι ο Παρίσι", "ambiguous"],
  // people — including names that contain a catalog city
  ["tell me about Don Papi", "people"],
  ["Parle-moi de Don Papi", "people"],
  ["Tell me about Paris Hilton", "people"],
  ["Who is Paris Hilton", "people"],
  ["Tell me about Milan Kundera", "people"],
  ["Tell me about Denzel Washington", "people"],
  ["Who is Denzel Washington", "people"],
  ["من هو أحمد", "people"],
  ["حدثني عن أحمد", "people"],
  ["Кто такой Иван Петров", "people"],
  // self in every language
  ["Who am I", "self"],
  ["Qui suis-je ?", "self"],
  ["Parle-moi de moi", "self"],
  ["Háblame de mí", "self"],
  ["Wer bin ich", "self"],
  ["Кто я", "self"],
  ["من أنا", "self"]
];

MATRIX.forEach(([prompt, expected]) => {
  test(`route: ${prompt} → ${expected}`, () => {
    assert.equal(route(prompt), expected);
  });
});

test("ambiguous prompts never produce a Place venue intent (venue attach cannot win)", () => {
  for (const q of ["Who is Paris", "من هو باريس", "Qui est Paris", "Кто такой Париж"]) {
    assert.equal(tools.classifyPlaceSearchIntent(q).intent, "none", q);
    assert.equal(tools.classifyPlaceSearchFromConversation(q, [], {}).intent, "none", q);
  }
});

test("names containing a city are not catalog places; destination context words are", () => {
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("paris hilton"), false);
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("milan kundera"), false);
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("denzel washington"), false);
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("paris"), true);
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("paris nightlife"), true);
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("the dc scene"), true);
  assert.equal(placeNeedle.needleMentionsCatalogPlace("paris hilton"), true);
});

test("Master Admin city (Firestore overlay) is a place for every classifier", () => {
  const w = city.sanitizeWrite({sourceLang: "en", sourceToken: "Porto"});
  assert.ok(w.ok);
  catalog.__setForTests(city.mergeCatalog([w.row]));
  assert.equal(cards.classifyPeopleSearchIntent("Tell me about Porto").intent, "none");
  assert.equal(tools.classifyPlaceSearchIntent("Tell me about Porto").intent, "venue");
  assert.equal(cards.classifyPeopleSearchIntent("Who is Porto").intent, "place_ambiguous");
  assert.equal(route("Tell me about Porto"), "place:porto");
});

test("disabled city in the overlay no longer blocks People", () => {
  catalog.__setForTests(city.mergeCatalog([{placeId: "paris", enabled: 0}]));
  assert.equal(placeNeedle.needleResolvesToCatalogPlace("paris"), false);
  assert.equal(cards.classifyPeopleSearchIntent("Tell me about Paris").intent, "person");
});

test("article handling keeps multi-word city names matchable", () => {
  assert.deepEqual(lookup.stripDestinationLookupPrefixVariants("Tell me about Los Cabos"), ["cabos", "los cabos"]);
  const w = city.sanitizeWrite({sourceLang: "nl", sourceToken: "Den Haag"});
  catalog.__setForTests(city.mergeCatalog([w.row]));
  assert.equal(placeNeedle.hasClearDestinationPhrasing("Vertel me over Den Haag"), true);
});

test("shared fold: hamza, harakat, tonos, ł, breve fold identically", () => {
  const f = v => lookup.normalizeLookupNeedle(v);
  assert.equal(f("إيبيزا"), f("ايبيزا"));
  assert.equal(f("أتلانتا"), f("اتلانتا"));
  assert.equal(f("مَن هو"), f("من هو"));
  assert.equal(f("Παρίσι"), f("Παρισι"));
  assert.equal(f("Łódź"), "lodz");
  assert.equal(city.matchWholeNeedle("بباريس", city.mergeCatalog([])).placeIds[0], "paris");
});

test("Unicode person names pass the name check (server)", () => {
  for (const name of ["أحمد", "Иван Петров", "Γιώργος", "Łukasz", "José", "O'Brien", "@donbans"]) {
    assert.equal(cards.isPersonNameNeedle(name), true, name);
  }
});

test("Gemini guard: catalog place turns lose lookupPublicProfiles; person turns keep it", () => {
  const cityTurn = tools.geminiRoutingHints("Расскажи мне о Париже", {intent: "none"});
  assert.equal(cityTurn.blockProfileLookup, true);
  assert.match(cityTurn.placeGuardInstruction, /Do not look up people/);
  const personTurn = tools.geminiRoutingHints("Who is Paris Hilton", {intent: "person"});
  assert.equal(personTurn.blockProfileLookup, false);
  const plain = tools.geminiRoutingHints("what should I wear tonight", {intent: "none"});
  assert.equal(plain.blockProfileLookup, false);
});

test("deploy: phrase pack lives inside functions/ and the root copy is generated + in sync", () => {
  const shim = fs.readFileSync(path.join(__dirname, "botdee-lookup-phrases.js"), "utf8");
  assert.doesNotMatch(shim, /require\(["']\.\.\//, "functions/ must not require files outside functions/");
  assert.ok(fs.existsSync(path.join(__dirname, "botdee-lookup-phrases-pack.js")));
  const rootCopy = path.join(__dirname, "..", "botdee-lookup-phrases-pack.js");
  if (fs.existsSync(rootCopy)) {
    const expected = fs.readFileSync(path.join(__dirname, "botdee-lookup-phrases-pack.js"), "utf8");
    assert.ok(fs.readFileSync(rootCopy, "utf8").endsWith(expected), "root copy stale: run node scripts/sync-botdee-shared.js");
  }
});

test("no BOT DEE routing module requires a path outside functions/", () => {
  const files = [
    "botdee-lookup-phrases.js", "botdee-lookup-phrases-pack.js", "botdee-place-needle.js",
    "botdee-city-tokens.js", "botdee-city-catalog.js", "botdee-city-inflections.js", "botdee-smartcard-core.js"
  ];
  files.forEach(name => {
    const src = fs.readFileSync(path.join(__dirname, name), "utf8");
    assert.doesNotMatch(src, /require\(["']\.\.\//, name);
  });
});

test("server and client share one fold + phrase pack (no drift)", () => {
  const chatPath = path.join(__dirname, "..", "bot-dee-chat.js");
  if (!fs.existsSync(chatPath)) return;
  const chat = fs.readFileSync(chatPath, "utf8");
  assert.match(chat, /lookupPhrases\.foldText/);
  assert.match(chat, /stripDestinationLookupPrefixVariants/);
  assert.match(chat, /isDestinationContextWord/);
  assert.match(chat, /isNameToken/);
  assert.match(chat, /isSelfQuery/);
  assert.match(chat, /applyServerCityCatalog\(rawData\.cityCatalog\)/);
  assert.match(chat, /cityCatalogRevision/);
  assert.doesNotMatch(chat, /\/\^@\?\[\\w\.'-\]\+\$\/\.test\(token\)/, "ASCII-only name regex is back");
});
