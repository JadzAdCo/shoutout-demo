/* Temp demo accounts each get their own made-up US number; SMS still reaches the sink. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const d = require("./demo-delivery");
const {plan} = require("../scripts/fix-temp-account-phones");
const roles = ["dj", "waitress", "bottlegirl", "busboy", "security", "host", "barman", "clubadmin", "promoter", "democlub", "promogroup"];

test("all 44 temp accounts get a different fictional 202-555-01xx number that still routes to the sink", () => {
  const seen = new Set();
  roles.forEach(r => { for (let i = 1; i <= 4; i++) {
    const p = d.demoPhoneForEmail(`temp_${r}_${i}@floqr-demo.com`);
    assert.ok(/^\+120255501\d\d$/.test(p), p);
    assert.notEqual(p, d.DEMO_SMS_SINK);
    assert.ok(d.isFloqrDemoPhone(p));
    assert.equal(d.redirectDemoSms(p).to, d.DEMO_SMS_SINK);
    seen.add(p);
  } });
  assert.equal(seen.size, 44);
  assert.equal(d.demoPhoneForEmail("temp_dj_2@floqr-demo.com"), d.demoPhoneForEmail("temp_dj_2@floqr-demo.com"));
  assert.equal(d.demoPhoneForEmail("bans.don@gmail.com"), "");
});

test("migration changes only temp_ demo users on the sink number and leaves the rest", () => {
  const sink = d.DEMO_SMS_SINK;
  const {changes, skipped} = plan([
    {uid: "a", email: "temp_security_2@floqr-demo.com", phoneE164: sink},
    {uid: "b", email: "temp_dj_2@floqr-demo.com", phone: sink},
    {uid: "c", email: "", phoneE164: sink},
    {uid: "d", email: "bans.don@gmail.com", phoneE164: sink},
    {uid: "e", email: "temp_dj_1@floqr-demo.com", phoneE164: "+12025550101"}
  ]);
  assert.deepEqual(changes.map(c => c.uid), ["a", "b"]);
  assert.deepEqual(skipped.map(u => u.uid), ["c", "d"]);
  assert.ok(changes.every(c => c.to !== sink));
});

test("seeds use the per-account number for user docs, keep the sink for delivery, and the script never touches Auth", () => {
  const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  for (const f of ["functions/demo-seed-functions.js", "functions/scripts/seed-temp-demo-pack.js"]) {
    const src = read(f);
    assert.equal((src.match(/phone: demoPhoneForEmail\(account\.email\)/g) || []).length, 2, f);
    assert.match(src, /smsTo: SINK_SMS/);
  }
  assert.doesNotMatch(read("scripts/fix-temp-account-phones.js"), /auth\(\)|deleteUser|updateUser/);
});
