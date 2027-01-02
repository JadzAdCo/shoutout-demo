#!/usr/bin/env node
"use strict";
/* Connects https://entity.floqr.app to its Firebase Hosting site and prints the DNS records still missing.
 * Safe to run again: it creates only what is not there yet. Used by .github/workflows/entity-pages-hosting.yml.
 *   node scripts/entity-domain.js            show the state only
 *   node scripts/entity-domain.js --execute  create the site and the domain when missing */

const PROJECT = "shoutoutdemo-5b402";
const ENTITY_SITE = require("../firebase.entity.json").hosting.site;
const ENTITY_DOMAIN = "entity.floqr.app";
const API = `https://firebasehosting.googleapis.com/v1beta1/projects/${PROJECT}/sites`;

function dnsLines(domain = {}) {
  const updates = domain.requiredDnsUpdates || {};
  const rows = [];
  for (const [verb, list] of [["ADD", updates.desired], ["REMOVE", updates.discovered]]) {
    for (const set of list || []) {
      for (const record of set.records || []) {
        const action = record.requiredAction || "";
        if (action === verb) rows.push(`${verb} ${record.type} ${record.domainName} -> ${record.rdata}`);
      }
    }
  }
  return rows;
}

async function connectDomain({call, execute = false, log = console.log, site: SITE = ENTITY_SITE, domain: DOMAIN = ENTITY_DOMAIN, redirectTo = ""}) {
  let site = await call("GET", `/${SITE}`);
  if (!site) {
    if (!execute) return log(`Hosting site ${SITE} does not exist yet.`);
    site = await call("POST", `?siteId=${SITE}`, {});
    log(`Hosting site ${SITE} created.`);
  }
  let domain = await call("GET", `/${SITE}/customDomains/${DOMAIN}`);
  if (!domain) {
    if (!execute) return log(`${DOMAIN} is not connected yet.`);
    await call("POST", `/${SITE}/customDomains?customDomainId=${DOMAIN}`, redirectTo ? {redirectTarget: redirectTo} : {});
    domain = await call("GET", `/${SITE}/customDomains/${DOMAIN}`) || {};
    log(`${DOMAIN} added to ${SITE}.`);
  }
  log(`Address: ${domain.ownershipState || "pending"}, ${domain.hostState || "pending"}, certificate ${domain.cert?.state || "pending"}`);
  const rows = dnsLines(domain);
  log(rows.length ? `DNS changes needed:\n${rows.join("\n")}` : "No DNS changes reported. If the state is still pending, run this again in a few minutes.");
}

/** Signed-in calls to the Hosting API for this project's sites. Also used by scripts/hosting-site.js. */
async function hostingApi() {
  const path = require("path");
  const {firebaseToolsLibDir} = require("./firestore-adc");
  const lib = firebaseToolsLibDir();
  const {CLOUD_PLATFORM} = require(path.join(lib, "scopes"));
  const token = await require(path.join(lib, "auth")).getAccessToken(process.env.FIREBASE_TOKEN, [CLOUD_PLATFORM]);
  return async (method, suffix, body) => {
    const res = await fetch(API + suffix, {
      method,
      headers: {Authorization: `Bearer ${token.access_token}`, "Content-Type": "application/json"},
      body: body ? JSON.stringify(body) : undefined
    });
    if (res.status === 404 && method === "GET") return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${suffix}: ${res.status} ${data.error?.message || ""}`);
    return data;
  };
}

async function main() {
  await connectDomain({call: await hostingApi(), execute: process.argv.includes("--execute")});
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {connectDomain, dnsLines, hostingApi};
