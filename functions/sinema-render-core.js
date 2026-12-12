/* Si-nema render adapters: stencil -> guide (frames or clip) -> video model.
   Pure request builders and response parsers, one adapter per video model.
   The Director (and the Studio test button) only talk to this module, so a model
   can be swapped without touching Spatial Studio.

   Luma Ray 3.2  (agents.lumalabs.ai/v1/generations, Bearer LUMA_AGENTS_API_KEY)
     - guide clip present  -> type "video_edit": restyles the stencil render, keeps its
       camera move and layout (set-locked shots).
     - frames only         -> type "video" with start_frame / end_frame.
   Gemini Omni Flash (generativelanguage.googleapis.com/v1beta/interactions, x-goog-api-key)
     - first/last frame via <FIRST_FRAME> <LAST_FRAME> prompt tags, or "edit" on a clip.
     - synchronous; result is a Files API uri (delivery "uri").

   Cast likeness is never sent unless castUsable() passes at render time. With no
   age-check method chosen, that means set-only shots (stand-ins) render; cast shots don't.
   LED screens stay on the tracking pattern in the guide; campaign creative is composited after. */
"use strict";

const crypto = require("crypto");

const PROVIDERS = Object.freeze(["luma", "omni"]);
const RESOLUTIONS = Object.freeze(["360p", "540p", "720p", "1080p"]);
const OMNI_RESOLUTIONS = Object.freeze(["360p", "720p", "1080p"]);
const LUMA_BASE = "https://agents.lumalabs.ai/v1";
const OMNI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const LUMA_MODEL = "ray-3.2";
const OMNI_MODEL_DEFAULT = "gemini-omni-1.2-flash";
const LUMA_EDIT_STRENGTHS = Object.freeze([
  "adhere_1", "adhere_2", "adhere_3", "flex_1", "flex_2", "flex_3", "reimagine_1", "reimagine_2", "reimagine_3"
]);
const GUIDE_PARTS = Object.freeze(["clip", "start", "end"]);
const GUIDE_TYPES = Object.freeze({
  clip: ["video/mp4"],
  start: ["image/jpeg", "image/png"],
  end: ["image/jpeg", "image/png"]
});
const GUIDE_MAX_BYTES = Object.freeze({ clip: 16 * 1024 * 1024, start: 4 * 1024 * 1024, end: 4 * 1024 * 1024 });
const LUMA_MAX_SOURCE_SEC = 18;
const OMNI_MAX_CLIP_SEC = 10;
/* Gemini caps inline request bodies near 20 MB; base64 adds a third. Larger clips go as frames. */
const OMNI_MAX_INLINE_CLIP_BYTES = 10 * 1024 * 1024;
const PROVIDER_RESOLUTIONS = Object.freeze({ luma: RESOLUTIONS, omni: OMNI_RESOLUTIONS });

/* Estimated list prices, USD per output second (Dec 2026). Used for the spend cap and the
   shot cost meter only; the provider invoice is the record. Luma edit rates are reseller
   list prices (Runware) until Luma's own rate card is confirmed for this account. */
const PRICE_PER_SEC = Object.freeze({
  luma: {
    video_edit: { "360p": 0.108, "540p": 0.144, "720p": 0.216, "1080p": 0.432 },
    video: { "360p": 0.04, "540p": 0.06, "720p": 0.09, "1080p": 0.18 }
  },
  omni: { "360p": 0.02, "720p": 0.07, "1080p": 0.10 }
});

const LIMITS = Object.freeze({
  maxAttemptsPerShot: 6,
  dailyUsdPerOwner: 5
});

function fail(reason) {
  return { ok: false, reason };
}

function text(value, max) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

function sniffMediaType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return "";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.slice(4, 8).toString("latin1") === "ftyp") return "video/mp4";
  return "";
}

/** Check one uploaded guide part. Returns the sniffed type; the declared type must match. */
function checkGuidePart(part, mediaType, buffer) {
  if (!GUIDE_PARTS.includes(part)) return fail("guide_part_invalid");
  if (!GUIDE_TYPES[part].includes(mediaType)) return fail("guide_type_invalid");
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return fail("guide_empty");
  if (buffer.length > GUIDE_MAX_BYTES[part]) return fail("guide_too_large");
  if (sniffMediaType(buffer) !== mediaType) return fail("guide_type_mismatch");
  return { ok: true, mediaType, bytes: buffer.length };
}

