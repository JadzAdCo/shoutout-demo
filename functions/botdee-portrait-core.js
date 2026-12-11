/* My AI portrait (beta, feature key "botDeePortrait") — pure helpers.
   A signed-in 18+ person uploads a photo of themselves and Gemini (image edit) returns a clean, photoreal,
   head-and-shoulders portrait of the same person: plain background, even light, neutral face, mouth closed.
   Built per person (uid) so it can open to patrons later; Master Admin can also set their own portrait as the
   BOT DEE Face sleeping still (botDeeFaceSettings/default.portraitUrl) and use it to make an Anam avatar.
   Rules kept here:
   - Only a photo of yourself, with your consent recorded (text version + time) on every run.
   - The uploaded photo is processed in memory and never stored. Only the finished portrait is kept, one per person.
   - Identity is preserved: no beautifying, no new face, no age / skin tone / body changes.
   - Refused when the photo has no clear face, more than one person, or looks like a child.
   - This is NOT a Si-nema cast profile and does not satisfy castUsable() (functions/sinema-stencil-core.js).
   Wiring: docs/FEATURE-WIRING.md → "My AI portrait (beta)". */
"use strict";

const FEATURE_KEY = "botDeePortrait";
const COLLECTION = "botDeePortraits";
const THROTTLE = "botDeePortraitThrottle";
const STORAGE_PREFIX = "botDeePortraits";

const CONSENT_VERSION = "portrait-consent-v1";
const MAX_IMAGE_BYTES = 7 * 1024 * 1024;
const MIN_IMAGE_BYTES = 20 * 1024;
const IMAGE_TYPES = Object.freeze(["image/jpeg", "image/png", "image/webp"]);
const THROTTLE_WINDOW_MS = 24 * 60 * 60 * 1000;
const THROTTLE_LIMIT = 8;
const REFUSAL_TOKEN = "PORTRAIT_REFUSED";

const BACKGROUNDS = Object.freeze({
  studio: "a plain, soft light-grey studio background",
  dark: "a plain, dark charcoal studio background",
  white: "a plain, bright white background"
});

function codeError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

