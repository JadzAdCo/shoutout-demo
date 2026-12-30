/* Free ShoutOuts at bars: the API for freeshoutouts.app, the calls for floqr.app, the admin portals and the TVs, and the player.
 * Work: ./free-shoutout-service.js. ADR: docs/adr/0059-free-shoutouts.md. */
"use strict";

const crypto = require("node:crypto");
const admin = require("firebase-admin");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {onDocumentWritten} = require("firebase-functions/v2/firestore");
const {defineSecret} = require("firebase-functions/params");
const core = require("./free-shoutout-core");
const service = require("./free-shoutout-service");
const gemini = require("./free-shoutout-review");
const apiAuth = require("./api-client-auth");
const evidence = require("./shoutout-evidence-functions");
const {isServerAdminAuth} = require("./admin-trust");
const {publicOrigin} = require("./public-origin");
const {trustedClientIp, cleanIp} = require("./trusted-client-ip");
const {normalizeE164, sanitizeTwilioSecret, twilioWhatsAppAddress} = require("./messaging-core");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {text} = core;

const REGION = "us-central1";
const APPS = "appApiClients";
const SHARDS = 10;
const secrets = Object.fromEntries(["GEMINI_API_KEY", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "TWILIO_WHATSAPP_FROM", "SENDGRID_API_KEY", "CLUB_AUTH_CODE_PEPPER"]
  .map(name => [name, defineSecret(name)]));

const xiboKey = defineSecret("XIBO_API_KEY"); // "clientId:clientSecret" of an application in the Xibo CMS

function secret(name) {
  try {
    return sanitizeTwilioSecret(secrets[name].value() || "");
  } catch (_error) {
    return "";
  }
}

const SAY = {
  no_venue: "That bar wasn't found.",
  closed: "This bar isn't taking free ShoutOuts right now.",
  old_code: "That code has changed. Scan the one on the screen now.",
  scan_again: "Scan the code on the bar's screen again.",
  bad_channel: "Choose text, WhatsApp or email.",
  bad_phone: "Enter a US or Canadian mobile number.",
  bad_email: "Check the email address.",
  too_many_codes: "Too many codes asked for. Try again later.",
  not_sent: "The code couldn't be sent. Try another way.",
  wrong_code: "That code isn't right.",
  code_expired: "That code has expired. Ask for a new one.",
  too_many_tries: "Too many wrong tries. Ask for a new code.",
  confirm_again: "Confirm it's you again.",
  no_message: "Write a message.",
  words: "Some of those words can't go on the screen.",
  contact_details: "Leave out phone numbers, links, emails and handles.",
  too_long: "That's too long for the screen.",
  name_too_long: "That name is too long for the screen.",
  template_off: "That template isn't available here. Pick another.",
  wait: "You've used your free ShoutOut here. You can send a paid one now.",
  not_found: "That ShoutOut wasn't found.",
  wrong_key: "This screen's key isn't right.",
  not_set_up: "Free ShoutOuts aren't set up for this venue yet.",
  too_many_calls: "Too many requests. Try again in a minute."
};
const HTTP_STATUS = {no_venue: 404, not_found: 404, wait: 429, too_many_codes: 429, too_many_tries: 429, too_many_calls: 429, not_sent: 502};

function told(error) {
  const more = {...error.more};
  if (more.paid) more.paidUrl = new URL(more.paid, `${publicOrigin().replace(/\/$/, "")}/`).href;
  delete more.paid;
  return {error: error.code, message: SAY[error.code] || "That didn't work.", ...more};
}

// ---------- outside services ----------

async function review({name, message}) {
  const result = await gemini.review({key: secret("GEMINI_API_KEY"), name, message});
  await require("./gemini-api-access-log").logGeminiApiAccess(db, {
    ok: !result.failed, operation: "free-shoutout-review", model: gemini.MODEL, failureReason: result.failed || ""
  }).catch(() => {});
  return result;
}

