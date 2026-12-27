/* FLOQR advertising service (ADR 0040, ADR 0042): who uses it, what they accepted, and what they pay.
   One document per account in clubAdSubscriptions: a club ({clubId}) or an outside company (company-...). Functions write it,
   Master Admin reads it, expireAt + TTL.
   isFloqRadsvcsubscribed is 1 once the account has accepted the current terms and price, 0 before that. Nobody makes an ad or
   pays without it. Prices at $0: accepting is enough. With a price: card checkout follows, and ads need a live subscription.
   When the service goes from free to paid, every accepted account goes back to 0 and gets a message with the link. */
"use strict";

const crypto = require("crypto");
const {HttpsError} = require("firebase-functions/v2/https");
const terms = require("./ad-service-terms");
const messages = require("./ad-service-messages");
const {workerAllowsNotifyChannel} = require("./scheduling-core");
const {invoiceNumberFor} = require("./ad-core");
const {eraseCompanyInvoices} = require("./ad-invoices");

const COLLECTION = "clubAdSubscriptions";
const ORDER_TYPE = "clubAdSubscription";
const KEY = "isFloqRadsvcsubscribed";
const INTERVALS = Object.freeze(["month", "year"]);
const MIN_PRICE_CENTS = 50; // Stripe refuses a US dollar card charge under $0.50
const MAX_PRICE_CENTS = 1000000;
const DAY_MS = 86400000;
const PENDING_KEEP_MS = 30 * DAY_MS;
const ENDED_KEEP_MS = 2 * 365 * DAY_MS;
const LINK_MS = 30 * DAY_MS;
const LIVE = Object.freeze(["active", "trialing"]);
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const text = (value, max = 200) => String(value == null ? "" : value).trim().slice(0, max);
const cents = value => Math.min(MAX_PRICE_CENTS, Math.max(0, Math.round(Number(value) || 0)));
const idOf = value => text(value && typeof value === "object" ? value.id : value);
const sha = value => crypto.createHash("sha256").update(value).digest("hex");

function prices(settings = {}) {
  return {month: cents(settings.clubAdMonthlyCents), year: cents(settings.clubAdYearlyCents)};
}
const isFree = settings => { const p = prices(settings); return !p.month && !p.year; };
const isLive = account => LIVE.includes(account?.status);
const hasAccepted = account => account?.[KEY] === 1;

