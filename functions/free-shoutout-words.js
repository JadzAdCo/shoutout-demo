"use strict";
/* First line of defence only. Gemini, staff or both check every message before it shows. */

const BLOCKED = new Set(("fuck fucker fucking fucked motherfucker shit bullshit cunt bitch bitches whore slut " +
  "nigger nigga faggot fag tranny retard retarded kike spic chink wetback gook dyke paki " +
  "rape rapist nazi hitler kkk pussy cock dick cum porn").split(" "));

const LOOKALIKES = {"0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i"};

function normalise(text) {
  return String(text).normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, "").toLowerCase()
    .replace(/[013457@$!]/g, c => LOOKALIKES[c]);
}

function hasBlockedWord(text) {
  const words = normalise(text).split(/[^a-z]+/).filter(Boolean);
  // "f u c k" arrives as single letters, so runs of them are read as one word.
  const runs = [];
  let run = "";
  for (const w of words) {
    if (w.length === 1) run += w;
    else { if (run) runs.push(run); run = ""; }
  }
  if (run) runs.push(run);
  return [...words, ...runs].some(w => BLOCKED.has(w) || BLOCKED.has(w.replace(/(.)\1+/g, "$1")));
}

/** Links, emails, handles and phone numbers never go on a public screen. */
function hasContactDetails(text) {
  const s = String(text).normalize("NFKC");
  if (/https?:|www\.|\b[a-z0-9-]+\.(com|net|org|io|co|app|me|tv|xyz|info|link)\b/i.test(s)) return true;
  if (/\S+@\S+/.test(s) || /(^|\s)@\w{2,}/.test(s)) return true;
  return (s.match(/\d(?:[\s().-]*\d){6,}/g) || []).length > 0;
}

module.exports = {hasBlockedWord, hasContactDetails};
