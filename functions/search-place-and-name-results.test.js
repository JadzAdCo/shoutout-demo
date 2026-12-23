"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "patron-app.js"), "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf("  function listingQueryIsOpen(");
const end = source.indexOf("  function listingSearchText(", start);
assert.ok(start > 0 && end > start);
const {isOpen, exactFirst} = vm.runInNewContext(`${source.slice(start, end)}\n({isOpen: listingQueryIsOpen, exactFirst: exactNameFirst})`);

const context = {window: {}};
context.window.window = context.window;
vm.runInNewContext(fs.readFileSync(path.join(root, "floqr-venue-query.js"), "utf8"), {...context, module: undefined});
const parse = query => context.window.FLOQRVenueQuery.parse(query, {entry: "category"});

test("a city, country or genre search shows every match, not the nearest four", () => {
  for (const query of ["clubs in Paris", "clubs in France", "hip hop clubs"]) {
    const parsed = parse(query);
    assert.equal(isOpen(parsed.residual, parsed), false, query);
  }
});

test("an open search still shows only the nearest few", () => {
  for (const query of ["clubs", "clubs near me"]) {
    const parsed = parse(query);
    assert.equal(isOpen(parsed.residual, parsed), true, query);
  }
  assert.equal(isOpen("", null), true);
  assert.equal(isOpen("Bounce", null), false);
});

test("the club with exactly the typed name comes first; other results keep their order", () => {
  const names = ["Decades", "Kilomètre25", "Le Klub", "Zebbies"];
  const run = query => Array.from(exactFirst(names, query, name => name));
  assert.deepEqual(run("le klub"), ["Le Klub", "Decades", "Kilomètre25", "Zebbies"]);
  assert.deepEqual(run("Kilometre25")[0], "Kilomètre25");
  assert.deepEqual(run("club"), names);
  assert.deepEqual(run(""), names);
});
