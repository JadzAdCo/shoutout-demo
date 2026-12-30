"use strict";
// s3.6.096 (ADR 0062): Master Admin can stop ads and event tracking, and every change is logged with it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("./service-switches-core");
const {EVENTS} = require("./event-tracking");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const REASON = "Advertiser complaint";
const nothing = core.normalize();

test("with nothing saved, ads run and tracking does not", () => {
  const on = Object.fromEntries(core.rows(nothing).map(row => [row.id, row.on]));
  assert.equal(on.ads, true);
  assert.equal(on["ads:rydr"], true);
  assert.equal(on.tracking, false);
  assert.equal(core.rows(nothing).length, 3 + Object.keys(core.PLACEMENTS).length + Object.keys(EVENTS).length);
});

test("each switch turns off and back on, and leaves the others alone", () => {
  let state = {ads: {stopped: false, stoppedPlacements: ["rydr"], compareCounts: false}, tracking: {on: true, blockedEvents: ["Rydr Requested"]}};
  const flip = (id, on) => {
    const made = core.change(state, {id, on, reason: REASON}, {keySaved: true});
    assert.equal(made.error, undefined, made.error);
    const group = made.collection === "adControls" ? "ads" : "tracking";
    state = core.normalize({...state, [group]: {...state[group], ...made.patch}});
  };
  for (const row of core.rows(state)) {
    const before = core.rows(state);
    flip(row.id, !row.on);
    assert.deepEqual(core.rows(state).filter((next, i) => next.on !== before[i].on).map(next => next.id), [row.id]);
    flip(row.id, row.on);
    assert.deepEqual(core.rows(state), before);
  }
});

test("a change needs a known switch, a reason and something to change; tracking needs a key to start, never to stop", () => {
  const error = (input, state = nothing, options) => core.change(state, {reason: REASON, ...input}, options).error;
  assert.match(error({id: "ads:billboard", on: false}), /Unknown/);
  assert.match(error({id: "tracking:toString", on: false}), /Unknown/);
  assert.match(error({id: "ads", on: "no"}), /on or off/);
  assert.match(error({id: "ads", on: false, reason: "   short  "}), /reason/);
  assert.match(error({id: "ads", on: true}), /already on/);
  assert.match(error({id: "tracking", on: true}), /key first/);
  assert.equal(error({id: "tracking", on: false}, core.normalize({tracking: {on: true}})), undefined);
});

/* The functions, with a small stand-in for Firestore that applies a transaction only if it finishes. */
function server({stores = {}, admin: isAdmin = true, key = "wk"} = {}) {
  const snapOf = (name, id) => ({id, exists: !!stores[name]?.[id], data: () => stores[name]?.[id]});
  const ref = (name, id) => ({name, id});
  let made = 0;
  const db = {
    collection: name => ({
      doc: id => ref(name, id || `auto${++made}`),
      orderBy: () => ({limit: () => ({query: name})})
    }),
    getAll: async (...list) => list.map(row => snapOf(row.name, row.id)),
    runTransaction: async fn => {
      const writes = [];
      const get = async target => (target.query
        ? {docs: Object.values(stores[target.query] || {}).sort((a, b) => b.seq - a.seq).map(row => ({data: () => row}))}
        : snapOf(target.name, target.id));
      const out = await fn({get, getAll: async (...list) => Promise.all(list.map(get)), set: (target, row, options) => writes.push([target, row, options])});
      for (const [target, row, options] of writes) {
        stores[target.name] = stores[target.name] || {};
        stores[target.name][target.id] = options?.merge ? {...stores[target.name][target.id], ...row} : row;
      }
      return out;
    }
  };
  const Module = require("node:module");
  const original = Module._load;
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const fake = {
    "firebase-admin": {apps: [1], firestore: Object.assign(() => db, {FieldValue: {serverTimestamp: () => "now"}}), auth: () => ({})},
    "firebase-functions/v2/https": {onCall: (_, fn) => fn, HttpsError},
    "firebase-functions/params": {defineSecret: () => ({value: () => key})},
    "./sos2fa-functions": {assertSos2faSession: async () => { if (!isAdmin) throw new HttpsError("permission-denied", "No."); return {email: "owner@example.com", sessionId: "s1"}; }}
  };
  for (const file of ["./feature-services-functions", "./service-switches-functions"]) delete require.cache[require.resolve(file)];
  Module._load = function (request, ...rest) { return fake[request] || original.call(this, request, ...rest); };
  try {
    return {stores, ...require("./service-switches-functions")};
  } finally {
    Module._load = original;
  }
}
const ask = data => ({auth: {uid: "u1", token: {email: "owner@example.com"}}, rawRequest: {headers: {}}, data});

