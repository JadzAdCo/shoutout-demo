/* s3.5.004: two 15 Dec bug reports.
 *  1. "This mobile is already on a FLOQR account" for the patron's own number: a sign-in with no FLOQR profile
 *     counted as another owner, and the client then signed the patron out.
 *  2. ?start=search stuck after Back: the start instruction was never removed from the address. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("server: a sign-in with no FLOQR profile never blocks the phone", () => {
  const src = read("functions/account-unifier-functions.js");
  const fn = src.slice(src.indexOf("async function findPhoneOwners("), src.indexOf("async function countQuery("));
  assert.match(fn, /const snap = await systemCollection\("users"\)\.doc\(uid\)\.get\(\);\s*\/\/[^\n]*\n[^\n]*\n\s*if \(!snap\.exists\) continue;/);
  assert.match(fn, /mergedInto, 128\) === selfUid/, "merged accounts still don't block");
});

function loadUnifier(callableImpl) {
  const calls = {signOut: 0, replace: []};
  const window = {
    FLOQRI18n: {t: () => ""},
    location: {replace: href => calls.replace.push(href)},
    sessionStorage: {getItem: () => null, setItem() {}, removeItem() {}},
    firebase: {
      auth: () => ({signOut: async () => { calls.signOut += 1; }}),
      app: () => ({functions: () => ({httpsCallable: name => callableImpl(name)})})
    }
  };
  window.window = window;
  vm.createContext(window);
  vm.runInContext(read("floqr-account-unifier.js"), window);
  return {api: window.FLOQRAccountUnifier, calls};
}

test("client: phone already in use keeps the patron signed in and on the form", async () => {
  const err = Object.assign(new Error("in use"), {code: "functions/already-exists", details: {code: "phone_in_use"}});
  const {api, calls} = loadUnifier(() => async () => { throw err; });
  const status = {textContent: ""};
  const out = await api.claimRequiredPhone("+15555550100", status);
  assert.equal(out.ok, false);
  assert.equal(out.phoneInUse, true);
  assert.equal(calls.signOut, 0, "no sign-out");
  assert.deepEqual(calls.replace, [], "no redirect");
  assert.match(status.textContent, /already on a FLOQR account/);
});

test("client: a free phone still claims normally", async () => {
  const {api, calls} = loadUnifier(() => async () => ({data: {phoneE164: "+15555550100"}}));
  const out = await api.claimRequiredPhone("+15555550100", null);
  assert.deepEqual({...out}, {ok: true, phoneE164: "+15555550100"});
  assert.equal(calls.signOut, 0);
});

function loadNav(href) {
  const replaced = [];
  const shown = [];
  const loc = new URL(href);
  const window = {
    location: {href: loc.href, search: loc.search, pathname: loc.pathname, hash: loc.hash, replace() {}},
    history: {state: null, length: 2, replaceState: (_s, _t, url) => { replaced.push(url); window.location.href = new URL(url, window.location.href).href; }},
    document: {readyState: "complete", addEventListener() {}, querySelectorAll: () => [], getElementById: () => null},
    addEventListener() {},
    URL, URLSearchParams
  };
  window.window = window;
  vm.createContext(window);
  vm.runInContext(read("floqr-nav.js"), window);
  return {nav: window.FLOQRNav, replaced, shown, showPage: id => shown.push(id)};
}

test("nav: ?start=search opens Search once, then leaves the address without start", () => {
  const n = loadNav("https://jadzadco.github.io/shoutout-demo/?start=search&from=portal#top");
  n.nav.applyStartPage(n.showPage);
  assert.deepEqual(n.shown, ["categoryPage"]);
  assert.deepEqual(n.replaced, ["/shoutout-demo/?from=portal#top"], "only start is removed, with no new history entry");
});

test("nav: ?start=mingl and ?start=shoutout are cleared too; no start leaves history alone", () => {
  const m = loadNav("https://jadzadco.github.io/shoutout-demo/?start=mingl");
  m.nav.applyStartPage(m.showPage);
  assert.deepEqual(m.shown, ["minglLandingPage"]);
  assert.deepEqual(m.replaced, ["/shoutout-demo/"]);
  const s = loadNav("https://jadzadco.github.io/shoutout-demo/?start=shoutout");
  s.nav.applyStartPage(s.showPage);
  assert.deepEqual(s.replaced, ["/shoutout-demo/"]);
  const none = loadNav("https://jadzadco.github.io/shoutout-demo/?from=portal");
  none.nav.applyStartPage(none.showPage);
  assert.deepEqual([none.shown, none.replaced], [[], []]);
});

test("nav: a second applyStartPage on the same page (after sign-in) still honours ?start=mingl (#323 Bugbot)", () => {
  const n = loadNav("https://jadzadco.github.io/shoutout-demo/?start=mingl&from=mingl");
  n.nav.applyStartPage(n.showPage);
  n.nav.applyStartPage(n.showPage); // continueToMainCategories: showPage("categoryPage") then applyStartPage again
  assert.deepEqual(n.shown, ["minglLandingPage", "minglLandingPage"]);
  assert.deepEqual(n.replaced, ["/shoutout-demo/?from=mingl"], "the address is cleared once");
});
