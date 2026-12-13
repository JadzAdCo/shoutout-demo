"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const render = require("./sinema-render-core");
const stencilCore = require("./sinema-stencil-core");

function shot(overrides = {}) {
  return {
    kind: "sinema-shot",
    shotId: "sht_abc123",
    stencilTag: "apt_bedroom",
    cameraTag: "apt_bedroom.cam_bedside",
    castTags: [],
    action: "wake_up",
    durationSec: 6,
    direction: "Morning light through the blinds.",
    modelRoute: "auto",
    placementSlots: [],
    attempts: [],
    guide: { start: { url: "https://x/start.jpg", mediaType: "image/jpeg" } },
    ...overrides
  };
}

const CLIP = { url: "https://x/clip.mp4", mediaType: "video/mp4", durationSec: 6 };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom"), Buffer.alloc(20)]);

test("guide parts: type is sniffed, not trusted", () => {
  assert.equal(render.checkGuidePart("start", "image/jpeg", JPEG).ok, true);
  assert.equal(render.checkGuidePart("end", "image/png", PNG).ok, true);
  assert.equal(render.checkGuidePart("clip", "video/mp4", MP4).ok, true);
  assert.equal(render.checkGuidePart("start", "image/png", JPEG).reason, "guide_type_mismatch");
  assert.equal(render.checkGuidePart("clip", "video/webm", MP4).reason, "guide_type_invalid");
  assert.equal(render.checkGuidePart("cast", "image/jpeg", JPEG).reason, "guide_part_invalid");
  assert.equal(render.checkGuidePart("start", "image/jpeg", Buffer.alloc(render.GUIDE_MAX_BYTES.start + 1, 0xff)).reason, "guide_too_large");
});

test("clip duration is measured on the server, plain and fragmented MP4", () => {
  const fs = require("fs");
  const path = require("path");
  const dir = path.join(__dirname, "test-fixtures", "sinema");
  assert.equal(render.mp4DurationSec(fs.readFileSync(path.join(dir, "guide-5s.mp4"))), 5);
  assert.equal(render.mp4DurationSec(fs.readFileSync(path.join(dir, "guide-5s-fragmented.mp4"))), 5);
  assert.equal(render.mp4DurationSec(MP4), null);
  assert.equal(render.mp4DurationSec(Buffer.from("not a video")), null);
});

test("routing: set_locked to Luma, face_closeup to Omni, auto by guide clip", () => {
  assert.equal(render.chooseProvider(shot({ modelRoute: "set_locked" }), {}), "luma");
  assert.equal(render.chooseProvider(shot({ modelRoute: "face_closeup" }), { clip: CLIP }), "omni");
  assert.equal(render.chooseProvider(shot(), { clip: CLIP }), "luma");
  assert.equal(render.chooseProvider(shot(), { start: {} }), "omni");
  assert.equal(render.chooseProvider(shot(), { clip: CLIP }, "omni"), "omni");
});

test("Luma: a guide clip becomes a set-locked video_edit", () => {
  const s = shot({ guide: { clip: CLIP } });
  const out = render.lumaRequest({ shot: s, guide: s.guide, prompt: "p" });
  assert.equal(out.ok, true);
  assert.equal(out.url, "https://agents.lumalabs.ai/v1/generations");
  assert.equal(out.body.model, "ray-3.2");
  assert.equal(out.body.type, "video_edit");
  assert.deepEqual(out.body.source, { url: CLIP.url, media_type: "video/mp4" });
  assert.equal(out.body.video.edit.strength, "adhere_2");
  assert.equal(out.body.video.edit.controls.depth.enabled, true);
  assert.equal(out.body.video.edit.controls.face.enabled, false);
  assert.equal(out.body.video.keyframes, undefined);
  assert.ok(!JSON.stringify(out.body).includes("Bearer"));
  const long = render.lumaRequest({ shot: s, guide: { clip: { ...CLIP, durationSec: 19 } }, prompt: "p" });
  assert.equal(long.reason, "guide_clip_too_long");
});

test("Luma: frames only becomes image-to-video with start and end frames", () => {
  const s = shot({ guide: { start: { url: "https://x/s.jpg" }, end: { url: "https://x/e.jpg" } } });
  const out = render.lumaRequest({ shot: s, guide: s.guide, prompt: "p", resolution: "1080p" });
  assert.equal(out.body.type, "video");
  assert.equal(out.body.video.duration, "5s");
  assert.deepEqual(out.body.video.start_frame, { url: "https://x/s.jpg" });
  assert.deepEqual(out.body.video.end_frame, { url: "https://x/e.jpg" });
  assert.equal(render.lumaRequest({ shot: s, guide: {}, prompt: "p" }).reason, "guide_missing");
  assert.equal(render.lumaRequest({ shot: s, guide: s.guide, prompt: "p", resolution: "4k" }).reason, "resolution_unsupported");
});