test("a change saves the switch and its log entry together, and the log shows tampering", async () => {
  const s = server({stores: {adControls: {global: {stoppedPlacements: ["rydr"]}}}});
  const {switches} = await s.setServiceSwitch(ask({id: "ads", on: false, reason: REASON}));
  assert.equal(switches.find(row => row.id === "ads").on, false);
  assert.equal(switches.find(row => row.id === "ads:rydr").on, false);
  assert.equal(s.stores.adControls.global.stopped, true);
  await s.setServiceSwitch(ask({id: "tracking", on: true, reason: REASON}));
  assert.equal(s.stores.trackingSettings.global.on, true);

  const seen = await s.getServiceSwitches(ask({}));
  assert.deepEqual(seen.changes.map(row => [row.id, row.on, row.by]), [["tracking", true, "owner@example.com"], ["ads", false, "owner@example.com"]]);
  assert.deepEqual(seen.log, {ok: true, checked: 2, issue: ""});

  Object.values(s.stores.featureServiceAuditLogs)[0].reason = "Something else";
  assert.equal((await s.getServiceSwitches(ask({}))).log.ok, false);
});

test("a refused change writes nothing, and only a Master Admin with the second step gets in", async () => {
  const s = server({key: "not-configured"});
  await assert.rejects(s.setServiceSwitch(ask({id: "tracking", on: true, reason: REASON})), /key first/);
  assert.equal((await s.getServiceSwitches(ask({}))).keySaved, false);
  assert.deepEqual(Object.keys(s.stores), []);
  const outsider = server({admin: false});
  for (const name of ["getServiceSwitches", "setServiceSwitch"]) await assert.rejects(outsider[name](ask({id: "ads", on: false, reason: REASON})), {code: "permission-denied"});
  assert.equal(outsider.stores.adControls, undefined);
});

/* ---------- the page side ---------- */

async function page(controls) {
  let listener;
  const store = new Map();
  const window = {};
  const doc = (name, id) => ({
    get: async () => ({exists: false, data: () => undefined}),
    onSnapshot: (next, fail) => { listener = next; controls === "refused" ? fail(new Error("no")) : next({data: () => controls}); return () => {}; }
  });
  const db = {collection: name => ({doc: id => doc(name, id), where: () => ({limit: () => ({get: async () => ({docs: []})})})})};
  vm.runInNewContext(read("ad-campaigns.js"), {window, console, document: {}, localStorage: {getItem: key => store.get(key) || null, setItem: (key, value) => store.set(key, value)}});
  await window.FLOQRAdCampaigns.loadFirestoreSpotAds(db);
  return {ads: window.FLOQRAdCampaigns, update: value => listener({data: () => value})};
}

test("the page shows no ad in a stopped place, and picks up a change without a reload", async () => {
  const {ads, update} = await page(undefined);
  assert.ok(ads.pickCampaign("clubs"));
  assert.ok(ads.pickCampaign("rydr"));
  update({stoppedPlacements: ["search"]});
  for (const slot of ["default", "clubs", "events", "lounges", "beach-clubs"]) assert.equal(ads.pickCampaign(slot), null, slot);
  assert.ok(ads.pickCampaign("rydr"));
  update({stoppedPlacements: ["translate"]});
  assert.equal(ads.pickCampaign("translate-lobby"), null);
  update({stopped: true});
  for (const slot of ["default", "shoutout", "mingl", "mingl-gist", "rydr", "translate"]) {
    assert.equal(ads.pickCampaign(slot), null, slot);
    for (const campaign of ads.campaigns()) assert.equal(ads.scoreCampaign(campaign, {}, slot), -999);
  }
  update({});
  assert.ok(ads.pickCampaign("clubs"));
});

test("an unreadable switch record leaves ads as they were", async () => {
  assert.ok((await page("refused")).ads.pickCampaign("clubs"));
});

test("every placement in Master Admin is one the page knows, and the panel is wired", () => {
  const used = new Set(["search", ...[...read("ad-campaigns.js").match(/PLACEMENT_OF = Object\.freeze\(\{([^}]*)\}/)[1].matchAll(/: "(\w+)"/g)].map(match => match[1])]);
  assert.deepEqual([...used].sort(), Object.keys(core.PLACEMENTS).sort());
  assert.match(read("master-admin.html"), /data-panel="adSwitches"[\s\S]*<section id="adSwitches"/);
  for (const file of ["master-admin-app.js", "sos2fa.js"]) assert.match(read(file), /"adSwitches"/);
  assert.match(read("master-ad-management.js"), /adSwitches: \["adSwitchesHost", mountSwitches\]/);
  assert.match(read(".github/workflows/functions-ci.yml"), /getServiceSwitches setServiceSwitch/);
});
