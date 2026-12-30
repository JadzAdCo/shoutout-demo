"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const {CUT_OFF_AFTER_MS, isCutOff, closeCutOffRuns} = require("./crawl-run-watch");

const NOW = Date.parse("2026-12-30T16:00:00Z");
const at = iso => ({toMillis: () => Date.parse(iso)});

function fakeDb(runs, {conflict = ""} = {}) {
  const updates = {};
  const docs = Object.entries(runs).map(([id, run]) => ({
    id, updateTime: `t-${id}`, data: () => run,
    ref: {update: async (change, precondition) => {
      assert.deepEqual(precondition, {lastUpdateTime: `t-${id}`});
      if (id === conflict) throw Object.assign(new Error("changed"), {code: 9});
      updates[id] = change;
    }}
  }));
  return {updates, collection: name => {
    assert.equal(name, "aiCrawlRuns");
    return {where: (field, op, value) => {
      assert.deepEqual([field, op, value], ["status", "==", "running"]);
      return {limit: () => ({get: async () => ({docs: docs.filter(d => d.data().status === "running")})})};
    }};
  }};
}

test("the 28 Dec run that ran out of memory is marked failed; a crawl still going is not", async () => {
  const db = fakeDb({
    cutOff: {status: "running", startedAt: at("2026-12-28T22:46:00Z")},
    going: {status: "running", startedAt: at("2026-12-30T15:55:00Z")},
    done: {status: "completed", startedAt: at("2026-12-28T17:00:00Z")}
  });
  assert.equal(await closeCutOffRuns(db, {now: NOW}), 1);
  assert.deepEqual(Object.keys(db.updates), ["cutOff"]);
  assert.equal(db.updates.cutOff.status, "failed");
  assert.equal(db.updates.cutOff.error, "cut-off");
  assert.equal("completedAt" in db.updates.cutOff, false, "it never completed");
});

test("the wait is longer than the 60 minutes a function can run", () => {
  assert.ok(CUT_OFF_AFTER_MS > 60 * 60 * 1000);
  const run = {status: "running", startedAt: {toMillis: () => NOW - CUT_OFF_AFTER_MS}};
  assert.equal(isCutOff(run, NOW), false);
  assert.equal(isCutOff(run, NOW + 1), true);
  assert.equal(isCutOff({status: "running"}, NOW), false, "no start time: leave it");
});

test("a run that changes meanwhile does not stop the others", async () => {
  const old = {status: "running", startedAt: at("2026-12-20T00:06:00Z")};
  const db = fakeDb({a: old, b: old}, {conflict: "a"});
  assert.equal(await closeCutOffRuns(db, {now: NOW}), 1);
  assert.deepEqual(Object.keys(db.updates), ["b"]);
});

test("the 5-minute rollup closes cut-off runs, and a failure there never stops the rollup", () => {
  const src = fs.readFileSync(path.join(__dirname, "master-admin-rollup-functions.js"), "utf8");
  const scheduled = src.slice(src.indexOf("exports.scheduledMasterAdminRollup"), src.indexOf("exports.refreshMasterAdminRollup"));
  assert.match(scheduled, /closeCutOffRuns\(db\(\), \{serverTimestamp: FieldValue\.serverTimestamp\(\)\}\)\.catch\(/);
  assert.ok(scheduled.indexOf("closeCutOffRuns") < scheduled.indexOf("buildMasterAdminRollup("), "so the summary shows the new status");
});

test("hand-started crawls get 15 minutes, and all three crawls get 1 GiB", () => {
  const crawls = require("./ai-discovery-functions");
  for (const [name, seconds] of [["runFloqrDiscoveryCrawl", 900], ["runInstantDiscoveryCrawl", 900], ["scheduledAiDiscoveryCrawl", 540]]) {
    assert.equal(crawls[name].__endpoint.timeoutSeconds, seconds, name);
    assert.equal(crawls[name].__endpoint.availableMemoryMb, 1024, name);
    assert.ok(seconds * 1000 < CUT_OFF_AFTER_MS, name);
  }
});