test("Luma status: states and output url", () => {
  assert.deepEqual(render.parseLuma({ id: "gen_1234567", state: "queued" }), { ok: true, state: "running", providerJobId: "gen_1234567" });
  const done = render.parseLuma({ id: "gen_1234567", state: "completed", output: [{ type: "video", url: "https://cdn/v.mp4" }] });
  assert.equal(done.videoUrl, "https://cdn/v.mp4");
  assert.equal(render.parseLuma({ id: "g", state: "failed", failure_code: "moderation" }).reason, "moderation");
  assert.equal(render.lumaStatusUrl("gen_1234567"), "https://agents.lumalabs.ai/v1/generations/gen_1234567");
  assert.equal(render.lumaStatusUrl("../x"), "");
});

test("Omni: first and last frame use prompt tags and URI delivery", () => {
  const out = render.omniRequest({
    shot: shot(),
    inline: { start: { data: "AAA", mediaType: "image/jpeg" }, end: { data: "BBB", mediaType: "image/png" } },
    prompt: "Wake up."
  });
  assert.equal(out.url, "https://generativelanguage.googleapis.com/v1beta/interactions");
  assert.equal(out.body.model, "gemini-omni-1.2-flash");
  assert.equal(out.body.input.length, 3);
  assert.equal(out.body.input[2].text, "<FIRST_FRAME> <LAST_FRAME> Wake up.");
  assert.equal(out.body.generation_config.video_config.task, "image_to_video");
  assert.deepEqual(out.body.response_format, { type: "video", aspect_ratio: "16:9", resolution: "720p", delivery: "uri" });
  const edit = render.omniRequest({ shot: shot(), inline: { clip: { data: "CCC", mediaType: "video/mp4" } }, prompt: "x" });
  assert.equal(edit.body.generation_config.video_config.task, "edit");
  assert.equal(render.omniRequest({ shot: shot(), inline: { clip: { data: "CCC", mediaType: "video/mp4" } }, prompt: "x", resolution: "540p" }).reason, "resolution_unsupported");
  assert.equal(render.resolutionSupported("omni", "540p"), false);
  assert.equal(render.resolutionSupported("luma", "540p"), true);
  const big = "A".repeat(Math.ceil((render.OMNI_MAX_INLINE_CLIP_BYTES + 3) * 4 / 3));
  const tooBig = render.omniRequest({ shot: shot(), inline: { clip: { data: big, mediaType: "video/mp4", durationSec: 5 }, start: { data: "S", mediaType: "image/jpeg" } }, prompt: "x" });
  assert.equal(tooBig.body.generation_config.video_config.task, "image_to_video");
  assert.equal(render.omniRequest({ shot: shot(), inline: {}, prompt: "x" }).reason, "guide_missing");
  const longClip = render.omniRequest({ shot: shot(), inline: { clip: { data: "C", mediaType: "video/mp4", durationSec: 14 }, start: { data: "S", mediaType: "image/jpeg" } }, prompt: "x" });
  assert.equal(longClip.body.generation_config.video_config.task, "image_to_video");
});

test("Omni guide check matches what the worker can send", () => {
  assert.equal(render.omniGuideUsable({ clip: { durationSec: 5, bytes: 1000 } }), true);
  assert.equal(render.omniGuideUsable({ clip: { durationSec: 14, bytes: 1000 } }), false);
  assert.equal(render.omniGuideUsable({ clip: { durationSec: 5, bytes: render.OMNI_MAX_INLINE_CLIP_BYTES + 1 } }), false);
  assert.equal(render.omniGuideUsable({ clip: { durationSec: 14, bytes: 1000 }, start: { path: "s" } }), true);
  assert.equal(render.omniGuideUsable({}), false);
});

test("Omni response: file uri or inline data", () => {
  const uri = render.parseOmni({ steps: [{ type: "user_input" }, { type: "model_output", content: [{ type: "video", mime_type: "video/mp4", uri: "https://generativelanguage.googleapis.com/v1beta/files/abc123" }] }] });
  assert.equal(uri.fileId, "abc123");
  assert.equal(render.omniDownloadUrl(uri.fileId), "https://generativelanguage.googleapis.com/v1beta/files/abc123:download?alt=media");
  const inline = render.parseOmni({ steps: [{ type: "model_output", content: [{ type: "video", data: "ZZ" }] }] });
  assert.equal(inline.inlineData, "ZZ");
  assert.equal(render.parseOmni({ steps: [{ type: "user_input", content: [{ type: "video", data: "ignored" }] }] }).reason, "omni_no_video");
  assert.equal(render.parseOmni({ error: { status: "PERMISSION_DENIED" } }).reason, "PERMISSION_DENIED");
});

