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
    "If asked who you are or who BOT DEE is: say you are BOT DEE, FLOQR's AI chatbot, designed after your founder. One sentence, then offer to tell them about him.",
    "Questions about a person named Don, Don Papi or @DonPapi are People searches, not founder questions, unless they say founder.",
    `If asked specifically about your founder or FLOQR's founder (not just someone named Don), and you have not shared founder highlights yet in this chat: share these highlights in your own words, in 3 to 5 short points: ${picks.map(p => `• ${p}`).join(" ")} Then ask if they would like to know more about him.`,
    "If they say yes or ask for more: tell the rest of the bio below in your own words, conversationally, skipping what you already said. Do not read it out word for word.",
    "Stay respectful and upbeat. You are still an AI, not Don himself.",
    `Founder bio: ${bio}`
  ].join("\n");
}

/** Master Admin editor: validate a submitted {bio, facts} before it is written to Firestore. */
function validateEdit(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const bio = String(row.bio == null ? "" : row.bio).replace(/\r\n?/g, "\n").trim();
  if (bio.length < 40) return {ok: false, error: "bio_too_short"};
  if (bio.length > MAX_BIO_CHARS) return {ok: false, error: "bio_too_long"};
  const list = Array.isArray(row.facts) ? row.facts : String(row.facts || "").split(/\n+/);
  const facts = list.map(fact => clip(fact, MAX_FACT_CHARS + 1)).filter(Boolean);
  if (facts.length < 3) return {ok: false, error: "facts_too_few"};
  if (facts.length > MAX_FACTS) return {ok: false, error: "facts_too_many"};
  if (facts.some(fact => fact.length > MAX_FACT_CHARS)) return {ok: false, error: "fact_too_long"};
  return {ok: true, bio, facts};
}

/* ---------- local routing (Bugbot #224: ack / identity / people lookup used to swallow these turns) ---------- */

const WHO_OFFER = "Want to hear a bit about him?";
const MORE_OFFER = "Would you like to know more about Don?";

function norm(raw) {
  return String(raw || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9@' ]+/g, " ").replace(/\s+/g, " ").trim();
}

const BOT_NAME = "(?:bot ?dee|botdee|bot d)";
const WHO_RE = new RegExp(`^(?:(?:hey|hi|yo|ok|okay) )?(?:${BOT_NAME} )?(?:who are you|who r u|what are you|who is ${BOT_NAME}|who s ${BOT_NAME}|who's ${BOT_NAME}|tell me about yourself|introduce yourself)$`);
// Owner rule (Dec 10 2026): only questions that ask specifically about the FOUNDER get the bio.
// "Who is Don?", "Don Papi", "@DonPapi" stay People searches: not every Don is the founder.
const FOUNDER_RE = new RegExp([
  // s3.6.046: a passing "the founder" ("I am the founder of a startup") is not a question about OUR founder.
  // Bare "the" only counts when the whole message asks for it (last two lines below).
  `\\b(?:your|floqr(?: ?'?s)?|${BOT_NAME}(?: ?'?s)?|floqmedia(?: ?'?s)?) (?:founder|creator|maker)\\b`,
  "^(?:tell me about|who is|who s|who's|about) (?:the )?(?:founder|creator|maker)$",
  "\\bwho (?:founded|created|built|made) (?:you|floqr|floqmedia|" + BOT_NAME + ")\\b",
  "\\bfounder of (?:floqr|floqmedia|" + BOT_NAME + ")\\b",
  "^(?:who is|who s|who's) (?:the )?founder$"
].join("|"));
const YES_RE = /^(?:yes|yeah|yea|yep|yup|ya|sure|ok|okay|please|yes please|sure thing|of course|absolutely|definitely|go on|go ahead|tell me more|more|why not|i would|i'd love to|i would love to|love to|let s hear it|let's hear it)(?: please| bot ?dee)?$/;

const NO_RE = /^(?:no|nope|nah|no thanks|no thank you|not now|not really|not right now|maybe later|no need|i m good|im good|i am good|that s ok|that s okay|thats ok|thats okay)(?: thanks| thank you| bot ?dee)?$/;

/** A plain "no" to "Want to hear a bit about him?" or "Would you like to know more about Don?": a short local answer, never a search. */
function declinedFounderOffer(prompt, history) {
  const q = norm(prompt);
  if (!q || !NO_RE.test(q)) return null;
  const last = lastModelText(history);
  if (!last.includes(WHO_OFFER) && !last.includes(MORE_OFFER)) return null;
  return {reply: "No problem. What can I help you with?"};
}

/** The patron said no to the founder offer: answer from the conversation, briefly, with no lookup. */
function declineInstruction() {
  return "The patron just said no to your offer to tell them about the founder. Acknowledge it in one short, warm line that fits what you were just talking about, do not repeat the offer, do not search or list anything, and invite them to carry on with whatever they were doing or ask for something else.";
}

function lastModelText(history) {
  const rows = Array.isArray(history) ? history : [];
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i];
    if (row && (row.role === "model" || row.role === "assistant" || row.role === "bot")) return String(row.text || row.content || "");
  }
  return "";
}

/**
 * Founder / who-is-BOT-DEE routing, checked before ack, identity and people lookups.
 * → null | {kind:"who"} | {kind:"highlights"} | {kind:"more"}
 */
function founderRoute(prompt, history) {
  const q = norm(prompt);
  if (!q || q.length > 160) return null;
  if (YES_RE.test(q)) {
    const last = lastModelText(history);
    if (last.includes(MORE_OFFER)) return {kind: "more"};
    if (last.includes(WHO_OFFER)) return {kind: "highlights"};
    return null;
  }
  if (FOUNDER_RE.test(q)) return {kind: "highlights"};
  if (WHO_RE.test(q)) return {kind: "who"};
  return null;
}

function whoReply() {
  return `I'm BOT DEE, FLOQR's AI chatbot, designed after my founder. ${WHO_OFFER}`;
}

function highlightsReply(row, rng = Math.random) {
  const {facts} = normalizeWhoami(row);
  const picks = pickHighlights(facts, rng);
  return [`Here's a bit about my founder, Don Banyong:`, ...picks.map(p => `• ${p}`), "", MORE_OFFER].join("\n");
}

/** Extra system line for the "tell me more" turn (Gemini retells the full bio in its own words). */
function moreInstruction() {
  return "The patron just said yes to hearing more about the founder. Tell them the rest of the founder bio in your own words, warmly and conversationally, in a short paragraph or two. Skip the highlights already shared in the chat. Do not call any tools. Do not read the bio out word for word.";
}

/** No-Gemini fallback for the "tell me more" turn. */
function moreFallbackReply(row) {
  return normalizeWhoami(row).bio.replace(/^I am a chatbot designed after my handsome and smart founder, Don Banyong\.\s*/, "");
}

module.exports = {
  declinedFounderOffer,
  declineInstruction,
  validateEdit,
  MAX_BIO_CHARS,
  MAX_FACTS,
  MAX_FACT_CHARS,
  WHO_OFFER,
  MORE_OFFER,
  founderRoute,
  norm,
  lastModelText,
  whoReply,
  highlightsReply,
  moreInstruction,
  moreFallbackReply,
  COLLECTION,
  DOC_ID,
  DEFAULT_BIO,
  DEFAULT_FACTS,
  normalizeWhoami,
  pickHighlights,
  whoamiInstruction
};
