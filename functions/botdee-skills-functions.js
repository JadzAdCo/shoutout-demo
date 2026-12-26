/* BOT DEE Skills, Phase 1 (ADR 0012). Master Admin → Features Mgmt → BOT DEE → Skills.
   getBotDeeSkillsAdmin          list skills, settings and this month's usage (any Master Admin)
   saveBotDeeSkill               create or edit a skill: name, words patrons use, source (SOS2FA + reason)
   processBotDeeSkill            read the source (website or text), Gemini summarizes, corrects, translates (SOS2FA + reason)
   saveBotDeeSkillTranslation    hand-edit one language before approving (SOS2FA + reason)
   approveBotDeeSkill            push the processed text live to BOT DEE (SOS2FA + reason)
   setBotDeeSkillPaused          pause or resume a skill (SOS2FA + reason)
   deleteBotDeeSkill             delete a non-house skill and its usage (SOS2FA + reason)
   setBotDeeSkillSettings        character cap per skill (SOS2FA + reason)
   rotateBotDeeSkillsWebhookKey  new key for the refresh webhook, shown once (SOS2FA + reason)
   setBotDeeSkillsNotify         email me (my own sign-in email) when new text waits (SOS2FA + reason)
   refreshBotDeeSkillsWeekly     Mondays 09:00 New York: re-read website skills; changes wait for approval
   botDeeSkillsWebhook           POST + X-Floqr-Webhook-Key: same refresh on demand, at most every 10 minutes
   loadLiveSkills(db) / recordSkillUsage(db, …)  for executeBotSession
   Stored: botDeeSkills/{id} (public business copy), botDeeSkillSettings/global (cap, last run, webhook-key hash,
   the opted-in admin's own email), botDeeSkillUsage/{id}_{yyyymm} (answer counts only, TTL 25 months).
   No patron data in Phase 1. */
"use strict";

const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {getFirestore, FieldValue, Timestamp} = require("firebase-admin/firestore");
const core = require("./botdee-skills-core");
const hv = require("./help-verbiage-core");
const {assertSos2faSession} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const ADMIN_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const PROCESS_OPTS = {region: "us-central1", timeoutSeconds: 180, memory: "512MiB", secrets: [GEMINI_API_KEY]};
const RUN_OPTS = {region: "us-central1", timeoutSeconds: 540, memory: "512MiB", secrets: [GEMINI_API_KEY, SENDGRID_API_KEY]};
const REASON_MIN = 8;
const CACHE_MS = 5 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10000;
const ADMIN_URL = `${require("./public-origin").publicOrigin()}/master-admin.html`;
const WEBHOOK_URL = "https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/botDeeSkillsWebhook";

let cache = {rows: null, atMs: 0};

const skillsRef = db => db.collection(core.COLLECTION);
const settingsRef = db => db.collection(core.SETTINGS_COLLECTION).doc(core.SETTINGS_DOC);

function secret(param, envName) {
  const fromEnv = String(process.env[envName] || "").trim();
  if (fromEnv) return fromEnv;
  try {
    return String(param.value() || "").trim();
  } catch (_) {
    return "";
  }
}

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  const messages = {
    "no-key": "Gemini is not configured.",
    "no-english": "Gemini could not correct that text. Try again or shorten it.",
    "over-cap": "The text is over the character cap. Shorten it or raise the cap in Settings.",
    "nothing-to-approve": "Process the skill before approving it.",
    unreadable: "The website could not be read (it may only show its text in a browser). Use a typed-text skill instead.",
    "no-summary": "Gemini could not summarize that website. Try again later."
  };
  if (error && messages[error.code]) return new HttpsError("failed-precondition", messages[error.code]);
  console.error("BOT DEE skills failed", error?.message || error);
  return new HttpsError("internal", "Could not complete that. Try again.");
}

function assertAdmin(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
}

async function assertChange(request) {
  assertAdmin(request);
  const {email} = await assertSos2faSession(request);
  const reason = String(request.data?.reason || "").trim();
  if (reason.length < REASON_MIN) {
    throw new HttpsError("invalid-argument", `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`);
  }
  return {email: email || request.auth.token?.email || "", reason: reason.slice(0, 500)};
}

function audit(event, actor, extra = {}) {
  console.info(JSON.stringify({event: `botdee.skills.${event}`, actorEmail: actor.email, reason: actor.reason, ...extra}));
}

