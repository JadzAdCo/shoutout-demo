"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const html = fs.readFileSync(path.join(__dirname, "..", "translate.html"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
const js = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("the mic is an icon inside the message bar, right before Send", () => {
  const form = html.match(/<form id="trTextForm"[\s\S]*?<\/form>/)[0];
  assert.match(form, /id="trMicBtn"[^>]*aria-label="Mic"[\s\S]*<svg[\s\S]*<button type="submit" class="tr-text-send"/);
  assert.ok(form.indexOf('id="trMicBtn"') > form.indexOf('id="trTextInput"'));
  assert.equal((html.match(/id="trMicBtn"/g) || []).length, 1);
});

test("the Hands-free / Hold to talk switch is in the chat settings, not on the chat screen", () => {
  const settings = html.match(/<div data-rs="settings"[\s\S]*?<\/div>/)[0];
  assert.match(settings, /id="trHoldSwitch"/);
  assert.equal((html.match(/id="trHoldSwitch"/g) || []).length, 1);
});

test("the mic is neutral when off and green when on", () => {
  assert.match(css, /\.tr-text-form \.tr-mic\{[^}]*background:transparent/);
  assert.match(css, /\.tr-text-form \.tr-mic\.tr-mic-on\{color:#22c55e/);
});

test("hold-to-talk captures the pointer and does not end on pointerleave", () => {
  const start = js.indexOf('const mic = $("trMicBtn")');
  const block = js.slice(start, js.indexOf('$("trHandBtn")', start));
  assert.match(block, /mic\.setPointerCapture\?\.\(e\.pointerId\)/);
  assert.match(block, /mic\.addEventListener\("pointerup", holdEnd\)/);
  assert.match(block, /mic\.addEventListener\("pointercancel", holdEnd\)/);
  assert.match(block, /mic\.addEventListener\("lostpointercapture", holdEnd\)/);
  assert.doesNotMatch(block, /pointerleave/);
});
