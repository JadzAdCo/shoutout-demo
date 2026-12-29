/* FLOQR SMS / WhatsApp club ops messaging (Firebase Functions v2).
   Additive to paid SMS checkout in commerce-functions — does not change Stripe SMS enablement. */
"use strict";

const admin = require("firebase-admin");
const {onCall, onRequest, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {onDocumentCreated} = require("firebase-functions/v2/firestore");
const {defineSecret} = require("firebase-functions/params");
const {
  normalizeE164,
  clubDayKey,
  generateDailyAuthCode,
  hashDailyAuthCode,
  parseOpsReply,
  buildPendingShoutoutMessage,
  twilioWhatsAppAddress,
  selectOutboundTargets,
  selectedClubAlertChannels,
  channelAlertOn,
  sanitizeTwilioSecret,
  describeTwilioAccountSid,
  twilioCredentialHealth,
  explainTwilioDeliveryError
} = require("./messaging-core");
const {sendSystemMail} = require("./mail-log");
const {sendTwilioMessagesApi, writeTwilioLog, redactSecrets} = require("./twilio-log");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const TWILIO_ACCOUNT_SID = defineSecret("TWILIO_ACCOUNT_SID");
const TWILIO_AUTH_TOKEN = defineSecret("TWILIO_AUTH_TOKEN");
const TWILIO_FROM_NUMBER = defineSecret("TWILIO_FROM_NUMBER");
const TWILIO_WHATSAPP_FROM = defineSecret("TWILIO_WHATSAPP_FROM");
const CLUB_AUTH_CODE_PEPPER = defineSecret("CLUB_AUTH_CODE_PEPPER");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");

const {isServerAdminAuth} = require("./admin-trust");
const MASTER_ADMIN_EMAILS = String(process.env.FLOQR_MASTER_ADMIN_EMAILS || "bans.don@gmail.com,don.b@jadzholdings.com")
  .split(",")
  .map(value => value.trim().toLowerCase())
  .filter(Boolean);

const DEFAULT_ORIGIN = require("./public-origin").publicOrigin();
const MESSAGING_SECRETS = [TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, TWILIO_WHATSAPP_FROM, CLUB_AUTH_CODE_PEPPER];
const SCHEDULE_NOTIFY_SECRETS = [...MESSAGING_SECRETS, SENDGRID_API_KEY];

function text(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function secretValue(secret, envName = "") {
  try {
    const fromSecret = secret && typeof secret.value === "function" ? secret.value() : "";
    if (fromSecret) return sanitizeTwilioSecret(fromSecret);
  } catch (error) {
    /* Secret not bound in this runtime (local dry-run / missing config). */
  }
  return envName ? sanitizeTwilioSecret(process.env[envName] || "") : "";
}

function twilioCredentials() {
  const accountSid = secretValue(TWILIO_ACCOUNT_SID, "TWILIO_ACCOUNT_SID");
  const authToken = secretValue(TWILIO_AUTH_TOKEN, "TWILIO_AUTH_TOKEN");
  const whatsappFromRaw = secretValue(TWILIO_WHATSAPP_FROM, "TWILIO_WHATSAPP_FROM");
  return {
    accountSid,
    authToken,
    fromNumber: normalizeE164(secretValue(TWILIO_FROM_NUMBER, "TWILIO_FROM_NUMBER")),
    whatsappFrom: whatsappFromRaw.startsWith("whatsapp:")
      ? whatsappFromRaw
      : (twilioWhatsAppAddress(whatsappFromRaw) || whatsappFromRaw)
  };
}

function authCodePepper() {
  return secretValue(CLUB_AUTH_CODE_PEPPER, "CLUB_AUTH_CODE_PEPPER");
}

function twilioReady(creds = twilioCredentials()) {
  return !!(creds.accountSid && creds.authToken && (creds.fromNumber || creds.whatsappFrom));
}

function isMasterAdminAuth(authContext = {}) {
  return isServerAdminAuth(authContext);
}

async function canManageClubMessaging(clubLocationId, authContext = {}) {
  const uid = authContext.uid || "";
  const email = text(authContext.token?.email, 200).toLowerCase();
  if (!uid || !clubLocationId) return false;
  if (isMasterAdminAuth(authContext)) return true;
  const clubSnap = await db.collection("clubLocations").doc(clubLocationId).get();
  if (clubSnap.exists) {
    const club = clubSnap.data() || {};
    if ([...(club.adminUids || []), ...(club.masterAdminUids || [])].includes(uid)) return true;
    if ((club.adminEmails || []).map(value => String(value).toLowerCase()).includes(email)) return true;
  }
  const assignmentId = `${clubLocationId}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const [assignment, designation] = await Promise.all([
    db.collection("clubAdminAssignments").doc(assignmentId).get(),
    db.collection("clubEmployeeDesignations").doc(assignmentId).get()
  ]);
  if (assignment.exists && text(assignment.data()?.status, 40).toLowerCase() === "active") return true;
  if (designation.exists) {
    const worker = designation.data() || {};
    if (worker.status !== "rejected" && /club admin/i.test(worker.roleElectionType || "")) return true;
  }
  return false;
}

function authCodeDocId(clubLocationId, dayKey = clubDayKey()) {
  return `${clubLocationId}_${dayKey}`.replace(/[^a-zA-Z0-9_-]/g, "_");
}

async function ensureDailyAuthCode(clubLocationId, {forceNew = false} = {}) {
  const dayKey = clubDayKey();
  const ref = db.collection("clubDailyAuthCodes").doc(authCodeDocId(clubLocationId, dayKey));
  const snap = await ref.get();
  if (!forceNew && snap.exists && text(snap.data()?.code, 20)) {
    return {dayKey, code: text(snap.data().code, 20), created: false};
  }
  const code = generateDailyAuthCode(6);
  const pepper = authCodePepper();
  await ref.set({
    clubLocationId,
    dayKey,
    code,
    codeHash: hashDailyAuthCode(code, pepper),
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge: true});
  return {dayKey, code, created: true};
}

async function verifyDailyAuthCode(clubLocationId, code) {
  const dayKey = clubDayKey();
  const snap = await db.collection("clubDailyAuthCodes").doc(authCodeDocId(clubLocationId, dayKey)).get();
  if (!snap.exists) return false;
  const data = snap.data() || {};
  const pepper = authCodePepper();
  const expected = text(data.codeHash, 128) || hashDailyAuthCode(data.code || "", pepper);
  const actual = hashDailyAuthCode(code, pepper);
  if (!expected || !actual || expected.length !== actual.length) return false;
  try {
    const crypto = require("crypto");
    return crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(actual, "utf8"));
  } catch (error) {
    return expected === actual;
  }
}

async function logDelivery(entry = {}) {
  try {
    await db.collection("clubMessageDeliveries").add({
      clubLocationId: text(entry.clubLocationId, 160),
      channel: text(entry.channel, 40),
      to: text(entry.to, 40),
      body: text(redactSecrets(entry.body), 1600),
      status: text(entry.status, 40) || "unknown",
      dryRun: entry.dryRun === true,
      provider: text(entry.provider, 40) || "twilio",
      providerSid: text(entry.providerSid, 80),
      error: text(entry.error, 500),
      shoutoutId: text(entry.shoutoutId, 160),
      shiftId: text(entry.shiftId, 120),
      purpose: text(entry.purpose, 80),
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
  } catch (error) {
    console.error("clubMessageDeliveries write failed", error?.message || error);
  }
}

async function sendTwilioMessage({channel, to, body, clubLocationId, shoutoutId = "", shiftId = "", purpose = "alert"}) {
  const creds = twilioCredentials();
  const phone = normalizeE164(to);
  if (!phone) {
    await writeTwilioLog({
      channel, feature: channel, purpose, source: "messaging-functions",
      clubLocationId, shoutoutId, shiftId, to, body,
      status: "invalid-to", sendOk: false, dryRun: true,
      error: "Destination phone is not valid E.164."
    });
    await logDelivery({clubLocationId, channel, to, body, status: "invalid-to", dryRun: true, purpose, shoutoutId, shiftId});
    return {ok: false, dryRun: true, status: "invalid-to"};
  }

  const useWhatsApp = channel === "whatsapp";
  const fromRaw = useWhatsApp ? (creds.whatsappFrom || creds.fromNumber) : creds.fromNumber;
  const from = useWhatsApp
    ? (String(fromRaw || "").startsWith("whatsapp:") ? fromRaw : twilioWhatsAppAddress(fromRaw))
    : normalizeE164(fromRaw);
  const destination = useWhatsApp ? twilioWhatsAppAddress(phone) : phone;

  const result = await sendTwilioMessagesApi({
    accountSid: creds.accountSid,
    authToken: creds.authToken,
    to: destination,
    from,
    body,
    channel: useWhatsApp ? "whatsapp" : "sms",
    purpose,
    source: "messaging-functions",
    clubLocationId,
    shoutoutId,
    shiftId,
    describeInvalidSid: describeTwilioAccountSid,
    explainError: explainTwilioDeliveryError
  });

  // Legacy dry-run treated ops alerts as ok:true; keep that for club alert fan-out,
  // but mark dryRun so callers can surface "not delivered".
  if (result.dryRun && result.status === "dry-run") {
    console.info("messaging dry-run (Twilio secrets missing)", {clubLocationId, channel, purpose});
    await logDelivery({
      clubLocationId, channel, to: destination || phone, body, status: "dry-run", dryRun: true, purpose, shoutoutId, shiftId
    });
    return {ok: true, dryRun: true, status: "dry-run", error: result.error};
  }

  await logDelivery({
    clubLocationId,
    channel,
    to: destination,
    body,
    status: text(result.status, 40),
    dryRun: false,
    purpose,
    shoutoutId,
    shiftId,
    providerSid: text(result.sid, 80),
    error: text(result.error, 500)
  });
  return {
    ok: !!result.ok,
    dryRun: false,
    status: result.status,
    sid: result.sid,
    error: result.error,
    logId: result.logId
  };
}

async function deliverToClubTargets(clubLocationId, settings, body, meta = {}) {
  const targets = selectOutboundTargets(settings || {});
  if (!targets.length) return {delivered: 0, results: [], skipped: "no-targets"};
  const results = [];
  for (const target of targets) {
    results.push(await sendTwilioMessage({
      channel: target.channel,
      to: target.to,
      body,
      clubLocationId,
      shoutoutId: meta.shoutoutId || "",
      purpose: meta.purpose || "alert"
    }));
  }
  return {delivered: results.filter(row => row.ok).length, results};
}

async function resolveClubAdminUids(clubLocationId, club = {}, actorUid = "") {
  const uids = new Set([
    ...(Array.isArray(club.adminUids) ? club.adminUids : []),
    ...(Array.isArray(club.masterAdminUids) ? club.masterAdminUids : [])
  ].map(value => text(value, 160)).filter(Boolean));
  if (actorUid) uids.add(text(actorUid, 160));
  try {
    const snap = await db.collection("clubEmployeeDesignations").where("clubLocationId", "==", clubLocationId).limit(80).get();
    snap.forEach(doc => {
      const row = doc.data() || {};
      if (text(row.status, 40).toLowerCase() === "rejected") return;
      const roles = `${row.roleElectionType || ""} ${(row.workerRoles || []).join(" ")}`;
      if (/club\s*admin/i.test(roles) && row.workerUid) uids.add(text(row.workerUid, 160));
    });
  } catch (_error) {
    /* designation query optional */
  }
  return [...uids].filter(Boolean);
}

async function resolveClubAdminEmails(club = {}, actorEmail = "") {
  const emails = new Set((club.adminEmails || [])
    .concat(club.email || club.contactEmail || "")
    .map(value => text(value, 200).toLowerCase())
    .filter(value => value.includes("@")));
  if (actorEmail && actorEmail.includes("@")) emails.add(text(actorEmail, 200).toLowerCase());
  return [...emails];
}

async function sendClubAlertEmail({to, subject, body}) {
  const key = secretValue(SENDGRID_API_KEY, "SENDGRID_API_KEY");
  if (!key) return {ok: false, channel: "email", status: "missing-sendgrid"};
  try {
    const result = await sendSystemMail({
      apiKey: key,
      kind: "club-ops-alert",
      source: "sendClubAlertEmail",
      trigger: "function",
      to,
      fromName: "FLOQR Club Ops",
      subject,
      textBody: body
    });
    return {ok: true, channel: "email", status: result.status, recipients: to.length, mailLogId: result.mailLogId};
  } catch (error) {
    return {ok: false, channel: "email", error: text(error?.message || error, 200), mailLogId: error?.mailLogId || ""};
  }
}

async function writeClubInboxAlerts({uids, body, clubLocationId, clubName, purpose, shoutoutId, actorUid}) {
  const recipients = [...new Set((uids || []).filter(Boolean))];
  if (!recipients.length) return {ok: false, channel: "inapp", error: "no-admin-recipients"};
  const note = {
    type: purpose === "test" ? "clubTestAlert" : "pendingShoutout",
    title: purpose === "test" ? "FloqR test alert" : "Pending ShoutOut",
    body,
    clubLocationId,
    locationName: clubName,
    shoutoutId: shoutoutId || "",
    senderUid: "system",
    senderName: "System Message",
    messageCategory: "system",
    read: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    link: `./admin.html?location=${encodeURIComponent(clubLocationId)}&tab=notifications`
  };
  await Promise.all(recipients.map(uid => db.collection("inboxNotifications").add({
    ...note,
    recipientUid: uid
  })));
  return {ok: true, channel: "inapp", status: "inbox", recipients: recipients.length, actorIncluded: recipients.includes(actorUid)};
}

function previewUrlForShoutout(shoutout = {}, clubLocationId = "") {
  const location = text(shoutout.clubLocationId || clubLocationId, 160);
  const ref = text(shoutout.referenceNumber || shoutout.id, 120);
  const url = new URL(`${DEFAULT_ORIGIN.replace(/\/$/, "")}/display.html`);
  if (location) url.searchParams.set("location", location);
  if (ref) url.searchParams.set("ref", ref);
  return url.toString();
}

function parseFormBody(raw = "") {
  const params = new URLSearchParams(String(raw || ""));
  const out = {};
  for (const [key, value] of params.entries()) out[key] = value;
  return out;
}

async function findClubByAlertPhone(phone) {
  const e164 = normalizeE164(phone);
  if (!e164) return null;
  const snap = await db.collection("clubNotificationSettings").limit(400).get();
  for (const doc of snap.docs) {
    const data = doc.data() || {};
    const candidate = normalizeE164(data.alertPhone || data.smsPhone || data.phone || "");
    if (candidate && candidate === e164) return {id: doc.id, settings: data};
  }
  return null;
}

/** Which phone sent the decision. The number is what the message service reported, with the club's code of the day. */
function recordTextDecision(doc, item, action, sender) {
  return require("./shoutout-evidence-functions").tryRecord({
    eventKey: `text|${doc.id}|${action}|${sender.messageSid || Date.now()}`,
    shoutoutId: doc.id,
    kind: "text",
    action,
    statusTo: action,
    referenceNumber: item.referenceNumber,
    clubLocationId: item.clubLocationId,
    ownerUid: item.submittedByUid,
    content: item,
    messageId: sender.messageSid,
    actor: {type: "phone", phone: sender.from, confirmed: false, authType: "club-code", signInMethod: "code of the day"}
  });
}

async function applyInboundDecision(clubLocationId, action, shoutoutHint = "", sender = {}) {
  const snap = await db.collection("shoutouts").where("clubLocationId", "==", clubLocationId).where("status", "==", "pending").limit(20).get();
  if (snap.empty) return {ok: false, reason: "no-pending"};
  let doc = snap.docs[0];
  const hint = text(shoutoutHint, 120).toUpperCase();
  if (hint) {
    const matched = snap.docs.find(row => {
      const data = row.data() || {};
      return text(data.referenceNumber, 120).toUpperCase() === hint || row.id.toUpperCase() === hint;
    });
    if (matched) doc = matched;
  } else {
    doc = snap.docs.slice().sort((a, b) => {
      const am = a.data()?.submittedAt?.toMillis?.() || 0;
      const bm = b.data()?.submittedAt?.toMillis?.() || 0;
      return bm - am;
    })[0];
  }
  const item = doc.data() || {};
  if (action === "reject") {
    await doc.ref.set({
      status: "rejected",
      rejectedVia: "messaging",
      rejectedAt: admin.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    await db.collection("shoutoutAudit").add({
      shoutoutId: doc.id,
      action: "rejected",
      clubLocationId,
      referenceNumber: text(item.referenceNumber, 120),
      actorUid: "messaging-inbound",
      actorEmail: "sms-whatsapp",
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    await recordTextDecision(doc, item, "rejected", sender);
    return {ok: true, action: "reject", shoutoutId: doc.id};
  }

  // Full replace so prior board copy (e.g. classic Halloween) cannot linger on the next ShoutOut.
  await db.collection("liveContent").doc(clubLocationId).set({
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
    source: "messagingApproval",
    displayDurationSeconds: 600,
    // World-readable record: who sent and approved it stays on the private shoutouts record.
    referenceNumber: item.referenceNumber || "",
    shoutoutId: doc.id,
    approvedAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge: false});
  // Keep shoutout for patron Completed history (do not delete).
  await doc.ref.set({
    status: "approved",
    approvedAt: admin.firestore.FieldValue.serverTimestamp(),
    approvedBy: "messaging-inbound",
    liveContentLocationId: clubLocationId,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, {merge: true});
  await db.collection("shoutoutAudit").add({
    shoutoutId: doc.id,
    action: "approved",
    clubLocationId,
    referenceNumber: text(item.referenceNumber, 120),
    actorUid: "messaging-inbound",
    actorEmail: "sms-whatsapp",
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });
  await recordTextDecision(doc, item, "approved", sender);
  return {ok: true, action: "approve", shoutoutId: doc.id};
}

exports.getClubDailyAuthCode = onCall({
  region: "us-central1",
  secrets: [CLUB_AUTH_CODE_PEPPER],
  timeoutSeconds: 30,
  memory: "256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const clubLocationId = text(request.data?.clubLocationId || request.data?.locationId, 160);
  if (!clubLocationId) throw new HttpsError("invalid-argument", "clubLocationId is required.");
  if (!await canManageClubMessaging(clubLocationId, request.auth)) {
    throw new HttpsError("permission-denied", "Club Admin access is required to view today's code.");
  }
  const result = await ensureDailyAuthCode(clubLocationId);
  return {
    clubLocationId,
    dayKey: result.dayKey,
    code: result.code,
    created: result.created
  };
});

exports.sendClubTestMessage = onCall({
  region: "us-central1",
  secrets: [...MESSAGING_SECRETS, SENDGRID_API_KEY],
  timeoutSeconds: 30,
  memory: "256MiB"
}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const clubLocationId = text(request.data?.clubLocationId || request.data?.locationId, 160);
  if (!clubLocationId) throw new HttpsError("invalid-argument", "clubLocationId is required.");
  if (!await canManageClubMessaging(clubLocationId, request.auth)) {
    throw new HttpsError("permission-denied", "Club Admin access is required to send a test alert.");
  }
  const settingsSnap = await db.collection("clubNotificationSettings").doc(clubLocationId).get();
  const settings = settingsSnap.exists ? settingsSnap.data() || {} : {};
  const overlay = request.data?.channels && typeof request.data.channels === "object" ? request.data.channels : null;
  const wanted = selectedClubAlertChannels(settings, overlay);
  if (!wanted.inApp && !wanted.push && !wanted.email && !wanted.sms && !wanted.whatsapp) {
    throw new HttpsError("failed-precondition", "Check at least one notification option (In-app, Email, SMS, or WhatsApp), then send the test.");
  }
  const auth = await ensureDailyAuthCode(clubLocationId);
  const clubSnap = await db.collection("clubLocations").doc(clubLocationId).get();
  const club = clubSnap.exists ? clubSnap.data() || {} : {};
  const clubName = text(club.locationName || club.brandName || clubLocationId, 80);
  const body = `FloqR test alert for ${clubName}. Today's club code is ${auth.code}. Reply APPROVE {code} or REJECT {code} on real pending ShoutOuts.`;
  const actorUid = text(request.auth.uid, 160);
  const actorEmail = text(request.auth.token?.email, 200).toLowerCase();
  const results = [];

  if (wanted.inApp || wanted.push) {
    const uids = await resolveClubAdminUids(clubLocationId, club, actorUid);
    const inbox = await writeClubInboxAlerts({
      uids,
      body,
      clubLocationId,
      clubName,
      purpose: "test",
      actorUid
    });
    results.push(inbox);
    if (wanted.push) {
      results.push({
        ok: inbox.ok,
        channel: "push",
        status: wanted.inApp ? "inbox" : "inbox-fallback",
        recipients: inbox.recipients || 0
      });
    }
  }

  if (wanted.email) {
    const emails = await resolveClubAdminEmails(club, actorEmail);
    if (!emails.length) {
      results.push({ok: false, channel: "email", error: "no-admin-email"});
    } else {
      results.push(await sendClubAlertEmail({
        to: emails,
        subject: `FloqR test alert — ${clubName}`,
        body
      }));
    }
  }

  if (wanted.sms || wanted.whatsapp) {
    const phone = normalizeE164(settings.alertPhone || settings.smsPhone || settings.phone || "");
    if (!phone) {
      if (wanted.sms) results.push({ok: false, channel: "sms", error: "missing-phone"});
      if (wanted.whatsapp) results.push({ok: false, channel: "whatsapp", error: "missing-phone"});
    } else {
      if (wanted.sms && !channelAlertOn(settings, "sms")) {
        results.push({ok: false, channel: "sms", error: "SMS is not subscribed (paid)."});
      } else if (wanted.sms) {
        results.push(await sendTwilioMessage({
          channel: "sms",
          to: phone,
          body,
          clubLocationId,
          purpose: "test"
        }));
      }
      if (wanted.whatsapp && !channelAlertOn(settings, "whatsapp")) {
        results.push({ok: false, channel: "whatsapp", error: "WhatsApp is not subscribed (paid)."});
      } else if (wanted.whatsapp) {
        results.push(await sendTwilioMessage({
          channel: "whatsapp",
          to: phone,
          body,
          clubLocationId,
          purpose: "test"
        }));
      }
    }
  }

  const attempted = results.length;
  const delivered = results.filter(row => row.ok).length;
  if (!attempted || !delivered) {
    const firstError = results.map(row => row.error || row.status).filter(Boolean)[0] || "";
    const message = firstError === "missing-phone"
      ? "Save an alert phone (E.164) before sending SMS or WhatsApp, or check In-app / Email."
      : firstError === "no-admin-recipients"
        ? "In-app test needs a Club Admin recipient. Sign in as Club Admin and try again."
        : firstError
          ? String(firstError)
          : "Check at least one notification option that can deliver (In-app → FloqR Inbox, Email, or paid SMS/WhatsApp).";
    throw new HttpsError("failed-precondition", message);
  }
  const errors = results
    .filter(row => !row.ok)
    .map(row => text(row.error || row.status, 280))
    .filter(Boolean);
  return {
    clubLocationId,
    dayKey: auth.dayKey,
    delivered,
    attempted,
    skipped: "",
    dryRun: results.some(row => row.dryRun),
    errors,
    results,
    twilio: twilioCredentialHealth(twilioCredentials())
  };
});

exports.onShoutoutCreatedNotifyClub = onDocumentCreated({
  document: "shoutouts/{shoutoutId}",
  region: "us-central1",
  secrets: MESSAGING_SECRETS,
  timeoutSeconds: 60,
  memory: "256MiB"
}, async event => {
  const snap = event.data;
  if (!snap) return;
  const shoutout = snap.data() || {};
  const status = text(shoutout.status, 40).toLowerCase();
  if (status && status !== "pending") return;
  const clubLocationId = text(shoutout.clubLocationId || shoutout.locationId, 160);
  if (!clubLocationId) return;
  const settingsSnap = await db.collection("clubNotificationSettings").doc(clubLocationId).get();
  if (!settingsSnap.exists) return;
  const settings = settingsSnap.data() || {};
  if (!selectOutboundTargets(settings).length) return;
  await ensureDailyAuthCode(clubLocationId);
  const clubSnap = await db.collection("clubLocations").doc(clubLocationId).get();
  const clubName = text(shoutout.locationName || clubSnap.data()?.locationName || clubSnap.data()?.brandName || clubLocationId, 80);
  const body = buildPendingShoutoutMessage({
    clubName,
    mainText: shoutout.mainText || "",
    referenceNumber: shoutout.referenceNumber || "",
    shoutoutId: snap.id,
    previewUrl: previewUrlForShoutout({...shoutout, id: snap.id}, clubLocationId)
  });
  await deliverToClubTargets(clubLocationId, settings, body, {purpose: "pending-shoutout", shoutoutId: snap.id});
});

/** Drain Staff Scheduling notify queue → worker SMS/WhatsApp/email (Inbox already written at create). */
exports.onScheduleNotifyQueued = onDocumentCreated({
  document: "scheduleNotifyQueue/{id}",
  region: "us-central1",
  secrets: SCHEDULE_NOTIFY_SECRETS,
  timeoutSeconds: 30,
  memory: "256MiB"
}, async event => {
  const snap = event.data;
  if (!snap) return;
  const row = snap.data() || {};
  if (text(row.status, 40) !== "queued") return;
  const body = text(row.body, 900);
  const clubLocationId = text(row.clubLocationId, 160);
  const requested = Array.isArray(row.channels) && row.channels.length
    ? row.channels.map(value => text(value, 20).toLowerCase())
    : ["sms", "whatsapp", "email"];
  const results = [];
  const assigneePhone = normalizeE164(row.assigneePhone || "");
  const assigneeEmail = text(row.assigneeEmail, 200).toLowerCase();
  const settingsSnap = clubLocationId ? await db.collection("clubNotificationSettings").doc(clubLocationId).get() : null;
  const settings = settingsSnap?.exists ? settingsSnap.data() || {} : {};

  if (assigneePhone && requested.includes("sms") && (settings.smsEnabled !== false)) {
    results.push(await sendTwilioMessage({
      channel: "sms",
      to: assigneePhone,
      body,
      clubLocationId,
      shiftId: text(row.shiftId, 120),
      purpose: text(row.purpose, 80) || "schedule-invite"
    }));
  }
  if (assigneePhone && requested.includes("whatsapp")) {
    results.push(await sendTwilioMessage({
      channel: "whatsapp",
      to: assigneePhone,
      body,
      clubLocationId,
      shiftId: text(row.shiftId, 120),
      purpose: text(row.purpose, 80) || "schedule-invite"
    }));
  }
  if (assigneeEmail && requested.includes("email")) {
    const key = secretValue(SENDGRID_API_KEY, "SENDGRID_API_KEY");
    if (key) {
      try {
        const result = await sendSystemMail({
          apiKey: key,
          kind: "schedule-invite",
          source: "onScheduleNotifyQueued",
          trigger: "firestore",
          to: assigneeEmail,
          fromName: "FLOQR Scheduling",
          subject: "Confirm your FLOQR shift",
          textBody: body
        });
        results.push({ok: true, channel: "email", status: result.status, mailLogId: result.mailLogId});
      } catch (error) {
        results.push({ok: false, channel: "email", error: text(error?.message || error, 200), mailLogId: error?.mailLogId || ""});
      }
    } else {
      results.push({ok: false, channel: "email", status: "missing-sendgrid"});
    }
  }
  await snap.ref.set({
    status: "processed",
    processedAt: admin.firestore.FieldValue.serverTimestamp(),
    deliveryResults: results
  }, {merge: true});
});

exports.rotateClubDailyAuthCodes = onSchedule({
  region: "us-central1",
  schedule: "5 0 * * *",
  timeZone: "America/New_York",
  secrets: [CLUB_AUTH_CODE_PEPPER],
  timeoutSeconds: 120,
  memory: "256MiB"
}, async () => {
  const snap = await db.collection("clubNotificationSettings").limit(500).get();
  let rotated = 0;
  for (const doc of snap.docs) {
    const settings = doc.data() || {};
    if (!selectOutboundTargets(settings).length) continue;
    await ensureDailyAuthCode(doc.id, {forceNew: true});
    rotated += 1;
  }
  console.info("rotateClubDailyAuthCodes complete", {rotated, dayKey: clubDayKey()});
});

exports.messagingInboundWebhook = onRequest({
  region: "us-central1",
  secrets: MESSAGING_SECRETS,
  timeoutSeconds: 120,
  memory: "1GiB"
}, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).send("Method Not Allowed");
    return;
  }
  const raw = typeof req.rawBody === "string"
    ? req.rawBody
    : Buffer.isBuffer(req.rawBody)
      ? req.rawBody.toString("utf8")
      : (typeof req.body === "string" ? req.body : new URLSearchParams(req.body || {}).toString());
  const form = Object.keys(req.body || {}).length && typeof req.body === "object" && !Buffer.isBuffer(req.body)
    ? req.body
    : parseFormBody(raw);
  const from = normalizeE164(String(form.From || "").replace(/^whatsapp:/i, ""));
  const body = String(form.Body || "");
  const parsed = parseOpsReply(body);

  if (!(parsed.action && parsed.code)) {
    try {
      const handled = await require("./ad-functions").__adHelpers.handleAdIntakeMessage(req, form, {
        functionName: "messagingInboundWebhook",
        creds: twilioCredentials()
      });
      if (handled) {
        res.status(200).type("text/xml").send("<Response></Response>");
        return;
      }
    } catch (error) {
      console.error("ad intake routing failed", error?.message || error);
    }
  }

  await db.collection("clubMessageInbound").add({
    from,
    body: text(redactSecrets(body), 1600),
    action: parsed.action || "",
    codeProvided: !!parsed.code,
    provider: "twilio",
    messageSid: text(form.MessageSid || form.SmsSid, 80),
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  }).catch(error => console.error("clubMessageInbound write failed", error?.message || error));

  if (!from) {
    res.status(200).type("text/xml").send("<Response></Response>");
    return;
  }
  const club = await findClubByAlertPhone(from);
  if (!club) {
    res.status(200).type("text/xml").send("<Response></Response>");
    return;
  }
  if (!parsed.action || !parsed.code) {
    res.status(200).type("text/xml").send("<Response></Response>");
    return;
  }
  const valid = await verifyDailyAuthCode(club.id, parsed.code);
  if (!valid) {
    await deliverToClubTargets(club.id, club.settings, "FloqR: club code incorrect or expired. Check today's code in Club Admin REP.", {purpose: "inbound-invalid-code"});
    res.status(200).type("text/xml").send("<Response></Response>");
    return;
  }
  const result = await applyInboundDecision(club.id, parsed.action, "", {from, messageSid: text(form.MessageSid || form.SmsSid, 80)});
  if (result.ok) {
    await deliverToClubTargets(
      club.id,
      club.settings,
      `FloqR: ShoutOut ${result.action === "approve" ? "approved" : "rejected"} (${result.shoutoutId}).`,
      {purpose: "inbound-ack", shoutoutId: result.shoutoutId}
    );
  }
  res.status(200).type("text/xml").send("<Response></Response>");
});