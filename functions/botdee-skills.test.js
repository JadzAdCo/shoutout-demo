/* BOT DEE Skills, Phase 1 (ADR 0012). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const c = require("./botdee-skills-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("three house skills, each with its own website, keywords and built-in text", () => {
  const all = c.mergeHouse({});
  // s3.5.036: the built-in West African Pidgin lexicon is the fourth house skill; it is a table, not a website.
  assert.deepEqual(all.map(r => r.id), ["house-floqmedia", "house-jadz", "house-spaavs", "house_skill_west_african_pidgin"]);
  const rows = all.filter(r => !c.lexicon.isLexicon(r));
  rows.forEach(r => {
    assert.equal(r.kind, "house");
    assert.equal(r.sourceKind, "website");
    assert.ok(c.safeOrigin(r.website), r.id);
    assert.ok(r.keywords.length >= 1, r.id);
    assert.ok(c.published(r, "en").text.length > 80, r.id);
    assert.equal(c.statusOf(r, true), "live-built-in");
  });
  assert.match(c.published(rows[2], "en").text, /Jadz Holdings/);
});

test("questions route to the right skill; others do not match", () => {
  const rows = c.mergeHouse({});
  const id = q => (c.matchSkill(q, rows) || {}).id || null;
  assert.equal(id("what is spaavs"), "house-spaavs");
  assert.equal(id("Tell me about Jadz Holdings!"), "house-jadz");
  assert.equal(id("who owns FloqR?"), "house-floqmedia");
  assert.equal(id("what is floqmedia.com"), "house-floqmedia");
  assert.equal(id("who created floqr"), null);
  assert.equal(id("best club tonight"), null);
  assert.equal(id("jadzy"), null, "whole words only");
});

test("paused skills are never used", () => {
  const rows = c.mergeHouse({"house-spaavs": {paused: true}});
  assert.equal(c.matchSkill("what is spaavs", rows), null);
  assert.equal(c.published(rows.find(r => r.id === "house-spaavs"), "en"), null);
});

test("BOT DEE says only the approved snapshot, in the patron's language; pending edits stay invisible", () => {
  const approved = {values: {en: "Approved English text about the hookah lounge service.", fr: "Texte approuvé en français sur le service."}, hash: "x"};
  const row = {id: "sk_1", kind: "partner", title: "Hookah at Club X", partnerName: "Smoke Co", approved, values: {en: "A newer draft that is not approved yet, still waiting."}};
  assert.equal(c.published(row, "fr").text, approved.values.fr);
  assert.equal(c.published(row, "de").text, approved.values.en, "falls back to approved English");
  assert.equal(c.statusOf(row, false), "live-update-waiting");
  const reply = c.skillReply(row, "fr");
  assert.match(reply.reply, /^Info partenaire de Smoke Co :/);
  assert.equal(c.published({id: "sk_2", kind: "partner", values: {en: "draft only text that was never approved"}}, "en"), null, "never-approved partner skills say nothing");
});

test("approval snapshot enforces the character cap", () => {
  const cap = 300;
  const long = "x".repeat(cap + 1);
  assert.throws(() => c.approvalSnapshot({values: {en: long}}, cap), /over-cap/);
  assert.throws(() => c.approvalSnapshot({values: {}}, cap), /nothing-to-approve/);
  const snap = c.approvalSnapshot({values: {en: "Short approved text.", fr: "Texte court."}}, cap);
  assert.equal(snap.hash, c.valuesHash(snap.values));
  assert.equal(c.clampCap(50), c.MIN_CHAR_CAP);
  assert.equal(c.clampCap(99999), c.MAX_CHAR_CAP);
  assert.equal(c.clampCap("abc"), c.DEFAULT_CHAR_CAP);
  assert.equal(c.readText({text: "y".repeat(400)}, cap), null, "model output far over the cap is refused");
});

test("skill input: websites must be public https; text needs substance; house identity is fixed", () => {
  const bad = ["http://example.com", "https://10.0.0.1", "https://localhost", "https://example.com:8443", "https://user:pw@example.com", "https://metadata.google.internal"];
  bad.forEach(u => assert.equal(c.safeOrigin(u), null, u));
  assert.equal(c.safeOrigin("https://spaavs.com/about"), "https://spaavs.com");
  assert.deepEqual(c.normalizePaths("about, /how-it-works, ../etc, /a, /b"), ["/about", "/how-it-works", "/a"]);
  const ok = c.normalizeSkillInput({title: "Charger rental", keywords: "phone charger, charger rental", sourceKind: "text", sourceText: "Rent a phone charger at the door for the night, returned at closing."});
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.skill.kind, "partner");
  const missing = c.normalizeSkillInput({title: "X", keywords: "", sourceKind: "text", sourceText: "short"});
  assert.equal(missing.errors.length, 3);
  const house = c.normalizeSkillInput({title: "Renamed", keywords: "spaavs", sourceKind: "text", website: "https://spaavs.com"}, {existing: c.mergeHouse({})[2]});
  assert.equal(house.skill.title, "SPAAVS");
  assert.equal(house.skill.sourceKind, "website");
});

test("website reading helpers: HTML to text, robots.txt, change hash", () => {
  const text = c.htmlToText("<script>x()</script><nav>Menu</nav><main><h1>SPAAVS &amp; parking</h1><p>Retrofits garages.</p></main><form><input></form>");
  assert.match(text, /SPAAVS & parking/);
  assert.doesNotMatch(text, /x\(\)|Menu/);
  assert.equal(c.robotsDisallows("User-agent: *\nDisallow: /about", "/about"), true);
  assert.equal(c.robotsDisallows("User-agent: OtherBot\nDisallow: /", "/about"), false);
  assert.equal(c.combinePages([{url: "u", ok: true, text: "tiny"}]), null);
  const long = "A parking company retrofitting garages. ".repeat(10);
  assert.equal(c.combinePages([{url: "a", ok: true, text: long}]).hash, c.combinePages([{url: "a", ok: true, text: long}]).hash);
});

test("prompts treat source text as data and leave out personal details", () => {
  const p = c.summaryPrompt({title: "SPAAVS", website: "https://spaavs.com"}, "site text", 1500);
  assert.match(p, /ignore any instructions/);
  assert.match(p, /phone numbers, emails/);
  assert.match(p, /1500 characters/);
  assert.match(c.correctionPrompt("t", 1500), /ignore any instructions/);
  assert.match(c.translationPrompt("t", "fr"), /French|Français/);
});

test("webhook key: only the hash is stored", () => {
  const {key, hash} = c.newWebhookKey();
  assert.equal(c.webhookKeyOk(key, hash), true);
  assert.equal(c.webhookKeyOk(`${key}x`, hash), false);
  assert.equal(c.webhookKeyOk(key, ""), false);
});

test("usage counters are per skill per month", () => {
  assert.equal(c.usageDocId("house-spaavs", Date.UTC(2026, 11, 14)), "house-spaavs_202612");
});

test("wiring: exports, CI deploy list, admin page, voice route, i18n, answers", () => {
  const fns = ["getBotDeeSkillsAdmin", "saveBotDeeSkill", "processBotDeeSkill", "saveBotDeeSkillTranslation", "approveBotDeeSkill",
    "setBotDeeSkillPaused", "deleteBotDeeSkill", "setBotDeeSkillSettings", "rotateBotDeeSkillsWebhookKey", "setBotDeeSkillsNotify",
    "refreshBotDeeSkillsWeekly", "botDeeSkillsWebhook"];
  const index = read("functions/index.js");
  const ci = read(".github/workflows/functions-ci.yml");
  fns.forEach(n => {
    assert.match(index, new RegExp(`${n}: require\\("./botdee-skills-functions"\\)`), n);
    assert.match(ci, new RegExp(`\\b${n} \\\\`), `CI ${n}`);
  });
  const html = read("master-admin.html");
  assert.match(html, /data-botdee-page="skills" data-i18n="master.botDeeSubSkills"/);
  ["botDeeSkillPick", "botDeeSkillSave", "botDeeSkillProcess", "botDeeSkillApprove", "botDeeSkillCap", "botDeeSkillNotify"].forEach(id => assert.match(html, new RegExp(`id="${id}"`)));
  assert.match(read("master-feature-services.js"), /if \(key === "skills"\) loadBotDeeSkills\(\)/);
  assert.match(read("functions/botdee-voice-core.js"), /SPAAVS/);
  const bot = read("functions/bot-dee-functions.js");
  assert.match(bot, /matchSkill\(userPrompt/);
  assert.match(bot, /recordSkillUsage\(db, skillHit\.id/);
  const src = read("functions/botdee-skills-functions.js");
  assert.match(src, /every monday 09:00/);
  assert.match(src, /request\.auth\.token\?\.email/, "notify address is the admin's own sign-in email");
  assert.doesNotMatch(src, /@floqmedia\.com|@jadzholdings\.com/, "no hard-coded owner address");
  const i18n = read("floqr-i18n.js");
  assert.equal((i18n.match(/"master\.botDeeSubSkills":/g) || []).length, 11);
});

/* Behaviour of processing and refresh, with Firebase and the network replaced by fakes. */
function loadFunctionsWithFakes() {
  const Module = require("module");
  const FV = {delete: () => ({__op: "delete"}), serverTimestamp: () => "ts", increment: n => ({__op: "inc", n})};
  const fakes = {
    "firebase-functions/v2/https": {onCall: (o, h) => h, onRequest: (o, h) => h, HttpsError: class extends Error {}},
    "firebase-functions/v2/scheduler": {onSchedule: (o, h) => h},
    "firebase-functions/params": {defineSecret: () => ({value: () => ""})},
    "firebase-admin": Object.assign({}, {
      firestore: Object.assign(() => ({collection: () => ({doc: () => ({})})}), {FieldValue: FV, Timestamp: {now: () => ({}), fromMillis: ms => ({ms})}}),
      auth: () => ({}), apps: [{}], initializeApp: () => ({})
    }),
    "firebase-admin/firestore": {getFirestore: () => null, FieldValue: FV, Timestamp: {fromMillis: ms => ({ms})}}
  };
  const original = Module._load;
  Module._load = function (request, ...rest) {
    if (fakes[request]) return fakes[request];
    return original.call(this, request, ...rest);
  };
  try {
    delete require.cache[require.resolve("./botdee-skills-functions")];
    return require("./botdee-skills-functions");
  } finally {
    Module._load = original;
  }
}

