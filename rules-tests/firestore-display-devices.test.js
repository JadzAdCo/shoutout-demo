"use strict";

const test = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { collection, doc, getDoc, getDocs, limit, query, setDoc, where } = require("firebase/firestore");
const helpers = require("./helpers");

test("a signed-out board reads its own binding by id; only a Master Admin lists them", async t => {
  const env = await helpers.createEnv();
  t.after(() => env.cleanup());
  await env.withSecurityRulesDisabled(ctx =>
    setDoc(doc(ctx.firestore(), "displayDevices", "192_0_2_1"), { ip: "192.0.2.1", locationId: "club-a" }));
  const who = helpers.contexts(env);
  const anon = who.anon.firestore();
  const master = who.owner.firestore();
  await assertSucceeds(getDoc(doc(anon, "displayDevices", "192_0_2_1")));
  await assertFails(getDocs(collection(anon, "displayDevices")));
  await assertFails(getDocs(query(collection(anon, "displayDevices"), where("ip", "==", "192.0.2.1"), limit(1))));
  await assertSucceeds(getDocs(collection(master, "displayDevices")));
});
