"use strict";

// Sign-in hung when the address carried extra parts (Don, Dec 13 2026, "Authentication issues").
// These tests replay the exact URL shapes that hung.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const PAGES = "https://jadzadco.github.io/shoutout-demo/";

function loadShell(href, {framed = false} = {}) {
  const replaced = [];
  const url = new URL(href);
  const doc = {
    readyState: "loading",
    addEventListener() {},
    querySelector: () => null,
    body: {hasAttribute: () => false}
  };
  const win = {document: doc, FLOQRNav: {appVersion: "s3.4.042"}};
  win.self = win;
  win.top = framed ? {} : win;
  const location = {href, pathname: url.pathname, search: url.search, hash: url.hash, replace: next => replaced.push(next)};
  vm.runInNewContext(read("floqr-session-shell.js"), {window: win, document: doc, location, URL, URLSearchParams, setTimeout, clearTimeout, console});
  return {shell: win.FLOQRSessionShell, replaced};
}

/* Pages opened full screen with link hints that used to make the shell think it was inside an iframe. */
const TOP_LEVEL_WITH_HINTS = [
  `${PAGES}mingl-chat.html?from=portal`,
  `${PAGES}services.html?from=portal`,
  `${PAGES}commerce.html?from=portal`,
  `${PAGES}vip.html?from=portal`,
  `${PAGES}mingl-chat.html?room=mingl_abc&from=portal`,
  `${PAGES}staff-worksheet.html?embed=1&from=portal`,
  `${PAGES}sinema.html?embedded=1`,
  `${PAGES}floqr-oidc-authorize.html?response_type=code&client_id=floqmedia-spatial-studio&redirect_uri=https%3A%2F%2Fstudio.floqmedia.com%2Fauth%2Fcallback&scope=openid&state=s1&nonce=n1&code_challenge=c1&code_challenge_method=S256&from=portal`
];

test("top-level pages with from=portal or embed=1 still hand off to sign-in and come back", () => {
  TOP_LEVEL_WITH_HINTS.forEach(href => {
    const {shell, replaced} = loadShell(href);
    assert.equal(shell.isEmbedded(), false, href);
    assert.equal(shell.redirectToLogin(), true, `${href} must reach sign-in instead of waiting for a parent page`);
    const next = new URL(replaced[0], href);
    assert.equal(next.pathname, "/shoutout-demo/");
    assert.equal(next.searchParams.get("profileRequired"), "sign-in");
    const back = new URL(next.searchParams.get("returnTo"), href);
    const original = new URL(href);
    assert.equal(back.pathname, original.pathname, "returnTo opens the same page");
    original.searchParams.forEach((value, key) => {
      assert.equal(back.searchParams.get(key), value, `returnTo keeps ${key}`);
    });
  });
});

test("signed-in pages with from=portal are not treated as a blocked popup", () => {
  // Si-nema and the Studio authorize page return early from onUser when popupBlocked() is true.
  TOP_LEVEL_WITH_HINTS.forEach(href => {
    assert.equal(loadShell(href).shell.popupBlocked(), false, href);
  });
  const framed = loadShell(`${PAGES}staff-worksheet.html?embed=1&from=portal`, {framed: true});
  assert.equal(framed.shell.isEmbedded(), true, "a real iframe is still embedded");
  assert.equal(framed.shell.redirectToLogin(), false, "a real iframe never navigates itself to sign-in");
  assert.equal(framed.shell.popupBlocked(), true);
});

test("the sign-in page itself never redirects, whatever extra parts it carries", () => {
  [
    `${PAGES}?profileRequired=sign-in&returnTo=sinema.html%3Ffrom%3Dsearch`,
    `${PAGES}?profileRequired=sign-in&returnTo=mingl-chat.html%3Ffrom%3Dportal`,
    `${PAGES}index.html?profileRequired=create-profile&returnTo=services.html%3Ffrom%3Dportal`,
    `${PAGES}?authRequired=sign-in&returnTo=commerce.html`,
    `${PAGES}?profileRequired=sign-in&phoneInUse=1`
  ].forEach(href => {
    assert.equal(loadShell(href).shell.redirectToLogin(), false, href);
  });
});

/* patron-app.js return handling, loaded on its own with a fake browser. */
function loadReturnHelpers(href, {storage = new Map(), now = () => 1_000_000} = {}) {
  const src = read("patron-app.js");
  const start = src.indexOf("  function safeReturnTo(");
  const end = src.indexOf("  async function userLocationContext(");
  assert.ok(start > 0 && end > start, "return helpers sit between safeReturnTo and userLocationContext");
  const status = [];
  const sessionStorage = {
    getItem: key => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key)
  };
  const url = new URL(href);
  const sandbox = {
    URL,
    console: {warn() {}, log() {}},
    sessionStorage,
    window: {location: {href, origin: url.origin, pathname: url.pathname}},
    Date: {now},
    JSON,
    Number,
    String,
    Array,
    setStatus: msg => status.push(msg),
    tt: (key, vars, fallback) => fallback,
    qs: (name, fallback) => url.searchParams.get(name) || fallback,
    // s3.4.069: profileStepRequired uses the shared rule through profileAlreadySaved (defined later in patron-app.js).
    profileAlreadySaved: profile => require("../floqr-profile-status.js").isComplete(profile)
  };
  const body = `${src.slice(start, end)}
  let pendingReturnTo = qs("returnTo", "");
  globalThis.api = {safeReturnTo, takeReturnUrl, profileStepRequired, setPending: v => { pendingReturnTo = v; }, pending: () => pendingReturnTo};`;
  vm.runInNewContext(body, sandbox, {filename: "patron-app.js (return helpers)"});
  return {api: sandbox.api, status, storage};
}

