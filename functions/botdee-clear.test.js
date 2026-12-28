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
const NOW = 1_800_000_000_000;

function fakeDb(seed = {}) {
  const docs = new Map(Object.entries(seed));
  const deleted = [];
  const ref = p => ({path: p, id: p.split("/").pop(), collection: n => query(`${p}/${n}`), get: async () => snap(p)});
  const snap = p => ({id: p.split("/").pop(), ref: ref(p), exists: docs.has(p), data: () => docs.get(p)});
  const query = (p, q = {tests: []}) => ({
    doc: id => ref(`${p}/${id}`),
    where: (f, op, v) => query(p, {...q, tests: [...q.tests, row => (op === ">=" ? row[f] >= v : row[f] < v)]}),
    orderBy: (field, dir) => query(p, {...q, field, dir}),
    limit: max => query(p, {...q, max}),
    get: async () => {
      const rows = [...docs.keys()].filter(k => k.startsWith(`${p}/`) && !k.slice(p.length + 1).includes("/")).map(snap)
        .filter(row => q.tests.every(check => check(row.data())));
      if (q.field) rows.sort((a, b) => (q.dir === "desc" ? -1 : 1) * (a.data()[q.field] - b.data()[q.field]));
      return {docs: rows.slice(0, q.max || rows.length)};
    }
  });
  const merge = (path, patch) => {
    const row = {...docs.get(path)};
    for (const [k, v] of Object.entries(patch)) { if (v === "__delete__") delete row[k]; else row[k] = v; }
    docs.set(path, row);
  };
  const db = {
    collection: n => query(n),
    runTransaction: async fn => fn({
      get: target => target.get(),
      set: (r, v, options) => (options && options.merge ? merge(r.path, v) : docs.set(r.path, v)),
      delete: r => { deleted.push(r.path); docs.delete(r.path); },
      update: (r, patch) => merge(r.path, patch)
    })
  };
  return {db, docs, deleted};
}
const id = n => `cv_${String(n).padStart(32, "0")}`;
function thread(count = 4, extra = {}) {
  const seed = {"botDeeThreads/u": {uid: "u", conversationEpoch: 3, currentConversationId: id(1), eventCount: count, turns: [{role: "user", text: "x"}], ...extra}};
  for (let seq = 1; seq <= count; seq += 1) {
    seed[`botDeeThreads/u/events/e${seq}`] = {seq, role: seq % 2 ? "user" : "model", text: `line ${seq}`, atMs: NOW + seq};
  }
  return seed;
}
const eventCount = docs => [...docs.keys()].filter(k => k.includes("/events/")).length;
const clear = (db, extra = {}) => saved.clearChat(db, "u", {nextId: id(2), nowMs: NOW, FieldValue, ...extra});
async function readAll(db, chatId) {
  let turns = [];
  for (let before = 0; ;) {
    const page = await saved.openChat(db, "u", chatId, before);
    turns = [...page.turns, ...turns];
    if (!page.olderSeq) return turns;
    before = page.olderSeq;
  }
}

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

test("clearing deletes nothing: the entry points at the messages, and BOT DEE starts fresh", async () => {
  const {db, docs, deleted} = fakeDb(thread(4, {headlessShoutOutDraft: {a: 1}, headlessVipDraft: {b: 1}, personalization: {demeanor: "balanced"}, chatTitles: {[id(1)]: {title: "Miami", updatedAtMs: 1}}}));
  const out = await clear(db);
  assert.equal(out.saved, true);
  assert.equal(out.conversationId, id(2));
  assert.deepEqual(docs.get(`botDeeThreads/u/savedChats/${id(1)}`), {uid: "u", label: "line 1", fromSeq: 1, toSeq: 4, savedAtMs: NOW});
  assert.deepEqual(deleted, []);
  assert.equal(eventCount(docs), 4);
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
});

const words = n => Array.from({length: n}, (_, i) => `w${i}`).join(" ");
const DAY = 86400000;
function sized(count, wordsEach, atMs) {
  const seed = thread(count);
  for (let seq = 1; seq <= count; seq += 1) Object.assign(seed[`botDeeThreads/u/events/e${seq}`], {text: words(wordsEach), atMs: atMs(seq)});
  return seed;
}

test("a long chat is kept whole and read back in full, 2,000 words at a time", async () => {
  const {db} = fakeDb(sized(205, 100, () => NOW));
  await clear(db);
  const first = await saved.openChat(db, "u", id(1));
  assert.equal(first.turns.length, 20);
  assert.equal(first.olderSeq, 186);
  assert.equal((await readAll(db, id(1))).length, 205);
});