/** Sends a guest's one-time code. The code itself never reaches a log. */
async function deliver(channel, to, code) {
  const words = `Your free ShoutOut code is ${code}. It works for 10 minutes. Don't share it.`;
  try {
    if (channel === "email") {
      await require("./mail-log").sendSystemMail({
        apiKey: secret("SENDGRID_API_KEY"), kind: "free-shoutout-code", source: "free-shoutout", to, fromName: "Free ShoutOut",
        subject: "Your free ShoutOut code", textBody: words, redactBody: true
      });
      return true;
    }
    const whatsapp = channel === "whatsapp";
    const template = String(process.env.TWILIO_WHATSAPP_OTP_CONTENT_SID || "").trim();
    if (whatsapp && !template) return false; // WhatsApp only delivers codes in a template Meta approved
    const phone = normalizeE164(secret("TWILIO_FROM_NUMBER"));
    const sent = await require("./twilio-log").sendTwilioMessagesApi({
      accountSid: secret("TWILIO_ACCOUNT_SID"),
      authToken: secret("TWILIO_AUTH_TOKEN"),
      to: whatsapp ? twilioWhatsAppAddress(to) : to,
      from: whatsapp ? secret("TWILIO_WHATSAPP_FROM") || twilioWhatsAppAddress(phone) : phone,
      body: whatsapp ? "" : words,
      ...(whatsapp ? {contentSid: template, contentVariables: JSON.stringify({1: code})} : {}),
      channel, purpose: "auth-otp", source: "free-shoutout", forceSecurity: true
    });
    return sent.ok === true;
  } catch (error) {
    console.error("free ShoutOut code not sent", {channel, message: error?.message || String(error)});
    return false;
  }
}

const codeDeps = () => {
  const pepper = secret("CLUB_AUTH_CODE_PEPPER");
  if (!pepper) throw new service.Refused("not_sent");
  return {pepper, deliver};
};

// ---------- the API for freeshoutouts.app ----------

/** Counts this app's calls in the current minute, spread over a few records because one can't take many writes a second. */
async function underLimit(client, nowMs) {
  const minute = Math.floor(nowMs / core.MINUTE);
  const ref = db.collection(core.API_CALLS).doc(`${client.id}_${minute}_${crypto.randomInt(SHARDS)}`);
  const most = Math.max(1, Math.ceil((Number(client.callsPerMinute) || 300) / SHARDS));
  return db.runTransaction(async tx => {
    const calls = Number((await tx.get(ref)).data()?.calls || 0) + 1;
    if (calls <= most) tx.set(ref, {calls, expireAt: admin.firestore.Timestamp.fromMillis(nowMs + core.HOUR)});
    return calls <= most;
  });
}

const ROUTES = [
  ["GET", /^\/v1\/venues\/([^/]+)$/, ({id}) => service.publicBar(id)],
  ["POST", /^\/v1\/scans$/, ({body}) => service.scan(body.venueId, body.code)],
  ["POST", /^\/v1\/guest-codes$/, ({body}) => service.askCode({clubId: body.venueId, scan: body.scan, channel: body.channel, to: body.to}, codeDeps())],
  ["POST", /^\/v1\/guest-codes\/check$/, ({body}) => service.checkCode({channel: body.channel, to: body.to, code: body.code}, codeDeps())],
  ["POST", /^\/v1\/shoutouts$/, async ({body, client}) => service.send({
    clubId: body.venueId, scan: body.scan, templateId: body.templateId, message: body.message, name: body.name, app: client.id,
    person: await service.guestOf(body.guest),
    source: {ip: cleanIp(body.guestIp), browser: text(body.guestBrowser, 300)} // our own server passes these on; they go only to the evidence log
  }, {review})],
  ["GET", /^\/v1\/shoutouts\/([^/]+)$/, ({id, req}) => service.status(id, req.headers["x-shoutout-key"])]
];

