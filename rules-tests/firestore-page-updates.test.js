"use strict";

// Provider update forms and first messages (s3.5.095, ADR docs/adr/0039-provider-page-updates.md): Functions-only.

const { describe, test, before, after, beforeEach } = require("node:test");
const { assertFails } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc } = require("firebase/firestore");
const { createEnv, contexts, seed } = require("./helpers");

const STORES = ["pageUpdateLinks", "pageUpdates", "providerContacts", "pageUpdateThrottle", "outreachSettings", "entityProfiles", "entityPages", "entityPageTargets"];
let env;
let who;

before(async () => {
  env = await createEnv();
  who = contexts(env);
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, Object.fromEntries(STORES.map(name => [`${name}/x`, { name: "Le Phare" }])));
});

describe("provider update stores", () => {
  for (const name of STORES) {
    test(`${name}: nobody reads or writes from a browser`, async () => {
      for (const visitor of [who.anon, who.alice]) {
        await assertFails(getDoc(doc(visitor.firestore(), `${name}/x`)));
        await assertFails(setDoc(doc(visitor.firestore(), `${name}/y`), { name: "x" }));
      }
    });
  }
});
