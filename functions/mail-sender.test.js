"use strict";
/* One sender for every FLOQR email (ADR 0044): the setting, the check with SendGrid, and the fallback, with a fake SendGrid. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {EventEmitter} = require("node:events");
const https = require("node:https");
const Module = require("node:module");

const docs = new Map();
const ref = id => ({get: async () => ({exists: docs.has(id), data: () => docs.get(id)}), set: async (row, o) => { docs.set(id, {...(o?.merge ? docs.get(id) : {}), ...row}); }});
const db = {collection: name => ({doc: id => ref(`${name}/${id}`), add: async row => { docs.set(`${name}/${docs.size}`, row); }})};
const fakes = {
  "firebase-admin": {apps: [1], firestore: Object.assign(() => db, {FieldValue: {serverTimestamp: () => "now"}})},
  "./sos2fa-functions": {
    assertSos2faSession: async r => { if (!r.data?.sos2faSessionId) throw new Error("locked"); return {email: "boss@example.com", sessionId: "s"}; },
    writeEntityManagementAudit: async row => { docs.set(`audit/${docs.size}`, row); }
  }
};
let answer = () => ({status: 200, body: "{}"});
const sent = [];
https.request = (options, done) => {
  const req = new EventEmitter();
  let body = "";
  req.write = chunk => { body += chunk; };
  req.end = () => {
    const payload = body ? JSON.parse(body) : null;
    if (options.path === "/v3/mail/send") sent.push(payload);
    const out = answer(options.path, payload);
    const res = new EventEmitter();
    Object.assign(res, {statusCode: out.status, headers: {}, socket: {}});
    done(res);
    res.emit("data", Buffer.from(out.body || ""));
    res.emit("end");
  };
  return req;
};
const load = Module._load;
Module._load = function (name, ...rest) { return fakes[name] || load.call(this, name, ...rest); };
process.env.SENDGRID_API_KEY = "fake";
const sender = require("./mail-sender");
const {sendSystemMail} = require("./mail-log");
const {mailSender} = require("./mail-sender-functions");
Module._load = load;

const verified = p => (p.startsWith("/v3/whitelabel") ? {status: 200, body: JSON.stringify([{domain: "floqr.app", valid: true}, {domain: "old.example", valid: false}])}
  : p.startsWith("/v3/verified_senders") ? {status: 200, body: '{"results":[]}'} : {status: 202, body: ""});
const call = data => mailSender.run({auth: {uid: "m", token: {}}, data: {sos2faSessionId: "s", ...data}});
const mail = extra => sendSystemMail({apiKey: "k", to: "a@example.com", subject: "Code", textBody: "x", ...extra});
const reset = () => { docs.clear(); sent.length = 0; sender.forget(); answer = verified; };

test("every email uses the default until Master Admin sets an address; a from in the call is ignored", async () => {
  reset();
  await mail({from: "someone@else.example"});
  assert.equal(sent[0].from.email, sender.DEFAULT_FROM);
  assert.equal(sent[0].reply_to.email, sender.DEFAULT_FROM);
  await call({action: "save", fromEmail: " Hello@FLOQR.app ", reason: "New brand address"});
  await mail({replyTo: "team@floqr.app"});
  assert.deepEqual([sent[1].from.email, sent[1].reply_to.email], ["hello@floqr.app", "team@floqr.app"]);
  assert.ok([...docs.values()].some(row => row.action === "mail_sender_changed" && row.detail.after === "hello@floqr.app"));
});

test("an address SendGrid has not verified is refused; without an answer from SendGrid it is saved and marked unknown", async () => {
  reset();
  for (const fromEmail of ["x@other.example", "x@old.example"]) await assert.rejects(call({action: "save", fromEmail, reason: "Trying this one"}), /has not verified/);
  await assert.rejects(call({action: "save", fromEmail: "a@b.example, c@d.example", reason: "Trying this one"}), /one email address/);
  await assert.rejects(call({action: "save", fromEmail: "x@floqr.app", reason: "no"}), /reason/);
  await assert.rejects(call({action: "get", sos2faSessionId: ""}), /locked/);
  assert.equal(docs.has("mailSettings/sender"), false);
  answer = () => ({status: 401, body: '{"errors":[]}'});
  assert.equal((await call({action: "save", fromEmail: "x@floqr.app", reason: "Account in review"})).sendgrid.state, "unknown");
});

test("if SendGrid refuses the saved address, the email still goes out from the default; other refusals are not repeated", async () => {
  reset();
  docs.set("mailSettings/sender", {fromEmail: "gone@floq.media"});
  answer = (p, payload) => (p === "/v3/mail/send" && payload.from.email !== sender.DEFAULT_FROM
    ? {status: 403, body: "The from address does not match a verified Sender Identity"} : verified(p));
  const result = await mail();
  assert.deepEqual([sent.map(row => row.from.email), result.from], [["gone@floq.media", sender.DEFAULT_FROM], sender.DEFAULT_FROM]);
  sent.length = 0;
  answer = p => (p === "/v3/mail/send" ? {status: 401, body: "Maximum credits exceeded"} : verified(p));
  await assert.rejects(mail(), /credits/);
  assert.equal(sent.length, 1);
  const tried = await call({action: "test"});
  assert.deepEqual([tried.ok, tried.to], [false, "boss@example.com"]);
  assert.match(tried.error, /credits/);
});

test("no function names its own sender, and the page is wired", () => {
  const root = path.join(__dirname, "..");
  for (const name of fs.readdirSync(__dirname).filter(n => n.endsWith(".js") && !n.endsWith(".test.js") && n !== "mail-sender.js")) {
    assert.doesNotMatch(fs.readFileSync(path.join(__dirname, name), "utf8"), /login@floqr/, name);
  }
  const html = fs.readFileSync(path.join(root, "master-admin.html"), "utf8");
  for (const part of ['data-panel="mailSenderPanel"', 'id="mailSenderPanel"', "master-mail-sender.js"]) assert.ok(html.includes(part), part);
  assert.match(fs.readFileSync(path.join(root, "sos2fa.js"), "utf8"), /"mailSenderPanel"/);
});
