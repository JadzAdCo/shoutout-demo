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

test("Active beta testers has one Save all tester changes button and no per-row Save", () => {
  const js = read("master-feature-services.js");
  assert.match(js, /id="betaTestersSaveAllBtn"[^>]*>Save all tester changes</);
  assert.doesNotMatch(js, /data-beta-features-save=/, "tester rows keep Revoke but no Save of their own");
  assert.match(js, /data-beta-revoke=/);
  assert.match(js, /target\.id === "betaTestersSaveAllBtn"\) saveAllTesterFeatures\(\)/);
  const body = js.slice(js.indexOf("async function saveAllTesterFeatures"), js.indexOf("async function revokeInvite"));
  assert.equal((body.match(/askReason\(/g) || []).length, 1, "one reason prompt for every tester");
  assert.match(body, /call\("setBetaTesterFeatures", \{targetUid: row\.uid, featureKeys: row\.featureKeys, reason\}\)/);
  assert.match(js, /input\.checked !== input\.defaultChecked/, "only testers whose ticks changed are saved");
});

test("a tick during Save all cannot re-enable the button (no double submit)", () => {
  const js = read("master-feature-services.js");
  assert.match(js, /if \(!btn \|\| savingFeatures\) return;/);
  assert.match(js, /if \(!btn \|\| savingTesters\) return;/);
  assert.match(js, /finally \{\s*savingFeatures = false;/);
  assert.match(js, /finally \{\s*savingTesters = false;/);
});

test("release-control-save-all.test.js runs in npm test (CI)", () => {
  const pkg = JSON.parse(read("functions/package.json"));
  assert.match(pkg.scripts.test, /release-control-save-all\.test\.js/);
});
