"use strict";
// s3.5.098: the join-code field shows its whole hint (ABC234), not "ABC2:".
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");

test("s3.5.098: join-code field is wide enough for six capital letters and grows with its row", () => {
  assert.match(css, /\.tr-input\{width:13ch;min-width:0\}/);
  assert.match(css, /\.tr-join-row \.tr-input,#trJoinViewCodeRow \.tr-input\{flex:1 1 13ch/);
});
