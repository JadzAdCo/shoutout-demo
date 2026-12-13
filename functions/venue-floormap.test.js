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

const okSection = {label: "B1", type: "booth", rect: {x: 0.1, y: 0.1, w: 0.1, h: 0.1}, maxCapacity: 8, includedGuests: 6, minimumCents: 100000, depositCents: 25000, extraGuestFeeCents: 5000};

test("turn on: every field is required and checked, like the admin page", () => {
  assert.equal(core.validateSections([], {currency: "USD"}).reason, "sections_required");
  assert.equal(core.validateSections([okSection], {currency: "XYZ"}).reason, "currency_required");
  const cases = [
    [{label: ""}, "label_required"],
    [{type: "sofa"}, "type_required"],
    [{rect: {x: 0.9, y: 0.1, w: 0.2, h: 0.1}}, "place_required"],
    [{rect: null}, "place_required"],
    [{maxCapacity: 0}, "capacity_required"],
    [{includedGuests: 9}, "included_required"],
    [{minimumCents: 50}, "minimum_required"],
    [{depositCents: 200000}, "deposit_required"],
    [{extraGuestFeeCents: -1}, "extra_fee_invalid"]
  ];
  for (const [patch, reason] of cases) {
    const out = core.validateSections([{...okSection, ...patch}], {currency: "USD"});
    assert.equal(out.reason, reason, JSON.stringify(patch));
    assert.equal(out.index, 0);
  }
  assert.equal(core.validateSections([okSection, {...okSection, label: "b1"}], {currency: "USD"}).reason, "label_duplicate");
  assert.equal(core.validateSections([okSection], {currency: "eur"}).ok, true);
});

test("turn on: builds a vipFloorPlan/2 plan the viewer draws and a catalog that prices bookings", () => {
  const draft = core.buildDraft(core.validatePublishInput(good).input, {role: "venueAdmin", clubName: "Aurelia", nowMs: 0});
  const checked = core.validateSections([okSection], {currency: "USD"});
  const {plan, catalog} = core.buildVipPlan(draft, checked, {nowMs: 0});
  assert.equal(plan.schemaVersion, "floqr.vipFloorPlan/2");
  assert.equal(plan.image.widthPx, 1600);
  assert.equal(plan.image.heightPx, 1280, "from the SVG viewBox 10×8");
  assert.equal(plan.image.file, "", "the SVG is stored once, raw, beside the plan");
  assert.match(core.servePlan({plan, svg: draft.svg}).image.file, /^data:image\/svg\+xml/);
  const s = plan.sections[0];
  assert.equal(s.id, "temp-democlub-1-b1");
  assert.deepEqual(s.pixelBox, [160, 128, 319, 255]);
  assert.deepEqual(plan.areas[0].sectionIds, [s.id]);
  assert.equal(catalog.planFile, "live:temp-democlub-1");
  // vip-core prices from the catalog, not demo values.
  const vip = require("./vip-core");
  const amounts = vip.computePartyAmounts(catalog.sections[0], 8, {currency: catalog.currency});
  assert.equal(amounts.minimumAmountCents, 100000);
  assert.equal(amounts.depositCents, 25000);
  assert.equal(amounts.extraGuestFeeTotalCents, 10000);
});

