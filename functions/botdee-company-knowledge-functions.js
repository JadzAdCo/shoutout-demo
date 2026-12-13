/* Release 3 (ADR 0011): BOT DEE learns about FloqMedia, Jadz Holdings and SPAAVS from their websites.
   refreshBotDeeCompanyKnowledgeWeekly   Mondays 09:00 New York time
   botDeeCompanyKnowledgeWebhook         POST with header X-Floqr-Webhook-Key (key made in Master Admin; hash stored)
   refreshBotDeeCompanyKnowledge         Master Admin button "Refresh from websites now" (SOS2FA + reason)
   rotateBotDeeCompanyWebhookKey         Master Admin button "New webhook key" (shown once; SOS2FA + reason)
   setBotDeeCompanyNotify                "Email me when new text waits" — stores the caller's own sign-in email
   getBotDeeCompanyKnowledgeAdmin        status for the Knowledge page
   A run reads a few public pages per site; when the text changed, Gemini writes a short factual summary, which is
   corrected and translated (Release 2 A) and waits for the owner's approval in
   Master Admin → Features Mgmt → BOT DEE → Knowledge. Patrons keep hearing the last approved text until then.
   Stored: botDeeKnowledge/FloqMedia_about, JadzHoldings_about, SPAAVS_about (public company copy) and Company_refresh
   (last run, webhook-key hash, notify address). No patron data. */
"use strict";

const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {getFirestore, FieldValue} = require("firebase-admin/firestore");
const knowledge = require("./botdee-knowledge-core");
const company = require("./botdee-company-knowledge-core");
const hv = require("./help-verbiage-core");
const {__admin: admin} = require("./botdee-knowledge-functions");

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const RUN_OPTS = {region: "us-central1", timeoutSeconds: 300, memory: "512MiB", secrets: [GEMINI_API_KEY, SENDGRID_API_KEY]};
const ADMIN_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const STATE_DOC = "Company_refresh";
const ADMIN_URL = "https://www.floqr.app/master-admin.html";
const FETCH_TIMEOUT_MS = 10000;

const stateRef = db => db.collection(knowledge.COLLECTION).doc(STATE_DOC);

function secret(param, envName) {
  const fromEnv = String(process.env[envName] || "").trim();
  if (fromEnv) return fromEnv;
  try {
    return String(param.value() || "").trim();
  } catch (_) {
    return "";
  }
}

async function fetchText(url, fetchImpl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {headers: {"User-Agent": company.USER_AGENT, Accept: "text/html,text/plain"}, redirect: "follow", signal: controller.signal});
    if (!res || !res.ok) return {url, ok: false, status: res ? res.status : 0};
    const body = await res.text();
    return {url, ok: true, status: res.status, body: body.slice(0, company.MAX_PAGE_BYTES)};
  } catch (error) {
    return {url, ok: false, status: 0, error: String(error?.name || error?.message || error).slice(0, 80)};
  } finally {
    clearTimeout(timer);
  }
}

/** Read one company's pages (honouring robots.txt) → {combined, pages}. */
async function readSite(docKey, fetchImpl) {
  const site = company.SITES[docKey];
  const robots = await fetchText(new URL("/robots.txt", site.origin).toString(), fetchImpl);
  const pages = [];
  for (const url of company.pageUrls(docKey)) {
    const path = new URL(url).pathname;
    if (robots.ok && company.robotsDisallows(robots.body, path)) {
      pages.push({url, ok: false, status: "robots"});
      continue;
    }
    const got = await fetchText(url, fetchImpl);
    pages.push(got.ok ? {url, ok: true, status: got.status, text: company.htmlToText(got.body)} : {url, ok: false, status: got.status});
  }
  return {combined: company.combinePages(pages), pages: pages.map(p => ({url: p.url, ok: p.ok, status: p.status, chars: p.text ? p.text.length : 0}))};
}

async function summarize(docKey, combinedText, apiKey, fetchImpl) {
  const req = hv.geminiGenerateRequest(company.summaryPrompt(docKey, combinedText), apiKey);
  const res = await fetchImpl(req.url, req.init);
  if (!res || res.ok !== true) throw new Error(`gemini-http-${res && res.status}`);
  return company.readSummary(hv.parseGeminiJson(hv.extractGeminiText(await res.json())));
}

