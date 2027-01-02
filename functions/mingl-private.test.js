"use strict";
/* Private Mingl chats end to end: the real browser engine on several devices, the real callables, an in-memory database. */
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./mingl-private-core");
const {loadServer, newDevice, newChat, client} = require("./test-support/mingl-private-harness");

const ROOM = "mingl_ana__ben";
async function two() {
  const server = loadServer();
  const ana = newDevice(server, "ana"), ben = newDevice(server, "ben");
  await ana.engine.start();
  await ben.engine.start();
  return {server, ana, ben, chat: newChat(server, ROOM, ["ana", "ben"])};
}
const everything = server => JSON.stringify([...server.db.rows]);

test("two people chat, and the server never sees a word or a private key", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "meet at the blue door");
  assert.deepEqual(await chat.bodies(ben), ["meet at the blue door"]);
  await chat.send(ben, "ten o'clock");
  assert.deepEqual(await chat.bodies(ana), ["meet at the blue door", "ten o'clock"]);
  const stored = everything(server);
  for (const word of ["blue door", "ten o'clock"]) {
    assert.ok(!stored.includes(word));
    assert.ok(!stored.includes(Buffer.from(word).toString("base64").replace(/=+$/, "")));
  }
  for (const d of [ana, ben]) assert.ok(!stored.includes(d.kept.get("device").signKey));
});

test("a message sent before the other person ever opened the chat still arrives", async () => {
  const {ana, ben, chat} = await two(); // ben has only used Mingl, never this chat
  const sent = await chat.send(ana, "hi");
  assert.equal(sent.alone, false);
  assert.deepEqual(await chat.bodies(ben), ["hi"]);
});

test("a chat stays ordinary until the other person has a phone that can read it, then turns private for good", async () => {
  const server = loadServer();
  const ana = newDevice(server, "ana"), ben = newDevice(server, "ben");
  await ana.engine.start();
  const chat = newChat(server, ROOM, ["ana", "ben"]);
  const room = () => server.db.rows.get(`chatRooms/${ROOM}`);
  Object.assign(room(), {lastMessage: "old words"});
  await assert.rejects(ana.engine.prepare(ROOM), /other_not_ready/);
  assert.equal(room().private, undefined);
  await ben.engine.start();
  await chat.send(ana, "hi");
  assert.ok(room().private.sinceMs > 0);
  assert.equal(room().lastMessage, "", "readable words don't stay behind in the chat list");
  const line = server.db.rows.get(`chatMessages/private_${ROOM}`);
  assert.equal(line.systemKey, "mm.privateOn");
  const since = room().private.sinceMs;
  await ben.engine.prepare(ROOM);
  assert.equal(room().private.sinceMs, since);
  assert.deepEqual(await chat.bodies(ben), ["hi"]);
});

test("an account merged into another leaves no keys behind, and the chat's group stays", async () => {
  const {server, ana, chat} = await two();
  await chat.send(ana, "hi");
  await server.helpers.erasePrivate("ben", {groups: false});
  assert.ok([...server.db.rows.keys()].some(k => k.startsWith("minglPrivateRooms/")));
  assert.ok(![...server.db.rows].some(([k, v]) => /^minglPrivate(Devices|Packages|History|Throttle)/.test(k) && v.uid === "ben"));
});

test("someone who isn't in the chat can't get at its group", async () => {
  const {server, ana, chat} = await two();
  await chat.send(ana, "hi");
  const eve = newDevice(server, "eve");
  await eve.engine.start();
  await assert.rejects(eve.engine.prepare(ROOM), {code: "not-found"});
  await assert.rejects(server.call("eve", "minglPrivateClaimPackages", {roomId: ROOM, devices: [{uid: "ana", deviceId: "x".repeat(22)}]}), {code: "not-found"});
  await assert.rejects(server.call(null, "minglPrivateRoom", {roomId: ROOM}), {code: "unauthenticated"});
  server.blocked.add("ana,ben");
  await assert.rejects(chat.send(ana, "again"), {code: "failed-precondition"});
});

test("a second phone gets new messages, and the other person is told about it", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "one");
  await chat.bodies(ben);
  const ben2 = newDevice(server, "ben");
  await ben2.engine.start();
  const sent = await chat.send(ana, "two");
  assert.deepEqual(sent.notices.map(n => [n.kind, n.uid]), [["newDevice", "ben"]]);
  assert.deepEqual(await chat.bodies(ben), ["one", "two"]);
  assert.deepEqual(await chat.bodies(ben2, chat.messages.slice(1)), ["two"]);
  assert.deepEqual((await chat.send(ana, "three")).notices, []); // told once
  await chat.send(ben2, "four");
  assert.deepEqual(await chat.bodies(ben), ["one", "two", "three", "four"]); // their own other phone too
});

