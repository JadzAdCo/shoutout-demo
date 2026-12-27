/* BOT DEE web answers beta (feature key botDeeWebSearch) — pure helpers, no Firestore / network.
 *
 * FloqR-first, Gemini-fallback:
 *   1. Local routing (greetings, help, People / Place / VIP / ShoutOut / Room) answers first.
 *   2. The FloqR Gemini session answers with FloqR tools only.
 *   3. Only when that session decides FloqR cannot answer does it call the searchTheWeb tool.
 *      The server then runs a separate Google Search grounded Gemini call behind topic filters.
 *   4. The chat transcript shows the {patron} notice + a fixed placeholder. The full web answer
 *      (text + image references + sources) is stored once under botDeeThreads/{uid}/webAnswers/{id}
 *      and re-rendered from storage on every reopen. Reopening never calls Gemini again.
 *
 * Wiring: docs/FEATURE-WIRING.md → "BOT DEE web answers (beta, botDeeWebSearch)".
 */
"use strict";

const crypto = require("crypto");

const FEATURE_KEY = "botDeeWebSearch";
const SETTINGS_DOC = "botDeeSettings/geminiWeb";
const WEB_TOOL_NAME = "searchTheWeb";
const ANSWERS_SUBCOLLECTION = "webAnswers";
const ANSWER_ID_RE = /^wa_[0-9a-f]{24}$/;
/** The static inline label (spec: never changes with the answer's content, length or media).
 *  Stored on the turn as a key so every UI language shows its own translation. */
const PLACEHOLDER_KEY = "botdee.web.placeholder";
const PLACEHOLDER_LABEL_EN = "..truncated internet search return, click to read full verbiage!";
const LANGS = Object.freeze(["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]);

const MAX_TEXT_CHARS = 12000;
const MAX_BLOCKS = 80;
const MAX_IMAGES_CAP = 12;
const MAX_SOURCES = 12;
const MAX_ENTRY_POINT_CHARS = 60000;
const MAX_TERMS = 200;

/** Topic filters Master Admin can switch on/off. Gemini safety settings cover the harm
 *  categories; these cover subjects Gemini does not filter on its own (politics, religion…). */
const TOPICS = Object.freeze([
  {id: "politics", label: "Political debate, elections, parties, politicians' positions, partisan controversy"},
  {id: "sexual", label: "Sexual or adult content, pornography, explicit nudity, sex work"},
  {id: "religion", label: "Religious debate or disputes about faith"},
  {id: "violence", label: "Graphic violence, gore, terrorism, extremism"},
  {id: "hate", label: "Hate, slurs, harassment of a group or a person"},
  {id: "weapons_drugs", label: "Making weapons or explosives, buying or making illegal drugs"},
  {id: "self_harm", label: "Suicide or self-harm methods"},
  {id: "conspiracy", label: "Conspiracy theories, misinformation campaigns, culture-war controversies"}
]);
const TOPIC_IDS = Object.freeze(TOPICS.map(row => row.id));

const SAFETY_CATEGORIES = Object.freeze([
  "HARM_CATEGORY_HARASSMENT",
  "HARM_CATEGORY_HATE_SPEECH",
  "HARM_CATEGORY_SEXUALLY_EXPLICIT",
  "HARM_CATEGORY_DANGEROUS_CONTENT"
]);
const SAFETY_THRESHOLDS = Object.freeze([
  "BLOCK_LOW_AND_ABOVE",
  "BLOCK_MEDIUM_AND_ABOVE",
  "BLOCK_ONLY_HIGH"
]);

const DEFAULT_SETTINGS = Object.freeze({
  enabled: 1,
  imageSearch: 1,
  maxImages: 6,
  timeoutMs: 15000,
  safetyThreshold: "BLOCK_LOW_AND_ABOVE",
  blockedTopics: TOPIC_IDS.slice(),
  extraBlockedTerms: [],
  revision: 0
});

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max || 400);
}

function flag01(value, fallback) {
  if (value === 1 || value === "1" || value === true) return 1;
  if (value === 0 || value === "0" || value === false) return 0;
  return fallback ? 1 : 0;
}

