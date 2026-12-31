/* Sends a short notice by email or text through a sender that is chosen here, so the workflow behind it doesn't change (ADR 0069).
 * Owner, Dec 31 2026: "Place email integration just before go-live ... build the system as if it will use twilio to send out email
 * or Microsoft 0365 relay". Until then both are "stand-in": nothing leaves FLOQR, and the result says so.
 *   email: stand-in | twilio (Twilio SendGrid) | microsoft365 (Microsoft Graph)      sms: stand-in | twilio
 * Connecting one: change CHOSEN, or set the two variables below, in the same release as the credentials. */
"use strict";

const {defineSecret} = require("firebase-functions/params");

const CHOSEN = Object.freeze({email: "stand-in", sms: "stand-in"});
const SENDERS = Object.freeze({email: ["stand-in", "twilio", "microsoft365"], sms: ["stand-in", "twilio"]});
const SECRETS = Object.freeze({
  "email:twilio": ["SENDGRID_API_KEY"],
  "email:microsoft365": ["M365_TENANT_ID", "M365_CLIENT_ID", "M365_CLIENT_SECRET", "M365_SENDER"],
  "sms:twilio": ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"]
});

function chosen(channel, env = process.env) {
  const name = env[channel === "email" ? "FLOQR_NOTICE_EMAIL" : "FLOQR_NOTICE_SMS"] || CHOSEN[channel];
  if (!SENDERS[channel]?.includes(name)) throw new Error(`Unknown ${channel} sender`);
  return name;
}

/** Secrets the chosen senders need. A deploy fails on a secret that doesn't exist, so only the chosen ones are listed. */
function secretNames(env = process.env) {
  return ["email", "sms"].flatMap(channel => SECRETS[`${channel}:${chosen(channel, env)}`] || []);
}
const params = Object.fromEntries(secretNames().map(name => [name, defineSecret(name)]));

async function viaMicrosoft365({to, subject, body, secret, fetchFn}) {
  const signIn = await fetchFn(`https://login.microsoftonline.com/${encodeURIComponent(secret("M365_TENANT_ID"))}/oauth2/v2.0/token`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: new URLSearchParams({
      grant_type: "client_credentials", scope: "https://graph.microsoft.com/.default", client_id: secret("M365_CLIENT_ID"), client_secret: secret("M365_CLIENT_SECRET")
    }).toString()
  });
  if (!signIn.ok) throw new Error(`Microsoft 365 sign-in ${signIn.status}`);
  const {access_token: token} = await signIn.json();
  const sent = await fetchFn(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(secret("M365_SENDER"))}/sendMail`, {
    method: "POST", signal: AbortSignal.timeout(15000),
    headers: {Authorization: `Bearer ${token}`, "Content-Type": "application/json"},
    body: JSON.stringify({message: {subject, body: {contentType: "Text", content: body}, toRecipients: [{emailAddress: {address: to}}]}, saveToSentItems: false})
  });
  if (!sent.ok) throw new Error(`Microsoft 365 send ${sent.status}`);
}

/** {channel, sender, sent}. Never throws, and never returns or logs the address or number. */
async function sendNotice({channel, to, subject, body, kind}, {env = process.env, secret = name => params[name].value(), fetchFn = fetch} = {}) {
  const sender = chosen(channel, env);
  const result = {channel, sender, sent: false};
  if (sender === "stand-in") return result;
  try {
    if (sender === "microsoft365") {
      await viaMicrosoft365({to, subject, body, secret, fetchFn});
      return {...result, sent: true};
    }
    if (channel === "email") {
      const reply = await require("./mail-log").sendSystemMail({
        apiKey: secret("SENDGRID_API_KEY"), kind, source: "notice-sender", trigger: "callable", to, subject, textBody: body,
        htmlBody: `<p>${body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`
      });
      return {...result, sent: reply?.ok !== false};
    }
    const reply = await require("./twilio-log").sendTwilioMessagesApi({
      accountSid: secret("TWILIO_ACCOUNT_SID"), authToken: secret("TWILIO_AUTH_TOKEN"), from: secret("TWILIO_FROM_NUMBER"), to, body,
      channel: "sms", purpose: kind, source: "notice-sender"
    });
    return {...result, sent: !!reply?.ok && !reply?.dryRun};
  } catch (error) {
    console.warn("notice-sender", channel, sender, String(error?.message || "failed").replace(/\S+@\S+|\+?\d{7,}/g, "[contact]").slice(0, 160));
    return result;
  }
}

module.exports = {SENDERS, chosen, secretNames, sendNotice, secrets: Object.values(params)};
