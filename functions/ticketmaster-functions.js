"use strict";
/* Ticketmaster import (ADR 0067). Master Admin → AI Mgmt Portal → Find → Run & schedule.
 *   scheduledTicketmasterImport  four times a day
 *   runTicketmasterImport        the "Import from Ticketmaster now" button
 * On by default. Stays idle until TICKETMASTER_API_KEY holds a real key. */
const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const {defineSecret} = require("firebase-functions/params");
const {isServerAdminAuth} = require("./admin-trust");
const crawler = require("./ai-discovery-functions");
const gates = require("./discovery-gates-core");
const core = require("./ticketmaster-core");
const {importMarkets, rotate} = require("./ticketmaster-import");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const TICKETMASTER_API_KEY = defineSecret("TICKETMASTER_API_KEY");
const GOOGLE_PLACES_API_KEY = defineSecret("GOOGLE_PLACES_API_KEY");
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");
const secrets = [TICKETMASTER_API_KEY, GOOGLE_PLACES_API_KEY, SENDGRID_API_KEY];
const SCHEDULED_SECONDS = 1800;
const MANUAL_SECONDS = 900;
const SAVE_SECONDS = 60;
const serverTime = () => admin.firestore.FieldValue.serverTimestamp();
const stateRef = () => db.collection("aiCrawlerSchedules").doc("ticketmaster");

function secretValue(secret) {
  try { return secret.value() || ""; } catch (_e) { return ""; }
}

/** Google's id, phone and website for a venue FloqR has never seen, so the same place is not listed twice. */
async function lookupPlace(venue) {
  const key = secretValue(GOOGLE_PLACES_API_KEY);
  if (!key) return null;
  try {
    const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
        "x-goog-fieldmask": "places.id,places.displayName,places.internationalPhoneNumber,places.websiteUri,places.businessStatus"
      },
      body: JSON.stringify({textQuery: [venue.proposedLocationName, venue.proposedAddress || venue.city].join(", "), maxResultCount: 3}),
      signal: AbortSignal.timeout(12000)
    });
    if (!response.ok) return null;
    const place = ((await response.json()).places || []).find(row => row.id && row.businessStatus !== "CLOSED_PERMANENTLY"
      && gates.sameEstablishment({name: row.displayName?.text, city: venue.city}, {name: venue.proposedLocationName, city: venue.city}).score >= gates.SURE_DUPLICATE_SCORE);
    if (!place) return null;
    const phone = place.internationalPhoneNumber || venue.telephone;
    const website = place.websiteUri || "";
    return {placesId: place.id, telephone: phone, phone, officialWebsite: website, website};
  } catch (_error) {
    return null;
  }
}

function summary({counts, problems}, configured = true) {
  if (!configured) return "Ticketmaster is ready and waiting for its key.";
  const parts = [
    `${counts.showsFound} shows read in ${counts.marketsDone} cities and ${counts.venuesRead} single venues`,
    `${counts.venuesNew} new venues to review`, `${counts.eventsAdded} events added at live venues`,
    `${counts.alreadyListed} already in FloqR`, `${counts.waitingForVenue} waiting for their venue to go live`
  ];
  if (counts.canceled) parts.push(`${counts.canceled} called off and hidden`);
  if (counts.venuesNextRun) parts.push(`${counts.venuesNextRun} more venues left for the next run`);
  if (counts.failed) parts.push(`${counts.failed} could not be saved`);
  return `${parts.join(", ")}.${problems.length ? ` Problems: ${problems.slice(0, 3).join("; ")}.` : ""}`;
}

