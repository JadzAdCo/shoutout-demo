"use strict";
/* The data access switch (ADR 0069): while it is on, a Master Admin can't read patron records straight from the database. */
const { describe, test, before, after, beforeEach } = require("node:test");
const { assertFails, assertSucceeds } = require("@firebase/rules-unit-testing");
const { doc, getDoc, getDocs, collection, query, where, limit, setDoc } = require("firebase/firestore");
const { createEnv, contexts, seed } = require("./helpers");

let env;
let who;
before(async () => { env = await createEnv(); who = contexts(env); });
after(async () => { await env?.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); });

const RECORDS = {
  "users/alice": { displayName: "Alice" }, "betaTesters/alice": { status: "active" }, "betaInvites/i1": { status: "pending" },
  "systemMailLogs/x": { to: ["a"] }, "twilioSmsLogs/x": { clubLocationId: "club1" }, "twilioWhatsAppLogs/x": { clubLocationId: "club1" }, "twilioFeatureLogs/x": { a: 1 },
  "twilioComplianceLogs/x": { a: 1 }, "paymentLedger/x": { clubLocationId: "club1" }, "serviceOrders/x": { ownerUid: "alice" }, "pickupRequests/x": { ownerUid: "alice" },
  "clubMessageDeliveries/x": { clubLocationId: "club1" }, "clubMessageInbound/x": { a: 1 }, "messages/x": { senderUid: "alice", recipientUid: "bob" },
  "privacyConsents/x": { uid: "alice" }, "friendRequests/x": { a: 1 }, "friendships/x": { a: 1 }, "notifications/x": { a: 1 },
  "inboxNotifications/x": { recipientUid: "alice" }, "passes/x": { patronUid: "alice", issuedByUid: "bob" }, "suprstrEntitlements/alice": { a: 1 },
  "aiMediaEdits/x": { uid: "alice" }, "entityFollows/x": { followerUid: "alice" }, "staffMarketingConsentLogs/x": { a: 1 }
};
const put = on => seed(env, { ...RECORDS, "clubLocations/club1": { adminUids: ["bob"] }, ...(on === undefined ? {} : { "featureServices/dataAccess": { IsFeatureEnabled: on } }) });

describe("data access switch", () => {
  for (const name of ["owner", "claimAdmin"]) {
    test(`${name}: reads as before while it is off or was never set`, async () => {
      for (const on of [undefined, 0]) {
        await env.clearFirestore();
        await put(on);
        for (const path of Object.keys(RECORDS)) await assertSucceeds(getDoc(doc(who[name].firestore(), path)));
      }
    });
    test(`${name}: no patron record opens while it is on`, async () => {
      await put(1);
      const db = who[name].firestore();
      for (const path of Object.keys(RECORDS)) {
        await assertFails(getDoc(doc(db, path)));
        await assertFails(getDocs(query(collection(db, path.split("/")[0]), limit(5))));
      }
      await assertFails(getDocs(query(collection(db, "paymentLedger"), where("clubLocationId", "==", "club1"))));
    });
  }

  test("a Master Admin can't turn it off from the browser, and keeps venue work", async () => {
    await put(1);
    const db = who.owner.firestore();
    await assertFails(setDoc(doc(db, "featureServices/dataAccess"), { IsFeatureEnabled: 0 }));
    await assertSucceeds(setDoc(doc(db, "clubLocations/club1"), { locationName: "Club" }, { merge: true }));
    await assertSucceeds(getDocs(query(collection(db, "clubAdminAssignments"), limit(5))));
    await assertSucceeds(getDocs(query(collection(db, "clubOnboardingRecords"), limit(5))));
    await assertSucceeds(getDocs(query(collection(db, "adIntakeSubmissions"), limit(5))));
  });

  test("patrons and venue admins notice nothing", async () => {
    await put(1);
    const alice = who.alice.firestore();
    for (const path of ["users/alice", "messages/x", "pickupRequests/x", "serviceOrders/x", "inboxNotifications/x", "passes/x", "privacyConsents/x", "aiMediaEdits/x"]) await assertSucceeds(getDoc(doc(alice, path)));
    await assertSucceeds(getDocs(query(collection(alice, "inboxNotifications"), where("recipientUid", "==", "alice"), limit(5))));
    await assertSucceeds(getDocs(query(collection(who.owner.firestore(), "inboxNotifications"), where("recipientUid", "==", "owner"), limit(5))));
    const bob = who.bob.firestore();
    for (const path of ["paymentLedger/x", "twilioSmsLogs/x", "clubMessageDeliveries/x"]) await assertSucceeds(getDoc(doc(bob, path)));
    await assertFails(getDoc(doc(bob, "users/alice")));
  });
});