/* ---------- MP4 duration (server-side, so billing never trusts the client) ---------- */

function boxes(buffer, start, end) {
  const out = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = buffer.readUInt32BE(pos);
    const type = buffer.toString("latin1", pos + 4, pos + 8);
    let header = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      size = Number(buffer.readBigUInt64BE(pos + 8));
      header = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < header || pos + size > end) break;
    out.push({ type, start: pos + header, end: pos + size });
    pos += size;
  }
  return out;
}

function child(buffer, box, type) {
  return boxes(buffer, box.start, box.end).find((item) => item.type === type) || null;
}

/**
 * Duration of an MP4 in seconds: mvhd when it is set, otherwise the sum of fragment sample
 * durations (MediaRecorder writes fragmented MP4 with mvhd duration 0). Null when unreadable.
 */
function mp4DurationSec(buffer) {
  try {
    if (!Buffer.isBuffer(buffer)) return null;
    const top = boxes(buffer, 0, buffer.length);
    const moov = top.find((item) => item.type === "moov");
    if (!moov) return null;
    const mvhd = child(buffer, moov, "mvhd");
    if (mvhd) {
      const v1 = buffer[mvhd.start] === 1;
      const scale = buffer.readUInt32BE(mvhd.start + (v1 ? 20 : 12));
      const dur = v1 ? Number(buffer.readBigUInt64BE(mvhd.start + 24)) : buffer.readUInt32BE(mvhd.start + 16);
      if (scale > 0 && dur > 0 && dur !== 0xffffffff) return dur / scale;
    }
    const trak = child(buffer, moov, "trak");
    const mdia = trak && child(buffer, trak, "mdia");
    const mdhd = mdia && child(buffer, mdia, "mdhd");
    const tkhd = trak && child(buffer, trak, "tkhd");
    if (!mdhd || !tkhd) return null;
    const mdhdV1 = buffer[mdhd.start] === 1;
    const timescale = buffer.readUInt32BE(mdhd.start + (mdhdV1 ? 20 : 12));
    const trackId = buffer.readUInt32BE(tkhd.start + (buffer[tkhd.start] === 1 ? 20 : 12));
    let trexDefault = 0;
    const mvex = child(buffer, moov, "mvex");
    for (const trex of mvex ? boxes(buffer, mvex.start, mvex.end).filter((b) => b.type === "trex") : []) {
      if (buffer.readUInt32BE(trex.start + 4) === trackId) trexDefault = buffer.readUInt32BE(trex.start + 12);
    }
    let ticks = 0;
    for (const moof of top.filter((item) => item.type === "moof")) {
      for (const traf of boxes(buffer, moof.start, moof.end).filter((b) => b.type === "traf")) {
        const tfhd = child(buffer, traf, "tfhd");
        if (!tfhd || buffer.readUInt32BE(tfhd.start + 4) !== trackId) continue;
        const tfFlags = buffer.readUInt32BE(tfhd.start) & 0xffffff;
        let off = tfhd.start + 8;
        if (tfFlags & 0x01) off += 8;
        if (tfFlags & 0x02) off += 4;
        const defaultDur = tfFlags & 0x08 ? buffer.readUInt32BE(off) : trexDefault;
        for (const trun of boxes(buffer, traf.start, traf.end).filter((b) => b.type === "trun")) {
          const flags = buffer.readUInt32BE(trun.start) & 0xffffff;
          const count = buffer.readUInt32BE(trun.start + 4);
          let p = trun.start + 8;
          if (flags & 0x01) p += 4;
          if (flags & 0x04) p += 4;
          const per = [0x100, 0x200, 0x400, 0x800].filter((f) => flags & f).length * 4;
          for (let i = 0; i < count; i += 1) {
            ticks += flags & 0x100 ? buffer.readUInt32BE(p) : defaultDur;
            p += per;
          }
        }
      }
    }
    return timescale > 0 && ticks > 0 ? ticks / timescale : null;
  } catch (_) {
    return null;
  }
}

/** Omni can use this guide: a clip it can take inline (<= 10 s, <= 10 MB) or a start frame. */
function omniGuideUsable(guide) {
  const clip = guide?.clip;
  const clipFits = Boolean(clip) && !(Number(clip.durationSec) > OMNI_MAX_CLIP_SEC) && !(Number(clip.bytes) > OMNI_MAX_INLINE_CLIP_BYTES);
  return clipFits || Boolean(guide?.start);
}

