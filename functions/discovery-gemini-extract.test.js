"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const clean = require("./discovery-html-clean");
const gx = require("./discovery-gemini-extract");
const {foundInSource, handleFromSocialValue, hasTimeForGeminiCall, GEMINI_CALL_RESERVE_MS} = gx;

const PAGE = `<!doctype html><html><head><title>Gate Club</title><style>.a{color:red}</style>
<script>window.tracking = "spam@tracker.io";</script></head>
<body>
<div class="cookie-banner">We use cookies <a href="/privacy">privacy</a></div>
<header><a href="/">Gate Club Paris</a></header>
<main>
  <h1>Gate Club</h1>
  <p>Saturday: Residents DJ Kosmo and Lina B — presented by Nuits Folles.</p>
  <svg><text>99 99 99 99 99</text></svg>
</main>
<footer>
  <a href="mailto:Booking@GateClub.fr">Booking@GateClub.fr</a>
  <a href="tel:+33144556677">01 44 55 66 77</a>
  <a href="https://www.instagram.com/gateclubparis/">Instagram</a>
  <a href="/contact">Contact</a>
  <noscript>enable js</noscript>
</footer>
</body></html>`;

test("pre-cleaning drops noise and keeps links as Markdown", () => {
  const md = clean.htmlToMarkdown(PAGE, "https://gateclub.fr/");
  assert.doesNotMatch(md, /tracking|spam@tracker|color:red|cookies|99 99 99|enable js/);
  assert.match(md, /\[Instagram\]\(https:\/\/www\.instagram\.com\/gateclubparis\/\)/);
  assert.match(md, /mailto:Booking@GateClub\.fr/);
  assert.match(md, /tel:\+33144556677/);
  assert.match(md, /\(https:\/\/gateclub\.fr\/contact\)/, "relative links become absolute");
  assert.ok(md.length < PAGE.length);
});

test("long pages keep both header and footer within the cap", () => {
  const filler = "<p>" + "lorem ipsum ".repeat(4000) + "</p>";
  const md = clean.htmlToMarkdown(`<body><h1>Top Club</h1>${filler}<footer>hello@top.club</footer></body>`, "", {maxChars: 2000});
  assert.ok(md.length <= 2100);
  assert.match(md, /Top Club/);
  assert.match(md, /hello@top\.club/);
});