test("a phone that lost its data asks again, and the sender's phone sends only what was never opened", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "opened before");
  await chat.bodies(ben);
  await ana.engine.markOpened(["m1"]);
  await chat.send(ana, "sent while away");
  const wiped = newDevice(server, "ben");
  await wiped.engine.start();
  assert.deepEqual(await chat.bodies(wiped), ["waiting", "waiting"]);
  const {sent, notices} = await ana.engine.answerResends(ROOM, async (id, sealed) => { chat.messages.find(m => m.id === id).sealed = sealed; });
  assert.equal(sent, 1);
  assert.equal(notices[0]?.kind, "newDevice");
  assert.deepEqual(await chat.bodies(wiped), ["waiting", "sent while away"]);
});

test("the recovery key brings old chats back on a new phone; a wrong one doesn't", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "old one");
  await chat.send(ben, "old reply");
  await chat.bodies(ben);
  const key = client.newRecoveryKey();
  assert.match(key, /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.equal(await ben.engine.backUp(), 0); // nothing leaves before the patron turns it on
  await ben.engine.addWay({kind: "recovery", secret: client.readRecoveryKey(key)});
  assert.equal(await ben.engine.backUp(), 2);
  const stored = everything(server);
  assert.ok(!stored.includes(key) && !stored.includes("old one") && !stored.includes(ben.kept.get("history").key));

  const phone = newDevice(server, "ben");
  await phone.engine.start();
  await assert.rejects(phone.engine.addWay({kind: "recovery", secret: client.readRecoveryKey(client.newRecoveryKey())}), {code: "backup_locked"});
  const {keyId, ways} = await phone.api.backup();
  assert.equal(await phone.engine.unlockWith(ways[0], keyId, client.readRecoveryKey(client.newRecoveryKey())), false);
  assert.equal(await phone.engine.unlockWith(ways[0], keyId, client.readRecoveryKey(key.toLowerCase().replace(/-/g, " "))), true);
  assert.deepEqual(await chat.bodies(phone), ["old one", "old reply"]);
  await chat.send(ana, "new one");
  assert.deepEqual(await chat.bodies(phone), ["old one", "old reply", "new one"]);
});

test("someone else's backup can't be read", async () => {
  const {server, ben, ana, chat} = await two();
  await chat.send(ben, "mine");
  await ben.engine.addWay({kind: "recovery", secret: client.readRecoveryKey(client.newRecoveryKey())});
  await ben.engine.backUp();
  const {keyId} = await ben.api.backup();
  assert.equal((await ana.api.backup()).on, false);
  assert.deepEqual((await ana.api.getHistory({keyId, ids: ["m1"]})).items, []);
});

test("a message moved, copied, renamed or changed on the server isn't shown as genuine", async () => {
  const {ana, ben, chat} = await two();
  const one = await chat.send(ana, "pay me back");
  const two_ = await chat.send(ana, "second");
  const three = await chat.send(ana, "third");
  const results = async m => (await chat.read(ben, [m])).results[m.id].status;
  assert.equal(await results({...one, id: "m9"}), "failed");           // under another message's id
  assert.equal(await results({...two_, senderUid: "ben"}), "failed");  // in someone else's name
  const raw = Buffer.from(three.sealed.data, "base64");
  raw[raw.length - 5] ^= 1;
  assert.equal(await results({...three, sealed: {...three.sealed, data: raw.toString("base64")}}), "waiting");
  assert.equal(await results(three), "open");
});

test("a device FloqR's server invents for a third person is refused", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "hi");
  await chat.bodies(ben);
  // The server lets a stranger's device into this room's group.
  const eve = newDevice(server, "eve");
  await eve.engine.start();
  server.db.rows.get(`chatRooms/${ROOM}`).participants.push("eve");
  await eve.engine.prepare(ROOM);
  server.db.rows.get(`chatRooms/${ROOM}`).participants.pop();
  await assert.rejects(chat.send(ana, "secret"));
});

test("an edit replaces the message and an old copy can't bring the first text back", async () => {
  const {ana, ben, chat} = await two();
  const first = await chat.send(ana, "tpyo");
  await chat.bodies(ben);
  const {sealed} = await ana.engine.seal(ROOM, {id: "m1", rev: 1, payload: {body: "typo"}});
  assert.deepEqual(await chat.bodies(ben, [{...first, sealed}]), ["typo"]);
  assert.deepEqual(await chat.bodies(ben, [first]), ["typo"]);
});

test("both people open a new chat at the same moment", async () => {
  const {ana, ben, chat} = await two();
  await Promise.all([chat.send(ana, "a"), chat.send(ben, "b")]);
  await chat.send(ana, "c");
  await chat.send(ben, "d");
  const byId = [...chat.messages];
  for (const d of [ana, ben]) {
    let bodies = await chat.bodies(d, byId);
    if (bodies.includes("waiting")) {
      await (d === ana ? ben : ana).engine.answerResends(ROOM, async (id, sealed) => { byId.find(m => m.id === id).sealed = sealed; });
      bodies = await chat.bodies(d, byId);
    }
    assert.deepEqual([...bodies].sort(), ["a", "b", "c", "d"]);
  }
});

