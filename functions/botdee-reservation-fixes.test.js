"use strict";

/* s3.4.012 — fixes from the owner's Dec 10 BOT DEE review (Aurelia VIP reserV walk-through). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

function braceDepthProblems(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"\n]*"|'[^'\n]*'/g, "\"\"");
  let depth = 0;
  let negative = false;
  for (const ch of src) {
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    if (depth < 0) negative = true;
  }
  return {depth, negative};
}

test("every stylesheet closes its braces (a lost } hid the card layers under the composer)", () => {
  const files = fs.readdirSync(ROOT).filter(name => name.endsWith(".css"));
  assert.ok(files.includes("bot-dee-chat.css"));
  for (const file of files) {
    const {depth, negative} = braceDepthProblems(read(file));
    assert.equal(depth, 0, `${file} has ${depth} unclosed {`);
    assert.equal(negative, false, `${file} has a stray }`);
  }
});

test("card layer rules sit at the top level of bot-dee-chat.css", () => {
  const css = read("bot-dee-chat.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const at = css.indexOf(".botdee-web-pop {");
  assert.ok(at > 0);
  const before = braceDepthProblems(css.slice(0, at));
  assert.equal(before.depth, 0, ".botdee-web-pop is nested inside another rule");
});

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

const room = extra => Object.assign({kind: "botDeeReservationRoom", title: "Aurelia",
  facts: {venueName: "Aurelia", clubLocationId: "temp-democlub-1"}, vip: {kind: "botDeeVip", mode: "draft"}}, extra || {});

test("VIP reserV follow-ups refresh the room instead of posting another mini card", () => {
  const sv = loadSmartView();
  const first = room();
  const refresh = room({refresh: true, facts: {venueName: "Aurelia", clubLocationId: "temp-democlub-1", partySize: 4}});
  assert.equal(sv.__reservation.withoutRoomRefreshes([first]).length, 1);
  assert.equal(sv.__reservation.withoutRoomRefreshes([refresh]).length, 0);
  assert.equal(sv.__reservation.latestRoomView().facts.partySize, 4, "the newest room view is kept for older minis");
});

test("Room SMARTreservation minis open the latest room view (no more empty Choose a club panel)", () => {
  const src = read("botdee-smartview.js");
  assert.match(src, /const view = lastRsvView \|\| card\._rsvView \|\| detail\.view \|\| \{\};/);
  assert.match(src, /bindReservationMiniCard\(card, rsvRows\[i\] \|\| lastRsvView\)/);
  const transcript = src.slice(src.indexOf("function bindTranscriptPopouts"), src.indexOf("function bindSessionOpen"));
  assert.doesNotMatch(transcript, /\blist\.find\(/, "bindTranscriptPopouts referenced an undefined list");
});

test("server marks merged reservation rooms as refreshes", () => {
  const src = read("functions/bot-dee-functions.js");
  const merge = src.slice(src.indexOf("async function mergeReservationRoomWithVip"), src.indexOf("async function tryHeadlessVip"));
  assert.match(merge, /view\.refresh = true;/);
});

test("an open VIP reserV dock (one-line link) keeps the chat from pausing", () => {
  const src = read("bot-dee-chat.js");
  const fn = src.slice(src.indexOf("function hasOpenWorkflow"), src.indexOf("function armIdleTimer"));
  assert.match(fn, /\[data-dock-link\]/);
  assert.match(fn, /sessionPopoutOpen/);
  assert.match(fn, /\.botdee-card-pop/);
});

test("Open VIP reserV map and the door pass open in × layers, not pop-up windows", () => {
  const sv = loadSmartView();
  const href = sv.__reservation.vipMapHref({clubLocationId: "temp-democlub-1", night: "2026-12-12", sectionId: "B1", map: {selectedAreaId: "west"}});
  const url = new URL(href);
  assert.equal(url.pathname.endsWith("/botdee-vip-popout.html"), true);
  assert.equal(url.searchParams.get("embed"), "1");
  assert.equal(url.searchParams.get("plan"), "aurelia.json");
  assert.equal(url.searchParams.get("sel"), "B1");
  const src = read("botdee-smartview.js");
  assert.match(src, /kind === "map" \|\| kind === "pass"/);
  assert.match(src, /source\.kind === "vipMap"/);
  assert.match(src, /source\.kind === "vipPass"/);
  assert.match(src, /getVipReservationPass/);
  const page = read("botdee-vip-popout.html");
  assert.match(page, /window\.parent\.postMessage\(message, location\.origin\)/);
  assert.match(page, /post\("close"\)/);
  assert.match(page, /loadPassQr\(/);
  const html = read("botdee.html");
  assert.ok(html.indexOf("floqr-qr.js") > 0 && html.indexOf("floqr-qr.js") < html.indexOf("botdee-smartview.js"));
});

test("a reservation draft never blocks an explicit people lookup", () => {
  const src = read("functions/bot-dee-functions.js");
  assert.match(src, /const explicitPeopleLookup = peopleIntent\.intent === "person" \|\| peopleIntent\.intent === "self";/);
  assert.match(src, /\(!skipPlaceForReservation \|\| explicitPeopleLookup\)/);
});

const venue = require("./botdee-reservation-venue");
const CANDIDATES = [
  {id: "temp-democlub-1", name: "Aurelia"},
  {id: "decades-washington-dc", name: "Decades"},
  {id: "lima-twist-washington-dc", name: "Lima Twist Club"},
  {id: "shoko-barcelona-spain", name: "Shôko Barcelona"}
];

test("a near-miss venue name finds the VIP reserV venue (Aurelius → Aurelia)", () => {
  assert.equal(venue.closestVenue("Aurelius", CANDIDATES).id, "temp-democlub-1");
  assert.equal(venue.closestVenue("Decadez", CANDIDATES).id, "decades-washington-dc");
  assert.equal(venue.closestVenue("Shoko", CANDIDATES).id, "shoko-barcelona-spain");
  assert.equal(venue.closestVenue("Barcelona", CANDIDATES), null, "a city word is not a venue");
  assert.equal(venue.closestVenue("Nova Lounge", CANDIDATES), null);
  assert.equal(venue.closestVenue("ab", CANDIDATES), null);
});

test("decideReservationVenue proceeds with the near-miss and says so", async () => {
  const decision = await venue.decideReservationVenue({
    facts: {},
    raw: "I want to make a table reservation at Aurelius",
    previousDraft: null,
    lang: "en",
    name: "Don",
    voice: false,
    geo: null,
    deps: {
      bookableIds: () => CANDIDATES.map(row => row.id),
      lookupClub: async () => "",
      loadClubs: async ids => CANDIDATES.filter(row => ids.includes(row.id)),
      venueView: () => null
    }
  });
  assert.equal(decision.kind, "proceed");
  assert.equal(decision.clubLocationId, "temp-democlub-1");
  assert.equal(decision.reply, "I think you meant “Aurelia”.");
  const de = venue.phrase("didYouMean", "de", {name: "Aurelia"});
  assert.match(de, /Aurelia/);
});

test("pass layer strings exist in every FloqR language", () => {
  const src = read("floqr-i18n.js");
  for (const key of ["botdee.vip.passVenue", "botdee.vip.passQr", "botdee.vip.passLoading", "botdee.vip.passShow", "botdee.vip.passOpenFull", "botdee.vip.passPending"]) {
    const count = src.split(`"${key}":`).length - 1;
    assert.equal(count, 11, `${key} in 11 languages`);
  }
});

test("Bugbot PR 227: pass lookup ignores a checkout order id and never paints an unrelated pass", () => {
  const sv = loadSmartView();
  const pick = sv.__reservation.pickVipReservation;
  const rows = [
    {reservationId: "resA", status: "confirmed", clubLocationId: "temp-democlub-1", night: "2026-12-12", sectionId: "aurelia-b1", confirmedAtMs: 2},
    {reservationId: "resB", status: "confirmed", clubLocationId: "decades-washington-dc", night: "2026-12-12", sectionId: "decades-c1", confirmedAtMs: 3},
    {reservationId: "resC", status: "pending", clubLocationId: "temp-democlub-1", night: "2026-12-12", sectionId: "aurelia-b1"}
  ];
  const view = {clubLocationId: "temp-democlub-1", night: "2026-12-12", sectionId: "aurelia-b1"};
  // A Firestore auto-id order id (not "ord…") is not one of the patron's reservations → match by venue/night/table.
  assert.equal(pick(rows, view, "nnQeCr9JtO7mTVk4vD35"), "resA");
  assert.equal(pick(rows, view, "resA"), "resA");
  // Different night at the same venue: no fallback to another reservation.
  assert.equal(pick(rows, {...view, night: "2026-12-19"}, "nnQeCr9JtO7mTVk4vD35"), "");
  assert.equal(pick(rows, {clubLocationId: "nowhere"}, ""), "");
  const popout = read("botdee-vip-popout.html");
  assert.doesNotMatch(popout, /live\[0\] \|\| \{\}\)\.reservationId/);
  assert.match(popout, /var exact = reservationId && live\.filter/);
});
