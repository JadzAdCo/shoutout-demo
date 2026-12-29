"use strict";

// Who said stop to our messages (s3.6.038, ADR docs/adr/0048-message-opt-outs.md): Functions only, so nobody can read or undo a stop.

const { test, before, after, beforeEach } = require("node:test");
const { assertFails } = require("@firebase/rules-unit-testing");
const { deleteDoc, doc, getDoc, setDoc } = require("firebase/firestore");
const { createEnv, contexts, seed } = require("./helpers");

let env;
let who;
before(async () => {
  env = await createEnv();
  who = contexts(env);
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, { "messageOptOuts/x": { channels: ["sms"] } });
});

test("messageOptOuts: closed to browsers", async () => {
  for (const visitor of [who.anon, who.alice]) {
    const ref = doc(visitor.firestore(), "messageOptOuts/x");
    await assertFails(getDoc(ref));
    await assertFails(setDoc(ref, { channels: [] }));
    await assertFails(deleteDoc(ref));
  }
});