async function readSettings(db) {
  const snap = await settingsRef(db).get();
  const s = snap.exists ? snap.data() || {} : {};
  return {...s, charCap: core.clampCap(s.charCap || core.DEFAULT_CHAR_CAP)};
}

async function readSkill(db, id) {
  const key = String(id || "").trim();
  if (!/^[\w-]{3,64}$/.test(key)) throw new HttpsError("invalid-argument", "Unknown skill.");
  const snap = await skillsRef(db).doc(key).get();
  const house = core.houseById(key);
  const lexHouse = key === core.lexicon.HOUSE_LEXICON_ID;
  if (!snap.exists && !house && !lexHouse) throw new HttpsError("not-found", "Unknown skill.");
  const stored = snap.exists ? snap.data() || {} : {};
  if (lexHouse) return core.lexicon.houseLexiconRow(stored);
  return house ? core.houseRow(house, stored) : {...stored, id: key};
}

function adminView(row, cap, usage) {
  const house = core.isHouseId(row.id);
  const lex = core.lexicon.isLexicon(row);
  return {
    skillType: lex ? core.lexicon.SKILL_TYPE : "text",
    lexicon: lex ? row.lexicon || {languageCode: "pcm", region: "general", entries: []} : null,
    approvedLexiconEntries: lex && row.approved && row.approved.lexicon ? row.approved.lexicon.entries.length : 0,
    id: row.id,
    kind: row.kind || (house ? "house" : "partner"),
    house,
    title: row.title || "",
    partnerName: row.partnerName || "",
    keywords: row.keywords || [],
    sourceKind: row.sourceKind || "text",
    sourceText: row.sourceText || (core.houseById(row.id) ? core.houseById(row.id).defaultText : ""),
    website: row.website || "",
    paths: row.paths || [],
    values: row.values || {},
    missing: row.missing || [],
    approvedEn: (row.approved && row.approved.values && row.approved.values.en) || "",
    approvedAtIso: (row.approved && row.approved.atIso) || "",
    approvedByEmail: (row.approved && row.approved.byEmail) || "",
    processedAtIso: row.processedAtIso || "",
    siteFetchedAtIso: row.siteFetchedAtIso || "",
    siteUrls: row.siteUrls || [],
    refreshedBy: row.refreshedBy || "",
    paused: !!row.paused,
    status: core.statusOf(row, house),
    charCap: cap,
    usageThisMonth: usage || {chat: 0, voice: 0}
  };
}

function resetCache() {
  cache = {rows: null, atMs: 0};
}

async function allRows(db) {
  const snap = await skillsRef(db).limit(300).get();
  const byId = {};
  snap.forEach(d => { byId[d.id] = d.data() || {}; });
  return core.mergeHouse(byId);
}

/** Fields a built-in skill keeps when it is first written (approve, pause). The house lexicon keeps its table. */
function houseExtra(row) {
  if (core.lexicon.isLexicon(row)) return {skillType: core.lexicon.SKILL_TYPE, kind: "house", sourceKind: "lexicon", title: row.title, lexicon: row.lexicon, keywords: []};
  if (core.houseById(row.id)) return {kind: "house", title: row.title, sourceKind: "website", website: row.website, paths: row.paths, keywords: row.keywords};
  return {};
}

/** A lexicon is edited as a table and approved as it is: it is never read, summarized or translated by Gemini. */
function refuseLexicon(row, what) {
  if (core.lexicon.isLexicon(row)) throw new HttpsError("failed-precondition", `A dialect lexicon is edited as a table; ${what} does not apply to it.`);
}

/* ---------- website reading ---------- */

function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:");
}

/** The host resolves only to public addresses (stops a skill website pointing at FloqR's own network). */
async function publicHost(url) {
  try {
    const host = new URL(url).hostname;
    const found = await dns.lookup(host, {all: true});
    return found.length > 0 && found.every(a => !privateAddress(a.address));
  } catch (_) {
    return false;
  }
}

