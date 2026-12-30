/* Approving a ShoutOut by text: which ShoutOut a reply means, how many wrong codes a phone may send, and the decision itself.
 * ADR: docs/adr/0056-payment-ip-and-text-approvals.md. Used by messaging-functions.js.
 * clubTextApprovals (server-only, no phone numbers):
 *   {phoneKey}            last number given out, tries, pause
 *   {phoneKey}_{number}   the ShoutOut behind that number, for 7 days */
"use strict";

const crypto = require("node:crypto");
const admin = require("firebase-admin");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {Timestamp, FieldValue} = admin.firestore;

const COLLECTION = "clubTextApprovals";
const FIRST = 100;
const LAST = 999;
const DAY_MS = 24 * 60 * 60 * 1000;
const NUMBER_DAYS = 7;
const PHONE_DAYS = 30;
const MAX_WRONG_CODES = 5;
const PAUSE_MS = 60 * 60 * 1000;

const phoneKey = phone => crypto.createHash("sha256").update(`floqr-text-approvals:${phone}`).digest("hex").slice(0, 32);
const phoneRef = phone => db.collection(COLLECTION).doc(phoneKey(phone));
const numberRef = (phone, number) => db.collection(COLLECTION).doc(`${phoneKey(phone)}_${number}`);
const inDays = (nowMs, days) => Timestamp.fromMillis(nowMs + days * DAY_MS);

/** The short number for this ShoutOut on this phone. The same ShoutOut keeps its number. */
async function numberFor(phone, clubLocationId, shoutoutId, nowMs = Date.now()) {
  const known = await db.collection(COLLECTION).where("shoutoutId", "==", shoutoutId).limit(10).get();
  const mine = known.docs.find(doc => doc.id.startsWith(`${phoneKey(phone)}_`) && doc.data().expireAt.toMillis() > nowMs);
  if (mine) return mine.data().number;
  return db.runTransaction(async tx => {
    const ref = phoneRef(phone);
    const last = Number((await tx.get(ref)).data()?.lastNumber || 0);
    const number = last >= FIRST && last < LAST ? last + 1 : FIRST;
    tx.set(ref, {lastNumber: number, expireAt: inDays(nowMs, PHONE_DAYS)}, {merge: true});
    tx.set(numberRef(phone, number), {number, clubLocationId, shoutoutId, expireAt: inDays(nowMs, NUMBER_DAYS)});
    return number;
  });
}

/** {clubLocationId, shoutoutId} behind a number on this phone, or null. */
async function shoutoutFor(phone, number, nowMs = Date.now()) {
  if (!number) return null;
  const row = (await numberRef(phone, number).get()).data();
  return row && row.expireAt.toMillis() > nowMs ? {clubLocationId: row.clubLocationId, shoutoutId: row.shoutoutId} : null;
}

/** Call before checking a code, so many replies at once can't get past the limit.
 *  Returns "ok", "last" (a wrong code now starts the pause) or "paused". */
function startTry(phone, nowMs = Date.now()) {
  return db.runTransaction(async tx => {
    const ref = phoneRef(phone);
    const row = (await tx.get(ref)).data() || {};
    if (Number(row.pausedUntilMs || 0) > nowMs) return "paused";
    const recent = nowMs - Number(row.firstTryMs || 0) < DAY_MS;
    const tries = (recent ? Number(row.tries || 0) : 0) + 1;
    const last = tries >= MAX_WRONG_CODES;
    tx.set(ref, {
      tries: last ? 0 : tries,
      firstTryMs: recent ? row.firstTryMs : nowMs,
      pausedUntilMs: last ? nowMs + PAUSE_MS : 0,
      expireAt: inDays(nowMs, PHONE_DAYS)
    }, {merge: true});
    return last ? "last" : "ok";
  });
}

/** The code was right: earlier wrong ones no longer count. */
const rightCode = phone => phoneRef(phone).set({tries: 0, pausedUntilMs: 0}, {merge: true});

