/* One place for the public site address (s3.4.026, Azure frontend move).
 *   FLOQR_PUBLIC_ORIGIN   the address patrons use (https://floqr.app after the move, bare domain). Default: GitHub Pages.
 *   FLOQR_EXTRA_ORIGINS   comma-separated other addresses to accept for returns during the cutover
 *                         (e.g. the Azure *.azurestaticapps.net host and its -test environment).
 * GitHub Pages stays accepted until it is switched off (docs/AZURE-MIGRATION.md). */
"use strict";

const LEGACY_PAGES_ORIGIN = "https://jadzadco.github.io/shoutout-demo";
/** The address the site moves to (owner, Dec 24 2026). Links use it once FLOQR_PUBLIC_ORIGIN is set to it. */
const BRAND_ORIGIN = "https://floqr.app";

function clean(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function publicOrigin(env = process.env) {
  return clean(env.FLOQR_PUBLIC_ORIGIN) || LEGACY_PAGES_ORIGIN;
}

/** Every site base (origin + path prefix) the server may send patrons back to. */
function knownOrigins(env = process.env) {
  const extra = String(env.FLOQR_EXTRA_ORIGINS || "").split(",").map(clean).filter(Boolean);
  const out = [];
  for (const base of [publicOrigin(env), ...extra, LEGACY_PAGES_ORIGIN, BRAND_ORIGIN, "https://www.floqr.app"]) {
    if (/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(base) && !out.includes(base)) out.push(base);
  }
  return out;
}

/** The known base that `candidate` (an origin, referer or return URL) belongs to, or "". */
function matchKnownBase(candidate, env = process.env) {
  let url;
  try {
    url = new URL(String(candidate || ""));
  } catch (_) {
    return "";
  }
  if (url.protocol !== "https:") return "";
  for (const base of knownOrigins(env)) {
    const b = new URL(base + "/");
    const prefix = b.pathname.endsWith("/") ? b.pathname : `${b.pathname}/`;
    if (url.origin === b.origin && (prefix === "/" || url.pathname === prefix.slice(0, -1) || url.pathname.startsWith(prefix))) return base;
  }
  return "";
}

module.exports = {LEGACY_PAGES_ORIGIN, BRAND_ORIGIN, publicOrigin, knownOrigins, matchKnownBase};
