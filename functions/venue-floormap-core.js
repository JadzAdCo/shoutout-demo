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

/* ---------- Turning a draft into the VIP reserV map (owner, Dec 13 2026) ----------
   Strict: every section needs a label, a type, a place on the map, capacity, minimum spend
   and deposit. Nothing turns on until every section is complete and the admin confirms. */

const SECTION_TYPES = Object.freeze({
  booth: "Booth",
  vipTable: "VIP table",
  table: "Table",
  round: "Round table",
  standing: "Standing table",
  vipArea: "VIP area"
});
const CURRENCIES = Object.freeze(["USD", "EUR", "GBP", "CAD", "AUD", "MXN", "BRL", "AED", "XAF", "XOF", "NGN", "ZAR"]);
const MAX_SECTIONS = 200;
/** Firestore documents are capped at 1 MiB; leave room for field names and the catalog. */
const MAX_LIVE_DOC_CHARS = 900000;
const PLAN_WIDTH_PX = 1600;

function whole(value, min, max) {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

function unit(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? Math.round(n * 10000) / 10000 : null;
}

/** Map size in pixels from the SVG viewBox (falls back to the plan's metres). */
function svgSize(svg, widthM, depthM) {
  const match = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(String(svg || ""));
  const w = match ? Number(match[1]) : Number(widthM);
  const h = match ? Number(match[2]) : Number(depthM);
  const ratio = w > 0 && h > 0 ? h / w : 0.75;
  return {widthPx: PLAN_WIDTH_PX, heightPx: Math.max(200, Math.min(4000, Math.round(PLAN_WIDTH_PX * ratio)))};
}

/** Validate the admin's sections. Returns {ok, sections} or {ok:false, reason, index}. */
function validateSections(list, {currency, clubId = "club"} = {}) {
  if (!Array.isArray(list) || list.length === 0) return {ok: false, reason: "sections_required", index: -1};
  if (list.length > MAX_SECTIONS) return {ok: false, reason: "too_many_sections", index: -1};
  const cur = CURRENCIES.includes(String(currency || "").toUpperCase()) ? String(currency).toUpperCase() : "";
  if (!cur) return {ok: false, reason: "currency_required", index: -1};
  const seen = new Set();
  const seenIds = new Set();
  const seenTables = new Set();
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const row = list[i] && typeof list[i] === "object" ? list[i] : {};
    const fail = (reason) => ({ok: false, reason, index: i});
    const label = text(row.label, 24);
    if (!label) return fail("label_required");
    const key = label.toLowerCase();
    if (seen.has(key)) return fail("label_duplicate");
    seen.add(key);
    // The booking engine keys tables and inventory by these; they must be unique and Firestore-safe.
    const id = sectionId(clubId, label, i);
    const table = tableKey(label);
    if (!table || table === "." || table === ".." || /^__.*__$/.test(table)) return fail("label_invalid");
    if (seenIds.has(id) || seenTables.has(table.toLowerCase())) return fail("label_duplicate");
    seenIds.add(id);
    seenTables.add(table.toLowerCase());
    const type = Object.prototype.hasOwnProperty.call(SECTION_TYPES, row.type) ? row.type : "";
    if (!type) return fail("type_required");
    const r = row.rect && typeof row.rect === "object" ? row.rect : {};
    const rect = {x: unit(r.x), y: unit(r.y), w: unit(r.w), h: unit(r.h)};
    if (Object.values(rect).some((v) => v === null) || rect.w < 0.005 || rect.h < 0.005 || rect.x + rect.w > 1.0001 || rect.y + rect.h > 1.0001) {
      return fail("place_required");
    }
    const maxCapacity = whole(row.maxCapacity, 1, 100);
    if (!maxCapacity) return fail("capacity_required");
    const includedGuests = whole(row.includedGuests, 1, maxCapacity);
    if (!includedGuests) return fail("included_required");
    const minimumCents = whole(row.minimumCents, 100, 100000000);
    if (!minimumCents) return fail("minimum_required");
    const depositCents = whole(row.depositCents, 100, minimumCents);
    if (!depositCents) return fail("deposit_required");
    const extraGuestFeeCents = whole(row.extraGuestFeeCents ?? 0, 0, 10000000);
    if (extraGuestFeeCents === null) return fail("extra_fee_invalid");
    out.push({label, type, rect, maxCapacity, includedGuests, minimumCents, depositCents, extraGuestFeeCents});
  }
  return {ok: true, sections: out, currency: cur};
}

