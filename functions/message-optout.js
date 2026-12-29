/* One opt-out list for text, WhatsApp and email, and one consent check for the Inbox (ADR docs/adr/0048-message-opt-outs.md).
 *   messageOptOuts/{sha256 of the phone or email}   who said stop, on which channels. Never the number or address itself.
 *   adIntakeOptOuts/{same phone hash}               STOP replies saved before s3.6.038. Still honoured; START removes them.
 *   users/{uid}.marketing*                          what a patron chose in My Privacy
 * A STOP reply blocks every text and WhatsApp to that number except sign-in codes the person asks for.
 * An email stop blocks marketing only: receipts and sign-in codes still arrive.
 * Marketing needs a yes: marketingConsent and the tick for that channel. No answer means no. */
"use strict";

const crypto = require("crypto");
const {normalizeE164} = require("./messaging-core");
const {publicOrigin} = require("./public-origin");

const COLLECTION = "messageOptOuts";
const KEEP_MS = 5 * 365 * 24 * 60 * 60 * 1000;
/** The tick in My Privacy for each channel. */
const CHOICE = Object.freeze({email: "marketingEmail", sms: "marketingSmsConsent", whatsapp: "marketingWhatsApp", inbox: "marketingInbox"});
const CHANNELS = Object.freeze(Object.keys(CHOICE));
/** Messages a person has just asked for, so an earlier STOP does not hold them back. */
const ALWAYS_SENT = new Set(["auth-otp", "opt-out-confirm"]);
const STOP_LINE = "Reply STOP to opt out.";

