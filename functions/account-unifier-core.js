/* Patron account unifier — mobile E.164 is the record key. Pure helpers (no Admin SDK).
   Same person = same normalized mobile. Merge is Master Admin + SOS2FA only; Auth is never deleted here. */
"use strict";

const E164 = /^\+[1-9]\d{7,14}$/;
const PHONE_CLAIM_FIELDS = Object.freeze(["phone", "phoneE164", "phoneNormalized"]);
const MERGE_BACKEND_FIELDS = Object.freeze([
  "mergedInto",
  "mergedFromUids",
  "accountStatus",
  "linkedEmails",
  "linkedAuthUids",
  "phoneE164",
  "phoneNormalized"
]);
const PROFILE_COPY_FIELDS = Object.freeze([
  "displayName",
  "fullName",
  "firstName",
  "lastName",
  "floqrHandle",
  "username",
  "photoURL",
  "country",
  "countryCode",
  "region",
  "regionCode",
  "city",
  "gender",
  "ageRange",
  "height",
  "heightUnit",
  "instagramHandle",
  "xHandle",
  "preferredLanguage",
  "uiLanguage",
  "publicProfileType",
  "publicProfileVisibility"
]);

function text(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function normalizePhoneE164(raw) {
  let value = String(raw || "").trim();
  if (!value) return "";
  value = value.replace(/[\s().-]/g, "");
  if (value.startsWith("00")) value = `+${value.slice(2)}`;
  if (!value.startsWith("+") && /^\d{8,15}$/.test(value)) value = `+${value.replace(/^0+/, "")}`;
  return E164.test(value) ? value : "";
}

function phoneIndexId(e164) {
  const phone = normalizePhoneE164(e164);
  return phone ? `p${phone.slice(1)}` : "";
}

function isPhoneRequired(e164) {
  return !normalizePhoneE164(e164);
}

function otherUidOwnsPhone(ownerUid, selfUid) {
  const owner = text(ownerUid, 128);
  const self = text(selfUid, 128);
  return !!(owner && self && owner !== self);
}

function phoneInUseMessage() {
  return "This mobile is already on a FLOQR account. Sign in with that account. Same phone means the same person.";
}

function mergedAccountMessage() {
  return "This sign-in was merged into another FLOQR account. Sign in with that account.";
}

/* Sign-in conflict guard (s3.4.008): an email or mobile already on another live patron
   profile blocks the newer sign-in and names the existing account, partly masked. */
function maskToken(part) {
  const value = String(part || "");
  if (value.length <= 1) return value;
  if (value.length === 2) return `${value[0]}*`;
  return `${value[0]}${"*".repeat(Math.min(value.length - 1, 4))}`;
}

function maskEmail(raw) {
  const email = text(raw, 254).toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1) return "";
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const masked = local.split(/([._+-])/).map(piece => (/^[._+-]$/.test(piece) ? piece : maskToken(piece))).join("");
  return `${masked}@${domain}`;
}

function maskPhone(raw) {
  const phone = normalizePhoneE164(raw);
  if (!phone) return "";
  const digits = phone.slice(1);
  const tail = digits.slice(-4);
  const head = digits.startsWith("1") ? "1" : digits.slice(0, digits.length >= 12 ? 3 : 2);
  const hidden = Math.max(digits.length - head.length - tail.length, 0);
  return `+${head} ${"*".repeat(hidden)}${tail}`;
}

function alreadyHaveAccountMessage(maskedIdentifier) {
  const who = text(maskedIdentifier, 80);
  return who
    ? `You already have an account with ${who}. Sign in with that instead.`
    : "You already have a FLOQR account. Sign in with that instead.";
}

function signInMethod(token = {}) {
  const provider = text(token?.firebase?.sign_in_provider, 40);
  if (provider === "phone" || token?.whatsappOtp) return "phone";
  if (token?.emailOtp) return "email";
  if (provider === "custom") return "custom";
  return provider ? "email" : "";
}

