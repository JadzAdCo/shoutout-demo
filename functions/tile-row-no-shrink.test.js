"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

test("main page tiles never shrink (Mingl is a button with min-width 0 by default)", () => {
  assert.match(html, /<button id="minglBtnCard"/);
  const rule = css.match(/\.search-icon-row > \.shoutout-icon-card\{([^}]*)\}/);
  assert.ok(rule, "tile row rule exists");
  assert.match(rule[1], /flex-shrink:0/);
  assert.match(rule[1], /min-width:auto/);
});
