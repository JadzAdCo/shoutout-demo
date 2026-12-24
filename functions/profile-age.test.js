/* My Profile · Your age (s3.5.078): wiring to the age check, display rules. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

function loadModule() {
  const win = {firebase: {auth: () => ({onAuthStateChanged() {}})}};
  const doc = {readyState: "complete", getElementById: () => null, addEventListener() {}};
  new Function("window", "document", read("floqr-profile-age.js"))(win, doc);
  return win.FLOQRProfileAge;
}

test("getAgeBand answers the patron's own age and correction deadline", () => {
  const src = read("functions/age-gate-functions.js");
  assert.match(src, /ageYears: Number\.isFinite\(low\) \? Math\.min\(Math\.floor\(low\), age\.AGE_CAP\) : null/);
  assert.match(src, /changeUntilMs: status\.profile\.ageBand && setAt \? setAt \+ age\.CHANGE_WINDOW_MS : 0/);
});

test("the profile block uses the same callables as the gate and never sends anything else", () => {
  const js = read("floqr-profile-age.js");
  assert.match(js, /fn\("getAgeBand"\)/);
  assert.match(js, /fn\("setAgeBand"\)\(\{birthDate: value\}\)/);
  assert.doesNotMatch(js, /localStorage|ageYears:/);
});

test("display plan: enter, correct within the window, locked after", () => {
  const {plan} = loadModule();
  const now = 1_000_000;
  assert.deepEqual(plan({ageBand: ""}, now), {mode: "enter"});
  assert.equal(plan({ageBand: "21+", ageYears: 30, changeUntilMs: now + 5000, allowed: true}, now).mode, "recorded-editable");
  const locked = plan({ageBand: "under18", ageYears: 16, changeUntilMs: now - 1, allowed: false, minAge: 18}, now);
  assert.equal(locked.mode, "recorded-locked");
  assert.equal(locked.allowed, false);
  assert.equal(locked.years, 16);
});

test("index.html loads the block once and relabels the ad age range", () => {
  const html = read("index.html");
  assert.equal((html.match(/id="profileAgeBox"/g) || []).length, 1);
  assert.match(html, /floqr-profile-age\.js\?v=/);
  assert.ok(html.indexOf('id="profileAgeBox"') < html.indexOf('id="profileAgeRange"'));
  assert.match(read("floqr-i18n.js"), /"pg\.index\.ageRange": "Age range for ads \(optional\)"/);
});
