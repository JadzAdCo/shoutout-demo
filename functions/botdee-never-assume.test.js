/* BOT DEE never assumes, he asks: guests, more guests than the table seats, and the ShoutOut template (ADR 0047, s3.6.051).
   The conversations run the real executeBotSession against an in-memory Firestore. */
"use strict";
const NOW = Date.parse("2026-12-28T20:00:00Z"); // Monday 3pm in New York
const RealDate = Date;
const shift = NOW - RealDate.now();
global.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + shift); }
  static now() { return RealDate.now() + shift; }
};
process.env.GCLOUD_PROJECT = "demo";
const test = require("node:test");
const assert = require("node:assert/strict");
const {store} = require("./test-support/memory-firestore");
const access = require("./feature-services-functions").__featureServiceHelpers;
access.assertFeatureAccess = async () => true;
const vip = require("./vip-functions").__vipHelpers;
const holds = [];
vip.runCreateVipHold = async req => { holds.push(`${req.data.night} ${req.data.sectionId} ${req.data.partySize}`); return {holdId: `h${holds.length}`, expiresAtMs: Date.now() + 18e5}; };
vip.runReleaseVipHold = async () => ({});
vip.runGetVipAvailability = async () => ({nightOpen: true, sections: []});
require("./passes-extra").doorPrice = async () => ({priceCents: 5000, currency: "usd"});
const tools = require("./bot-dee-tools");
const session = require("./bot-dee-functions").executeBotSession;
console.warn = console.info = () => {};

const auth = {uid: "u1", token: {email: "p@example.com", email_verified: true}};
function fresh() {
  store.clear();
  holds.length = 0;
  store.set("clubLocations/temp-democlub-1", {locationName: "Aurelia", name: "Aurelia"});
}
const say = (message, uiLanguage = "en") =>
  session.run({auth, data: {message, uiLanguage, history: []}, rawRequest: {headers: {}, ip: "1"}});
const thread = () => store.get("botDeeThreads/u1");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {readParty} = require("./botdee-party");

test("guests are read in 11 languages, and dates, times and tables are not guests", () => {
  for (const words of ["table for 4 January 7", "am 7. Januar um 22:00 für 4", "le 7 janvier à 22h00 pour quatre personnes", "el 7 de enero para 4",
    "voor vier gasten", "на 7 января на четверых", "il 7 gennaio per 4", "para quatro", "για 4 άτομα", "dla czterech osób", "يوم 7 يناير لأربعة", "4"]) {
    assert.equal(readParty(words), 4, words);
  }
  for (const words of ["for 7 January", "para el 7 de enero", "at 10pm", "V1", "for a table", "für einen Tisch", "hold it", "for 30 minutes", "once"]) {
    assert.equal(readParty(words), 0, words);
  }
});

test("no guests said: he asks, holds nothing, then uses the answer", async () => {
  for (const [lang, answer] of [["en", "4"], ["de", "für vier"], ["fr", "4 personnes"], ["ru", "на четверых"], ["ar", "٤"]]) {
    fresh();
    await say("headless vip at Aurelia", lang);
    await say("tonight", lang);
    assert.equal((await say("V1", lang)).replyKey, "botdee.rsv.partyAsk", lang);
    assert.equal(thread().headlessVipDraft.partySize, 0);
    await say("hold it", lang);
    assert.deepEqual(holds, []);
    await say(answer, lang);
    await say("hold it", lang);
    assert.deepEqual(holds, ["2026-12-28 aurelia-v1 4"], lang);
  }
});

test("more guests than the table seats: he says so and asks, never books fewer", async () => {
  fresh();
  await say("headless vip at Aurelia for 30");
  await say("tonight");
  const ask = await say("V1");
  assert.equal(ask.replyKey, "botdee.rsv.partyMax");
  assert.equal(ask.replyVars.party, "30");
  await say("hold it");
  assert.deepEqual(holds, []);
  await say(`${ask.replyVars.max} guests`);
  await say("hold it");
  assert.deepEqual(holds, [`2026-12-28 aurelia-v1 ${ask.replyVars.max}`]);
});

test("the AI's hold and ShoutOut tools ask instead of filling in", async () => {
  fresh();
  const ctx = {auth, data: {}};
  const hold = await tools.createVipHold({clubLocationId: "Aurelia", sectionId: "V1", night: "2026-12-30"}, ctx);
  assert.match(hold.error, /How many guests\?/);
  const shout = await tools.runProductTool("startShoutOutCheckout", {clubLocationId: "Aurelia", message: "Hi Ana"}, ctx);
  assert.deepEqual(shout.needs, ["template"]);
  assert.deepEqual(holds, []);
});

test("a ShoutOut without a template: he asks which one, and nothing is sent", async () => {
  fresh();
  const sent = [];
  const real = tools.startShoutOutCheckout;
  tools.startShoutOutCheckout = async args => { sent.push(args.templateId); return {ok: true, shoutoutId: "s1", venueName: "Aurelia"}; };
  try {
    assert.equal((await say("throw a shoutout at Aurelia saying Happy Birthday Ana")).replyKey, "botdee.so.templateAsk");
    assert.equal((await say("throw it")).replyKey, "botdee.so.templateAsk");
    assert.deepEqual(sent, []);
    assert.match((await say("Neon ShoutOut")).reply, /ready/);
    await say("throw it");
    assert.deepEqual(sent, ["neon"]);
  } finally { tools.startShoutOutCheckout = real; }
});

test("a ShoutOut draft lives 30 minutes, then ordinary chat is not read as ShoutOut text", async () => {
  fresh();
  await say("throw a shoutout at Aurelia saying Happy Birthday Ana");
  const row = thread();
  assert.ok(row.headlessShoutOutDraftAtMs > 0);
  store.set("botDeeThreads/u1", {...row, headlessShoutOutDraftAtMs: Date.now() - 31 * 60 * 1000});
  assert.notEqual((await say("Neon ShoutOut")).model, "headless-draft");
});

test("botdee.html: both shared files load on one page", () => {
  const ctx = vm.createContext({console});
  for (const file of ["botdee-room-smartview.js", "botdee-lookup-phrases-pack.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), ctx, {filename: file});
  }
  assert.equal(vm.runInContext("typeof FLOQRBotDeeRoomSmartView.buildRoomSession + typeof BOTDEELookupPhrases.foldText", ctx), "functionfunction");
});

test("the new questions exist in 11 languages", () => {
  const packs = fs.readFileSync(path.join(__dirname, "..", "floqr-i18n.js"), "utf8");
  for (const key of ["botdee.rsv.partyAsk", "botdee.rsv.partyMax", "botdee.so.templateAsk"]) assert.equal(packs.split(`"${key}":`).length - 1, 11, key);
});