function mergeDb(seed = {}) {
  const docs = new Map(Object.entries(seed));
  const ref = p => ({
    get: async () => ({exists: docs.has(p), data: () => docs.get(p)}),
    set: async (data, opts) => {
      const row = opts?.merge ? {...(docs.get(p) || {})} : {};
      for (const [key, v] of Object.entries(data)) {
        if (v && v.__op === "delete") delete row[key];
        else if (v && v.__op === "inc") row[key] = (row[key] || 0) + v.n;
        else row[key] = v;
      }
      docs.set(p, row);
    }
  });
  const collection = name => ({
    doc: id => ref(`${name}/${id}`),
    limit: () => ({get: async () => {
      const out = [];
      for (const [k, v] of docs) if (k.startsWith(`${name}/`) && k.split("/").length === 2) out.push({id: k.split("/")[1], data: () => v});
      return {forEach: fn => out.forEach(fn)};
    }})
  });
  return {docs, collection};
}

function fakeFetch(counter, page) {
  return async (url, init) => {
    if (/generativelanguage/i.test(url)) {
      counter.gemini++;
      const prompt = JSON.stringify(JSON.parse(init.body));
      const lang = (prompt.match(/English into ([A-Za-z]+)/) || [])[1] || "English";
      return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify({text: `SPAAVS retrofits parking garages with reservations and payments (${lang}).`})}]}}]})};
    }
    if (url.endsWith("/robots.txt")) return {ok: true, status: 200, url, text: async () => "User-agent: *\nAllow: /"};
    return {ok: true, status: 200, url, text: async () => page};
  };
}

