/* BOT DEE queue (s3.6.032): typing while BOT DEE answers behaves like speaking. Shared rules, recap callable, typed wiring. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const queue = require("./botdee-queue-core");
const voice = require("./botdee-voice-core");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("one rule for voice and typing: the voice instruction and the recap call share the same wording", () => {
  const voiceText = voice.voiceSystemInstruction({lang: "en", mode: "private"});
  const recapText = queue.recapSystemInstruction("English");
  for (const line of [queue.HOLD_LINE_EN, queue.OPENINGS.asked, queue.OPENINGS.lookingFor, queue.OPENINGS.stated]) {
    assert.ok(voiceText.includes(line), `voice has: ${line}`);
  }
  for (const line of [queue.OPENINGS.asked, queue.OPENINGS.lookingFor, queue.OPENINGS.stated]) {
    assert.ok(recapText.includes(line), `typed recap has: ${line}`);
  }
  assert.match(recapText, /never word for word/);
  assert.match(recapText, /natural phrasing a native speaker/);
  assert.match(recapText, /Do not answer it yet/);
  assert.match(recapText, /Reply in English/);
});

test("queued text is cleaned and kept to one chat message in size", () => {
  assert.deepEqual(queue.cleanQueued(["  a   b ", "", null, "c"]), ["a b", "c"]);
  assert.deepEqual(queue.cleanQueued("nope"), []);
  const big = queue.cleanQueued(["x".repeat(1500), "y".repeat(1500)]);
  assert.equal(big.join("").length, queue.MAX_QUEUED_CHARS);
});

test("recapBotDeeQueued: signed in, botDee access, no routing, nothing stored or logged, deployed with the BOT DEE tag", () => {
  const src = read("functions/bot-dee-functions.js");
  const body = src.slice(src.indexOf("exports.recapBotDeeQueued"), src.indexOf("exports.executeBotSession"));
  assert.match(body, /unauthenticated/);
  assert.match(body, /assertFeatureAccess\(request\.auth, "botDee"/);
  assert.match(body, /botdee-queue-core/);
  assert.doesNotMatch(body, /runGeminiSession|persistUserTurn|collection\(|\.set\(/, "no routing and no storage");
  assert.doesNotMatch(body, /console\.(warn|log)\([^)]*queued/, "the patron's words are never logged");
  const ci = read(".github/workflows/functions-ci.yml");
  assert.equal((ci.match(/recapBotDeeQueued/g) || []).length, 2, "both BOT DEE subset lists");
});

test("typed chat: the box stays open while answering, text is queued, one hold line, then the recap", () => {
  const src = read("bot-dee-chat.js");
  assert.match(src, /setBusy\(true, true\);\s*\n\s*setStatus\(t\("botdee\.chatThinking"/);
  assert.match(src, /answerInFlight && !restoreInFlight\) return queueWhileAnswering\(raw\)/);
  assert.match(src, /if \(!queuedHoldShown\)/, "hold line once per batch");
  assert.match(src, /recapBotDeeQueued/);
  assert.match(src, /if \(queuedAnswerText\) text = queuedAnswerText;/, "a yes sends the queued words as the real question");
  assert.match(src, /answerInFlight\) return;\s*\n\s*form\?\.requestSubmit|!answerInFlight\) return;/, "Enter queues instead of being ignored");
  assert.match(src, /isQueueYes,/);
});

test("typed chat: a yes in the patron's language (and only a yes) confirms the queued question", () => {
  const src = read("bot-dee-chat.js");
  const code = `${src.match(/const QUEUE_YES = [^\n]+/)[0]}\n${src.match(/function isQueueYes[\s\S]*?\n  }\n/)[0]}\nthis.fn = isQueueYes;`;
  const box = {};
  vm.runInNewContext(code, box);
  for (const yes of ["yes", "Yes!", "yeah", "sure", "go ahead", "oui", "Ja, bitte", "sí", "claro", "graag", "да", "sì", "sim", "ναι", "tak", "نعم"]) {
    assert.equal(box.fn(yes), true, yes);
  }
  for (const no of ["no", "nein", "never mind", "who is the president", "yes but what about vegas", "", "non"]) {
    assert.equal(box.fn(no), false, no);
  }
});

test("hold line and recap fallback exist in all 11 languages and are not copies of English", () => {
  const i18n = read("floqr-i18n.js");
  for (const key of ["botdee.queueHold", "botdee.queueRecapFallback"]) {
    const rows = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": ("(?:[^"\\\\]|\\\\.)*")`, "g"))].map(m => JSON.parse(m[1]));
    assert.equal(rows.length, 11, key);
    assert.equal(new Set(rows).size, 11, `${key}: eleven different texts`);
  }
});
