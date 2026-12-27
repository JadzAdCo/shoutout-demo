/* FLOQR advertising invoices (ADR 0043): one record per payment, for single ads, monthly ads, advertising subscriptions and
   Si-nema listings. Every read goes through canView(); browsers cannot read the collection, apart from Master Admin.
   The first payment is written when checkout is fulfilled. A renewal is written when Stripe reports it (invoice.paid);
   syncRenewals() catches any that were missed.
   Classification: restricted (billing and contact data). Kept for the receipt retention period, expireAt + TTL. */
"use strict";

const crypto = require("crypto");
const {HttpsError} = require("firebase-functions/v2/https");
const core = require("./ad-core");
const {ISSUER} = require("./company-details");
const privacyRetention = require("./privacy-retention");
const {YEAR_MS} = require("./receipt-retention-core");

const COLLECTION = "adInvoices";
const PRIVATE = "adCampaignPrivate";
const DATA_CLASS = "restricted";
const DAY_MS = 86400000;
const PRIVATE_KEEP_MS = 2 * 365 * DAY_MS;
/** Stripe can take weeks to collect a failed renewal. The invoice is found by its creation date. */
const RENEWAL_LOOKBACK_MS = 45 * DAY_MS;
const ORDER_TYPES = Object.freeze(["adCampaign", "clubAdSubscription", "sinemaListing"]);
const {text} = core;

/** Stripe returns a linked record as its id or, when expanded, as the whole object. */
const idOf = value => text(value && typeof value === "object" ? value.id : value, 200);

/** The card payment of a Stripe invoice. Since 2025 Stripe lists it under payments; older versions had payment_intent. */
function paymentIntentOf(invoice = {}) {
  const paid = (invoice.payments?.data || []).find(row => row?.payment?.payment_intent);
  return idOf(paid?.payment?.payment_intent) || idOf(invoice.payment_intent);
}

const orderMetaOf = invoice => invoice?.parent?.subscription_details?.metadata || invoice?.subscription_details?.metadata || {};

function periodOf(invoice = {}) {
  const period = (invoice.lines?.data || []).map(line => line?.period).filter(p => p?.end).sort((a, b) => b.end - a.end)[0];
  return period ? {periodStartMs: Number(period.start) * 1000, periodEndMs: Number(period.end) * 1000} : {};
}

/** Latest paid invoice of a subscription, as a payment to refund. */
async function latestPaymentIntent(stripe, subscriptionId) {
  const list = await stripe.invoices.list({subscription: subscriptionId, limit: 1, expand: ["data.payments"]});
  return paymentIntentOf(list.data?.[0]);
}

/** What a viewer gets. Never the private link hash, the full phone number or delivery details. */
function publicView(inv = {}) {
  const status = core.invoiceStatus(inv);
  return {
    invoiceNumber: inv.invoiceNumber, title: inv.title || "", itemName: inv.itemName || "", amountCents: Number(inv.amountCents) || 0,
    refundedCents: Number(inv.refundedCents) || 0, currency: inv.currency || "usd", paymentMode: inv.paymentMode || "",
    paymentStatus: status, statusLabel: core.invoiceStatusLabel(inv), noRefund: inv.noRefund ? 1 : 0,
    issuer: inv.issuer || "", billToName: inv.billToName || "", billToEmail: inv.billToEmail || "", billToPhoneMasked: inv.billToPhoneMasked || "",
    contractRef: inv.contractRef || "", issuedAtMs: Number(inv.issuedAtMs) || 0, issuedAtIso: inv.issuedAtIso || "",
    dueAtMs: Number(inv.dueAtMs) || 0, paidAtMs: Number(inv.paidAtMs) || 0,
    periodStartMs: Number(inv.periodStartMs) || 0, periodEndMs: Number(inv.periodEndMs) || 0,
    paymentReference: inv.paidReference || inv.stripePaymentIntentId || ""
  };
}

