"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("a typed chat message can't be sent twice while the first is still being translated", () => {
  const at = src.indexOf('$("trTextForm").addEventListener("submit"');
  assert.ok(at > 0, "room text form handler exists");
  const body = src.slice(at, at + 1200);
  assert.match(body, /if \(textSending\) return;/);
  assert.match(body, /send\.disabled = true;/);
  assert.match(body, /input\.value = "";[\s\S]*await sendRoomText\(value\)/); // cleared before the slow call
  assert.match(body, /finally \{[\s\S]*textSending = false;[\s\S]*send\.disabled = false;/);
});

test("the chat screen keeps header and message bar on screen and scrolls only the conversation", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
  assert.match(css, /#trRoom\[data-phase="chat"\] > #trRoomLog\{[^}]*overflow-y:auto/);
  assert.match(css, /main\.app\{height:var\(--tr-vh,100dvh\);margin-top:var\(--tr-vt,0px\)/);
  assert.match(css, /main\.app\{[^}]*env\(safe-area-inset-top,0px\)[^}]*env\(safe-area-inset-bottom,0px\)/);
  assert.match(src, /--tr-vh/);
  assert.match(src, /--tr-vt/);
  assert.match(src, /visualViewport\.addEventListener\("scroll"/);
  assert.match(src, /vv\.offsetTop/);
});
