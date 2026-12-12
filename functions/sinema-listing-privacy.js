/* Si-nema ad network listings — GDPR data-subject requests (s3.4.038). Called by privacy-dsar-functions.js.
 *   exportSinemaListings(db, uid)            Art. 15/20: every listing the patron created, with its private record
 *                                            (contact email, Stripe references), minus FloqMedia's internal review notes.
 *   eraseSinemaListings(db, FieldValue, uid) Art. 17: drafts, cancelled and unpaid listings are deleted with their private
 *                                            record. A listing that was paid keeps only a stripped tombstone (kind, status
 *                                            "erased", licence version, paid date, expireAt) as evidence for a payment or
 *                                            licence dispute (Art. 17(3)(e)); its name, description, rules, signer, contact
 *                                            email and owner uid are removed. Its Stripe subscription id stays on the
 *                                            private tombstone so FloqMedia can cancel billing (see ADR open items).
 * Retention backstop: both collections carry expireAt (drafts 90 days, open listings 3 years after the last change,
 * closed listings 2 years) and are deleted by Firestore TTL.
 * ADR: docs/adr/0004-sinema-ad-network-listings.md. Classification: functions/data-classification-core.js. */
"use strict";

const LISTINGS = "sinemaAdListings";
const PRIVATE = "sinemaAdListingPrivate";
const MAX_ROWS = 200;
const PAID = ["paid", "invoiced", "waived", "refunded"];

function plainTime(value) {
  if (value && typeof value.toMillis === "function") return value.toMillis();
  return value == null ? null : value;
}

async function ownedListings(db, uid) {
  const snap = await db.collection(LISTINGS).where("ownerUid", "==", uid).limit(MAX_ROWS).get();
  return snap.docs;
}

async function exportSinemaListings(db, uid) {
  const out = [];
  for (const doc of await ownedListings(db, uid)) {
    const listing = doc.data() || {};
    const privSnap = await db.collection(PRIVATE).doc(doc.id).get();
    const priv = privSnap.exists ? privSnap.data() || {} : {};
    out.push({
      listingId: doc.id,
      kind: listing.kind || "",
      status: listing.status || "",
      paymentStatus: listing.paymentStatus || "",
      data: listing.data || {},
      quote: listing.quote || null,
      rejectReason: listing.rejectReason || "",
      createdAtMs: listing.createdAtMs || null,
      updatedAtMs: listing.updatedAtMs || null,
      expireAt: plainTime(listing.expireAt),
      contactEmail: priv.contactEmail || "",
      stripeCustomerId: priv.stripeCustomerId || "",
      stripeSubscriptionId: priv.stripeSubscriptionId || ""
    });
  }
  return { listings: out };
}

async function eraseSinemaListings(db, FieldValue, uid) {
  let deleted = 0;
  let tombstoned = 0;
  for (const doc of await ownedListings(db, uid)) {
    const listing = doc.data() || {};
    const privRef = db.collection(PRIVATE).doc(doc.id);
    if (!PAID.includes(listing.paymentStatus)) {
      await Promise.all([doc.ref.delete(), privRef.delete()]);
      deleted += 1;
      continue;
    }
    await doc.ref.set({
      kind: listing.kind || "",
      status: "erased",
      paymentStatus: listing.paymentStatus,
      licenceVersion: listing.data?.licences?.version || "",
      paidAtMs: listing.paidAtMs || null,
      erasedAtMs: Date.now(),
      expireAt: listing.expireAt || null
    });
    const privSnap = await privRef.get();
    const priv = privSnap.exists ? privSnap.data() || {} : {};
    await privRef.set({
      listingId: doc.id,
      stripeSubscriptionId: priv.stripeSubscriptionId || "",
      cancelBillingRequired: !!priv.stripeSubscriptionId && listing.status === "active",
      expireAt: priv.expireAt || listing.expireAt || null,
      erasedAtMs: Date.now()
    });
    tombstoned += 1;
  }
  return { deleted, tombstoned };
}

module.exports = { exportSinemaListings, eraseSinemaListings, LISTINGS, PRIVATE };
