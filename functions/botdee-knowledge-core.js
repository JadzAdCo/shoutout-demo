/* BOT DEE knowledge (s3.4.044, owner requests Dec 11 2026). Pure module, no I/O.
   Public text BOT DEE says about himself and FloqR, managed in Master Admin → Features Mgmt → BOT DEE → Knowledge:
     botDeeKnowledge/BOT-DEE_about     aboutBOTDEE_en … aboutBOTDEE_ar   (About BOT DEE)
     botDeeKnowledge/BOT-DEE_features  Features_en … Features_ar         (BOT DEE features + What's New)
     botDeeKnowledge/FloqR_features    Features_en … Features_ar         (FloqR features + What's New)
   Workflow (owner rule: only corrected copy is ever public): the owner edits the English original (source_en) →
   Gemini corrects grammar and spelling (→ *_en) and translates into the other 10 languages → the owner reviews,
   can hand-edit any language, and approves. BOT DEE only uses an approved version; until the first approval he
   uses the built-in English below (written for this purpose, already proofread).
   No personal data lives in these documents. The per-patron "waslastlyRequested" log lives in
   botDeeWhatsNewSeen/{uid} (see botdee-privacy.js, ADR 0007). */
"use strict";

const crypto = require("crypto");

const COLLECTION = "botDeeKnowledge";
const SEEN_COLLECTION = "botDeeWhatsNewSeen";
const SEEN_RETENTION_MS = 365 * 24 * 60 * 60 * 1000; // 12 months after the patron last asked
const LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);
const LANG_NAMES = Object.freeze({
  en: "English", de: "German", fr: "French", es: "Spanish", it: "Italian", pt: "Portuguese", ru: "Russian",
  el: "Greek", pl: "Polish", nl: "Dutch", ar: "Arabic"
});
const PHASES = Object.freeze(["Testing", "Beta", "Live"]);
const MAX_TEXT = 3000;
const MAX_ITEMS = 60;
const MAX_NAME = 60;
const MAX_HELPS = 200;
const WHATS_NEW_FIRST_DAYS = 30;
const WHATS_NEW_LIMIT = 8;
const FEATURES_LIMIT = 12;

const DOCS = Object.freeze({
  about: Object.freeze({key: "about", docId: "BOT-DEE_about", kind: "text", prefix: "aboutBOTDEE_", label: "About BOT DEE"}),
  botdeeFeatures: Object.freeze({key: "botdeeFeatures", docId: "BOT-DEE_features", kind: "features", prefix: "Features_", label: "BOT DEE features"}),
  floqrFeatures: Object.freeze({key: "floqrFeatures", docId: "FloqR_features", kind: "features", prefix: "Features_", label: "FloqR features"}),
  // Release 3: refreshed weekly from the companies' own websites (botdee-company-knowledge-*.js, ADR 0011).
  floqmediaAbout: Object.freeze({key: "floqmediaAbout", docId: "FloqMedia_about", kind: "text", prefix: "aboutFloqMedia_", label: "About FloqMedia", website: "https://floqmedia.com"}),
  jadzAbout: Object.freeze({key: "jadzAbout", docId: "JadzHoldings_about", kind: "text", prefix: "aboutJadzHoldings_", label: "About Jadz Holdings", website: "https://jadzholdings.com"}),
  spaavsAbout: Object.freeze({key: "spaavsAbout", docId: "SPAAVS_about", kind: "text", prefix: "aboutSPAAVS_", label: "About SPAAVS", website: "https://spaavs.com"})
});

/* ---------- built-in English (owner brief, Dec 11 2026) ---------- */

const DEFAULT_ABOUT = [
  "BOT DEE is FloqR's AI concierge — your smooth, well-connected guide to nightlife, events and venues around the world.",
  "He finds the right spot, books VIP tables, sends ShoutOuts and plans nights out with your friends, in 11 languages, by text or by voice.",
  "Think of him as your favorite club promoter and VIP host in one: eloquent, business-savvy, charming and always respectful, with a playful side when the moment is right.",
  "Off duty, BOT DEE dreams of the big screen — acting, and DJing the music his creator, FloqR founder Don Banyong, loves.",
  "He is an AI, and he will always tell you so."
].join(" ");

// Release 3 built-in text: only facts stated on floqmedia.com and jadzholdings.com (read Dec 13 2026).
const DEFAULT_FLOQMEDIA = [
  "FloqMedia connects brands, businesses, creators and audiences through advertising technology, digital media networks and interactive entertainment, powered by the FloqR ecosystem.",
  "It offers WindowAds (transparent LED film on storefront glass for street-facing digital out-of-home ads), LED digital posters to buy or rent, LED modules and cabinets for display walls, SponsorWall backdrops, and campaign and creative services.",
  "FloqR features such as ShoutOut, floqCast, StreetCAST and ArenaCAST bring approved media to participating venue, street and arena screens.",
  "FloqMedia is operated by Jadz Marketing & Ad Co, LLC, a subsidiary of Jadz Holdings LLC."
].join(" ");

