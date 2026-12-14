/* s3.4.071 Features Mgmt → Patron Access: one switch per catalog feature, off for everyone except Super Admin,
   live and test alike; a save must carry every switch from settings that really loaded (Bugbot finding on #202). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const core = require("./feature-services-core");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

function loadClientGates() {
  const sandbox = {console, window: {}, document: {getElementById: () => null, querySelectorAll: () => []}};
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(read("feature-gates.js"), sandbox, {filename: "feature-gates.js"});
  return sandbox.window.FLOQRFeatureGates || sandbox.FLOQRFeatureGates;
}

function loadClientGatesWithViewer(betaFeatures) {
  const sandbox = {console, window: {}, document: {getElementById: () => null, querySelectorAll: () => []}};
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox.window;
  sandbox.FLOQRFeatureServices = {getViewer: () => ({betaFeatures})};
  sandbox.window.FLOQRFeatureServices = sandbox.FLOQRFeatureServices;
  vm.createContext(sandbox);
  vm.runInContext(read("feature-gates.js"), sandbox, {filename: "feature-gates.js"});
  return sandbox.window.FLOQRFeatureGates || sandbox.FLOQRFeatureGates;
}

test("website patronMayUse: a beta tester granted the feature passes a switch that is off", () => {
  const g = loadClientGatesWithViewer({mingl: 1});
  g.setCachedPatronGates({mingl: false, bartr: false});
  assert.equal(g.patronMayUse("mingl", null, null), true, "granted Mingl");
  assert.equal(g.patronMayUse("bartr", null, null), false, "not granted BartR");
});

test("every catalog feature has a switch, on by default", () => {
  assert.equal(core.PATRON_GATE_KEYS.length, core.FEATURE_KEYS.length);
  const gates = core.normalizePatronGates({});
  core.FEATURE_KEYS.forEach(key => assert.equal(gates[key], true, key));
});

test("normalize keeps legacy aliases but the canonical key wins", () => {
  assert.equal(core.normalizePatronGates({floqAi: false}).botDee, false);
  assert.equal(core.normalizePatronGates({floqAi: false, botDee: true}).botDee, true);
  assert.equal(core.normalizePatronGates({supRstar: false}).floqCast, false);
  assert.equal(core.normalizePatronGates({translate: false}).translate, false);
  assert.equal(Object.prototype.hasOwnProperty.call(core.normalizePatronGates({junk: false}), "junk"), false);
});

test("patronGateOpen: off for everyone except Super Admin and beta testers granted the feature", () => {
  assert.equal(core.patronGateOpen({translate: false}, "translate"), false);
  assert.equal(core.patronGateOpen({translate: false}, "translate", {superAdmin: true}), true);
  assert.equal(core.patronGateOpen({translate: false}, "translate", {betaGranted: true}), true);
  assert.equal(core.patronGateOpen({}, "vipReservations"), true);
  const tester = {isBetaTester: true, betaFeatures: {translate: 1}};
  assert.equal(core.patronGateOpen({translate: false}, "translate", {betaGranted: core.hasBetaGrant(tester, "translate")}), true);
  assert.equal(core.patronGateOpen({mingl: false}, "mingl", {betaGranted: core.hasBetaGrant(tester, "mingl")}), false, "a grant for another feature doesn't count");
});

test("website patronMayUse: switch off blocks a patron but not a tester granted that feature", () => {
  const g = loadClientGates();
  g.setCachedPatronGates({mingl: false});
  assert.equal(g.patronMayUse("mingl", null, null), false, "ordinary patron blocked");
  assert.equal(g.patronMayUse("bartr", null, null), true, "switch on");
});

test("a save must name every switch as a boolean", () => {
  assert.equal(core.validatePatronGateSave(null).ok, false);
  const partial = core.validatePatronGateSave({shoutOut: true});
  assert.equal(partial.ok, false);
  assert.ok(partial.missing.includes("translate"));
  const full = Object.fromEntries(core.PATRON_GATE_KEYS.map(k => [k, k !== "sinema"]));
  const ok = core.validatePatronGateSave({...full, extra: false});
  assert.equal(ok.ok, true);
  assert.equal(ok.gates.sinema, false);
  assert.equal("extra" in ok.gates, false);
});

test("website and server list the same switches", () => {
  const g = loadClientGates();
  assert.deepEqual(Array.from(g.PATRON_GATE_KEYS), Array.from(core.PATRON_GATE_KEYS));
  core.PATRON_GATE_KEYS.forEach(k => assert.ok(g.PATRON_GATE_LABELS[k], `label for ${k}`));
  assert.equal(g.normalizePatronGates({floqAi: false}).botDee, false);
});

test("a failed read leaves the switches unloaded, so Master Admin can't save defaults", async () => {
  const g = loadClientGates();
  const db = {collection: () => ({doc: () => ({get: async () => { throw new Error("offline"); }})})};
  await g.loadPatronGates(db);
  assert.equal(g.patronGatesLoaded(), false);
  assert.match(g.patronGatesError(), /offline/);
  const ok = {collection: () => ({doc: () => ({get: async () => ({exists: true, data: () => ({mingl: false, updatedAtMs: 42})})})})};
  await g.loadPatronGates(ok);
  assert.equal(g.patronGatesLoaded(), true);
  assert.equal(g.patronGatesUpdatedAtMs(), 42);
  assert.equal(g.getPatronGates().mingl, false);
});

test("server: save checks every switch and the loaded version; every feature callable honours the switch", () => {
  const gateFns = read("functions/feature-gate-functions.js");
  assert.match(gateFns, /featureCore\.validatePatronGateSave\(request\.data\?\.gates\)/);
  assert.match(gateFns, /loadedUpdatedAtMs/);
  assert.match(gateFns, /updatedAtMs: nowMs/);
  assert.match(gateFns, /featureCore\.patronGateOpen\(gates, featureKey\)/);
  assert.match(gateFns, /featureCore\.betaGrantsFrom\(beta\.data\(\)\)/, "assertPatronFeature lets granted testers through");
  const svc = read("functions/feature-services-functions.js");
  const fn = svc.slice(svc.indexOf("async function assertFeatureAccess("), svc.indexOf("function featureDoc("));
  assert.match(fn, /core\.patronGateOpen\(gates, key, \{betaGranted: core\.hasBetaGrant\(viewer, key\)\}\)/);
  assert.match(fn, /isServerAdminAuth\(auth\)/);
  assert.match(fn, /patronOpen && core\.canAccessFeature/);
});

test("Master Admin: Patron Access lives under Features Mgmt, once, and Save waits for a real load", () => {
  const html = read("master-admin.html");
  assert.match(html, /data-panel="featuresPatronAccess"/);
  const section = html.slice(html.indexOf('<section id="featuresPatronAccess"'), html.indexOf('<section id="featuresBetaTesting"'));
  assert.match(section, /id="globalPatronGatesForm"/);
  assert.match(section, /id="saveGlobalPatronGatesBtn"[^>]*disabled/);
  assert.equal((html.match(/id="saveGlobalPatronGatesBtn"/g) || []).length, 1, "one Save on the page");
  const em = read("entity-management.js");
  const save = em.slice(em.indexOf("async function saveGlobalPatronGates("), em.indexOf("function renderClubAdminUrlFilter("));
  assert.match(save, /patronGatesLoaded/);
  assert.match(save, /inputs\.length !== keys\.length/);
  assert.match(save, /loadedUpdatedAtMs/);
  const render = em.slice(em.indexOf("function renderGlobalPatronGates("), em.indexOf("async function openPatronAccess("));
  assert.match(render, /if \(!loaded\)/);
  assert.match(read("sos2fa.js"), /"featuresPatronAccess"/);
  assert.match(read("master-admin-app.js"), /"featuresPatronAccess"/);
  assert.match(read("master-admin-app.js"), /openPatronAccess/);
});
