/* The IP address used at checkout, kept apart from orders and receipts: server-only, 12 months, longer while a card
 * dispute is open. Logic: ./payment-ip-core.js. ADR: docs/adr/0056-payment-ip-and-text-approvals.md.
 * Nothing here may stop a payment: callers in the payment flow use the try* functions. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const core = require("./payment-ip-core");
const {text} = require("./shoutout-evidence-core");
const {RECEIPT_TYPES} = require("./receipt-retention-core");
const {trustedClientIp} = require("./trusted-client-ip");
const {isServerAdminAuth} = require("./admin-trust");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue, Timestamp, FieldPath} = admin.firestore;

const PAGE = 300;
const STATE = "shoutoutComplianceMeta/paymentIpCleanup";
/** Every place an order could hold a checkout address before this log. */
const ORDER_IP_FIELDS = ["clientIp", "receipt.clientIp", "payload.shoutout.clientIp"];

const logRef = orderId => db.collection(core.LOG).doc(orderId);

async function attempt(label, details, work) {
  try {
    return await work();
  } catch (error) {
    console.error(`paymentIpLog ${label} failed`, {...details, message: error?.message || String(error)});
    return null;
  }
}

/** At checkout: the address and browser our server saw. */
function tryRecordCheckout(request, orderId, order) {
  return attempt("write", {orderId}, async () => {
    const ip = trustedClientIp(request);
    const browser = String(request?.rawRequest?.headers?.["user-agent"] || "");
    if (!ip && !browser) return;
    const row = core.buildRow({orderId, order, ip, browser, checkoutMs: Date.now()});
    await logRef(orderId).set({...row, expireAt: Timestamp.fromMillis(row.retainUntilMs)});
  });
}

/** An open dispute pauses deletion; a closed one lets the end date apply again. Late news about a closed dispute is ignored. */
function tryFollowDispute(orderId, dispute = {}, eventType = "") {
  return attempt("dispute hold", {orderId}, () => db.runTransaction(async tx => {
    const snap = await tx.get(logRef(orderId));
    if (!snap.exists) return;
    const row = snap.data() || {};
    const id = text(dispute.id, 160) || "unknown";
    const open = new Set(row.openDisputes || []);
    const closed = new Set(row.closedDisputes || []);
    if (core.isDisputeClosed(dispute.status, eventType)) {
      open.delete(id);
      closed.add(id);
    } else if (!closed.has(id)) {
      open.add(id);
    }
    const held = open.size > 0;
    tx.update(snap.ref, {
      openDisputes: [...open], closedDisputes: [...closed], held,
      expireAt: held ? FieldValue.delete() : Timestamp.fromMillis(Number(row.retainUntilMs) || Date.now())
    });
  }));
}

/** Moves one older order's address into the log (unless it is already past its end date) and takes it off the order. */
async function moveOffOrder(doc, nowMs) {
  const order = doc.data() || {};
  const ip = core.ipOnOrder(order);
  const checkoutMs = order.createdAt?.toMillis?.() || doc.createTime?.toMillis?.() || nowMs;
  const row = core.buildRow({orderId: doc.id, order, ip, checkoutMs});
  const disputed = text(order.paymentStatus, 40) === "disputed" && !core.isDisputeClosed(order.disputeStatus);
  const batch = db.batch();
  if (ip && (disputed || row.retainUntilMs > nowMs) && !(await logRef(doc.id).get()).exists) {
    batch.set(logRef(doc.id), disputed
      ? {...row, held: true, openDisputes: [text(order.stripeDisputeId, 160) || "unknown"]}
      : {...row, expireAt: Timestamp.fromMillis(row.retainUntilMs)});
  }
  const patch = {clientIp: FieldValue.delete(), ipSource: FieldValue.delete()};
  if (order.receipt) Object.assign(patch, {"receipt.clientIp": FieldValue.delete(), "receipt.clientGeo": FieldValue.delete()});
  if (order.payload?.shoutout) Object.assign(patch, {"payload.shoutout.clientIp": FieldValue.delete(), "payload.shoutout.ipSource": FieldValue.delete()});
  batch.update(doc.ref, patch);
  await batch.commit();
}

