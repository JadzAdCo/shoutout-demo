#!/usr/bin/env node
/* Fails when functions/index.js exports a function that the deploy did not include. DEPLOYED = names, space separated. */
"use strict";

function skipped(exported, deployed) {
  const done = new Set(deployed);
  return Object.keys(exported).filter(name => (exported[name]?.__endpoint || exported[name]?.__trigger) && !done.has(name));
}

if (require.main === module) {
  const missing = skipped(require("../index.js"), String(process.env.DEPLOYED || "").split(/\s+/).filter(Boolean));
  if (missing.length) {
    console.error(`::error::These functions are in the code but were not deployed: ${missing.join(", ")}. Add them to the first-time list in functions-ci.yml, or deploy them with a subset tag.`);
    process.exit(1);
  }
  console.log("Every exported function was deployed.");
  process.exit(0);
}

module.exports = {skipped};
