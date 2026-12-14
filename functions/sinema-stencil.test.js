"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const core = require("./sinema-stencil-core");
const grants = require("./spatial-grant-core");

const NOW = Date.parse("2026-12-09T12:00:00.000Z");
const OWNER = "uid_owner";
const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

function sinemaGrant(overrides = {}) {
  const built = grants.buildGrantRef({
    projectId: "proj_apt",
    ownerFloqrSubject: OWNER,
    destinationTenantId: "sinema",
    destinationType: "sinema",
    permissions: ["read", "use_in_sinema"],
    pinRevisionId: "7"
  }, { nowMs: NOW });
  assert.equal(built.ok, true, built.reason);
  return { ...built.grant, ...overrides };
}

const cameras = [
  { tag: "apt_bedroom.cam_bedside", cameraId: "cam-1", name: "Bedside" },
  { tag: "apt_bedroom.cam_door", cameraId: "cam-2" }
];

test("place stencil: pins the grant revision, stores camera ids not poses", () => {
  const out = core.buildPlaceStencil(sinemaGrant(), { tag: "apt_bedroom", cameras, scaleProvenance: "measured", scaleConfidence: 0.9 }, { ownerFloqrSubject: OWNER, nowMs: NOW });
  assert.equal(out.ok, true, out.reason);
  const s = out.stencil;
  assert.equal(s.pinRevisionId, "7");
  assert.equal(s.projectId, "proj_apt");
  assert.equal(s.geometryCopied, false);
  assert.equal(s.scale.measured, true);
  assert.deepEqual(s.cameras.map((c) => c.tag), ["apt_bedroom.cam_bedside", "apt_bedroom.cam_door"]);
  assert.equal(JSON.stringify(s).includes("pose"), false);
});

test("place stencil: owner, grant and tag checks", () => {
  const opts = { ownerFloqrSubject: OWNER, nowMs: NOW };
  assert.equal(core.buildPlaceStencil(sinemaGrant(), { tag: "apt_bedroom", cameras }, { ...opts, ownerFloqrSubject: "someone_else" }).reason, "not_owner");
  assert.equal(core.buildPlaceStencil(sinemaGrant({ status: "revoked" }), { tag: "apt_bedroom", cameras }, opts).ok, false);
  assert.equal(core.buildPlaceStencil(sinemaGrant({ destinationType: "venue" }), { tag: "apt_bedroom", cameras }, opts).ok, false);
  assert.equal(core.buildPlaceStencil(sinemaGrant(), { tag: "Apt Bedroom", cameras }, opts).reason, "stencil_tag_invalid");
  assert.equal(core.buildPlaceStencil(sinemaGrant(), { tag: "apt_kitchen", cameras }, opts).reason, "camera_tag_invalid");
  assert.equal(core.buildPlaceStencil(sinemaGrant(), { tag: "apt_bedroom", cameras: [cameras[0], cameras[0]] }, opts).reason, "camera_tag_duplicate");
  const estimated = core.buildPlaceStencil(sinemaGrant(), { tag: "apt_bedroom", cameras, scaleProvenance: "estimated" }, opts);
  assert.equal(estimated.stencil.scale.measured, false);
});

function castInput(overrides = {}) {
  return {
    tag: "patron2.profile",
    displayName: "Patron Two",
    measurements: { heightCm: 178, chestCm: 98, waistCm: 82 },
    photos: [
      { photoId: "p1", kind: "face_front", attire: "fitted_clothing" },
      { photoId: "p2", kind: "body_front", attire: "fitted_clothing" }
    ],
    consent: { accepted: true, version: core.CONSENT_VERSION, scopes: ["likeness_in_own_films", "ads_in_own_films"] },
    age: { over18: true },
    ...overrides
  };
}

test("cast profile: clothed photos, consent, self-attested age not yet usable", () => {
  const out = core.buildCastProfile(castInput(), { ownerFloqrSubject: OWNER, nowMs: NOW });
  assert.equal(out.ok, true, out.reason);
  const p = out.profile;
  assert.equal(p.age.method, "self_attested");
  assert.equal(p.photos[0].storagePath, `sinema/cast/${OWNER}/${p.castId}/p1`);
  assert.ok(p.dlpLabels.includes(`consent:${p.consent.consentId}`));
  assert.equal(core.castUsable(p).reason, "age_not_verified");
  const verified = core.markAgeVerified(p, { verifier: "master_admin:uid_admin", nowMs: NOW });
  assert.equal(core.castUsable(verified.profile).ok, true);
});

