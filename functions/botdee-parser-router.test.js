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

test("parser yields reservation utterances to Room SMARTreservation", async () => {
  const milan = "Let's talk about reservations for Milan";
  const placePlan = {
    execute: true,
    parsed: parser.validateParsed({
      intent: "place_info",
      placeMention: "Milan",
      placeCanonicalEnglish: "Milan",
      language: "en",
      confidence: 0.91
    }),
    resolved: {dispatch: "place_info", people: {intent: "none"}, placeQuery: "milan", source: "parser"}
  };
  const placeResult = await router.executeParserPlan(placePlan, {
    userPrompt: milan,
    uiLanguage: "en",
    placeTools: {attachVenueSearch: async () => { throw new Error("place attach must not run"); }}
  });
  assert.equal(placeResult.kind, "reservation");

  const vipPlan = {
    execute: true,
    parsed: parser.validateParsed({
      intent: "vip_reservation",
      placeMention: "Aurelia",
      language: "en",
      confidence: 0.93
    }),
    resolved: {dispatch: "vip", people: {intent: "none"}, placeQuery: "", source: "parser"}
  };
  const vipResult = await router.executeParserPlan(vipPlan, {
    userPrompt: "I want to make a reservation in Aurelia on Dec 27th"
  });
  assert.equal(vipResult.kind, "reservation");
});

test("parser still forces VIP when the line is not a reservation room", async () => {
  const plan = {
    execute: true,
    parsed: parser.validateParsed({intent: "vip_reservation", language: "en", confidence: 0.9}),
    resolved: {dispatch: "vip", people: {intent: "none"}, placeQuery: "", source: "parser"}
  };
  const result = await router.executeParserPlan(plan, {userPrompt: "hold it"});
  assert.equal(result.kind, "force");
  assert.equal(result.flags.parserForceVip, true);
});

test("parser vip on a non-English reservation opens the mini room", async () => {
  const prompts = [
    "Ich möchte in Berlin reservieren",
    "quiero reservar en Miami",
    "احجز في ميامي"
  ];
  for (const userPrompt of prompts) {
    const plan = {
      execute: true,
      parsed: parser.validateParsed({intent: "vip_reservation", language: "en", confidence: 0.9}),
      resolved: {dispatch: "vip", people: {intent: "none"}, placeQuery: "", source: "parser"}
    };
    const result = await router.executeParserPlan(plan, {userPrompt});
    assert.equal(result.kind, "reservation", userPrompt);
  }
});

test("parser vip does not force headless when reserve intent is not a room open", async () => {
  const plan = {
    execute: true,
    parsed: parser.validateParsed({intent: "vip_reservation", language: "en", confidence: 0.9}),
    resolved: {dispatch: "vip", people: {intent: "none"}, placeQuery: "", source: "parser"}
  };
  const result = await router.executeParserPlan(plan, {userPrompt: "tell me about reservations"});
  assert.equal(result.kind, "fallback");
});