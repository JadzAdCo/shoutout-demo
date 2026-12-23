/* Page updates sent in by commercial entities: who may send one, and how it reaches the live page. No Firebase.
 * Nothing goes live from the form. It saves a proposal; Master Admin approves all, some or none of the fields.
 * The fields of each provider type come from its form definition and are passed in as `allowedFields`. */
"use strict";

const crypto = require("crypto");

const DAY = 24 * 60 * 60 * 1000;
const LINK_DAYS = 30;
const CODE_MINUTES = 15;
const CODE_TRIES = 5;
/* Days a proposal is kept after its last step; Firestore deletes it at expireAt. */
const KEEP_DAYS = {pending: 180, rejected: 90, approved: 730};

/* A mailbox or page on these says nothing about who runs a venue. */
const SHARED_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "outlook.fr", "hotmail.com", "hotmail.fr", "live.com", "msn.com", "yahoo.com", "yahoo.fr",
  "ymail.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "gmx.de", "gmx.net", "web.de",
  "mail.com", "mail.ru", "yandex.ru", "yandex.com", "orange.fr", "free.fr", "laposte.net", "sfr.fr", "wanadoo.fr", "libero.it", "zoho.com",
  "google.com", "goo.gl", "facebook.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "youtube.com", "linktr.ee", "beacons.ai",
  "wixsite.com", "wordpress.com", "squarespace.com", "webflow.io", "github.io", "business.site", "myshopify.com", "blogspot.com",
  "tripadvisor.com", "yelp.com", "opentable.com", "thefork.com", "sevenrooms.com", "resy.com", "eventbrite.com", "ra.co", "dice.fm",
  "floqr.app"
]);

const onDomain = (host, domain) => host === domain || host.endsWith(`.${domain}`);
const isShared = host => [...SHARED_DOMAINS].some(domain => onDomain(host, domain)) || /(^|\.)google\.[a-z.]+$/.test(host);

/** The entity's own web domain, or "" for map links, social pages and hosted page builders. */
function ownDomain(website = "") {
  let host = "";
  try {
    const raw = String(website || "").trim();
    host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  } catch (_) {
    return "";
  }
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) || /^[\d.]+$/.test(host) || isShared(host)) return "";
  return host;
}

/** True when `email` is a mailbox at the entity's own domain. The website must be the live one, never the proposed one. */
function emailProvesEntity(email = "", liveWebsite = "") {
  const domain = ownDomain(liveWebsite);
  const match = /^[^\s@<>"]+@([a-z0-9.-]+)$/.exec(String(email || "").trim().toLowerCase());
  return !!domain && !!match && !isShared(match[1]) && onDomain(match[1], domain);
}

const sha = value => crypto.createHash("sha256").update(String(value)).digest("hex");
const sameHash = (a, b) => typeof a === "string" && a.length === 64 && typeof b === "string" && b.length === 64 &&
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The link itself is shown once; only its hash is stored. */
function newLink({type, targetId, sentToOfficialContact = false}, now = Date.now()) {
  const token = crypto.randomBytes(32).toString("base64url");
  return {token, id: sha(token), record: {type, targetId, sentToOfficialContact: sentToOfficialContact === true, expireAt: new Date(now + LINK_DAYS * DAY)}};
}

/** The code is tied to one address and one entity, so it can't be reused for another page. */
function newCode({email, type, targetId}, now = Date.now()) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const salt = crypto.randomBytes(16).toString("hex");
  return {code, record: {salt, hash: codeHash({code, salt, email, type, targetId}), tries: 0, expireAt: new Date(now + CODE_MINUTES * 60000)}};
}

function codeHash({code, salt, email, type, targetId}) {
  return sha([salt, String(code || "").trim(), String(email || "").trim().toLowerCase(), type, targetId].join("\n"));
}

const millis = value => value?.toMillis ? value.toMillis() : new Date(value).getTime();

/** "ok", "expired", "locked" or "wrong". The caller adds one to `tries` before it answers. */
function checkCode(record, input, now = Date.now()) {
  if (!record || !(millis(record.expireAt) > now)) return "expired";
  if ((record.tries || 0) >= CODE_TRIES) return "locked";
  return sameHash(record.hash, codeHash({...input, salt: record.salt})) ? "ok" : "wrong";
}

/**
 * How sure FloqR is about the sender. `verified` only orders the review list; Master Admin still approves every change.
 * A promoter or DJ is never verified by a venue's address, because `liveWebsite` is always the entity's own record.
 */
function proofOf({link = null, codeEmail = "", liveWebsite = "", instagramConfirmed = false} = {}) {
  if (link?.sentToOfficialContact) return {method: "officialLink", verified: true};
  if (codeEmail && emailProvesEntity(codeEmail, liveWebsite)) return {method: "domainEmail", verified: true};
  if (instagramConfirmed) return {method: "instagram", verified: true};
  return {method: "manual", verified: false};
}

const isEmpty = value => value == null || value === "" || (Array.isArray(value) && !value.length);
const same = (a, b) => (isEmpty(a) && isEmpty(b)) || JSON.stringify(a) === JSON.stringify(b);

/** Old and new values side by side, only for fields the form owns and that really changed. */
function changesOf(live = {}, sent = {}, allowedFields = []) {
  return allowedFields.filter(field => Object.hasOwn(sent, field) && !same(live[field], sent[field]))
    .map(field => ({field, before: live[field] ?? null, after: sent[field]}));
}

/**
 * What an approval writes. `approved` is the list of field names Master Admin ticked.
 * `ownerConfirmedFields` stops a later crawl from replacing them (protectLiveClub in discovery-auto-approve.js).
 * `stale` are fields whose live value changed after the form was sent: they are shown again instead of overwritten.
 */
function applyApproval({live = {}, changes = [], approved = []}) {
  const patch = {};
  const stale = [];
  for (const {field, before, after} of changes) {
    if (!approved.includes(field)) continue;
    if (!same(live[field], before) && !same(live[field], after)) stale.push(field);
    else patch[field] = after;
  }
  const confirmed = [...new Set([...(live.ownerConfirmedFields || []), ...Object.keys(patch)])].sort();
  return {patch: Object.keys(patch).length ? {...patch, ownerConfirmedFields: confirmed} : {}, stale};
}

function keepUntil(status, now = Date.now()) {
  return new Date(now + (KEEP_DAYS[status] || KEEP_DAYS.pending) * DAY);
}

module.exports = {
  CODE_TRIES, KEEP_DAYS, ownDomain, emailProvesEntity, sha, newLink, newCode, checkCode, proofOf,
  changesOf, applyApproval, keepUntil
};
