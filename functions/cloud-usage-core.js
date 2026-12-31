/* Cloud Usage (Master Admin → Diagnostics → Cloud Usage), pure logic. No Firestore, no network.
 *   - Gemini per-feature daily counters: calls and token totals per feature per UTC day. No patron IDs, no prompts.
 *   - Anam minutes: summed from the sessions API against the plan's included minutes, with a warning level.
 * ADR: docs/adr/0016-cloud-usage.md. */
"use strict";

const COLLECTION = "cloudUsageDaily";
const RETENTION_DAYS = 400; // about 13 months; Firestore TTL policy on expireAt deletes older counters
const DAY_MS = 86400000;

// Features that meter their Gemini calls. Anything else is stored under "other".
const GEMINI_FEATURES = Object.freeze({
  translate: "Translate (text)",
  translateSpeech: "Translate (spoken reply)",
  minglTranslate: "Mingl chat (translation)",
  minglBotDee: "Mingl chat (BOT DEE)",
  botDeeWeb: "BOT DEE web answers",
  portrait: "My AI portrait",
  discoveryCrawl: "AI Crawling (contacts and line-ups)",
  other: "Other"
});

// Anam Starter plan (owner, 11 Dec 2026): 50 included minutes, resets on the 10th. Override in cloudUsageSettings/anam.
const ANAM_DEFAULTS = Object.freeze({planMinutes: 250, resetDay: 14, warnAt: 0.8, overagePerMinute: 0.14});

function dayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return d.toISOString().slice(0, 10);
}

function normalizeFeature(feature) {
  const f = String(feature || "");
  return Object.prototype.hasOwnProperty.call(GEMINI_FEATURES, f) ? f : "other";
}

function counterId(day, feature) {
  return `${day}_${normalizeFeature(feature)}`;
}

function expireAtFor(date) {
  return new Date((date instanceof Date ? date : new Date(date)).getTime() + RETENTION_DAYS * DAY_MS);
}

/* Reads the token counts a Gemini reply reports. Missing fields count as 0, so a reply without metadata still counts as one call. */
function tokensFrom(response) {
  const u = (response && (response.usageMetadata || response.usage_metadata)) || {};
  const n = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : 0);
  return {
    inputTokens: n(u.promptTokenCount ?? u.prompt_token_count),
    outputTokens: n(u.candidatesTokenCount ?? u.candidates_token_count)
  };
}

/* The plan period that contains `now`: starts on resetDay (UTC), ends the day before the next reset. */
function periodFor(now, resetDay) {
  const t = now instanceof Date ? now : new Date(now);
  const day = Math.min(Math.max(Math.round(Number(resetDay)) || 1, 1), 28);
  let start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), day));
  if (start.getTime() > t.getTime()) start = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, day));
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, day));
  return {start, end};
}

function sessionStartMs(s) {
  const raw = s?.createdAt ?? s?.created_at ?? s?.startedAt ?? s?.started_at ?? s?.startTime ?? s?.start_time;
  const t = typeof raw === "number" ? raw : Date.parse(raw);
  return Number.isFinite(t) ? t : null;
}