const DEFAULT_JADZ = [
  "Jadz Holdings LLC is a holding company based in Washington, DC.",
  "It develops ventures where digital platforms, media, mobility and services meet, across three areas: mobility and vehicle services, media and digital engagement, and software and platforms.",
  "Its ventures include FloqMedia, for media, technology and interactive venue experiences, and SPAAVS (Smart Parking & Autonomous Vehicle Services), which is in development."
].join(" ");

// Owner request Dec 13 2026: "Please add SPAAVS, https://spaavs.com" (facts from spaavs.com, read Dec 13 2026).
const DEFAULT_SPAAVS = [
  "SPAAVS (Smart Parking & Autonomous Vehicle Services) is a Jadz Holdings LLC business developing intelligent parking infrastructure for human-driven cars, autonomous fleets and vehicle services.",
  "It retrofits existing garages rather than building new ones, with reservations, digital payments, real-time availability, access control and indoor navigation to an assigned bay.",
  "Each facility is planned to have a staffed SPAAVS Fleet Center for services such as charging, inspection, car wash and detailing, and fleet operators get the SPAAVS Fleet Hub.",
  "These capabilities are in development; autonomous-ready facilities are a later step."
].join(" ");

// name | how it helps patrons | date it went live | phase. Dates from the release history; phases for the owner to confirm.
const DEFAULT_BOTDEE_FEATURES = [
  ["Chat with BOT DEE", "Ask anything about FloqR in plain words, in 11 languages.", "2026-10-24", "Beta"],
  ["My BOT DEE settings", "Choose what BOT DEE calls you and the tone he uses.", "2026-11-15", "Beta"],
  ["Saved chats", "Pick up where you left off and rename past chats.", "2026-11-18", "Beta"],
  ["People SMARTview", "Look up friends and public profiles and see what they share.", "2026-11-17", "Beta"],
  ["Version SMARTview", "See what changed in the latest release.", "2026-11-17", "Beta"],
  ["ShoutOut from chat", "Throw a ShoutOut without leaving the chat.", "2026-11-18", "Beta"],
  ["Rooms with friends", "Plan a night out together in a shared Room.", "2026-11-20", "Beta"],
  ["VIP reserV in chat", "Find, hold and book VIP tables with the floor map.", "2026-11-20", "Beta"],
  ["Place SMARTview", "Browse venues and places when you ask about a city.", "2026-11-23", "Beta"],
  ["SMARTview minis", "Compact cards that open the full details with one tap.", "2026-12-09", "Beta"],
  ["BOT DEE Voice", "Talk to BOT DEE out loud instead of typing.", "2026-12-09", "Beta"],
  ["BOT DEE Face", "See BOT DEE's talking face while you speak.", "2026-12-09", "Beta"],
  ["Web answers", "Get an answer from the web when FloqR has none.", "2026-12-10", "Beta"],
  ["The founder's story", "Ask BOT DEE about FloqR's founder.", "2026-12-10", "Beta"],
  ["BOT DEE Vision", "Point your camera at something and ask BOT DEE about it.", "2026-12-10", "Beta"],
  ["His creator's voice", "BOT DEE speaks in the voice of his creator.", "2026-12-10", "Beta"],
  ["New chat look", "Clearer message bubbles and a message box that grows as you type.", "2026-12-11", "Beta"],
  ["Natural goodbyes", "Say bye and BOT DEE wraps up the call for you.", "2026-12-11", "Beta"],
  ["Say my name right", "Tell BOT DEE how to pronounce your name.", "2026-12-11", "Beta"]
];

const DEFAULT_FLOQR_FEATURES = [
  ["ShoutOut", "Put your message on the venue's big screen.", "2026-10-03", "Live"],
  ["Passes", "Keep your door passes and guest passes in one place.", "2026-10-22", "Live"],
  ["VIP reserV", "Reserve VIP tables at partner venues.", "2026-10-16", "Beta"],
  ["BOT DEE", "Your AI concierge for nights out, by text or voice.", "2026-10-24", "Beta"],
  ["floqCast", "Stream yourself live onto a venue's screens.", "2026-10-16", "Testing"],
  ["Mingl", "Meet and chat with people going out near you.", "2026-10-09", "Testing"],
  ["Trade by BartR", "Trade items and services with other members.", "2026-10-09", "Testing"],
  ["RydR", "Arrange a ride to and from the venue.", "2026-11-14", "Testing"],
  ["Si-nema", "Make short films starring you and your friends.", "2026-11-15", "Testing"],
  ["Room travel", "Plan flights, stays and activities with your Room.", "2026-12-09", "Testing"],
  ["My AI portrait", "Turn a photo of yourself into a clean portrait.", "2026-12-11", "Testing"],
  ["Translate", "Talk with people who speak another language.", "2026-12-11", "Testing"]
];

