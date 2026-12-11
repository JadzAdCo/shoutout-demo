#!/usr/bin/env node
/* Stage the public site for Azure Static Web Apps (s3.4.026 Azure frontend move).
   Same copy as GitHub Pages (scripts/stage-pages-site.js), minus everything a browser never loads:
   server source (functions/), build and bump scripts, CI, editor rules, rules tests, docs, notes,
   PowerShell, Firebase project files. Pages published all of this; Azure does not.
   Usage: node scripts/stage-azure-site.js <dest> */
"use strict";

const fs = require("fs");
const path = require("path");
const {stagePagesSite} = require("./stage-pages-site.js");

const ROOT = path.resolve(__dirname, "..");
const PRIVATE_DIRS = Object.freeze(["functions", "scripts", ".github", ".cursor", "rules-tests", "docs", "tools", "_site"]);
const PRIVATE_EXT = Object.freeze([".md", ".ps1", ".rules", ".ts", ".example", ".map"]);
const PRIVATE_FILES = Object.freeze([".firebaserc", ".gitignore", ".nojekyll", "firebase.json", "firestore.indexes.json", "package.json", "package-lock.json", "skills-lock.json", "CNAME"]);
// Azure caps one environment at 500 MB on the Standard plan.
const MAX_BYTES = 500 * 1024 * 1024;

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, {withFileTypes: true})) {
    const abs = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(abs, out);
    else if (ent.isFile()) out.push(abs);
  }
  return out;
}

function stageAzureSite(root, dest) {
  stagePagesSite(root, dest);
  for (const dir of PRIVATE_DIRS) fs.rmSync(path.join(dest, dir), {recursive: true, force: true});
  for (const file of PRIVATE_FILES) fs.rmSync(path.join(dest, file), {force: true});
  let bytes = 0;
  for (const file of walkFiles(dest)) {
    if (PRIVATE_EXT.includes(path.extname(file).toLowerCase())) {
      fs.rmSync(file, {force: true});
      continue;
    }
    bytes += fs.statSync(file).size;
  }
  if (!fs.existsSync(path.join(dest, "index.html"))) throw new Error("index.html missing from the Azure stage");
  if (!fs.existsSync(path.join(dest, "staticwebapp.config.json"))) throw new Error("staticwebapp.config.json missing from the Azure stage");
  if (bytes > MAX_BYTES) throw new Error(`Azure stage is ${Math.round(bytes / 1048576)} MB; the Standard plan allows 500 MB per environment`);
  return {bytes};
}

module.exports = {stageAzureSite, PRIVATE_DIRS, PRIVATE_EXT, PRIVATE_FILES, MAX_BYTES};

if (require.main === module) {
  const dest = process.argv[2];
  if (!dest) {
    console.error("Usage: node scripts/stage-azure-site.js <dest>");
    process.exit(2);
  }
  const {bytes} = stageAzureSite(ROOT, path.resolve(dest));
  console.log(`Staged Azure site at ${dest} (${Math.round(bytes / 1048576)} MB)`);
}
