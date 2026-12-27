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
const firestore = Object.assign(() => db, {FieldValue: {serverTimestamp: () => "now"}});
/* Fake Stripe: subscriptions and checkout sessions it was asked to make or change. */
const subs = new Map();
const sessions = new Map();
const charges = [];
const stripe = {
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
  "./twilio-log": {...require("./twilio-log"), sendTwilioMessagesApi: async sms => { texts.push(sms); return {ok: true}; }},
  "./sos2fa-functions": {assertSos2faSession: async () => ({email: "", sessionId: "s"})}
};
const load = Module._load;
Module._load = function (name, ...rest) { return fakes[name] || load.call(this, name, ...rest); };
process.env.STRIPE_SECRET_KEY = "fake";
const fns = require("./ad-functions");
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
const reset = () => { [docs, subs, sessions].forEach(m => m.clear()); charges.length = 0; mails.length = 0; texts.length = 0; broken = false; docs.set("clubLocations/c1", {locationName: "Test Club", adminUids: ["u1"]}); };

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
  assert.match(built.BODY, /Subscription payments are not refunded/);
  assert.equal((await terms()).terms.body, built.BODY);
  docs.set(`legalPublished/${built.SLUG}`, {title: "New", body: "New text", version: 2});
  await subscribe("");
  assert.equal(row().acceptances[0].termsVersion, "v2");
});
