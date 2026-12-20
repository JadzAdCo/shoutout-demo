/**
 * Gemini structured extraction for AI Crawling (contacts, socials, lineup).
 *
 * Input: the Markdown of the venue pages the crawler already fetched (discovery-html-clean.js).
 * Output: a strict JSON object (responseJsonSchema). Every email, phone, handle and name must
 * quote the text it came from ("evidence"), and the code drops any value it cannot find in the
 * page: Gemini may not invent a DJ, a promoter or a contact ("never invent TBA").
 *
 * Runs after the regex pass and only fills gaps or replaces noisy regex hints; the regex result
 * stays the fallback when Gemini is off, not configured, slow or fails.
 * Design notes: .cursor/rules/design-notes-ai-discovery-crawl.mdc · ADR 0025.
 */

"use strict";

const normalizeGate = require("./discovery-normalize");

const CRAWL_GEMINI_MODEL = process.env.FLOQR_CRAWL_GEMINI_MODEL || "gemini-3.8-flash";
const GEMINI_TIMEOUT_MS = 25000;
/** Time a crawl must still have before it starts a Gemini call: the call itself plus time to save. */
const GEMINI_CALL_RESERVE_MS = GEMINI_TIMEOUT_MS + 20000;

/** Can a crawl that must finish by deadlineMs still start a Gemini call? A deadline of 0 means no limit. */
function hasTimeForGeminiCall(nowMs = Date.now(), deadlineMs = 0) {
  if (!deadlineMs) return true;
  return nowMs + GEMINI_CALL_RESERVE_MS <= deadlineMs;
}

/**
 * The account name in a social value: "@club", "club", "https://instagram.com/club/",
 * "instagram.com/club" or "www.instagram.com/club?hl=en" all give "club". A bare domain gives "".
 */
