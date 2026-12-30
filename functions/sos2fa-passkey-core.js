/* SOS2FA passkeys: which site addresses count, and what a Master Admin account may do next.
   Decision record: docs/adr/0065-sos2fa-passkeys.md */
"use strict";

const LIVE_PROJECT = "shoutoutdemo-5b402";
const MAX_PASSKEYS = 10;
const MIN_TO_TURN_CODES_OFF = 2;
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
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

/** A first passkey may follow any SOS2FA unlock. After that, a texted or emailed code must not be able to add one. */
function mayAdd(account, sessionVia = "") {
  if (passkeysOf(account).length >= MAX_PASSKEYS) return {ok: false, reason: "full"};
  if (!passkeysOf(account).length && account?.codesOff !== true) return {ok: true};
  return ["passkey", "recovery-code"].includes(sessionVia) ? {ok: true} : {ok: false, reason: "needs_passkey"};
}

function mayRemove(account, id, sessionVia = "", domain = permanentDomain()) {
  const row = passkeysOf(account).find(item => item.id === id);
  if (!row) return {ok: false, reason: "missing"};
  if (!["passkey", "recovery-code"].includes(sessionVia)) return {ok: false, reason: "needs_passkey"};
  if (account.codesOff === true && row.rpID === domain && permanentCount(account, domain) <= MIN_TO_TURN_CODES_OFF) {
    return {ok: false, reason: "keep_two"};
  }
  return {ok: true};
}

/** What the browser may see. The public key and counter stay on the server. */
function publicView(account, rpID = "", domain = permanentDomain()) {
  return {
    codesOff: account?.codesOff === true,
    permanentDomain: domain,
    usableHere: passkeysOf(account).filter(row => row.rpID === rpID).length,
    passkeys: passkeysOf(account).map(row => ({
      id: row.id, name: row.name, site: row.rpID, createdAtMs: row.createdAtMs, lastUsedAtMs: row.lastUsedAtMs || 0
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
  LIVE_PROJECT, MAX_PASSKEYS, MIN_TO_TURN_CODES_OFF, CHALLENGE_TTL_MS, ACCOUNTS, CHALLENGES,
  siteDomains, permanentDomain, siteFor, codesOffAfter, mayAdd, mayRemove, publicView, codesAreOff,
  erasePasskeys, exportPasskeys
};
