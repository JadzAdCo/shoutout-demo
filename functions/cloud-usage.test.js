"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./cloud-usage-core");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

test("cloud usage: counter ids, features and token reading (s3.4.082)", () => {
  assert.equal(core.counterId("2026-12-14", "translate"), "2026-12-14_translate");
  assert.equal(core.counterId("2026-12-14", "nonsense"), "2026-12-14_other", "unknown features fold into other");
  assert.deepEqual(core.tokensFrom({usageMetadata: {promptTokenCount: 120, candidatesTokenCount: 30}}), {inputTokens: 120, outputTokens: 30});
  assert.deepEqual(core.tokensFrom({}), {inputTokens: 0, outputTokens: 0});
  assert.deepEqual(core.tokensFrom(null), {inputTokens: 0, outputTokens: 0});
  const at = new Date("2026-12-14T10:00:00Z");
  assert.equal(core.expireAtFor(at).getTime() - at.getTime(), 400 * 86400000);
});

test("cloud usage: Anam plan period resets on the reset day", () => {
  const p = core.periodFor(new Date("2026-12-14T00:00:00Z"), 10);
  assert.equal(core.dayKey(p.start), "2026-12-10");
  assert.equal(core.dayKey(p.end), "2027-01-10");
  const early = core.periodFor(new Date("2026-12-05T00:00:00Z"), 10);
  assert.equal(core.dayKey(early.start), "2026-11-10");
});

test("cloud usage: Anam minutes, warning and overage", () => {
  const now = new Date("2026-12-14T00:00:00Z");
  const plan = {planMinutes: 50, resetDay: 10, overagePerMinute: 0.16}; // explicit: independent of the live plan defaults
  const min = m => ({createdAt: "2026-12-11T08:00:00Z", sessionLengthMs: m * 60000});
  const a = core.summarizeAnam([min(20), min(15), {createdAt: "2026-11-02T08:00:00Z", sessionLengthMs: 600000}], now, plan);
  assert.equal(a.minutesUsed, 35, "sessions before the period are not counted");
  assert.equal(a.percentUsed, 70);
  assert.equal(a.level, "ok");
  assert.equal(core.summarizeAnam([min(41)], now, plan).level, "warn");
  const over = core.summarizeAnam([min(60)], now, plan);
  assert.equal(over.level, "over");
  assert.equal(over.minutesOver, 10);
  assert.equal(over.estimatedOverageUsd, 1.6);
  const undated = core.summarizeAnam([{sessionLengthMs: 60000}], now, plan);
  assert.equal(undated.undatedSessions, 1);
  assert.equal(core.summarizeAnam(null, now, plan).minutesUsed, 0);
});

test("cloud usage: defaults match the Explorer plan from Anam\'s 14 Dec 2026 plan email", () => {
  assert.deepEqual({...core.ANAM_DEFAULTS}, {planMinutes: 250, resetDay: 14, warnAt: 0.8, overagePerMinute: 0.14});
});

test("cloud usage: Gemini rows fold by feature within the window", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  const g = core.summarizeGemini([
    {day: "2026-12-14", feature: "translate", calls: 5, inputTokens: 100, outputTokens: 40},
    {day: "2026-12-13", feature: "translate", calls: 3, inputTokens: 60, outputTokens: 20},
    {day: "2026-12-13", feature: "portrait", calls: 1},
    {day: "2026-10-01", feature: "translate", calls: 99}
  ], now, 7);
  assert.equal(g.totalCalls, 9, "old day is outside the 7-day window");
  assert.equal(g.rows[0].feature, "translate");
  assert.equal(g.rows[0].calls, 8);
  assert.equal(g.rows[0].inputTokens, 160);
  assert.deepEqual(g.daily.map(d => d.day), ["2026-12-13", "2026-12-14"]);
});

test("cloud usage: Anam fetch handles keys, pages and failures", async () => {
  const {fetchAnamSessions} = core;
  assert.equal((await fetchAnamSessions("")).reason, "no_key");
  const ok = n => ({ok: true, json: async () => ({data: Array.from({length: n}, () => ({sessionLengthMs: 1000}))})});
  const one = await fetchAnamSessions("k", async () => ok(3));
  assert.equal(one.ok, true);
  assert.equal(one.sessions.length, 3);
  const denied = await fetchAnamSessions("k", async () => ({ok: false, status: 401}));
  assert.equal(denied.reason, "key_or_access");
  const down = await fetchAnamSessions("k", async () => { throw new Error("boom"); });
  assert.equal(down.reason, "unreachable");
});

test("cloud usage: counters hold no patron data and are server-only (A15, ADR 0016)", () => {
  const meter = read("functions/cloud-usage-meter.js");
  assert.doesNotMatch(meter, /\buid\b|\bemail\b/i, "meter writes no uid or email");
  assert.match(read("firestore.rules"), /match \/cloudUsageDaily\/\{docId\} \{\s*allow read, write: if false;/);
  assert.match(read("firestore.rules"), /match \/cloudUsageSettings\/\{docId\} \{\s*allow read, write: if false;/);
  const cls = read("functions/data-classification-core.js");
  assert.match(cls, /\["cloudUsageDaily", "secret", 0,/);
  assert.match(cls, /\["cloudUsageSettings", "secret", 0,/);
  assert.equal(read("floqr-data-classification.js"), cls, "client classification is in sync");
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /### A15\. Cloud Usage counters/);
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /cloudUsageDaily venueFloorMapDrafts/, "TTL list");
  assert.match(read("docs/adr/0016-cloud-usage.md"), /lucid\.app\/lucidchart\//);
});

test("cloud usage: Master Admin page, callable, deploy tag and meter calls are wired", () => {
  const html = read("master-admin.html");
  assert.match(html, /data-panel="cloudUsage"/);
  assert.match(html, /<section id="cloudUsage" class="admin-panel-section">/);
  assert.match(html, /master-cloud-usage\.js/);
  assert.match(html, /id="cloudUsageRefreshBtn"/);
  assert.equal((html.match(/id="cloudUsageRefreshBtn"/g) || []).length, 1, "one Refresh command on the page");
  assert.match(read("functions/index.js"), /getCloudUsage: require\("\.\/cloud-usage-functions"\)\.getCloudUsage/);
  assert.match(read(".github/workflows/functions-ci.yml"), /firebase-deploy-cloudusage[\s\S]{0,300}add_fns getCloudUsage/);
  assert.match(read("functions/cloud-usage-functions.js"), /requireMaster\(request\)/);
  assert.match(read("functions/translate-functions.js"), /meterAs = "translate"[\s\S]{0,900}recordGeminiUsage\(meterAs, response\)/);
  assert.match(read("functions/translate-functions.js"), /recordGeminiUsage\("translateSpeech", response\)/);
  assert.match(read("functions/botdee-portrait-functions.js"), /recordGeminiUsage\("portrait"/);
  assert.match(read("functions/botdee-web-functions.js"), /recordGeminiUsage\("botDeeWeb"/);
});