async function run({trigger, seconds, uid = "system", venueId = ""}) {
  const startedMs = Date.now();
  const [settings, state, schedule] = await Promise.all([
    db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").get(),
    stateRef().get(),
    db.collection("aiCrawlerSchedules").doc("default").get()
  ]);
  if (settings.data()?.ticketmaster?.enabled === false) return {configured: true, enabled: false, message: "The Ticketmaster import is switched off."};
  const apiKey = core.usableKey(secretValue(TICKETMASTER_API_KEY));
  if (!apiKey) {
    const message = summary({}, false);
    await stateRef().set({configured: false, message, updatedAt: serverTime()}, {merge: true});
    return {configured: false, enabled: true, message};
  }
  const pipeline = crawler.crawlPipeline;
  if (!pipeline) throw new Error("The crawler steps are not available to the Ticketmaster import");
  // One named venue, or every city of the plan.
  const markets = venueId ? [] : core.marketsFromCriteria(schedule.data()?.criteria || {});
  const from = Number(state.data()?.nextMarketIndex || 0);
  const runRef = db.collection("aiCrawlRuns").doc();
  await runRef.set({trigger, mode: "ticketmaster-import", status: "running", requestedByUid: uid, startedAt: serverTime()});
  try {
    await pipeline.begin(runRef.id);
    await pipeline.log({action: "run_start", message: "Ticketmaster import started", uid, runId: runRef.id});
    const deadlineMs = startedMs + (seconds - SAVE_SECONDS) * 1000;
    const result = await importMarkets({
      db, pipeline, lookupPlace, serverTime, deadlineMs, runId: runRef.id,
      client: core.createClient({apiKey, deadlineMs}),
      markets: rotate(markets, from),
      venueIds: venueId ? [venueId] : [],
      documentId: admin.firestore.FieldPath.documentId()
    });
    const {counts, problems} = result;
    const failed = counts.marketsDone + counts.venuesRead === 0 && problems.length > 0;
    const message = summary(result);
    const written = counts.venuesNew + counts.venuesUpdated + counts.eventsAdded + counts.eventsUpdated;
    await pipeline.digest({runId: runRef.id, trigger: "ticketmaster-import"});
    await runRef.set({status: failed ? "failed" : "completed", ...(failed ? {error: problems[0]} : {}), resultCount: written, counts, problems, note: message, completedAt: serverTime()}, {merge: true});
    await stateRef().set({
      configured: true, message, counts, failed, remainingToday: result.remainingToday,
      nextMarketIndex: markets.length ? (from + counts.marketsDone) % markets.length : from, updatedAt: serverTime()
    }, {merge: true});
    await pipeline.log({action: failed ? "run_failed" : "run_complete", level: failed ? "error" : "info", message, details: {counts, problems, calls: result.calls}, uid, runId: runRef.id});
    return {configured: true, enabled: true, failed, message, counts};
  } catch (error) {
    const message = String(error?.message || error).slice(0, 500);
    await runRef.set({status: "failed", error: message, completedAt: serverTime()}, {merge: true});
    await stateRef().set({configured: true, failed: true, message, updatedAt: serverTime()}, {merge: true});
    throw error;
  }
}

exports.scheduledTicketmasterImport = onSchedule({
  schedule: "40 1,7,13,19 * * *", timeZone: "UTC", region: "us-central1", secrets, timeoutSeconds: SCHEDULED_SECONDS, memory: "1GiB"
}, async () => { await run({trigger: "scheduled", seconds: SCHEDULED_SECONDS}); });

exports.runTicketmasterImport = onCall({region: "us-central1", secrets, timeoutSeconds: MANUAL_SECONDS, memory: "1GiB"}, async request => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Master Admin sign-in is required.");
  if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin access is required.");
  const venueId = core.venueIdOf(request.data?.venueId);
  if (request.data?.venueId && !venueId) throw new HttpsError("invalid-argument", "That is not a Ticketmaster venue id.");
  try {
    return await run({trigger: "manual", seconds: MANUAL_SECONDS, uid: request.auth.uid, venueId});
  } catch (error) {
    throw new HttpsError("internal", `Ticketmaster import failed: ${error?.message || error}`);
  }
});
