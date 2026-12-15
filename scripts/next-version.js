#!/usr/bin/env node
/* Next free s3.M.PPP number, taken from origin/main AND every open PR's claim.
   Usage:  node scripts/next-version.js            -> prints the next free number (read-only)
           node scripts/next-version.js --claim 063 -> checks that 063 is still free for you
   A claim is the "s3.M.PPP" at the start of an open PR's title, or inside docs/agents/VERSION-CLAIMS.md.
   Needs the gh CLI (REST only). See docs/agents/COORDINATION.md. */
"use strict";
const { execSync } = require("child_process");

function parse(v) {
  const m = /s?3\.(\d+)\.(\d+)/.exec(String(v || ""));
  return m ? {minor: Number(m[1]), patch: Number(m[2])} : null;
}
function key(v) { return v.minor * 1000 + v.patch; }
function fmt(v) { return `s3.${v.minor}.${String(v.patch).padStart(3, "0")}`; }

/** Pure: main version + list of claimed strings -> next free. Patch runs 001-100, then the minor rolls. */
function nextFree(mainVersion, claims) {
  const all = [mainVersion, ...claims].map(parse).filter(Boolean);
  const top = all.reduce((a, b) => (key(b) > key(a) ? b : a), parse(mainVersion) || {minor: 0, patch: 0});
  return top.patch >= 100 ? {minor: top.minor + 1, patch: 1} : {minor: top.minor, patch: top.patch + 1};
}

/** Pure: who else claims this number (title or ledger line)? */
function conflicts(mine, claimsByWho) {
  const want = parse(mine);
  return Object.entries(claimsByWho).filter(([, v]) => parse(v) && key(parse(v)) === key(want)).map(([who]) => who);
}

function sh(cmd) { return execSync(cmd, {encoding: "utf8", stdio: ["ignore", "pipe", "pipe"]}); }

function main() {
  const repo = process.env.FLOQR_REPO || "jadzadco/shoutout-demo";
  sh("git fetch -q origin main");
  const mainVersion = JSON.parse(sh("git show origin/main:functions/package.json")).version;
  const prs = JSON.parse(sh(`gh api "repos/${repo}/pulls?state=open&per_page=100"`));
  const claims = {};
  for (const pr of prs) {
    const m = /^\s*(s3\.\d+\.\d+)/.exec(pr.title);
    if (m) claims[`#${pr.number}`] = m[1];
  }
  let ledger = "";
  try { ledger = sh("git show origin/main:docs/agents/VERSION-CLAIMS.md"); } catch (_) { /* no ledger yet */ }
  for (const line of ledger.split("\n")) {
    const m = /^\|\s*(s3\.\d+\.\d+)\s*\|\s*(open|claimed)\s*\|\s*([^|]+)\|/i.exec(line);
    if (m) claims[`ledger:${m[3].trim()}`] = m[1];
  }
  const arg = process.argv.indexOf("--claim");
  if (arg > 0) {
    // A full "s3.M.PPP" is used as given; a bare "PPP" belongs to main's minor (s3.5.001 fix: was fixed to s3.4).
    const raw = String(process.argv[arg + 1] || "");
    const mainMinor = parse(mainVersion)?.minor ?? 4;
    const mine = parse(raw) ? fmt(parse(raw)) : `s3.${mainMinor}.${raw.padStart(3, "0")}`;
    // --pr <n>: your own PR's title is not a clash.
    const prAt = process.argv.indexOf("--pr");
    const own = prAt > 0 ? `#${String(process.argv[prAt + 1] || "").replace(/^#/, "")}` : "";
    const clash = conflicts(mine, claims).filter(who => who !== own);
    console.log(clash.length ? `TAKEN: ${mine} is claimed by ${clash.join(", ")}. Next free: ${fmt(nextFree(mainVersion, Object.values(claims)))}` : `FREE: ${mine}`);
    process.exit(clash.length ? 1 : 0);
  }
  console.log(`main is s${mainVersion}; open claims: ${JSON.stringify(claims)}`);
  console.log(`next free: ${fmt(nextFree(mainVersion, Object.values(claims)))}`);
}

module.exports = {parse, nextFree, conflicts, fmt};
if (require.main === module) main();
