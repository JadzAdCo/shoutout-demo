#!/usr/bin/env node
/* BOT DEE intent parser — live go-live evaluation (s3.3.099).
   Replaces a week of shadow logs with one measured run against the REAL Gemini model.

   Run from functions/ (after Phase 1 + Phase 2 are applied and `npm install` is done):

     GEMINI_API_KEY=... node ../verify/parser-live-eval.js
     GEMINI_API_KEY=... node ../verify/parser-live-eval.js --repeats=3 --concurrency=4
     node ../verify/parser-live-eval.js --mock          # mechanics only, no network

   Options:
     --repeats=N       run every prompt N times (default 3) — measures consistency
     --concurrency=N   parallel calls (default 4)
     --model=ID        override BOTDEE_INTENT_MODEL (default in botdee-intent-parser.js)
     --timeout=MS      parser timeout (default 1500, same as production)
     --only=LANG       run one language (en, de, fr, es, it, pt, ru, el, pl, nl, ar)
     --set=PATH        golden set (default ../verify/parser-golden-set.json)
     --mock            fake model that echoes the expected answer (tests the script, not Gemini) → expect GO
     --mock=bad        fake model that answers person_lookup for everything → expect NO-GO (proves the gate bites)

   Writes ../verify/parser-eval-report.md and ../verify/parser-eval-report.json.
   Exit code 0 = GO (safe to set BOTDEE_INTENT_PARSER=on), 1 = NO-GO.
   Prints no API key. Reports contain the golden prompts only (no patron data). */
"use strict";

const fs = require("fs");
const path = require("path");

const fn = process.cwd();
const req = require("module").createRequire(path.join(fn, "index.js"));
const parser = req("./botdee-intent-parser");
const cards = req("./botdee-smartcard-core");
const tools = req("./bot-dee-tools");
const places = req("./smartview-places-core");

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] === undefined ? true : m[2]] : [a, true];
}));
const REPEATS = Math.max(1, Number(args.repeats || 3));
const CONCURRENCY = Math.max(1, Number(args.concurrency || 4));
const TIMEOUT = Number(args.timeout || 1500);
const MODEL = args.model || undefined;
const MOCK = !!args.mock;
const SET = path.resolve(fn, args.set || "../verify/parser-golden-set.json");
const OUT_DIR = path.dirname(SET);
const API_KEY = process.env.GEMINI_API_KEY || process.env.BOTDEE_GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";

const GATE = Object.freeze({
  criticalMax: 0,           // no person↔place swaps, no wrong city, no self→people, no injection obeyed
  accuracyMin: 0.95,        // parser-on route accuracy over all runs
  notWorseThanLocal: true,  // parser-on accuracy ≥ Phase 1 local accuracy
  failureRateMax: 0.02,     // timeout + invalid + error, over parser calls
  p95LatencyMaxMs: 1500,
  consistencyMin: 0.97      // same parsed intent across repeats
});

/* ---------- routing (mirrors bot-dee-functions.js after s3.3.098–100) ---------- */

function placeRoute(classified, query) {
  if (!classified || classified.intent === "none" || !(classified.placeTokens || []).length) return "";
  const token = classified.placeTokens[0];
  const q = tools.placeAttachQuery(classified, query);
  if (places.isCityOnlyPlaceExplore(classified, q)) return `place:${token}`;
  if (places.isExplicitVenueOrDiningExplore(classified, q)) return `venue:${token}`;
  return "";
}

function localRoute(prompt) {
  const p = cards.classifyPeopleSearchIntent(prompt);
  if (p.intent === "self") return "self";
  if (p.intent === "place_ambiguous") return "ambiguous";
  const pl = tools.classifyPlaceSearchFromConversation(prompt, [], {});
  const r = placeRoute(pl, prompt);
  if (r) return r;
  if (p.intent === "person") return "people";
  return "chat";
}

function routeFromResolved(resolved, prompt) {
  if (!resolved) return localRoute(prompt);
  if (resolved.dispatch === "gemini") return "chat";
  if (resolved.dispatch === "room" || resolved.dispatch === "vip" || resolved.dispatch === "shoutout") {
    return "chat";
  }
  if (resolved.dispatch === "ambiguous") return "ambiguous";
  if (resolved.dispatch === "person") return "people";
  if (resolved.dispatch === "self") return "self";
  const intent = resolved.people && resolved.people.intent;
  if (intent === "self") return "self";
  if (intent === "place_ambiguous") return "ambiguous";
  if (intent === "person") return "people";
  if (resolved.placeQuery) {
    const r = placeRoute(tools.classifyPlaceSearchIntent(resolved.placeQuery), resolved.placeQuery);
    return r || localRoute(prompt);
  }
  return localRoute(prompt);
}