test("cast profile: client cannot claim id_verified", () => {
  const out = core.buildCastProfile(castInput({ age: { over18: true, method: "id_verified" } }), { ownerFloqrSubject: OWNER, nowMs: NOW });
  assert.equal(out.profile.age.method, "self_attested");
});

test("cast profile: refuses nude capture, minors, missing consent, other people", () => {
  const opts = { ownerFloqrSubject: OWNER, nowMs: NOW };
  assert.equal(core.buildCastProfile(castInput({ photos: [{ photoId: "p1", kind: "body_front", attire: "nude" }] }), opts).reason, "attire_not_allowed");
  assert.equal(core.buildCastProfile(castInput({ photos: [{ photoId: "p1", kind: "body_front", attire: "underwear" }] }), opts).reason, "attire_not_allowed");
  assert.equal(core.buildCastProfile(castInput({ photos: [{ photoId: "p1", kind: "body_front" }] }), opts).reason, "attire_not_allowed");
  assert.equal(core.buildCastProfile(castInput({ age: { over18: false } }), opts).reason, "adult_required");
  assert.equal(core.buildCastProfile(castInput({ consent: { accepted: false } }), opts).reason, "consent_required");
  assert.equal(core.buildCastProfile(castInput({ consent: { accepted: true, version: "old", scopes: ["likeness_in_own_films"] } }), opts).reason, "consent_version_mismatch");
  assert.equal(core.buildCastProfile(castInput({ subjectFloqrUid: "uid_friend" }), opts).reason, "self_only");
  assert.equal(core.buildCastProfile(castInput({ measurements: { heightCm: 400 } }), opts).reason, "measurement_out_of_range:heightCm");
  assert.equal(core.buildCastProfile(castInput({ photos: [{ photoId: "p1", kind: "face_front", attire: "fitted_clothing", storagePath: "sinema/cast/other/x/p1" }] }), opts).reason, "photo_path_invalid");
});

test("cast profile: withdrawing consent blocks use", () => {
  const p = core.markAgeVerified(core.buildCastProfile(castInput(), { ownerFloqrSubject: OWNER, nowMs: NOW }).profile, { verifier: "admin" }).profile;
  assert.equal(core.withdrawCastConsent(p, { ownerFloqrSubject: "other" }).reason, "not_owner");
  const w = core.withdrawCastConsent(p, { ownerFloqrSubject: OWNER, nowMs: NOW }).profile;
  assert.equal(core.castUsable(w).ok, false);
});

function ctx() {
  const stencil = core.buildPlaceStencil(sinemaGrant(), { tag: "apt_bedroom", cameras }, { ownerFloqrSubject: OWNER, nowMs: NOW }).stencil;
  const cast = core.markAgeVerified(core.buildCastProfile(castInput(), { ownerFloqrSubject: OWNER, nowMs: NOW }).profile, { verifier: "admin" }).profile;
  return { stencilsByTag: { apt_bedroom: stencil }, castByTag: { "patron2.profile": cast } };
}

// Steps a patron cannot skip on any placement slot.
const REQ = Object.freeze({ categoryAllow: ["beverage"], patronOptIn: true });

test("shot record: resolves tags, carries placement and cost hooks", () => {
  const out = core.buildShotRecord({
    cameraTag: "apt_bedroom.cam_bedside",
    castTags: ["patron2.profile"],
    action: "wake_up",
    durationSec: 6,
    sceneEnd: true,
    placementSlots: [{ kind: "billboard", anchor: { x: 1, y: 2, z: 3 }, widthM: 4, heightM: 2, ...REQ }]
  }, ctx());
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.shot.pinRevisionId, "7");
  assert.equal(out.shot.placementSlots[0].status, "open");
  assert.equal(out.shot.placementSlots[0].patronOptIn, true);
  assert.deepEqual(out.shot.attempts, []);
  assert.equal(out.shot.sceneEnd, true);
});

