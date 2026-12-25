/* Age reviews (s3.5.079). A patron who was blocked by the age check can ask FLOQR to review their age; Master Admin
 * verifies them (FLOQR's own check, outside the app) and resets or declines. State lives on users/{uid}.ageReview:
 *   {status: "pending" | "reset" | "declined", requestedAtMs, resolvedAtMs, resolvedByUid, history: [{atMs, action, byUid, reason}]}
 * history keeps the last HISTORY_MAX events. No ID documents or numbers are ever stored; the reason is a short note. */
"use strict";

const REASON_MIN = 8;
const REASON_MAX = 300;
const HISTORY_MAX = 5;
const REREQUEST_MS = 24 * 60 * 60 * 1000; // after a decline, a patron can ask again once a day has passed
const UID_RE = /^[A-Za-z0-9_-]{6,128}$/;

const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

function history(existing, event) {
  const list = Array.isArray(existing?.history) ? existing.history.slice(-(HISTORY_MAX - 1)) : [];
  list.push({atMs: event.atMs, action: event.action, byUid: event.byUid || "", reason: clean(event.reason, REASON_MAX)});
  return list;
}

/** {ok, why} for a patron asking for a review. */
function canRequest(review, nowMs) {
  if (review?.status === "pending") return {ok: false, why: "already_pending"};
  if (review?.status === "declined" && nowMs - Number(review.resolvedAtMs || 0) < REREQUEST_MS) return {ok: false, why: "declined_recently"};
  return {ok: true, why: ""};
}

function requested(existing, nowMs) {
  return {
    status: "pending", requestedAtMs: nowMs, resolvedAtMs: 0, resolvedByUid: "",
    history: history(existing, {atMs: nowMs, action: "requested", byUid: "", reason: ""})
  };
}

function resolved(existing, action, byUid, reason, nowMs) {
  return {
    status: action, requestedAtMs: Number(existing?.requestedAtMs || 0), resolvedAtMs: nowMs, resolvedByUid: byUid,
    history: history(existing, {atMs: nowMs, action, byUid, reason})
  };
}

/** Errors for a Master Admin reset or decline. `verified` must be true for a reset. */
function validateResolve(data, action) {
  const errors = [];
  if (!UID_RE.test(String(data?.uid || ""))) errors.push("A valid patron id is required.");
  const reason = clean(data?.reason, REASON_MAX);
  if (reason.length < REASON_MIN) errors.push(`Give a reason of at least ${REASON_MIN} characters (how the patron was verified; never an ID number).`);
  if (action === "reset" && data?.verified !== true) errors.push("Confirm that FLOQR verified this patron first.");
  return {errors, reason, uid: String(data?.uid || "")};
}

/** The public face of a review for the patron: status and when. */
function patronView(review) {
  if (!review || !review.status) return null;
  return {status: review.status, atMs: Number(review.resolvedAtMs || review.requestedAtMs || 0)};
}

module.exports = {REASON_MIN, REASON_MAX, HISTORY_MAX, REREQUEST_MS, UID_RE, clean, canRequest, requested, resolved, validateResolve, patronView};
