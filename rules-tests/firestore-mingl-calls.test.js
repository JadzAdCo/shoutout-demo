"use strict";
/* Mingl calls (ADR 0070): the call's two people read it, a patron reads what rings for them, and nobody writes. */
const { describe, test, before, after } = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, setDoc, deleteDoc, collection } = require("firebase/firestore");
const { createEnv, contexts, seed } = require("./helpers");

let env;
let who;
before(async () => {
  env = await createEnv();
  who = contexts(env);
  await seed(env, { "minglCalls/c1": { participants: ["alice", "bob"], state: "ringing" }, "minglCallLines/bob": { callId: "c1" } });
});
after(async () => { await env?.cleanup(); });

describe("Mingl calls", () => {
  test("only the two people read a call, and only its patron reads a line", async () => {
    await assertSucceeds(getDoc(doc(who.alice.firestore(), "minglCalls/c1")));
    await assertSucceeds(getDoc(doc(who.bob.firestore(), "minglCallLines/bob")));
    await assertSucceeds(getDoc(doc(who.alice.firestore(), "minglCallLines/alice")));
    await assertFails(getDoc(doc(who.alice.firestore(), "minglCallLines/bob")));
    for (const db of Object.entries(who).filter(([name]) => !["alice", "bob"].includes(name)).map(([, person]) => person)) {
      await assertFails(getDoc(doc(db.firestore(), "minglCalls/c1")));
      await assertFails(getDoc(doc(db.firestore(), "minglCallLines/bob")));
    }
  });
  test("no lists and no writes", async () => {
    await assertFails(getDocs(collection(who.alice.firestore(), "minglCalls")));
    await assertFails(setDoc(doc(who.alice.firestore(), "minglCalls/c1"), { participants: ["alice", "bob"] }));
    await assertFails(setDoc(doc(who.bob.firestore(), "minglCallLines/bob"), {}));
    await assertFails(deleteDoc(doc(who.bob.firestore(), "minglCallLines/bob")));
  });
});
