/**
 * Patron DSAR — export + delete fulfillment (GDPR Art. 15/17 / CCPA).
 * Design notes: .cursor/rules/design-notes-privacy-compliance-safe-rollout.mdc
 */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const auth = admin.auth();

const {isServerAdminAuth} = require("./admin-trust");
const translatePrivacy = require("./translate-privacy");
const botDeePrivacy = require("./botdee-privacy");
const sos2faPasskeys = require("./sos2fa-passkey-core");
const botDeeChatPrivacy = require("./botdee-chat-privacy");
const privacyRetention = require("./privacy-retention");
const sinemaListingPrivacy = require("./sinema-listing-privacy");
const clubAdSubscription = require("./club-ad-subscription");
const adInvoices = require("./ad-invoices");
const passesPrivacy = require("./passes-privacy");
const pageUpdatePrivacy = require("./page-update-privacy");
const messageOptOut = require("./message-optout");
const eventTracking = require("./event-tracking");
const shoutoutEvidencePrivacy = require("./shoutout-evidence-privacy");
const paymentIpPrivacy = require("./payment-ip-privacy");
const freeShoutoutPrivacy = require("./free-shoutout-privacy");
const minglPrivacy = require("./mingl-privacy");
const minglPrivate = require("./mingl-private-functions").__minglPrivateHelpers;
const minglCalls = require("./mingl-calls-functions").__minglCallHelpers;
const betaSite = require("./beta-site-functions").__betaSiteHelpers;
const dataAccess = require("./data-access-functions").__dataAccessHelpers;

/** s3.4.033: erase the patron's Translate data. Never blocks the rest of the deletion; the result goes on the ticket. */
/** s3.5.091: the hashed verified-email index entry and the verify reminders go with the account. */
async function eraseContactVerify(uid) {
  const idx = await db.collection("emailIndex").where("uid", "==", uid).limit(20).get();
  await Promise.all(idx.docs.map(d => d.ref.delete()));
  await Promise.all(idx.docs.map(d => db.collection("smsRedirectAttempts").doc(d.id).delete().catch(() => {})));
  await Promise.all(["email", "phone"].map(k => db.collection("inboxNotifications").doc(`contactVerify_${uid}_${k}`).delete().catch(() => {})));
  return {emailIndex: idx.size};
}

