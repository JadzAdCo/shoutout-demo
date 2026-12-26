"use strict";
/* Seasonal greetings (Dec 25 2026): "Merry Christmas" gets a warm greeting back, never a search card. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const seasonal = require("./botdee-seasonal-core");
const bot = require("./bot-dee-core");

const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");

test("the greeting is recognised in the patron's own words, with or without BOT DEE, a name or 'to you too'", () => {
  for (const q of ["Merry Christmas", "merry christmas!", "Merry Christmas BOT DEE!", "Hey BOT DEE, merry christmas", "Merry Christmas to you too", "Happy Xmas", "Happy holidays", "Season's greetings", "Happy Hanukkah", "Happy Kwanzaa", "Happy New Year!", "Eid Mubarak", "Happy Diwali"]) {
    assert.ok(seasonal.seasonalGreeting(q), q);
  }
  assert.equal(seasonal.seasonalGreeting("Merry Christmas BOT DEE!").key, "christmas");
  assert.match(seasonal.seasonalGreeting("Merry Christmas").reply, /^Merry Christmas to you too!/);
  assert.match(seasonal.seasonalGreeting("Happy Hanukkah").reply, /^Happy Hanukkah/);
});

test("Christmas in the app's other languages is answered in that language", () => {
  const want = {"Joyeux Noël": /^Joyeux Noël/, "Frohe Weihnachten!": /^Frohe Weihnachten/, "Feliz Navidad": /^¡Feliz Navidad/, "Vrolijk kerstfeest": /^Fijne kerst/, "С Рождеством!": /^С Рождеством/, "Buon Natale": /^Buon Natale/, "Feliz Natal": /^Feliz Natal/, "Καλά Χριστούγεννα": /^Καλά Χριστούγεννα/, "Wesołych Świąt": /^Wesołych Świąt/, "عيد ميلاد مجيد": /^عيد ميلاد مجيد/};
  for (const [q, re] of Object.entries(want)) assert.match(seasonal.seasonalGreeting(q)?.reply || "", re, q);
});

test("a greeting plus a request, or a question about the holiday, goes to the model instead", () => {
  for (const q of ["Merry Christmas! Where can I find a party tonight?", "christmas party tonight", "What is Christmas", "when does the holiday party start", "Happy holidays, book me a VIP table"]) {
    assert.equal(seasonal.seasonalGreeting(q), null, q);
  }
});

test("localSession answers with the greeting, not 'Here is what I found'", () => {
  const fns = require("./bot-dee-functions");
  const out = fns.__botDeeHelpers.localSession("patron", "Merry Christmas BOT DEE!");
  assert.equal(out.model, "seasonal-greeting");
  assert.match(out.reply, /^Merry Christmas to you too!/);
  assert.deepEqual(out.results, []);
  assert.doesNotMatch(out.reply, /Here is what I found/);
});

test("the model is told to return seasonal greetings; the chat route and the diagnostics are wired", () => {
  const prompt = bot.systemInstruction("patron", "en", null, null);
  assert.match(prompt, /Seasonal greetings \(Merry Christmas/);
  assert.match(prompt, /never call a tool for the greeting itself/);
  const src = read("bot-dee-functions.js");
  assert.match(src, /require\("\.\/botdee-seasonal-core"\)\.seasonalGreeting\(userPrompt\)\s*\n\s*\|\| bot\.isAckPrompt/);
  // diagnostics carry codes and counts only: no patron words, no reply text
  const diag = src.slice(src.indexOf('console.warn("BOT DEE Gemini odd turn"'), src.indexOf('console.warn("BOT DEE Gemini odd turn"') + 520);
  assert.match(diag, /finishReason/);
  assert.match(diag, /flaggedSafety/);
  assert.doesNotMatch(diag, /userPrompt|reply:|text:/);
});
