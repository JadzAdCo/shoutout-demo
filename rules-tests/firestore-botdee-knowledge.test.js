"use strict";

// BOT DEE knowledge + What's New log (s3.4.034, ADR docs/adr/0003-botdee-knowledge.md).
// Both stores are Functions-only: patrons, even the patron the log is about, can neither read nor write them.

const { describe, test, before, after, beforeEach } = require("node:test");
const { assertFails } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc } = require("firebase/firestore");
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
  await seed(env, {
    "botDeeKnowledge/BOT-DEE_about": { source_en: "About BOT DEE", aboutBOTDEE_en: "About BOT DEE" },
    "botDeeWhatsNewSeen/alice": { waslastlyRequested: { botdee: { askedAtMs: 1, answeredAtMs: 2 } }, expireAtMs: 9e15 }
  });
});

describe("botDeeKnowledge", () => {
  test("patrons cannot read knowledge docs", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "botDeeKnowledge/BOT-DEE_about")));
  });
  test("patrons cannot write knowledge docs", async () => {
    await assertFails(setDoc(doc(who.alice.firestore(), "botDeeKnowledge/BOT-DEE_about"), { aboutBOTDEE_en: "x" }));
  });
});

describe("botDeeWhatsNewSeen", () => {
  test("the patron cannot read their own log (Functions-only; DSAR export gives it to them)", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "botDeeWhatsNewSeen/alice")));
  });
  test("another patron cannot read it", async () => {
    await assertFails(getDoc(doc(who.bob.firestore(), "botDeeWhatsNewSeen/alice")));
  });
  test("nobody can write it from the client", async () => {
    await assertFails(setDoc(doc(who.alice.firestore(), "botDeeWhatsNewSeen/alice"), { expireAtMs: 1 }));
  });
});
