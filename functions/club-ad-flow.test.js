"use strict";
/* FLOQR advertising end to end (ADR 0040, ADR 0042): the real callables against an in-memory database and a fake Stripe. */
const test = require("node:test");
const assert = require("node:assert");
const Module = require("node:module");

const docs = new Map();
let nextId = 0;
const snap = path => ({id: path.split("/")[1], ref: ref(path), exists: docs.has(path), data: () => docs.get(path)});
const ref = path => ({
  id: path.split("/")[1],
  get: async () => snap(path),
  delete: async () => { docs.delete(path); },
  set: async (data, options) => { docs.set(path, {...(options?.merge ? docs.get(path) : {}), ...data}); }
});
const collection = name => {
  const filters = [];
  let max = Infinity;
  const query = {
    doc: id => ref(`${name}/${id || `auto${++nextId}`}`),
    add: async data => { docs.set(`${name}/auto${++nextId}`, data); },
    where: (field, op, value) => { filters.push([field, op, value]); return query; },
    limit: n => { max = n; return query; },
    get: async () => {
      const rows = [...docs.keys()].filter(path => path.startsWith(`${name}/`)).filter(path => filters.every(([field, op, value]) => {
        const actual = docs.get(path)[field];
        return op === "array-contains" ? (actual || []).includes(value) : actual === value;
      })).slice(0, max).map(snap);
      return {docs: rows, size: rows.length};
    }
  };
  return query;
};
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
const file = {
  save: async () => {},
  exists: async () => [true],
  getMetadata: async () => [{size: jpeg.length, contentType: "image/jpeg", metadata: {firebaseStorageDownloadTokens: "t"}}],
  download: async () => [jpeg]
};
const db = {collection, runTransaction: async fn => fn({get: r => r.get(), set: (r, data, options) => r.set(data, options)})};
const firestore = Object.assign(() => db, {FieldValue: {serverTimestamp: () => "now", delete: () => undefined}, Timestamp: {fromMillis: ms => ms}});
/* Fake Stripe: subscriptions and checkout sessions it was asked to make or change. */
const subs = new Map();
const sessions = new Map();
const charges = [];
const refunds = [];
let renewals = [];
let endpoints = [];
const stripe = {
  refunds: {create: async params => { refunds.push(params); return {id: "re_1", status: "succeeded"}; }},
  // Current Stripe: no payment_intent on an invoice; the payment is under payments.
  invoices: {
    list: async params => (params.subscription ? {data: [{payments: {data: [{payment: {payment_intent: "pi_1"}}]}}]} : {data: renewals, has_more: false}),
    retrieve: async id => renewals.find(row => row.id === id) || ({id, payments: {data: [{payment: {payment_intent: {id: `pi_${id}`}}}]}, lines: {data: [{period: {start: 1798300000, end: 1800900000}}]}})
  },
  webhookEndpoints: {
    list: async () => { if (broken) throw new Error("not allowed"); return {data: endpoints}; },
    update: async (id, patch) => Object.assign(endpoints.find(row => row.id === id), patch)
  },
  checkout: {sessions: {
    create: async params => { charges.push(params); const id = `cs_${charges.length}`; sessions.set(id, {id, status: "open", url: `https://checkout.example/${id}`}); return sessions.get(id); },
    retrieve: async id => sessions.get(id),
    expire: async id => { sessions.get(id).status = "expired"; }
  }},
  subscriptions: {
    retrieve: async id => subs.get(id),
    update: async (id, patch) => Object.assign(subs.get(id), patch),
    cancel: async id => Object.assign(subs.get(id), {status: "canceled"})
  }
};
const mails = [];
const texts = [];
let broken = false;
const fakes = {
  "firebase-admin": {
    apps: [1],
    firestore,
    storage: () => ({bucket: () => ({name: "b", file: () => file})}),
    auth: () => ({getUserByEmail: async () => ({uid: "master"})})
  },
  stripe: function Stripe() { return stripe; },
  "./mail-log": {...require("./mail-log"), sendSystemMail: async mail => { if (broken) throw new Error("down"); mails.push(mail); return {ok: true, status: 202}; }},
  "./receipt-delivery": {...require("./receipt-delivery"), sendgridMailWithAttachment: async mail => { if (broken) throw new Error("down"); mails.push(mail); return 202; }},
  "./twilio-log": {...require("./twilio-log"), sendTwilioMessagesApi: async sms => { texts.push(sms); return {ok: true}; }},
  "./sos2fa-functions": {assertSos2faSession: async () => ({email: "", sessionId: "s"})}
};
const load = Module._load;
Module._load = function (name, ...rest) { return fakes[name] || load.call(this, name, ...rest); };
process.env.STRIPE_SECRET_KEY = "fake";
fakes["./feature-services-functions"] = {__featureServiceHelpers: {assertFeatureAccess: async () => true}};
const fns = require("./ad-functions");
const sinema = require("./sinema-listing-functions");
Module._load = load;

