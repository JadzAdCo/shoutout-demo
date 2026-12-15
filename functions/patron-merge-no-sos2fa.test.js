/* Patron merge no longer needs SOS2FA (owner decision Dec 14 2026). It keeps Super Admin sign-in, a reason, and audit. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("server: all three callables go through assertAdmin = Super Admin sign-in, no SOS2FA session", () => {
  const fns = read("functions/account-unifier-functions.js");
  assert.doesNotMatch(fns, /assertSos2faSession/);
  assert.match(fns, /assertSuperAdmin/);
  for (const ev of ["account.lookup", "account.merge_preview", "account.merge"]) {
    assert.match(fns, new RegExp(`assertAdmin\\(request, "${ev}"`), ev);
  }
  assert.match(fns, /\.denied/, "denied attempts are still audited");
  assert.match(fns, /chained|account\.merged/, "merge audit stays");
});

test("server: merge still needs a reason and never deletes Auth", () => {
  const fns = read("functions/account-unifier-functions.js");
  assert.match(fns, /reason/);
  assert.doesNotMatch(fns, /deleteUser\(/);
});

test("client: no unlock prompt, no session id sent, reason prompt kept", () => {
  const src = read("patron-account-merge.js");
  assert.doesNotMatch(src, /FLOQRSOS2FA|sos2faSessionId|promptUnlock|isUnlocked/);
  assert.match(src, /FLOQRReasonPrompt|reason/);
});

test("merge button finds the reason prompt on window, not on the card element it shadows as root", () => {
  const src = read("patron-account-merge.js");
  const fn = src.slice(src.indexOf("async function mergeAccounts(root)"), src.indexOf("function bindRoot"));
  assert.match(fn, /window\.FLOQRReasonPrompt/);
  assert.match(fn, /window\.FLOQRSaveBusy/);
  assert.doesNotMatch(fn, /root\.FLOQR(ReasonPrompt|SaveBusy)/);
});
