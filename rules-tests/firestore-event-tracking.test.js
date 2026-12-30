"use strict";

// Event tracking (s3.6.067, ADR docs/adr/0054-event-tracking.md): only the switch is readable; browsers write nothing.

const { test, before, after, beforeEach } = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } = require("firebase/firestore");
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
  await seed(env, { "trackingSettings/global": { on: false }, "adControls/global": { stopped: true }, "adCampaigns/c1": { status: "active" }, "adHourly/h1": { impressions: 1 }, "adDaily/d1": { impressions: 1 }, "trackingIds/alice": { segmentId: "fq_1" }, "adClicks/c1": { uid: "alice" } });
});

test("adCampaigns, adHourly and adDaily: only Master Admin reads, no browser writes", async () => {
  for (const path of ["adCampaigns/c1", "adHourly/h1", "adDaily/d1"]) {
    for (const visitor of [who.anon, who.alice]) await assertFails(getDoc(doc(visitor.firestore(), path)));
    await assertSucceeds(getDoc(doc(who.owner.firestore(), path)));
    for (const visitor of [who.anon, who.alice, who.owner]) await assertFails(setDoc(doc(visitor.firestore(), path), { status: "active" }));
  }
});

test("trackingSettings and adControls: anyone may read the switches, no browser may change them", async () => {
  for (const name of ["trackingSettings", "adControls"]) {
    for (const visitor of [who.anon, who.alice, who.owner]) {
      const ref = doc(visitor.firestore(), `${name}/global`);
      await assertSucceeds(getDoc(ref));
      await assertFails(setDoc(ref, { on: true }));
      await assertFails(deleteDoc(ref));
    }
    await assertFails(getDoc(doc(who.anon.firestore(), `${name}/other`)));
  }
});

test("trackingIds and adClicks: closed, even to the person they are about", async () => {
  for (const visitor of [who.anon, who.alice, who.owner]) {
    const db = visitor.firestore();
    for (const path of ["trackingIds/alice", "adClicks/c1"]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), { uid: "alice" }));
      await assertFails(deleteDoc(doc(db, path)));
    }
    await assertFails(getDocs(query(collection(db, "adClicks"), where("uid", "==", "alice"))));
  }
});

test("a patron may save the answer to the tracking question", async () => {
  const db = who.alice.firestore();
  await seed(env, { "users/alice": { displayName: "Alice" } });
  await assertSucceeds(setDoc(doc(db, "users/alice"), { analyticsConsent: true, dataSharingConsent: true }, { merge: true }));
  await assertSucceeds(setDoc(doc(db, "privacyConsents/p1"), { uid: "alice", type: "trackingChoice", analyticsConsent: true, source: "question" }));
});