const auth = {uid: "u1", token: {}};
const submit = (extra = {}) => fns.createClubAd.run({auth, data: {clubId: "c1", title: "Friday", body: "Doors at 10", mediaStoragePath: "adMedia/u1/a.jpg", ...extra}});
const save = settings => fns.setAdSettings.run({auth, data: {settings}});
const service = async () => (await fns.getAdPostingIdentities.run({auth, data: {}})).identities.find(row => row.key === "club:c1").clubAd;
const terms = async (data = {clubId: "c1"}, who = auth) => fns.adServiceTerms.run({auth: who, data});
/* What the page does: read the terms and prices, then send back exactly what it showed. */
const subscribe = async (interval, who = auth, data = {clubId: "c1"}, extra = {}) => {
  const page = await terms(data, who);
  const priceCents = {month: page.service.monthlyCents, year: page.service.yearlyCents}[interval] || 0;
  return fns.clubAdSubscribe.run({auth: who, data: {...data, interval, priceCents, accept: true, termsHash: page.terms.hash, lang: "en", ...extra}});
};
const admin = data => fns.adServiceAdmin.run({auth, data});
const linkIn = (mail, name = "t") => new RegExp(`#${name}=([A-Za-z0-9_-]{43})`).exec(mail.textBody)[1];
const change = cancel => fns.clubAdSubscriptionUpdate.run({auth, data: {clubId: "c1", cancel}});
const {fulfillClubAdSubscription: fulfill, syncClubAdSubscription: sync} = fns.__adHelpers;
const row = () => docs.get("clubAdSubscriptions/c1");
const soon = () => Math.floor(Date.now() / 1000) + 30 * 86400;
const stripeSub = (id, extra = {}) => { const s = {id, status: "active", customer: "cus_1", metadata: {clubId: "c1"}, items: {data: [{current_period_end: soon()}]}, ...extra}; subs.set(id, s); return s; };
const pay = async (orderId, id) => { stripeSub(id); sessions.forEach(x => { x.status = "complete"; }); return fulfill(orderId, docs.get(`serviceOrders/${orderId}`), {id: "cs", subscription: id}); };
const reset = () => { [docs, subs, sessions].forEach(m => m.clear()); charges.length = 0; refunds.length = 0; renewals = []; mails.length = 0; texts.length = 0; broken = false; docs.set("clubLocations/c1", {locationName: "Test Club", adminUids: ["u1"]}); };

test("at $0 the terms are accepted first; then a club ad is free and goes straight to approval", async () => {
  reset();
  assert.deepEqual(await service(), {free: true, accepted: false, subscribed: false, canPost: false, canManage: true, monthlyCents: 0, yearlyCents: 0});
  await assert.rejects(submit(), /Accept the FLOQR advertising terms/);
  await assert.rejects(subscribe("", auth, {clubId: "c1"}, {accept: false}), /Accept the terms/);
  await assert.rejects(subscribe("", auth, {clubId: "c1"}, {termsHash: "old"}), /changed while this page was open/);
  assert.equal(row(), undefined);
  assert.deepEqual(await subscribe(""), {accepted: true});
  assert.equal(row().isFloqRadsvcsubscribed, 1);
  assert.deepEqual([row().acceptances.length, row().acceptances[0].priceCents, row().acceptances[0].byUid], [1, 0, "u1"]);
  const ad = docs.get(`spotAdCampaigns/${(await submit()).campaignId}`);
  assert.deepEqual([ad.status, ad.paymentMode, ad.paymentStatus, ad.priceCents], ["pending_approval", "free", "waived", 0]);
  assert.equal(charges.length, 0);
});

for (const [interval, cents] of [["month", 2500], ["year", 25000]]) {
  test(`with a price, a club subscribes (${interval}) and then makes ads with no further charge`, async () => {
    reset();
    await save({clubAdMonthlyCents: 2500, clubAdYearlyCents: 25000});
    await assert.rejects(submit(), /Accept the FLOQR advertising terms/);
    const {orderId, checkoutUrl} = await subscribe(interval);
    assert.equal(checkoutUrl, "https://checkout.example/cs_1");
    assert.equal(row().isFloqRadsvcsubscribed, 1);
    assert.deepEqual([row().acceptances[0].priceCents, row().acceptances[0].interval], [cents, interval]);
    assert.match(charges[0].custom_text.submit.message, /not refunded/);
    assert.equal(charges[0].mode, "subscription");
    assert.deepEqual([charges[0].line_items[0].price_data.unit_amount, charges[0].line_items[0].price_data.recurring.interval], [cents, interval]);
    await assert.rejects(submit(), /Accept/, "accepting is not paying");
    await pay(orderId, "sub_1");
    const s = await service();
    assert.deepEqual([s.subscribed, s.canPost, s.interval, s.priceCents], [true, true, interval, cents]);
    assert.ok(row().expireAt.getTime() > Date.now() + 2 * 365 * 86400000);
    assert.equal((await submit()).status, "pending_approval");
    assert.equal(charges.length, 1);
    await assert.rejects(subscribe(interval), /already has/);
  });
}

test("the price on screen has to be the price now", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  await assert.rejects(subscribe("month", auth, {clubId: "c1"}, {priceCents: 1}), /changed while this page was open/);
  await assert.rejects(subscribe("year"), /not offered/);
  assert.equal(charges.length, 0);
});

test("only one checkout is open, and a finished one is not paid twice", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500, clubAdYearlyCents: 25000});
  await subscribe("month");
  await subscribe("year");
  assert.equal(sessions.get("cs_1").status, "expired");
  sessions.get("cs_2").status = "complete";
  await assert.rejects(subscribe("month"), /being confirmed/);
});