async function eraseFeatureData(uid) {
  const out = {};
  try {
    out.contactVerify = await eraseContactVerify(uid);
  } catch (err) {
    console.warn("eraseContactVerify", err?.message || err);
    out.contactVerify = {error: text(err?.message, 200)};
  }
  try {
    out.translate = await translatePrivacy.eraseTranslate(db, admin.firestore.FieldValue, uid);
  } catch (err) {
    console.warn("eraseTranslate", err?.message || err);
    out.translate = {error: text(err?.message, 200)};
  }
  // s3.4.044: BOT DEE "what's new" log (ADR docs/adr/0007-botdee-knowledge.md).
  try {
    out.botDee = await botDeePrivacy.eraseBotDee(db, uid);
  } catch (err) {
    console.warn("eraseBotDee", err?.message || err);
    out.botDee = {error: text(err?.message, 200)};
  }
  // s3.6.007: the BOT DEE chat itself (messages, saved history, facts, receipts).
  try {
    out.botDeeChat = await botDeeChatPrivacy.eraseBotDeeChat(db, uid);
  } catch (err) {
    console.warn("eraseBotDeeChat", err?.message || err);
    out.botDeeChat = {error: text(err?.message, 200)};
  }
  // s3.4.049: Si-nema ad network listings (ADR docs/adr/0004-sinema-ad-network-listings.md).
  try {
    out.sinemaListings = await sinemaListingPrivacy.eraseSinemaListings(db, admin.firestore.FieldValue, uid);
  } catch (err) {
    console.warn("eraseSinemaListings", err?.message || err);
    out.sinemaListings = {error: text(err?.message, 200)};
  }
  // s3.6.011: club advertising subscriptions this account pays for (ADR docs/adr/0040-club-ads.md).
  try {
    out.clubAdSubscriptions = await clubAdSubscription.eraseClubAdSubscriptions(db, uid);
  } catch (err) {
    console.warn("eraseClubAdSubscriptions", err?.message || err);
    out.clubAdSubscriptions = {error: text(err?.message, 200)};
  }
  // s3.6.014: ad invoices and the private contact of each ad (ADR docs/adr/0043-ad-invoices.md).
  try {
    out.adBilling = await adInvoices.eraseAdBilling(db, uid);
  } catch (err) {
    console.warn("eraseAdBilling", err?.message || err);
    out.adBilling = {error: text(err?.message, 200)};
  }
  // s3.5.071: door passes (ADR docs/adr/0031-guest-pass-sending.md).
  try {
    out.passes = await passesPrivacy.erasePasses(db, uid);
  } catch (err) {
    console.warn("erasePasses", err?.message || err);
    out.passes = {error: text(err?.message, 200)};
  }
  // s3.5.095: provider update forms and outreach contacts, matched by the confirmed sign-in email (ADR docs/adr/0039-provider-page-updates.md).
  try {
    out.pageUpdates = await pageUpdatePrivacy.erasePageUpdates(db, admin.auth(), uid);
  } catch (err) {
    console.warn("erasePageUpdates", err?.message || err);
    out.pageUpdates = {error: text(err?.message, 200)};
  }
  // s3.6.067: the random id used for event tracking, and ad clicks (ADR docs/adr/0054-event-tracking.md).
  try {
    out.eventTracking = await eventTracking.eraseTracking(db, uid);
  } catch (err) {
    console.warn("eraseTracking", err?.message || err);
    out.eventTracking = {error: text(err?.message, 200)};
  }
  // s3.6.055: ShoutOut evidence log (ADR docs/adr/0055-shoutout-evidence-log.md): who, words and IP go within 90 days.
  try {
    out.shoutoutEvidence = await shoutoutEvidencePrivacy.eraseEvidence(db, admin.firestore.Timestamp, uid);
  } catch (err) {
    console.warn("eraseEvidence", err?.message || err);
    out.shoutoutEvidence = {error: text(err?.message, 200)};
  }
  // s3.6.079: free ShoutOuts at bars (ADR docs/adr/0059-free-shoutouts.md).
  try {
    out.freeShoutouts = await freeShoutoutPrivacy.eraseFreeShoutouts(db, uid);
  } catch (err) {
    console.warn("eraseFreeShoutouts", err?.message || err);
    out.freeShoutouts = {error: text(err?.message, 200)};
  }
  // s3.7.012: Mingl chats and Ringl Codes (ADR docs/adr/0066-mingl-messaging.md).
  try {
    out.mingl = await minglPrivacy.eraseMingl(db, {bucket: admin.storage().bucket(), Timestamp: admin.firestore.Timestamp}, uid);
  } catch (err) {
    console.warn("eraseMingl", err?.message || err);
    out.mingl = {error: text(err?.message, 200)};
  }
  // s3.7.013: devices, groups and locked backups of private Mingl chats (ADR docs/adr/0067-private-mingl-chats.md).
  try {
    out.minglPrivate = await minglPrivate.erasePrivate(uid);
  } catch (err) {
    console.warn("erasePrivate", err?.message || err);
    out.minglPrivate = {error: text(err?.message, 200)};
  }
  // s3.7.018: Mingl calls of the last day (ADR docs/adr/0070-mingl-calls.md).
  try {
    out.minglCalls = await minglCalls.eraseCalls(uid);
  } catch (err) {
    console.warn("eraseCalls", err?.message || err);
    out.minglCalls = {error: text(err?.message, 200)};
  }
  // s3.7.014: unused sign-in codes for the beta site and its copied beta row (ADR docs/adr/0068-one-beta-program.md).
  try {
    out.betaSite = await betaSite.eraseBetaSite(uid);
  } catch (err) {
    console.warn("eraseBetaSite", err?.message || err);
    out.betaSite = {error: text(err?.message, 200)};
  }
  // s3.7.015: requests to see this person's details (ADR docs/adr/0069-access-flags-and-data-access-requests.md): access ends now, record gone in 90 days.
  try {
    out.dataAccess = await dataAccess.eraseDataAccess(uid);
  } catch (err) {
    console.warn("eraseDataAccess", err?.message || err);
    out.dataAccess = {error: text(err?.message, 200)};
  }
  // s3.6.059: IP addresses used at checkout (ADR docs/adr/0056-payment-ip-and-text-approvals.md): gone within 120 days.
  try {
    out.paymentIps = await paymentIpPrivacy.erasePaymentIps(db, admin.firestore.Timestamp, uid);
  } catch (err) {
    console.warn("erasePaymentIps", err?.message || err);
    out.paymentIps = {error: text(err?.message, 200)};
  }
  // s3.7.010: Master Admin passkeys (ADR docs/adr/0065-sos2fa-passkeys.md).
  try {
    out.passkeys = await sos2faPasskeys.erasePasskeys(db, uid);
  } catch (err) {
    console.warn("erasePasskeys", err?.message || err);
    out.passkeys = {error: text(err?.message, 200)};
  }
  // s3.4.033 owner decision: receipts are tokenized and kept for the configured retention period;
  // every other Inbox row is deleted. ADR docs/adr/0002-receipt-retention-tokenization.md.
  try {
    // The result carries counts and a tokenIssued flag only. The token stays in privacyTokens (Functions-only),
    // never on the privacyConsents ticket or in the admin's browser.
    out.retention = await privacyRetention.tokenizeAccountRecords(db, admin.firestore.Timestamp, admin.firestore.FieldValue, uid);
  } catch (err) {
    console.warn("tokenizeAccountRecords", err?.message || err);
    out.retention = {error: text(err?.message, 200)};
  }
  return out;
}