test("session start: at most 2,000 words", async () => {
  const {db, docs} = fakeDb(sized(100, 100, () => NOW));
  const got = await saved.recentChat(db, "u", docs.get("botDeeThreads/u"), NOW);
  assert.equal(got.turns.length, 20);
  assert.equal(got.turns[19].seq, 100);
  assert.equal(got.olderSeq, 81);
  assert.equal((await saved.openChat(db, "u", "", got.olderSeq)).turns.length, 20);
});

test("session start: nothing older than 5 days, and a patron can still ask for it", async () => {
  const {db, docs} = fakeDb(sized(10, 5, seq => NOW - (seq <= 7 ? 6 : 1) * DAY));
  const state = docs.get("botDeeThreads/u");
  const got = await saved.recentChat(db, "u", state, NOW);
  assert.deepEqual(got.turns.map(t => t.seq), [8, 9, 10]);
  assert.equal(got.olderSeq, 8);
  assert.equal((await saved.openChat(db, "u", "", got.olderSeq)).turns.length, 7);
  const later = await saved.recentChat(db, "u", state, NOW + 30 * DAY);
  assert.deepEqual([later.turns.length, later.olderSeq], [0, 11]);
  assert.equal((await saved.openChat(db, "u", "", later.olderSeq)).turns.length, 10);
});

test("Load more: another 5 days or 2,000 words, whichever comes first", async () => {
  // Messages 1-4: 30 days ago. 5-8: 12 days ago. 9-10: yesterday.
  const {db, docs} = fakeDb(sized(10, 5, seq => NOW - (seq <= 4 ? 30 : seq <= 8 ? 12 : 1) * DAY));
  const start = await saved.recentChat(db, "u", docs.get("botDeeThreads/u"), NOW);
  assert.deepEqual([start.turns.length, start.olderSeq], [2, 9]);
  const second = await saved.openChat(db, "u", "", start.olderSeq);
  assert.deepEqual([second.turns.length, second.olderSeq], [4, 5]); // stops at 5 days
  const third = await saved.openChat(db, "u", "", second.olderSeq);
  assert.deepEqual([third.turns.length, third.olderSeq], [4, 0]); // nothing left: no button
});

test("the Chats list also loads 5 days at a time", async () => {
  const seed = thread(0);
  [1, 4, 6, 8, 40].forEach((days, i) => { seed[`botDeeThreads/u/savedChats/${id(20 + i)}`] = {uid: "u", label: `${days}d`, fromSeq: 1, toSeq: 1, savedAtMs: NOW - days * DAY}; });
  const {db} = fakeDb(seed);
  const names = page => [page.savedChats.map(c => c.label), page.olderChats];
  assert.deepEqual(names(await saved.listSavedChats(db, "u", {nowMs: NOW})), [["1d", "4d"], true]);
  assert.deepEqual(names(await saved.listSavedChats(db, "u", {beforeMs: NOW - 4 * DAY})), [["6d", "8d"], true]);
  assert.deepEqual(names(await saved.listSavedChats(db, "u", {beforeMs: NOW - 8 * DAY})), [["40d"], false]);
});

test("a second clear saves only the new chat, and an empty chat saves nothing", async () => {
  const {db, docs} = fakeDb(thread(4));
  await clear(db);
  assert.equal((await clear(db, {nextId: id(3)})).saved, false);
  docs.set("botDeeThreads/u/events/e5", {seq: 5, role: "user", text: "new one", atMs: NOW});
  docs.get("botDeeThreads/u").eventCount = 5;
  const out = await clear(db, {nextId: id(3), nowMs: NOW + 1000});
  assert.deepEqual((await readAll(db, id(2))).map(t => t.text), ["new one"]);
  assert.equal((await readAll(db, id(1))).length, 4);
  assert.deepEqual(out.savedChats.map(c => c.label), ["new one", "line 1"]);
});

test("no limit and no end date: 60 saved chats all stay, with their names", async () => {
  const seed = thread(2);
  const chatTitles = {};
  for (let i = 0; i < 60; i += 1) {
    seed[`botDeeThreads/u/savedChats/${id(100 + i)}`] = {uid: "u", label: `old ${i}`, fromSeq: 1, toSeq: 1, savedAtMs: NOW - 1000 + i};
    chatTitles[id(100 + i)] = {title: `Name ${i}`, updatedAtMs: 1};
  }
  seed["botDeeThreads/u"].chatTitles = chatTitles;
  const {db, docs, deleted} = fakeDb(seed);
  const out = await clear(db);
  assert.equal(out.savedChats.length, 61);
  assert.deepEqual(deleted, []);
  assert.equal(docs.get("botDeeThreads/u").chatTitles[id(100)].title, "Name 0");
  for (const row of [...docs].filter(([k]) => k.includes("/savedChats/")).map(([, v]) => v)) assert.equal("expireAt" in row, false);
});

