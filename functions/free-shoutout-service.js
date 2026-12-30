/* Free ShoutOuts at bars: scanning, guest codes, sending, approving and playing. Rules: ./free-shoutout-core.js.
 * Endpoints: ./free-shoutout-functions.js. ADR: docs/adr/0059-free-shoutouts.md. */
"use strict";

const crypto = require("node:crypto");
const admin = require("firebase-admin");
const xibo = require("./free-shoutout-xibo");
const core = require("./free-shoutout-core");
const words = require("./free-shoutout-words");
const headless = require("./headless-shoutout-core");
const otp = require("./whatsapp-otp-core");
const {evaluateOtpAttempt} = require("./otp-attempts");
const textApprovals = require("./text-approvals");
const evidence = require("./shoutout-evidence-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue, Timestamp} = admin.firestore;
const {text} = core;

const MAX_TRIES = 5; // sends per person, bar and wait, counting declined ones
const at = ms => Timestamp.fromMillis(ms);

/** A "no" the person should see. `code` is stable; the apps have their own words for it. */
class Refused extends Error {
  constructor(code, more = {}) {
    super(code);
    this.code = code;
    this.more = more;
  }
}

// ---------- the bar ----------

async function bar(clubId) {
  const id = text(clubId, 120);
  if (!id || id.includes("/")) throw new Refused("no_venue");
  const [club, venue, settings] = await Promise.all([
    db.collection("clubLocations").doc(id).get(),
    db.collection(core.VENUES).doc(id).get(),
    db.collection(core.SETTINGS).doc("main").get()
  ]);
  const place = club.exists ? club.data() || {} : null;
  if (!place || text(place.status, 40).toLowerCase() === "deleted" || place.deletedAt) throw new Refused("no_venue");
  const rules = core.cleanSettings(settings.data() || {});
  const row = venue.exists ? venue.data() || {} : null;
  const clean = row && core.cleanVenue(row);
  return {id, place, rules, venue: clean, secret: row?.secret || "", closed: core.closedReason(rules, row?.secret ? clean : null)};
}

async function openBar(clubId) {
  const found = await bar(clubId);
  if (found.closed) throw new Refused("closed", {reason: found.closed});
  return found;
}

const nameOf = place => text(place.locationName || place.brandName || place.displayName, 160);

function maxCharacters(place) {
  const screen = headless.pickScreenFormat(place, "");
  return headless.textCaps("blackwhite", screen);
}

/** What anyone may see about a bar. */
async function publicBar(clubId) {
  const found = await bar(clubId);
  const caps = maxCharacters(found.place);
  return {
    id: found.id,
    name: nameOf(found.place),
    city: text(found.place.city, 80),
    open: !found.closed,
    waitMinutes: found.rules.waitMinutes,
    maxMessage: caps.main,
    maxName: caps.sub,
    sponsor: found.closed ? "" : found.venue.sponsor,
    templates: found.closed ? [] : found.venue.templateIds.map(id => ({id, ...core.FREE_TEMPLATES[id]}))
  };
}

/** The ids of the bars taking free ShoutOuts now, for the "Free ShoutOut" button on ShoutOut search. */
async function openBars() {
  const rules = core.cleanSettings((await db.collection(core.SETTINGS).doc("main").get()).data() || {});
  if (!rules.on) return [];
  const rows = await db.collection(core.VENUES).where("on", "==", true).limit(500).get();
  return rows.docs.filter(doc => doc.data().secret && !core.closedReason(rules, core.cleanVenue(doc.data()))).map(doc => doc.id);
}

async function scan(clubId, code, nowMs = Date.now()) {
  const found = await openBar(clubId);
  if (!core.isDoorCode(found.secret, found.id, code, nowMs)) throw new Refused("old_code");
  return core.newScan(found.secret, found.id, nowMs);
}

/** The next half hour of codes, for a screen that shows it holds this bar's display key. */
async function screenCodes(clubId, key, nowMs = Date.now()) {
  const found = await bar(clubId);
  const keys = (await db.collection("displayBoardSecrets").doc(found.id).get()).data() || {};
  if (![keys.primaryToken, keys.secondaryToken].some(known => known && core.same(known, key))) throw new Refused("wrong_key");
  if (found.closed) return {open: false, codes: []};
  return {open: true, nowMs, codes: core.doorsAhead(found.secret, found.id, nowMs)};
}

// ---------- guest codes ----------

// Numbers under +1 that are outside the US and Canada, or charge the caller. Texts there are costly and a known fraud.
const NOT_US = new Set(("242 246 264 268 284 345 441 473 649 658 664 721 758 767 784 809 829 849 868 869 876 900").split(" "));

/** {kind, value} for a US or Canadian number or an email, or null. */
function contactOf(channel, raw) {
  if (channel === "email") {
    const value = text(raw, 200).toLowerCase();
    return /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[a-z]{2,}$/.test(value) ? {kind: "email", value} : null;
  }
  const digits = String(raw || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(digits) && !NOT_US.has(digits.slice(0, 3)) ? {kind: "phone", value: `+1${digits}`} : null;
}

const contactId = (pepper, contact) => crypto.createHmac("sha256", pepper).update(JSON.stringify(["free-guest", contact.kind, contact.value])).digest("hex");

/** Sends a one-time code. Only someone at the bar can ask, and each scan, number and bar has its own limit.
 *  `deliver(channel, to, code)` returns true when it was sent. */
async function askCode({clubId, scan: proof, channel, to}, {pepper, deliver, nowMs = Date.now()}) {
  const found = await openBar(clubId);
  if (!core.isScan(found.secret, found.id, proof, nowMs)) throw new Refused("scan_again");
  if (!["sms", "whatsapp", "email"].includes(channel)) throw new Refused("bad_channel");
  const contact = contactOf(channel, to);
  if (!contact) throw new Refused(channel === "email" ? "bad_email" : "bad_phone");
  const col = db.collection(core.GUEST_CODES);
  const limits = [
    {ref: col.doc(contactId(pepper, contact)), max: 5, cooldownMs: 60 * 1000},
    {ref: col.doc(`scan_${core.tokenHash(proof)}`), max: 6, cooldownMs: 0},
    {ref: col.doc(`bar_${core.tokenHash(found.id)}`), max: 200, cooldownMs: 0}
  ];
  const code = otp.createNumericCode();
  const wait = await db.runTransaction(async tx => {
    const rows = [];
    for (const limit of limits) rows.push((await tx.get(limit.ref)).data() || {});
    const checks = limits.map((limit, i) => otp.evaluateRateWindow(rows[i], nowMs, limit));
    const stop = checks.find(check => !check.allowed);
    if (stop) return stop.retryAfterMs;
    limits.forEach((limit, i) => tx.set(limit.ref, {
      ...checks[i].next,
      ...(i === 0 ? {codeHash: otp.hashCode(contact.value, code, pepper), codeUntilMs: nowMs + 10 * core.MINUTE, tries: 0, used: false} : {}),
      expireAt: at(nowMs + 2 * core.HOUR)
    }, {merge: true}));
    return 0;
  });
  if (wait) throw new Refused("too_many_codes", {retryAtMs: nowMs + wait});
  if (!(await deliver(channel, contact.value, code))) throw new Refused("not_sent");
  return {sent: true};
}

/** Checks a one-time code. Returns a token that stands for the confirmed guest for two hours. */
async function checkCode({channel, to, code}, {pepper, nowMs = Date.now()}) {
  const contact = contactOf(channel, to);
  if (!contact) throw new Refused("wrong_code");
  const ref = db.collection(core.GUEST_CODES).doc(contactId(pepper, contact));
  const guest = core.newSecret();
  const outcome = await db.runTransaction(async tx => {
    const row = (await tx.get(ref)).data() || {};
    const result = evaluateOtpAttempt({
      storedHash: row.codeHash, providedHash: otp.hashCode(contact.value, code, pepper), attempts: row.tries, maxAttempts: otp.MAX_ATTEMPTS,
      expiresAtMs: row.codeUntilMs, nowMs, consumed: row.used === true
    });
    if (result.outcome === "ok") {
      tx.set(ref, {used: true, codeHash: ""}, {merge: true});
      tx.create(db.collection(core.GUESTS).doc(core.tokenHash(guest)), {
        [contact.kind]: contact.value, channel, atMs: nowMs, untilMs: nowMs + core.GUEST_MS, expireAt: at(nowMs + core.GUEST_MS)
      });
    } else if (result.outcome === "wrong") {
      tx.set(ref, {tries: result.nextAttempts}, {merge: true});
    }
    return result.outcome;
  });
  if (outcome !== "ok") throw new Refused(outcome === "locked" ? "too_many_tries" : outcome === "wrong" ? "wrong_code" : "code_expired");
  return {guest, untilMs: nowMs + core.GUEST_MS};
}

async function guestOf(token, nowMs = Date.now()) {
  const row = token ? (await db.collection(core.GUESTS).doc(core.tokenHash(token)).get()).data() : null;
  if (!row || row.untilMs <= nowMs) throw new Refused("confirm_again");
  return {phone: row.phone || "", email: row.email || "", uid: "", signInMethod: `guest-code-${row.channel}`, signedInAtMs: row.atMs};
}

// ---------- sending ----------

function checkWords(message, name) {
  if (!message) throw new Refused("no_message");
  if (words.hasBlockedWord(message) || words.hasBlockedWord(name)) throw new Refused("words");
  if (words.hasContactDetails(message) || words.hasContactDetails(name.replace(/^@+/, ""))) throw new Refused("contact_details");
}

/** The wait before this person's next free one at this bar. A declined ShoutOut doesn't use up the turn. */
async function turnOf(read, refs, nowMs) {
  let blocked = 0;
  let tries = 0;
  for (const ref of refs) {
    const row = (await read(ref)).data();
    if (!row || row.untilMs <= nowMs) continue;
    tries = Math.max(tries, Number(row.tries) || 1);
    const sent = (await read(db.collection("shoutouts").doc(row.shoutoutId))).data();
    if (tries >= MAX_TRIES || text(sent?.status, 40) !== "rejected") blocked = Math.max(blocked, row.untilMs);
  }
  return {blocked, tries};
}

/** Sends one free ShoutOut.
 *  person: {phone, email, uid, signInMethod, signedInAtMs}, already confirmed. source: {ip, browser}, for the evidence log only.
 *  review({name, message}) is Gemini's check. */
async function send({clubId, scan: proof, templateId, message, name, person, source = {}, app = ""}, {review, nowMs = Date.now()}) {
  const found = await openBar(clubId);
  if (!core.isScan(found.secret, found.id, proof, nowMs)) throw new Refused("scan_again");
  if (!found.venue.templateIds.includes(templateId)) throw new Refused("template_off");
  const line = (value, max) => text(String(value || "").replace(/[\s\u0000-\u001f\u007f]+/g, " "), max);
  const says = line(message, 400);
  const from = line(name, 80);
  checkWords(says, from);
  const caps = maxCharacters(found.place);
  if ([...says].length > caps.main) throw new Refused("too_long", {max: caps.main});
  if ([...from].length > caps.sub) throw new Refused("name_too_long", {max: caps.sub});
  const composed = headless.composeShoutOutPayload({clubLocationId: found.id, venue: found.place, message: says, templateId: "blackwhite", includeAttribution: false});
  if (!composed.ok) throw new Refused("no_message");
  // The board has three lines. Words that don't fit would be dropped without a word, so say so instead.
  if (composed.shoutout.mainText !== says) throw new Refused("too_long", {max: caps.main});

  const turnRefs = core.turnIds(found.secret, found.id, person).map(id => db.collection(core.TURNS).doc(id));
  if (!turnRefs.length) throw new Refused("confirm_again");
  const used = until => new Refused("wait", {retryAtMs: until, paid: headless.shoutOutComposeHref(found.id)});
  const early = await turnOf(ref => ref.get(), turnRefs, nowMs);
  if (early.blocked) throw used(early.blocked); // before Gemini, so a refused one costs nothing

  // Outside the US nothing goes to Gemini, because that service doesn't run in the EU yet.
  const verdict = core.isUnitedStates(found.place.country) ? await review({name: from, message: says}) : {verdict: "unsure", reason: "none"};
  const status = core.firstDecision(core.approverOf(found.venue, found.place.country), verdict.verdict);

  const ref = db.collection("shoutouts").doc();
  const key = core.newSecret();
  const now = FieldValue.serverTimestamp();
  const template = core.FREE_TEMPLATES[templateId];
  const doc = {
    ...composed.shoutout,
    template: templateId,
    templateId,
    templateName: template.name,
    templateClassName: template.className,
    subText: from,
    includeAttribution: false,
    status,
    editable: false,
    paymentRequired: false,
    paymentStatus: "free",
    priceCents: 0,
    headless: true,
    source: "free-shoutout",
    onboardingSource: app || "floqr",
    freeShoutout: true,
    freeReview: {verdict: verdict.verdict, reason: verdict.reason},
    submittedByUid: person.uid || `guest:${ref.id}`,
    referenceNumber: headless.newReferenceNumber(new Date(nowMs)),
    createdAt: now,
    submittedAt: now,
    updatedAt: now,
    expireAt: at(core.addMonths(nowMs, core.SHOUTOUT_MONTHS)),
    ...(status === "approved" ? {approvedAt: now, approvedBy: "gemini", freePlay: "waiting"} : {}),
    ...(status === "rejected" ? {rejectedAt: now, rejectedBy: "gemini"} : {})
  };
  const until = nowMs + found.rules.waitMinutes * core.MINUTE;
  const taken = await db.runTransaction(async tx => {
    const turn = await turnOf(one => tx.get(one), turnRefs, nowMs);
    if (turn.blocked) return turn.blocked;
    turnRefs.forEach(one => tx.set(one, {shoutoutId: ref.id, tries: turn.tries + 1, untilMs: until, expireAt: at(until + 10 * core.MINUTE)}));
    tx.create(ref, doc);
    tx.create(db.collection(core.SENDS).doc(ref.id), {keyHash: core.tokenHash(key), clubLocationId: found.id, expireAt: at(nowMs + core.SEND_DAYS * core.DAY)});
    return 0;
  });
  if (taken) throw used(taken);
  await evidence.tryRecord({
    eventKey: `free|${ref.id}|submitted`,
    shoutoutId: ref.id,
    kind: "session",
    action: "submitted",
    free: true,
    referenceNumber: doc.referenceNumber,
    clubLocationId: found.id,
    ownerUid: person.uid,
    statusTo: status,
    content: doc,
    actor: {type: person.uid ? "person" : "guest", uid: person.uid, confirmed: true, authType: person.uid ? "callable" : "guest-code",
      email: person.email, phone: person.phone, signInMethod: person.signInMethod, signedInAtMs: person.signedInAtMs},
    ip: source.ip,
    browser: source.browser
  });
  let state = stateOf(doc);
  if (status === "approved") {
    try {
      await playNext(found.id, nowMs);
      state = stateOf((await ref.get()).data());
    } catch (error) {
      console.error("free ShoutOut play failed", error?.message || error); // the next minute tries again
    }
  }
  return {id: ref.id, key, state, nextFreeAtMs: status === "rejected" ? nowMs : until};
}

function stateOf(doc) {
  const status = text(doc.status, 40).toLowerCase();
  if (status === "rejected") return "declined";
  if (status === "pending") return "checking";
  if (status !== "approved") return "ended";
  return {waiting: "waiting", playing: "playing", dropped: "dropped"}[doc.freePlay] || "played";
}

/** The sender's own view of a ShoutOut, by the key they got when they sent it. */
async function status(id, key, nowMs = Date.now()) {
  const shoutoutId = text(id, 120);
  if (!/^[\w-]+$/.test(shoutoutId)) throw new Refused("not_found");
  const [sent, doc] = await Promise.all([db.collection(core.SENDS).doc(shoutoutId).get(), db.collection("shoutouts").doc(shoutoutId).get()]);
  if (!sent.exists || !doc.exists || !core.same(sent.data().keyHash, core.tokenHash(key))) throw new Refused("not_found");
  const row = doc.data();
  const state = stateOf(row);
  const over = state === "playing" && core.ms(row.playedAt) + core.PLAY_SECONDS * 1000 <= nowMs;
  return {state: over ? "played" : state, message: row.mainText, name: row.subText, templateId: row.template, venue: nameOf(row)};
}

// ---------- approving ----------

/** A venue manager, Master Admin or staff with the duty decides. `actor`: {uid, email}. Returns the state after it, or null when it was no longer waiting. */
async function decide(id, action, actor, nowMs = Date.now()) {
  const ref = db.collection("shoutouts").doc(text(id, 120));
  const item = await textApprovals.decide(ref, action, actor);
  if (!item) return null;
  if (action === "reject") return "declined";
  if (item.freeShoutout !== true) return "playing";
  await playNext(item.clubLocationId, nowMs);
  return stateOf((await ref.get()).data());
}

/** What waits for a person at one bar, oldest first. No sender details. */
async function waitingFor(clubId) {
  const snap = await db.collection("shoutouts").where("clubLocationId", "==", clubId).where("status", "==", "pending").limit(50).get();
  return snap.docs.map(doc => ({id: doc.id, ...doc.data()}))
    .sort((a, b) => core.ms(a.submittedAt) - core.ms(b.submittedAt))
    .map(row => ({
      id: row.id, free: row.freeShoutout === true, template: row.template, templateName: row.templateName, screenFormatId: row.screenFormatId,
      mainText: row.mainText, subText: row.subText || "", mediaUrl: row.mediaUrl || "", mediaType: row.mediaType || "",
      review: row.freeReview || null, submittedAtMs: core.ms(row.submittedAt)
    }));
}

// ---------- playing ----------

const waitingToPlay = () => db.collection("shoutouts").where("freePlay", "==", "waiting");

/** Puts this bar's next approved free ShoutOut on its screen, if nothing else is showing. */
async function playNext(clubId, nowMs = Date.now()) {
  const [found, snap] = await Promise.all([bar(clubId), waitingToPlay().where("clubLocationId", "==", clubId).limit(100).get()]);
  const queue = snap.docs.sort((a, b) => core.ms(a.data().approvedAt) - core.ms(b.data().approvedAt));
  const seconds = core.PLAY_SECONDS + (core.onXibo(found.venue) ? core.XIBO_LEAD_SECONDS : 0);
  for (const {ref} of queue) {
    const result = await db.runTransaction(async tx => {
      const liveRef = db.collection("liveContent").doc(clubId);
      const [doc, live] = [await tx.get(ref), await tx.get(liveRef)];
      const item = doc.data();
      if (!item || item.freePlay !== "waiting") return "skip";
      const now = FieldValue.serverTimestamp();
      if (item.status !== "approved" || found.closed || core.ms(item.approvedAt) + core.PLAY_WITHIN_MS < nowMs) {
        tx.set(ref, {freePlay: "dropped", updatedAt: now}, {merge: true});
        return "skip";
      }
      if (core.screenBusy(live.data(), nowMs)) return "busy";
      tx.set(liveRef, textApprovals.liveContent(ref.id, item, {source: "freeShoutout", seconds, now}));
      tx.set(ref, {freePlay: "playing", playedAt: now, liveContentLocationId: clubId, updatedAt: now}, {merge: true});
      return "playing";
    });
    if (result !== "skip") return result;
  }
  return "empty";
}

/**
 * A ShoutOut has gone up, free or paid: brings this bar's board in front of the ads on a TV that Xibo runs.
 * If Xibo refuses, a free one goes back in line, because nobody saw it.
 */
async function showOverAds(clubId, before, after, {secret, nowMs = Date.now(), showBoard = xibo.showBoard}) {
  const upAt = core.ms(after?.approvedAt);
  if (!core.screenBusy(after, nowMs) || (before?.shoutoutId === after.shoutoutId && core.ms(before?.approvedAt) === upAt)) return "nothing_new";
  const venue = core.cleanVenue((await db.collection(core.VENUES).doc(clubId).get()).data() || {});
  if (!core.onXibo(venue)) return "no_xibo";
  const {xiboUrl: url, xiboTimeZone: timeZone} = core.cleanSettings((await db.collection(core.SETTINGS).doc("main").get()).data() || {});
  const toMs = upAt + (Number(after.displayDurationSeconds) || 600) * 1000;
  for (let tries = 1; ; tries += 1) {
    try {
      await showBoard({url, timeZone, secret, displayGroupId: venue.xiboDisplayGroupId, campaignId: venue.xiboCampaignId, fromMs: nowMs, toMs});
      return "shown";
    } catch (error) {
      console.error("Xibo didn't bring up the board", {clubId, tries, message: error?.message || String(error)});
      if (tries === 2) break;
    }
  }
  if (after.source !== "freeShoutout") return "failed";
  const [liveRef, ref] = [db.collection("liveContent").doc(clubId), db.collection("shoutouts").doc(after.shoutoutId)];
  return db.runTransaction(async tx => {
    const [live, item] = [(await tx.get(liveRef)).data(), (await tx.get(ref)).data()];
    if (live?.shoutoutId !== after.shoutoutId || item?.freePlay !== "playing") return "failed";
    tx.set(liveRef, {status: "default", idleCta: true, updatedAt: FieldValue.serverTimestamp()}, {merge: true});
    tx.set(ref, {freePlay: "waiting", updatedAt: FieldValue.serverTimestamp()}, {merge: true});
    return "back_in_line";
  });
}

/** Every minute: the next one at every bar with something waiting. */
async function playAll(nowMs = Date.now()) {
  const snap = await waitingToPlay().limit(500).get();
  const clubs = [...new Set(snap.docs.map(doc => doc.data().clubLocationId))];
  const results = await Promise.allSettled(clubs.map(id => playNext(id, nowMs)));
  results.filter(one => one.status === "rejected").forEach(one => console.error("free ShoutOut play failed", one.reason?.message || one.reason));
  return {bars: clubs.length, playing: results.filter(one => one.value === "playing").length};
}

// ---------- settings ----------

async function saveSettings(raw) {
  const clean = core.cleanSettings(raw);
  await db.collection(core.SETTINGS).doc("main").set({...clean, updatedAt: FieldValue.serverTimestamp()});
  return clean;
}

/** Master Admin may change everything about a bar. Its own managers: on or off, templates, and who approves where Master Admin left that to them. */
async function saveBar(clubId, change, {master = false} = {}) {
  const found = await bar(clubId);
  const ref = db.collection(core.VENUES).doc(found.id);
  const allowed = master ? ["on", "checked", "blocked", "approver", "venueApprover", "templateIds", "sponsor", "xiboDisplayGroupId", "xiboCampaignId"] : ["on", "venueApprover", "templateIds"];
  return db.runTransaction(async tx => {
    const before = (await tx.get(ref)).data();
    if (!before && !master) throw new Refused("not_set_up");
    const next = core.cleanVenue({
      ...(before || {approver: found.rules.newVenueApprover}),
      ...Object.fromEntries(allowed.filter(key => key in change).map(key => [key, change[key]]))
    });
    tx.set(ref, {...next, clubLocationId: found.id, secret: before?.secret || core.newSecret(), updatedAt: FieldValue.serverTimestamp()});
    return next;
  });
}

async function barSettings(clubId) {
  const found = await bar(clubId);
  return {id: found.id, name: nameOf(found.place), city: text(found.place.city, 80), venue: found.venue, closed: found.closed,
    approver: found.venue ? core.approverOf(found.venue, found.place.country) : "", unitedStates: core.isUnitedStates(found.place.country)};
}

async function allBars() {
  const [settings, snap] = await Promise.all([db.collection(core.SETTINGS).doc("main").get(), db.collection(core.VENUES).limit(500).get()]);
  const bars = await Promise.all(snap.docs.map(doc => barSettings(doc.id).catch(() => null)));
  return {settings: core.cleanSettings(settings.data() || {}), bars: bars.filter(Boolean), templates: core.FREE_TEMPLATES, waits: core.WAITS};
}

module.exports = {
  Refused, bar, publicBar, openBars, scan, screenCodes, contactOf, askCode, checkCode, guestOf, send, status, stateOf, decide, waitingFor,
  playNext, playAll, showOverAds, saveSettings, saveBar, barSettings, allBars
};
