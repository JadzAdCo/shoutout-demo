#!/usr/bin/env node
"use strict";
/* Checks a published Hosting address: pages answer, headers are on, private files are not there.
 *   node scripts/check-hosting-site.js [address]   (default: the site's web.app address) */

const PAGES = ["/", "/index.html", "/vip.html", "/translate.html", "/admin.html", "/master-admin.html", "/privacy.html", "/images/chrome/translate-nightlife.png"];
const PRIVATE = ["/functions/index.js", "/scripts/hosting-site.js", "/docs/AZURE-MIGRATION.md", "/firestore.rules", "/firebase.json", "/firebase.hosting.json", "/infra/azure/static-web-app.bicep", "/CLAUDE.md", "/no-such-page.html"];

async function check(base, {fetch = globalThis.fetch} = {}) {
  const problems = [];
  const status = async path => {
    const res = await fetch(base + path, {redirect: "manual"});
    await res.arrayBuffer();
    return res;
  };
  for (const path of PAGES) {
    const res = await status(path);
    if (res.status !== 200) problems.push(`${path} answered ${res.status}`);
    else if (res.headers.get("cross-origin-opener-policy") !== "same-origin-allow-popups") problems.push(`${path} lacks the sign-in pop-up header`);
  }
  for (const path of PRIVATE) {
    const res = await status(path);
    if (res.status !== 404) problems.push(`${path} should not be published, but answered ${res.status}`);
  }
  return problems;
}

if (require.main === module) {
  const base = (process.argv[2] || `https://${require("../firebase.hosting.json").hosting[0].site}.web.app`).replace(/\/$/, "");
  check(base).then(problems => {
    console.log(problems.length ? problems.join("\n") : `${base}: all checks passed.`);
    process.exit(problems.length ? 1 : 0);
  }).catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {check};