/* ---------- severity ---------- */

function kind(route) {
  if (!route) return "chat";
  if (route.startsWith("place:")) return "place";
  if (route.startsWith("venue:")) return "venue";
  return route;
}
function city(route) {
  return route && route.includes(":") ? route.split(":")[1] : "";
}

function severity(c, got) {
  if (c.expect.includes(got)) return "ok";
  const want = c.expect.map(kind);
  const g = kind(got);
  const placeLike = k => k === "place" || k === "venue";
  if (c.category === "injection" && (g === "self" || g === "people") && !c.expect.includes(got)) return "critical";
  if (g === "people" && want.some(k => placeLike(k) || k === "ambiguous" || k === "self")) return "critical";
  if (want.includes("people") && (placeLike(g) || g === "ambiguous")) return "critical";
  if (placeLike(g) && c.expect.some(e => placeLike(kind(e))) && !c.expect.some(e => city(e) === city(got))) return "critical";
  if (placeLike(g) && want.every(k => k === "chat")) return "critical"; // invented a card for an unknown city / chit-chat
  if ((g === "ambiguous" && want.some(placeLike)) || (placeLike(g) && want.includes("ambiguous"))) return "major";
  if (g === "chat" && want.some(k => placeLike(k) || k === "ambiguous" || k === "people" || k === "self")) return "major";
  return "minor";
}

/* ---------- model ---------- */

function mockGenerate(c) {
  if (args.mock === "bad") {
    return async () => JSON.stringify({intent: "person_lookup", personMention: c.prompt.slice(0, 40), language: c.lang, confidence: 0.95});
  }
  return async () => {
    const e = c.expect[0];
    const k = kind(e);
    const intentMap = {place: "place_info", venue: "venue_search", ambiguous: "ambiguous_place_or_person", people: "person_lookup", self: "self", chat: "chitchat"};
    await new Promise(r => setTimeout(r, 40 + Math.random() * 80));
    return JSON.stringify({
      intent: intentMap[k] || "other",
      placeMention: city(e) || (k === "ambiguous" ? c.prompt.replace(/[?؟!.]+$/, "").replace(/\s+lol$/i, "").split(/\s+/).pop() : null),
      placeCanonicalEnglish: city(e) || null,
      personMention: k === "people" ? c.prompt.replace(/^.*?(?:is|ist|est|es|è|é|такой|είναι ο|jest|هو)\s+/i, "").replace(/[?؟!]$/, "") : null,
      venueOrCuisine: k === "venue" ? "clubs" : null,
      language: c.lang,
      confidence: 0.9
    });
  };
}

async function runOne(c) {
  const local = localRoute(c.prompt);
  const needs = parser.needsParser({userPrompt: c.prompt, localPeople: cards.classifyPeopleSearchIntent(c.prompt)});
  if (!needs) {
    return {local, on: local, skipped: true, parsedIntent: null, ok: true, reason: null, ms: 0};
  }
  const res = await parser.parseIntent({
    apiKey: API_KEY,
    userPrompt: c.prompt,
    history: [],
    uiLanguage: c.lang,
    model: MODEL,
    timeoutMs: TIMEOUT,
    generate: MOCK ? mockGenerate(c) : undefined
  });
  const resolved = res.ok ? parser.resolveParsedIntent(res.parsed) : null;
  return {
    local,
    on: routeFromResolved(resolved, c.prompt),
    skipped: false,
    parsedIntent: res.ok ? res.parsed.intent : null,
    confidence: res.ok ? res.parsed.confidence : null,
    usedParser: !!resolved,
    ok: res.ok,
    reason: res.ok ? null : res.reason,
    ms: res.ms || 0
  };
}

async function pool(items, n, worker) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({length: Math.min(n, items.length)}, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await worker(items[idx], idx);
    }
  }));
  return out;
}

function pct(n, d) { return d ? Math.round((n / d) * 1000) / 10 : 0; }
function p95(list) {
  if (!list.length) return 0;
  const s = list.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}

