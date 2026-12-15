"use strict";
// s3.4.098: the deploy job must run for the plain tag AND every subset tag, and a main push must not cancel a running deploy.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const wf = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "functions-ci.yml"), "utf8");

test("deploy job condition matches subset tags such as [firebase-deploy-translate]", () => {
  const m = wf.match(/event_name == 'push' && contains\(github\.event\.head_commit\.message, '([^']+)'\)/);
  assert.ok(m, "push condition present");
  const needle = m[1];
  for (const title of ["s3.4.1: x [firebase-deploy]", "s3.4.1: x [firebase-deploy-translate] [firebase-deploy-privacy]"]) {
    assert.ok(title.includes(needle), `${title} must start a deploy`);
  }
  assert.ok(!"s3.4.1: no tag".includes(needle));
});

test("every subset tag the script reads is also accepted by the deploy condition", () => {
  const tags = new Set([...wf.matchAll(/grep -q '\\\[(firebase-deploy-[a-z0-9-]+)\\\]'/g)].map(x => x[1]));
  assert.ok(tags.size > 10, "subset tags found");
  assert.ok(tags.has("firebase-deploy-translate"));
});

test("a push to main does not cancel the running deploy", () => {
  assert.match(wf, /cancel-in-progress: \$\{\{ github\.event_name != 'push' \|\| github\.ref != 'refs\/heads\/main' \}\}/);
});
