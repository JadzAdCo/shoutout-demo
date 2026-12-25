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

test("tapping a live face-to-face mic sends what was said; playback cannot hang or stay silent unnoticed", () => {
  const app = read("translate-app.js");
  const toggle = app.slice(app.indexOf("async function duoToggleMic"), app.indexOf("async function duoToggleMic") + 1200);
  assert.match(toggle, /duo\.mic\?\.state\?\.inSpeech[\s\S]*duo\.mic\.flush\(\)/);
  assert.match(toggle, /duoStopMic\(\); duoState\(""\)/); // no speech yet: just turn off
  const audio = read("translate-audio.js");
  const play = audio.slice(audio.indexOf("async function playPcm16"), audio.indexOf("async function playPcm16") + 900);
  assert.match(play, /setAudioSession\("playback"\)/);
  assert.match(play, /throw new Error\("audio_suspended"\)/);
  assert.match(audio, /setTimeout\(done, Math\.ceil\(buffer\.duration \* 1000\) \+ 2500\)/);
});