test("cancel keeps access until the paid period ends; keep undoes it; an ended one stops access", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  await pay((await subscribe("month")).orderId, "sub_1");
  assert.equal((await change(true)).service.cancelAtPeriodEnd, true);
  assert.equal((await submit()).status, "pending_approval");
  assert.equal((await change(false)).service.cancelAtPeriodEnd, false);
  await sync({...subs.get("sub_1"), status: "canceled"});
  await assert.rejects(submit(), /Accept/);
  await sync({...subs.get("sub_1"), status: "active"});
  assert.equal(row().status, "canceled", "a late event does not revive it");
  assert.equal(row().isFloqRadsvcsubscribed, 0, "an ended subscription has to be accepted again");
  await pay((await subscribe("month")).orderId, "sub_2");
  await sync({...subs.get("sub_1"), status: "canceled"});
  assert.deepEqual([row().status, row().stripeSubscriptionId], ["active", "sub_2"], "the old one does not end the new one");
});

test("a missed webhook is caught by asking Stripe once the paid period has passed", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  await pay((await subscribe("month")).orderId, "sub_1");
  row().periodEndMs = Date.now() - 1000;
  assert.equal((await service()).canPost, true, "renewed at Stripe");
  row().periodEndMs = Date.now() - 1000;
  subs.get("sub_1").status = "past_due";
  assert.equal((await service()).canPost, false, "payment failed at Stripe");
});

test("a second payment for the same club is cancelled and sent for a refund", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  const {orderId} = await subscribe("month");
  await pay(orderId, "sub_1");
  assert.equal((await pay(orderId, "sub_1")).duplicate, false, "the same webhook twice is harmless");
  assert.equal((await pay(orderId, "sub_2")).duplicate, true);
  assert.equal(subs.get("sub_2").status, "canceled");
  assert.equal(row().stripeSubscriptionId, "sub_1");
});

test("back to $0: renewals stop and ads are free", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  await pay((await subscribe("month")).orderId, "sub_1");
  assert.deepEqual((await save({clubAdMonthlyCents: 0})).clubAdRenewals, {stopped: 1, failed: 0});
  assert.equal(subs.get("sub_1").cancel_at_period_end, true);
  const s = await service();
  assert.deepEqual([s.free, s.canPost, s.cancelAtPeriodEnd], [true, true, true]);
  await sync({...subs.get("sub_1"), status: "canceled"});
  assert.equal((await service()).canPost, true, "still accepted while the service is free");
});

test("other settings keep the prices; a price Stripe refuses is not saved", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  await save({splashSeconds: 6});
  assert.equal(docs.get("adSettings/global").clubAdMonthlyCents, 2500);
  await assert.rejects(save({clubAdYearlyCents: 25}), /at least \$0\.50/);
});

test("only the club's admins subscribe; a stranger can do nothing", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  const poster = {uid: "u2", token: {}};
  await assert.rejects(subscribe("month", poster), /Only this club's admins/);
  await assert.rejects(submit({clubId: "c2"}), /cannot post ads/);
});

test("export shows the subscription; erasure removes the person and flags the billing", async () => {
  reset();
  const privacy = require("./club-ad-subscription");
  await save({clubAdMonthlyCents: 2500});
  await subscribe("month");
  assert.deepEqual(await privacy.eraseClubAdSubscriptions(db, "u1"), {deleted: 1, tombstoned: 0});
  await pay((await subscribe("month")).orderId, "sub_1");
  assert.equal((await privacy.exportClubAdSubscriptions(db, "u1")).subscriptions[0].stripeSubscriptionId, "sub_1");
  assert.deepEqual(await privacy.eraseClubAdSubscriptions(db, "u1"), {deleted: 0, tombstoned: 1});
  assert.deepEqual([row().subscribedByUid, row().stripeCustomerId, row().cancelBillingRequired], ["", "", true]);
});

test("free to paid: back to 0, one message by the chosen channels, nobody charged", async () => {
  for (const [profile, expected] of [
    [{notifyEmail: true, notifySms: false}, ["inbox", "email"]],
    [{notifyEmail: false, notifySms: true}, ["inbox", "sms"]],
    [{notifyEmail: false, notifySms: true, smsNotificationConsent: false}, ["inbox"]],
    [{notifyEmail: false, notifySms: false, notifyWhatsapp: true}, ["inbox", "whatsapp"]]
  ]) {
    reset();
    docs.set("users/u1", {email: "u1@example.com", phone: "+12025550123", uiLanguage: "fr", ...profile});
    await subscribe("");
    assert.deepEqual((await save({clubAdMonthlyCents: 2500})).adServiceNotice, {accounts: 1, told: 1, notReached: 0});
    assert.equal(row().isFloqRadsvcsubscribed, 0);
    assert.deepEqual(row().notice.sent, expected);
    assert.equal(charges.length, 0);
    await assert.rejects(submit(), /Accept/);
    const inbox = [...docs.values()].find(doc => doc.type === "adServicePrice");
    assert.equal(inbox.link, "./ad-service.html?club=c1");
    assert.match(inbox.body, /\$25 par mois/);
    [...mails.map(mail => mail.textBody), ...texts.map(sms => sms.body)].forEach(body => assert.match(body, /ad-service\.html\?club=c1/));
  }
  await pay((await subscribe("month")).orderId, "sub_1");
  assert.deepEqual([row().isFloqRadsvcsubscribed, row().noticeDue, (await service()).canPost], [1, false, true]);
  mails.length = 0;
  assert.equal((await save({clubAdMonthlyCents: 3000})).adServiceNotice, undefined, "a new price is for new subscriptions only");
});

