/* One beta program (ADR 0068): pure rules. The live project holds the only accounts and the only beta list.
 * The beta site runs the code released through the test pipeline, on its own database. */
"use strict";

const crypto = require("crypto");
const age = require("./age-gate-core");
const {isEuUkOrUnknown} = require("./botdee-chat-context-core");

const FEATURE_KEY = "betaSite";
const LIVE_PROJECT = "shoutoutdemo-5b402";
const BETA_PROJECT = "floqr-test-54ec91";
const BETA_PAGE = "https://floqr-test-54ec91-web.web.app/beta.html";
const EXCHANGE_URL = `https://us-central1-${LIVE_PROJECT}.cloudfunctions.net/betaSiteExchange`;
const CODES = "betaSiteCodes";
/** Marks a beta list row that was copied from the live list. */
const COPY_SOURCE = "live";
const CODE_TTL_MS = 60 * 1000;
const CODE_KEEP_MS = 60 * 60 * 1000;
/** How long the beta site trusts the live beta list before it asks again. */
const COPY_TTL_MS = 12 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Beta data goes this long after the last sign-in, which also covers an account deleted on the live site. */
const IDLE_ERASE_MS = 30 * DAY_MS;
/** The beta site stores data in the US only. EU, UK, EEA and Swiss testers wait for the EU project. */
const EU_READY = false;

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const REASONS = Object.freeze(["not_tester", "age", "country", "eu", "closed", "expired", "unavailable"]);

const roleOf = project => (project === LIVE_PROJECT ? "live" : project === BETA_PROJECT ? "beta" : "");
const sha256 = value => crypto.createHash("sha256").update(String(value), "ascii").digest("base64url");
const isToken = value => typeof value === "string" && TOKEN.test(value);
const newCode = () => crypto.randomBytes(32).toString("base64url");
const clean = (value, max) => String(value == null ? "" : value).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/** Why this person can't open the beta site, or "". `allowed` = on the live beta list, or a Master Admin. */
function blockReason(profile, allowed, {nowMs = Date.now(), euReady = EU_READY} = {}) {
  const row = profile || {};
  if (row.offboarded === true || row.appEnabled === false || row.mergedInto || row.deletedAt) return "closed";
  if (!allowed) return "not_tester";
  if (!age.check(row, 18, nowMs).allowed) return "age";
  const country = clean(row.residenceCountry || row.countryCode || row.country, 80);
  if (!country) return "country";
  if (!euReady && isEuUkOrUnknown({country})) return "eu";
  return "";
}

/** One row per code. Only the hash of the code is stored. */
function codeRow({uid, challenge, nowMs, Timestamp}) {
  return {uid, challenge, expiresAtMs: nowMs + CODE_TTL_MS, expireAt: Timestamp.fromMillis(nowMs + CODE_KEEP_MS)};
}

function codeWorks(row, verifier, nowMs) {
  return !!row && isToken(verifier) && nowMs < Number(row.expiresAtMs || 0) && sha256(verifier) === row.challenge;
}

/** The beta site's short-lived copy. A tester gets every beta feature there: one list, one yes (owner, Dec 31 2026). */
function copyRow(features, nowMs) {
  return {IsBetaTester: 1, status: "active", source: COPY_SOURCE, features, expiresAtMs: nowMs + COPY_TTL_MS, lastSignInAtMs: nowMs, closedAtMs: 0};
}

/** What the daily check does with a copied row: "erase", "close" (end the sessions) or "". */
function sweepAction(row, nowMs) {
  if (row?.source !== COPY_SOURCE) return "";
  if (nowMs - Number(row.lastSignInAtMs || 0) >= IDLE_ERASE_MS) return "erase";
  return Number(row.expiresAtMs || 0) <= nowMs && !row.closedAtMs ? "close" : "";
}

module.exports = {
  FEATURE_KEY, LIVE_PROJECT, BETA_PROJECT, BETA_PAGE, EXCHANGE_URL, CODES, COPY_SOURCE, REASONS, CODE_TTL_MS, COPY_TTL_MS, IDLE_ERASE_MS,
  roleOf, sha256, isToken, newCode, clean, blockReason, codeRow, codeWorks, copyRow, sweepAction
};