test("several pages share one size budget", () => {
  const md = clean.pagesToMarkdown([{url: "https://a.fr/", html: PAGE}, {url: "https://a.fr/contact", html: PAGE}]);
  assert.match(md, /## Page: https:\/\/a\.fr\//);
  assert.match(md, /## Page: https:\/\/a\.fr\/contact/);
  assert.ok(md.length <= clean.MAX_TOTAL_CHARS + 200);
});

test("the schema asks for the four fields plus line-up and evidence", () => {
  const props = gx.RESPONSE_SCHEMA.properties;
  ["emails", "phoneNumbers", "socialHandles", "confidenceScore", "artistsOrDjs", "promoters"].forEach(key => assert.ok(props[key], key));
  assert.deepEqual(props.emails.items.required, ["value", "evidence"]);
  assert.equal(gx.CRAWL_GEMINI_MODEL, "gemini-3.8-flash");
});

function fakeClient(json, capture = {}) {
  return {models: {generateContent: async request => { capture.request = request; return {text: JSON.stringify(json)}; }}};
}

test("values Gemini cannot point to on the page are dropped", async () => {
  const markdown = clean.htmlToMarkdown(PAGE, "https://gateclub.fr/");
  const capture = {};
  const client = fakeClient({
    emails: [{value: "booking@gateclub.fr", evidence: "Booking@GateClub.fr"}, {value: "owner@gmail.com", evidence: "invented"}],
    phoneNumbers: [{value: "+33 1 44 55 66 77", evidence: "01 44 55 66 77"}, {value: "+33 6 00 00 00 00", evidence: "x"}],
    socialHandles: {instagram: "https://instagram.com/gateclubparis", tiktok: "@gateclub_fake"},
    artistsOrDjs: [{value: "DJ Kosmo", evidence: "DJ Kosmo"}, {value: "Lina B", evidence: "Lina B"}, {value: "David Guetta", evidence: "?"}, {value: "TBA", evidence: "TBA"}],
    promoters: [{value: "Nuits Folles", evidence: "presented by Nuits Folles"}],
    confidenceScore: 0.9
  }, capture);
  const record = {proposedTitle: "Gate Club", country: "France", officialWebsite: "https://gateclub.fr", socialMediaHandles: {}};
  const out = await gx.extractAndMerge(record, {markdown, client});
  assert.equal(out.ok, true);
  assert.equal(out.record.email, "booking@gateclub.fr");
  assert.equal(out.record.telephone, "+33144556677");
  assert.equal(out.record.socialMediaHandles.instagram, "@gateclubparis");
  assert.equal(out.record.socialMediaHandles.tiktok, undefined, "a handle not on the page is dropped");
  assert.deepEqual(out.record.artistsOrDjs, ["DJ Kosmo", "Lina B"]);
  assert.deepEqual(out.record.promoters, ["Nuits Folles"]);
  assert.equal(out.record.geminiExtraction.used, true);
  assert.ok(out.record.geminiExtraction.droppedUnverified >= 3);
  assert.equal(out.record.geminiConfidence, 0.9);
  assert.equal(out.record.aiConfidenceScore, undefined, "Gemini never sets the auto-publish score");
  assert.equal(capture.request.model, "gemini-3.8-flash");
  assert.equal(capture.request.config.temperature, 0);
  assert.ok(capture.request.config.responseJsonSchema);
  assert.equal(capture.request.config.thinkingConfig.thinkingLevel, "LOW");
});

test("contacts already found are kept; an aggregator email is replaced", async () => {
  const markdown = "Contact: hello@gateclub.fr · +33 1 44 55 66 77";
  const client = fakeClient({
    emails: [{value: "hello@gateclub.fr", evidence: "hello@gateclub.fr"}],
    phoneNumbers: [{value: "+33144556677", evidence: "+33 1 44 55 66 77"}],
    socialHandles: {}, artistsOrDjs: [], promoters: [], confidenceScore: 0.8
  });
  const kept = await gx.extractAndMerge({country: "France", email: "", telephone: "+33100000000"}, {markdown, client});
  assert.equal(kept.record.telephone, "+33100000000");
  const replaced = await gx.extractAndMerge({country: "France", email: "booking@privateaser.com"}, {
    markdown, client, isAggregatorEmail: email => /privateaser/.test(email)
  });
  assert.equal(replaced.record.email, "hello@gateclub.fr");
});

test("low confidence changes nothing", async () => {
  const client = fakeClient({emails: [{value: "a@b.fr", evidence: "a@b.fr"}], phoneNumbers: [], socialHandles: {}, artistsOrDjs: [], promoters: [], confidenceScore: 0.2});
  const out = await gx.extractAndMerge({country: "France"}, {markdown: "a@b.fr", client});
  assert.equal(out.record.email, undefined);
  assert.equal(out.record.geminiExtraction.used, false);
});

test("a Gemini failure keeps the regex result and never throws", async () => {
  const client = {models: {generateContent: async () => { throw new Error("quota exceeded"); }}};
  const out = await gx.extractAndMerge({email: "x@club.fr"}, {markdown: "x@club.fr", client});
  assert.equal(out.ok, false);
  assert.equal(out.record.email, "x@club.fr");
  assert.match(out.record.geminiExtraction.error, /quota/);
  const off = await gx.extractAndMerge({email: "x@club.fr"}, {markdown: "x", apiKey: ""});
  assert.equal(off.error, "not-configured");
});

test("crawl functions carry the Gemini key and the extractor is Master Admin only", () => {
  const src = fs.readFileSync(path.join(__dirname, "ai-discovery-functions.js"), "utf8");
  ["scheduledAiDiscoveryCrawl", "runFloqrDiscoveryCrawl", "runInstantDiscoveryCrawl", "aiExtractPublicSourceUrl"].forEach(name => {
    const at = src.indexOf(`exports.${name} = `);
    assert.ok(at > 0, name);
    assert.match(src.slice(at, at + 400), /GEMINI_API_KEY/, name);
  });
  const extract = src.slice(src.indexOf("exports.aiExtractPublicSourceUrl = "), src.indexOf("exports.aiExtractPublicSourceUrl = ") + 600);
  assert.match(extract, /onCall\(\{/);
  assert.match(extract, /assertMasterAdmin\(request\)/);
  assert.doesNotMatch(extract, /async \(data, context\)/);
  assert.match(src, /geminiExtraction: \{enabled: data\.geminiExtraction\?\.enabled !== false\}/);
  const ci = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "functions-ci.yml"), "utf8");
  const crawl = ci.slice(ci.indexOf("[firebase-deploy-crawl]"), ci.indexOf("Crawl-only deploy tagged"));
  assert.match(crawl, /aiExtractPublicSourceUrl/);
});

test("Master Admin → AI Crawling → Rules has the Gemini switch", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "master-admin.html"), "utf8");
  assert.match(html, /id="aiDiscoveryGeminiOn"/);
  assert.match(html, /id="saveAiDiscoveryGeminiBtn"/);
  const svc = fs.readFileSync(path.join(__dirname, "..", "ai-discovery-service.js"), "utf8");
  assert.match(svc, /geminiExtraction: \{enabled, model: "gemini-3\.8-flash"/);
});

