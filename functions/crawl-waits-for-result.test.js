"use strict";
// Dec 21 and 23 2026: manual crawls were saved as "failed: deadline-exceeded" after 70 s (the client
// default) while the server was still crawling. The Dec 21 crawl went on to save 245 records.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("node:vm");

const src = fs.readFileSync(path.join(__dirname, "..", "ai-diagnostics-service.js"), "utf8");
const block = src.slice(src.indexOf("  const CRAWL_CALL_TIMEOUT_MS"), src.indexOf("  async function runManualCrawl("));

function load(reads) {
  let clock = 0;
  const ctx = {
    console: {warn() {}},
    Date: {now: () => clock},
    setTimeout: (fn, ms) => { clock += ms; setImmediate(fn); },
    state: {db: {collection: name => {
      assert.equal(name, "appLogs");
      return {where: (field, op, id) => {
        assert.deepEqual([field, op, id], ["runId", "==", "run1"]);
        return {limit: () => ({get: async () => {
          const rows = reads.length > 1 ? reads.shift() : reads[0];
          if (rows instanceof Error) throw rows;
          return {docs: rows.map(row => ({data: () => row}))};
        }})};
      }};
    }}}
  };
  vm.createContext(ctx);
  vm.runInContext(`${block}\nthis.api = {crawlAnswerLost, followCrawlOutcome};`, ctx);
  return {...ctx.api, clock: () => clock};
}
const plain = value => JSON.parse(JSON.stringify(value));

test("both crawl buttons wait longer than the 70 s client default", () => {
  assert.match(src, /httpsCallable\("runFloqrDiscoveryCrawl", \{timeout: CRAWL_CALL_TIMEOUT_MS\}\)/);
  assert.match(src, /httpsCallable\("runInstantDiscoveryCrawl", \{timeout: CRAWL_CALL_TIMEOUT_MS\}\)/);
  assert.match(block, /CRAWL_CALL_TIMEOUT_MS = 60 \* 60 \* 1000/);
});

test("only a lost answer is followed up; real errors still fail", () => {
  const {crawlAnswerLost} = load([[]]);
  assert.equal(crawlAnswerLost({code: "functions/deadline-exceeded", message: "deadline-exceeded"}), true);
  assert.equal(crawlAnswerLost({code: "internal", message: "internal"}), true, "dropped connection");
  assert.equal(crawlAnswerLost({code: "functions/internal", message: "INTERNAL"}), false, "server crash");
  assert.equal(crawlAnswerLost({code: "functions/permission-denied", message: "Master Admin only"}), false);
});

test("a crawl that finishes after the answer was lost counts as completed, with its record count", async () => {
  const done = {action: "run_complete", message: "Manual crawl wrote 245 candidate(s)", details: {created: 245}};
  const {followCrawlOutcome} = load([[{action: "run_start"}], new Error("offline"), [{action: "run_start"}, done]]);
  assert.deepEqual(plain(await followCrawlOutcome("run1", 0)), {ok: true, created: 245, message: done.message});
});

test("a failed crawl reports the server's reason, and an unfinished one stops after 30 minutes", async () => {
  const failed = load([[{action: "run_failed", message: "No Places key"}]]);
  assert.deepEqual(plain(await failed.followCrawlOutcome("run1", 0)), {ok: false, created: 0, message: "No Places key"});
  const stuck = load([[{action: "run_start"}]]);
  assert.equal(await stuck.followCrawlOutcome("run1", 0), null);
  assert.ok(stuck.clock() <= 30 * 60 * 1000);
});
