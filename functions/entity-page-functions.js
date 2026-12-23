/* https://entity.floqr.app/{entityname}: public pages of commercial entities. Rules: entity-page-core.js */
"use strict";

const {onRequest} = require("firebase-functions/v2/https");
const {onDocumentWritten} = require("firebase-functions/v2/firestore");
const {onSchedule} = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");
const core = require("./entity-page-core");
const store = require("./entity-page-store");
const {publicOrigin} = require("./public-origin");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();

const venueEntity = (id, club) => ({
  type: "venue", id, name: core.venueName(club), city: club.city || "", country: club.country || ""
});

/** Older events carry locationId, crawled ones clubLocationId. The page removes repeats. */
async function loadVenueEvents(venueId) {
  const snaps = await Promise.all(["locationId", "clubLocationId"].map(field =>
    db.collection("events").where(field, "==", venueId).limit(80).get()));
  return snaps.flatMap(snap => snap.docs.map(doc => ({id: doc.id, ...doc.data()})));
}

async function handleEntityPage(req, res) {
  const lang = core.pickLang(req.get("accept-language"));
  const siteOrigin = publicOrigin();
  res.set(core.PAGE_HEADERS);
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.set("Allow", "GET, HEAD").status(405).send("");
    return;
  }
  const missing = () => res.set("Cache-Control", "public, max-age=60").status(404).send(core.renderMissingPage(lang, siteOrigin));
  let requested = "";
  try {
    requested = decodeURIComponent(String(req.path || "").replace(/^\/+|\/+$/g, ""));
  } catch (_) {
    missing();
    return;
  }
  const found = await store.resolveEntity(db, requested);
  // Organizer, promoter, DJ and photographer pages join here with their update forms.
  if (!found || found.type !== "venue") {
    missing();
    return;
  }
  const club = (await db.collection("clubLocations").doc(found.targetId).get()).data();
  if (!core.venueIsPublic(club)) {
    missing();
    return;
  }
  const origin = core.entityOrigin();
  if (found.redirect) {
    // Relative without the custom domain, because the function then answers under /entityPage/.
    res.set("Cache-Control", "public, max-age=300").redirect(302, origin ? `${origin}/${found.slug}` : `./${found.slug}`);
    return;
  }
  const events = await loadVenueEvents(found.targetId);
  res.set("Cache-Control", "public, max-age=300").status(200).send(core.renderVenuePage({
    club, clubId: found.targetId, slug: found.slug, origin, siteOrigin, lang, events
  }));
}

exports.entityPage = onRequest({region: "us-central1", timeoutSeconds: 30, memory: "256MiB"}, async (req, res) => {
  try {
    await handleEntityPage(req, res);
  } catch (error) {
    console.error("entityPage failed", {message: error?.message || String(error)});
    res.set("Cache-Control", "no-store").status(500).send("");
  }
});

exports.onClubLocationEntityAddress = onDocumentWritten({
  document: "clubLocations/{locationId}",
  region: "us-central1"
}, async event => {
  const club = event.data?.after?.exists ? event.data.after.data() : null;
  if (!core.venueIsPublic(club)) return;
  const before = event.data?.before?.exists ? event.data.before.data() : null;
  if (core.venueIsPublic(before) && core.venueName(before) === core.venueName(club)) return;
  await store.ensureEntitySlug(db, venueEntity(event.params.locationId, club));
});

/** Gives venues that were live before this shipped their address, and repairs any missed write. */
exports.scheduledEntityAddressSync = onSchedule({
  schedule: "every 12 hours",
  timeZone: "UTC",
  region: "us-central1"
}, async () => {
  const snap = await db.collection("clubLocations").get();
  let failed = 0;
  const live = snap.docs.filter(doc => core.venueIsPublic(doc.data()));
  for (const doc of live) {
    try {
      await store.ensureEntitySlug(db, venueEntity(doc.id, doc.data()));
    } catch (error) {
      failed += 1;
      console.error("entity address failed", {id: doc.id, message: error?.message || String(error)});
    }
  }
  console.info("entity addresses", {live: live.length, failed});
});

