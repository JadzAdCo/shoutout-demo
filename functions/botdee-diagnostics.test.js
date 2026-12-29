"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const face = fs.readFileSync(path.join(__dirname, "..", "botdee-face.js"), "utf8");
const voice = fs.readFileSync(path.join(__dirname, "..", "botdee-voice.js"), "utf8");

test("the diagnostics log keeps names, codes and timings only, and stays in the tab", () => {
  assert.match(face, /sessionStorage\.setItem\(DIAG_KEY/);
  assert.match(face, /FLOQRBotDeeDiag = \{add: diag, read: diagRead, text: diagText\}/);
  assert.match(face, /\[\?&\]diag=1/);
  // Nothing said or typed is ever passed to the log.
  assert.doesNotMatch(face + voice, /diag\("[^"]+", \{[^}]*(utterance(?!\.length)|transcript|caption|text:|heard)/);
});

test("avatar lifecycle is logged: wake, live, fail, sleep with its reason, voice start and stop", () => {
  for (const name of ["face.wake.start", "face.wake.live", "face.wake.fail", "face.sleep", "voice.start", "voice.stop"]) {
    assert.ok(face.includes(`diag("${name}"`), name);
  }
  assert.match(face, /reason: reason \|\| "none"/);
});

test("voice delay is logged: session, ready, ask time, first audio and turn complete", () => {
  for (const name of ["voice.session", "voice.ready", "voice.ask", "voice.reconnect", "voice.goAway", "voice.socketLost"]) {
    assert.ok(voice.includes(`diag("${name}"`), name);
  }
  for (const name of ["turn.begin", "turn.firstAudio", "turn.complete", "turn.interrupted"]) {
    assert.ok(face.includes(`diag("${name}"`), name);
  }
});

test("the voice file works when the log is missing", () => {
  assert.match(voice, /try \{ global\.FLOQRBotDeeDiag\?\.add\(event, fields\); \} catch \(_\) \{\}/);
});
