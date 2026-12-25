/* Email sign-in redirects to mobile sign-in (s3.5.092). ADR docs/adr/0037-email-to-sms-redirect.md */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const core = require("./sms-redirect-core");
const contact = require("./contact-verify-core");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("only the last two digits are shown", () => {
  assert.equal(core.maskPhone("+15551234567"), "••• ••• ••67");
  assert.equal(core.maskPhone("+15551234567").includes("5551"), false);
  assert.equal(core.maskPhone(""), "");
});

test("an account signs in by mobile only when the mobile is its only method", () => {
  assert.equal(core.signsInByMobile({phoneNumber: "+15551234567", providerData: [{providerId: "phone"}]}), true);
  assert.equal(core.signsInByMobile({phoneNumber: "+15551234567", providerData: [{providerId: "phone"}, {providerId: "google.com"}]}), false);
  assert.equal(core.signsInByMobile({providerData: [{providerId: "google.com"}]}), false);
});

test("three wrong numbers lock the email for 24 hours, and a match resets the count", () => {
  const now = 1000;
  let rec = {};
  for (const left of [2, 1]) {
    const r = core.tryNumber(rec, "+15550000000", "+15551234567", now);
    assert.deepEqual([r.ok, r.code, r.attemptsLeft], [false, "mismatch", left]);
    rec = {...rec, ...r.patch};
  }
  const third = core.tryNumber(rec, "+15550000000", "+15551234567", now);
  assert.deepEqual([third.ok, third.code], [false, "locked"]);
  rec = {...rec, ...third.patch};
  assert.equal(rec.lockedUntilMs, now + core.LOCK_MS);
  assert.equal(core.tryNumber(rec, "+15551234567", "+15551234567", now + 1).code, "locked"); // even the right number
  assert.equal(core.tryNumber(rec, "+15551234567", "+15551234567", now + core.LOCK_MS + 1).ok, true);
  assert.deepEqual(core.tryNumber({fails: 2}, "+15551234567", "+15551234567", now).patch, {fails: 0, lockedUntilMs: 0});
});

test("the device throttle allows a limited number of asks an hour", () => {
  let rec;
  for (let i = 1; i <= core.DEVICE_MAX; i++) { const r = core.deviceCount(rec, 5); assert.equal(r.allowed, true); rec = r.patch; }
  assert.equal(core.deviceCount(rec, 6).allowed, false);
  assert.equal(core.deviceCount(rec, 5 + core.DEVICE_WINDOW_MS).allowed, true);
});

const GONE = {};
function load({users, auth, emailIndex}) {
  class HttpsError extends Error { constructor(c, m, d) { super(m); this.code = c; this.details = d; } }
  const store = {users, emailIndex, smsRedirectAttempts: {}, smsRedirectThrottle: {}};
  const doc = (c, id) => ({
    get: async () => ({exists: id in store[c], data: () => store[c][id]}),
    set: async (v, o) => { store[c][id] = o?.merge ? {...(store[c][id] || {}), ...v} : v; }
  });
  const firestore = () => ({collection: c => ({doc: id => doc(c, id)})});
  const stubs = {
    "firebase-admin": {apps: [1], firestore, initializeApp() {}, auth: () => ({getUser: async uid => { if (!auth[uid]) throw new Error("none"); return auth[uid]; }})},
    "firebase-functions/v2/https": {onCall: (_o, h) => h, HttpsError}
  };
  const real = Module._load;
  Module._load = function (r, ...rest) { return stubs[r] || real.call(this, r, ...rest); };
  delete require.cache[require.resolve("./sms-redirect-functions")];
  try { return {fns: require("./sms-redirect-functions"), store}; } finally { Module._load = real; }
}
const req = data => ({data, rawRequest: {headers: {"x-forwarded-for": "203.0.113.9"}}});
const idx = contact.emailIndexId("yves@hotmail.com");
const world = () => load({
  users: {u1: {}},
  auth: {u1: {phoneNumber: "+15551234567", providerData: [{providerId: "phone"}]}},
  emailIndex: {[idx]: {uid: "u1"}}
});

test("a verified email of a mobile account redirects, showing two digits; any other email does not", async () => {
  const {fns} = world();
  const out = await fns.emailSignInRoute(req({email: "Yves@Hotmail.com"}));
  assert.deepEqual([out.route, out.hint, out.locked], ["sms", "••• ••• ••67", false]);
  assert.equal(JSON.stringify(out).includes("5551234"), false);
  assert.equal((await fns.emailSignInRoute(req({email: "typed-only@x.com"}))).route, "email");
});

