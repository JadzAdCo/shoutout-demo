/* Replies to ShoutOut alerts (s3.6.059, ADR 0056), against a small in-memory Firestore. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const stamp = ms => ({toMillis: () => ms});
function memoryDb() {
  const docs = new Map();
  let auto = 0;
  const snap = p => ({id: p.split("/").pop(), ref: ref(p), exists: docs.has(p), data: () => docs.get(p)});
  const ref = p => ({id: p.split("/").pop(), path: p, get: async () => snap(p), set: async (d, o) => put(p, d, o)});
  const put = (p, d, o) => docs.set(p, o?.merge ? {...docs.get(p), ...d} : {...d});
  const query = (name, filters = []) => ({
    doc: id => ref(`${name}/${id || `auto${++auto}`}`),
    where: (f, _op, v) => query(name, [...filters, [f, v]]),
    limit: () => query(name, filters),
    get: async () => ({docs: [...docs.keys()].filter(p => p.startsWith(`${name}/`) && filters.every(([f, v]) => docs.get(p)[f] === v)).map(snap)})
  });
  let queue = Promise.resolve();
  return {
    docs, collection: name => query(name),
    runTransaction: work => (queue = queue.catch(() => {}).then(() => work({get: r => r.get(), set: (r, d, o) => put(r.path, d, o), create: (r, d) => put(r.path, d)})))
  };
}

function setup() {
  const db = memoryDb();
  const firestore = Object.assign(() => db, {Timestamp: {fromMillis: stamp}, FieldValue: {serverTimestamp: () => "now"}});
  const file = path.join(__dirname, "text-approvals.js");
  const mod = new Module(file, null);
  mod.filename = file;
  mod.require = id => (id === "firebase-admin" ? {apps: [1], firestore} : require(id));
  mod._compile(fs.readFileSync(file, "utf8"), file);
  const said = [];
  const warned = [];
  const recorded = [];
  const clubs = [{id: "a"}, {id: "b"}];
  const reply = (code, number = 0, action = "approve") => mod.exports.handleReply({phone: "+12025550101", clubs, action, code, number}, {
    codeIsRight: async (club, given) => given === `CODE${club.toUpperCase()}`,
    tell: async (_club, message) => { said.push(message); },
    warnAdmins: async club => { warned.push(club.id); },
    recordDecision: async (ref, _item, done) => { recorded.push(`${ref.id}:${done}`); }
  });
  const add = async (id, club, at) => {
    db.docs.set(`shoutouts/${id}`, {clubLocationId: club, status: "pending", mainText: id, submittedAt: stamp(at)});
    return mod.exports.numberFor("+12025550101", club, id);
  };
  return {db, reply, add, said, warned, recorded, api: mod.exports, status: id => db.docs.get(`shoutouts/${id}`).status};
}

test("the number picks the ShoutOut; without one, several waiting means nothing changes", async () => {
  const t = setup();
  const [n1, n2] = [await t.add("one", "a", 1), await t.add("two", "a", 2)];
  assert.deepEqual([n1, n2], [100, 101]);
  assert.equal(await t.add("one", "a", 1), 100, "a ShoutOut keeps its number");
  assert.equal(await t.reply("CODEA"), "nothing-changed");
  assert.match(t.said.at(-1), /2 ShoutOuts are waiting.*101: "two" 100: "one"/);
  assert.equal(await t.reply("CODEA", n1), "approved");
  assert.deepEqual([t.status("one"), t.status("two")], ["approved", "pending"]);
  const board = t.db.docs.get("liveContent/a");
  assert.equal(board.shoutoutId, "one");
  assert.equal(board.idleCta, false);
  assert.equal(await t.reply("CODEA", n1), "nothing-changed", "already decided");
  assert.equal(await t.reply("CODEA", 0, "reject"), "rejected", "only one left, no number needed");
  assert.deepEqual(t.recorded, ["one:approved", "two:rejected"]);
});

test("a shared phone: each venue's code works for its own ShoutOuts only", async () => {
  const t = setup();
  const n = await t.add("bee", "b", 1);
  assert.equal(await t.reply("CODEA", n), "nothing-changed");
  assert.equal(t.status("bee"), "pending");
  assert.equal(await t.reply("CODEB", n), "approved");
});

test("five wrong codes pause the phone, even sent at once; a right code clears earlier misses", async () => {
  const t = setup();
  await t.add("one", "a", 1);
  for (let i = 0; i < 4; i += 1) assert.equal(await t.reply("WRONG"), "wrong-code");
  assert.equal(await t.reply("CODEA"), "approved");
  await t.add("two", "a", 2);
  const results = await Promise.all(Array.from({length: 9}, () => t.reply("WRONG")));
  assert.equal(results.filter(r => r === "wrong-code").length, 4);
  assert.equal(results.filter(r => r === "now-paused").length, 1);
  assert.deepEqual(t.warned, ["a", "b"]);
  assert.equal(await t.reply("CODEA"), "paused");
  assert.equal(t.status("two"), "pending");
  assert.equal(await t.api.startTry("+12025550101", Date.now() + t.api.PAUSE_MS + 1000), "ok");
  assert.ok(![...t.db.docs.keys()].some(key => key.includes("2025550101")), "no phone number in the records");
});

test("numbers run from 100 to 999 and start again", async () => {
  const t = setup();
  await t.add("one", "a", 1);
  const phone = [...t.db.docs.keys()].find(key => /^clubTextApprovals\/[0-9a-f]+$/.test(key));
  t.db.docs.get(phone).lastNumber = 999;
  assert.equal(await t.add("two", "a", 2), 100);
});

test("the webhook checks the sender before anything else is stored, and the code is never sent out", () => {
  const src = fs.readFileSync(path.join(__dirname, "messaging-functions.js"), "utf8");
  const hook = src.slice(src.indexOf("exports.messagingInboundWebhook"));
  assert.ok(hook.indexOf("validateTwilioSignature(") > 0);
  assert.ok(hook.indexOf("validateTwilioSignature(") < hook.indexOf('collection("clubMessageInbound")'));
  assert.doesNotMatch(src, /\$\{auth\.code\}/);
});
