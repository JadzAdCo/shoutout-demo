/* Shared place needle helpers — avoids require cycles between botdee-smartcard-core and bot-dee-tools.

   s3.3.098 rules:
   1. Catalog = the LIVE catalog (packaged + Firestore overlay) from botdee-city-catalog,
      unless a caller passes one. Disabled rows never count.
   2. "Is a catalog place" = the WHOLE needle is a city alias, or a city alias plus only
      destination-context words ("paris nightlife", "the DC scene").
      "Paris Hilton", "Milan Kundera", "Denzel Washington" are NOT places.
   3. needleMentionsCatalogPlace() keeps the old "contains a city" test for callers that
      genuinely want it (venue search "clubs in miami"), and is never used to block People. */
"use strict";

const city = require("./botdee-city-tokens");
const lookup = require("./botdee-lookup-phrases");
const catalogCache = require("./botdee-city-catalog");

function defaultCatalog() {
  return catalogCache.active();
}

function stripDestinationLookupPrefix(raw) {
  return lookup.stripDestinationLookupPrefix(raw);
}

/** City alias anywhere in the needle (old behaviour). */
function needleMentionsCatalogPlace(needle, catalog) {
  const cat = catalog || defaultCatalog();
  const n = city.normalizePlaceNeedle(needle);
  if (!n || n.length < 2) return false;
  return city.matchPlacesWithCatalog(n, cat).tokens.length > 0;
}

/** Leftover words after removing every matched alias from the needle. */
function leftoverAfterPlaces(needle, catalog) {
  const cat = catalog || defaultCatalog();
  let rest = ` ${city.normalizePlaceNeedle(needle)} `;
  const {hitAliases} = city.matchPlacesWithCatalog(rest, cat);
  (hitAliases || [])
    .slice()
    .sort((a, b) => b.length - a.length)
    .forEach(alias => {
      const esc = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      rest = rest.replace(new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(?=$|[^\\p{L}\\p{N}])`, "gu"), "$1 ");
    });
  return rest.split(/\s+/).filter(Boolean);
}

/** The needle IS a place: whole alias, or alias + destination-context words only. */
function needleResolvesToCatalogPlace(needle, catalog) {
  const cat = catalog || defaultCatalog();
  const n = city.normalizePlaceNeedle(needle);
  if (!n || n.length < 2) return false;
  if (city.matchWholeNeedle(n, cat).placeIds.length) return true;
  if (!needleMentionsCatalogPlace(n, cat)) return false;
  const leftover = leftoverAfterPlaces(n, cat);
  return leftover.every(token => lookup.isDestinationContextWord(token));
}

function resolveCatalogPlaceIds(needle, catalog) {
  const cat = catalog || defaultCatalog();
  if (!needleResolvesToCatalogPlace(needle, cat)) return [];
  return city.matchPlacesWithCatalog(needle, cat).placeIds;
}

/** Destination phrase + a needle that IS a place (any article reading). */
function hasClearDestinationPhrasing(raw, catalog) {
  const variants = lookup.stripDestinationLookupPrefixVariants(raw);
  if (!variants.length) return false;
  return variants.some(inner => needleResolvesToCatalogPlace(inner, catalog));
}

/** The destination-phrase remainder that resolved, or "" (for Place classification). */
function clearDestinationNeedle(raw, catalog) {
  const variants = lookup.stripDestinationLookupPrefixVariants(raw);
  return variants.find(inner => needleResolvesToCatalogPlace(inner, catalog)) || "";
}

module.exports = {
  stripDestinationLookupPrefix,
  hasClearDestinationPhrasing,
  clearDestinationNeedle,
  needleResolvesToCatalogPlace,
  needleMentionsCatalogPlace,
  resolveCatalogPlaceIds,
  leftoverAfterPlaces,
  defaultCatalog
};
