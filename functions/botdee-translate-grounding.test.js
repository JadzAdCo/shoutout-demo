/* s3.5.025 (ADR 0019): BOT DEE in the Translate chat is grounded like its other sessions, but plain text only. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const grounding = require("./botdee-translate-grounding");
const persona = require("./botdee-persona-core");
const guard = require("./botdee-privilege-guard");
const tr = require("./translate-core");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("grounding carries the shared character, identity, founder profile, privilege guard and published knowledge", () => {
  const text = grounding.groundingFor({question: "who are you?"});
  for (const part of [persona.CHARACTER_LINE, persona.TONE_LINE, persona.IDENTITY_LINE, guard.PRIVILEGE_SYSTEM_INSTRUCTION]) assert.ok(text.includes(part));
  assert.match(text, /WHO IS BOT DEE \/ FOUNDER/);
  assert.match(text, /WHAT YOU KNOW ABOUT YOURSELF AND FLOQR/);
  assert.ok(text.indexOf("WHAT YOU KNOW") < text.indexOf("TEXT ONLY"), "knowledge first, the text-only rule last");
});

test("grounding is text only: no tools, cards, links, bookings; only approved knowledge", () => {
  const text = grounding.groundingFor({});
  assert.match(text, /TEXT ONLY/);
  assert.match(text, /Never use or mention SMART cards/);
  assert.match(text, /main BOT DEE chat/);
  const approved = {about: {approved: {aboutBOTDEE_en: "Approved about text."}}};
  assert.match(grounding.knowledgeBlock(approved, "en"), /Approved about text\./);
  assert.ok(grounding.knowledgeBlock({}, "en").length <= grounding.MAX_KNOWLEDGE_CHARS);
});

test("the reply prompt puts the grounding first and asks for plain text", () => {
  const prompt = tr.botReplyPrompt({grounding: "GROUNDING-X", question: "hi", targets: ["en"], askerName: "Don"});
  assert.ok(prompt.startsWith("GROUNDING-X"));
  assert.match(prompt, /Plain text only/);
});

test("translateBotDeeIdea grounds every reply and the sessions share one persona file", () => {
  const fn = read("functions/translate-functions.js");
  const block = fn.slice(fn.indexOf("exports.translateBotDeeIdea"), fn.indexOf("exports.updateTranslateMember"));
  assert.match(block, /botdee-translate-grounding"\)\.groundingFor/);
  assert.ok(block.indexOf("groundingFor") < block.indexOf("askJson"));
  assert.doesNotMatch(block, /tools:|functionDeclarations|googleSearch/, "no tools, no search");
  const core = read("functions/bot-dee-core.js");
  assert.match(core, /require\("\.\/botdee-persona-core"\)/);
  assert.match(core, /\n    CHARACTER_LINE,\n    TONE_LINE,\n/);
});

test("My Privacy wording: the checkbox sits in a tile and reads Allow Bot Dee to join private chat", () => {
  const html = read("patron-portal.html");
  assert.match(html, /<div class="privacy-datapoint-grid">\s*<label class="consent-checkbox"><input id="privacyBotDeeChat"/);
  assert.match(html, /data-i18n="pp\.botDeeChat\.label">Allow Bot Dee to join private chat</);
  assert.match(read("translate-app.js"), /Turn on “Allow Bot Dee to join private chat” in My Privacy/);
});
