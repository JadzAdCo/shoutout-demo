/* Shared place needle helpers — avoids require cycles between botdee-smartcard-core and bot-dee-tools. */
"use strict";

const city = require("./botdee-city-tokens");
const places = require("./smartview-places-core");
const lookup = require("./botdee-lookup-phrases");

function defaultCatalog() {
  return city.mergeCatalog([]);
}

function stripDestinationLookupPrefix(raw) {
  return lookup.stripDestinationLookupPrefix(raw);
}

function hasClearDestinationPhrasing(raw, catalog) {
  const inner = stripDestinationLookupPrefix(raw);
  if (!inner) return false;
  return needleResolvesToCatalogPlace(inner, catalog);
}

function needleResolvesToCatalogPlace(needle, catalog) {
  const cat = catalog || defaultCatalog();
  const n = city.normalizePlaceNeedle(needle);
  if (!n || n.length < 2) return false;
  const {tokens} = city.matchPlacesWithCatalog(n, cat);
  if (!tokens.length) return false;
  const canonical = places.resolveCanonicalFromPlaceTokens(tokens, cat);
  return !!(canonical || tokens.length);
}

module.exports = {
  stripDestinationLookupPrefix,
  hasClearDestinationPhrasing,
  needleResolvesToCatalogPlace,
  defaultCatalog
};