function resolutionSupported(provider, resolution) {
  return (PROVIDER_RESOLUTIONS[provider] || []).includes(resolution);
}

/** Pick the model. set_locked -> Luma, face_closeup -> Omni, auto -> Luma when a guide clip exists. */
function chooseProvider(shot, guide, requested) {
  if (PROVIDERS.includes(requested)) return requested;
  if (shot?.modelRoute === "set_locked") return "luma";
  if (shot?.modelRoute === "face_closeup") return "omni";
  return guide?.clip ? "luma" : "omni";
}

function lumaMode(guide) {
  return guide?.clip ? "video_edit" : "video";
}

/** Output seconds that will be billed. */
function billedSeconds(provider, shot, guide) {
  if (provider === "luma") {
    if (guide?.clip) return Math.min(LUMA_MAX_SOURCE_SEC, Math.max(1, Number(guide.clip.durationSec) || shot.durationSec));
    return shot.durationSec > 5 && !(guide?.start || guide?.end) ? 10 : 5;
  }
  return Math.min(OMNI_MAX_CLIP_SEC, Math.max(3, Math.round(shot.durationSec)));
}

function estimateUsd(provider, shot, guide, resolution) {
  const table = provider === "luma" ? PRICE_PER_SEC.luma[lumaMode(guide)] : PRICE_PER_SEC.omni;
  const rate = table[resolution];
  if (!(rate > 0)) return null;
  return Math.round(rate * billedSeconds(provider, shot, guide) * 1000) / 1000;
}

/** Shot text for the model. Placement screens stay on the tracking pattern. */
function renderPrompt(shot, stencil, extra = "") {
  const lines = [];
  const place = text(stencil?.name, 80) || text(shot.stencilTag, 40).replace(/_/g, " ");
  lines.push(`Photorealistic live-action film shot in ${place}.`);
  if (shot.action && shot.action !== "idle") lines.push(`Action: ${shot.action.replace(/_/g, " ")}.`);
  if (shot.direction) lines.push(text(shot.direction, 600));
  if (extra) lines.push(text(extra, 400));
  lines.push(`About ${Math.round(shot.durationSec)} seconds.`);
  lines.push("Keep the room layout, furniture and camera move exactly as in the guide.");
  if ((shot.placementSlots || []).some((slot) => slot.kind === "screen")) {
    lines.push("Leave every LED screen and billboard showing the plain tracking pattern. Do not draw logos, brands or text on any screen.");
  }
  lines.push("No real brand names or logos anywhere.");
  return lines.join(" ");
}

/** Gate checks that must pass right before money is spent. */
function checkRenderable(shot, ctx = {}) {
  if (!shot || shot.kind !== "sinema-shot") return fail("shot_missing");
  const castUsable = typeof ctx.castUsable === "function" ? ctx.castUsable : () => fail("cast_check_missing");
  for (const tag of shot.castTags || []) {
    const profile = ctx.castByTag instanceof Map ? ctx.castByTag.get(tag) : null;
    const usable = castUsable(profile);
    if (!usable.ok) return fail(`${usable.reason}:${tag}`);
  }
  // Placement slots saved before these steps were required still have to finish them.
  for (const slot of shot.placementSlots || []) {
    if (!Array.isArray(slot.categoryAllow) || slot.categoryAllow.length === 0) return fail(`placement_category_required:${slot.slotId}`);
    if (typeof slot.patronOptIn !== "boolean") return fail(`placement_optin_required:${slot.slotId}`);
    if (!slot.description || !Array.isArray(slot.tags) || slot.tags.length === 0) return fail(`placement_labels_required:${slot.slotId}`);
  }
  const attempts = Array.isArray(shot.attempts) ? shot.attempts.length : 0;
  if (attempts >= (ctx.maxAttemptsPerShot ?? LIMITS.maxAttemptsPerShot)) return fail("too_many_attempts");
  const guide = shot.guide || {};
  if (!guide.clip && !guide.start) return fail("guide_missing");
  return { ok: true };
}

function checkSpend(spentTodayUsd, estUsd, cap = LIMITS.dailyUsdPerOwner) {
  if (estUsd === null) return fail("price_unknown");
  if ((Number(spentTodayUsd) || 0) + estUsd > cap) return fail("daily_cap_reached");
  return { ok: true };
}

