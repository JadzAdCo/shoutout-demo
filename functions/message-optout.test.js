"use strict";
// s3.6.038 (ADR 0048): a stop on any channel is kept and respected, and marketing needs a yes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const stores = {};
let serial = 0;
/** Just enough Firestore for these modules. */
const db = {collection: name => {
  const rows = stores[name] = stores[name] || new Map();
  const snap = id => ({id, exists: rows.has(id), data: () => rows.get(id), ref: ref(id)});
  const ref = id => ({
    get: async () => snap(id), delete: async () => { rows.delete(id); },
    set: async (data, options) => { rows.set(id, {...(options?.merge ? rows.get(id) : {}), ...data}); },
    update: async data => { rows.set(id, {...rows.get(id), ...data}); }
  });
  return {
    doc: ref, add: async data => { rows.set(`r${serial += 1}`, data); },
    where: (field, op, value) => ({limit: () => ({get: async () => ({docs: [...rows.keys()].filter(id => rows.get(id)[field] === value).map(snap)})})})
  };
}};
const admin = require("firebase-admin");
Object.defineProperty(admin, "firestore", {value: Object.assign(() => db, {FieldValue: {serverTimestamp: () => "now"}}), configurable: true});
Object.defineProperty(admin, "apps", {value: [{}], configurable: true});

const https = require("node:https");
const optOut = require("./message-optout");
const {sendMarketingEmail, sendMarketingInbox} = require("./marketing-messages");
const {sendTwilioMessagesApi} = require("./twilio-log");
const {applyMailEvents} = require("./mail-log");
const {parseIntakeCommand} = require("./ad-core");

const SECRET = "test-pepper";
const PHONE = "+12025550123";
const EMAIL = "ana@example.com";
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const rows = name => [...(stores[name] || new Map()).values()];
const user = () => stores.users.get("ana");
test.beforeEach(() => {
  Object.keys(stores).forEach(name => stores[name].clear());
  db.collection("users");
  stores.users.set("ana", {email: EMAIL, emailVerified: true, phoneNumber: PHONE, marketingConsent: true, marketingEmail: true, marketingSmsConsent: true, marketingWhatsApp: true, marketingInbox: true, smsNotificationConsent: true});
});
const may = async (channel, extra = {}) => (await optOut.mayMarket(db, {channel, phone: PHONE, email: EMAIL, uid: "ana", ...extra}));

test("marketing needs Marketing consent and the tick for that channel; no answer means no", async () => {
  for (const channel of optOut.CHANNELS) assert.equal((await may(channel)).ok, true, channel);
  delete user().marketingWhatsApp;
  assert.equal((await may("whatsapp")).reason, "not-agreed");
  user().marketingConsent = undefined;
  for (const channel of optOut.CHANNELS) assert.equal((await may(channel)).ok, false, channel);
  assert.equal((await optOut.mayMarket(db, {channel: "sms", phone: "+12025550199"})).ok, false, "a number without an account");
  user().marketingConsent = true;
  user().doNotSellOrShare = true;
  assert.equal((await may("email")).ok, false, "Do Not Sell still blocks campaigns, as before");
  user().doNotSellOrShare = false;
  assert.equal((await may("email", {email: "other@example.com"})).ok, false, "another person's address");
});

test("STOP covers texts and WhatsApp, unticks My Privacy, and START alone is not a new yes", async () => {
  await optOut.recordStop(db, {phone: PHONE, channels: ["sms", "whatsapp"], source: "reply-whatsapp"});
  assert.equal(await optOut.isStopped(db, {phone: `whatsapp:${PHONE}`}, "whatsapp"), true);
  assert.equal(await optOut.isStopped(db, {phone: PHONE}, "sms"), true);
  assert.equal(user().marketingSmsConsent, false);
  assert.equal(user().smsNotificationConsent, false);
  assert.equal(user().marketingEmail, true, "email was not stopped");
  user().marketingSmsConsent = true;
  assert.equal((await may("sms")).reason, "stopped", "a tick does not undo a STOP from the phone");
  assert.doesNotMatch(JSON.stringify([...stores.messageOptOuts]), /2025550123/);
  await optOut.clearStop(db, PHONE);
  assert.equal(await optOut.isStopped(db, {phone: PHONE}, "sms"), false);
  assert.equal((await may("whatsapp")).reason, "not-agreed");
});

