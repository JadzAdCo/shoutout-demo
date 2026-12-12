/* BOT DEE knowledge (s3.4.034): About BOT DEE, BOT DEE / FloqR features, What's New since last ask, founder music,
   owner-approval workflow, and the governance wiring for botDeeWhatsNewSeen. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const k = require("./botdee-knowledge-core");
const {exportBotDee, eraseBotDee} = require("./botdee-privacy");
const {fakeDb} = require("./fake-firestore.test-helper");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("classifyAsk: what's new, features, about and music in several languages; product asks stay with SMARTview", () => {
  const cases = {
    "What's new?": ["whatsNew", "botdee"],
    "whats new with you": ["whatsNew", "botdee"],
    "any new features on FloqR?": ["whatsNew", "floqr"],
    "What can you do?": ["features", "botdee"],
    "what can FloqR do": ["features", "floqr"],
    "Tell me about yourself": ["about", "botdee"],
    "what music do you like": ["music", "botdee"],
    "qué hay de nuevo": ["whatsNew", "botdee"],
    "что нового": ["whatsNew", "botdee"],
    "ما الجديد": ["whatsNew", "botdee"],
    "τι νέα": ["whatsNew", "botdee"],
    "jaką muzykę lubisz": ["music", "botdee"],
    "was kannst du": ["features", "botdee"]
  };
  for (const [q, [kind, subject]] of Object.entries(cases)) {
    assert.deepEqual(k.classifyAsk(q), {kind, subject}, q);
  }
  for (const q of ["hello", "what can Mingl do", "what's good", "what is New York like", "book a VIP table"]) {
    assert.equal(k.classifyAsk(q), null, q);
  }
});

test("built-in copy: About says he is an AI; every feature has a name, how it helps, a date and a phase", () => {
  assert.match(k.DEFAULT_ABOUT, /He is an AI/);
  assert.match(k.DEFAULT_ABOUT, /Don Banyong/);
  assert.doesNotMatch(k.DEFAULT_ABOUT, /Bond|Idris|like god/i);
  for (const key of ["botdeeFeatures", "floqrFeatures"]) {
    const items = k.defaultSource(key);
    assert.ok(items.length >= 10);
    items.forEach(i => {
      assert.ok(i.name && i.helps, i.id);
      assert.match(i.implementedAt, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(k.PHASES.includes(i.phase));
    });
  }
});

test("patrons see only approved, unchanged copy; otherwise the built-in English", () => {
  const row = {aboutBOTDEE_en: "Approved English about text for BOT DEE.", aboutBOTDEE_fr: "Texte approuvé.", processedHash: "h1", approvedHash: "h1"};
  assert.deepEqual(k.published("about", row, "fr"), {value: "Texte approuvé.", approved: true, lang: "fr"});
  assert.equal(k.published("about", row, "de").lang, "en", "missing language falls back to approved English");
  const edited = {...row, processedHash: "h2"};
  assert.equal(k.published("about", edited, "fr").approved, false, "an edit after approval is not public");
  assert.equal(k.published("about", edited, "fr").value, k.DEFAULT_ABOUT);
  assert.equal(k.published("about", null, "en").value, k.DEFAULT_ABOUT);
});

test("What's New: first ask shows recent items; later asks only what was added since; Testing never shows", () => {
  const items = k.normalizeItems([
    {name: "Old", helps: "old thing", implementedAt: "2026-10-01", phase: "Live"},
    {name: "Mid", helps: "mid thing", implementedAt: "2026-12-01", phase: "Beta"},
    {name: "New", helps: "new thing", implementedAt: "2026-12-11", phase: "Beta"},
    {name: "Secret", helps: "hidden", implementedAt: "2026-12-11", phase: "Testing"}
  ]);
  const now = Date.parse("2026-12-11T20:00:00Z");
  const first = k.whatsNewReply({items, subject: "botdee", lang: "en", sinceMs: 0, nowMs: now});
  assert.match(first.reply, /New/);
  assert.match(first.reply, /Mid/);
  assert.doesNotMatch(first.reply, /Secret/);
  const since = k.whatsNewReply({items, subject: "botdee", lang: "en", sinceMs: Date.parse("2026-12-05T10:00:00Z"), nowMs: now});
  assert.equal(since.count, 1);
  assert.match(since.reply, /^New since you last asked:/);
  const nothing = k.whatsNewReply({items, subject: "floqr", lang: "de", sinceMs: Date.parse("2026-12-11T12:00:00Z"), nowMs: now});
  assert.equal(nothing.count, 0);
  assert.equal(nothing.reply, k.PHRASES.de.nothingNew);
  const spoken = k.whatsNewReply({items, subject: "botdee", lang: "en", sinceMs: 0, nowMs: now, spoken: true});
  assert.doesNotMatch(spoken.reply, /\n|•|2026/, "voice answers are names only");
  assert.ok(spoken.reply.split(/\s+/).length <= 55);
});

test("waslastlyRequested keeps ask and answer times per subject and a 12-month expiry", () => {
  const first = k.seenUpdate(null, "botdee", {askedAtMs: 1000, answeredAtMs: 1500});
  assert.deepEqual(first.waslastlyRequested, {botdee: {askedAtMs: 1000, answeredAtMs: 1500}});
  assert.equal(first.expireAtMs, 1500 + k.SEEN_RETENTION_MS);
  const second = k.seenUpdate(first, "floqr", {askedAtMs: 2000, answeredAtMs: 2100});
  assert.deepEqual(Object.keys(second.waslastlyRequested).sort(), ["botdee", "floqr"]);
  assert.equal(k.lastAnsweredMs(second, "botdee"), 1500);
  assert.equal(k.lastAnsweredMs(second, "floqr"), 2100);
  assert.equal(k.SEEN_RETENTION_MS, 365 * 24 * 60 * 60 * 1000);
});

test("founder music: one public match uses his shared music; none or several fall back to the Founder's Bio", () => {
  const one = {profiles: [{kind: "user", displayName: "Don Banyong", music: ["Afrobeats", "House"]}, {kind: "club", displayName: "Club"}]};
  assert.deepEqual(k.founderMusicFrom(one), ["Afrobeats", "House"]);
  assert.equal(k.founderMusicFrom({profiles: [{kind: "user", music: ["A"]}, {kind: "user", music: ["B"]}]}), null);
  assert.equal(k.founderMusicFrom({profiles: []}), null);
  assert.equal(k.musicReply({genres: ["Afrobeats", "House"], lang: "en"}), "As a DJ, I'm into what my creator loves: Afrobeats, House.");
  assert.match(k.musicReply({genres: null, lang: "en", bioFact: "He loves music and dancing."}), /He loves music and dancing\./);
  assert.equal(k.musicReply({genres: null, lang: "es"}), k.PHRASES.es.musicFallback);
});

test("admin feature lines: four columns, valid date and phase; bad lines are reported", () => {
  const parsed = k.parseFeatureLines("Voice | Talk out loud | 2026-12-09 | beta\nbroken line\nX | y | 2026-13-40 | Live");
  assert.deepEqual(parsed.errors, [2, 3]);
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].phase, "Beta");
  assert.equal(k.formatFeatureLines(parsed.items), "Voice | Talk out loud | 2026-12-09 | Beta");
});

function fakeFetch(handler) {
  const calls = [];
  const fn = async (url, init) => {
    const prompt = JSON.parse(init.body).contents[0].parts[0].text;
    calls.push(prompt);
    const out = handler(prompt);
    if (out === null) return {ok: false, status: 500};
    return {ok: true, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify(out)}]}}]})};
  };
  fn.calls = calls;
  return fn;
}

test("Gemini workflow: corrects English, translates into the other 10, keeps dates and phases, reports missing languages", async () => {
  const source = k.normalizeItems([{name: "Voise", helps: "Talk too BOT DEE out loud.", implementedAt: "2026-12-09", phase: "Beta"}]);
  const fetchImpl = fakeFetch(prompt => {
    if (/Correct grammar/.test(prompt)) return {items: [{id: source[0].id, name: "Voice", helps: "Talk to BOT DEE out loud."}]};
    if (/into Polish/.test(prompt)) return null;
    const lang = prompt.match(/into ([A-Za-z]+)\./)[1];
    return {items: [{id: source[0].id, name: `Voice ${lang}`, helps: `Talk (${lang})`, implementedAt: "1999-01-01", phase: "Live"}]};
  });
  const out = await k.processSource("botdeeFeatures", source, {apiKey: "key", fetchImpl});
  assert.equal(fetchImpl.calls.length, 11);
  assert.equal(out.values.en[0].name, "Voice");
  assert.equal(out.values.en[0].helps, "Talk to BOT DEE out loud.");
  assert.deepEqual(out.missing, ["pl"]);
  assert.equal(Object.keys(out.values).length, 10);
  assert.equal(out.values.fr[0].implementedAt, "2026-12-09", "dates always come from the English source");
  assert.equal(out.values.fr[0].phase, "Beta");
  assert.match(fetchImpl.calls[0], /BOT DEE, FloqR/, "brand names are protected");
  await assert.rejects(k.processSource("about", "x".repeat(50), {apiKey: "", fetchImpl}), {code: "no-key"});
  await assert.rejects(k.processSource("about", "x".repeat(50), {apiKey: "k", fetchImpl: fakeFetch(() => ({nope: 1}))}), {code: "no-english"});
});

test("DSAR: export shows the What's New log; erase deletes it; both delete paths call it", async () => {
  const db = fakeDb({"botDeeWhatsNewSeen/ana": {waslastlyRequested: {botdee: {askedAtMs: 1, answeredAtMs: 2}}, expireAtMs: 9}});
  const exported = await exportBotDee(db, "ana");
  assert.deepEqual(exported.whatsNewLastAsked, {botdee: {askedAtMs: 1, answeredAtMs: 2}});
  assert.deepEqual(await eraseBotDee(db, "ana"), {whatsNewSeenDeleted: 1});
  assert.deepEqual(await eraseBotDee(db, "ana"), {whatsNewSeenDeleted: 0});
  assert.equal((await exportBotDee(db, "ana")).whatsNewLastAsked, null);
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /require\("\.\/botdee-privacy"\)/);
  assert.match(dsar, /out\.botDee = await botDeePrivacy\.eraseBotDee\(db, uid\)/);
  assert.match(dsar, /bundles\.botDee = await botDeePrivacy\.exportBotDee\(db, uid\)/);
  assert.equal((dsar.match(/await eraseFeatureData\(/g) || []).length, 2, "self-delete and admin delete both erase it");
});

test("governance: TTL expireAt on write, classification, rules, record of processing, privacy notice, ADR", () => {
  const fns = read("functions/bot-dee-functions.js");
  assert.match(fns, /expireAt: admin\.firestore\.Timestamp\.fromMillis\(update\.expireAtMs\)/);
  assert.match(read("functions/data-classification-core.js"), /\["botDeeWhatsNewSeen", "secret", 1,/);
  assert.equal(read("functions/data-classification-core.js"), read("floqr-data-classification.js"));
  assert.match(read("firestore.rules"), /match \/botDeeWhatsNewSeen\/\{uid\} \{\s*allow read, write: if false;/);
  const rop = read("docs/RECORD-OF-PROCESSING.md");
  assert.match(rop, /### A4\. BOT DEE "What's New" log/);
  assert.match(rop, /privacyTokens botDeeWhatsNewSeen; do/);
  assert.match(read("docs/wiki/Data-Retention-Setup.md"), /botDeeWhatsNewSeen/);
  assert.match(read("privacy.html"), /data-i18n="pg\.privacy\.botDeeWhatsNew"/);
  assert.equal((read("floqr-i18n.js").match(/"pg\.privacy\.botDeeWhatsNew":/g) || []).length, 11);
  assert.ok(fs.existsSync(path.join(ROOT, "docs/adr/0003-botdee-knowledge.md")));
  assert.match(read("docs/adr/README.md"), /0003-botdee-knowledge\.md/);
});

test("wiring: callables exported and deployed, Master Admin page, voice routes these asks to BOT DEE", () => {
  const index = read("functions/index.js");
  const ci = read(".github/workflows/functions-ci.yml");
  for (const fn of ["getBotDeeKnowledgeAdmin", "processBotDeeKnowledge", "saveBotDeeKnowledgeTranslation", "approveBotDeeKnowledge"]) {
    assert.match(index, new RegExp(`${fn}: require\\("\\./botdee-knowledge-functions"\\)\\.${fn}`));
    assert.match(ci, new RegExp(`\\n\\s+${fn} \\\\\\n`));
  }
  const html = read("master-admin.html");
  assert.match(html, /data-botdee-page="knowledge"/);
  ["botDeeKnowledgeSource", "botDeeKnowledgeProcess", "botDeeKnowledgeApprove", "botDeeKnowledgeLang"].forEach(id => assert.match(html, new RegExp(`id="${id}"`)));
  const ui = read("master-feature-services.js");
  ["getBotDeeKnowledgeAdmin", "processBotDeeKnowledge", "saveBotDeeKnowledgeTranslation", "approveBotDeeKnowledge"].forEach(fn => assert.match(ui, new RegExp(`call\\("${fn}"`)));
  assert.equal((read("floqr-i18n.js").match(/"master\.botDeeKnowledgeApprove":/g) || []).length, 11);
  assert.match(read("functions/botdee-voice-core.js"), /what's new.*call ask_botdee/);
  const fnSrc = read("functions/botdee-knowledge-functions.js");
  assert.match(fnSrc, /assertSos2faSession/);
  assert.match(fnSrc, /REASON_MIN/);
  assert.match(fnSrc, /approvedHash === prev\.processedHash/);
});