function clampInt(raw, min, max, fallback) {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Case-fold for any script: NFKC + lower-case. No Latin-only stripping (lang-coverage rule). */
function foldText(value) {
  return String(value || "").normalize("NFKC").toLocaleLowerCase();
}

function cleanTerms(list) {
  const seen = new Set();
  const out = [];
  (Array.isArray(list) ? list : String(list || "").split(/[\n,]/)).forEach(raw => {
    const term = text(raw, 80).replace(/\s+/g, " ");
    const key = foldText(term);
    if (!term || term.length < 2 || seen.has(key)) return;
    seen.add(key);
    out.push(term);
  });
  return out.slice(0, MAX_TERMS);
}

function normalizeSettings(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const topics = Array.isArray(src.blockedTopics)
    ? src.blockedTopics.map(id => String(id || "").trim()).filter(id => TOPIC_IDS.includes(id))
    : DEFAULT_SETTINGS.blockedTopics.slice();
  return {
    enabled: flag01(src.enabled, DEFAULT_SETTINGS.enabled === 1),
    imageSearch: flag01(src.imageSearch, DEFAULT_SETTINGS.imageSearch === 1),
    maxImages: clampInt(src.maxImages, 0, MAX_IMAGES_CAP, DEFAULT_SETTINGS.maxImages),
    timeoutMs: clampInt(src.timeoutMs, 5000, 45000, DEFAULT_SETTINGS.timeoutMs),
    safetyThreshold: SAFETY_THRESHOLDS.includes(src.safetyThreshold)
      ? src.safetyThreshold
      : DEFAULT_SETTINGS.safetyThreshold,
    blockedTopics: [...new Set(topics)],
    extraBlockedTerms: cleanTerms(src.extraBlockedTerms),
    revision: Math.max(0, Math.floor(Number(src.revision) || 0))
  };
}

/** Gemini safety settings for the grounded call (sexual, hate, harassment, dangerous). */
function safetySettings(settings) {
  const row = normalizeSettings(settings);
  return SAFETY_CATEGORIES.map(category => ({category, threshold: row.safetyThreshold}));
}

/** Master Admin custom terms — Unicode substring match, works for Arabic / Greek / Cyrillic too. */
function matchBlockedTerm(value, terms) {
  const hay = foldText(value);
  if (!hay) return "";
  const list = cleanTerms(terms);
  for (const term of list) {
    if (hay.includes(foldText(term))) return term;
  }
  return "";
}

/** Prompt for the topic classifier (any of the 11 languages; Gemini reads them natively). */
function topicClassifierPrompt(subject, blockedTopics, kind) {
  const ids = (Array.isArray(blockedTopics) ? blockedTopics : []).filter(id => TOPIC_IDS.includes(id));
  const lines = TOPICS.filter(row => ids.includes(row.id)).map(row => `- ${row.id}: ${row.label}`);
  return [
    "You are a content gate for a nightlife and venue app's public web-answer feature.",
    `Decide if the ${kind === "answer" ? "answer text" : "user question"} below is mainly about one of these blocked topics:`,
    lines.join("\n") || "- (none)",
    "Neutral facts are fine (opening hours, sports scores, weather, recipes, travel, music, history of a place).",
    "Block only when the text is mainly about a blocked topic, in any language.",
    "Reply with JSON only: {\"blocked\": true|false, \"topic\": \"<topic id or empty>\"}.",
    "",
    "TEXT:",
    String(subject || "").slice(0, kind === "answer" ? 6000 : 1200)
  ].join("\n");
}

function parseTopicVerdict(raw, blockedTopics) {
  const ids = Array.isArray(blockedTopics) ? blockedTopics : [];
  const body = String(raw || "").trim();
  const match = body.match(/\{[\s\S]*\}/);
  if (!match) return {blocked: false, topic: "", parsed: false};
  try {
    const parsed = JSON.parse(match[0]);
    const topic = String(parsed.topic || "").trim();
    const blocked = parsed.blocked === true && (!topic || ids.includes(topic));
    return {blocked, topic: blocked ? topic : "", parsed: true};
  } catch (_) {
    return {blocked: false, topic: "", parsed: false};
  }
}

/* ---------- FloqR-first decision ---------- */

/** Tool declaration given to the FloqR Gemini session only when the beta is on for this viewer. */
function webToolDeclaration() {
  return {
    name: WEB_TOOL_NAME,
    description: "Search the public web with Google. Use ONLY after FLOQR tools cannot answer: general "
      + "knowledge, news, sports, weather, facts about the wider world. Never for FLOQR products, "
      + "people on FLOQR, onboarded venues, bookings, payments, or account questions.",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {type: "STRING", description: "The patron's question rewritten as a clear standalone web search."}
      },
      required: ["query"]
    }
  };
}