const cleanEmail = value => {
  const email = String(value || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
};
const cleanPhone = value => normalizeE164(String(value || "").replace(/^whatsapp:/i, ""));

/** The document id for a phone number or an email address, or "". */
function contactId({phone, email} = {}) {
  if (phone) {
    const number = cleanPhone(phone);
    return number ? require("./twilio-log").hashPhone(number) : "";
  }
  const address = cleanEmail(email);
  return address ? crypto.createHash("sha256").update(`floqr-email:${address}`).digest("hex") : "";
}

async function stopRecord(db, contact) {
  const id = contactId(contact);
  if (!id) return null;
  const snap = await db.collection(COLLECTION).doc(id).get();
  if (snap.exists) return snap.data();
  if (!contact.phone) return null;
  const old = await db.collection("adIntakeOptOuts").doc(id).get();
  return old.exists ? {channels: ["sms", "whatsapp"], stoppedAtMs: Number(old.data()?.createdAtMs || 0)} : null;
}

/** For the My Privacy export: what is kept about this person's own email and phone. */
async function exportStops(db, {email, phone}) {
  const out = {};
  for (const [name, contact] of Object.entries({email: {email}, phone: {phone}})) {
    const row = await stopRecord(db, contact);
    if (row) out[name] = {channels: row.channels, source: row.source || "", stoppedAtMs: row.stoppedAtMs};
  }
  return out;
}

async function isStopped(db, contact, channel) {
  const row = await stopRecord(db, contact);
  return !!row && (row.channels || []).includes(channel);
}

async function usersFor(db, {phone, email, uid}) {
  const users = db.collection("users");
  const found = new Map();
  if (uid) {
    const snap = await users.doc(uid).get();
    if (snap.exists) found.set(uid, snap);
  }
  const number = phone ? cleanPhone(phone) : "";
  const address = cleanEmail(email);
  const queries = [
    ...(number ? ["phoneNumber", "phone", "phoneE164"].map(field => users.where(field, "==", number).limit(5).get()) : []),
    ...(address ? [users.where("email", "==", address).limit(5).get()] : [])
  ];
  (await Promise.all(queries)).forEach(result => result.docs.forEach(doc => found.set(doc.id, doc)));
  return [...found.values()];
}

/** Saves a stop and unticks the same channels in My Privacy, so the page shows what is true. `id` is for a link, which has no address in it. */
async function recordStop(db, {phone, email, id, uid = "", channels, source}, now = Date.now()) {
  const wanted = CHANNELS.filter(channel => channels.includes(channel));
  const key = id || contactId({phone, email});
  if (key) {
    const ref = db.collection(COLLECTION).doc(key);
    const snap = await ref.get();
    const earlier = snap.exists ? snap.data().channels || [] : [];
    await ref.set({
      channels: CHANNELS.filter(channel => channel !== "inbox" && (earlier.includes(channel) || wanted.includes(channel))),
      source: String(source || "").slice(0, 40), stoppedAtMs: now, expireAt: new Date(now + KEEP_MS)
    });
  }
  for (const doc of await usersFor(db, {phone, email, uid})) {
    const patch = Object.fromEntries(wanted.map(channel => [CHOICE[channel], false]));
    if (wanted.length === CHANNELS.length) patch.marketingConsent = false;
    if (phone && wanted.includes("sms")) patch.smsNotificationConsent = false;
    await doc.ref.update(patch);
    await db.collection("privacyConsents").add({uid: doc.id, type: "messageStop", channels: wanted, source: String(source || "").slice(0, 40), createdAt: new Date(now)});
  }
}

/** START from the same phone. My Privacy stays unticked: START allows messages again, it does not agree to marketing. */
async function clearStop(db, phone) {
  const id = contactId({phone});
  if (!id) return;
  await Promise.all([COLLECTION, "adIntakeOptOuts"].map(name => db.collection(name).doc(id).delete()));
}

const millis = value => (value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : Number(value || 0));

/** May FloqR or a venue send marketing to this person on this channel? {ok, reason, uid}. A failed lookup throws: nothing is sent. */
async function mayMarket(db, {channel, phone, email, uid}) {
  if (!CHOICE[channel]) return {ok: false, reason: "unknown-channel"};
  const contact = channel === "email" ? {email} : channel === "inbox" ? {} : {phone};
  if (channel === "inbox" ? !uid : !contactId(contact)) return {ok: false, reason: "no-contact"};
  const profiles = (await usersFor(db, {...contact, uid})).map(doc => ({uid: doc.id, ...doc.data()}))
    // The account has to own the address or number the message goes to.
    .filter(row => channel === "inbox" || (channel === "email" ? cleanEmail(row.email) === cleanEmail(email)
      : [row.phoneNumber, row.phone, row.phoneE164].some(value => value && cleanPhone(value) === cleanPhone(phone))));
  const agreed = row => row.marketingConsent === true && row[CHOICE[channel]] === true && row.doNotSellOrShare !== true;
  if (!profiles.length || !profiles.every(agreed)) return {ok: false, reason: "not-agreed"};
  const stop = channel === "inbox" ? null : await stopRecord(db, contact);
  if (stop && (stop.channels || []).includes(channel)) {
    // A confirmed email that was ticked again after the stop counts as a new yes. A phone has to text START.
    const again = channel === "email" && profiles.every(row => row.emailVerified === true && millis(row.marketingEmailAt) > Number(stop.stoppedAtMs || 0));
    if (!again) return {ok: false, reason: "stopped"};
  }
  return {ok: true, reason: "", uid: profiles[0].uid};
}

/** The text with the STOP line at the end, never cut off. "nonstop" does not count as one. */
function withStopLine(text, max) {
  const body = String(text || "").trim();
  if (/\b(reply|text|send)\s+["“]?stop\b/i.test(body.slice(0, max))) return body.slice(0, max);
  return `${body.slice(0, max - STOP_LINE.length - 1).trim()} ${STOP_LINE}`.trim();
}

/* ---- Stop links. Signed, so nobody can stop someone else's messages, and they carry no address. ---- */

const sign = (payload, secret) => crypto.createHmac("sha256", `floqr-message-stop:${secret}`).update(payload).digest("base64url");
const usable = secret => String(secret || "").length >= 6;

function stopToken({channel, id = "", uid = ""}, secret) {
  if (!usable(secret)) throw new Error("The stop link key is missing.");
  const payload = Buffer.from(JSON.stringify([channel, id, uid])).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

/** {channel, id, uid} of a link FloqR made, or null. */
function readStopToken(token, secret) {
  const [payload, signature, extra] = String(token || "").split(".");
  if (!usable(secret) || !payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  const [channel, id, uid] = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  return CHOICE[channel] ? {channel, id, uid} : null;
}

/** Answers messageStop (message-optout-functions.js). */
async function handleStop(req, res, {db, secret}) {
  const token = String(req.query?.t || "");
  if (req.method === "GET" || req.method === "HEAD") return res.redirect(302, `${publicOrigin()}/stop-messages.html#t=${encodeURIComponent(token)}`);
  if (req.method !== "POST") return res.status(405).json({stopped: false});
  const link = readStopToken(token, secret);
  if (!link) return res.status(404).json({stopped: false});
  const all = req.body?.all === true;
  await recordStop(db, {id: link.id, uid: link.uid, channels: all ? CHANNELS : [link.channel], source: all ? "stop-link-all" : "stop-link"});
  return res.status(200).json({stopped: true, all});
}

module.exports = {
  COLLECTION, CHOICE, CHANNELS, ALWAYS_SENT, STOP_LINE, KEEP_MS,
  contactId, isStopped, exportStops, recordStop, clearStop, mayMarket, withStopLine, stopToken, readStopToken, handleStop
};