test("a message that fails does not stop the price, and Master Admin can send it again", async () => {
  reset();
  await admin({action: "invite", name: "Acme", email: "ads@acme.example", lang: "en"});
  await subscribe("", null, {token: linkIn(mails[0])});
  broken = true;
  assert.deepEqual((await save({clubAdMonthlyCents: 2500})).adServiceNotice, {accounts: 1, told: 0, notReached: 1});
  const [path, account] = [...docs].find(([key]) => key.startsWith("clubAdSubscriptions/"));
  assert.equal(account.isFloqRadsvcsubscribed, 0);
  broken = false;
  mails.length = 0;
  assert.deepEqual((await admin({action: "resend", accountId: path.split("/")[1]})).sent, ["email"]);
  assert.match(mails[0].textBody, /now costs \$25 a month/);
});

test("an outside company: private link, terms, payment, an ad, cancel; no FLOQR account", async () => {
  reset();
  await save({clubAdYearlyCents: 25000});
  await admin({action: "invite", name: "Acme", email: "Ads@Acme.example", lang: "de"});
  const mail = mails[0];
  assert.deepEqual([mail.to, mail.redactBody], ["ads@acme.example", true]);
  assert.match(mail.textBody, /\$250 pro Jahr/);
  const token = linkIn(mail);
  const [path] = [...docs].find(([key]) => key.startsWith("clubAdSubscriptions/"));
  const account = () => docs.get(path);
  assert.ok(!JSON.stringify([...docs]).includes(token), "the link itself is never stored");
  const ad = {token, title: "Sale", body: "This week", imageBase64: jpeg.toString("base64")};
  await assert.rejects(fns.createClubAd.run({data: ad}), /Accept/);
  const {orderId} = await subscribe("year", null, {token});
  assert.match(charges[0].success_url, new RegExp(`ad-service\\.html\\?paid=1#t=${token}$`));
  assert.equal(docs.get(`serviceOrders/${orderId}`).clubLocationId, "");
  stripeSub("sub_1", {metadata: {accountId: path.split("/")[1]}});
  Object.assign(sessions.get("cs_1"), {status: "complete", subscription: "sub_1"});
  assert.equal((await terms({token, paid: true}, null)).service.canPost, true, "ready on return, without waiting for the webhook");
  const {campaignId} = await fns.createClubAd.run({data: ad});
  const campaign = docs.get(`spotAdCampaigns/${campaignId}`);
  assert.deepEqual([campaign.status, campaign.posterType, campaign.posterLabel], ["pending_approval", "company", "Acme"]);
  assert.equal(docs.has(`adCampaignPrivate/${campaignId}`), false);
  await assert.rejects(terms({token, action: "stop"}, null), /Cancel the subscription first/);
  assert.equal((await fns.clubAdSubscriptionUpdate.run({data: {token, cancel: true}})).service.cancelAtPeriodEnd, true);
  await sync({...subs.get("sub_1"), status: "canceled"});
  assert.equal(account().isFloqRadsvcsubscribed, 0);
});

test("a company link: expires, is replaced by a new one, and can delete the details", async () => {
  reset();
  await assert.rejects(admin({action: "invite", name: "Acme", email: "nope"}), /valid email/);
  await admin({action: "invite", name: "Acme", email: "ads@acme.example"});
  await assert.rejects(admin({action: "invite", name: "ACME", email: "ads@acme.example"}), /already in the list/);
  const old = linkIn(mails[0]);
  const path = [...docs.keys()].find(key => key.startsWith("clubAdSubscriptions/"));
  await admin({action: "resend", accountId: path.split("/")[1]});
  await assert.rejects(terms({token: old}, null), /not valid or has expired/);
  const token = linkIn(mails[1]);
  docs.get(path).linkExpiresAtMs = Date.now() - 1;
  await assert.rejects(terms({token}, null), /not valid or has expired/);
  docs.get(path).linkExpiresAtMs = Date.now() + 1000;
  assert.deepEqual(await terms({token: linkIn(mails[1], "stop"), action: "stop"}, null), {stopped: true});
  assert.equal(docs.has(path), false);
  await assert.rejects(terms({token: "x".repeat(43)}, null), /not valid/);
  await assert.rejects(terms({clubId: "c1"}, null), /Sign in/);
});

test("the published terms replace the built-in text, and both copies are the same", async () => {
  reset();
  const built = require("./ad-service-terms");
  assert.equal(require("../floqr-legal-docs").template(built.SLUG).body, built.BODY);
  assert.match(built.BODY, /Payments for advertising are not refunded/);
  assert.equal((await terms()).terms.body, built.BODY);
  docs.set(`legalPublished/${built.SLUG}`, {title: "New", body: "New text", version: 2});
  await subscribe("");
  assert.equal(row().acceptances[0].termsVersion, "v2");
});