/** Ticket status after erasure: "pending" (re-run with fulfillPatronDelete) while Inbox rows remain or a step failed. */
function ticketStatus(erased = {}) {
  const r = erased.retention || {};
  if (r.more || r.error || erased.translate?.error || erased.botDee?.error || erased.sinemaListings?.error || erased.clubAdSubscriptions?.error || erased.adBilling?.error || erased.passes?.error || erased.shoutoutEvidence?.error || erased.eventTracking?.error || erased.freeShoutouts?.error || erased.mingl?.error || erased.minglPrivate?.error || erased.minglCalls?.error || erased.betaSite?.error || erased.dataAccess?.error || erased.paymentIps?.error || erased.passkeys?.error) {
    return {status: "pending", pendingReason: r.more ? "inbox rows remain; re-run fulfillPatronDelete" : "a step failed; re-run fulfillPatronDelete"};
  }
  return {status: "completed", pendingReason: admin.firestore.FieldValue.delete(), completedAt: admin.firestore.FieldValue.serverTimestamp()};
}
const MASTER_ADMIN_EMAILS = String(process.env.FLOQR_MASTER_ADMIN_EMAILS || "bans.don@gmail.com,don.b@jadzholdings.com")
  .split(",")
  .map((x) => x.trim().toLowerCase())
  .filter(Boolean);

const EXPORT_COLLECTIONS = [
  {name: "shoutouts", field: "uid"},
  {name: "shoutouts", field: "ownerUid"},
  {name: "spotAdCampaigns", field: "publishedByUid"},
  {name: "privacyConsents", field: "uid"},
  {name: "inboxNotifications", field: "uid"},
  // s3.4.033: inbox rows are written with recipientUid (the "uid" query above matched none of them).
  {name: "inboxNotifications", field: "recipientUid"},
  {name: "scheduleShifts", field: "assigneeUid"},
  {name: "minglGists", field: "authorUid"}
];

function text(value, max = 240) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function isMasterAdmin(authContext = {}) {
  return isServerAdminAuth(authContext);
}

async function queryByUid(collection, field, uid, limit = 80) {
  try {
    const snap = await db.collection(collection).where(field, "==", uid).limit(limit).get();
    return snap.docs.map((doc) => ({id: doc.id, ...doc.data()}));
  } catch (err) {
    return [{_queryError: text(err?.message, 200), collection, field}];
  }
}

function stripSensitive(profile = {}) {
  const copy = {...profile};
  delete copy.masterAdmin;
  delete copy.stripeCustomerId;
  return copy;
}