/* ---------- Luma Ray 3.2 ---------- */

/**
 * guide: { clip?: {url, mediaType, durationSec}, start?: {url}, end?: {url} } with public
 * (capability) URLs; Luma fetches them. Returns {url, method, body}; the caller adds the key.
 */
function lumaRequest({ shot, guide, prompt, resolution = "720p", aspectRatio = "16:9", strength = "adhere_2" }) {
  if (!RESOLUTIONS.includes(resolution)) return fail("resolution_unsupported");
  if (guide?.clip) {
    if (!(Number(guide.clip.durationSec) > 0 && Number(guide.clip.durationSec) <= LUMA_MAX_SOURCE_SEC)) return fail("guide_clip_too_long");
    const hasCast = (shot.castTags || []).length > 0;
    const edit = {
      strength: LUMA_EDIT_STRENGTHS.includes(strength) ? strength : "adhere_2",
      controls: {
        depth: { enabled: true, blur: 0 },
        pose: { enabled: true, strength: "precise" },
        trajectory: { enabled: true, sparsity: 0 },
        face: { enabled: hasCast }
      }
    };
    const video = { resolution, edit };
    if (guide.start?.url) video.start_frame = { url: guide.start.url };
    return {
      ok: true,
      method: "POST",
      url: `${LUMA_BASE}/generations`,
      body: {
        model: LUMA_MODEL,
        type: "video_edit",
        prompt,
        source: { url: guide.clip.url, media_type: guide.clip.mediaType || "video/mp4" }, video
      }
    };
  }
  if (!guide?.start?.url) return fail("guide_missing");
  const video = { resolution, duration: "5s", start_frame: { url: guide.start.url } };
  if (guide.end?.url) video.end_frame = { url: guide.end.url };
  return {
    ok: true,
    method: "POST",
    url: `${LUMA_BASE}/generations`,
    body: { model: LUMA_MODEL, type: "video", prompt, aspect_ratio: aspectRatio, video }
  };
}

function lumaStatusUrl(providerJobId) {
  const id = text(providerJobId, 80);
  return /^[A-Za-z0-9_-]{6,80}$/.test(id) ? `${LUMA_BASE}/generations/${id}` : "";
}

/** Normalize a Luma generation envelope. */
function parseLuma(json) {
  const state = text(json?.state, 20);
  const id = text(json?.id, 80);
  if (state === "completed") {
    const out = (Array.isArray(json.output) ? json.output : []).find((item) => item && item.type === "video" && item.url);
    return out ? { ok: true, state: "completed", providerJobId: id, videoUrl: String(out.url) } : { ok: false, state: "failed", providerJobId: id, reason: "luma_no_output" };
  }
  if (state === "failed") {
    return { ok: false, state: "failed", providerJobId: id, reason: text(json.failure_code || json.failure_reason || "luma_failed", 120) };
  }
  if (state === "queued" || state === "dreaming" || state === "processing" || state === "running" || state === "") {
    return { ok: true, state: "running", providerJobId: id };
  }
  return { ok: true, state: "running", providerJobId: id };
}

/* ---------- Gemini Omni Flash ---------- */

/**
 * inline: { clip?: {data, mediaType}, start?: {data, mediaType}, end?: {data, mediaType} } base64.
 * Omni has no duration field; the prompt carries it.
 */
function omniRequest({ shot, inline, prompt, resolution = "720p", aspectRatio = "16:9", model = OMNI_MODEL_DEFAULT }) {
  if (!OMNI_RESOLUTIONS.includes(resolution)) return fail("resolution_unsupported");
  const res = resolution;
  const aspect = aspectRatio === "9:16" ? "9:16" : "16:9";
  const input = [];
  let task;
  let tagged = prompt;
  // Omni edits clips of 10 s or less; a longer guide clip falls back to its frames.
  const clipFits = inline?.clip?.data
    && !(Number(inline.clip.durationSec) > OMNI_MAX_CLIP_SEC)
    && Math.ceil((String(inline.clip.data).length * 3) / 4) <= OMNI_MAX_INLINE_CLIP_BYTES;
  if (clipFits) {
    input.push({ type: "video", mime_type: inline.clip.mediaType || "video/mp4", data: inline.clip.data });
    task = "edit";
    tagged = `Restyle this guide video into the final shot. ${prompt}`;
  } else if (inline?.start?.data) {
    input.push({ type: "image", mime_type: inline.start.mediaType, data: inline.start.data });
    if (inline.end?.data) {
      input.push({ type: "image", mime_type: inline.end.mediaType, data: inline.end.data });
      tagged = `<FIRST_FRAME> <LAST_FRAME> ${prompt}`;
    } else {
      tagged = `<FIRST_FRAME> ${prompt}`;
    }
    task = "image_to_video";
  } else {
    return fail("guide_missing");
  }
  input.push({ type: "text", text: tagged });
  return {
    ok: true,
    method: "POST",
    url: `${OMNI_BASE}/interactions`,
    body: {
      model: text(model, 60) || OMNI_MODEL_DEFAULT,
      input,
      response_format: { type: "video", aspect_ratio: aspect, resolution: res, delivery: "uri" },
      generation_config: { video_config: { task } }
    },
    shotSeconds: Math.min(OMNI_MAX_CLIP_SEC, Math.max(3, Math.round(shot.durationSec)))
  };
}

