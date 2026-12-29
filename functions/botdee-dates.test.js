/* One date reader for table requests, the VIP reserV card and the VIP Door Pass, in 11 languages (ADR 0047, s3.6.042).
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
const dates = require("./botdee-dates");
const access = require("./feature-services-functions").__featureServiceHelpers;
access.assertFeatureAccess = async () => true;
const vip = require("./vip-functions").__vipHelpers;
const holds = [];
vip.runCreateVipHold = async req => { holds.push(`${req.data.night} ${req.data.sectionId}`); return {holdId: `h${holds.length}`, expiresAtMs: Date.now() + 18e5}; };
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

const ASKS = {
  en: ["Reserve a table at Aurelia on January 7", "Yes"], fr: ["Réserver une table chez Aurelia le 7 janvier", "Oui"],
  de: ["Reserviere einen Tisch im Aurelia am 7. Januar", "Ja"], es: ["Reserva una mesa en Aurelia el 7 de enero", "Sí"],
  nl: ["Reserveer een tafel bij Aurelia op 7 januari", "Ja"], ru: ["Забронируй столик в Aurelia на 7 января", "Да"],
  it: ["Prenota un tavolo da Aurelia il 7 gennaio", "Sì"], pt: ["Reserve uma mesa no Aurelia em 7 de janeiro", "Sim"],
  el: ["Κράτηση τραπεζιού στο Aurelia στις 7 Ιανουαρίου", "Ναι"], pl: ["Zarezerwuj stolik w Aurelia na 7 stycznia", "Tak"],
  ar: ["احجز طاولة في Aurelia يوم ٧ يناير", "نعم"]
};
const read = (words, lang) => { const r = dates.readDate(words, {nowMs: NOW, lang}); return r && [r.iso, r.ask, r.invalid]; };

for (const [lang, [ask, yes]] of Object.entries(ASKS)) {
  test(`table request in ${lang}: asks, then yes sets the night`, async () => {
    fresh();
    const first = await say(ask, lang);
    assert.equal(first.reply, "Do you mean January 7, 2027?");
    assert.deepEqual(first.offer, {kind: "bookingDate", date: "2027-01-07"});
    assert.equal(thread().reservationRoomDraft.night, "");
    const next = await say(yes, lang);
    assert.equal(next.replyVars.date, "2027-01-07");
    assert.equal(thread().headlessVipDraft.night, "2027-01-07");
  });
}

test("the confirmed night, club and party survive the interactive / headless answer, and that night is held", async () => {
  for (const mode of ["interactive", "headless"]) {
    fresh();
    await say("reserve a table at Aurelia on January 7 at 10pm for 4");
    await say("Yes");
    await say(mode);
    const draft = thread().headlessVipDraft;
    assert.deepEqual([draft.clubQuery, draft.night, draft.partySize], ["temp-democlub-1", "2027-01-07", 4], mode);
    await say("V1");
    await say("hold it");
    assert.deepEqual(holds, ["2027-01-07 aurelia-v1"], mode);
  }
});

test("without a date BOT DEE asks which night and holds nothing", async () => {
  fresh();
  await say("VIP reserV at Aurelia");
  await say("interactive");
  assert.equal((await say("V1")).replyKey, "botdee.rsv.dateWhich");
  assert.equal((await say("hold it")).replyKey, "botdee.rsv.dateWhich");
  assert.deepEqual(holds, []);
  assert.equal((await say("January 7")).reply, "Do you mean January 7, 2027?");
  assert.equal((await say("yes")).replyKey, "botdee.rsv.partyAsk");
  assert.equal((await say("hold it")).replyKey, "botdee.rsv.partyAsk");
  assert.deepEqual(holds, []);
  await say("4");
  await say("hold it");
  assert.deepEqual(holds, ["2027-01-07 aurelia-v1"]);
});

test("a night already held stays until the patron says yes to another", async () => {
  fresh();
  for (const words of ["VIP reserV at Aurelia", "interactive", "tonight", "V1", "for 4", "hold it"]) await say(words);
  assert.deepEqual(holds, ["2026-12-28 aurelia-v1"]);
  await say("January 9");
  assert.equal(thread().headlessVipDraft.holdId, "h1");
  assert.equal((await say("no")).replyKey, "botdee.rsv.dateNo");
  assert.equal(thread().headlessVipDraft.holdId, "h1");
  assert.equal(thread().headlessVipDraft.night, "2026-12-28");
});

test("the VIP Door Pass asks too, in the patron's language", async () => {
  fresh();
  assert.equal((await say("2 VIP door passes at Aurelia January 7")).replyKey, "botdee.rsv.dateAsk");
  assert.match((await say("Yes")).reply, /2 VIP Door Passes, Aurelia, Thursday, Jan 7, 2027, \$100\. Shall I/);
  fresh();
  assert.equal((await say("Je voudrais 2 VIP Door Pass chez Aurelia le 7 janvier", "fr")).replyKey, "botdee.rsv.dateAsk");
  assert.equal((await say("non merci", "fr")).replyKey, "botdee.rsv.dateNo");
  assert.match((await say("demain", "fr")).reply, /Tuesday, Dec 29/);
});

test("a later yes to something else never sets a night", async () => {
  fresh();
  await say("reserve a table at Aurelia on January 7");
  await say("hello");
  await say("yes");
  assert.equal(thread().reservationRoomDraft.night, "");
});

test("the AI's own tools never fill in tonight", async () => {
  fresh();
  const none = await tools.createVipHold({clubLocationId: "Aurelia", sectionId: "V1", partySize: 2}, {auth, data: {}});
  assert.equal(none.ok, false);
  assert.match(none.error, /Which night would you like\?/);
  const passed = await tools.createVipHold({clubLocationId: "Aurelia", sectionId: "V1", night: "January 7"}, {auth, data: {}});
  assert.match(passed.error, /Do you mean January 7, 2027\?/);
  assert.equal((await tools.getVipAvailability({clubLocationId: "Aurelia"}, {auth, data: {}})).night, "");
  assert.deepEqual(holds, []);
});

test("dates, words and day order", () => {
  assert.deepEqual(read("December 31"), ["2026-12-31", false, false]);
  assert.deepEqual(read("table for 4 January 7"), ["2027-01-07", true, false]);
  assert.deepEqual(read("February 30"), ["", false, true]);
  assert.deepEqual(read("7.1.2027", "de"), ["2027-01-07", false, false]);
  assert.deepEqual(read("1/7/2027", "en"), ["2027-01-07", true, false], "US or UK order: ask");
  for (const [lang, words] of [["en", "tomorrow"], ["fr", "demain"], ["de", "morgen"], ["es", "mañana"], ["nl", "morgen"], ["ru", "завтра"], ["it", "domani"], ["pt", "amanhã"], ["el", "αύριο"], ["pl", "jutro"], ["ar", "غدًا"]]) {
    assert.deepEqual(read(words, lang), ["2026-12-29", false, false], lang);
  }
  for (const [lang, words] of [["en", "tonight"], ["fr", "ce soir"], ["de", "heute Abend"], ["es", "esta noche"], ["nl", "vanavond"], ["ru", "сегодня"], ["it", "stasera"], ["pt", "hoje"], ["el", "απόψε"], ["pl", "dziś"], ["ar", "الليلة"]]) {
    assert.deepEqual(read(words, lang), ["2026-12-28", false, false], lang);
  }
  for (const [lang, words] of [["en", "Friday"], ["fr", "vendredi"], ["de", "Freitag"], ["es", "viernes"], ["nl", "vrijdag"], ["ru", "пятницу"], ["it", "venerdì"], ["pt", "sexta-feira"], ["el", "Παρασκευή"], ["pl", "piątek"], ["ar", "الجمعة"]]) {
    assert.deepEqual(read(words, lang), ["2027-01-01", true, false], lang);
  }
  for (const words of ["guten Morgen", "por la mañana", "V1", "at 10:30 pm for 4", "2 guests", "segunda mesa"]) assert.equal(read(words), null, words);
});
