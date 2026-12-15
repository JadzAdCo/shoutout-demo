/* Demo delivery redirect — temp_*@floqr-demo.com → bans.don@gmail.com; SMS → +12027330274 */
"use strict";

const crypto = require("crypto");

const DEMO_EMAIL_SINK = "bans.don@gmail.com";
const DEMO_SMS_SINK = "+12027330274";

function text(value = "", max = 500) {
  return String(value || "").trim().slice(0, max);
}

function isFloqrDemoEmail(email = "") {
  const e = text(email, 200).toLowerCase();
  return e.endsWith("@floqr-demo.com") && e.startsWith("temp_");
}

function isFloqrDemoPhone(phone = "") {
  const digits = String(phone || "").replace(/\D/g, "");
  // Fictitious public numbers used on demo profiles still route to the sink.
  return digits.endsWith("7330274") || /^1202555\d{4}$/.test(digits) || /^447700900\d{3}$/.test(digits);
}

/* Each temp_* demo account gets its own made-up US number (202-555-01xx, the range reserved for fiction) so the
   "Patron accounts (same mobile)" lookup stops matching them all. The number looks random but is fixed per account:
   a seeded shuffle of the 100 slots, indexed by role and number, so re-seeding never changes it and no two collide.
   SMS to any of them still goes to DEMO_SMS_SINK (isFloqrDemoPhone). */
const DEMO_PHONE_ROLES = ["dj", "waitress", "bottlegirl", "busboy", "security", "host", "barman", "clubadmin", "promoter", "democlub", "promogroup"];
const DEMO_PHONE_SLOTS = Array.from({length: 100}, (_, i) => i)
  .sort((a, b) => {
    const ha = crypto.createHash("sha256").update(`floqr-demo-phone:${a}`).digest("hex");
    const hb = crypto.createHash("sha256").update(`floqr-demo-phone:${b}`).digest("hex");
    return ha < hb ? -1 : 1;
  });

function demoPhoneForEmail(email = "") {
  const m = /^temp_([a-z]+)_(\d{1,2})@/i.exec(text(email, 200));
  const role = m ? DEMO_PHONE_ROLES.indexOf(m[1].toLowerCase()) : -1;
  const n = m ? Number(m[2]) : 0;
  const ordinal = role >= 0 && n >= 1 && n <= 9 ? role * 9 + (n - 1) : -1;
  if (ordinal < 0 || ordinal >= 100) return "";
  return `+1202555${String(100 + DEMO_PHONE_SLOTS[ordinal]).padStart(4, "0")}`;
}

function redirectDemoEmail(toEmail = "", subject = "") {
  const intended = text(toEmail, 200);
  if (!isFloqrDemoEmail(intended)) {
    return {to: intended, subject: text(subject, 400), redirected: false, intended: ""};
  }
  const subj = text(subject, 350);
  return {
    to: DEMO_EMAIL_SINK,
    subject: `[FLOQR demo → ${intended}] ${subj}`.slice(0, 400),
    redirected: true,
    intended
  };
}

function redirectDemoSms(toPhone = "") {
  const intended = text(toPhone, 40);
  if (!intended) return {to: "", redirected: false, intended: ""};
  if (isFloqrDemoPhone(intended) || isFloqrDemoEmail(intended)) {
    return {to: DEMO_SMS_SINK, redirected: true, intended};
  }
  // Any E.164 attached to a temp_* user profile should already be the sink; keep explicit.
  return {to: intended, redirected: false, intended: ""};
}

module.exports = {
  DEMO_EMAIL_SINK,
  DEMO_SMS_SINK,
  isFloqrDemoEmail,
  isFloqrDemoPhone,
  demoPhoneForEmail,
  redirectDemoEmail,
  redirectDemoSms
};
