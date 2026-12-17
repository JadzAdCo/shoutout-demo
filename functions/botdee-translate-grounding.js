/* BOT DEE in the Translate chat: grounding (s3.5.025, ADR 0019). Pure, no I/O.
 *
 * The same grounding the other BOT DEE sessions have (executeBotSession): the shared character, tone and identity
 * lines (botdee-persona-core), the founder profile ("who is BOT DEE"), the privilege guard, the owner-approved published
 * knowledge about BOT DEE and FloqR, and the patron's slang. The one difference: a Translate chat is read by everyone
 * in the room as plain text, so nothing here lets BOT DEE use a tool or invoke a SMART card (Place, People, Room,
 * Features cards), a link, a booking or a payment. */
"use strict";

const persona = require("./botdee-persona-core");
const whoami = require("./botdee-whoami-core");
const knowledge = require("./botdee-knowledge-core");
const guard = require("./botdee-privilege-guard");
const style = require("./botdee-style-core");
const lexicon = require("./botdee-lexicon-core");

const MAX_KNOWLEDGE_CHARS = 2400;

const TEXT_ONLY = [
  "THIS IS A TRANSLATE CHAT, TEXT ONLY: everyone in the room reads your answer as plain text.",
  "Never use or mention SMART cards (Place, People, Room, Features or any other card), navigation or product cards, buttons, links, people or venue lookups, bookings, payments or any tool, and never say a card or link is attached.",
  "If someone asks for one of those (a VIP table, a ShoutOut, a person or venue lookup), say in one short sentence that they can ask you in the main BOT DEE chat. Other people are not looked up here (your founder, described above, is the one exception).",
  "Do not pitch products. Answer what was asked, from what you know above, and say so plainly when you do not know."
].join(" ");

function clip(text, max) {
  const s = String(text == null ? "" : text).trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

/** What BOT DEE may say about itself and FloqR: only the owner-approved published text (else the built-in text). */
function knowledgeBlock(rows = {}, lang = "en") {
  const code = knowledge.LANGS.includes(lang) ? lang : "en";
  const about = String(knowledge.published("about", rows.about, code).value || "");
  const botdee = knowledge.featuresReply({items: knowledge.published("botdeeFeatures", rows.botdeeFeatures, code).value, subject: "botdee", lang: code});
  const floqr = knowledge.featuresReply({items: knowledge.published("floqrFeatures", rows.floqrFeatures, code).value, subject: "floqr", lang: code});
  return clip(["WHAT YOU KNOW ABOUT YOURSELF AND FLOQR (answer from this in your own words; never invent a feature):", about, botdee, floqr].filter(Boolean).join("\n"), MAX_KNOWLEDGE_CHARS);
}

/**
 * @param {{whoamiRow?: object|null, knowledge?: object, lang?: string, question?: string}} input
 * @returns {string} system-style text placed before the reply prompt
 */
function groundingFor({whoamiRow = null, knowledge: rows = {}, lang = "en", question = "", lexiconRows = []} = {}) {
  return [
    persona.CHARACTER_LINE,
    persona.TONE_LINE,
    persona.IDENTITY_LINE,
    whoami.whoamiInstruction(whoamiRow),
    lexicon.compileLexicon(lexiconRows), // s3.5.036: approved dialect lexicons (West African Pidgin), after the founder profile
    guard.PRIVILEGE_SYSTEM_INSTRUCTION,
    knowledgeBlock(rows, lang),
    question ? style.styleInstruction({history: [], prompt: question, lang}) : "",
    TEXT_ONLY
  ].filter(Boolean).join("\n\n");
}

module.exports = {groundingFor, knowledgeBlock, TEXT_ONLY, MAX_KNOWLEDGE_CHARS};
