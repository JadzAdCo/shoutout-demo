/* BOT DEE mini policy (s3.4.002, feature key smartViewMinis).
   A mini is a SMARTlink: tapping it opens the full SMARTview. In one chat reply BOT DEE shows either ONE full
   SMARTview or minis — never both. Mirrors miniFromFull / applyChatMiniRule in botdee-smartview.js.
   Server rule: two or more place / venue / event SMARTviews in one reply → all minis. A reply that already carries a
   mini → every convertible full card becomes a mini. People-search result lists keep their own compact cards. */
"use strict";

const FEATURE_KEY = "smartViewMinis";
const MINI_KINDS = new Set(["botDeePlaceMini", "botDeePeopleMini", "botDeeVenueMini", "botDeeEventMini"]);
const LISTING_KINDS = new Set(["venue", "event", "travel", "place", "botDeePlace"]);

function str(value, max = 200) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function isMini(view) {
  return !!(view && typeof view === "object" && MINI_KINDS.has(view.kind));
}

function peopleOf(view) {
  const p = view && view.floqrPublicData && view.floqrPublicData.peopleV2;
  return p && typeof p === "object" && p.presentation === "peopleSmartCard" ? p : null;
}

function firstImage(view) {
  const row = Array.isArray(view.images) ? view.images[0] : null;
  if (!row) return "";
  return str(typeof row === "string" ? row : row.url, 500);
}

/** City / State line for minis. A city that already ends with its state ("Washington, DC") is not repeated. */
function joinCityRegion(city, region) {
  const c = String(city || "").trim();
  const r = String(region || "").trim();
  if (!c || !r) return c || r;
  const tail = c.split(",").pop().trim().toLowerCase();
  return tail === r.toLowerCase() ? c : `${c}, ${r}`;
}

function miniFromFull(view) {
  if (!view || typeof view !== "object" || isMini(view)) return null;
  const pd = view.floqrPublicData || {};
  const title = str(view.title, 140);
  if (view.kind === "venue") {
    return {
      kind: "botDeeVenueMini",
      title,
      miniLine: title,
      heroUrl: str(pd.venueHeroUrl, 500) || firstImage(view),
      logoUrl: str(pd.venueLogoUrl, 500),
      address: str(pd.address || [pd.city, pd.country].filter(Boolean).join(", "), 180),
      locationLine: str(joinCityRegion(pd.city, pd.region || pd.state), 120),
      placeView: view
    };
  }
  if (view.kind === "event") {
    return {
      kind: "botDeeEventMini",
      title,
      miniLine: title,
      timeLine: str([pd.eventDay, pd.eventTime].filter(Boolean).join(" · ") || pd.startsAtLabel || pd.when, 80),
      address: str(pd.venueAddress || pd.address || pd.venueName, 180),
      heroUrl: str(pd.heroUrl || pd.smartBackgroundUrl, 500),
      placeView: view
    };
  }
  if (view.kind === "travel" || view.kind === "place" || view.kind === "botDeePlace") {
    return {
      kind: "botDeePlaceMini",
      title,
      miniLine: str(pd.placeFullName || title, 160),
      heroUrl: str(pd.smartBackgroundUrl || pd.heroUrl, 500),
      placeView: view
    };
  }
  const people = peopleOf(view);
  if (people) {
    return {
      kind: "botDeePeopleMini",
      title: str(people.displayName || title, 140),
      miniLine: str(people.displayName || title, 140),
      heroUrl: str(people.photo && people.photo.url, 500),
      genderTone: ["male", "female"].includes(people.genderTone) ? people.genderTone : "unknown",
      locationLine: str(joinCityRegion(people.city, people.region), 120),
      peopleView: view
    };
  }
  return null;
}

/** Decide minis vs one full card for one reply. `enabled` = viewer has smartViewMinis. */
function applyMiniPolicy(views, {enabled = false, peopleSearch = false} = {}) {
  const rows = Array.isArray(views) ? views : [];
  if (!enabled || !rows.length) return rows;
  const listings = rows.filter(row => row && LISTING_KINDS.has(row.kind));
  const hasMini = rows.some(isMini);
  if (!hasMini && listings.length < 2) return rows;
  return rows.map(row => {
    if (!row || isMini(row)) return row;
    if (peopleSearch && peopleOf(row) && !hasMini) return row;
    return miniFromFull(row) || row;
  });
}

module.exports = {FEATURE_KEY, isMini, miniFromFull, applyMiniPolicy};