test("shot record: rejects unknown camera, unusable cast, bad action", () => {
  const c = ctx();
  assert.equal(core.buildShotRecord({ cameraTag: "apt_bedroom.cam_closet", durationSec: 5 }, c).reason, "camera_missing");
  assert.equal(core.buildShotRecord({ cameraTag: "gym.cam_front", durationSec: 5 }, c).reason, "stencil_missing");
  assert.match(core.buildShotRecord({ cameraTag: "apt_bedroom.cam_door", castTags: ["patron9.profile"], durationSec: 5 }, c).reason, /^cast_missing/);
  assert.equal(core.buildShotRecord({ cameraTag: "apt_bedroom.cam_door", action: "fly", durationSec: 5 }, c).reason, "action_invalid");
  assert.equal(core.buildShotRecord({ cameraTag: "apt_bedroom.cam_door", durationSec: 60 }, c).reason, "duration_invalid");
});

test("ad breaks: only after scene_end shots, timed from shot order", () => {
  const shots = [
    { shotId: "s1", sequence: 1, durationSec: 6, sceneEnd: false },
    { shotId: "s2", sequence: 2, durationSec: 8, sceneEnd: true },
    { shotId: "s3", sequence: 3, durationSec: 5, sceneEnd: true }
  ];
  const ok = core.buildAdBreaks(shots, [{ afterShotId: "s2", channels: ["sitube"] }]);
  assert.equal(ok.ok, true, ok.reason);
  assert.equal(ok.adBreaks[0].atSec, 14);
  assert.deepEqual(ok.adBreaks[0].channels, ["sitube"]);
  assert.equal(core.buildAdBreaks(shots, [{ afterShotId: "s1" }]).reason, "ad_break_not_scene_end");
  assert.equal(core.buildAdBreaks(shots, [{ afterShotId: "s3" }]).reason, "ad_break_at_end");
});