function create({db, stripeClient, canManageClub, isMasterAdmin, intakeInvoice, companyByToken, writeAdAudit, send, FieldValue}) {
  const refFor = number => db.collection(COLLECTION).doc(number);
  const byField = async (field, value, limit = 500) => (value ? (await db.collection(COLLECTION).where(field, "==", value).limit(limit).get()).docs : []);

  /* ---------- writing ---------- */

  /** Writes an invoice once. The same payment arrives several times (webhook, return page, sweep); only the first one counts. */
  async function record(input) {
    const nowMs = Date.now();
    const issuedAtMs = Number(input.issuedAtMs) || nowMs;
    const policy = await privacyRetention.loadPolicy(db);
    const ref = refFor(input.invoiceNumber);
    await db.runTransaction(async tx => {
      if ((await tx.get(ref)).exists) return;
      tx.set(ref, {
        ...input,
        issuer: ISSUER,
        dataClass: DATA_CLASS,
        currency: input.currency || "usd",
        amountCents: Math.max(0, Math.round(Number(input.amountCents) || 0)),
        issuedAtMs,
        issuedAtIso: new Date(issuedAtMs).toISOString(),
        delivery: {status: "pending"},
        expireAt: new Date(issuedAtMs + policy.receiptRetentionYears * YEAR_MS),
        createdAt: FieldValue.serverTimestamp()
      });
    });
    return input.invoiceNumber;
  }

  /** The first payment of an order, from fulfilment. `extra` holds what only that product knows. */
  async function recordOrder(orderId, order = {}, session = {}, extra = {}) {
    let fromStripe = {};
    const stripeInvoiceId = idOf(session?.invoice);
    if (stripeInvoiceId) {
      try {
        const invoice = await stripeClient().invoices.retrieve(stripeInvoiceId, {expand: ["payments"]});
        fromStripe = {stripePaymentIntentId: paymentIntentOf(invoice), ...periodOf(invoice)};
      } catch (error) {
        console.warn("invoice details from Stripe failed", {orderId, code: error?.code || error?.type});
      }
    }
    return record({
      invoiceNumber: text(order.invoiceNumber, 80) || core.invoiceNumberFor(orderId),
      orderId,
      orderType: text(order.orderType, 40),
      ownerUid: text(order.ownerUid, 128),
      accountKey: "",
      title: "",
      itemName: text(order.itemName, 160),
      paymentMode: order.checkoutMode === "subscription" ? "subscription" : "payg",
      paymentStatus: "paid",
      paidAtMs: Date.now(),
      noRefund: 1,
      amountCents: Number(order.amountCents) || 0,
      billToName: text(session?.customer_details?.name, 120),
      billToEmail: text(session?.customer_details?.email || order.ownerEmail, 200),
      stripePaymentIntentId: idOf(session?.payment_intent),
      stripeInvoiceId,
      ...fromStripe,
      ...extra
    });
  }

  /** One paid renewal: the first invoice of the same order, with this payment's number, amount and period. */
  async function recordRenewal(invoice) {
    const meta = orderMetaOf(invoice);
    const number = core.invoiceNumberFor(crypto.createHash("sha256").update(invoice.id).digest("hex"), Number(invoice.created) * 1000);
    if ((await refFor(number).get()).exists) return "known";
    const docs = await byField("orderId", text(meta.orderId, 160), 50);
    const first = (docs.length ? docs : await byField("campaignId", text(meta.campaignId, 160), 50))
      .map(doc => doc.data()).sort((a, b) => a.issuedAtMs - b.issuedAtMs)[0];
    if (!first) {
      console.error("ad renewal has no first invoice", {stripeInvoiceId: invoice.id, orderId: meta.orderId || ""});
      return "skipped";
    }
    const {delivery, createdAt, expireAt, refundedCents, refundedAtMs, paidReference, erasedAtMs, ...base} = first;
    await record({
      ...base,
      invoiceNumber: number,
      paymentStatus: "paid",
      amountCents: Number(invoice.amount_paid),
      currency: text(invoice.currency, 8) || "usd",
      issuedAtMs: Number(invoice.created) * 1000,
      paidAtMs: Number(invoice.status_transitions?.paid_at || invoice.created) * 1000,
      stripeInvoiceId: invoice.id,
      stripePaymentIntentId: paymentIntentOf(invoice),
      ...periodOf(invoice)
    });
    if (first.campaignId) {
      await db.collection("spotAdCampaigns").doc(first.campaignId).set({invoiceNumber: number}, {merge: true});
      await db.collection(PRIVATE).doc(first.campaignId).set({expireAt: new Date(Date.now() + PRIVATE_KEEP_MS)}, {merge: true});
    }
    return "written";
  }

  const isRenewal = invoice => invoice?.billing_reason === "subscription_cycle" && invoice.amount_paid > 0 && ORDER_TYPES.includes(orderMetaOf(invoice).orderType);

  /** Stripe invoice.paid. The event has no payment details, so the invoice is read again. Other products' renewals are left alone. */
  async function onInvoicePaid(event = {}) {
    if (event.billing_reason !== "subscription_cycle") return "not-ours";
    const invoice = await stripeClient().invoices.retrieve(event.id, {expand: ["payments"]});
    return isRenewal(invoice) ? recordRenewal(invoice) : "not-ours";
  }

  /** Makes sure Stripe reports paid renewals to our webhook. Adds that one event and keeps every other setting. */
  async function ensureInstant() {
    const {data = []} = await stripeClient().webhookEndpoints.list({limit: 100});
    const ours = data.filter(row => /\/stripeFloqrWebhook\/?$/.test(row.url) && row.status === "enabled");
    if (!ours.length) return "no-endpoint";
    const missing = ours.filter(row => !row.enabled_events.includes("*") && !row.enabled_events.includes("invoice.paid"));
    for (const row of missing) await stripeClient().webhookEndpoints.update(row.id, {enabled_events: [...row.enabled_events, "invoice.paid"]});
    return missing.length ? "switched-on" : "on";
  }

  /** Every paid renewal of our advertising subscriptions. Repeating it is harmless. One bad row never stops the others. */
  async function syncRenewals(nowMs = Date.now()) {
    const out = {written: 0, known: 0, skipped: 0, failed: 0};
    const params = {status: "paid", created: {gte: Math.floor((nowMs - RENEWAL_LOOKBACK_MS) / 1000)}, limit: 100, expand: ["data.payments"]};
    for (let page = 0, after = ""; page < 50; page += 1) {
      const list = await stripeClient().invoices.list({...params, ...(after ? {starting_after: after} : {})});
      const rows = list.data || [];
      for (const invoice of rows) {
        if (!isRenewal(invoice)) continue;
        try {
          out[await recordRenewal(invoice)] += 1;
        } catch (error) {
          out.failed += 1;
          console.error("ad renewal invoice failed", {stripeInvoiceId: invoice.id, error: error?.message});
        }
      }
      if (!list.has_more || !rows.length) break;
      after = rows[rows.length - 1].id;
    }
    return out;
  }

  /** paid, refunded or void. Missing numbers are ignored: older ads can have none. */
  async function setStatus(number, paymentStatus, extra = {}) {
    if (!number) return false;
    const ref = refFor(number);
    if (!(await ref.get()).exists) return false;
    await ref.set({paymentStatus, ...extra, updatedAtMs: Date.now()}, {merge: true});
    return true;
  }

  /** Stripe charge.refunded: also covers a refund made by hand in Stripe. */
  async function applyRefund(charge = {}) {
    const refundedCents = Number(charge.amount_refunded) || 0;
    if (!refundedCents) return 0;
    const docs = await byField("stripePaymentIntentId", idOf(charge.payment_intent), 5);
    const full = charge.refunded === true || refundedCents >= Number(charge.amount);
    await Promise.all(docs.map(doc => setStatus(doc.id, full ? "refunded" : "partially-refunded", {refundedCents, refundedAtMs: Date.now()})));
    return docs.length;
  }

  /* ---------- access ---------- */

  /** The person billed, an admin of the club it is for, or Master Admin. A club's ad poster sees only what they paid for. */
  async function canView(inv, auth) {
    if (!auth?.uid) return false;
    if (isMasterAdmin(auth) || inv.ownerUid === auth.uid) return true;
    const [type, id] = [text(inv.accountKey || inv.posterKey, 200).split(":")[0], text(inv.accountKey || inv.posterKey, 200).split(":").slice(1).join(":")];
    return type === "club" && canManageClub(id, auth);
  }

  async function view(request) {
    const number = text(request.data?.invoiceNumber, 80);
    let inv = null;
    if (request.data?.token) {
      inv = await intakeInvoice(request.data.token);
    } else {
      if (!request.data?.companyToken && !request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
      const snap = number && !number.includes("/") ? await refFor(number).get() : null;
      inv = snap?.exists ? snap.data() : null;
      const allowed = inv && (request.data?.companyToken
        ? inv.accountKey === `company:${(await companyByToken(request.data.companyToken)).id}`
        : await canView(inv, request.auth));
      // The same answer for "does not exist" and "not yours", so numbers cannot be tried out.
      if (!allowed) throw new HttpsError("not-found", "Invoice not found.");
    }
    return publicView(inv);
  }

  async function list(request) {
    let docs;
    if (request.data?.token) {
      docs = await byField("accountKey", `company:${(await companyByToken(request.data.token)).id}`);
    } else {
      if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
      const clubId = text(request.data?.clubId, 160);
      if (clubId && await canManageClub(clubId, request.auth)) docs = await byField("accountKey", `club:${clubId}`);
      else docs = (await byField("ownerUid", request.auth.uid)).filter(doc => !clubId || doc.data().accountKey === `club:${clubId}`);
    }
    return {
      invoices: docs.map(doc => publicView(doc.data())).sort((a, b) => b.issuedAtMs - a.issuedAtMs).slice(0, 100)
        .map(({invoiceNumber, title, itemName, amountCents, currency, paymentStatus, dueAtMs, issuedAtMs}) => ({invoiceNumber, title, itemName, amountCents, currency, paymentStatus, dueAtMs, issuedAtMs}))
    };
  }

  /* ---------- delivery ---------- */

  /** Sends the invoice by email, text (ads that came in by text) and FLOQR Inbox. A repeated trigger does not send twice. */
  async function deliver(number, {again = false} = {}) {
    const ref = refFor(number);
    const inv = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      const row = snap.exists ? snap.data() : null;
      if (!row || (!again && row.delivery?.status !== "pending")) return null;
      tx.set(ref, {delivery: {...row.delivery, status: "sending"}}, {merge: true});
      return row;
    });
    if (!inv) return null;
    const delivery = await send(inv, core.buildInvoiceLines(inv), {again});
    const failed = Object.values(delivery).some(row => row.ok === false);
    await ref.set({delivery: {...delivery, status: failed ? "failed" : "done", deliveredAtMs: Date.now()}}, {merge: true});
    return {failed, channels: Object.keys(delivery).filter(key => delivery[key].ok)};
  }

  async function resend(request, sessionId) {
    const number = text(request.data?.invoiceNumber, 80);
    const result = number && !number.includes("/") ? await deliver(number, {again: true}) : null;
    if (!result) throw new HttpsError("not-found", "Invoice not found.");
    await writeAdAudit({eventType: "ad.invoice_resent", request, detail: {invoiceNumber: number, ...result}, sessionId});
    return result;
  }

  return {record, recordOrder, onInvoicePaid, ensureInstant, syncRenewals, setStatus, applyRefund, view, list, deliver, resend};
}

