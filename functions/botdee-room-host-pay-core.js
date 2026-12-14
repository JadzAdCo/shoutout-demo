/* BOT DEE Room — host transfer, FloorPlan SMARTview sync, SharedPayment SMARTview (s3.4.002).
   Owner rules (SMARTview Studio canvas, Room rules board):
   - The host is the patron who originated the transaction. No voting.
   - A guest may request to become host; the current host accepts and transfers. Allowed any time except while
     the group is paying. The new host takes over all host responsibility.
   - FloorPlan: when the host opens it, it opens for every joined member; host selections sync live.
   - SharedPayment: breakdown + an individual pay link per member. Service fee split equally.
     Host pays last: the host's button unlocks when everyone else has paid, or at T0+50 min.
     Everything must be paid within 1 hour of the start, or the host pays the remaining balance.
   - Refunds go back to the card that paid (per card, not per person), following the venue policy.
   Pure functions only. Each member pays their own line through FLOQR Stripe Checkout (orderType botDeeRoomShare);
   the paid line is written when Stripe confirms (webhook or payment-return confirm). */
"use strict";

const crypto = require("node:crypto");

const PAYMENT_WINDOW_MS = 60 * 60 * 1000;
const HOST_UNLOCK_MS = 50 * 60 * 1000;
const FEATURE_KEY = "roomFloorPay";

