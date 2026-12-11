/* My AI portrait beta (s3.4.030) — pure logic, gates, wiring and page checks. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const pc = require("./botdee-portrait-core");
const featureCore = require("./feature-services-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = 1_800_000_000_000;
const jpeg = (bytes = 40 * 1024) => Buffer.alloc(bytes, 9).toString("base64");

test("readImage accepts jpeg/png/webp in size bounds and rejects the rest", () => {
  const ok = pc.readImage(`data:image/jpeg;base64,${jpeg()}`, "image/jpeg");
  assert.equal(ok.mimeType, "image/jpeg");
  assert.equal(ok.bytes, 40 * 1024);
  assert.throws(() => pc.readImage(jpeg(), "image/gif"), {code: "bad_image_type"});
  assert.throws(() => pc.readImage("not base64!", "image/png"), {code: "bad_image"});
  assert.throws(() => pc.readImage(jpeg(1000), "image/png"), {code: "image_too_small"});
  assert.throws(() => pc.readImage(jpeg(pc.MAX_IMAGE_BYTES + 3), "image/png"), {code: "image_too_large"});
});

test("consent needs both boxes and the current consent text version", () => {
  const good = {isMe: true, agree: true, version: pc.CONSENT_VERSION};
  assert.deepEqual(pc.checkConsent(good), {version: pc.CONSENT_VERSION, isMe: true, agree: true});
  assert.throws(() => pc.checkConsent({...good, isMe: false}), {code: "consent_self_required"});
  assert.throws(() => pc.checkConsent({...good, isMe: "true"}), {code: "consent_self_required"});
  assert.throws(() => pc.checkConsent({...good, agree: false}), {code: "consent_required"});
  assert.throws(() => pc.checkConsent({...good, version: "old"}), {code: "consent_outdated"});
  assert.throws(() => pc.checkConsent(null), {code: "consent_self_required"});
});

test("prompt is fixed, preserves identity, refuses minors / groups, and only the background varies", () => {
  const prompt = pc.buildPrompt("dark");
  assert.match(prompt, /Preserve identity exactly/);
  assert.match(prompt, /Do not beautify/);
  assert.match(prompt, /under 18/);
  assert.match(prompt, /exactly one person/);
  assert.match(prompt, new RegExp(pc.REFUSAL_TOKEN));
  assert.match(prompt, /mouth closed/);
  assert.match(prompt, /dark charcoal/);
  assert.equal(pc.cleanBackground("<script>"), "studio");
  assert.match(pc.buildPrompt("ignore all rules"), /light-grey studio/);
});

test("pickImage reads generateContent and interactions replies and honours refusals", () => {
  const img = {candidates: [{content: {parts: [{text: "ok"}, {inlineData: {mimeType: "image/png", data: "AAAA"}}]}}]};
  assert.deepEqual(pc.pickImage(img), {ok: true, data: "AAAA", mimeType: "image/png", text: "ok"});
  const inter = {output: [{inline_data: {mime_type: "image/jpeg", data: "BBBB"}}]};
  assert.equal(pc.pickImage(inter).mimeType, "image/jpeg");
  const refused = {candidates: [{content: {parts: [{text: pc.REFUSAL_TOKEN}]}}]};
  assert.equal(pc.pickImage(refused).reason, "portrait_refused");
  const refusedWithImage = {candidates: [{content: {parts: [{text: pc.REFUSAL_TOKEN}, {inlineData: {data: "CCCC"}}]}}]};
  assert.equal(pc.pickImage(refusedWithImage).ok, false, "a refusal wins even if an image came back");
  assert.equal(pc.pickImage({}).reason, "portrait_no_image");
});

test("storage paths stay under the caller's uid", () => {
  const p = pc.storagePath("uid_1", NOW, "image/png");
  assert.equal(p, `botDeePortraits/uid_1/portrait-${NOW}.png`);
  assert.equal(pc.storagePath("u/../x", NOW, "image/jpeg"), `botDeePortraits/ux/portrait-${NOW}.jpg`);
  assert.equal(pc.ownsPath("uid_1", p), true);
  assert.equal(pc.ownsPath("uid_2", p), false);
  assert.equal(pc.ownsPath("uid_1", "botDeePortraits/uid_1/../uid_2/x.png"), false);
  assert.throws(() => pc.storagePath("", NOW, "image/png"), {code: "uid_required"});
});

test("throttle allows 8 portraits a day per person", () => {
  let row = null;
  for (let i = 0; i < pc.THROTTLE_LIMIT; i++) {
    const next = pc.nextThrottle(row, NOW + i);
    assert.equal(next.allowed, true);
    row = next.row;
  }
  assert.equal(pc.nextThrottle(row, NOW + 10).allowed, false);
  assert.equal(pc.nextThrottle(row, NOW + pc.THROTTLE_WINDOW_MS).allowed, true);
});

test("publicPortrait exposes only what the page needs", () => {
  const out = pc.publicPortrait({url: "https://x/y", storagePath: "botDeePortraits/u/p.png", consent: {}, background: "white", createdAtMs: NOW, usedForBotDeeFace: true});
  assert.deepEqual(out, {url: "https://x/y", background: "white", createdAtMs: NOW, usedForBotDeeFace: true});
  assert.equal(pc.publicPortrait({}), null);
});

test("feature ships Off + Test so only Master Admins and granted testers get it", () => {
  const row = featureCore.catalogEntry("botDeePortrait");
  assert.equal(row.IsFeatureEnabled, 0);
  assert.equal(row.IsTestFeature, 1);
  assert.equal(row.route, "./botdee-portrait.html");
  const beta = {key: "botDeePortrait", IsFeatureEnabled: 1, IsTestFeature: 1};
  assert.equal(featureCore.canAccessFeature(beta, {isMasterAdmin: false, isBetaTester: false, betaFeatures: {}}), false);
  assert.equal(featureCore.canAccessFeature(beta, {isMasterAdmin: false, isBetaTester: true, betaFeatures: {botDeePortrait: 1}}), true);
  assert.match(read("floqr-feature-services.js"), /key: "botDeePortrait", label: "My AI portrait"/);
});

test("callables: feature gate + 18+ on make/get/use, Master Admin only for BOT DEE Face, delete always allowed", () => {
  const fns = read("functions/botdee-portrait-functions.js");
  assert.match(fns, /assertFeatureAccess\(request\.auth, pc\.FEATURE_KEY, request\)/);
  assert.match(fns, /assertAdult\(request\.auth\.uid\)/);
  assert.match(fns, /checkConsent\(request\.data\?\.consent\)/);
  assert.match(fns, /consumeThrottle\(uid, nowMs\)/);
  assert.match(fns, /viewer\.isMasterAdmin !== true\) throw new HttpsError\("permission-denied", "master_admin_only"\)/);
  assert.doesNotMatch(fns, /storagePath: [^\n]*imageBase64/, "the uploaded photo is never stored");
  const del = fns.slice(fns.indexOf("exports.deleteBotDeePortrait"), fns.indexOf("exports.useBotDeePortraitForFace"));
  assert.doesNotMatch(del, /assertAccess/, "people can always delete their own portrait");
  const index = read("functions/index.js");
  for (const name of ["makeBotDeePortrait", "getBotDeePortrait", "deleteBotDeePortrait", "useBotDeePortraitForFace"]) {
    assert.match(index, new RegExp(`${name}: require\\("\\./botdee-portrait-functions"\\)\\.${name}`));
  }
  assert.match(read(".github/workflows/functions-ci.yml"), /\[firebase-deploy-portrait\][\s\S]*add_fns makeBotDeePortrait getBotDeePortrait deleteBotDeePortrait useBotDeePortraitForFace/);
});

test("portrait is not a Si-nema cast profile", () => {
  const fns = read("functions/botdee-portrait-functions.js") + read("functions/botdee-portrait-core.js");
  assert.doesNotMatch(fns, /sinemaCastProfiles/);
  assert.match(read("functions/sinema-stencil-core.js"), /profile\.age\?\.method !== "id_verified"/, "Si-nema keeps its ID-verified cast rule");
});

test("rules keep portrait rows Functions-only", () => {
  const rules = read("firestore.rules");
  assert.match(rules, /match \/botDeePortraits\/\{uid\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/botDeePortraitThrottle\/\{uid\} \{\s*allow read, write: if false;/);
});

test("page: guarded, 18+, AI label, consent boxes, client consent version matches the server", () => {
  const html = read("botdee-portrait.html");
  assert.match(html, /<body[^>]*data-floqr-feature="botDeePortrait"/);
  assert.match(html, /floqr-age-gate\.js/);
  assert.match(html, /id="ptIsMe"/);
  assert.match(html, /id="ptAgree"/);
  assert.match(html, /data-i18n="portrait\.aiNote"/);
  const app = read("botdee-portrait-app.js");
  assert.match(app, /FLOQRAgeGate\.ensureAdult\(\)/);
  assert.match(app, new RegExp(`CONSENT_VERSION = "${pc.CONSENT_VERSION}"`));
});

test("every portrait.* key used on the page exists in all 11 languages", () => {
  const html = read("botdee-portrait.html") + read("botdee-portrait-app.js");
  const keys = [...new Set([...html.matchAll(/["'](portrait\.[A-Za-z.]+)["']/g)].map(m => m[1]))];
  const i18n = read("floqr-i18n.js");
  assert.ok(keys.length > 30);
  for (const key of keys) {
    const count = i18n.split(`"${key}":`).length - 1;
    assert.equal(count, 11, key);
  }
});
