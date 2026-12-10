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