function text(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function cents(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0;
}

function money(centsValue) {
  return Math.round(Number(centsValue) || 0) / 100;
}

function members(room) {
  return (Array.isArray(room?.memberUids) ? room.memberUids : []).map(id => text(id, 80)).filter(Boolean);
}

function isMember(room, uid) {
  const id = text(uid, 80);
  return !!id && members(room).includes(id);
}

function isHost(room, uid) {
  const id = text(uid, 80);
  return !!id && text(room?.hostUid, 80) === id;
}

function isOpen(room) {
  const status = text(room?.status, 24) || "open";
  return status === "open" || status === "live";
}

/* ---------------- Host transfer ---------------- */

function paymentInProgress(room) {
  return clipSharedPayment(room?.sharedPayment).status === "collecting";
}

function clipHostRequest(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const requesterUid = text(row.requesterUid, 80);
  return requesterUid ? {requesterUid, requestedAtMs: Math.max(0, Math.floor(Number(row.requestedAtMs) || 0))} : null;
}

function requestHost({room, actorUid, nowMs = Date.now()}) {
  if (!isOpen(room)) return {ok: false, reason: "closed"};
  if (!isMember(room, actorUid)) return {ok: false, reason: "not_member"};
  if (isHost(room, actorUid)) return {ok: false, reason: "already_host"};
  if (paymentInProgress(room)) return {ok: false, reason: "payment_in_progress"};
  return {ok: true, hostRequest: {requesterUid: text(actorUid, 80), requestedAtMs: nowMs}};
}

function respondHostRequest({room, actorUid, accept}) {
  if (!isOpen(room)) return {ok: false, reason: "closed"};
  if (!isHost(room, actorUid)) return {ok: false, reason: "not_host"};
  const req = clipHostRequest(room.hostRequest);
  if (!req) return {ok: false, reason: "no_request"};
  if (!accept) return {ok: true, transferred: false, hostUid: text(room.hostUid, 80), hostRequest: null};
  if (!isMember(room, req.requesterUid)) return {ok: false, reason: "not_member"};
  if (paymentInProgress(room)) return {ok: false, reason: "payment_in_progress"};
  return {ok: true, transferred: true, prevHostUid: text(room.hostUid, 80), hostUid: req.requesterUid, hostRequest: null};
}

/** Member leaves. Host stays responsible during payment; otherwise the next joined member (join order) hosts. */
function hostAfterExit(room, departingUid) {
  const gone = text(departingUid, 80);
  const remaining = members(room).filter(id => id !== gone);
  const req = clipHostRequest(room?.hostRequest);
  const hostRequest = req && req.requesterUid !== gone && remaining.includes(req.requesterUid) ? req : null;
  let hostUid = text(room?.hostUid, 80);
  let hostChanged = false;
  if (!remaining.length) return {end: true, memberUids: [], hostUid: "", hostRequest: null, hostChanged: false};
  const hostGone = !hostUid || !remaining.includes(hostUid);
  // While the group is paying, a departing host stays responsible for the balance.
  if (hostGone && !(hostUid === gone && paymentInProgress(room))) {
    hostUid = remaining[0];
    hostChanged = true;
  }
  return {end: false, memberUids: remaining, hostUid, hostRequest: hostRequest && hostRequest.requesterUid !== hostUid ? hostRequest : null, hostChanged};
}

/* ---------------- FloorPlan SMARTview ---------------- */

function clipFloorPlan(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const night = /^\d{4}-\d{2}-\d{2}$/.test(text(row.night, 10)) ? text(row.night, 10) : "";
  const time = /^\d{2}:\d{2}$/.test(text(row.time, 5)) ? text(row.time, 5) : "";
  return {
    open: row.open === true,
    clubLocationId: text(row.clubLocationId, 120),
    venueName: text(row.venueName, 80),
    night,
    time,
    sectionId: text(row.sectionId, 80),
    sectionLabel: text(row.sectionLabel, 80),
    partySize: Math.max(0, Math.min(40, Math.floor(Number(row.partySize) || 0))),
    view: text(row.view, 4) === "3d" ? "3d" : "2d",
    confirmed: row.confirmed === true,
    updatedAtMs: Math.max(0, Math.floor(Number(row.updatedAtMs) || 0)),
    updatedByUid: text(row.updatedByUid, 80)
  };
}

/** Host opens / changes / confirms / closes the FloorPlan. Every joined member sees the same state. */
function setFloorPlan({room, actorUid, patch, nowMs = Date.now()}) {
  if (!isOpen(room)) return {ok: false, reason: "closed"};
  if (!isMember(room, actorUid)) return {ok: false, reason: "not_member"};
  if (!isHost(room, actorUid)) return {ok: false, reason: "not_host"};
  const prev = clipFloorPlan(room.floorPlan);
  const p = patch && typeof patch === "object" ? patch : {};
  const sectionChanged = p.sectionId !== undefined && text(p.sectionId, 80) !== prev.sectionId;
  const next = clipFloorPlan({
    ...prev,
    ...p,
    open: p.close !== true,
    confirmed: p.confirm === true ? true : (sectionChanged ? false : prev.confirmed),
    updatedAtMs: nowMs,
    updatedByUid: text(actorUid, 80)
  });
  if (next.confirmed && !next.sectionId) return {ok: false, reason: "pick_section"};
  return {ok: true, floorPlan: next};
}

/** A confirmed FloorPlan becomes the host's shared VIP pick for the BOT DEE session. */
function floorPlanToSharedSnapshot(floorPlan) {
  const fp = clipFloorPlan(floorPlan);
  if (!fp.confirmed || !fp.sectionId) return null;
  return {
    venueName: fp.venueName,
    clubLocationId: fp.clubLocationId,
    night: fp.night,
    sectionId: fp.sectionId,
    sectionLabel: fp.sectionLabel || fp.sectionId,
    partySize: fp.partySize,
    mode: "floorplan"
  };
}

/* ---------------- SharedPayment SMARTview ---------------- */

function payToken() {
  return crypto.randomBytes(12).toString("hex");
}

function clipLine(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const status = ["pending", "paid", "covered_by_host", "refunded"].includes(text(row.status, 20)) ? text(row.status, 20) : "pending";
  return {
    uid: text(row.uid, 80),
    isHost: row.isHost === true,
    shareCents: Math.max(0, Math.floor(Number(row.shareCents) || 0)),
    feeCents: Math.max(0, Math.floor(Number(row.feeCents) || 0)),
    coverCents: Math.max(0, Math.floor(Number(row.coverCents) || 0)),
    status,
    paidAtMs: Math.max(0, Math.floor(Number(row.paidAtMs) || 0)),
    paidCents: Math.max(0, Math.floor(Number(row.paidCents) || 0)),
    payToken: text(row.payToken, 40),
    paymentRef: text(row.paymentRef, 80),
    paymentRefs: (Array.isArray(row.paymentRefs) ? row.paymentRefs : (row.paymentRef ? [row.paymentRef] : []))
      .map(ref => text(ref, 80)).filter(Boolean).slice(0, 6)
  };
}

function clipSharedPayment(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const status = ["collecting", "complete", "host_covered", "cancelled"].includes(text(row.status, 20)) ? text(row.status, 20) : "";
  return {
    status,
    kind: ["dinner", "vip", "tickets", "travel"].includes(text(row.kind, 12)) ? text(row.kind, 12) : "vip",
    title: text(row.title, 120),
    currency: (text(row.currency, 3) || "USD").toUpperCase(),
    subtotalCents: Math.max(0, Math.floor(Number(row.subtotalCents) || 0)),
    serviceFeeCents: Math.max(0, Math.floor(Number(row.serviceFeeCents) || 0)),
    hostUid: text(row.hostUid, 80),
    startedAtMs: Math.max(0, Math.floor(Number(row.startedAtMs) || 0)),
    deadlineMs: Math.max(0, Math.floor(Number(row.deadlineMs) || 0)),
    mock: row.mock === true,
    provider: text(row.provider, 20) || "stripe",
    lines: (Array.isArray(row.lines) ? row.lines : []).slice(0, 8).map(clipLine).filter(l => l.uid)
  };
}

function lineTotalCents(line) {
  return line.shareCents + line.feeCents + line.coverCents;
}

/** Still owed on a line: total (incl. any balance moved to the host) minus what Stripe already charged. */
function lineDueCents(line) {
  return Math.max(0, lineTotalCents(line) - (line.paidCents || 0));
}

/** Split integer cents into n parts; leftover cents go to the last part (the host, who pays last). */
function splitEven(totalCents, n) {
  const count = Math.max(1, n);
  const base = Math.floor(totalCents / count);
  const parts = new Array(count).fill(base);
  parts[count - 1] += totalCents - base * count;
  return parts;
}

/**
 * Host starts collection. subtotal = what the venue / partner charges (from the quote). serviceFee = FLOQR Room fee
 * for this venue + service (Master Admin Room fees), split equally. shares: optional {uid: cents} custom split of the
 * subtotal; default equal. Host is always the last line.
 */
function startSharedPayment({room, actorUid, subtotal, serviceFee = 0, currency = "USD", kind = "vip", title = "", shares = null, nowMs = Date.now()}) {
  if (!isOpen(room)) return {ok: false, reason: "closed"};
  if (!isHost(room, actorUid)) return {ok: false, reason: "not_host"};
  if (paymentInProgress(room)) return {ok: false, reason: "payment_in_progress"};
  const subtotalCents = cents(subtotal);
  if (!subtotalCents) return {ok: false, reason: "amount_required"};
  const feeCents = Math.max(0, Math.round((Number(serviceFee) || 0) * 100));
  const host = text(room.hostUid, 80);
  const ordered = members(room).filter(id => id !== host).concat([host]);
  let shareParts;
  if (shares && typeof shares === "object") {
    shareParts = ordered.map(uid => cents(shares[uid]));
    const sum = shareParts.reduce((a, b) => a + b, 0);
    if (sum !== subtotalCents) return {ok: false, reason: "shares_mismatch", subtotalCents, sharesCents: sum};
  } else {
    shareParts = splitEven(subtotalCents, ordered.length);
  }
  const feeParts = splitEven(feeCents, ordered.length);
  const lines = ordered.map((uid, i) => ({
    uid,
    isHost: uid === host,
    shareCents: shareParts[i],
    feeCents: feeParts[i],
    coverCents: 0,
    status: "pending",
    paidAtMs: 0,
    paidCents: 0,
    payToken: payToken(),
    paymentRef: "",
    paymentRefs: []
  }));
  return {
    ok: true,
    sharedPayment: clipSharedPayment({
      status: "collecting",
      kind,
      title,
      currency,
      subtotalCents,
      serviceFeeCents: feeCents,
      hostUid: host,
      startedAtMs: nowMs,
      deadlineMs: nowMs + PAYMENT_WINDOW_MS,
      mock: false,
      provider: "stripe",
      lines
    })
  };
}

/** Host's pay button: enabled when every guest has paid, or from T0+50 min. */
function hostCanPay(payment, nowMs = Date.now()) {
  const sp = clipSharedPayment(payment);
  if (sp.status !== "collecting") return false;
  const guestsPaid = sp.lines.filter(l => !l.isHost).every(l => l.status === "paid");
  return guestsPaid || nowMs >= sp.startedAtMs + HOST_UNLOCK_MS;
}

/** After the 1-hour window, unpaid guest balances move onto the host's line. Idempotent. */
function settleDeadline(payment, nowMs = Date.now()) {
  const sp = clipSharedPayment(payment);
  if (sp.status !== "collecting" || nowMs < sp.deadlineMs) return {changed: false, sharedPayment: sp};
  const hostLine = sp.lines.find(l => l.isHost);
  if (!hostLine) return {changed: false, sharedPayment: sp};
  let moved = 0;
  sp.lines.forEach(line => {
    if (!line.isHost && line.status === "pending") {
      moved += line.shareCents + line.feeCents;
      line.status = "covered_by_host";
    }
  });
  hostLine.coverCents += moved;
  if (hostLine.status === "paid" && lineDueCents(hostLine) > 0) hostLine.status = "pending";
  sp.status = hostLine.status === "paid" ? "host_covered" : "collecting";
  return {changed: moved > 0, sharedPayment: sp};
}

/** Can this member start Stripe Checkout for their own line now? Returns the amount to charge. No writes. */
function prepareShareCheckout({room, actorUid, payToken: token, nowMs = Date.now()}) {
  if (!isMember(room, actorUid) && !isHost(room, actorUid)) return {ok: false, reason: "not_member"};
  const settled = settleDeadline(room.sharedPayment, nowMs).sharedPayment;
  if (settled.status !== "collecting") return {ok: false, reason: "not_collecting"};
  const line = settled.lines.find(l => l.uid === text(actorUid, 80));
  if (!line) return {ok: false, reason: "no_line"};
  if (!token || text(token, 40) !== line.payToken) return {ok: false, reason: "bad_link"};
  if (line.status === "paid") return {ok: false, reason: "already_paid"};
  if (line.status === "covered_by_host") return {ok: false, reason: "covered_by_host"};
  if (line.isHost && !hostCanPay(settled, nowMs)) return {ok: false, reason: "host_pays_last"};
  const amountCents = lineDueCents(line);
  if (amountCents < 50) return {ok: false, reason: "amount_required"};
  return {
    ok: true,
    amountCents,
    currency: settled.currency.toLowerCase(),
    title: settled.title,
    isHost: line.isHost,
    shareCents: line.shareCents,
    feeCents: line.feeCents,
    coverCents: line.coverCents
  };
}

/**
 * Record a payment on a member's line. paymentRef = Stripe PaymentIntent id; paidCents = what Stripe actually
 * charged (amount_total). The line is Paid only when everything due is covered — if the 1-hour deadline moved
 * guest balances onto the host after their Checkout opened, the rest stays due on the host line.
 * Idempotent per paymentRef (webhook + payment-return confirm both arrive).
 */
function payShare({room, actorUid, payToken: token, nowMs = Date.now(), paymentRef = "", paidCents = null}) {
  if (!isMember(room, actorUid) && !isHost(room, actorUid)) return {ok: false, reason: "not_member"};
  const settled = settleDeadline(room.sharedPayment, nowMs).sharedPayment;
  const line = settled.lines.find(l => l.uid === text(actorUid, 80));
  if (!line) return {ok: false, reason: "no_line"};
  const ref = text(paymentRef, 80);
  if (ref && line.paymentRefs.includes(ref)) {
    return {ok: true, sharedPayment: settled, paidCents: 0, dueCents: lineDueCents(line), duplicate: true};
  }
  if (settled.status !== "collecting") return {ok: false, reason: "not_collecting"};
  if (token && text(token, 40) !== line.payToken) return {ok: false, reason: "bad_link"};
  if (line.status === "paid") return {ok: false, reason: "already_paid"};
  if (line.status === "covered_by_host") return {ok: false, reason: "covered_by_host"};
  if (line.isHost && !hostCanPay(settled, nowMs) && !ref) return {ok: false, reason: "host_pays_last"};
  const due = lineDueCents(line);
  const charged = paidCents == null ? due : Math.max(0, Math.floor(Number(paidCents) || 0));
  if (!charged) return {ok: false, reason: "amount_required"};
  line.paidCents += charged;
  if (ref) {
    line.paymentRefs = line.paymentRefs.concat([ref]).slice(-6);
    line.paymentRef = ref;
  } else if (!line.paymentRef) {
    line.paymentRef = `manual_${line.payToken.slice(0, 8)}`;
  }
  const stillDue = lineDueCents(line);
  if (stillDue === 0) {
    line.status = "paid";
    line.paidAtMs = nowMs;
  }
  const allDone = settled.lines.every(l => l.status === "paid" || l.status === "covered_by_host");
  if (allDone) settled.status = settled.lines.some(l => l.status === "covered_by_host") ? "host_covered" : "complete";
  return {ok: true, sharedPayment: settled, paidCents: charged, dueCents: stillDue, partial: stillDue > 0};
}

function cancelSharedPayment({room, actorUid}) {
  if (!isHost(room, actorUid)) return {ok: false, reason: "not_host"};
  const sp = clipSharedPayment(room.sharedPayment);
  if (sp.status !== "collecting") return {ok: false, reason: "not_collecting"};
  if (sp.lines.some(l => l.status === "paid")) return {ok: false, reason: "has_payments"};
  sp.status = "cancelled";
  return {ok: true, sharedPayment: sp};
}

/** Receipts: one general receipt + each member's own portion at the bottom. */
function receiptFor(payment, viewerUid) {
  const sp = clipSharedPayment(payment);
  const mine = sp.lines.find(l => l.uid === text(viewerUid, 80)) || null;
  return {
    title: sp.title,
    currency: sp.currency,
    subtotal: money(sp.subtotalCents),
    serviceFee: money(sp.serviceFeeCents),
    total: money(sp.subtotalCents + sp.serviceFeeCents),
    lines: sp.lines.map(l => ({uid: l.uid, isHost: l.isHost, amount: money(lineTotalCents(l)), status: l.status})),
    yourPortion: mine ? {share: money(mine.shareCents), fee: money(mine.feeCents), cover: money(mine.coverCents), total: money(lineTotalCents(mine)), paid: money(mine.paidCents), status: mine.status} : null,
    refundPolicy: "Refunds go back to the card that paid, following the venue's refund policy.",
    mock: sp.mock,
    provider: sp.provider
  };
}

/** What one member may see: everyone's amounts and status, but only their own pay token. */
function publicSharedPayment(payment, viewerUid, nowMs = Date.now()) {
  const sp = settleDeadline(payment, nowMs).sharedPayment;
  if (!sp.status) return null;
  const viewer = text(viewerUid, 80);
  return {
    status: sp.status,
    kind: sp.kind,
    title: sp.title,
    currency: sp.currency,
    subtotal: money(sp.subtotalCents),
    serviceFee: money(sp.serviceFeeCents),
    total: money(sp.subtotalCents + sp.serviceFeeCents),
    startedAtMs: sp.startedAtMs,
    deadlineMs: sp.deadlineMs,
    hostUnlockAtMs: sp.startedAtMs + HOST_UNLOCK_MS,
    hostCanPay: hostCanPay(sp, nowMs),
    mock: sp.mock,
    provider: sp.provider,
    lines: sp.lines.map(l => ({
      uid: l.uid,
      isHost: l.isHost,
      share: money(l.shareCents),
      fee: money(l.feeCents),
      cover: money(l.coverCents),
      amount: money(lineTotalCents(l)),
      paid: money(l.paidCents),
      due: money(lineDueCents(l)),
      status: l.status,
      payToken: l.uid === viewer ? l.payToken : ""
    })),
    receipt: receiptFor(sp, viewer)
  };
}

module.exports = {
  FEATURE_KEY,
  PAYMENT_WINDOW_MS,
  HOST_UNLOCK_MS,
  clipHostRequest,
  requestHost,
  respondHostRequest,
  hostAfterExit,
  paymentInProgress,
  clipFloorPlan,
  setFloorPlan,
  floorPlanToSharedSnapshot,
  clipSharedPayment,
  startSharedPayment,
  hostCanPay,
  settleDeadline,
  lineDueCents,
  prepareShareCheckout,
  payShare,
  cancelSharedPayment,
  receiptFor,
  publicSharedPayment,
  splitEven
};
