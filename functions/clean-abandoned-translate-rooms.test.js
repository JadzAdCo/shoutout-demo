"use strict";
const fs = require("fs");
const path = require("path");
const test = require("node:test");
const assert = require("node:assert");
const {NOTIFY_AFTER_START_MS} = require("./translate-core");
const {isAbandoned, deleteIfAbandoned} = require("../scripts/clean-abandoned-translate-rooms.js");

const NOW = 1_800_000_000_000;
const MIN = 30 * 60 * 1000;
const base = {status: "open", memberUids: ["host"], turnCount: 0, createdAtMs: NOW - 60 * 60 * 1000};

function makeFakeDb(initial) {
  const docs = new Map(Object.entries(initial));
  const docRef = p => ({
    id: p.split("/").pop(),
    path: p,
    collection: sub => colRef(`${p}/${sub}`)
  });
  const colRef = prefix => {
    const query = (filters = [], lim = null) => ({
      where: (field, _op, val) => query([...filters, [field, val]], lim),
      limit: n => query(filters, n),
      get: async () => {
        const matched = [];
        for (const [k, v] of docs.entries()) {
          if (!k.startsWith(`${prefix}/`)) continue;
          if (k.slice(prefix.length + 1).includes("/")) continue;
          if (filters.every(([f, val]) => v && v[f] === val)) {
            matched.push({id: k.split("/").pop(), ref: docRef(k), data: () => v});
          }
        }
        const slice = lim != null ? matched.slice(0, lim) : matched;
        return {empty: slice.length === 0, docs: slice};
      }
    });
    return {
      doc: id => docRef(`${prefix}/${id}`),
      where: (field, op, val) => query([[field, val]]),
      limit: n => query([], n),
      get: () => query().get()
    };
  };
  return {
    docs,
    collection: name => colRef(name),
    batch: () => {
      const ops = [];
      return {
        delete: ref => ops.push(ref.path),
        commit: async () => { ops.forEach(p => docs.delete(p)); }
      };
    },
    runTransaction: async fn => {
      const pendingDeletes = [];
      const tx = {
        get: async target => {
          if (typeof target.get === "function") return target.get();
          const has = docs.has(target.path);
          return {exists: has, data: () => docs.get(target.path)};
        },
        delete: ref => pendingDeletes.push(ref.path)
      };
      const result = await fn(tx);
      pendingDeletes.forEach(p => docs.delete(p));
      return result;
    }
  };
}

test("a room nobody joined and nobody spoke in, past the minimum age, is abandoned", () => {
  assert.equal(isAbandoned(base, NOW, MIN), true);
});

test("a second member, any message, a later schedule, a closed room or a young room is never abandoned", () => {
  assert.equal(isAbandoned({...base, memberUids: ["host", "guest"]}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, turnCount: 1}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, scheduledStartMs: NOW + 1000}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, status: "ended"}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, createdAtMs: NOW - 5 * 60 * 1000}, NOW, MIN), false);
});

test("scheduled rooms stay protected until past start + NOTIFY_AFTER_START_MS and minAgeMs", () => {
  const createdEarly = NOW - 3 * 60 * 60 * 1000;
  assert.equal(isAbandoned({...base, createdAtMs: createdEarly, scheduledStartMs: NOW}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, createdAtMs: createdEarly, scheduledStartMs: NOW - 30 * 60 * 1000}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, createdAtMs: createdEarly, scheduledStartMs: NOW - NOTIFY_AFTER_START_MS}, NOW, MIN), false);
  assert.equal(isAbandoned({...base, createdAtMs: createdEarly, scheduledStartMs: NOW - NOTIFY_AFTER_START_MS - 1}, NOW, MIN), true);
  const longMin = 120 * 60 * 1000;
  assert.equal(isAbandoned({...base, createdAtMs: createdEarly, scheduledStartMs: NOW - 90 * 60 * 1000}, NOW, longMin), false);
  assert.equal(isAbandoned({...base, createdAtMs: createdEarly, scheduledStartMs: NOW - longMin}, NOW, longMin), true);
});

test("deleteIfAbandoned removes owned code and invites, but preserves a reused join code owned by another room", async () => {
  const db1 = makeFakeDb({
    "translateRooms/roomA": {...base},
    "translateRooms/roomA/translateRoomPrivate/host": {code: "ABC234"},
    "translateRoomCodes/ABC234": {roomId: "roomA"},
    "inboxNotifications/inv1": {type: "translateInvite", link: "./translate.html?invite=roomA"}
  });
  assert.equal(await deleteIfAbandoned(db1, db1.collection("translateRooms").doc("roomA"), NOW, MIN), true);
  assert.equal(db1.docs.size, 0);

  const db2 = makeFakeDb({
    "translateRooms/roomA": {...base},
    "translateRooms/roomA/translateRoomPrivate/host": {code: "ABC234"},
    "translateRoomCodes/ABC234": {roomId: "roomB"},
    "inboxNotifications/inv1": {type: "translateInvite", link: "./translate.html?invite=roomA"}
  });
  assert.equal(await deleteIfAbandoned(db2, db2.collection("translateRooms").doc("roomA"), NOW, MIN), true);
  assert.deepEqual(db2.docs.get("translateRoomCodes/ABC234"), {roomId: "roomB"});
  assert.equal(db2.docs.has("translateRooms/roomA"), false);
  assert.equal(db2.docs.has("inboxNotifications/inv1"), false);
});

test("deleteIfAbandoned skips rooms when a guest joined or a turn doc exists even with turnCount 0", async () => {
  const dbTurn = makeFakeDb({
    "translateRooms/roomA": {...base, turnCount: 0},
    "translateRooms/roomA/turns/t1": {transcript: "hello"},
    "translateRooms/roomA/translateRoomPrivate/host": {code: "ABC234"},
    "translateRoomCodes/ABC234": {roomId: "roomA"},
    "inboxNotifications/inv1": {type: "translateInvite", link: "./translate.html?invite=roomA"}
  });
  assert.equal(await deleteIfAbandoned(dbTurn, dbTurn.collection("translateRooms").doc("roomA"), NOW, MIN), false);
  assert.equal(dbTurn.docs.has("translateRooms/roomA"), true);
  assert.equal(dbTurn.docs.has("translateRooms/roomA/turns/t1"), true);
  assert.equal(dbTurn.docs.has("translateRoomCodes/ABC234"), true);
  assert.equal(dbTurn.docs.has("inboxNotifications/inv1"), true);

  const dbJoined = makeFakeDb({
    "translateRooms/roomA": {...base, memberUids: ["host", "guest"]},
    "translateRooms/roomA/translateRoomPrivate/host": {code: "ABC234"},
    "translateRoomCodes/ABC234": {roomId: "roomA"},
    "inboxNotifications/inv1": {type: "translateInvite", link: "./translate.html?invite=roomA"}
  });
  assert.equal(await deleteIfAbandoned(dbJoined, dbJoined.collection("translateRooms").doc("roomA"), NOW, MIN), false);
  assert.equal(dbJoined.docs.has("translateRooms/roomA"), true);
  assert.equal(dbJoined.docs.has("translateRoomCodes/ABC234"), true);
  assert.equal(dbJoined.docs.has("inboxNotifications/inv1"), true);
});

test("cleanup workflow installs firebase-tools so firestoreFromCli can exchange FIREBASE_TOKEN", () => {
  const yml = fs.readFileSync(path.join(__dirname, "..", ".github/workflows/clean-abandoned-translate-rooms.yml"), "utf8");
  assert.match(yml, /npm install -g firebase-tools/);
});
