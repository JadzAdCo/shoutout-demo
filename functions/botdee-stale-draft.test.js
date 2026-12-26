"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const headless = require("./headless-shoutout-core");
const seasonal = require("./botdee-seasonal-core");
const fs = require("node:fs");
const path = require("node:path");

const draft = {active: true, clubQuery: "decades", message: "Happy birthday Sam"};
const NOW = 1798300000000;

test("a ShoutOut draft is live for 30 minutes, then ignored", () => {
  assert.ok(headless.freshDraft(draft, NOW - 60 * 1000, NOW));
  assert.ok(headless.freshDraft(draft, NOW - headless.DRAFT_LIVE_MS, NOW));
  assert.equal(headless.freshDraft(draft, NOW - headless.DRAFT_LIVE_MS - 1, NOW), null);
});

test("a draft with no timestamp (saved before this change) counts as stale", () => {
  assert.equal(headless.freshDraft(draft, undefined, NOW), null);
  assert.equal(headless.freshDraft(draft, 0, NOW), null);
  assert.equal(headless.freshDraft(null, NOW, NOW), null);
});

test("Happy Merry Christmas and Happy holidays are seasonal greetings", () => {
  assert.ok(seasonal.seasonalGreeting("Happy Merry Christmas."));
  assert.ok(seasonal.seasonalGreeting("Happy holidays."));
  assert.equal(seasonal.seasonalGreeting("Happy birthday Sam, throw a shoutout at Decades"), null);
});

test("saving a draft stamps the time, and the seasonal check guards the draft route", () => {
  const thread = fs.readFileSync(path.join(__dirname, "bot-dee-thread.js"), "utf8");
  assert.match(thread, /headlessShoutOutDraftAtMs: now/);
  const fn = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(fn, /freshDraft\(stored\.headlessShoutOutDraft, stored\.headlessShoutOutDraftAtMs/);
  assert.match(fn, /botdee-seasonal-core"\)\.seasonalGreeting\(userPrompt\)/);
  assert.match(fn, /retry without tools/);
});
