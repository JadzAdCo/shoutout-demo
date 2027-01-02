#!/usr/bin/env node
/* Release check for the two access flags, noAccessByAI and noAccessByStaff (owner's firm rule, Dec 31 2026, ADR 0069).
   node scripts/check-access-flags.js --write         saves the flags to functions/access-flags.json, so a change shows in the diff
   node scripts/check-access-flags.js <older file>    fails when a flag went from 1 to 0 and the owner's yes is not in "approvals"
   approvals: [{"name": "users.email", "flag": "noAccessByStaff", "approvedOn": "2027-01-31", "why": "the owner's words"}] */
"use strict";
const fs = require("fs");
const path = require("path");
const FILE = path.join(__dirname, "..", "functions", "access-flags.json");
const {ACCESS_FLAGS, accessFlagList} = require("../functions/data-classification-core");

/** Flags that were 1 and are now 0. A row that is gone or new is not a loosened flag. */
function loosened(before, after) {
  const out = [];
  Object.entries(after.flags).forEach(([name, value]) => {
    const old = before.flags[name];
    ACCESS_FLAGS.forEach((flag, i) => { if (old && old[i] === "1" && value[i] !== "1") out.push({name, flag}); });
  });
  const key = row => `${row.name} ${row.flag} ${row.approvedOn} ${row.why}`;
  const used = new Set((before.approvals || []).map(key));
  // An approval counts once: one that was already in the older file belongs to an earlier change.
  const fresh = (after.approvals || []).filter(row => row.approvedOn && row.why && !used.has(key(row)));
  return out.filter(row => !fresh.some(ok => ok.name === row.name && ok.flag === row.flag));
}

function main([arg]) {
  const saved = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : {approvals: []};
  if (arg === "--write") {
    fs.writeFileSync(FILE, `${JSON.stringify({order: ACCESS_FLAGS, approvals: saved.approvals || [], flags: accessFlagList()}, null, 1)}\n`);
    return console.log("Saved functions/access-flags.json");
  }
  const older = arg && fs.existsSync(arg) ? fs.readFileSync(arg, "utf8").trim() : "";
  if (!older) return console.log("No older flags to compare with: this is the first release that has them.");
  const bad = loosened(JSON.parse(older), saved);
  if (!bad.length) return console.log("No access flag was loosened.");
  bad.forEach(row => console.error(`::error::${row.name}: ${row.flag} went from 1 to 0 without the owner's approval in functions/access-flags.json`));
  process.exitCode = 1;
}

if (require.main === module) main(process.argv.slice(2));
module.exports = {loosened};
