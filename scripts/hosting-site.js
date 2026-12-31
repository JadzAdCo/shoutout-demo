#!/usr/bin/env node
"use strict";
/* The Firebase Hosting sites for floqr.app and the two admin addresses. Used by .github/workflows/firebase-hosting.yml. Safe to run again.
 *   node scripts/hosting-site.js            show the state only. Add --site=<name> for one of the admin addresses
 *   node scripts/hosting-site.js --create   create the site when missing, and keep only the last few releases
 *   node scripts/hosting-site.js --domain   connect the site's addresses, and print the DNS records still missing */

const {connectDomain, hostingApi} = require("./entity-domain");
const SITE = require("../firebase.hosting.json").hosting[0].site;
const SITE_DOMAINS = Object.freeze({
  [SITE]: [{domain: "floqr.app"}, {domain: "www.floqr.app", redirectTo: "floqr.app"}],
  "floqr-admin": [{domain: "admin.floqr.app"}],
  "floqr-customer-admin": [{domain: "customer-admin.floqr.app"}]
});
// One release is about 360 MB. Hosting keeps every release unless told otherwise.
const KEEP_RELEASES = "5";

async function run({call, create = false, domain = false, site: name = SITE, log = console.log}) {
  if (!SITE_DOMAINS[name]) throw new Error(`Unknown Hosting site: ${name}`);
  let site = await call("GET", `/${name}`);
  if (!site) {
    if (!create) return log(`Hosting site ${name} does not exist yet.`);
    site = await call("POST", `?siteId=${name}`, {});
    log(`Hosting site ${name} created.`);
  }
  log(`Test address: ${site.defaultUrl || `https://${name}.web.app`}`);
  const config = await call("GET", `/${name}/config`) || {};
  if (create && config.maxVersions !== KEEP_RELEASES) {
    await call("PATCH", `/${name}/config?updateMask=maxVersions`, {maxVersions: KEEP_RELEASES});
    config.maxVersions = KEEP_RELEASES;
  }
  log(`Releases kept: ${config.maxVersions || "all"}`);
  for (const one of SITE_DOMAINS[name]) {
    log(`--- ${one.domain}`);
    await connectDomain({call, execute: domain, log, site: name, ...one});
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  hostingApi()
    .then(call => run({call, site: (args.find(one => one.startsWith("--site=")) || `--site=${SITE}`).slice(7), create: args.includes("--create"), domain: args.includes("--domain")}))
    .catch(error => {
      console.error(error.message);
      process.exit(1);
    });
}

module.exports = {run, SITE, SITE_DOMAINS, KEEP_RELEASES};