test("a lost answer doesn't break the chat", async () => {
  const {server, ana, ben, chat} = await two();
  let broken = 1;
  ana.net.after = name => { if (name === "minglPrivateCommit" && broken-- > 0) throw new Error("offline"); };
  await assert.rejects(chat.send(ana, "one"), /offline/); // the group was made, but the phone never heard
  await chat.send(ana, "two");
  assert.deepEqual(await chat.bodies(ben), ["two"]);
  const ben2 = newDevice(server, "ben");
  await ben2.engine.start();
  broken = 1;
  await assert.rejects(chat.send(ana, "three"), /offline/); // adding ben's second phone went through
  await chat.send(ana, "four");
  assert.deepEqual(await chat.bodies(ben), ["two", "four"]);
  assert.deepEqual(await chat.bodies(ben2, chat.messages.slice(1)), ["four"]);
});

test("a removed phone can't read what comes after, and starts over as a new device", async () => {
  const {server, ana, ben, chat} = await two();
  const lost = newDevice(server, "ben");
  const {deviceId} = await lost.engine.start();
  await chat.send(ana, "before");
  assert.deepEqual(await chat.bodies(lost), ["before"]);
  await server.call("ben", "minglPrivateRemoveDevice", {deviceId});
  await chat.send(ana, "after");
  assert.deepEqual(await chat.bodies(ben), ["before", "after"]);
  await assert.rejects(chat.bodies(lost), {code: "failed-precondition"});
  assert.notEqual((await lost.engine.start()).deviceId, deviceId);
});

test("messages arrive after many group changes and a long time away", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "first");
  await chat.bodies(ben);
  for (let i = 0; i < 5; i += 1) { // six devices is the limit
    await newDevice(server, "ana").engine.start();
    await chat.send(ana, `n${i}`);
  }
  assert.deepEqual(await chat.bodies(ben), ["first", "n0", "n1", "n2", "n3", "n4"]);
});

test("keys are renewed after a week", async () => {
  const server = loadServer();
  const clock = {ms: 0};
  const ana = newDevice(server, "ana", {clock}), ben = newDevice(server, "ben");
  await ana.engine.start();
  await ben.engine.start();
  const chat = newChat(server, ROOM, ["ana", "ben"]);
  await chat.send(ana, "a");
  const epoch = () => server.db.rows.get(`${core.ROOMS}/${ROOM}`).epoch;
  const before = epoch();
  await chat.send(ana, "b");
  assert.equal(epoch(), before);
  clock.ms = 8 * 86400000;
  await chat.send(ana, "c");
  assert.equal(epoch(), before + 1);
  assert.deepEqual(await chat.bodies(ben), ["a", "b", "c"]);
});

test("the safety code matches on both phones and changes with a new device", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "a");
  const code = await ana.engine.safetyCode(ROOM);
  assert.match(code, /^(\d{5} ){11}\d{5}$/);
  assert.equal(await ben.engine.safetyCode(ROOM), code);
  await newDevice(server, "ben").engine.start();
  await chat.send(ana, "b");
  assert.notEqual(await ana.engine.safetyCode(ROOM), code);
});

test("pictures are locked with a key that only travels inside the message", async () => {
  const plain = Uint8Array.from({length: 5000}, (_, i) => i % 251);
  const {data, open} = await client.sealFile(plain);
  assert.deepEqual(await client.openFile(data, open), plain);
  data[10] ^= 1;
  await assert.rejects(client.openFile(data, open));
});

test("one-time packages are handed out once and only for people in the chat", async () => {
  const {server, ana, ben} = await two();
  newChat(server, ROOM, ["ana", "ben"]);
  const {deviceId} = ben.kept.get("device");
  const ask = () => ana.api.claimPackages({roomId: ROOM, devices: [{uid: "ben", deviceId}]});
  const seen = new Set();
  for (let i = 0; i < client.SPARE_PACKAGES; i += 1) seen.add((await ask()).packages[0].data);
  assert.equal(seen.size, client.SPARE_PACKAGES);
  assert.deepEqual((await ask()).packages, []);
  await assert.rejects(ana.api.claimPackages({roomId: ROOM, devices: [{uid: "eve", deviceId}]}), {code: "invalid-argument"});
});

