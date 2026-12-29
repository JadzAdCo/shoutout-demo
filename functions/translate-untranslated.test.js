"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const tr = require("./translate-core");

const app = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");
const fns = fs.readFileSync(path.join(__dirname, "translate-functions.js"), "utf8");

test("missingTranslations lists the languages the model left out, never the speaker's own", () => {
  const result = {sourceLanguage: "en", translations: {fr: "Salut"}};
  assert.deepStrictEqual(tr.missingTranslations(result, ["en", "fr", "es"]), ["es"]);
  assert.deepStrictEqual(tr.missingTranslations({sourceLanguage: "en", translations: {}}, ["en", "fr"]), ["fr"]);
  assert.deepStrictEqual(tr.missingTranslations({sourceLanguage: "en", translations: {fr: "x"}}, ["en", "fr"]), []);
});

test("a message with no translation for my language says so, and is not read aloud as if translated", () => {
  assert.match(app, /function untranslatedFor\(turn, mine\)/);
  assert.match(app, /class="tr-failed" role="status"/);
  assert.match(app, /translate\.untranslated/);
  assert.match(app, /return; \/\/ never read the original words aloud/);
});

test("the room turn asks once more for missing languages and records only their codes", () => {
  assert.match(fns, /tr\.missingTranslations\(result, targets\)/);
  assert.match(fns, /\.\.\.\(missing\.length \? \{untranslated: missing\} : \{\}\)/);
  assert.match(fns, /console\.warn\("translateRoomTurn missing translation", \{firstMissing/);
  // The log line carries counts and codes, never the words.
  const at = fns.indexOf('console.warn("translateRoomTurn missing translation"');
  assert.doesNotMatch(fns.slice(at, at + 220), /transcript/);
});

test("the diagnostics log keeps event names and codes only, stays in the tab and is copied on request", () => {
  assert.match(app, /sessionStorage\.setItem\(DIAG_KEY/);
  assert.doesNotMatch(app, /diag\([^)]*(transcript|text:|audio)/);
  assert.match(app, /diag\("join\.fail"/);
  assert.match(app, /diag\("call\.fail"/);
  assert.match(app, /diag\("turn\.untranslated"/);
  assert.match(app, /\[\?&\]diag=1/);
  assert.match(app, /FLOQRTranslateDiag/);
});