/** What this account sees: free or the prices, whether it accepted, and its subscription. */
function serviceFor(settings, account = null, canManage = false) {
  const p = prices(settings);
  const free = isFree(settings);
  const subscribed = isLive(account);
  return {
    free,
    accepted: hasAccepted(account),
    subscribed,
    canPost: hasAccepted(account) && (free || subscribed),
    canManage,
    monthlyCents: p.month,
    yearlyCents: p.year,
    ...(subscribed ? {
      interval: account.interval,
      priceCents: Number(account.priceCents) || 0,
      periodEndMs: Number(account.periodEndMs) || 0,
      cancelAtPeriodEnd: account.cancelAtPeriodEnd === true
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

/** How the patron asked to be reached (My Privacy → General Notifications). The FLOQR Inbox always gets a copy. */
function channelsFor(profile = {}, email = "", phone = "") {
  return {
    email: !!email && workerAllowsNotifyChannel(profile, "email"),
    sms: !!phone && workerAllowsNotifyChannel(profile, "sms") && profile.smsNotificationConsent !== false,
    whatsapp: !!phone && profile.notifyWhatsapp === true
  };
}

function create({db, stripeClient, safeReturnBase, siteOrigin, emailOf, phoneOf, send, readSettings, canManageClub, writeAdAudit, notifyMasterAdmins, recordInvoice}) {
  const refFor = id => db.collection(COLLECTION).doc(id);
  const page = suffix => `${siteOrigin()}/ad-service.html${suffix}`;

  /* ---------- who is asking ---------- */

  /** An outside company, by the private link in its email. The link works for 30 days, and as long as the company is accepted. */
  async function company(token) {
    const snap = TOKEN.test(String(token || "")) ? await db.collection(COLLECTION).where("linkHash", "==", sha(token)).limit(1).get() : {docs: []};
    const row = snap.docs[0]?.data();
    if (!row || (!hasAccepted(row) && Number(row.linkExpiresAtMs) < Date.now())) {
      throw new HttpsError("not-found", "This link is not valid or has expired. Ask FLOQR for a new one.");
    }
    return {id: snap.docs[0].id, kind: "company", name: row.name, email: row.contactEmail, uid: "", token};
  }

  async function party(request) {
    if (request.data?.token) return company(request.data.token);
    const auth = request.auth;
    if (!auth) throw new HttpsError("unauthenticated", "Sign in required.");
    const id = text(request.data?.clubId, 160);
    if (!id || id.includes("/") || !await canManageClub(id, auth)) {
      throw new HttpsError("permission-denied", "Only this club's admins can manage its advertising subscription.");
    }
    return {id, kind: "club", name: await clubName(id), email: emailOf(auth), uid: auth.uid};
  }

  async function clubName(id) {
    const row = (await db.collection("clubLocations").doc(id).get()).data() || {};
    return text(row.locationName || row.brandName || row.name || id, 80);
  }

  /* ---------- state ---------- */

  /** The account. A paid-up period that has passed is checked with Stripe, in case a webhook was missed. */
  async function load(id) {
    const snap = await refFor(id).get();
    const row = snap.exists ? snap.data() || {} : null;
    if (!isLive(row) || !row.stripeSubscriptionId || Number(row.periodEndMs) > Date.now()) return row;
    try {
      return await apply(id, await stripeClient().subscriptions.retrieve(row.stripeSubscriptionId));
    } catch (error) {
      console.warn("ad service refresh failed", {id, code: error?.code || error?.type});
      return row;
    }
  }

  async function apply(id, subscription, extra = {}) {
    const incoming = fromStripe(subscription);
    const nowMs = Date.now();
    // A paid subscription that has ended means accepting the terms and price again. While the service is free it stays accepted.
    const ended = incoming.status === "canceled" && !isFree(await readSettings());
    return db.runTransaction(async tx => {
      const ref = refFor(id);
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data() || {} : {};
      if (!acceptsUpdate(current, incoming)) return current;
      const patch = {...incoming, ...(ended ? {[KEY]: 0} : {}), ...extra, updatedAtMs: nowMs};
      patch.expireAt = keepUntil({...current, ...patch}, nowMs);
      tx.set(ref, patch, {merge: true});
      return {...current, ...patch};
    });
  }

  /* ---------- the terms page ---------- */

  async function view(request) {
    if (request.data?.action === "terms") return {terms: await terms.current(db)};
    if (request.data?.action === "stop") return stop(request);
    const who = await party(request);
    let account = await load(who.id);
    if (request.data?.paid === true && account?.pendingSessionId) account = await confirm(who.id, account);
    return {
      account: {kind: who.kind, name: who.name, id: who.id},
      service: serviceFor(await readSettings(), account, true),
      terms: await terms.current(db)
    };
  }

  /** Back from Stripe: do not make the customer wait for the webhook, which repeats this harmlessly. */
  async function confirm(id, account) {
    const session = await stripeClient().checkout.sessions.retrieve(account.pendingSessionId).catch(() => null);
    if (session?.status !== "complete" || !session.subscription) return account;
    const order = (await db.collection("serviceOrders").doc(account.pendingOrderId).get()).data() || {};
    await fulfill(account.pendingOrderId, order, session);
    return load(id);
  }

  /** A company that is not interested: its name and email are deleted. */
  async function stop(request) {
    const who = await company(request.data?.token);
    if (isLive(await load(who.id))) throw new HttpsError("failed-precondition", "Cancel the subscription first.");
    await eraseCompanyInvoices(db, who.id);
    await refFor(who.id).delete();
    await writeAdAudit({eventType: "adService.stopped", request, detail: {accountId: who.id}});
    return {stopped: true};
  }

  /** Accept the terms and the price on screen. Free: done. Paid: the card checkout opens. */
  async function subscribe(request) {
    const who = await party(request);
    const {id} = who;
    const settings = await readSettings();
    const free = isFree(settings);
    const live = await terms.current(db);
    if (request.data?.accept !== true) throw new HttpsError("failed-precondition", "Accept the terms and conditions first.");
    const interval = free ? "" : text(request.data?.interval, 10);
    const amountCents = INTERVALS.includes(interval) ? prices(settings)[interval] : 0;
    if (!free && !amountCents) throw new HttpsError("failed-precondition", "That subscription is not offered right now. Reload the page.");
    if (request.data?.termsHash !== live.hash || cents(request.data?.priceCents) !== amountCents) {
      throw new HttpsError("failed-precondition", "The terms or the price changed while this page was open. Reload it and read them again.");
    }
    const current = await load(id) || {};
    if (isLive(current)) throw new HttpsError("failed-precondition", "This account already has an advertising subscription.");
    const nowMs = Date.now();
    const acceptance = {
      atMs: nowMs, termsVersion: live.version, termsHash: live.hash, interval, priceCents: amountCents, byUid: who.uid, language: messages.langOf(request.data?.lang)
    };
    const accepted = {
      kind: who.kind, name: who.name, ...(who.kind === "club" ? {clubId: id} : {}), subscribedByUid: who.uid,
      [KEY]: 1, noticeDue: false, language: acceptance.language, acceptances: [...(current.acceptances || []), acceptance].slice(-20), updatedAtMs: nowMs
    };
    if (free) {
      await refFor(id).set({...accepted, expireAt: keepUntil(current, nowMs)}, {merge: true});
      await writeAdAudit({eventType: "adService.accepted", request, detail: {accountId: id, termsVersion: live.version, amountCents}});
      return {accepted: true};
    }
    if (["past_due", "unpaid", "paused"].includes(current.status) && current.stripeSubscriptionId) {
      // Close the unpaid one first, so the account is never billed twice.
      await apply(id, await stripeClient().subscriptions.cancel(current.stripeSubscriptionId));
    }
    if (current.pendingSessionId) {
      const open = await stripeClient().checkout.sessions.retrieve(current.pendingSessionId).catch(() => null);
      if (open?.status === "complete") throw new HttpsError("failed-precondition", "Your payment was received and is being confirmed. Reload in a minute.");
      if (open?.status === "open") await stripeClient().checkout.sessions.expire(open.id);
    }
    const orderRef = db.collection("serviceOrders").doc();
    // Claim the account first, so two clicks cannot open two checkouts.
    await db.runTransaction(async tx => {
      const fresh = (await tx.get(refFor(id))).data() || {};
      if (isLive(fresh) || (fresh.pendingOrderId || "") !== (current.pendingOrderId || "")) {
        throw new HttpsError("aborted", "Checkout is already being opened. Try again in a moment.");
      }
      tx.set(refFor(id), {
        ...accepted, pendingOrderId: orderRef.id, pendingSessionId: "",
        ...(fresh.stripeSubscriptionId ? {} : {status: "pending", expireAt: new Date(nowMs + PENDING_KEEP_MS)})
      }, {merge: true});
    });
    const itemName = `FLOQR advertising subscription, ${interval === "year" ? "yearly" : "monthly"}`;
    await orderRef.set({
      orderType: ORDER_TYPE, ownerUid: who.uid, ownerEmail: who.email, adAccountId: id, accountName: who.name, invoiceNumber: invoiceNumberFor(orderRef.id, nowMs), clubLocationId: who.kind === "club" ? id : "", interval,
      status: "checkout-created", paymentStatus: "unpaid", currency: "usd", amountCents, unitAmountCents: amountCents, quantity: 1,
      itemName, description: "FLOQR approves each ad before it runs. Subscription payments are not refunded.", termsVersion: live.version,
      product: ORDER_TYPE, paymentModel: "floqr-platform", checkoutMode: "subscription", createdAt: new Date(nowMs), updatedAt: new Date(nowMs)
    });
    const metadata = {orderId: orderRef.id, orderType: ORDER_TYPE, ownerUid: who.uid, accountId: id, interval, termsVersion: live.version};
    const back = `${safeReturnBase(request)}ad-service.html`;
    const [query, hash] = who.token ? ["", `#t=${who.token}`] : [`&club=${encodeURIComponent(id)}`, ""];
    let session;
    try {
      session = await stripeClient().checkout.sessions.create({
        mode: "subscription",
        success_url: `${back}?paid=1${query}${hash}`,
        cancel_url: `${back}?cancelled=1${query}${hash}`,
        client_reference_id: orderRef.id,
        metadata,
        subscription_data: {metadata},
        billing_address_collection: "auto",
        ...(who.email ? {customer_email: who.email} : {}),
        custom_text: {submit: {message: "Renews until you cancel. Subscription payments are not refunded."}},
        line_items: [{quantity: 1, price_data: {currency: "usd", unit_amount: amountCents, recurring: {interval}, product_data: {name: itemName}}}]
      }, {idempotencyKey: `floqr-club-ad-sub-${orderRef.id}`});
    } catch (error) {
      await orderRef.set({status: "checkout-failed", checkoutErrorCode: text(error?.code || error?.type || "stripe_error", 80)}, {merge: true});
      console.error("ad service checkout failed", {id, code: error?.code || error?.type});
      throw new HttpsError("internal", "Stripe could not open checkout. Please try again.");
    }
    await orderRef.set({stripeCheckoutSessionId: session.id, checkoutUrl: session.url}, {merge: true});
    await refFor(id).set({pendingSessionId: session.id}, {merge: true});
    await writeAdAudit({eventType: "adService.accepted", request, detail: {accountId: id, termsVersion: live.version, interval, amountCents, orderId: orderRef.id}});
    return {accepted: true, orderId: orderRef.id, checkoutUrl: session.url};
  }

  /** cancel:true ends it after the paid period; cancel:false keeps it going. */
  async function update(request) {
    const {id} = await party(request);
    const cancel = request.data?.cancel === true;
    const current = await load(id);
    if (!isLive(current) || !current.stripeSubscriptionId) throw new HttpsError("failed-precondition", "There is no active advertising subscription.");
    const settings = await readSettings();
    if (!cancel && isFree(settings)) throw new HttpsError("failed-precondition", "Club advertising is free now, so there is nothing to renew.");
    const next = await apply(id, await stripeClient().subscriptions.update(current.stripeSubscriptionId, {cancel_at_period_end: cancel}));
    await writeAdAudit({eventType: cancel ? "clubAdSubscription.cancelled" : "clubAdSubscription.kept", request, detail: {accountId: id}});
    return {service: serviceFor(settings, next, true)};
  }

  /** Paid checkout, from the Stripe webhook or the return page. */
  async function fulfill(orderId, order = {}, session = {}) {
    const id = text(order.adAccountId || order.clubLocationId || session?.metadata?.accountId || session?.metadata?.clubId, 160);
    const subscriptionId = idOf(session?.subscription);
    if (!id || !subscriptionId) throw new Error("Ad service fulfillment is missing the account or the subscription.");
    const current = (await refFor(id).get()).data() || {};
    if (isLive(current) && current.stripeSubscriptionId && current.stripeSubscriptionId !== subscriptionId) {
      // A second payment for the same account is a mistake, not a refund request: stop it renewing and ask a person to correct it.
      await stripeClient().subscriptions.cancel(subscriptionId);
      await notifyMasterAdmins({
        title: "Duplicate advertising payment", campaignId: "", link: "./master-admin.html#adApprovalQueue",
        body: `Order ${orderId} was paid for an account that already subscribes (${id}). The second subscription is cancelled. Correct the double charge in Stripe.`
      });
      await writeAdAudit({eventType: "clubAdSubscription.duplicate", actorUid: text(order.ownerUid, 128), detail: {accountId: id, orderId}});
      return {clubId: id, duplicate: true};
    }
    await apply(id, await stripeClient().subscriptions.retrieve(subscriptionId), {
      interval: order.interval === "year" ? "year" : "month",
      priceCents: cents(order.amountCents),
      [KEY]: 1,
      pendingOrderId: "", pendingSessionId: ""
    });
    const company = id.startsWith("company-");
    await recordInvoice(orderId, order, session, {
      accountKey: `${company ? "company" : "club"}:${id}`, title: text(order.accountName || current.name, 80), billToName: text(order.accountName || current.name, 120)
    });
    await writeAdAudit({eventType: "clubAdSubscription.paid", actorUid: text(order.ownerUid, 128), detail: {accountId: id, orderId, interval: order.interval}});
    return {clubId: id, duplicate: false};
  }

  /** Stripe customer.subscription.updated / deleted. */
  async function sync(subscription = {}) {
    const id = text(subscription?.metadata?.accountId || subscription?.metadata?.clubId, 160);
    if (!id || id.includes("/")) return {skipped: true};
    return apply(id, subscription);
  }

  /** Both prices back to $0: nobody keeps paying for a free service. Open checkouts close; subscriptions end after the paid period. */
  async function stopRenewals() {
    const snap = await db.collection(COLLECTION).limit(500).get();
    const out = {stopped: 0, failed: 0};
    for (const doc of snap.docs) {
      const row = doc.data() || {};
      try {
        if (row.pendingSessionId) await stripeClient().checkout.sessions.expire(row.pendingSessionId).catch(() => {});
        if (!isLive(row) || !row.stripeSubscriptionId || row.cancelAtPeriodEnd) continue;
        await apply(doc.id, await stripeClient().subscriptions.update(row.stripeSubscriptionId, {cancel_at_period_end: true}));
        out.stopped += 1;
      } catch (error) {
        out.failed += 1;
        console.error("ad service stop failed", {id: doc.id, code: error?.code || error?.type});
      }
    }
    return out;
  }

  /* ---------- messages ---------- */

  /** A new private link for a company. Only its hash is kept, so the older link stops working. */
  async function newLink(id) {
    const token = crypto.randomBytes(32).toString("base64url");
    await refFor(id).set({linkHash: sha(token), linkExpiresAtMs: Date.now() + LINK_MS}, {merge: true});
    return {link: page(`#t=${token}`), stop: page(`#stop=${token}`)};
  }

  /** Sends one message to an account and records which channels it went out on. */
  async function message(id, row, kind, priceList) {
    const sent = [];
    const failed = [];
    const attempt = async (channel, run) => {
      try { await run(); sent.push(channel); } catch (error) { failed.push(channel); console.warn("ad service message failed", {id, channel, code: error?.code || ""}); }
    };
    if (row.kind === "company") {
      const mail = messages.build(kind, {lang: row.language, name: row.name, prices: priceList, ...await newLink(id)});
      await attempt("email", () => send.email({to: row.contactEmail, subject: mail.subject, body: mail.body, kind: `ad-service-${kind}`}));
    } else {
      const club = (await db.collection("clubLocations").doc(id).get()).data() || {};
      const uids = row.subscribedByUid ? [row.subscribedByUid] : (Array.isArray(club.adminUids) ? club.adminUids : []).slice(0, 5);
      const link = page(`?club=${encodeURIComponent(id)}`);
      for (const uid of uids) {
        const profile = (await db.collection("users").doc(uid).get()).data() || {};
        const mail = messages.build(kind, {
          lang: profile.uiLanguage || profile.preferredLanguage || row.language, name: text(club.locationName || club.brandName || row.name || id, 80), prices: priceList, link
        });
        const email = text(profile.email, 200).toLowerCase();
        const phone = phoneOf(profile);
        const on = channelsFor(profile, email, phone);
        await attempt("inbox", () => db.collection("inboxNotifications").add({
          recipientUid: uid, type: "adServicePrice", title: mail.subject, body: mail.short, link: `./ad-service.html?club=${encodeURIComponent(id)}`,
          read: false, from: "ads", createdAtMs: Date.now(), createdAt: new Date(), expireAt: new Date(Date.now() + 90 * DAY_MS)
        }));
        if (on.email) await attempt("email", () => send.email({to: email, subject: mail.subject, body: mail.body, kind: `ad-service-${kind}`}));
        if (on.sms) await attempt("sms", () => send.phone({channel: "sms", to: phone, body: mail.short, clubId: id}));
        if (on.whatsapp) await attempt("whatsapp", () => send.phone({channel: "whatsapp", to: phone, body: mail.short, clubId: id}));
      }
    }
    await refFor(id).set({notice: {atMs: Date.now(), kind, sent: [...new Set(sent)], failed: [...new Set(failed)]}}, {merge: true});
    return {sent, failed};
  }

  /** Free to paid: every accepted account has to accept again, with the price, and is told how. Nobody is charged by this. */
  async function startCharging(settings) {
    const snap = await db.collection(COLLECTION).where(KEY, "==", 1).limit(500).get();
    const accounts = snap.docs.filter(doc => !isLive(doc.data()));
    // All of them first, so the price holds even if a message fails or takes long.
    await Promise.all(accounts.map(doc => refFor(doc.id).set({[KEY]: 0, noticeDue: true, updatedAtMs: Date.now()}, {merge: true})));
    const out = {accounts: accounts.length, told: 0, notReached: 0};
    for (let i = 0; i < accounts.length; i += 5) {
      await Promise.all(accounts.slice(i, i + 5).map(async doc => {
        const result = await message(doc.id, doc.data(), "paid", prices(settings)).catch(error => { console.error("ad service notice failed", {id: doc.id, error: error?.message}); return {sent: []}; });
        out[result.sent.length ? "told" : "notReached"] += 1;
      }));
    }
    return out;
  }

  /* ---------- Master Admin ---------- */

  async function adminAction(request, sessionId) {
    const settings = await readSettings();
    if (request.data?.action === "resend") {
      const id = text(request.data?.accountId, 160);
      const snap = id && !id.includes("/") ? await refFor(id).get() : null;
      if (!snap?.exists) throw new HttpsError("not-found", "Account not found.");
      const row = snap.data();
      if (row.kind !== "company" && !row.noticeDue) throw new HttpsError("failed-precondition", "This club has nothing to accept right now.");
      const result = await message(id, row, row.noticeDue && !isFree(settings) ? "paid" : "resend", prices(settings));
      await writeAdAudit({eventType: "adService.resent", request, detail: {accountId: id, sent: result.sent, failed: result.failed}, sessionId});
      return result;
    }
    if (request.data?.action !== "invite") throw new HttpsError("invalid-argument", "Unknown action.");
    const name = text(request.data?.name, 80);
    const contactEmail = text(request.data?.email, 200).toLowerCase();
    if (name.length < 2) throw new HttpsError("invalid-argument", "Enter the company name.");
    if (!EMAIL.test(contactEmail)) throw new HttpsError("invalid-argument", "Enter a valid email address.");
    const same = await db.collection(COLLECTION).where("contactEmail", "==", contactEmail).limit(20).get();
    if (same.docs.some(doc => doc.data().name.toLowerCase() === name.toLowerCase())) {
      throw new HttpsError("already-exists", "That company is already in the list. Use Send link again.");
    }
    const id = `company-${crypto.randomBytes(10).toString("hex")}`;
    const nowMs = Date.now();
    const row = {
      kind: "company", name, contactEmail, language: messages.langOf(request.data?.lang), [KEY]: 0, status: "invited",
      createdAtMs: nowMs, updatedAtMs: nowMs, expireAt: new Date(nowMs + PENDING_KEEP_MS)
    };
    await refFor(id).set(row);
    const result = await message(id, row, "invite", prices(settings));
    await writeAdAudit({eventType: "adService.invited", request, detail: {accountId: id, sent: result.sent}, sessionId});
    return {accountId: id, ...result};
  }

  /** Using the service keeps the account's record; without this a free account would expire after two years of use. */
  const touch = async (id, row) => { if (!isLive(row)) await refFor(id).set({expireAt: keepUntil(row || {}, Date.now())}, {merge: true}); };

  return {load, company, view, subscribe, update, fulfill, sync, stopRenewals, startCharging, adminAction, touch};
}

/* ---------- data-subject requests (privacy-dsar-functions.js) ---------- */

const ownRows = async (db, uid) => (await db.collection(COLLECTION).where("subscribedByUid", "==", uid).limit(200).get()).docs;

async function exportClubAdSubscriptions(db, uid) {
  return {subscriptions: (await ownRows(db, uid)).map(doc => {
    const row = doc.data() || {};
    return {
      clubId: doc.id, status: row.status || "", interval: row.interval || "", priceCents: row.priceCents || 0,
      [KEY]: row[KEY] || 0, acceptances: row.acceptances || [], notice: row.notice || null,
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
    await doc.ref.set({
      subscribedByUid: "", stripeCustomerId: "", acceptances: (row.acceptances || []).map(entry => ({...entry, byUid: ""})),
      cancelBillingRequired: isLive(row) && row.cancelAtPeriodEnd !== true, erasedAtMs: Date.now()
    }, {merge: true});
    out.tombstoned += 1;
  }
  return out;
}

module.exports = {
  COLLECTION, ORDER_TYPE, KEY, MIN_PRICE_CENTS, prices, isFree, isLive, serviceFor, priceError, fromStripe, acceptsUpdate, channelsFor, create,
  exportClubAdSubscriptions, eraseClubAdSubscriptions
};