const text = (value, max = 200) => String(value == null ? "" : value).trim().slice(0, max);
const isPending = data => text(data?.status, 40).toLowerCase() === "pending";
const snippet = data => text(String(data?.mainText || "").replace(/\s+/g, " "), 40) || "(no text)";

/** Which waiting ShoutOut a reply is about: {ref} or {reply} with what to tell the venue. Never guesses between several. */
async function pickShoutout(phone, clubIds, number) {
  if (number) {
    const target = await shoutoutFor(phone, number);
    if (!target || !clubIds.includes(target.clubLocationId)) {
      return {reply: `FloqR: number ${number} doesn't match a ShoutOut for this club code, so nothing changed. Check the number in the alert.`};
    }
    const doc = await db.collection("shoutouts").doc(target.shoutoutId).get();
    return doc.exists && isPending(doc.data()) ? {ref: doc.ref} : {reply: `FloqR: ShoutOut ${number} is no longer waiting, so nothing changed.`};
  }
  const snaps = await Promise.all(clubIds.map(id =>
    db.collection("shoutouts").where("clubLocationId", "==", id).where("status", "==", "pending").limit(20).get()));
  const waiting = snaps.flatMap(snap => snap.docs)
    .sort((a, b) => (b.data()?.submittedAt?.toMillis?.() || 0) - (a.data()?.submittedAt?.toMillis?.() || 0));
  if (!waiting.length) return {reply: "FloqR: no ShoutOut is waiting, so nothing changed."};
  if (waiting.length === 1) return {ref: waiting[0].ref};
  const lines = [];
  for (const doc of waiting.slice(0, 5)) {
    lines.push(`${await numberFor(phone, doc.data().clubLocationId, doc.id)}: "${snippet(doc.data())}"`);
  }
  return {reply: `FloqR: ${waiting.length} ShoutOuts are waiting, so nothing changed yet. Reply again and add the number. ${lines.join(" ")}`};
}

/** What the board shows for a ShoutOut. A full replace, so an earlier ShoutOut's extras can't linger. */
function liveContent(shoutoutId, item, {source, seconds, now}) {
  const clubLocationId = text(item.clubLocationId, 160);
  return {
    location: clubLocationId,
    clubLocationId,
    locationName: item.locationName || clubLocationId,
    brandName: item.brandName || item.locationName || clubLocationId,
    template: item.template || "blackwhite",
    templateName: item.templateName || "",
    mainText: text(item.mainText || "SHOUTOUT!", 200),
    subText: text(item.subText || "", 120),
    jerseyPatronName: text(item.jerseyPatronName || item.jerseyName || "", 16),
    jerseyName: text(item.jerseyPatronName || item.jerseyName || "", 16),
    jerseyTeamLabel: text(item.jerseyTeamLabel || "", 40),
    sport: text(item.sport || "", 20),
    backgroundUrl: text(item.backgroundUrl || "", 500),
    mediaUrl: item.mediaUrl || "",
    mediaType: item.mediaType || "",
    screenFormatId: item.screenFormatId || "led-96x48",
    status: "approved",
    idleCta: false,
    source,
    displayDurationSeconds: seconds,
    // World-readable record: who sent and approved it stays on the private shoutouts record.
    referenceNumber: item.referenceNumber || "",
    shoutoutId,
    approvedAt: now,
    updatedAt: now
  };
}

/** Approves or rejects this one ShoutOut, only if it is still waiting. The board and the ShoutOut change together.
 *  A free one (ADR 0059) waits for its turn on the screen instead: ./free-shoutout-service.js plays it.
 *  `actor` is the signed-in person deciding; without one it came by text.
 *  Returns the ShoutOut as it was, or null when it was no longer waiting. */
