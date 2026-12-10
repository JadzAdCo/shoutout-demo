"use strict";

/* BOT DEE chat cards batch (s3.4.011): people/venue search minis and SMARTsearch layers,
   left speech bubbles, SMARTreservation venue handling, Feature SMARTview tabs. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

function loadSmartView() {
  const {createContext, runInContext} = require("vm");
  const ctx = createContext({window: {}, document: null, console, URL, URLSearchParams,
    location: {href: "https://jadzadco.github.io/shoutout-demo/botdee.html", origin: "https://jadzadco.github.io", pathname: "/shoutout-demo/botdee.html"}});
  ctx.window = ctx;
  ctx.global = ctx;
  ctx.FLOQRI18n = {t: (key, fallback) => fallback || key};
  runInContext(read("botdee-smartview.js"), ctx);
  return ctx.FLOQRBotDeeSmartView;
}

const person = name => ({kind: "people", title: name, floqrPublicData: {peopleV2: {displayName: name, subjectUid: name}}});
const venue = name => ({kind: "venue", title: name, floqrPublicData: {address: "1 Main St"}});

test("1–2 people matches render as inline Mini People SMARTview cards", () => {
  const sv = loadSmartView();
  const plan = sv.planChatCards([person("Ada"), person("Bo")]);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].type, "minis");
  assert.equal(plan[0].group, "people");
  assert.equal(plan[0].rows.length, 2);
  assert.equal(plan[0].rows[0].mini.kind, "botDeePeopleMini");
  assert.equal(plan[0].rows[0].full.title, "Ada");
});

test("3+ people matches become one multiPeople SMARTsearch link", () => {
  const sv = loadSmartView();
  const plan = sv.planChatCards([person("A"), person("B"), person("C")]);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].type, "search");
  assert.equal(plan[0].group, "people");
  assert.equal(plan[0].rows.length, 3);
});

test("venues follow the same rule (multiVenue SMARTsearch) and other cards stay links", () => {
  const sv = loadSmartView();
  const plan = sv.planChatCards([venue("V1"), {kind: "event", title: "E"}, venue("V2"), venue("V3")]);
  assert.equal(JSON.stringify(plan.map(p => p.type)), JSON.stringify(["search", "link"]));
  assert.equal(plan[0].group, "venue");
  assert.equal(plan[0].rows[0].mini.kind, "botDeeVenueMini");
  const two = sv.planChatCards([venue("V1"), venue("V2")]);
  assert.equal(two[0].type, "minis");
});

test("search minis open a stacked card layer, never the session pop-out", () => {
  const src = read("botdee-smartview.js");
  assert.match(src, /data-session-open="\[\^"\]\*"\/, `data-search-mini=/);
  assert.match(src, /const stack = !!\(from && isCardPopHost\(from\) && cardLayers\.length\);/);
  assert.match(src, /pop\.style\.zIndex = String\(CARD_POP_Z \+ depth\);/);
  const i18n = read("floqr-i18n.js");
  for (const key of ["botdee.search.multiPeople", "botdee.search.multiVenue", "botdee.search.peopleCount", "botdee.search.venueCount"]) {
    assert.equal(i18n.split(`"${key}":`).length - 1, 11, key);
  }
});

/* ---- Room SMARTreservation venue step ---- */
const rv = require("./botdee-reservation-venue");
const reserv = require("./botdee-reservation-room");

test("venue names come out of the request; times and generic words do not", () => {
  assert.equal(rv.namedVenueQuery("reserve a table at Club Nova tonight for 4"), "Club Nova");
  assert.equal(rv.namedVenueQuery("book vip at 10pm at Echostage"), "Echostage");
  assert.equal(rv.namedVenueQuery("make a reservation at a club tonight"), "");
  assert.equal(rv.namedVenueQuery("make a reservation tonight"), "");
});

test("spelled-out names are joined (voice or typed)", () => {
  assert.equal(rv.spelledName("D E C A D E S"), "Decades");
  assert.equal(rv.spelledName("l-i-m-a space t-w-i-s-t"), "Lima Twist");
  assert.equal(rv.spelledName("it's n. o. v. a."), "Nova");
  assert.equal(rv.spelledName("book a table"), "");
});

test("sorry line uses the patron's BOT DEE name, or none, in every language", () => {
  assert.equal(rv.sorryText("en", "Don"), "Sorry Don, this feature is not available yet at this venue.");
  assert.equal(rv.sorryText("en", ""), "Sorry, this feature is not available yet at this venue.");
  assert.equal(rv.sorryText("es", ""), "Lo siento, esta función aún no está disponible en este local.");
  assert.equal(rv.sorryText("ar", ""), "عذرًا، هذه الميزة غير متاحة بعد في هذا المكان.");
  for (const key of Object.keys(rv.TEXT)) {
    for (const lang of rv.LANGS) assert.ok(rv.TEXT[key][lang], `${key}.${lang}`);
  }
});

function deps(overrides = {}) {
  const clubs = {
    "decades-washington-dc": {latitude: 38.91, longitude: -77.04},
    "lima-twist-washington-dc": {latitude: 38.90, longitude: -77.03},
    "temp-democlub-1": {},
    "shoko-barcelona-spain": {latitude: 41.38, longitude: 2.19}
  };
  return {
    bookableIds: () => Object.keys(clubs),
    lookupClub: async q => (/nova/i.test(q) ? "club-nova-dc" : ""),
    loadClubs: async ids => ids.map(id => ({id, name: id, data: clubs[id] || {}})),
    venueView: row => ({kind: "venue", title: row.id}),
    ...overrides
  };
}