test("the paid ad form: terms first; a rejected ad is not refunded and its monthly payment stops", async () => {
  reset();
  const send = extra => fns.createAdCampaign.run({auth, data: {posterType: "club", posterId: "c1", ...extra,
    campaign: {title: "Friday", placementType: "inline", runDays: 31, paymentMode: "subscription", mediaStoragePath: "adMedia/u1/a.jpg"}}});
  await assert.rejects(send({}), /Accept the terms and conditions first/);
  assert.equal(charges.length, 0);
  const {campaignId, orderId} = await send({acceptTerms: true});
  const ad = () => docs.get(`spotAdCampaigns/${campaignId}`);
  assert.equal(ad().noRefund, 1);
  assert.equal(docs.get(`adCampaignPrivate/${campaignId}`).adTermsAcceptance.termsHash.length, 64);
  assert.match(charges[0].custom_text.submit.message, /not refunded/);
  assert.doesNotMatch(docs.get(`serviceOrders/${orderId}`).description, /are refunded/);
  await assert.rejects(fns.startAdCampaignCheckout.run({auth, data: {campaignId}}), /Accept the terms/);

  stripeSub("sub_ad");
  Object.assign(ad(), {paymentStatus: "paid", status: "pending_approval"});
  docs.get(`adCampaignPrivate/${campaignId}`).stripeSubscriptionId = "sub_ad";
  const reject = () => fns.rejectAdCampaign.run({auth, data: {campaignId, reason: "Not allowed here", refund: true}});
  const working = stripe.subscriptions.cancel;
  stripe.subscriptions.cancel = async () => { throw new Error("down"); };
  await assert.rejects(reject(), /was not rejected/);
  assert.equal(ad().status, "pending_approval");
  stripe.subscriptions.cancel = working;
  assert.equal((await reject()).refund.status, "no-refund");
  assert.deepEqual([ad().status, subs.get("sub_ad").status, refunds.length], ["rejected", "canceled", 0]);

  // Bought before s3.6.014, when a refund was promised.
  docs.set("spotAdCampaigns/old", {title: "Old", status: "pending_approval", paymentStatus: "paid"});
  docs.set("adCampaignPrivate/old", {stripePaymentIntentId: "pi_1"});
  await fns.rejectAdCampaign.run({auth, data: {campaignId: "old", reason: "Not allowed here"}});
  assert.equal(refunds.length, 1);
});

test("no form or invoice promises a refund for a new ad, and each one sends the acceptance", () => {
  const fs = require("node:fs");
  const read = name => fs.readFileSync(require("node:path").join(__dirname, "..", name), "utf8");
  const forms = {"floqr-ad-composer.js": "createAdCampaign", "ad-submit-app.js": "startAdIntakeCheckout", "floqr-sinema-listing.js": "sinemaListingCheckout"};
  for (const [name, callable] of Object.entries(forms)) {
    const source = read(name);
    assert.match(source.slice(source.indexOf(callable)), /acceptTerms: true/, name);
    assert.doesNotMatch(source, /(are|is|it) refunded|refunds it|you are refunded/, name);
  }
  for (const name of ["patron-portal.html", "admin.html", "botdee-help-repository.js", "floqr-help-pack-patron.js", "floqr-i18n-help.js", "functions/help-verbiage-public-source.json"]) {
    assert.doesNotMatch(read(name), /rejected ads are refunded|refunds it if it is not approved|refusées sont remboursées|Anzeigen werden erstattet|rechazados se reembolsan/, name);
  }
  assert.equal(require("./sinema-listing-core").publicView("x", {noRefund: 1}).noRefund, 1, "Master Admin needs it for the Reject button");
  assert.match(read("ad-submit.html"), /id="adSubmitAgree"/);
  assert.match(read("functions/sinema-listing-functions.js"), /requireAcceptance\(db, request\.data\)/);
  const {buildInvoiceLines} = require("./ad-core");
  assert.match(buildInvoiceLines({noRefund: 1}).join(" "), /not refunded/);
  assert.match(buildInvoiceLines({}).join(" "), /you are refunded/, "older invoices keep their promise");
});

test("a Si-nema listing: terms first; a rejected one is not refunded and stops billing; an older one keeps its refund", async t => {
  reset();
  // The callable looks its helpers up while it runs, so the fakes stay on here.
  Module._load = function (name, ...rest) { return fakes[name] || load.call(this, name, ...rest); };
  t.after(() => { Module._load = load; });
  const listing = {ownerUid: "u1", kind: "business", status: "draft", readyForCheckout: true, completedSteps: ["identity", "stencil", "rules", "licences", "pricing"], data: {identity: {businessName: "Cafe"}},
    quote: {firstChargeCents: 4900, monthlyCents: 4900, lines: [{code: "listing_fee", label: "Listing", cents: 4900, recurring: "month"}]}};
  docs.set("sinemaAdListings/listing1", {...listing});
  const pay = extra => sinema.sinemaListingCheckout.run({auth, data: {listingId: "listing1", ...extra}, rawRequest: {headers: {}}});
  await assert.rejects(pay({}), /Accept the terms and conditions first/);
  assert.equal(charges.length, 0);
  await pay({acceptTerms: true});
  assert.match(charges[0].custom_text.submit.message, /not refunded/);
  assert.equal(docs.get("sinemaAdListings/listing1").noRefund, 1);
  assert.equal(docs.get("sinemaAdListingPrivate/listing1").adTermsAcceptance.termsHash.length, 64);

  const boss = {uid: "m", token: {admin: true, masterAdmin: true, email: "x"}};
  const reject = id => sinema.sinemaListingReview.run({auth: boss, data: {listingId: id, decision: "reject", reason: "Not suitable for films"}});
  stripeSub("sub_s1");
  Object.assign(docs.get("sinemaAdListings/listing1"), {status: "pending_approval", paymentStatus: "paid"});
  docs.get("sinemaAdListingPrivate/listing1").stripeSubscriptionId = "sub_s1";
  const working = stripe.subscriptions.cancel;
  stripe.subscriptions.cancel = async () => { throw new Error("down"); };
  await assert.rejects(reject("listing1"), /was not rejected/);
  assert.equal(docs.get("sinemaAdListings/listing1").status, "pending_approval");
  stripe.subscriptions.cancel = working;
  assert.equal((await reject("listing1")).refund.status, "no-refund");
  assert.deepEqual([docs.get("sinemaAdListings/listing1").status, subs.get("sub_s1").status, refunds.length], ["rejected", "canceled", 0]);

  stripeSub("sub_s2");
  docs.set("sinemaAdListings/listing2", {...listing, status: "pending_approval", paymentStatus: "paid"});
  docs.set("sinemaAdListingPrivate/listing2", {stripeSubscriptionId: "sub_s2"});
  await reject("listing2");
  assert.equal(refunds.length, 1);
});