/* ---------- data-subject requests (privacy-dsar-functions.js) ---------- */

const owned = async (db, name, field, value) => (await db.collection(name).where(field, "==", value).limit(500).get()).docs;

async function exportAdBilling(db, uid) {
  const [invoices, contacts] = await Promise.all([owned(db, COLLECTION, "ownerUid", uid), owned(db, PRIVATE, "ownerUid", uid)]);
  return {
    invoices: invoices.map(doc => publicView(doc.data())),
    adContacts: contacts.map(doc => {
      const row = doc.data() || {};
      return {
        campaignId: doc.id, contactName: row.contactName || "", contactEmail: row.contactEmail || "", paidEmail: row.paidEmail || "",
        adTermsAcceptance: row.adTermsAcceptance || null, stripeCustomerId: row.stripeCustomerId || "", stripeSubscriptionId: row.stripeSubscriptionId || ""
      };
    })
  };
}

/** An invoice is a tax record, so it stays until expireAt with everything that names the person removed. */
async function scrubInvoices(docs) {
  for (const doc of docs) {
    const inv = doc.data() || {};
    const business = /^(club|promotionGroup):/.test(inv.accountKey || "");
    await doc.ref.set({
      ownerUid: "", billToName: "", billToEmail: "", billToPhoneMasked: "", deliverPhone: "", deliverChannel: "", intakeTokenHash: "",
      ...(business ? {} : {accountKey: "", posterKey: "", title: ""}), erasedAtMs: Date.now()
    }, {merge: true});
  }
  return docs.length;
}

