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
  assert.match(src, /tx\.set\(ref, \{ageBand: band, ageBandSetAtMs: nowMs\}, \{merge: true\}\)/);
  assert.doesNotMatch(src, /birthDate:/);
  const rules = read("firestore.rules");
  assert.equal((rules.match(/"ageBand",\n "ageBandSetAtMs"/g) || []).length, 2);
});

test("Translate requires an adult band on the server and asks on the page", () => {
  assert.match(read("functions/translate-functions.js"), /assertAdult\(request\.auth\.uid\)/);
  assert.match(read("translate.html"), /floqr-age-gate\.js/);
  assert.match(read("translate-app.js"), /FLOQRAgeGate\.ensureAdult\(\)/);
  const index = read("functions/index.js");
  assert.match(index, /getAgeBand: require\("\.\/age-gate-functions"\)\.getAgeBand/);
  assert.match(index, /setAgeBand: require\("\.\/age-gate-functions"\)\.setAgeBand/);
});
