"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./account-unifier-core");

const ROOT = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

test("E.164 normalize rejects junk and accepts international mobiles", () => {
  assert.equal(core.normalizePhoneE164(""), "");
  assert.equal(core.normalizePhoneE164("202-733"), "");
  assert.equal(core.normalizePhoneE164("+12027330274"), "+12027330274");
  assert.equal(core.normalizePhoneE164("not-a-phone"), "");
  assert.equal(core.normalizePhoneE164("+1 (202) 733-0274"), "+12027330274");
  assert.equal(core.normalizePhoneE164("0012027330274"), "+12027330274");
  assert.equal(core.phoneIndexId("+12027330274"), "p12027330274");
  assert.equal(core.isPhoneRequired(""), true);
  assert.equal(core.isPhoneRequired("+12027330274"), false);
});

test("same phone is the same person; other uid is a duplicate", () => {
  assert.equal(core.otherUidOwnsPhone("uid-a", "uid-a"), false);
  assert.equal(core.otherUidOwnsPhone("uid-a", "uid-b"), true);
  assert.match(core.phoneInUseMessage(), /same person/i);
  assert.match(core.mergedAccountMessage(), /merged/i);
});

test("survivor recommendation prefers completed profile + Mingl grant", () => {
  const handle = {uid: "mslorna", profileCompleted: true, minglGrant: 0, minglCount: 0, inboxCount: 0};
  const gmail = {uid: "lorna-gmail", profileCompleted: true, minglGrant: 1, minglCount: 4, inboxCount: 2, botDeeUsed: true};
  const rec = core.recommendSurvivor(handle, gmail);
  assert.equal(rec.survivorUid, "lorna-gmail");
  assert.equal(rec.duplicateUid, "mslorna");
  assert.ok(rec.scores.right > rec.scores.left);
});

test("profile merge fills blanks and unions emails without inventing values", () => {
  const next = core.mergeProfileFields(
    {uid: "keep", email: "keep@example.com", displayName: "Lorna", phone: ""},
    {uid: "drop", email: "lorna@gmail.com", displayName: "", floqrHandle: "@MsLorna", phoneE164: "+12025550100"}
  );
  assert.equal(next.floqrHandle, "@MsLorna");
  assert.equal(next.phoneE164, "+12025550100");
  assert.ok(next.linkedEmails.includes("keep@example.com"));
  assert.ok(next.linkedEmails.includes("lorna@gmail.com"));
  assert.equal(next.displayName, undefined);
});

test("Mingl connection rewrite rekeys pair ids and closes self-pairs", () => {
  const rewrite = core.connectionMergePlan({
    id: "a_b",
    connectionId: "a_b",
    participants: ["a", "b"],
    requestedBy: "a",
    requestedTo: "b"
  }, "a", "c");
  assert.equal(rewrite.action, "rekey");
  assert.equal(rewrite.toId, "b_c");
  assert.deepEqual(rewrite.participants, ["b", "c"]);
  const self = core.connectionMergePlan({
    id: "a_c",
    participants: ["a", "c"]
  }, "a", "c");
  assert.equal(self.action, "close-self");
});

test("beta feature maps union mingl onto the survivor", () => {
  const merged = core.unionBetaFeatures({mingl: 0, botDee: 1}, {mingl: 1, bartr: 0});
  assert.equal(merged.mingl, 1);
  assert.equal(merged.botDee, 1);
  assert.equal(merged.bartr, 0);
});