test("render gate: cast likeness never renders without a verified age", () => {
  const profile = { status: "active", consent: { status: "active" }, age: { over18: true, method: "self_attested" } };
  const gate = render.checkRenderable(shot({ castTags: ["patron2.profile"] }), {
    castUsable: stencilCore.castUsable,
    castByTag: new Map([["patron2.profile", profile]])
  });
  assert.equal(gate.ok, false);
  assert.match(gate.reason, /^age_not_verified:patron2\.profile$/);
  assert.equal(render.checkRenderable(shot(), { castUsable: stencilCore.castUsable }).ok, true);
  assert.equal(render.checkRenderable(shot({ guide: {} }), { castUsable: stencilCore.castUsable }).reason, "guide_missing");
  // Slots saved before category, opt-in and labels were required cannot skip them at render.
  const ready = { slotId: "slt_1", kind: "screen", categoryAllow: ["beverage"], patronOptIn: false, description: "Truck pull-up", tags: ["led_truck"] };
  const slotGate = (slot) => render.checkRenderable(shot({ placementSlots: [slot] }), { castUsable: stencilCore.castUsable });
  assert.equal(slotGate(ready).ok, true);
  assert.equal(slotGate({ ...ready, categoryAllow: [] }).reason, "placement_category_required:slt_1");
  assert.equal(slotGate({ ...ready, patronOptIn: null }).reason, "placement_optin_required:slt_1");
  assert.equal(slotGate({ ...ready, tags: [] }).reason, "placement_labels_required:slt_1");
  const busy = shot({ attempts: Array.from({ length: 6 }, () => ({})) });
  assert.equal(render.checkRenderable(busy, { castUsable: stencilCore.castUsable }).reason, "too_many_attempts");
});

test("cost: estimate per provider and the daily cap", () => {
  assert.equal(render.estimateUsd("omni", shot(), {}, "720p"), 0.42);
  assert.equal(render.estimateUsd("luma", shot(), { clip: CLIP }, "720p"), 1.296);
  assert.equal(render.estimateUsd("luma", shot(), { start: {} }, "720p"), 0.45);
  assert.equal(render.estimateUsd("omni", shot(), {}, "540p"), null);
  assert.equal(render.checkSpend(4.9, 0.42).reason, "daily_cap_reached");
  assert.equal(render.checkSpend(1, 0.42).ok, true);
  assert.equal(render.checkSpend(0, null).reason, "price_unknown");
});

test("prompt keeps screens on the tracking pattern and names no brands", () => {
  const prompt = render.renderPrompt(shot({ placementSlots: [{ kind: "screen" }] }), { name: "Apt bedroom" });
  assert.match(prompt, /Apt bedroom/);
  assert.match(prompt, /tracking pattern/);
  assert.match(prompt, /No real brand names/);
});

test("attempts: cost meter rows and placeholder keys", () => {
  const a = render.newAttempt({ provider: "omni", mode: "image_to_video", resolution: "720p", seconds: 6, estUsd: 0.42, nowMs: 1 });
  assert.match(a.attemptId, /^att_[0-9a-f]{16}$/);
  const rows = render.updateAttempt([a], a.attemptId, { state: "completed" });
  assert.equal(rows[0].state, "completed");
  assert.equal(render.keyConfigured("not-configured"), false);
  assert.equal(render.keyConfigured(""), false);
  assert.equal(render.keyConfigured("x".repeat(32)), true);
});

test("re-saving a shot keeps its guide only for the same camera and revision", () => {
  const prev = { ...shot(), pinRevisionId: 3, guide: { start: { path: "p" } } };
  assert.deepEqual(stencilCore.mergeShotRecord(prev, { ...shot({ guide: undefined }), pinRevisionId: 3, placementSlots: [] }).guide, prev.guide);
  assert.equal(stencilCore.mergeShotRecord(prev, { ...shot({ cameraTag: "apt_bedroom.cam_door", guide: undefined }), pinRevisionId: 3, placementSlots: [] }).guide, undefined);
});
test("render jobs: Functions-only, classified, deployed with the spatial subset", () => {
  const fs = require("fs");
  const path = require("path");
  const rules = fs.readFileSync(path.join(__dirname, "..", "firestore.rules"), "utf8");
  const storage = fs.readFileSync(path.join(__dirname, "..", "storage.rules"), "utf8");
  const ci = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "functions-ci.yml"), "utf8");
  const dc = fs.readFileSync(path.join(__dirname, "data-classification-core.js"), "utf8");
  const fn = fs.readFileSync(path.join(__dirname, "sinema-render-functions.js"), "utf8");
  assert.doesNotMatch(rules, /sinemaRenderJobs/);
  assert.doesNotMatch(storage, /sinemaGuides|sinemaRenders/);
  assert.match(dc, /"sinemaRenderJobs"/);
  assert.match(ci, /sinemaStudioApi \\\r?\n\s+sinemaRenderWorker/);
  assert.match(ci, /printf 'not-configured' \| firebase functions:secrets:set LUMA_AGENTS_API_KEY/);
  assert.match(ci, /not \?found\|NOT_FOUND\|does not exist/);
  assert.match(dc, /"sinemaRenderSpend"/);
  assert.match(fn, /tx\.get\(spendRef\(uid, day\)\)/);
  assert.doesNotMatch(fn, /Number\(data\.durationSec\)/);
  assert.match(fn, /provider === "omni" && !render\.omniGuideUsable\(guide\)/);
  assert.match(fn, /refund: !progress\.accepted/);
  assert.doesNotMatch(fn, /console\.(log|error)\([^)]*key/i);
});
