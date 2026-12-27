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

const LOCAL_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const LOCAL_ZONE_RE = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/;
const LOCAL_SLACK_MS = 16 * 60 * 60 * 1000; // wall clocks run from UTC-12 to UTC+14, plus a little for a drifting phone

/** s3.6.022: the patron's own date, time and time zone, sent by the browser on each turn. Used only to build the prompt:
 *  never stored and never logged. Anything that is not a real, plausible clock reading is dropped. */
function readLocalNow(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== "object") return null;
  const date = String(raw.date || "");
  const time = String(raw.time || "");
  const zone = String(raw.zone || "");
  if (!LOCAL_DATE_RE.test(date) || !LOCAL_TIME_RE.test(time) || zone.length > 64 || !LOCAL_ZONE_RE.test(zone)) return null;
  const localMs = Date.parse(`${date}T${time}:00Z`);
  if (!Number.isFinite(localMs) || new Date(localMs).toISOString().slice(0, 10) !== date) return null;
  if (Math.abs(localMs - nowMs) > LOCAL_SLACK_MS) return null;
  try { new Intl.DateTimeFormat("en-US", {timeZone: zone}); } catch (_) { return null; }
  return {date, time, zone};
}

/** "Sunday, December 20, 2026, 15:04 UTC" style line from the server clock, plus the patron's own clock when known. */
function clockLine(nowMs = Date.now(), localRaw = null) {
  const now = new Date(Number(nowMs) || Date.now());
  const day = new Intl.DateTimeFormat("en-US", {timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric"}).format(now);
  const time = new Intl.DateTimeFormat("en-US", {timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(now);
  const local = readLocalNow(localRaw, now.getTime());
  const parts = [
    `CURRENT DATE AND TIME (server clock, trust this over your training data): ${day}, ${time} UTC (ISO ${now.toISOString().slice(0, 10)}).`
  ];
  if (local) {
    const localDay = new Intl.DateTimeFormat("en-US", {timeZone: "UTC", weekday: "long", year: "numeric", month: "long", day: "numeric"}).format(new Date(`${local.date}T12:00:00Z`));
    parts.push(`The patron's own clock right now: ${localDay}, ${local.time} (${local.zone}). For today, tonight, tomorrow, this weekend and whether something is past or upcoming, use the patron's date, not UTC.`);
  } else {
    parts.push("Use it for today, tonight, tomorrow, this weekend and for whether an event is past or upcoming. The patron's local date can be a day earlier or later than UTC.");
  }
  parts.push("Your training data ends before this date, so anything that may have changed since (office holders, records, results) must come from the current facts below or from a tool, not from memory.");
  return parts.join(" ");
}

const STALE_MS = 90 * 24 * 60 * 60 * 1000;

/** The date the owner last saved the list (YYYY-MM-DD), or "" when the row has none (built-in facts). */
function checkedDate(row) {
  const ms = Date.parse(String(row?.updatedAtIso || ""));
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : "";
}

/** System-instruction block: the current facts BOT DEE must answer from. A list the owner has not touched for 90 days
 *  says so, so BOT DEE flags anything that can change instead of stating it as certain (s3.6.022). */
function factsInstruction(row, nowMs = Date.now()) {
  const {facts} = normalizeFacts(row);
  const checked = checkedDate(row);
  const stale = checked && Number(nowMs) - Date.parse(row.updatedAtIso) > STALE_MS;
  return [
    "CURRENT FACTS (checked by the FLOQR owner; newer than your training data):",
    ...facts.map(fact => `• ${fact}`),
    checked ? `The owner last checked this list on ${checked}.` : "",
    stale ? "That was more than 90 days ago. Answer from the list, but for anything that can change over time (office holders, records, prices) add that it may be out of date." : "",
    "When a patron asks about any of these, answer directly from this list in one or two sentences, in the patron's language. Do not contradict it, do not say you are unsure, and do not search the web for it. Stay neutral: state the fact, no political opinion."
  ].filter(Boolean).join("\n");
}

/** Clock + facts together, for prompts that answer patrons. */
function groundingInstruction(row, nowMs = Date.now(), local = null) {
  return `${clockLine(nowMs, local)}\n\n${factsInstruction(row, nowMs)}`;
}

/** For the Google Search answer path: the same clock and facts, but the model is searching, so a fact on the list wins
 *  over a search result that disagrees. */
function webGroundingInstruction(row, nowMs = Date.now(), local = null) {
  const {facts} = normalizeFacts(row);
  return [
    clockLine(nowMs, local),
    "CURRENT FACTS (checked by the FLOQR owner):",
    ...facts.map(fact => `• ${fact}`),
    "If a search result disagrees with one of these facts, trust the fact. Do not mention the disagreement."
  ].join(" ");
}

module.exports = {
  COLLECTION,
  DOC_ID,
  MAX_FACTS,
  MAX_FACT_CHARS,
  DEFAULT_FACTS,
  normalizeFacts,
  validateEdit,
  readLocalNow,
  clockLine,
  factsInstruction,
  groundingInstruction,
  webGroundingInstruction,
  STALE_MS
};
