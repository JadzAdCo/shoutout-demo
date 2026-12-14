"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./age-rules-core");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

test("age rules: defaults cover every launch market (s3.4.066)", () => {
  for (const cc of ["US", "CA", "GB", "FR", "DE", "ES", "PT", "GR", "IT", "BR", "MX", "DO", "CO", "JM", "AE", "NG", "GH", "ZA", "KE", "MA", "TH", "SG"]) {
    assert.ok(core.DEFAULT_RULES[cc], cc);
    assert.ok(core.DEFAULT_RULES[cc].bookings >= core.DEFAULT_RULES[cc].app, cc);
  }
  assert.deepEqual(core.agesFor(core.DEFAULT_RULES, "us"), {app: 18, bookings: 21});
  assert.deepEqual(core.agesFor(core.DEFAULT_RULES, "ZZ"), {app: 18, bookings: 21}, "unknown country: strictest everyday default");
  assert.equal(core.resolve(null).source, "defaults");
  assert.equal(core.resolve({rules: {US: {app: 18, bookings: 21}}}).source, "saved");
});

test("age rules: saves are validated and need a reason (s3.4.066)", () => {
  const ok = core.validateSave({reason: "Canada provinces checked", rules: {ca: {app: 18, bookings: 19}}});
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.rules, {CA: {app: 18, bookings: 19}});
  assert.match(core.validateSave({reason: "short", rules: {US: {app: 18, bookings: 21}}}).errors.join(" "), /reason/);
  assert.match(core.validateSave({reason: "a good reason", rules: {USA: {app: 18, bookings: 21}}}).errors.join(" "), /two-letter/);
  assert.match(core.validateSave({reason: "a good reason", rules: {US: {app: 21, bookings: 18}}}).errors.join(" "), /lower than/);
  assert.match(core.validateSave({reason: "a good reason", rules: {US: {app: 8, bookings: 21}}}).errors.join(" "), /whole numbers/);
});

test("age rules: Master Admin panel, callables and deploy subset are wired (s3.4.066)", () => {
  const html = read("master-admin.html");
  assert.match(html, /data-panel="ageRules"/);
  assert.match(html, /<section id="ageRules" class="admin-panel-section">/);
  assert.match(html, /master-age-rules\.js/);
  assert.match(read("master-admin-app.js"), /panelId === "ageRules"[\s\S]{0,80}FLOQRMasterAgeRules\?\.mount/);
  assert.match(read("functions/index.js"), /require\("\.\/age-rules-functions"\)/);
  assert.match(read(".github/workflows/functions-ci.yml"), /getAgeRules saveAgeRules/);
  assert.match(read("firestore.rules"), /match \/privacySettings\/\{docId\} \{\s*allow read, write: if false;/, "server-only");
  assert.doesNotMatch(read("translate.html"), /translate\.modes\.pairNote/, "Share earbuds is no longer marked 'Android in testing'");
});