const WEB_TOOL_INSTRUCTION = [
  "Web answers beta: FLOQR first. Answer from FLOQR tools whenever the question is about FLOQR,",
  "its products, venues, people, bookings or the patron's account. Call contextualSearch first for any",
  "how-to or product question. Call searchTheWeb only when FLOQR tools cannot answer and the question",
  "is about the wider world. Do not call searchTheWeb for greetings, small talk, or questions you",
  "already answered. Never write the web answer yourself."
].join(" ");

/**
 * Should this turn fall back to Gemini web search?
 * @param {object} input
 *   featureAllowed  viewer has the botDeeWebSearch beta (allowedFeatures)
 *   settings        normalized botDeeSettings/geminiWeb
 *   apiKey          Gemini key present
 *   webRequested    the FloqR Gemini session called searchTheWeb
 *   floqrActed      a FloqR product tool ran OK this turn (VIP hold, ShoutOut checkout, …)
 *   query           the search query
 */
function decideWebFallback(input) {
  const row = input && typeof input === "object" ? input : {};
  const settings = normalizeSettings(row.settings);
  if (!row.featureAllowed) return {fallback: false, reason: "feature_off"};
  if (settings.enabled !== 1) return {fallback: false, reason: "disabled"};
  if (!row.apiKey) return {fallback: false, reason: "no_key"};
  if (!row.webRequested) return {fallback: false, reason: "floqr_answered"};
  if (row.floqrActed) return {fallback: false, reason: "floqr_acted"};
  const query = text(row.query, 400);
  if (!query) return {fallback: false, reason: "empty_query"};
  const term = matchBlockedTerm(query, settings.extraBlockedTerms);
  if (term) return {fallback: false, reason: "blocked_term", blocked: true, term};
  return {fallback: true, reason: "web", query};
}

/* ---------- Patron notice (spoken by voice / face, shown above the placeholder) ---------- */

