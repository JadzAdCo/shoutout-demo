"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const lookup = require("./botdee-entity-lookup");
const offerFirst = require("./botdee-offer-first");

const clubs = [
  {id: "decades-washington-dc", data: {locationName: "Decades Nightclub", city: "Washington"}},
  {id: "aurelia-demo", data: {locationName: "Aurelia (Demo Club)"}},
  {id: "hidden", data: {locationName: "Decades Secret", hidden: true}}
];
const isPublic = data => !data.hidden;

test("a typed name is found whatever words surround it", () => {
  for (const said of ["Decades", "Tell me about Decades", "Tell me about Decades nightclub", "who is Decades?"]) {
    assert.equal(lookup.extractNameNeedle(said), "decades", said);
  }
});

test("explicit asks, places and questions are not treated as a bare name", () => {
  for (const said of ["Show me Decades club", "clubs in Paris", "What time is it?", "show me the SMARTview card"]) {
    assert.equal(lookup.extractNameNeedle(said), "", said);
  }
});

test("one public club match becomes one offer; private clubs are never matched", () => {
  const matches = lookup.matchClubs(clubs, "decades", isPublic);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].name, "Decades Nightclub");
  const decision = lookup.decide(matches);
  assert.equal(decision.kind, "offer");
});

test("a venue and a person with the same name ask which one", () => {
  const decision = lookup.decide([
    {kind: "venue", id: "a", name: "Decades Nightclub", score: 3},
    {kind: "person", id: "u1", name: "Decade Jones", score: 1}
  ]);
  assert.equal(decision.kind, "choose");
  assert.match(lookup.chooseReply("decades", decision.matches), /Which one would you like to see\?/);
});

test("no match leaves the question to Gemini", () => {
  assert.equal(lookup.decide([]).kind, "none");
  assert.equal(lookup.matchClubs(clubs, "zzz", isPublic).length, 0);
});

test("the entity offer is recognised on the next turn and a yes shows the card at once", () => {
  const reply = offerFirst.entityOfferReply("Decades Nightclub");
  assert.equal(reply, "Want to see the SMARTview card for Decades Nightclub?");
  const pending = offerFirst.pendingOffer([{role: "model", text: reply}]);
  assert.deepEqual(pending, {place: "Decades Nightclub", entity: true});
  assert.equal(offerFirst.acceptedPrompt(pending.place, pending.entity), "Show me Decades Nightclub");
  assert.equal(offerFirst.classifyAnswer("Yes"), "yes");
  assert.equal(offerFirst.acceptedPrompt("Atlanta"), "Tell me about Atlanta");
});

test("Show me <club name> reaches the venue card path", () => {
  const tools = require("./bot-dee-tools");
  assert.equal(tools.classifyPlaceSearchIntent("Show me Decades Nightclub").intent, "venue");
});

test("a club whose public name comes from the venue catalog is found by that name and by its id", () => {
  const rows = [{id: "decades-washington-dc", label: "Decades Nightclub", data: {city: "Washington"}}];
  const found = lookup.matchClubs(rows, "decades", () => true);
  assert.equal(found.length, 1);
  assert.equal(found[0].name, "Decades Nightclub");
  const byId = lookup.matchClubs([{id: "decades-washington-dc", data: {}}], "decades", () => true);
  assert.equal(byId.length, 1);
});

test("the lookup diagnostic holds counts and flags only", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "bot-dee-functions.js"), "utf8");
  const block = src.slice(src.indexOf("entityDiag = {"), src.indexOf("// s3.3.098: ambiguous city-or-person"));
  assert.ok(!/userPrompt\s*[,}]/.test(block.split("entityDiag.needleWords")[1].split("\n").slice(0, 1).join("")), "no typed text is stored");
  assert.ok(/needleWords/.test(block) && /clubMatches/.test(block) && /decision/.test(block));
  assert.ok(!/entityDiag\.(needle|prompt|text)\s*=/.test(block), "no field holds the typed words");
});

test("the tools module exports what the name lookup calls (a missing export hid the lookup in production)", () => {
  const tools = require("./bot-dee-tools");
  assert.equal(typeof tools.scanPublicClubRows, "function");
  assert.equal(typeof tools.isClubPublic, "function");
});
