#!/usr/bin/env node
"use strict";
// On cloud agents: complete Firebase MCP firebase_login first (writes ~/.config/configstore/firebase-tools.json), then run with NODE_PATH=./functions/node_modules
/* Seed smartViewPlaces/{canonicalId} for BOT DEE Place SMARTview.
   Sources (Dec 2026 operator research, patron-facing summaries only):
   - Paris: france.fr/en/paris, parisinfo.com (safety / metro), official tourism summaries.
   - Milan: yesmilano.it/en (Duomo, Navigli, Brera), tourism security guidance.
   Dry run by default; --apply --confirm-project <id> writes via Admin SDK. */

const {firestoreFromCli} = require("./firestore-adc");
const core = require("../functions/smartview-places-core");

const PLACES = [
  {
    canonicalId: "paris",
    displayName: "Paris",
    aliases: ["Paris", "París", "Parigi", "باريس"],
    thingsToDo: [
      "Eiffel Tower & Trocadéro views (book timed tickets ahead)",
      "Louvre Museum — reserve a slot; enter via the pyramid",
      "Seine river walk from Pont Neuf to Île Saint-Louis",
      "Montmartre & Sacré-Cœur at sunset",
      "Le Marais — boutiques, falafel, and Place des Vosges"
    ],
    securityDetails: "Pickpockets are common on Metro lines 1, 4, and RER B (airport). Keep bags zipped in crowds.\nEmergency: 112 (EU) or 15 (medical), 17 (police).\nNightlife: licensed clubs scan ID; public drinking rules apply in some arrondissements."
  },
  {
    canonicalId: "milan",
    displayName: "Milan",
    aliases: ["Milan", "Milano", "Mailand", "ميلانو"],
    thingsToDo: [
      "Duomo di Milano — rooftop terraces via cathedral ticket office",
      "Galleria Vittorio Emanuele II & Piazza del Duomo",
      "Navigli canals — aperitivo district (evenings)",
      "Brera — Pinacoteca di Brera and neighborhood galleries",
      "San Siro Stadium tour (when matches allow)"
    ],
    securityDetails: "Watch bags around Centrale and Duomo metro exits; bike thieves target unlocked rentals.\nEmergency: 112 EU-wide; 118 ambulance.\nDress codes apply at upscale lounges; carry valid ID for nightclub entry."
  },
  {
    canonicalId: "monaco",
    displayName: "Monaco",
    aliases: ["Monaco", "Monte Carlo", "Monte-Carlo", "Monaco-Ville"],
    thingsToDo: [
      "Casino de Monte-Carlo exterior & gardens (dress smart casual)",
      "Port Hercules superyacht viewing",
      "Monaco Grand Prix circuit walk (off race weekend)",
      "Oceanographic Museum & cliffside views"
    ],
    securityDetails: "Low street crime; heavy CCTV. Carry passport/ID — frequent document checks near Casino.\nEmergency: 112; Monaco Police +377 93 15 15 15."
  },
  {
    canonicalId: "washington-dc",
    displayName: "Washington, DC",
    aliases: ["Washington DC", "Washington, D.C.", "DC", "District of Columbia", "D.C."],
    thingsToDo: [
      "National Mall monuments (daytime walks)",
      "Smithsonian museums (free timed passes when busy)",
      "U Street / Shaw nightlife corridor",
      "Georgetown waterfront"
    ],
    securityDetails: "Metro: stay aware at night on Green/Yellow late trains.\nEmergency: 911.\nNightlife: 21+ at most clubs; valid ID required."
  }
];

function parseArgs(argv) {
  const out = {apply: false, project: ""};
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--apply") out.apply = true;
    if (argv[i] === "--confirm-project" && argv[i + 1]) out.project = argv[++i];
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv);
  const rows = PLACES.map(place => {
    const sanitized = core.sanitizePlaceDoc({
      ...place,
      IsThingstodo: 1,
      thingsToDo: place.thingsToDo,
      Isbackground: 0,
      published: 1,
      SMARTtype: core.SMART_TYPE,
      SMARTviewCategory: core.CATEGORY
    }, place.canonicalId);
    if (!sanitized.ok) throw new Error(`Invalid ${place.canonicalId}`);
    return sanitized.row;
  });
  if (!args.apply) {
    console.log(JSON.stringify({dryRun: true, count: rows.length, ids: rows.map(r => r.canonicalId)}, null, 2));
    return;
  }
  if (!args.project) {
    console.error("Use --apply --confirm-project <firebase-project-id>");
    process.exit(1);
  }
  const {db, cleanup} = await firestoreFromCli(args.project, {appName: `smartview-places-${process.pid}`});
  try {
    const nowMs = Date.now();
    for (const row of rows) {
      await db.collection(core.COLLECTION).doc(row.canonicalId).set({
        ...row,
        revision: 1,
        published: 1,
        publishedAtMs: nowMs,
        publishedAtIso: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs,
        updatedAtIso: new Date(nowMs).toISOString(),
        seededBy: "scripts/seed-smartview-places.js"
      }, {merge: true});
      console.log("seeded", row.canonicalId);
    }
  } finally {
    await cleanup();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});