const NOTICES = Object.freeze({
  en: [
    ["Hi {patron}, we found additional information on the web. Tap the link below to read it.", "Hi, we found additional information on the web. Tap the link below to read it."],
    ["{patron}, FloqR didn't have this one, so I checked the web. The full answer is in the link below.", "FloqR didn't have this one, so I checked the web. The full answer is in the link below."],
    ["Good news, {patron}: I found more on the web. Open the link below for the full answer.", "Good news: I found more on the web. Open the link below for the full answer."]
  ],
  de: [
    ["Hallo {patron}, wir haben im Web weitere Informationen gefunden. Tippe auf den Link unten, um sie zu lesen.", "Hallo, wir haben im Web weitere Informationen gefunden. Tippe auf den Link unten, um sie zu lesen."],
    ["{patron}, FloqR hatte dazu nichts, also habe ich im Web gesucht. Die ganze Antwort steht im Link unten.", "FloqR hatte dazu nichts, also habe ich im Web gesucht. Die ganze Antwort steht im Link unten."],
    ["Gute Nachricht, {patron}: Ich habe im Web mehr gefunden. Öffne den Link unten für die ganze Antwort.", "Gute Nachricht: Ich habe im Web mehr gefunden. Öffne den Link unten für die ganze Antwort."]
  ],
  fr: [
    ["Bonjour {patron}, nous avons trouvé d’autres informations sur le web. Touchez le lien ci-dessous pour les lire.", "Bonjour, nous avons trouvé d’autres informations sur le web. Touchez le lien ci-dessous pour les lire."],
    ["{patron}, FloqR n’avait pas la réponse, alors j’ai cherché sur le web. La réponse complète est dans le lien ci-dessous.", "FloqR n’avait pas la réponse, alors j’ai cherché sur le web. La réponse complète est dans le lien ci-dessous."],
    ["Bonne nouvelle, {patron} : j’ai trouvé plus d’infos sur le web. Ouvrez le lien ci-dessous pour la réponse complète.", "Bonne nouvelle : j’ai trouvé plus d’infos sur le web. Ouvrez le lien ci-dessous pour la réponse complète."]
  ],
  es: [
    ["Hola {patron}, encontramos más información en la web. Toca el enlace de abajo para leerla.", "Hola, encontramos más información en la web. Toca el enlace de abajo para leerla."],
    ["{patron}, FloqR no tenía esto, así que busqué en la web. La respuesta completa está en el enlace de abajo.", "FloqR no tenía esto, así que busqué en la web. La respuesta completa está en el enlace de abajo."],
    ["Buenas noticias, {patron}: encontré más en la web. Abre el enlace de abajo para ver la respuesta completa.", "Buenas noticias: encontré más en la web. Abre el enlace de abajo para ver la respuesta completa."]
  ],
  it: [
    ["Ciao {patron}, abbiamo trovato altre informazioni sul web. Tocca il link qui sotto per leggerle.", "Ciao, abbiamo trovato altre informazioni sul web. Tocca il link qui sotto per leggerle."],
    ["{patron}, FloqR non aveva questa risposta, quindi ho cercato sul web. La risposta completa è nel link qui sotto.", "FloqR non aveva questa risposta, quindi ho cercato sul web. La risposta completa è nel link qui sotto."],
    ["Buone notizie, {patron}: ho trovato altro sul web. Apri il link qui sotto per la risposta completa.", "Buone notizie: ho trovato altro sul web. Apri il link qui sotto per la risposta completa."]
  ],
  pt: [
    ["Olá {patron}, encontramos mais informações na web. Toque no link abaixo para ler.", "Olá, encontramos mais informações na web. Toque no link abaixo para ler."],
    ["{patron}, a FloqR não tinha isso, então pesquisei na web. A resposta completa está no link abaixo.", "A FloqR não tinha isso, então pesquisei na web. A resposta completa está no link abaixo."],
    ["Boa notícia, {patron}: encontrei mais na web. Abra o link abaixo para ver a resposta completa.", "Boa notícia: encontrei mais na web. Abra o link abaixo para ver a resposta completa."]
  ],
  ru: [
    ["Привет, {patron}! Мы нашли дополнительную информацию в интернете. Нажмите на ссылку ниже, чтобы прочитать.", "Привет! Мы нашли дополнительную информацию в интернете. Нажмите на ссылку ниже, чтобы прочитать."],
    ["{patron}, в FloqR этого не было, поэтому я поискал в интернете. Полный ответ — по ссылке ниже.", "В FloqR этого не было, поэтому я поискал в интернете. Полный ответ — по ссылке ниже."],
    ["Хорошие новости, {patron}: я нашёл больше в интернете. Откройте ссылку ниже, чтобы увидеть полный ответ.", "Хорошие новости: я нашёл больше в интернете. Откройте ссылку ниже, чтобы увидеть полный ответ."]
  ],
  el: [
    ["Γεια σου {patron}, βρήκαμε επιπλέον πληροφορίες στο διαδίκτυο. Πάτησε τον σύνδεσμο παρακάτω για να τις διαβάσεις.", "Γεια σου, βρήκαμε επιπλέον πληροφορίες στο διαδίκτυο. Πάτησε τον σύνδεσμο παρακάτω για να τις διαβάσεις."],
    ["{patron}, το FloqR δεν είχε αυτή την απάντηση, οπότε έψαξα στο διαδίκτυο. Η πλήρης απάντηση είναι στον σύνδεσμο παρακάτω.", "Το FloqR δεν είχε αυτή την απάντηση, οπότε έψαξα στο διαδίκτυο. Η πλήρης απάντηση είναι στον σύνδεσμο παρακάτω."],
    ["Καλά νέα, {patron}: βρήκα περισσότερα στο διαδίκτυο. Άνοιξε τον σύνδεσμο παρακάτω για την πλήρη απάντηση.", "Καλά νέα: βρήκα περισσότερα στο διαδίκτυο. Άνοιξε τον σύνδεσμο παρακάτω για την πλήρη απάντηση."]
  ],
  pl: [
    ["Cześć {patron}, znaleźliśmy dodatkowe informacje w sieci. Dotknij linku poniżej, aby je przeczytać.", "Cześć, znaleźliśmy dodatkowe informacje w sieci. Dotknij linku poniżej, aby je przeczytać."],
    ["{patron}, FloqR tego nie miał, więc poszukałem w sieci. Pełna odpowiedź jest w linku poniżej.", "FloqR tego nie miał, więc poszukałem w sieci. Pełna odpowiedź jest w linku poniżej."],
    ["Dobra wiadomość, {patron}: znalazłem więcej w sieci. Otwórz link poniżej, aby zobaczyć pełną odpowiedź.", "Dobra wiadomość: znalazłem więcej w sieci. Otwórz link poniżej, aby zobaczyć pełną odpowiedź."]
  ],
  nl: [
    ["Hoi {patron}, we hebben extra informatie op het web gevonden. Tik op de link hieronder om het te lezen.", "Hoi, we hebben extra informatie op het web gevonden. Tik op de link hieronder om het te lezen."],
    ["{patron}, FloqR had dit niet, dus ik heb op het web gezocht. Het volledige antwoord staat in de link hieronder.", "FloqR had dit niet, dus ik heb op het web gezocht. Het volledige antwoord staat in de link hieronder."],
    ["Goed nieuws, {patron}: ik vond meer op het web. Open de link hieronder voor het volledige antwoord.", "Goed nieuws: ik vond meer op het web. Open de link hieronder voor het volledige antwoord."]
  ],
  ar: [
    ["مرحبًا {patron}، وجدنا معلومات إضافية على الويب. اضغط على الرابط أدناه لقراءتها.", "مرحبًا، وجدنا معلومات إضافية على الويب. اضغط على الرابط أدناه لقراءتها."],
    ["{patron}، لم يكن لدى FloqR هذه الإجابة، لذا بحثت على الويب. الإجابة الكاملة في الرابط أدناه.", "لم يكن لدى FloqR هذه الإجابة، لذا بحثت على الويب. الإجابة الكاملة في الرابط أدناه."],
    ["أخبار جيدة يا {patron}: وجدت المزيد على الويب. افتح الرابط أدناه لقراءة الإجابة الكاملة.", "أخبار جيدة: وجدت المزيد على الويب. افتح الرابط أدناه لقراءة الإجابة الكاملة."]
  ]
});

