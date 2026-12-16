"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("the pinned chat screen keeps the shell's centred column (no forced full width)", () => {
  const rule = css.match(/main\.app\{position:fixed;top:0;left:0;right:0;[^}]*\}/)[0];
  assert.doesNotMatch(rule, /max-width:100%/);
  assert.doesNotMatch(rule, /width:auto/);
});

test("Hold to talk captures the pointer and ends on release or cancel, not on leaving the small mic", () => {
  assert.match(src, /mic\.setPointerCapture\(e\.pointerId\)/);
  assert.match(src, /mic\.addEventListener\("pointercancel", holdEnd\)/);
  assert.doesNotMatch(src, /mic\.addEventListener\("pointerleave", holdEnd\)/);
});
