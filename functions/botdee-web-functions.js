/* BOT DEE web answers beta (botDeeWebSearch) — Gemini Google Search grounding behind topic gates,
 * per-turn storage, and the Master Admin → Features Mgmt → BOT DEE → Gemini settings callable.
 * Pure logic: ./botdee-web-core.js. Wiring: docs/FEATURE-WIRING.md → "BOT DEE web answers". */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {GoogleGenAI} = require("@google/genai");
const web = require("./botdee-web-core");
const meter = require("./cloud-usage-meter");

const TEXT_MODEL = process.env.FLOQR_GEMINI_TEXT_MODEL || "gemini-3.6-flash";
const GATE_MODEL = process.env.FLOQR_GEMINI_GATE_MODEL || TEXT_MODEL;
const ADMIN_CALL_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const REASON_MIN = 8;

function db() {
  return admin.firestore();
}

// s3.6.022: the same owner-checked facts the main chat uses (own cache, keeps the last good list on a failed read).
const loadFactsRow = () => require("./botdee-current-facts-store").shared.load();

async function loadWebSettings() {
  try {
    const snap = await db().doc(web.SETTINGS_DOC).get();
    return web.normalizeSettings(snap.exists ? snap.data() : null);
  } catch (error) {
    console.warn("BOT DEE web settings load failed; defaults kept", error?.message || error);
    return web.normalizeSettings(null);
  }
}

function withTimeout(promise, ms, controller) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      try { controller?.abort(); } catch (_) {}
      const err = new Error("web_timeout");
      err.code = "web_timeout";
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function classifyTopic(ai, subject, settings, kind, timeoutMs) {
  const topics = settings.blockedTopics || [];
  if (!topics.length || !String(subject || "").trim()) return {blocked: false, topic: ""};
  const controller = new AbortController();
  const response = await withTimeout(ai.models.generateContent({
    model: GATE_MODEL,
    contents: [{role: "user", parts: [{text: web.topicClassifierPrompt(subject, topics, kind)}]}],
    config: {
      temperature: 0,
      responseMimeType: "application/json",
      safetySettings: web.safetySettings(settings),
      abortSignal: controller.signal
    }
  }), timeoutMs, controller);
  meter.recordGeminiUsage("botDeeWeb", response);
  const candidate = response?.candidates?.[0];
  const finish = String(candidate?.finishReason || "");
  if (finish === "SAFETY" || response?.promptFeedback?.blockReason) {
    return {blocked: true, topic: "safety"};
  }
  const body = (candidate?.content?.parts || []).map(part => part?.text || "").join("");
  return web.parseTopicVerdict(body, topics);
}

function groundedConfig(settings, lang, withImages, signal, {factsRow = null, localNow = null} = {}) {
  const searchTypes = withImages ? {webSearch: {}, imageSearch: {}} : {webSearch: {}};
  return {
    systemInstruction: [
      "You answer a FLOQR patron's question using Google Search results.",
      `Write the answer in the language with code "${lang}".`,
      "Be natural and complete but not padded: short paragraphs, plain sentences, simple '- ' bullets when listing.",
      "Do not use markdown headings, tables, or code. Do not print raw URLs; sources are shown separately.",
      "Stay neutral and factual. Do not discuss sexual content, partisan politics, or other controversial topics.",
      // s3.5.055: the real date (Gemini's training data is older); search results are newer than memory.
      // s3.6.022: plus the patron's own date and the owner's current facts, so this path agrees with the main chat.
      require("./botdee-current-facts-core").webGroundingInstruction(factsRow, Date.now(), localNow)
    ].join(" "),
    tools: [{googleSearch: {searchTypes}}],
    safetySettings: web.safetySettings(settings),
    temperature: 0.3,
    abortSignal: signal
  };
}

