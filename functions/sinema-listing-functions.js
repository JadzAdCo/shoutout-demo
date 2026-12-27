/* Si-nema ad network listings: save each step (strict order), pay, FloqMedia review.
   Pure rules live in sinema-listing-core.js. Records are Functions-write only.
   ADR: docs/adr/0004-sinema-ad-network-listings.md. Doc: docs/SINEMA-AD-NETWORK.md. */
"use strict";

const admin = require("firebase-admin");
const crypto = require("crypto");
const Stripe = require("stripe");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const core = require("./sinema-listing-core");
const adTerms = require("./ad-service-terms");
const { idOf, latestPaymentIntent } = require("./ad-invoices");
const { invoiceNumberFor } = require("./ad-core");
const { isServerAdminAuth } = require("./admin-trust");
const { assertSos2faSession } = require("./sos2fa-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const FieldValue = admin.firestore.FieldValue;
const Timestamp = admin.firestore.Timestamp;

const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
const STRIPE_API_VERSION = "2026-06-24.dahlia";
const CALL = { region: "us-central1", timeoutSeconds: 60, memory: "512MiB" };
const C = Object.freeze({
  listings: "sinemaAdListings",
  priv: "sinemaAdListingPrivate",
  stencils: "sinemaStencils",
  orders: "serviceOrders",
  audit: "adAuditLogs"
});
const ID = /^[A-Za-z0-9_-]{6,80}$/;
const text = core.text;

/* ---------- helpers ---------- */

function adHelpers() {
  return require("./ad-functions").__adHelpers;
}

function featureAccess() {
  return require("./feature-services-functions").__featureServiceHelpers;
}

function requireAuth(request) {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in required.");
  return request.auth;
}

async function assertSinema(auth, request) {
  const ok = await featureAccess().assertFeatureAccess(auth, "sinema", request);
  if (!ok) throw new HttpsError("permission-denied", "Si-nema is in beta. Ask FloqMedia for beta access.");
}

function emailOf(auth) {
  return text(auth?.token?.email, 200).toLowerCase();
}

function stripeClient() {
  let key = "";
  try { key = String(STRIPE_SECRET_KEY.value() || ""); } catch (_) { /* not bound */ }
  key = key || String(process.env.STRIPE_SECRET_KEY || "");
  if (!key) throw new HttpsError("failed-precondition", "Stripe checkout is not configured.");
  return new Stripe(key, { apiVersion: STRIPE_API_VERSION, maxNetworkRetries: 2, timeout: 20000 });
}

function expireAtFor(listing, nowMs = Date.now()) {
  return Timestamp.fromMillis(core.retentionExpiresAtMs(listing, nowMs));
}

function invalid(result) {
  const fields = (result.errors || []).map((e) => `${e.field} (${e.code})`).join(", ");
  const message = result.reason === "invalid_input"
    ? `Complete the required fields: ${fields}.`
    : String(result.reason || "Request refused.").startsWith("step_out_of_order:")
      ? `Finish the "${result.reason.split(":")[1]}" step first.`
      : String(result.reason || "Request refused.");
  return new HttpsError("failed-precondition", message, { reason: result.reason, errors: result.errors || [] });
}

async function audit(eventType, { request = null, listingId = "", reason = "", detail = null, actorUid = "" } = {}) {
  try {
    await db.collection(C.audit).add({
      eventType: text(eventType, 80),
      outcome: "success",
      actorUid: text(actorUid || request?.auth?.uid, 128),
      actorEmail: emailOf(request?.auth),
      campaignId: text(listingId, 160),
      reason: text(reason, 500),
      detail: detail || null,
      createdAtMs: Date.now(),
      createdAtIso: new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("sinema listing audit failed", error?.message || error);
  }
}

async function notify(recipientUid, { type, title, body, listingId, link }) {
  if (!recipientUid) return;
  await db.collection("inboxNotifications").add({
    recipientUid,
    type,
    title: text(title, 120),
    body: text(body, 1000),
    campaignId: text(listingId, 160),
    link: text(link, 500),
    read: false,
    createdAt: FieldValue.serverTimestamp()
  }).catch((error) => console.warn("sinema listing inbox failed", error?.message || error));
}

async function notifyAdmins(payload) {
  const uids = await adHelpers().masterAdminUids();
  await Promise.all(uids.map((uid) => notify(uid, payload)));
}

async function loadOwned(listingId, uid) {
  const id = text(listingId, 80);
  if (!ID.test(id)) throw new HttpsError("invalid-argument", "listingId is required.");
  const ref = db.collection(C.listings).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
  const listing = snap.data() || {};
  if (listing.ownerUid !== uid) throw new HttpsError("permission-denied", "Not your listing.");
  return { id, ref, listing };
}

async function ownedStencilTags(uid) {
  const snap = await db.collection(C.stencils).where("ownerFloqrSubject", "==", uid).limit(200).get();
  return snap.docs.map((d) => text(d.data()?.tag, 40)).filter(Boolean);
}

/** Paths stored by earlier steps were verified when they were saved; new paths are verified now. */
async function mediaContext(uid, listing, step, input) {
  const media = {};
  const stored = listing.data || {};
  if (stored.stencil?.logoPath) media[stored.stencil.logoPath] = { ok: true, kind: "image" };
  for (const p of stored.stencil?.assetPaths || []) media[p] = { ok: true, kind: "image" };
  if (stored.creative?.mediaPath) media[stored.creative.mediaPath] = { ok: true, kind: stored.creative.mediaKind, durationSeconds: stored.creative.durationSeconds };
  const fresh = [];
  if (step === "stencil" && input?.source === "brand_kit") fresh.push(input.logoPath, ...(Array.isArray(input.assetPaths) ? input.assetPaths : []));
  if (step === "creative") fresh.push(input?.mediaPath);
  for (const raw of fresh.slice(0, 13)) {
    const path = text(raw, 300);
    if (!path || media[path]) continue;
    try {
      const checked = await adHelpers().verifyUploadedMedia(path, uid);
      media[path] = { ok: true, kind: checked.kind, durationSeconds: checked.durationSeconds || 0 };
    } catch (_) {
      media[path] = { ok: false };
    }
  }
  return media;
}

async function stepContext(auth, listing, step, input) {
  const ctx = {};
  if (step === "identity" || (listing.completedSteps || []).includes("identity")) {
    const posting = await adHelpers().postingContext(auth);
    ctx.posterKeys = posting.identities.map((i) => i.key);
    ctx.posterLabels = Object.fromEntries(posting.identities.map((i) => [i.key, i.label]));
  }
  ctx.ownedStencilTags = await ownedStencilTags(auth.uid);
  ctx.media = await mediaContext(auth.uid, listing, step, input);
  return ctx;
}


/** The Stripe Checkout session of the listing's current order, or null when there is none to check. */
async function currentSession(listing) {
  if (!listing.serviceOrderId) return null;
  const order = (await db.collection(C.orders).doc(listing.serviceOrderId).get()).data() || {};
  if (!order.stripeCheckoutSessionId) return null;
  const session = await stripeClient().checkout.sessions.retrieve(order.stripeCheckoutSessionId);
  return { id: session.id, status: text(session.status, 20), url: session.url || "" };
}

/** Refund a payment that arrived for a listing that is not waiting for it (cancelled, already paid under another order...). */
async function refundStrayPayment(listingId, orderId, session = {}) {
  const stripe = stripeClient();
  const out = { status: "manual-review" };
  try {
    const subscriptionId = idOf(session?.subscription);
    if (subscriptionId) {
      await stripe.subscriptions.cancel(subscriptionId);
      const paymentIntent = await latestPaymentIntent(stripe, subscriptionId);
      if (paymentIntent) {
        const r = await stripe.refunds.create(
          { payment_intent: paymentIntent, metadata: { listingId, orderId, reason: "sinema-listing-stray-payment" } },
          { idempotencyKey: `floqr-sinema-listing-stray-refund-${orderId}` }
        );
        out.status = r.status;
        out.refundId = r.id;
      }
    }
  } catch (error) {
    out.status = "failed";
    out.error = text(error?.message, 200);
  }
  return out;
}

/* ---------- patron (business / advertiser) callables ---------- */

exports.sinemaListingCatalog = onCall(CALL, async (request) => {
  const auth = requireAuth(request);
  await assertSinema(auth, request);
  const posting = await adHelpers().postingContext(auth);
  return {
    catalog: core.catalog(),
    identities: posting.identities.map((i) => ({ key: i.key, label: i.label, posterType: i.posterType })),
    stencilTags: await ownedStencilTags(auth.uid)
  };
});

exports.sinemaListingSave = onCall(CALL, async (request) => {
  const auth = requireAuth(request);
  await assertSinema(auth, request);
  const step = text(request.data?.step, 30);
  const input = request.data?.input || {};
  const nowMs = Date.now();
  let id = text(request.data?.listingId, 80);
  let ref;
  let listing;
  let created = false;
  if (id) {
    ({ ref, listing } = await loadOwned(id, auth.uid));
  } else {
    const made = core.newListing({ kind: text(request.data?.kind, 20), ownerUid: auth.uid, nowMs });
    if (!made.ok) throw new HttpsError("invalid-argument", "Choose a listing type: business or surface.");
    ref = db.collection(C.listings).doc();
    id = ref.id;
    listing = made.listing;
    created = true;
  }
  const ctx = await stepContext(auth, listing, step, input);
  const result = core.saveStep(listing, step, input, ctx, nowMs);
  if (!result.ok) throw invalid(result);
  const next = result.listing;
  const posterLabel = ctx.posterLabels?.[next.data.identity?.posterKey] || "";
  const expireAt = expireAtFor(next, nowMs);
  // Write only what a step changes, and only while the listing is still a draft (a webhook may have moved it).
  const stepFields = { data: next.data, completedSteps: next.completedSteps, workflowStep: next.workflowStep, readyForCheckout: next.readyForCheckout, quote: next.quote, updatedAtMs: next.updatedAtMs, posterLabel, expireAt };
  if (created) {
    await ref.set({ ...next, posterLabel, expireAt, createdAt: FieldValue.serverTimestamp() });
  } else {
    await db.runTransaction(async (tx) => {
      const fresh = (await tx.get(ref)).data() || {};
      if (fresh.status !== "draft") throw new HttpsError("failed-precondition", "This listing was submitted and can no longer be edited.");
      tx.update(ref, stepFields);
    });
  }
  await db.collection(C.priv).doc(id).set({
    listingId: id,
    ownerUid: auth.uid,
    contactEmail: emailOf(auth),
    expireAt,
    updatedAtMs: nowMs
  }, { merge: true });
  if (created) await audit("sinemaListing.created", { request, listingId: id, detail: { kind: next.kind } });
  return { listing: core.publicView(id, next) };
});

exports.sinemaListingMine = onCall(CALL, async (request) => {
  const auth = requireAuth(request);
  await assertSinema(auth, request);
  const snap = await db.collection(C.listings).where("ownerUid", "==", auth.uid).limit(100).get();
  const rows = snap.docs.map((d) => core.publicView(d.id, d.data()));
  rows.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  return { listings: rows };
});

exports.sinemaListingCheckout = onCall({ ...CALL, secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const auth = requireAuth(request);
  await assertSinema(auth, request);
  const { id, ref, listing } = await loadOwned(request.data?.listingId, auth.uid);
  // One open checkout per listing: an open session is reused, a completed one is waiting for the webhook.
  const plan = core.checkoutPlan(listing, await currentSession(listing));
  if (plan.action === "refuse") {
    if (plan.reason === "payment_processing") throw new HttpsError("failed-precondition", "Your payment was received and is being confirmed. Refresh in a minute.");
    throw invalid({ reason: plan.reason });
  }
  // Accepted before any payment (ADR 0042). noRefund marks what was bought on these terms; earlier listings keep the refund they were promised.
  const acceptance = await adTerms.requireAcceptance(db, request.data);
  await ref.set({ noRefund: 1 }, { merge: true });
  await db.collection(C.priv).doc(id).set({ adTermsAcceptance: acceptance }, { merge: true });
  if (plan.action === "reuse") return { orderId: listing.serviceOrderId, checkoutUrl: plan.url, reused: true };
  const base = adHelpers().safeReturnBase(request);
  const quote = listing.quote;
  const orderRef = db.collection(C.orders).doc();
  const nowClaimMs = Date.now();
  // Claim the listing for this order first, so two clicks cannot both open a checkout.
  await db.runTransaction(async (tx) => {
    const fresh = (await tx.get(ref)).data() || {};
    if ((fresh.serviceOrderId || "") !== (listing.serviceOrderId || "") || fresh.status !== listing.status) {
      throw new HttpsError("aborted", "Checkout is already being opened. Try again in a moment.");
    }
    const claimed = { ...fresh, status: "awaiting_payment", updatedAtMs: nowClaimMs };
    tx.set(ref, { status: "awaiting_payment", serviceOrderId: orderRef.id, paymentStatus: "unpaid", updatedAtMs: nowClaimMs, expireAt: expireAtFor(claimed, nowClaimMs) }, { merge: true });
  });
  const now = FieldValue.serverTimestamp();
  const name = listing.data.identity?.businessName || "Si-nema listing";
  await orderRef.set({
    orderType: "sinemaListing",
    invoiceNumber: invoiceNumberFor(orderRef.id, nowClaimMs),
    ownerUid: auth.uid,
    ownerEmail: emailOf(auth),
    status: "checkout-created",
    paymentStatus: "unpaid",
    currency: "usd",
    amountCents: quote.firstChargeCents,
    quantity: 1,
    itemName: `Si-nema ad network listing — ${name}`,
    description: "FloqMedia reviews every listing before it is offered to films. Payments are not refunded.",
    product: "sinemaListing",
    paymentModel: "floqr-platform",
    checkoutMode: "subscription",
    listingId: id,
    createdAt: now,
    updatedAt: now
  });
  const metadata = { orderId: orderRef.id, orderType: "sinemaListing", ownerUid: auth.uid, listingId: id };
  const params = {
    mode: "subscription",
    success_url: `${base}payment-return.html?order=${encodeURIComponent(orderRef.id)}&session_id={CHECKOUT_SESSION_ID}&kind=sinema-listing`,
    cancel_url: `${base}payment-return.html?order=${encodeURIComponent(orderRef.id)}&cancelled=1&kind=sinema-listing`,
    client_reference_id: orderRef.id,
    metadata,
    subscription_data: { metadata },
    custom_text: { submit: { message: "Payments for ads and listings are not refunded, except where the law requires it." } },
    billing_address_collection: "auto",
    customer_email: emailOf(auth) || undefined,
    line_items: quote.lines.map((line) => ({
      price_data: {
        currency: "usd",
        unit_amount: line.cents,
        ...(line.recurring ? { recurring: { interval: line.recurring } } : {}),
        product_data: { name: text(line.label, 120) }
      },
      quantity: 1
    }))
  };
  let session;
  try {
    session = await stripeClient().checkout.sessions.create(params, { idempotencyKey: `floqr-sinema-listing-${orderRef.id}` });
  } catch (error) {
    await orderRef.set({ status: "checkout-failed", checkoutErrorCode: text(error?.code || error?.type || "stripe_error", 80), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    console.error("sinema listing checkout failed", { listingId: id, code: error?.code || error?.type });
    throw new HttpsError("internal", "Stripe could not create checkout. Please try again.");
  }
  const nowMs = Date.now();
  const next = { ...listing, status: "awaiting_payment", serviceOrderId: orderRef.id, updatedAtMs: nowMs };
  await orderRef.set({ stripeCheckoutSessionId: session.id, checkoutUrl: session.url, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  await db.collection(C.priv).doc(id).set({ expireAt: expireAtFor(next, nowMs), updatedAtMs: nowMs }, { merge: true });
  await audit("sinemaListing.checkout", { request, listingId: id, detail: { orderId: orderRef.id, amountCents: quote.firstChargeCents } });
  return { orderId: orderRef.id, checkoutUrl: session.url };
});

exports.sinemaListingCancel = onCall({ ...CALL, secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const auth = requireAuth(request);
  await assertSinema(auth, request);
  const { id, ref, listing } = await loadOwned(request.data?.listingId, auth.uid);
  const nowMs = Date.now();
  if (listing.status === "draft" || listing.status === "awaiting_payment") {
    // An open Checkout session is expired first, so a cancelled listing cannot be paid later.
    const session = listing.status === "awaiting_payment" ? await currentSession(listing) : null;
    const plan = core.cancelPlan(listing, session);
    if (!plan.ok) throw new HttpsError("failed-precondition", "Your payment was received and is being confirmed.");
    if (plan.expireSession) await stripeClient().checkout.sessions.expire(session.id);
    const next = { ...listing, status: "cancelled", updatedAtMs: nowMs };
    await ref.set({ status: "cancelled", updatedAtMs: nowMs, expireAt: expireAtFor(next, nowMs) }, { merge: true });
    await db.collection(C.priv).doc(id).set({ expireAt: expireAtFor(next, nowMs), updatedAtMs: nowMs }, { merge: true });
    await audit("sinemaListing.cancelled", { request, listingId: id });
    return { ok: true, status: "cancelled" };
  }
  if (listing.status === "active") {
    const priv = (await db.collection(C.priv).doc(id).get()).data() || {};
    if (priv.stripeSubscriptionId) {
      await stripeClient().subscriptions.update(priv.stripeSubscriptionId, { cancel_at_period_end: true });
    }
    await ref.set({ cancelAtPeriodEnd: true, updatedAtMs: nowMs }, { merge: true });
    await audit("sinemaListing.cancelAtPeriodEnd", { request, listingId: id });
    return { ok: true, status: "active", cancelAtPeriodEnd: true };
  }
  throw new HttpsError("failed-precondition", "A listing under review cannot be cancelled yet.");
});

/* ---------- fulfillment (called by commerce finalizePaidOrder) ---------- */

async function fulfillSinemaListingOrder(orderId, order = {}, session = {}) {
  const listingId = text(order.listingId || session?.metadata?.listingId, 80);
  if (!listingId) throw new Error("Si-nema listing fulfillment missing listingId.");
  const ref = db.collection(C.listings).doc(listingId);
  const privRef = db.collection(C.priv).doc(listingId);
  const nowMs = Date.now();
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error(`Si-nema listing ${listingId} not found for fulfillment.`);
    const listing = snap.data() || {};
    const decision = core.fulfillmentDecision(listing, orderId);
    if (decision === "already") return { already: true, listing };
    if (decision === "stray") return { stray: true, listing };
    const status = "pending_approval";
    const next = { ...listing, status, paymentStatus: "paid", updatedAtMs: nowMs };
    tx.set(ref, { status, paymentStatus: "paid", serviceOrderId: orderId, paidAtMs: nowMs, updatedAtMs: nowMs, expireAt: expireAtFor(next, nowMs) }, { merge: true });
    tx.set(privRef, {
      stripeCheckoutSessionId: text(session?.id, 200),
      stripeSubscriptionId: idOf(session?.subscription),
      stripeCustomerId: idOf(session?.customer),
      expireAt: expireAtFor(next, nowMs),
      updatedAtMs: nowMs
    }, { merge: true });
    return { already: false, listing: next };
  });
  // Also on a repeat, in case the first try stopped after the listing was marked paid. An invoice is written once.
  if (!result.stray) {
    const business = text(result.listing.data?.identity?.businessName, 80);
    await adHelpers().recordInvoice(orderId, order, session, { listingId, accountKey: text(result.listing.data?.identity?.posterKey, 200), title: business, billToName: business, noRefund: result.listing.noRefund ? 1 : 0 });
  }
  if (result.already) return { listingId, alreadyFulfilled: true };
  if (result.stray) {
    // Paid after a cancel, or a second checkout: never attach it to the listing; cancel and refund it.
    const refund = await refundStrayPayment(listingId, orderId, session);
    await audit("sinemaListing.strayPaymentRefunded", { listingId, actorUid: text(order.ownerUid, 128), detail: { orderId, listingStatus: result.listing.status, refund } });
    if (refund.status !== "succeeded" && refund.status !== "pending") {
      await notifyAdmins({
        type: "sinemaListingRefundNeeded",
        title: "Si-nema payment needs a manual refund",
        body: `Order ${orderId} was paid for listing ${listingId}, which was not waiting for it (status ${result.listing.status}). The automatic refund did not complete (${refund.status}). Refund it in Stripe.`,
        listingId,
        link: "./master-admin.html#sinemaListingQueue"
      });
    }
    return { listingId, strayPayment: true, refund };
  }
  await notifyAdmins({
    type: "sinemaListingPending",
    title: "Si-nema listing awaiting review",
    body: `${result.listing.data?.identity?.businessName || "A business"} paid for a Si-nema ${result.listing.kind} listing. Review it in Master Admin → Ad Management.`,
    listingId,
    link: "./master-admin.html#sinemaListingQueue"
  });
  await audit("sinemaListing.paid", { listingId, actorUid: text(order.ownerUid, 128), detail: { orderId } });
  return { listingId, alreadyFulfilled: false };
}

/** Stripe subscription updated / deleted: an ended listing stops being offered to films. */
async function syncSinemaListingSubscription(subscription = {}) {
  const listingId = text(subscription?.metadata?.listingId, 80);
  if (!ID.test(listingId)) return { skipped: true };
  const ref = db.collection(C.listings).doc(listingId);
  const snap = await ref.get();
  if (!snap.exists) return { skipped: true };
  const listing = snap.data() || {};
  const nowMs = Date.now();
  const stripeStatus = text(subscription.status, 40);
  const patch = { subscriptionStatus: stripeStatus, cancelAtPeriodEnd: subscription.cancel_at_period_end === true, updatedAtMs: nowMs };
  if (stripeStatus === "canceled" && ["active", "pending_approval"].includes(listing.status)) patch.status = "expired";
  const next = { ...listing, ...patch };
  patch.expireAt = expireAtFor(next, nowMs);
  await ref.set(patch, { merge: true });
  await db.collection(C.priv).doc(listingId).set({ expireAt: patch.expireAt, updatedAtMs: nowMs }, { merge: true });
  if (patch.status === "expired") await audit("sinemaListing.expired", { listingId, detail: { stripeStatus } });
  return { listingId, status: patch.status || listing.status };
}

/* ---------- FloqMedia review (Master Admin) ---------- */

exports.sinemaListingAdminQueue = onCall(CALL, async (request) => {
  const auth = requireAuth(request);
  if (!isServerAdminAuth(auth)) throw new HttpsError("permission-denied", "Master Admin only.");
  const status = core.STATUSES.includes(request.data?.status) ? request.data.status : "pending_approval";
  const snap = await db.collection(C.listings).where("status", "==", status).limit(100).get();
  const privs = await Promise.all(snap.docs.map((d) => db.collection(C.priv).doc(d.id).get()));
  return {
    reviewChecks: core.REVIEW_CHECKS,
    listings: snap.docs.map((d, i) => ({
      ...core.publicView(d.id, d.data()),
      posterLabel: text(d.data().posterLabel, 120),
      contactEmail: text(privs[i].data()?.contactEmail, 200),
      reviewChecklist: d.data().reviewChecklist || null
    }))
  };
});

exports.sinemaListingReview = onCall({ ...CALL, secrets: [STRIPE_SECRET_KEY] }, async (request) => {
  const { email, sessionId } = await assertSos2faSession(request);
  const id = text(request.data?.listingId, 80);
  if (!ID.test(id)) throw new HttpsError("invalid-argument", "listingId is required.");
  const ref = db.collection(C.listings).doc(id);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError("not-found", "Listing not found.");
  const listing = snap.data() || {};
  const decision = text(request.data?.decision, 20);
  const nowMs = Date.now();
  if (decision === "approve") {
    const waive = request.data?.waivePayment === true;
    const verdict = core.canApproveListing(listing, request.data?.checklist || {}, { waive });
    if (!verdict.ok) throw new HttpsError("failed-precondition", verdict.reason);
    const waiveReason = waive ? core.rejectReason(request.data?.reason) : { ok: true, reason: "" };
    if (!waiveReason.ok) throw new HttpsError("invalid-argument", "Give a reason for waiving payment.");
    const next = { ...listing, status: "active", updatedAtMs: nowMs };
    const patch = {
      status: "active",
      reviewChecklist: verdict.checklist,
      approvedAtMs: nowMs,
      approvedByEmail: email,
      updatedAtMs: nowMs,
      expireAt: expireAtFor(next, nowMs),
      ...(waive ? { paymentStatus: "waived", waiveReason: waiveReason.reason } : {})
    };
    await ref.set(patch, { merge: true });
    await db.collection(C.priv).doc(id).set({ expireAt: patch.expireAt, updatedAtMs: nowMs }, { merge: true });
    await audit("sinemaListing.approved", { request, listingId: id, reason: waiveReason.reason, detail: { checklist: verdict.checklist, sos2fa: sessionId ? crypto.createHash("sha256").update(sessionId).digest("hex").slice(0, 16) : "" } });
    await notify(listing.ownerUid, {
      type: "sinemaListingApproved",
      title: "Your Si-nema listing is live",
      body: `${listing.data?.identity?.businessName || "Your listing"} can now be offered to films that match your rules.`,
      listingId: id,
      link: "./patron-portal.html?tab=ad-campaigns"
    });
    return { ok: true, status: "active" };
  }
  if (decision === "reject") {
    const why = core.rejectReason(request.data?.reason);
    if (!why.ok) throw new HttpsError("invalid-argument", why.reason);
    let refund = { status: "not-applicable" };
    if (listing.paymentStatus === "paid") {
      const priv = (await db.collection(C.priv).doc(id).get()).data() || {};
      try {
        const stripe = stripeClient();
        if (priv.stripeSubscriptionId) {
          await stripe.subscriptions.cancel(priv.stripeSubscriptionId).catch((error) => {
            if (error?.code !== "resource_missing") throw error; // already ended
          });
          const paymentIntent = listing.noRefund ? "" : await latestPaymentIntent(stripe, priv.stripeSubscriptionId);
          if (listing.noRefund) {
            refund = { status: "no-refund" };
          } else if (paymentIntent) {
            const r = await stripe.refunds.create({ payment_intent: paymentIntent, metadata: { listingId: id, reason: "sinema-listing-rejected" } }, { idempotencyKey: `floqr-sinema-listing-refund-${id}` });
            refund = { status: r.status, refundId: r.id };
          } else {
            refund = { status: "manual-review" };
          }
        } else {
          refund = { status: listing.noRefund ? "no-refund" : "manual-review" };
        }
      } catch (error) {
        // Never leave a rejected listing that is still charged every month.
        if (listing.noRefund) throw new HttpsError("internal", "Stripe could not stop this listing's monthly payment, so the listing was not rejected. Try again.");
        refund = { status: "failed", error: text(error?.message, 200) };
      }
    }
    const next = { ...listing, status: "rejected", updatedAtMs: nowMs };
    const patch = {
      status: "rejected",
      rejectReason: why.reason,
      rejectedAtMs: nowMs,
      rejectedByEmail: email,
      refundStatus: refund.status,
      ...(refund.status === "succeeded" || refund.status === "pending" ? { paymentStatus: "refunded" } : {}),
      updatedAtMs: nowMs,
      expireAt: expireAtFor(next, nowMs)
    };
    await ref.set(patch, { merge: true });
    await db.collection(C.priv).doc(id).set({ expireAt: patch.expireAt, updatedAtMs: nowMs }, { merge: true });
    await audit("sinemaListing.rejected", { request, listingId: id, reason: why.reason, detail: refund });
    await notify(listing.ownerUid, {
      type: "sinemaListingRejected",
      title: "Your Si-nema listing was not approved",
      body: `${why.reason}${patch.paymentStatus === "refunded" ? " Your payment is being refunded." : listing.noRefund && listing.paymentStatus === "paid" ? " Your subscription is stopped, so you will not be charged again." : ""}`,
      listingId: id,
      link: "./patron-portal.html?tab=ad-campaigns"
    });
    return { ok: true, status: "rejected", refund };
  }
  throw new HttpsError("invalid-argument", "decision must be approve or reject.");
});

exports.__sinemaListingHelpers = { fulfillSinemaListingOrder, syncSinemaListingSubscription };
