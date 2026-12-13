/* BOT DEE learns about FloqMedia, Jadz Holdings and SPAAVS from their own websites (Release 3, ADR 0011). Pure module.
   A weekly job (and a protected webhook, and a Master Admin button) reads a few public pages of each site, turns
   them into plain text, and — only when the text changed — asks Gemini for a short factual summary. That summary
   becomes the English original of botDeeKnowledge/FloqMedia_about, JadzHoldings_about or SPAAVS_about and goes through the
   Release 2 A workflow: correct → translate into 11 languages → the owner approves in
   Master Admin → Features Mgmt → BOT DEE → Knowledge. BOT DEE only ever says the approved text.
   Public business information only: the summary leaves out people's names and contact details. */
"use strict";

const crypto = require("crypto");

const USER_AGENT = "FloqR-BOTDEE-KnowledgeBot/1.0 (+https://www.floqr.app)";
const MAX_PAGE_BYTES = 400 * 1024;
const MAX_TEXT_PER_PAGE = 6000;
const MIN_TEXT = 200;
const WEBHOOK_MIN_GAP_MS = 10 * 60 * 1000;

/* The pages BOT DEE reads for each company (their own sites only). */
const SITES = Object.freeze({
  floqmediaAbout: Object.freeze({
    company: "FloqMedia",
    origin: "https://floqmedia.com",
    paths: ["/", "/about", "/platform/floqr"]
  }),
  jadzAbout: Object.freeze({
    company: "Jadz Holdings",
    origin: "https://jadzholdings.com",
    paths: ["/", "/about", "/ventures/floqmedia"]
  }),
  spaavsAbout: Object.freeze({
    company: "SPAAVS",
    origin: "https://spaavs.com",
    paths: ["/", "/about", "/how-it-works"]
  })
});

function pageUrls(docKey) {
  const site = SITES[docKey];
  return site ? site.paths.map(p => new URL(p, site.origin).toString()) : [];
}

const ENTITIES = {amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", copy: "©", reg: "®", trade: "™"};

function decodeEntities(text) {
  return String(text || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (all, name) => (ENTITIES[name.toLowerCase()] != null ? ENTITIES[name.toLowerCase()] : all));
}

function safeChar(code) {
  try {
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : " ";
  } catch (_) {
    return " ";
  }
}

/** Readable text of an HTML page: no scripts, styles, nav chrome, forms or tags. */
function htmlToText(html) {
  let s = String(html || "").slice(0, MAX_PAGE_BYTES);
  s = s.replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|form|button|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(nav|header)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/section|\/article|\/tr)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decodeEntities(s).replace(/[ \t\f\v ]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();
  return s.slice(0, MAX_TEXT_PER_PAGE);
}

/** robots.txt says no for us (or for everyone) on this path? Minimal parser: User-agent groups + Disallow. */
function robotsDisallows(robotsTxt, path) {
  const lines = String(robotsTxt || "").split(/\r?\n/).map(l => l.replace(/#.*$/, "").trim()).filter(Boolean);
  let applies = false;
  let matched = false;
  const rules = [];
  for (const line of lines) {
    const [rawKey, ...rest] = line.split(":");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (key === "user-agent") {
      const ua = value.toLowerCase();
      applies = ua === "*" || ua.includes("floqr-botdee");
      if (applies) matched = true;
    } else if (applies && (key === "disallow" || key === "allow")) {
      rules.push({allow: key === "allow", path: value});
    }
  }
  if (!matched) return false;
  let best = null;
  for (const rule of rules) {
    if (!rule.path) continue;
    if (path.startsWith(rule.path) && (!best || rule.path.length > best.path.length)) best = rule;
  }
  return !!best && !best.allow;
}

function hashText(text) {
  return crypto.createHash("sha256").update(String(text || "")).digest("hex").slice(0, 32);
}

/** Pages read → one text block (with source markers) and its hash; null when there is too little to go on. */
function combinePages(pages) {
  const good = (Array.isArray(pages) ? pages : []).filter(p => p && p.ok && p.text && p.text.length > 40);
  const text = good.map(p => `[${p.url}]\n${p.text}`).join("\n\n");
  if (text.replace(/\[[^\]]+\]/g, "").trim().length < MIN_TEXT) return null;
  return {text, hash: hashText(good.map(p => p.text).join("\n")), urls: good.map(p => p.url)};
}

/** Gemini: a short factual summary from the pages only. */
function summaryPrompt(docKey, combinedText) {
  const site = SITES[docKey];
  return [
    `You write BOT DEE's short description of ${site.company}, the company, for FloqR app users.`,
    `Use only facts stated in the website text below (from ${site.origin}). Never add, guess or embellish.`,
    "Cover: what the company does, its main products or services, what stage they are at, and how it relates to FloqR, FloqMedia, Jadz Holdings and SPAAVS, when the text says so.",
    "Leave out people's names, phone numbers, emails and street addresses. No prices or promises unless the text states them.",
    "Write 3 to 5 plain sentences, under 110 words, friendly and clear. Spell FloqR as \"FloqR\".",
    "Return JSON only: {\"text\": \"...\"}.",
    "",
    "Website text:",
    String(combinedText || "").slice(0, 16000)
  ].join("\n");
}

/** The summary from the model, or null. */
function readSummary(parsed) {
  if (!parsed || typeof parsed !== "object") return null;
  const text = String(parsed.text || "").replace(/\s+/g, " ").trim();
  if (text.length < 60 || text.length > 1200) return null;
  if (/https?:\/\//i.test(text) && text.length < 120) return null;
  return text;
}

/** Webhook key check: compare the hash of the given key with the stored hash, in constant time. */
function webhookKeyOk(given, storedHash) {
  const key = String(given || "").trim();
  const stored = String(storedHash || "");
  if (key.length < 30 || !/^[a-f0-9]{64}$/.test(stored)) return false;
  const a = Buffer.from(crypto.createHash("sha256").update(key).digest("hex"));
  const b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function newWebhookKey() {
  const key = crypto.randomBytes(32).toString("base64url");
  return {key, hash: crypto.createHash("sha256").update(key).digest("hex")};
}

/** Owner email when new text waits for approval. */
function approvalEmail({updates, adminUrl}) {
  const lines = updates.map(u => `• ${u.label}: ${u.text}`);
  return {
    subject: `BOT DEE: new ${updates.map(u => u.company).join(" and ")} text waiting for your approval`,
    textBody: [
      "BOT DEE read the company websites and found changes. The new text has been corrected and translated, and waits for your approval before BOT DEE uses it:",
      "",
      ...lines,
      "",
      `Approve or edit in Master Admin → Features Mgmt → BOT DEE → Knowledge: ${adminUrl}`,
      "Until you approve, BOT DEE keeps saying the last approved text."
    ].join("\n")
  };
}

module.exports = {
  USER_AGENT,
  MAX_PAGE_BYTES,
  MIN_TEXT,
  WEBHOOK_MIN_GAP_MS,
  SITES,
  pageUrls,
  htmlToText,
  robotsDisallows,
  hashText,
  combinePages,
  summaryPrompt,
  readSummary,
  webhookKeyOk,
  newWebhookKey,
  approvalEmail
};
