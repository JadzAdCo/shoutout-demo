/* s3.5.055: Gemini gets today's date; BOT DEE answers current facts from the owner's list. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const facts = require("./botdee-current-facts-core");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("built-in facts name the US president until the owner saves a list", () => {
  const row = facts.normalizeFacts(null);
  assert.equal(row.isDefault, true);
  assert.match(row.facts.join(" "), /President of the United States is Donald J\. Trump/);
  assert.deepEqual(facts.normalizeFacts({facts: ["  - One fact  "]}), {facts: ["One fact"], isDefault: false});
  assert.equal(facts.normalizeFacts({facts: []}).isDefault, true);
});

test("editor validation: one per line, at least one, limits enforced", () => {
  assert.deepEqual(facts.validateEdit("A\n\n• B\n"), {ok: true, facts: ["A", "B"]});
  assert.equal(facts.validateEdit("  ").error, "facts_empty");
  assert.equal(facts.validateEdit(Array.from({length: facts.MAX_FACTS + 1}, (_, i) => `f${i}`)).error, "facts_too_many");
  assert.equal(facts.validateEdit("x".repeat(facts.MAX_FACT_CHARS + 1)).error, "fact_too_long");
});

test("clock line carries the server date; facts block tells Gemini to answer from the list", () => {
  const line = facts.clockLine(Date.parse("2026-12-20T15:04:00Z"));
  assert.match(line, /Sunday, December 20, 2026, 15:04 UTC/);
  assert.match(line, /ISO 2026-12-20/);
  const block = facts.groundingInstruction({facts: ["The sky is blue."]}, Date.parse("2026-12-20T15:04:00Z"));
  assert.match(block, /CURRENT DATE AND TIME/);
  assert.match(block, /• The sky is blue\./);
  assert.match(block, /do not search the web/);
});

test("every Gemini path that talks to patrons or reads dated pages gets the date", () => {
  const fn = read("functions/bot-dee-functions.js");
  assert.match(fn, /const groundingLine = currentFacts\.groundingInstruction\(await loadCurrentFacts\(\), Date\.now\(\), localNow\)/);
  assert.match(fn, /bot\.systemInstruction\(role, lang, allowed, personalization\),\n\s+groundingLine,/);
  assert.match(fn, /exports\.getBotDeeCurrentFacts = onCall/);
  assert.match(fn, /exports\.setBotDeeCurrentFacts = onCall/);
  assert.match(fn, /assertSos2faSession\(request\);[\s\S]{0,400}currentFacts\.validateEdit/);
  assert.match(read("functions/botdee-web-functions.js"), /botdee-current-facts-core"\)\.webGroundingInstruction\(factsRow, Date\.now\(\), localNow\)/);
  assert.match(read("functions/botdee-voice-core.js"), /botdee-current-facts-core"\)\.clockLine\(\)/);
  assert.match(read("functions/ai-discovery-functions.js"), /systemInstruction:\{parts:\[\{text:require\("\.\/botdee-current-facts-core"\)\.clockLine\(\)\}\]\}/);
  assert.match(require("./discovery-gemini-extract").buildPrompt({nowMs: Date.parse("2026-12-20T00:00:00Z")}), /Today \(server clock, UTC\): 2026-12-20/);
  const voice = require("./botdee-voice-core");
  assert.match(voice.voiceSystemInstruction({lang: "en"}), /CURRENT DATE AND TIME/);
});

test("Current facts admin card, callables exported and deployed with the BOT DEE subset", () => {
  const index = read("functions/index.js");
  assert.match(index, /getBotDeeCurrentFacts:/);
  assert.match(index, /setBotDeeCurrentFacts:/);
  const ci = read(".github/workflows/functions-ci.yml");
  assert.match(ci, /getBotDeeCurrentFacts \\\n\s+setBotDeeCurrentFacts \\/);
  const html = read("master-admin.html");
  assert.match(html, /data-botdee-page="knowledge"[\s\S]{0,200}help-botdee-current-facts/);
  assert.match(html, /id="botDeeCurrentFacts"/);
  const ui = read("master-feature-services.js");
  assert.match(ui, /call\("getBotDeeCurrentFacts"/);
  assert.match(ui, /call\("setBotDeeCurrentFacts", \{facts, reason\}\)/);
});

test("s3.5.056: a full deploy also creates the Current facts callables (functions:list cannot see new names)", () => {
  const ci = read(".github/workflows/functions-ci.yml");
  const fullList = ci.slice(ci.indexOf('if [ "$SUBSET" = "0" ]; then'));
  const loop = fullList.slice(fullList.indexOf("for f in \\"), fullList.indexOf("; do"));
  for (const name of ["getBotDeeCurrentFacts", "setBotDeeCurrentFacts"]) {
    assert.match(loop, new RegExp(`\\b${name} \\\\`), `${name} missing from the full-deploy first-time list`);
  }
});