async function handleApi(req, res, {clientOf = apiAuth.clientOf, nowMs = Date.now()} = {}) {
  const answer = (code, body) => res.status(code).set("Cache-Control", "no-store").json(body);
  try {
    const apps = (await db.collection(APPS).get()).docs.map(doc => ({...doc.data(), id: doc.id}));
    const client = await clientOf(apiAuth.bearer(req.headers), apps);
    if (!client) return answer(401, {error: "unknown_app", message: "Sign in with this app's own identity."});
    if (!(await underLimit(client, nowMs))) throw new service.Refused("too_many_calls");
    for (const [method, pattern, run] of ROUTES) {
      const match = pattern.exec(req.path);
      if (!match || req.method !== method) continue;
      const body = req.body && typeof req.body === "object" ? req.body : {};
      return answer(200, await run({id: match[1] ? decodeURIComponent(match[1]) : "", body, client, req}));
    }
    return answer(404, {error: "no_such_call", message: "There is no such call."});
  } catch (error) {
    if (error instanceof service.Refused) return answer(HTTP_STATUS[error.code] || 400, told(error));
    if (error instanceof URIError) return answer(400, {error: "bad_address", message: "Check the address."});
    console.error("freeShoutoutApi failed", {path: req.path, message: error?.message || String(error)});
    return answer(500, {error: "failed", message: "Something went wrong. Try again."});
  }
}

// ---------- calls from floqr.app ----------

/** Runs a call and turns a refusal into an error the app can read. */
const answering = work => async request => {
  try {
    return await work(request, request.data || {});
  } catch (error) {
    if (!(error instanceof service.Refused)) throw error;
    const {message, ...details} = told(error);
    throw new HttpsError("failed-precondition", message, details);
  }
};

function requireUser(request) {
  if (!request.auth?.uid || request.auth.token?.firebase?.sign_in_provider === "anonymous") throw new HttpsError("unauthenticated", "Sign in first.");
  return request.auth;
}

const barsHandler = answering(async request => {
  requireUser(request);
  return {bars: await service.openBars()};
});

const scanHandler = answering(async (request, data) => {
  requireUser(request);
  const [found, proof] = [await service.publicBar(data.clubLocationId), await service.scan(data.clubLocationId, data.code)];
  return {...proof, venue: found};
});

const sendHandler = answering(async (request, data) => {
  const auth = requireUser(request);
  const token = auth.token || {};
  return service.send({
    clubId: data.clubLocationId, scan: data.scan, templateId: data.templateId, message: data.message, name: data.name,
    person: {
      uid: auth.uid,
      phone: token.phone_number || "",
      email: token.email_verified === true ? token.email : "", // an unconfirmed address could use up someone else's turn
      signInMethod: token.firebase?.sign_in_provider,
      signedInAtMs: Number(token.auth_time || 0) * 1000
    },
    source: {ip: trustedClientIp(request), browser: String(request.rawRequest?.headers?.["user-agent"] || "")}
  }, {review});
});

const statusHandler = answering((_request, data) => service.status(data.id, data.key));
const screenHandler = answering((_request, data) => service.screenCodes(data.clubLocationId, text(data.key, 200)));

// ---------- admin portals and staff ----------

