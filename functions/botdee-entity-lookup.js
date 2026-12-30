"use strict";
/**
 * BOT DEE named-entity lookup (owner decision, Dec 30 2026, Issue 15).
 *
 * A patron who types a bare name ("Decades", "Tell me about Decades nightclub") gets BOT DEE searching what it
 * knows first: public FLOQR venues and eligible people. One match: BOT DEE asks whether to show the SMARTview card.
 * Several matches: BOT DEE lists them and asks which one. None: Gemini answers as before.
 *
 * Reads existing public records only. Nothing is stored.
 */

const LEAD_RE = /^(?:please\s+)?(?:tell me (?:more )?about|who is|who's|what is|what's|find|look up|lookup|info(?:rmation)? (?:on|about)|about)\s+/i;
const TRAIL_RE = /\s+(?:night\s?club|nightclub|club|lounge|bar|venue|please)$/i;
const EXPLICIT_CARD_RE = /smart\s*view|smartview|smart\s*card|\bcards?\b|\bshow\b|\bnear\b|\bin\b|\bfor\b|\bat\b|\bto\b/i;

function fold(value) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, "").replace(/[^a-z0-9\u0400-\u04ff\u0370-\u03ff\u0600-\u06ff\s]/g, " ").replace(/\s+/g, " ").trim();
}

/** The name the patron typed, without "tell me about" and "nightclub", or "" when the message is not just a name. */
function extractNameNeedle(prompt) {
  let said = String(prompt || "").trim().replace(/[?!.]+$/, "").trim();
  if (!said || said.length > 60) return "";
  const hadLead = LEAD_RE.test(said);
  said = said.replace(LEAD_RE, "").trim();
  said = said.replace(TRAIL_RE, "").trim();
  if (EXPLICIT_CARD_RE.test(said)) return "";
  const needle = fold(said);
  const words = needle.split(" ").filter(Boolean);
  if (!needle || words.length > 4 || (!hadLead && words.length > 3)) return "";
  if (needle.length < 3) return "";
  return needle;
}

const NAME_FIELDS = ["locationName", "brandName", "name", "displayName"];

function clubNames(data) {
  return NAME_FIELDS.map(key => String((data && data[key]) || "").trim()).filter(Boolean);
}

/** Clubs whose public name holds every word of the needle. Exact names rank first. */
function matchClubs(rows, needle, isPublic) {
  const words = fold(needle).split(" ").filter(Boolean);
  if (!words.length) return [];
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const data = (row && row.data) || {};
    if (typeof isPublic === "function" && !isPublic(data, row && row.id)) continue;
    let best = 0;
    let shown = "";
    // The public name often comes from the venue catalog, not the club record: match on it and on the record id too.
    const names = [...clubNames(data), String((row && row.label) || "").trim(), String((row && row.id) || "").replace(/-/g, " ").trim()].filter(Boolean);
    for (const name of names) {
      const folded = fold(name);
      const have = new Set(folded.split(" "));
      if (!words.every(word => have.has(word) || folded.includes(word))) continue;
      const score = folded === words.join(" ") ? 3 : (folded.startsWith(words.join(" ")) ? 2 : 1);
      if (score > best) { best = score; shown = (row && row.label) || name; }
    }
    if (best) out.push({kind: "venue", id: row.id, name: shown, score: best});
  }
  return out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 5);
}

function sameEntity(a, b) {
  return a.kind === b.kind && a.id === b.id;
}

/** What BOT DEE does with the matches: offer one, ask which of several, or leave it to Gemini. */
function decide(matches) {
  const rows = (Array.isArray(matches) ? matches : []).filter((row, i, all) => all.findIndex(o => sameEntity(o, row)) === i);
  if (!rows.length) return {kind: "none"};
  // Several rows that are the same venue by name (one name, two records) still read as one offer.
  const names = new Set(rows.map(row => fold(row.name)));
  if (rows.length === 1 || names.size === 1) return {kind: "offer", match: rows[0]};
  return {kind: "choose", matches: rows.slice(0, 5)};
}

function chooseReply(needleLabel, matches) {
  const list = matches.map(row => row.name).join(", ");
  return `I found more than one match for ${needleLabel}: ${list}. Which one would you like to see?`;
}

module.exports = {extractNameNeedle, matchClubs, decide, chooseReply, fold};
