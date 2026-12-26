"use strict";
/* s3.6.007: the whole BOT DEE chat is exported and erased. */
const test = require("node:test");
const assert = require("node:assert/strict");
const chat = require("./botdee-chat-privacy");

function fakeDb(uid = "u") {
  const docs = new Map([[`botDeeThreads/${uid}`, {turns: [{role: "user", text: "hi"}], consent: {archive: true}, headlessDoorDraft: {night: "2026-12-26"}}]]);
  chat.SUBCOLLECTIONS.forEach(name => docs.set(`botDeeThreads/${uid}/${name}/1`, {n: name}));
  docs.set("botDeeExecutions/x", {ownerUid: uid});
  docs.set("botDeeExecutions/y", {ownerUid: "other"});
  const DELETE = Symbol("delete");
  const ref = path => ({
    path,
    collection: name => query(`${path}/${name}`),
    get: async () => ({exists: docs.has(path), data: () => docs.get(path)}),
    delete: async () => docs.delete(path),
    set: async patch => {
      const row = {...docs.get(path)};
      Object.entries(patch).forEach(([k, v]) => { if (v === DELETE) delete row[k]; else row[k] = v; });
      docs.set(path, row);
    }
  });
  const query = (path, match = () => true) => ({
    doc: id => ref(`${path}/${id}`),
    where: (field, _, value) => query(path, row => row[field] === value),
    limit() { return this; },
    get: async () => ({docs: [...docs.keys()]
      .filter(k => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes("/") && match(docs.get(k)))
      .map(k => ({id: k.split("/").pop(), ref: ref(k), data: () => docs.get(k)}))})
  });
  const db = {collection: name => query(name), batch: () => {
    const queued = [];
    return {delete: r => queued.push(r.path), commit: async () => queued.forEach(p => docs.delete(p))};
  }};
  return {db, docs, FieldValue: {delete: () => DELETE}};
}

test("export holds the recent messages, every subcollection and the receipts", async () => {
  const out = await chat.exportBotDeeChat(fakeDb().db, "u");
  assert.equal(out.thread.turns[0].text, "hi");
  chat.SUBCOLLECTIONS.forEach(name => assert.equal(out[name].length, 1, name));
  assert.equal(out.actionReceipts.length, 1);
});

test("delete saved history removes the messages and keeps facts and settings", async () => {
  const {db, docs, FieldValue} = fakeDb();
  await chat.eraseBotDeeChat(db, "u", {historyOnly: true, FieldValue});
  assert.deepEqual(Object.keys(docs.get("botDeeThreads/u")), ["consent"]);
  chat.HISTORY.forEach(name => assert.ok(!docs.has(`botDeeThreads/u/${name}/1`), name));
  assert.ok(docs.has("botDeeThreads/u/memories/1"));
  assert.ok(docs.has("botDeeExecutions/y"));
});

test("account erasure removes the whole chat and nobody else's", async () => {
  const {db, docs} = fakeDb();
  await chat.eraseBotDeeChat(db, "u");
  assert.deepEqual([...docs.keys()], ["botDeeExecutions/y"]);
});
