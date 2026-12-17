/* BOT DEE dialect lexicon skills (ADR 0012 update, s3.5.036): West African Pidgin. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const lex = require("./botdee-lexicon-core");
const skills = require("./botdee-skills-core");
const ctx = require("./botdee-context-core");
const whoami = require("./botdee-whoami-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const byTerm = (rows, term) => rows.find(e => e.term === term);

test("the built-in West African Pidgin lexicon holds every term the owner listed", () => {
  const row = lex.houseLexiconRow(null);
  assert.equal(row.id, "house_skill_west_african_pidgin");
  assert.equal(row.skillType, "dialect_lexicon");
  assert.equal(row.lexicon.languageCode, "pcm");
  const e = row.lexicon.entries;
  assert.equal(e.length, 17);
  assert.deepEqual(byTerm(e, "Ohh-ga").aliases, ["Oh-gah", "Oga"]);
  assert.equal(byTerm(e, "Ohh-ga").meaning, "Sir");
  assert.equal(byTerm(e, "Chief").meaning, "Mister / Sir");
  assert.equal(byTerm(e, "Madam").meaning, "Ma'am");
  assert.deepEqual(byTerm(e, "this pickin").aliases, ["this pikin", "dis pikin", "dis pickin"]);
  assert.equal(byTerm(e, "Weti be your agenda").meaning, "What is the plan");
  assert.equal(byTerm(e, "Where you di go").region, "cameroon");
  assert.equal(byTerm(e, "Waietin you di chop").region, "cameroon");
  assert.equal(byTerm(e, "Waietin you don chop").meaning, "What did you eat");
  assert.equal(byTerm(e, "Waietin you don chop").region, "general");
  assert.equal(byTerm(e, "Damm-eh").region, "cameroon");
  assert.deepEqual(byTerm(e, "Damm-eh").aliases, ["Damme-eh", "dameh", "dammeh"]);
  assert.equal(byTerm(e, "I want Damme-eh").meaning, "I want to eat / I am hungry");
  assert.equal(byTerm(e, "I want Damme-eh").region, "cameroon");
  for (const g of ["Oh-gah na how", "Chief, na how", "Madam na how", "How far?", "I dey' ohh"]) assert.equal(byTerm(e, g).entryType, "greeting", g);
  assert.equal(byTerm(e, "I dey' ohh").meaning, "I am OK / I am doing well");
  // Every entry is valid by its own rules.
  e.forEach(x => assert.equal(lex.normalizeEntry(x).error, "", x.term));
});

test("the house lexicon is live from the start, as the owner asked, and is not a website skill", () => {
  const rows = skills.mergeHouse({});
  const row = rows.find(r => r.id === lex.HOUSE_LEXICON_ID);
  assert.ok(row);
  assert.equal(skills.statusOf(row, true), "live", "built in and approved, nothing waiting");
  assert.ok(lex.approvedLexicon(row), "approved snapshot is built in");
  assert.ok(skills.isHouseId(row.id));
  assert.equal(skills.houseById(row.id), null);
  // Existing text and website skills still match by keyword and are not touched.
  assert.equal(skills.matchSkill("tell me about jadz holdings", rows).id, "house-jadz");
  assert.equal(skills.matchSkill("oga na how", rows), null, "a lexicon never answers a question verbatim");
  assert.equal(skills.published(row, "en"), null);
});

test("entries are validated: type, region, direction and aliases fall back safely", () => {
  assert.match(lex.normalizeEntry({term: "x", meaning: "y"}).error, /term/);
  assert.match(lex.normalizeEntry({term: "abeg", meaning: ""}).error, /meaning/);
  const {entry} = lex.normalizeEntry({term: "no vex", meaning: "do not be angry", entryType: "bogus", region: "mars", direction: "sideways", aliases: "no vex, No-Vex, nov vex , "});
  assert.equal(entry.entryType, "phrase", "a two-word term defaults to a phrase");
  assert.equal(entry.region, "general");
  assert.equal(entry.direction, "both");
  assert.deepEqual(entry.aliases, ["nov vex"], "an alias that folds to the term is dropped");
  assert.equal(lex.normalizeEntry({term: "wahala", meaning: "trouble"}, "nigeria").entry.region, "nigeria", "the table's default region fills a blank");
});

test("a lexicon skill from the form: duplicates and empty tables are refused, terms are kept", () => {
  const ok = lex.normalizeLexiconInput({title: "Kamtok extras", languageCode: "PCM", region: "cameroon", entries: [{term: "wuna", meaning: "you (plural)"}]});
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.skill.skillType, "dialect_lexicon");
  assert.equal(ok.skill.lexicon.languageCode, "pcm");
  assert.equal(ok.skill.lexicon.entries[0].region, "cameroon");
  const dup = lex.normalizeLexiconInput({title: "T1", entries: [{term: "Oga", meaning: "Sir"}, {term: "oga!", meaning: "Sir"}]});
  assert.ok(dup.errors.some(m => /twice/.test(m)));
  assert.ok(lex.normalizeLexiconInput({title: "T1", entries: []}).errors.some(m => /at least one term/i.test(m)));
  // The existing normalizer hands lexicon input over; text skills are untouched.
  assert.equal(skills.normalizeSkillInput({skillType: "dialect_lexicon", title: "T1", entries: [{term: "abeg", meaning: "please"}]}).skill.skillType, "dialect_lexicon");
  const text = skills.normalizeSkillInput({title: "Lounge", keywords: "lounge menu", sourceKind: "text", sourceText: "The lounge serves small plates until midnight."});
  assert.deepEqual(text.errors, []);
  assert.equal(text.skill.skillType, undefined);
});

test("approval freezes the table; edits stay invisible until approved again", () => {
  const draft = {id: "sk_1", ...lex.normalizeLexiconInput({title: "Slang", entries: [{term: "abeg", meaning: "please"}]}).skill};
  assert.equal(skills.statusOf(draft, false), "awaiting-approval");
  assert.equal(lex.compileLexicon([draft]), "", "nothing reaches BOT DEE before approval");
  const snap = skills.approvalSnapshot(draft, 1500);
  const live = {...draft, approved: {...snap, atIso: "t", byEmail: "a@b.c"}};
  assert.equal(skills.statusOf(live, false), "live");
  assert.match(lex.compileLexicon([live]), /abeg/);
  const edited = {...live, lexicon: {...live.lexicon, entries: [...live.lexicon.entries, {term: "wahala", meaning: "trouble", entryType: "word", region: "general", aliases: [], direction: "both", contextNote: ""}]}};
  assert.equal(skills.statusOf(edited, false), "live-update-waiting");
  assert.doesNotMatch(lex.compileLexicon([edited]), /wahala/);
  assert.equal(lex.compileLexicon([{...live, paused: true}]), "", "paused says nothing");
  assert.throws(() => skills.approvalSnapshot({...draft, lexicon: {languageCode: "pcm", entries: []}}, 1500), /nothing-to-approve/);
});

test("the compiler puts phrases first, marks regions, lists aliases and carries the greeting rules", () => {
  const text = lex.compileLexicon([lex.houseLexiconRow(null)]);
  assert.match(text, /^DIALECT LEXICON/);
  assert.match(text, /\[NG\] are Nigerian \(Naija\) and \[CM\] are Cameroonian \(Kamtok\)/);
  assert.match(text, /Match the longest phrase first/);
  assert.match(text, /answer in kind in Pidgin/);
  assert.match(text, /"Where you di go" = Where are you going \[CM\] phrase/);
  assert.match(text, /\(also heard as: "Oh-gah", "Oga"\)/);
  assert.ok(text.indexOf('"I want Damme-eh"') < text.indexOf('"Damm-eh"'), "a phrase comes before the word inside it");
  assert.ok(text.indexOf('"Waietin you don chop"') < text.indexOf('"chop"'));
  assert.ok(text.length <= lex.COMPILED_CAP);
  // Direction wording
  const row = {...lex.houseLexiconRow(null), approved: {lexicon: {languageCode: "pcm", region: "general", entries: [
    {term: "sharp sharp", meaning: "quickly", entryType: "phrase", region: "nigeria", aliases: [], direction: "to_pidgin", contextNote: "Lagos"},
    {term: "wetin", meaning: "what", entryType: "word", region: "general", aliases: [], direction: "from_pidgin", contextNote: ""}]}}};
  const dir = lex.compileLexicon([row]);
  assert.match(dir, /to Pidgin: quickly → "sharp sharp" \[NG\] phrase — Lagos/);
  assert.match(dir, /from Pidgin: "wetin" = what/);
});

test("a big lexicon is cut at the cap and says so", () => {
  const entries = Array.from({length: 250}, (_, i) => ({term: `termo${i} abc`, meaning: `meaning number ${i} with some padding words`, entryType: "phrase", region: "general", aliases: [], direction: "both", contextNote: ""}));
  const row = {skillType: "dialect_lexicon", title: "Big", approved: {lexicon: {languageCode: "pcm", region: "general", entries}}};
  const text = lex.compileLexicon([row], {maxChars: 3000});
  assert.ok(text.length <= 3100);
  assert.match(text, /more terms were left out/);
});

test("the context compiler merges founder bio, the matching skill, then the lexicon", () => {
  const rows = skills.mergeHouse({});
  const out = ctx.compileContext({whoamiRow: null, skillRows: rows, question: "what is jadz holdings", lang: "en", rng: () => 0});
  const founder = out.text.indexOf("WHO IS BOT DEE / FOUNDER");
  const skill = out.text.indexOf("APPROVED SKILL ABOUT THIS QUESTION (Jadz Holdings");
  const dialect = out.text.indexOf("DIALECT LEXICON");
  assert.ok(founder >= 0 && skill > founder && dialect > skill, "bio, then skill, then lexicon");
  assert.match(out.text, /Jadz Holdings LLC is a holding company/);
  // No question about a skill: no skill block, and the lexicon still rides along.
  const plain = ctx.compileContext({skillRows: rows, question: "how far", lang: "en"});
  assert.equal(plain.parts.skill, "");
  assert.match(plain.parts.lexicon, /How far\?/);
  assert.equal(ctx.lexiconInstruction([]), "");
  assert.ok(whoami.whoamiInstruction(null).length > 100);
});

test("the seed creates the house lexicon once and never overwrites a stored row", async () => {
  const Module = require("module");
  const FV = {delete: () => ({__op: "delete"}), serverTimestamp: () => "ts", increment: n => ({__op: "inc", n})};
  const fakes = {
    "firebase-functions/v2/https": {onCall: (o, h) => h, onRequest: (o, h) => h, HttpsError: class extends Error {}},
    "firebase-functions/v2/scheduler": {onSchedule: (o, h) => h},
    "firebase-functions/params": {defineSecret: () => ({value: () => ""})},
    "firebase-admin": {firestore: Object.assign(() => ({collection: () => ({doc: () => ({})})}), {FieldValue: FV, Timestamp: {now: () => ({}), fromMillis: ms => ({ms})}}), auth: () => ({}), apps: [{}], initializeApp: () => ({})},
    "firebase-admin/firestore": {getFirestore: () => null, FieldValue: FV, Timestamp: {fromMillis: ms => ({ms})}}
  };
  const original = Module._load;
  Module._load = function (request, ...rest) {
    if (fakes[request]) return fakes[request];
    return original.call(this, request, ...rest);
  };
  let fns;
  try {
    delete require.cache[require.resolve("./botdee-skills-functions")];
    fns = require("./botdee-skills-functions");
  } finally {
    Module._load = original;
  }
  const docs = new Map();
  const db = {collection: name => ({doc: id => ({create: async data => {
    const key = `${name}/${id}`;
    if (docs.has(key)) throw Object.assign(new Error("6 ALREADY_EXISTS: Document already exists"), {code: 6});
    docs.set(key, data);
  }})})};
  assert.equal(await fns.seedHouseLexicons(db, "2026-12-17T00:00:00.000Z"), true);
  const stored = docs.get("botDeeSkills/house_skill_west_african_pidgin");
  assert.equal(stored.skillType, "dialect_lexicon");
  assert.equal(stored.lexicon.entries.length, 17);
  assert.equal(stored.approved.lexicon.entries.length, 17);
  assert.match(stored.approved.byEmail, /^seed/);
  assert.equal(stored.approved.hash, lex.hashLexicon(stored.lexicon));
  docs.get("botDeeSkills/house_skill_west_african_pidgin").marker = "owner-edit";
  assert.equal(await fns.seedHouseLexicons(db), false, "second call does nothing");
  assert.equal(docs.get("botDeeSkills/house_skill_west_african_pidgin").marker, "owner-edit");
  // Admin view of a lexicon row.
  const view = fns.__test.adminView(lex.houseLexiconRow(stored), 1500, null);
  assert.equal(view.skillType, "dialect_lexicon");
  assert.equal(view.lexicon.entries.length, 17);
  assert.equal(view.status, "live");
  assert.equal(view.house, true);
});

test("wiring: chat and Translate get the lexicon, the existing Skills page gets the table editor", () => {
  const bot = read("functions/bot-dee-functions.js");
  assert.match(bot, /lexiconInstruction\(await require\("\.\/botdee-skills-functions"\)\.loadLiveLexicons\(db\)\)/);
  assert.match(bot, /whoamiLine,\s*lexiconLine,/);
  const tr = read("functions/translate-functions.js");
  assert.match(tr, /lexiconRows: inputs\.lexiconRows/);
  assert.match(tr, /await lexiconFor\(\[left\?\.language, right\?\.language\]\)/);
  assert.match(read("functions/botdee-translate-grounding.js"), /lexicon\.compileLexicon\(lexiconRows\)/);
  const fns = read("functions/botdee-skills-functions.js");
  assert.match(fns, /refuseLexicon\(row, "reading and translating"\)/);
  assert.match(fns, /await seedHouseLexicons\(db\);/);
  const html = read("master-admin.html");
  ["botDeeSkillLexiconBox", "botDeeLexBody", "botDeeLexAdd", "botDeeLexCode", "botDeeLexRegion"].forEach(id => assert.match(html, new RegExp(`id="${id}"`)));
  assert.equal((html.match(/id="botDeeSkillPick"/g) || []).length, 1, "the existing Skills page is extended, not duplicated");
  assert.equal((html.match(/id="botDeeSkillSave"/g) || []).length, 1, "one Save for every kind of skill");
  const ui = read("master-feature-services.js");
  assert.match(ui, /skillType: "dialect_lexicon"/);
  assert.match(ui, /data-lex-remove/);
});

test("review fixes: the hash ignores key order, interpreters never get the answer-greetings rule, text skills stay text", () => {
  // Firestore returns map keys sorted: a seed approved in code order must still read back as "live", not "waiting".
  const seeded = lex.houseSeedDoc("2026-12-17T00:00:00.000Z");
  const sortKeys = o => Array.isArray(o) ? o.map(sortKeys) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map(k => [k, sortKeys(o[k])])) : o;
  const readBack = sortKeys(JSON.parse(JSON.stringify(seeded)));
  assert.notDeepEqual(Object.keys(seeded.lexicon.entries[0]), Object.keys(readBack.lexicon.entries[0]), "the read-back really has other key order");
  assert.equal(lex.hashLexicon(readBack.lexicon), readBack.approved.hash);
  assert.equal(skills.statusOf(lex.houseLexiconRow(readBack), true), "live");
  assert.equal(skills.statusOf(lex.houseLexiconRow(null), true), "live");
  // The interpreter version translates greetings and never answers them (Translate's rules forbid replying).
  const row = lex.houseLexiconRow(null);
  const chat = lex.compileLexicon([row]);
  const interp = lex.compileLexicon([row], {interpreter: true});
  assert.match(chat, /answer in kind in Pidgin/);
  assert.doesNotMatch(interp, /answer in kind/);
  assert.match(interp, /never answered/);
  assert.match(interp, /"Oh-gah na how"/, "the terms are still there");
  assert.match(read("functions/translate-functions.js"), /compileLexicon\(inputs\.lexiconRows, \{interpreter: true\}\)/);
  // An existing text skill cannot be turned into a lexicon through the server call.
  const textRow = {id: "sk_abc", kind: "partner", title: "Lounge", sourceKind: "text", keywords: ["lounge"], sourceText: "x".repeat(60)};
  const out = skills.normalizeSkillInput({skillType: "dialect_lexicon", title: "Lounge", entries: [{term: "abeg", meaning: "please"}]}, {existing: textRow});
  assert.ok(out.errors.length && /cannot be changed/.test(out.errors[0]));
});
