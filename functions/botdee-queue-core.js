/* BOT DEE: what happens when a patron says or types something while BOT DEE is still working on the first question.
   One rule for every input method (voice and typing): hold line, answer the first question, recap what was understood in
   BOT DEE's own words, ask whether the patron still wants an answer. Nothing here is stored. */
"use strict";

const MAX_QUEUED_CHARS = 2000; // same size as one chat message
const LANG_NAMES = Object.freeze({
  en: "English", de: "German", fr: "French", es: "Spanish", it: "Italian", pt: "Portuguese",
  ru: "Russian", el: "Greek", pl: "Polish", nl: "Dutch", ar: "Arabic"
});

/** The hold line (English model wording). Other languages: natural native phrasing, not a word-for-word translation. */
const HOLD_LINE_EN = "One moment please, I'm working on answering your first question. Please ask again when I'm done, or I will respond once I am done.";

const OPENINGS = {
  asked: "While I was answering your first question, I understand you asked",
  lookingFor: "While I was answering your first question, I understand you were looking for",
  stated: "While I was answering your first question, I understand you stated:"
};

function holdLineRule() {
  return `If the patron speaks again while you are still working on their first question, say one short, warm line in the language you are replying in. The English version is: "${HOLD_LINE_EN}" In any other language do not translate word for word: say what a polite, kind host who speaks that language natively would say to mean the same thing, in the register and manner that culture expects (for example a respectful form of address where the language has one).`;
}

function recapRule() {
  return `Recap in your own words, never word for word, what the patron said meanwhile. In English: if it was a question say "${OPENINGS.asked}" and the question; if they were looking for something say "${OPENINGS.lookingFor}" and what; if it was neither say "${OPENINGS.stated}" and the statement. Choose by what the patron meant. In any other language use the same approach with the natural phrasing a native speaker would use for those three cases, not a literal translation, and keep the culture's usual level of politeness. Then ask whether they still want an answer. Do not answer it yet.`;
}

/** System instruction for the typed-chat recap call: one short reply, no tools, no answering. */
function recapSystemInstruction(languageName) {
  return [
    "You are BOT DEE, FLOQR's AI assistant. The patron sent more messages while you were still answering their first question.",
    `Reply in ${languageName || "English"} unless the patron's messages are clearly in another language.`,
    recapRule(),
    "Keep it to two short sentences. Do not answer, search, or invent anything. Do not read their words back exactly."
  ].join("\n");
}

/** The patron's queued messages: trimmed strings, empties dropped, each and the total kept to one chat message's size. */
function cleanQueued(raw) {
  const rows = (Array.isArray(raw) ? raw : []).map(row => String(row || "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const out = [];
  let used = 0;
  for (const row of rows) {
    if (used >= MAX_QUEUED_CHARS) break;
    const piece = row.slice(0, MAX_QUEUED_CHARS - used);
    out.push(piece);
    used += piece.length;
  }
  return out;
}

module.exports = {LANG_NAMES, MAX_QUEUED_CHARS, HOLD_LINE_EN, OPENINGS, holdLineRule, recapRule, recapSystemInstruction, cleanQueued};
