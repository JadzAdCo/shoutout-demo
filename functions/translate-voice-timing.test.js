/* Translate face to face: the voice comes with the translation, and the speaking label follows the sound (s3.5.093). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("the face-to-face turn can return the voice, and a voice failure still returns the text", () => {
  const src = read("functions/translate-functions.js");
  assert.match(src, /async function synthesizeSpeech\(text, lang\)/);
  assert.match(src, /request\.data\?\.withSpeech === true[\s\S]*synthesizeSpeech[\s\S]*catch \(_\) \{ \/\* text only \*\/ \}/);
  assert.match(src, /exports\.translateSpeech[\s\S]*return synthesizeSpeech\(text, lang\)/);
  assert.match(src, /recordGeminiUsage\("translateSpeech", response\)/); // voice cost is still metered
});

test("the page uses the returned voice, and only says BOT DEE is speaking when the sound starts", () => {
  const src = read("translate-app.js");
  assert.match(src, /withSpeech: true/);
  const play = src.slice(src.indexOf("async function duoPlay"), src.indexOf("function duoEnd"));
  assert.match(play, /out\.speech\?\.audio \? out\.speech : await call\("translateSpeech"/);
  assert.ok(play.indexOf("await call(\"translateSpeech\"") < play.indexOf("begin();\n      await A().playPcm16"), "label comes after the voice is ready");
  assert.doesNotMatch(play.split("const begin")[0], /translate\.duo\.playing/);
});