function creationMs(value) {
  const ms = typeof value === "number" ? value : Date.parse(String(value || ""));
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

/* Pick the existing account that should win. The signed-in account is blocked only when it is
   newer than the other one (or its age is unknown), so the original account is never locked out. */
/* A merged sign-in (for example the SMS number) may enter its main account when the merge recorded it:
   the owner confirmed the link (linkedByOwnerAtMs), or a Master Admin merge put this login in the main
   profile's linkedAuthUids. The main account must still be live. */
function canSignInAsMain(self = {}, main = {}) {
  if (!self.uid || !self.mergedInto || !main || main.uid !== self.mergedInto) return false;
  if (main.mergedInto || main.accountStatus === "merged") return false;
  if (self.linkedByOwnerAtMs) return true;
  return Array.isArray(main.linkedAuthUids) && main.linkedAuthUids.includes(self.uid);
}

function pickSignInConflict(self = {}, candidates = []) {
  const selfUid = text(self.uid, 128);
  const selfMs = creationMs(self.createdMs);
  const merged = new Set(uniqueStrings(self.mergedFromUids || []));
  const live = candidates.filter(row => {
    const uid = text(row?.uid, 128);
    if (!uid || uid === selfUid || merged.has(uid)) return false;
    if (text(row.mergedInto, 128) || text(row.accountStatus, 20) === "merged") return false;
    const otherMs = creationMs(row.createdMs);
    return !(selfMs && otherMs && otherMs >= selfMs);
  });
  if (!live.length) return null;
  live.sort((a, b) => (creationMs(a.createdMs) || Infinity) - (creationMs(b.createdMs) || Infinity));
  const owner = live[0];
  const masked = maskEmail(owner.email) || maskPhone(owner.phoneE164 || owner.phone);
  return {uid: text(owner.uid, 128), maskedIdentifier: masked, message: alreadyHaveAccountMessage(masked)};
}

/* ---- Owner-confirmed account link (patron says "Yes, I know this person") ---- */
const LINK_TTL_MS = 15 * 60 * 1000;
const LINK_MAX_ATTEMPTS = 3;
const LINK_LOCK_MS = 24 * 60 * 60 * 1000;
const LINK_PROOF_MAX_AGE_S = 5 * 60;

/* Which identifier is masked on screen: email first, mobile otherwise (same rule as pickSignInConflict). */
/* Stricter than maskEmail/maskPhone: the owner has to know the rest, so show only the edges. */
function maskEmailStrict(raw) {
  const [local, domain] = text(raw, 254).toLowerCase().split("@");
  if (!local || !domain || !domain.includes(".")) return "";
  const dot = domain.lastIndexOf(".");
  const star = n => "\u2022".repeat(Math.max(3, Math.min(n, 8)));
  const localMasked = local.length > 2 ? `${local[0]}${star(local.length - 2)}${local[local.length - 1]}` : `${local[0]}${star(2)}`;
  return `${localMasked}@${domain[0]}${star(dot - 1)}${domain.slice(dot)}`;
}

function maskPhoneStrict(raw) {
  const phone = normalizePhoneE164(raw);
  if (!phone) return "";
  return `${phone.slice(0, 2)} ${"\u2022".repeat(Math.max(4, phone.length - 5))}${phone.slice(-2)}`;
}

function linkIdentifier(owner = {}) {
  const email = text(owner.email, 254).toLowerCase();
  if (email) return {kind: "email", value: email, masked: maskEmailStrict(email)};
  const phone = normalizePhoneE164(owner.phoneE164 || owner.phone);
  return phone ? {kind: "phone", value: phone, masked: maskPhoneStrict(phone)} : {kind: "", value: "", masked: ""};
}

function normalizeTypedIdentifier(kind, raw) {
  if (kind === "email") return text(raw, 254).toLowerCase();
  if (kind === "phone") return normalizePhoneE164(raw);
  return "";
}

/* The person must type the whole identifier that is shown masked. Three tries, then locked for 24 hours. */
function checkTypedIdentifier(request = {}, owner = {}, typedRaw = "", nowMs = Date.now()) {
  if (Number(request.lockedUntilMs || 0) > nowMs) return {ok: false, code: "locked", attemptsLeft: 0, patch: {}};
  const id = linkIdentifier(owner);
  const typed = normalizeTypedIdentifier(id.kind, typedRaw);
  if (id.value && typed && typed === id.value) return {ok: true, code: "match", attemptsLeft: LINK_MAX_ATTEMPTS, patch: {}};
  const attempts = Number(request.attempts || 0) + 1;
  const left = Math.max(0, LINK_MAX_ATTEMPTS - attempts);
  return {ok: false, code: left ? "mismatch" : "locked", attemptsLeft: left,
    patch: {attempts, ...(left ? {} : {lockedUntilMs: nowMs + LINK_LOCK_MS, status: "locked"})}};
}

function linkRequestUsable(request = {}, uid = "", nowMs = Date.now()) {
  if (!request || !request.fromUid) return "not_found";
  if (request.fromUid !== uid) return "not_yours";
  if (request.status !== "pending") return request.status === "locked" ? "locked" : "closed";
  if (Number(request.expireAtMs || 0) <= nowMs) return "expired";
  return "";
}

/* The other account must have been signed in to a moment ago (fresh sign-in on its own provider). */
function linkProofFresh(decoded = {}, expectedUid = "", nowMs = Date.now()) {
  if (!decoded.uid || decoded.uid !== expectedUid) return false;
  const authTime = Number(decoded.auth_time || 0);
  return authTime > 0 && nowMs / 1000 - authTime <= LINK_PROOF_MAX_AGE_S;
}

function blank(value) {
  if (value == null) return true;
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "string") return !value.trim();
  return false;
}

