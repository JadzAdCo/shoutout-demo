/* s3.5.029: a voice that never says "finished" must not leave the page deaf to the mic. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("speak() settles on its own when the voice never fires onend", async t => {
  t.mock.timers.enable({apis: ["setTimeout"]});
  let cancelled = 0;
  globalThis.SpeechSynthesisUtterance = function (text) { this.text = text; };
  globalThis.speechSynthesis = {speak() { /* never calls onend */ }, cancel() { cancelled += 1; }, getVoices() { return []; }};
  delete require.cache[require.resolve("../translate-audio.js")];
  require("../translate-audio.js");
  const audio = globalThis.FLOQRTranslateAudio;
  const limit = audio.speakLimitMs("Hola, ¿cómo estás?");
  assert.ok(limit >= 3000 && limit <= 30000);
  let result = "pending";
  audio.speak("Hola, ¿cómo estás?", "es").then(v => { result = v; });
  t.mock.timers.tick(limit - 1);
  await Promise.resolve();
  assert.equal(result, "pending");
  t.mock.timers.tick(2);
  await Promise.resolve();
  assert.equal(result, false, "gave up after the limit");
  assert.equal(cancelled, 1, "the stuck voice was cancelled");
  delete globalThis.speechSynthesis;
  delete globalThis.SpeechSynthesisUtterance;
  delete globalThis.FLOQRTranslateAudio;
});

test("the page never leaves 'speaking' set, and turning the mic on starts clean", () => {
  const js = read("translate-app.js");
  const drain = js.slice(js.indexOf("async function drainSpeech"), js.indexOf("async function startRoomMic"));
  assert.match(drain, /try \{[\s\S]*await A\(\)\.speak[\s\S]*\} finally \{\s*room\.speaking = false;/);
  const start = js.slice(js.indexOf("async function startRoomMic"), js.indexOf("function stopRoomMic"));
  assert.match(start, /room\.queue\.length = 0;/);
  assert.match(start, /A\(\)\.stopSpeaking\(\); room\.speaking = false;/);
});
