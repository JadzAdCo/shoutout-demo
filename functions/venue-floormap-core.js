/* Venue floor-map drafts published from FloqMedia Spatial Studio ("Publish to venue").
   Owner decision Dec 13 2026: a published plan lands as a DRAFT for the venue admin, who adds
   sections, prices and capacity before anything reaches VIP reserV. No patron personal data:
   only the publisher's role is kept, never their uid or email. Pure helpers; Functions write. */
"use strict";

const SCHEMA = "floqr.venueFloorMapDraft/1";
const COLLECTION = "venueFloorMapDrafts";
const MAX_SVG_CHARS = 700000;
const DRAFT_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const SCALES = Object.freeze(["measured", "estimated"]);
// Allowlist: the elements Spatial Studio's plan drawing uses, nothing that can load or run anything.
// The admin page shows the drawing through <img>, and the download is the same checked file.
const SVG_ELEMENTS = new Set(["svg", "g", "title", "desc", "rect", "path", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan"]);
const UNSAFE_SVG = [
  /<!/, // DOCTYPE, entities, CDATA, comments
  /[\s/"']on[a-z]+\s*=/i, // event handlers, including <g/onload=...>
  /href\s*=/i, // href and xlink:href: no links or external images
  /\sstyle\s*=/i,
  /&#(?!(?:39|34|x27|x22);)|&[a-z]+;\s*:/i, // character references used to hide schemes (plain quotes allowed)
  /javascript:|vbscript:|data:/i,
  /url\(\s*(?!#)/i
];

function svgIsSafe(svg) {
  if (UNSAFE_SVG.some((pattern) => pattern.test(svg))) return false;
  for (const match of svg.matchAll(/<\s*\/?\s*([a-zA-Z][\w:.-]*)/g)) {
    if (!SVG_ELEMENTS.has(match[1].toLowerCase())) return false;
  }
  return true;
}

/** Firestore-safe venue key, lowercased like the admin page's canonical ids. */
function clubKey(value) {
  const key = text(value, 160).toLowerCase();
  if (!key || key.includes("/") || key === "." || key === ".." || /^__.*__$/.test(key)) return "";
  return key;
}

function text(value, max = 120) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function meters(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 2000 ? Math.round(n * 100) / 100 : null;
}

/** Validate what Studio sends. Returns {ok, input} or {ok:false, reason}. */
function validatePublishInput(body) {
  const data = body && typeof body === "object" ? body : {};
  const clubId = clubKey(data.clubId);
  if (!clubId) return {ok: false, reason: "club_required"};
  const name = text(data.name, 120);
  if (!name) return {ok: false, reason: "name_required"};
  const svg = typeof data.svg === "string" ? data.svg.trim() : "";
  if (!svg) return {ok: false, reason: "svg_required"};
  if (svg.length > MAX_SVG_CHARS) return {ok: false, reason: "svg_too_large"};
  const markup = svg.replace(/^<\?xml[^>]*\?>\s*/i, "");
  if (!/^<svg[\s>]/i.test(markup)) return {ok: false, reason: "svg_invalid"};
  if (!svgIsSafe(markup)) return {ok: false, reason: "svg_unsafe"};
  const widthM = meters(data.widthM);
  const depthM = meters(data.depthM);
  if (!widthM || !depthM) return {ok: false, reason: "size_required"};
  const scale = SCALES.includes(data.scale) ? data.scale : "";
  if (!scale) return {ok: false, reason: "scale_required"};
  const projectId = text(data.projectId, 80);
  if (!projectId) return {ok: false, reason: "project_required"};
  const revisionId = Number(data.revisionId);
  if (!Number.isInteger(revisionId) || revisionId < 0) return {ok: false, reason: "revision_required"};
  return {ok: true, input: {clubId, name, svg, widthM, depthM, scale, projectId, revisionId}};
}

/** Master Admin may publish to any club; a venue admin only to the clubs they manage. */
function canPublishTo({isMasterAdmin, managedClubIds}, clubId) {
  if (!clubId) return false;
  if (isMasterAdmin === true) return true;
  return Array.isArray(managedClubIds) && managedClubIds.includes(clubId);
}

function buildDraft(input, {role, clubName, nowMs = Date.now()} = {}) {
  return {
    schema: SCHEMA,
    status: "draft",
    clubId: input.clubId,
    clubName: text(clubName, 120) || input.clubId,
    name: input.name,
    svg: input.svg,
    widthM: input.widthM,
    depthM: input.depthM,
    scale: input.scale,
    source: {app: "spatial-studio", projectId: input.projectId, revisionId: input.revisionId},
    publishedByRole: role === "masterAdmin" ? "masterAdmin" : "venueAdmin",
    publishedAt: new Date(nowMs).toISOString(),
    // Retention: a draft nobody finishes is deleted after 180 days (Firestore TTL on expireAt).
    expireAt: new Date(nowMs + DRAFT_TTL_MS),
    nextStep: "Add sections, prices and capacity, then turn it on for VIP reserV."
  };
}

/** Venue picker rows: id + name + city only. */
function venueRow(id, data = {}) {
  return {
    id: text(id, 160),
    name: text(data.locationName || data.brandName || data.name || id, 80),
    city: text(data.city || data.locationCity || "", 60)
  };
}

/** Prefix search terms for the Master Admin search (Firestore range queries are case-sensitive). */
function searchVariants(query) {
  const q = text(query, 60);
  if (q.length < 2) return [];
  const lower = q.toLowerCase();
  const first = q.charAt(0).toUpperCase() + q.slice(1);
  const words = lower.replace(/\b([a-z])/g, (c) => c.toUpperCase());
  return [...new Set([q, first, words, q.toUpperCase(), lower])];
}

module.exports = {
  SCHEMA,
  COLLECTION,
  MAX_SVG_CHARS,
  DRAFT_TTL_MS,
  validatePublishInput,
  svgIsSafe,
  clubKey,
  canPublishTo,
  buildDraft,
  venueRow,
  searchVariants
};