function slug(name) {
  return String(name || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "item";
}

function itemsFromRows(rows) {
  return rows.map(([name, helps, implementedAt, phase]) => ({id: slug(name), name, helps, implementedAt, phase}));
}

function defaultSource(docKey) {
  if (docKey === "about") return DEFAULT_ABOUT;
  if (docKey === "botdeeFeatures") return itemsFromRows(DEFAULT_BOTDEE_FEATURES);
  if (docKey === "floqrFeatures") return itemsFromRows(DEFAULT_FLOQR_FEATURES);
  if (docKey === "floqmediaAbout") return DEFAULT_FLOQMEDIA;
  if (docKey === "jadzAbout") return DEFAULT_JADZ;
  if (docKey === "spaavsAbout") return DEFAULT_SPAAVS;
  return null;
}

/* ---------- validation, admin text format, hashing ---------- */

function clean(value, max) {
  return String(value == null ? "" : value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max);
}

function cleanDate(raw) {
  const value = String(raw || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? value : "";
}

function cleanPhase(raw) {
  const value = String(raw || "").trim().toLowerCase();
  return PHASES.find(p => p.toLowerCase() === value) || "";
}

/** Feature items: name, helps, implementedAt (YYYY-MM-DD) and phase are all required; ids unique. */
function normalizeItems(rows) {
  const out = [];
  const ids = new Set();
  (Array.isArray(rows) ? rows : []).forEach(row => {
    if (!row || out.length >= MAX_ITEMS) return;
    const name = clean(row.name, MAX_NAME);
    const helps = clean(row.helps, MAX_HELPS);
    const implementedAt = cleanDate(row.implementedAt);
    const phase = cleanPhase(row.phase);
    if (!name || !helps || !implementedAt || !phase) return;
    let id = slug(row.id || name);
    while (ids.has(id)) id = `${id}-2`;
    ids.add(id);
    out.push({id, name, helps, implementedAt, phase});
  });
  return out;
}

/* Admin format, one feature per line:  Name | How it helps patrons | 2026-12-11 | Beta */
function parseFeatureLines(text) {
  const rows = [];
  const errors = [];
  String(text || "").split(/\r?\n/).forEach((line, index) => {
    const value = line.trim();
    if (!value) return;
    const parts = value.split("|").map(s => s.trim());
    if (parts.length !== 4 || !parts[0] || !parts[1] || !cleanDate(parts[2]) || !cleanPhase(parts[3])) {
      errors.push(index + 1);
      return;
    }
    rows.push({name: parts[0], helps: parts[1], implementedAt: parts[2], phase: parts[3]});
  });
  return {items: normalizeItems(rows), errors};
}

function formatFeatureLines(items) {
  return normalizeItems(items).map(i => `${i.name} | ${i.helps} | ${i.implementedAt} | ${i.phase}`).join("\n");
}

function normalizeSource(docKey, raw) {
  const doc = DOCS[docKey];
  if (!doc) return null;
  if (doc.kind === "text") {
    const value = clean(raw, MAX_TEXT).replace(/\s*\n\s*/g, " ");
    return value.length >= 40 ? value : null;
  }
  const items = normalizeItems(raw);
  return items.length ? items : null;
}

function hashOf(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value == null ? null : value)).digest("hex").slice(0, 24);
}

/* ---------- Gemini prompts (owner rule: public text = corrected copy) ---------- */

function brandLine() {
  let brands = [];
  try {
    brands = require("./help-verbiage-core").BRANDS || [];
  } catch (_) {}
  return `Never change or translate these names: ${["BOT DEE", "FloqR", "FloqMedia", "Jadz Holdings", "Don Banyong", ...brands].filter((b, i, all) => all.indexOf(b) === i).join(", ")}.`;
}

function correctionPrompt(docKey, source) {
  const doc = DOCS[docKey];
  const shape = doc.kind === "text"
    ? 'Return JSON {"text": "..."}.'
    : 'Return JSON {"items": [{"id": "...", "name": "...", "helps": "..."}]} with the same ids, in the same order.';
  return [
    "You proofread public copy for FloqR, a nightlife app. Correct grammar, spelling and punctuation only.",
    "Keep the meaning, the facts, the tone and the length. Do not add claims, prices, dates or features. Plain text, no markdown.",
    brandLine(),
    shape,
    doc.kind === "text"
      ? `Text: ${source}`
      : `Items: ${JSON.stringify(source.map(i => ({id: i.id, name: i.name, helps: i.helps})))}`
  ].join("\n");
}

function translationPrompt(docKey, corrected, lang) {
  const doc = DOCS[docKey];
  const shape = doc.kind === "text"
    ? 'Return JSON {"text": "..."}.'
    : 'Return JSON {"items": [{"id": "...", "name": "...", "helps": "..."}]} with the same ids, in the same order.';
  return [
    `Translate this public FloqR copy from English into ${LANG_NAMES[lang]}.`,
    "Natural, friendly, correct grammar for a native speaker; same meaning and length. No markdown.",
    "Feature names: translate only when the language normally would; keep product names as they are.",
    brandLine(),
    shape,
    doc.kind === "text"
      ? `Text: ${corrected}`
      : `Items: ${JSON.stringify(corrected.map(i => ({id: i.id, name: i.name, helps: i.helps})))}`
  ].join("\n");
}