test("Bugbot #359: a scheme-less social URL is checked on its account name, not the domain", () => {
  const page = "Follow us: instagram.com/realclub and facebook.com/realclub";
  assert.equal(foundInSource("instagram.com/invented", page, "handle"), false, "invented handle on a known domain is dropped");
  assert.equal(foundInSource("www.instagram.com/invented/", page, "handle"), false);
  assert.equal(foundInSource("instagram.com", page, "handle"), false, "a bare domain is not a handle");
  assert.equal(foundInSource("instagram.com/realclub", page, "handle"), true);
  assert.equal(foundInSource("https://www.instagram.com/realclub/?hl=en", page, "handle"), true);
  assert.equal(foundInSource("@realclub", page, "handle"), true);
  assert.equal(handleFromSocialValue("m.facebook.com/realclub"), "realclub");
});

test("Bugbot #359: a crawl stops starting Gemini calls before its function timeout", () => {
  const now = 1_000_000;
  assert.equal(hasTimeForGeminiCall(now, 0), true, "no deadline means no limit");
  assert.equal(hasTimeForGeminiCall(now, now + GEMINI_CALL_RESERVE_MS), true);
  assert.equal(hasTimeForGeminiCall(now, now + GEMINI_CALL_RESERVE_MS - 1), false);
  assert.ok(GEMINI_CALL_RESERVE_MS > 25000, "reserve covers the 25s call plus saving");
});

