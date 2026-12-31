/* SOS2FA passkeys: which site addresses count, and what a Master Admin account may do next.
   Decision record: docs/adr/0065-sos2fa-passkeys.md */
"use strict";

const crypto = require("crypto");

const LIVE_PROJECT = "shoutoutdemo-5b402";
const MAX_PASSKEYS = 10;
const MIN_TO_TURN_CODES_OFF = 2;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const PROMPT_MS = 4 * 60 * 1000; // time to fetch a phone and scan the code; ends before the challenge does
const ACCOUNTS = "sos2faPasskeyAccounts";
const CHALLENGES = "sos2faPasskeyChallenges";

/** Site origin → passkey domain. A passkey only ever works on the domain it was made for. */
function siteDomains(project = process.env.GCLOUD_PROJECT || "") {
  if (project === LIVE_PROJECT) {
    return {
      "https://floqr.app": "floqr.app",
      "https://www.floqr.app": "floqr.app",
      "https://admin.floqr.app": "floqr.app",
      "https://jadzadco.github.io": "jadzadco.github.io"
    };
  }
  const out = {};
  if (/^[a-z][a-z0-9-]{4,}$/.test(project)) {
    for (const site of ["web", "admin"]) out[`https://${project}-${site}.web.app`] = `${project}-${site}.web.app`;
  }
  return out;
}

/** The address Master Admin stays on. Only passkeys made there can turn text and email codes off:
    one made on the old GitHub Pages address stops working when the site moves. */
function permanentDomain(project = process.env.GCLOUD_PROJECT || "") {
  return project === LIVE_PROJECT ? "floqr.app" : `${project}-web.web.app`;
}

function siteFor(origin, project) {
  const sites = siteDomains(project);
  const rpID = Object.hasOwn(sites, String(origin || "")) ? sites[origin] : "";
  if (!rpID) return null;
  return {rpID, origins: Object.keys(sites).filter(key => sites[key] === rpID)};
}

const passkeysOf = account => (Array.isArray(account?.passkeys) ? account.passkeys : []);
const permanentCount = (account, domain) => passkeysOf(account).filter(row => row.rpID === domain).length;

/** Once codes are off they stay off, whatever is removed later. Only a cloud admin can undo it. */
function codesOffAfter(account, domain = permanentDomain()) {
  return account?.codesOff === true || permanentCount(account, domain) >= MIN_TO_TURN_CODES_OFF;
}

/** Unlocks that stay good once codes are off. The shared recovery code counts only until then. */
function isStrong(via = "", codesOff = false) {
  return via === "passkey" || via === "recovery-key" || (via === "recovery-code" && !codesOff);
}

/* Recovery key: 160 random bits, shown once and kept as a hash. Letters that look like digits are left out. */
const KEY_LETTERS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const KEY_LENGTH = 32;

function newRecoveryKey() {
  return [...crypto.randomBytes(KEY_LENGTH)].map(byte => KEY_LETTERS[byte & 31]).join("").match(/.{4}/g).join("-");
}

/** Forgives lower case, spaces, dashes, and O, I or L typed for 0 or 1. Returns "" when it can't be a key. */
function hashRecoveryKey(typed = "") {
  const key = String(typed).toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (key.length !== KEY_LENGTH || [...key].some(letter => !KEY_LETTERS.includes(letter))) return "";
  return crypto.createHash("sha256").update(key).digest("hex");
}

function recoveryKeyMatches(account, typed) {
  const [saved, given] = [String(account?.recoveryKey?.hash || ""), hashRecoveryKey(typed)];
  return saved.length === 64 && given.length === 64 && crypto.timingSafeEqual(Buffer.from(saved), Buffer.from(given));
}

/** A first passkey may follow any SOS2FA unlock. After that, a texted or emailed code must not be able to add one. */
function mayAdd(account, sessionVia = "") {
  if (passkeysOf(account).length >= MAX_PASSKEYS) return {ok: false, reason: "full"};
  if (!passkeysOf(account).length && account?.codesOff !== true) return {ok: true};
  return isStrong(sessionVia, account?.codesOff === true) ? {ok: true} : {ok: false, reason: "needs_passkey"};
}

function mayRemove(account, id, sessionVia = "", domain = permanentDomain()) {
  const row = passkeysOf(account).find(item => item.id === id);
  if (!row) return {ok: false, reason: "missing"};
  if (!isStrong(sessionVia, account.codesOff === true)) return {ok: false, reason: "needs_passkey"};
  if (account.codesOff === true && row.rpID === domain && permanentCount(account, domain) <= MIN_TO_TURN_CODES_OFF) {
    return {ok: false, reason: "keep_two"};
  }
  return {ok: true};
}

/** What the browser may see. The public key, counter and recovery key hash stay on the server. */
function publicView(account, rpID = "", domain = permanentDomain()) {
  return {
    codesOff: account?.codesOff === true,
    permanentDomain: domain,
    recoveryKeyCreatedAtMs: account?.recoveryKey?.createdAtMs || 0,
    recoveryKeyUsedAtMs: account?.recoveryKeyUsedAtMs || 0,
    usableHere: passkeysOf(account).filter(row => row.rpID === rpID).length,
    passkeys: passkeysOf(account).map(row => ({
      id: row.id, name: row.name, site: row.rpID, synced: row.synced ?? null, createdAtMs: row.createdAtMs, lastUsedAtMs: row.lastUsedAtMs || 0
    }))
  };
}

async function codesAreOff(db, uid) {
  const snap = await db.collection(ACCOUNTS).doc(uid).get();
  return snap.exists && snap.data()?.codesOff === true;
}

/** Account deletion: remove the passkeys and any open challenge. */
async function erasePasskeys(db, uid) {
  const batch = db.batch();
  batch.delete(db.collection(ACCOUNTS).doc(uid));
  batch.delete(db.collection(CHALLENGES).doc(`${uid}_add`));
  batch.delete(db.collection(CHALLENGES).doc(`${uid}_unlock`));
  await batch.commit();
  return {done: true};
}

async function exportPasskeys(db, uid) {
  const snap = await db.collection(ACCOUNTS).doc(uid).get();
  return snap.exists ? publicView(snap.data()) : null;
}

module.exports = {
  LIVE_PROJECT, MAX_PASSKEYS, MIN_TO_TURN_CODES_OFF, CHALLENGE_TTL_MS, PROMPT_MS, ACCOUNTS, CHALLENGES,
  siteDomains, permanentDomain, siteFor, codesOffAfter, isStrong, mayAdd, mayRemove, publicView, codesAreOff,
  newRecoveryKey, hashRecoveryKey, recoveryKeyMatches,
  erasePasskeys, exportPasskeys
};