test("VIP reserV uses a live map before the static plan, in pricing and in the app", () => {
  const live = require("./vip-live-plans");
  live.__setCache({catalogs: [["temp-democlub-1", {planFile: "live:temp-democlub-1", sections: []}]], venues: [["temp-democlub-1", {id: "temp-democlub-1", planFile: "live:temp-democlub-1"}]]});
  assert.equal(live.liveCatalog("temp-democlub-1").planFile, "live:temp-democlub-1");
  assert.equal(live.liveCatalog("decades-washington-dc"), null);
  live.__setCache({});
  const vf = read("functions/vip-functions.js");
  assert.match(vf, /const catalogFor = id => livePlans\.liveCatalog\(id\) \|\| betaCatalog\[id\]/);
  assert.doesNotMatch(vf, /betaCatalog\[club(LocationId)?\]/, "every lookup goes through catalogFor");
  assert.match(vf, /exports\.getVipLivePlan = onCall/);
  assert.match(read("vip-floor-viewer.js"), /startsWith\("live:"\)[\s\S]*getVipLivePlan/);
  assert.match(read("vip-app.js"), /const plan = livePlan \|\| PLAN_BY_ID\[id\]/);
  const fns = read("functions/venue-floormap-functions.js");
  assert.match(fns, /request\.data\?\.confirmed !== true/, "turn on needs the admin's confirmation");
  assert.match(fns, /core\.validateSections\(request\.data\?\.sections/);
  const ci = read(".github/workflows/functions-ci.yml");
  for (const fn of ["turnOnVenueFloorMap", "turnOffVenueFloorMap", "saveVenueFloorMapSections", "getVipLivePlan", "getVipAvailability", "createVipHold"]) assert.match(ci, new RegExp(fn));
  assert.match(read("functions/data-classification-core.js"), /"venueFloorMaps"/);
});

test("review fixes: label collisions, reserved table ids, removed sections, static venues", () => {
  const two = (a, b) => core.validateSections([{...okSection, label: a}, {...okSection, label: b}], {currency: "USD", clubId: "c"});
  assert.equal(two("VIP 1", "VIP-1").reason, "label_duplicate");
  assert.equal(two("A/1", "A-1").reason, "label_duplicate");
  assert.equal(core.validateSections([{...okSection, label: ".."}], {currency: "USD"}).reason, "label_invalid");
  assert.equal(core.validateSections([{...okSection, label: "__x__"}], {currency: "USD"}).reason, "label_invalid");
  const removed = core.removedSectionIds({sections: [{id: "c-b1", label: "B1"}, {id: "c-b2", label: "B2"}]}, {sections: [{id: "c-b1"}]});
  assert.deepEqual(removed, [{id: "c-b2", label: "B2"}]);
  const fns = read("functions/venue-floormap-functions.js");
  assert.doesNotMatch(fns, /static_plan_venue/, "venues with a FloqR-made map can switch (s3.4.052)");
  assert.match(fns, /"section_has_bookings"/);
  assert.match(fns, /tooLarge\) throw new HttpsError\("invalid-argument", "map_too_large"\)/);
  assert.match(fns, /const batch = db\.batch\(\)/);
  assert.match(fns, /status: "off", turnedOffAt: [^\n]*expireAt/);
  assert.match(read("functions/vip-functions.js"), /encodeURIComponent\(String\(data\.svg/);
});

test("switching a FloqR-made map: matching labels keep table ids, event-night prices carry over", () => {
  const betaCatalog = require("./vip-beta-catalog");
  const shoko = betaCatalog["shoko-barcelona-spain"];
  const t01 = shoko.sections.find((s) => s.id === "shoko-t01");
  const t02 = shoko.sections.find((s) => s.id === "shoko-t02");
  const draft = {clubId: "shoko-barcelona-spain", clubName: "Shôko Barcelona", svg, widthM: 32, depthM: 22, source: {}};
  const checked = core.validateSections([
    {...okSection, label: t01.label.toLowerCase()},
    {...okSection, label: "New booth"}
  ], {currency: "EUR", clubId: draft.clubId});
  assert.equal(checked.ok, true);
  const keepIds = core.keepIdsFrom(shoko);
  const {catalog, plan} = core.buildVipPlan(draft, checked, {keepIds, carry: {nightPricing: shoko.nightPricing, extraNights: shoko.extraNights}});
  assert.equal(catalog.sections[0].id, "shoko-t01", "same label (any case) keeps the table id");
  assert.equal(plan.sections[0].id, "shoko-t01");
  assert.deepEqual(plan.areas[0].sectionIds, catalog.sections.map((s) => s.id));
  assert.notEqual(catalog.sections[1].id, "shoko-t01");
  assert.ok(!keepIds.has("new booth"));
  assert.deepEqual(catalog.extraNights, ["2026-12-31"]);
  assert.equal(catalog.nightPricing["2026-12-31"].sections["shoko-t01"].minimumAmountCents, 150000);
  assert.equal(catalog.nightPricing["2026-12-31"].sections[t02.id], undefined, "prices of removed tables are dropped");
  assert.equal(catalog.nightPricing["2026-12-31"].eventName, shoko.nightPricing["2026-12-31"].eventName);
  // The booking check sees every static table this map drops.
  const removed = core.removedSectionIds(shoko, catalog).map((r) => r.id);
  assert.ok(removed.includes(t02.id));
  assert.ok(!removed.includes("shoko-t01"));
});

test("switching: a new table never takes an id an old table had", () => {
  const keepIds = new Map([["b1", "c-b1"], ["old", "c-new"]]);
  const ids = core.assignSectionIds("c", [{label: "B1"}, {label: "New"}, {label: "Other"}], keepIds);
  assert.equal(ids[0], "c-b1");
  assert.equal(ids[1], "c-new-2", "c-new belonged to the removed table Old");
  assert.equal(ids[2], "c-other");
  assert.equal(new Set(ids).size, 3);
});

test("switching: the server uses the map in use and refuses to strand bookings on turn off", () => {
  const fns = read("functions/venue-floormap-functions.js");
  assert.match(fns, /const inUse = previous\.exists && previous\.data\(\)\?\.status === "live" \? previous\.data\(\)\?\.catalog : staticCatalog/);
  assert.match(fns, /core\.buildVipPlan\(draft, checked, \{keepIds, carry\}\)/);
  assert.match(fns, /await assertNotBooked\(clubId, removed\)/);
  assert.match(fns, /"off_has_bookings"/);
  assert.match(fns, /inUseLabels:/);
  const page = read("admin-venue-floormap.js");
  assert.match(page, /off_has_bookings:/);
  assert.match(page, /Tables guests book now/);
  assert.doesNotMatch(page, /static_plan_venue/);
});

test("BOT DEE reads turned-on maps: venues, sections, plan and chat-card plan file", () => {
  const live = require("./vip-live-plans");
  const vip = require("./headless-vip-core");
  const catalog = {clubLocationId: "studio-club-1", planFile: "live:studio-club-1", venueName: "Studio Club", live: true,
    sections: [{id: "studio-club-1-b1", label: "B1", type: "booth", maxCapacity: 8, includedGuests: 6}]};
  const plan = {areas: [{id: "studio-club-1-main", name: "Main floor", sectionIds: ["studio-club-1-b1"], rect: {x: 0, y: 0, w: 1, h: 1}}],
    sections: [{id: "studio-club-1-b1", label: "B1", bookable: true, rect: {x: 0.1, y: 0.1, w: 0.2, h: 0.2}, maxCapacity: 8}],
    image: {file: ""}};
  const decades = {...require("./vip-beta-catalog")["decades-washington-dc"], planFile: "live:decades-washington-dc"};
  live.__setCache({
    catalogs: [["studio-club-1", catalog], ["decades-washington-dc", decades]],
    venues: [["studio-club-1", {id: "studio-club-1", name: "Studio Club", planFile: "live:studio-club-1", city: "Paris"}]],
    plans: [["studio-club-1", plan]]
  });
  try {
    assert.equal(vip.resolveClubQuery("studio club"), "studio-club-1");
    assert.equal(vip.clubDisplayName("studio-club-1"), "Studio Club");
    assert.ok(vip.listBookableVenues().some((v) => v.id === "studio-club-1" && v.city === "Paris"));
    assert.equal(vip.sectionCapacity("studio-club-1", "studio-club-1-b1"), 8);
    assert.equal(vip.resolveSectionQuery("studio-club-1", "B1").ok, true);
    const map = vip.mapLiteForClub("studio-club-1", {}, {full: true});
    assert.equal(map.planFile, "live:studio-club-1");
    assert.equal(map.imageUrl, "", "the chat card loads the drawing through getVipLivePlan");
    assert.equal(map.tables.length, 1);
    assert.equal(vip.planFileForClub("decades-washington-dc"), "live:decades-washington-dc", "a switched venue uses its live map");
  } finally {
    live.__setCache({});
  }
  assert.equal(vip.planFileForClub("decades-washington-dc"), "decades.json");
  assert.match(read("functions/bot-dee-functions.js"), /require\("\.\/vip-live-plans"\)\.refresh\(db\)/);
  const card = read("botdee-smartview.js");
  assert.match(card, /function vipPlanFileForView\(view\)/);
  assert.match(card, /functionsCallable\("getVipLivePlan"\)/);
  assert.doesNotMatch(card, /vipPlanFileForClub\(clubId\) \|\| String\(view\?\.planFile/);
});

test("review fixes (s3.4.052): carried prices, venue names, popout, fresh map check, booking query", () => {
  const sections = [{id: "x-t1", maxCapacity: 4, includedGuests: 3}];
  const carry = {nightPricing: {"2026-12-31": {eventName: "NYE", currency: "EUR", sections: {"x-t1": {minimumAmountCents: 9000, maxCapacity: 10, includedGuests: 8, currency: "EUR"}}}}};
  const eur = core.carriedNights(carry, sections, "EUR");
  assert.equal(eur.nightPricing["2026-12-31"].sections["x-t1"].maxCapacity, 4, "never more guests than the admin set");
  assert.equal(eur.nightPricing["2026-12-31"].sections["x-t1"].includedGuests, 4);
  assert.deepEqual(core.carriedNights(carry, sections, "USD"), {}, "another currency drops the old event prices");
  const live = require("./vip-live-plans");
  const vip = require("./headless-vip-core");
  live.__setCache({venues: [["v1", {id: "v1", name: "Lounge"}], ["v2", {id: "v2", name: "Moonlight Room"}]], catalogs: [["v1", {planFile: "live:v1", sections: [{id: "a"}]}], ["v2", {planFile: "live:v2", sections: [{id: "b"}]}]]});
  try {
    assert.equal(vip.resolveClubQuery("find a lounge near me"), "");
    assert.equal(vip.resolveClubQuery("book a table at moonlight room tonight"), "v2");
    assert.equal(vip.resolveClubQuery("moonlight"), "");
  } finally {
    live.__setCache({});
  }
  assert.match(read("botdee-vip-popout.html"), /\/\^live:\[\^\\s\/\]\+\$\/\.test\(named\)\) return named/);
  const vf = read("functions/vip-functions.js");
  assert.match(vf, /const mapSnap = await tx\.get\(db\.collection\(livePlans\.COLLECTION\)\.doc\(clubLocationId\)\)/);
  const fns = read("functions/venue-floormap-functions.js");
  assert.match(fns, /where\("sectionId", "in", chunk\)/);
  assert.match(fns, /const ENDED = new Set\(\["cancelled", "refunded", "released", "expired", "converted"\]\)/);
  assert.match(read("functions/vip-live-plans.js"), /\.select\("catalog", "plan", "city"\)/);
  assert.match(read("botdee-smartview.js"), /planFile\.startsWith\("live:"\) && Date\.now\(\) - /);
});
