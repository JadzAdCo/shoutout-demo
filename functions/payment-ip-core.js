/* Checkout IP addresses: pure logic. I/O: ./payment-ip-functions.js. ADR: docs/adr/0056-payment-ip-and-text-approvals.md. */
"use strict";

const {text, addMonths, DAY_MS} = require("./shoutout-evidence-core");

const LOG = "paymentIpLog";
const KEEP_MONTHS = 12;
/** Card networks usually give 120 days to dispute, counted from the event for something booked ahead. */
const DISPUTE_WINDOW_DAYS = 120;
const CLOSED_DISPUTE = Object.freeze(["won", "lost", "warning_closed", "prevented"]);

/** Midday UTC of the booked day, or 0. Order types name the date differently. */
function eventMs(order = {}) {
  const shoutout = order.payload?.shoutout || {};
  for (const value of [order.night, order.payload?.night, order.serviceDate, order.payload?.serviceDate, shoutout.serviceDate, shoutout.eventDate, order.payload?.eventDate]) {
    const day = /^(\d{4}-\d{2}-\d{2})/.exec(text(value, 40));
    const ms = day ? Date.parse(`${day[1]}T12:00:00Z`) : NaN;
    if (Number.isFinite(ms)) return ms;
  }
  return 0;
}

/** 12 months after the checkout, or 120 days after the event when that is later (never more than 3 years ahead). */
function keepUntil(order, checkoutMs) {
  const event = Math.min(eventMs(order), addMonths(checkoutMs, 36));
  return Math.max(addMonths(checkoutMs, KEEP_MONTHS), event ? event + DISPUTE_WINDOW_DAYS * DAY_MS : 0);
}

function buildRow({orderId, order = {}, ip = "", browser = "", checkoutMs}) {
  return {
    orderId: text(orderId, 160),
    ownerUid: text(order.ownerUid, 128),
    orderType: text(order.orderType, 60),
    ip: text(ip, 80),
    browser: text(browser, 300),
    checkoutMs,
    retainUntilMs: keepUntil(order, checkoutMs)
  };
}

const isDisputeClosed = (status, eventType = "") => eventType === "charge.dispute.closed" || CLOSED_DISPUTE.includes(text(status, 80));

/** The checkout address an order from before this log still carries, wherever it sits. */
function ipOnOrder(order = {}) {
  return text(order.clientIp || order.receipt?.clientIp || order.payload?.shoutout?.clientIp, 80);
}

const RECEIPT_LINES = /^(Checkout IP|Approx\. location):.*(\r?\n|$)/gm;
/** A stored receipt message without its IP address and location lines. */
function cleanReceiptBody(body) {
  return String(body || "").replace(RECEIPT_LINES, "");
}

module.exports = {LOG, KEEP_MONTHS, DISPUTE_WINDOW_DAYS, eventMs, keepUntil, buildRow, isDisputeClosed, ipOnOrder, cleanReceiptBody};
