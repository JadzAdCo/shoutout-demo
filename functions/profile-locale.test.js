"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const Locale = require(path.join(root, "floqr-profile-locale.js"));
const Geo = require(path.join(root, "floqr-geo-search.js"));

test("IP/country maps preferred language; UAE prompts Arabic vs English", () => {
  assert.equal(Locale.languagePlan({country: "Spain"}).mode, "auto");
  assert.equal(Locale.languagePlan({country: "Spain"}).code, "es");
  assert.equal(Locale.preferredUiLanguage({ipCountryCode: "DE"}), "de");
  assert.equal(Locale.languagePlan({country: "United Arab Emirates"}).mode, "prompt");
  assert.deepEqual(Locale.languagePlan({ipCountryCode: "AE"}).codes, ["ar", "en"]);
  assert.equal(Locale.preferredUiLanguage({country: "Dubai"}), "");
  assert.equal(Locale.preferredUiLanguage({country: "Turkey"}), "");
});

test("United States defaults to ft; every other country and non-US IP default to m", () => {
  assert.equal(Locale.preferredHeightUnit({country: "United States"}), "ft");
  assert.equal(Locale.preferredHeightUnit({country: "U.S"}), "ft");
  assert.equal(Locale.preferredHeightUnit({country: "U.S."}), "ft");
  assert.equal(Locale.preferredHeightUnit({country: "USA"}), "ft");
  assert.equal(Locale.preferredHeightUnit({country: "Canada"}), "m");
  assert.equal(Locale.preferredHeightUnit({country: "France"}), "m");
  assert.equal(Locale.preferredHeightUnit({ipCountryCode: "US"}), "ft");
  assert.equal(Locale.preferredHeightUnit({ipCountryCode: "CA"}), "m");
  assert.equal(Locale.preferredHeightUnit({ipCountryCode: "FR"}), "m");
  assert.equal(Locale.preferredHeightUnit({country: "France", ipCountryCode: "US"}), "m");
  assert.equal(Locale.preferredHeightUnit({country: "United Kingdom"}), "m");
});

test("ZIP is for US residents; Canada and other IP use postal code", () => {
  assert.equal(Locale.usesZip({country: "United States"}), true);
  assert.equal(Locale.usesZip({country: "Canada"}), false);
  assert.equal(Locale.usesZip({ipCountryCode: "US"}), true);
  assert.equal(Locale.usesZip({ipCountryCode: "CA"}), false);
  assert.equal(Locale.usesZip({country: "United States", ipCountryCode: "FR"}), true);
  assert.equal(Locale.usesZip({country: "France", ipCountryCode: "US"}), false);
});

test("ft rejects metric 1.78; m rejects 6'0", () => {
  const metricOnFt = Locale.validateHeight("1.78", "ft");
  assert.equal(metricOnFt.ok, false);
  const feetOnM = Locale.validateHeight("6'0", "m");
  assert.equal(feetOnM.ok, false);
  const feet = Locale.validateHeight("6'0", "ft");
  assert.equal(feet.ok, true);
  assert.equal(feet.normalized, "6'0\"");
  const meters = Locale.validateHeight("1.78", "m");
  assert.equal(meters.ok, true);
  assert.equal(meters.normalized, "1.78");
  assert.equal(Locale.validateHeight("6'0\"", "ft").ok, true);
  assert.equal(Locale.validateHeight("", "ft").ok, true);
  assert.equal(Locale.validateHeight("9'0", "ft").ok, false);
  assert.equal(Locale.validateHeight("0.90", "m").ok, false);
});