async function fetchText(url, fetchImpl, {checkHost = true} = {}) {
  if (!core.safeOrigin(url)) return {url, ok: false, status: "blocked"};
  if (checkHost && !(await publicHost(url))) return {url, ok: false, status: "blocked"};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {headers: {"User-Agent": core.USER_AGENT, Accept: "text/html,text/plain"}, redirect: "follow", signal: controller.signal});
    if (!res || !res.ok) return {url, ok: false, status: res ? res.status : 0};
    if (res.url && !core.safeOrigin(res.url)) return {url, ok: false, status: "redirect-blocked"};
    const body = await res.text();
    return {url, ok: true, status: res.status, body: body.slice(0, core.MAX_PAGE_BYTES)};
  } catch (error) {
    return {url, ok: false, status: 0, error: String(error?.name || error?.message || error).slice(0, 80)};
  } finally {
    clearTimeout(timer);
  }
}

/** Read a website skill's pages (honouring robots.txt) → {combined, pages}. */
async function readSite(row, fetchImpl, opts = {}) {
  const urls = core.pageUrls(row);
  if (!urls.length) return {combined: null, pages: []};
  const origin = new URL(urls[0]).origin;
  const robots = await fetchText(`${origin}/robots.txt`, fetchImpl, opts);
  const pages = [];
  for (const url of urls) {
    if (robots.ok && core.robotsDisallows(robots.body, new URL(url).pathname)) {
      pages.push({url, ok: false, status: "robots"});
      continue;
    }
    const got = await fetchText(url, fetchImpl, opts);
    pages.push(got.ok ? {url, ok: true, status: got.status, text: core.htmlToText(got.body)} : {url, ok: false, status: got.status});
  }
  return {combined: core.combinePages(pages), pages: pages.map(p => ({url: p.url, ok: p.ok, status: p.status}))};
}

async function summarize(row, combinedText, cap, apiKey, fetchImpl) {
  const req = hv.geminiGenerateRequest(core.summaryPrompt(row, combinedText, cap), apiKey);
  const res = await fetchImpl(req.url, req.init);
  if (!res || res.ok !== true) throw new Error(`gemini-http-${res && res.status}`);
  return core.readText(hv.parseGeminiJson(hv.extractGeminiText(await res.json())), cap, {min: 60});
}

/**
 * Process one skill: (website → read, skip when unchanged unless forced, summarize) → correct + translate → store as
 * the pending version. The approved snapshot is never touched here.
 * Returns {status, missing?}.
 */
async function processSkill({db, row, cap, trigger, actorEmail = "", force = false, fetchImpl = fetch, readOpts = {}}) {
  const apiKey = secret(GEMINI_API_KEY, "GEMINI_API_KEY");
  if (!apiKey) throw Object.assign(new Error("no-key"), {code: "no-key"});
  const nowIso = new Date().toISOString();
  const update = {updatedByEmail: actorEmail || `${trigger} job`, updatedAt: FieldValue.serverTimestamp()};
  let text = row.sourceText || "";
  if (row.sourceKind === "website") {
    const {combined} = await readSite(row, fetchImpl, readOpts);
    if (!combined) throw Object.assign(new Error("unreadable"), {code: "unreadable"});
    if (!force && row.siteHash === combined.hash) return {status: "unchanged"};
    text = await summarize(row, combined.text, cap, apiKey, fetchImpl);
    if (!text) throw Object.assign(new Error("no-summary"), {code: "no-summary"});
    Object.assign(update, {sourceText: text, siteHash: combined.hash, siteFetchedAtIso: nowIso, siteUrls: combined.urls, refreshedBy: trigger});
  }
  const processed = await core.processText(text, {apiKey, fetchImpl, cap});
  Object.assign(update, {
    values: processed.values,
    missing: processed.missing,
    processedAtIso: nowIso,
    revision: (Number(row.revision) || 0) + 1
  });
  if (core.houseById(row.id)) Object.assign(update, {kind: "house", title: row.title, sourceKind: "website", website: row.website, paths: row.paths, keywords: row.keywords});
  await skillsRef(db).doc(row.id).set(update, {merge: true});
  try {
    await require("./gemini-api-access-log").logGeminiApiAccess(db, {ok: true, operation: "botDeeSkill", model: hv.TEXT_MODEL, details: {skill: row.id, trigger}});
  } catch (_) {}
  return {status: "awaiting-approval", missing: processed.missing, text: processed.values.en};
}