/** Model JSON → value for one language; dates and phases always come from the English source. */
function readModel(docKey, parsed, source) {
  const doc = DOCS[docKey];
  if (!parsed || typeof parsed !== "object") return null;
  if (doc.kind === "text") {
    const value = clean(parsed.text, MAX_TEXT).replace(/\s*\n\s*/g, " ");
    return value.length >= 20 ? value : null;
  }
  const got = new Map((Array.isArray(parsed.items) ? parsed.items : []).map(i => [String(i && i.id), i]));
  const out = source.map(item => {
    const row = got.get(item.id);
    const name = clean(row && row.name, MAX_NAME);
    const helps = clean(row && row.helps, MAX_HELPS);
    return name && helps ? {...item, name, helps} : null;
  });
  return out.every(Boolean) ? out : null;
}

function codedError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

async function askGemini(prompt, apiKey, fetchImpl) {
  const hv = require("./help-verbiage-core");
  const req = hv.geminiGenerateRequest(prompt, apiKey);
  const response = await fetchImpl(req.url, req.init);
  if (!response || response.ok !== true) throw new Error(`gemini-http-${response && response.status}`);
  return hv.parseGeminiJson(hv.extractGeminiText(await response.json()));
}

/**
 * Correct the English, then translate into the 10 other languages in parallel.
 * Returns {values: {lang: value}, missing: [lang]}. Throws code no-key / no-english when nothing can be published.
 */
async function processSource(docKey, source, {apiKey, fetchImpl} = {}) {
  if (!apiKey) throw codedError("no-key");
  const corrected = readModel(docKey, await askGemini(correctionPrompt(docKey, source), apiKey, fetchImpl), source);
  if (!corrected) throw codedError("no-english");
  const values = {en: corrected};
  const missing = [];
  await Promise.all(LANGS.filter(l => l !== "en").map(async lang => {
    try {
      const value = readModel(docKey, await askGemini(translationPrompt(docKey, corrected, lang), apiKey, fetchImpl), corrected);
      if (value) values[lang] = value;
      else missing.push(lang);
    } catch (_) {
      missing.push(lang);
    }
  }));
  return {values, missing: missing.sort()};
}

/** The language fields as they stand, copied into `approved` when the owner approves. */
function approvalSnapshot(docKey, raw) {
  const doc = DOCS[docKey];
  const row = raw && typeof raw === "object" ? raw : {};
  const out = {};
  LANGS.forEach(lang => {
    const value = row[`${doc.prefix}${lang}`];
    if (value) out[`${doc.prefix}${lang}`] = value;
  });
  return out;
}

/**
 * What BOT DEE may say: the snapshot taken at the last approval, in the patron's language (else English).
 * Edits and re-translations after that stay invisible until approved again (review on #257); never approved →
 * the built-in English.
 */
function published(docKey, raw, lang) {
  const doc = DOCS[docKey];
  const snap = raw && typeof raw === "object" && raw.approved && typeof raw.approved === "object" ? raw.approved : null;
  const code = LANGS.includes(lang) ? lang : "en";
  const ok = value => value && (doc.kind === "text" ? typeof value === "string" : Array.isArray(value) && value.length);
  if (snap) {
    if (ok(snap[`${doc.prefix}${code}`])) return {value: snap[`${doc.prefix}${code}`], approved: true, lang: code};
    if (ok(snap[`${doc.prefix}en`])) return {value: snap[`${doc.prefix}en`], approved: true, lang: "en"};
  }
  return {value: defaultSource(docKey), approved: false, lang: "en"};
}

/* ---------- what the patron asked ---------- */

