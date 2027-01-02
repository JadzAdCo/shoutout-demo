/* Requests to see a patron's details (ADR docs/adr/0069-access-flags-and-data-access-requests.md): the rules, without I/O.
 * Owner, Dec 31 2026: "Seeing a user's data will require direct consent from user including during troubleshooting." */
"use strict";

const dc = require("./data-classification-core");

const FEATURE_KEY = "dataAccess";
const COLLECTION = "dataAccessRequests";
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const ANSWER_MS = DAY; // no answer by then means no
const CONSENT_MS = DAY; // from the yes
const OPEN_MS = 15 * MINUTE;
const PASSKEY_MS = 15 * MINUTE; // how fresh the Master Admin's passkey unlock must be
const KEEP_MS = 365 * DAY;
const ERASED_KEEP_MS = 90 * DAY;
const WEEK_MAX = 3; // requests to one patron in seven days, so nobody is worn down into a yes
const TEXT_VERSION = "2026-12-31"; // the wording the patron agreed to (floqr-data-access.js)
const REASONS = Object.freeze(["help", "signIn", "payment", "other"]);

/** What can be asked for. Each detail names the record it comes from, so the register's flag is checked for that very detail. */
const DETAILS = Object.freeze({
  contact: [["users", "displayName"], ["users", "email"], ["users", "phone"]],
  address: [["users", "taxiStreetNumber"], ["users", "taxiStreetName"], ["users", "taxiCity"], ["users", "taxiRegion"], ["users", "taxiPostalCode"], ["users", "countryCode"]],
  profile: [["users", "preferredLanguage"], ["users", "residenceCountry"], ["users", "ageBand"], ["users", "priorTravels"], ["users", "futureTravelDestinations"]],
  signIn: [["users", "emailVerified"], ["users", "phoneVerified"], ["users", "accountStatus"], ["users", "signInMethods"], ["users", "createdAt"], ["users", "lastSignInAt"], ["users", "disabled"]]
});
const GROUPS = Object.freeze(Object.keys(DETAILS));

const text = (value, max) => String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);

function groupsIn(value) {
  const list = Array.isArray(value) ? value : [];
  return GROUPS.filter(key => list.includes(key));
}

/** pending | allowed | refused | stopped | expired (never answered) | ended (the yes ran out). */
function stateOf(row, nowMs) {
  if (row.status === "pending") return nowMs < row.answerByMs ? "pending" : "expired";
  if (row.status === "allowed") return nowMs < row.consentUntilMs ? "allowed" : "ended";
  return row.status;
}

/** Why a new request can't be made now, or "". rows: every request to this patron. */
function askBlock(rows, nowMs) {
  if (rows.some(row => ["pending", "allowed"].includes(stateOf(row, nowMs)))) return "already_open";
  if (rows.some(row => ["refused", "stopped"].includes(row.status) && nowMs - Number(row.answeredAtMs || 0) < DAY)) return "said_no";
  return rows.filter(row => nowMs - row.createdAtMs < 7 * DAY).length >= WEEK_MAX ? "too_many" : "";
}

/** The window an opening gets, or null. An opening inside a running window doesn't make it longer. */
function openWindow(row, nowMs) {
  if (stateOf(row, nowMs) !== "allowed") return null;
  if (Number(row.openUntilMs || 0) > nowMs) return {fresh: false, openUntilMs: row.openUntilMs};
  return {fresh: true, openUntilMs: Math.min(nowMs + OPEN_MS, row.consentUntilMs)};
}

/** The details the patron allowed, and nothing else. source: {users: {...}}. Each one passes the register's flag. */
function detailsFor(row, source) {
  const out = {};
  groupsIn(row.allowed).forEach(group => {
    out[group] = Object.fromEntries(DETAILS[group]
      .filter(([collection, field]) => dc.mayOpen(dc.fieldRow(collection, field), {who: "staff", consent: true}))
      .map(([collection, field]) => [field, source[collection]?.[field] ?? ""]));
  });
  return out;
}

/** What each side may see of the request itself. The patron's ID is only for staff; the staff member's is for nobody. */
function publicRow(id, row, nowMs, {staff = false} = {}) {
  const state = stateOf(row, nowMs);
  return {
    id, state, groups: row.groups, allowed: row.allowed || [], reason: row.reason, note: row.note || "",
    createdAtMs: row.createdAtMs, answerByMs: row.answerByMs, answeredAtMs: row.answeredAtMs || 0, consentUntilMs: row.consentUntilMs || 0,
    openUntilMs: state === "allowed" ? row.openUntilMs || 0 : 0, openedAtMs: row.openedAtMs || [],
    ...(staff ? {patronUid: row.patronUid, notice: row.notice || null} : {})
  };
}

module.exports = {
  FEATURE_KEY, COLLECTION, DAY, ANSWER_MS, CONSENT_MS, OPEN_MS, PASSKEY_MS, KEEP_MS, ERASED_KEEP_MS, WEEK_MAX, TEXT_VERSION, REASONS, GROUPS, DETAILS,
  text, groupsIn, stateOf, askBlock, openWindow, detailsFor, publicRow
};
