"use strict";
/* Release Control: one "Save all changes" button replaces the per-row Save buttons. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("Release Control has one Save all changes button and no per-row Save", () => {
  const html = read("master-admin.html");
  const js = read("master-feature-services.js");
  assert.match(html, /id="featureServicesSaveAllBtn"[^>]*>Save all changes</);
  assert.doesNotMatch(js, /data-feature-save=/, "rows no longer render their own Save button");
  assert.match(js, /target\.id === "featureServicesSaveAllBtn"\) saveAllFeatures\(\)/);
});

test("Save all asks one reason and saves each changed feature through setFeatureServiceFlags", () => {
  const js = read("master-feature-services.js");
  const body = js.slice(js.indexOf("async function saveAllFeatures"), js.indexOf("async function refreshFeatures"));
  assert.equal((body.match(/askReason\(/g) || []).length, 1, "one reason prompt for the whole save");
  assert.match(body, /for \(const payload of changes\)/);
  assert.match(body, /call\("setFeatureServiceFlags", \{\.\.\.payload, reason\}\)/);
  assert.match(body, /Not saved — /, "a failed row is reported, not hidden");
  assert.match(js, /function pendingFeatureChanges\(\)/);
});