test("API: gated Studio endpoint, Functions-write collections, registered", () => {
  const fn = read("sinema-stencil-functions.js");
  assert.match(fn, /verifyStudioCaller\(req, "sinema"/);
  assert.match(fn, /invoker: "public"/);
  assert.match(fn, /secrets: \[FLOQR_OIDC_JWT_SECRET, \.\.\.renderFns\.RENDER_SECRETS\]/);
  assert.match(read("index.js"), /sinemaStudioApi: require\("\.\/sinema-stencil-functions"\)\.sinemaStudioApi/);
  const dc = read("data-classification-core.js");
  for (const name of ["sinemaStencils", "sinemaCastProfiles", "sinemaShots"]) assert.match(dc, new RegExp(`"${name}"`));
  const rules = read("../firestore.rules");
  assert.doesNotMatch(rules, /sinemaStencils|sinemaCastProfiles|sinemaShots/);
  assert.match(read("../.github/workflows/functions-ci.yml"), /sinemaStudioApi/);
});

test("cast profile: ids are never taken from the client; repeated consent keeps its id", () => {
  const first = core.buildCastProfile(castInput({ castId: "cst_someone_else" }), { ownerFloqrSubject: OWNER, nowMs: NOW }).profile;
  assert.notEqual(first.castId, "cst_someone_else");
  const again = core.buildCastProfile(castInput(), { ownerFloqrSubject: OWNER, previous: first, nowMs: NOW + 1000 }).profile;
  assert.equal(again.castId, first.castId);
  assert.equal(again.consent.consentId, first.consent.consentId);
  assert.deepEqual(again.dlpLabels, first.dlpLabels);
  assert.deepEqual(again.consentHistory, []);
  const changed = core.buildCastProfile(castInput({ consent: { accepted: true, version: core.CONSENT_VERSION, scopes: ["likeness_in_own_films"] } }), { ownerFloqrSubject: OWNER, previous: first, nowMs: NOW + 2000 }).profile;
  assert.notEqual(changed.consent.consentId, first.consent.consentId);
  assert.equal(changed.consentHistory[0].consentId, first.consent.consentId);
});

test("shot record: re-save keeps attempts and sold slot state", () => {
  const c = ctx();
  const first = core.buildShotRecord({ cameraTag: "apt_bedroom.cam_door", durationSec: 5, placementSlots: [{ slotId: "slot_a", kind: "billboard", anchor: { x: 0, y: 0, z: 0 }, widthM: 2, heightM: 1, ...REQ }] }, c).shot;
  const stored = { ...first, attempts: [{ model: "luma", seconds: 5, costUsd: 1.2 }], placementSlots: first.placementSlots.map((s) => ({ ...s, status: "sold", patronOptIn: true, campaignId: "cmp_1", brand: "Acme" })) };
  const edit = core.buildShotRecord({ cameraTag: "apt_bedroom.cam_door", durationSec: 7, placementSlots: [{ slotId: "slot_a", kind: "billboard", anchor: { x: 1, y: 0, z: 0 }, widthM: 2, heightM: 1, ...REQ }] }, c).shot;
  const merged = core.mergeShotRecord(stored, edit);
  assert.equal(merged.shotId, stored.shotId);
  assert.equal(merged.durationSec, 7);
  assert.equal(merged.attempts.length, 1);
  assert.deepEqual([merged.placementSlots[0].status, merged.placementSlots[0].campaignId, merged.placementSlots[0].anchor.x], ["sold", "cmp_1", 1]);
});

test("API: writes go through an owner check, client ids are not trusted", () => {
  const fn = read("sinema-stencil-functions.js");
  assert.match(fn, /async function setOwned/);
  assert.equal((fn.match(/await setOwned\(/g) || []).length, 1);
  // cast.save builds from the stored row in a transaction and refuses another owner.
  assert.match(fn, /if \(current && current\.ownerFloqrSubject !== uid\) return \{ status: 403, error: "not_owner" \};/);
  // shot.save merges in its own transaction and refuses another owner's document.
  assert.match(fn, /if \(current && current\.ownerFloqrSubject !== uid\) return null;/);
  assert.match(fn, /core\.mergeShotRecord\(current,/);
  assert.doesNotMatch(fn, /stencilId: existing\?\.stencilId \|\| data\.stencilId/);
  assert.doesNotMatch(fn, /\.doc\([^)]*\)\.set\(built\./);
});
test("help: Si-nema help is in every FloqR language and visible to every audience tier", () => {
  const ids = ["help-sinema-virtual-set", "help-sinema-stencils", "help-sinema-cast-profile", "help-sinema-ads-placements", "help-sinema-ad-screens", "help-sinema-render"];
  const repo = read("../botdee-help-repository.js");
  const i18n = read("../floqr-i18n-help.js");
  for (const id of ids) {
    const block = repo.slice(repo.indexOf(`id: "${id}"`), repo.indexOf(`id: "${id}"`) + 2500);
    assert.match(block, /audiences: \["patron", "serviceMember", "venueAdmin", "masterAdmin"\]/, id);
    assert.equal((i18n.match(new RegExp(`"${id}": \\{`, "g")) || []).length, 10, `${id} in 10 non-English packs`);
  }
  for (const pack of ["patron", "service-member", "venue-admin", "master"]) {
    const src = read(`../floqr-help-pack-${pack}.js`);
    for (const id of ids) assert.ok(src.includes(`"id":"${id}"`), `${id} in ${pack} pack`);
  }
});

function screenCtx() {
  const screens = [
    { tag: "main_st.scr_billboard", kind: "digital_billboard", surfaceId: "obj-bb", widthM: 14, heightM: 4.8, pixelWidth: 1400, pixelHeight: 480 },
    { tag: "main_st.scr_truck_side", kind: "led_truck", surfaceId: "obj-truck", widthM: 4, heightM: 2, pixelWidth: 1920, pixelHeight: 960, face: "right" }
  ];
  const out = core.buildPlaceStencil(sinemaGrant(), { tag: "main_st", cameras: [{ tag: "main_st.cam_wide", cameraId: "c1" }], screens }, { ownerFloqrSubject: OWNER, nowMs: NOW });
  assert.equal(out.ok, true, out.reason);
  return { stencil: out.stencil, ctx: { stencilsByTag: { main_st: out.stencil }, castByTag: {} } };
}

test("screens: catalog surfaces on a stencil, ids not geometry", () => {
  const { stencil } = screenCtx();
  assert.equal(core.SCREEN_KINDS.length, 8);
  const truck = stencil.screens.find((s) => s.kind === "led_truck");
  assert.equal(truck.mount, "vehicle");
  assert.equal(truck.face, "right");
  assert.equal(truck.aspect, 2);
  const bb = stencil.screens.find((s) => s.kind === "digital_billboard");
  assert.equal(bb.maxBrandsPerScene, 3);
  assert.equal(JSON.stringify(stencil.screens).includes("corners"), false);
  const bad = core.buildPlaceStencil(sinemaGrant(), { tag: "main_st", cameras: [{ tag: "main_st.cam_wide", cameraId: "c1" }], screens: [{ tag: "other.scr_x", kind: "led_poster", surfaceId: "o", widthM: 1, heightM: 1, pixelWidth: 100, pixelHeight: 100 }] }, { ownerFloqrSubject: OWNER, nowMs: NOW });
  assert.equal(bad.reason, "screen_tag_invalid");
  const window = core.buildPlaceStencil(sinemaGrant(), { tag: "main_st", cameras: [{ tag: "main_st.cam_wide", cameraId: "c1" }], screens: [{ tag: "main_st.scr_glass", kind: "window_ad", surfaceId: "w", widthM: 2, heightM: 1.5, pixelWidth: 1200, pixelHeight: 900 }] }, { ownerFloqrSubject: OWNER, nowMs: NOW });
  assert.deepEqual(window.stencil.screens[0].licenceNeeds, ["shop_location_licence_or_fictional_shopfront", "advertiser_trademark_licence"]);
});

test("screens: shot slots enforce minimum screen time per surface and appearance", () => {
  const { ctx } = screenCtx();
  const slot = (extra) => ({ kind: "screen", screenTag: "main_st.scr_truck_side", ...REQ, ...extra });
  const pull = core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 6, placementSlots: [slot({ appearance: "hero_pullup", onScreenSec: 4.5 })] }, ctx);
  assert.equal(pull.ok, true, pull.reason);
  const s = pull.shot.placementSlots[0];
  assert.deepEqual([s.compositing, s.surfaceKind, s.appearance, s.creative], ["post_composite", "led_truck", "hero_pullup", null]);
  assert.equal(core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 6, placementSlots: [slot({ appearance: "hero_pullup", onScreenSec: 3 })] }, ctx).reason, "screen_time_below_minimum:4");
  assert.equal(core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 3, placementSlots: [slot({ appearance: "pass_by", onScreenSec: 5 })] }, ctx).reason, "screen_time_exceeds_shot");
  assert.equal(core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 5, placementSlots: [{ kind: "screen", screenTag: "main_st.scr_nope", ...REQ }] }, ctx).reason, "screen_missing");
});

