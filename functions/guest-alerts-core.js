/* BOT DEE guest alerts (test only, ADR 0071): "your order is ready", "your table is ready", "a table just opened up".
 * Pure rules, no database. An alert holds a number and a state: never a name, phone number or email. */
"use strict";
const crypto = require("node:crypto");

const KINDS = ["order", "table", "open"];
const LANGS = ["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"];
const KEEP_MS = 24 * 60 * 60 * 1000;
const OFFER_MS = 5 * 60 * 1000;
const MAX_ALERTS = 200; // per board, so a leaked join code can't fill the database

const text = (value, max) => String(value ?? "").trim().slice(0, max);
const newKey = () => crypto.randomBytes(16).toString("hex");
const lang = value => (LANGS.includes(value) ? value : "en");

function sameKey(given, kept) {
  const a = Buffer.from(String(given || "")), b = Buffer.from(String(kept || ""));
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Works in FloqR's test project and the local emulator only. The live project is refused. */
function isTestProject(env) {
  return env.FUNCTIONS_EMULATOR === "true" || /^floqr-test-[a-z0-9]+$/.test(String(env.GCLOUD_PROJECT || env.GOOGLE_CLOUD_PROJECT || ""));
}

/** Order changes in one Clover webhook message. Clover sends "O:<order id>" and never says that food is ready. */
function cloverOrderEvents(payload) {
  const found = [];
  const merchants = payload?.merchants && typeof payload.merchants === "object" ? payload.merchants : {};
  for (const [merchantId, updates] of Object.entries(merchants)) {
    for (const update of Array.isArray(updates) ? updates : []) {
      const [, orderId] = /^O:([A-Za-z0-9]{1,40})$/.exec(String(update?.objectId || "")) || [];
      if (orderId && ["CREATE", "UPDATE", "DELETE"].includes(update.type)) found.push({merchantId, orderId, type: update.type});
    }
  }
  return found;
}

/** Orders read from Clover, as the message Clover's webhook would send, plus the number to call out for each.
 *  A shop that prints no order title gets the last four characters of the order's id. Everything else is dropped. */
function cloverOrdersAsMessage(merchantId, elements, sinceMs) {
  const numbers = new Map(), updates = [];
  for (const order of Array.isArray(elements) ? elements : []) {
    const id = String(order?.id || "");
    if (!/^[A-Za-z0-9]{4,40}$/.test(id) || !(Number(order.createdTime) >= sinceMs)) continue;
    const title = text(order.title, 12).replace(/[^\p{L}\p{N} #-]/gu, "");
    numbers.set(id, title || id.slice(-4).toUpperCase());
    updates.push({objectId: `O:${id}`, type: "CREATE", ts: Number(order.createdTime)});
  }
  return {payload: {merchants: {[merchantId]: updates}}, numbers};
}

/** What a guest's page shows for one alert. */
function guestView(alert, board, nowMs) {
  const base = {kind: alert.kind, number: alert.number, venue: board.name};
  if (alert.state === "done") return {...base, state: "done"};
  if (alert.kind !== "open") return {...base, state: alert.state};
  if (alert.state === "accepted") return {...base, state: "accepted"};
  const offer = board.offer;
  if (!offer || nowMs - offer.atMs > OFFER_MS || alert.createdAtMs > offer.atMs) return {...base, state: "waiting"};
  return {...base, state: offer.takenBy ? "missed" : "offered"};
}

/** What the TV shows: numbers only, newest ready ones first. */
function tvView(alerts) {
  const shown = alerts.filter(one => one.kind !== "open");
  const row = one => ({id: one.id, kind: one.kind, number: one.number, lang: one.lang, readyAtMs: one.readyAtMs || 0});
  return {
    ready: shown.filter(one => one.state === "ready").sort((a, b) => b.readyAtMs - a.readyAtMs).slice(0, 8).map(row),
    preparing: shown.filter(one => one.state === "waiting" && one.kind === "order").sort((a, b) => a.createdAtMs - b.createdAtMs).slice(0, 12).map(row)
  };
}

module.exports = {KINDS, LANGS, KEEP_MS, OFFER_MS, MAX_ALERTS, text, newKey, lang, sameKey, isTestProject, cloverOrderEvents, cloverOrdersAsMessage, guestView, tvView};