function findVideoItem(node, depth = 0) {
  if (!node || depth > 6) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findVideoItem(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  if (node.type === "video" && (node.uri || node.data)) return node;
  for (const key of ["steps", "content", "output", "outputs", "model_output"]) {
    if (node[key]) {
      const hit = findVideoItem(node[key], depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

/** Normalize an Omni interaction response. Only model_output steps count. */
function parseOmni(json) {
  if (json?.error) return { ok: false, state: "failed", reason: text(json.error.status || json.error.message || "omni_failed", 120) };
  const steps = Array.isArray(json?.steps) ? json.steps : [];
  const outputs = steps.filter((step) => step && (step.type === "model_output" || step.role === "model"));
  const video = findVideoItem(outputs.length ? outputs : json?.outputs || []);
  if (!video) return { ok: false, state: "failed", reason: "omni_no_video" };
  if (video.uri) {
    const match = /files\/([A-Za-z0-9_-]+)/.exec(String(video.uri));
    return { ok: true, state: "completed", fileId: match ? match[1] : "", videoUri: String(video.uri) };
  }
  return { ok: true, state: "completed", inlineData: String(video.data), mediaType: text(video.mime_type, 40) || "video/mp4" };
}

function omniDownloadUrl(fileId) {
  const id = text(fileId, 120);
  return /^[A-Za-z0-9_-]{1,120}$/.test(id) ? `${OMNI_BASE}/files/${id}:download?alt=media` : "";
}

/* ---------- attempts (cost meter) ---------- */

function newAttempt({ provider, mode, resolution, seconds, estUsd, nowMs = Date.now() }) {
  return {
    attemptId: `att_${crypto.randomBytes(8).toString("hex")}`,
    provider,
    model: provider === "luma" ? LUMA_MODEL : OMNI_MODEL_DEFAULT,
    mode,
    resolution,
    billedSec: seconds,
    estUsd,
    state: "queued",
    providerJobId: "",
    outputPath: "",
    failure: "",
    startedAtMs: nowMs,
    finishedAtMs: null
  };
}

function updateAttempt(attempts, attemptId, patch) {
  return (Array.isArray(attempts) ? attempts : []).map((row) => (row.attemptId === attemptId ? { ...row, ...patch } : row));
}

/** Configured means a real key, not the CI placeholder. */
function keyConfigured(value) {
  const key = String(value || "").trim();
  return key.length >= 16 && key !== "not-configured";
}

module.exports = {
  PROVIDERS,
  RESOLUTIONS,
  GUIDE_PARTS,
  GUIDE_TYPES,
  GUIDE_MAX_BYTES,
  PRICE_PER_SEC,
  LIMITS,
  LUMA_MODEL,
  OMNI_MODEL_DEFAULT,
  LUMA_MAX_SOURCE_SEC,
  OMNI_MAX_INLINE_CLIP_BYTES,
  mp4DurationSec,
  resolutionSupported,
  omniGuideUsable,
  sniffMediaType,
  checkGuidePart,
  chooseProvider,
  lumaMode,
  billedSeconds,
  estimateUsd,
  renderPrompt,
  checkRenderable,
  checkSpend,
  lumaRequest,
  lumaStatusUrl,
  parseLuma,
  omniRequest,
  parseOmni,
  omniDownloadUrl,
  newAttempt,
  updateAttempt,
  keyConfigured
};