/** Base64 image from the browser (data: URL prefix allowed). Throws bad_image_type | bad_image | image_too_small | image_too_large. */
function readImage(base64, mimeType) {
  const type = String(mimeType || "").toLowerCase().split(";")[0].trim();
  if (!IMAGE_TYPES.includes(type)) throw codeError("bad_image_type");
  const data = String(base64 || "").replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (!data || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw codeError("bad_image");
  const bytes = Math.floor(data.length * 3 / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (bytes < MIN_IMAGE_BYTES) throw codeError("image_too_small");
  if (bytes > MAX_IMAGE_BYTES) throw codeError("image_too_large");
  return {data, mimeType: type, bytes};
}

/** The person must tick every box; the server records which consent text they agreed to. */
function checkConsent(raw) {
  const c = raw || {};
  if (c.isMe !== true) throw codeError("consent_self_required");
  if (c.agree !== true) throw codeError("consent_required");
  if (String(c.version || "") !== CONSENT_VERSION) throw codeError("consent_outdated");
  return {version: CONSENT_VERSION, isMe: true, agree: true};
}

function cleanBackground(raw) {
  const key = String(raw || "").trim();
  return Object.prototype.hasOwnProperty.call(BACKGROUNDS, key) ? key : "studio";
}

/** Fixed prompt; the person picks only the background. No free text reaches the model. */
function buildPrompt(background) {
  const bg = BACKGROUNDS[cleanBackground(background)];
  return [
    "You are making a photoreal ID-style portrait of the real person in this photo, for their own talking-avatar profile.",
    `First check the photo. If it does not show exactly one person's face clearly, or the person may be under 18, return no image and reply with the single word ${REFUSAL_TOKEN}.`,
    "Otherwise return one square image (1:1) of the same person:",
    "- Head and shoulders, facing the camera, centred, with a margin of space above the head and around the shoulders.",
    "- Neutral, relaxed expression with the mouth closed. Eyes open, looking into the lens.",
    `- ${bg}. Remove every object, person, text and decoration behind them.`,
    "- Soft, even, natural front lighting with no harsh shadows. Hands out of frame.",
    "- Keep their clothing as it is, cropped at the shoulders. No logos or text.",
    "Preserve identity exactly: same face shape, features, skin tone, hair, facial hair, age and body. Do not beautify, slim, smooth skin, whiten teeth, change ethnicity or invent features.",
    "Photographic realism only: no illustration, no cartoon, no filters, no watermark."
  ].join("\n");
}

/** Pull the image (and any text) out of a Gemini generateContent / interactions reply. */
function pickImage(payload) {
  const p = payload || {};
  const candidateParts = Array.isArray(p.candidates) ? p.candidates.flatMap(c => c?.content?.parts || []) : [];
  const outputParts = Array.isArray(p.output) ? p.output : [];
  const parts = [...candidateParts, ...outputParts];
  const text = parts.map(part => part?.text || part?.output_text || "").filter(Boolean).join(" ").trim().slice(0, 500);
  const part = parts.find(x => x?.inlineData?.data || x?.inline_data?.data);
  const inline = part ? (part.inlineData || part.inline_data) : null;
  if (!inline || text.includes(REFUSAL_TOKEN)) {
    return {ok: false, reason: text.includes(REFUSAL_TOKEN) ? "portrait_refused" : "portrait_no_image", text};
  }
  return {ok: true, data: String(inline.data), mimeType: String(inline.mimeType || inline.mime_type || "image/png"), text};
}

function extensionFor(mimeType) {
  const type = String(mimeType || "").toLowerCase();
  if (type.includes("jpeg") || type.includes("jpg")) return "jpg";
  if (type.includes("webp")) return "webp";
  return "png";
}

function storagePath(uid, nowMs, mimeType) {
  const safe = String(uid || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!safe) throw codeError("uid_required");
  return `${STORAGE_PREFIX}/${safe}/portrait-${Math.floor(Number(nowMs) || 0)}.${extensionFor(mimeType)}`;
}

/** A stored path belongs to this uid only. */
function ownsPath(uid, path) {
  const safe = String(uid || "").replace(/[^A-Za-z0-9_-]/g, "");
  const p = String(path || "");
  return !!safe && p.startsWith(`${STORAGE_PREFIX}/${safe}/`) && !p.includes("..");
}

function nextThrottle(row, nowMs, limit = THROTTLE_LIMIT) {
  const start = Number(row?.windowStartMs || 0);
  const fresh = !start || nowMs - start >= THROTTLE_WINDOW_MS;
  const count = fresh ? 1 : Number(row?.count || 0) + 1;
  return {allowed: count <= limit, row: {windowStartMs: fresh ? nowMs : start, count}};
}

/** Gives back one use when a make fails after the throttle counted it (Gemini error, refusal, empty reply, save error). */
function refundThrottle(row) {
  const count = Math.max(0, Number(row?.count || 0) - 1);
  return {windowStartMs: Number(row?.windowStartMs || 0), count};
}

/**
 * Plan for swapping in a new portrait row (runs inside the Firestore transaction).
 * carryFace: the old portrait is the live BOT DEE Face still, so Face moves to the new URL instead of a deleted file.
 * deletePaths: the caller's older files (previous portrait + any file an earlier delete could not remove).
 */
function planReplace(uid, oldRow, facePortraitUrl, newPath) {
  const old = oldRow || null;
  const carryFace = !!old && !!old.url && old.usedForBotDeeFace === true && String(facePortraitUrl || "") === String(old.url);
  const candidates = old ? [old.storagePath, ...(Array.isArray(old.stalePaths) ? old.stalePaths : [])] : [];
  const deletePaths = [...new Set(candidates.filter(p => p && p !== newPath && ownsPath(uid, p)))];
  return {carryFace, deletePaths};
}

/** Download name the Storage object carries (Content-Disposition), so Download saves instead of opening. */
function downloadName(mimeType) {
  return `my-ai-portrait.${extensionFor(mimeType)}`;
}

/** What the browser sees of a stored portrait row. */
function publicPortrait(row) {
  if (!row || !row.url) return null;
  return {
    url: String(row.url),
    background: cleanBackground(row.background),
    createdAtMs: Number(row.createdAtMs || 0),
    usedForBotDeeFace: row.usedForBotDeeFace === true
  };
}

module.exports = {
  FEATURE_KEY, COLLECTION, THROTTLE, STORAGE_PREFIX, CONSENT_VERSION, MAX_IMAGE_BYTES, MIN_IMAGE_BYTES,
  IMAGE_TYPES, THROTTLE_LIMIT, THROTTLE_WINDOW_MS, REFUSAL_TOKEN, BACKGROUNDS,
  readImage, checkConsent, cleanBackground, buildPrompt, pickImage, extensionFor, storagePath, ownsPath,
  nextThrottle, refundThrottle, planReplace, downloadName, publicPortrait, codeError
};
