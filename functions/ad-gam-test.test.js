/* Google Ad Manager test slot (staff only): switch rules, staff-only config, consent before Google loads, wiring. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const core = require("./ad-gam-test-core");
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

test("switch: off by default; on needs a surface, a valid ad unit and a reason", () => {
  assert.deepEqual(core.normalizeSettings({}), { enabled: false, surfaces: [], adUnitPath: core.SAMPLE_AD_UNIT, size: [300, 250] });
  assert.equal(core.normalizeSettings({ enabled: true, surfaces: [] }).enabled, false);
  const fields = (r) => r.errors.map((e) => `${e.field}:${e.code}`).sort();
  assert.deepEqual(fields(core.validateSettings({})), ["adUnitPath:required", "enabled:required", "reason:required"]);
  assert.deepEqual(fields(core.validateSettings({ enabled: true, surfaces: [], adUnitPath: core.SAMPLE_AD_UNIT, reason: "staff test run" })), ["surfaces:required"]);
  assert.deepEqual(fields(core.validateSettings({ enabled: true, surfaces: ["search"], adUnitPath: "javascript:alert(1)", reason: "staff test run" })), ["adUnitPath:invalid"]);
  assert.deepEqual(fields(core.validateSettings({ enabled: true, surfaces: ["search"], adUnitPath: core.SAMPLE_AD_UNIT, reason: "short" })), ["reason:too_short"]);
  assert.ok(core.validateSettings({ enabled: true, surfaces: ["search", "shoutout"], adUnitPath: "/1234567/floqr/splash", reason: "Staff test of GPT" }).ok);
  assert.ok(core.AD_UNIT_RE.test(core.SAMPLE_AD_UNIT));
});

test("config: patrons always get { enabled: false }; staff get the slot only while it is on", () => {
  const on = { enabled: true, surfaces: ["search"], adUnitPath: core.SAMPLE_AD_UNIT };
  assert.deepEqual(core.configFor(on, { isStaff: false }), { enabled: false });
  assert.deepEqual(core.configFor({ ...on, enabled: false }, { isStaff: true }), { enabled: false });
  const staff = core.configFor(on, { isStaff: true });
  assert.equal(staff.enabled, true);
  assert.deepEqual(staff.surfaces, ["search"]);
  const answer = core.configResponse(on, { isStaff: true });
  assert.ok(Array.isArray(answer.surfaces), "the enabled surfaces stay a list next to the panel's catalog");
  assert.ok(answer.surfaceCatalog.search && answer.settings.enabled);
  assert.deepEqual(core.configResponse(on, { isStaff: false }), { enabled: false });
  assert.equal(staff.adUnitPath, core.SAMPLE_AD_UNIT);
  assert.equal(core.surfaceForSlot("events"), "search");
  assert.equal(core.surfaceForSlot("shoutout"), "shoutout");
  assert.equal(core.surfaceForSlot("mingl"), "");
});

test("wiring: callables, deploy tag, rules, classification, panel, privacy page in 11 languages", () => {
  const fns = read("ad-gam-test-functions.js");
  for (const name of ["adGamTestConfig", "adGamTestSet"]) {
    assert.match(fns, new RegExp(`exports\\.${name} = onCall`));
    assert.match(read("index.js"), new RegExp(`${name}: require\\("\\./ad-gam-test-functions"\\)`));
    assert.match(read("../.github/workflows/functions-ci.yml"), new RegExp(name));
  }
  const set = fns.split("exports.adGamTestSet = ")[1];
  assert.match(set, /requireAdmin\(request\)/);
  assert.match(set, /assertSos2faSession\(request\)/);
  assert.match(set, /adGamTest\.set/);
  assert.match(set, /expireAt/);
  assert.ok(require("./retention-settings-core").TTL_GROUPS.some((g) => g.group === "adGamSettings"));
  assert.match(fns.split("exports.adGamTestConfig = ")[1].split("exports.")[0], /isServerAdminAuth\(request\.auth\)/);
  assert.doesNotMatch(fns, /email/i);
  assert.match(read("../.github/workflows/functions-ci.yml"), /firebase-deploy-gam-test/);
  assert.match(read("../firestore.rules"), /match \/adGamSettings\/\{id\} \{\s*allow read, write: if false;/);
  assert.match(read("data-classification-core.js"), /\["adGamSettings", "master"/);
  assert.match(read("../master-ad-management.js"), /"adGamTestSet"/);
  assert.match(read("../master-ad-management.js"), /"adGamTestConfig"/);
  for (const page of ["../index.html", "../master-admin.html"]) {
    const html = read(page);
    assert.ok(html.indexOf("./floqr-gam-test.js?v=") > 0, page);
  }
  const app = read("../patron-app.js");
  const splash = app.split("function renderSplashAd(")[1].split("\n  function ")[0];
  assert.ok(splash.indexOf("FLOQRGamTest") < splash.indexOf("FLOQRDoohFeed"), "GAM test comes before the DOOH feed");
  assert.match(app, /window\.FLOQRGamTest\?\.reset\?\.\(\)/);
  assert.match(app, /window\.FLOQRGamTest\?\.refresh\?\.\(\)/);
  assert.match(read("../privacy.html"), /data-i18n="pg\.privacy\.gamTestProcessor"/);
  assert.equal(read("../floqr-i18n.js").split('"pg.privacy.gamTestProcessor":').length - 1, 11);
  assert.equal(read("../floqr-i18n.js").split('"ad.splash.gamConsentBody":').length - 1, 11);
  assert.match(read("../docs/RECORD-OF-PROCESSING.md"), /### A8\. Google Ad Manager test slot/);
  assert.ok(fs.existsSync(path.join(__dirname, "../docs/adr/0006-gam-test-slot.md")));
});

/* The app module in a sandbox with stubbed Firebase, storage and DOM. */
function loadModule({ config, signedIn = true } = {}) {
  const calls = [];
  const scripts = [];
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const auth = { currentUser: signedIn ? { uid: "staff1" } : null };
  const firebase = {
    auth: () => auth,
    app: () => ({ functions: () => ({ httpsCallable: (name) => async (data) => { calls.push({ name, data }); return { data: config }; } }) })
  };
  const document = { head: { appendChild: (el) => scripts.push(el) }, createElement: () => ({}), getElementById: () => null, querySelector: () => null };
  const sandbox = { firebase, document, localStorage: mem(), sessionStorage: mem(), Date, Promise, JSON, console };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "floqr-gam-test.js"), "utf8"), sandbox);
  return { gam: sandbox.FLOQRGamTest, calls, scripts, auth, sandbox };
}