test("a chat cleared under s3.6.027, with its own copy, still opens; a bad id does not", async () => {
  const {db} = fakeDb({...thread(0), [`botDeeThreads/u/savedChats/${id(9)}`]: {uid: "u", label: "old", savedAtMs: 1, turns: [{role: "user", text: "kept"}]}});
  assert.deepEqual((await saved.openChat(db, "u", id(9))).turns.map(t => t.text), ["kept"]);
  assert.equal(await saved.openChat(db, "u", "../other"), null);
  assert.equal(await saved.openChat(db, "u", id(8)), null);
});

test("BOT DEE's own writes never delete a message, however long the chat gets", () => {
  const source = read("functions/bot-dee-thread.js");
  assert.doesNotMatch(source, /tx\.delete\(/);
  assert.doesNotMatch(read("functions/bot-dee-core.js"), /MAX_STORED_EVENTS/);
  assert.doesNotMatch(read("functions/botdee-saved-chats.js"), /expireAt|\.delete\(\w*(doc|ref)/i);
});

test("the one-time step removes only the end date", async () => {
  const {removeEndDates} = require("./scripts/remove-saved-chat-end-dates");
  const base = "projects/p/databases/(default)/documents";
  const calls = [];
  const out = await removeEndDates(async (url, options) => {
    calls.push([url, options]);
    return options.method === "POST" ? [
      {document: {name: `${base}/botDeeThreads/u/savedChats/${id(1)}`, fields: {expireAt: {timestampValue: "x"}}}},
      {document: {name: `${base}/botDeeThreads/u/savedChats/${id(2)}`, fields: {}}},
      {document: {name: `${base}/other/u/savedChats/${id(3)}`, fields: {expireAt: {}}}},
      {readTime: "x"}
    ] : {};
  });
  assert.deepEqual(out, {savedChats: 2, endDatesRemoved: 1});
  assert.equal(calls.length, 2);
  assert.match(calls[1][0], /updateMask\.fieldPaths=expireAt&currentDocument\.exists=true/);
  assert.deepEqual(calls[1][1].body, {fields: {}});
});

test("inside a group chat nothing is cleared", async () => {
  const {db, docs} = fakeDb(thread(2, {joinedRoomId: "room1", joinedRoomConversationId: id(1)}));
  assert.deepEqual(await clear(db), {ok: false, reason: "room"});
  assert.equal(docs.get("botDeeThreads/u").currentConversationId, id(1));
});

test("wiring: asked in the browser, deployed, owner-read, exported, erased by the patron only", () => {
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
  assert.ok(!require("./retention-settings-core").TTL_GROUPS.some(row => row.group === "savedChats"), "no automatic deletion");
  for (const file of ["privacy.html", "floqr-i18n.js", "floqr-i18n-help.js", "botdee-help-repository.js"]) assert.doesNotMatch(read(file), /Clr[^"<]{0,220}\b(24|90)\b/, file);
  const packs = read("floqr-i18n.js");
  for (const key of new Set([...chat.matchAll(/"(botdee\.(?:clear|older)\.\w+)"/g)].map(m => m[1]))) {
    assert.equal(packs.split(`"${key}":`).length - 1, 11, key);
  }
});

test("the New chat button saves through the same path as Clr", () => {
  const chat = read("bot-dee-chat.js");
  const start = chat.slice(chat.indexOf("async function startNewChat"), chat.indexOf("function resumeSlice"));
  assert.match(start, /if \(history\.length \|\| olderSeq\) \{\s*await saveAndStartFresh\(\);/);
  assert.match(chat, /if \(answer === "no"\)[^\n]+\n\s*return saveAndStartFresh\(\);/);
  assert.equal(chat.split('callable("clearBotDeeChat")').length - 1, 1);
});

test("chats are saved automatically: no save box, and saving My BOT DEE never deletes a chat", () => {
  assert.doesNotMatch(read("patron-portal.html"), /botDeeConsentArchive/);
  assert.doesNotMatch(read("botdee-upgrade-ui.js"), /botDeeConsentArchive/);
  assert.doesNotMatch(read("floqr-i18n.js"), /memoryArchiveOptIn/);
  const source = read("functions/botdee-upgrade-functions.js");
  const save = source.slice(source.indexOf("exports.setBotDeeConsent"), source.indexOf("exports.listBotDeeMemories"));
  assert.doesNotMatch(save, /request\.data\?\.archive|collection\("archive"\)/);
});
