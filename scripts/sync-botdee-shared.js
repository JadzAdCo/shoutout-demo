#!/usr/bin/env node
/* Copies browser-shared BOT DEE modules from functions/ (source of truth, deployed by
   Firebase) to the repo root (served by GitHub Pages).

   Usage:
     node scripts/sync-botdee-shared.js          # write root copies
     node scripts/sync-botdee-shared.js --check  # exit 1 if a root copy is stale (CI / pre-commit)

   Wire into firebase.json "predeploy" for functions AND into the Pages build / pre-commit hook. */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SHARED = [
  "botdee-lookup-phrases-pack.js"
];
const BANNER = "/* GENERATED from functions/%s by scripts/sync-botdee-shared.js — DO NOT EDIT. */\n";

const check = process.argv.includes("--check");
let stale = 0;

for (const name of SHARED) {
  const src = path.join(ROOT, "functions", name);
  const dest = path.join(ROOT, name);
  const body = BANNER.replace("%s", name) + fs.readFileSync(src, "utf8");
  const current = fs.existsSync(dest) ? fs.readFileSync(dest, "utf8") : "";
  if (current === body) continue;
  if (check) {
    console.error(`stale: ${name} (run node scripts/sync-botdee-shared.js)`);
    stale += 1;
  } else {
    fs.writeFileSync(dest, body);
    console.log(`synced ${name}`);
  }
}

process.exit(stale ? 1 : 0);