/**
 * One refresh run over both companies. Changed text → new English original + translations, waiting for approval.
 * Returns {results: [{docKey, status, ...}], updated: [...]}.
 */
async function runRefresh({db, trigger, actorEmail = "", force = false, fetchImpl = fetch}) {
  const apiKey = secret(GEMINI_API_KEY, "GEMINI_API_KEY");
  const results = [];
  const updated = [];
  for (const docKey of Object.keys(company.SITES)) {
    const doc = knowledge.DOCS[docKey];
    try {
      const {combined, pages} = await readSite(docKey, fetchImpl);
      if (!combined) {
        results.push({docKey, status: "unreadable", pages});
        continue;
      }
      const snap = await admin.ref(db, docKey).get();
      const prev = snap.exists ? snap.data() || {} : {};
      if (!force && prev.siteHash === combined.hash) {
        results.push({docKey, status: "unchanged", pages});
        continue;
      }
      if (!apiKey) throw new Error("gemini-not-configured");
      const summary = await summarize(docKey, combined.text, apiKey, fetchImpl);
      if (!summary) {
        results.push({docKey, status: "no-summary", pages});
        continue;
      }
      const processed = await knowledge.processSource(docKey, summary, {apiKey, fetchImpl});
      const nowMs = Date.now();
      const update = {
        source_en: summary,
        missing: processed.missing,
        processedHash: knowledge.hashOf({source: summary, values: processed.values}),
        revision: (Number(prev.revision) || 0) + 1,
        processedAtMs: nowMs,
        processedAtIso: new Date(nowMs).toISOString(),
        siteHash: combined.hash,
        siteFetchedAtIso: new Date(nowMs).toISOString(),
        siteUrls: combined.urls,
        refreshedBy: trigger,
        updatedByEmail: actorEmail || `${trigger} job`,
        lastChangeReason: `Website refresh (${trigger})`,
        updatedAt: FieldValue.serverTimestamp()
      };
      knowledge.LANGS.forEach(lang => {
        update[`${doc.prefix}${lang}`] = processed.values[lang] || FieldValue.delete();
      });
      // The approved snapshot is untouched: patrons keep the last approved text until the owner approves this.
      await admin.ref(db, docKey).set(update, {merge: true});
      results.push({docKey, status: "awaiting-approval", missing: processed.missing, pages});
      updated.push({docKey, label: doc.label, company: company.SITES[docKey].company, text: processed.values.en ? processed.values.en : summary});
    } catch (error) {
      results.push({docKey, status: "error", error: String(error?.message || error).slice(0, 160)});
    }
  }
  const nowMs = Date.now();
  await stateRef(db).set({lastRunAtMs: nowMs, lastRunIso: new Date(nowMs).toISOString(), lastTrigger: trigger, lastResults: results}, {merge: true});
  try {
    await require("./gemini-api-access-log").logGeminiApiAccess(db, {
      ok: !results.some(r => r.status === "error"), operation: "botDeeCompanyKnowledge", model: hv.TEXT_MODEL,
      details: {trigger, statuses: results.map(r => `${r.docKey}:${r.status}`)}
    });
  } catch (_) {}
  if (updated.length) await notifyOwner(db, updated);
  console.info(JSON.stringify({event: "botdee.company_knowledge_refresh", trigger, statuses: results.map(r => `${r.docKey}:${r.status}`)}));
  return {results, updated};
}

/** Email the Master Admin who asked to be notified (their own sign-in address, set on the Knowledge page). */
async function notifyOwner(db, updated) {
  try {
    const state = (await stateRef(db).get()).data() || {};
    const to = String(state.notifyEmail || "").trim();
    const apiKey = secret(SENDGRID_API_KEY, "SENDGRID_API_KEY");
    if (!to || !apiKey) return;
    const mail = company.approvalEmail({updates: updated, adminUrl: ADMIN_URL});
    await require("./mail-log").sendSystemMail({
      apiKey, kind: "botdee-company-knowledge", source: "refreshBotDeeCompanyKnowledge", trigger: "system",
      to, from: "login@floqr.com", fromName: "BOT DEE", subject: mail.subject, textBody: mail.textBody
    });
  } catch (error) {
    console.warn("BOT DEE company knowledge notify failed", error?.message || error);
  }
}

