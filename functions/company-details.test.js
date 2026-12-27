"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {LEGAL_NAME, TRADE_NAME, ADDRESS, ISSUER, PRIVACY_EMAIL} = require("./company-details");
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

test("the privacy page names the company and the privacy address, and promises neither for later", () => {
  const page = read("privacy.html");
  assert.ok(page.replace(/&amp;/g, "&").includes(`${LEGAL_NAME} (${TRADE_NAME}), ${ADDRESS}`));
  assert.ok(page.includes(`data-mail="${PRIVACY_EMAIL.replace("@", "/")}"`));
  assert.doesNotMatch(page, /finalized at cutover|Master Admin contact on file/);
  assert.ok(require("../floqr-legal-docs.js").TEMPLATES.some(row => row.doc.body.includes(`or write to ${PRIVACY_EMAIL}`)));
  assert.ok(read("docs/RECORD-OF-PROCESSING.md").includes(PRIVACY_EMAIL));
  assert.equal(read("floqr-i18n.js").split('"pg.privacy.controller":').length - 1, 11);
});