test("s3.5.053: no callable keeps the v1 (data, context) signature under the v2 root import", () => {
  const dir = __dirname;
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith(".js") && !name.endsWith(".test.js"))) {
    const src = fs.readFileSync(path.join(dir, file), "utf8");
    assert.doesNotMatch(src, /functions\.https\.onCall\(\s*async\s*\(\s*data\s*,\s*context\s*\)/, `${file} still uses (data, context)`);
  }
  const src = fs.readFileSync(path.join(dir, "ai-discovery-functions.js"), "utf8");
  assert.match(src, /exports\.aiSearch = onCall\(\{\s*region:"us-central1"[\s\S]{0,120}\}, async request =>/);
  assert.match(src, /exports\.aiGenerateTemplateBackground = onCall\(\{\s*region:"us-central1"[\s\S]{0,120}\}, async request =>/);
});

test("s3.5.053: AI features ship on (owner rule) and an empty aiSearch answer falls back to local search", () => {
  const root = path.join(__dirname, "..");
  const shared = fs.readFileSync(path.join(root, "shared-data.js"), "utf8");
  assert.match(shared, /window\.FLOQR_AI_ENABLED = true;/);
  const svc = fs.readFileSync(path.join(root, "ai-discovery-service.js"), "utf8");
  assert.match(svc, /criteria\.geminiExtraction\?\.enabled !== false/);
  const crawl = fs.readFileSync(path.join(__dirname, "ai-discovery-functions.js"), "utf8");
  // Bugbot on #369: when the Rules doc cannot be read, a saved "off" is unknown, so Gemini stays off.
  const fallback = crawl.slice(crawl.indexOf('console.warn("Discovery crawl context load failed:"'));
  assert.match(fallback.slice(0, 600), /geminiExtraction: \{enabled: false\}/);
  const ai = fs.readFileSync(path.join(root, "ai-service.js"), "utf8");
  assert.match(ai, /if \(gemini\?\.results\?\.length\) return gemini\.results;\s*return local;/);
  assert.doesNotMatch(ai, /return res\?\.data\?\.results \|\| \[\];/);
});

test("s3.5.054: FLOQR Studio and Ask BOT DEE are on and call Gemini", () => {
  const root = path.join(__dirname, "..");
  const shared = fs.readFileSync(path.join(root, "shared-data.js"), "utf8");
  assert.match(shared, /window\.FLOQR_AI_STUDIO_ENABLED = true;/);
  assert.match(shared, /window\.FLOQR_AI_ASSISTANT_ENABLED = true;/);
  const src = fs.readFileSync(path.join(__dirname, "ai-discovery-functions.js"), "utf8");
  const gen = src.slice(src.indexOf("exports.aiGenerateTemplateBackground = "), src.indexOf("exports.aiModifyTemplateBackground"));
  assert.match(gen, /secrets:\[GEMINI_API_KEY\]/);
  assert.match(gen, /request\.auth/);
  assert.match(gen, /templateBackgroundsToday\(uid\) >= TEMPLATE_BACKGROUND_DAILY_CAP/);
  assert.match(gen, /callGeminiImageEdit\(\{prompt:templateBackgroundPrompt/);
  assert.match(gen, /template-backgrounds\/\$\{uid\}\//);
  assert.match(src, /no words, letters, numbers, logos/);
  const search = src.slice(src.indexOf("exports.aiSearch = "), src.indexOf("exports.aiSearch = ") + 2200);
  assert.match(search, /secrets:\[GEMINI_API_KEY\]/);
  assert.match(search, /filter\(id => allowed\.has\(id\)\)/, "Gemini may only pick ids it was given");
  assert.match(search, /callGeminiJson\(prompt, "Ask BOT DEE"\)/);
  const studio = fs.readFileSync(path.join(root, "ai-template-studio.js"), "utf8");
  // Bugbot on #370: client waits longer than the 120s function, ids kept exact, answers keep punctuation.
  assert.match(studio, /httpsCallable\("aiGenerateTemplateBackground", \{timeout: 130000\}\)/);
  assert.match(src, /id:String\(item\.id == null \? "" : item\.id\)\.slice\(0, 160\)/);
  assert.match(search, /answer:plainText\(json\?\.answer, 400\)/);
  assert.doesNotMatch(search, /clampText\(/);
  assert.doesNotMatch(studio, /AI generation is not live yet/);
  const assistant = fs.readFileSync(path.join(root, "ai-assistant-ui.js"), "utf8");
  assert.match(assistant, /httpsCallable\("executeBotSession"\)/);
  assert.doesNotMatch(assistant, /collection\("aiAssistantMessages"\)/, "no chat log without retention");
  const ai = fs.readFileSync(path.join(root, "ai-service.js"), "utf8");
  assert.match(ai, /if \(visibility === "private"\) return null;/, "private items never go to Gemini");
  assert.match(ai, /httpsCallable\("aiSearch"\)/);
});

test("s3.5.057: patrons can open FLOQR Studio (Design Background with AI) from a template card", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "patron-app.js"), "utf8");
  assert.match(app, /templateBackgroundCanBeCustomized\(template\) \? `<button type="button" data-template-customize=/);
  assert.match(app, /tt\("template\.customizeBackground", \{\}, "Customize Background"\)/);
  assert.match(app, /querySelectorAll\("\[data-template-customize\]"\)[\s\S]{0,300}await openStudioForTemplate\(template\)/);
});
