"use strict";
// s3.6.012: createClubAd was skipped by two "successful" full deploys because it had never been live.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const {skipped} = require("./scripts/check-all-functions-deployed");

const yml = fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8");

test("a function the deploy left out is reported; helpers are not", () => {
  const fn = {__endpoint: {}};
  assert.deepEqual(skipped({live: fn, fresh: fn, __helpers: {}}, ["live"]), ["fresh"]);
  assert.deepEqual(skipped({live: fn}, ["live"]), []);
});

test("the full deploy runs the check and names the club ad functions as first-time", () => {
  assert.match(yml, /DEPLOYED="\$\{FNS\[\*\]\} \$NOT_LIVE" node functions\/scripts\/check-all-functions-deployed\.js/);
  const firstTime = yml.slice(yml.indexOf("getCloudUsage", yml.indexOf("First-time Cloud Usage")) - 600);
  ["adServiceTerms", "adServiceAdmin", "createClubAd", "clubAdSubscribe", "clubAdSubscriptionUpdate"].forEach(name => assert.ok(firstTime.includes(`${name} \\`), name));
});

test("every function that retries on failure is deployed alone with --force, and nothing else is", () => {
  const all = require("./index");
  const retrying = Object.keys(all).filter(name => all[name]?.__endpoint?.eventTrigger?.retry === true).sort();
  const listed = yml.match(/RETRIED=\(\)\r?\n\s*for f in ([^;]+); do/)[1].trim().split(/\s+/).sort();
  assert.deepEqual(listed, retrying);
  const forced = yml.split(/\r?\n/).filter(line => /firebase deploy .*--force/.test(line));
  assert.equal(forced.length, 1);
  assert.match(forced[0], /--only "functions:\$f" /);
});