test("a merged account does not redirect, and neither does an account that also has Google", async () => {
  const merged = load({users: {u1: {mergedInto: "u2"}}, auth: {u1: {phoneNumber: "+15551234567", providerData: [{providerId: "phone"}]}}, emailIndex: {[idx]: {uid: "u1"}}});
  assert.equal((await merged.fns.emailSignInRoute(req({email: "yves@hotmail.com"}))).route, "email");
  const both = load({users: {u1: {}}, auth: {u1: {phoneNumber: "+15551234567", providerData: [{providerId: "phone"}, {providerId: "google.com"}]}}, emailIndex: {[idx]: {uid: "u1"}}});
  assert.equal((await both.fns.emailSignInRoute(req({email: "yves@hotmail.com"}))).route, "email");
});

test("the full number is checked on the server; three wrong tries lock it; nothing stores the number", async () => {
  const {fns, store} = world();
  assert.deepEqual(await fns.checkSmsRedirectNumber(req({email: "yves@hotmail.com", phone: "+1 (555) 123-4567"})), {ok: true});
  for (const left of [2, 1, 0]) {
    await assert.rejects(fns.checkSmsRedirectNumber(req({email: "yves@hotmail.com", phone: "+15550000000"})), e => e.details.attemptsLeft === left);
  }
  assert.ok(store.smsRedirectAttempts[idx].lockedUntilMs > Date.now());
  await assert.rejects(fns.checkSmsRedirectNumber(req({email: "yves@hotmail.com", phone: "+15551234567"})), e => e.details.code === "locked");
  assert.equal((await fns.emailSignInRoute(req({email: "yves@hotmail.com"}))).locked, true);
  const stored = JSON.stringify(store.smsRedirectAttempts) + JSON.stringify(store.smsRedirectThrottle);
  assert.equal(stored.includes("5551234567"), false);
  assert.equal(stored.includes("203.0.113.9"), false);
});

test("wiring: client, rules, classification, TTL, erase, lists, privacy, ADR, ROP", () => {
  assert.equal(read("floqr-data-classification.js"), read("functions/data-classification-core.js"));
  assert.match(read("floqr-sms-redirect.js"), /emailSignInRoute[\s\S]*checkSmsRedirectNumber[\s\S]*signInWithPhoneNumber/);
  assert.match(read("patron-app.js"), /FLOQRSmsRedirect\?\.intercept/);
  assert.match(read("index.html"), /floqr-sms-redirect\.js/);
  for (const c of ["smsRedirectAttempts", "smsRedirectThrottle"]) {
    assert.match(read("firestore.rules"), new RegExp(`match /${c}/\\{\\w+\\}\\s*\\{\\s*allow read, write: if false`));
    assert.match(read("functions/retention-settings-core.js"), new RegExp(`group: "${c}"`));
  }
  assert.match(read("functions/privacy-dsar-functions.js"), /smsRedirectAttempts/);
  assert.match(read(".github/workflows/functions-ci.yml"), /syncVerifiedContact emailSignInRoute checkSmsRedirectNumber/);
  assert.match(read("functions/index.js"), /sms-redirect-functions/);
  assert.match(read("privacy.html"), /pg\.privacy\.smsRedirect/);
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /### A24\./);
  assert.ok(fs.existsSync(path.join(__dirname, "..", "docs/adr/0037-email-to-sms-redirect.md")));
});

test("WhatsApp is the code channel outside +1: both clients branch on it, and the contact callable guards the number", () => {
  for (const f of ["floqr-sms-redirect.js", "floqr-contact-verify.js"]) {
    assert.match(read(f), /startsWith\("\+1"\)[\s\S]*requestWhatsAppOtp/, f);
  }
  assert.match(read("floqr-sms-redirect.js"), /verifyWhatsAppOtp[\s\S]*signInWithCustomToken/);
  const src = read("functions/whatsapp-otp-functions.js");
  assert.match(src, /exports\.verifyContactPhoneWhatsApp[\s\S]*unauthenticated[\s\S]*consumeChallenge[\s\S]*already-exists[\s\S]*updateUser/);
  assert.match(src, /exports\.verifyWhatsAppOtp[\s\S]{0,200}consumeChallenge/);
  assert.match(read(".github/workflows/functions-ci.yml"), /checkSmsRedirectNumber verifyContactPhoneWhatsApp/);
});

test("the workflow keeps valid YAML: no function-list line is indented less than its neighbours (a broken file runs no jobs)", () => {
  const lines = read(".github/workflows/functions-ci.yml").split("\n");
  const bad = lines.filter(l => /^ {1,11}\w+ \\$/.test(l));
  assert.deepEqual(bad, []);
});

