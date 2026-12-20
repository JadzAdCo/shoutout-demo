/* BOT DEE current facts + clock (s3.5.055, owner request Dec 20 2026). Pure module, no I/O.

   Gemini's training data is older than today, so on its own it does not know the date and can be
   wrong about facts that changed after its training (for example who the US president is).
   Two fixes, used by every Gemini prompt that talks to patrons or reads dated pages:

   1. clockLine(nowMs): the real date and time from the server clock, put into the system
      instruction of each Gemini call. Gemini uses it for "today", "tonight", "this weekend".
   2. Current facts: short, owner-checked facts that BOT DEE answers from instead of memory.
      Stored in botDeeKnowledge/BOT-DEE_currentFacts {facts: [..], revision, updatedAt...},
      managed in Master Admin → Features Mgmt → BOT DEE → Knowledge → Current facts.
      Until the first save BOT DEE uses DEFAULT_FACTS below.

   No personal data lives in this document. */
"use strict";

const COLLECTION = "botDeeKnowledge";
const DOC_ID = "BOT-DEE_currentFacts";
const MAX_FACTS = 40;
const MAX_FACT_CHARS = 300;

// Owner's words (email, Dec 20 2026): it is 2026 and the President of the United States is Donald J. Trump.
const DEFAULT_FACTS = Object.freeze([
  "The President of the United States is Donald J. Trump (47th president, in office since January 20, 2025)."
]);

function cleanFact(value) {
  return String(value == null ? "" : value).replace(/\s+/g, " ").replace(/^[-•*\s]+/, "").trim();
}

/** Saved row (or null) → {facts, isDefault}. Unreadable or empty rows fall back to the built-in facts. */
function normalizeFacts(row) {
  const list = Array.isArray(row?.facts) ? row.facts.map(cleanFact).filter(Boolean).slice(0, MAX_FACTS) : [];
  if (!list.length) return {facts: [...DEFAULT_FACTS], isDefault: true};
  return {facts: list.map(fact => fact.slice(0, MAX_FACT_CHARS)), isDefault: false};
}

/** Master Admin editor: one fact per line (or an array). */
function validateEdit(raw) {
  const source = Array.isArray(raw) ? raw : String(raw == null ? "" : raw).split(/\r?\n+/);
  const facts = source.map(cleanFact).filter(Boolean);
  if (!facts.length) return {ok: false, error: "facts_empty"};
  if (facts.length > MAX_FACTS) return {ok: false, error: "facts_too_many"};
  if (facts.some(fact => fact.length > MAX_FACT_CHARS)) return {ok: false, error: "fact_too_long"};
  return {ok: true, facts};
}

/** "Sunday, December 20, 2026, 15:04 UTC" style line from the server clock. */
function clockLine(nowMs = Date.now()) {
  const now = new Date(Number(nowMs) || Date.now());
  const day = new Intl.DateTimeFormat("en-US", {timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric"}).format(now);
  const time = new Intl.DateTimeFormat("en-US", {timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(now);
  return [
    `CURRENT DATE AND TIME (server clock, trust this over your training data): ${day}, ${time} UTC (ISO ${now.toISOString().slice(0, 10)}).`,
    "Use it for today, tonight, tomorrow, this weekend and for whether an event is past or upcoming. The patron's local date can be a day earlier or later than UTC.",
    "Your training data ends before this date, so anything that may have changed since (office holders, records, results) must come from the current facts below or from a tool, not from memory."
  ].join(" ");
}

/** System-instruction block: the current facts BOT DEE must answer from. */
function factsInstruction(row) {
  const {facts} = normalizeFacts(row);
  return [
    "CURRENT FACTS (checked by the FLOQR owner; newer than your training data):",
    ...facts.map(fact => `• ${fact}`),
    "When a patron asks about any of these, answer directly from this list in one or two sentences, in the patron's language. Do not contradict it, do not say you are unsure, and do not search the web for it. Stay neutral: state the fact, no political opinion."
  ].join("\n");
}

/** Clock + facts together, for prompts that answer patrons. */
function groundingInstruction(row, nowMs = Date.now()) {
  return `${clockLine(nowMs)}\n\n${factsInstruction(row)}`;
}

module.exports = {
  COLLECTION,
  DOC_ID,
  MAX_FACTS,
  MAX_FACT_CHARS,
  DEFAULT_FACTS,
  normalizeFacts,
  validateEdit,
  clockLine,
  factsInstruction,
  groundingInstruction
};
