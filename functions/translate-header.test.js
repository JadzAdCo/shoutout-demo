"use strict";
// s3.5.097: every Translate screen has one header row: Back, the Translate icon and the screen name centred, one action on the right.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const root = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("s3.5.097: the big logo and Beta pill are gone from the Translate header", () => {
  const html = root("translate.html");
  assert.doesNotMatch(html, /tr-hero-logo|tr-logo-beta|tr-logo-wrap/);
  assert.match(html, /<span class="tr-top-title">[\s\S]*id="trTopTitle"/);
});

test("s3.5.097: the screen name shows in the header and the mode heading is not repeated on the page", () => {
  const html = root("translate.html");
  assert.match(html, /<h2 class="tr-sr" data-i18n="translate\.modes\.pair">/);
  assert.match(html, /<h2 class="tr-sr" data-i18n="translate\.modes\.duo">/);
  const js = root("translate-app.js");
  assert.match(js, /id === "trPair" \? t\("translate\.modes\.pair"/);
  assert.match(js, /id === "trDuo" \? t\("translate\.modes\.duo"/);
  assert.match(js, /placeBack\(true\)/);
});

test("s3.5.097: header row is a three-column grid, in the lobby too", () => {
  const css = root("translate.css");
  assert.match(css, /\.tr-toprow\{display:grid;grid-template-columns:1fr auto 1fr/);
  assert.match(css, /#trRoom\[data-phase="lobby"\] \.tr-bar\{display:grid;grid-template-columns:1fr auto 1fr/);
});
