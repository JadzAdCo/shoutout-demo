"use strict";
const test = require("node:test");
const assert = require("node:assert");
const {isAbandoned} = require("../scripts/clean-abandoned-translate-rooms.js");

const NOW = 1_800_000_000_000;
const MIN = 30 * 60 * 1000;
const base = {status: "open", memberUids: ["host"], turnCount: 0, createdAtMs: NOW - 60 * 60 * 1000};

test("a room nobody joined and nobody spoke in, past the minimum age, is abandoned", () => {
  assert.equal(isAbandoned(base, NOW, MIN), true);
});

test("a second member, any message, a later schedule, a closed room or a young room is never abandoned", () => {
  assert.equal(isAbandoned({...base, memberUids: ["host", "guest"]}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, turnCount: 1}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, scheduledStartMs: NOW + 1000}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, status: "ended"}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, createdAtMs: NOW - 5 * 60 * 1000}, NOW, MIN), false);
});
