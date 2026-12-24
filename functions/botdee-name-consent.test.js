/* Release 2 C: BOT DEE remembers a friend's first name only with that friend's consent (ADR 0010). */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const c = require("./botdee-name-consent-core");
const {exportBotDee, eraseBotDee} = require("./botdee-privacy");
const {fakeDb} = require("./fake-firestore.test-helper");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = Date.parse("2026-12-13T06:00:00Z");

test("chat: remember / forget / list in several languages; introductions only offer; non-names ignored", () => {
  const cases = {
    "remember my friend Amara": ["remember", "Amara"],
    "Remember Amara please": ["remember", "Amara"],
    "remember my friend Mary Jane": ["remember", "Mary Jane"],
    "retiens mon amie Chloé": ["remember", "Chloé"],
    "запомни Аню": ["remember", "Аню"],
    "forget Amara": ["forget", "Amara"],
    "this is my friend Leo": ["intro", "Leo"],
    "my friend's name is Jean-Luc": ["intro", "Jean-Luc"],
    "هذا صديقي أحمد": ["intro", "أحمد"],
    "das ist meine Freundin Lena": ["intro", "Lena"],
    "who do you remember": ["list", ""]
  };
  for (const [q, [kind, name]] of Object.entries(cases)) assert.deepEqual(c.classifyAsk(q), {kind, name}, q);
  for (const q of ["remember that I like jazz", "remember me", "can you remember the club name", "book a table", ""]) {
    assert.equal(c.classifyAsk(q), null, q);
  }
});

test("names: first names only, any script, 1–2 words, nothing else", () => {
  assert.equal(c.cleanName("  amara!! "), "amara");
  assert.equal(c.cleanName("Jean-Luc Picard Third"), "Jean-Luc Picard");
  assert.equal(c.cleanName("أحمد"), "أحمد");
  assert.equal(c.cleanName("<script>"), "script");
  assert.equal(c.cleanName("1234"), "");
  assert.equal(c.cleanName("x".repeat(80)).length, 40);
});

test("every language has the statement, the spoken sentence, the friend page, the patron card and chat replies", () => {
  for (const lang of c.LANGS) {
    assert.match(c.STATEMENT[lang], /\{name\}/, lang);
    assert.match(c.STATEMENT[lang], /18/, `${lang} statement says 18+`);
    assert.match(c.STATEMENT[lang], /12/, `${lang} statement says 12 months`);
    assert.match(c.VERBAL[lang], /\{name\}/, lang);
    assert.match(c.VERBAL[lang], /18/, lang);
    for (const k of Object.keys(c.PAGE.en)) assert.ok(c.PAGE[lang][k], `${lang} page ${k}`);
    for (const k of Object.keys(c.MANAGE.en)) assert.ok(c.MANAGE[lang][k], `${lang} card ${k}`);
    for (const k of Object.keys(c.CHAT.en)) assert.ok(c.CHAT[lang][k], `${lang} chat ${k}`);
  }
  assert.match(c.STATEMENT.en, /no photo, face, voice print or contact details/);
  assert.equal(c.statementFor("fr", {name: "Chloé", patron: "Don"}).includes("Chloé"), true);
  assert.equal(c.statementFor("en", {name: "Amara", patron: ""}).startsWith("A FloqR member"), true);
});

