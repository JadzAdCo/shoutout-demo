/* Verified contact (s3.5.091). ADR docs/adr/0036-verified-contact.md */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const core = require("./contact-verify-core");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("verified comes only from Firebase Auth, never from what was typed", () => {
  const typedOnly = core.contactState({email: "Yves@Hotmail.com", phoneE164: "+15551234567"}, {});
  assert.deepEqual([typedOnly.emailVerified, typedOnly.phoneVerified, typedOnly.needs], [false, false, ["email", "phone"]]);
  assert.equal(typedOnly.emailPending, true);
  const phoneOnly = core.contactState({email: "y@x.com"}, {phoneNumber: "+15551234567"});
  assert.deepEqual([phoneOnly.emailVerified, phoneOnly.phoneVerified, phoneOnly.needs], [false, true, ["email"]]);
  const google = core.contactState({}, {email: "A@B.com", emailVerified: true, phoneNumber: "+15551234567"});
  assert.deepEqual([google.email, google.needs], ["a@b.com", []]);
  const unconfirmedAuth = core.contactState({}, {email: "a@b.com", emailVerified: false});
  assert.equal(unconfirmedAuth.emailVerified, false);
});

test("the email index id is a hash, never the address, and ignores case", () => {
  const a = core.emailIndexId("Yves@Hotmail.com");
  assert.equal(a, core.emailIndexId("yves@hotmail.com"));
  assert.match(a, /^e[0-9a-f]{64}$/);
  assert.equal(a.includes("yves"), false);
  assert.equal(core.emailIndexId("not an email"), "");
});

test("a reminder is due at most once a day per kind and only while still needed", () => {
  const now = 10 * core.REMIND_EVERY_MS;
  assert.deepEqual(core.remindersDue({needs: ["email", "phone"]}, {}, now), ["email", "phone"]);
  assert.deepEqual(core.remindersDue({needs: ["email", "phone"]}, {email: now - 1000}, now), ["phone"]);
  assert.deepEqual(core.remindersDue({needs: []}, {}, now), []);
  const {id, note} = core.reminderNote("u1", "email", now);
  assert.equal(id, "contactVerify_u1_email");
  assert.equal(note.messageCategory, "system");
  assert.match(note.body, /link/i);
  assert.match(core.reminderNote("u1", "phone", now).note.body, /SMS or WhatsApp/);
});

const DELETE = {__d: 1};
function load(users, auth, indexes = {}, inbox = {}) {
  class HttpsError extends Error { constructor(c, m) { super(m); this.code = c; } }
  const store = {users, emailIndex: indexes.email || {}, phoneIndex: indexes.phone || {}, inboxNotifications: inbox};
  const doc = (c, id) => ({
    get: async () => ({exists: id in store[c], data: () => store[c][id]}),
    set: async v => { store[c][id] = {...(store[c][id] || {}), ...v}; },
    delete: async () => { delete store[c][id]; }
  });
  const firestore = () => ({collection: c => ({doc: id => doc(c, id)})});
  firestore.FieldValue = {delete: () => DELETE, serverTimestamp: () => 1};
  const stubs = {
    "firebase-admin": {apps: [1], firestore, initializeApp() {}, auth: () => ({getUser: async uid => auth[uid]})},
    "firebase-functions/v2/https": {onCall: (_o, h) => h, HttpsError}
  };
  const real = Module._load;
  Module._load = function (r, ...rest) { return stubs[r] || real.call(this, r, ...rest); };
  delete require.cache[require.resolve("./contact-verify-functions")];
  try { return {fns: require("./contact-verify-functions"), store}; } finally { Module._load = real; }
}

test("a patron who confirmed email and mobile is marked verified, indexed by hash, and reminders are cleared", async () => {
  const users = {u1: {email: "y@x.com", contactRemindedAtMs: {email: 1}}};
  const {fns, store} = load(users, {u1: {email: "y@x.com", emailVerified: true, phoneNumber: "+15551234567"}}, {}, {contactVerify_u1_email: {}});
  const out = await fns.syncVerifiedContact({auth: {uid: "u1"}, data: {}});
  assert.deepEqual([out.emailVerified, out.phoneVerified, out.needs], [true, true, []]);
  assert.equal(store.users.u1.emailVerified, true);
  assert.equal(store.users.u1.phoneVerified, true);
  assert.equal(Object.keys(store.emailIndex).length, 1);
  assert.equal("contactVerify_u1_email" in store.inboxNotifications, false);
});

test("a patron with only a typed email gets one reminder, and a second sync the same day adds none", async () => {
  const users = {u2: {email: "typed@x.com", phoneE164: "+15550000000"}};
  const {fns, store} = load(users, {u2: {phoneNumber: "+15550000000"}});
  const first = await fns.syncVerifiedContact({auth: {uid: "u2"}, data: {}});
  assert.deepEqual([first.emailVerified, first.phoneVerified, first.needs], [false, true, ["email"]]);
  assert.ok(store.inboxNotifications.contactVerify_u2_email);
  const stamp = store.users.u2.contactRemindedAtMs.email;
  await fns.syncVerifiedContact({auth: {uid: "u2"}, data: {}});
  assert.equal(store.users.u2.contactRemindedAtMs.email, stamp);
  assert.equal(Object.keys(store.emailIndex).length, 0); // a typed email is never indexed
});

test("a second account cannot verify an email another live account already holds", async () => {
  const idx = core.emailIndexId("dup@x.com");
  const {fns, store} = load({u3: {email: "dup@x.com"}, owner1: {email: "dup@x.com"}}, {u3: {email: "dup@x.com", emailVerified: true}}, {email: {[idx]: {uid: "owner1"}}});
  const out = await fns.syncVerifiedContact({auth: {uid: "u3"}, data: {}});
  assert.equal(out.emailVerified, false);
  assert.equal(out.conflict, "email_in_use");
  assert.equal(store.emailIndex[idx].uid, "owner1");
});

test("wiring: client module, rules, classification, erase, lists, privacy, ADR, ROP", () => {
  assert.equal(read("floqr-data-classification.js"), read("functions/data-classification-core.js"));
  assert.match(read("floqr-contact-verify.js"), /verifyBeforeUpdateEmail[\s\S]*linkWithPhoneNumber/);
  assert.match(read("floqr-contact-verify.js"), /data-contact-missing/);
  assert.doesNotMatch(read("floqr-contact-verify.js"), /banner/i);
  assert.equal((read("firestore.rules").match(/"emailVerified"/g) || []).length, 2);
  assert.match(read("firestore.rules"), /match \/emailIndex\/\{emailId\}[\s\S]{0,60}allow read, write: if false/);
  assert.match(read("functions/privacy-dsar-functions.js"), /eraseContactVerify[\s\S]*emailIndex/);
  assert.equal((read("functions/privacy-dsar-functions.js").match(/ageReview: admin\.firestore\.FieldValue\.delete\(\)/g) || []).length, 2);
  assert.match(read(".github/workflows/functions-ci.yml"), /declineAgeReview syncVerifiedContact/);
  assert.match(read("privacy.html"), /pg\.privacy\.contactVerify/);
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /### A23\. Verified email and mobile/);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "docs/adr/0036-verified-contact.md")));
  for (const page of fs.readdirSync(path.join(__dirname, "..")).filter(f => f.endsWith(".html"))) {
    const html = read(page);
    if (html.includes("global-profile-status.js")) assert.match(html, /floqr-contact-verify\.js/, page);
  }
});