/** Weekly / webhook run over every website skill that is not paused. */
async function runRefresh({db, trigger, fetchImpl = fetch, readOpts = {}}) {
  const settings = await readSettings(db);
  const rows = (await allRows(db)).filter(r => r.sourceKind === "website" && !r.paused);
  const results = [];
  const updated = [];
  for (const row of rows) {
    try {
      const out = await processSkill({db, row, cap: settings.charCap, trigger, fetchImpl, readOpts});
      results.push({id: row.id, status: out.status});
      if (out.status === "awaiting-approval") updated.push({title: row.title, text: out.text});
    } catch (error) {
      results.push({id: row.id, status: error.code || "error"});
    }
  }
  const nowMs = Date.now();
  await settingsRef(db).set({lastRunAtMs: nowMs, lastRunIso: new Date(nowMs).toISOString(), lastTrigger: trigger, lastResults: results}, {merge: true});
  if (updated.length) await notifyOwner(db, settings, updated);
  resetCache();
  console.info(JSON.stringify({event: "botdee.skills.refresh", trigger, statuses: results.map(r => `${r.id}:${r.status}`)}));
  return {results, updated};
}

async function notifyOwner(db, settings, updated) {
  try {
    const to = String(settings.notifyEmail || "").trim();
    const apiKey = secret(SENDGRID_API_KEY, "SENDGRID_API_KEY");
    if (!to || !apiKey) return;
    const mail = core.approvalEmail({updates: updated, adminUrl: ADMIN_URL});
    await require("./mail-log").sendSystemMail({
      apiKey, kind: "botdee-skills", source: "refreshBotDeeSkills", trigger: "system",
      to, from: "login@floqr.app", fromName: "BOT DEE", subject: mail.subject, textBody: mail.textBody
    });
  } catch (error) {
    console.warn("BOT DEE skills notify failed", error?.message || error);
  }
}

/* ---------- callables ---------- */

exports.getBotDeeSkillsAdmin = onCall(ADMIN_OPTS, async request => {
  try {
    assertAdmin(request);
    const db = getFirestore();
    await seedHouseLexicons(db);
    const settings = await readSettings(db);
    const rows = await allRows(db);
    const usageSnaps = await Promise.all(rows.map(r => db.collection(core.USAGE_COLLECTION).doc(core.usageDocId(r.id, Date.now())).get()));
    return {
      ok: true,
      skills: rows.map((r, i) => adminView(r, settings.charCap, usageSnaps[i].exists ? usageSnaps[i].data() : null)),
      settings: {
        charCap: settings.charCap,
        minCap: core.MIN_CHAR_CAP,
        maxCap: core.MAX_CHAR_CAP,
        lastRunIso: settings.lastRunIso || "",
        lastTrigger: settings.lastTrigger || "",
        webhookConfigured: !!settings.webhookKeyHash,
        notifyOn: !!settings.notifyEmail,
        notifyEmail: settings.notifyEmail || "",
        schedule: "Mondays 09:00 New York time"
      }
    };
  } catch (error) {
    throw asHttps(error);
  }
});

