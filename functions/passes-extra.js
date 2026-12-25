/* s3.5.090 (ADR 0034): claim a pass by scanning its code, find a patron for FloqR mail, saved groups,
   VIP Door Pass price and fulfilment, and Guest Passes for a guest list sign-up. */
"use strict";

const crypto = require("crypto");
const core = require("./passes-core");
const people = require("./people-directory-core");

const {text} = core;
const DOOR_MAX_QTY = 10;
const DOOR_MAX_CENTS = 100000;
const GUEST_LIST_MAX = 20;
const GROUP_MAX = 20;
const GROUP_PEOPLE_MAX = 50;
const GROUPS_KEEP_DAYS = 365;
const METHODS = ["sms", "whatsapp", "email", "friend"];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** The code on a pass card. It asks to move the pass; it never opens a door. */
function claimSig(key, passId, version = 0) {
  return crypto.createHmac("sha256", String(key))
    .update(`floqr-pass-claim:v1:${passId}:${Number(version) || 0}`, "utf8")
    .digest("base64url").slice(0, 24);
}
const claimCode = (key, passId, version) => `${passId}.${claimSig(key, passId, version)}`;

function parseClaimCode(code) {
  const m = /^(pass_[0-9a-f]{20})\.([A-Za-z0-9_-]{24})$/.exec(text(code, 80));
  return m ? {passId: m[1], sig: m[2]} : null;
}

function claimMatches(key, passId, version, sig) {
  const want = Buffer.from(claimSig(key, passId, version));
  const got = Buffer.from(String(sig || ""));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** Who says yes to moving this pass: the table owner for a seat guest, otherwise the holder. */
const approverOf = row => text(row.kind === "vipGuest" ? row.issuedByUid : row.patronUid, 120);

function cleanPeople(list) {
  return (Array.isArray(list) ? list : []).slice(0, GROUP_PEOPLE_MAX).map(p => {
    const method = METHODS.includes(p?.method) ? p.method : "";
    const row = {method, name: text(p?.name, 120), phone: "", email: "", uid: ""};
    if (method === "sms" || method === "whatsapp") row.phone = text(p?.phone, 24).replace(/[^\d+]/g, "");
    if (method === "email") row.email = text(p?.email, 160);
    if (method === "friend") row.uid = text(p?.uid, 120);
    return row;
  }).filter(p => p.method && p.name && (p.phone || p.email || p.uid));
}

async function listGroups(db, uid) {
  const snap = await db.collection("passGroups").doc(uid).get();
  const data = (snap.exists && snap.data()) || {};
  return Array.isArray(data.groups) ? data.groups : [];
}

/** Saves (or, with no people, removes) one group. The whole list is deleted a year after its last change. */
async function saveGroup(db, admin, uid, name, list, nowMs = Date.now()) {
  const title = text(name, 60);
  const members = cleanPeople(list);
  const rest = (await listGroups(db, uid)).filter(g => g.name.toLowerCase() !== title.toLowerCase());
  const groups = (members.length && title ? rest.concat({name: title, people: members}) : rest).slice(-GROUP_MAX);
  const ref = db.collection("passGroups").doc(uid);
  if (!groups.length) await ref.delete();
  else {
    await ref.set({groups, updatedAtMs: nowMs,
      expireAt: admin.firestore.Timestamp.fromMillis(nowMs + GROUPS_KEEP_DAYS * 86400000)});
  }
  return groups;
}

const handleOf = data => text(data.floqrHandle || data.username || data.minglHandle, 80).replace(/^@+/, "");
const instagramOf = data => text(data.instagramHandle || data.instagram, 80).replace(/^@+/, "");
const nameOf = data => text(data.displayName || data.publicName || data.fullName || handleOf(data), 120);

/** Name, display name, Mingl handle or Instagram handle. Only patrons whose profile is public. */
function matchPatrons(rows, q, viewerUid) {
  const needle = text(q, 80).toLowerCase().replace(/^@+/, "");
  if (needle.length < 3) return [];
  return rows.filter(r => r.uid !== viewerUid && people.isPublic(r.data) &&
    [nameOf(r.data), r.data.fullName, handleOf(r.data), instagramOf(r.data)]
      .some(v => String(v || "").toLowerCase().includes(needle)))
    .slice(0, 8)
    .map(r => ({uid: r.uid, name: nameOf(r.data) || "Member", handle: handleOf(r.data), instagram: instagramOf(r.data)}));
}

async function findPatrons(db, q, viewerUid) {
  const snap = await db.collection("users").where("publicProfileVisibility", "==", "public").limit(1000).get();
  return matchPatrons(snap.docs.map(d => ({uid: d.id, data: d.data() || {}})), q, viewerUid);
}

/** The night a guest list sign-up is for: the campaign date, else the next such weekday, else today. */
function guestListNight(row, nowMs = Date.now()) {
  const date = text(row.eventDate, 40).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  const day = WEEKDAYS.findIndex(d => text(row.eventOrDay, 40).toLowerCase().startsWith(d.slice(0, 3)));
  const now = new Date(nowMs - 10 * 3600 * 1000); // a night runs until about 5-6 AM US Eastern
  if (day >= 0) now.setUTCDate(now.getUTCDate() + ((day - now.getUTCDay() + 7) % 7));
  return now.toISOString().slice(0, 10);
}

function guestListNames(row) {
  const lead = text(row.fullName || `${row.firstName || ""} ${row.lastName || ""}`, 120);
  const extra = (Array.isArray(row.additionalGuests) ? row.additionalGuests : [])
    .map(g => text(g?.fullName, 120)).filter(Boolean);
  return [lead].concat(extra).filter(Boolean).slice(0, GUEST_LIST_MAX);
}

async function doorPrice(db, clubLocationId) {
  const id = text(clubLocationId, 120);
  const snap = id ? await db.collection("passTransferSettings").doc(id).get() : null;
  const data = (snap?.exists && snap.data()) || {};
  const priceCents = Math.round(Number(data.doorPriceCents) || 0);
  return {priceCents: priceCents >= 50 && priceCents <= DOOR_MAX_CENTS ? priceCents : 0,
    currency: text(data.doorCurrency, 3).toLowerCase() || "usd"};
}

function doorRequest(payload, nowMs = Date.now()) {
  const night = text(payload?.night, 10);
  const quantity = Math.floor(Number(payload?.quantity) || 1);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(night) && core.passExpiresAtMs(night) > nowMs;
  return {clubLocationId: text(payload?.clubLocationId, 120), night: valid ? night : "",
    quantity: Math.min(DOOR_MAX_QTY, Math.max(1, quantity))};
}

module.exports = {
  DOOR_MAX_QTY, DOOR_MAX_CENTS, GROUPS_KEEP_DAYS,
  claimCode, parseClaimCode, claimMatches, approverOf, cleanPeople, listGroups, saveGroup,
  matchPatrons, findPatrons, guestListNight, guestListNames, doorPrice, doorRequest, nameOf
};
