"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const lookup = require("./botdee-lookup-phrases");
const cards = require("./botdee-smartcard-core");
const tools = require("./bot-dee-tools");

test("every supported lang has packaged destination-about phrases", () => {
  const counts = lookup.phraseCountPerLang();
  lookup.ALLOWED_LANGS.forEach(lang => {
    assert.ok(counts.destinationAbout[lang] >= 3, `${lang} destinationAbout`);
    assert.ok(counts.peopleWhoIs[lang] >= 1, `${lang} peopleWhoIs`);
    assert.ok(counts.peopleKnowOf[lang] >= 2, `${lang} peopleKnowOf`);
  });
});

test("unicode normalize keeps non-latin scripts", () => {
  assert.match(lookup.normalizeLookupNeedle("حدثني عن باريس"), /باريس/);
  assert.match(lookup.normalizeLookupNeedle("Παρίσι"), /παρισι/);
});

test("multilingual destination-about strips to catalog city needles", () => {
  const cases = [
    {q: "Parle-moi de Paris", city: "paris"},
    {q: "Dime sobre París", city: "paris"},
    {q: "Háblame de París", city: "paris"},
    {q: "Erzähl mir von Paris", city: "paris"},
    {q: "Расскажи про Париж", city: "париж"},
    {q: "Πες μου για το Παρίσι", city: "παρισι"},
    {q: "حدثني عن باريس", city: "باريس"}
  ];
  cases.forEach(({q, city}) => {
    const inner = lookup.stripDestinationLookupPrefix(q);
    assert.ok(inner, q);
    assert.match(inner, new RegExp(city, "i"), q);
    assert.equal(cards.classifyPeopleSearchIntent(q).intent, "none", q);
    const pl = tools.classifyPlaceSearchIntent(q);
    assert.equal(pl.intent, "venue", q);
    assert.ok(pl.placeTokens.includes("paris"), q);
  });
});

test("english regression: tell me about Don Papi stays people", () => {
  const p = cards.classifyPeopleSearchIntent("tell me about Don Papi");
  assert.equal(p.intent, "person");
  assert.match(p.needle, /don papi/i);
  assert.equal(tools.classifyPlaceSearchIntent("tell me about Don Papi").intent, "none");
});