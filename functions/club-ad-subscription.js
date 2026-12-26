/* FLOQR advertising subscription for clubs (s3.6.011, ADR 0040).
   Master Admin sets a monthly and a yearly price. Both at $0: Make an ad is free for every club. With a price, a club
   subscribes by card and then makes ads without paying for each one.
   One document per club, clubAdSubscriptions/{clubId}: Functions write it, Master Admin reads it, expireAt + TTL. */
"use strict";

const {HttpsError} = require("firebase-functions/v2/https");

const COLLECTION = "clubAdSubscriptions";
const ORDER_TYPE = "clubAdSubscription";
const INTERVALS = Object.freeze(["month", "year"]);
const MIN_PRICE_CENTS = 50; // Stripe refuses a US dollar card charge under $0.50
const MAX_PRICE_CENTS = 1000000;
const DAY_MS = 86400000;
const PENDING_KEEP_MS = 30 * DAY_MS;
const ENDED_KEEP_MS = 2 * 365 * DAY_MS;
const LIVE = Object.freeze(["active", "trialing"]);

const text = (value, max = 200) => String(value == null ? "" : value).trim().slice(0, max);
const cents = value => Math.min(MAX_PRICE_CENTS, Math.max(0, Math.round(Number(value) || 0)));
const idOf = value => text(value && typeof value === "object" ? value.id : value);

function prices(settings = {}) {
  return {month: cents(settings.clubAdMonthlyCents), year: cents(settings.clubAdYearlyCents)};
}
const isFree = settings => { const p = prices(settings); return !p.month && !p.year; };
const isLive = sub => LIVE.includes(sub?.status);

/** What this club sees: free, subscribed, or the prices it can choose. */
function serviceFor(settings, sub = null, canManage = false) {
  const p = prices(settings);
  const free = isFree(settings);
  const subscribed = isLive(sub);
  return {
    free,
    subscribed,
    canPost: free || subscribed,
    canManage,
    monthlyCents: p.month,
    yearlyCents: p.year,
    ...(subscribed ? {
      interval: sub.interval,
      priceCents: Number(sub.priceCents) || 0,
      periodEndMs: Number(sub.periodEndMs) || 0,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd === true
    } : {})
  };
}

/** Master Admin's price fields. "" when they are fine. */
function priceError(settings) {
  const p = prices(settings);
  return INTERVALS.some(k => p[k] && p[k] < MIN_PRICE_CENTS) ? "A club advertising price must be $0 or at least $0.50." : "";
}

function fromStripe(subscription = {}) {
  const item = subscription.items?.data?.[0] || {};
  const periodEndMs = Number(subscription.current_period_end || item.current_period_end || 0) * 1000;
  return {
    status: text(subscription.status, 40).toLowerCase(),
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true || !!subscription.cancel_at,
    ...(periodEndMs ? {periodEndMs} : {}),
    stripeSubscriptionId: idOf(subscription.id),
    stripeCustomerId: idOf(subscription.customer)
  };
}

/** Webhooks can arrive late or out of order. Never let an old subscription, or an old event, overwrite the current state. */
function acceptsUpdate(current = {}, incoming = {}) {
  const sameSubscription = !current.stripeSubscriptionId || current.stripeSubscriptionId === incoming.stripeSubscriptionId;
  if (sameSubscription) return current.status !== "canceled" || incoming.status === "canceled" || !current.stripeSubscriptionId;
  return !isLive(current) && LIVE.includes(incoming.status);
}

const keepUntil = (row, nowMs) => new Date(Math.max(nowMs, Number(row.periodEndMs) || 0) + ENDED_KEEP_MS);

