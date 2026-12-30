"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const intent = require("./botdee-session-intent");
const tools = require("./bot-dee-tools");

test("the ask sentence names the city of the card shown, not the first city of the chat", () => {
  const workflow = intent.mergeWorkflow(
    intent.classifySessionWorkflow("Tell me about Milan"),
    intent.classifySessionWorkflow("Washington DC")
  );
  const ask = intent.askIntentMeta(workflow, {name: "Don", lang: "en", place: "Washington, DC"});
  assert.match(ask.reply, /Washington, DC is a beautiful city/);
  assert.doesNotMatch(ask.reply, /Milan/);
  assert.equal(ask.replyVars.place, "Washington, DC");
});

test("without a shown city the ask sentence still falls back to the workflow place", () => {
  const workflow = intent.mergeWorkflow(intent.emptyWorkflow ? intent.emptyWorkflow() : null, intent.classifySessionWorkflow("Tell me about Milan"));
  const ask = intent.askIntentMeta(workflow, {name: "Don", lang: "en"});
  assert.match(ask.reply, /Milan/);
});

test("a new city card does not inherit an earlier city's background, tags or topics", () => {
  const workflow = {
    intents: ["fashion"], places: ["milan", "washington-dc"], topics: ["fashion-week"], venueKinds: [],
    productClear: false, talkOnly: false, placeWithoutProduct: true, verbiage: "",
    backgroundHint: "bg-milan-fashion-week", stencilHint: ""
  };
  const scoped = tools.scopeWorkflowToCity(workflow, "washington-dc");
  assert.deepEqual(scoped.places, ["washington-dc"]);
  assert.equal(scoped.backgroundHint, "");
  assert.deepEqual(scoped.topics, []);
});

test("a workflow that only holds the card's own city is left as it is", () => {
  const workflow = {places: ["paris"], topics: ["fashion-week"], backgroundHint: "bg-paris-fashion-week"};
  assert.equal(tools.scopeWorkflowToCity(workflow, "paris"), workflow);
});
