"use strict";
// s3.6.069: Firebase only deploys what functions/index.js exports, and it skips a missing name in a deploy list without an
// error. recapBotDeeQueued (#438) and runBotDeeGroundingCheck (#445) were written, listed for deployment and never live.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || "test-project";
process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({projectId: "test-project", storageBucket: "test-bucket"});
const published = new Set(Object.keys(require("./index")));

test("every cloud function written in functions/ is exported by index.js", () => {
  const missing = [];
  let seen = 0;
  for (const file of fs.readdirSync(__dirname)) {
    if (!file.endsWith(".js") || file.endsWith(".test.js") || file === "index.js") continue;
    const src = fs.readFileSync(path.join(__dirname, file), "utf8");
    for (const [, name] of src.matchAll(/^exports\.(\w+)\s*=\s*on[A-Z]\w*\(/gm)) {
      seen += 1;
      if (!published.has(name)) missing.push(`${name} (${file})`);
    }
  }
  assert.ok(seen > 300, `only ${seen} functions found: the pattern no longer matches`);
  assert.deepEqual(missing, []);
});

test("every name in the workflow's deploy lists is exported by index.js", () => {
  const ci = fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8");
  const listed = [...ci.matchAll(/^\s+([a-z]\w*[A-Z]\w*) \\\r?$/gm)].map(match => match[1]);
  assert.ok(listed.length > 100, `only ${listed.length} names found: the pattern no longer matches`);
  assert.deepEqual([...new Set(listed)].filter(name => !published.has(name)), []);
});

test("the Segment key check reads the tool's normal output, where it prints \"not found\"", () => {
  const ci = fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8");
  const step = ci.slice(ci.indexOf("name: Ensure SEGMENT_WRITE_KEY"));
  assert.match(step, /secrets:get SEGMENT_WRITE_KEY [^\n]* >\/tmp\/segment-secret\.err 2>&1/);
  assert.match(step, /grep -q 'HTTP Error: 404' \/tmp\/segment-secret\.err/);
});
