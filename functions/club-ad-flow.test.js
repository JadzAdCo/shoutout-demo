"use strict";
/* Club ads end to end (s3.6.011, ADR 0040): the real callables against an in-memory database and a fake Stripe. */
const test = require("node:test");
const assert = require("node:assert");
const Module = require("node:module");

const docs = new Map();
let nextId = 0;
const snap = path => ({id: path.split("/")[1], exists: docs.has(path), data: () => docs.get(path)});
const ref = path => ({
  id: path.split("/")[1],
  get: async () => snap(path),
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
const firestore = Object.assign(() => ({collection}), {FieldValue: {serverTimestamp: () => "now"}});
const charges = [];
const fakes = {
  "firebase-admin": {
    apps: [1],
    firestore,
    storage: () => ({bucket: () => ({name: "b", file: () => file})}),
    auth: () => ({getUserByEmail: async () => ({uid: "master"})})
  },
  stripe: function Stripe() {
    return {checkout: {sessions: {create: async params => { charges.push(params); return {id: "cs_1", url: "https://checkout.example/1"}; }}}};
  },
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
const quote = async () => (await fns.getAdPostingIdentities.run({auth, data: {}})).identities.find(row => row.key === "club:c1").clubAd;
const reset = () => { docs.clear(); charges.length = 0; docs.set("clubLocations/c1", {locationName: "Test Club", adminUids: ["u1"]}); };

test("launch: free, straight to approval, no charge", async () => {
  reset();
  const result = await submit();
  assert.equal(result.status, "pending_approval");
  const ad = docs.get(`spotAdCampaigns/${result.campaignId}`);
  assert.deepEqual([ad.paymentMode, ad.paymentStatus, ad.priceCents], ["free", "waived", 0]);
  assert.equal(charges.length, 0);
});

test("paid: launch ads do not use the allowance; then the set price goes to card checkout", async () => {
  reset();
  await submit();
  await new Promise(resolve => setTimeout(resolve, 5));
  await save({clubAdsPaid: 1, clubAdPriceCents: 2500, clubAdFreePerClub: 1});
  assert.equal((await quote()).freeLeft, 1);
  assert.equal((await submit()).status, "pending_approval");
  assert.deepEqual(await quote(), {paid: true, freeLeft: 0, priceCents: 2500, ready: true});

  const result = await submit({priceCents: 1, paid: false});
  assert.equal(result.checkoutUrl, "https://checkout.example/1");
  assert.equal(charges.length, 1);
  assert.equal(charges[0].line_items[0].price_data.unit_amount, 2500, "a price sent by the browser is ignored");
  const ad = docs.get(`spotAdCampaigns/${result.campaignId}`);
  assert.deepEqual([ad.status, ad.paymentStatus, ad.priceCents], ["awaiting_payment", "unpaid", 2500]);
});

test("saving other settings later does not restart the allowance", async () => {
  reset();
  await save({clubAdsPaid: 1, clubAdPriceCents: 2500, clubAdFreePerClub: 1});
  const since = docs.get("adSettings/global").clubAdPaidSinceMs;
  await submit();
  await new Promise(resolve => setTimeout(resolve, 5));
  await save({clubAdsPaid: 1, splashSeconds: 6});
  assert.equal(docs.get("adSettings/global").clubAdPaidSinceMs, since);
  assert.equal((await quote()).paid, true);
});

test("the switch cannot go on without a price Stripe accepts", async () => {
  reset();
  await assert.rejects(save({clubAdsPaid: 1}), /Set the club ad price/);
  await assert.rejects(save({clubAdsPaid: 1, clubAdPriceCents: 25}), /at least \$0\.50/);
  assert.equal(docs.has("adSettings/global"), false);
});

test("an old paid switch with no price refuses and writes nothing", async () => {
  reset();
  docs.set("adSettings/global", {clubAdsPaid: 1});
  await assert.rejects(submit(), /has not set the price yet/);
  assert.equal([...docs.keys()].some(path => path.startsWith("spotAdCampaigns/")), false);
});

test("someone who does not run the club is refused", async () => {
  reset();
  await assert.rejects(submit({clubId: "c2"}), /cannot post ads/);
});