test("with no packages left, the other phone joins by itself and unread messages are sent again", async () => {
  const {server, ana, ben, chat} = await two();
  [...server.db.rows.keys()].filter(k => k.startsWith(`${core.PACKAGES}/ben`)).forEach(k => server.db.rows.delete(k));
  assert.equal((await chat.send(ana, "hi")).alone, true);
  assert.deepEqual(await chat.bodies(ben), ["waiting"]);
  await ana.engine.answerResends(ROOM, async (_id, sealed) => { chat.messages[0].sealed = sealed; });
  assert.deepEqual(await chat.bodies(ben), ["hi"]);
});

test("both phones make the same key for a call, another one for the next call and after a new device joins; the server never sees it", async () => {
  const {server, ana, ben, chat} = await two();
  await assert.rejects(newDevice(server, "ana").engine.callKey(ROOM, "call-1"));
  await chat.send(ana, "hi");
  await chat.bodies(ben);
  const hex = made => Buffer.from(made.key).toString("hex");
  const [a, b] = [await ana.engine.callKey(ROOM, "call-1"), await ben.engine.callKey(ROOM, "call-1")];
  assert.equal(a.key.length, 32);
  assert.deepEqual([hex(a), a.epoch], [hex(b), b.epoch]);
  assert.notEqual(hex(await ben.engine.callKey(ROOM, "call-2")), hex(b));
  const tablet = newDevice(server, "ben");
  await tablet.engine.start();
  const c = await tablet.engine.callKey(ROOM, "call-1");
  assert.ok(c.epoch > a.epoch);
  assert.notEqual(hex(c), hex(a));
  assert.equal(hex(await ana.engine.callKey(ROOM, "call-1")), hex(c));
  for (const made of [a, c]) assert.ok(!everything(server).includes(hex(made)) && !everything(server).includes(Buffer.from(made.key).toString("base64url")));
});

test("export shows no words or keys, and deletion leaves nothing of the person behind", async () => {
  const {server, ana, ben, chat} = await two();
  await chat.send(ana, "hi");
  await chat.bodies(ben);
  await ben.engine.addWay({kind: "recovery", secret: client.readRecoveryKey(client.newRecoveryKey())});
  await ben.engine.backUp();
  const out = await server.helpers.exportPrivate("ben");
  assert.equal(out.phonesAndComputers.length, 1);
  assert.deepEqual(out.backup.waysToOpen.map(w => w.kind), ["recovery"]);
  assert.ok(!/"(key|data|salt|iv)"/.test(JSON.stringify(out)));
  await server.helpers.erasePrivate("ben");
  const left = [...server.db.rows].filter(([k, v]) => k.startsWith("minglPrivate") && JSON.stringify([k, v]).includes("ben"));
  assert.deepEqual(left, []);
  assert.deepEqual((await ben.engine.exportAll()).map(m => m.payload.body), ["hi"]); // their own device still has it
});

test("starting the backup over needs a clear yes and works again afterwards", async () => {
  const {ben, chat, server} = await two();
  await chat.send(ben, "a");
  await ben.engine.addWay({kind: "recovery", secret: client.readRecoveryKey(client.newRecoveryKey())});
  await ben.engine.backUp();
  await assert.rejects(ben.api.resetBackup({}), {code: "invalid-argument"});
  assert.equal((await ben.api.resetBackup({confirm: "delete-my-backup"})).deleted, 1);
  await chat.send(ben, "b");
  assert.equal(await ben.engine.backUp(), 0);
  assert.equal((await ben.engine.backupState()).on, false);
  assert.ok(![...server.db.rows.keys()].some(k => k.startsWith(core.HISTORY)));
});

test("server rules: sizes, ids, limits and which devices retire", () => {
  assert.equal(core.readCommit({roomId: "club_1", deviceId: "x".repeat(22), epoch: 0, commit: "AAAA", groupInfo: "AAAA"}), null);
  assert.equal(core.readCommit({roomId: ROOM, deviceId: "x".repeat(22), epoch: 0, commit: "", groupInfo: "AAAA"}), null);
  assert.ok(core.readCommit({roomId: ROOM, deviceId: "x".repeat(22), epoch: -1, commit: "", groupInfo: "AAAA"}));
  assert.equal(core.readHistory([{id: "a/b", rev: 0, iv: "AAAA", data: "AAAA"}]), null);
  assert.equal(core.isDocId("a|b"), false);
  const day = 86400000, now = 200 * day;
  const devices = Array.from({length: 8}, (_, i) => ({deviceId: `d${i}`, lastSeenAtMs: now - i * day}));
  assert.deepEqual(core.toRetire(devices, "d7", now), ["d5", "d6"]);
  assert.deepEqual(core.toRetire([{deviceId: "a", lastSeenAtMs: now - 91 * day}], "b", now), ["a"]);
  const limit = {max: 2, windowMs: 1000};
  let row = null;
  const tries = [0, 1, 2, 1500].map(ms => { const v = core.rateVerdict(row, limit, ms); if (v.ok) row = v.row; return v.ok; });
  assert.deepEqual(tries, [true, true, false, true]);
});
