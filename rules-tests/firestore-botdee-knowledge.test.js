"use strict";

// BOT DEE knowledge + What's New log (s3.4.044, ADR docs/adr/0007-botdee-knowledge.md).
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
    "botDeeWhatsNewSeen/alice": { waslastlyRequested: { botdee: { askedAtMs: 1, answeredAtMs: 2 } }, expireAtMs: 9e15 },
    "botDeeFounderTold/alice": { highlightsAtMs: 1, expireAt: new Date(9e12) },
    "botDeePatronFeedback/fb1": { uid: "alice", kind: "sent", text: "The map is slow", lang: "en" },
    "botDeePatronFeedback/state_alice": { uid: "alice", kind: "state", draft: { stage: "confirm", text: "x" } },
    "botDeeNameConsents/nc1": { patronUid: "alice", name: "Amara", status: "granted" },
    "botDeeConsentProof/nc1": { patronUid: "alice", name: "Amara", statementText: "x" }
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

describe("botDeeFounderTold (s3.5.077)", () => {
  test("the patron cannot read or write their own marker (Functions-only; DSAR export gives it to them)", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "botDeeFounderTold/alice")));
    await assertFails(setDoc(doc(who.alice.firestore(), "botDeeFounderTold/alice"), { highlightsAtMs: 0 }));
  });
  test("another patron cannot read it", async () => {
    await assertFails(getDoc(doc(who.bob.firestore(), "botDeeFounderTold/alice")));
  });
});

describe("botDeePatronFeedback (s3.4.046)", () => {
  test("the patron cannot read their own sent feedback (Functions-only; DSAR export gives it to them)", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "botDeePatronFeedback/fb1")));
  });
  test("another patron cannot read it", async () => {
    await assertFails(getDoc(doc(who.bob.firestore(), "botDeePatronFeedback/fb1")));
  });
  test("nobody can write feedback or a draft from the client", async () => {
    await assertFails(setDoc(doc(who.alice.firestore(), "botDeePatronFeedback/state_alice"), { draft: null }));
    await assertFails(setDoc(doc(who.alice.firestore(), "botDeePatronFeedback/new"), { uid: "alice", text: "spam" }));
  });
});

describe("botDeeNameConsents + botDeeConsentProof (Release 2 C)", () => {
  test("the patron who asked cannot read the friend's consent or proof (Functions-only)", async () => {
    await assertFails(getDoc(doc(who.alice.firestore(), "botDeeNameConsents/nc1")));
    await assertFails(getDoc(doc(who.alice.firestore(), "botDeeConsentProof/nc1")));
  });
  test("another patron cannot read them", async () => {
    await assertFails(getDoc(doc(who.bob.firestore(), "botDeeNameConsents/nc1")));
  });
  test("nobody can create or change a consent from the client", async () => {
    await assertFails(setDoc(doc(who.alice.firestore(), "botDeeNameConsents/fake"), { patronUid: "alice", name: "Zoe", status: "granted" }));
    await assertFails(setDoc(doc(who.bob.firestore(), "botDeeConsentProof/nc1"), { statementText: "forged" }));
  });
});