const PACKAGED = { title: "demo", image: "./images/demo.png", packaged: true, paid: false };
const REAL = { title: "venue", image: "https://cdn.example/v.png", packaged: false, paid: false };
// The real callable answer for staff, so the module is tested against what the server sends.
const ON = JSON.parse(JSON.stringify(core.configResponse({ enabled: true, surfaces: ["search", "shoutout"], adUnitPath: "/6355419/Travel" }, { isStaff: true })));

test("app module: staff see the slot in place of the packaged demo; consent comes first; real ads win", async () => {
  const { gam, calls, scripts } = loadModule({ config: ON });
  assert.equal(gam.chooseSplashAd(PACKAGED, "clubs"), null, "nothing before the config is read");
  await gam.refresh();
  assert.ok(calls.length >= 1, "the first splash also asks for the config");
  assert.ok(calls.every((c) => JSON.stringify(c.data) === "{}"), "the app sends no user data");
  assert.equal(gam.chooseSplashAd(REAL, "clubs"), null, "a real campaign wins");
  const ad = gam.chooseSplashAd(PACKAGED, "shoutout");
  assert.equal(ad.gamTest, true);
  assert.equal(ad.needsConsent, true, "consent is asked before Google loads");
  assert.equal(scripts.length, 0, "Google's script is not loaded by choosing the slot");
  assert.equal(gam.chooseSplashAd(PACKAGED, "rydr"), null, "other splashes are untouched");
  gam.setConsent("not_now");
  assert.equal(gam.chooseSplashAd(PACKAGED, "clubs"), null, "Not now holds for the session");
  gam.setConsent("allow");
  assert.equal(gam.consentGiven(), true);
  assert.equal(gam.chooseSplashAd(PACKAGED, "clubs").needsConsent, false);
  gam.setConsent("withdraw");
  assert.equal(gam.consentGiven(), false);
});

test("app module: patrons (server says off), signed-out users and bad ad units get nothing", async () => {
  const patron = loadModule({ config: core.configResponse({ enabled: true, surfaces: ["search"], adUnitPath: "/6355419/Travel" }, { isStaff: false }) });
  await patron.gam.refresh();
  assert.equal(patron.gam.chooseSplashAd(PACKAGED, "clubs"), null);
  const out = loadModule({ config: ON, signedIn: false });
  await out.gam.refresh();
  assert.equal(out.calls.length, 0);
  const bad = loadModule({ config: { ...ON, adUnitPath: "https://evil.example/x" } });
  await bad.gam.refresh();
  assert.equal(bad.gam.chooseSplashAd(PACKAGED, "clubs"), null);
  const gone = loadModule({ config: ON });
  await gone.gam.refresh();
  gone.gam.reset();
  assert.equal(gone.gam.chooseSplashAd(PACKAGED, "clubs"), null, "sign-out drops the slot");
});

test("confirmations: every ad switch save and the consent buttons show a Saved line and grey out for 3 seconds", () => {
  const ui = read("../master-ad-management.js");
  assert.match(ui, /const CONFIRM_MS = 3000;/);
  assert.match(ui, /function confirmSaved\(/);
  for (const selector of ["[data-gam-consent]", "[data-gam-save]"]) assert.ok(ui.includes(`selector: "${selector}"`), selector);
  assert.match(ui, /confirmSaved\(box, "\[data-dooh-feed-save\]", saved\)/);
  assert.match(ui, /role", "status"/, "screen readers hear the confirmation");
  const app = read("../floqr-gam-test.js");
  assert.match(app, /ad\.splash\.gamAllowed/);
  assert.equal(read("../floqr-i18n.js").split('"ad.splash.gamAllowed":').length - 1, 11);
});
