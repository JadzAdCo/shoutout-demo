"use strict";

/* s3.4.015 — pass lifecycle from the owner's Dec 10 email: Unused/Used/Revoked/Expired with
   Green/SkyBlue/Red/Purple, revoke, guest passes carrying the table owner, night and a QR. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./passes-core");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const NIGHT = "2026-12-12";
const BEFORE = Date.UTC(2026, 11, 13, 9);
const AFTER = Date.UTC(2026, 11, 13, 11);

test("status words and colors match the owner's spec", () => {
  assert.deepEqual(
    Object.entries(core.PASS_STATES).map(([k, v]) => [k, v.label, v.colorName]),
    [["unused", "Unused", "Green"], ["used", "Used", "SkyBlue"], ["revoked", "Revoked", "Red"], ["expired", "Expired", "Purple"]]
  );
});

test("lifecycle: active, checked in, void, and past the night", () => {
  assert.equal(core.passLifecycle({status: "active", night: NIGHT}, BEFORE).state, "unused");
  assert.equal(core.passLifecycle({status: "active", night: NIGHT}, AFTER).state, "expired");
  assert.equal(core.passLifecycle({status: "checkedIn", night: NIGHT}, AFTER).state, "used");
  assert.equal(core.passLifecycle({status: "void", night: NIGHT}, BEFORE).state, "revoked");
  assert.equal(core.passLifecycle({status: "expired"}, BEFORE).state, "expired");
  assert.equal(core.passLifecycle({status: "active"}, AFTER).state, "unused", "no night → no automatic expiry");
  assert.equal(core.passExpiresAtMs(NIGHT), Date.UTC(2026, 11, 13, 10));
  assert.equal(core.passUsable({status: "active", night: NIGHT}, BEFORE), true);
  assert.equal(core.passUsable({status: "active", night: NIGHT}, AFTER), false);
});

test("public pass carries owner, party, parent and lifecycle", () => {
  const pub = core.publicPass("pass_2", {kind: "vipGuest", status: "active", night: NIGHT, ownerName: "Don B.", partySize: 4, parentPassId: "pass_1"}, {nowMs: BEFORE});
  assert.equal(pub.ownerName, "Don B.");
  assert.equal(pub.partySize, 4);
  assert.equal(pub.parentPassId, "pass_1");
  assert.equal(pub.lifecycle.state, "unused");
  assert.equal(pub.lifecycle.color, "#1fbf5b");
  assert.ok(core.PASS_KINDS.includes("vipGuest"));
});

test("browser chip agrees with the server rule", () => {
  const {createContext, runInContext} = require("vm");
  const ctx = createContext({});
  ctx.window = ctx;
  runInContext(read("floqr-pass-status.js"), ctx);
  const ps = ctx.FLOQRPassStatus;
  for (const [row, now] of [
    [{status: "active", night: NIGHT}, BEFORE], [{status: "active", night: NIGHT}, AFTER],
    [{status: "checkedIn", night: NIGHT}, AFTER], [{status: "void"}, BEFORE]
  ]) {
    assert.equal(ps.stateOf(row, now), core.passLifecycle(row, now).state, JSON.stringify(row));
  }
  assert.equal(ps.stateOf({lifecycle: {state: "revoked"}}), "revoked");
  assert.match(ps.chip({status: "void"}), /class="floqr-pass-chip is-revoked"[^>]*>Revoked</);
  const css = read("styles.css");
  assert.match(css, /\.floqr-pass-chip\.is-unused \{ background: #1fbf5b/);
  assert.match(css, /\.floqr-pass-chip\.is-used \{ background: #4fc3f7/);
  assert.match(css, /\.floqr-pass-chip\.is-revoked \{ background: #e53935/);
  assert.match(css, /\.floqr-pass-chip\.is-expired \{ background: #8e44ad/);
});

test("server: revoke, distribute, dead passes refused, revoked stays revoked", () => {
  const src = read("functions/passes-functions.js");
  assert.match(src, /exports\.revokePass = onCall/);
  assert.match(src, /exports\.distributePass = onCall/);
  assert.match(src, /where\("parentPassId", "==", passId\)/, "revoking a table pass revokes its guest passes");
  assert.match(src, /Only the table owner can send guest passes/);
  assert.match(src, /live >= party - 1/, "guest passes are capped by party size");
  assert.match(src, /const keep = \["void", "expired"\]\.includes/, "a new QR never revives a revoked pass");
  assert.match(src, /assertPassLive\(row, \{allowUsed: false\}\);\s*const now = Date\.now\(\);\s*await snap\.ref\.set\(\{status: "checkedIn"/);
  assert.match(src, /table of \$\{owner\}/, "shared pass text names the table owner");
  assert.doesNotMatch(src, /This pass is not active\./, "pass page resolves every state");
  const vip = read("functions/vip-functions.js");
  assert.match(vip, /passes\.assertPassLive\(mirrored\.row\)/);
  const index = read("functions/index.js");
  assert.match(index, /revokePass: require\("\.\/passes-functions"\)\.revokePass/);
  assert.match(index, /distributePass: require\("\.\/passes-functions"\)\.distributePass/);
  const ci = read(".github/workflows/functions-ci.yml");
  assert.equal((ci.match(/^\s+distributePass \\\r?$/gm) || []).length, 2);
  assert.equal((ci.match(/^\s+revokePass \\\r?$/gm) || []).length, 2);
});

test("every pass surface shows the chip", () => {
  ["pass.html", "admin.html", "patron-portal.html", "botdee.html", "botdee-vip-popout.html"].forEach(file => {
    assert.match(read(file), /floqr-pass-status\.js/, file);
  });
  assert.match(read("pass-app.js"), /FLOQRPassStatus/);
  assert.match(read("admin-passes.js"), /data-pass-revoke/);
  assert.match(read("patron-portal-app.js"), /httpsCallable\("distributePass"\)/);
  assert.match(read("botdee-smartview.js"), /data-vip-pass-chip/);
});

test("status words exist in all 11 languages", () => {
  const src = read("floqr-i18n.js");
  ["pass.state.unused", "pass.state.used", "pass.state.revoked", "pass.state.expired", "botdee.vip.passOwner"].forEach(key => {
    assert.equal(src.split("\n").filter(line => line.trim().startsWith(`"${key}":`)).length, 11, key);
  });
});
