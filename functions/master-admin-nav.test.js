"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "master-admin.html"), "utf8");
const app = fs.readFileSync(path.join(__dirname, "..", "master-admin-app.js"), "utf8");
const i18n = fs.readFileSync(path.join(__dirname, "..", "floqr-i18n.js"), "utf8");

function navHtml() {
  const from = html.indexOf('<nav class="admin-tabs">');
  return html.slice(from, html.indexOf("</nav>", from));
}
function groupHtml(key) {
  const nav = navHtml();
  const from = nav.indexOf(`data-tab-group="${key}"`);
  assert.ok(from > -1, `${key} group exists`);
  const next = nav.indexOf('<div class="admin-tab-group"', from + 10);
  return nav.slice(from, next > -1 ? next : nav.length);
}

test("Master Admin: SMART tab nests SMARTvisual Studio and SMARTview Studio", () => {
  const smart = groupHtml("smart");
  assert.match(smart, /data-panel="smartvisualStudio"/);
  assert.match(smart, /data-panel="smartviewStudioV2"/);
  const nav = navHtml();
  assert.doesNotMatch(nav.replace(smart, ""), /data-panel="smartvisualStudio"|data-panel="smartviewStudioV2"/, "no top-level studio tabs remain");
  assert.match(smart, /data-default-panel="smartvisualStudio"|data-tab-group="smart" data-default-panel="smartvisualStudio"/);
});

test("Master Admin: ShoutOut and Twilio / SendGrid pages live under Features, not at the top", () => {
  const nav = navHtml();
  assert.doesNotMatch(nav, /data-tab-group="shoutouts"|data-tab-group="twilio"/);
  const features = groupHtml("featuresServices");
  for (const id of ["shoutoutCompletedLog", "shoutoutRetention", "twilioSmsLogs", "twilioWhatsAppLogs", "twilioFeatureLogs", "twilioComplianceLogs", "twilio_sendgridMailLogs"]) {
    assert.match(features, new RegExp(`class="admin-l3tab" data-panel="${id}"`), `${id} sits under Features`);
    assert.match(html, new RegExp(`<section id="${id}"`), `${id} panel still exists`);
  }
  assert.match(features, /data-l3-target="shoutouts" data-default-panel="shoutoutCompletedLog"/);
  assert.match(features, /data-l3-target="twilio" data-default-panel="twilioSmsLogs"/);
});

test("Master Admin: no tab, page title, aria label or help text says Mgmt", () => {
  const visible = html.replace(/id="entityMgmtSos2faParking"|botdee-mgmt-subtabs|botDeeMgmtSubtabs/g, "").replace(/Club Admin → Template Mgmt/g, "");
  assert.doesNotMatch(visible, /Mgmt/);
  assert.doesNotMatch(app.replace(/__floqrBotDeeMgmtPage|FEATURES_MGMT_PANEL_IDS|AD_MGMT_PANEL_IDS|isEntityMgmtPanel|entityMgmtPanels|demoWorkerMgmt/g, ""), /"[^"\n]*Mgmt[^"\n]*"/);
  for (const key of ["master.featuresServices", "master.aiPortal", "master.demoEmployees", "master.shoutouts", "master.twilio"]) {
    const rows = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "([^"\\n]*)"`, "g"))].map(m => m[1]);
    assert.equal(rows.length, 11, `${key} in 11 languages`);
    rows.forEach(v => assert.doesNotMatch(v, /Mgmt|Management|Gestion\b|Verwaltung|Gestión|beheer|Управление|Gestione|Gestão|Διαχείριση|Zarządzanie|إدارة/i, `${key}: ${v}`));
  }
});

test("Master Admin tab script keeps the third row of pages open and highlighted", () => {
  assert.match(app, /admin-l3tab\[data-panel=/);
  assert.match(app, /data-l3-target/);
  assert.match(app, /twilio_sendgridMailLogs: "Features · Twilio \/ SendGrid · SendGrid Mail Logs"/);
});

test("Master Admin: Entities, Templates and Ads tabs drop the word Management", () => {
  const nav = navHtml();
  assert.match(nav, /data-i18n="master\.entityManagement">Entities<\/button>/);
  assert.match(nav, /data-i18n="master\.templates">Templates<\/button>/);
  assert.match(nav, /data-i18n="master\.adManagement">Ads<\/button>/);
  assert.doesNotMatch(nav.replace(/<[^>]+>/g, " "), /Management/, "no visible tab text says Management");
  for (const key of ["master.entityManagement", "master.templates", "master.adManagement"]) {
    const rows = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "([^"\\n]*)"`, "g"))].map(m => m[1]);
    assert.equal(rows.length, 11);
    rows.forEach(v => assert.doesNotMatch(v, /Management|Gestion|Verwaltung|Gestión|beheer|Управление|Gestione|Gestão|Διαχείριση|Zarządzanie|إدارة/i, `${key}: ${v}`));
  }
});
