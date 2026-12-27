/* Master Admin → Features → Twilio / SendGrid → Email Sender (ADR 0044): read, save and test the sender address. */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const sender = require("./mail-sender");
const {sendSystemMail, httpsJson} = require("./mail-log");
const {assertSos2faSession, writeEntityManagementAudit} = require("./sos2fa-functions");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");

function apiKey() {
  try { return String(SENDGRID_API_KEY.value() || ""); } catch (_) { return String(process.env.SENDGRID_API_KEY || ""); }
}

const check = address => sender.verify(address, path => httpsJson({path, apiKey: apiKey()}));

async function state() {
  const snap = await db.collection(sender.COLLECTION).doc(sender.DOC).get();
  const row = snap.exists ? snap.data() || {} : {};
  const fromEmail = sender.isAddress(row.fromEmail) ? sender.clean(row.fromEmail) : sender.DEFAULT_FROM;
  return {fromEmail, defaultFrom: sender.DEFAULT_FROM, updatedAtMs: Number(row.updatedAtMs) || 0, updatedByEmail: row.updatedByEmail || "", sendgrid: await check(fromEmail)};
}

/** action: get | save {fromEmail, reason} | test (to the signed-in Master Admin). */
exports.mailSender = onCall({region: "us-central1", secrets: [SENDGRID_API_KEY], timeoutSeconds: 60, memory: "256MiB"}, async request => {
  const {email, sessionId} = await assertSos2faSession(request);
  const action = String(request.data?.action || "get");
  if (action === "get") return state();
  const audit = (name, detail) => writeEntityManagementAudit({uid: request.auth.uid, email, action: name, detail, sessionId});

  if (action === "save") {
    const fromEmail = sender.clean(request.data?.fromEmail);
    const reason = String(request.data?.reason || "").trim().slice(0, 500);
    if (!sender.isAddress(fromEmail)) throw new HttpsError("invalid-argument", "Enter one email address, for example hello@floqr.app.");
    if (reason.length < 8) throw new HttpsError("invalid-argument", "Give a reason (at least 8 characters).");
    const sendgrid = await check(fromEmail);
    if (sendgrid.state === "not-verified") {
      throw new HttpsError("failed-precondition", `SendGrid has not verified ${fromEmail.split("@")[1]}, so it would refuse every email. Verify it in SendGrid first.${sendgrid.domains.length ? ` Verified now: ${sendgrid.domains.join(", ")}.` : ""}`);
    }
    const before = (await db.collection(sender.COLLECTION).doc(sender.DOC).get()).data()?.fromEmail || sender.DEFAULT_FROM;
    await db.collection(sender.COLLECTION).doc(sender.DOC).set({fromEmail, updatedAtMs: Date.now(), updatedByEmail: email}, {merge: true});
    sender.forget();
    await audit("mail_sender_changed", {before, after: fromEmail, sendgrid: sendgrid.state, reason});
    return state();
  }

  if (action === "test") {
    sender.forget();
    try {
      const result = await sendSystemMail({
        apiKey: apiKey(), kind: "sender-test", source: "mailSender", trigger: "callable", to: email,
        subject: "FLOQR test email", textBody: "This is a test from Master Admin, Email Sender. If you can read it, FLOQR can send email."
      });
      await audit("mail_sender_tested", {from: result.from, ok: true});
      return {ok: true, from: result.from, to: email};
    } catch (error) {
      const reason = String(error?.message || error).slice(0, 300);
      await audit("mail_sender_tested", {ok: false, error: reason});
      return {ok: false, to: email, error: reason, status: Number(error?.status) || 0};
    }
  }
  throw new HttpsError("invalid-argument", "Unknown action.");
});
