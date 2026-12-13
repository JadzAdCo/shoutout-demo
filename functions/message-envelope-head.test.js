/* s3.4.053: a long status pill can't squeeze a card title into a one-letter column (owner screenshot, DOOH test
   feed in Master Admin → Ad Management, Dec 13 2026). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("card header wraps, the title keeps a minimum width, the pill never overflows", () => {
  const css = read("styles.css");
  assert.match(css, /\.message-envelope-head\{display:flex;flex-wrap:wrap;/);
  assert.match(css, /\.message-envelope-head strong\{flex:1 1 12rem;min-width:0;overflow-wrap:break-word\}/);
  assert.doesNotMatch(css, /\.message-envelope-head strong\{[^}]*overflow-wrap:anywhere/, "anywhere lets the title collapse to one letter");
  assert.match(css, /\.message-envelope-head span\{flex:0 1 auto;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;/);
});

test("DOOH app feed pill is short: On · N surfaces, full names in the tooltip", () => {
  const js = read("master-ad-management.js");
  assert.match(js, /function appFeedPill\(feed, surfaces\)/);
  assert.match(js, /`On · \$\{names\.length\} surfaces`/);
  assert.match(js, /title="\$\{esc\(names\.join\(", "\)\)\}"/);
  assert.doesNotMatch(js, /`On: \$\{esc\(feed\.surfaces\.map/);
});
