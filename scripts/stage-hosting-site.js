#!/usr/bin/env node
/* Stage the public site for Firebase Hosting: the Azure stage's public files, minus what only the build and the
   other hosts use, plus the "page not found" page. firebase.hosting.json publishes this folder to every site it lists.
   Usage: node scripts/stage-hosting-site.js [dest]   (default: _hosting_site) */
"use strict";

const fs = require("fs");
const path = require("path");
const {stageAzureSite} = require("./stage-azure-site.js");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_DEST = path.join(ROOT, require("../firebase.hosting.json").hosting[0].public);
const PRIVATE_DIRS = Object.freeze(["hosting", "hosting-entity", "infra", "pipelines", "config", "schemas"]);
const PRIVATE_FILE = /^(firebase\..+\.json|firestore-rules-.+\.txt|staticwebapp\.config\.json)$/;

function stageHostingSite(root, dest) {
  stageAzureSite(root, dest);
  for (const dir of PRIVATE_DIRS) fs.rmSync(path.join(dest, dir), {recursive: true, force: true});
  for (const name of fs.readdirSync(dest)) if (PRIVATE_FILE.test(name)) fs.rmSync(path.join(dest, name));
  fs.copyFileSync(path.join(root, "hosting", "404.html"), path.join(dest, "404.html"));
}

module.exports = {stageHostingSite};

if (require.main === module) {
  const dest = path.resolve(process.argv[2] || DEFAULT_DEST);
  stageHostingSite(ROOT, dest);
  console.log(`Staged the Firebase Hosting site at ${dest}`);
}