/* ---------- invoices (ADR 0043) ---------- */

const invoiceRows = () => [...docs].filter(([path]) => path.startsWith("adInvoices/")).map(([, row]) => row);
const stranger = {uid: "u9", token: {}};
const boss = {uid: "m", token: {masterAdmin: true}};
const open = (who, data) => fns.getAdInvoice.run({auth: who, data});
const listFor = async (who, data = {}) => (await fns.listAdInvoices.run({auth: who, data})).invoices.map(row => row.invoiceNumber);
const cycle = (id, orderType, orderId, extra = {}) => ({
  id, billing_reason: "subscription_cycle", amount_paid: 2500, currency: "usd", created: 1800900000, parent: {subscription_details: {metadata: {orderType, orderId}}},
  payments: {data: [{payment: {payment_intent: `pi_${id}`}}]}, lines: {data: [{period: {start: 1800900000, end: 1803500000}}]}, ...extra
});

test("a subscription has an invoice for the first payment and for each renewal, once each", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  const {orderId} = await subscribe("month");
  stripeSub("sub_1");
  const paid = {id: "cs", subscription: {id: "sub_1"}, invoice: "in_1", customer_details: {email: "billing@club.example"}};
  await fulfill(orderId, docs.get(`serviceOrders/${orderId}`), paid);
  await fulfill(orderId, docs.get(`serviceOrders/${orderId}`), paid);
  assert.equal(invoiceRows().length, 1);
  const [first] = invoiceRows();
  assert.equal(first.invoiceNumber, docs.get(`serviceOrders/${orderId}`).invoiceNumber);
  assert.deepEqual([first.accountKey, first.amountCents, first.stripePaymentIntentId, first.dataClass, first.noRefund], ["club:c1", 2500, "pi_in_1", "restricted", 1]);
  assert.equal(first.periodEndMs, 1800900000000);
  assert.ok(first.expireAt.getTime() - first.issuedAtMs > 6.9 * 365 * 86400000, "kept for the receipt period");

  renewals = [cycle("in_2", "clubAdSubscription", orderId), cycle("in_x", "staffSchedulingSubscription", orderId), cycle("in_y", "clubAdSubscription", orderId, {billing_reason: "subscription_create"}),
    cycle("in_z", "clubAdSubscription", orderId, {amount_paid: 0})];
  await fns.syncAdInvoices.run({});
  await fns.syncAdInvoices.run({});
  assert.equal(invoiceRows().length, 2);
  const second = invoiceRows().find(row => row.stripeInvoiceId === "in_2");
  assert.deepEqual([second.title, second.billToEmail, second.stripePaymentIntentId, second.periodStartMs, second.delivery.status], ["Test Club", "billing@club.example", "pi_in_2", 1800900000000, "pending"]);

  // A refund made in Stripe reaches the right invoice only.
  await fns.__adHelpers.applyInvoiceRefund({payment_intent: "pi_in_2", amount: 2500, amount_refunded: 1000});
  assert.equal(second.paymentStatus, "paid", "the old copy");
  assert.deepEqual(invoiceRows().map(row => row.paymentStatus), ["paid", "partially-refunded"]);
});

test("a renewal is invoiced as soon as Stripe reports it; the 6-hour check does not repeat it and switches the report on", async () => {
  reset();
  await save({clubAdMonthlyCents: 2500});
  const {orderId} = await subscribe("month");
  await pay(orderId, "sub_1");
  renewals = [cycle("in_2", "clubAdSubscription", orderId), cycle("in_s", "staffSchedulingSubscription", orderId)];
  const paid = event => fns.__adHelpers.onInvoicePaid(event);
  assert.equal(await paid({id: "in_2", billing_reason: "subscription_cycle"}), "written");
  assert.equal(await paid({id: "in_2", billing_reason: "subscription_cycle"}), "known", "Stripe repeats events");
  assert.equal(await paid({id: "in_s", billing_reason: "subscription_cycle"}), "not-ours");
  assert.equal(await paid({id: "in_1", billing_reason: "subscription_create"}), "not-ours", "written at checkout");
  assert.equal(invoiceRows().find(row => row.stripeInvoiceId === "in_2").stripePaymentIntentId, "pi_in_2");

  const url = "https://example.com/stripeFloqrWebhook";
  endpoints = [{id: "we_1", url, status: "enabled", enabled_events: ["charge.refunded"]}, {id: "we_2", url: "https://example.com/other", status: "enabled", enabled_events: ["charge.refunded"]}];
  await fns.syncAdInvoices.run({});
  await fns.syncAdInvoices.run({});
  assert.deepEqual(endpoints.map(row => row.enabled_events), [["charge.refunded", "invoice.paid"], ["charge.refunded"]]);
  assert.equal(invoiceRows().length, 2);
  broken = true;
  await fns.syncAdInvoices.run({}); // a key that may not change the setting does not stop the check
});