exports.saveBotDeeSkill = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const id = String(request.data?.skillId || "").trim();
    const existing = id ? await readSkill(db, id) : null;
    const {skill, errors} = core.normalizeSkillInput(request.data?.skill || {}, {existing});
    if (errors.length) throw new HttpsError("invalid-argument", errors.join(" "));
    const skillId = existing ? existing.id : `sk_${crypto.randomBytes(6).toString("hex")}`;
    const nowIso = new Date().toISOString();
    const doc = {...skill, updatedByEmail: actor.email, updatedAt: FieldValue.serverTimestamp()};
    if (!existing) Object.assign(doc, {createdAtIso: nowIso, createdByEmail: actor.email, paused: false});
    if (existing && existing.sourceKind !== skill.sourceKind) doc.siteHash = FieldValue.delete();
    await skillsRef(db).doc(skillId).set(doc, {merge: true});
    audit(existing ? "save" : "create", actor, {skillId});
    resetCache();
    const settings = await readSettings(db);
    return {ok: true, skill: adminView(await readSkill(db, skillId), settings.charCap)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.processBotDeeSkill = onCall(PROCESS_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const row = await readSkill(db, request.data?.skillId);
    refuseLexicon(row, "reading and translating");
    const settings = await readSettings(db);
    const out = await processSkill({db, row, cap: settings.charCap, trigger: "manual", actorEmail: actor.email, force: true});
    audit("process", actor, {skillId: row.id, status: out.status});
    return {ok: true, status: out.status, missing: out.missing || [], skill: adminView(await readSkill(db, row.id), settings.charCap)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.saveBotDeeSkillTranslation = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const row = await readSkill(db, request.data?.skillId);
    refuseLexicon(row, "saving a translation");
    const lang = String(request.data?.lang || "");
    if (!core.LANGS.includes(lang)) throw new HttpsError("invalid-argument", "Unknown language.");
    const settings = await readSettings(db);
    const text = String(request.data?.text || "").replace(/\s+/g, " ").trim();
    if (text.length < 20) throw new HttpsError("invalid-argument", "The text is too short.");
    const limit = lang === "en" ? settings.charCap : Math.ceil(settings.charCap * 1.25);
    if (text.length > limit) throw new HttpsError("invalid-argument", `Keep it under ${limit} characters.`);
    const missing = (row.missing || []).filter(l => l !== lang);
    await skillsRef(db).doc(row.id).set({values: {...(row.values || {}), [lang]: text}, missing, updatedByEmail: actor.email, updatedAt: FieldValue.serverTimestamp()}, {merge: true});
    audit("translation", actor, {skillId: row.id, lang});
    return {ok: true, skill: adminView(await readSkill(db, row.id), settings.charCap)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.approveBotDeeSkill = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const row = await readSkill(db, request.data?.skillId);
    const settings = await readSettings(db);
    const snap = core.approvalSnapshot(row, settings.charCap);
    const extra = houseExtra(row);
    await skillsRef(db).doc(row.id).set({
      ...extra,
      approved: {...snap, atIso: new Date().toISOString(), byEmail: actor.email},
      updatedByEmail: actor.email,
      updatedAt: FieldValue.serverTimestamp()
    }, {merge: true});
    audit("approve", actor, {skillId: row.id, hash: snap.hash});
    resetCache();
    return {ok: true, skill: adminView(await readSkill(db, row.id), settings.charCap)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.setBotDeeSkillPaused = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const row = await readSkill(db, request.data?.skillId);
    const paused = request.data?.paused === true;
    const extra = houseExtra(row);
    await skillsRef(db).doc(row.id).set({...extra, paused, updatedByEmail: actor.email, updatedAt: FieldValue.serverTimestamp()}, {merge: true});
    audit(paused ? "pause" : "resume", actor, {skillId: row.id});
    resetCache();
    const settings = await readSettings(db);
    return {ok: true, skill: adminView(await readSkill(db, row.id), settings.charCap)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.deleteBotDeeSkill = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const db = getFirestore();
    const row = await readSkill(db, request.data?.skillId);
    if (core.isHouseId(row.id)) throw new HttpsError("failed-precondition", "House skills can be paused, not deleted.");
    const usage = await db.collection(core.USAGE_COLLECTION).where("skillId", "==", row.id).limit(100).get();
    const batch = db.batch();
    usage.forEach(d => batch.delete(d.ref));
    batch.delete(skillsRef(db).doc(row.id));
    await batch.commit();
    audit("delete", actor, {skillId: row.id});
    resetCache();
    return {ok: true};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.setBotDeeSkillSettings = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const charCap = core.clampCap(request.data?.charCap);
    await settingsRef(getFirestore()).set({charCap, charCapSetBy: actor.email, charCapSetAtIso: new Date().toISOString()}, {merge: true});
    audit("settings", actor, {charCap});
    return {ok: true, charCap};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.rotateBotDeeSkillsWebhookKey = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const {key, hash} = core.newWebhookKey();
    await settingsRef(getFirestore()).set({webhookKeyHash: hash, webhookKeySetAtIso: new Date().toISOString(), webhookKeySetBy: actor.email}, {merge: true});
    audit("webhook_key", actor);
    return {ok: true, key, url: WEBHOOK_URL, header: "X-Floqr-Webhook-Key"}; // shown once; only the hash is kept
  } catch (error) {
    throw asHttps(error);
  }
});

exports.setBotDeeSkillsNotify = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await assertChange(request);
    const on = request.data?.on === true;
    const own = String(request.auth.token?.email || actor.email || "").trim();
    if (on && !own) throw new HttpsError("failed-precondition", "Your account has no email address.");
    await settingsRef(getFirestore()).set({notifyEmail: on ? own : FieldValue.delete(), notifySetAtIso: new Date().toISOString()}, {merge: true});
    audit("notify", actor, {on});
    return {ok: true, on, notifyEmail: on ? own : ""};
  } catch (error) {
    throw asHttps(error);
  }
});

