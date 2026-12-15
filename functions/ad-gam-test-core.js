/* Google Ad Manager test slot (staff only, test only): rules for the switch that lets FLOQR staff see a
 * Google Publisher Tag (GPT) ad in the app's venue search and ShoutOut splash. Pure: no Firebase here.
 * Patrons never load Google's script. Staff must allow it on their device first (consent step).
 * ADR: docs/adr/0006-gam-test-slot.md */
"use strict";

/* Google's own sample ad unit from the GPT developer guide (network 6355419): safe to test with, earns nothing. */
const SAMPLE_AD_UNIT = "/6355419/Travel";
const SLOT_SIZE = Object.freeze([300, 250]);
const SURFACES = Object.freeze({
  search: { name: "FLOQR app: venue search splash", slots: ["clubs", "events", "lounges", "lounge-club", "beach-clubs"] },
  shoutout: { name: "FLOQR app: ShoutOut splash", slots: ["shoutout"] },
  translate: { name: "FLOQR Translate: the pause before a session opens", slots: ["translate"] }
});
const SURFACE_KEYS = Object.freeze(Object.keys(SURFACES));
/* An Ad Manager ad unit path: /networkCode/unit[/child…]. Letters, digits and . _ - only. */
const AD_UNIT_RE = /^\/\d{3,12}(\/[A-Za-z0-9._-]{1,100}){1,5}$/;
const CONSENT_VERSION = 1;

function text(value, max = 300) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function uniq(list) {
  return [...new Set(list)];
}

/** Stored settings as the server and app read them: off unless switched on for at least one surface. */
function normalizeSettings(raw = {}) {
  const surfaces = Array.isArray(raw.surfaces) ? uniq(raw.surfaces.filter((k) => SURFACE_KEYS.includes(k))) : [];
  const adUnitPath = AD_UNIT_RE.test(String(raw.adUnitPath || "")) ? raw.adUnitPath : SAMPLE_AD_UNIT;
  return { enabled: raw.enabled === true && surfaces.length > 0, surfaces, adUnitPath, size: [...SLOT_SIZE] };
}

/** The Master Admin switch. On needs a surface and an ad unit; any change needs a reason (audited). */
function validateSettings(input = {}) {
  const errors = [];
  const need = (cond, field, code = "required") => { if (!cond) errors.push({ field, code }); };
  need(typeof input.enabled === "boolean", "enabled");
  const surfaces = Array.isArray(input.surfaces) ? uniq(input.surfaces.map((k) => text(k, 20))) : [];
  if (surfaces.some((k) => !SURFACE_KEYS.includes(k))) need(false, "surfaces", "invalid_option");
  if (input.enabled === true) need(surfaces.length >= 1, "surfaces");
  const adUnitPath = text(input.adUnitPath, 200);
  need(AD_UNIT_RE.test(adUnitPath), "adUnitPath", adUnitPath ? "invalid" : "required");
  const reason = text(input.reason, 300);
  need(reason.length >= 8, "reason", reason ? "too_short" : "required");
  return {
    ok: !errors.length,
    errors,
    value: { enabled: input.enabled === true, surfaces: surfaces.filter((k) => SURFACE_KEYS.includes(k)), adUnitPath, reason }
  };
}

/** What a signed-in app gets: the slot only for staff, and only while the switch is on. */
function configFor(settings, { isStaff }) {
  const s = normalizeSettings(settings);
  if (!isStaff || !s.enabled) return { enabled: false };
  return { enabled: true, surfaces: s.surfaces, adUnitPath: s.adUnitPath, size: s.size, consentVersion: CONSENT_VERSION };
}

/** The callable's answer. Staff also get the stored settings and the surface catalog for the Master Admin panel. */
function configResponse(raw, { isStaff }) {
  const config = configFor(raw, { isStaff });
  if (!isStaff) return config;
  return { ...config, settings: normalizeSettings(raw), sampleAdUnit: SAMPLE_AD_UNIT, surfaceCatalog: SURFACES };
}

/* The switch expires a year after its last change (Firestore TTL on expireAt); when it is gone the slot is off. */
const RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

function surfaceForSlot(slot) {
  return SURFACE_KEYS.find((key) => SURFACES[key].slots.includes(String(slot || ""))) || "";
}

module.exports = {
  SAMPLE_AD_UNIT,
  SLOT_SIZE,
  SURFACES,
  SURFACE_KEYS,
  AD_UNIT_RE,
  CONSENT_VERSION,
  normalizeSettings,
  validateSettings,
  configFor,
  configResponse,
  RETENTION_MS,
  surfaceForSlot
};