test("who can open an invoice: the person billed, the club's admins, Master Admin, a company by its link; nobody else", async () => {
  reset();
  const base = {ownerUid: "u2", accountKey: "club:c1", title: "Friday", amountCents: 4500, paymentStatus: "paid", issuedAtMs: 1, intakeTokenHash: "hash", deliverPhone: "+15550001111", stripePaymentIntentId: "pi_9"};
  docs.set("adInvoices/N1", {invoiceNumber: "N1", ...base});
  docs.set("adInvoices/N2", {invoiceNumber: "N2", ...base, ownerUid: "u3", accountKey: "promoter:u3"});
  docs.set("adInvoices/N3", {invoiceNumber: "N3", ...base, ownerUid: "", accountKey: "company:company-a"});
  const owner = {uid: "u2", token: {}};
  for (const who of [owner, auth, boss]) {
    const seen = await open(who, {invoiceNumber: "N1"});
    assert.equal(seen.amountCents, 4500);
    assert.doesNotMatch(JSON.stringify(seen), /hash|0001111|u2/);
  }
  const no = {code: "not-found"};
  await assert.rejects(open(stranger, {invoiceNumber: "N1"}), no);
  await assert.rejects(open(stranger, {invoiceNumber: "missing"}), no);
  await assert.rejects(open(auth, {invoiceNumber: "N2"}), no);
  await assert.rejects(open(auth, {invoiceNumber: "N3"}), no);
  await assert.rejects(open(null, {invoiceNumber: "N1"}), {code: "unauthenticated"});
  assert.deepEqual(await listFor(auth, {clubId: "c1"}), ["N1"]);
  assert.deepEqual(await listFor(owner, {clubId: "c1"}), ["N1"], "an ad poster sees what they paid for");
  assert.deepEqual(await listFor(stranger, {clubId: "c1"}), []);
  assert.deepEqual(await listFor(auth), []);

  const crypto = require("node:crypto");
  const token = "a".repeat(43);
  docs.set("clubAdSubscriptions/company-a", {kind: "company", name: "Acme", contactEmail: "ads@acme.example", isFloqRadsvcsubscribed: 1, linkHash: crypto.createHash("sha256").update(token).digest("hex")});
  assert.deepEqual(await listFor(null, {token}), ["N3"]);
  assert.equal((await open(null, {invoiceNumber: "N3", companyToken: token})).invoiceNumber, "N3");
  await assert.rejects(open(null, {invoiceNumber: "N1", companyToken: token}), no);
});

test("an invoice is sent once, its link opens the page, and Master Admin can send a failed one again", async () => {
  reset();
  docs.set("adInvoices/N1", {invoiceNumber: "N1", ownerUid: "u1", billToEmail: "a@b.example", title: "Friday", amountCents: 4500, paymentStatus: "paid", noRefund: 1, delivery: {status: "pending"}});
  const created = () => fns.onAdInvoiceCreated.run({data: {}, params: {invoiceNumber: "N1"}});
  broken = true;
  await created();
  assert.deepEqual([docs.get("adInvoices/N1").delivery.status, docs.get("adInvoices/N1").delivery.email.ok, docs.get("adInvoices/N1").delivery.inbox.ok], ["failed", false, true]);
  broken = false;
  await created();
  assert.equal(mails.length, 0, "a repeated trigger does not send");
  const again = await fns.resendAdInvoice.run({auth: boss, data: {invoiceNumber: "N1"}});
  assert.deepEqual([again.failed, again.channels, mails.length], [false, ["email"], 1]);
  assert.match(mails[0].textBody, /ad-invoice\.html\?n=N1/);
  assert.match(Buffer.from(mails[0].pdfBase64, "base64").toString("latin1"), /Confidential/);
  const page = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "ad-invoice-app.js"), "utf8");
  assert.match(page, /params\.get\("n"\) \|\| params\.get\("invoice"\)/, "links in older emails still open");
});

test("a pay-later ad: due date and billing email from its account; cancelled when the ad is rejected; no staff email on a live ad", async () => {
  reset();
  docs.set("adInvoiceAccounts/club:c1", {enabled: true, netDays: 30, billingEmail: "accounts@club.example", contractRef: "K-7"});
  const make = () => fns.createAdCampaign.run({auth, data: {posterType: "club", posterId: "c1", acceptTerms: true,
    campaign: {title: "Friday", placementType: "inline", runDays: 7, paymentMode: "invoice", mediaStoragePath: "adMedia/u1/a.jpg"}}});
  const one = await make();
  const inv = () => docs.get(`adInvoices/${one.invoiceNumber}`);
  assert.deepEqual([inv().billToEmail, inv().contractRef, Math.round((inv().dueAtMs - inv().issuedAtMs) / 86400000), inv().paymentStatus], ["accounts@club.example", "K-7", 30, "invoiced"]);
  await fns.rejectAdCampaign.run({auth: boss, data: {campaignId: one.campaignId, reason: "Not allowed here"}});
  assert.equal(inv().paymentStatus, "void");
  await assert.rejects(fns.markAdInvoicePaid.run({auth: boss, data: {campaignId: one.campaignId, reference: "check 12"}}), /no open invoice/);

  const two = await make();
  await fns.markAdInvoicePaid.run({auth: boss, data: {campaignId: two.campaignId, reference: "check 12"}});
  assert.deepEqual([docs.get(`adInvoices/${two.invoiceNumber}`).paymentStatus, docs.get(`adInvoices/${two.invoiceNumber}`).paidReference], ["paid", "check 12"]);
  await fns.approveAdCampaign.run({auth: boss, data: {campaignId: two.campaignId}});
  assert.equal(docs.get(`spotAdCampaigns/${two.campaignId}`).approvedByEmail, undefined);
  assert.ok("approvedByEmail" in docs.get(`adCampaignPrivate/${two.campaignId}`));
});