test("STOP replies saved before this version still count, and START removes them", async () => {
  await db.collection("adIntakeOptOuts").doc(optOut.contactId({phone: PHONE})).set({createdAtMs: 5});
  assert.equal(await optOut.isStopped(db, {phone: PHONE}, "whatsapp"), true);
  await optOut.clearStop(db, PHONE);
  assert.equal(await optOut.isStopped(db, {phone: PHONE}, "whatsapp"), false);
});

test("the function that sends every text and WhatsApp holds back after STOP, except sign-in codes", async t => {
  let calls = 0;
  t.mock.method(https, "request", () => { calls += 1; throw new Error("network reached"); });
  const send = purpose => sendTwilioMessagesApi({accountSid: `AC${"0".repeat(32)}`, authToken: "t", to: `whatsapp:${PHONE}`, from: "whatsapp:+12025550100", body: "x", channel: "whatsapp", purpose});
  await send("schedule-invite");
  assert.equal(calls, 1);
  await optOut.recordStop(db, {phone: PHONE, channels: ["sms", "whatsapp"], source: "reply"});
  for (const purpose of ["schedule-invite", "marketing-broadcast", "door-pass", "receipt"]) assert.equal((await send(purpose)).status, "unsubscribed", purpose);
  assert.equal(calls, 1);
  await send("auth-otp");
  await send("opt-out-confirm");
  assert.equal(calls, 3);
});

test("stop words: a sentence that starts with Cancel is not an opt-out", () => {
  ["STOP", "stop.", "Stop texting me", "unsubscribe", "Opt out", "opt-out", "REVOKE", "cancel", "QUIT", "end"].forEach(body => assert.equal(parseIntakeCommand(body), "stop", body));
  ["Cancel my shift", "End of night report", "nonstop", "hello"].forEach(body => assert.equal(parseIntakeCommand(body), "", body));
  assert.equal(parseIntakeCommand("Start"), "start");
});

test("the STOP line is always there and never cut off", () => {
  assert.equal(optOut.withStopLine("Nonstop party tonight", 480), "Nonstop party tonight Reply STOP to opt out.");
  assert.equal(optOut.withStopLine("Tonight. Reply STOP to opt out.", 480), "Tonight. Reply STOP to opt out.");
  for (const body of ["x".repeat(480), `${"x".repeat(478)} Reply STOP to opt out.`]) {
    const out = optOut.withStopLine(body, 480);
    assert.ok(out.length <= 480 && out.endsWith("Reply STOP to opt out."));
  }
});

