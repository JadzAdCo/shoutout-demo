#!/usr/bin/env node
/* Stage the public site for Firebase Hosting: the Azure stage's public files, minus what only the build and the
   other hosts use, plus the "page not found" page. firebase.hosting.json publishes this folder to floqr.app.
   The two admin addresses are wrappers: the same files, only the bare address opens a different page,
   and links for patrons point at the public site. FLOQR_PUBLIC_BASE sets that site for test and staging
   (docs: "Admin addresses" in the move runbook). Sign-in is not touched.
   Usage: node scripts/stage-hosting-site.js [--site=floqr-admin|floqr-customer-admin] [dest] [--project web-config.json]
   (default folder: the site's own in firebase.hosting.json)
   --project is for test and staging: the pages then use that Firebase project, and never the live one. */
"use strict";

const fs = require("fs");
const path = require("path");
const {stageAzureSite} = require("./stage-azure-site.js");

const ROOT = path.resolve(__dirname, "..");
const SITES = require("../firebase.hosting.json").hosting;
const START_PAGES = Object.freeze({"floqr-admin": "master-admin.html", "floqr-customer-admin": "customer-admin.html"});
const LIVE_PUBLIC_BASE = "https://floqr.app";
const LIVE_PROJECT = JSON.parse(fs.readFileSync(path.join(ROOT, ".firebaserc"), "utf8")).projects.default;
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

/** Point every staged page at another Firebase project: its own web settings, and its own function addresses. */
function useProject(dest, web) {
  for (const key of ["apiKey", "appId", "authDomain", "projectId"]) if (!web[key]) throw new Error(`The web settings lack ${key}`);
  if (web.projectId === LIVE_PROJECT) throw new Error("--project is for test and staging, not for the live project");
  // App Check stays off there: its key belongs to the live site, and the server doesn't enforce it.
  fs.writeFileSync(path.join(dest, "firebase-config.js"),
    `window.firebaseConfig = ${JSON.stringify(web, null, 2)};\nwindow.FLOQR_APP_CHECK = {enabled: false, enforceBackend: false};\n`);
  for (const name of fs.readdirSync(dest, {recursive: true})) {
    if (!/\.(html|m?js|json)$/.test(name)) continue;
    const file = path.join(dest, name);
    const text = fs.readFileSync(file, "utf8");
    if (text.includes(LIVE_PROJECT)) fs.writeFileSync(file, text.replaceAll(LIVE_PROJECT, web.projectId));
  }
}

/** Links admins copy for patrons and boards (public profile, ShoutOut, displays) open the public site, not the admin address. */
function setPublicBase(dest, base) {
  fs.appendFileSync(path.join(dest, "firebase-config.js"), `\nwindow.FLOQR_PUBLIC_BASE = ${JSON.stringify(new URL("/", base).href)};\n`);
}

/** One address, ready to publish. With web settings it is a test or staging copy. */
function stageSite(root, dest, {site = SITES[0].site, web = null, publicBase = ""} = {}) {
  const admin = !!START_PAGES[site];
  if (admin && web && !publicBase) throw new Error("Set FLOQR_PUBLIC_BASE to the public site of this environment, so copied links never open the live site");
  if (admin) stageAdminSite(root, dest, site);
  else stageHostingSite(root, dest);
  if (web) useProject(dest, web);
  if (admin) setPublicBase(dest, publicBase || LIVE_PUBLIC_BASE);
}

module.exports = {stageHostingSite, stageSite, useProject, LIVE_PROJECT, START_PAGES};

if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--project");
  const web = at < 0 ? null : JSON.parse(fs.readFileSync(args.splice(at, 2)[1], "utf8"));
  const name = (args.find(one => one.startsWith("--site=")) || `--site=${SITES[0].site}`).slice(7);
  const site = SITES.find(one => one.site === name);
  if (!site) throw new Error(`Unknown Hosting site: ${name}`);
  const dest = path.resolve(args.find(one => !one.startsWith("--")) || path.join(ROOT, site.public));
  stageSite(ROOT, dest, {site: name, web, publicBase: process.env.FLOQR_PUBLIC_BASE});
  console.log(`Staged the Firebase Hosting site at ${dest}`);
}