function uniqueStrings(values = [], max = 40) {
  const seen = new Set();
  const out = [];
  values.flat().forEach(item => {
    const value = text(item, 200).toLowerCase();
    if (!value || seen.has(value) || out.length >= max) return;
    seen.add(value);
    out.push(text(item, 200));
  });
  return out;
}

function mergeProfileFields(survivor = {}, duplicate = {}) {
  const next = {};
  PROFILE_COPY_FIELDS.forEach(field => {
    if (blank(survivor[field]) && !blank(duplicate[field])) next[field] = duplicate[field];
  });
  const emails = uniqueStrings([
    survivor.email,
    duplicate.email,
    ...(survivor.linkedEmails || []),
    ...(duplicate.linkedEmails || [])
  ]);
  const uids = uniqueStrings([
    survivor.uid,
    duplicate.uid,
    ...(survivor.linkedAuthUids || []),
    ...(duplicate.linkedAuthUids || [])
  ]);
  const phones = uniqueStrings([
    survivor.phoneE164 || survivor.phone,
    duplicate.phoneE164 || duplicate.phone
  ].map(normalizePhoneE164).filter(Boolean));
  next.linkedEmails = emails;
  next.linkedAuthUids = uids;
  if (!normalizePhoneE164(survivor.phoneE164 || survivor.phone) && phones[0]) {
    next.phone = phones[0];
    next.phoneE164 = phones[0];
    next.phoneNormalized = phones[0];
  }
  if (survivor.profileCompleted !== true && duplicate.profileCompleted === true) {
    next.profileCompleted = true;
  }
  return next;
}

function scoreAccount(row = {}) {
  let score = 0;
  if (row.profileCompleted === true) score += 100;
  if (row.minglGrant === true || row.minglGrant === 1) score += 80;
  score += Math.min(40, Number(row.minglCount || 0) * 5);
  score += Math.min(20, Number(row.inboxCount || 0));
  if (row.botDeeUsed === true || row.hasUsedBotDee === 1) score += 15;
  if (normalizePhoneE164(row.phoneE164 || row.phone)) score += 10;
  const created = Number(row.createdAtMs || 0);
  if (created > 0) score += created < Date.now() - 86400000 ? 5 : 0;
  return score;
}

