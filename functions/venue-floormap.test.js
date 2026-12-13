"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./venue-floormap-core");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 8"><rect width="10" height="8"/></svg>';
const good = {clubId: "temp-democlub-1", name: "Main room", svg, widthM: 32, depthM: 22, scale: "measured", projectId: "p1", revisionId: 4};

test("publish input: a Studio plan SVG with size, scale and source is accepted", () => {
  const out = core.validatePublishInput(good);
  assert.equal(out.ok, true);
  assert.equal(out.input.widthM, 32);
});

test("publish input: refuses missing fields, oversize and unsafe SVG", () => {
  assert.equal(core.validatePublishInput({...good, clubId: ""}).reason, "club_required");
  assert.equal(core.validatePublishInput({...good, clubId: "a/b"}).reason, "club_required");
  assert.equal(core.validatePublishInput({...good, name: " "}).reason, "name_required");
  assert.equal(core.validatePublishInput({...good, svg: "<html></html>"}).reason, "svg_invalid");
  assert.equal(core.validatePublishInput({...good, svg: svg.replace("<rect", "<script>x</script><rect")}).reason, "svg_unsafe");
  assert.equal(core.validatePublishInput({...good, svg: svg.replace("<rect", '<rect onload="x()"')}).reason, "svg_unsafe");
  assert.equal(core.validatePublishInput({...good, svg: `<svg>${"a".repeat(core.MAX_SVG_CHARS)}</svg>`}).reason, "svg_too_large");
  assert.equal(core.validatePublishInput({...good, widthM: 0}).reason, "size_required");
  assert.equal(core.validatePublishInput({...good, scale: "guess"}).reason, "scale_required");
  assert.equal(core.validatePublishInput({...good, revisionId: -1}).reason, "revision_required");
});

test("who may publish: Master Admin any club, venue admin only linked venues", () => {
  assert.equal(core.canPublishTo({isMasterAdmin: true, managedClubIds: []}, "any-club"), true);
  assert.equal(core.canPublishTo({isMasterAdmin: false, managedClubIds: ["a"]}, "a"), true);
  assert.equal(core.canPublishTo({isMasterAdmin: false, managedClubIds: ["a"]}, "b"), false);
  assert.equal(core.canPublishTo({isMasterAdmin: false}, "a"), false);
});

test("the draft keeps the publisher's role only, never a uid or email", () => {
  const draft = core.buildDraft(core.validatePublishInput(good).input, {role: "venueAdmin", clubName: "Aurelia", nowMs: 0});
  assert.equal(draft.status, "draft");
  assert.equal(draft.publishedByRole, "venueAdmin");
  assert.equal(draft.schema, "floqr.venueFloorMapDraft/1");
  assert.doesNotMatch(JSON.stringify(draft), /uid|email/i);
});

test("Master Admin search tries case variants and needs two letters", () => {
  assert.deepEqual(core.searchVariants("a"), []);
  assert.ok(core.searchVariants("aur").includes("Aur"));
});

test("wiring: endpoint, callables, CI subset, admin card and classification", () => {
  const fns = read("functions/venue-floormap-functions.js");
  assert.match(fns, /exports\.floqrVenueFloorMap = onRequest/);
  assert.match(fns, /oidc\.verifyJwt/);
  assert.match(fns, /exports\.getVenueFloorMapDraft = onCall/);
  assert.match(fns, /exports\.discardVenueFloorMapDraft = onCall/);
  assert.match(read("functions/index.js"), /venue-floormap-functions/);
  const ci = read(".github/workflows/functions-ci.yml");
  for (const fn of ["floqrVenueFloorMap", "getVenueFloorMapDraft", "discardVenueFloorMapDraft"]) assert.match(ci, new RegExp(fn));
  const html = read("admin.html");
  assert.match(html, /id="clubFloorMapDraftCard"/);
  assert.match(html, /admin-venue-floormap\.js\?v=/);
  assert.match(read("admin-venue-floormap.js"), /<img alt=/, "the drawing is shown as an image, never inline");
  assert.match(read("functions/data-classification-core.js"), /"venueFloorMapDrafts"/);
  assert.match(read("floqr-data-classification.js"), /"venueFloorMapDrafts"/);
});

test("SVG allowlist: the review's bypasses are refused, a normal plan with an apostrophe is not", () => {
  const bad = [
    '<svg xmlns="http://www.w3.org/2000/svg"><g/onload="x()"/></svg>',
    '<svg><a href="&#106;avascript:x()"><rect/></a></svg>',
    '<svg><rect/><animate attributeName="href" to="javascript:x()"/></svg>',
    '<svg><image href="https://x/y.png"/></svg>',
    '<svg><rect style="fill:url(https://x)"/></svg>',
    '<!DOCTYPE svg [<!ENTITY x "y">]><svg></svg>'
  ];
  for (const svg of bad) assert.equal(core.validatePublishInput({...good, svg}).ok, false, svg);
  const named = '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><title>Don&#39;s bar &amp; lounge</title><text x="1" y="2">Bar</text></svg>';
  assert.equal(core.validatePublishInput({...good, svg: named}).ok, true);
});

test("club ids are lowercased and Firestore-reserved ids refused; drafts expire", () => {
  assert.equal(core.clubKey("Zebbies-Garden-Washington-DC"), "zebbies-garden-washington-dc");
  for (const id of ["", ".", "..", "__x__", "a/b"]) assert.equal(core.clubKey(id), "", id);
  const draft = core.buildDraft(core.validatePublishInput(good).input, {role: "masterAdmin", nowMs: 0});
  assert.equal(draft.expireAt.getTime(), core.DRAFT_TTL_MS);
  assert.ok(core.searchVariants("zebbies garden").includes("Zebbies Garden"));
});