test("tokens: unguessable, single kind of link each; only the withdrawal hash is stored", () => {
  const t = c.newToken();
  assert.equal(c.isToken(t), true);
  assert.equal(c.isToken("short"), false);
  assert.notEqual(c.newToken(), t);
  assert.equal(c.hashToken(t).length, 64);
  assert.equal(c.friendUrl(t, "es"), `https://jadzadco.github.io/shoutout-demo/botdee-name-consent.html?c=${t}&lang=es`);
  assert.equal(c.withdrawUrl(t, "zz"), `https://jadzadco.github.io/shoutout-demo/botdee-name-consent.html?w=${t}&lang=en`);
  const pending = c.pendingRow({patronUid: "p1", patronFirstName: "Don Banyong", name: "Amara", nowMs: NOW, inviteToken: t});
  assert.equal(pending.status, "pending");
  assert.equal(pending.patronFirstName, "Don");
  assert.equal(pending.expireAtMs, NOW + 24 * 60 * 60 * 1000);
  const {consent, proof} = c.grantRows({row: pending, lang: "es", method: "page", nowMs: NOW, withdrawToken: t, adultConfirmed: true});
  assert.equal(consent.withdrawTokenHash, c.hashToken(t));
  assert.equal(JSON.stringify(consent).includes(t), false, "the withdrawal token itself is never stored");
  assert.equal(consent.expireAtMs, NOW + 365 * 24 * 60 * 60 * 1000);
  assert.equal(consent.statementVersion, c.STATEMENT_VERSION);
  assert.match(consent.statementText, /Amara/);
  assert.equal(proof.adultConfirmed, true);
  assert.equal(proof.audio, undefined, "page consent keeps no audio");
});

test("verbal consent: the clip is kept as proof only when Gemini hears a clear yes, the name and 18+", () => {
  const prompt = c.verbalCheckPrompt("de", "Lena");
  assert.match(prompt, /Deutsch/);
  assert.match(prompt, /Lena/);
  assert.match(prompt, /Do not identify or describe the speaker/);
  assert.equal(c.readVerbalCheck({transcript: "Ja…", agrees: true, saysName: true, saysAdult: true}).ok, true);
  assert.equal(c.readVerbalCheck({transcript: "Ja", agrees: true, saysName: true, saysAdult: false}).ok, false);
  assert.equal(c.readVerbalCheck(null).ok, false);
  const pending = c.pendingRow({patronUid: "p1", patronFirstName: "Don", name: "Lena", nowMs: NOW, inviteToken: c.newToken()});
  const {consent, proof} = c.grantRows({row: pending, lang: "de", method: "verbal", nowMs: NOW, withdrawToken: c.newToken(), adultConfirmed: true, transcript: "Ja, BOT DEE darf…", audio: "AAAA", mimeType: "audio/webm", checkModel: "gemini"});
  assert.equal(consent.method, "verbal");
  assert.equal(consent.statementText, c.verbalFor("de", "Lena"));
  assert.equal(proof.audio, "AAAA");
  assert.equal(proof.transcript, "Ja, BOT DEE darf…");
  assert.equal(c.checkAudio("A".repeat(10), "audio/webm").code, "audio_too_short");
  assert.equal(c.checkAudio("A".repeat(4000), "video/mp4").code, "bad_audio_type");
  assert.equal(c.checkAudio("A".repeat(c.MAX_AUDIO_BYTES * 2), "audio/webm").code, "audio_too_long");
  assert.equal(c.checkAudio("A".repeat(4000), "audio/webm;codecs=opus").ok, true);
});

test("BOT DEE's instruction lists only granted names and forbids identifying people", () => {
  assert.equal(c.rememberedInstruction([]), "");
  const line = c.rememberedInstruction(["Amara", "Leo"]);
  assert.match(line, /personally agreed/);
  assert.match(line, /Amara, Leo/);
  assert.match(line, /Never say that someone in a photo, the camera or a call/);
  assert.equal(c.chat("created", "en", {name: "Amara", url: c.manageUrl("x1")}).includes("](https://jadzadco.github.io/shoutout-demo/botdee-name-consent.html?manage=x1)"), true);
});

test("DSAR: the patron's export lists names (no voice clip); erase removes consents and proofs", async () => {
  const db = fakeDb({
    "botDeeNameConsents/n1": {patronUid: "ana", name: "Amara", status: "granted", method: "verbal", lang: "es", createdAtMs: 1, grantedAtMs: 2},
    "botDeeConsentProof/n1": {patronUid: "ana", name: "Amara", audio: "AAAA", transcript: "Sí"},
    "botDeeNameConsents/n2": {patronUid: "ana", name: "Leo", status: "pending", createdAtMs: 3, inviteToken: "secret-token-value-0123456789abcd"},
    "botDeeNameConsents/n3": {patronUid: "bob", name: "Zoe", status: "granted"}
  });
  const out = await exportBotDee(db, "ana");
  assert.deepEqual(out.rememberedNames.map(r => [r.name, r.status]), [["Amara", "granted"], ["Leo", "pending"]]);
  const blob = JSON.stringify(out);
  assert.equal(blob.includes("AAAA"), false, "no voice clip in the patron's export");
  assert.equal(blob.includes("secret-token-value"), false, "no invite token in the export");
  const erased = await eraseBotDee(db, "ana");
  assert.equal(erased.nameConsentsDeleted, 2);
  assert.deepEqual((await exportBotDee(db, "ana")).rememberedNames, []);
  assert.equal((await exportBotDee(db, "bob")).rememberedNames.length, 1, "another patron's names are untouched");
});

