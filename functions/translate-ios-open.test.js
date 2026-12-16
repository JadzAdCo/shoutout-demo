"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "translate-audio.js"), "utf8");

test("unlock() never waits for ever on a suspended audio context (iPhone Safari, page opened without a tap)", () => {
  const at = src.indexOf("async function unlock()");
  assert.ok(at > 0);
  const body = src.slice(at, at + 900);
  assert.match(body, /Promise\.race\(\[c\.resume\(\), new Promise\(done => setTimeout\(done, 1200\)\)\]\)/);
  assert.doesNotMatch(body, /await c\.resume\(\);/);
});
