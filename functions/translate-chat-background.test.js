"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");

test("the pinned chat screen leaves the page with full height and a dark base colour, so the background paints on iPhone", () => {
  assert.match(css, /body\.translate-page\{background-color:#07101c\}/);
  assert.match(css, /body\.translate-page:has\(#trRoom\[data-phase="chat"\]:not\(\.hidden\)\)\{min-height:100vh;min-height:100dvh\}/);
});
