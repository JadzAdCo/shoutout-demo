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
  assert.match(js, /finally \{\s*savingFeatures = false;\s*syncSaveAllState\(\);/);
  assert.match(js, /finally \{\s*savingTesters = false;\s*syncTesterSaveAllState\(\);/);
});

test("Save all stays locked for the whole batch (Bugbot #221)", () => {
  const js = read("master-feature-services.js");
  const html = read("master-admin.html");
  // FLOQRSaveBusy restores a Save button after the first callable; Save all manages its own lock instead.
  assert.match(html, /id="featureServicesSaveAllBtn"[^>]*data-floqr-save="skip"/);
  assert.match(js, /id="betaTestersSaveAllBtn"[^>]*data-floqr-save="skip"/);
  const feat = js.slice(js.indexOf("async function saveAllFeatures"), js.indexOf("async function refreshFeatures"));
  assert.match(feat, /^async function saveAllFeatures\(\) \{\s*if \(savingFeatures\) return;/);
  assert.ok(feat.indexOf("savingFeatures = true") < feat.indexOf("askReason("), "lock before the reason prompt");
  assert.ok(feat.indexOf("await refreshFeatures()") < feat.indexOf("savingFeatures = false"), "unlock only after reload");
  const tester = js.slice(js.indexOf("async function saveAllTesterFeatures"), js.indexOf("async function revokeInvite"));
  assert.match(tester, /^async function saveAllTesterFeatures\(\) \{\s*if \(savingTesters\) return;/);
  assert.ok(tester.indexOf("savingTesters = true") < tester.indexOf("askReason("), "lock before the reason prompt");
  assert.ok(tester.indexOf("await loadBeta(") < tester.indexOf("savingTesters = false"), "unlock only after reload");
});

test("release-control-save-all.test.js runs in npm test (CI)", () => {
  const pkg = JSON.parse(read("functions/package.json"));
  assert.match(pkg.scripts.test, /release-control-save-all\.test\.js/);
});

test("Release Control reads the real floqCast / botDee / siteChrome doc, never a legacy alias over it", () => {
  const js = read("master-feature-services.js");
  const body = js.slice(js.indexOf("async function loadFeatures"), js.indexOf("const FIELD_LABEL"));
  assert.match(body, /if \(doc\.id !== key && snap\.docs\.some\(other => other\.id === key\)\) return;/);
  // featureServices/supRstar sorts after floqCast, so without the guard its stale flags replaced the saved ones.
  const docs = [{id: "floqCast", flags: 1}, {id: "supRstar", flags: 0}];
  const alias = {supRstar: "floqCast"};
  const next = {};
  docs.forEach(doc => {
    const key = alias[doc.id] || doc.id;
    if (doc.id !== key && docs.some(other => other.id === key)) return;
    next[key] = doc.flags;
  });
  assert.equal(next.floqCast, 1);
});

test("a stuck connection never reads as \"No active beta testers\"", () => {
  const app = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "master-feature-services.js"), "utf8");
  assert.match(app, /FROM_SERVER = \{source: "server"\}/);
  assert.match(app, /collection\("betaTesters"\)[^\n]*\.get\(FROM_SERVER\)/);
  assert.match(app, /collection\("betaInvites"\)[^\n]*\.get\(FROM_SERVER\)/);
  assert.match(app, /code === "unavailable"/);
});