function create({db, stripeClient, safeReturnBase, emailOf, readSettings, canManageClub, writeAdAudit, notifyMasterAdmins}) {
  const refFor = clubId => db.collection(COLLECTION).doc(clubId);

  /** The club's subscription. A paid-up period that has passed is checked with Stripe, in case a webhook was missed. */
  async function load(clubId) {
    const snap = await refFor(clubId).get();
    const sub = snap.exists ? snap.data() || {} : null;
    if (!isLive(sub) || !sub.stripeSubscriptionId || Number(sub.periodEndMs) > Date.now()) return sub;
    try {
      return await apply(clubId, await stripeClient().subscriptions.retrieve(sub.stripeSubscriptionId));
    } catch (error) {
      console.warn("club ad subscription refresh failed", {clubId, code: error?.code || error?.type});
      return sub;
    }
  }

  async function apply(clubId, subscription, extra = {}) {
    const incoming = fromStripe(subscription);
    const nowMs = Date.now();
    return db.runTransaction(async tx => {
      const ref = refFor(clubId);
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() || {} : {};
      if (!acceptsUpdate(current, incoming)) return current;
      const patch = {clubId, ...incoming, ...extra, updatedAtMs: nowMs};
      patch.expireAt = keepUntil({...current, ...patch}, nowMs);
      tx.set(ref, patch, {merge: true});
      return {...current, ...patch};
    });
  }

  async function requireManager(request) {
    const auth = request.auth;
    if (!auth) throw new HttpsError("unauthenticated", "Sign in required.");
    const clubId = text(request.data?.clubId, 160);
    if (!clubId || clubId.includes("/") || !await canManageClub(clubId, auth)) {
      throw new HttpsError("permission-denied", "Only this club's admins can manage its advertising subscription.");
    }
    return {auth, clubId};
  }

  async function subscribe(request) {
    const {auth, clubId} = await requireManager(request);
    const interval = text(request.data?.interval, 10);
    const amountCents = INTERVALS.includes(interval) ? prices(await readSettings())[interval] : 0;
    if (!amountCents) throw new HttpsError("failed-precondition", "That subscription is not offered right now. Reload the page.");
    const current = await load(clubId) || {};
    if (isLive(current)) throw new HttpsError("failed-precondition", "This club already has an advertising subscription.");
    if (["past_due", "unpaid", "paused"].includes(current.status) && current.stripeSubscriptionId) {
      // Close the unpaid one first, so the club is never billed twice.
      await apply(clubId, await stripeClient().subscriptions.cancel(current.stripeSubscriptionId));
    }
    if (current.pendingSessionId) {
      const open = await stripeClient().checkout.sessions.retrieve(current.pendingSessionId).catch(() => null);
      if (open?.status === "complete") throw new HttpsError("failed-precondition", "Your payment was received and is being confirmed. Reload in a minute.");
      if (open?.status === "open") await stripeClient().checkout.sessions.expire(open.id);
    }
    const nowMs = Date.now();
    const orderRef = db.collection("serviceOrders").doc();
    // Claim the club first, so two clicks cannot open two checkouts.
    await db.runTransaction(async tx => {
      const fresh = (await tx.get(refFor(clubId))).data() || {};
      if (isLive(fresh) || (fresh.pendingOrderId || "") !== (current.pendingOrderId || "")) {
        throw new HttpsError("aborted", "Checkout is already being opened. Try again in a moment.");
      }
      tx.set(refFor(clubId), {
        clubId, pendingOrderId: orderRef.id, pendingSessionId: "", updatedAtMs: nowMs,
        ...(fresh.stripeSubscriptionId ? {} : {status: "pending", subscribedByUid: auth.uid, expireAt: new Date(nowMs + PENDING_KEEP_MS)})
      }, {merge: true});
    });
    const label = interval === "year" ? "yearly" : "monthly";
    const itemName = `FLOQR advertising subscription, ${label}`;
    await orderRef.set({
      orderType: ORDER_TYPE, ownerUid: auth.uid, ownerEmail: emailOf(auth), clubLocationId: clubId, interval,
      status: "checkout-created", paymentStatus: "unpaid", currency: "usd", amountCents, unitAmountCents: amountCents, quantity: 1,
      itemName, description: "Make club ads in Club Admin. FLOQR approves each ad before it runs.",
      product: ORDER_TYPE, paymentModel: "floqr-platform", checkoutMode: "subscription", createdAt: new Date(nowMs), updatedAt: new Date(nowMs)
    });
    const metadata = {orderId: orderRef.id, orderType: ORDER_TYPE, ownerUid: auth.uid, clubId, interval};
    const back = `${safeReturnBase(request)}payment-return.html?order=${encodeURIComponent(orderRef.id)}`;
    let session;
    try {
      session = await stripeClient().checkout.sessions.create({
        mode: "subscription",
        success_url: `${back}&session_id={CHECKOUT_SESSION_ID}&kind=club-ad-subscription`,
        cancel_url: `${back}&cancelled=1&kind=club-ad-subscription`,
        client_reference_id: orderRef.id,
        metadata,
        subscription_data: {metadata},
        billing_address_collection: "auto",
        ...(emailOf(auth) ? {customer_email: emailOf(auth)} : {}),
        line_items: [{quantity: 1, price_data: {currency: "usd", unit_amount: amountCents, recurring: {interval}, product_data: {name: itemName}}}]
      }, {idempotencyKey: `floqr-club-ad-sub-${orderRef.id}`});
    } catch (error) {
      await orderRef.set({status: "checkout-failed", checkoutErrorCode: text(error?.code || error?.type || "stripe_error", 80)}, {merge: true});
      console.error("club ad subscription checkout failed", {clubId, code: error?.code || error?.type});
      throw new HttpsError("internal", "Stripe could not open checkout. Please try again.");
    }
    await orderRef.set({stripeCheckoutSessionId: session.id, checkoutUrl: session.url}, {merge: true});
    await refFor(clubId).set({pendingSessionId: session.id}, {merge: true});
    await writeAdAudit({eventType: "clubAdSubscription.checkout", request, detail: {clubId, interval, amountCents, orderId: orderRef.id}});
    return {orderId: orderRef.id, checkoutUrl: session.url};
  }

  /** cancel:true ends it after the paid period; cancel:false keeps it going. */
  async function update(request) {
    const {clubId} = await requireManager(request);
    const cancel = request.data?.cancel === true;
    const current = await load(clubId);
    if (!isLive(current) || !current.stripeSubscriptionId) throw new HttpsError("failed-precondition", "This club has no active advertising subscription.");
    const settings = await readSettings();
    if (!cancel && isFree(settings)) throw new HttpsError("failed-precondition", "Club advertising is free now, so there is nothing to renew.");
    const next = await apply(clubId, await stripeClient().subscriptions.update(current.stripeSubscriptionId, {cancel_at_period_end: cancel}));
    await writeAdAudit({eventType: cancel ? "clubAdSubscription.cancelled" : "clubAdSubscription.kept", request, detail: {clubId}});
    return {service: serviceFor(settings, next, true)};
  }

  /** Paid checkout, from the Stripe webhook. */
  async function fulfill(orderId, order = {}, session = {}) {
    const clubId = text(order.clubLocationId || session?.metadata?.clubId, 160);
    const subscriptionId = idOf(session?.subscription);
    if (!clubId || !subscriptionId) throw new Error("Club ad subscription fulfillment is missing the club or the subscription.");
    const current = (await refFor(clubId).get()).data() || {};
    if (isLive(current) && current.stripeSubscriptionId && current.stripeSubscriptionId !== subscriptionId) {
      // A second payment for the same club: stop it renewing and ask a person to refund it.
      await stripeClient().subscriptions.cancel(subscriptionId);
      await notifyMasterAdmins({
        title: "Duplicate club advertising payment", campaignId: "", link: "./master-admin.html#adApprovalQueue",
        body: `Order ${orderId} paid for a club that already subscribes (${clubId}). The second subscription is cancelled. Refund the payment in Stripe.`
      });
      await writeAdAudit({eventType: "clubAdSubscription.duplicate", actorUid: text(order.ownerUid, 128), detail: {clubId, orderId}});
      return {clubId, duplicate: true};
    }
    await apply(clubId, await stripeClient().subscriptions.retrieve(subscriptionId), {
      interval: order.interval === "year" ? "year" : "month",
      priceCents: cents(order.amountCents),
      subscribedByUid: text(order.ownerUid, 128),
      pendingOrderId: "", pendingSessionId: ""
    });
    await writeAdAudit({eventType: "clubAdSubscription.paid", actorUid: text(order.ownerUid, 128), detail: {clubId, orderId, interval: order.interval}});
    return {clubId, duplicate: false};
  }

  /** Stripe customer.subscription.updated / deleted. */
  async function sync(subscription = {}) {
    const clubId = text(subscription?.metadata?.clubId, 160);
    if (!clubId || clubId.includes("/")) return {skipped: true};
    return apply(clubId, subscription);
  }

  /** Both prices back to $0: nobody keeps paying for a free service. Open checkouts close; subscriptions end after the paid period. */
  async function stopRenewals() {
    const snap = await db.collection(COLLECTION).limit(500).get();
    const out = {stopped: 0, failed: 0};
    for (const doc of snap.docs) {
      const sub = doc.data() || {};
      try {
        if (sub.pendingSessionId) await stripeClient().checkout.sessions.expire(sub.pendingSessionId).catch(() => {});
        if (!isLive(sub) || !sub.stripeSubscriptionId || sub.cancelAtPeriodEnd) continue;
        await apply(doc.id, await stripeClient().subscriptions.update(sub.stripeSubscriptionId, {cancel_at_period_end: true}));
        out.stopped += 1;
      } catch (error) {
        out.failed += 1;
        console.error("club ad subscription stop failed", {clubId: doc.id, code: error?.code || error?.type});
      }
    }
    return out;
  }

  return {load, subscribe, update, fulfill, sync, stopRenewals};
}

