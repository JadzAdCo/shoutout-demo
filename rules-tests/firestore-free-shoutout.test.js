"use strict";

const test = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc } = require("firebase/firestore");
const helpers = require("./helpers");

test("nobody reads or writes the free ShoutOut or guest alert records from a page", async t => {
  const env = await helpers.createEnv();
  t.after(() => env.cleanup());
  const who = helpers.contexts(env);
  for (const name of ["freeShoutoutSettings", "freeShoutoutVenues", "freeShoutoutTurns", "freeShoutoutGuestCodes", "freeShoutoutGuests",
    "freeShoutoutSends", "freeShoutoutApiCalls", "appApiClients", "guestAlertBoards", "guestAlerts"]) {
    for (const person of ["alice", "owner"]) {
      await assertFails(getDoc(doc(who[person].firestore(), name, "x")));
      await assertFails(setDoc(doc(who[person].firestore(), name, "x"), { on: true }));
    }
  }
});

test("a sender can't change a free ShoutOut, and nobody at the venue can move its queue or deletion date", async t => {
  const env = await helpers.createEnv();
  t.after(() => env.cleanup());
  const base = { submittedByUid: "alice", clubLocationId: "club-a", status: "pending", mainText: "HI", template: "blackwhite" };
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, "clubLocations", "club-a"), { adminUids: ["bob"] });
    await setDoc(doc(db, "shoutouts", "free"), { ...base, freeShoutout: true, expireAt: new Date("2027-12-30") });
    await setDoc(doc(db, "shoutouts", "paid"), base);
  });
  const who = helpers.contexts(env);
  const change = (person, id, data) => updateDoc(doc(who[person].firestore(), "shoutouts", id), data);
  await assertSucceeds(change("alice", "paid", { mainText: "HELLO" }));
  await assertFails(change("alice", "free", { mainText: "HELLO" }));
  for (const field of [{ freeShoutout: true }, { freePlay: "waiting" }, { expireAt: new Date() }]) {
    await assertFails(change("alice", "paid", field));
    await assertFails(change("bob", "paid", field));
  }
  await assertFails(change("bob", "free", { expireAt: new Date() }));
  await assertSucceeds(change("bob", "free", { status: "rejected" }));
});

test("a page can't create a free ShoutOut", async t => {
  const env = await helpers.createEnv();
  t.after(() => env.cleanup());
  const who = helpers.contexts(env);
  const row = { submittedByUid: "alice", clubLocationId: "club-a", mainText: "HI", template: "neon" };
  await assertSucceeds(setDoc(doc(who.alice.firestore(), "shoutouts", "n0"), row));
  await assertFails(setDoc(doc(who.alice.firestore(), "shoutouts", "n1"), { ...row, freeShoutout: true }));
  await assertFails(setDoc(doc(who.alice.firestore(), "shoutouts", "n2"), { ...row, freePlay: "waiting" }));
  await assertFails(setDoc(doc(who.alice.firestore(), "shoutouts", "n3"), { ...row, expireAt: new Date() }));
});