function handleFromSocialValue(value = "") {
  let v = String(value || "").trim().replace(/^@/, "");
  const url = v.match(/^(?:https?:\/\/)?(?:www\.|m\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})(?:[/?#](.*))?$/i);
  if (url) v = url[2] || "";
  return v.replace(/^[/@]+/, "").split(/[/?#]/)[0].replace(/^@/, "");
}
const MIN_CONFIDENCE = 0.5;

const valueWithEvidence = (kinds) => ({
  type: "object",
  properties: {
    value: {type: "string"},
    ...(kinds ? {kind: {type: "string", enum: kinds}} : {}),
    evidence: {type: "string", description: "Exact text from the page this value was read from"}
  },
  required: ["value", "evidence"]
});

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    emails: {type: "array", items: valueWithEvidence(["general", "bookings", "events", "press", "other"])},
    phoneNumbers: {type: "array", items: valueWithEvidence(["main", "reservations", "whatsapp", "other"])},
    socialHandles: {
      type: "object",
      properties: {
        instagram: {type: "string"},
        tiktok: {type: "string"},
        x: {type: "string"},
        facebook: {type: "string"}
      }
    },
    artistsOrDjs: {type: "array", items: valueWithEvidence()},
    promoters: {type: "array", items: valueWithEvidence()},
    confidenceScore: {type: "number", minimum: 0, maximum: 1}
  },
  required: ["emails", "phoneNumbers", "socialHandles", "artistsOrDjs", "promoters", "confidenceScore"]
};

const SYSTEM_INSTRUCTION = [
  "You extract public contact details and line-ups for one nightlife venue from its own web pages.",
  "Return only what the pages state. Never guess, never complete a partial value, never write TBA.",
  "Contacts must belong to the venue itself, not to a photographer, agency, ticketing site, booking marketplace or web designer.",
  "socialHandles are the venue's own accounts, as full profile URLs or @handles found in the pages; leave a platform empty when unsure.",
  "artistsOrDjs are DJs, residents or performers the pages name for this venue's nights. promoters are named promoters or collectives ('presented by').",
  "For every email, phone, artist and promoter, copy the exact text you read it from into evidence.",
  "confidenceScore is how sure you are that the contacts are this venue's own (0 to 1)."
].join(" ");

function thinkingConfigForModel(model = CRAWL_GEMINI_MODEL) {
  return /gemini-2\.5/i.test(String(model)) ? {thinkingBudget: 0} : {thinkingLevel: "LOW"};
}

function buildPrompt({venueName = "", website = "", city = "", country = "", markdown = "", nowMs = Date.now()} = {}) {
  return [
    // s3.5.055: Gemini does not know today's date on its own; line-ups and dates are read against it.
    `Today (server clock, UTC): ${new Date(Number(nowMs) || Date.now()).toISOString().slice(0, 10)}`,
    `Venue: ${venueName || "unknown"}`,
    `Official website: ${website || "unknown"}`,
    `Location: ${[city, country].filter(Boolean).join(", ") || "unknown"}`,
    "",
    "Pages (Markdown):",
    markdown
  ].join("\n");
}

function foldForMatch(value = "") {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
}

function digitsOf(value = "") {
  return String(value || "").replace(/\D/g, "");
}

/** Does the page really contain this value? Phones compare digits (formats differ). */
function foundInSource(value = "", source = "", kind = "text") {
  const v = String(value || "").trim();
  if (!v) return false;
  if (kind === "phone") {
    const digits = digitsOf(v);
    if (digits.length < 8) return false;
    const pageDigits = digitsOf(source);
    // Accept the national form too (+33 1 44… vs 01 44…): compare the last 8 digits.
    return pageDigits.includes(digits) || pageDigits.includes(digits.slice(-8));
  }
  if (kind === "handle") {
    const handle = handleFromSocialValue(v);
    return handle.length >= 2 && foldForMatch(source).includes(foldForMatch(handle));
  }
  return foldForMatch(source).includes(foldForMatch(v));
}

/**
 * Keep only values found in the page, normalized for the record's country.
 * @returns {{emails: string[], phones: string[], socials: Object, artistsOrDjs: string[], promoters: string[], confidence: number, dropped: number}}
 */
function verifyExtraction(raw = {}, {markdown = "", country = ""} = {}) {
  let dropped = 0;
  const keep = (ok) => { if (!ok) dropped += 1; return ok; };
  const emails = normalizeGate.uniqueFolded((raw.emails || [])
    .map(e => normalizeGate.normalizeEmail(e?.value))
    .filter(email => email && keep(foundInSource(email, markdown))));
  const phones = normalizeGate.uniqueFolded((raw.phoneNumbers || [])
    .filter(p => keep(foundInSource(p?.value, markdown, "phone")))
    .map(p => normalizeGate.normalizePhone(p?.value, country).e164)
    .filter(Boolean));
  const socialsIn = raw.socialHandles || {};
  const socials = {};
  ["instagram", "tiktok", "x", "facebook"].forEach(platform => {
    const value = String(socialsIn[platform] || "").trim();
    if (!value) return;
    if (!keep(foundInSource(value, markdown, "handle"))) return;
    const handle = normalizeGate.normalizeHandle(value, platform);
    if (handle) socials[platform] = handle;
  });
  const names = list => normalizeGate.uniqueFolded((list || [])
    .map(item => String(item?.value || "").trim())
    .filter(name => name && name.length <= 80 && !/^(tba|tbc|tbd|guest|guests|resident djs?|special guest)$/i.test(name))
    .filter(name => keep(foundInSource(name, markdown))), 12);
  const confidence = Math.max(0, Math.min(1, Number(raw.confidenceScore) || 0));
  return {emails, phones, socials, artistsOrDjs: names(raw.artistsOrDjs), promoters: names(raw.promoters), confidence, dropped};
}

/**
 * Merge verified Gemini values into a crawl record.
 * - Contacts: fill blanks; an aggregator / platform email from regex is replaced.
 * - DJs / promoters: verified names replace the regex hints (which are noisy).
 * - Gemini's confidence is stored as geminiConfidence and never feeds the 0.92 auto-publish score.
 */
function mergeIntoRecord(record = {}, verified = {}, {isAggregatorEmail = () => false, model = CRAWL_GEMINI_MODEL} = {}) {
  const next = {...record};
  const filled = [];
  if (!verified || verified.confidence < MIN_CONFIDENCE) {
    next.geminiExtraction = {model, at: new Date().toISOString(), used: false, confidence: verified?.confidence || 0, reason: "low-confidence"};
    return next;
  }
  if (verified.emails[0] && (!next.email || isAggregatorEmail(next.email))) {
    next.email = verified.emails[0];
    filled.push("email");
  }
  if (verified.phones[0] && !(next.telephone || next.phone)) {
    next.telephone = verified.phones[0];
    next.phone = verified.phones[0];
    filled.push("phone");
  }
  const socials = {...(next.socialMediaHandles || {})};
  Object.entries(verified.socials || {}).forEach(([platform, handle]) => {
    if (!socials[platform]) {
      socials[platform] = handle;
      filled.push(platform);
    }
  });
  next.socialMediaHandles = socials;
  if (socials.instagram && !next.instagramHandle) next.instagramHandle = socials.instagram;
  if (verified.artistsOrDjs.length) {
    next.artistsOrDjs = verified.artistsOrDjs;
    filled.push("artistsOrDjs");
  }
  if (verified.promoters.length) {
    next.promoters = verified.promoters;
    if (!next.promotionGroup) next.promotionGroup = verified.promoters[0];
    filled.push("promoters");
  }
  next.geminiExtraction = {
    model,
    at: new Date().toISOString(),
    used: true,
    confidence: verified.confidence,
    filled,
    droppedUnverified: verified.dropped || 0
  };
  next.geminiConfidence = verified.confidence;
  if (filled.length) {
    next.extractionMethod = `${next.extractionMethod || "public-page"}+gemini`;
    next.aiRatingReasons = normalizeGate.uniqueFolded([...(next.aiRatingReasons || []), `Gemini read the venue pages (${filled.join(", ")}); every value checked against the page`]);
  }
  return next;
}

function parseJson(text = "") {
  const clean = String(text || "").trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```$/i, "").trim();
  try { return JSON.parse(clean); } catch (_e) { return null; }
}

/**
 * Call Gemini once for a venue. Resolves to the raw JSON object, or throws.
 * @param {{apiKey: string, markdown: string, venueName?: string, website?: string, city?: string, country?: string, model?: string, client?: Object, onUsage?: Function}} opts
 */
async function callGemini(opts = {}) {
  const model = opts.model || CRAWL_GEMINI_MODEL;
  let ai = opts.client;
  if (!ai) {
    const {GoogleGenAI} = require("@google/genai");
    ai = new GoogleGenAI({apiKey: opts.apiKey});
  }
  const request = {
    model,
    contents: [{role: "user", parts: [{text: buildPrompt(opts)}]}],
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      temperature: 0,
      responseMimeType: "application/json",
      responseJsonSchema: RESPONSE_SCHEMA,
      thinkingConfig: thinkingConfigForModel(model)
    }
  };
  const withTimeout = promise => {
    let timer;
    const timeout = new Promise((_r, reject) => {
      timer = setTimeout(() => reject(new Error(`Gemini timed out after ${GEMINI_TIMEOUT_MS / 1000}s`)), GEMINI_TIMEOUT_MS);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  };
  let response;
  try {
    response = await withTimeout(ai.models.generateContent(request));
  } catch (error) {
    // Some models reject a thinking level: retry once without it.
    if (!/thinking/i.test(String(error?.message || ""))) throw error;
    delete request.config.thinkingConfig;
    response = await withTimeout(ai.models.generateContent(request));
  }
  if (typeof opts.onUsage === "function") opts.onUsage(response);
  const text = response?.text || (response?.candidates?.[0]?.content?.parts || []).map(p => p?.text || "").join("");
  const json = parseJson(text);
  if (!json || typeof json !== "object") throw new Error("Gemini returned no JSON");
  return json;
}

/** Full step: call, verify against the page, merge. Never throws; returns {record, ok, error}. */
async function extractAndMerge(record = {}, {markdown = "", apiKey = "", client = null, model = CRAWL_GEMINI_MODEL, onUsage = null, isAggregatorEmail} = {}) {
  if (!markdown || (!apiKey && !client)) return {record, ok: false, error: !markdown ? "no-page-text" : "not-configured"};
  try {
    const raw = await callGemini({
      apiKey, client, model, markdown, onUsage,
      venueName: record.proposedTitle || record.proposedLocationName || "",
      website: record.officialWebsite || record.website || "",
      city: record.city || "",
      country: record.country || ""
    });
    const verified = verifyExtraction(raw, {markdown, country: record.country || ""});
    return {record: mergeIntoRecord(record, verified, {isAggregatorEmail, model}), ok: true, verified};
  } catch (error) {
    const message = String(error?.message || error).slice(0, 300);
    return {
      record: {...record, geminiExtraction: {model, at: new Date().toISOString(), used: false, error: message}},
      ok: false,
      error: message
    };
  }
}

module.exports = {
  CRAWL_GEMINI_MODEL,
  GEMINI_CALL_RESERVE_MS,
  MIN_CONFIDENCE,
  hasTimeForGeminiCall,
  handleFromSocialValue,
  RESPONSE_SCHEMA,
  SYSTEM_INSTRUCTION,
  buildPrompt,
  foundInSource,
  verifyExtraction,
  mergeIntoRecord,
  callGemini,
  extractAndMerge
};
