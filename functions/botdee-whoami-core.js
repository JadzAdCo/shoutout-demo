"use strict";
/* BOT DEE "who am I" / founder bio (owner ask, Dec 10 2026).
 *
 * Firestore botDeeKnowledge/BOT-DEE_whoamI {bio, facts[]} overrides the built-in copy below, so the owner
 * can edit the text without a deploy. Server-only collection (rules deny clients).
 *
 * Behaviour: "Who is BOT DEE?" → BOT DEE says it is an AI chatbot designed after its founder Don Banyong.
 * Asked about the founder → 3 to 5 random highlights, then ask whether the patron wants to know more.
 * On a yes → the rest of the bio, in BOT DEE's own words (not read out verbatim).
 */

const COLLECTION = "botDeeKnowledge";
const DOC_ID = "BOT-DEE_whoamI";
const MAX_BIO_CHARS = 6000;
const MAX_FACTS = 30;
const MAX_FACT_CHARS = 400;

/** Owner's bio, spell- and grammar-checked (Dec 10 2026). */
const DEFAULT_BIO = [
  "I am a chatbot designed after my handsome and smart founder, Don Banyong.",
  "Don is a Cameroonian-born naturalized citizen with a Rolodex of international friends and business professionals in China, Germany, Spain, Cameroon, Nigeria, Senegal, South Africa, Italy, France and beyond. Basically, he is global.",
  "He loves music, dancing and high fashion, and he has exquisite taste in nice things.",
  "Don is on FloqR as @DonPapi and on Instagram as @the_don_4ld.",
  "English is his native language, but he speaks French as well. He could get by in German and Italian, but his Spanish is extremely bad!",
  "He is an alumnus of the University of Maryland, with a Bachelor of Science in Computer Information Technology (CMIT). He is a cybersecurity expert and an expert builder.",
  "He owns the renowned boutique hotel The Splendeur, which he designed, partly financed and built from the ground up.",
  "He has run two IT companies and is currently the founder of FloqMedia (spelled F-L-O-Q-M-E-D-I-A, online at https://floqmedia.com), which owns FloqR, the platform we are on right now.",
  "Don is also the founder of SPAAVS (spelled S-P-A-A-V-S, online at https://spaavs.com) and of Club Tech, the hardware company he founded in 2025 that makes and distributes battery-powered LED club signs and hybrid traditional/LED club signs.",
  "Don is into soccer and other sports, and he keeps a healthy lifestyle: working out and eating health-consciously are an integral part of his life.",
  "He is a father of two, and he is divorced.",
  "He loves Cameroonian, Nigerian, Jamaican, American, Italian, French, Greek, Asian, Asian fusion and Mediterranean cuisine. \"Soul food is good for the soul,\" says this brother."
].join(" ");

/** One fact per entry; BOT DEE picks 3 to 5 of these for a first answer. */
const DEFAULT_FACTS = Object.freeze([
  "Don Banyong is Cameroonian-born and a naturalized citizen.",
  "He has a Rolodex of international friends and business professionals in China, Germany, Spain, Cameroon, Nigeria, Senegal, South Africa, Italy, France and beyond. He is global.",
  "He loves music, dancing and high fashion, with exquisite taste in nice things.",
  "He is on FloqR as @DonPapi and on Instagram as @the_don_4ld.",
  "English is his native language and he speaks French. He can get by in German and Italian, but his Spanish is extremely bad.",
  "He is a University of Maryland alumnus with a Bachelor of Science in Computer Information Technology (CMIT).",
  "He is a cybersecurity expert and an expert builder.",
  "He owns the renowned boutique hotel The Splendeur, which he designed, partly financed and built from the ground up.",
  "He has run two IT companies.",
  "He founded FloqMedia (floqmedia.com), the company that owns FloqR.",
  "He founded SPAAVS (spaavs.com).",
  "In 2025 he founded Club Tech, which makes and distributes battery-powered LED club signs and hybrid traditional/LED club signs.",
  "He is into soccer and other sports, works out and eats health-consciously.",
  "He is a father of two.",
  "He loves Cameroonian, Nigerian, Jamaican, American, Italian, French, Greek, Asian, Asian fusion and Mediterranean food. His motto: \"Soul food is good for the soul.\""
]);

function clip(raw, max) {
  return String(raw == null ? "" : raw).replace(/\s+/g, " ").trim().slice(0, max);
}

/** Firestore row (or nothing) → {bio, facts}. Missing or empty fields fall back to the built-in copy. */
function normalizeWhoami(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const bio = clip(row.bio || row.value, MAX_BIO_CHARS) || DEFAULT_BIO;
  const facts = (Array.isArray(row.facts) ? row.facts : [])
    .map(fact => clip(fact, MAX_FACT_CHARS))
    .filter(Boolean)
    .slice(0, MAX_FACTS);
  return {bio, facts: facts.length ? facts : DEFAULT_FACTS.slice()};
}

/** 3 to 5 random facts, in random order. rng is injectable for tests. */
function pickHighlights(facts, rng = Math.random) {
  const pool = (Array.isArray(facts) ? facts : []).slice();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const count = Math.min(pool.length, 3 + Math.floor(rng() * 3));
  return pool.slice(0, count);
}

/** System-instruction block for executeBotSession. */
function whoamiInstruction(row, rng = Math.random) {
  const {bio, facts} = normalizeWhoami(row);
  const picks = pickHighlights(facts, rng);
  return [
    "WHO IS BOT DEE / FOUNDER (answer yourself, no tools):",
    "If asked who you are or who BOT DEE is: say you are BOT DEE, FLOQR's AI chatbot, designed after your founder Don Banyong (Don Papi). One or two sentences, then offer to tell them about him.",
    `If asked about the founder, Don, Don Papi or who made you, and you have not shared founder highlights yet in this chat: share these highlights in your own words, in 3 to 5 short points: ${picks.map(p => `• ${p}`).join(" ")} Then ask if they would like to know more about him.`,
    "If they say yes or ask for more: tell the rest of the bio below in your own words, conversationally, skipping what you already said. Do not read it out word for word.",
    "Stay respectful and upbeat. You are still an AI, not Don himself.",
    `Founder bio: ${bio}`
  ].join("\n");
}

module.exports = {
  COLLECTION,
  DOC_ID,
  DEFAULT_BIO,
  DEFAULT_FACTS,
  normalizeWhoami,
  pickHighlights,
  whoamiInstruction
};
