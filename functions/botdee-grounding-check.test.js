"use strict";
// s3.6.026: the owner-only BOT DEE grounding check (callable + Master Admin button + shared runner).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./botdee-grounding-check-core");

const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const reply = text => ({candidates: [{content: {parts: [{text}]}}]});
const SET = {
  defaults: {now: "2026-12-27T02:30:00Z", local: {zone: "America/New_York"}},
  questions: [
    {id: "a", ask: "Who is the president?", facts: ["The president is Ada. [as of 2026-12-20]"], mustInclude: ["Ada"]},
    {id: "b", ask: "What day is it?", mustInclude: ["Saturday"], mustNotInclude: ["Sunday"]},
    {id: "c", ask: "Is there a club tonight?", tools: false, manual: true, note: "needs the live web path"},
    {id: "d", ask: "Hi", mustInclude: ["hello"]}
  ]
};

test("check reports each missing and each forbidden pattern, case-insensitively", () => {
  assert.deepEqual(core.check({mustInclude: ["Ada"]}, "ada is president"), []);
  assert.deepEqual(core.check({mustInclude: ["Ada"]}, "nobody"), ["missing /Ada/"]);
  assert.deepEqual(core.check({mustNotInclude: ["Sunday"]}, "It is SUNDAY"), ["contains /Sunday/"]);
  assert.deepEqual(core.check({}, ""), []);
});

test("systemFor uses the question's own facts when it has them, else the owner's saved facts, at the question's clock", () => {
  const own = core.systemFor(SET.questions[0], SET, {facts: ["Saved fact."]});
  assert.match(own, /The president is Ada/);
  assert.doesNotMatch(own, /Saved fact/);
  const live = core.systemFor(SET.questions[1], SET, {facts: ["Saved fact."]});
  assert.match(live, /Saved fact\./);
  assert.match(live, /Saturday, December 26, 2026, 21:30 \(America\/New_York\)/);
  assert.match(core.systemFor({...SET.questions[1], local: null}, SET, null), /CURRENT DATE AND TIME/);
});

test("runChecks asks only the non-manual questions, lists the manual ones, and counts passes", async () => {
  const asked = [];
  const ai = {models: {generateContent: async req => {
    asked.push(req.contents[0].parts[0].text);
    assert.equal(req.config.temperature, 0.2);
    assert.match(req.config.systemInstruction, /CURRENT FACTS|CURRENT DATE AND TIME/);
    return reply(req.contents[0].parts[0].text === "Who is the president?" ? "Ada." : req.contents[0].parts[0].text === "What day is it?" ? "It is Sunday" : "hello there");
  }}};
  const out = await core.runChecks({ai, set: SET});
  assert.deepEqual(asked.sort(), ["Hi", "What day is it?", "Who is the president?"]);
  assert.equal(out.ran, 3);
  assert.equal(out.passed, 2);
  assert.equal(out.notRun, 0);
  assert.deepEqual(out.manual, [{id: "c", ask: "Is there a club tonight?", note: "needs the live web path"}]);
  assert.deepEqual(out.results.map(r => r.id), ["a", "b", "d"], "results keep the question order");
  const b = out.results.find(r => r.id === "b");
  assert.equal(b.ok, false);
  assert.deepEqual(b.problems, ["missing /Saturday/", "contains /Sunday/"]);
  assert.ok(b.answer.length <= core.ANSWER_PREVIEW_CHARS);
});

test("one failing Gemini call is reported for that question and does not hide the others", async () => {
  const ai = {models: {generateContent: async req => {
    if (req.contents[0].parts[0].text === "Hi") throw new Error("503 unavailable");
    return reply("Ada Saturday");
  }}};
  const out = await core.runChecks({ai, set: SET});
  assert.equal(out.ran, 3);
  const d = out.results.find(r => r.id === "d");
  assert.equal(d.ok, false);
  assert.equal(d.error, true);
  assert.match(d.problems[0], /^no answer \(503 unavailable\)$/);
  assert.equal(out.results.filter(r => r.ok).length, 2);
});

test("a hung call times out, and a spent total budget leaves questions as 'not run'", async () => {
  const hang = {models: {generateContent: () => new Promise(() => {})}};
  const slow = await core.runChecks({ai: hang, set: SET, perQuestionMs: 20});
  assert.equal(slow.ran, 3);
  assert.ok(slow.results.every(r => /timed out/.test(r.problems[0])));
  let clock = 0;
  const ai = {models: {generateContent: async () => { clock += 100; return reply("Ada Saturday hello"); }}};
  const out = await core.runChecks({ai, set: SET, concurrency: 1, totalMs: 150, now: () => clock});
  assert.equal(out.ran + out.notRun, 3);
  assert.ok(out.notRun >= 1, "stopped starting new questions after the budget");
});

