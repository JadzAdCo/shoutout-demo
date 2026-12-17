"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");

test("opening the keyboard keeps the newest message in view", () => {
  assert.match(src, /const wasAtEnd = !!l && \(stickToEnd \|\| l\.scrollHeight - l\.scrollTop - l\.clientHeight < 80\)/);
  assert.match(src, /if \(wasAtEnd\) toEnd\(\)/);
  assert.match(src, /stickToEnd = true;\s*toEnd\(\);/);
  assert.match(src, /addEventListener\("focusout"/);
});

test("a chat opens on the newest message after the server history arrives", () => {
  assert.match(src, /const firstServer = !historyLoaded && !snap\.metadata\.fromCache/);
  assert.match(src, /if \(firstServer\) setTimeout\(\(\) => \{ const l = \$\("trRoomLog"\)/);
});

test("room screens leave space for the iPhone status bar", () => {
  assert.match(css, /@media\(max-width:640px\)\{body\.translate-page main\.app\{padding-top:calc\(env\(safe-area-inset-top,0px\) \+ 12px\)\}\}/);
});

test("the delayed scrolls stop once the message box has lost focus", () => {
  assert.match(src, /setTimeout\(\(\) => \{ fitHeight\(\); if \(stickToEnd\) toEnd\(\); \}, ms\)/);
});