/** Older Inbox receipts have the address in their text, which can't be searched, so they are read through once. */
async function cleanInboxReceipts(maxPages = 10) {
  const state = db.doc(STATE);
  const saved = (await state.get()).data() || {};
  if (saved.inboxDone) return 0;
  let last = saved.lastInboxId || "";
  let changed = 0;
  for (let page = 0; page < maxPages; page += 1) {
    let q = db.collection("inboxNotifications").where("type", "in", [...RECEIPT_TYPES]).orderBy(FieldPath.documentId()).limit(PAGE);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    const batch = db.batch();
    snap.docs.forEach(doc => {
      const body = doc.data()?.body;
      const next = core.cleanReceiptBody(body);
      if (typeof body !== "string" || next === body) return;
      batch.update(doc.ref, {body: next});
      changed += 1;
    });
    await batch.commit();
    if (snap.docs.length) last = snap.docs[snap.docs.length - 1].id;
    const inboxDone = snap.docs.length < PAGE;
    await state.set({lastInboxId: last, inboxDone, updatedAt: FieldValue.serverTimestamp()});
    if (inboxDone) break;
  }
  return changed;
}

async function cleanPaymentIps(nowMs = Date.now()) {
  const out = {orders: 0, shoutoutReceipts: 0, failed: 0, inboxReceipts: 0};
  for (const field of ORDER_IP_FIELDS) {
    const snap = await db.collection("serviceOrders").where(field, ">", "").limit(PAGE).get();
    for (const doc of snap.docs) {
      try {
        await moveOffOrder(doc, nowMs);
        out.orders += 1;
      } catch (error) {
        out.failed += 1;
        console.error("paymentIpLog move failed", {orderId: doc.id, message: error?.message || String(error)});
      }
    }
  }
  const shoutouts = await db.collection("shoutouts").where("receipt.clientIp", ">", "").limit(PAGE).get();
  for (const doc of shoutouts.docs) {
    await doc.ref.update({"receipt.clientIp": FieldValue.delete(), "receipt.clientGeo": FieldValue.delete()});
    out.shoutoutReceipts += 1;
  }
  out.inboxReceipts = await cleanInboxReceipts();
  return out;
}

const cleanPaymentIpsDaily = onSchedule({
  region: "us-central1",
  schedule: "every 24 hours",
  timeZone: "America/New_York",
  timeoutSeconds: 300,
  memory: "512MiB"
}, async () => {
  console.info("cleanPaymentIps", await cleanPaymentIps());
});

/** Master Admin, for a card dispute: the address used for one payment. A reason is required and each look is recorded. */
const getPaymentIp = onCall({region: "us-central1", memory: "512MiB"}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin access is required.");
  const orderId = text(request.data?.orderId, 160);
  const reason = text(request.data?.reason, 500);
  if (!orderId || orderId.includes("/")) throw new HttpsError("invalid-argument", "orderId is required.");
  if (reason.length < 8) throw new HttpsError("invalid-argument", "Give a reason of at least 8 characters.");
  const audit = require("./feature-services-functions").__featureServiceHelpers;
  // No record of the look, no look.
  await audit.writeChainedAudit(audit.auditRecord(request, {
    eventType: "payment.ip_viewed", target: {type: "serviceOrder", id: orderId}, reason
  }));
  const snap = await logRef(orderId).get();
  if (!snap.exists) return {found: false};
  const row = snap.data() || {};
  return {found: true, ip: row.ip || "", browser: row.browser || "", checkoutMs: row.checkoutMs || null, keptUntilMs: row.held ? null : row.retainUntilMs, disputeOpen: row.held === true};
});

module.exports = {tryRecordCheckout, tryFollowDispute, cleanPaymentIps, cleanPaymentIpsDaily, getPaymentIp};
