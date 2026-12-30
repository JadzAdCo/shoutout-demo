/**
 * s3.4.027: every page wears the shared FLOQR site chrome (Site chrome colors painted before CSS,
 * floqr-chrome-scheme.js, the Master Admin chrome audit, language handling and the Back button),
 * or is listed in scripts/site-chrome-pages.js with the reason it does not.
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const {FULL, POPOUT, exemptReason} = require(path.join(ROOT, "scripts", "site-chrome-pages.js"));
const read = name => fs.readFileSync(path.join(ROOT, name), "utf8");
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith(".html")).sort();

test("every page is on the site chrome or listed with a reason", () => {
  const unlisted = pages.filter(p => !FULL.includes(p) && !POPOUT.includes(p) && !exemptReason(p));
  assert.deepEqual(unlisted, [], "add the page to FULL / POPOUT in scripts/site-chrome-pages.js and run scripts/apply-s3-4-027-site-chrome.js");
  for (const p of [...FULL, ...POPOUT]) assert.ok(pages.includes(p), `${p} listed but missing`);
});

function chromeProblems(name, {nav}) {
  const html = read(name);
  const head = html.slice(0, html.search(/<\/head>/i));
  const at = file => html.search(new RegExp(`<script src="\\./${file.replace(/\./g, "\\.")}`));
  const out = [];
  if (!/floqr\.isSiteChrome/.test(head) || !/data-floqr-chrome/.test(head)) out.push("no Site chrome early paint in <head>");
  for (const file of ["floqr-chrome-scheme.js", "floqr-chrome-audit.js", "floqr-i18n.js", ...(nav ? ["floqr-nav.js"] : [])]) {
    if (at(file) < 0) out.push(`no ${file}`);
  }
  if (at("floqr-chrome-audit.js") >= 0 && at("floqr-chrome-audit.js") < at("floqr-chrome-scheme.js")) out.push("audit loads before scheme");
  return out;
}

test("patron, venue and admin pages load the full site chrome", () => {
  const found = {};
  for (const p of FULL) { const left = chromeProblems(p, {nav: true}); if (left.length) found[p] = left; }
  assert.deepEqual(found, {});
});

test("BOT DEE and FloqCAST pop-outs load chrome colors and language before their own script", () => {
  const found = {};
  for (const p of POPOUT) {
    const left = chromeProblems(p, {nav: false});
    const html = read(p);
    const firstInline = html.slice(html.search(/<body\b/i)).search(/<script>\s*\n?\(function/);
    const i18n = html.slice(html.search(/<body\b/i)).search(/floqr-i18n\.js/);
    if (firstInline >= 0 && i18n > firstInline) left.push("floqr-i18n.js loads after the page script");
    if (left.length) found[p] = left;
  }
  assert.deepEqual(found, {});
});

test("the apply script has nothing left to add", () => {
  const before = Object.fromEntries([...FULL, ...POPOUT].map(p => [p, read(p)]));
  const {run} = require(path.join(ROOT, "scripts", "apply-s3-4-027-site-chrome.js"));
  try {
    assert.deepEqual(run(), {});
  } finally {
    // Only a changed page is put back: test files run side by side, and one read a page while it was being rewritten.
    for (const [p, src] of Object.entries(before)) if (read(p) !== src) fs.writeFileSync(path.join(ROOT, p), src);
  }
});

test("s3.4.038: early paint shows old uiChrome blackDarkGreen as purple, like floqr-chrome-scheme.js", () => {
  // Old profiles stored uiChrome "blackDarkGreen" for the purple theme; painting it dark green made the
  // page flash from green to purple once floqr-chrome-scheme.js migrated it.
  const vm = require("vm");
  const {EARLY_PAINT} = require(path.join(ROOT, "scripts", "site-chrome-pages.js"));
  const code = EARLY_PAINT.replace(/^\s*<script>|<\/script>\s*$/g, "");
  const attrs = {};
  const store = {"floqr.uiChrome": "blackDarkGreen"};
  vm.runInNewContext(code, {
    localStorage: {getItem: k => (k in store ? store[k] : null)},
    document: {documentElement: {setAttribute: (k, v) => { attrs[k] = v; }}}
  });
  assert.equal(attrs["data-floqr-chrome"], "purpleWhite");
  for (const p of [...FULL, ...POPOUT]) assert.doesNotMatch(read(p), /__legacy==="blackDarkGreen"\|\|/, `${p} still paints legacy blackDarkGreen green`);
});