function sessionLengthMs(s) {
  const raw = s?.sessionLengthMs ?? s?.session_length_ms ?? s?.durationMs;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/* Adds up Anam session minutes inside the current plan period. Sessions without a start time are counted (and flagged). */
function summarizeAnam(sessions, now, options) {
  const cfg = {...ANAM_DEFAULTS, ...(options || {})};
  const {start, end} = periodFor(now, cfg.resetDay);
  let ms = 0;
  let count = 0;
  let undated = 0;
  for (const s of Array.isArray(sessions) ? sessions : []) {
    const at = sessionStartMs(s);
    if (at === null) undated += 1;
    else if (at < start.getTime() || at >= end.getTime()) continue;
    ms += sessionLengthMs(s);
    count += 1;
  }
  const minutes = Math.round((ms / 60000) * 10) / 10;
  const plan = Number(cfg.planMinutes) || 0;
  const pct = plan > 0 ? Math.round((minutes / plan) * 1000) / 10 : null;
  const over = plan > 0 ? Math.max(0, Math.round((minutes - plan) * 10) / 10) : 0;
  let level = "ok";
  if (plan > 0 && minutes >= plan) level = "over";
  else if (plan > 0 && minutes >= plan * cfg.warnAt) level = "warn";
  return {
    periodStart: dayKey(start),
    periodEnd: dayKey(end),
    sessions: count,
    undatedSessions: undated,
    minutesUsed: minutes,
    planMinutes: plan,
    percentUsed: pct,
    minutesOver: over,
    estimatedOverageUsd: Math.round(over * cfg.overagePerMinute * 100) / 100,
    level
  };
}

/* Folds counter documents into one row per feature for the last `days` days, plus a per-day total. */
function summarizeGemini(docs, now, days) {
  const span = Math.min(Math.max(Math.round(Number(days)) || 30, 1), 90);
  const since = dayKey(new Date((now instanceof Date ? now : new Date(now)).getTime() - (span - 1) * DAY_MS));
  const byFeature = {};
  const byDay = {};
  for (const d of Array.isArray(docs) ? docs : []) {
    if (!d || typeof d.day !== "string" || d.day < since) continue;
    const feature = normalizeFeature(d.feature);
    const row = byFeature[feature] || (byFeature[feature] = {feature, label: GEMINI_FEATURES[feature], calls: 0, inputTokens: 0, outputTokens: 0});
    row.calls += Number(d.calls) || 0;
    row.inputTokens += Number(d.inputTokens) || 0;
    row.outputTokens += Number(d.outputTokens) || 0;
    byDay[d.day] = (byDay[d.day] || 0) + (Number(d.calls) || 0);
  }
  const rows = Object.values(byFeature).sort((a, b) => b.calls - a.calls);
  const daily = Object.keys(byDay).sort().map(day => ({day, calls: byDay[day]}));
  return {days: span, since, rows, daily, totalCalls: rows.reduce((s, r) => s + r.calls, 0)};
}

const ANAM_SESSIONS_URL = "https://api.anam.ai/v1/sessions";
const ANAM_PAGE_SIZE = 100;
const ANAM_MAX_PAGES = 10;
const ANAM_TIMEOUT_MS = 10000;

const listFrom = body => (Array.isArray(body) ? body : body?.data || body?.sessions || body?.items || []);

/* Reads Anam sessions page by page; stops at a short page or the page cap. Returns {ok, sessions, reason}. */
async function fetchAnamSessions(apiKey, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  if (!apiKey) return {ok: false, sessions: [], reason: "no_key"};
  const sessions = [];
  try {
    for (let page = 1; page <= ANAM_MAX_PAGES; page += 1) {
      const res = await doFetch(`${ANAM_SESSIONS_URL}?page=${page}&perPage=${ANAM_PAGE_SIZE}`, {
        headers: {Authorization: `Bearer ${apiKey}`}, signal: AbortSignal.timeout(ANAM_TIMEOUT_MS)
      });
      if (!res.ok) return {ok: false, sessions, reason: res.status === 401 || res.status === 403 ? "key_or_access" : `http_${res.status}`};
      const list = listFrom(await res.json());
      sessions.push(...list);
      if (list.length < ANAM_PAGE_SIZE) return {ok: true, sessions, reason: "", truncated: false};
    }
    return {ok: true, sessions, reason: "", truncated: true};
  } catch (err) {
    return {ok: false, sessions, reason: err?.name === "TimeoutError" ? "timeout" : "unreachable"};
  }
}

module.exports = {
  fetchAnamSessions,
  COLLECTION, RETENTION_DAYS, GEMINI_FEATURES, ANAM_DEFAULTS,
  dayKey, normalizeFeature, counterId, expireAtFor, tokensFrom, periodFor, summarizeAnam, summarizeGemini
};
