/* The only way to send a marketing email or a marketing Inbox message (ADR docs/adr/0048-message-opt-outs.md).
 * Both check the patron's choice first and carry a way to stop. Marketing texts and WhatsApp go through
 * marketing-campaign-functions.js, which uses the same check. */
"use strict";

const optOut = require("./message-optout");
const {publicOrigin} = require("./public-origin");
const {TRADE_NAME, LEGAL_NAME, ADDRESS} = require("./company-details");

const stopEndpoint = () => `https://us-central1-${process.env.GCLOUD_PROJECT || "shoutoutdemo-5b402"}.cloudfunctions.net/messageStop`;

/** The end of every marketing email, and the headers that give mail apps their own Unsubscribe button (RFC 8058). */
function unsubscribeParts({email, uid = "", secret, postalAddress = ""}) {
  const token = optOut.stopToken({channel: "email", id: optOut.contactId({email}), uid}, secret);
  const link = `${publicOrigin()}/stop-messages.html#t=${token}`;
  return {
    link,
    footer: ["You get this because you agreed to event and offer emails from FloqR.", `Unsubscribe: ${link}`, `Privacy policy: ${publicOrigin()}/privacy.html`,
      postalAddress || `${LEGAL_NAME}, trading as ${TRADE_NAME}, ${ADDRESS}`].join("\n"),
    headers: {"List-Unsubscribe": `<${stopEndpoint()}?t=${token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"}
  };
}

async function sendMarketingEmail(db, {apiKey, secret, email, subject, text, fromName = "FloqR", kind = "marketing"}, send = require("./mail-log").sendSystemMail) {
  const allowed = await optOut.mayMarket(db, {channel: "email", email});
  if (!allowed.ok) return {sent: false, reason: allowed.reason};
  const settings = await db.collection("outreachSettings").doc("default").get();
  const {footer, headers} = unsubscribeParts({email, uid: allowed.uid, secret, postalAddress: settings.exists ? settings.data().postalAddress : ""});
  // The body is not logged: it holds a private stop link.
  await send({apiKey, kind, source: "marketing-messages", to: email, fromName, subject, textBody: `${text}\n\n${footer}`, headers, redactBody: true});
  return {sent: true, reason: ""};
}

/** The Inbox shows "Stop these messages" on every row with messageCategory "marketing". */
async function sendMarketingInbox(db, {uid, title, body, link = ""}, now = new Date()) {
  const allowed = await optOut.mayMarket(db, {channel: "inbox", uid});
  if (!allowed.ok) return {sent: false, reason: allowed.reason};
  await db.collection("inboxNotifications").add({
    recipientUid: uid, senderUid: "system", senderName: "FloqR", type: "marketing", messageCategory: "marketing", title, body, link, read: false, createdAt: now
  });
  return {sent: true, reason: ""};
}

module.exports = {unsubscribeParts, sendMarketingEmail, sendMarketingInbox};
