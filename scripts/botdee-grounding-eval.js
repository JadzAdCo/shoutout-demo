#!/usr/bin/env node
"use strict";
// s3.6.022: run the BOT DEE grounding question set (docs/botdee-grounding-questions.json) against Gemini with the real
// system prompt and a fixed clock, and report which answers break a rule. Run it before a BOT DEE deploy:
//   GEMINI_API_KEY=... node scripts/botdee-grounding-eval.js [--facts-file facts.json] [--only id,id]
// Uses the prompt pieces BOT DEE uses (bot-dee-core system instruction + current-facts grounding). No tools are offered,
// so it tests the prompt rules, not the tools. Questions marked manual need the live web path and are listed, not run.
// Nothing is stored. Exit code: 0 all pass, 1 a check failed, 2 no key.
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const bot = require(path.join(root, "functions", "bot-dee-core"));
const facts = require(path.join(root, "functions", "botdee-current-facts-core"));

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : "";
}

/** One answer against one question's checks. Pure, used by the tests too. */
function check(question, answer) {
  const text = String(answer || "");
  const problems = [];
  for (const re of question.mustInclude || []) {
    if (!new RegExp(re, "i").test(text)) problems.push(`missing /${re}/`);
  }
  for (const re of question.mustNotInclude || []) {
    if (new RegExp(re, "i").test(text)) problems.push(`contains /${re}/`);
  }
  return problems;
}

async function main() {
  const key = String(process.env.GEMINI_API_KEY || "").trim();
  if (!key) {
    console.error("Set GEMINI_API_KEY to run the grounding questions.");
    process.exit(2);
  }
  const {GoogleGenAI} = require(path.join(root, "functions", "node_modules", "@google", "genai"));
  const ai = new GoogleGenAI({apiKey: key});
  const set = JSON.parse(fs.readFileSync(path.join(root, "docs", "botdee-grounding-questions.json"), "utf8"));
  const row = arg("--facts-file") ? JSON.parse(fs.readFileSync(arg("--facts-file"), "utf8")) : null;
  const only = arg("--only") ? new Set(arg("--only").split(",")) : null;
  let failed = 0;
  let ran = 0;
  for (const q of set.questions) {
    if (only && !only.has(q.id)) continue;
    if (q.manual) { console.log(`MANUAL  ${q.id}: ${q.ask}  (${q.note || ""})`); continue; }
    const now = Date.parse(q.now || set.defaults.now);
    const local = q.local === null ? null : q.local || set.defaults.local;
    const factsRow = Array.isArray(q.facts) ? {facts: q.facts} : row;
    const system = [bot.systemInstruction("patron", "en", null, null), facts.groundingInstruction(factsRow, now, local)].join("\n\n");
    const reply = await ai.models.generateContent({
      model: bot.TEXT_MODEL,
      contents: [{role: "user", parts: [{text: q.ask}]}],
      config: {systemInstruction: system, temperature: 0.2}
    });
    const text = (reply?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("");
    const problems = check(q, text);
    ran += 1;
    if (problems.length) failed += 1;
    console.log(`${problems.length ? "FAIL" : "ok  "}  ${q.id}${problems.length ? `: ${problems.join("; ")}\n      answer: ${text.replace(/\s+/g, " ").slice(0, 240)}` : ""}`);
  }
  console.log(`\n${ran - failed}/${ran} passed`);
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main().catch(err => { console.error(err?.message || err); process.exit(1); });
module.exports = {check};
