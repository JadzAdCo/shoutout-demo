/* Age gate (s3.4.026): band math, change window, rules, wiring. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const age = require("./age-gate-core");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");
const NOW = new Date(Date.UTC(2026, 11, 11));

test("age counts whole years and handles birthdays exactly", () => {
  assert.equal(age.ageOn("2008-12-11", NOW), 18);
  assert.equal(age.ageOn("2008-12-12", NOW), 17);
  assert.equal(age.ageOn("2005-12-11", NOW), 21);
  assert.equal(age.ageOn("2005-12-12", NOW), 20);
  assert.ok(Number.isNaN(age.ageOn("2027-01-01", NOW)), "future");
  assert.ok(Number.isNaN(age.ageOn("2001-02-30", NOW)), "impossible date");
  assert.ok(Number.isNaN(age.ageOn("12/11/2001", NOW)), "wrong format");
  assert.ok(Number.isNaN(age.ageOn("1890-01-01", NOW)), "over 120");
});

test("bands: under18, 18-20, 21+", () => {
  assert.equal(age.bandFor(17), "under18");
  assert.equal(age.bandFor(18), "18-20");
  assert.equal(age.bandFor(20), "18-20");
  assert.equal(age.bandFor(21), "21+");
  assert.equal(age.bandFor(NaN), "");
  assert.equal(age.isAdult("18-20"), true);
  assert.equal(age.isAdult("under18"), false);
  assert.equal(age.is21("18-20"), false);
});

test("a band can be corrected for 15 minutes, then it is fixed", () => {
  const t0 = 1_800_000_000_000;
  assert.equal(age.mayChange(null, t0), true);
  assert.equal(age.mayChange({ageBand: "21+", ageBandSetAtMs: t0}, t0 + 60_000), true);
  assert.equal(age.mayChange({ageBand: "21+", ageBandSetAtMs: t0}, t0 + 16 * 60_000), false);
});

test("the birth date is never written; band fields are backend-only in rules", () => {
  const src = read("functions/age-gate-functions.js");
  assert.match(src, /tx\.set\(ref, \{ageBand: band, ageYears, ageBandSetAtMs: nowMs\}, \{merge: true\}\)/);
  assert.doesNotMatch(src, /birthDate:/);
  const rules = read("firestore.rules");
  assert.equal((rules.match(/"ageBand",\n "ageYears",\n "ageBandSetAtMs"/g) || []).length, 2);
});

test("Translate requires an adult band on the server and asks on the page", () => {
  assert.match(read("functions/translate-functions.js"), /assertAdult\(request\.auth\.uid\)/);
  assert.match(read("translate.html"), /floqr-age-gate\.js/);
  assert.match(read("translate-app.js"), /FLOQRAgeGate\.ensureAdult\(\)/);
  const index = read("functions/index.js");
  assert.match(index, /getAgeBand: require\("\.\/age-gate-functions"\)\.getAgeBand/);
  assert.match(index, /setAgeBand: require\("\.\/age-gate-functions"\)\.setAgeBand/);
});

// s3.4.072 (board L5): country age rules are enforced.
const YEAR = 365.25 * 24 * 60 * 60 * 1000;

test("ageYears is capped at 25 and the lower bound only counts up", () => {
  assert.equal(age.cappedYears(19), 19);
  assert.equal(age.cappedYears(40), 25);
  assert.equal(age.cappedYears(NaN), "");
  const t0 = 1_800_000_000_000;
  assert.equal(age.lowerBound({ageYears: 18, ageBandSetAtMs: t0}, t0), 18);
  assert.equal(age.lowerBound({ageYears: 18, ageBandSetAtMs: t0}, t0 + 0.99 * YEAR), 18);
  assert.equal(age.lowerBound({ageYears: 18, ageBandSetAtMs: t0}, t0 + 1.01 * YEAR), 19);
  assert.equal(age.lowerBound({ageYears: 17, ageBandSetAtMs: t0}, t0 + 1.01 * YEAR), 18, "an under-18 grows up");
  assert.equal(age.lowerBound({ageBand: "18-20", ageBandSetAtMs: t0}, t0), 18, "legacy band floor");
  assert.equal(age.lowerBound({ageBand: "21+", ageBandSetAtMs: t0}, t0), 21);
  assert.ok(Number.isNaN(age.lowerBound({}, t0)), "unknown");
});

test("re-answering a legacy profile never overstates the age", () => {
  const t0 = 1_800_000_000_000;
  for (const passed of [0, 0.3, 1, 1.7, 2.5]) {
    const now = t0 + passed * YEAR;
    const stored = age.yearsAtStamp(20, t0, now);
    assert.ok(age.lowerBound({ageYears: stored, ageBandSetAtMs: t0}, now) <= 20, `passed ${passed}`);
  }
});

test("country from a profile or venue: code or English name", () => {
  assert.equal(age.countryOf({countryCode: "ca"}), "CA");
  assert.equal(age.countryOf({country: "Thailand"}), "TH");
  assert.equal(age.countryOf({country: "United States"}), "US");
  assert.equal(age.countryOf({country: "Atlantis"}), "");
});

test("check: per-country minimums, unknown age never allowed", () => {
  const t0 = 1_800_000_000_000;
  const nineteen = {ageBand: "18-20", ageYears: 19, ageBandSetAtMs: t0};
  assert.deepEqual(age.check(nineteen, 19, t0), {allowed: true, minAge: 19, known: true});
  assert.deepEqual(age.check(nineteen, 20, t0), {allowed: false, minAge: 20, known: true});
  assert.deepEqual(age.check({}, 18, t0), {allowed: false, minAge: 18, known: false});
});

test("rules: Canada 19 and Thailand 20 for bookings; unknown countries 18 / 21", () => {
  const rulesCore = require("./age-rules-core");
  const rules = rulesCore.resolve(null).rules;
  assert.deepEqual(rulesCore.agesFor(rules, "CA"), {app: 18, bookings: 19});
  assert.deepEqual(rulesCore.agesFor(rules, "TH"), {app: 18, bookings: 20});
  assert.deepEqual(rulesCore.agesFor(rules, "ZZ"), {app: 18, bookings: 21});
});

test("enforcement is wired: server gates, VIP holds, page gate, data records", () => {
  const fns = read("functions/age-gate-functions.js");
  assert.match(fns, /rulesCore\.agesFor\(rules, profile\.countryCode\)\.app/);
  assert.match(fns, /age\.countryOf\(venueRow\) \|\| profile\.countryCode/);
  assert.match(fns, /Number\.isInteger\(profile\.ageYears\) \? age\.check/, "legacy band-only profiles are not blocked from bookings");
  assert.match(fns, /"age_restricted", \{minAge: status\.minAge\}/);
  assert.match(read("functions/vip-functions.js"), /__ageGateHelpers\.assertBookingAge\(uid,/);
  assert.match(read("floqr-age-gate.js"), /if \(out\.allowed\)/);
  assert.match(read("functions/privacy-dsar-functions.js"), /ageYears: admin\.firestore\.FieldValue\.delete\(\)/);
  assert.match(read("functions/data-classification-core.js"), /\["users", "ageYears", "ownMaster"/);
  assert.match(read("floqr-data-classification.js"), /\["users", "ageYears", "ownMaster"/);
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /ageYears/);
  assert.match(read("floqr-i18n.js"), /"ageGate\.underMin": "This feature is for people \{age\} and over in your country\."/);
});
