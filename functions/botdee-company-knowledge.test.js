/* Release 3 (ADR 0011): BOT DEE learns about FloqMedia, Jadz Holdings and SPAAVS from their websites. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const c = require("./botdee-company-knowledge-core");
const k = require("./botdee-knowledge-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("three company documents, each with its own website and built-in text", () => {
  assert.deepEqual(Object.keys(c.SITES), ["floqmediaAbout", "jadzAbout", "spaavsAbout"]);
  for (const key of Object.keys(c.SITES)) {
    assert.ok(k.DOCS[key], key);
    assert.equal(k.DOCS[key].website, c.SITES[key].origin);
    assert.ok(k.defaultSource(key).length > 80, `${key} default`);
    assert.ok(c.pageUrls(key).every(u => u.startsWith(c.SITES[key].origin + "/")), key);
  }
  assert.match(k.defaultSource("spaavsAbout"), /Jadz Holdings/);
  assert.match(k.defaultSource("floqmediaAbout"), /Jadz Marketing & Ad Co/);
});

test("company questions route to the right document; founder questions stay with the founder", () => {
  const subj = q => (k.classifyAsk(q) || {}).subject;
  assert.equal(subj("what is spaavs"), "spaavsAbout");
  assert.equal(subj("tell me about SPAAVS.com"), "spaavsAbout");
  assert.equal(subj("what is Jadz Holdings?"), "jadzAbout");
  assert.equal(subj("what is floqmedia"), "floqmediaAbout");
  assert.equal(subj("who owns FloqR"), "floqmediaAbout");
  assert.notEqual(subj("who created floqr"), "floqmediaAbout");
});

test("htmlToText drops scripts, nav and forms and decodes entities", () => {
  const html = `<html><head><style>x{}</style><script>alert(1)</script></head><body>
    <nav>Menu Home About</nav><header>Top</header><main><h1>SPAAVS &amp; parking</h1><p>Retrofits garages.</p></main>
    <form><input name=email></form></body></html>`;
  const text = c.htmlToText(html);
  assert.match(text, /SPAAVS & parking/);
  assert.match(text, /Retrofits garages\./);
  assert.doesNotMatch(text, /alert|Menu Home|<|email/);
});

test("robots.txt is honoured for our user agent and for *", () => {
  assert.equal(c.robotsDisallows("User-agent: *\nDisallow: /about", "/about"), true);
  assert.equal(c.robotsDisallows("User-agent: *\nDisallow: /private", "/about"), false);
  assert.equal(c.robotsDisallows("User-agent: OtherBot\nDisallow: /", "/about"), false);
  assert.equal(c.robotsDisallows("", "/"), false);
});

test("combinePages needs real text and hashes it", () => {
  assert.equal(c.combinePages([{url: "u", ok: true, text: "short"}]), null);
  const long = "A parking company retrofitting garages. ".repeat(10);
  const one = c.combinePages([{url: "https://spaavs.com/", ok: true, text: long}, {url: "x", ok: false}]);
  assert.deepEqual(one.urls, ["https://spaavs.com/"]);
  assert.equal(one.hash, c.combinePages([{url: "https://spaavs.com/", ok: true, text: long}]).hash);
});

test("summary prompt asks for facts only and no personal data", () => {
  const p = c.summaryPrompt("spaavsAbout", "site text");
  assert.match(p, /SPAAVS/);
  assert.match(p, /phone|email/i);
  assert.match(p, /JSON/);
});

test("webhook key: only the hash is stored and comparison is exact", () => {
  const {key, hash} = c.newWebhookKey();
  assert.ok(key.length >= 32);
  assert.notEqual(key, hash);
  assert.equal(c.webhookKeyOk(key, hash), true);
  assert.equal(c.webhookKeyOk(key + "x", hash), false);
  assert.equal(c.webhookKeyOk("", hash), false);
  assert.equal(c.webhookKeyOk(key, ""), false);
});

test("approval email points to Master Admin → Features Mgmt → BOT DEE → Knowledge", () => {
  const mail = c.approvalEmail({updates: [{docKey: "spaavsAbout", label: "About SPAAVS", company: "SPAAVS", text: "New text."}], adminUrl: "https://www.floqr.app/master-admin.html"});
  assert.match(mail.subject, /BOT DEE/);
  assert.match(mail.textBody, /Master Admin → Features Mgmt → BOT DEE → Knowledge/);
  assert.match(mail.textBody, /New text\./);
});

test("wiring: functions exported, deployed by CI, admin page and voice route", () => {
  const fns = ["refreshBotDeeCompanyKnowledgeWeekly", "botDeeCompanyKnowledgeWebhook", "refreshBotDeeCompanyKnowledge",
    "rotateBotDeeCompanyWebhookKey", "setBotDeeCompanyNotify", "getBotDeeCompanyKnowledgeAdmin"];
  const index = read("functions/index.js");
  const ci = read(".github/workflows/functions-ci.yml");
  fns.forEach(n => {
    assert.match(index, new RegExp(`${n}: require\\("./botdee-company-knowledge-functions"\\)`), n);
    assert.match(ci, new RegExp(`\\b${n} \\\\`), `CI ${n}`);
  });
  const html = read("master-admin.html");
  ["floqmediaAbout", "jadzAbout", "spaavsAbout"].forEach(v => assert.match(html, new RegExp(`<option value="${v}">`)));
  ["botDeeCompanyRefresh", "botDeeCompanyWebhook", "botDeeCompanyNotify"].forEach(id => assert.match(html, new RegExp(`id="${id}"`)));
  assert.match(read("functions/botdee-voice-core.js"), /SPAAVS/);
  const src = read("functions/botdee-company-knowledge-functions.js");
  assert.match(src, /every monday 09:00/);
  assert.doesNotMatch(src, /approved:/, "a website refresh must never approve on its own");
  assert.doesNotMatch(src, /@floqmedia\.com|@jadzholdings\.com/, "no hard-coded owner address");
  assert.match(src, /request\.auth\.token\?\.email/, "notify address is the admin's own sign-in email");
});

/* Behaviour of one refresh run, with Firebase and the network replaced by fakes. */
function loadFunctionsWithFakes() {
  const Module = require("module");
  const fakes = {
    "firebase-functions/v2/https": {onCall: (o, h) => h, onRequest: (o, h) => h, HttpsError: class extends Error {}},
    "firebase-functions/v2/scheduler": {onSchedule: (o, h) => h},
    "firebase-functions/params": {defineSecret: () => ({value: () => ""})},
    "firebase-admin": Object.assign({}, {
      firestore: Object.assign(() => ({collection: () => ({doc: () => ({})})}), {FieldValue: {delete: () => ({__op: "delete"}), serverTimestamp: () => "ts"}, Timestamp: {now: () => ({})}}),
      auth: () => ({}), apps: [{}], initializeApp: () => ({})
    }),
    "firebase-admin/firestore": {getFirestore: () => null, FieldValue: {delete: () => ({__op: "delete"}), serverTimestamp: () => "ts"}}
  };
  const original = Module._load;
  Module._load = function (request, ...rest) {
    if (fakes[request]) return fakes[request];
    return original.call(this, request, ...rest);
  };
  try {
    for (const m of ["./botdee-company-knowledge-functions", "./botdee-knowledge-functions"]) delete require.cache[require.resolve(m)];
    return require("./botdee-company-knowledge-functions");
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
        else row[key] = v;
      }
      docs.set(p, row);
    }
  });
  return {docs, collection: name => ({doc: id => ref(`${name}/${id}`)})};
}

