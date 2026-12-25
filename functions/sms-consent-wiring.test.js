"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("SMS consent never grants marketing consent", () => {
  const app = read("sms-consent-app.js");
  assert.doesNotMatch(app, /marketingSmsConsent\s*=\s*true/);
  assert.match(app, /if \(!enabled\) payload\.marketingSmsConsent = false;/);
});

test("SMS consent and the My Privacy SMS box stay in step", () => {
  assert.match(read("sms-consent-app.js"), /notifySms: !!enabled,\s+smsNotifications: !!enabled,/);
  assert.match(read("patron-portal-app.js"), /if \(!prefs\.notifySms\) prefs\.smsNotificationConsent = false;/);
  assert.match(read("patron-portal.html"), /id="sms-notifications"/);
});
