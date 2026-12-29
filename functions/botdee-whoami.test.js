"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const whoami = require("./botdee-whoami-core");
const voice = require("./botdee-voice-core");

function seq(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("whoami: built-in bio is the owner's text, spell-checked", () => {
  const {bio, facts} = whoami.normalizeWhoami(null);
  assert.match(bio, /^I am a chatbot designed after my handsome and smart founder, Don Banyong\./);
  for (const word of ["Senegal", "exquisite", "alumnus", "cuisine", "Club Tech", "@DonPapi", "@the_don_4ld", "The Splendeur"]) {
    assert.ok(bio.includes(word), word);
  }
  for (const typo of ["Sengal", "Grrek", "cousine", "exquisit ", "sprting", "existance", "has ran"]) {
    assert.ok(!bio.includes(typo), typo);
  }
  assert.ok(facts.length >= 10);
});

test("whoami: Firestore row overrides; bad rows fall back", () => {
  const row = whoami.normalizeWhoami({bio: "  New bio.  ", facts: ["One.", "", "Two.", 3]});
  assert.equal(row.bio, "New bio.");
  assert.deepEqual(row.facts, ["One.", "Two.", "3"]);
  assert.equal(whoami.normalizeWhoami({value: "From value."}).bio, "From value.");
  assert.equal(whoami.normalizeWhoami({bio: "", facts: []}).bio, whoami.DEFAULT_BIO);
  assert.equal(whoami.COLLECTION, "botDeeKnowledge");
  assert.equal(whoami.DOC_ID, "BOT-DEE_whoamI");
});

test("whoami: 3 to 5 random, distinct highlights", () => {
  const facts = whoami.DEFAULT_FACTS;
  assert.equal(whoami.pickHighlights(facts, () => 0).length, 3);
  assert.equal(whoami.pickHighlights(facts, () => 0.999).length, 5);
  for (let i = 0; i < 50; i += 1) {
    const picks = whoami.pickHighlights(facts);
    assert.ok(picks.length >= 3 && picks.length <= 5);
    assert.equal(new Set(picks).size, picks.length);
  }
  assert.notDeepEqual(whoami.pickHighlights(facts, seq([0.1, 0.9, 0.5])), whoami.pickHighlights(facts, seq([0.9, 0.2, 0.7])));
});

test("whoami: instruction asks before telling the rest, keeps AI disclosure", () => {
  const text = whoami.whoamiInstruction(null, () => 0);
  assert.match(text, /3 to 5 short points/);
  assert.match(text, /ask if they would like to know more/);
  assert.match(text, /in your own words/);
  assert.match(text, /You are still an AI/);
  assert.match(text, /Founder bio: I am a chatbot/);
});

test("whoami: executeBotSession adds the block; collection is Functions-only", () => {
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(fn, /whoami\.whoamiInstruction\(await loadWhoami\(\)\)/);
  assert.match(fn, /whoamiLine,/);
  const rules = fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8");
  assert.match(rules, /match \/botDeeKnowledge\/\{docId\} \{\s*allow read, write: if false;/);
});

test("voice: BOT DEE speaks with a male prebuilt voice (Charon) in token config and wire setup", () => {
  assert.equal(voice.DEFAULT_VOICE_NAME, "Charon");
  assert.equal(voice.liveVoiceName("puck"), "Puck");
  assert.equal(voice.liveVoiceName("not-a-voice"), "Charon");
  const config = voice.buildLiveConfig({lang: "en", mode: "private"});
  assert.deepEqual(config.speechConfig, {voiceConfig: {prebuiltVoiceConfig: {voiceName: "Charon"}}});
  const wire = voice.toWireSetup(voice.LIVE_MODEL, config, "");
  assert.deepEqual(wire.setup.generationConfig.speechConfig, config.speechConfig);
  assert.equal(voice.buildLiveConfig({voiceName: "Orus"}).speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, "Orus");
});

test("whoami routing (Bugbot #224): yes after an offer, founder names and who-are-you beat ack / people / identity", () => {
  const route = (q, last) => whoami.founderRoute(q, last ? [{role: "user", text: "hi"}, {role: "model", text: last}] : []);
  assert.deepEqual(route("Who are you?"), {kind: "who"});
  assert.deepEqual(route("who is BOT DEE"), {kind: "who"});
  for (const q of ["Who is your founder?", "who made you", "Tell me about FLOQR's founder", "who founded floqr", "who is the founder"]) {
    assert.deepEqual(route(q), {kind: "highlights"}, q);
  }
  // Owner rule: not every Don is the founder; these stay People searches.
  for (const q of ["who is Don", "who is Don Papi", "tell me about @DonPapi", "Who is Don Banyong?", "who is Don Smith"]) {
    assert.equal(route(q), null, q);
  }
  // s3.6.046 (issue 5): a passing "founder" in a patron's own sentence is not a question about our founder.
  for (const q of ["I am the founder of a startup", "the founder of my company wants a table at Onyx", "my friend is a founder of a club", "tell me about the founder of Tesla", "can the founder of my group get a VIP table"]) {
    assert.equal(route(q), null, q);
  }
  assert.deepEqual(route("tell me about the founder"), {kind: "highlights"});
  assert.deepEqual(route("who is the founder?"), {kind: "highlights"});
  assert.equal(route("thanks"), null);
  assert.equal(route("yes"), null, "plain yes with no founder offer stays an ack");
  assert.deepEqual(route("yes", whoami.whoReply()), {kind: "highlights"});
  assert.deepEqual(route("Sure!", whoami.highlightsReply(null, () => 0)), {kind: "more"});
  assert.match(whoami.highlightsReply(null, () => 0), /Would you like to know more about Don\?$/);
  assert.doesNotMatch(whoami.moreFallbackReply(null), /^I am a chatbot/);
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  const founderAt = fn.indexOf("whoami.founderRoute(userPrompt, history)");
  const chainAt = fn.indexOf("// Greetings / identity stay chat-like even when Gemini is down");
  assert.ok(founderAt > 0 && founderAt < chainAt, "founder route runs before the ack / identity / people chain");
  assert.match(fn, /hints\.whoamiMore \? whoami\.moreInstruction\(\) : ""/);
});

test("whoami: Master Admin edit validation", () => {
  const ok = whoami.validateEdit({bio: "x".repeat(50), facts: "One fact.\nTwo fact.\n\nThree fact."});
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.facts, ["One fact.", "Two fact.", "Three fact."]);
  assert.equal(whoami.validateEdit({bio: "short", facts: ["a", "b", "c"]}).error, "bio_too_short");
  assert.equal(whoami.validateEdit({bio: "x".repeat(50), facts: ["a", "b"]}).error, "facts_too_few");
  assert.equal(whoami.validateEdit({bio: "x".repeat(50), facts: ["a", "b", "y".repeat(500)]}).error, "fact_too_long");
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  const setFn = fn.slice(fn.indexOf("exports.setBotDeeFounderBio"), fn.indexOf("exports.setBotDeeFounderBio") + 2500);
  assert.match(setFn, /isServerAdminAuth/);
  assert.match(setFn, /assertSos2faSession/);
  assert.match(setFn, /REASON_MIN/);
  assert.match(fn, /exports\.getBotDeeFounderBio/);
  const index = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  assert.match(index, /getBotDeeFounderBio:/);
  assert.match(index, /setBotDeeFounderBio:/);
  const html = fs.readFileSync(path.join(__dirname, "..", "master-admin.html"), "utf8");
  assert.match(html, /data-botdee-page="personalization"/);
  assert.match(html, /id="botDeeFounderBio"/);
  assert.match(html, /id="botDeeFounderFacts"/);
  const ui = fs.readFileSync(path.join(__dirname, "..", "master-feature-services.js"), "utf8");
  assert.match(ui, /call\("getBotDeeFounderBio"/);
  assert.match(ui, /call\("setBotDeeFounderBio"/);
  const ci = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "functions-ci.yml"), "utf8");
  assert.match(ci, /setBotDeeFounderBio/);
});