test("switching units converts a valid height instead of mixing formats", () => {
  const toMeters = Locale.convertHeight("6'0\"", "ft", "m");
  assert.equal(toMeters.unit, "m");
  assert.equal(toMeters.normalized, "1.83");
  const toFeet = Locale.convertHeight("1.78", "m", "ft");
  assert.equal(toFeet.unit, "ft");
  assert.match(toFeet.normalized, /5'\d+"/);
});

test("pickup ZIP vs postal validation and compose", () => {
  const us = Locale.validatePickupParts(
    {streetNumber: "1411", streetName: "K Street NW", city: "Washington", region: "DC", regionCode: "DC", postalCode: "20005"},
    {country: "United States"}
  );
  assert.equal(us.ok, true);
  assert.equal(us.composed, "1411 K Street NW, Washington, DC 20005");
  const badZip = Locale.validatePickupParts(
    {streetNumber: "1411", streetName: "K Street NW", city: "Washington", postalCode: "ABC"},
    {country: "US"}
  );
  assert.equal(badZip.ok, false);
  const ca = Locale.validatePickupParts(
    {streetNumber: "12", streetName: "York Street", city: "Ottawa", postalCode: "K1A0B1"},
    {country: "Canada"}
  );
  assert.equal(ca.ok, true);
  assert.equal(ca.parts.postalCode, "K1A 0B1");
  const paris = Locale.validatePickupParts(
    {streetNumber: "10", streetName: "Rue de Rivoli", city: "Paris", postalCode: "75001"},
    {ipCountryCode: "FR"}
  );
  assert.equal(paris.ok, true);
});

test("splitPickupAddress recovers structured fields from a saved one-liner", () => {
  const parts = Locale.splitPickupAddress("1411 K Street NW, Washington, DC 20005");
  assert.equal(parts.streetNumber, "1411");
  assert.equal(parts.streetName, "K Street NW");
  assert.match(parts.city, /Washington/i);
  assert.equal(parts.region, "DC");
  assert.equal(parts.postalCode, "20005");
});

test("one street box: what was typed is what is saved and shown again", () => {
  const ids = ["street", "city", "postal"];
  const els = Object.fromEntries(ids.map(id => [id, {value: "", addEventListener() {}, setAttribute() {}}]));
  const file = require.resolve(path.join(root, "floqr-profile-locale.js"));
  delete require.cache[file];
  global.window = {document: {getElementById: id => els[id] || null}};
  try {
    const ctl = require(file).bindPickupFields({ids: {street: "street", city: "city", postal: "postal"}, locale: () => ({country: "United States"})});
    // Saved before the boxes were merged.
    ctl.fill({streetNumber: "750", streetName: "3rd St., NW", city: "Washington", postalCode: "20001"});
    assert.equal(els.street.value, "750 3rd St., NW");
    const parts = ctl.read();
    assert.equal(parts.streetNumber, "750");
    assert.equal(parts.streetName, "3rd St., NW");
    for (const line of ["1411 K Street NW", "12B-14 Main St", "123 1/2 Oak Ave", "Hauptstraße 5a", "Calle Mayor, 36", "10 bis Rue de Rivoli"]) {
      els.street.value = line;
      const result = ctl.validate(true);
      assert.equal(Locale.composePickupAddress({streetNumber: ctl.read().streetNumber, streetName: ctl.read().streetName}), line);
      assert.ok(result.composed.startsWith(line), line);
    }
    for (const line of ["", "1411", "K Street NW", "3rd St., NW"]) {
      els.street.value = line;
      assert.equal(ctl.validate(true).ok, false, line);
    }
  } finally {
    delete global.window;
    delete require.cache[file];
  }
});

test("a saved one-line address with a comma in the street reloads whole", () => {
  const dc = Locale.splitPickupAddress("750 3rd St., NW, Washington, DC 20001");
  assert.deepEqual([dc.streetNumber, dc.streetName, dc.city, dc.region, dc.postalCode], ["750", "3rd St., NW", "Washington", "DC", "20001"]);
  const es = Locale.splitPickupAddress("Calle Mayor, 36, Madrid, 28013");
  assert.deepEqual([es.streetName, es.city, es.postalCode], ["Calle Mayor, 36", "Madrid", "28013"]);
});

test("IP geo payload keeps country code and never stores the IP", () => {
  const parsed = Geo.parseIpPayload({
    ip: "203.0.113.9",
    latitude: "38.9072",
    longitude: "-77.0369",
    city: "Washington",
    country: "United States",
    country_code: "US"
  });
  assert.equal(parsed.countryCode, "US");
  assert.equal(parsed.country, "United States");
  assert.ok(!JSON.stringify(parsed).includes("203.0.113.9"));
});

test("typing United States sets ft even after a saved m unit", () => {
  const unitEl = {
    value: "m",
    dataset: {userSelected: "true", prevUnit: "m"},
    addEventListener() {},
    placeholder: "",
    disabled: false
  };
  const heightEl = {
    value: "1.78",
    addEventListener() {},
    placeholder: "",
    disabled: false
  };
  const ctl = Locale.bindHeightFields({
    unit: unitEl,
    height: heightEl,
    locale: () => ({country: "France"})
  });
  assert.equal(unitEl.value, "m");
  ctl.setLocale({country: "United States"}, {fromCountry: true});
  assert.equal(unitEl.value, "ft");
  ctl.setLocale({country: "Canada"}, {fromCountry: true});
  assert.equal(unitEl.value, "m");
});

test("Search, Profile, and RydR load the locale helper and structured pickup fields", () => {
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const portal = fs.readFileSync(path.join(root, "patron-portal.html"), "utf8");
  const pickup = fs.readFileSync(path.join(root, "pickup.html"), "utf8");
  const pickupApp = fs.readFileSync(path.join(root, "pickup-app.js"), "utf8");
  const patron = fs.readFileSync(path.join(root, "patron-app.js"), "utf8");
  const portalApp = fs.readFileSync(path.join(root, "patron-portal-app.js"), "utf8");
  assert.match(index, /floqr-profile-locale\.js/);
  assert.match(portal, /floqr-profile-locale\.js/);
  assert.match(pickup, /floqr-profile-locale\.js/);
  assert.match(index, /id="profileHeightUnit"/);
  assert.ok(index.indexOf("profileHeightUnit") < index.indexOf("id=\"profileHeight\""));
  assert.match(index, /<option value="" data-i18n="portal.field.heightUnit">Unit<\/option>/);
  assert.ok(index.indexOf('option value=""') < index.indexOf('option value="ft"'));
  assert.match(index, /floqr-geo-catalog\.js/);
  assert.match(portal, /floqr-geo-catalog\.js/);
  assert.match(pickup, /floqr-geo-catalog\.js/);
  assert.match(index, /id="profileTaxiStreet"/);
  assert.match(portal, /id="editTaxiStreet"/);
  assert.match(portal, /id="editTaxiRegion"/);
  assert.match(pickup, /id="pickupStreet"/);
  assert.match(pickup, /id="pickupRegion"/);
  assert.match(patron, /FLOQRProfileLocale/);
  assert.match(portalApp, /FLOQRProfileLocale/);
  assert.match(pickupApp, /FLOQRProfileLocale/);
  assert.match(pickupApp, /bindPickupFields/);
});
