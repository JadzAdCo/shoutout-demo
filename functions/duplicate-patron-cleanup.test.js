/* Duplicate patron cleanup: only empty duplicates are deletable, never the survivor, never Auth; the
   profile page Back button never shows the Welcome sign-in card to a signed-in patron. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("../scripts/duplicate-patron-cleanup-core");
const {parseArgs} = require("../scripts/delete-duplicate-patron-profiles");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

const empty = {mingl: 0, inbox: 0, subcollections: 0, botDee: false, betaActive: false};
const real = {uid: "keep", profile: {profileCompleted: true, floqrHandle: "@DonPapi", email: "don@example.com"}, usage: {...empty, mingl: 3}};
const shell = {uid: "shell", profile: {email: "don@example.com", displayName: "Don Papi"}, usage: empty};

test("an empty duplicate is deleted and the real profile is kept", () => {
  const plan = core.classify([shell, real]);
  assert.equal(plan.error, "");
  assert.equal(plan.survivor.uid, "keep");
  assert.deepEqual(plan.items.map(i => [i.uid, i.action]), [["shell", "delete"], ["keep", "keep"]]);
});

test("a duplicate with data is never deleted: merge instead", () => {
  for (const usage of [{...empty, mingl: 1}, {...empty, inbox: 2}, {...empty, botDee: true}, {...empty, betaActive: true}, {...empty, subcollections: 1}]) {
    const plan = core.classify([{...shell, usage}, real]);
    assert.equal(plan.items.find(i => i.uid === "shell").action, "merge-instead");
  }
  const done = core.classify([{uid: "other", profile: {profileCompleted: true, floqrHandle: "@x"}, usage: {...empty, mingl: 3}}, real]);
  assert.match(done.error, /--survivor/, "two equal complete profiles: the script stops and asks");
});

test("a merged shell with nothing left is deletable; with data left it is not", () => {
  const merged = {uid: "m", profile: {accountStatus: "merged", mergedInto: "keep"}, usage: empty};
  assert.equal(core.classify([merged, real]).items.find(i => i.uid === "m").action, "delete");
  assert.equal(core.classify([{...merged, usage: {...empty, inbox: 1}}, real]).items.find(i => i.uid === "m").action, "merge-instead");
});

test("no complete profile: nothing is deleted at all", () => {
  const plan = core.classify([shell, {uid: "b", profile: {email: "x@y.co"}, usage: empty}]);
  assert.match(plan.error, /nothing safe to keep/);
  assert.deepEqual(plan.items, []);
});

test("an explicit survivor must be a found, non-merged profile", () => {
  assert.match(core.classify([shell, real], {survivorUid: "nope"}).error, /not one of the profiles/);
  const merged = {uid: "m", profile: {accountStatus: "merged", mergedInto: "keep"}, usage: empty};
  assert.match(core.classify([merged, real], {survivorUid: "m"}).error, /merged/);
  assert.equal(core.classify([shell, real], {survivorUid: "keep"}).survivor.uid, "keep");
});

test("execute needs the project, a reason and a small count", () => {
  assert.deepEqual(core.validateExecute({execute: false}, "p", 99), []);
  assert.equal(core.validateExecute({execute: true}, "p", 1).length, 2);
  assert.deepEqual(core.validateExecute({execute: true, confirmProject: "p", reason: "second sign-in made an empty profile"}, "p", 1), []);
  assert.equal(core.validateExecute({execute: true, confirmProject: "p", reason: "second sign-in made an empty profile"}, "p", 6).length, 1);
});

test("arguments: one identifier is required, phone is E.164, dry run is the default", () => {
  assert.throws(() => parseArgs([]), /at least one/);
  assert.throws(() => parseArgs(["--phone", "2025550123"]), /E\.164/);
  assert.equal(parseArgs(["--email", "don@example.com"]).execute, false);
  assert.throws(() => parseArgs(["--email", "don@example.com", "--bogus"]), /Unknown option/);
});

test("the script never deletes Authentication accounts and the workflow is dry-run by default", () => {
  const script = read("scripts/delete-duplicate-patron-profiles.js");
  assert.doesNotMatch(script, /auth\(\)\.deleteUser|deleteUsers|\.auth\(/);
  const wf = read(".github/workflows/delete-duplicate-patron-profile.yml");
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /execute:[\s\S]*?default: false/);
  assert.doesNotMatch(wf, /run:[^\n]*\$\{\{\s*inputs\./, "inputs reach the shell only through env");
});

test("profile Back never shows Welcome to a signed-in patron", () => {
  const app = read("patron-app.js");
  const at = app.indexOf('bind("backToWelcomeFromProfileBtn"');
  assert.ok(at > -1);
  const body = app.slice(at, app.indexOf('bind("backToWelcomeBtn"', at));
  assert.match(body, /if \(currentUser \|\| profileAlreadySaved\(cachedUserProfile\)\) continueToMainCategories\(\)/);
});
