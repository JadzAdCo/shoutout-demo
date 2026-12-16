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

test("settlePendingWrites waits on Firestore with an 3 second cap and never throws", () => {
  const fn = src.slice(src.indexOf("async function settlePendingWrites()"), src.indexOf("async function getUserProfile()"));
  assert.match(fn, /db\.waitForPendingWrites\(\)/);
  assert.match(fn, /3000/);
  assert.match(fn, /catch \(_\)/);
});

test("the gate still uses the shared completeness rule", () => {
  assert.match(src, /window\.FLOQRProfileStatus\.isComplete\(profile\)/);
});

test("I18n init saves the language only for a loaded profile whose language differs (no boot-time save)", () => {
  const i18n = fs.readFileSync(path.join(__dirname, "..", "floqr-i18n.js"), "utf8");
  const init = i18n.slice(i18n.indexOf("async function init(profile = {})"), i18n.indexOf("global.FLOQRI18n = {"));
  assert.match(init, /const profileLoaded = !!profile && Object\.keys\(profile\)\.length > 0/);
  assert.match(init, /if \(profileLoaded && normalizeCode\(profile\.uiLanguage\) !== current\) persistToUser\(current\)/);
  assert.doesNotMatch(init.replace(/if \(profileLoaded[^\n]*\n/, ""), /persistToUser\(current\)/, "no other unconditional save");
  assert.match(src, /FLOQRI18n\?\.init\?\.\(\{\}\)/, "the boot call still passes an empty profile, which now saves nothing");
});