/* ---------- data-subject requests (privacy-dsar-functions.js) ---------- */

const ownRows = async (db, uid) => (await db.collection(COLLECTION).where("subscribedByUid", "==", uid).limit(200).get()).docs;

async function exportClubAdSubscriptions(db, uid) {
  return {subscriptions: (await ownRows(db, uid)).map(doc => {
    const row = doc.data() || {};
    return {
      clubId: doc.id, status: row.status || "", interval: row.interval || "", priceCents: row.priceCents || 0,
      periodEndMs: row.periodEndMs || null, cancelAtPeriodEnd: row.cancelAtPeriodEnd === true,
      stripeCustomerId: row.stripeCustomerId || "", stripeSubscriptionId: row.stripeSubscriptionId || ""
    };
  })};
}

/** Never paid: deleted. Paid: the club's billing record stays without the person; a live one is flagged so FLOQR stops the billing in Stripe. */
async function eraseClubAdSubscriptions(db, uid) {
  const out = {deleted: 0, tombstoned: 0};
  for (const doc of await ownRows(db, uid)) {
    const row = doc.data() || {};
    if (!row.stripeSubscriptionId) { await doc.ref.delete(); out.deleted += 1; continue; }
    await doc.ref.set({subscribedByUid: "", stripeCustomerId: "", cancelBillingRequired: isLive(row) && row.cancelAtPeriodEnd !== true, erasedAtMs: Date.now()}, {merge: true});
    out.tombstoned += 1;
  }
  return out;
}

module.exports = {
  COLLECTION, ORDER_TYPE, MIN_PRICE_CENTS, prices, isFree, isLive, serviceFor, priceError, fromStripe, acceptsUpdate, create,
  exportClubAdSubscriptions, eraseClubAdSubscriptions
};