async function groundedSearch(ai, query, settings, lang, deadlineMs, grounding = {}) {
  const run = async withImages => {
    const controller = new AbortController();
    const remaining = Math.max(2000, deadlineMs - Date.now());
    return withTimeout(ai.models.generateContent({
      model: TEXT_MODEL,
      contents: [{role: "user", parts: [{text: query}]}],
      config: groundedConfig(settings, lang, withImages, controller.signal, grounding)
    }), remaining, controller).then(reply => { meter.recordGeminiUsage("botDeeWeb", reply); return reply; });
  };
  if (settings.imageSearch === 1 && settings.maxImages > 0) {
    try {
      return {response: await run(true), images: true};
    } catch (error) {
      // Image search is newer than web search; a model that refuses it still gets a text answer.
      if (error?.code === "web_timeout") throw error;
      console.warn("BOT DEE web image search refused; retrying text-only", error?.message || error);
    }
  }
  return {response: await run(false), images: false};
}

/**
 * Run one web answer. Never throws: returns {status, answer, topic?, error?}.
 * status: ok | empty | blocked | failed | timeout
 */
async function runWebAnswer({apiKey, query, lang, settings, localNow = null}) {
  const row = web.normalizeSettings(settings);
  const startedAt = Date.now();
  const deadline = startedAt + row.timeoutMs;
  const ai = new GoogleGenAI({apiKey});
  try {
    const termHit = web.matchBlockedTerm(query, row.extraBlockedTerms);
    if (termHit) return {status: "blocked", topic: "term", answer: null};
    const gate = await classifyTopic(ai, query, row, "question", Math.min(6000, row.timeoutMs));
    if (gate.blocked) return {status: "blocked", topic: gate.topic, answer: null};

    const factsRow = await loadFactsRow();
    const {response, images} = await groundedSearch(ai, query, row, lang, deadline, {factsRow, localNow});
    const answer = web.buildWebAnswer(response, {maxImages: images ? row.maxImages : 0});
    if (answer.safetyBlocked) return {status: "blocked", topic: "safety", answer: null};
    if (!answer.text && !answer.blocks.length) return {status: "empty", answer: null};
    // s3.6.024: an answer is a web answer only if it was built from a search (a source, a search query, or a searched
    // image). Text with none of these came from the model's memory and is shown as "nothing found".
    if (!web.isGroundedAnswer(answer)) {
      console.warn(JSON.stringify({event: "botdee.web_answer_ungrounded"}));
      return {status: "empty", answer: null};
    }
    const answerTerm = web.matchBlockedTerm(answer.text, row.extraBlockedTerms);
    if (answerTerm) return {status: "blocked", topic: "term", answer: null};
    const remaining = deadline - Date.now();
    if (remaining > 1500) {
      try {
        const post = await classifyTopic(ai, answer.text, row, "answer", Math.min(6000, remaining));
        if (post.blocked) return {status: "blocked", topic: post.topic, answer: null};
      } catch (error) {
        // The answer already passed Gemini safety settings + the question gate; do not drop it.
        console.warn("BOT DEE web answer post-check skipped", error?.message || error);
      }
    }
    return {status: "ok", answer, elapsedMs: Date.now() - startedAt};
  } catch (error) {
    const timedOut = error?.code === "web_timeout" || error?.name === "AbortError";
    return {
      status: timedOut ? "timeout" : "failed",
      answer: null,
      error: String(error?.message || error).slice(0, 300)
    };
  }
}

async function persistWebAnswer(uid, record) {
  const id = String(record?.answerId || "");
  if (!uid || !web.isAnswerId(id)) return {ok: false, error: "bad_id"};
  await db().collection("botDeeThreads").doc(uid)
    .collection(web.ANSWERS_SUBCOLLECTION).doc(id)
    .set({...record, createdAt: admin.firestore.FieldValue.serverTimestamp()});
  return {ok: true, answerId: id};
}

async function logWebFailure(uid, status, detail) {
  try {
    await require("./gemini-api-access-log").logGeminiApiAccess(db(), {
      ok: false,
      operation: "botdee_web_search",
      model: TEXT_MODEL,
      uid,
      failureReason: `${status}: ${String(detail || "").slice(0, 300)}`
    });
  } catch (_) { /* logging must not break chat */ }
}

/**
 * Full web fallback for one chat turn. Returns an executeBotSession-shaped outcome.
 * The chat reply is the {patron} notice; the full answer goes to storage + `webAnswer`.
 */
