/* Age check confirmation + My Profile · Your age (s3.5.078): wiring, decisions, display rules. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const age = require("./age-gate-core");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

function loadProfileModule() {
  const win = {firebase: {auth: () => ({onAuthStateChanged() {}})}};
  const doc = {readyState: "complete", getElementById: () => null, addEventListener() {}};
  new Function("window", "document", read("floqr-profile-age.js"))(win, doc);
  return win.FLOQRProfileAge;
}

/** age-gate-functions.js with Firestore and the Functions SDK stubbed, so the callables' decisions can be run. */
function loadCallables(users) {
  class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
  const docRef = uid => ({uid});
  const dbObj = {
    collection: name => ({doc: id => ({...docRef(id), name, get: async () => ({exists: !!users[id], data: () => users[id]})})}),
    runTransaction: async fnTx => fnTx({
      get: async ref => ({exists: !!users[ref.uid], data: () => users[ref.uid]}),
      set: (ref, v) => { users[ref.uid] = {...(users[ref.uid] || {}), ...v}; }
    })
  };
  const stubs = {
    "firebase-admin": {apps: [1], firestore: () => dbObj, initializeApp() {}},
    "firebase-functions/v2/https": {onCall: (_o, h) => h, HttpsError}
  };
  const real = Module._load;
  Module._load = function (request, ...rest) { return stubs[request] || real.call(this, request, ...rest); };
  const file = require.resolve("./age-gate-functions");
  delete require.cache[file];
  try { return require("./age-gate-functions"); } finally { Module._load = real; }
}
const call = (fnc, uid, data) => fnc({auth: {uid}, data});

test("the confirmation is stored once as an '18+' key on the patron's record and never asked again", async () => {
  const users = {u1: {countryCode: "US"}};
  const {setAgeBand, getAgeBand} = loadCallables(users);
  const out = await call(setAgeBand, "u1", {certify: true});
  assert.equal(out.allowed, true);
  assert.equal(users.u1.ageBand, "18+");
  assert.ok(users.u1.ageBandSetAtMs > 0);
  assert.equal("ageYears" in users.u1, false); // no birth date, no birth year, no invented age
  const again = await call(getAgeBand, "u1", {});
  assert.equal(again.allowed, true);
  const stamp = users.u1.ageBandSetAtMs;
  await call(setAgeBand, "u1", {certify: true}); // confirming again changes nothing
  assert.equal(users.u1.ageBandSetAtMs, stamp);
});

test("saying under age blocks, and cannot be undone by confirming afterwards", async () => {
  const users = {u2: {countryCode: "US"}};
  const {setAgeBand} = loadCallables(users);
  const no = await call(setAgeBand, "u2", {certify: false});
  assert.equal(no.allowed, false);
  assert.equal(users.u2.ageBand, "under18");
  await assert.rejects(call(setAgeBand, "u2", {certify: true}), /age_locked/);
  assert.equal(users.u2.ageBand, "under18");
});

test("a country minimum above 18 is what the person confirms", async () => {
  const users = {u3: {countryCode: "TH"}, u4: {countryCode: "US"}};
  const {setAgeBand} = loadCallables(users);
  // default Thailand app minimum is 18: same as US
  await call(setAgeBand, "u3", {certify: true});
  assert.equal(users.u3.ageBand, "18+");
});

test("a birth year only raises the age on record and never moves an adult down", async () => {
  const nowYear = new Date().getUTCFullYear();
  const users = {u5: {countryCode: "US", ageBand: "18+", ageBandSetAtMs: Date.now()}};
  const {setAgeBand} = loadCallables(users);
  await call(setAgeBand, "u5", {birthYear: nowYear - 40});
  assert.equal(users.u5.ageBand, "21+");
  assert.equal(users.u5.ageYears, 25); // 39 at least, capped at 25
  await call(setAgeBand, "u5", {birthYear: nowYear - 19}); // would lower it: ignored
  assert.equal(users.u5.ageYears, 25);
  await assert.rejects(call(setAgeBand, "u5", {birthYear: nowYear - 5}), /age_locked/);
  assert.equal(users.u5.ageBand, "21+");
});

test("the boundary year is left to the confirmation, and a clearly under-age year blocks", async () => {
  const nowYear = new Date().getUTCFullYear();
  const users = {u6: {countryCode: "US"}, u7: {countryCode: "US"}};
  const {setAgeBand} = loadCallables(users);
  const edge = await call(setAgeBand, "u6", {birthYear: nowYear - 18});
  assert.equal(edge.undecided, true);
  assert.equal(users.u6.ageBand, undefined);
  const young = await call(setAgeBand, "u7", {birthYear: nowYear - 12});
  assert.equal(young.allowed, false);
  assert.equal(users.u7.ageBand, "under18");
  await assert.rejects(call(setAgeBand, "u7", {birthYear: nowYear - 40}), /age_locked/);
});

test("bad years are refused and a full birthDate still works for older pages", async () => {
  const users = {u8: {countryCode: "US"}};
  const {setAgeBand} = loadCallables(users);
  await assert.rejects(call(setAgeBand, "u8", {birthYear: 1850}), /bad_birth_year/);
  await assert.rejects(call(setAgeBand, "u8", {birthYear: "abc"}), /bad_birth_year/);
  const out = await call(setAgeBand, "u8", {birthDate: "1990-01-01"});
  assert.equal(out.allowed, true);
  assert.equal(users.u8.ageBand, "21+");
});

test("yearBounds keeps the low side", () => {
  assert.deepEqual(age.yearBounds(2000, 2026), {atLeast: 25, atMost: 26});
  assert.equal(age.yearBounds(2030, 2026), null);
  assert.ok(age.ADULT_BANDS.includes("18+") && age.BANDS.includes("18+"));
  assert.equal(age.lowerBound({ageBand: "18+", ageBandSetAtMs: Date.now()}), 18);
});

test("the gate page asks for a confirmation, not a date, and My Profile asks for a year only", () => {
  const gate = read("floqr-age-gate.js");
  assert.match(gate, /type="checkbox"/);
  assert.doesNotMatch(gate, /type="date"/);
  assert.match(gate, /fn\("setAgeBand"\)\(\{certify\}\)/);
  const prof = read("floqr-profile-age.js");
  assert.match(prof, /setAgeBand"\)\(\{birthYear: Number\(value\)\}\)/);
  assert.doesNotMatch(prof, /type="date"|birthDate/);
});

test("display plan for My Profile", () => {
  const {plan} = loadProfileModule();
  assert.deepEqual(plan({ageBand: ""}), {mode: "enter"});
  assert.deepEqual(plan({ageBand: "18+", allowed: true, ageYears: 18}), {mode: "recorded", years: 18});
  assert.equal(plan({ageBand: "under18", allowed: false, minAge: 18}).mode, "blocked");
});

test("index.html loads the block once and relabels the ad age range", () => {
  const html = read("index.html");
  assert.equal((html.match(/id="profileAgeBox"/g) || []).length, 1);
  assert.match(html, /floqr-profile-age\.js\?v=/);
  assert.ok(html.indexOf('id="profileAgeBox"') < html.indexOf('id="profileAgeRange"'));
  assert.match(read("floqr-i18n.js"), /"pg\.index\.ageRange": "Age range for ads \(optional\)"/);
});
