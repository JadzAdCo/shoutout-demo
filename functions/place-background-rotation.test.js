"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const tools = require("./bot-dee-tools");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("rotationBackgroundIds keeps the main one first, drops repeats and caps at 8", () => {
  assert.deepEqual(tools.rotationBackgroundIds("bg-a", ["bg-b", "bg-a", "bg-c", "bg-b"]), ["bg-a", "bg-b", "bg-c"]);
  const many = Array.from({length: 20}, (_, i) => `bg-${i}`);
  assert.equal(tools.rotationBackgroundIds("bg-main", many).length, 8);
  assert.equal(tools.rotationBackgroundIds("bg-main", many)[0], "bg-main");
});

test("rotationBackgroundIds is empty when there is only one background", () => {
  assert.deepEqual(tools.rotationBackgroundIds("bg-a", []), []);
  assert.deepEqual(tools.rotationBackgroundIds("bg-a", ["bg-a"]), []);
  assert.deepEqual(tools.rotationBackgroundIds("", undefined), []);
});

test("pickRotationBackground chooses by the random roll and falls back to the main background", () => {
  const override = {backgroundId: "bg-a", backgroundIds: ["bg-a", "bg-b", "bg-c"]};
  assert.equal(tools.pickRotationBackground(override, () => 0), "bg-a");
  assert.equal(tools.pickRotationBackground(override, () => 0.5), "bg-b");
  assert.equal(tools.pickRotationBackground(override, () => 0.999), "bg-c");
  assert.equal(tools.pickRotationBackground({backgroundId: "bg-a", backgroundIds: []}, () => 0.9), "bg-a");
  assert.equal(tools.pickRotationBackground({backgroundId: "bg-a"}, () => 0.9), "bg-a");
});

test("a place card gets one of its backgrounds on each view and every background can appear", () => {
  const override = {backgroundId: "bg-test-a", backgroundIds: ["bg-test-a", "bg-test-b", "bg-test-c"], stencilId: "", tags: [], generic: false};
  const seen = new Set();
  let seed = 7;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 60; i += 1) {
    const card = tools.applyPlaceVisualOverride({floqrPublicData: {city: "Test"}}, override, rng);
    seen.add(card.floqrPublicData.smartBackgroundId);
  }
  assert.deepEqual([...seen].sort(), ["bg-test-a", "bg-test-b", "bg-test-c"]);
});

test("a place with one background behaves as before", () => {
  const card = tools.applyPlaceVisualOverride(
    {floqrPublicData: {city: "Test"}},
    {backgroundId: "bg-test-a", backgroundIds: [], stencilId: "", tags: [], generic: false},
    () => 0.99
  );
  assert.equal(card.floqrPublicData.smartBackgroundId, "bg-test-a");
});

test("the override loaders and the save function carry backgroundIds", () => {
  const toolsSrc = read("functions/bot-dee-tools.js");
  assert.match(toolsSrc, /backgroundIds: rotationBackgroundIds\(backgroundId, data\.backgroundIds\)/);
  const fnSrc = read("functions/smartvisuals-functions.js");
  assert.match(fnSrc, /MAX_ROTATION_BACKGROUNDS = 8/);
  assert.match(fnSrc, /backgroundIds: backgroundIds\.length > 1 \? backgroundIds : \[\]/);
  assert.match(fnSrc, /is not an approved published SMARTbackground/);
});

test("SMARTview Studio offers one readable checklist for more backgrounds and sends the list", () => {
  const studio = read("smartview-studio-v2.js");
  assert.equal((studio.match(/id="svsBackgroundMore"/g) || []).length, 1);
  assert.doesNotMatch(studio, /<select id="svsBackgroundMore"/);
  assert.match(studio, /type="checkbox" value="\$\{esc\(a\.id\)\}"/);
  assert.match(studio, /backgroundIds: mainBackground && moreBackgrounds\.length/);
  assert.match(studio, /\.\.\.state\.look, reason/);
});
