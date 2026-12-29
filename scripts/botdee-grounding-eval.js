#!/usr/bin/env node
"use strict";
// s3.6.022 / s3.6.026: run the BOT DEE grounding question set (functions/botdee-grounding-questions.json) against Gemini with
// the real system prompt and a fixed clock, and report which answers break a rule.
//   GEMINI_API_KEY=... node scripts/botdee-grounding-eval.js [--facts-file facts.json] [--only id,id]
// The owner can run the same check without a key on their machine: Master Admin → Features → BOT DEE → Knowledge →
// Test grounding (callable runBotDeeGroundingCheck). Both use functions/botdee-grounding-check-core.js.
// No tools are offered, so it tests the prompt rules, not the tools. Questions marked manual are listed, not run.
// Nothing is stored. Exit code: 0 all pass, 1 a check failed, 2 no key.
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const core = require(path.join(root, "functions", "botdee-grounding-check-core"));

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : "";
}

async function main() {
  const key = String(process.env.GEMINI_API_KEY || "").trim();
  if (!key) {
    console.error("Set GEMINI_API_KEY to run the grounding questions.");
    process.exit(2);
  }
  const {GoogleGenAI} = require(path.join(root, "functions", "node_modules", "@google", "genai"));
  const liveFactsRow = arg("--facts-file") ? JSON.parse(fs.readFileSync(arg("--facts-file"), "utf8")) : null;
  const only = arg("--only") ? arg("--only").split(",") : null;
  const out = await core.runChecks({ai: new GoogleGenAI({apiKey: key}), liveFactsRow, only});
  out.manual.forEach(m => console.log(`MANUAL  ${m.id}: ${m.ask}  (${m.note})`));
  out.results.forEach(r => console.log(`${r.ok ? "ok  " : "FAIL"}  ${r.id}${r.ok ? "" : `: ${r.problems.join("; ")}\n      answer: ${r.answer}`}`));
  console.log(`\n${out.passed}/${out.ran} passed${out.notRun ? `, ${out.notRun} not run (time ran out)` : ""}`);
  process.exit(out.passed === out.ran && !out.notRun ? 0 : 1);
}

if (require.main === module) main().catch(err => { console.error(err?.message || err); process.exit(1); });
module.exports = {check: core.check};