test("the URL in the screenshot returns once, and a page that keeps bouncing back stops the loop", () => {
  const href = `${PAGES}?profileRequired=sign-in&returnTo=${encodeURIComponent("mingl-chat.html?from=portal")}`;
  const storage = new Map();
  let clock = 1_000_000;
  const now = () => clock;

  const first = loadReturnHelpers(href, {storage, now});
  assert.equal(first.api.takeReturnUrl(), `${PAGES}mingl-chat.html?from=portal`);
  assert.equal(first.api.pending(), "", "returnTo is used once per page load");

  clock += 3_000;
  const second = loadReturnHelpers(href, {storage, now});
  assert.equal(second.api.takeReturnUrl(), `${PAGES}mingl-chat.html?from=portal`);

  clock += 3_000;
  const third = loadReturnHelpers(href, {storage, now});
  assert.equal(third.api.takeReturnUrl(), "", "a third bounce in a minute stays on Search");
  assert.match(third.status.join(" "), /kept sending you back to sign-in/);

  clock += 61_000;
  const later = loadReturnHelpers(href, {storage, now});
  assert.equal(later.api.takeReturnUrl(), `${PAGES}mingl-chat.html?from=portal`, "a minute later the return works again");
});

test("returnTo stays same-origin and inside the app", () => {
  const {api} = loadReturnHelpers(`${PAGES}?profileRequired=sign-in`);
  assert.equal(api.safeReturnTo("https://evil.example/x"), "");
  assert.equal(api.safeReturnTo("//evil.example/x"), "");
  assert.equal(api.safeReturnTo("/other-repo/page.html"), "");
  assert.equal(api.safeReturnTo("display.html?screen=1"), "");
  assert.equal(api.safeReturnTo("sinema.html?from=search&v=s3.4.0"), `${PAGES}sinema.html?from=search`);
});

test("profileRequired=create-profile uses the same rule as profile-access-guard.js", () => {
  const href = `${PAGES}?profileRequired=create-profile&returnTo=${encodeURIComponent("services.html?from=portal")}`;
  const {api} = loadReturnHelpers(href);
  // s3.4.069: Search and the guard share FLOQRProfileStatus.isComplete. A saved handle counts as done in both,
  // so Profile & Settings no longer sends a patron with an older profile back to "Create your profile".
  assert.equal(api.profileStepRequired({floqrHandle: "don"}), false, "a saved handle is a finished profile on both pages");
  assert.equal(api.profileStepRequired({profileCompleted: "true", username: "don"}), false);
  assert.equal(api.profileStepRequired({profileCompleted: true}), false);
  assert.equal(api.profileStepRequired({}), true);
  assert.equal(api.profileStepRequired(null), true);
  assert.match(read("profile-access-guard.js"), /FLOQRProfileStatus\.isComplete/, "guard uses the shared rule");

  const signIn = loadReturnHelpers(`${PAGES}?profileRequired=sign-in&returnTo=services.html`);
  assert.equal(signIn.api.profileStepRequired({floqrHandle: "don"}), false, "plain sign-in keeps the lenient profile rule");
});

test("after sign-in the return happens before Search loads venues, events and templates", () => {
  const src = read("patron-app.js");
  const start = src.indexOf("  async function afterLogin()");
  const body = src.slice(start, src.indexOf("\n  }\n", start));
  const early = body.indexOf("takeReturnUrl()");
  const catalog = body.lastIndexOf("await loadSearchCatalog()");
  assert.ok(early > 0, "afterLogin returns early to returnTo");
  assert.ok(catalog > early, "the Search catalog loads only when there is nowhere to return to");
  assert.ok(body.indexOf("getUserProfile()") < early, "profile checks still run first");
  assert.match(body, /window\.location\.replace\(earlyReturn\)/, "replace, so Back does not land on sign-in again");
  assert.ok(body.indexOf("FLOQRI18n?.init?.(profile)") < early, "saved language is applied before returning");
  assert.ok(body.indexOf("hydrateFromProfile") < early, "saved Site Chrome is applied before returning");
  assert.match(body, /prefillSignupFromSavedProfile\(profile\)/, "a half-saved profile keeps its handle on the form");
});

test("different pages or rooms are separate return targets for the loop guard", () => {
  const storage = new Map();
  let clock = 5_000_000;
  const now = () => clock;
  ["room=A", "room=B", "room=C"].forEach(room => {
    const href = `${PAGES}?profileRequired=sign-in&returnTo=${encodeURIComponent(`mingl-chat.html?${room}&from=portal`)}`;
    const {api} = loadReturnHelpers(href, {storage, now});
    assert.equal(api.takeReturnUrl(), `${PAGES}mingl-chat.html?${room}&from=portal`, room);
    clock += 1_000;
  });
});