/* ---------- scheduled and webhook refresh ---------- */

exports.refreshBotDeeSkillsWeekly = onSchedule({...RUN_OPTS, schedule: "every monday 09:00", timeZone: "America/New_York"}, async () => {
  await runRefresh({db: getFirestore(), trigger: "weekly"});
});

exports.botDeeSkillsWebhook = onRequest({...RUN_OPTS, cors: false}, async (req, res) => {
  try {
    if (req.method !== "POST") {
      res.status(405).json({ok: false, error: "POST only"});
      return;
    }
    const db = getFirestore();
    const settings = await readSettings(db);
    if (!core.webhookKeyOk(req.get("x-floqr-webhook-key"), settings.webhookKeyHash)) {
      res.status(403).json({ok: false, error: "forbidden"});
      return;
    }
    if (Date.now() - Number(settings.lastWebhookAtMs || 0) < core.WEBHOOK_MIN_GAP_MS) {
      res.status(429).json({ok: false, error: "too soon; try again in 10 minutes"});
      return;
    }
    await settingsRef(db).set({lastWebhookAtMs: Date.now()}, {merge: true});
    const out = await runRefresh({db, trigger: "webhook"});
    res.status(200).json({ok: true, results: out.results});
  } catch (error) {
    console.error("BOT DEE skills webhook failed", error?.message || error);
    res.status(500).json({ok: false, error: "internal"});
  }
});

/* ---------- for executeBotSession ---------- */

/** Skills BOT DEE may use, cached 5 minutes per instance. On error: the built-in house skills. */
async function loadLiveSkills(db) {
  if (cache.rows && Date.now() - cache.atMs < CACHE_MS) return cache.rows;
  try {
    const rows = (await allRows(db)).filter(r => !r.paused);
    cache = {rows, atMs: Date.now()};
    return rows;
  } catch (error) {
    console.warn("BOT DEE skills read failed", error?.message || error);
    return core.mergeHouse({});
  }
}

/** Count one answer per skill per month (no patron data): real usage for the cost model. */
async function recordSkillUsage(db, skillId, {voice = false, nowMs = Date.now()} = {}) {
  try {
    await db.collection(core.USAGE_COLLECTION).doc(core.usageDocId(skillId, nowMs)).set({
      skillId,
      month: core.usageDocId(skillId, nowMs).slice(-6),
      [voice ? "voice" : "chat"]: FieldValue.increment(1),
      expireAt: Timestamp.fromMillis(nowMs + core.USAGE_RETENTION_MS),
      updatedAt: FieldValue.serverTimestamp()
    }, {merge: true});
  } catch (error) {
    console.warn("BOT DEE skill usage failed", error?.message || error);
  }
}

/** Creates the house lexicon (West African Pidgin) the first time, approved as the owner asked. Never overwrites: a stored
 *  row (edited or not) is left exactly as it is. Safe to call on every admin load. Returns true when it created the row. */
async function seedHouseLexicons(db, nowIso = new Date().toISOString()) {
  try {
    await skillsRef(db).doc(core.lexicon.HOUSE_LEXICON_ID).create({...core.lexicon.houseSeedDoc(nowIso), updatedAt: FieldValue.serverTimestamp()});
    resetCache();
    return true;
  } catch (error) {
    if (error && (error.code === 6 || /already exists/i.test(String(error.message || "")))) return false;
    console.warn("BOT DEE lexicon seed failed", error?.message || error);
    return false;
  }
}

/** The live dialect lexicons for the system instruction. Same 5-minute cache as the other skills; on error the built-in one. */
async function loadLiveLexicons(db) {
  const rows = await loadLiveSkills(db);
  return rows.filter(r => core.lexicon.isLexicon(r));
}

exports.seedHouseLexicons = seedHouseLexicons;
exports.loadLiveLexicons = loadLiveLexicons;
exports.loadLiveSkills = loadLiveSkills;
exports.recordSkillUsage = recordSkillUsage;
exports.__test = {processSkill, runRefresh, readSite, adminView, privateAddress, resetCache};
