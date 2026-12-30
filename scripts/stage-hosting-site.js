#!/usr/bin/env node
/* Stage the public site for Firebase Hosting: the Azure stage's public files, minus what only the build and the
   other hosts use, plus the "page not found" page. firebase.hosting.json publishes this folder to every site it lists.
   Usage: node scripts/stage-hosting-site.js [dest] [--project web-config.json]   (default: _hosting_site)
   --project is for test and staging: the pages then use that Firebase project, and never the live one. */
"use strict";

const fs = require("fs");
const path = require("path");
const {stageAzureSite} = require("./stage-azure-site.js");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_DEST = path.join(ROOT, require("../firebase.hosting.json").hosting[0].public);
const LIVE_PROJECT = JSON.parse(fs.readFileSync(path.join(ROOT, ".firebaserc"), "utf8")).projects.default;
const PRIVATE_DIRS = Object.freeze(["hosting", "hosting-entity", "infra", "pipelines", "config", "schemas"]);
const PRIVATE_FILE = /^(firebase\..+\.json|firestore-rules-.+\.txt|staticwebapp\.config\.json)$/;

function stageHostingSite(root, dest) {
  stageAzureSite(root, dest);
  for (const dir of PRIVATE_DIRS) fs.rmSync(path.join(dest, dir), {recursive: true, force: true});
  for (const name of fs.readdirSync(dest)) if (PRIVATE_FILE.test(name)) fs.rmSync(path.join(dest, name));
  fs.copyFileSync(path.join(root, "hosting", "404.html"), path.join(dest, "404.html"));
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

module.exports = {stageHostingSite, useProject, LIVE_PROJECT};

if (require.main === module) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--project");
  const web = at < 0 ? null : JSON.parse(fs.readFileSync(args.splice(at, 2)[1], "utf8"));
  const dest = path.resolve(args[0] || DEFAULT_DEST);
  stageHostingSite(ROOT, dest);
  if (web) useProject(dest, web);
  console.log(`Staged the Firebase Hosting site at ${dest}`);
}
