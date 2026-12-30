#!/usr/bin/env node
/* Stage the public site for Firebase Hosting: the Azure stage's public files, minus what only the build and the
   other hosts use, plus the "page not found" page. firebase.hosting.json publishes this folder to floqr.app.
   The two admin addresses are wrappers: the same files, and only the bare address opens a different page
   (docs: "Admin addresses" in the move runbook). Sign-in is not touched.
   Usage: node scripts/stage-hosting-site.js [--site=floqr-admin|floqr-customer-admin] [dest]   (default: the site's folder in firebase.hosting.json) */
"use strict";

const fs = require("fs");
const path = require("path");
const {stageAzureSite} = require("./stage-azure-site.js");

const ROOT = path.resolve(__dirname, "..");
const SITES = require("../firebase.hosting.json").hosting;
const START_PAGES = Object.freeze({"floqr-admin": "master-admin.html", "floqr-customer-admin": "customer-admin.html"});
const PRIVATE_DIRS = Object.freeze(["hosting", "hosting-entity", "infra", "pipelines", "config", "schemas"]);
const PRIVATE_FILE = /^(firebase\..+\.json|firestore-rules-.+\.txt|staticwebapp\.config\.json)$/;

function stageHostingSite(root, dest) {
  stageAzureSite(root, dest);
  for (const dir of PRIVATE_DIRS) fs.rmSync(path.join(dest, dir), {recursive: true, force: true});
  for (const name of fs.readdirSync(dest)) if (PRIVATE_FILE.test(name)) fs.rmSync(path.join(dest, name));
  fs.copyFileSync(path.join(root, "hosting", "404.html"), path.join(dest, "404.html"));
}

/* The admin pages send a signed-out person to "./?profileRequired=...&returnTo=...", FloqR's own sign-in page.
   So "/" can't be a plain Hosting redirect: that would loop. Only the bare address, with no query or hash, moves on. */
function startScript(page) {
  return `<script>if(/\\/(index\\.html)?$/.test(location.pathname)&&!location.search&&!location.hash)location.replace("./${page}");</script>`;
}

function stageAdminSite(root, dest, site) {
  const page = START_PAGES[site];
  if (!page) throw new Error(`No start page for Hosting site ${site}`);
  stageHostingSite(root, dest);
  if (site === "floqr-customer-admin") fs.copyFileSync(path.join(root, "hosting", page), path.join(dest, page));
  const index = path.join(dest, "index.html");
  const html = fs.readFileSync(index, "utf8");
  if (!html.includes("<head>")) throw new Error("index.html has no <head>");
  fs.writeFileSync(index, html.replace("<head>", () => `<head>\n  ${startScript(page)}`));
}

module.exports = {stageHostingSite, stageAdminSite, START_PAGES};

if (require.main === module) {
  const args = process.argv.slice(2);
  const name = (args.find(one => one.startsWith("--site=")) || `--site=${SITES[0].site}`).slice(7);
  const site = SITES.find(one => one.site === name);
  if (!site) throw new Error(`Unknown Hosting site: ${name}`);
  const dest = path.resolve(args.find(one => !one.startsWith("--")) || path.join(ROOT, site.public));
  if (START_PAGES[name]) stageAdminSite(ROOT, dest, name);
  else stageHostingSite(ROOT, dest);
  console.log(`Staged the Firebase Hosting site at ${dest}`);
}
