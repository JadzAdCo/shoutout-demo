/* Mingl messaging, phase 1 (s3.7.012, ADR 0066): the rules, and the callables against an in-memory Firestore. Gemini is a stand-in. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {store, admin} = require("./test-support/memory-firestore");
const mm = require("./mingl-messaging-core");
const fns = require("./mingl-messaging-functions");
const privacy = require("./mingl-privacy");
const {__translateHelpers: ai} = require("./translate-functions");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const DAY = 86400000;
const stamp = ms => admin.firestore.Timestamp.fromMillis(ms);
const run = (name, uid, data = {}) => fns[name].run({data, auth: uid ? {uid, token: {email: `${uid}@example.com`, email_verified: true}} : undefined, rawRequest: {headers: {}}});
const refused = (promise, message) => assert.rejects(promise, error => { assert.equal(error.message, message); return true; });
const ROOM = "mingl_ana_don";
const calls = [];
let answer = () => ({});
ai.askJson = async (parts, options) => { calls.push({text: parts[0].text, options}); return answer(parts[0].text); };
ai.aiRoutingSettings = async () => ({euAiReady: false});

const person = (name, more = {}) => ({displayName: name, residenceCountry: "US", ageBand: "18+", ageYears: 25, ageBandSetAtMs: Date.now(), ...more});
function setUp() {
  store.clear();
  calls.length = 0;
  store.set("featureServices/minglMessaging", {featureKey: "minglMessaging", IsFeatureEnabled: 1, IsTestFeature: 1});
  for (const [uid, name] of [["ana", "Ana"], ["don", "Don"], ["eve", "Eve"]]) {
    store.set(`users/${uid}`, person(name));
    store.set(`betaTesters/${uid}`, {IsBetaTester: 1, status: "active", features: {minglMessaging: 1}});
  }
}
function match() {
  store.set("minglConnections/ana_don", {connectionId: "ana_don", participants: ["ana", "don"], requestedBy: "don", requestedTo: "ana", status: "mutual"});
  store.set(`chatRooms/${ROOM}`, {id: ROOM, type: "mingl", connectionId: "ana_don", participants: ["ana", "don"], status: "open", unreadCounts: {}});
}
const say = (id, uid, body, atMs = Date.now(), more = {}) => store.set(`chatMessages/${id}`, {
  roomId: ROOM, roomType: "mingl", participants: ["ana", "don"], senderUid: uid, senderName: uid, body, createdAt: stamp(atMs), ...more
});
const messages = () => [...store.keys()].filter(k => k.startsWith("chatMessages/")).map(k => ({id: k.split("/")[1], ...store.get(k)}));

test("codes: what people type, say or scan finds the same code", () => {
  const key = value => mm.parseCode(value)?.key;
  assert.match(mm.newNumberCode(), /^\d{3}[*#]\d{3}[*#]\d{3}$/);
  assert.equal(key("482*915#307"), "n-482s915h307");
  assert.equal(key(" 482 * 915 # 307 "), "n-482s915h307");
  assert.equal(key("https://x.test/mingl-chat.html?ringl=482*915%23307"), "n-482s915h307");
  for (const said of ["ringl/Ms./Alina", "Ringl Ms Alina", "ms alina", "RINGL/ms./alina", "https://x.test/?ringl=ringl%2FMs.%2FAlina"]) assert.equal(key(said), "c-msalina", said);
  assert.equal(mm.parseCode("ringl Ms. Alina").display, "ringl/Ms./Alina");
  assert.equal(key("ringl/I'm/Mr./Banyong"), "c-immrbanyong");
  assert.equal(mm.isBotDeeCode(mm.parseCode("ringl bot dee")), true);
  for (const bad of ["", "482915307", "*", "https://x.test/?ringl=%E0%A4%A"]) assert.equal(mm.parseCode(bad), null, bad);
});

test("chosen codes: length, one alphabet, reserved names", () => {
  const block = value => mm.chosenCodeBlock(mm.parseCode(value));
  assert.equal(block("ringl/Ms./Alina"), "");
  assert.equal(block("ringl/Алина"), "");
  assert.equal(block("ringl/al"), "code_length");
  assert.equal(block("ringl/Аlina"), "code_letters", "a Cyrillic A among Latin letters");
  assert.equal(block("ringl/BOT/DEE"), "code_reserved");
  assert.equal(block("ringl/Floqr"), "code_reserved");
  assert.equal(mm.chosenCodesOpen({IsFeatureEnabled: 1, IsTestFeature: 1}), true);
  assert.equal(mm.chosenCodesOpen({IsFeatureEnabled: 1, IsTestFeature: 0}), false, "live needs a subscription first");
});

test("off, signed out, or no age given: nothing opens", async () => {
  setUp();
  await assert.rejects(run("ringlHome", ""), {code: "unauthenticated"});
  store.set("users/ana", {displayName: "Ana"});
  await refused(run("ringlHome", "ana"), "age_required");
  store.set("featureServices/minglMessaging", {featureKey: "minglMessaging", IsFeatureEnabled: 0, IsTestFeature: 1});
  await assert.rejects(run("ringlHome", "don"), {code: "failed-precondition"});
});

test("a number code stays the same until its owner replaces it, and then the old one stops at once", async () => {
  setUp();
  const {number} = await run("ringlHome", "ana");
  assert.equal((await run("ringlHome", "ana")).number, number);
  assert.equal((await run("findRingl", "don", {code: number})).person.displayName, "Ana");
  await refused(run("findRingl", "ana", {code: number}), "own_code");
  const next = await run("changeRinglCode", "ana", {action: "newNumber"});
  assert.notEqual(next.number, number);
  await refused(run("findRingl", "don", {code: number}), "ringl_not_found");
  await run("changeRinglCode", "ana", {action: "open", value: false});
  await refused(run("findRingl", "don", {code: next.number}), "ringl_not_found");
});

test("a chosen code belongs to one person", async () => {
  setUp();
  assert.equal((await run("changeRinglCode", "ana", {action: "setChosen", code: "ringl/Ms./Alina"})).chosen, "ringl/Ms./Alina");
  await refused(run("changeRinglCode", "eve", {action: "setChosen", code: "ringl/MS/ALINA"}), "code_taken");
  await run("changeRinglCode", "ana", {action: "setChosen", code: "ringl/Alina"});
  assert.equal((await run("changeRinglCode", "eve", {action: "setChosen", code: "ringl/Ms./Alina"})).chosen, "ringl/Ms./Alina");
  assert.deepEqual(await run("findRingl", "don", {code: "ringl bot dee"}), {botDee: true});
});

test("a block looks the same as a code nobody has", async () => {
  setUp();
  const {number} = await run("ringlHome", "ana");
  store.set("minglConnections/ana_don", {participants: ["ana", "don"], status: "blocked"});
  await refused(run("sendDirectRingl", "don", {code: number}), "ringl_not_found");
});

test("guessing codes is limited", async () => {
  setUp();
  for (let i = 0; i < mm.LIMITS.find.max; i += 1) await refused(run("findRingl", "don", {code: "000*000*000"}), "ringl_not_found");
  await refused(run("findRingl", "don", {code: "000*000*000"}), "too_many_tries");
});

test("Direct Ringl: nothing opens before a yes; a yes makes the match, the chat and the hello", async () => {
  setUp();
  const {number} = await run("ringlHome", "ana");
  assert.equal((await run("sendDirectRingl", "don", {code: number, text: "Hi from the club"})).state, "new");
  assert.equal((await run("sendDirectRingl", "don", {code: number})).state, "sent");
  assert.equal(store.has(`chatRooms/${ROOM}`), false);
  const inbox = [...store.keys()].filter(k => k.startsWith("inboxNotifications/")).map(k => store.get(k));
  assert.equal(inbox[0].title, "Direct Ringl from Don");
  assert.doesNotMatch(JSON.stringify(inbox), /Hi from the club/);
  const {incoming} = await run("ringlHome", "ana");
  assert.equal(incoming[0].text, "Hi from the club");
  await refused(run("answerDirectRingl", "don", {connectionId: "ana_don", accept: true}), "ringl_gone");
  await refused(run("answerDirectRingl", "eve", {connectionId: "ana_don", accept: true}), "ringl_gone");
  assert.deepEqual(await run("answerDirectRingl", "ana", {connectionId: "ana_don", accept: true}), {state: "mutual", roomId: ROOM});
  assert.equal(store.get("minglConnections/ana_don").status, "mutual");
  assert.deepEqual(messages().map(m => [m.senderUid, m.body]), [["don", "Hi from the club"]]);
  assert.equal(store.has("ringlRequests/ana_don"), false);
});

test("a decline is not told to the sender", async () => {
  setUp();
  const {number} = await run("ringlHome", "ana");
  await run("sendDirectRingl", "don", {code: number});
  await run("answerDirectRingl", "ana", {connectionId: "ana_don", accept: false});
  assert.equal((await run("findRingl", "don", {code: number})).state, "sent");
  assert.equal((await run("sendDirectRingl", "don", {code: number})).state, "sent");
  assert.equal(mm.ringlState({status: "denied", requestedBy: "don", deniedAt: 1}, "don", 1 + 8 * DAY), "none");
});

test("saved codes show who they are, until the code is changed", async () => {
  setUp();
  const {number} = await run("ringlHome", "ana");
  await run("saveRingl", "don", {code: number});
  assert.equal((await run("ringlHome", "don")).saved[0].person.displayName, "Ana");
  await run("changeRinglCode", "ana", {action: "newNumber"});
  const [row] = (await run("ringlHome", "don")).saved;
  assert.equal(row.gone, true);
  await run("saveRingl", "eve", {removeId: row.id});
  assert.equal((await run("ringlHome", "don")).saved.length, 1, "only its owner can remove it");
  await run("saveRingl", "don", {removeId: row.id});
  assert.equal((await run("ringlHome", "don")).saved.length, 0);
});

const agreed = (helper, sinceMs = 1) => store.set(`chatRooms/${ROOM}`, {...store.get(`chatRooms/${ROOM}`), [helper]: {yes: {ana: true, don: true}, sinceMs}});

test("translation is off until both agree, both see each step, and either can stop it", async () => {
  setUp();
  match();
  say("m0", "ana", "¡Hola!", Date.now() - 1000);
  const ask = {roomId: ROOM, messageIds: ["m0"], to: "en"};
  await refused(run("translateMinglMessages", "don", ask), "translate_off");
  assert.deepEqual(await run("setMinglHelper", "don", {roomId: ROOM, helper: "translate", on: true}), {yes: ["don"], on: false});
  await refused(run("translateMinglMessages", "don", ask), "translate_off");
  assert.equal((await run("setMinglHelper", "ana", {roomId: ROOM, helper: "translate", on: true})).on, true);
  assert.deepEqual(await run("translateMinglMessages", "don", ask), {translations: {}}, "sent before both agreed");
  assert.equal(mm.helperState(store.get(`chatRooms/${ROOM}`), "botDee").on, false, "a yes to translation is no yes to BOT DEE");
  await run("setMinglHelper", "don", {roomId: ROOM, helper: "translate", on: false});
  await refused(run("translateMinglMessages", "ana", ask), "translate_off");
  assert.equal(calls.length, 0);
  assert.deepEqual(messages().filter(m => m.systemKey).map(m => m.systemKey).sort(), ["mm.trAsked", "mm.trOff", "mm.trOn"]);
  await refused(run("setMinglHelper", "don", {roomId: ROOM, helper: "participants", on: true}), "bad_helper");
  await refused(run("setMinglHelper", "eve", {roomId: ROOM, helper: "translate", on: true}), "chat_not_found");
});

test("translation: only the other person's messages of this chat, and no copy is kept", async () => {
  setUp();
  match();
  agreed("translate");
  say("m1", "ana", "¡Hola!");
  say("m2", "don", "My own");
  say("m3", "ana", "Hello there");
  say("m4", "ana", "Message unsent.", Date.now(), {unsent: true});
  store.set("chatMessages/x1", {roomId: "mingl_ana_eve", roomType: "mingl", participants: ["ana", "eve"], senderUid: "ana", body: "SECRET", createdAt: stamp(5)});
  answer = () => ({items: [{n: 1, from: "es", text: "Hi!"}, {n: 2, from: "en", text: "Hello there"}]});
  const ask = {roomId: ROOM, messageIds: ["m1", "m2", "m3", "m4", "x1"], to: "en"};
  assert.deepEqual(await run("translateMinglMessages", "don", ask), {translations: {m1: {text: "Hi!", from: "es"}, m3: {same: true}}});
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].text, /SECRET|My own|unsent/);
  assert.equal(calls[0].options.meterAs, "minglTranslate");
  assert.doesNotMatch(JSON.stringify([...store.entries()]), /Hi!/);
  await refused(run("translateMinglMessages", "eve", ask), "chat_not_found");
});

test("nothing goes to Gemini for Europe or an unknown country, even after both agreed", async () => {
  setUp();
  match();
  agreed("translate");
  agreed("botDee");
  say("m1", "ana", "¡Hola!");
  say("q1", "don", "@Bot Dee hi");
  for (const [uid, country] of [["ana", "DE"], ["don", "GB"], ["ana", ""]]) {
    store.set("users/ana", person("Ana"));
    store.set("users/don", person("Don"));
    store.set(`users/${uid}`, person(uid, {residenceCountry: country}));
    await refused(run("translateMinglMessages", "don", {roomId: ROOM, messageIds: ["m1"], to: "en"}), "country");
    await refused(run("askMinglBotDee", "don", {roomId: ROOM, messageId: "q1"}), "country");
    await refused(run("setMinglHelper", "don", {roomId: ROOM, helper: "translate", on: true}), "country");
  }
  assert.equal(calls.length, 0);
});

test("BOT DEE: needs both people, reads only what came after, and leaves when either says so", async () => {
  setUp();
  match();
  say("old", "ana", "OLD SECRET", Date.now() - DAY);
  say("q0", "don", "@Bot Dee hello?");
  assert.deepEqual(await run("setMinglHelper", "don", {roomId: ROOM, helper: "botDee", on: true}), {yes: ["don"], on: false});
  await refused(run("askMinglBotDee", "don", {roomId: ROOM, messageId: "q0"}), "botdee_off");
  assert.equal((await run("setMinglHelper", "ana", {roomId: ROOM, helper: "botDee", on: true})).on, true);
  await new Promise(resolve => setTimeout(resolve, 5));
  say("m5", "ana", "Tapas maybe");
  say("q1", "don", "@Bot Dee what is close?", Date.now() + 1);
  await refused(run("askMinglBotDee", "ana", {roomId: ROOM, messageId: "q1"}), "message_not_found");
  answer = () => ({answer: "A tapas bar."});
  const out = await run("askMinglBotDee", "don", {roomId: ROOM, messageId: "q1", recentIds: ["old", "m5"], lang: "en"});
  assert.deepEqual(out, {ok: true, messageId: "botdee_q1"});
  assert.match(calls.at(-1).text, /Tapas maybe/);
  assert.doesNotMatch(calls.at(-1).text, /OLD SECRET/);
  assert.equal(store.get("chatMessages/botdee_q1").askedByUid, "don");
  await run("setMinglHelper", "ana", {roomId: ROOM, helper: "botDee", on: false});
  await refused(run("askMinglBotDee", "don", {roomId: ROOM, messageId: "q1"}), "botdee_off");
  assert.deepEqual(messages().filter(m => m.systemKey).map(m => m.systemKey).sort(), ["mm.botAsked", "mm.botOff", "mm.botOn"]);
});

test("BOT DEE writes nothing if it was turned off, or the question unsent, while it was thinking", async () => {
  setUp();
  match();
  agreed("botDee");
  say("q1", "don", "@Bot Dee hi");
  answer = () => { store.set("chatMessages/q1", {...store.get("chatMessages/q1"), unsent: true}); return {answer: "Hello"}; };
  assert.equal((await run("askMinglBotDee", "don", {roomId: ROOM, messageId: "q1"})).ok, false);
  assert.equal(store.has("chatMessages/botdee_q1"), false);
});

test("reports: open even with the feature off, one message only, never your own", async () => {
  setUp();
  match();
  store.set("featureServices/minglMessaging", {featureKey: "minglMessaging", IsFeatureEnabled: 0});
  say("m1", "ana", "Bad words");
  say("m2", "ana", "OTHER");
  await run("reportMinglMessage", "don", {messageId: "m1", reason: "threat", note: "help"});
  assert.equal((await run("reportMinglMessage", "don", {messageId: "m1"})).already, true);
  const row = store.get("minglReports/m1_don");
  assert.equal(row.body, "Bad words");
  assert.equal(row.reason, "threat");
  assert.ok(row.expireAt.toMillis() > Date.now() + 364 * DAY);
  assert.doesNotMatch(JSON.stringify(row), /OTHER/);
  await refused(run("reportMinglMessage", "ana", {messageId: "m1"}), "not_reportable");
  await refused(run("reportMinglMessage", "eve", {messageId: "m1"}), "not_found");
  await assert.rejects(run("listMinglReports", "don"));
  await assert.rejects(run("resolveMinglReport", "don", {id: "m1_don", outcome: "removeMessage"}));
});

test("private chats: the phone hands over the words for one job, and nothing readable is stored", async () => {
  setUp();
  match();
  agreed("translate", 1000);
  agreed("botDee", 1000);
  const sealed = {v: 1, epoch: 1, rev: 0, data: "LOCKED"};
  say("p1", "ana", "", Date.now(), {sealed});
  say("p2", "don", "", Date.now(), {sealed});
  say("old", "ana", "", 5, {sealed});
  answer = () => ({items: [{n: 1, from: "es", text: "Hi!"}]});
  const got = await run("translateMinglMessages", "don", {roomId: ROOM, messageIds: ["p1", "old"], to: "en", words: {p1: "¡Hola!", old: "TOO EARLY", other: "x"}});
  assert.deepEqual(got, {translations: {p1: {text: "Hi!", from: "es"}}});
  assert.match(calls.at(-1).text, /Hola/);
  assert.doesNotMatch(calls.at(-1).text, /TOO EARLY|LOCKED/);
  answer = () => ({answer: "Try the blue door."});
  const reply = await run("askMinglBotDee", "don", {roomId: ROOM, messageId: "p2", recentIds: ["p1"], lang: "en", words: {p1: "¡Hola!", p2: "BOT DEE where to?"}});
  assert.equal(reply.ok, true);
  assert.ok(reply.answer);
  assert.equal(store.has("chatMessages/botdee_p2"), false, "the asker's phone locks and sends the answer");
  await run("reportMinglMessage", "don", {messageId: "p1", reason: "harassment", words: "¡Hola!"});
  const report = store.get("minglReports/p1_don");
  assert.equal(report.body, "¡Hola!");
  assert.equal(report.wordsFromPhone, true);
  assert.equal(report.senderUid, "ana", "who sent it comes from the stored message");
  store.delete("minglReports/p1_don");
  assert.doesNotMatch(JSON.stringify([...store.entries()]), /Hola|blue door|where to/);
});
test("export: what the person wrote and did, not what others wrote", async () => {
  setUp();
  match();
  say("m1", "ana", "ANAS WORDS");
  say("m2", "don", "Dons words");
  await run("ringlHome", "don");
  const file = await privacy.exportMingl(admin.firestore(), "don");
  assert.deepEqual(file.messagesYouSent.map(m => m.text), ["Dons words"]);
  assert.equal(file.matches.length, 1);
  assert.match(file.ringlCodes.number, /^\d{3}/);
  assert.doesNotMatch(JSON.stringify(file), /ANAS WORDS/);
});

test("erasure: the person's messages, codes and matches go; the other person's words stay", async () => {
  setUp();
  match();
  say("m1", "ana", "Stays");
  say("m2", "don", "Goes");
  say("botdee_m2", "botdee", "Goes too", Date.now(), {askedByUid: "don"});
  const {number} = await run("ringlHome", "don");
  await run("reportMinglMessage", "ana", {messageId: "m2", reason: "scam"});
  await run("saveRingl", "eve", {code: number});
  await privacy.eraseMingl(admin.firestore(), {Timestamp: admin.firestore.Timestamp}, "don");
  assert.deepEqual(messages().map(m => m.body), ["Stays"]);
  assert.equal(store.get(`chatRooms/${ROOM}`).status, "closed");
  for (const gone of ["ringlCodes/", "ringlSettings/don", "ringlSaved/", "minglConnections/"]) assert.equal([...store.keys()].some(k => k.startsWith(gone)), false, gone);
  const report = store.get("minglReports/m2_ana");
  assert.equal(report.senderName, "");
  assert.ok(report.expireAt.toMillis() <= Date.now() + 90 * DAY);
});

test("wiring: server-only room fields, screens, admin page, deploy tag, languages", () => {
  assert.match(read("firestore.rules"), /hasAny\(\["botDee", "translate", "private", "privateAskedAtMs"\]\)/);
  const page = read("mingl-chat.html");
  for (const file of ["mingl-messaging.js", "mingl-messaging.css", "floqr-emoji-tone.js", "floqr-age-gate.js", "floqr-age-gate.css", "floqr-qr.js"]) assert.ok(page.includes(`./${file}?v=`), file);
  assert.ok(page.indexOf("./mingl-messaging.js") < page.indexOf("./mingl-chat-app.js"));
  assert.match(read("master-admin.html"), /data-panel="minglReportsPanel"[\s\S]*id="minglReportsPanel"[\s\S]*master-mingl-reports\.js/);
  assert.match(read(".github/workflows/functions-ci.yml"), /firebase-deploy-mingl-messaging/);
  const used = new Set([...`${read("mingl-messaging.js")}${read("mingl-private.js")}`.matchAll(/\bT\("([\w.]+)", "/g)].map(m => (m[1].includes("minglChat.") ? m[1] : `mm.${m[1]}`)));
  const i18n = read("floqr-i18n.js");
  for (const key of used) assert.ok(i18n.split(`"${key}":`).length - 1 >= 11, `${key} in 11 languages`);
});

test("one emoji skin tone: hands and people take it, a chosen tone and families are left alone", () => {
  require("../floqr-emoji-tone.js");
  const E = globalThis.FLOQREmoji;
  assert.equal(E.apply("👍 ok ❤️", "dark"), "👍🏿 ok ❤️");
  assert.equal(E.apply("👍", "yellow"), "👍");
  assert.equal(E.apply("👋🏻", "dark"), "👋🏻");
  assert.equal(E.apply("👩‍💻", "medium"), "👩🏽‍💻");
  assert.equal(E.apply("👨‍👩‍👧", "dark"), "👨‍👩‍👧");
  assert.equal(E.clean("light-brown"), "medium");
  assert.equal(E.clean("dark-brown"), "dark");
  assert.equal(E.clean("anything"), "yellow");
});
