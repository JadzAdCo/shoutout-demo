"use strict";

const test = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } = require("firebase/firestore");
const helpers = require("./helpers");

const row = (uid, extra = {}) => ({ shoutoutId: "s1", action: "submitted", actorUid: uid, createdAt: serverTimestamp(), ...extra });

test("nobody reads or writes the evidence log from a page", async t => {
  const env = await helpers.createEnv();
  t.after(() => env.cleanup());
  const who = helpers.contexts(env);
  for (const name of ["shoutoutEvidence", "shoutoutEvidenceDetails", "shoutoutEvidenceSources", "shoutoutEvidenceHead", "paymentIpLog", "clubTextApprovals"]) {
    for (const person of ["alice", "owner"]) {
      await assertFails(getDoc(doc(who[person].firestore(), name, "e1")));
      await assertFails(setDoc(doc(who[person].firestore(), name, "e1"), { action: "approved" }));
    }
  }
});

test("ShoutOut history is added by the sender, the venue's staff or Master Admin, as themselves", async t => {
  const env = await helpers.createEnv();
  t.after(() => env.cleanup());
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), "clubLocations", "club-a"), { adminUids: ["bob"] });
    await setDoc(doc(ctx.firestore(), "shoutouts", "s1"), { submittedByUid: "alice", submittedBy: "alice@example.com", clubLocationId: "club-a" });
  });
  const who = helpers.contexts(env);
  const add = (person, data) => addDoc(collection(who[person].firestore(), "shoutoutAudit"), data);
  await assertSucceeds(add("alice", row("alice")));
  await assertSucceeds(add("bob", row("bob", { action: "approved", clubLocationId: "club-a" })));
  await assertSucceeds(add("owner", row("owner", { action: "approved" })));
  await assertFails(add("mallory", row("mallory", { action: "approved" })));
  await assertFails(add("mallory", row("alice")));
  await assertFails(add("alice", row("alice", { shoutoutId: "missing" })));
  const reset = { shoutoutId: "display-reset:club-a", action: "reset-display-to-club-default", clubLocationId: "club-a" };
  await assertSucceeds(add("bob", row("bob", reset)));
  await assertFails(add("mallory", row("mallory", reset)));
});
