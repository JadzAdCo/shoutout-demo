"use strict";
/* BOT DEE tells the founder story once per chat or day (s3.5.077, ADR 0033). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const told = require("./botdee-founder-told-core");
const whoami = require("./botdee-whoami-core");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const NOW = Date.parse("2026-12-24T15:00:00Z");
const HOUR = 60 * 60 * 1000;

test("nothing told yet: both stages are open", () => {
  assert.deepEqual(told.toldState(null, NOW), {highlights: false, more: false});
  assert.deepEqual(told.toldState({}, NOW), {highlights: false, more: false});
  assert.deepEqual(told.toldState("junk", NOW), {highlights: false, more: false});
});

test("a telling counts for 24 hours, then the story may be told again", () => {
  const row = {highlightsAtMs: NOW - 23 * HOUR};
  assert.equal(told.toldState(row, NOW).highlights, true);
  assert.equal(told.toldState(row, NOW + 2 * HOUR).highlights, false);
  assert.equal(told.toldState({highlightsAtMs: NOW + 10 * 60 * HOUR}, NOW).highlights, false, "a time far in the future is not trusted");
});

test("update: the key/value row holds uid-free timestamps and a 24 h expiry", () => {
  const first = told.toldUpdate(null, "highlights", NOW);
  assert.deepEqual(first, {highlightsAtMs: NOW, expireAtMs: NOW + 24 * HOUR});
  const second = told.toldUpdate(first, "more", NOW + HOUR);
  assert.equal(second.highlightsAtMs, NOW);
  assert.equal(second.moreAtMs, NOW + HOUR);
  assert.equal(second.expireAtMs, NOW + 25 * HOUR);
  assert.equal(told.toldUpdate(first, "bio", NOW), null, "unknown stages are refused");
  // an old stage is dropped when the row is rewritten
  const later = told.toldUpdate({highlightsAtMs: NOW - 30 * HOUR}, "more", NOW);
  assert.equal(later.highlightsAtMs, undefined);
});

test("asked again: a short line, never the highlights or the bio", () => {
  const reply = told.alreadyToldReply();
  assert.match(reply, /already told you/);
  assert.ok(reply.length < 400);
  assert.ok(!reply.includes("•"));
  assert.ok(!reply.includes(whoami.MORE_OFFER));
  assert.ok(!told.whoReplyAfterTold().includes(whoami.WHO_OFFER), "no offer to tell the story again");
});

test("the model instruction only changes once the story was told", () => {
  assert.equal(told.toldInstruction({highlights: false, more: false}), "");
  assert.match(told.toldInstruction({highlights: true, more: false}), /Do not share the highlights or the founder bio again/);
  assert.match(told.toldInstruction({highlights: false, more: true}), /ALREADY TOLD/);
});

test("the chat route asks the record before it tells, and marks it after", () => {
  const src = read("functions/bot-dee-functions.js");
  assert.match(src, /const told = founder \? await loadFounderTold\(uid\) : null;/);
  assert.match(src, /founder\.kind === "more" \? told\.more : founder\.kind === "highlights" && told\.highlights/);
  assert.match(src, /if \(founderStage\) await markFounderTold\(uid, founderStage\);/);
  assert.match(src, /founderTold\.toldInstruction\(await loadFounderTold\(session\?\.userId\)\)/);
  // a failed write or read never blocks the answer
  assert.match(src, /BOT DEE founder-told save failed/);
  assert.match(src, /BOT DEE founder-told load failed/);
});

test("governance wiring: rules, classification, TTL, privacy text, export and erase", () => {
  assert.match(read("firestore.rules"), /match \/botDeeFounderTold\/\{uid\} \{\s*allow read, write: if false;/);
  assert.match(read("functions/data-classification-core.js"), /\["botDeeFounderTold", "secret", 1,/);
  assert.match(read("floqr-data-classification.js"), /\["botDeeFounderTold", "secret", 1,/);
  assert.ok(require("./retention-settings-core").TTL_GROUPS.some(g => g.group === "botDeeFounderTold"));
  const rop = read("docs/RECORD-OF-PROCESSING.md");
  assert.match(rop, / botDeeFounderTold(?: \w+)*; do/);
  assert.match(rop, /### A22\. BOT DEE founder story told once/);
  assert.match(read("docs/wiki/Data-Retention-Setup.md"), /botDeeFounderTold/);
  assert.ok(fs.existsSync(path.join(root, "docs/adr/0033-botdee-founder-told-once.md")));
  assert.match(read("privacy.html"), /data-i18n="pg\.privacy\.botDeeFounderTold"/);
  assert.equal((read("floqr-i18n.js").match(/"pg\.privacy\.botDeeFounderTold"/g) || []).length, 11);
  const priv = read("functions/botdee-privacy.js");
  assert.match(priv, /founderStoryTold/);
  assert.match(priv, /founderToldDeleted/);
});

test("export and erase work on a fake database", async () => {
  const priv = require("./botdee-privacy");
  const docs = {"botDeeFounderTold/u1": {highlightsAtMs: NOW, expireAt: {toMillis: () => NOW + 24 * HOUR}}};
  const db = {
    collection: name => ({
      doc: id => ({
        get: async () => ({exists: !!docs[`${name}/${id}`], data: () => docs[`${name}/${id}`]}),
        delete: async () => { delete docs[`${name}/${id}`]; }
      }),
      where: () => ({get: async () => ({docs: []})})
    })
  };
  const out = await priv.exportBotDee(db, "u1");
  assert.equal(out.founderStoryTold.highlightsAtMs, NOW);
  assert.equal(out.founderStoryTold.expireAt, NOW + 24 * HOUR);
  const gone = await priv.eraseBotDee(db, "u1");
  assert.equal(gone.founderToldDeleted, 1);
  assert.equal(docs["botDeeFounderTold/u1"], undefined);
  assert.equal((await priv.exportBotDee(db, "u1")).founderStoryTold, null);
});

test("asking politely or asking again overrules the gate (s3.5.079)", () => {
  const route = q => whoami.founderRoute(q, []);
  const asked = q => told.retellOverride({prompt: q, history: [], route: route(q)});
  assert.deepEqual(asked("Please tell me about your founder"), {kind: "highlights"});
  assert.deepEqual(asked("tell me about your founder again"), {kind: "highlights"});
  assert.deepEqual(asked("tell me more again about your founder"), {kind: "more"});
  assert.deepEqual(asked("Who is the founder of FLOQR, once more please"), {kind: "highlights"});
  assert.equal(asked("tell me about your founder"), null, "no please or again: the gate holds");
  assert.equal(asked("what's the weather again"), null, "again alone, about something else, does nothing");
  assert.equal(asked("who are you please"), null, "the who-are-you answer is not gated");
});

test("a bare 'again' or 'please' right after the already-told line retells; in other chats it does nothing", () => {
  const history = [{role: "model", text: told.alreadyToldReply()}];
  const bare = (q, h) => told.retellOverride({prompt: q, history: h, route: whoami.founderRoute(q, h)});
  assert.deepEqual(bare("again", history), {kind: "highlights"});
  assert.deepEqual(bare("please", history), {kind: "highlights"});
  assert.deepEqual(bare("tell me more again", history), {kind: "more"});
  assert.deepEqual(bare("one more time please", history), {kind: "highlights"});
  assert.equal(bare("again", []), null);
  assert.equal(bare("again", [{role: "model", text: "Here are some bars."}]), null);
  assert.match(told.alreadyToldReply(), /tell me about my founder again/, "the short line tells the patron how");
});

test("the chat route lets the override skip the gate, and the model path drops the told instruction", () => {
  const src = read("functions/bot-dee-functions.js");
  assert.match(src, /const retell = outcome \? null : founderTold\.retellOverride\(/);
  assert.match(src, /const toldAlready = !retell && founder/);
  assert.match(src, /hints\.whoamiMore \|\| founderTold\.retellOverride\(/);
  assert.match(src, /const toldLine = retelling \? "" :/);
});
