"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("in the chat the Back button moves into the header row and goes home everywhere else", () => {
  assert.match(src, /function placeBack\(inBar\)/);
  assert.match(src, /bar\.prepend\(back\)/);
  assert.match(src, /placeBack\(phase === "chat"\)/);
  assert.match(src, /if \(id !== "trRoom"\) placeBack\(false\)/);
});

test("the header row is one axis with the title and mode icon centred, and the language picker text is centred", () => {
  assert.match(css, /data-phase="chat"\] \.tr-bar > \.global-back-btn\{[^}]*height:38px/);
  assert.match(css, /data-phase="chat"\] \.tr-brand\{flex:1;justify-content:center/);
  assert.match(css, /tr-select-chip\{height:34px;[^}]*line-height:normal/);
  assert.match(css, /#trRoom\[data-phase="chat"\]:not\(\.hidden\)\)\s+\.tr-toprow\{display:none\}/);
  assert.match(css, /#trRoom:not\(\.hidden\)\)\s+\.tr-logo-wrap/);
});
