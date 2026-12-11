"use strict";
/* Si-nema character step: consent and the 18+ / ID check are asked at the time of use. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("./sinema-stencil-core");
const cast = require("./sinema-cast-functions");

const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
const OWNER = "uid_don";
const CONSENT = { accepted: true, version: core.CONSENT_VERSION || "sinema-cast-2026-12", scopes: ["likeness_in_own_films"] };

function pendingProfile() {
  const built = core.buildCastProfile({ tag: "don.profile", displayName: "Don", measurements: { heightCm: 180 } }, { ownerFloqrSubject: OWNER, nowMs: 1000 });
  assert.equal(built.ok, true, built.reason);
  return built.profile;
}

test("a cast profile can be saved before consent; it is pending and never usable", () => {
  const profile = pendingProfile();
  assert.equal(profile.status, "pending");
  assert.equal(profile.consent.status, "pending");
  assert.equal(profile.age.method, "pending");
  assert.deepEqual(core.castNeeds(profile), ["consent", "adult", "id_check"]);
  assert.equal(core.castUsable(profile).ok, false);
});

test("consent at the time of use activates the profile; renders still wait for the ID check", () => {
  const out = core.recordCastConsent(pendingProfile(), { consent: CONSENT, age: { over18: true } }, { ownerFloqrSubject: OWNER, nowMs: 2000 });
  assert.equal(out.ok, true, out.reason);
  assert.equal(out.profile.status, "active");
  assert.equal(out.profile.age.method, "self_attested");
  assert.deepEqual(core.castNeeds(out.profile), ["id_check"]);
  assert.equal(core.castUsable(out.profile).reason, "age_not_verified");
  const verified = core.markAgeVerified(out.profile, { verifier: "admin@example.com" });
  assert.deepEqual(core.castNeeds(verified.profile), []);
  assert.equal(core.castUsable(verified.profile).ok, true);
});

test("only the person in the profile can consent, and consent needs 18+ and the own-films scope", () => {
  const profile = pendingProfile();
  assert.equal(core.recordCastConsent(profile, { consent: CONSENT, age: { over18: true } }, { ownerFloqrSubject: "someone_else" }).reason, "not_owner");
  assert.equal(core.recordCastConsent(profile, { consent: CONSENT, age: { over18: false } }, { ownerFloqrSubject: OWNER }).reason, "adult_required");
  assert.equal(core.recordCastConsent(profile, { consent: { ...CONSENT, scopes: [] }, age: { over18: true } }, { ownerFloqrSubject: OWNER }).reason, "consent_scope_required");
  assert.equal(core.recordCastConsent(profile, { consent: { ...CONSENT, accepted: false }, age: { over18: true } }, { ownerFloqrSubject: OWNER }).reason, "consent_required");
});

test("a client cannot claim id_verified, and withdrawn consent stays withdrawn when photos are added", () => {
  const consented = core.recordCastConsent(pendingProfile(), { consent: CONSENT, age: { over18: true, method: "id_verified" } }, { ownerFloqrSubject: OWNER });
  assert.equal(consented.profile.age.method, "self_attested");
  const withdrawn = core.withdrawCastConsent(consented.profile, { ownerFloqrSubject: OWNER }).profile;
  const again = core.buildCastProfile({ tag: "don.profile", measurements: { heightCm: 180 }, photos: [{ photoId: "p1", kind: "face_front", attire: "fitted_clothing" }] }, { ownerFloqrSubject: OWNER, previous: withdrawn });
  assert.equal(again.ok, true, again.reason);
  assert.equal(again.profile.status, "withdrawn");
  assert.equal(core.castUsable(again.profile).ok, false);
});

test("reference prompts ask for the same clothed adult on a plain background", () => {
  assert.deepEqual(cast.REFERENCE_VIEWS.map((v) => v.view), ["face_front", "face_three_quarter_left", "face_three_quarter_right", "body_front"]);
  for (const view of cast.REFERENCE_VIEWS) {
    const prompt = cast.referencePrompt(view, "Don");
    assert.match(prompt, /same adult person/);
    assert.match(prompt, /Fully clothed/);
    assert.match(prompt, /consent/);
  }
});

test("image replies: only real JPEG/PNG bytes are kept", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  assert.equal(cast.sniffImage(png), "image/png");
  assert.equal(cast.sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(cast.sniffImage(Buffer.from("GIF89a")), "");
  const reply = { candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: png.toString("base64") } }] } }] };
  assert.equal(cast.parseImageReply(reply).mediaType, "image/png");
  assert.equal(cast.parseImageReply({ output: [{ type: "image", data: png.toString("base64") }] }).ok, true);
  assert.equal(cast.parseImageReply({ candidates: [] }).reason, "gemini_no_image");
  assert.equal(cast.parseImageReply({ output: [{ data: Buffer.from("not an image").toString("base64") }] }).reason, "gemini_image_invalid");
});

test("cast actions are on the Studio API; ID verification is Master Admin only and audited", () => {
  for (const action of ["cast.photo.upload", "cast.consent", "cast.withdrawConsent", "cast.pendingIdChecks", "cast.verifyAge", "cast.reference.generate"]) {
    assert.equal(typeof cast.CAST_ACTIONS[action], "function", action);
  }
  const api = read("sinema-stencil-functions.js");
  assert.match(api, /\.\.\.castFns\.CAST_ACTIONS/);
  assert.match(api, /caller\.auth\);/);
  const src = read("sinema-cast-functions.js");
  const verify = src.slice(src.indexOf('async "cast.verifyAge"'), src.indexOf('async "cast.reference.generate"'));
  assert.match(verify, /if \(!isServerAdminAuth\(auth\)\) return \[403, \{ error: "master_admin_only" \}\];/);
  assert.match(verify, /reason_required/);
  assert.match(verify, /await audit\(/);
  const generate = src.slice(src.indexOf('async "cast.reference.generate"'));
  assert.match(generate, /if \(!core\.castUsable\(profile\)\.ok\) return needsReply\(profile\);/);
});

test("render.start names each cast member's missing step instead of a bare refusal", () => {
  const src = read("sinema-render-functions.js");
  assert.match(src, /castNeeds: stencilCore\.castNeeds\(profile\)|needs: stencilCore\.castNeeds\(profile\)/);
  assert.match(src, /\.\.\.\(castNeeds\.length \? \{ castNeeds \} : \{\}\)/);
});

test("re-saving a profile keeps its photos; a shot may name a cast member whose consent is pending", () => {
  const withPhoto = core.buildCastProfile({ tag: "don.profile", measurements: { heightCm: 180 }, photos: [{ photoId: "p1", kind: "face_front", attire: "fitted_clothing" }] }, { ownerFloqrSubject: OWNER, previous: pendingProfile() });
  const renamed = core.buildCastProfile({ tag: "don.profile", displayName: "Donald", measurements: { heightCm: 181 } }, { ownerFloqrSubject: OWNER, previous: withPhoto.profile });
  assert.equal(renamed.profile.photos.length, 1);
  const src = read("sinema-stencil-core.js");
  const shot = src.slice(src.indexOf("function buildShotRecord"));
  assert.match(shot, /cast_missing:\$\{tag\}/);
  assert.match(shot, /consent_withdrawn:\$\{tag\}/);
  assert.doesNotMatch(shot.slice(0, shot.indexOf("const action")), /castUsable\(/, "shot.save does not demand consent up front");
});

test("reference set is built one view per call and keeps one run", () => {
  const profile = { consent: { consentId: "cns_1" }, photos: [{ photoId: "p1" }] };
  const one = cast.mergeReferenceView(profile, { runId: "ref_a1", view: { view: "body_front" }, model: "m", nowMs: 1 });
  const two = cast.mergeReferenceView({ ...profile, referenceSet: one }, { runId: "ref_a1", view: { view: "face_front" }, model: "m", nowMs: 2 });
  assert.deepEqual(two.views.map((v) => v.view), ["face_front", "body_front"]);
  assert.equal(two.complete, false);
  const fresh = cast.mergeReferenceView({ ...profile, referenceSet: two }, { runId: "ref_b2", view: { view: "face_front" }, model: "m", nowMs: 3 });
  assert.equal(fresh.views.length, 1, "a new run starts a new set");
  const src = read("sinema-cast-functions.js");
  assert.match(src, /const GEMINI_CALL_MS = 80000;/);
  const generate = src.slice(src.indexOf('async "cast.reference.generate"'));
  assert.equal((generate.match(/callGeminiImage\(/g) || []).length, 1, "one Gemini call per request");
  assert.match(generate, /current\.consent\?\.consentId !== consentId/, "a view is saved only under the consent it was made under");
});

test("likeness storage: new paths per upload and view, one sweep that never touches current paths", () => {
  const live = cast.livePaths({ consent: { status: "active" }, photos: [{ storagePath: "a/p1" }], referenceSet: { views: [{ storagePath: "a/reference/r1/face_front-1.png" }] } });
  assert.deepEqual([...live], ["a/p1", "a/reference/r1/face_front-1.png"]);
  assert.deepEqual([...cast.livePaths({ consent: { status: "withdrawn" }, photos: [{ storagePath: "a/p1" }], referenceSet: { views: [{ storagePath: "x" }] } })], ["a/p1"], "no reference is live once consent is gone");
  const kept = core.buildCastProfile({ tag: "don.profile", measurements: { heightCm: 180 } }, { ownerFloqrSubject: OWNER, previous: { ...pendingProfile(), sweepDueAtMs: 5, referenceSetDeletedAtMs: 7 } });
  assert.equal(kept.profile.sweepDueAtMs, 5);
  assert.equal(kept.profile.referenceSetDeletedAtMs, 7);
  const src = read("sinema-cast-functions.js");
  assert.doesNotMatch(src, /pendingStorageDeletes|deleteFiles\(/, "no queued path deletes and no prefix deletes");
  assert.match(src, /if \(live\.has\(file\.name\)\) continue;/);
  assert.match(src, /readAtMs - created < SWEEP_GRACE_MS/);
  const upload = src.slice(src.indexOf('async "cast.photo.upload"'), src.indexOf('async "cast.consent"'));
  assert.match(upload, /const photoId = `/, "the server mints a new photo id per upload");
  assert.doesNotMatch(upload, /data\.photoId/);
  const withdraw = src.slice(src.indexOf('async "cast.withdrawConsent"'), src.indexOf('async "cast.cleanup"'));
  assert.match(withdraw, /consent_not_active/);
  assert.doesNotMatch(withdraw, /\[503/, "a failed sweep never fails the withdrawal");
  const generate = src.slice(src.indexOf('async "cast.reference.generate"'));
  assert.match(generate, /\$\{view\.view\}-\$\{uniqueSuffix\(\)\}/, "each attempt gets its own path");
  assert.match(generate, /Number\(other\.startedAtMs \|\| other\.generatedAtMs\) > startedAtMs/);
  assert.match(generate, /sourcePhotoIds = images\.map/);
  const pending = src.slice(src.indexOf('async "cast.pendingIdChecks"'), src.indexOf('async "cast.verifyAge"'));
  assert.match(pending, /where\("age\.method", "==", "self_attested"\)/);
  assert.match(pending, /startAfter\(after\)/);
  const fn = read("sinema-stencil-functions.js");
  const save = fn.slice(fn.indexOf('async "cast.save"'), fn.indexOf('async "cast.list"'));
  for (const field of ["consent", "age", "photos"]) assert.match(save, new RegExp(`delete fields\\.${field};`));
  assert.match(fn, /castFns\.sweepDue\(uid, rows\)/);
});

test("reference runs: a set keeps its start time and the photos that were actually sent", () => {
  const profile = { consent: { consentId: "cns_1" }, photos: [{ photoId: "p1" }, { photoId: "p2" }] };
  const one = cast.mergeReferenceView(profile, { runId: "ref_a1", view: { view: "face_front" }, model: "m", nowMs: 10, startedAtMs: 5, sourcePhotoIds: ["p1"] });
  const two = cast.mergeReferenceView({ ...profile, referenceSet: one }, { runId: "ref_a1", view: { view: "body_front" }, model: "m", nowMs: 20, startedAtMs: 15, sourcePhotoIds: ["p1", "p2"] });
  assert.equal(two.startedAtMs, 5, "later views keep the run's start");
  assert.deepEqual(two.views.find((v) => v.view === "face_front").sourcePhotoIds, ["p1"]);
  assert.deepEqual(two.views.find((v) => v.view === "body_front").sourcePhotoIds, ["p1", "p2"]);
});

test("cast.save: New profile never overwrites a same-tag profile, and updates keep the tag", () => {
  const fn = read("sinema-stencil-functions.js");
  const save = fn.slice(fn.indexOf('async "cast.save"'), fn.indexOf('async "cast.list"'));
  assert.match(save, /if \(previous && data\.create === true\) return \[409, \{ error: "cast_tag_taken"/);
  assert.match(save, /if \(current\) fields\.tag = current\.tag;/);
});

test("round 5: consent-bound views, orphan-safe stores, one-photo-set runs, exact sweep clearing, tag locks", () => {
  const src = read("sinema-cast-functions.js");
  assert.match(src, /async function reserveSweep/);
  assert.match(src, /await reserveSweep\(castId\);\n\s+const url = await saveWithToken/, "a sweep is owed before any file is stored");
  assert.match(src, /stored && stored === seen && stored <= readAtMs/);
  const generate = src.slice(src.indexOf('async "cast.reference.generate"'));
  assert.match(generate, /reference_sources_changed/);
  assert.match(generate, /storeThenRecord\(/);
  for (const name of ['async "cast.photo.upload"', 'async "cast.withdrawConsent"', 'async "cast.reference.generate"']) {
    const body = src.slice(src.indexOf(name), src.indexOf("\n  },", src.indexOf(name)));
    assert.doesNotMatch(body, /await sweepCastStorage\(/, name + " sweeps best-effort only");
  }
  const one = cast.mergeReferenceView({ consent: { consentId: "c" } }, { runId: "ref_a1", view: { view: "face_front" }, model: "m", nowMs: 1, startedAtMs: 1, sourcePhotoIds: ["p1"] });
  const two = cast.mergeReferenceView({ consent: { consentId: "c" }, referenceSet: one }, { runId: "ref_a1", view: { view: "body_front" }, model: "m", nowMs: 2, startedAtMs: 2, sourcePhotoIds: ["p9"] });
  assert.deepEqual(two.sourcePhotoIds, ["p1"], "the set keeps the photos its first view used");
  const fn = read("sinema-stencil-functions.js");
  assert.match(fn, /const lock = id \? null : await tx\.get\(lockRef\);/);
  assert.match(fn, /if \(!current\) tx\.set\(lockRef,/);
  assert.match(read("data-classification-core.js"), /"sinemaCastTags", "ownMaster"/);
});

test("merge blockers: a new consent ends old views; a view needs all its photos still on file", () => {
  const live = cast.livePaths({ consent: { status: "active", consentId: "c2" }, photos: [], referenceSet: { views: [{ storagePath: "old", consentId: "c1" }, { storagePath: "new", consentId: "c2" }] } });
  assert.deepEqual([...live], ["new"], "views from an earlier consent are not live");
  const src = read("sinema-cast-functions.js");
  const consent = src.slice(src.indexOf('async "cast.consent"'), src.indexOf('async "cast.withdrawConsent"'));
  assert.match(consent, /next\.profile\.consent\.consentId !== set\.consentId/);
  assert.match(consent, /sweepDueAtMs: Date\.now\(\)/);
  const generate = src.slice(src.indexOf('async "cast.reference.generate"'));
  assert.match(generate, /sourcePhotoIds\.every\(\(id\) => onFile\.has\(id\)\)/);
});