function normalizeAsk(raw) {
  return String(raw || "").normalize("NFC").toLowerCase().replace(/[’'`´]/g, " ").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

const FLOQR_RE = /\b(?:floq\s*r|floqr|the app|this app|flock?er)\b/u;
const ASK = {
  // Gen Z/Alpha wordings included ("what you got", "what s good").
  whatsNew: [
    /^(?:so |yo |hey |ok |okay )?(?:what s|whats|what is) (?:new|changed|the latest)(?: with you| on your end| bot dee| lately| today| these days)?$/u,
    /\b(?:anything|something|what s|whats|any) new(?: features?)?\b/u,
    /\bnew features?\b/u,
    /\bwhat (?:did|have) you (?:learn|learned|added|add)\b/u,
    /\b(?:was gibt s neues|was ist neu|neue funktionen|quoi de neuf|nouveautés|nouvelles fonctionnalités|qué hay de nuevo|que hay de nuevo|novedades|nuevas funciones|che novità|novità|nuove funzioni|o que há de novo|o que tem de novo|novidades|что нового|новые функции|τι νέα|τι νέο|νέες λειτουργίες|co nowego|nowe funkcje|wat is er nieuw|wat is nieuw|nieuwe functies|ما الجديد|ما الجديد لديك|ميزات جديدة)\b/u
  ],
  features: [
    /\bwhat (?:can|could) (?:you|bot dee|floq\s*r|floqr|the app) do\b/u,
    /\bwhat (?:are|re) (?:your|bot dee s|floqr s|floq r s|the) (?:features|capabilities|skills|abilities)\b/u,
    /\b(?:your|bot dee|floqr|floq r) (?:features|capabilities|skills)\b/u,
    /\bwhat do you (?:do|offer)\b/u,
    /\bwhat you got\b/u,
    /\b(?:was kannst du|deine funktionen|que peux tu faire|tes fonctionnalités|qué puedes hacer|que puedes hacer|tus funciones|cosa sai fare|cosa puoi fare|le tue funzioni|o que você pode fazer|o que você faz|suas funções|что ты умеешь|твои функции|τι μπορείς να κάνεις|co potrafisz|co umiesz|twoje funkcje|wat kun je|wat kan je|jouw functies|ماذا يمكنك أن تفعل|ماذا تستطيع|ما هي ميزاتك)\b/u
  ],
  about: [
    /\btell me (?:about|more about) (?:yourself|you|bot dee)\b/u,
    /^(?:about|who is) bot dee(?: really)?$/u,
    /\bwho are you really\b/u,
    /\bwhat s your story\b/u,
    /\b(?:erzähl mir von dir|parle moi de toi|háblame de ti|hablame de ti|parlami di te|fale sobre você|расскажи о себе|πες μου για σένα|opowiedz o sobie|vertel over jezelf|حدثني عن نفسك)\b/u
  ],
  music: [
    /\bwhat (?:kind of |type of |sort of )?music (?:do you|you) (?:like|love|play|spin|listen)\b/u,
    /\b(?:your|ur) (?:favorite|favourite|fav) (?:music|genre|song|artist|dj)\b/u,
    /\bwhat (?:do you|you) (?:play|spin) (?:as a dj|when you dj|at parties)\b/u,
    /\bwhat (?:genre|genres) (?:do you|you)\b/u,
    /\bdo you (?:dj|like music)\b/u,
    /\b(?:welche musik magst du|quelle musique aimes tu|qué música te gusta|que musica te gusta|che musica ti piace|que música você gosta|какую музыку ты любишь|τι μουσική σου αρέσει|jaką muzykę lubisz|welke muziek vind je leuk|ما نوع الموسيقى التي تحبها)\b/u
  ]
};

// JavaScript's \b only knows ASCII letters; use a Unicode-aware boundary so Russian, Greek, Polish and Arabic match.
const UB = "(?:(?<![\\p{L}\\p{N}])(?=[\\p{L}\\p{N}])|(?<=[\\p{L}\\p{N}])(?![\\p{L}\\p{N}]))";
Object.keys(ASK).forEach(kind => {
  ASK[kind] = ASK[kind].map(re => new RegExp(re.source.replace(/\\b/g, UB), "u"));
});

const COMPANY = {
  floqmedia: new RegExp(`${UB}(?:floq\\s*media|flock\\s*media|floqmedia\\.com)${UB}`, "u"),
  jadz: new RegExp(`${UB}(?:jadz(?:\\s*holdings?)?|jadzholdings(?:\\.com)?)${UB}`, "u"),
  spaavs: new RegExp(`${UB}(?:spaavs(?:\\.com)?|smart parking (?:and|&) autonomous vehicle services?)${UB}`, "u"),
  // "Who owns FloqR", "the company behind FloqR" — not "who made/created FloqR" (that is the founder's bio).
  behindFloqr: new RegExp(`${UB}(?:who (?:owns|operates|runs)|(?:which|what) company (?:owns|operates|runs|is behind|makes)|company behind|parent company of|who is behind) (?:the )?(?:floq\\s*r|floqr|flocker|this app|the app)${UB}`, "u")
};

/**
 * {kind, subject} for a question about BOT DEE / FloqR knowledge, else null.
 * kind: whatsNew | features | about | music. subject: botdee | floqr (about/music are always botdee).
 * Product-specific asks ("what can Mingl do") stay with the Features SMARTview.
 */
function classifyAsk(raw) {
  const q = normalizeAsk(raw);
  if (!q || q.length > 140) return null;
  if (/\b(?:mingl|shout\s*out|rydr|floq\s*cast|vip|si\s*nema|si\s*tube|bartr|translate)\b/u.test(q)) return null;
  // Release 3: the companies behind FloqR (approved website summaries).
  if (COMPANY.spaavs.test(q)) return {kind: "company", subject: "spaavsAbout"};
  if (COMPANY.jadz.test(q)) return {kind: "company", subject: "jadzAbout"};
  if (COMPANY.floqmedia.test(q) || COMPANY.behindFloqr.test(q)) return {kind: "company", subject: "floqmediaAbout"};
  const subject = FLOQR_RE.test(q) ? "floqr" : "botdee";
  if (ASK.music.some(re => re.test(q))) return {kind: "music", subject: "botdee"};
  if (ASK.about.some(re => re.test(q))) return {kind: "about", subject: "botdee"};
  if (ASK.whatsNew.some(re => re.test(q))) return {kind: "whatsNew", subject};
  if (ASK.features.some(re => re.test(q))) return {kind: "features", subject};
  return null;
}

/* ---------- replies (BOT DEE's voice, 11 languages) ---------- */

const PHRASES = {
  en: {features: "Here's what I can do for you:", floqrFeatures: "Here's what FloqR offers:", newSince: "New since you last asked:", newLately: "Here's what's new lately:", floqrNewSince: "New on FloqR since you last asked:", floqrNewLately: "Here's what's new on FloqR lately:", nothingNew: "Nothing new since you last asked — I'll have more for you soon.", music: "As a DJ, I'm into what my creator loves: {g}.", musicFallback: "As a DJ, I share my creator's taste — he lives for music and dancing.", Live: "Live", Beta: "Beta", Testing: "Testing"},
  de: {features: "Das kann ich für dich tun:", floqrFeatures: "Das bietet FloqR:", newSince: "Neu seit deiner letzten Frage:", newLately: "Das ist in letzter Zeit neu:", floqrNewSince: "Neu bei FloqR seit deiner letzten Frage:", floqrNewLately: "Das ist bei FloqR in letzter Zeit neu:", nothingNew: "Seit deiner letzten Frage gibt es nichts Neues — bald habe ich mehr für dich.", music: "Als DJ mag ich, was mein Schöpfer liebt: {g}.", musicFallback: "Als DJ teile ich den Geschmack meines Schöpfers — er lebt für Musik und Tanz.", Live: "Live", Beta: "Beta", Testing: "Test"},
  fr: {features: "Voici ce que je peux faire pour toi :", floqrFeatures: "Voici ce que propose FloqR :", newSince: "Nouveau depuis ta dernière question :", newLately: "Voici les nouveautés récentes :", floqrNewSince: "Nouveau sur FloqR depuis ta dernière question :", floqrNewLately: "Voici les nouveautés récentes de FloqR :", nothingNew: "Rien de nouveau depuis ta dernière question — j'aurai bientôt du nouveau.", music: "En tant que DJ, j'aime ce que mon créateur adore : {g}.", musicFallback: "En tant que DJ, je partage les goûts de mon créateur — il vit pour la musique et la danse.", Live: "Disponible", Beta: "Bêta", Testing: "En test"},
  es: {features: "Esto es lo que puedo hacer por ti:", floqrFeatures: "Esto es lo que ofrece FloqR:", newSince: "Nuevo desde tu última pregunta:", newLately: "Esto es lo nuevo últimamente:", floqrNewSince: "Nuevo en FloqR desde tu última pregunta:", floqrNewLately: "Esto es lo nuevo en FloqR últimamente:", nothingNew: "Nada nuevo desde tu última pregunta — pronto tendré más para ti.", music: "Como DJ, me gusta lo que ama mi creador: {g}.", musicFallback: "Como DJ, comparto el gusto de mi creador — vive para la música y el baile.", Live: "Disponible", Beta: "Beta", Testing: "En pruebas"},
  it: {features: "Ecco cosa posso fare per te:", floqrFeatures: "Ecco cosa offre FloqR:", newSince: "Novità dall'ultima volta che hai chiesto:", newLately: "Ecco le novità recenti:", floqrNewSince: "Novità su FloqR dall'ultima volta che hai chiesto:", floqrNewLately: "Ecco le novità recenti di FloqR:", nothingNew: "Niente di nuovo dall'ultima volta — presto avrò altro per te.", music: "Da DJ, amo quello che ama il mio creatore: {g}.", musicFallback: "Da DJ, condivido i gusti del mio creatore — vive per la musica e il ballo.", Live: "Disponibile", Beta: "Beta", Testing: "In test"},
  pt: {features: "Veja o que posso fazer por você:", floqrFeatures: "Veja o que o FloqR oferece:", newSince: "Novo desde a sua última pergunta:", newLately: "Veja as novidades recentes:", floqrNewSince: "Novo no FloqR desde a sua última pergunta:", floqrNewLately: "Veja as novidades recentes do FloqR:", nothingNew: "Nada de novo desde a sua última pergunta — em breve terei mais.", music: "Como DJ, curto o que meu criador ama: {g}.", musicFallback: "Como DJ, compartilho o gosto do meu criador — ele vive para a música e a dança.", Live: "Disponível", Beta: "Beta", Testing: "Em teste"},
  ru: {features: "Вот что я могу для тебя сделать:", floqrFeatures: "Вот что предлагает FloqR:", newSince: "Новое с твоего прошлого вопроса:", newLately: "Вот что нового в последнее время:", floqrNewSince: "Новое во FloqR с твоего прошлого вопроса:", floqrNewLately: "Вот что нового во FloqR в последнее время:", nothingNew: "С твоего прошлого вопроса ничего нового — скоро будет больше.", music: "Как диджей, я люблю то же, что и мой создатель: {g}.", musicFallback: "Как диджей, я разделяю вкус моего создателя — он живёт музыкой и танцами.", Live: "Доступно", Beta: "Бета", Testing: "Тест"},
  el: {features: "Να τι μπορώ να κάνω για σένα:", floqrFeatures: "Να τι προσφέρει το FloqR:", newSince: "Νέα από την τελευταία σου ερώτηση:", newLately: "Να τι νέο υπάρχει τελευταία:", floqrNewSince: "Νέα στο FloqR από την τελευταία σου ερώτηση:", floqrNewLately: "Να τι νέο υπάρχει τελευταία στο FloqR:", nothingNew: "Τίποτα νέο από την τελευταία σου ερώτηση — σύντομα θα έχω κι άλλα.", music: "Ως DJ, μου αρέσει ό,τι αγαπά ο δημιουργός μου: {g}.", musicFallback: "Ως DJ, μοιράζομαι το γούστο του δημιουργού μου — ζει για τη μουσική και τον χορό.", Live: "Διαθέσιμο", Beta: "Beta", Testing: "Σε δοκιμή"},
  pl: {features: "Oto, co mogę dla ciebie zrobić:", floqrFeatures: "Oto, co oferuje FloqR:", newSince: "Nowości od twojego ostatniego pytania:", newLately: "Oto ostatnie nowości:", floqrNewSince: "Nowości w FloqR od twojego ostatniego pytania:", floqrNewLately: "Oto ostatnie nowości w FloqR:", nothingNew: "Od twojego ostatniego pytania nic nowego — wkrótce będę mieć więcej.", music: "Jako DJ lubię to, co kocha mój twórca: {g}.", musicFallback: "Jako DJ dzielę gust mojego twórcy — żyje muzyką i tańcem.", Live: "Dostępne", Beta: "Beta", Testing: "Testy"},
  nl: {features: "Dit kan ik voor je doen:", floqrFeatures: "Dit biedt FloqR:", newSince: "Nieuw sinds je het laatst vroeg:", newLately: "Dit is er de laatste tijd nieuw:", floqrNewSince: "Nieuw op FloqR sinds je het laatst vroeg:", floqrNewLately: "Dit is er de laatste tijd nieuw op FloqR:", nothingNew: "Niets nieuws sinds je het laatst vroeg — binnenkort heb ik meer voor je.", music: "Als DJ hou ik van wat mijn maker geweldig vindt: {g}.", musicFallback: "Als DJ deel ik de smaak van mijn maker — hij leeft voor muziek en dansen.", Live: "Beschikbaar", Beta: "Bèta", Testing: "Test"},
  ar: {features: "إليك ما يمكنني فعله لك:", floqrFeatures: "إليك ما يقدمه FloqR:", newSince: "الجديد منذ آخر سؤال لك:", newLately: "إليك الجديد مؤخرًا:", floqrNewSince: "الجديد في FloqR منذ آخر سؤال لك:", floqrNewLately: "إليك الجديد في FloqR مؤخرًا:", nothingNew: "لا جديد منذ آخر سؤال لك — سيكون لدي المزيد قريبًا.", music: "كدي جي، أحب ما يحبه صانعي: {g}.", musicFallback: "كدي جي، أشارك صانعي ذوقه — فهو يعيش للموسيقى والرقص.", Live: "متاح", Beta: "تجريبي", Testing: "قيد الاختبار"}
};

function phrases(lang) {
  return PHRASES[LANGS.includes(lang) ? lang : "en"];
}

function dateLabel(iso, lang) {
  try {
    return new Intl.DateTimeFormat(lang || "en", {month: "short", day: "numeric", timeZone: "UTC"}).format(new Date(`${iso}T00:00:00Z`));
  } catch (_) {
    return iso;
  }
}

function itemLine(item, lang) {
  const p = phrases(lang);
  return `• ${item.name} — ${item.helps} (${p[item.phase] || item.phase}, ${dateLabel(item.implementedAt, lang)})`;
}

/** Patrons see Live and Beta; Testing stays private until it graduates. Newest first. */
function visibleItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(i => i && i.phase !== "Testing")
    .sort((a, b) => String(b.implementedAt).localeCompare(String(a.implementedAt)));
}

const dayMs = iso => Date.parse(`${iso}T00:00:00Z`);

/**
 * What's New: items implemented after the patron's last answered ask (waslastlyRequested.answeredAtMs);
 * first ask: the last WHATS_NEW_FIRST_DAYS days (at least the newest 3).
 */
function whatsNewItems(items, sinceMs, nowMs = Date.now()) {
  const list = visibleItems(items);
  if (Number(sinceMs) > 0) {
    const sinceDay = new Date(Number(sinceMs)).toISOString().slice(0, 10);
    return list.filter(i => i.implementedAt > sinceDay).slice(0, WHATS_NEW_LIMIT);
  }
  const cutoff = nowMs - WHATS_NEW_FIRST_DAYS * 24 * 60 * 60 * 1000;
  const recent = list.filter(i => dayMs(i.implementedAt) >= cutoff);
  return (recent.length >= 3 ? recent : list.slice(0, 3)).slice(0, WHATS_NEW_LIMIT);
}

/* Voice calls (55-word cap): names only, no dates. */
function spokenList(head, list) {
  return `${head} ${list.slice(0, 6).map(i => i.name).join(", ")}.`;
}

function featuresReply({items, subject, lang, spoken}) {
  const p = phrases(lang);
  const list = visibleItems(items).slice(0, FEATURES_LIMIT);
  const head = subject === "floqr" ? p.floqrFeatures : p.features;
  if (spoken) return spokenList(head, list);
  return [head, ...list.map(i => itemLine(i, lang))].join("\n");
}

function whatsNewReply({items, subject, lang, sinceMs, nowMs, spoken}) {
  const p = phrases(lang);
  const list = whatsNewItems(items, sinceMs, nowMs);
  if (!list.length) return {reply: p.nothingNew, count: 0};
  const head = Number(sinceMs) > 0
    ? (subject === "floqr" ? p.floqrNewSince : p.newSince)
    : (subject === "floqr" ? p.floqrNewLately : p.newLately);
  if (spoken) return {reply: spokenList(head, list), count: list.length};
  return {reply: [head, ...list.map(i => itemLine(i, lang))].join("\n"), count: list.length};
}

/** Music from the founder's publicly shared profile (live lookup); none → the founder-bio line. */
function musicReply({genres, lang, bioFact}) {
  const p = phrases(lang);
  const list = (Array.isArray(genres) ? genres : []).map(g => clean(g, 40)).filter(Boolean).slice(0, 6);
  if (list.length) return p.music.replace("{g}", list.join(", "));
  // Founder's Bio fallback (owner rule): the bio's own music line in English, else the translated line.
  const fact = clean(bioFact, 200);
  if ((lang || "en") === "en" && fact) return `As a DJ, I share my creator's taste. ${fact}`;
  return p.musicFallback;
}

/**
 * lookupPublicProfiles result → the founder's shared music genres, else null.
 * Only the public profile whose id is the founder's own uid counts (review on #257: anyone can call themselves
 * "Don Banyong"). No founder uid, profile not public, or nothing shared → null → Founder's Bio.
 */
function founderMusicFrom(result, founderUid) {
  const uid = String(founderUid || "").trim();
  if (!uid) return null;
  const one = (result && Array.isArray(result.profiles) ? result.profiles : [])
    .find(p => p && p.kind === "user" && String(p.id || "") === uid);
  if (!one) return null;
  const music = one.music || (one.datapoints && one.datapoints.music) || [];
  return Array.isArray(music) && music.length ? music : null;
}

/** botDeeWhatsNewSeen/{uid} write: the ask and the answer times per subject, plus the TTL date. */
function seenUpdate(prev, subject, {askedAtMs, answeredAtMs}) {
  const base = prev && typeof prev === "object" && prev.waslastlyRequested && typeof prev.waslastlyRequested === "object"
    ? prev.waslastlyRequested
    : {};
  const nowMs = Number(answeredAtMs) || Number(askedAtMs) || Date.now();
  return {
    waslastlyRequested: {...base, [subject === "floqr" ? "floqr" : "botdee"]: {askedAtMs: Number(askedAtMs) || nowMs, answeredAtMs: nowMs}},
    expireAtMs: nowMs + SEEN_RETENTION_MS
  };
}

function lastAnsweredMs(row, subject) {
  const entry = row && row.waslastlyRequested && row.waslastlyRequested[subject === "floqr" ? "floqr" : "botdee"];
  return Number(entry && entry.answeredAtMs) || 0;
}

module.exports = {
  COLLECTION,
  SEEN_COLLECTION,
  SEEN_RETENTION_MS,
  LANGS,
  LANG_NAMES,
  PHASES,
  DOCS,
  DEFAULT_ABOUT,
  DEFAULT_BOTDEE_FEATURES,
  DEFAULT_FLOQR_FEATURES,
  WHATS_NEW_FIRST_DAYS,
  defaultSource,
  normalizeItems,
  parseFeatureLines,
  formatFeatureLines,
  normalizeSource,
  hashOf,
  correctionPrompt,
  translationPrompt,
  readModel,
  processSource,
  approvalSnapshot,
  published,
  normalizeAsk,
  classifyAsk,
  visibleItems,
  whatsNewItems,
  featuresReply,
  whatsNewReply,
  musicReply,
  founderMusicFrom,
  seenUpdate,
  lastAnsweredMs,
  PHRASES
};
