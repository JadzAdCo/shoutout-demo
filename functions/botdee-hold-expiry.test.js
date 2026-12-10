"use strict";

/* s3.4.016 — VIP reserV card state follows the hold: it survives a reload or paused chat while live,
   and goes away when the 30-minute hold, the pass night, or a 30-minute idle draft is over. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

function loadSmartView(uid) {
  const {createContext, runInContext} = require("vm");
  const mem = new Map();
  const ctx = createContext({window: {}, document: null, console, URL, URLSearchParams, setTimeout, clearTimeout,
    location: {href: "https://jadzadco.github.io/shoutout-demo/botdee.html", origin: "https://jadzadco.github.io", pathname: "/shoutout-demo/botdee.html"}});
  ctx.window = ctx;
  ctx.global = ctx;
  ctx.localStorage = {getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k)};
  ctx.firebase = {auth: () => ({currentUser: uid ? {uid} : null})};
  ctx.FLOQRI18n = {t: (key, fallback) => fallback || key};
  runInContext(read("botdee-smartview.js"), ctx);
  return {sv: ctx.FLOQRBotDeeSmartView, mem};
}

const NOW = Date.UTC(2026, 11, 12, 23);
const vip = extra => Object.assign({kind: "botDeeVip", mode: "draft", venueName: "Aurelia", clubLocationId: "temp-democlub-1", night: "2026-12-12"}, extra || {});

test("expiry follows the hold clock, the pass night, or 30 minutes for a draft", () => {
  const {sv} = loadSmartView("u1");
  const store = sv.__vipCardStore;
  assert.equal(store.vipCardExpiresAtMs(vip({mode: "hold", holdExpiresAtMs: NOW + 1000}), NOW), NOW + 1000);
  assert.equal(store.vipCardExpiresAtMs(vip({mode: "pass"}), NOW), Date.UTC(2026, 11, 13, 10));
  assert.equal(store.vipCardExpiresAtMs(vip(), NOW), NOW + 30 * 60 * 1000);
});

test("a live card is stored for this patron and dropped once expired or for another patron", () => {
  const {sv, mem} = loadSmartView("u1");
  const store = sv.__vipCardStore;
  assert.equal(store.saveVipCard(vip({mode: "hold", holdExpiresAtMs: NOW + 60000, map: {imageUrl: "x"}}), NOW), true);
  const saved = JSON.parse(mem.get(store.VIP_CARD_STORE));
  assert.equal(saved.uid, "u1");
  assert.equal(saved.view.map, undefined, "floor map is not stored");
  assert.ok(store.storedVipCard("u1", NOW + 1000));
  assert.equal(store.storedVipCard("someone-else", NOW + 1000), null);
  assert.equal(mem.has(store.VIP_CARD_STORE), false, "another patron clears it");

  store.saveVipCard(vip({mode: "hold", holdExpiresAtMs: NOW + 60000}), NOW);
  assert.equal(store.storedVipCard("u1", NOW + 61000), null, "expired hold is dropped");
  assert.equal(store.saveVipCard(vip({mode: "cancelled"}), NOW), false, "cancelled cards are not stored");
});

test("signed-out visitors never store a card", () => {
  const {sv, mem} = loadSmartView("");
  assert.equal(sv.__vipCardStore.saveVipCard(vip(), NOW), false);
  assert.equal(mem.size, 0);
});

test("chat restores the card after sign-in, and the dock clears storage", () => {
  assert.match(read("bot-dee-chat.js"), /FLOQRBotDeeSmartView\?\.restoreVipCard\?\.\(user\.uid\)/);
  const src = read("botdee-smartview.js");
  assert.match(src, /function clearVipPreviewDock\(\) \{\s*forgetVipCard\(\);/);
  assert.match(src, /lastVipView = view;\s*saveVipCard\(view\);\s*armVipDockExpiry\(view\);/);
  assert.match(src, /if \(vipHoldClock\) return; \/\/ the open card's own clock/);
});
