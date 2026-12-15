/* The patron merge card opens the SOS2FA unlock box itself. The box is only shown on Entity Management panels,
   and the card also lives on Reports > Duplicate Records, where a locked click used to print a message only. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("locked lookup, preview and merge all open the unlock prompt instead of only printing a message", () => {
  const src = read("patron-account-merge.js");
  assert.equal((src.match(/await promptUnlock\(root\);/g) || []).length, 3);
  assert.doesNotMatch(src, /setStatus\(root, "Unlock Entity Management \(SOS2FA\) first\."\)/);
  assert.match(src, /FLOQRSOS2FA\?\.mount\?\.\(\{scope: SCOPE\}\)/);
  assert.match(src, /floqr:sos2fa-unlocked/);
});

test("the unlock box exists in Master Admin and Duplicate Records is not an Entity Management panel (why the card must bring it)", () => {
  assert.match(read("master-admin.html"), /id="sos2faGate"/);
  const sos = read("sos2fa.js");
  const list = sos.slice(sos.indexOf("ENTITY_MGMT_PANELS = ["), sos.indexOf("];", sos.indexOf("ENTITY_MGMT_PANELS = [")));
  assert.doesNotMatch(list, /duplicateRecords/);
});