/** Same as vip-core tableNumberFromSection for a label. */
function tableKey(label) {
  return String(label || "").trim().replace(/[\/\\#?[\]*]/g, "-").replace(/\s+/g, "-").slice(0, 40);
}

function sectionId(clubId, label, index) {
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || String(index + 1);
  return `${clubId}-${slug}`.slice(0, 80);
}

/**
 * Build the floqr.vipFloorPlan/2 plan the VIP reserV viewer draws, and the server catalog that
 * prices bookings, from the draft and its checked sections. One area holds every section.
 */
function buildVipPlan(draft, checked, {nowMs = Date.now(), keepIds = null, carry = null} = {}) {
  const clubId = draft.clubId;
  const ids = assignSectionIds(clubId, checked.sections, keepIds);
  const {widthPx: W, heightPx: H} = svgSize(draft.svg, draft.widthM, draft.depthM);
  const areaId = `${clubId}-main`;
  const px = (rect) => [Math.round(rect.x * W), Math.round(rect.y * H), Math.max(Math.round(rect.x * W) + 1, Math.round((rect.x + rect.w) * W) - 1), Math.max(Math.round(rect.y * H) + 1, Math.round((rect.y + rect.h) * H) - 1)];
  const money = (cents) => ({amountCents: cents, currency: checked.currency, placeholder: false});
  const sections = checked.sections.map((row, i) => {
    const id = ids[i];
    const {x, y, w, h} = row.rect;
    return {
      id,
      label: row.label,
      type: row.type,
      typeLabel: SECTION_TYPES[row.type],
      bookable: true,
      areaId,
      shape: "rect",
      rect: row.rect,
      polygon: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
      circle: null,
      bounds: row.rect,
      pixelBox: px(row.rect),
      maxCapacity: row.maxCapacity,
      includedGuests: row.includedGuests,
      capacityPlaceholder: false,
      minimumAmount: money(row.minimumCents),
      deposit: money(row.depositCents),
      extraGuestFee: {...money(row.extraGuestFeeCents), per: "guest", label: "Fee per extra guest"}
    };
  });
  const all = {x: 0, y: 0, w: 1, h: 1};
  const plan = {
    schemaVersion: "floqr.vipFloorPlan/2",
    status: "LIVE — published from FloqMedia Spatial Studio by the venue admin",
    venue: {name: draft.clubName, clubLocationIdHint: clubId, eventId: null},
    // The SVG is stored once, raw, beside the plan; getVipLivePlan turns it into a data URL when serving.
    image: {file: "", widthPx: W, heightPx: H, source: `Spatial Studio project ${draft.source?.projectId || ""} revision ${draft.source?.revisionId ?? ""}`},
    legendRef: "legend.json",
    coordinateSystem: `Normalized 0–1 of the ${W}×${H} plan; origin top-left; rect = {x,y,w,h}.`,
    areas: [{
      id: areaId,
      label: null,
      name: "Main floor",
      defaultName: "Main floor",
      type: "area",
      shape: "rect",
      rect: all,
      polygon: [[0, 0], [1, 0], [1, 1], [0, 1]],
      bounds: all,
      pixelBox: [0, 0, W - 1, H - 1],
      viewPixelBox: [0, 0, W - 1, H - 1],
      sectionIds: sections.map((s) => s.id),
      nonBookableIds: []
    }],
    sections,
    nonBookable: [],
    counts: {bookableSections: sections.length, areas: 1, nonBookable: 0},
    publishedAt: new Date(nowMs).toISOString()
  };
  const catalog = {
    clubLocationId: clubId,
    planFile: `live:${clubId}`,
    venueName: draft.clubName,
    currency: checked.currency,
    live: true,
    sections: sections.map((s) => ({
      id: s.id,
      label: s.label,
      type: s.type,
      maxCapacity: s.maxCapacity,
      includedGuests: s.includedGuests,
      minimumAmount: s.minimumAmount,
      deposit: s.deposit,
      extraGuestFee: s.extraGuestFee
    })),
    ...carriedNights(carry, sections, checked.currency)
  };
  const size = JSON.stringify(plan).length + JSON.stringify(catalog).length + String(draft.svg || "").length;
  return {plan, catalog, svg: draft.svg, tooLarge: size > MAX_LIVE_DOC_CHARS};
}

/**
 * Section ids for the new map. A label that matches a table of the map in use (or of the venue's
 * FloqR-made map) keeps that table's id, so its bookings, holds and event-night prices stay on it.
 * keepIds: Map of lower-case label to id. Every other label gets a new id that no kept id uses.
 */
function assignSectionIds(clubId, sections, keepIds) {
  const keep = keepIds instanceof Map ? keepIds : new Map();
  const used = new Set();
  const out = sections.map((row) => {
    const id = keep.get(String(row.label).toLowerCase()) || "";
    if (id && !used.has(id)) { used.add(id); return id; }
    return "";
  });
  // A new table never takes an id an old table had: that id may still carry bookings.
  const reserved = new Set(keep.values());
  return out.map((id, i) => {
    if (id) return id;
    const base = sectionId(clubId, sections[i].label, i);
    let next = base;
    for (let n = 2; used.has(next) || reserved.has(next); n++) next = `${base.slice(0, 76)}-${n}`;
    used.add(next);
    return next;
  });
}

/** Label → id of the map in use, then of the static map for any label the first lacks. */
function keepIdsFrom(...catalogs) {
  const keep = new Map();
  catalogs.forEach((catalog) => {
    (catalog?.sections || []).forEach((s) => {
      const key = String(s?.label || "").trim().toLowerCase();
      if (key && s.id && !keep.has(key)) keep.set(key, String(s.id));
    });
  });
  return keep;
}

/**
 * Event-night prices and extra open nights carried over from the map in use, for tables that remain.
 * Only prices in the new map's currency carry, and never more guests than the admin just set.
 */
function carriedNights(carry, sections, currency) {
  const byId = new Map((sections || []).map((s) => [s.id, s]));
  if (!carry || typeof carry !== "object") return {};
  const out = {};
  const nights = Array.isArray(carry.extraNights) ? carry.extraNights.filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(String(n))) : [];
  if (nights.length) out.extraNights = nights.slice(0, 60);
  const pricing = {};
  Object.entries(carry.nightPricing && typeof carry.nightPricing === "object" ? carry.nightPricing : {}).forEach(([night, row]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(night) || !row || typeof row !== "object") return;
    const kept = {};
    Object.entries(row.sections || {}).forEach(([id, price]) => {
      const section = byId.get(id);
      if (!section || !price || typeof price !== "object") return;
      if (String(price.currency || row.currency || "").toUpperCase() !== currency) return;
      const out = {...price};
      if (out.maxCapacity != null) out.maxCapacity = Math.min(Number(out.maxCapacity) || section.maxCapacity, section.maxCapacity);
      if (out.includedGuests != null) out.includedGuests = Math.min(Number(out.includedGuests) || section.includedGuests, out.maxCapacity ?? section.maxCapacity);
      kept[id] = out;
    });
    if (Object.keys(kept).length) pricing[night] = {...row, sections: kept};
  });
  if (Object.keys(pricing).length) out.nightPricing = pricing;
  return out;
}

/** The viewer's plan with its drawing as a data URL. */
function servePlan(liveDoc) {
  const plan = liveDoc?.plan;
  if (!plan) return null;
  return {...plan, image: {...plan.image, file: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(String(liveDoc.svg || ""))}`}};
}

/** Sections of the previous live map that this turn-on removes or renames (their ids disappear). */
function removedSectionIds(previousCatalog, nextCatalog) {
  const next = new Set((nextCatalog?.sections || []).map((s) => s.id));
  return (previousCatalog?.sections || []).filter((s) => !next.has(s.id)).map((s) => ({id: s.id, label: s.label}));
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
  searchVariants,
  SECTION_TYPES,
  CURRENCIES,
  svgSize,
  validateSections,
  buildVipPlan,
  servePlan,
  removedSectionIds,
  assignSectionIds,
  keepIdsFrom,
  carriedNights,
  tableKey
};