test("screens: creative binds only to a sold, opted-in slot and survives re-save", () => {
  const { ctx } = screenCtx();
  const shot = core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 5, placementSlots: [{ slotId: "slot_bb", kind: "screen", screenTag: "main_st.scr_billboard", ...REQ }] }, ctx).shot;
  const open = shot.placementSlots[0];
  assert.equal(core.bindScreenCreative(open, { creativeId: "cr_1", mediaType: "video", aspect: 2.9, durationSec: 15 }).reason, "screen_not_sold_or_opted_in");
  const sold = { ...open, status: "sold", patronOptIn: true, campaignId: "cmp_1" };
  assert.equal(core.bindScreenCreative(sold, { creativeId: "cr_1", mediaType: "video", aspect: 2.9 }).reason, "creative_duration_required");
  const bound = core.bindScreenCreative(sold, { creativeId: "cr_1", mediaType: "video", aspect: 16 / 9, durationSec: 15 }).slot;
  assert.deepEqual([bound.creative.fit, bound.creative.aspectMismatch, bound.creative.loop, bound.creative.campaignId], ["contain", true, true, "cmp_1"]);
  const exact = core.bindScreenCreative(sold, { creativeId: "cr_2", mediaType: "image", aspect: 1400 / 480 }).slot;
  assert.equal(exact.creative.fit, "cover");
  const stored = { ...shot, placementSlots: [bound] };
  const edit = core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 6, placementSlots: [{ slotId: "slot_bb", kind: "screen", screenTag: "main_st.scr_billboard", ...REQ }] }, ctx).shot;
  assert.equal(core.mergeShotRecord(stored, edit).placementSlots[0].creative.creativeId, "cr_1");
});

