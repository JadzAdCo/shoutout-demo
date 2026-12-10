/* s3.4.014 — Room SMARTreservation card background image.
   Venue Admin (VIP reserV panel) picks the image for their venue; Master Admin (SMARTview Studio → Room)
   sets the default for every venue and can override any one venue.
   Stored on clubLocations/{id}.reservationCardImage and platformSettings/reservationCardImage.
   Resolution: venue setting → Master default → auto (club main image, then logo) → none. */
"use strict";

const SOURCES = Object.freeze(["auto", "main", "logo", "smartBackground", "url", "none"]);
const DEFAULT_DOC = {collection: "platformSettings", id: "reservationCardImage"};

function text(value, max = 500) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function httpsUrl(value) {
  const url = text(value, 500);
  return /^https:\/\/[^\s"'<>()\\]+$/i.test(url) ? url : "";
}

/** Clean a stored or submitted setting. Unknown sources fall back to "auto". */
function normalizeCardImage(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  let source = text(row.source, 24);
  if (!SOURCES.includes(source)) source = "auto";
  const out = {source};
  if (source === "smartBackground") out.backgroundId = text(row.backgroundId, 80).replace(/[^a-zA-Z0-9._:-]/g, "");
  if (source === "url") out.imageUrl = httpsUrl(row.imageUrl);
  if (source === "smartBackground" && !out.backgroundId) return {source: "auto"};
  if (source === "url" && !out.imageUrl) return {source: "auto"};
  return out;
}

/** Validate an admin's save; throws a plain Error with a patron-safe message. */
function validateCardImageInput(raw) {
  const row = raw && typeof raw === "object" ? raw : {};
  const source = text(row.source, 24);
  if (!SOURCES.includes(source)) throw new Error("Pick an image source: auto, main, logo, smartBackground, url or none.");
  if (source === "url" && !httpsUrl(row.imageUrl)) throw new Error("Image URL must start with https://.");
  if (source === "smartBackground" && !text(row.backgroundId, 80)) throw new Error("Pick a SMARTbackground.");
  return normalizeCardImage(row);
}

function clubMainImage(club) {
  const c = club && typeof club === "object" ? club : {};
  return httpsUrl(c.coverPhotoUrl || c.coverImageUrl || c.mainPhotoUrl || c.mainMediaUrl)
    || httpsUrl((Array.isArray(c.publicGallery) ? c.publicGallery : []).map(row => row && (row.url || row.mediaUrl)).find(Boolean));
}

function clubLogo(club) {
  const c = club && typeof club === "object" ? club : {};
  return httpsUrl(c.logoUrl || c.brandLogoUrl || c.iconUrl);
}

/** One setting → URL ("" = this setting gives nothing, keep falling back; null = explicitly no image). */
function urlForSetting(setting, club, backgroundUrlFor) {
  const s = normalizeCardImage(setting);
  if (s.source === "none") return null;
  if (s.source === "main") return clubMainImage(club);
  if (s.source === "logo") return clubLogo(club);
  if (s.source === "url") return s.imageUrl || "";
  if (s.source === "smartBackground") {
    try { return text(typeof backgroundUrlFor === "function" ? backgroundUrlFor(s.backgroundId) : "", 500); } catch (_) { return ""; }
  }
  return ""; // auto
}

/**
 * @param {{club?: object, venueSetting?: object, defaultSetting?: object, backgroundUrlFor?: Function}} input
 * @returns {{url: string, from: string}}
 */
function resolveCardImage(input = {}) {
  const club = input.club || {};
  const steps = [
    ["venue", input.venueSetting],
    ["default", input.defaultSetting]
  ];
  for (const [from, setting] of steps) {
    if (!setting) continue;
    const url = urlForSetting(setting, club, input.backgroundUrlFor);
    if (url === null) return {url: "", from};
    if (url) return {url, from};
  }
  const main = clubMainImage(club);
  if (main) return {url: main, from: "auto-main"};
  const logo = clubLogo(club);
  if (logo) return {url: logo, from: "auto-logo"};
  return {url: "", from: "none"};
}

module.exports = {
  SOURCES,
  DEFAULT_DOC,
  normalizeCardImage,
  validateCardImageInput,
  clubMainImage,
  clubLogo,
  resolveCardImage
};