function decide(ref, action, actor = null) {
  const now = FieldValue.serverTimestamp();
  return db.runTransaction(async tx => {
    const doc = await tx.get(ref);
    if (!doc.exists || !isPending(doc.data())) return null;
    const item = doc.data() || {};
    const clubLocationId = text(item.clubLocationId, 160);
    const free = item.freeShoutout === true;
    const audit = {
      shoutoutId: doc.id,
      clubLocationId,
      referenceNumber: text(item.referenceNumber, 120),
      actorUid: actor?.uid || "messaging-inbound",
      actorEmail: actor ? text(actor.email, 200) : "sms-whatsapp",
      createdAt: now
    };
    if (action === "reject") {
      tx.set(ref, {status: "rejected", rejectedAt: now, ...(actor ? {rejectedByUid: actor.uid} : {rejectedVia: "messaging"})}, {merge: true});
      tx.create(db.collection("shoutoutAudit").doc(), {...audit, action: "rejected"});
      return item;
    }
    if (!free) {
      const source = actor ? "clubAdminApproval" : "messagingApproval";
      tx.set(db.collection("liveContent").doc(clubLocationId), liveContent(doc.id, item, {source, seconds: 600, now}));
    }
    // Keep shoutout for patron Completed history (do not delete).
    tx.set(ref, {
      status: "approved",
      approvedAt: now,
      ...(actor ? {approvedByUid: actor.uid} : {approvedBy: "messaging-inbound"}),
      ...(free ? {freePlay: "waiting"} : {liveContentLocationId: clubLocationId}),
      updatedAt: now
    }, {merge: true});
    tx.create(db.collection("shoutoutAudit").doc(), {...audit, action: "approved"});
    return item;
  });
}

/** Acts on one reply from a venue's alert phone. `clubs` are the venues using that phone.
 *  deps: codeIsRight(clubId, code), tell(club, message, purpose, shoutoutId), warnAdmins(club, message), recordDecision(ref, item, action). */
async function handleReply({phone, clubs, action, code, number}, {codeIsRight, tell, warnAdmins, recordDecision}) {
  const attempt = await startTry(phone);
  if (attempt === "paused") return "paused";
  const checks = await Promise.all(clubs.map(club => codeIsRight(club.id, code)));
  const matched = clubs.filter((_club, index) => checks[index]);
  if (!matched.length) {
    if (attempt === "ok") {
      await tell(clubs[0], "FloqR: club code incorrect or expired. Check today's code in Club Admin > Notifications.", "inbound-invalid-code");
      return "wrong-code";
    }
    const notice = `FloqR: approvals by text are paused for one hour after ${MAX_WRONG_CODES} wrong club codes. Approve or reject in Club Admin meanwhile.`;
    await tell(clubs[0], notice, "inbound-paused");
    for (const club of clubs) await warnAdmins(club, `${notice} If nobody at the venue sent them, check who has the alert phone.`);
    return "now-paused";
  }
  await rightCode(phone);
  const pick = await pickShoutout(phone, matched.map(club => club.id), number);
  if (pick.reply) {
    await tell(matched[0], pick.reply, "inbound-nothing-changed");
    return "nothing-changed";
  }
  const item = await decide(pick.ref, action);
  const club = matched.find(row => row.id === item?.clubLocationId) || matched[0];
  if (!item) {
    await tell(club, "FloqR: that ShoutOut is no longer waiting, so nothing changed.", "inbound-nothing-changed", pick.ref.id);
    return "nothing-changed";
  }
  const done = action === "reject" ? "rejected" : "approved";
  await recordDecision(pick.ref, item, done);
  await tell(club, `FloqR: ShoutOut ${number ? `${number} ` : ""}${done}: "${snippet(item)}".${done === "approved" && item.freeShoutout === true ? " It plays when the screen is free." : ""}`, "inbound-ack", pick.ref.id);
  return done;
}

module.exports = {COLLECTION, MAX_WRONG_CODES, PAUSE_MS, numberFor, shoutoutFor, startTry, rightCode, pickShoutout, liveContent, decide, handleReply};
