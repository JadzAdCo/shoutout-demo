"use strict";
// s3.6.067 (ADR 0054): country of residence is required, confirmed by the patron, and picks the consent rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const window = {document: {}};
vm.runInNewContext(read("floqr-geo-catalog.js"), {window, globalThis: window, console});
vm.runInNewContext(read("floqr-residence.js"), {window, console, setTimeout});
const R = window.FLOQRResidence;
const same = (actual, expected) => assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected);
const lives = code => ({residenceCountry: code, residenceConfirmedAtMs: 1});

test("only a confirmed two-letter country counts", () => {
  for (const row of [null, {countryCode: "US"}, {residenceCountry: "US"}, {...lives("usa")}, {...lives("US"), residenceConfirmedAtMs: 0}]) assert.equal(R.confirmed(row), "");
  assert.equal(R.confirmed(lives("US")), "US");
});

test("the suggestion uses the profile, then the phone, then the connection", () => {
  assert.equal(R.suggest({profile: {countryCode: "FR", phone: "+4915112345678"}, ipCountryCode: "US"}), "FR");
  assert.equal(R.suggest({profile: {country: "United States"}}), "US");
  assert.equal(R.suggest({phone: "+33612345678", ipCountryCode: "US"}), "FR");
  assert.equal(R.suggest({phone: "+12025550123", ipCountryCode: "CA"}), "CA");
  assert.equal(R.suggest({phone: "+12025550123"}), "", "+1 is shared, so it is left empty");
  assert.equal(R.suggest({ipCountryCode: "ae"}), "AE");
  assert.equal(R.suggest({}), "");
});

test("country names: the two country files ask each other without looping", () => {
  const page = {};
  for (const file of ["floqr-geo-catalog.js", "floqr-profile-locale.js"]) vm.runInNewContext(read(file), {window: page, console});
  for (const [name, code] of [["United States", "US"], ["Frankreich", "FR"], ["Nigeria", "NG"], ["Atlantis", ""]]) {
    assert.equal(page.FLOQRGeoCatalog.countryCodeOf(name), code);
    assert.equal(page.FLOQRProfileLocale.countryCodeOf(name), code);
  }
});

test("a confirmation is saved once, with its time", () => {
  assert.equal(R.answer("FR", {}).residenceCountry, "FR");
  assert.ok(R.answer("FR", lives("US")).residenceConfirmedAtMs > 1);
  same(R.answer("US", lives("US")), {});
  same(R.answer("", {}), {});
});

test("My Privacy shows the rule that applies, and an untouched box is not saved as an answer", () => {
  same(R.privacyDefaults(lives("US")), {analytics: true, sharing: true});
  same(R.privacyDefaults({...lives("US"), trackingAskFirst: true}), {analytics: false, sharing: false});
  same(R.privacyDefaults(lives("FR")), {analytics: false, sharing: false});
  same(R.privacyDefaults({...lives("US"), analyticsConsent: false}), {analytics: false, sharing: false});
  same(R.privacyDefaults({...lives("US"), doNotSellOrShare: true}), {analytics: true, sharing: false});
  same(R.privacyAnswers(lives("US"), {analytics: true, sharing: true}), {});
  same(R.privacyAnswers(lives("US"), {analytics: false, sharing: true}), {analyticsConsent: false});
  same(R.privacyAnswers(lives("FR"), {analytics: false, sharing: true}), {dataSharingConsent: true});
  same(R.privacyAnswers({analyticsConsent: true, dataSharingConsent: false}, {analytics: false, sharing: false}), {analyticsConsent: false, dataSharingConsent: false});
});

test("wiring: required at sign-up and in Profile & Settings, private to the patron, erased with the account", () => {
  assert.match(read("index.html"), /id="profileResidence" required[\s\S]{0,400}id="profileResidenceConfirm" type="checkbox" required/);
  assert.match(read("patron-portal.html"), /id="editResidence" required/);
  for (const file of ["patron-app.js", "patron-portal-app.js"]) assert.match(read(file), /FLOQRResidence\?\.askIfNeeded/);
  for (const file of ["index.html", "patron-portal.html"]) assert.ok(read(file).indexOf("floqr-residence.js") > read(file).indexOf("floqr-geo-catalog.js"), file);
  const {isPrivateKey} = require("./people-directory-core");
  if (isPrivateKey) for (const key of Object.keys(lives("US"))) assert.ok(isPrivateKey(key), key);
  else assert.match(read("functions/people-directory-core.js"), /PRIVATE_KEY = .*\|residence\|/);
  assert.equal(read("functions/privacy-dsar-functions.js").match(/residenceCountry: admin\.firestore\.FieldValue\.delete\(\)/g).length, 2);
});