exports.exportPatronData = onCall({
  region: "us-central1",
  timeoutSeconds: 60,
  memory: "512MiB"
}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const uid = request.auth.uid;
  const userSnap = await db.collection("users").doc(uid).get();
  const profile = userSnap.exists ? stripSensitive(userSnap.data() || {}) : {};

  const bundles = {};
  for (const row of EXPORT_COLLECTIONS) {
    const key = `${row.name}:${row.field}`;
    const rows = await queryByUid(row.name, row.field, uid);
    bundles[key] = (bundles[key] || []).concat(rows);
  }
  // s3.4.033: Translate rooms, what the patron said, invites, rate-limit counter (ADR docs/adr/0001-translate.md).
  try {
    bundles.translate = await translatePrivacy.exportTranslate(db, uid);
  } catch (err) {
    bundles.translate = {_queryError: text(err?.message, 200)};
  }
  try {
    bundles.passkeys = await sos2faPasskeys.exportPasskeys(db, uid);
  } catch (err) {
    bundles.passkeys = {_queryError: text(err?.message, 200)};
  }
  // s3.5.071: door passes the patron holds or sent (ADR docs/adr/0031-guest-pass-sending.md).
  try {
    bundles.passes = await passesPrivacy.exportPasses(db, uid);
  } catch (err) {
    bundles.passes = {_queryError: text(err?.message, 200)};
  }
  // s3.5.095: provider update forms and outreach contacts (ADR docs/adr/0039-provider-page-updates.md).
  try {
    bundles.pageUpdates = await pageUpdatePrivacy.exportPageUpdates(db, admin.auth(), uid);
  } catch (err) {
    bundles.pageUpdates = {_queryError: text(err?.message, 200)};
  }
  // s3.4.044: when the patron last asked BOT DEE "what's new" (ADR docs/adr/0007-botdee-knowledge.md).
  try {
    bundles.botDee = await botDeePrivacy.exportBotDee(db, uid);
  } catch (err) {
    bundles.botDee = {_queryError: text(err?.message, 200)};
  }
  // s3.6.007: the BOT DEE chat itself.
  try {
    bundles.botDeeChat = await botDeeChatPrivacy.exportBotDeeChat(db, uid);
  } catch (err) {
    bundles.botDeeChat = {_queryError: text(err?.message, 200)};
  }
  // s3.4.049: Si-nema ad network listings and their private record (ADR docs/adr/0004-sinema-ad-network-listings.md).
  try {
    bundles.sinemaListings = await sinemaListingPrivacy.exportSinemaListings(db, uid);
  } catch (err) {
    bundles.sinemaListings = {_queryError: text(err?.message, 200)};
  }
  try {
    bundles.clubAdSubscriptions = await clubAdSubscription.exportClubAdSubscriptions(db, uid);
  } catch (err) {
    bundles.clubAdSubscriptions = {_queryError: text(err?.message, 200)};
  }
  try {
    bundles.adBilling = await adInvoices.exportAdBilling(db, uid);
  } catch (err) {
    bundles.adBilling = {_queryError: text(err?.message, 200)};
  }

  // s3.6.055: what the ShoutOut evidence log holds about the patron (ADR docs/adr/0055-shoutout-evidence-log.md).
  try {
    bundles.shoutoutEvidence = await shoutoutEvidencePrivacy.exportEvidence(db, uid);
  } catch (err) {
    bundles.shoutoutEvidence = {_queryError: text(err?.message, 200)};
  }
  // s3.6.079: free ShoutOuts at bars (ADR docs/adr/0059-free-shoutouts.md).
  try {
    bundles.freeShoutouts = await freeShoutoutPrivacy.exportFreeShoutouts(db, uid);
  } catch (err) {
    bundles.freeShoutouts = {_queryError: text(err?.message, 200)};
  }
  // s3.7.012: Mingl chats and Ringl Codes (ADR docs/adr/0066-mingl-messaging.md).
  try {
    bundles.mingl = await minglPrivacy.exportMingl(db, uid);
  } catch (err) {
    bundles.mingl = {_queryError: text(err?.message, 200)};
  }
  // s3.7.013: private Mingl chats (ADR docs/adr/0067-private-mingl-chats.md).
  try {
    bundles.minglPrivate = await minglPrivate.exportPrivate(uid);
  } catch (err) {
    bundles.minglPrivate = {_queryError: text(err?.message, 200)};
  }
  // s3.7.018: Mingl calls (ADR docs/adr/0070-mingl-calls.md).
  try {
    bundles.minglCalls = await minglCalls.exportCalls(uid);
  } catch (err) {
    bundles.minglCalls = {_queryError: text(err?.message, 200)};
  }
  // s3.7.014: whether the patron is on the beta list (ADR docs/adr/0068-one-beta-program.md).
  try {
    bundles.betaSite = await betaSite.exportBetaSite(uid);
  } catch (err) {
    bundles.betaSite = {_queryError: text(err?.message, 200)};
  }
  // s3.7.015: who asked to see these details, the answer and each opening (ADR docs/adr/0069-access-flags-and-data-access-requests.md).
  try {
    bundles.dataAccess = await dataAccess.exportDataAccess(uid);
  } catch (err) {
    bundles.dataAccess = {_queryError: text(err?.message, 200)};
  }
  // s3.6.059: the IP address and browser used at each checkout (ADR docs/adr/0056-payment-ip-and-text-approvals.md).
  try {
    bundles.paymentIps = await paymentIpPrivacy.exportPaymentIps(db, uid);
  } catch (err) {
    bundles.paymentIps = {_queryError: text(err?.message, 200)};
  }

  // s3.6.038: whether this email or phone said stop (ADR docs/adr/0048-message-opt-outs.md).
  try {
    bundles.messageStops = await messageOptOut.exportStops(db, {email: request.auth.token?.email || profile.email, phone: profile.phoneNumber || profile.phone});
  } catch (err) {
    bundles.messageStops = {_queryError: text(err?.message, 200)};
  }

  // s3.6.067: event tracking (ADR docs/adr/0054-event-tracking.md).
  try {
    bundles.eventTracking = await eventTracking.exportTracking(db, uid);
  } catch (err) {
    bundles.eventTracking = {_queryError: text(err?.message, 200)};
  }

  await db.collection("privacyConsents").add({
    uid,
    email: text(request.auth.token?.email, 200),
    type: "exportRequest",
    status: "completed",
    completedAt: admin.firestore.FieldValue.serverTimestamp(),
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  return {
    exportedAt: new Date().toISOString(),
    uid,
    profile,
    bundles,
    notice: "Export includes profile plus related collections available to the server. Some indexes may omit rows if a composite index is missing."
  };
});

exports.requestPatronDelete = onCall({
  region: "us-central1",
  timeoutSeconds: 120,
  memory: "512MiB"
}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const uid = request.auth.uid;
  const email = text(request.auth.token?.email, 200).toLowerCase();
  const confirm = text(request.data?.confirm, 40).toLowerCase();
  if (confirm !== "delete") {
    throw new HttpsError("invalid-argument", "Pass confirm:\"delete\" to erase this account.");
  }

  const ticketRef = await db.collection("privacyConsents").add({
    uid,
    email,
    type: "deleteRequest",
    status: "processing",
    requestedAt: admin.firestore.FieldValue.serverTimestamp(),
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  const anon = {
    displayName: "Deleted user",
    fullName: "Deleted user",
    email: "",
    phoneNumber: "",
    phone: "",
    photoURL: "",
    profilePhotoUrl: "",
    deletedAt: admin.firestore.FieldValue.serverTimestamp(),
    deletionTicketId: ticketRef.id,
    marketingConsent: false,
    // The hashed stop in messageOptOuts stays, so a deleted account is not written to again.
    ...Object.fromEntries([...Object.values(messageOptOut.CHOICE), "marketingEmailAt"].map(field => [field, admin.firestore.FieldValue.delete()])),
    analyticsConsent: false,
    dataSharingConsent: false,
    doNotSellOrShare: true,
    notifyEmail: false,
    notifySms: false,
    publicMinglDatapoints: [],
    botDeeChatContext: false,
    botDeeChatShared: false,
    profileCompleted: false,
    ageBand: admin.firestore.FieldValue.delete(),
    ageYears: admin.firestore.FieldValue.delete(),
    ageBandSetAtMs: admin.firestore.FieldValue.delete(),
    ageReview: admin.firestore.FieldValue.delete(),
    residenceCountry: admin.firestore.FieldValue.delete(),
    residenceConfirmedAtMs: admin.firestore.FieldValue.delete(),
    emailVerified: admin.firestore.FieldValue.delete(),
    emailVerifiedAtMs: admin.firestore.FieldValue.delete(),
    phoneVerified: admin.firestore.FieldValue.delete(),
    phoneVerifiedAtMs: admin.firestore.FieldValue.delete(),
    contactRemindedAtMs: admin.firestore.FieldValue.delete()
  };
  await db.collection("users").doc(uid).set(anon, {merge: true});
  const erased = await eraseFeatureData(uid);

  // Soft-clear own spot ads and pending consents list kept for audit.
  try {
    const ads = await db.collection("spotAdCampaigns").where("publishedByUid", "==", uid).limit(40).get();
    const batch = db.batch();
    ads.docs.forEach((doc) => {
      batch.set(doc.ref, {
        status: "deleted",
        title: "Deleted",
        body: "",
        htmlBody: "",
        image: "",
        imageUrl: "",
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      }, {merge: true});
    });
    await batch.commit();
  } catch (err) {
    console.warn("spotAdCampaigns clear", err?.message || err);
  }

  try {
    await auth.updateUser(uid, {
      displayName: "Deleted user",
      photoURL: null,
      disabled: true
    });
    try {
      await auth.deleteUser(uid);
    } catch (err) {
      console.warn("auth.deleteUser", err?.message || err);
    }
  } catch (err) {
    console.warn("auth update/disable", err?.message || err);
  }

  await ticketRef.set({
    ...ticketStatus(erased),
    lastRunAt: admin.firestore.FieldValue.serverTimestamp(),
    fulfilledBy: "requestPatronDelete",
    erased
  }, {merge: true});

  return {
    ok: true,
    ticketId: ticketRef.id,
    status: ticketStatus(erased).status,
    message: "Account data anonymized and Auth user disabled/deleted where permitted."
  };
});

/** The erasure itself, for one account. Used by fulfillPatronDelete and by the beta site's daily check. */
async function eraseAccount(uid) {
  await db.collection("users").doc(uid).set({
    displayName: "Deleted user",
    fullName: "Deleted user",
    email: "",
    phoneNumber: "",
    deletedAt: admin.firestore.FieldValue.serverTimestamp(),
    marketingConsent: false,
    // The hashed stop in messageOptOuts stays, so a deleted account is not written to again.
    ...Object.fromEntries([...Object.values(messageOptOut.CHOICE), "marketingEmailAt"].map(field => [field, admin.firestore.FieldValue.delete()])),
    analyticsConsent: false,
    dataSharingConsent: false,
    doNotSellOrShare: true,
    publicMinglDatapoints: [],
    botDeeChatContext: false,
    botDeeChatShared: false,
    ageBand: admin.firestore.FieldValue.delete(),
    ageYears: admin.firestore.FieldValue.delete(),
    ageBandSetAtMs: admin.firestore.FieldValue.delete(),
    ageReview: admin.firestore.FieldValue.delete(),
    residenceCountry: admin.firestore.FieldValue.delete(),
    residenceConfirmedAtMs: admin.firestore.FieldValue.delete(),
    emailVerified: admin.firestore.FieldValue.delete(),
    emailVerifiedAtMs: admin.firestore.FieldValue.delete(),
    phoneVerified: admin.firestore.FieldValue.delete(),
    phoneVerifiedAtMs: admin.firestore.FieldValue.delete(),
    contactRemindedAtMs: admin.firestore.FieldValue.delete()
  }, {merge: true});
  const erased = await eraseFeatureData(uid);

  try {
    await auth.deleteUser(uid);
  } catch (err) {
    try {
      await auth.updateUser(uid, {disabled: true, displayName: "Deleted user"});
    } catch (err2) {
      console.warn("fulfillPatronDelete auth", err2?.message || err2);
    }
  }
  return {erased, complete: ticketStatus(erased).status === "completed"};
}

/** Master Admin can re-run fulfillment for stuck pending tickets. */
exports.fulfillPatronDelete = onCall({
  region: "us-central1",
  timeoutSeconds: 120,
  memory: "512MiB"
}, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isMasterAdmin(request.auth)) {
    throw new HttpsError("permission-denied", "Master Admin required.");
  }
  const ticketId = text(request.data?.ticketId, 120);
  const uid = text(request.data?.uid, 160);
  if (!ticketId && !uid) throw new HttpsError("invalid-argument", "ticketId or uid required.");

  let ticketRef = ticketId ? db.collection("privacyConsents").doc(ticketId) : null;
  let targetUid = uid;
  if (ticketRef) {
    const snap = await ticketRef.get();
    if (!snap.exists) throw new HttpsError("not-found", "Ticket not found.");
    targetUid = text(snap.data()?.uid, 160) || targetUid;
  }
  if (!targetUid) throw new HttpsError("invalid-argument", "uid missing.");

  const {erased} = await eraseAccount(targetUid);

  if (ticketRef) {
    await ticketRef.set({
      ...ticketStatus(erased),
      lastRunAt: admin.firestore.FieldValue.serverTimestamp(),
      fulfilledBy: text(request.auth.uid, 160),
      erased
    }, {merge: true});
  }

  return {ok: true, uid: targetUid, ticketId: ticketId || null, erased};
});

exports.__dsarHelpers = {eraseAccount};
