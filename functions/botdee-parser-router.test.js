"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const parser = require("./botdee-intent-parser");
const router = require("./botdee-parser-router");

const TRANSLATION_PROMPT = "How do you say in French what do you think of paris?";

test("parser-first: language_help reaches Gemini path when parser on", async () => {
  let geminiCalled = false;
  const plan = {
    execute: true,
    parsed: parser.validateParsed({
      intent: "language_help",
      placeMention: "paris",
      placeCanonicalEnglish: "Paris",
      language: "en",
      confidence: 0.94
    }),
    resolved: parser.resolveParsedIntent(parser.validateParsed({
      intent: "language_help",
      placeMention: "paris",
      placeCanonicalEnglish: "Paris",
      language: "en",
      confidence: 0.94
    }))
  };
  const result = await router.executeParserPlan(plan, {
    apiKey: "test-key",
    role: "patron",
    history: [],
    userPrompt: TRANSLATION_PROMPT,
    session: {uiLanguage: "en", allowedFeatures: ["botDee"]},
    uiLanguage: "en",
    allowedFeatures: ["botDee"],
    personalization: null,
    modelContext: null,
    sessionWorkflow: {},
    request: {data: {}},
    uid: "u1",
    placeTools: {
      geminiRoutingHints: () => ({blockProfileLookup: false, placeGuardInstruction: ""}),
      buildMiniPlaceLinkForQuery: async () => null
    },
    runGeminiSession: async () => {
      geminiCalled = true;
      return {reply: "En français on dirait…", provider: "gemini", model: "gemini", toolRounds: 0, smartViews: []};
    }
  });
  assert.equal(result.kind, "outcome");
  assert.equal(geminiCalled, true);
  assert.equal(result.outcome.geminiOnView, true);
  assert.equal(result.outcome.model, "languageHelp");
  assert.match(result.outcome.reply, /fran/);
});