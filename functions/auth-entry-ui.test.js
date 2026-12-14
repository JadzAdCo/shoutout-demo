"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const readReleaseFile = relativePath => fs.readFileSync(path.resolve(__dirname, "..", relativePath), "utf8");

test("Welcome OAuth prefers popup on every device (GitHub Pages redirect is unreliable)", () => {
  const app = readReleaseFile("patron-app.js");
  assert.match(app, /Prefer popup from the user tap on every device/);
  assert.match(app, /AUTH_REDIRECT_PENDING_KEY/);
  assert.match(app, /AUTH_PREFER_POPUP_KEY/);
  assert.match(app, /signInProviderRedirect/);
  assert.match(app, /signInWithPopup\(provider\)/);
  // Must NOT redirect-first on mobile (s3.2.35 regression on GitHub Pages + ITP).
  assert.doesNotMatch(app, /oauthPopupsUnreliable/);
  assert.doesNotMatch(app, /if \(oauthPopupsUnreliable\(\)\)/);
  // popup-closed must set cancel copy via oauthAuthErrorMessage — not kick off redirect.
  assert.match(app, /code === "auth\/popup-closed-by-user"[\s\S]{0,180}setStatus\(oauthAuthErrorMessage/);
  assert.match(app, /was cancelled\. Tap Continue with/);
  // User-facing status string must not be minted (comment may mention the old bug).
  assert.doesNotMatch(app, /setStatus\(`\$\{label\} popup closed or blocked\. Redirecting/);
  assert.doesNotMatch(app, /\$\{label\} popup was blocked\. Trying full-page sign-in/);
  // After a failed redirect, next attempt prefers popup + clearer copy.
  assert.match(app, /full-page sign-in could not finish on this browser/);
  assert.match(app, /allow the popup, or use Email \/ SMS OTP/);
});

test("email sign-in matches the Facebook color and exposes a selected confirmation", () => {
  const html = readReleaseFile("index.html");
  const css = readReleaseFile("styles.css");
  const app = readReleaseFile("patron-app.js");

  assert.match(html, /id="showEmailOtpBtn"[^>]+aria-controls="emailOtpPanel"[^>]+aria-expanded="false"[^>]+aria-pressed="false"/);
  assert.match(css, /\.signin\.email\{background:#1877f2;color:#fff;border-color:#62eaff\}/);
  assert.match(css, /\.signin\.email\.email-selected/);
  assert.match(css, /\.signin\.email\.email-selected::before\{content:"✓"/);
  assert.match(app, /button\.classList\.toggle\("email-selected", willOpen\)/);
  assert.match(app, /button\.textContent = willOpen \? L\("pa\.emailSignInSelected", "Email sign-in selected"\) : L\("pa\.continueWithYourOwnEmail", "Continue with your own Email"\)/);
});

test("email verification explicitly prompts for the eight-character code", () => {
  const html = readReleaseFile("index.html");
  assert.match(html, /<label[^>]*>Enter 8-character code\s*<input id="emailOtpCode" maxlength="8"/);
  assert.match(html, /<label data-i18n="pg\.index\.enter8CharacterCode">/);
  assert.match(html, /id="emailOtpStatus"[^>]+aria-live="polite"/);
});

test("satellite pages inherit FLOQR session via FLOQRSessionShell", () => {
  const pages = [
    "staff-worksheet.html",
    "scheduling.html",
    "role-request.html",
    "commerce.html",
    "guest-list.html",
    "mingl-chat.html",
    "mingl-gist.html",
    "services.html",
    "promoter-admin.html",
    "pickup.html",
    "payment-return.html",
    "floqcast-search.html",
    "floqcast-preview.html",
    "sinema.html",
    "floqr-oidc-authorize.html"
  ];
  for (const file of pages) {
    const html = readReleaseFile(file);
    assert.match(html, /floqr-session-shell\.js/, `${file} must load floqr-session-shell.js`);
    assert.match(html, /data-floqr-auth-chrome/, `${file} must mark auth chrome`);
  }
  const apps = [
    "staff-worksheet.js",
    "scheduling-portal.js",
    "role-request-app.js",
    "commerce-app.js",
    "guest-list-app.js",
    "mingl-chat-app.js",
    "mingl-gist-app.js",
    "services-app.js",
    "promoter-admin-app.js",
    "pickup-app.js",
    "payment-return-app.js",
    "floqcast-search.js",
    "floqcast-preview.js",
    "sinema-app.js",
    "floqr-oidc-authorize.js"
  ];
  for (const file of apps) {
    const js = readReleaseFile(file);
    assert.match(js, /FLOQRSessionShell/, `${file} must bind FLOQRSessionShell`);
    assert.match(js, /popupBlocked/, `${file} must block iframe Google popups`);
  }
  const payment = readReleaseFile("payment-return-app.js");
  assert.doesNotMatch(payment, /if \(!user\)[\s\S]{0,240}signInWithPopup/);
  const preview = readReleaseFile("floqcast-preview.js");
  assert.doesNotMatch(preview, /if \(!user\)[\s\S]{0,280}signInWithPopup/);
});

test("main message typing preserves spaces instead of live-fitting on every keystroke", () => {
  const app = readReleaseFile("patron-app.js");
  const html = readReleaseFile("index.html");

  assert.match(app, /function clampMainTextWhileTyping/);
  assert.match(app, /Live typing must NOT run fitTemplateText/);
  assert.match(app, /clampMainTextWhileTyping\(event\.currentTarget\.value\)/);
  assert.match(app, /addEventListener\("blur"/);
  assert.doesNotMatch(
    app,
    /byId\("mainText"\)\?\.addEventListener\("input", event => \{ const fitted = fitTemplateText\(event\.currentTarget\.value, "main"\)/
  );
  assert.match(html, /patron-app\.js\?v=s3\.\d+\.\d+/);
});

test("venue admin portal URLs come from FLOQRNav and carry no version (page links never carry ?v=)", () => {
  const vm = require("node:vm");
  const navSource = readReleaseFile("floqr-nav.js");
  assert.match(navSource, /const APP_V = "s3\.\d+\.\d+"/);
  assert.match(navSource, /adminPortalUrl/);
  assert.match(navSource, /Page links never carry \?v=/);

  const entity = readReleaseFile("entity-management.js");
  assert.match(entity, /adminPortalUrl/);
  assert.doesNotMatch(entity, /masterAdminUrl[\s\S]{0,420}v=29\.09\./);

  const master = readReleaseFile("master-admin-app.js");
  assert.match(master, /FLOQRNav\?\.adminPortalUrl/);
  assert.doesNotMatch(master, /CURRENT_VERSION = "29\.09\./);

  const html = readReleaseFile("master-admin.html");
  assert.match(html, /floqr-nav\.js\?v=s3\.\d+\.\d+/);
  assert.match(html, /help-venue-links/);

  const sandbox = {
    window: {},
    location: { href: "https://jadzadco.github.io/shoutout-demo/master-admin.html?v=29.09.22" },
    URL,
    URLSearchParams,
    addEventListener() {}
  };
  sandbox.global = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(navSource, sandbox);
  const href = sandbox.FLOQRNav.adminPortalUrl("zebbies-garden-washington-dc");
  assert.match(href, /admin\.html/);
  assert.match(href, /location=zebbies-garden-washington-dc/);
  assert.doesNotMatch(href, /[?&]v=/);
  assert.match(href, /from=master/);
});

test("SOS2FA request UI is channel-neutral and puts status below the request button", () => {
  const html = readReleaseFile("master-admin.html");
  const sendIdx = html.indexOf("id=\"sos2faSendBtn\"");
  const statusIdx = html.indexOf("id=\"sos2faStatus\"");
  const codeIdx = html.indexOf("id=\"sos2faCode\"");
  assert.ok(sendIdx > 0 && statusIdx > sendIdx, "status must sit below Request SOS2FA Code");
  assert.ok(codeIdx > statusIdx, "code field must sit below status");
  assert.match(html, />Request SOS2FA Code</);
  assert.doesNotMatch(html, /Request SOS2FA Code via SMS/);
  assert.match(html, />Enter SOS2FA Code:</);
  assert.doesNotMatch(html, /SOS2FA SMS code/);
  assert.match(html, /sos2fa-code-row/);
  assert.match(html, /help-sos2fa-entity-mgmt/);
  assert.match(html, /help-sos2fa-request-channels/);
  assert.match(html, /Request is sent using your general Notifications settings/);
  assert.doesNotMatch(html, /sos2faPhoneHint/);
  const css = readReleaseFile("admin.css");
  assert.match(css, /\.sos2fa-code-row\{display:flex/);
  const js = readReleaseFile("sos2fa.js");
  assert.match(js, /data\.notes \|\| data\.delivery/);
  assert.doesNotMatch(js, /Request SOS2FA Code via SMS/);
  assert.doesNotMatch(js, /Sign in required\./);
  assert.doesNotMatch(js, /Email and SMS notification settings/);
});

test("Master Admin global back stays on NIC, not patron Search", () => {
  const vm = require("node:vm");
  const html = readReleaseFile("master-admin.html");
  const backIdx = html.indexOf('id="floqrGlobalBack"');
  assert.ok(backIdx > 0, "master-admin.html must define floqrGlobalBack");
  const backTag = html.slice(backIdx, backIdx + 280);
  assert.doesNotMatch(backTag, /data-from\s*=\s*["']search["']/i, "NIC back must not use data-from=search");

  const navSource = readReleaseFile("floqr-nav.js");
  const sandbox = {
    window: {},
    document: { getElementById() { return null; } },
    location: {
      href: "https://example.test/master-admin.html?from=search#entityManagement",
      hash: "#entityManagement",
      pathname: "/master-admin.html"
    },
    URL,
    URLSearchParams,
    addEventListener() {}
  };
  sandbox.global = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(navSource, sandbox);

  const target = sandbox.FLOQRNav.resolveBack("search");
  assert.match(target.href, /master-admin\.html/);
  assert.match(target.href, /#networkDashboard/);
  assert.doesNotMatch(target.href, /start=search/);
  assert.doesNotMatch(target.href, /\?\s*$/);
  assert.match(target.label, /Network Intelligence Center/);

  const searchFallback = sandbox.FLOQRNav.resolveBack("search");
  assert.notEqual(
    searchFallback.href,
    sandbox.FLOQRNav.searchHome(),
    "master-admin resolveBack must not fall through to searchHome"
  );
});

test("Master Admin Entity Management defaults to Manage Entities and resumes deep links after auth", () => {
  const html = readReleaseFile("master-admin.html");
  assert.match(html, /data-tab-group="entityManagement"[^>]*data-default-panel="entityManagement"/);
  const subtabs = html.slice(html.indexOf('id="entityManagementSubtabs"'), html.indexOf('id="securitySubtabs"'));
  assert.ok(subtabs.indexOf('data-panel="entityManagement"') < subtabs.indexOf('data-panel="clubAdminUrls"'), "Manage Entities must be first Entity Management subtab");
  const app = readReleaseFile("master-admin-app.js");
  assert.match(app, /floqr_master_admin_deeplink/);
  assert.match(app, /resumeDeepLinkPanel/);
  assert.match(app, /rememberMasterDeepLink/);
  assert.match(app, /groupDefaultPanel/);
  assert.match(app, /Sign in to open/);
  assert.match(app, /ENTITY_MGMT_PANEL_IDS/);
});

test("App language chrome keys cover portal tabs and language settings radios", () => {
  const i18n = readReleaseFile("floqr-i18n.js");
  ["lang.suggestionsOnly", "lang.approvalRequired", "lang.autoFixMinor", "nav.overview", "nav.myProfile", "lang.webappLanguage", "lang.languageSaved", "lang.aiGrammar", "lang.draftPrivacy", "profile.menu.adminPatronHint", "profile.menu.adminPatronHold", "nav.backToWelcome", "profile.menu.memberLevel"].forEach(key => {
    assert.match(i18n, new RegExp(`"${key}"`));
  });
  assert.match(i18n, /"cat.beachClubs": "Clubs de plage"/);
  assert.match(i18n, /"cat.clubs": "Boîtes de nuit"/);
  const portal = readReleaseFile("patron-portal.html");
  assert.match(portal, /data-i18n="lang.suggestionsOnly"/);
  assert.match(portal, /data-i18n="nav.overview"/);
  assert.match(portal, /data-i18n="lang.webappLanguage"/);
  assert.match(portal, /data-i18n="lang.testHint"/);
  const index = readReleaseFile("index.html");
  assert.match(index, /data-i18n-placeholder="cat.botdeePlaceholder"/);
  assert.match(index, /placeholder="Search for Clubs, Lounge, Events, etc\."/);
  assert.match(index, /data-i18n="nav.backShort"/);
  assert.doesNotMatch(index, /data-i18n="cat.botdeeWelcome"/);
  assert.match(index, /help-attach\.js\?v=s3\./);
  const helpAttach = readReleaseFile("help-attach.js");
  assert.match(helpAttach, /function glueOrphanPopouts/);
  assert.match(helpAttach, /justify-content:flex-start !important/);
  const patronApp = readReleaseFile("patron-app.js");
  assert.match(patronApp, /const host = byId\("userDropdown"\)/);
  assert.match(patronApp, /portal\.title/);
  assert.doesNotMatch(patronApp, /portalLink\.textContent = "My Profile and Settings"/);
  assert.match(readReleaseFile("styles.css"), /user-menu > \[data-patron-menu\]/);
  const admin = readReleaseFile("admin.html");
  assert.match(admin, /floqr-i18n\.js\?v=s3\./);
  assert.match(admin, /data-i18n="admin.dashboard"/);
  assert.match(admin, /data-floqr-help-id="help-venue-command-center"/);
  assert.match(admin, /class="help-label-text"[^>]*data-i18n="admin.venueCommand"/);
  assert.doesNotMatch(admin, /FLOQR Club Admin/);
  assert.doesNotMatch(admin, /data-i18n="admin.locationView"/);
  assert.doesNotMatch(admin, /data-i18n="admin.subtitle"/);
  const portalApp = readReleaseFile("patron-portal-app.js");
  assert.match(portalApp, /lang\.aiGrammar/);
  assert.match(portalApp, /floqr:ui-language/);
  assert.match(portalApp, /showFeatureOrdersPane/);
  assert.match(portalApp, /isPendingShoutout/);
  assert.match(portalApp, /isSavedShoutout/);
  assert.match(portalApp, /applyShoutoutHistoryRetention/);
  assert.match(portalApp, /_recoveredFromOrder/);
  assert.match(portalApp, /patronShoutoutArchives/);
  const portalTabs = readReleaseFile("floqr-portal-tabs.js");
  assert.match(portalTabs, /shoutouts\s*:\s*["']portalFeatureOrders["']/);
  assert.match(portalTabs, /templates\s*:\s*["']portalFeatureOrders["']/);
});

test("club approve keeps shoutout docs for Completed history", () => {
  const adminApp = readReleaseFile("admin-app.js");
  assert.match(adminApp, /status:\s*["']approved["']/);
  assert.match(adminApp, /Keep the shoutout document so My ShoutOuts/);
  assert.doesNotMatch(adminApp, /await db\.collection\(["']shoutouts["']\)\.doc\(id\)\.delete\(\)/);
  const messaging = readReleaseFile("functions/messaging-functions.js");
  assert.match(messaging, /Keep shoutout for patron Completed history/);
  assert.doesNotMatch(messaging, /await doc\.ref\.delete\(\)/);
});

test("paid receipt deep links open My ShoutOuts in the patron portal", () => {
  const receipt = readReleaseFile("functions/receipt-delivery.js");
  assert.match(receipt, /patron-portal\.html\?tab=shoutouts/);
  assert.match(receipt, /deliverServiceReceipt/);
  const paymentReturn = readReleaseFile("payment-return.html");
  assert.match(paymentReturn, /patron-portal\.html\?tab=shoutouts/);
  const portal = readReleaseFile("patron-portal.html");
  assert.match(portal, /id="portalFeatureOrders"/);
  assert.match(portal, /data-panel="portalFeatureOrders"/);
  assert.match(portal, /id="foShoutoutsPane"/);
  assert.match(portal, /id="shoutoutSubtabs"/);
  assert.match(portal, /data-so-pane="shoutoutSavedPane"/);
  assert.match(portal, /data-so-pane="shoutoutPendingPane"/);
  assert.match(portal, /data-so-pane="shoutoutCompletedPane"/);
  assert.match(portal, /data-so-pane="shoutoutTemplatesPane"/);
  assert.doesNotMatch(portal, /data-panel="portalTemplateVariants"/);
});

test("production pages load floqr-i18n and the profile status card is translated", () => {
  const pages = [
    "index.html",
    "patron-portal.html",
    "admin.html",
    "master-admin.html",
    "commerce.html",
    "guest-list.html",
    "mingl-chat.html",
    "mingl-gist.html",
    "pickup.html",
    "role-request.html",
    "staff-worksheet.html",
    "services.html",
    "promoter-admin.html",
    "scheduling.html",
    "club-profile.html",
    "floqcast-search.html",
    "floqcast-preview.html",
    "payment-return.html",
    "rydr.html",
    "role-profiles.html"
  ];
  for (const file of pages) {
    const html = readReleaseFile(file);
    assert.match(html, /floqr-i18n\.js/, `${file} must load floqr-i18n.js`);
    assert.doesNotMatch(html, /display\.html\?[^\s"']*(v=|screen=)/, `${file} must not stamp Display URLs`);
  }
  const gps = readReleaseFile("global-profile-status.js");
  assert.match(gps, /portal\.title/);
  assert.match(gps, /floqr:ui-language/);
  assert.match(gps, /target="_blank"/);
  assert.match(gps, /admin\.html/);
  assert.match(gps, /FLOQRNav\?\.portalHome/);
  assert.match(gps, /FLOQRActionFeedback/);
  assert.match(gps, /Please hold/);
  assert.doesNotMatch(gps, /warnedOpenTab/);
  assert.doesNotMatch(gps, /My Profile and Settings<\/a>/);
  assert.doesNotMatch(gps, /IsServiceMember/);
});