async function webFallbackOutcome({apiKey, uid, query, userPrompt, uiLanguage, patronName, conversationId, settings, persist, localNow = null}) {
  const lang = uiLanguage || "en";
  const result = await runWebAnswer({apiKey, query, lang, settings, localNow});
  console.info(JSON.stringify({
    event: "botdee.web_answer",
    uid,
    status: result.status,
    topic: result.topic || "",
    images: result.answer ? result.answer.imageCount : 0,
    sources: result.answer ? result.answer.sources.length : 0
  }));
  const base = {
    results: [],
    smartViews: [],
    provider: "gemini-web",
    model: TEXT_MODEL,
    toolRounds: 1,
    uiLanguage: lang,
    geminiOnView: false,
    webStatus: result.status
  };
  if (result.status !== "ok") {
    if (result.status === "failed" || result.status === "timeout") {
      await logWebFailure(uid, result.status, result.error);
    }
    const key = result.status === "timeout" ? "failed" : result.status;
    return {...base, reply: web.statusReply(key, lang)};
  }
  const answerId = web.mintAnswerId();
  const notice = web.fallbackNotice({lang, name: patronName, seed: answerId});
  const record = web.storedRecord({
    answerId,
    uid,
    conversationId,
    status: "ok",
    query,
    userPrompt,
    lang,
    notice: notice.reply,
    answer: result.answer,
    model: TEXT_MODEL
  });
  let saved = false;
  if (persist) {
    try {
      saved = (await persistWebAnswer(uid, record)).ok === true;
    } catch (error) {
      console.warn("BOT DEE web answer persist failed", error?.message || error);
    }
  }
  return {
    ...base,
    reply: notice.reply,
    webAnswerId: answerId,
    webAnswer: web.clientRecord(record),
    webAnswerSaved: saved
  };
}

/* ---------- Master Admin → Features Mgmt → BOT DEE → Gemini ---------- */

exports.setBotDeeGeminiWebSettings = onCall(ADMIN_CALL_OPTS, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
  const {isServerAdminAuth} = require("./admin-trust");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
  const {assertSos2faSession} = require("./sos2fa-functions");
  const {email, sessionId} = await assertSos2faSession(request);
  const reason = String(request.data?.reason || "").trim();
  if (reason.length < REASON_MIN) {
    throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`);
  }
  const ref = db().doc(web.SETTINGS_DOC);
  const snap = await ref.get();
  const before = web.normalizeSettings(snap.exists ? snap.data() : null);
  const input = request.data?.settings && typeof request.data.settings === "object" ? request.data.settings : {};
  const next = web.normalizeSettings({...before, ...input, revision: before.revision});
  const changed = ["enabled", "imageSearch", "maxImages", "timeoutMs", "safetyThreshold"]
    .some(key => next[key] !== before[key])
    || JSON.stringify(next.blockedTopics) !== JSON.stringify(before.blockedTopics)
    || JSON.stringify(next.extraBlockedTerms) !== JSON.stringify(before.extraBlockedTerms);
  if (!changed) throw new HttpsError("failed-precondition", "Nothing changed.");
  const nowMs = Date.now();
  const after = {
    ...next,
    revision: before.revision + 1,
    updatedAtMs: nowMs,
    updatedAtIso: new Date(nowMs).toISOString(),
    updatedByUid: request.auth.uid,
    updatedByEmail: email || request.auth.token?.email || "",
    lastChangeReason: reason.slice(0, 500),
    sos2faSessionHash: String(sessionId || "").slice(0, 16)
  };
  await ref.set({...after, updatedAt: admin.firestore.FieldValue.serverTimestamp()}, {merge: true});
  console.info(JSON.stringify({
    event: "botdee.web_settings_changed",
    actorEmail: after.updatedByEmail,
    before,
    after: web.normalizeSettings(after),
    reason: after.lastChangeReason
  }));
  return {ok: true, settings: web.normalizeSettings(after), topics: web.TOPICS};
});

module.exports.__webHelpers = {
  loadWebSettings,
  runWebAnswer,
  persistWebAnswer,
  webFallbackOutcome,
  classifyTopic,
  groundedConfig
};
