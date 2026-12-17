/* BOT DEE system-instruction compiler (s3.5.036). Pure, no I/O.
   Merges, in this order, the three things BOT DEE's owner maintains in Master Admin:
     1. the founder bio (botDeeKnowledge/BOT-DEE_whoamI, "who is BOT DEE"),
     2. the approved house and custom skill the patron's question is about (not every skill: that would bloat every prompt),
     3. the approved dialect lexicons (West African Pidgin first), phrase-first, with region markers and greeting rules.
   Only approved text is used: an edit stays invisible until a Master Admin approves it. */
"use strict";

const whoami = require("./botdee-whoami-core");
const skills = require("./botdee-skills-core");
const lexicon = require("./botdee-lexicon-core");

/** The skill block for the skill the question is about, or "". Partner skills keep their "Partner info from" label. */
function skillBlock(skillRows, question, lang) {
  const rows = (Array.isArray(skillRows) ? skillRows : []).filter(r => !lexicon.isLexicon(r));
  const hit = skills.matchSkill(question, rows);
  const reply = hit ? skills.skillReply(hit, lang) : null;
  if (!reply) return "";
  return `APPROVED SKILL ABOUT THIS QUESTION (${hit.title}; answer from it in your own words, never invent beyond it): ${reply.reply}`;
}

/** @returns {{text: string, parts: {founder: string, skill: string, lexicon: string}}} */
function compileContext({whoamiRow = null, skillRows = [], question = "", lang = "en", rng = Math.random, includeFounder = true} = {}) {
  const parts = {
    founder: includeFounder ? whoami.whoamiInstruction(whoamiRow, rng) : "",
    skill: skillBlock(skillRows, question, lang),
    lexicon: lexicon.compileLexicon(skillRows)
  };
  return {text: [parts.founder, parts.skill, parts.lexicon].filter(Boolean).join("\n\n"), parts};
}

/** Only the dialect part, for prompts that already carry the founder bio (the main chat builds it separately). */
function lexiconInstruction(skillRows) {
  return lexicon.compileLexicon(skillRows);
}

module.exports = {compileContext, lexiconInstruction, skillBlock};
