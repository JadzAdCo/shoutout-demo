/* Off switches for ads and event tracking: pure logic (ADR docs/adr/0062-service-switches.md).
 * I/O: ./service-switches-functions.js. Browser side for ads: ad-campaigns.js.
 *   ads                 every ad, everywhere          adControls/global.stopped
 *   ads:<placement>     ads in one place              adControls/global.stoppedPlacements
 *   adserver:compare    the ad server counts beside today's counter   adControls/global.compareCounts
 *   tracking            every event to Segment        trackingSettings/global.on
 *   tracking:<event>    one event                     trackingSettings/global.blockedEvents */
"use strict";

const {EVENTS} = require("./event-tracking");

/** Where FloqR shows ads. ad-campaigns.js maps each ad slot to one of these. */
const PLACEMENTS = Object.freeze({
  search: "Search",
  shoutout: "ShoutOut",
  mingl: "Mingl and Mingl Gist",
  rydr: "RydR",
  translate: "Translate"
});
const REASON_MIN = 8;
const EVENT_TYPE = "switch.change";

const listed = (value, known) => (Array.isArray(value) ? [...new Set(value)].filter(item => known.includes(item)) : []);

/** The two stored records, read as switches. A missing record is what FloqR does today: ads on, tracking off. */
function normalize({ads, tracking} = {}) {
  return {
    ads: {stopped: ads?.stopped === true, stoppedPlacements: listed(ads?.stoppedPlacements, Object.keys(PLACEMENTS)), compareCounts: ads?.compareCounts === true},
    tracking: {on: tracking?.on === true, blockedEvents: listed(tracking?.blockedEvents, Object.keys(EVENTS))}
  };
}

/** Switches as rows for Master Admin. */
function rows(state) {
  return [
    {id: "ads", label: "All ads", on: !state.ads.stopped},
    ...Object.entries(PLACEMENTS).map(([key, label]) => ({id: `ads:${key}`, label: `Ads in ${label}`, on: !state.ads.stoppedPlacements.includes(key)})),
    {id: "adserver:compare", label: "Side-by-side ad counting", on: state.ads.compareCounts},
    {id: "tracking", label: "Event tracking (Twilio Segment)", on: state.tracking.on},
    ...Object.keys(EVENTS).map(name => ({id: `tracking:${name}`, label: `Event: ${name}`, on: !state.tracking.blockedEvents.includes(name)}))
  ];
}

const toggled = (list, item, listedNow) => (listedNow ? [...list, item] : list.filter(value => value !== item));

/** One change. {collection, patch} to save, or {error}. Turning something off is never refused for a missing key. */
function change(state, {id, on, reason} = {}, {keySaved = false} = {}) {
  const row = rows(state).find(item => item.id === id);
  if (!row) return {error: "Unknown switch."};
  if (typeof on !== "boolean") return {error: "Say on or off."};
  if (String(reason || "").trim().length < REASON_MIN) return {error: `Give a reason of at least ${REASON_MIN} characters.`};
  if (row.on === on) return {error: `${row.label} is already ${on ? "on" : "off"}.`};
  if (id === "tracking" && on && !keySaved) return {error: "Save the Segment key first. Steps: docs/wiki/Event-Tracking-Setup.md."};
  const [group, item] = [id.split(":")[0], id.slice(id.indexOf(":") + 1)];
  if (group === "adserver") return {collection: "adControls", patch: {compareCounts: on}};
  if (group === "ads") {
    return {collection: "adControls", patch: id === "ads" ? {stopped: !on} : {stoppedPlacements: toggled(state.ads.stoppedPlacements, item, !on)}};
  }
  return {collection: "trackingSettings", patch: id === "tracking" ? {on} : {blockedEvents: toggled(state.tracking.blockedEvents, item, !on)}};
}

module.exports = {PLACEMENTS, EVENT_TYPE, normalize, rows, change};