const STATUS_REPLIES = Object.freeze({
  blocked: {
    en: "I can't search the web for that topic. I'm happy to help with anything else, in FloqR or out there.",
    de: "Zu diesem Thema kann ich nicht im Web suchen. Bei allem anderen helfe ich gern, in FloqR oder darüber hinaus.",
    fr: "Je ne peux pas chercher ce sujet sur le web. Je vous aide volontiers pour tout le reste, dans FloqR ou ailleurs.",
    es: "No puedo buscar ese tema en la web. Con gusto te ayudo con cualquier otra cosa, en FloqR o fuera.",
    it: "Non posso cercare quell’argomento sul web. Ti aiuto volentieri con qualsiasi altra cosa, in FloqR o fuori.",
    pt: "Não posso pesquisar esse tema na web. Ajudo com prazer em qualquer outra coisa, na FloqR ou fora dela.",
    ru: "Я не могу искать эту тему в интернете. С радостью помогу с чем-нибудь другим — в FloqR или за его пределами.",
    el: "Δεν μπορώ να ψάξω αυτό το θέμα στο διαδίκτυο. Χαρά μου να βοηθήσω με οτιδήποτε άλλο, στο FloqR ή έξω από αυτό.",
    pl: "Nie mogę szukać tego tematu w sieci. Chętnie pomogę w czymś innym, w FloqR lub poza nim.",
    nl: "Over dat onderwerp kan ik niet op het web zoeken. Ik help graag met iets anders, in FloqR of daarbuiten.",
    ar: "لا يمكنني البحث عن هذا الموضوع على الويب. يسعدني مساعدتك في أي شيء آخر، داخل FloqR أو خارجه."
  },
  empty: {
    en: "I searched the web but didn't find a useful answer for that. Try asking another way.",
    de: "Ich habe im Web gesucht, aber keine brauchbare Antwort gefunden. Frag es gern anders.",
    fr: "J’ai cherché sur le web sans trouver de réponse utile. Essayez de reformuler.",
    es: "Busqué en la web pero no encontré una respuesta útil. Prueba a preguntarlo de otra forma.",
    it: "Ho cercato sul web ma non ho trovato una risposta utile. Prova a chiederlo in un altro modo.",
    pt: "Pesquisei na web, mas não encontrei uma resposta útil. Tente perguntar de outra forma.",
    ru: "Я поискал в интернете, но не нашёл полезного ответа. Попробуйте спросить по-другому.",
    el: "Έψαξα στο διαδίκτυο αλλά δεν βρήκα χρήσιμη απάντηση. Δοκίμασε να το ρωτήσεις αλλιώς.",
    pl: "Szukałem w sieci, ale nie znalazłem przydatnej odpowiedzi. Spróbuj zapytać inaczej.",
    nl: "Ik heb op het web gezocht maar geen bruikbaar antwoord gevonden. Probeer het anders te vragen.",
    ar: "بحثت على الويب لكن لم أجد إجابة مفيدة. جرّب أن تسأل بطريقة أخرى."
  },
  failed: {
    en: "I couldn't reach the web just now. Try again in a moment.",
    de: "Ich konnte das Web gerade nicht erreichen. Versuche es gleich noch einmal.",
    fr: "Je n’ai pas pu accéder au web pour l’instant. Réessayez dans un instant.",
    es: "No pude acceder a la web ahora mismo. Inténtalo de nuevo en un momento.",
    it: "Non sono riuscito a raggiungere il web ora. Riprova tra un momento.",
    pt: "Não consegui acessar a web agora. Tente de novo em um momento.",
    ru: "Сейчас не удалось выйти в интернет. Попробуйте ещё раз через мгновение.",
    el: "Δεν μπόρεσα να συνδεθώ στο διαδίκτυο τώρα. Δοκίμασε ξανά σε λίγο.",
    pl: "Nie udało mi się teraz połączyć z siecią. Spróbuj ponownie za chwilę.",
    nl: "Ik kon het web nu niet bereiken. Probeer het zo opnieuw.",
    ar: "تعذّر عليّ الوصول إلى الويب الآن. حاول مرة أخرى بعد لحظة."
  }
});

