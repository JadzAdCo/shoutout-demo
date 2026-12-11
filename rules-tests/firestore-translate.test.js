"use strict";

// Translate beta rooms (s3.4.026, tightened s3.4.031). Rooms and turns are written by Functions only.
// A member reads the room, and only the turns spoken since they joined (late joiners don't get history).

const { describe, test, before, after, beforeEach } = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, setDoc, collection, query, where, orderBy } = require("firebase/firestore");
const { createEnv, contexts, seed } = require("./helpers");

let env;
let who;

before(async () => {
  env = await createEnv();
  who = contexts(env);
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const ROOM_ID = "room_abc123";
const ROOM_PATH = `translateRooms/${ROOM_ID}`;

const ROOM = {
  mode: "meeting",
  status: "open",
  hostUid: "alice",
  code: "ABCDEF",
  memberUids: ["alice", "bob"],
  members: {
    alice: { name: "Alice", hearLanguage: "en", joinedAtMs: 1000 },
    bob: { name: "Bob", hearLanguage: "es", joinedAtMs: 5000 }
  },
  expiresAtMs: 9e15
};

function turn(createdAtMs) {
  return { speakerUid: "alice", speakerName: "Alice", transcript: "hi", translations: { es: "hola" }, createdAtMs };
}

async function seedRoom() {
  await seed(env, {
    [ROOM_PATH]: ROOM,
    [`${ROOM_PATH}/turns/early`]: turn(2000),
    [`${ROOM_PATH}/turns/late`]: turn(6000),
    "translateRoomCodes/ABCDEF": { roomId: ROOM_ID, expiresAtMs: 9e15 },
    "translateThrottle/alice": { windowStartMs: 1, count: 1 }
  });
}

const turnsSince = (ctx, ms) =>
  query(collection(ctx.firestore(), `${ROOM_PATH}/turns`), where("createdAtMs", ">=", ms), orderBy("createdAtMs"));

describe("translateRooms", () => {
  beforeEach(() => seedRoom());

  test("a member can read the room", async () => {
    await assertSucceeds(getDoc(doc(who.bob.firestore(), ROOM_PATH)));
  });

  test("a non-member cannot read the room", async () => {
    await assertFails(getDoc(doc(who.mallory.firestore(), ROOM_PATH)));
  });

  test("nobody can write a room from the client", async () => {
    await assertFails(setDoc(doc(who.alice.firestore(), ROOM_PATH), { ...ROOM, status: "ended" }));
  });
});

describe("translateRooms/turns", () => {
  beforeEach(() => seedRoom());

  test("a member reads turns spoken since they joined", async () => {
    await assertSucceeds(getDoc(doc(who.bob.firestore(), `${ROOM_PATH}/turns/late`)));
    await assertSucceeds(getDocs(turnsSince(who.bob, 5000)));
  });

  test("a late joiner cannot read turns from before they joined", async () => {
    await assertFails(getDoc(doc(who.bob.firestore(), `${ROOM_PATH}/turns/early`)));
    await assertFails(getDocs(turnsSince(who.bob, 0)));
  });

  test("the host (joined first) reads every turn", async () => {
    await assertSucceeds(getDocs(turnsSince(who.alice, 1000)));
  });

  test("a non-member cannot read turns", async () => {
    await assertFails(getDoc(doc(who.mallory.firestore(), `${ROOM_PATH}/turns/late`)));
  });

  test("nobody can write a turn from the client", async () => {
    await assertFails(setDoc(doc(who.alice.firestore(), `${ROOM_PATH}/turns/x`), turn(7000)));
  });
});

describe("translateRoomCodes / translateThrottle", () => {
  beforeEach(() => seedRoom());

  test("join codes are Functions-only", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "translateRoomCodes/ABCDEF")));
  });

  test("throttle rows are Functions-only", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "translateThrottle/alice")));
  });
});