test("wiring: callables, deploy list, chat branch, Gemini instruction, voice, page, rules, governance", () => {
  const fns = ["getBotDeeNameConsent", "respondBotDeeNameConsent", "withdrawBotDeeNameConsent", "getBotDeeNameConsentManage", "recordBotDeeVerbalConsent", "forgetBotDeeName"];
  const index = read("functions/index.js");
  const ci = read(".github/workflows/functions-ci.yml");
  fns.forEach(fn => {
    assert.match(index, new RegExp(`${fn}: require\\("\\./botdee-name-consent-functions"\\)\\.${fn}`));
    assert.match(ci, new RegExp(`\\n\\s+${fn} \\\\\\n`));
  });
  const cf = read("functions/botdee-name-consent-functions.js");
  assert.match(cf, /if \(request\.data\?\.adult !== true\) throw new HttpsError\("invalid-argument", "needAdult"\)/, "18+ is required to agree");
  assert.match(cf, /inviteToken: admin\.firestore\.FieldValue\.delete\(\)/, "the invite token is single-use");
  assert.match(cf, /await assertPatron\(request\);[\s\S]*?ownConsent\(uid/, "patron calls check ownership");
  assert.match(cf, /if \(row\.patronUid !== uid\) return null;/);
  const bot = read("functions/bot-dee-functions.js");
  assert.match(bot, /} else if \(nameAsk\) \{\s*outcome = await nameConsentOutcome/);
  assert.match(bot, /rememberedInstruction\(rememberedNames\)/);
  assert.match(read("functions/botdee-voice-core.js"), /remember, forget or list a friend's name, call ask_botdee/);
  const html = read("botdee-name-consent.html");
  assert.match(html, /<meta name="referrer" content="no-referrer"\/>/, "tokens in the URL never leak as a referrer");
  assert.match(html, /<meta name="robots" content="noindex,nofollow"\/>/);
  assert.match(read("scripts/site-chrome-pages.js"), /"botdee-name-consent\.html"/);
  const rules = read("firestore.rules");
  assert.match(rules, /match \/botDeeNameConsents\/\{docId\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/botDeeConsentProof\/\{docId\} \{\s*allow read, write: if false;/);
  const cls = read("functions/data-classification-core.js");
  assert.match(cls, /\["botDeeNameConsents", "secret", 1,/);
  assert.match(cls, /\["botDeeConsentProof", "secret", 1,/);
  assert.equal(cls, read("floqr-data-classification.js"));
  const groups = require("./retention-settings-core").TTL_GROUPS.map(g => g.group);
  assert.ok(groups.includes("botDeeNameConsents") && groups.includes("botDeeConsentProof"));
  const rop = read("docs/RECORD-OF-PROCESSING.md");
  assert.match(rop, /### A11\. BOT DEE: friends' first names/);
  assert.match(rop, /botDeeNameConsents botDeeConsentProof; do/);
  assert.match(read("docs/wiki/Data-Retention-Setup.md"), /botDeeConsentProof/);
  assert.equal((read("floqr-i18n.js").match(/"pg\.privacy\.botDeeNames":/g) || []).length, 11);
  assert.match(read("privacy.html"), /data-i18n="pg\.privacy\.botDeeNames"/);
  assert.ok(fs.existsSync(path.join(ROOT, "docs/adr/0010-botdee-name-consent.md")));
  assert.match(read("docs/adr/README.md"), /0010-botdee-name-consent\.md/);
});
