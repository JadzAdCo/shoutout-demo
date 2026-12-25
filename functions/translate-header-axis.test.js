"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("in the room (lobby and chat) the Back button moves into the header row and goes home everywhere else", () => {
  assert.match(src, /function placeBack\(inBar\)/);
  assert.match(src, /bar\.prepend\(back\)/);
  assert.match(src, /placeBack\(true\)/); // s3.5.097: the lobby shares the header row too
  assert.match(src, /if \(id !== "trRoom"\) placeBack\(false\)/);
});

test("the header row is one axis with the title and mode icon centred, and the language picker text is centred", () => {
  assert.match(css, /data-phase="chat"\] \.tr-bar > \.global-back-btn\{[^}]*height:38px/);
  assert.match(css, /data-phase="chat"\] \.tr-brand\{flex:1;justify-content:center/);
  assert.match(css, /tr-select-chip\{height:34px;[^}]*line-height:normal/);
});
