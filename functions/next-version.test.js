"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { nextFree, conflicts, fmt } = require("../scripts/next-version");

test("next free number goes past main and every open claim", () => {
  assert.equal(fmt(nextFree("3.4.064", [])), "s3.4.065");
  assert.equal(fmt(nextFree("3.4.064", ["s3.4.065", "s3.4.067"])), "s3.4.068");
  assert.equal(fmt(nextFree("3.4.100", [])), "s3.5.001");
  assert.equal(fmt(nextFree("3.4.064", ["junk"])), "s3.4.065");
});

test("a number already claimed by another PR is reported", () => {
  assert.deepEqual(conflicts("s3.4.065", {"#300": "s3.4.065", "#301": "s3.4.066"}), ["#300"]);
  assert.deepEqual(conflicts("s3.4.070", {"#300": "s3.4.065"}), []);
});