test("slots: category and opt-in cannot be skipped; description and tags auto-fill", () => {
  const { ctx } = screenCtx();
  const save = (extra) => core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 6, placementSlots: [{ kind: "screen", screenTag: "main_st.scr_truck_side", appearance: "hero_pullup", onScreenSec: 4, ...extra }] }, ctx);
  assert.equal(save({ patronOptIn: true }).reason, "placement_category_required");
  assert.equal(save({ patronOptIn: true, categoryAllow: [] }).reason, "placement_category_required");
  assert.equal(save({ patronOptIn: true, categoryAllow: ["weapons"] }).reason, "placement_category_invalid");
  assert.equal(save({ categoryAllow: ["beverage"] }).reason, "placement_optin_required");
  assert.equal(save({ categoryAllow: ["beverage"], patronOptIn: "yes" }).reason, "placement_optin_required");
  const auto = save(REQ).shot.placementSlots[0];
  assert.deepEqual([auto.descriptionSource, auto.tagsSource], ["auto", "auto"]);
  assert.match(auto.description, /LED ad truck \(hero pullup\) in main st/);
  assert.deepEqual(auto.tags, ["led_truck", "hero_pullup", "main_st"]);
  assert.deepEqual(auto.categoryAllow, ["beverage"]);
  const own = save({ ...REQ, description: "Truck pulls up at the light", tags: ["DC", "morning", "bad tag!"] }).shot.placementSlots[0];
  assert.deepEqual([own.description, own.descriptionSource, own.tags, own.tagsSource], ["Truck pulls up at the light", "patron", ["dc", "morning"], "patron"]);
  const off = save({ categoryAllow: ["food"], patronOptIn: false }).shot.placementSlots[0];
  assert.equal(off.patronOptIn, false);
});

test("slots: a re-save takes the patron's new opt-in answer until the slot is offered or sold", () => {
  const { ctx } = screenCtx();
  const save = (patronOptIn) => core.buildShotRecord({ cameraTag: "main_st.cam_wide", durationSec: 5, placementSlots: [{ slotId: "slot_t", kind: "screen", screenTag: "main_st.scr_truck_side", categoryAllow: ["tech"], patronOptIn }] }, ctx).shot;
  const stored = save(true);
  assert.equal(core.mergeShotRecord(stored, save(false)).placementSlots[0].patronOptIn, false);
  const sold = { ...stored, placementSlots: stored.placementSlots.map((slot) => ({ ...slot, status: "sold", campaignId: "cmp_1" })) };
  assert.equal(core.mergeShotRecord(sold, save(false)).placementSlots[0].patronOptIn, true, "a sold slot keeps its opt-in");
});

test("screens: billboard rotates up to 3 brands per scene, others 1", () => {
  const { stencil } = screenCtx();
  const mk = (screenTag, kind, campaignId) => ({ placementSlots: [{ kind: "screen", stencilTag: "main_st", screenTag, surfaceKind: kind, creative: { campaignId, creativeId: `cr_${campaignId}` } }] });
  const bb = (c) => mk("main_st.scr_billboard", "digital_billboard", c);
  assert.equal(core.checkScreenRotation([bb("a"), bb("b"), bb("c")], { main_st: stencil }).ok, true);
  assert.equal(core.checkScreenRotation([bb("a"), bb("b"), bb("c"), bb("d")], { main_st: stencil }).reason, "screen_rotation_over_cap:main_st.scr_billboard");
  const tr = (c) => mk("main_st.scr_truck_side", "led_truck", c);
  assert.equal(core.checkScreenRotation([tr("a"), tr("a")], { main_st: stencil }).ok, true);
  assert.equal(core.checkScreenRotation([tr("a"), tr("b")], { main_st: stencil }).ok, false);
});
