"use strict";
// s3.6.026: the BOT DEE grounding check. Runs the fixed question set (botdee-grounding-questions.json) against Gemini with
// the real system prompt pieces and a fixed clock, and reports which answers break a rule. Used by the owner-only callable
// runBotDeeGroundingCheck (Master Admin → Features → BOT DEE → Knowledge → Test grounding) and by
// scripts/botdee-grounding-eval.js. Pure helpers plus one runner that takes the Gemini client as an argument, so the tests
// run it with a fake. Nothing is stored and nothing is logged here (ADR 0045, "Grounding check").
const bot = require("./bot-dee-core");
const facts = require("./botdee-current-facts-core");
const QUESTION_SET = require("./botdee-grounding-questions.json");

const DEFAULT_CONCURRENCY = 4;
const PER_QUESTION_MS = 40 * 1000;
const TOTAL_MS = 240 * 1000;
const ANSWER_PREVIEW_CHARS = 240;

/** One answer against one question's checks. Returns the list of problems (empty = pass). */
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

/** The system instruction for one question: the real BOT DEE instruction plus the real grounding block, at the question's clock. */
function systemFor(question, set = QUESTION_SET, liveFactsRow = null) {
  const now = Date.parse(question.now || set.defaults.now);
  const local = question.local === null ? null : question.local || set.defaults.local;
  const factsRow = Array.isArray(question.facts) ? {facts: question.facts} : liveFactsRow;
  return [bot.systemInstruction("patron", "en", null, null), facts.groundingInstruction(factsRow, now, local)].join("\n\n");
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    Promise.resolve(promise).finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timed out")), ms); })
  ]);
}

/**
 * Run the set. `ai` is a Gemini client (`ai.models.generateContent`). `liveFactsRow` is the owner's saved facts row, used by
 * questions that do not carry their own facts. Returns {results, manual, ran, passed, notRun}. Never throws for one bad call:
 * that question is reported as an error, so one failure cannot hide the others.
 */
async function runChecks({ai, set = QUESTION_SET, liveFactsRow = null, only = null, concurrency = DEFAULT_CONCURRENCY, perQuestionMs = PER_QUESTION_MS, totalMs = TOTAL_MS, now = Date.now}) {
  const wanted = Array.isArray(only) && only.length ? new Set(only.map(String)) : null;
  const picked = set.questions.filter(q => !wanted || wanted.has(q.id));
  const manual = picked.filter(q => q.manual).map(q => ({id: q.id, ask: q.ask, note: q.note || ""}));
  const queue = picked.filter(q => !q.manual);
  const results = new Array(queue.length);
  const started = now();
  let next = 0;
  async function worker() {
    while (next < queue.length) {
      const i = next;
      next += 1;
      if (now() - started > totalMs) return;
      const q = queue[i];
      try {
        const reply = await withTimeout(ai.models.generateContent({
          model: bot.TEXT_MODEL,
          contents: [{role: "user", parts: [{text: q.ask}]}],
          config: {systemInstruction: systemFor(q, set, liveFactsRow), temperature: 0.2}
        }), perQuestionMs);
        const text = (reply?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("");
        const problems = check(q, text);
        results[i] = {id: q.id, ask: q.ask, ok: problems.length === 0, problems, answer: text.replace(/\s+/g, " ").slice(0, ANSWER_PREVIEW_CHARS)};
      } catch (error) {
        results[i] = {id: q.id, ask: q.ask, ok: false, problems: [`no answer (${String(error?.message || "error").slice(0, 80)})`], answer: "", error: true};
      }
    }
  }
  await Promise.all(Array.from({length: Math.max(1, Math.min(concurrency, queue.length || 1))}, worker));
  const done = results.filter(Boolean);
  return {
    results: done,
    manual,
    ran: done.length,
    passed: done.filter(r => r.ok).length,
    notRun: queue.length - done.length
  };
}

module.exports = {check, systemFor, runChecks, QUESTION_SET, DEFAULT_CONCURRENCY, PER_QUESTION_MS, TOTAL_MS, ANSWER_PREVIEW_CHARS};