test("a marketing email carries the link, one-click headers, privacy link and postal address; the link stops it", async () => {
  const sent = [];
  const go = () => sendMarketingEmail(db, {apiKey: "k", secret: SECRET, email: EMAIL, subject: "Friday", text: "DJ night"}, async mail => { sent.push(mail); });
  await db.collection("outreachSettings").doc("default").set({postalAddress: "1 Test St"});
  assert.equal((await go()).sent, true);
  const [mail] = sent;
  assert.match(mail.textBody, /Unsubscribe: https:\/\/\S+\/stop-messages\.html#t=/);
  assert.match(mail.textBody, /privacy\.html\n1 Test St$/);
  assert.equal(mail.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.equal(mail.redactBody, true);
  const token = /\?t=([^>]+)>/.exec(mail.headers["List-Unsubscribe"])[1];
  assert.doesNotMatch(Buffer.from(token.split(".")[0], "base64url").toString(), /@/);

  const answer = async req => {
    const out = {};
    const res = {status: code => { out.code = code; return res; }, json: body => { out.body = body; return res; }, redirect: (code, url) => { out.code = code; out.url = url; }};
    await optOut.handleStop({query: {t: token}, ...req}, res, {db, secret: SECRET});
    return out;
  };
  assert.equal((await answer({method: "GET"})).code, 302);
  assert.equal((await go()).sent, true, "opening the link stops nothing");
  assert.equal((await answer({method: "POST", query: {t: `${token}x`}})).code, 404);
  assert.deepEqual((await answer({method: "POST", body: {"List-Unsubscribe": "One-Click"}})).body, {stopped: true, all: false});
  assert.equal(user().marketingEmail, false);
  assert.equal(user().marketingSmsConsent, true);
  assert.equal((await go()).sent, false);
  user().marketingEmail = true;
  assert.equal((await go()).reason, "stopped", "an old open tab saving the page does not undo it");
  user().marketingEmailAt = new Date(Date.now() + 1000);
  assert.equal((await go()).sent, true, "ticking it again later is a new yes");
  await answer({method: "POST", body: {all: true}});
  for (const channel of optOut.CHANNELS) assert.equal((await may(channel)).ok, false, channel);
});

test("no stop link without a key, and a link signed with another key is refused", () => {
  assert.throws(() => optOut.stopToken({channel: "email", id: "x"}, ""));
  assert.equal(optOut.readStopToken(optOut.stopToken({channel: "email", id: "x"}, "another-key"), SECRET), null);
  ["", "a", "a.b", "a.b.c"].forEach(token => assert.equal(optOut.readStopToken(token, SECRET), null));
});

test("SendGrid unsubscribe and spam reports stop marketing email, only for an address that got the email", async () => {
  await db.collection("systemMailLogs").doc("m1").set({to: [EMAIL], status: "accepted"});
  await applyMailEvents([{event: "spamreport", email: "victim@example.com", floqrMailLogId: "m1"}, {event: "unsubscribe", email: EMAIL, floqrMailLogId: "unknown"}]);
  assert.equal(rows("messageOptOuts").length, 0);
  await applyMailEvents([{event: "spamreport", email: EMAIL, floqrMailLogId: "m1"}]);
  assert.equal(await optOut.isStopped(db, {email: EMAIL}, "email"), true);
  assert.equal((await may("email")).ok, false);
});

test("a marketing Inbox message needs the Inbox tick and is marked so the Inbox shows the stop button", async () => {
  assert.equal((await sendMarketingInbox(db, {uid: "ana", title: "DJ night", body: "Friday"})).sent, true);
  assert.equal(rows("inboxNotifications")[0].messageCategory, "marketing");
  user().marketingInbox = false;
  assert.equal((await sendMarketingInbox(db, {uid: "ana", title: "x", body: "y"})).sent, false);
  assert.match(read("patron-portal-app.js"), /x\.messageCategory === "marketing" \? [^\n]+stop-marketing-inbox-btn/);
});

test("the My Privacy export shows a stop without the number", async () => {
  await optOut.recordStop(db, {phone: PHONE, channels: ["sms", "whatsapp"], source: "reply-sms"}, 7);
  assert.deepEqual(await optOut.exportStops(db, {email: EMAIL, phone: PHONE}), {phone: {channels: ["sms", "whatsapp"], source: "reply-sms", stoppedAtMs: 7}});
});

test("wiring: campaigns, inbound STOP, provider emails, page, rules, deploy list", () => {
  const campaign = read("functions/marketing-campaign-functions.js");
  assert.match(campaign, /optOut\.mayMarket\(db, \{channel: sendOn, phone\}\)/);
  assert.equal(campaign.match(/optOut\.withStopLine\(/g).length, 2);
  assert.match(read("functions/ad-functions.js"), /optOut\.recordStop\(db, \{phone: from, channels: \["sms", "whatsapp"\]/);
  assert.match(read("functions/page-update-service.js"), /isStopped\(db, \{email: row\.email\}, "email"\)/);
  assert.match(read("firestore.rules"), /match \/messageOptOuts\/\{id\} \{\s+allow read, write: if false;/);
  assert.match(read(".github/workflows/functions-ci.yml"), /messageStop \\/);
  assert.match(read("functions/index.js"), /require\("\.\/message-optout-functions"\)/);
  const portal = read("patron-portal-app.js");
  Object.values(optOut.CHOICE).forEach(field => assert.ok(portal.includes(`"${field}"`), field));
  for (const file of fs.readdirSync(__dirname).filter(name => name.endsWith(".js") && !/\.test/.test(name) && name !== "marketing-messages.js")) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, file), "utf8"), /messageCategory: "marketing"/, file);
  }
});
