/* Verified contact (s3.5.091; ADR docs/adr/0036-verified-contact.md). A patron must keep a verified email and a verified
 * mobile. Verified = Firebase Auth holds it as a confirmed sign-in method (the emailed link, or the texted code). An email or
 * mobile only typed into My Profile is "not verified": FLOQR does not use it. Pure logic; the callables are in
 * ./contact-verify-functions.js. */
"use strict";

const crypto = require("crypto");

const REMIND_EVERY_MS = 24 * 60 * 60 * 1000; // one reminder a day at most, per kind
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const E164 = /^\+[1-9]\d{7,14}$/;

const text = (v, max = 254) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const normalizeEmail = v => { const e = text(v).toLowerCase(); return EMAIL_RE.test(e) ? e : ""; };
const normalizePhone = v => { const p = text(v, 20).replace(/[\s().-]/g, ""); return E164.test(p) ? p : ""; };
/** Doc id of emailIndex: a SHA-256 of the normalized email, so the index never holds the address itself. */
const emailIndexId = email => { const e = normalizeEmail(email); return e ? `e${crypto.createHash("sha256").update(e).digest("hex")}` : ""; };

/**
 * What FLOQR knows about a patron's two contacts. `row` is users/{uid}; `record` is the Firebase Auth record
 * ({email, emailVerified, phoneNumber}). Verified comes only from Auth, never from what the patron typed.
 */
function contactState(row = {}, record = {}) {
  const typedEmail = normalizeEmail(row.email);
  const authEmail = record.emailVerified === true ? normalizeEmail(record.email) : "";
  const typedPhone = normalizePhone(row.phoneE164 || row.phone);
  const authPhone = normalizePhone(record.phoneNumber);
  const email = authEmail || typedEmail;
  const phone = authPhone || typedPhone;
  return {
    email, emailVerified: !!authEmail, emailPending: !authEmail && !!typedEmail,
    phone, phoneVerified: !!authPhone, phonePending: !authPhone && !!typedPhone,
    needs: [...(authEmail ? [] : ["email"]), ...(authPhone ? [] : ["phone"])]
  };
}

/** Which reminders to write now: only kinds that are still needed and were not sent in the last day. */
function remindersDue(state, last = {}, nowMs) {
  return state.needs.filter(kind => nowMs - Number(last?.[kind] || 0) >= REMIND_EVERY_MS);
}

/** The system SMARTnotification written to the patron's inbox. The id is fixed so a reminder never piles up. */
function reminderNote(uid, kind, nowMs) {
  const email = kind === "email";
  const title = email ? "Verify your email" : "Verify your mobile number";
  const body = email
    ? "Open My Profile and tap Send verification link. Then click the link in the email we send you. Until then FLOQR cannot use this email."
    : "Open My Profile and tap Send code. Enter the code we send by SMS or WhatsApp. Until then FLOQR cannot use this number.";
  return {
    id: `contactVerify_${uid}_${kind}`,
    note: {
      type: "contactVerify", kind, messageCategory: "system", senderUid: "system", senderName: "System Message",
      critical: true, title, subject: title, body, read: false, recipientUid: uid,
      link: "./?profileRequired=verify#profile", createdAtMs: nowMs
    }
  };
}

module.exports = {REMIND_EVERY_MS, text, normalizeEmail, normalizePhone, emailIndexId, contactState, remindersDue, reminderNote};
