/* s3.5.006: opening the main page saves uiLanguage to users/{uid} while Search reads the same profile.
   Firestore then answered with only the two written fields (hasPendingWrites), a finished profile looked
   empty and "Create your profile" opened with an empty cell phone. getUserProfile now waits for in-flight
   writes and reads the server again before it judges the profile. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "patron-app.js"), "utf8");
const body = src.slice(src.indexOf("async function getUserProfile()"), src.indexOf("function prefillSignupFromSavedProfile"));

test("getUserProfile distrusts a snapshot that has pending writes", () => {
  assert.match(body, /doc\.metadata\?\.hasPendingWrites/);
  assert.match(body, /await settlePendingWrites\(\)/);
  assert.ok(body.indexOf("settlePendingWrites()") < body.indexOf('ref.get({source: "server"})'), "settle first, then the server read");
});

test("settlePendingWrites waits on Firestore with an 8 second cap and never throws", () => {
  const fn = src.slice(src.indexOf("async function settlePendingWrites()"), src.indexOf("async function getUserProfile()"));
  assert.match(fn, /db\.waitForPendingWrites\(\)/);
  assert.match(fn, /8000/);
  assert.match(fn, /catch \(_\)/);
});

test("the gate still uses the shared completeness rule", () => {
  assert.match(src, /window\.FLOQRProfileStatus\.isComplete\(profile\)/);
});
