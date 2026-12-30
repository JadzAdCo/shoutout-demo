/* s3.4.069: one "profile finished?" rule for Search, the protected-page guard and Club Profile, plus the
   required section of Create your profile, the Back button there, and Translate resume / bubbles. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const S = require("../floqr-profile-status.js");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("isComplete: flag in any saved form, or a saved handle; merged accounts never", () => {
  assert.equal(S.isComplete({profileCompleted: true}), true);
  assert.equal(S.isComplete({profileCompleted: "true"}), true);
  assert.equal(S.isComplete({profileCompleted: 1}), true);
  assert.equal(S.isComplete({floqrHandle: "@DonPapi"}), true, "older profile with a handle and no flag");
  assert.equal(S.isComplete({username: "donpapi"}), true);
  assert.equal(S.isComplete({}), false);
  assert.equal(S.isComplete(null), false);
  assert.equal(S.isComplete({profileCompleted: true, mergedInto: "abc"}), false);
});

test("missingRequired: first, last, Mingl name, email, cell phone and confirmed country of residence", () => {
  assert.deepEqual(S.missingRequired({firstName: "Don", lastName: "Banyong", handle: "@DonPapi", email: "don@example.com", phone: "2025550123", residence: "US"}), []);
  assert.deepEqual(S.missingRequired({handle: "@"}), ["firstName", "lastName", "handle", "email", "phone", "residence"]);
  assert.deepEqual(S.missingRequired({firstName: "D", lastName: "B", handle: "x", email: "nope", phone: "1", residence: "FR"}), ["email"]);
});

test("guard, Club Profile and Search all load and use the shared rule", () => {
  assert.match(read("profile-access-guard.js"), /FLOQRProfileStatus\.isComplete/);
  assert.match(read("club-profile-app.js"), /FLOQRProfileStatus\.isComplete/);
  assert.match(read("patron-app.js"), /window\.FLOQRProfileStatus\.isComplete\(profile\)/);
  for (const f of fs.readdirSync(path.join(__dirname, "..")).filter(n => n.endsWith(".html"))) {
    const html = read(f);
    const guard = html.indexOf("profile-access-guard.js");
    if (guard < 0) continue;
    const status = html.indexOf("floqr-profile-status.js");
    assert.ok(status > -1 && status < guard, `${f} loads floqr-profile-status.js before the guard`);
  }
  const index = read("index.html");
  assert.ok(index.indexOf("floqr-profile-status.js") < index.indexOf("patron-app.js"));
});

test("Create your profile: required section with one Save, optional section below", () => {
  const html = read("index.html");
  const page = html.slice(html.indexOf('id="signupProfilePage"'), html.indexOf('id="categoryPage"'));
  const req = page.slice(page.indexOf("profile-required-card"), page.indexOf("profile-optional-card"));
  const opt = page.slice(page.indexOf("profile-optional-card"));
  for (const id of ["profileFirstName", "profileLastName", "profileUsername", "profileEmail", "profilePhoneNational", "saveProfileBtn"]) {
    assert.match(req, new RegExp(`id="${id}"`), `${id} in the required section`);
  }
  assert.match(req, /<span class="phone-dial" aria-hidden="true">@<\/span>/, "@ in front of the Mingl name");
  assert.match(req, /pg\.index\.requiredNote/);
  assert.equal((page.match(/id="saveProfileBtn"/g) || []).length, 1, "one Save on the page");
  assert.match(opt, /id="profileDisplayName"/);
  assert.doesNotMatch(opt, /id="profileFirstName"/);
});

test("profile Back never calls history.back into the page that sent the patron here", () => {
  const src = read("patron-app.js");
  const at = src.indexOf('bind("backToWelcomeFromProfileBtn"');
  const body = src.slice(at, src.indexOf("});", at));
  assert.doesNotMatch(body, /floqrHistoryBackOr|history\.back/);
  assert.match(body, /continueToMainCategories\(\)/);
});

test("no flash of the Welcome card or the old FloqR mark on Search", () => {
  const css = read("botdee-search.css");
  assert.match(css, /html\.floqr-auth-resolving #landingPage \.login-card\{\s*visibility:hidden;/);
  assert.match(css, /html\.floqr-brand-pending img\[src\*="floqr-hero-nightlife-white-glow\.png"\]/);
  assert.match(read("index.html"), /classList\.add\("floqr-brand-pending"\)/);
  assert.match(read("floqr-chrome-scheme.js"), /classList\.remove\("floqr-brand-pending"\)/);
});

test("Translate: ?room= opens the room or says why, and lists open conversations to resume", () => {
  const src = read("translate-app.js");
  assert.match(src, /translate\.resume\.gone/);
  assert.match(src, /async function loadResumable\(/);
  assert.match(src, /where\("memberUids", "array-contains", u\.uid\)/);
  assert.match(read("translate.html"), /id="trResume"/);
});

test("Translate bubbles copy BOT DEE's bubble shape", () => {
  const css = read("translate.css");
  assert.match(css, /\.tr-bubble\.tr-mine,\.tr-bubble\.tr-side-right\{[^}]*border-right:4px solid #00d4fe;border-radius:14px 14px 0 14px/);
  assert.match(css, /\.tr-bubble\.tr-theirs,\.tr-bubble\.tr-side-left\{[^}]*border-left:4px solid #00d4fe;border-radius:0 14px 14px 14px/);
});
