"use strict";
/* s3.5.038: the Azure Static Web Apps workflow is manual only until the cutover (docs/AZURE-MIGRATION.md, "Trigger"). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

test("the Azure workflow is started by hand only", () => {
  const yml = read(".github/workflows/azure-static-web-apps.yml");
  const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\npermissions:"));
  assert.match(on, /workflow_dispatch:/);
  assert.doesNotMatch(on, /push:|pull_request|schedule:/);
  assert.match(read("docs/AZURE-MIGRATION.md"), /## Trigger \(s3\.5\.038\)/);
});

test("no other workflow calls Azure", () => {
  const dir = path.join(__dirname, "..", ".github", "workflows");
  const hits = fs.readdirSync(dir).filter(f => f !== "azure-static-web-apps.yml" && /azure/i.test(fs.readFileSync(path.join(dir, f), "utf8")));
  assert.deepEqual(hits, []);
});
