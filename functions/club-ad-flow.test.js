"use strict";
/* Club ads end to end (s3.6.011, ADR 0040): the real callables against an in-memory database and a fake Stripe. */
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
const fakes = {
  "firebase-admin": {
    apps: [1],
    firestore,
    storage: () => ({bucket: () => ({name: "b", file: () => file})}),
    auth: () => ({getUserByEmail: async () => ({uid: "master"})})
  },
  stripe: function Stripe() { return stripe; },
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
const subscribe = (interval, who = auth) => fns.clubAdSubscribe.run({auth: who, data: {clubId: "c1", interval}});
const change = cancel => fns.clubAdSubscriptionUpdate.run({auth, data: {clubId: "c1", cancel}});
const {fulfillClubAdSubscription: fulfill, syncClubAdSubscription: sync} = fns.__adHelpers;
const row = () => docs.get("clubAdSubscriptions/c1");
const soon = () => Math.floor(Date.now() / 1000) + 30 * 86400;
const stripeSub = (id, extra = {}) => { const s = {id, status: "active", customer: "cus_1", metadata: {clubId: "c1"}, items: {data: [{current_period_end: soon()}]}, ...extra}; subs.set(id, s); return s; };
const pay = async (orderId, id) => { stripeSub(id); sessions.forEach(x => { x.status = "complete"; }); return fulfill(orderId, docs.get(`serviceOrders/${orderId}`), {id: "cs", subscription: id}); };
const reset = () => { [docs, subs, sessions].forEach(m => m.clear()); charges.length = 0; docs.set("clubLocations/c1", {locationName: "Test Club", adminUids: ["u1"]}); };

test("at $0 a club ad is free and goes straight to approval", async () => {
  reset();
  assert.deepEqual(await service(), {free: true, subscribed: false, canPost: true, canManage: true, monthlyCents: 0, yearlyCents: 0});
  const ad = docs.get(`spotAdCampaigns/${(await submit()).campaignId}`);
  assert.deepEqual([ad.status, ad.paymentMode, ad.paymentStatus, ad.priceCents], ["pending_approval", "free", "waived", 0]);
  assert.equal(charges.length, 0);
  await assert.rejects(subscribe("month"), /not offered/);
});

for (const [interval, cents] of [["month", 2500], ["year", 25000]]) {
  test(`with a price, a club subscribes (${interval}) and then makes ads with no further charge`, async () => {
    reset();
    await save({clubAdMonthlyCents: 2500, clubAdYearlyCents: 25000});
    await assert.rejects(submit(), /Subscribe to FLOQR advertising/);
    const {orderId, checkoutUrl} = await subscribe(interval);
    assert.equal(checkoutUrl, "https://checkout.example/cs_1");
    assert.equal(charges[0].mode, "subscription");
    assert.deepEqual([charges[0].line_items[0].price_data.unit_amount, charges[0].line_items[0].price_data.recurring.interval], [cents, interval]);
    await assert.rejects(submit(), /Subscribe/, "not before payment");
    await pay(orderId, "sub_1");
    const s = await service();
    assert.deepEqual([s.subscribed, s.canPost, s.interval, s.priceCents], [true, true, interval, cents]);
    assert.ok(row().expireAt.getTime() > Date.now() + 2 * 365 * 86400000);
    assert.equal((await submit()).status, "pending_approval");
    assert.equal(charges.length, 1);
    await assert.rejects(subscribe(interval), /already has/);
  });
}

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
  await assert.rejects(submit(), /Subscribe/);
  await sync({...subs.get("sub_1"), status: "active"});
  assert.equal(row().status, "canceled", "a late event does not revive it");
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
