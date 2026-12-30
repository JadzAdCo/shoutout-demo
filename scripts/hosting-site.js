#!/usr/bin/env node
"use strict";
/* The Firebase Hosting site for floqr.app. Used by .github/workflows/firebase-hosting.yml. Safe to run again.
 *   node scripts/hosting-site.js            show the state only
 *   node scripts/hosting-site.js --create   create the site when missing, and keep only the last few releases
 *   node scripts/hosting-site.js --domain   connect floqr.app and www.floqr.app, and print the DNS records still missing */

const {connectDomain, hostingApi} = require("./entity-domain");
const SITE = require("../firebase.hosting.json").hosting[0].site;
const DOMAINS = Object.freeze([{domain: "floqr.app"}, {domain: "www.floqr.app", redirectTo: "floqr.app"}]);
// One release is about 360 MB. Hosting keeps every release unless told otherwise.
const KEEP_RELEASES = "5";

async function run({call, create = false, domain = false, log = console.log}) {
  let site = await call("GET", `/${SITE}`);
  if (!site) {
    if (!create) return log(`Hosting site ${SITE} does not exist yet.`);
    site = await call("POST", `?siteId=${SITE}`, {});
    log(`Hosting site ${SITE} created.`);
  }
  log(`Test address: ${site.defaultUrl || `https://${SITE}.web.app`}`);
  const config = await call("GET", `/${SITE}/config`) || {};
  if (create && config.maxVersions !== KEEP_RELEASES) {
    await call("PATCH", `/${SITE}/config?updateMask=maxVersions`, {maxVersions: KEEP_RELEASES});
    config.maxVersions = KEEP_RELEASES;
  }
  log(`Releases kept: ${config.maxVersions || "all"}`);
  for (const one of DOMAINS) {
    log(`--- ${one.domain}`);
    await connectDomain({call, execute: domain, log, site: SITE, ...one});
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  hostingApi()
    .then(call => run({call, create: args.includes("--create"), domain: args.includes("--domain")}))
    .catch(error => {
      console.error(error.message);
      process.exit(1);
    });
}

module.exports = {run, SITE, DOMAINS, KEEP_RELEASES};