test("no more than the allowed number of calls run at once, and 'only' narrows the set", async () => {
  let active = 0;
  let peak = 0;
  const ai = {models: {generateContent: async () => {
    active += 1; peak = Math.max(peak, active);
    await new Promise(r => setTimeout(r, 10));
    active -= 1;
    return reply("Ada Saturday hello");
  }}};
  const many = {defaults: SET.defaults, questions: Array.from({length: 10}, (_, i) => ({id: `q${i}`, ask: `q${i}`}))};
  const out = await core.runChecks({ai, set: many, concurrency: 3});
  assert.equal(out.ran, 10);
  assert.ok(peak <= 3 && peak >= 2, `peak ${peak}`);
  const one = await core.runChecks({ai, set: many, only: ["q4"]});
  assert.deepEqual(one.results.map(r => r.id), ["q4"]);
});

test("the shipped question set loads from functions/, and every non-manual question has a check", () => {
  assert.ok(core.QUESTION_SET.questions.length >= 30);
  assert.equal(fs.existsSync(path.join(__dirname, "..", "docs", "botdee-grounding-questions.json")), false, "moved, not copied");
  for (const q of core.QUESTION_SET.questions.filter(x => !x.manual)) {
    assert.ok((q.mustInclude || []).length + (q.mustNotInclude || []).length > 0, `${q.id} has a check`);
  }
});

test("the callable is owner-only, needs SOS2FA, runs one at a time, has no pause between runs and stores and logs no answers", () => {
  const src = read("functions/bot-dee-functions.js");
  const start = src.indexOf("exports.runBotDeeGroundingCheck");
  const body = src.slice(start, src.indexOf("\n});", start));
  assert.match(body, /isServerAdminAuth\(request\.auth\)/);
  assert.match(body, /await assertSos2faSession\(request\)/);
  assert.match(body, /secrets: \[GEMINI_API_KEY\]/);
  assert.match(body, /timeoutSeconds: 300/);
  assert.match(body, /groundingCheckBusy/);
  assert.doesNotMatch(body, /resource-exhausted|GROUNDING_CHECK_PAUSE_MS/);
  assert.match(body, /finally \{\s*groundingCheckBusy = false;/);
  assert.match(body, /console\.log\("botdee\.grounding_check", \{ran: out\.ran, passed: out\.passed, notRun: out\.notRun\}\)/);
  assert.doesNotMatch(body, /\.set\(|\.add\(|\.update\(|writeFile|FieldValue/, "stores nothing");
  assert.doesNotMatch(body, /console\.(log|error|warn)\([^)]*(answer|results|ask)/, "no answers or questions in logs");
  assert.match(core.runChecks.toString(), /slice\(0, ANSWER_PREVIEW_CHARS\)/);
});

test("the callable is in every BOT DEE deploy subset, so a [firebase-deploy-botdee] merge ships it", () => {
  const ci = read(".github/workflows/functions-ci.yml");
  assert.equal((ci.match(/runBotDeeGroundingCheck \\/g) || []).length, 2);
});

test("Master Admin: one button, in the existing row, labelled in 11 languages; the result is built as text only", () => {
  const html = read("master-admin.html");
  assert.equal((html.match(/id="botDeeGroundingCheck"/g) || []).length, 1);
  assert.match(html, /id="botDeeCurrentFactsReload"[\s\S]{0,200}id="botDeeGroundingCheck"[\s\S]{0,400}<\/p>/);
  assert.equal((read("floqr-i18n.js").match(/"master\.botDeeGroundingCheck": "/g) || []).length, 11);
  const script = read("master-feature-services.js");
  const render = script.slice(script.indexOf("function renderGroundingResult"), script.indexOf("async function runBotDeeGroundingCheck"));
  assert.match(render, /textContent/);
  assert.doesNotMatch(render, /innerHTML|insertAdjacentHTML/);
  assert.match(script, /httpsCallable\("runBotDeeGroundingCheck", \{timeout: 295000\}\)/);
  assert.match(script, /if \(groundingRunning\) return;/);
});

test("the command line runner and the callable share one module", () => {
  const eval_ = read("scripts/botdee-grounding-eval.js");
  assert.match(eval_, /botdee-grounding-check-core/);
  assert.match(eval_, /runChecks/);
  assert.strictEqual(require("../scripts/botdee-grounding-eval.js").check, core.check);
});
