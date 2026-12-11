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
  for (const action of ["cast.photo.upload", "cast.consent", "cast.verifyAge", "cast.reference.generate"]) {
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