test("a venue without a floorplan gets the sorry line plus the closest VIP reserV venues", async () => {
  const out = await rv.decideReservationVenue({
    facts: {}, raw: "reserve a table at Club Nova tonight", lang: "en", name: "Don",
    geo: {lat: 38.9, lng: -77.0, source: "gps"}, deps: deps()
  });
  assert.equal(out.kind, "reply");
  assert.match(out.reply, /^Sorry Don, this feature is not available yet at this venue\. Here are the closest venues/);
  assert.equal(out.smartViews.length, 3);
  assert.equal(out.smartViews[0].title, "lima-twist-washington-dc");
  assert.equal(out.smartViews[2].title, "shoko-barcelona-spain"); // the venue without coordinates is left out
  assert.equal(out.keepRoom, false);
});

test("an unknown club: voice asks to spell it, text asks to type it; the spelled reply continues the room", async () => {
  const voice = await rv.decideReservationVenue({
    facts: {}, raw: "book a table at Zorbo tonight", lang: "en", name: "Don", voice: true, deps: deps()
  });
  assert.match(voice.reply, /^Don, I couldn't find a club called “Zorbo”\. Can you spell it for me, letter by letter\? You can also type it in the chat\.$/);
  assert.equal(voice.draftPatch.awaitingVenue, true);
  const typed = await rv.decideReservationVenue({facts: {}, raw: "book a table at Zorbo", lang: "en", deps: deps()});
  assert.match(typed.reply, /Can you type the name again/);
  const prev = {awaitingVenue: true, venueAttempts: 1, night: "2026-12-12", partySize: 4};
  assert.equal(reserv.shouldOpenReservationSession("D E C A D E S", {previousDraft: prev}), true);
  const session = reserv.buildReservationRoomSession("D E C A D E S", {previousDraft: prev});
  assert.equal(session.facts.clubLocationId, "decades-washington-dc");
  assert.equal(session.facts.partySize, 4);
  const next = await rv.decideReservationVenue({facts: session.facts, raw: "D E C A D E S", previousDraft: prev, lang: "en", deps: deps()});
  assert.equal(next.kind, "proceed");
});

test("no venue named: the 3 closest VIP reserV venues, nearest first; the room stays", async () => {
  const out = await rv.decideReservationVenue({
    facts: {}, raw: "make a reservation tonight", lang: "en", name: "",
    geo: {lat: 41.4, lng: 2.2, source: "ip"}, deps: deps()
  });
  assert.equal(out.kind, "reply");
  assert.equal(out.smartViews[0].title, "shoko-barcelona-spain");
  assert.equal(out.keepRoom, true);
  assert.match(out.reply, /^Which venue would you like\? Here are the closest venues that take VIP reserV\./);
  const noGeo = await rv.decideReservationVenue({facts: {}, raw: "make a reservation tonight", lang: "de", name: "Ada", deps: deps()});
  assert.match(noGeo.reply, /^Ada, welche Location möchtest du\? Hier sind Locations mit VIP reserV\./);
});

test("geo hints are validated and rounded; draft keeps the venue wait state", () => {
  assert.equal(rv.cleanGeo({lat: "x", lng: 1}), null);
  assert.equal(JSON.stringify(rv.cleanGeo({lat: 38.90721, lng: -77.03691, source: "gps"})), JSON.stringify({lat: 38.907, lng: -77.037, source: "gps"}));
  const clipped = reserv.clipReservationDraft({awaitingVenue: true, venueAttempts: 2, venueQuery: "Zorbo"});
  assert.equal(clipped.awaitingVenue, true);
  assert.equal(clipped.venueAttempts, 2);
  assert.match(read("bot-dee-chat.js"), /geo: chatGeoForTurn\(\),/);
  assert.match(read("botdee.html"), /floqr-geo-search\.js/);
  assert.match(read("functions/bot-dee-functions.js"), /async function reservationVenueStep\(/);
});

/* ---- Feature SMARTview ---- */
test("'What is my Mingl handle?' is a self lookup, not the Features SMARTview", () => {
  const fsv = require("./features-smartview-core");
  assert.equal(fsv.isFeaturesSmartViewPrompt("What is my Mingl handle?"), false);
  assert.equal(fsv.isFeaturesSmartViewPrompt("whats my mingl username"), false);
  assert.equal(fsv.isFeaturesSmartViewPrompt("What can Mingl do?"), true);
  assert.equal(fsv.isFeaturesSmartViewPrompt("What is Mingl?"), true);
  assert.equal(read("features-smartview-core.js"), read("functions/features-smartview-core.js"));
});

test("Feature SMARTview: compact tab strip, product summary first, no pre-wrap gaps", () => {
  const css = read("floqr-features-smartview.css");
  assert.match(css, /\.floqr-fsv-root\{white-space:normal\}/);
  assert.match(css, /\.floqr-fsv-tabs\{[^}]*flex-wrap:nowrap;[^}]*overflow-x:auto;/);
  const js = read("floqr-features-smartview.js");
  assert.match(js, /\$\{productSummary\}\s*\$\{grid\}/);
});
