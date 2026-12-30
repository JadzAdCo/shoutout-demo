#!/usr/bin/env node
"use strict";
/* Checks a published Hosting address: pages answer, headers are on, private files are not there.
 *   node scripts/check-hosting-site.js [--site=<name>] [address]   (default: the site's web.app address) */

const {START_PAGES} = require("./stage-hosting-site.js");
const PAGES = ["/", "/index.html", "/vip.html", "/translate.html", "/admin.html", "/master-admin.html", "/privacy.html", "/images/chrome/translate-nightlife.png"];
const PRIVATE = ["/functions/index.js", "/scripts/hosting-site.js", "/docs/AZURE-MIGRATION.md", "/firestore.rules", "/firebase.json", "/firebase.hosting.json", "/infra/azure/static-web-app.bicep", "/CLAUDE.md", "/no-such-page.html"];

async function check(base, {fetch = globalThis.fetch, start = ""} = {}) {
  const problems = [];
  const status = async path => {
    const res = await fetch(base + path, {redirect: "manual"});
    const body = await res.arrayBuffer();
    return {res, body};
  };
  for (const path of start && !PAGES.includes(start) ? [...PAGES, start] : PAGES) {
    const {res, body} = await status(path);
    if (path === "/" && start && !Buffer.from(body || "").toString().includes(`location.replace(".${start}")`)) problems.push(`/ does not open ${start}`);
    if (res.status !== 200) problems.push(`${path} answered ${res.status}`);
    else if (res.headers.get("cross-origin-opener-policy") !== "same-origin-allow-popups") problems.push(`${path} lacks the sign-in pop-up header`);
  }
  for (const path of PRIVATE) {
    const {res} = await status(path);
    if (res.status !== 404) problems.push(`${path} should not be published, but answered ${res.status}`);
  }
  return problems;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const site = (args.find(one => one.startsWith("--site=")) || `--site=${require("../firebase.hosting.json").hosting[0].site}`).slice(7);
  const base = (args.find(one => !one.startsWith("--")) || `https://${site}.web.app`).replace(/\/$/, "");
  check(base, {start: START_PAGES[site] ? `/${START_PAGES[site]}` : ""}).then(problems => {
    console.log(problems.length ? problems.join("\n") : `${base}: all checks passed.`);
    process.exit(problems.length ? 1 : 0);
  }).catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {check};