exports.refreshBotDeeCompanyKnowledgeWeekly = onSchedule({...RUN_OPTS, schedule: "every monday 09:00", timeZone: "America/New_York"}, async () => {
  await runRefresh({db: getFirestore(), trigger: "weekly"});
});

exports.botDeeCompanyKnowledgeWebhook = onRequest({...RUN_OPTS, cors: false}, async (req, res) => {
  try {
    if (req.method !== "POST") {
      res.status(405).json({ok: false, error: "POST only"});
      return;
    }
    const db = getFirestore();
    const state = (await stateRef(db).get()).data() || {};
    if (!company.webhookKeyOk(req.get("x-floqr-webhook-key"), state.webhookKeyHash)) {
      res.status(403).json({ok: false, error: "forbidden"});
      return;
    }
    if (Date.now() - Number(state.lastWebhookAtMs || 0) < company.WEBHOOK_MIN_GAP_MS) {
      res.status(429).json({ok: false, error: "too soon; try again in 10 minutes"});
      return;
    }
    await stateRef(db).set({lastWebhookAtMs: Date.now()}, {merge: true});
    const out = await runRefresh({db, trigger: "webhook"});
    res.status(200).json({ok: true, results: out.results.map(r => ({doc: r.docKey, status: r.status}))});
  } catch (error) {
    console.error("BOT DEE company knowledge webhook failed", error?.message || error);
    res.status(500).json({ok: false, error: "internal"});
  }
});

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  console.error("BOT DEE company knowledge failed", error?.message || error);
  return new HttpsError("internal", "Could not complete that. Try again.");
}

exports.refreshBotDeeCompanyKnowledge = onCall({...RUN_OPTS}, async request => {
  try {
    const actor = await admin.assertChange(request);
    const db = getFirestore();
    const out = await runRefresh({db, trigger: "manual", actorEmail: actor.email, force: request.data?.force === true});
    console.info(JSON.stringify({event: "botdee.company_knowledge_manual", actorEmail: actor.email, reason: actor.reason}));
    const docs = {};
    for (const key of Object.keys(company.SITES)) {
      const snap = await admin.ref(db, key).get();
      docs[key] = admin.adminView(key, snap.exists ? snap.data() : null);
    }
    return {ok: true, results: out.results.map(r => ({docKey: r.docKey, status: r.status, missing: r.missing || []})), docs};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.rotateBotDeeCompanyWebhookKey = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await admin.assertChange(request);
    const {key, hash} = company.newWebhookKey();
    await stateRef(getFirestore()).set({webhookKeyHash: hash, webhookKeySetAtIso: new Date().toISOString(), webhookKeySetBy: actor.email}, {merge: true});
    console.info(JSON.stringify({event: "botdee.company_webhook_key_rotated", actorEmail: actor.email, reason: actor.reason}));
    // Shown once; only the hash is kept.
    return {ok: true, key, url: "https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/botDeeCompanyKnowledgeWebhook", header: "X-Floqr-Webhook-Key"};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.setBotDeeCompanyNotify = onCall(ADMIN_OPTS, async request => {
  try {
    const actor = await admin.assertChange(request);
    const on = request.data?.on === true;
    const own = String(request.auth.token?.email || actor.email || "").trim();
    if (on && !own) throw new HttpsError("failed-precondition", "Your account has no email address.");
    await stateRef(getFirestore()).set({notifyEmail: on ? own : FieldValue.delete(), notifySetAtIso: new Date().toISOString()}, {merge: true});
    return {ok: true, on, notifyEmail: on ? own : ""};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.getBotDeeCompanyKnowledgeAdmin = onCall(ADMIN_OPTS, async request => {
  try {
    admin.assertAdmin(request);
    const state = (await stateRef(getFirestore()).get()).data() || {};
    return {
      ok: true,
      lastRunIso: state.lastRunIso || "",
      lastTrigger: state.lastTrigger || "",
      lastResults: (state.lastResults || []).map(r => ({docKey: r.docKey, status: r.status})),
      webhookConfigured: !!state.webhookKeyHash,
      webhookKeySetAtIso: state.webhookKeySetAtIso || "",
      notifyEmail: state.notifyEmail || "",
      schedule: "Mondays 09:00 New York time",
      sites: Object.fromEntries(Object.entries(company.SITES).map(([k, v]) => [k, company.pageUrls(k)]))
    };
  } catch (error) {
    throw asHttps(error);
  }
});

exports.__test = {runRefresh, readSite};
