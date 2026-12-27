"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const headless = require("./headless-shoutout-core");
const seasonal = require("./botdee-seasonal-core");
const fs = require("node:fs");
const path = require("node:path");

const draft = {active: true, clubQuery: "decades", message: "Happy birthday Sam"};
const NOW = 1798300000000;

test("a ShoutOut draft is live for 30 minutes, then ignored", () => {
  assert.ok(headless.freshDraft(draft, NOW - 60 * 1000, NOW));
  assert.ok(headless.freshDraft(draft, NOW - headless.DRAFT_LIVE_MS, NOW));
  assert.equal(headless.freshDraft(draft, NOW - headless.DRAFT_LIVE_MS - 1, NOW), null);
});

test("a draft with no timestamp (saved before this change) counts as stale", () => {
  assert.equal(headless.freshDraft(draft, undefined, NOW), null);
  assert.equal(headless.freshDraft(draft, 0, NOW), null);
  assert.equal(headless.freshDraft(null, NOW, NOW), null);
});

test("Happy Merry Christmas and Happy holidays are seasonal greetings", () => {
  assert.ok(seasonal.seasonalGreeting("Happy Merry Christmas."));
  assert.ok(seasonal.seasonalGreeting("Happy holidays."));
  assert.equal(seasonal.seasonalGreeting("Happy birthday Sam, throw a shoutout at Decades"), null);
});

test("saving a draft stamps the time, and the seasonal check guards the draft route", () => {
  const thread = fs.readFileSync(path.join(__dirname, "bot-dee-thread.js"), "utf8");
  assert.match(thread, /headlessShoutOutDraftAtMs: now/);
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(fn, /freshDraft\(stored\.headlessShoutOutDraft, stored\.headlessShoutOutDraftAtMs/);
  assert.match(fn, /botdee-seasonal-core"\)\.seasonalGreeting\(userPrompt\)/);
  assert.match(fn, /retry without tools/);
});

test("small talk with an opener or a slip in grammar is still small talk", () => {
  const bot = require("./bot-dee-core");
  for (const q of ["Oh God, how are your day?", "Oh my god how is your day going", "well how are you", "how s your day been", "How are you today?"]) {
    assert.equal(bot.isMoodPrompt(q), true, q);
  }
  assert.equal(bot.isMoodPrompt("Oh God, find me clubs in Miami"), false);
  assert.equal(bot.isMoodPrompt("so what is the cover at Decades"), false);
});

test("a plain No to the founder offers is answered locally", () => {
  const who = require("./botdee-whoami-core");
  const offer = [{role: "user", text: "Tell me about yourself"}, {role: "model", text: `I'm BOT DEE. ${who.WHO_OFFER}`}];
  const more = [{role: "model", text: `Here is a bit... ${who.MORE_OFFER}`}];
  for (const q of ["No", "nope", "No thanks", "not now", "No, thank you"]) {
    assert.ok(who.declinedFounderOffer(q, offer), q);
    assert.ok(who.declinedFounderOffer(q, more), q);
  }
  assert.equal(who.declinedFounderOffer("No", [{role: "model", text: "Anything else?"}]), null, "only after an offer");
  assert.equal(who.declinedFounderOffer("No, find clubs in Miami", offer), null);
  assert.equal(who.declinedFounderOffer("yes", offer), null);
});

test("a bare Clubs after a city turn keeps the city; no venues there says so plainly", () => {
  const tools = require("./bot-dee-tools");
  for (const q of ["Clubs", "clubs there", "show me the bars", "Nightlife"]) assert.equal(tools.isBareVenueFollowUp(q), true, q);
  for (const q of ["find clubs in Miami", "Tell me about yourself", "clubs in Paris tonight"]) assert.equal(tools.isBareVenueFollowUp(q), false, q);
  const history = [
    {role: "user", text: "I want to see all Washington DC clubs"},
    {role: "model", text: "Washington, DC · Place SMARTview."}
  ];
  const kept = tools.classifyPlaceSearchFromConversation("Clubs", history, {allowHistoryPlace: true});
  assert.deepEqual(kept.placeTokens, ["washington", "dc"]);
  const src = fs.readFileSync(path.join(__dirname, "bot-dee-tools.js"), "utf8");
  assert.match(src, /FLOQR has no onboarded venues there yet/);
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(fn, /placeTools\.isBareVenueFollowUp\(userPrompt\)/);
});

test("a No to the founder offer goes to the model without tools; the fixed line is only the fallback", () => {
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(fn, /declinedOffer: !!whoami\.declinedFounderOffer\(userPrompt, history\)/);
  assert.match(fn, /hints\.declinedOffer \? undefined/);
  assert.match(fn, /hints\.declinedOffer \? whoami\.declineInstruction\(\)/);
  assert.doesNotMatch(fn, /\|\| !!require\("\.\/botdee-whoami-core"\)\.declinedFounderOffer/);
  assert.match(fn, /model: "founder-offer-declined"/);
  assert.match(require("./botdee-whoami-core").declineInstruction(), /do not repeat the offer/);
});

test("with no tools there is no tool config either (Gemini rejects a tool config alone)", () => {
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(fn, /toolConfig: tools \? \{/);
});
