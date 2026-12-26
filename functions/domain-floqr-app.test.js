/**
 * s3.4.038: the production domain is floqr.app, not floqr.com. No served page, script or function
 * names a floqr.com web address. s3.6.006: mail goes out from login@floqr.app, because SendGrid only
 * accepts verified domains and floqr.com is not one of them.
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SKIP_DIRS = new Set(["node_modules", ".git", "reports", "docs", "previews", "audit"]);

function files(dir, out = []) {
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files(full, out);
    else if (/\.(?:html|js|json|bicep)$/.test(entry.name) && entry.name !== "domain-floqr-app.test.js") out.push(full);
  }
  return out;
}

test("no served file names a floqr.com web address (the domain is floqr.app)", () => {
  const hits = [];
  for (const file of files(ROOT)) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/(?<![@\w])(?:[a-z]+\.)?floqr(?:\\)?\.com\b/gi)) hits.push(`${path.relative(ROOT, file)}: ${m[0]}`);
  }
  assert.deepEqual(hits, []);
});

test("the canonical production origin is https://floqr.app (bare domain)", () => {
  const src = fs.readFileSync(path.join(ROOT, "floqr-canonical.js"), "utf8");
  assert.match(src, /PRODUCTION_ORIGIN = "https:\/\/floqr\.app"/);
});

test("mail is sent from the domain verified in SendGrid", () => {
  const sender = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
  assert.ok(sender.indexOf('FLOQR_EMAIL_OTP_FROM ||= "login@floqr.app"') < sender.indexOf("require("), "set before the functions load");
  const old = files(__dirname).filter(file => !file.endsWith(".test.js") && fs.readFileSync(file, "utf8").includes("login@" + "floqr.com"));
  assert.deepEqual(old.map(file => path.basename(file)), []);
});
