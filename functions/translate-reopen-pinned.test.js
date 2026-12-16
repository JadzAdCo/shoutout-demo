"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");

test("a reopened conversation (Resume, reload) skips the 20-second ad and opens the chat", () => {
  assert.match(src, /reopening = true;\s*try\s*\{\s*await enterRoom\(roomId, snap\.data\(\)\.mode, code\);\s*\}\s*finally\s*\{\s*reopening = false;\s*\}/);
  assert.match(src, /if \(reopening\) \{ reopening = false; return; \}/);
});

test("pinned chat layout keeps the iPhone safe areas and follows the visual viewport", () => {
  assert.match(css, /main\.app\{[^}]*env\(safe-area-inset-top/);
  assert.match(css, /main\.app\{[^}]*env\(safe-area-inset-bottom/);
  assert.match(css, /translateY\(var\(--tr-top,0px\)\)/);
  assert.match(src, /visualViewport\.offsetTop/);
  assert.match(src, /visualViewport\.addEventListener\("scroll", fitHeight\)/);
});