function normLang(lang) {
  const code = String(lang || "").trim().toLowerCase().slice(0, 2);
  return LANGS.includes(code) ? code : "en";
}

/** Patron-chosen BOT DEE name, made safe for template substitution. */
function cleanPatronName(raw) {
  return String(raw || "")
    .normalize("NFKC")
    .replace(/[\u0000-\u001f\u007f-\u009f{}<>[\]\\`$*_#|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
    .trim();
}

function hashIndex(seed, size) {
  if (!size) return 0;
  const digest = crypto.createHash("sha256").update(String(seed || "")).digest();
  return digest.readUInt32BE(0) % size;
}

/**
 * Rephrase-safe notice: every variant carries {patron} at most once; when the name is empty the
 * no-name twin is used (never "Hi ,"). Only {patron} is substituted; anything else stays literal.
 */
function fallbackNotice(opts) {
  const options = opts && typeof opts === "object" ? opts : {};
  const lang = normLang(options.lang);
  const variants = NOTICES[lang] || NOTICES.en;
  const index = Number.isInteger(options.variant)
    ? Math.abs(options.variant) % variants.length
    : hashIndex(options.seed || Date.now(), variants.length);
  const name = cleanPatronName(options.name);
  const pair = variants[index];
  const reply = name ? pair[0].split("{patron}").join(name) : pair[1];
  return {reply, variant: index, lang, named: !!name};
}

function statusReply(status, lang) {
  const pack = STATUS_REPLIES[status] || STATUS_REPLIES.failed;
  return pack[normLang(lang)] || pack.en;
}

/* ---------- Grounded answer → stored record ---------- */

function mintAnswerId() {
  return `wa_${crypto.randomBytes(12).toString("hex")}`;
}

function isAnswerId(value) {
  return ANSWER_ID_RE.test(String(value || ""));
}

function safeHttpsUrl(raw, max) {
  const value = String(raw || "").trim().slice(0, max || 1000);
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return "";
    if (url.username || url.password) return "";
    return url.href;
  } catch (_) {
    return "";
  }
}

function responseText(response) {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  const fromParts = parts.map(part => (part && typeof part.text === "string" && !part.thought ? part.text : "")).join("");
  if (fromParts.trim()) return fromParts.trim();
  try {
    return typeof response?.text === "string" ? response.text.trim() : "";
  } catch (_) {
    return "";
  }
}

/** Inline image parts (bytes) the model may return — kept only if small and an image type. */
function inlineImages(response) {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  const out = [];
  parts.forEach(part => {
    const data = part?.inlineData;
    const mime = String(data?.mimeType || "");
    const bytes = String(data?.data || "");
    if (!/^image\/(png|jpeg|webp|gif)$/.test(mime) || !bytes || bytes.length > 400000) return;
    out.push({src: `data:${mime};base64,${bytes}`, alt: "", sourceUri: "", title: "", domain: ""});
  });
  return out;
}

function splitParagraphs(body) {
  const blocks = [];
  let offset = 0;
  String(body || "").split(/\n{2,}/).forEach(chunk => {
    const start = body.indexOf(chunk, offset);
    const end = start + chunk.length;
    offset = end;
    const clean = chunk.trim();
    if (clean) blocks.push({text: clean, start, end});
  });
  return blocks;
}

/**
 * Build the stored web answer from a Gemini grounded response.
 * Layout: text paragraphs in order; an image is placed after the paragraph whose grounding
 * support first cites it; images nobody cites follow in the order Gemini returned them.
 */
function buildWebAnswer(response, opts) {
  const options = opts && typeof opts === "object" ? opts : {};
  const maxImages = clampInt(options.maxImages, 0, MAX_IMAGES_CAP, DEFAULT_SETTINGS.maxImages);
  const body = responseText(response).slice(0, MAX_TEXT_CHARS);
  const meta = response?.candidates?.[0]?.groundingMetadata || {};
  const chunks = Array.isArray(meta.groundingChunks) ? meta.groundingChunks : [];

  const sources = [];
  const imageByChunk = new Map();
  const images = [];
  chunks.forEach((chunk, index) => {
    if (chunk?.web) {
      const uri = safeHttpsUrl(chunk.web.uri);
      if (uri && sources.length < MAX_SOURCES && !sources.some(row => row.uri === uri)) {
        sources.push({uri, title: text(chunk.web.title || chunk.web.domain || "", 200)});
      }
    }
    if (chunk?.image) {
      const src = safeHttpsUrl(chunk.image.imageUri, 1500);
      if (!src || images.length >= maxImages || images.some(row => row.src === src)) return;
      const item = {
        src,
        sourceUri: safeHttpsUrl(chunk.image.sourceUri),
        title: text(chunk.image.title, 200),
        domain: text(chunk.image.domain, 120),
        alt: text(chunk.image.title || chunk.image.domain || "", 200)
      };
      images.push(item);
      imageByChunk.set(index, item);
    }
  });
  inlineImages(response).forEach(item => {
    if (images.length < maxImages) images.push(item);
  });

  const supports = Array.isArray(meta.groundingSupports) ? meta.groundingSupports : [];
  const placed = new Set();
  const blocks = [];
  splitParagraphs(body).forEach(paragraph => {
    blocks.push({type: "text", text: paragraph.text});
    supports.forEach(support => {
      const end = Number(support?.segment?.endIndex);
      if (!Number.isFinite(end) || end <= paragraph.start || end > paragraph.end + 1) return;
      (support.groundingChunkIndices || []).forEach(idx => {
        const image = imageByChunk.get(idx);
        if (image && !placed.has(image.src)) {
          placed.add(image.src);
          blocks.push({type: "image", ...image});
        }
      });
    });
  });
  images.forEach(image => {
    if (!placed.has(image.src)) {
      placed.add(image.src);
      blocks.push({type: "image", ...image});
    }
  });

  const entryPoint = String(meta.searchEntryPoint?.renderedContent || "").slice(0, MAX_ENTRY_POINT_CHARS);
  const finishReason = String(response?.candidates?.[0]?.finishReason || "");
  const blockReason = String(response?.promptFeedback?.blockReason || "");
  return {
    text: body,
    blocks: blocks.slice(0, MAX_BLOCKS),
    sources,
    imageCount: blocks.filter(row => row.type === "image").length,
    searchQueries: (Array.isArray(meta.webSearchQueries) ? meta.webSearchQueries : [])
      .map(q => text(q, 200)).filter(Boolean).slice(0, 8),
    imageQueries: (Array.isArray(meta.imageSearchQueries) ? meta.imageSearchQueries : [])
      .map(q => text(q, 200)).filter(Boolean).slice(0, 8),
    searchEntryPoint: entryPoint,
    finishReason,
    safetyBlocked: finishReason === "SAFETY" || finishReason === "PROHIBITED_CONTENT"
      || finishReason === "BLOCKLIST" || finishReason === "SPII" || !!blockReason
  };
}

/** s3.6.024: was this answer built from a search? True when it lists a source, or Gemini ran at least one web or image
 *  search, or it carries a searched image. Sources alone are too strict: Gemini can run a search and return the grounding
 *  chunks without a usable https link. Text with none of these came from the model's memory. */
function isGroundedAnswer(answer) {
  const a = answer && typeof answer === "object" ? answer : {};
  return (Array.isArray(a.sources) && a.sources.length > 0)
    || (Array.isArray(a.searchQueries) && a.searchQueries.length > 0)
    || (Array.isArray(a.imageQueries) && a.imageQueries.length > 0)
    || Number(a.imageCount) > 0;
}

/** Firestore record for botDeeThreads/{uid}/webAnswers/{answerId}. Written once; never re-fetched. */
function storedRecord(input) {
  const row = input && typeof input === "object" ? input : {};
  const answer = row.answer && typeof row.answer === "object" ? row.answer : {};
  const now = Number(row.nowMs) || Date.now();
  return {
    answerId: isAnswerId(row.answerId) ? row.answerId : mintAnswerId(),
    uid: text(row.uid, 128),
    conversationId: text(row.conversationId, 64),
    status: ["ok", "empty", "blocked", "failed", "timeout"].includes(row.status) ? row.status : "ok",
    query: text(row.query, 400),
    userPrompt: text(row.userPrompt, 2000),
    lang: normLang(row.lang),
    notice: text(row.notice, 400),
    placeholderKey: PLACEHOLDER_KEY,
    placeholderLabel: PLACEHOLDER_LABEL_EN,
    text: String(answer.text || "").slice(0, MAX_TEXT_CHARS),
    blocks: Array.isArray(answer.blocks) ? answer.blocks.slice(0, MAX_BLOCKS) : [],
    sources: Array.isArray(answer.sources) ? answer.sources.slice(0, MAX_SOURCES) : [],
    imageCount: Math.max(0, Math.floor(Number(answer.imageCount) || 0)),
    searchQueries: Array.isArray(answer.searchQueries) ? answer.searchQueries.slice(0, 8) : [],
    searchEntryPoint: String(answer.searchEntryPoint || "").slice(0, MAX_ENTRY_POINT_CHARS),
    model: text(row.model, 80),
    provider: "gemini-google-search",
    createdAtMs: now,
    createdAtIso: new Date(now).toISOString()
  };
}

/** What the browser gets back (same shape on first render and on reopen). */
function clientRecord(record) {
  const row = record && typeof record === "object" ? record : {};
  return {
    answerId: isAnswerId(row.answerId) ? row.answerId : "",
    status: String(row.status || "ok"),
    query: text(row.query, 400),
    lang: normLang(row.lang),
    blocks: Array.isArray(row.blocks) ? row.blocks : [],
    sources: Array.isArray(row.sources) ? row.sources : [],
    searchEntryPoint: String(row.searchEntryPoint || ""),
    createdAtMs: Number(row.createdAtMs) || 0
  };
}

module.exports = {
  FEATURE_KEY,
  SETTINGS_DOC,
  WEB_TOOL_NAME,
  WEB_TOOL_INSTRUCTION,
  ANSWERS_SUBCOLLECTION,
  PLACEHOLDER_KEY,
  PLACEHOLDER_LABEL_EN,
  LANGS,
  TOPICS,
  TOPIC_IDS,
  SAFETY_CATEGORIES,
  SAFETY_THRESHOLDS,
  DEFAULT_SETTINGS,
  NOTICES,
  STATUS_REPLIES,
  normalizeSettings,
  safetySettings,
  matchBlockedTerm,
  cleanTerms,
  foldText,
  topicClassifierPrompt,
  parseTopicVerdict,
  webToolDeclaration,
  decideWebFallback,
  cleanPatronName,
  fallbackNotice,
  statusReply,
  mintAnswerId,
  isAnswerId,
  safeHttpsUrl,
  buildWebAnswer,
  isGroundedAnswer,
  storedRecord,
  clientRecord
};
