"use strict";

/* Regression (Bugbot on PR #225): the web fallback must not skip FloqR tools that Gemini called in the
   same round, and must not replace a turn where FloqR search already found results. */
const test = require("node:test");
const assert = require("node:assert/strict");

const genaiPath = require.resolve("@google/genai");
let script = [];
let requests = [];
class FakeAI {
  constructor() {
    this.models = {generateContent: async req => {
      requests.push(req);
      const next = script.shift();
      return {candidates: [{finishReason: "STOP", content: {role: "model", parts: next}}], functionCalls: next.filter(p => p.functionCall).map(p => p.functionCall)};
    }};
  }
}
const real = require("@google/genai");
require.cache[genaiPath].exports = {...real, GoogleGenAI: FakeAI};

const bot = require("./bot-dee-core");
const fns = require("./bot-dee-functions");
const realRunTool = bot.runTool;

function hits() {
  return {ok: true, results: [{sourceId: "club:decades", label: "Decades", blurb: "DC", href: "./club.html?id=decades", kind: "venue"}]};
}

async function run() {
  return fns.__botDeeHelpers.runGeminiSession({
    apiKey: "k", role: "patron", history: [], userPrompt: "clubs in DC tonight", session: {uiLanguage: "en"},
    uiLanguage: "en", allowedFeatures: null, webSearch: true
  });
}

test("searchTheWeb with FloqR tools in the same round: FloqR tools run, no web fallback", async () => {
  const ran = [];
  bot.runTool = async name => { ran.push(name); return hits(); };
  script = [
    [{functionCall: {name: "contextualSearch", args: {query: "clubs dc"}}}, {functionCall: {name: "searchTheWeb", args: {query: "clubs dc"}}}],
    [{text: "Decades is open tonight."}]
  ];
  requests = [];
  try {
    const out = await run();
    assert.equal(out.webRequest, undefined);
    assert.deepEqual(ran, ["contextualSearch"]);
    const lastParts = requests[1].contents[requests[1].contents.length - 1].parts;
    assert.ok(lastParts.some(p => p.functionResponse && p.functionResponse.name === "searchTheWeb"));
  } finally {
    bot.runTool = realRunTool;
  }
});

test("searchTheWeb after FloqR search found results: answered from FloqR, no web fallback", async () => {
  bot.runTool = async () => hits();
  script = [
    [{functionCall: {name: "contextualSearch", args: {query: "clubs dc"}}}],
    [{functionCall: {name: "searchTheWeb", args: {query: "clubs dc"}}}],
    [{text: "Here are FloqR clubs."}]
  ];
  try {
    const out = await run();
    assert.equal(out.webRequest, undefined);
  } finally {
    bot.runTool = realRunTool;
  }
});

test("searchTheWeb alone with nothing from FloqR: web fallback requested", async () => {
  bot.runTool = async () => ({ok: true, results: []});
  script = [[{functionCall: {name: "searchTheWeb", args: {query: "how tall is the eiffel tower"}}}]];
  try {
    const out = await run();
    assert.equal(out.webRequest.query, "how tall is the eiffel tower");
    assert.equal(out.webRequest.floqrActed, false);
  } finally {
    bot.runTool = realRunTool;
  }
});