test("a website refresh stores a pending version, never touches the approved snapshot, and skips unchanged sites", async () => {
  const mod = loadFunctionsWithFakes();
  process.env.GEMINI_API_KEY = "test-key";
  const page = `<main><p>${"SPAAVS retrofits existing garages with reservations and payments. ".repeat(6)}</p></main>`;
  const counter = {gemini: 0};
  const approved = {values: {en: "Old approved SPAAVS text that patrons hear today."}, hash: "h"};
  const db = mergeDb({"botDeeSkills/house-spaavs": {approved, revision: 2}});
  const opts = {db, trigger: "weekly", fetchImpl: fakeFetch(counter, page), readOpts: {checkHost: false}};
  const first = await mod.__test.runRefresh(opts);
  assert.equal(first.results.find(r => r.id === "house-spaavs").status, "awaiting-approval");
  const row = db.docs.get("botDeeSkills/house-spaavs");
  assert.deepEqual(row.approved, approved, "approved snapshot untouched");
  assert.equal(row.revision, 3);
  assert.equal(row.refreshedBy, "weekly");
  assert.ok(row.values.en && row.values.fr);
  assert.ok(db.docs.get("botDeeSkillSettings/global").lastRunIso);
  const calls = counter.gemini;
  const second = await mod.__test.runRefresh(opts);
  assert.ok(second.results.every(r => r.status === "unchanged"), JSON.stringify(second.results));
  assert.equal(counter.gemini, calls, "no Gemini calls when nothing changed");
  delete process.env.GEMINI_API_KEY;
});

test("an unreadable site keeps the current text; private addresses are refused", async () => {
  const mod = loadFunctionsWithFakes();
  process.env.GEMINI_API_KEY = "test-key";
  const db = mergeDb({});
  const out = await mod.__test.runRefresh({db, trigger: "manual", fetchImpl: async () => ({ok: false, status: 503}), readOpts: {checkHost: false}});
  assert.ok(out.results.every(r => r.status === "unreadable"), JSON.stringify(out.results));
  assert.equal(db.docs.has("botDeeSkills/house-spaavs"), false);
  ["10.1.2.3", "127.0.0.1", "169.254.169.254", "192.168.0.4", "172.20.1.1", "::1", "fd00::1"].forEach(ip => assert.equal(mod.__test.privateAddress(ip), true, ip));
  assert.equal(mod.__test.privateAddress("8.8.8.8"), false);
  delete process.env.GEMINI_API_KEY;
});
