/* BOT DEE web answers beta (botDeeWebSearch): FloqR-first decision, {patron} notice, topic gates,
 * stored record shape, per-turn linkage, and the placeholder / pop-out / Gemini tab wiring. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const web = require("./botdee-web-core");
const bot = require("./bot-dee-core");
const threads = require("./bot-dee-thread");

const root = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");

test("decision: FloqR first — no web unless the FloqR session asked for it", () => {
  const base = {featureAllowed: true, settings: {}, apiKey: "k", webRequested: true, query: "who won the 2026 world cup"};
  assert.deepEqual(web.decideWebFallback(base), {fallback: true, reason: "web", query: base.query});
  assert.equal(web.decideWebFallback({...base, webRequested: false}).reason, "floqr_answered");
  assert.equal(web.decideWebFallback({...base, featureAllowed: false}).reason, "feature_off");
  assert.equal(web.decideWebFallback({...base, settings: {enabled: 0}}).reason, "disabled");
  assert.equal(web.decideWebFallback({...base, apiKey: ""}).reason, "no_key");
  assert.equal(web.decideWebFallback({...base, floqrActed: true}).reason, "floqr_acted");
  assert.equal(web.decideWebFallback({...base, query: "  "}).reason, "empty_query");
});

test("decision: Master Admin blocked words match in any script", () => {
  const settings = {extraBlockedTerms: ["Election", "выборы", "εκλογές", "انتخابات"]};
  const base = {featureAllowed: true, settings, apiKey: "k", webRequested: true};
  for (const query of ["Who wins the ELECTION?", "Кто победит на выборы 2026", "Ποιος κερδίζει τις εκλογές", "من سيفوز في الانتخابات"]) {
    const out = web.decideWebFallback({...base, query});
    assert.equal(out.fallback, false, query);
    assert.equal(out.blocked, true, query);
  }
});

test("settings normalize to safe defaults", () => {
  const row = web.normalizeSettings({maxImages: 99, timeoutMs: 1, safetyThreshold: "OFF", blockedTopics: ["politics", "nope"]});
  assert.equal(row.maxImages, 12);
  assert.equal(row.timeoutMs, 5000);
  assert.equal(row.safetyThreshold, "BLOCK_LOW_AND_ABOVE");
  assert.deepEqual(row.blockedTopics, ["politics"]);
  const defaults = web.normalizeSettings(null);
  assert.equal(defaults.enabled, 1);
  assert.deepEqual(defaults.blockedTopics, web.TOPIC_IDS);
  assert.ok(defaults.blockedTopics.includes("politics") && defaults.blockedTopics.includes("sexual"));
  const safety = web.safetySettings(defaults);
  assert.ok(safety.some(row2 => row2.category === "HARM_CATEGORY_SEXUALLY_EXPLICIT" && row2.threshold === "BLOCK_LOW_AND_ABOVE"));
});

test("topic verdict parsing", () => {
  assert.deepEqual(web.parseTopicVerdict('{"blocked": true, "topic": "politics"}', ["politics"]), {blocked: true, topic: "politics", parsed: true});
  assert.equal(web.parseTopicVerdict('{"blocked": true, "topic": "politics"}', ["sexual"]).blocked, false);
  assert.equal(web.parseTopicVerdict("not json", ["politics"]).blocked, false);
  assert.match(web.topicClassifierPrompt("q", ["politics"], "question"), /politics: Political/);
});

test("{patron} notice: every language, every variant, named and unnamed", () => {
  for (const lang of web.LANGS) {
    for (let variant = 0; variant < 3; variant += 1) {
      const named = web.fallbackNotice({lang, name: "Donny", variant});
      assert.equal(named.lang, lang);
      assert.ok(named.reply.includes("Donny"), `${lang}/${variant}`);
      assert.ok(!named.reply.includes("{patron}"));
      const plain = web.fallbackNotice({lang, name: "", variant});
      assert.ok(!plain.reply.includes("{patron}"));
      assert.ok(!/\s[,،]/.test(plain.reply), `${lang}/${variant} leaves a dangling comma`);
    }
    assert.ok(web.statusReply("blocked", lang));
    assert.ok(web.statusReply("empty", lang));
    assert.ok(web.statusReply("failed", lang));
  }
  assert.match(web.fallbackNotice({lang: "en", name: "Sam", variant: 0}).reply, /^Hi Sam, we found additional information on the web/);
});

test("{patron} substitution is rephrase-safe", () => {
  assert.equal(web.cleanPatronName("  {patron}<b>Sam</b>  "), "patronbSam/b");
  const out = web.fallbackNotice({lang: "en", name: "$& {patron}", variant: 0});
  assert.ok(!out.reply.includes("{patron}"));
  assert.ok(out.reply.includes("&"));
  assert.equal(web.fallbackNotice({lang: "xx", name: "", variant: 0}).lang, "en");
  const a = web.fallbackNotice({lang: "en", name: "Sam", seed: "wa_1"});
  const b = web.fallbackNotice({lang: "en", name: "Sam", seed: "wa_1"});
  assert.equal(a.reply, b.reply);
});

test("grounded response → ordered text + image blocks, https only", () => {
  const response = {
    candidates: [{
      finishReason: "STOP",
      content: {parts: [{text: "Paragraph one about the bridge.\n\nParagraph two.\n- point a\n- point b"}]},
      groundingMetadata: {
        webSearchQueries: ["golden gate bridge"],
        searchEntryPoint: {renderedContent: "<div>chip</div>"},
        groundingChunks: [
          {web: {uri: "https://example.com/a", title: "Example A"}},
          {image: {imageUri: "https://img.example.com/1.jpg", sourceUri: "https://example.com/p1", domain: "example.com", title: "Bridge"}},
          {image: {imageUri: "http://insecure.example.com/2.jpg"}},
          {image: {imageUri: "https://img.example.com/3.jpg"}},
          {web: {uri: "javascript:alert(1)", title: "bad"}}
        ],
        groundingSupports: [{segment: {startIndex: 0, endIndex: 30}, groundingChunkIndices: [0, 1]}]
      }
    }]
  };
  const answer = web.buildWebAnswer(response, {maxImages: 6});
  assert.deepEqual(answer.blocks.map(row => row.type), ["text", "image", "text", "image"]);
  assert.equal(answer.blocks[1].src, "https://img.example.com/1.jpg");
  assert.equal(answer.blocks[3].src, "https://img.example.com/3.jpg");
  assert.deepEqual(answer.sources, [{uri: "https://example.com/a", title: "Example A"}]);
  assert.equal(answer.searchEntryPoint, "<div>chip</div>");
  assert.equal(answer.safetyBlocked, false);
  assert.equal(web.buildWebAnswer(response, {maxImages: 0}).imageCount, 0);
  assert.equal(web.buildWebAnswer({candidates: [{finishReason: "SAFETY"}]}).safetyBlocked, true);
});

test("stored record + client record keep the same answer for reopen", () => {
  const answer = web.buildWebAnswer({candidates: [{content: {parts: [{text: "Hello"}]}}]});
  const record = web.storedRecord({uid: "u1", query: "q", lang: "fr", notice: "n", answer, nowMs: 1});
  assert.ok(web.isAnswerId(record.answerId));
  const client = web.clientRecord(record);
  assert.equal(client.answerId, record.answerId);
  assert.deepEqual(client.blocks, record.blocks);
  assert.equal(client.lang, "fr");
  assert.equal(record.placeholderKey, "botdee.web.placeholder");
  assert.equal(record.placeholderLabel, "..truncated internet search return, click to read full verbiage!");
});

test("chat turns carry webAnswerId through storage, events and history restore", () => {
  const id = "wa_0123456789abcdef01234567";
  assert.equal(bot.clipWebAnswerId(id), id);
  assert.equal(bot.clipWebAnswerId("wa_bad"), "");
  const clipped = bot.clipStoredTurns([{role: "model", text: "Hi Sam, we found…", webAnswerId: id}, {role: "user", text: "q", webAnswerId: id}]);
  assert.equal(clipped[0].webAnswerId, id);
  assert.equal(clipped[1].webAnswerId, undefined);
  const turns = threads.assembleRetrievalTurns({
    docTurns: [],
    events: [{role: "model", text: "notice", seq: 2, atMs: 2, webAnswerId: id}, {role: "user", text: "q", seq: 1, atMs: 1}]
  });
  assert.equal(turns.find(row => row.role === "model").webAnswerId, id);
  const fromDoc = threads.assembleRetrievalTurns({docTurns: clipped, events: []});
  assert.equal(fromDoc[0].webAnswerId, id);
});

test("executeBotSession wires the fallback and keeps Gemini web search out of rooms", () => {
  const src = read("functions/bot-dee-functions.js");
  assert.match(src, /webSearch: webOn/);
  assert.match(src, /decideWebFallback/);
  assert.match(src, /!stored\.joinedRoomId\s*\n?\s*&& Array\.isArray\(allowedFeatures\) && allowedFeatures\.includes\(webCore\.FEATURE_KEY\)/);
  assert.match(src, /webAnswerId: outcome\.webAnswerSaved \? outcome\.webAnswerId : ""/);
  assert.match(read("functions/index.js"), /setBotDeeGeminiWebSettings: require\("\.\/botdee-web-functions"\)\.setBotDeeGeminiWebSettings/);
  assert.match(read(".github/workflows/functions-ci.yml"), /setBotDeeGeminiWebSettings/);
});

test("rules: webAnswers are owner-read, Functions-write", () => {
  const rules = read("firestore.rules");
  const block = rules.slice(rules.indexOf("match /webAnswers/{answerId}"), rules.indexOf("match /research/{itemId}"));
  assert.match(block, /request\.auth\.uid == threadId/);
  assert.match(block, /allow write: if false;/);
});

test("chat UI: fixed placeholder, frameless × pop-out, reopen reads storage not Gemini", () => {
  const ui = read("botdee-web-answer.js");
  assert.match(ui, /botdee\.web\.placeholder/);
  assert.match(ui, /\.\.truncated internet search return, click to read full verbiage!/);
  assert.match(ui, /botDeeThreads\/\$\{user\.uid\}\/webAnswers\/\$\{answerId\}/);
  assert.doesNotMatch(ui, /httpsCallable|generateContent/);
  assert.match(ui, /data-web-pop-close>×</);
  assert.match(ui, /sandbox", "allow-popups allow-popups-to-escape-sandbox"/);
  assert.match(ui, /token !== openToken/);
  const chat = read("bot-dee-chat.js");
  assert.match(chat, /FLOQRBotDeeWebAnswer\?\.appendPlaceholder\?\.\(article, opts\.webAnswerId/);
  assert.match(read("botdee.html"), /botdee-web-answer\.js\?v=/);
});

test("voice and face files are untouched by the web answers beta", () => {
  for (const file of ["botdee-voice.js", "botdee-face.js", "functions/botdee-voice-core.js"]) {
    assert.doesNotMatch(read(file), /webAnswer|botDeeWebSearch/);
  }
});

test("feature catalog + Master Admin Gemini tab", () => {
  const core = require("./feature-services-core");
  assert.ok(core.FEATURE_KEYS.includes("botDeeWebSearch"));
  assert.match(read("floqr-feature-services.js"), /key: "botDeeWebSearch"/);
  const html = read("master-admin.html");
  assert.match(html, /data-botdee-page="gemini"/);
  assert.match(html, /help-botdee-gemini-web/);
  assert.match(read("master-feature-services.js"), /setBotDeeGeminiWebSettings/);
});

test("translations: every chat + Master Admin key in all 11 languages", () => {
  const src = read("floqr-i18n.js");
  for (const key of ["botdee.web.placeholder", "botdee.web.close", "botdee.web.loading", "botdee.web.loadFailed",
    "botdee.web.imageUnavailable", "botdee.web.sources", "botdee.web.disclaimer", "master.botDeeSubGemini", "master.botDeeGeminiTerms"]) {
    const count = src.split(`"${key}":`).length - 1;
    assert.equal(count, 11, key);
  }
});

test("card links: transcript shows one line per card; full card opens in the × layer", () => {
  const sv = read("botdee-smartview.js");
  assert.match(sv, /function isTranscriptCardHost\(el\)/);
  assert.match(sv, /if \(isTranscriptCardHost\(el\)\) \{[\s\S]*?paintCardLinks\(el, list, peopleSearch\)/);
  assert.match(sv, /data-card-pop-close>×</);
  assert.match(sv, /openCardPop\(\{kind: "vipDock"\}/);
  assert.match(sv, /openCardPop\(\{kind: "shoutDock"\}/);
  assert.match(sv, /isMiniPayload\(payload\) \|\| isReservationRoomPayload\(payload\) \|\| isRoomPayload\(payload\)/);
  assert.match(sv, /Dismiss only the top layer — the chat turn, its views and any live draft stay\./);
  const src = read("floqr-i18n.js");
  for (const key of ["botdee.cardLink.open", "botdee.cardLink.dialog", "botdee.cardLink.vipHold", "botdee.cardLink.vipPass"]) {
    assert.equal(src.split(`"${key}":`).length - 1, 11, key);
  }
});
