/* Issues 2 and 10 (s3.6.048): no hold clock on a paid pass; the pass layer links to sending. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("the hold clock is drawn only for a hold or a checkout, never for a paid pass", () => {
  const src = read("botdee-smartview.js");
  assert.match(src, /const holdClock = view\.holdExpiresAtMs && \(mode === "hold" \|\| mode === "checkout"\)/);
});

test("the BOT DEE pass layer has a Send to friends link into the Passes Vault, in 11 languages", () => {
  const src = read("botdee-smartview.js");
  assert.match(src, /href="\.\/patron-portal\.html\?tab=passes"[^>]*data-vip-pass-send/);
  assert.equal((read("floqr-i18n.js").match(/"botdee\.vip\.passSend":/g) || []).length, 11);
  // The portal opens the Passes Vault for this tab value.
  assert.match(read("patron-portal-app.js"), /\["passes", "pass", "door-pass", "doorpass"\]\.includes\(tab\)/);
});

test("T17: one in-app picture reminder per session, no server storage, translated in 11 languages", () => {
  const fs = require("fs"), path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "..", "global-profile-status.js"), "utf8");
  assert.match(src, /function maybePhotoReminder/);
  assert.match(src, /sessionStorage\.setItem\(key, "1"\)/);
  assert.doesNotMatch(src.slice(src.indexOf("function maybePhotoReminder"), src.indexOf("async function render")), /firestore|\.set\(|\.update\(/);
  const i18n = fs.readFileSync(path.join(__dirname, "..", "floqr-i18n.js"), "utf8");
  assert.equal((i18n.match(/"profile\.photoReminder":/g) || []).length, 11);
  assert.equal((i18n.match(/"profile\.photoReminder\.cta":/g) || []).length, 11);
});
