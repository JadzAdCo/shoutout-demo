/* s3.4.032 (owner requests Dec 11 2026): goodbyes close the call after 4 s of silence; names are said the owner's
   way and each patron's own name their way; FloqAI is never said; BOT DEE's character and tone. No network. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const goodbye = require("./botdee-goodbye-core");
const pron = require("./botdee-pronunciation-core");
const prefs = require("./botdee-personalization");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

function loadClientPronunciation() {
  const sandbox = {window: {}};
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-pronunciation.js"), sandbox);
  return sandbox.window.FLOQRBotDeePronunciation;
}

test("goodbye: detected in all 11 languages, with slang, leads and tails", () => {
  const farewells = [
    "Bye bye", "bye!", "Ok, bye BOT DEE", "thanks, goodbye", "I’m out", "peace out bro", "imma dip", "gtg", "laters",
    "Good night everyone", "Tschüss!", "À plus tard", "Adiós", "Arrivederci", "Tchau", "Пока", "Αντίο",
    "Do widzenia", "Doei", "مع السلامة", "وداعًا"
  ];
  farewells.forEach(q => assert.equal(goodbye.goodbyeKind(q), "farewell", q));
  ["hang up", "End the call please", "Leg auf", "Raccroche", "cuelga", "Положи трубку", "ophangen"].forEach(q => {
    assert.equal(goodbye.goodbyeKind(q), "hangup", q);
  });
});

test("goodbye: greetings and real questions never close a call", () => {
  ["Ciao", "salut", "hi", "Is there a club open later tonight?", "bye the way what time is it", "book a table",
    "later today any parties?", "", "a".repeat(200)].forEach(q => assert.equal(goodbye.goodbyeKind(q), "", q));
});

test("goodbye: natural line, the patron's name, 'unless you change your mind' on calls only", () => {
  const call = goodbye.goodbyeReply({lang: "en", name: "Don", voice: true, pick: 0});
  assert.equal(call, "It was a pleasure, Don. Enjoy the rest of your night — bye now, unless you change your mind.");
  const chat = goodbye.goodbyeReply({lang: "en", name: "", voice: false});
  assert.doesNotMatch(chat, /change your mind/);
  goodbye.LANGS.forEach(lang => {
    assert.equal(goodbye.CALL_LINES[lang].length, 3, lang);
    assert.ok(goodbye.CHAT_LINES[lang], lang);
  });
  assert.equal(goodbye.replyLang("Пока", "en"), "ru");
  assert.equal(goodbye.replyLang("bye", "de"), "de");
  assert.equal(goodbye.CLOSE_AFTER_MS, 4000);
});

test("goodbye wiring: server returns the close action; both voice engines wait, then end; speech cancels", () => {
  const exec = read("functions/bot-dee-functions.js");
  assert.match(exec, /} else if \(goodbyeKind\) \{/);
  assert.match(exec, /voiceAction: voiceTurn \? \{type: "close", afterMs: goodbyeCore\.CLOSE_AFTER_MS\} : null/);
  assert.match(exec, /voiceAction: outcome\.voiceAction && outcome\.voiceAction\.type === "close" \? outcome\.voiceAction : null/);
  assert.match(read("bot-dee-chat.js"), /voiceAction: voiceTurn && data\.voiceAction && data\.voiceAction\.type === "close"/);
  const voice = read("botdee-voice.js");
  assert.match(voice, /if \(sc\.inputTranscription\?\.text\) \{\n        cancelGoodbyeClose\(\);/);
  assert.match(voice, /if \(sc\.turnComplete\) \{\n        armGoodbyeAfterSpeech\(\);/);
  assert.match(voice, /onCloseRequested: \(\) => endCallAfterGoodbye\(\)/);
  const clone = read("botdee-clone-voice.js");
  assert.match(clone, /cancelGoodbyeClose\(\); \/\/ they spoke again/);
  assert.match(clone, /\}, speakingMs\(spoken\) \+ afterMs\);/);
  assert.match(read("functions/botdee-voice-core.js"), /"denied", "goodbye"\]/);
  assert.match(read("functions/botdee-voice-core.js"), /asks you to hang up or end the call, call ask_botdee/);
});

test("pronunciation: owner's names, longest first, whole words, case-insensitive, screen text untouched", () => {
  const entries = pron.normalizeEntries(pron.DEFAULT_ENTRIES);
  const say = t => pron.applyPronunciation(t, entries, "en");
  assert.equal(say("Welcome to FloqR, I'm BOT DEE."), "Welcome to Flocker, I'm Bot-dee.");
  assert.equal(say("FLOQR and floqr"), "Flocker and Flocker");
  assert.equal(say("My founder is Don Banyong of FloqMedia."), "My founder is Don Ban-nyong of Flock Media.");
  assert.equal(say("Donald BANYONG"), "Donald Ban-nyong");
  assert.equal(say("FloqAI is now me"), "Bot-dee is now me");
  assert.equal(say("floqrish stays"), "floqrish stays", "whole words only");
  const limited = pron.normalizeEntries([{written: ["Lisbon"], spoken: "Lisboa", langs: ["pt"]}]);
  assert.equal(pron.applyPronunciation("Lisbon", limited, "en"), "Lisbon");
  assert.equal(pron.applyPronunciation("Lisbon", limited, "pt"), "Lisboa");
});

test("pronunciation: admin line format round-trips; bad lines are reported", () => {
  const parsed = pron.parseLines("FloqR, Floqr = Flocker\n# Mingl = Mingle\nLisbon = Lisboa [pt, es]\nno equals sign here");
  assert.deepEqual(parsed.errors, [4]);
  assert.equal(parsed.entries.length, 3);
  assert.equal(parsed.entries[1].enabled, false);
  assert.deepEqual([...parsed.entries[2].langs], ["pt", "es"]);
  assert.equal(pron.formatLines(parsed.entries), "FloqR, Floqr = Flocker\n# Mingl = Mingle\nLisbon = Lisboa [pt, es]");
  assert.equal(pron.entriesFromDoc(null).length, pron.DEFAULT_ENTRIES.length, "built-in list when nothing is saved");
});

test("pronunciation: browser copy says everything exactly like the server copy", () => {
  const client = loadClientPronunciation();
  assert.equal(JSON.stringify(client.DEFAULT_ENTRIES), JSON.stringify(pron.DEFAULT_ENTRIES));
  const entries = pron.normalizeEntries(pron.DEFAULT_ENTRIES);
  ["Hi, I'm BOT DEE from FloqR.", "Don Banyong built FloqMedia.", "BOTDEE / FLOQR / Floq AI", "Nothing to change."]
    .forEach(text => {
      assert.equal(client.applyPronunciation(text, entries, "en"), pron.applyPronunciation(text, entries, "en"), text);
    });
});

test("pronunciation wiring: spoken text only, loaded per call, patron's own name, Master Admin page", () => {
  const voice = read("botdee-voice.js");
  assert.match(voice, /text = global\.FLOQRBotDeePronunciation\.apply\(text\)/);
  assert.match(voice, /global\.FLOQRBotDeePronunciation\?\.load\?\.\(\)/);
  assert.match(read("botdee.html"), /<script src="\.\/botdee-pronunciation\.js\?v=[^"]+"><\/script>\n<script src="\.\/botdee-voice\.js\?v=/);
  assert.match(read("functions/index.js"), /getBotDeePronunciation: require/);
  assert.match(read("functions/index.js"), /setBotDeePronunciationAdmin: require/);
  const ci = read(".github/workflows/functions-ci.yml");
  ["getBotDeePronunciation", "getBotDeePronunciationAdmin", "setBotDeePronunciationAdmin"].forEach(fn => {
    assert.match(ci, new RegExp(`\\b${fn} \\\\`), fn);
  });
  const admin = read("master-admin.html");
  assert.match(admin, /data-botdee-page="pronunciation"/);
  assert.match(admin, /<textarea id="botDeePronunciationText"/);
  assert.match(read("master-feature-services.js"), /call\("setBotDeePronunciationAdmin", \{text, reason\}\)/);
  ["botdee.html", "patron-portal.html"].forEach(file => {
    assert.match(read(file), /<input id="botDeePrefSayName" type="text" maxlength="60"/, file);
  });
  assert.equal(prefs.normalizePersonalization({namePronunciation: "Don Ban-nyong! :)"}).namePronunciation, "Don Ban-nyong");
  assert.equal(prefs.writePayload({namePronunciation: "Ban-nyong"}).namePronunciation, "Ban-nyong");
});

test("FloqAI: never said; character and tone are BOT DEE's own (no film quotes, no celebrity, no 'god')", () => {
  const core = read("functions/bot-dee-core.js");
  // s3.5.025: the character, tone and identity lines live in botdee-persona-core.js (shared with the Translate chat).
  const persona = read("functions/botdee-persona-core.js");
  assert.match(core, /return renameFloqAi\(clipModelText\(stripBackendLinks/);
  assert.match(core, /require\("\.\/botdee-persona-core"\)/);
  assert.match(persona, /Your character: suave, eloquent and business-savvy/);
  assert.match(persona, /VIP concierge/);
  assert.match(persona, /Your tone: relaxed and unhurried/);
  assert.match(persona, /Charming, never flirtatious\./);
  assert.doesNotMatch(core + persona, /James Bond|Idris|like god/i);
  assert.match(persona, /FloqR = \\"Flock-ahr\\" \(it comes from the word flocker\)/);
  assert.match(read("botdee-voice.js"), /const MAX_SPOKEN_WORDS = 55;/);
  assert.match(read("functions/botdee-voice-core.js"), /Your manner: smooth, eloquent and relaxed/);
  assert.doesNotMatch(read("features-smartview/catalog.json"), /FloqAi/);
  assert.doesNotMatch(read("functions/botdee-version-changelog.json"), /floqAi rows/);
});

test("new strings exist in all 11 languages", () => {
  const i18n = read("floqr-i18n.js");
  ["botdee.voice.callEnded", "botdee.sayNameAsk", "botdee.sayNameHint", "master.botDeeSubPronunciation",
    "master.botDeePronunciationTitle", "master.botDeePronunciationNote", "master.botDeePronunciationLabel"].forEach(key => {
    assert.equal(i18n.split(`"${key}":`).length - 1, 11, key);
  });
});

test("#250 fix: greetings and answers to BOT DEE's questions never hang up", () => {
  // "سلام" is also hello; "later" answers "hold it now or later?"; the rest also answer questions.
  ["سلام", "later", "Later.", "I'm done", "that's all", "fui", "pa", "ik ga", "dip"].forEach(q => {
    assert.equal(goodbye.goodbyeKind(q), "", q);
  });
  // Arabic entries with combining marks still match (entries are normalized like the utterance).
  assert.equal(goodbye.goodbyeKind("وداعًا"), "farewell");
  assert.equal(goodbye.goodbyeKind("أنهِ المكالمة"), "hangup");
});

test("#250 fix: a patron's name is case-sensitive and wins over the built-in list", () => {
  const mine = {written: ["Will"], spoken: "Vill", langs: [], caseSensitive: true};
  assert.equal(pron.applyPronunciation("Will, I will check.", [mine], "en"), "Vill, I will check.");
  const own = {written: ["Banyong"], spoken: "Bahn-yong", langs: [], caseSensitive: true};
  assert.equal(pron.applyPronunciation("Hi Banyong", [own, ...pron.DEFAULT_ENTRIES], "en"), "Hi Bahn-yong");
  const first = [{written: ["Floq"], spoken: "A", langs: []}, {written: ["floq"], spoken: "B", langs: []}];
  assert.equal(pron.applyPronunciation("Floq", first, "en"), "A", "the first entry for a written form wins");
  const client = loadClientPronunciation();
  assert.equal(client.applyPronunciation("Will, I will check.", [mine], "en"), "Vill, I will check.");
  assert.match(read("botdee-pronunciation.js"), /caseSensitive: true/);
  // Gemini Live uses the saved list.
  assert.match(read("functions/botdee-voice-functions.js"), /pronunciation: await savedPronunciation\(\)/);
  const voice = require("./botdee-voice-core");
  assert.match(voice.voiceSystemInstruction({lang: "en", pronunciation: [{written: ["Zed"], spoken: "Zedd", langs: [], enabled: true}]}), /Zed → "Zedd"/);
});

test("#252 review: one pronunciation pass, longest first, never respelled twice", () => {
  const don = {written: ["Don"], spoken: "Dohn", langs: [], caseSensitive: true};
  assert.equal(pron.applyPronunciation("Don Banyong founded FloqR", [don, ...pron.DEFAULT_ENTRIES], "en"), "Don Ban-nyong founded Flocker");
  const flo = {written: ["Flo"], spoken: "FloqR", langs: [], caseSensitive: true};
  assert.equal(pron.applyPronunciation("Hi Flo", [flo, ...pron.DEFAULT_ENTRIES], "en"), "Hi FloqR");
  const client = loadClientPronunciation();
  assert.equal(client.applyPronunciation("Hi Flo", [flo, ...pron.DEFAULT_ENTRIES], "en"), "Hi FloqR");
  // "later" answers questions, so no farewell path treats it as goodbye (client and server).
  const core = require("./bot-dee-core");
  assert.equal(core.isAckPrompt("later"), false);
  assert.doesNotMatch(read("bot-dee-chat.js"), /see you\|later\|peace/);
  assert.match(read("bot-dee-chat.js"), /const voiceGoodbye = voiceTurn && \(isFarewellPrompt\(text\) \|\| \/\^\(\?:good \?night/);
  // An admin list with every entry off means no pronunciation line, not the defaults.
  const voice = require("./botdee-voice-core");
  assert.doesNotMatch(voice.voiceSystemInstruction({lang: "en", pronunciation: []}), /Say these names exactly/);
});
