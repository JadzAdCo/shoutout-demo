/* Door passes — GDPR data-subject requests (s3.5.071, ADR docs/adr/0031-guest-pass-sending.md).
 *   exportPasses(db, uid)  Art. 15/20: passes this patron holds or sent.
 *   erasePasses(db, uid)   Art. 17: delete guest passes they sent or were given, and their pass Inbox notices;
 *                          strip name and email from their own table passes and stop them working. */
"use strict";

const MAX_ROWS = 300;
const PASSES = "passes";

async function rowsFor(db, field, uid) {
  const snap = await db.collection(PASSES).where(field, "==", uid).limit(MAX_ROWS).get();
  return snap.docs;
}

async function allFor(db, uid) {
  const byId = new Map();
  for (const field of ["patronUid", "issuedByUid"]) {
    for (const doc of await rowsFor(db, field, uid)) byId.set(doc.id, doc);
  }
  return [...byId.values()];
}

async function exportPasses(db, uid) {
  // Tickets someone asked to hand on to this patron (by FloqR friend).
  const named = (await rowsFor(db, "transferRequest.friendUid", uid))
    .map(doc => ({passId: doc.id, askedToReceive: true, askedAtMs: doc.data()?.transferRequest?.askedAtMs || 0}));
  const saved = await db.collection("passGroups").doc(uid).get();
  const groups = saved.exists ? [{savedGroups: saved.data()?.groups || []}] : [];
  // s3.5.096: door check-in times kept on the patron's own orders after the pass is deleted.
  const bought = await db.collection("serviceOrders").where("ownerUid", "==", uid).limit(MAX_ROWS).get();
  const checkIns = bought.docs.filter(doc => doc.data()?.doorCheckIns)
    .map(doc => ({orderId: doc.id, doorCheckIns: doc.data().doorCheckIns}));
  return (await allFor(db, uid)).map(doc => {
    const row = {...(doc.data() || {})};
    delete row.qrTokenHash;
    delete row.shareLog;
    if (row.expireAt?.toMillis) row.expireAt = row.expireAt.toMillis();
    return {passId: doc.id, ...row};
  }).concat(named, groups, checkIns);
}

async function erasePasses(db, uid) {
  let deleted = 0;
  let anonymised = 0;
  for (const doc of await allFor(db, uid)) {
    const row = doc.data() || {};
    if (row.kind === "vipGuest") {
      await doc.ref.delete();
      deleted += 1;
    } else if (row.patronUid === uid) {
      await doc.ref.set({
        patronUid: "", guestName: "", guestPhone: "", guestEmail: "", ownerName: "", shareLog: [],
        status: "void", voidReason: "revoked", qrTokenHash: "", updatedAtMs: Date.now()
      }, {merge: true});
      anonymised += 1;
    }
  }
  for (const doc of await rowsFor(db, "transferRequest.friendUid", uid)) {
    await doc.ref.set({transferRequest: null}, {merge: true});
  }
  await db.collection("passGroups").doc(uid).delete();
  return {deleted, anonymised};
}

module.exports = {exportPasses, erasePasses};