test("a card payment that Stripe returns as a whole record is stored by its id", async () => {
  reset();
  docs.set("spotAdCampaigns/ad1", {title: "Friday", status: "awaiting_payment", posterKey: "club:c1", publishedByUid: "u1", noRefund: 1, placementType: "inline"});
  docs.set("adCampaignPrivate/ad1", {ownerUid: "u1"});
  await fns.__adHelpers.fulfillAdOrder("o1", {campaignId: "ad1", amountCents: 4500, orderType: "adCampaign"}, {id: "cs", payment_intent: {id: "pi_7"}, customer: {id: "cus_7"}});
  assert.equal(docs.get("adCampaignPrivate/ad1").stripePaymentIntentId, "pi_7");
  assert.equal(invoiceRows()[0].stripePaymentIntentId, "pi_7");
});

test("export has the invoices; deleting the account keeps them without the person", async () => {
  reset();
  const billing = require("./ad-invoices");
  docs.set("adInvoices/N1", {invoiceNumber: "N1", ownerUid: "u1", accountKey: "promoter:u1", posterKey: "promoter:u1", title: "My night", billToName: "Pat", billToEmail: "p@x.example", deliverPhone: "+1", amountCents: 4500, paymentStatus: "paid"});
  docs.set("adCampaignPrivate/a1", {ownerUid: "u1", contactEmail: "p@x.example"});
  docs.set("adCampaignPrivate/a2", {ownerUid: "u1", contactEmail: "p@x.example", stripeSubscriptionId: "sub_1"});
  const out = await billing.exportAdBilling(db, "u1");
  assert.deepEqual([out.invoices[0].billToEmail, out.adContacts.length], ["p@x.example", 2]);
  assert.deepEqual(await billing.eraseAdBilling(db, "u1"), {invoicesKeptWithoutName: 1, contactsDeleted: 1, contactsTombstoned: 1});
  assert.equal(docs.get("adInvoices/N1").amountCents, 4500);
  assert.doesNotMatch(JSON.stringify([...docs].filter(([path]) => path.startsWith("ad"))), /u1"|Pat|p@x|My night/);
  assert.equal(docs.get("adCampaignPrivate/a2").cancelBillingRequired, true);
});

test("labels and rules: invoices and ad contacts are restricted, and browsers cannot read them", () => {
  const fs = require("node:fs");
  const dc = require("./data-classification-core");
  const access = dc.parseRulesAccess(fs.readFileSync(require("node:path").join(__dirname, "..", "firestore.rules"), "utf8"));
  for (const name of ["adInvoices", "adCampaignPrivate"]) {
    assert.deepEqual(access[name], {read: "master", write: "none"});
    const row = dc.CATALOG.find(item => item.collection === name);
    assert.deepEqual([row.classificationLevel || dc.deriveLevel(row), row.containsPII], ["restricted", 1], name);
  }
});

test("a signed-out visitor to an invoice link is offered sign-in, not left waiting", () => {
  const read = name => require("node:fs").readFileSync(require("node:path").join(__dirname, "..", name), "utf8");
  assert.match(read("ad-invoice.html"), /data-floqr-public/, "public pages are never moved to sign-in");
  assert.match(read("ad-invoice.html"), /id="adInvoiceSignInBtn"/);
  assert.doesNotMatch(read("ad-invoice-app.js"), /redirectToLogin/);
});

test("issue 11 (s3.6.047): the ad invoice page sends a signed-out visitor to the main FLOQR sign-in, not a Google-only button", () => {
  const fs = require("node:fs"), path = require("node:path");
  const app = fs.readFileSync(path.join(__dirname, "..", "ad-invoice-app.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "..", "ad-invoice.html"), "utf8");
  assert.doesNotMatch(app, /GoogleAuthProvider|signInWithPopup/);
  assert.match(app, /FLOQRSessionShell\?\.loginHref\?\.\(\)/);
  assert.match(app, /window\.location\.replace\(signInHref\(\)\)/);
  assert.match(html, /<a id="adInvoiceSignInBtn"[^>]*href="\.\/\?profileRequired=sign-in"/);
  assert.doesNotMatch(html, /Sign in with Google/);
  // Private links (token, or number plus company token) still open without a session.
  assert.match(app, /if \(token\) \{ fetchInvoice\(\{token\}\); return; \}/);
  assert.match(app, /if \(companyToken\) \{ fetchInvoice\(\{invoiceNumber: number, companyToken\}\); return; \}/);
});