test("a refresh writes a new draft but never touches the approved text; unchanged sites are skipped", async () => {
  const mod = loadFunctionsWithFakes();
  process.env.GEMINI_API_KEY = "test-key";
  const page = "<main><p>" + "SPAAVS retrofits existing garages with reservations and payments. ".repeat(6) + "</p></main>";
  let geminiCalls = 0;
  const fetchImpl = async (url, init) => {
    if (/generativelanguage|gemini/i.test(url)) {
      geminiCalls++;
      const body = JSON.parse(init.body);
      const prompt = JSON.stringify(body);
      const lang = (prompt.match(/into ([A-Za-z]+)/) || [])[1] || "en";
      const text = `SPAAVS is a Jadz Holdings LLC business that retrofits parking garages; summary in ${lang}.`;
      return {ok: true, status: 200, json: async () => ({candidates: [{content: {parts: [{text: JSON.stringify({text})}]}}]})};
    }
    if (url.endsWith("/robots.txt")) return {ok: true, status: 200, text: async () => "User-agent: *\nAllow: /"};
    return {ok: true, status: 200, text: async () => page};
  };
  const approved = {en: "Old approved SPAAVS text."};
  const db = mergeDb({"botDeeKnowledge/SPAAVS_about": {approved, revision: 3}});
  const first = await mod.__test.runRefresh({db, trigger: "weekly", fetchImpl});
  const spaavs = first.results.find(r => r.docKey === "spaavsAbout");
  assert.equal(spaavs.status, "awaiting-approval");
  const row = db.docs.get("botDeeKnowledge/SPAAVS_about");
  assert.deepEqual(row.approved, approved, "approved snapshot untouched");
  assert.equal(row.revision, 4);
  assert.equal(row.refreshedBy, "weekly");
  assert.ok(row.siteHash);
  assert.ok(db.docs.get("botDeeKnowledge/Company_refresh").lastRunIso);
  const callsAfterFirst = geminiCalls;
  const second = await mod.__test.runRefresh({db, trigger: "weekly", fetchImpl});
  assert.ok(second.results.every(r => r.status === "unchanged"), JSON.stringify(second.results));
  assert.equal(geminiCalls, callsAfterFirst, "no Gemini calls when nothing changed");
  delete process.env.GEMINI_API_KEY;
});

test("an unreadable site keeps the current text", async () => {
  const mod = loadFunctionsWithFakes();
  const db = mergeDb({});
  const out = await mod.__test.runRefresh({db, trigger: "manual", fetchImpl: async () => ({ok: false, status: 503})});
  assert.ok(out.results.every(r => r.status === "unreadable"));
  assert.equal(db.docs.has("botDeeKnowledge/SPAAVS_about"), false);
});
