"use strict";

// Advertising invoices and ad contacts (s3.6.014, ADR docs/adr/0043-ad-invoices.md): the person billed reads them through a
// callable that leaves out link hashes and phone numbers, never straight from the database.

const { describe, test, before, after, beforeEach } = require("node:test");
const { assertFails } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc } = require("firebase/firestore");
const { createEnv, contexts, seed } = require("./helpers");

const STORES = ["adInvoices", "adCampaignPrivate"];
let env;
let who;

before(async () => {
  env = await createEnv();
  who = contexts(env);
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await seed(env, Object.fromEntries(STORES.map(name => [`${name}/x`, { ownerUid: "alice", intakeTokenHash: "h" }])));
});

describe("advertising billing stores", () => {
  for (const name of STORES) {
    test(`${name}: closed to browsers, the owner included`, async () => {
      for (const visitor of [who.anon, who.alice]) {
        await assertFails(getDoc(doc(visitor.firestore(), `${name}/x`)));
        await assertFails(setDoc(doc(visitor.firestore(), `${name}/y`), { ownerUid: "alice" }));
      }
    });
  }
});
