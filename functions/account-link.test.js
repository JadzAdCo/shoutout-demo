/* Owner-confirmed account link: masked hint, full identifier typed, three tries, fresh sign-in to the other account. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./account-unifier-core");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("masked hint shows only the edges", () => {
  const e = core.linkIdentifier({email: "bans.don@gmail.com"});
  assert.equal(e.kind, "email");
  assert.equal(e.masked, "b••••••n@g••••.com");
  assert.doesNotMatch(e.masked, /bans|don|gmail/);
  const p = core.linkIdentifier({phoneE164: "+12024440888"});
  assert.equal(p.kind, "phone");
  assert.doesNotMatch(p.masked, /2024440|4440/);
  assert.match(p.masked, /88$/);
});

test("typing the full identifier unlocks; anything else costs a try; three misses lock for 24 hours", () => {
  const owner = {email: "bans.don@gmail.com"};
  const now = 1_000_000;
  assert.equal(core.checkTypedIdentifier({}, owner, "  Bans.Don@Gmail.com ", now).ok, true);
  const first = core.checkTypedIdentifier({}, owner, "nope@x.com", now);
  assert.deepEqual([first.ok, first.code, first.attemptsLeft, first.patch.attempts], [false, "mismatch", 2, 1]);
  const third = core.checkTypedIdentifier({attempts: 2}, owner, "nope@x.com", now);
  assert.equal(third.code, "locked");
  assert.equal(third.patch.lockedUntilMs, now + core.LINK_LOCK_MS);
  assert.equal(core.checkTypedIdentifier({lockedUntilMs: now + 5}, owner, "bans.don@gmail.com", now).ok, false);
  const phone = {phoneE164: "+12024440888"};
  assert.equal(core.checkTypedIdentifier({}, phone, "+1 (202) 444-0888", now).ok, true);
  assert.equal(core.checkTypedIdentifier({}, {}, "", now).ok, false, "an account with no identifier can never be unlocked");
});

test("request must belong to the caller, be pending, and be inside 15 minutes", () => {
  const now = 5_000_000;
  const ok = {fromUid: "b", status: "pending", expireAtMs: now + 1};
  assert.equal(core.linkRequestUsable(ok, "b", now), "");
  assert.equal(core.linkRequestUsable(ok, "evil", now), "not_yours");
  assert.equal(core.linkRequestUsable({...ok, expireAtMs: now}, "b", now), "expired");
  assert.equal(core.linkRequestUsable({...ok, status: "done"}, "b", now), "closed");
  assert.equal(core.linkRequestUsable({...ok, status: "locked"}, "b", now), "locked");
  assert.equal(core.linkRequestUsable(null, "b", now), "not_found");
});

test("proof of the other account must be that account and signed in within 5 minutes", () => {
  const now = 10_000_000_000;
  const fresh = {uid: "a", auth_time: now / 1000 - 60};
  assert.equal(core.linkProofFresh(fresh, "a", now), true);
  assert.equal(core.linkProofFresh(fresh, "someone-else", now), false);
  assert.equal(core.linkProofFresh({uid: "a", auth_time: now / 1000 - 3600}, "a", now), false);
  assert.equal(core.linkProofFresh({uid: "a"}, "a", now), false);
});

test("server wiring: conflict opens a request, confirm needs typed id + fresh proof, merge is the shared one", () => {
  const fns = read("functions/account-unifier-functions.js");
  assert.match(fns, /await openLinkRequest\(uid, conflict\.uid\)/);
  const confirm = fns.slice(fns.indexOf("exports.accountLinkConfirm"), fns.indexOf("exports.accountLinkDecline"));
  assert.match(confirm, /checkTypedIdentifier/);
  assert.match(confirm, /verifyIdToken/);
  assert.match(confirm, /linkProofFresh/);
  assert.match(confirm, /performPatronMerge\(request, \{[\s\S]*linkedByUser: true/);
  assert.ok(confirm.indexOf("checkTypedIdentifier") < confirm.indexOf("verifyIdToken"), "identifier is checked before anything else");
  assert.match(confirm, /survivorUid: data\.toUid, duplicateUid: request\.auth\.uid/, "this login is merged INTO the older account");
  assert.doesNotMatch(fns, /deleteUser\(/);
  const idx = read("functions/index.js");
  for (const n of ["accountLinkConfirm", "accountLinkDecline", "accountLinkSignInAsMain"]) {
    assert.match(idx, new RegExp(`${n}: accountUnifierFns\\.${n}`));
    assert.match(read(".github/workflows/functions-ci.yml"), new RegExp(n));
  }
  assert.doesNotMatch(fns.slice(fns.indexOf("async function openLinkRequest"), fns.indexOf("async function loadLinkRequest")), /return \{[^}]*(email|phoneE164|value)\b/, "the full identifier is never returned");
});

test("client wiring: dialog keeps the sign-in open, Yes asks for the full identifier, No signs out, linked logins go to main", () => {
  const link = read("floqr-account-link.js");
  assert.match(link, /accountLinkDecline/);
  assert.match(link, /typedIdentifier/);
  assert.match(link, /initializeApp\(root\.firebase\.app\(\)\.options, "linkProof"\)/);
  const un = read("floqr-account-unifier.js");
  assert.match(un, /FLOQRAccountLink\.open\(result\)/);
  assert.match(un, /accountLinkSignInAsMain/);
  assert.match(read("patron-app.js"), /signInGuard\.relinked\) return/);
  for (const page of ["index.html", "patron-portal.html"]) {
    const html = read(page);
    assert.match(html, /floqr-account-link\.js/);
    assert.ok(html.indexOf("floqr-account-link.js") < html.indexOf("floqr-account-unifier.js"));
    assert.match(html, /floqr-account-link\.css/);
  }
});

test("dialog text exists in all 11 languages", () => {
  const src = read("floqr-i18n.js");
  for (const k of ["title", "question", "yes", "no", "type", "signIn", "mismatch", "locked", "noProvider", "done", "error"]) {
    assert.equal((src.match(new RegExp(`"accountLink\\.${k}":`, "g")) || []).length, 11, k);
  }
});

test("a merged sign-in enters its main account when the merge recorded it (owner link or Master Admin merge)", () => {
  const core = require("./account-unifier-core");
  const main = {uid: "main1", accountStatus: "active", mergedInto: "", linkedAuthUids: ["main1", "sms1"]};
  assert.equal(core.canSignInAsMain({uid: "sms1", mergedInto: "main1", accountStatus: "merged"}, main), true, "Master Admin merge lists the login on the main profile");
  assert.equal(core.canSignInAsMain({uid: "sms1", mergedInto: "main1", linkedByOwnerAtMs: 5}, {uid: "main1", linkedAuthUids: []}), true, "owner-confirmed link still works");
  assert.equal(core.canSignInAsMain({uid: "other", mergedInto: "main1"}, main), false, "a login the merge never recorded does not get in");
  assert.equal(core.canSignInAsMain({uid: "sms1", mergedInto: "main1"}, {...main, accountStatus: "merged"}), false, "closed main account");
  assert.equal(core.canSignInAsMain({uid: "sms1", mergedInto: "main1"}, {...main, uid: "x"}), false, "wrong main profile");
  assert.equal(core.canSignInAsMain({uid: "sms1", mergedInto: ""}, main), false, "not merged");
  const fns = read("functions/account-unifier-functions.js");
  assert.match(fns, /canSignInAsMain: core\.canSignInAsMain\(self, owner\)/);
  assert.match(fns, /account\.signin_as_main/);
});
