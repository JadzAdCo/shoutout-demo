/* Translate GDPR export + erasure (s3.4.032), run against a small in-memory Firestore. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const {exportTranslate, eraseTranslate} = require("./translate-privacy");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

const FV = {
  arrayRemove: v => ({__op: "arrayRemove", v}),
  delete: () => ({__op: "delete"})
};

function fakeDb(seed) {
  const docs = new Map(Object.entries(JSON.parse(JSON.stringify(seed))));
  const parentOf = p => p.split("/").slice(0, -1).join("/");
  const ref = p => ({
    id: p.split("/").pop(),
    path: p,
    collection: name => coll(`${p}/${name}`),
    get: async () => snap(p),
    delete: async () => { docs.delete(p); },
    update: async patch => {
      if (!docs.has(p)) throw new Error(`no doc ${p}`);
      const row = docs.get(p);
      for (const [k, v] of Object.entries(patch)) {
        const keys = k.split(".");
        let o = row;
        for (const part of keys.slice(0, -1)) o = o[part] = o[part] || {};
        const last = keys[keys.length - 1];
        if (v && v.__op === "delete") delete o[last];
        else if (v && v.__op === "arrayRemove") o[last] = (o[last] || []).filter(x => x !== v.v);
        else o[last] = v;
      }
    }
  });
  const snap = p => ({id: p.split("/").pop(), ref: ref(p), exists: docs.has(p), data: () => docs.get(p)});
  const coll = name => {
    const filters = [];
    const q = {
      doc: id => ref(`${name}/${id}`),
      where: (field, op, value) => { filters.push([field, op, value]); return q; },
      limit: () => q,
      get: async () => ({
        docs: [...docs.keys()]
          .filter(p => parentOf(p) === name)
          .filter(p => filters.every(([f, op, v]) => {
            const val = docs.get(p)[f];
            return op === "array-contains" ? Array.isArray(val) && val.includes(v) : val === v;
          }))
          .map(snap)
      })
    };
    return q;
  };
  return {collection: coll, docs};
}

const SEED = {
  "translateRooms/r1": {mode: "meeting", status: "open", hostUid: "host", code: "ABCDEF", memberUids: ["host", "ana", "ben"],
    members: {host: {name: "Hosta"}, ana: {name: "Ana", hearLanguage: "es", joinedAtMs: 5}, ben: {name: "Ben"}}, floorUid: "ana", createdAtMs: 1, expiresAtMs: 99},
  "translateRooms/r1/turns/t1": {speakerUid: "ana", speakerName: "Ana", transcript: "hola", translations: {en: "hello"}, createdAtMs: 6},
  "translateRooms/r1/turns/t2": {speakerUid: "ben", speakerName: "Ben", transcript: "hi", translations: {es: "hola"}, createdAtMs: 7},
  "translateRooms/r2": {mode: "p2p", status: "open", hostUid: "ana", code: "GHJKLM", memberUids: ["ana", "ben"],
    members: {ana: {name: "Ana"}, ben: {name: "Ben"}}, floorUid: "", createdAtMs: 2, expiresAtMs: 99},
  "translateRooms/r2/turns/t3": {speakerUid: "ana", transcript: "yo", createdAtMs: 8},
  "translateRooms/r3": {mode: "p2p", status: "open", hostUid: "ben", code: "NPQRST", memberUids: ["ben", "cy"], members: {ben: {}, cy: {}}},
  "translateRoomCodes/GHJKLM": {roomId: "r2", expiresAtMs: 99},
  "translateRoomCodes/ABCDEF": {roomId: "r1", expiresAtMs: 99},
  "translateThrottle/ana": {windowStartMs: 1, count: 4},
  "inboxNotifications/n1": {recipientUid: "ana", createdByUid: "host", type: "translateInvite", title: "Invite", body: "Hosta invited you"},
  "inboxNotifications/n2": {recipientUid: "ben", createdByUid: "ana", type: "translateInvite", title: "Invite", body: "Ana invited you"},
  "inboxNotifications/n3": {recipientUid: "ana", type: "receipt", title: "Receipt"}
};

test("export: the patron's rooms (own row only), what they said, invites both ways, rate limit", async () => {
  const out = await exportTranslate(fakeDb(SEED), "ana");
  assert.deepEqual(out.rooms.map(r => r.roomId).sort(), ["r1", "r2"]);
  const r1 = out.rooms.find(r => r.roomId === "r1");
  assert.equal(r1.youHosted, false);
  assert.equal(r1.you.name, "Ana");
  assert.equal(JSON.stringify(r1).includes("Ben"), false, "other members' data stays out of Ana's export");
  assert.deepEqual(r1.whatYouSaid.map(t => t.transcript), ["hola"]);
  assert.equal(out.rooms.find(r => r.roomId === "r2").youHosted, true);
  assert.deepEqual(out.invitesReceived.map(i => i.id), ["n1"]);
  assert.deepEqual(out.invitesSent.map(i => i.id), ["n2"]);
  assert.deepEqual(out.rateLimit, {windowStartMs: 1, count: 4});
});

test("erase: leaves rooms, ends hosted rooms, deletes own turns, invites, throttle; leaves others alone", async () => {
  const db = fakeDb(SEED);
  const counts = await eraseTranslate(db, FV, "ana", 50);
  assert.deepEqual(counts, {roomsLeft: 1, roomsEnded: 1, turnsDeleted: 2, invitesDeleted: 2, throttleDeleted: 1});
  const r1 = db.docs.get("translateRooms/r1");
  assert.deepEqual(r1.memberUids, ["host", "ben"]);
  assert.equal(r1.members.ana, undefined);
  assert.equal(r1.floorUid, "", "floor is released");
  assert.equal(r1.status, "open");
  const r2 = db.docs.get("translateRooms/r2");
  assert.equal(r2.status, "ended");
  assert.equal(r2.members.ana, undefined, "host's own name removed too");
  assert.equal(db.docs.has("translateRoomCodes/GHJKLM"), false, "hosted room's code released");
  assert.equal(db.docs.has("translateRoomCodes/ABCDEF"), true, "other room's code untouched");
  assert.equal(db.docs.has("translateRooms/r1/turns/t1"), false);
  assert.equal(db.docs.has("translateRooms/r1/turns/t2"), true, "other people's turns stay");
  assert.equal(db.docs.has("translateRooms/r2/turns/t3"), false);
  assert.equal(db.docs.has("translateThrottle/ana"), false);
  assert.equal(db.docs.has("inboxNotifications/n1"), false);
  assert.equal(db.docs.has("inboxNotifications/n2"), false);
  assert.equal(db.docs.has("inboxNotifications/n3"), true, "non-Translate inbox rows are not this module's to delete");
  assert.ok(db.docs.has("translateRooms/r3"), "rooms the patron is not in are untouched");
});

test("erase is safe to run twice", async () => {
  const db = fakeDb(SEED);
  await eraseTranslate(db, FV, "ana");
  assert.deepEqual(await eraseTranslate(db, FV, "ana"), {roomsLeft: 0, roomsEnded: 0, turnsDeleted: 0, invitesDeleted: 0, throttleDeleted: 0});
});

test("DSAR callables wire Translate export/erase, the recipientUid inbox field, and clear the age band", () => {
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /require\("\.\/translate-privacy"\)/);
  assert.match(dsar, /bundles\.translate = await translatePrivacy\.exportTranslate\(db, uid\)/);
  assert.match(dsar, /\{name: "inboxNotifications", field: "recipientUid"\}/);
  assert.equal((dsar.match(/await eraseFeatureData\(/g) || []).length, 2, "both delete paths erase Translate data");
  assert.equal((dsar.match(/ageBand: admin\.firestore\.FieldValue\.delete\(\)/g) || []).length, 2);
});

test("Translate invites expire with their room", () => {
  const fns = read("functions/translate-functions.js");
  assert.match(fns, /type: "translateInvite"[\s\S]*expireAt: admin\.firestore\.Timestamp\.fromMillis\(Number\(room\.expiresAtMs\)/);
});