function recommendSurvivor(left = {}, right = {}) {
  const a = scoreAccount(left);
  const b = scoreAccount(right);
  if (b > a) return {survivorUid: text(right.uid, 128), duplicateUid: text(left.uid, 128), scores: {left: a, right: b}};
  return {survivorUid: text(left.uid, 128), duplicateUid: text(right.uid, 128), scores: {left: a, right: b}};
}

function pairId(a, b) {
  return [text(a, 80), text(b, 80)].filter(Boolean).sort().join("_");
}

function rewriteParticipants(participants = [], fromUid, toUid) {
  const from = text(fromUid, 128);
  const to = text(toUid, 128);
  return (Array.isArray(participants) ? participants : []).map(uid => (text(uid, 128) === from ? to : text(uid, 128)));
}

function connectionMergePlan(row = {}, fromUid, toUid) {
  const from = text(fromUid, 128);
  const to = text(toUid, 128);
  const nextParticipants = rewriteParticipants(row.participants, from, to);
  const unique = uniqueStrings(nextParticipants, 4).sort();
  if (unique.length < 2 || unique[0] === unique[1]) {
    return {action: "close-self", connectionId: text(row.id || row.connectionId, 160)};
  }
  const nextId = pairId(unique[0], unique[1]);
  const requestedBy = text(row.requestedBy, 128) === from ? to : text(row.requestedBy, 128);
  const requestedTo = text(row.requestedTo, 128) === from ? to : text(row.requestedTo, 128);
  return {
    action: nextId === text(row.id || row.connectionId, 160) ? "rewrite" : "rekey",
    fromId: text(row.id || row.connectionId, 160),
    toId: nextId,
    participants: unique.slice(0, 2),
    requestedBy,
    requestedTo
  };
}

function unionBetaFeatures(a = {}, b = {}) {
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  const out = {};
  keys.forEach(key => {
    out[key] = Number(a[key]) === 1 || Number(b[key]) === 1 ? 1 : 0;
  });
  return out;
}

function publicPatronCard(uid, data = {}, extra = {}) {
  return {
    uid: text(uid, 128),
    email: text(data.email || extra.authEmail, 200),
    displayName: text(data.displayName || data.fullName, 120),
    floqrHandle: text(data.floqrHandle || data.username, 80),
    phoneE164: normalizePhoneE164(data.phoneE164 || data.phone || extra.authPhone),
    profileCompleted: data.profileCompleted === true,
    accountStatus: text(data.accountStatus || "active", 20) || "active",
    mergedInto: text(data.mergedInto, 128),
    ...extra
  };
}

function assertDistinctUids(survivorUid, duplicateUid) {
  const survivor = text(survivorUid, 128);
  const duplicate = text(duplicateUid, 128);
  if (!survivor || !duplicate) {
    const error = new Error("Choose two patron accounts.");
    error.code = "invalid-argument";
    throw error;
  }
  if (survivor === duplicate) {
    const error = new Error("Survivor and duplicate must be different accounts.");
    error.code = "invalid-argument";
    throw error;
  }
  return {survivor, duplicate};
}

module.exports = {
  E164,
  PHONE_CLAIM_FIELDS,
  MERGE_BACKEND_FIELDS,
  PROFILE_COPY_FIELDS,
  text,
  normalizePhoneE164,
  phoneIndexId,
  isPhoneRequired,
  otherUidOwnsPhone,
  phoneInUseMessage,
  mergedAccountMessage,
  maskEmail,
  maskPhone,
  alreadyHaveAccountMessage,
  signInMethod,
  canSignInAsMain,
  pickSignInConflict,
  LINK_TTL_MS,
  LINK_MAX_ATTEMPTS,
  LINK_LOCK_MS,
  linkIdentifier,
  maskEmailStrict,
  maskPhoneStrict,
  normalizeTypedIdentifier,
  checkTypedIdentifier,
  linkRequestUsable,
  linkProofFresh,
  mergeProfileFields,
  scoreAccount,
  recommendSurvivor,
  pairId,
  rewriteParticipants,
  connectionMergePlan,
  unionBetaFeatures,
  publicPatronCard,
  assertDistinctUids,
  uniqueStrings
};
