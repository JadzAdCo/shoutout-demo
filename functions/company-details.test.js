"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {LEGAL_NAME, ISSUER} = require("./company-details");
const {BODY} = require("./ad-service-terms");
const {buildInvoiceLines} = require("./ad-core");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("the legal texts name the company as registered", () => {
  assert.ok(BODY.includes(ISSUER));
  const docs = read("floqr-legal-docs.js");
  assert.equal(docs.split(ISSUER).length - 1, 2); // Terms of Service and advertising terms
  assert.doesNotMatch(docs, /\[legal entity|\[registered address/);
  assert.ok(read("docs/RECORD-OF-PROCESSING.md").includes(LEGAL_NAME));
  assert.doesNotMatch(read("functions/botdee-skills-core.js"), /Ad Co, LLC/);
});

test("an invoice shows who issued it; one stored without an issuer shows no empty line", () => {
  assert.ok(buildInvoiceLines({issuer: ISSUER}).includes(`From: ${ISSUER}`));
  assert.ok(!buildInvoiceLines({}).some(line => line.startsWith("From:")));
});