async function eraseAdBilling(db, uid) {
  const out = {invoicesKeptWithoutName: await scrubInvoices(await owned(db, COLLECTION, "ownerUid", uid)), contactsDeleted: 0, contactsTombstoned: 0};
  for (const doc of await owned(db, PRIVATE, "ownerUid", uid)) {
    const row = doc.data() || {};
    if (!row.stripeSubscriptionId) { await doc.ref.delete(); out.contactsDeleted += 1; continue; }
    // A monthly ad: the Stripe reference stays so FLOQR can stop the billing.
    await doc.ref.set({
      campaignId: doc.id, stripeSubscriptionId: row.stripeSubscriptionId, cancelBillingRequired: true, erasedAtMs: Date.now(),
      expireAt: new Date(Date.now() + PRIVATE_KEEP_MS)
    });
    out.contactsTombstoned += 1;
  }
  return out;
}

const eraseCompanyInvoices = async (db, companyId) => scrubInvoices(await owned(db, COLLECTION, "accountKey", `company:${companyId}`));

module.exports = {
  COLLECTION, PRIVATE, DATA_CLASS, PRIVATE_KEEP_MS, idOf, paymentIntentOf, latestPaymentIntent, publicView, create,
  exportAdBilling, eraseAdBilling, eraseCompanyInvoices
};