test("callables, rules, classification, and Master Admin UI are wired", () => {
  const fns = read("functions/account-unifier-functions.js");
  assert.match(fns, /exports\.claimPatronPhone = onCall/);
  assert.match(fns, /exports\.lookupPatronAccounts = onCall/);
  assert.match(fns, /exports\.previewPatronAccountMerge = onCall/);
  assert.match(fns, /exports\.mergePatronAccounts = onCall/);
  assert.match(fns, /Never deletes Firebase Auth|authDeleted: false/);
  assert.doesNotMatch(fns, /deleteUser\(/);
  assert.doesNotMatch(fns, /clientIp|x-forwarded-for/);
  assert.match(fns, /assertSos2faSession/);
  assert.match(fns, /email: "agent"/);
  assert.match(fns, /role: "agent"/);
  const index = read("functions/index.js");
  ["claimPatronPhone", "lookupPatronAccounts", "previewPatronAccountMerge", "mergePatronAccounts"].forEach(name => {
    assert.match(index, new RegExp(`\\b${name}: accountUnifierFns\\.${name}\\b`), name);
  });
  const rules = read("firestore.rules");
  assert.match(rules, /match \/phoneIndex\/\{phoneId\}/);
  assert.match(rules, /"mergedInto"/);
  assert.match(rules, /"phoneE164"/);
  const dc = read("functions/data-classification-core.js");
  assert.match(dc, /\["phoneIndex"/);
  assert.match(dc, /patronAccountUnifier/);
  const html = read("master-admin.html");
  assert.match(html, /id="patronAccountMerge"/);
  assert.match(html, /id="demoPatronAccountMerge"/);
  assert.equal((html.match(/data-patron-account-merge/g) || []).length, 2);
  assert.match(html, /patron-account-merge.js/);
  const demoSection = html.slice(html.indexOf('<section id="demoEmployees"'), html.indexOf("</section>", html.indexOf('<section id="demoEmployees"')));
  assert.match(demoSection, /id="demoPatronAccountMerge"/);
  assert.match(demoSection, /data-i18n="master\.accountMerge\.lookup"/);
  assert.match(demoSection, /data-merge-action="preview"/);
  assert.match(demoSection, /data-merge-action="merge"/);
  assert.doesNotMatch(demoSection, /id="patronAccountMerge"/);
  const mergeCard = html.slice(html.indexOf('id="duplicateRecords"'), html.indexOf('id="diagnostics"'));
  assert.match(mergeCard, /id="patronAccountMerge"/);
  assert.match(mergeCard, /patron-merge-col[\s\S]*patronMergeLookupSurvivorBtn[\s\S]*patron-merge-col[\s\S]*patronMergeLookupDuplicateBtn/);
  assert.doesNotMatch(mergeCard, /until Don confirms|until Don/);
  assert.equal((mergeCard.match(/data-i18n="master\.accountMerge\.lookup"/g) || []).length, 2);
  const sharedActions = mergeCard.slice(mergeCard.lastIndexOf('class="queue-actions"'));
  assert.doesNotMatch(sharedActions, /patronMergeLookupSurvivorBtn|patronMergeLookupDuplicateBtn/);
  const app = read("master-admin-app.js");
  assert.match(app, /panelId === "patronAccountMerge"\) panelId = "duplicateRecords"/);
  assert.match(app, /raw === "patronAccountMerge"\) return "duplicateRecords"/);
  assert.match(app, /closest\("\[data-patron-account-merge\]"\)/);
  assert.match(app, /else if \(target\.closest\("#duplicateRecords"\)\) setText\("duplicateRecordStatus"/);
  assert.match(read("patron-account-merge.js"), /querySelectorAll\("\[data-patron-account-merge\]"\)/);
  const i18n = read("floqr-i18n.js");
  assert.match(i18n, /"master\.accountMerge\.sub": "Same mobile means the same person\. Preview, then merge into one uid\. Firebase Auth is not deleted until a Master Admin confirms\."/);
  assert.match(i18n, /"master\.accountMerge\.authKept": "Auth users stay until a Master Admin confirms a live Auth delete\."/);
  assert.doesNotMatch(i18n.match(/"master\.accountMerge\.sub":[\s\S]*?"master\.accountMerge\.lookup"/g).join("\n"), /\bDon\b/);
  assert.doesNotMatch(i18n.match(/"master\.accountMerge\.authKept":[^\n]+/g).join("\n"), /\bDon\b/);
  const ci = read(".github/workflows/functions-ci.yml");
  assert.match(ci, /firebase-deploy-accounts/);
  assert.match(ci, /claimPatronPhone/);
  const patron = read("patron-app.js");
  assert.match(patron, /claimRequiredPhone/);
  assert.match(patron, /required:\s*true/);
  const portal = read("patron-portal-app.js");
  assert.match(portal, /claimRequiredPhone/);
  assert.match(portal, /required:\s*true/);
  assert.match(read("profile-access-guard.js"), /mergedInto/);
  assert.match(read("floqr-account-unifier.js"), /claimPatronPhone/);
  assert.match(read("patron-account-merge.js"), /mergePatronAccounts/);
  assert.match(read("docs/FEATURE-WIRING.md"), /Patron phone unifier/);
});

test("sign-in conflict: masked hints stay recognizable", () => {
  assert.equal(core.maskEmail("bans.don@hotmail.com"), "b***.d**@hotmail.com");
  assert.equal(core.maskEmail("Bans.Don@Hotmail.com"), "b***.d**@hotmail.com");
  assert.equal(core.maskEmail("not-an-email"), "");
  assert.equal(core.maskPhone("+12027330274"), "+1 ******0274");
  assert.equal(core.maskPhone("+237677123456"), "+237 *****3456");
  assert.equal(core.maskPhone("junk"), "");
  assert.equal(
    core.alreadyHaveAccountMessage("b***.d**@hotmail.com"),
    "You already have an account with b***.d**@hotmail.com. Sign in with that instead."
  );
});

test("sign-in conflict: method comes from the token", () => {
  assert.equal(core.signInMethod({firebase: {sign_in_provider: "phone"}}), "phone");
  assert.equal(core.signInMethod({firebase: {sign_in_provider: "custom"}, whatsappOtp: true}), "phone");
  assert.equal(core.signInMethod({firebase: {sign_in_provider: "custom"}, emailOtp: true}), "email");
  assert.equal(core.signInMethod({firebase: {sign_in_provider: "google.com"}}), "email");
  assert.equal(core.signInMethod({firebase: {sign_in_provider: "custom"}}), "custom");
});

test("sign-in conflict: newer duplicate is blocked, original account never is", () => {
  const master = {uid: "master", email: "bans.don@hotmail.com", phoneE164: "+12027330274", createdMs: "2025-01-01T00:00:00Z"};
  const dup = {uid: "dup", email: "", phoneE164: "+12027330274", createdMs: "2026-12-01T00:00:00Z"};
  const blocked = core.pickSignInConflict(dup, [master]);
  assert.equal(blocked.uid, "master");
  assert.equal(blocked.maskedIdentifier, "b***.d**@hotmail.com");
  assert.match(blocked.message, /You already have an account with b\*\*\*\.d\*\*@hotmail\.com/);
  assert.equal(core.pickSignInConflict(master, [dup]), null);
  assert.equal(core.pickSignInConflict(dup, [{...master, accountStatus: "merged"}]), null);
  assert.equal(core.pickSignInConflict(dup, [{...master, mergedInto: "x"}]), null);
  assert.equal(core.pickSignInConflict({...dup, mergedFromUids: ["master"]}, [master]), null);
  assert.equal(core.pickSignInConflict(dup, [dup]), null);
  const phoneOnly = core.pickSignInConflict(dup, [{...master, email: ""}]);
  assert.equal(phoneOnly.maskedIdentifier, "+1 ******0274");
});

test("sign-in conflict guard is wired into callable, deploy subset, and login screens", () => {
  const fns = read("functions/account-unifier-functions.js");
  assert.match(fns, /exports\.checkSignInConflict = onCall\(PATRON_CALL_OPTS/);
  assert.match(fns, /account\.signin_conflict/);
  assert.match(read("functions/index.js"), /\bcheckSignInConflict: accountUnifierFns\.checkSignInConflict\b/);
  assert.match(read(".github/workflows/functions-ci.yml"), /add_fns claimPatronPhone checkSignInConflict/);
  const client = read("floqr-account-unifier.js");
  assert.match(client, /callable\("checkSignInConflict"\)/);
  assert.match(client, /signOut\(\)/);
  assert.match(read("patron-app.js"), /checkSignInConflict\?\.\(\)[\s\S]{0,400}signInGuard\.message/);
  assert.match(read("patron-app.js"), /takeSignInConflictMessage/);
  /* Bugbot: a blocked sign-in from Search or a restored session must land on the login page with the hint. */
  assert.match(read("patron-app.js"), /if \(signInGuard\?\.conflict\) \{[\s\S]{0,260}showPage\("landingPage"\);\s*setStatus\(signInGuard\.message\);/);
  assert.match(read("patron-portal-app.js"), /checkSignInConflict\?\.\(\)/);
});

test("deploy reads the commit message from env so quotes in it cannot break the script", () => {
  const ci = read(".github/workflows/functions-ci.yml");
  assert.match(ci, /COMMIT_MSG: \$\{\{ github\.event\.head_commit\.message \}\}/);
  assert.doesNotMatch(ci, /COMMIT_MSG="\$\{\{ github\.event\.head_commit\.message \}\}"/);
});
