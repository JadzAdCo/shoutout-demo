"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const mini = require("../smartvisuals-mini.js");

test("a roomy page gives each Mini the full size, capped", () => {
  const l = mini.layout(600, 2);
  assert.equal(l.shown, 2);
  assert.equal(l.hidden, 0);
  assert.equal(l.height, mini.MAX_H);
  assert.equal(l.level, "full");
});

test("height shrinks as the count grows, and the level follows", () => {
  const three = mini.layout(280, 3);
  const five = mini.layout(280, 5);
  assert.ok(three.height > five.height);
  assert.equal(three.level, "full");
  assert.equal(five.level, "tight");
  assert.ok(five.height >= mini.MIN_H);
});

test("too many cards collapse into +N more, and the stack never overflows the space", () => {
  for (const [avail, count] of [[200, 9], [140, 6], [90, 4], [48, 3], [400, 12]]) {
    const l = mini.layout(avail, count);
    assert.ok(l.shown >= 1);
    assert.equal(l.shown + l.hidden, count);
    const used = l.shown * l.height + (l.shown - 1) * l.gap + (l.hidden ? mini.MORE_H + l.gap : 0);
    assert.ok(used <= Math.max(avail, mini.MIN_H + 0) || l.shown === 1, `${avail}/${count} used ${used}`);
  }
});

test("no cards, bad input and tiny space stay safe", () => {
  assert.equal(mini.layout(300, 0).shown, 0);
  assert.equal(mini.layout(NaN, 2).shown >= 1, true);
  assert.equal(mini.availableSpace(800, 900, 100), mini.MIN_H);
  assert.equal(mini.availableSpace(800, 300, 200), 284);
});

const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("the Search page loads the Mini module before the view, and the view uses it", () => {
  const index = read("index.html");
  const mini = index.indexOf("smartvisuals-mini.js");
  const view = index.indexOf("smartvisuals-view.js");
  assert.ok(mini > 0 && mini < view, "mini script must come before the view script");
  const src = read("smartvisuals-view.js");
  assert.match(src, /FLOQRSmartMini/);
  assert.match(src, /items\.length > 1 && mountMiniStack/);
  assert.match(src, /data-sv-mini-more/);
});

test("Mini copy is translated in every language", () => {
  const data = require("../scripts/i18n-data/s3-4-059-mini.js");
  for (const [key, vals] of Object.entries(data)) {
    assert.equal(vals.length, 11, key);
    assert.match(read("floqr-i18n.js"), new RegExp(`"${key.replace(/\./g, "\\.")}":`));
  }
});