/** "master", "manager", "approver" or "" for this person at this venue. */
async function roleAt(auth, clubId) {
  const id = text(clubId, 160);
  if (!auth?.uid) return "";
  if (isServerAdminAuth(auth)) return "master";
  if (!id || id.includes("/")) return "";
  const assignmentId = `${id}_${auth.uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const [club, assignment, designation] = (await Promise.all([
    db.collection("clubLocations").doc(id).get(),
    db.collection("clubAdminAssignments").doc(assignmentId).get(),
    db.collection("clubEmployeeDesignations").doc(assignmentId).get()
  ])).map(snap => snap.data() || {});
  const email = auth.token?.email_verified === true ? String(auth.token.email).toLowerCase() : "";
  if ([...(club.adminUids || []), ...(club.masterAdminUids || [])].includes(auth.uid)) return "manager";
  if (email && (club.adminEmails || []).some(value => String(value).toLowerCase() === email)) return "manager";
  if (text(assignment.status, 40).toLowerCase() === "active") return "manager";
  return core.mayApprove(designation) ? "approver" : "";
}

async function requireRole(request, clubId, roles) {
  const auth = requireUser(request);
  const role = await roleAt(auth, clubId);
  if (!roles.includes(role)) throw new HttpsError("permission-denied", "You don't have access to this for this venue.");
  return role;
}

const adminHandler = answering(async (request, data) => {
  if (data.clubLocationId) {
    const role = await requireRole(request, data.clubLocationId, ["master", "manager"]);
    return {role, templates: core.FREE_TEMPLATES, bar: await service.barSettings(data.clubLocationId)};
  }
  await requireRole(request, "", ["master"]);
  return {role: "master", ...(await service.allBars())};
});

const saveHandler = answering(async (request, data) => {
  const role = await requireRole(request, data.clubLocationId, ["master", "manager"]);
  const helpers = require("./feature-services-functions").__featureServiceHelpers;
  if (role === "master") await helpers.assertAdmin(request, "freeShoutout.save"); // the second Master Admin sign-in step
  const change = data.change && typeof data.change === "object" ? data.change : {};
  const saved = data.clubLocationId ? await service.saveBar(data.clubLocationId, change, {master: role === "master"}) : await service.saveSettings(change);
  await helpers.writeChainedAudit(helpers.auditRecord(request, {
    eventType: "freeShoutout.save", outcome: "success", role: role === "master" ? "masterAdmin" : "clubAdmin",
    detail: {clubLocationId: text(data.clubLocationId, 120), ...saved, templateIds: (saved.templateIds || []).join(",")}
  }));
  return {saved};
});

const queueHandler = answering(async (request, data) => {
  const role = await requireRole(request, data.clubLocationId, ["master", "manager", "approver"]);
  return {role, waiting: await service.waitingFor(text(data.clubLocationId, 160))};
});

const decideHandler = answering(async (request, data) => {
  const id = text(data.shoutoutId, 120);
  const action = {approve: "approve", reject: "reject"}[data.action];
  if (!action || !/^[\w-]+$/.test(id)) throw new HttpsError("invalid-argument", "Choose a ShoutOut, and approve or reject.");
  const doc = await db.collection("shoutouts").doc(id).get();
  // The same answer for a missing ShoutOut and one at another venue, so ids can't be probed.
  await requireRole(request, doc.data()?.clubLocationId, ["master", "manager", "approver"]);
  if (!doc.exists) throw new service.Refused("not_found");
  const state = await service.decide(id, action, {uid: request.auth.uid, email: request.auth.token?.email || ""});
  if (state) await evidence.recordSession(request, {shoutoutId: id, action: action === "approve" ? "approved" : "rejected", data: {...doc.data(), status: action === "approve" ? "approved" : "rejected"}});
  return {changed: !!state, state: state || service.stateOf(doc.data())};
});

const call = {region: REGION, timeoutSeconds: 30, memory: "256MiB"};

module.exports = {
  freeShoutoutApi: onRequest({region: REGION, timeoutSeconds: 30, memory: "512MiB", cors: false, invoker: "public", secrets: Object.values(secrets)}, (req, res) => handleApi(req, res)),
  getFreeShoutoutBars: onCall(call, barsHandler),
  scanFreeShoutoutCode: onCall(call, scanHandler),
  sendFreeShoutout: onCall({...call, secrets: [secrets.GEMINI_API_KEY]}, sendHandler),
  getFreeShoutoutStatus: onCall(call, statusHandler),
  getFreeShoutoutScreenCodes: onCall({...call, invoker: "public"}, screenHandler),
  getFreeShoutoutAdmin: onCall(call, adminHandler),
  saveFreeShoutoutAdmin: onCall(call, saveHandler),
  listWaitingShoutouts: onCall(call, queueHandler),
  decideShoutout: onCall(call, decideHandler),
  playFreeShoutouts: onSchedule({region: REGION, schedule: "every 1 minutes", timeZone: "UTC", timeoutSeconds: 60, memory: "256MiB"}, () => service.playAll()),
  showShoutoutOverAds: onDocumentWritten({document: "liveContent/{clubId}", region: REGION, timeoutSeconds: 60, memory: "256MiB", secrets: [xiboKey]}, event =>
    service.showOverAds(event.params.clubId, event.data?.before?.data(), event.data?.after?.data(), {secret: String(xiboKey.value() || "").trim()})),
  __test: {handleApi, underLimit, roleAt, barsHandler, scanHandler, sendHandler, statusHandler, screenHandler, adminHandler, saveHandler, queueHandler, decideHandler}
};
