"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("the chat screen is fixed to the screen, so iOS scrolling the page for the keyboard can't push it off the top", () => {
  assert.match(css, /main\.app\{position:fixed;top:0;left:0;right:0;[^}]*height:var\(--tr-vh,100dvh\)/);
});

test("the page scroll iOS adds when the keyboard opens is undone", () => {
  assert.match(src, /global\.scrollY && document\.getElementById\("trRoom"\)\?\.dataset\.phase === "chat"\) global\.scrollTo\(0, 0\)/);
  assert.match(src, /addEventListener\("focusin"[\s\S]*trTextInput[\s\S]*setTimeout\(\(\) => \{ fitHeight\(\)/);
});
