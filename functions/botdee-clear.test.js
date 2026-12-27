/* BOT DEE "Clr" (ADR 0046): the words, the save-then-clear transaction, and the wiring. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const clr = require("../botdee-clear.js");
const saved = require("./botdee-saved-chats");
const threads = require("./bot-dee-thread");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

const FieldValue = {delete: () => "__delete__"};
const Timestamp = {fromMillis: ms => ({toMillis: () => ms})};
const NOW = 1_800_000_000_000;

function fakeDb(seed = {}) {
  const docs = new Map(Object.entries(seed));
  const ref = p => ({path: p, id: p.split("/").pop(), collection: n => query(`${p}/${n}`), get: async () => snap(p)});
  const snap = p => ({id: p.split("/").pop(), ref: ref(p), exists: docs.has(p), data: () => docs.get(p)});
  const query = (p, field, dir, max) => ({
    doc: id => ref(`${p}/${id}`),
    orderBy: (f, d) => query(p, f, d, max),
    limit: n => query(p, field, dir, n),
    get: async () => {
      const rows = [...docs.keys()].filter(k => k.startsWith(`${p}/`) && !k.slice(p.length + 1).includes("/")).map(snap);
      rows.sort((a, b) => (dir === "desc" ? -1 : 1) * (a.data()[field] - b.data()[field]));
      return {docs: rows.slice(0, max)};
    }
  });
  const db = {
    collection: n => query(n),
    runTransaction: async fn => fn({
      get: target => target.get(),
      set: (r, v) => docs.set(r.path, v),
      delete: r => docs.delete(r.path),
      update: (r, patch) => {
        const row = {...docs.get(r.path)};
        for (const [k, v] of Object.entries(patch)) { if (v === "__delete__") delete row[k]; else row[k] = v; }
        docs.set(r.path, row);
      }
    })
  };
  return {db, docs};
}
const id = n => `cv_${String(n).padStart(32, "0")}`;
function thread(count = 4, extra = {}) {
  const seed = {"botDeeThreads/u": {uid: "u", conversationEpoch: 3, currentConversationId: id(1), eventCount: count, turns: [{role: "user", text: "x"}], ...extra}};
  for (let seq = 1; seq <= count; seq += 1) {
    seed[`botDeeThreads/u/events/e${seq}`] = {seq, role: seq % 2 ? "user" : "model", text: `line ${seq}`, atMs: NOW + seq};
  }
  return seed;
}
const clear = (db, extra = {}) => saved.clearChat(db, "u", {nextId: id(2), nowMs: NOW, FieldValue, Timestamp, ...extra});

test("the command is the whole message, any capitals, in all 11 languages", () => {
  for (const said of ["Clr", "clr", "CLR", "Clear", "clear.", "/clear", "Clear the chat", "effacer", "Leeren", "limpiar", "очистить", "καθαρισμός", "wyczyść", "امسح"]) {
    assert.equal(clr.isClearCommand(said), true, said);
  }
  for (const said of ["", "is that clear?", "clear skies in Miami", "Clr my order", "cancel", "cancella", "löschen", "borrar", "delete"]) {
    assert.equal(clr.isClearCommand(said), false, said);
  }
  assert.equal(Object.keys(clr.COMMANDS).length, 11);
});

test("yes and no are understood in all 11 languages, including the buttons' own text", () => {
  const packs = read("floqr-i18n.js");
  const labels = key => [...packs.matchAll(new RegExp(`"botdee\\.offer\\.${key}": "([^"]+)"`, "g"))].map(m => m[1]);
  assert.equal(labels("yes").length, 11);
  labels("yes").forEach(word => assert.equal(clr.classifyAnswer(word), "yes", word));
  labels("no").forEach(word => assert.equal(clr.classifyAnswer(word), "no", word));
  assert.equal(clr.classifyAnswer("show me clubs in Miami"), "");
  assert.equal(clr.classifyAnswer(""), "");
});

test("clearing saves the chat, then BOT DEE starts with nothing from it", async () => {
  const {db, docs} = fakeDb(thread(4, {headlessShoutOutDraft: {a: 1}, headlessVipDraft: {b: 1}, personalization: {demeanor: "balanced"}, chatTitles: {[id(1)]: {title: "Miami", updatedAtMs: 1}}}));
  const out = await clear(db);
  assert.equal(out.saved, true);
  assert.equal(out.conversationId, id(2));
  const copy = docs.get(`botDeeThreads/u/savedChats/${id(1)}`);
  assert.deepEqual(copy.turns.map(t => t.text), ["line 1", "line 2", "line 3", "line 4"]);
  assert.equal(copy.label, "line 1");
  assert.equal(copy.expireAt.toMillis() - NOW, 90 * 86400000);
  const row = docs.get("botDeeThreads/u");
  assert.deepEqual(row.turns, []);
  assert.equal(row.currentConversationId, id(2));
  assert.equal(row.conversationEpoch, 4);
  assert.equal(row.headlessShoutOutDraft, undefined);
  assert.equal(row.headlessVipDraft, undefined);
  assert.deepEqual(row.personalization, {demeanor: "balanced"});
  assert.equal(row.chatTitles[id(1)].title, "Miami");
  const events = [...docs].filter(([k]) => k.includes("/events/")).map(([, v]) => v);
  assert.deepEqual(threads.assembleRetrievalTurns({docTurns: row.turns, events, retrievalFromSeq: row.retrievalFromSeq}), []);
  assert.deepEqual((await saved.openSavedChat(db, "u", id(1), NOW)).turns.length, 4);
});

test("a second clear saves only the new chat, and an empty chat saves nothing", async () => {
  const {db, docs} = fakeDb(thread(4));
  await clear(db);
  assert.equal((await clear(db, {nextId: id(3)})).saved, false);
  docs.set("botDeeThreads/u/events/e5", {seq: 5, role: "user", text: "new one", atMs: NOW});
  docs.get("botDeeThreads/u").eventCount = 5;
  const out = await clear(db, {nextId: id(3), nowMs: NOW + 1000});
  assert.deepEqual(docs.get(`botDeeThreads/u/savedChats/${id(2)}`).turns.map(t => t.text), ["new one"]);
  assert.deepEqual(out.savedChats.map(c => c.label), ["new one", "line 1"]);
});

test("only the newest 10 chats are kept, and an expired one is hidden before TTL removes it", async () => {
  const seed = thread(2);
  for (let i = 0; i < 10; i += 1) seed[`botDeeThreads/u/savedChats/${id(100 + i)}`] = {uid: "u", label: `old ${i}`, turns: [{role: "user", text: "a"}], savedAtMs: NOW - 1000 + i, expireAt: Timestamp.fromMillis(NOW + 9e9)};
  const {db, docs} = fakeDb(seed);
  const out = await clear(db);
  assert.equal(out.savedChats.length, 10);
  assert.equal(docs.has(`botDeeThreads/u/savedChats/${id(100)}`), false);
  assert.equal(await saved.openSavedChat(db, "u", id(1), NOW + 91 * 86400000), null);
  assert.equal((await saved.listSavedChats(db, "u", NOW + 91 * 86400000)).some(c => c.chatId === id(1)), false);
  assert.equal(await saved.openSavedChat(db, "u", "../other"), null);
});

test("inside a group chat nothing is cleared", async () => {
  const {db, docs} = fakeDb(thread(2, {joinedRoomId: "room1", joinedRoomConversationId: id(1)}));
  assert.deepEqual(await clear(db), {ok: false, reason: "room"});
  assert.equal(docs.get("botDeeThreads/u").currentConversationId, id(1));
});

test("wiring: asked in the browser, deployed, owner-read, exported, erased and expired", () => {
  const chat = read("bot-dee-chat.js");
  const send = chat.slice(chat.indexOf("async function sendMessage"));
  assert.ok(send.indexOf("handleClear(text)") < send.indexOf('pushHistory("user"'), "the command is never stored");
  assert.ok(read("botdee.html").indexOf("botdee-clear.js") < read("botdee.html").indexOf("bot-dee-chat.js"));
  const workflow = read(".github/workflows/functions-ci.yml");
  for (const name of ["clearBotDeeChat", "openBotDeeSavedChat"]) {
    assert.match(read("functions/index.js"), new RegExp(`${name}:`));
    assert.equal(workflow.split(`${name} \\`).length - 1, 2);
  }
  assert.match(read("firestore.rules"), /match \/savedChats\/\{chatId\} \{\s*allow read: if signedIn\(\)\s*&& request\.auth\.uid == threadId\s*&& resource\.data\.uid == request\.auth\.uid;\s*allow write: if false;/);
  assert.ok(require("./botdee-chat-privacy").HISTORY.includes("savedChats"));
  assert.ok(require("./retention-settings-core").TTL_GROUPS.some(row => row.group === "savedChats"));
  const packs = read("floqr-i18n.js");
  for (const key of new Set([...chat.matchAll(/"(botdee\.clear\.\w+)"/g)].map(m => m[1]))) {
    assert.equal(packs.split(`"${key}":`).length - 1, 11, key);
  }
});

test("the New chat button saves through the same path as Clr", () => {
  const chat = read("bot-dee-chat.js");
  const start = chat.slice(chat.indexOf("async function startNewChat"), chat.indexOf("function resumeSlice"));
  assert.match(start, /if \(history\.length\) \{\s*await saveAndStartFresh\(\);/);
  assert.match(chat, /if \(answer === "no"\)[^\n]+\n\s*return saveAndStartFresh\(\);/);
  assert.equal(chat.split('callable("clearBotDeeChat")').length - 1, 1);
});
