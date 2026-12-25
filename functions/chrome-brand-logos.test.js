"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const exists = (f) => fs.existsSync(path.join(root, f));

test("chrome schemes include Purple & White + Black & Dark Green with brand logos", () => {
  const chrome = read("floqr-chrome-scheme.js");
  assert.match(chrome, /PURPLE_WHITE:\s*4/);
  assert.match(chrome, /BLACK_DARK_GREEN:\s*5/);
  assert.match(chrome, /purpleWhite/);
  assert.match(chrome, /BRAND_LOGOS/);
  assert.match(chrome, /floqr-hero-nightlife-white-glow\.png/);
  assert.match(chrome, /floqr-hero-blacktiffany\.png/);
  assert.match(chrome, /floqr-hero-traditional\.png/);
  assert.match(chrome, /floqr-hero-purplewhite\.png/);
  assert.match(chrome, /floqr-hero-blackdarkgreen\.png/);
  assert.match(chrome, /floqr-hero-whiteblack\.png/);
  assert.match(chrome, /migrateLegacyChromeStorage/);
  assert.ok(exists("images/chrome/floqr-script/floqr-hero-nightlife-white-glow.png"));
  assert.ok(exists("images/chrome/floqr-script/floqr-hero-blacktiffany.png"));
  assert.ok(exists("images/chrome/floqr-script/floqr-hero-traditional.png"));
  assert.ok(exists("images/chrome/floqr-script/floqr-hero-purplewhite.png"));
  assert.ok(exists("images/chrome/floqr-script/floqr-hero-blackdarkgreen.png"));
  const tiffany = fs.readFileSync(path.join(root, "images/chrome/floqr-script/floqr-hero-blacktiffany.png"));
  assert.ok(tiffany.length > 500);
  const nightlife = fs.readFileSync(path.join(root, "images/chrome/floqr-script/floqr-hero-nightlife-white-glow.png"));
  assert.ok(nightlife.length > 500);
  const css = read("styles.css");
  assert.match(css, /Purple & White \(isSiteChrome=4\)/);
  assert.match(css, /Black & Dark Green \(isSiteChrome=5\)/);
  assert.match(css, /html\[data-floqr-chrome="purpleWhite"\]\{/);
  assert.match(css, /html\[data-floqr-chrome="blackDarkGreen"\]\{[\s\S]*--accent:#5ac783/);
  assert.match(css, /\.chrome-select-grid/);
  const portal = read("patron-portal.html");
  assert.match(portal, /id="portalAppearance"/);
  assert.match(portal, /data-floqr-chrome-btn="purpleWhite"/);
  assert.match(portal, /chrome-select-card/);
  assert.match(portal, /Purple &amp; White|Purple & White/);
  assert.doesNotMatch(portal, /portalLanguageSettings[\s\S]{0,800}data-floqr-theme-panel/);
  const pass = read("pass.html");
  assert.match(pass, /floqr-chrome-scheme\.js/);
  assert.match(pass, /data-floqr-brand-logo/);
  const i18n = read("floqr-i18n.js");
  assert.equal((i18n.match(/"chrome\.purpleWhite": "Purple & White"/g) || []).length, 11);
  assert.equal((i18n.match(/"chrome\.purpleWhiteFull"/g) || []).length, 11);
  assert.equal((i18n.match(/"nav\.appearance"/g) || []).length, 11);
  assert.equal((i18n.match(/"appearance\.pageTitle"/g) || []).length, 11);
});

test("no page ships the retired tiles logo, and every FloqR logo follows Site chrome", () => {
  const pages = fs.readdirSync(root).filter((f) => f.endsWith(".html") && f !== "floqr-script-logo-preview.html");
  for (const page of pages) {
    const html = read(page);
    assert.doesNotMatch(html, /images\/floqr-color\.png/, `${page} still uses the retired logo`);
    for (const [tag] of html.matchAll(/<img\b[^>]*floqr-hero-nightlife-white-glow\.png[^>]*>/g)) {
      if (/chrome-select-logo/.test(tag)) continue;
      // The provider form has no themes: it is always black, so it always shows the white logo (scripts/site-chrome-pages.js).
      if (page === "page-update.html") continue;
      assert.match(tag, /product-parent-logo|floqr-hero-logo|intent-floqr-logo|splash-logo|data-floqr-brand-logo/, `${page}: logo is not swapped by applyBrandLogos`);
    }
  }
  assert.match(read("club-profile.html"), /class="club-profile-brand"[^>]*><img [^>]*data-floqr-brand-logo/);
});

test("the floating BOT DEE button shows the current logo, not the retired tiles symbol", () => {
  const html = read("index.html");
  assert.doesNotMatch(html, /floqr-tiles-transparent\.png/);
  assert.match(html, /<img class="botdee-mark-img" src="[^"]*floqr-hero-nightlife-white-glow\.png[^"]*"[^>]*data-floqr-brand-logo/);
});

test("the floating BOT DEE logo has no box, outline or fill in any theme", () => {
  const css = read("botdee-search.css");
  assert.match(css, /#botDeeAgent\{\s*background:none !important;\s*border:0 !important;\s*\}/);
  assert.match(css, /#botDeeAgent:not\(:focus-visible\)\{\s*box-shadow:none !important;\s*\}/);
});