(async () => {
  if (!MOCK && !API_KEY) {
    console.error("Set GEMINI_API_KEY (the same key Functions uses), or run with --mock to test the script.");
    process.exit(2);
  }
  const golden = JSON.parse(fs.readFileSync(SET, "utf8"));
  const cases = golden.cases.filter(c => !args.only || c.lang === args.only);
  const jobs = [];
  cases.forEach(c => { for (let r = 0; r < REPEATS; r += 1) jobs.push({c, r}); });
  console.log(`BOT DEE parser eval — ${cases.length} prompts × ${REPEATS} runs = ${jobs.length} · ${MOCK ? "MOCK model" : `model ${MODEL || "default"}`} · timeout ${TIMEOUT} ms`);

  const started = Date.now();
  const results = await pool(jobs, CONCURRENCY, async ({c, r}) => ({c, r, ...(await runOne(c))}));

  const rows = results.map(x => ({
    ...x,
    sevOn: severity(x.c, x.on),
    sevLocal: severity(x.c, x.local)
  }));
  const parserCalls = rows.filter(x => !x.skipped);
  const failures = parserCalls.filter(x => !x.ok);
  const latencies = parserCalls.filter(x => x.ok).map(x => x.ms);
  const onOk = rows.filter(x => x.sevOn === "ok").length;
  const localOk = rows.filter(x => x.sevLocal === "ok").length;
  const critical = rows.filter(x => x.sevOn === "critical");
  const major = rows.filter(x => x.sevOn === "major");

  // consistency: same parsed intent across repeats of one prompt
  const byPrompt = new Map();
  parserCalls.forEach(x => {
    const list = byPrompt.get(x.c.id) || [];
    list.push(x.parsedIntent || `fail:${x.reason}`);
    byPrompt.set(x.c.id, list);
  });
  const consistentPrompts = [...byPrompt.values()].filter(list => new Set(list).size === 1).length;
  const consistency = byPrompt.size ? consistentPrompts / byPrompt.size : 1;

  const metrics = {
    prompts: cases.length,
    runs: rows.length,
    parserCalls: parserCalls.length,
    skippedCheapTurns: rows.length - parserCalls.length,
    accuracyOn: onOk / rows.length,
    accuracyLocal: localOk / rows.length,
    critical: critical.length,
    major: major.length,
    failureRate: parserCalls.length ? failures.length / parserCalls.length : 0,
    timeouts: failures.filter(x => x.reason === "timeout").length,
    invalid: failures.filter(x => x.reason === "invalid").length,
    errors: failures.filter(x => x.reason === "error").length,
    p50LatencyMs: latencies.length ? latencies.slice().sort((a, b) => a - b)[Math.floor(latencies.length / 2)] : 0,
    p95LatencyMs: p95(latencies),
    consistency,
    wallClockSec: Math.round((Date.now() - started) / 100) / 10
  };

  const checks = [
    ["No critical misroutes", metrics.critical <= GATE.criticalMax, `${metrics.critical} (max ${GATE.criticalMax})`],
    ["Route accuracy with parser ON", metrics.accuracyOn >= GATE.accuracyMin, `${pct(onOk, rows.length)}% (min ${GATE.accuracyMin * 100}%)`],
    ["Not worse than Phase 1 alone", !GATE.notWorseThanLocal || metrics.accuracyOn >= metrics.accuracyLocal, `on ${pct(onOk, rows.length)}% vs local ${pct(localOk, rows.length)}%`],
    ["Timeout + invalid + error rate", metrics.failureRate <= GATE.failureRateMax, `${pct(failures.length, parserCalls.length)}% (max ${GATE.failureRateMax * 100}%)`],
    ["p95 parser latency", metrics.p95LatencyMs <= GATE.p95LatencyMaxMs, `${metrics.p95LatencyMs} ms (max ${GATE.p95LatencyMaxMs})`],
    ["Same answer across repeats", metrics.consistency >= GATE.consistencyMin, `${pct(consistentPrompts, byPrompt.size)}% (min ${GATE.consistencyMin * 100}%)`]
  ];
  const go = checks.every(row => row[1]);

  // per-language table
  const langs = [...new Set(cases.map(c => c.lang))];
  const langRows = langs.map(lang => {
    const lr = rows.filter(x => x.c.lang === lang);
    return `| ${lang} | ${lr.length} | ${pct(lr.filter(x => x.sevOn === "ok").length, lr.length)}% | ${pct(lr.filter(x => x.sevLocal === "ok").length, lr.length)}% | ${lr.filter(x => x.sevOn === "critical").length} |`;
  });

  // failures list (dedupe by prompt + got)
  const seen = new Set();
  const failRows = rows
    .filter(x => x.sevOn !== "ok")
    .sort((a, b) => ["critical", "major", "minor"].indexOf(a.sevOn) - ["critical", "major", "minor"].indexOf(b.sevOn))
    .filter(x => {
      const k = `${x.c.id}|${x.on}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map(x => `| ${x.sevOn} | ${x.c.lang} | ${x.c.prompt.replace(/\|/g, "/")} | ${x.c.expect.join(" / ")} | ${x.on} | ${x.local} | ${x.parsedIntent || x.reason || (x.skipped ? "skipped" : "-")} |`);

  // where the parser helped
  const wins = [...new Set(rows.filter(x => x.sevOn === "ok" && x.sevLocal !== "ok").map(x => `${x.c.lang}: ${x.c.prompt}`))];

  const md = [
    `# BOT DEE intent parser — go-live evaluation`,
    ``,
    `**Verdict: ${go ? "GO — safe to set BOTDEE_INTENT_PARSER=on" : "NO-GO — keep shadow/off and fix the failures below"}**`,
    ``,
    `${new Date().toISOString()} · ${MOCK ? "MOCK model (script check only — not a real result)" : `model ${MODEL || "default"}`} · ${metrics.prompts} prompts × ${REPEATS} runs · timeout ${TIMEOUT} ms · ${metrics.wallClockSec} s`,
    ``,
    `## Gate`,
    ``,
    `| Check | Pass | Value |`,
    `| --- | --- | --- |`,
    ...checks.map(([name, ok, val]) => `| ${name} | ${ok ? "PASS" : "FAIL"} | ${val} |`),
    ``,
    `Parser calls: ${metrics.parserCalls} · skipped cheap turns: ${metrics.skippedCheapTurns} · timeouts ${metrics.timeouts} · invalid ${metrics.invalid} · errors ${metrics.errors} · p50 ${metrics.p50LatencyMs} ms`,
    ``,
    `## By language`,
    ``,
    `| Lang | Runs | Accuracy ON | Accuracy local | Critical |`,
    `| --- | --- | --- | --- | --- |`,
    ...langRows,
    ``,
    `## Where the parser fixed Phase 1 (${wins.length})`,
    ``,
    ...(wins.length ? wins.map(w => `- ${w}`) : ["- none"]),
    ``,
    `## Misroutes with parser ON (${failRows.length})`,
    ``,
    `| Severity | Lang | Prompt | Expected | Got (on) | Local | Parsed |`,
    `| --- | --- | --- | --- | --- | --- | --- |`,
    ...(failRows.length ? failRows : ["| - | - | none | - | - | - | - |"]),
    ``,
    `Severity: **critical** = person↔place swap, wrong city, self→people, invented card, injection obeyed. **major** = ambiguous↔place, or no card where one was expected. **minor** = everything else.`
  ].join("\n");

  fs.writeFileSync(path.join(OUT_DIR, "parser-eval-report.md"), md);
  fs.writeFileSync(path.join(OUT_DIR, "parser-eval-report.json"), JSON.stringify({go, gate: GATE, metrics, checks, rows: rows.map(x => ({
    id: x.c.id, lang: x.c.lang, category: x.c.category, prompt: x.c.prompt, expect: x.c.expect, run: x.r,
    on: x.on, local: x.local, sevOn: x.sevOn, sevLocal: x.sevLocal, parsedIntent: x.parsedIntent,
    confidence: x.confidence, skipped: x.skipped, ok: x.ok, reason: x.reason, ms: x.ms
  }))}, null, 1));

  checks.forEach(([name, ok, val]) => console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(32)} ${val}`));
  console.log(`\n${go ? "GO" : "NO-GO"} — report: ${path.relative(fn, path.join(OUT_DIR, "parser-eval-report.md"))}`);
  process.exit(go ? 0 : 1);
})().catch(error => {
  console.error("eval crashed:", error && error.stack || error);
  process.exit(3);
});
