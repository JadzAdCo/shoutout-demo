"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const tools = require("./bot-dee-tools");
const cards = require("./botdee-smartcard-core");
const bot = require("./bot-dee-core");

const KATA = {
  id: "kata-washington-dc",
  data: {
    locationName: "KATA DC",
    brandName: "KATA",
    city: "Washington",
    country: "United States",
    fullAddress: "600 F Street NW, Washington, DC 20004, United States",
    streetAddress: "600 F Street NW",
    description: "Asian fusion tapas, sushi, and experiential cocktails in a sleek Chinatown setting — fine dining early, vibrant nightlife energy later.",
    cuisine: "Asian fusion / sushi / tapas",
    categories: ["Restaurant", "Bar", "Lounge", "Nightlife", "Events", "ShoutOut"],
    amenities: ["Cocktails", "Private events", "Sushi / Asian fusion", "Bar seating"],
    activityStatus: "Active Chinatown Asian fusion restaurant / cocktail lounge",
    neighborhood: "Chinatown / Gallery Place",
    agePolicy: "21+",
    dressCode: "Smart casual",
    hours: "Thu–Sat 5 PM–2 AM",
    activityDates: ["Late Night Thu", "Weekend Sushi"],
    visibility: "public"
  }
};

const DECADES = {
  id: "decades-washington-dc",
  data: {
    locationName: "Decades Nightclub",
    brandName: "Decades",
    city: "Washington",
    country: "United States",
    fullAddress: "1219 Connecticut Avenue NW, Washington, DC 20036, United States",
    streetAddress: "1219 Connecticut Avenue NW",
    description: "Retro-themed nightclub with 6 floors, 8 bars, and 5 DJs.",
    categories: ["Clubs", "Retro", "Nightlife", "Events", "ShoutOut"],
    genres: ["Hip Hop", "Top 40"],
    activityStatus: "Active multi-level retro nightclub",
    neighborhood: "Dupont Circle",
    agePolicy: "18+",
    dressCode: "Club attire",
    hours: "Thu–Sat 10 PM–3 AM",
    activityDates: ["Fridays at Decades", "Summer Beach Club"],
    amenities: ["21+", "Coat check"],
    events: [{eventName: "Jell-O Shot Night", eventDay: "Friday", eventTime: "10 PM", agePolicy: "21+"}],
    visibility: "public"
  }
};

const NYC_CLUB = {
  id: "demo-nyc",
  data: {
    locationName: "Demo NYC Club",
    city: "New York",
    fullAddress: "New York, NY",
    cuisine: "sushi",
    categories: ["Restaurant"],
    visibility: "public"
  }
};

test("sushi in Washington DC is a dining place intent, not people", () => {
  const place = tools.classifyPlaceSearchIntent("Sushi restaurants in Washington DC");
  assert.equal(place.intent, "dining");
  assert.ok(place.tokens.includes("sushi"));
  assert.ok(place.placeTokens.includes("washington") || place.placeTokens.includes("dc"));
  assert.equal(cards.classifyPeopleSearchIntent("Sushi restaurants in Washington DC").intent, "none");
});

test("multilingual tell-about paris routes to place venue (s3.3.097)", () => {
  for (const q of [
    "Parle-moi de Paris",
    "Dime sobre París",
    "Erzähl mir von Mailand",
    "Расскажи про Париж",
    "حدثني عن باريس"
  ]) {
    assert.equal(cards.classifyPeopleSearchIntent(q).intent, "none", q);
    const pl = tools.classifyPlaceSearchIntent(q);
    assert.equal(pl.intent, "venue", q);
    assert.ok(pl.placeTokens.includes("paris") || pl.placeTokens.includes("milan"), q);
  }
});

test("tell me about paris → place not people", () => {
  const p = cards.classifyPeopleSearchIntent("Tell me about paris");
  assert.equal(p.intent, "none");
  const pl = tools.classifyPlaceSearchIntent("Tell me about paris");
  assert.equal(pl.intent, "venue");
  assert.deepEqual(pl.placeTokens, ["paris"]);
  const needle = require("./botdee-place-needle");
  assert.equal(needle.hasClearDestinationPhrasing("Tell me about paris"), true);
  const dest = tools.destinationSmartView(pl);
  assert.equal(dest.kind, "travel");
  assert.equal(dest.canonicalFloqrPageId, "");
});

test("city-only Tell me about Paris attaches one travel Place card, not venue club cards", () => {
  const q = "Tell me about Paris";
  const classified = tools.classifyPlaceSearchIntent(q);
  const places = require("./smartview-places-core");
  assert.equal(places.isCityOnlyPlaceExplore(classified, q), true);
  const dest = tools.destinationSmartView(classified);
  assert.equal(dest.kind, "travel");
  assert.match(dest.title, /Paris/i);
  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", q);
  assert.ok(local.handled !== false || local.smartViews?.length);
  const placeViews = (local.smartViews || []).filter(row => row && (row.kind === "travel" || row.kind === "venue"));
  assert.equal(placeViews.length, 1, "Paris city-only should attach exactly one place card");
  assert.equal(placeViews[0].kind, "travel");
  assert.ok(!placeViews[0].canonicalFloqrPageId);
  const attach = fs.readFileSync(path.join(__dirname, "bot-dee-tools.js"), "utf8");
  assert.match(attach, /const overrideKind = cityOnly \? "travel" : "venue"/);
});

test("tell me about milan → place venue", () => {
  assert.equal(cards.classifyPeopleSearchIntent("Tell me about milan").intent, "none");
  const pl = tools.classifyPlaceSearchIntent("tell me about milan");
  assert.equal(pl.intent, "venue");
  assert.ok(pl.placeTokens.includes("milan"));
});

test("tell me about Don Papi → people person, place none", () => {
  const p = cards.classifyPeopleSearchIntent("tell me about Don Papi");
  assert.equal(p.intent, "person");
  assert.match(p.needle, /Don Papi/i);
  assert.equal(tools.classifyPlaceSearchIntent("tell me about Don Papi").intent, "none");
});

test("clubs in DC is a venue intent; who-is stays people-only", () => {
  assert.equal(tools.classifyPlaceSearchIntent("clubs in Washington DC").intent, "venue");
  assert.equal(tools.classifyPlaceSearchIntent("Who is Lorna?").intent, "none");
  assert.equal(tools.classifyPlaceSearchIntent("Who am I?").intent, "none");
  assert.equal(tools.classifyPlaceSearchIntent("what food is on my public profile").intent, "none");
  assert.equal(tools.classifyPlaceSearchIntent("hello").intent, "none");
});

test("sushi DC ranks KATA and skips Decades plus out-of-city sushi", () => {
  const classified = tools.classifyPlaceSearchIntent("Sushi restaurants in Washington DC");
  const ranked = tools.rankPublicClubs([KATA, DECADES, NYC_CLUB], classified, 5);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, "kata-washington-dc");
  assert.ok(ranked[0].score >= 8);
  assert.equal(tools.scoreClubForPlace(DECADES.id, DECADES.data, classified), 0);
  assert.equal(tools.scoreClubForPlace(NYC_CLUB.id, NYC_CLUB.data, classified), 0);
});

test("clubs in DC ranks Decades; cuisine hay includes sushi", () => {
  const classified = tools.classifyPlaceSearchIntent("clubs in Washington DC");
  const ranked = tools.rankPublicClubs([KATA, DECADES], classified, 5);
  assert.ok(ranked.some(row => row.id === "decades-washington-dc"));
  assert.match(tools.clubHaystack(KATA.id, KATA.data), /sushi/i);
});

test("Place tabs use onboarded nights, age/dress, and address — never Google", () => {
  const kataCard = tools.publicClubCard(KATA.id, KATA.data, 20);
  const decadesCard = tools.publicClubCard(DECADES.id, DECADES.data, 18);
  assert.equal(kataCard.profileHref, "./club-profile.html?location=kata-washington-dc");
  assert.equal(kataCard.agePolicy, "21+");
  const kataTabs = tools.placeTabsFromClub(kataCard);
  assert.ok(kataTabs.things.some(row => row.title === "Late Night Thu"));
  assert.ok(kataTabs.security.some(row => row.title === "21+" && row.labelKey === "botdee.place.age"));
  assert.ok(kataTabs.security.some(row => row.title === "Smart casual" && row.labelKey === "botdee.place.dress"));
  assert.ok(kataTabs.commute.some(row => /600 F Street NW/.test(row.title)));
  assert.ok(kataTabs.commute.every(row => !row.href || /^\.\/club-profile\.html\?location=/.test(row.href)));
  assert.ok(kataTabs.things.every(row => !/google|yelp|maps\.google/i.test(JSON.stringify(row))));
  const kataView = tools.clubSmartView(kataCard);
  assert.ok(kataView.floqrPublicData.placeTabs.things.length);
  assert.ok(kataView.floqrPublicData.placeTabs.security.some(row => row.title === "21+"));
  const destTabs = tools.placeTabsFromCards([kataCard, decadesCard]);
  assert.ok(destTabs.things.some(row => row.title === "KATA DC" && row.href.includes("kata-washington-dc")));
  assert.ok(destTabs.things.some(row => row.title === "Decades Nightclub"));
  assert.ok(destTabs.security.some(row => row.title === "18+"));
  assert.ok(destTabs.commute.some(row => /Dupont/.test(row.title) || /Connecticut/.test(row.title)));
  const empty = tools.stampPlaceTabs({floqrPublicData: {}}, tools.placeTabsFromCards([]));
  assert.deepEqual(empty.floqrPublicData.placeTabs, {things: [], security: [], commute: []});
  const decadesTabs = tools.placeTabsFromClub(decadesCard);
  assert.ok(decadesTabs.things.some(row => row.title === "Jell-O Shot Night"));
  assert.ok(decadesTabs.security.some(row => row.title === "Coat check"));
  assert.ok(!tools.placeTabItem("Maps", {href: "https://maps.google.com"}).href);
});

test("venue cards open the club public page without cache-bust v=", () => {
  const card = tools.publicClubCard(KATA.id, KATA.data, 20);
  assert.equal(card.profileHref, "./club-profile.html?location=kata-washington-dc");
  assert.doesNotMatch(card.profileHref, /[?&]v=/);
  assert.match(card.cuisine, /sushi/i);
  const view = tools.clubSmartView(card);
  assert.equal(view.kind, "venue");
  assert.equal(view.actions[0].href, card.profileHref);
  assert.equal((view.images || []).length, 0);
  assert.ok(view.floqrPublicData.smartBackgroundId);
  assert.ok(view.floqrPublicData.smartStencilId);
  const tagged = tools.applyPlaceVisualOverride(view, {
    backgroundId: "bg-paris",
    stencilId: "st-flight",
    tags: ["nightlife", "dc"],
    generic: true
  });
  assert.equal(tagged.floqrPublicData.smartBackgroundId, view.floqrPublicData.smartBackgroundId);
  assert.ok(tagged.floqrPublicData.smartTags.includes("destination:washington-dc") || tagged.floqrPublicData.smartBackgroundId);
  const miamiDest = tools.destinationSmartView(tools.classifyPlaceSearchIntent("clubs in Miami"));
  const mixed = tools.applyPlaceVisualOverride(miamiDest, {
    backgroundId: "bg-bali",
    stencilId: "st-flight",
    tags: ["milan", "fashion", "travel", "bali", "tropical"],
    generic: true
  });
  assert.equal(mixed.floqrPublicData.smartBackgroundId, "bg-miami");
  assert.ok(mixed.floqrPublicData.smartTags.includes("miami"));
  assert.ok(!mixed.floqrPublicData.smartTags.includes("milan"));
  assert.ok(!mixed.floqrPublicData.smartTags.includes("bali"));
  const samePlace = tools.applyPlaceVisualOverride(miamiDest, {
    backgroundId: "bg-miami",
    stencilId: "st-beach",
    tags: ["miami", "beach"],
    generic: false
  });
  assert.equal(samePlace.floqrPublicData.smartBackgroundId, "bg-miami");
  const result = tools.clubToResult(card);
  assert.equal(result.href, card.profileHref);
  assert.doesNotMatch(result.href, /[?&]v=/);
});

test("unknown city or cuisine does not fall back to DC restaurants", () => {
  const miami = tools.classifyPlaceSearchIntent("Sushi restaurants in Miami");
  assert.equal(miami.intent, "dining");
  assert.ok(miami.placeTokens.includes("miami"));
  assert.ok(!miami.leftoverTokens.includes("miami"));
  assert.equal(tools.scoreClubForPlace(KATA.id, KATA.data, miami), 0);
  assert.equal(tools.rankPublicClubs([KATA, DECADES, NYC_CLUB], miami, 5).length, 0);

  const ethiopian = tools.classifyPlaceSearchIntent("Ethiopian restaurants in Washington DC");
  assert.equal(ethiopian.intent, "dining");
  assert.ok(ethiopian.leftoverTokens.includes("ethiopian"));
  assert.equal(tools.scoreClubForPlace(KATA.id, KATA.data, ethiopian), 0);

  const vegan = tools.classifyPlaceSearchIntent("vegan restaurants in DC");
  assert.equal(vegan.intent, "dining");
  assert.ok(vegan.leftoverTokens.includes("vegan"));
  assert.equal(tools.scoreClubForPlace(KATA.id, KATA.data, vegan), 0);

  const anyDining = tools.classifyPlaceSearchIntent("restaurants in Washington DC");
  assert.equal(anyDining.intent, "dining");
  assert.equal(anyDining.leftoverTokens.length, 0);
  assert.ok(tools.scoreClubForPlace(KATA.id, KATA.data, anyDining) >= 8);

  const district = tools.classifyPlaceSearchIntent("Sushi restaurants in the District of Columbia");
  assert.equal(district.intent, "dining");
  assert.deepEqual(district.leftoverTokens, []);
  assert.ok(district.placeTokens.includes("washington") || district.placeTokens.includes("dc"));
  assert.equal(tools.rankPublicClubs([KATA, DECADES, NYC_CLUB], district, 5)[0]?.id, "kata-washington-dc");

  const nycCity = tools.classifyPlaceSearchIntent("Sushi restaurants in New York City");
  assert.equal(nycCity.intent, "dining");
  assert.deepEqual(nycCity.leftoverTokens, []);
  const nycRanked = tools.rankPublicClubs([KATA, DECADES, NYC_CLUB], nycCity, 5);
  assert.equal(nycRanked.length, 1);
  assert.equal(nycRanked[0].id, "demo-nyc");
});

test("venue search returns SMARTviews only, not duplicate result links", () => {
  const session = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(session, /else if \(venueAttached && venueAttached\.handled\)[\s\S]*?results: \[\]/);
  const attach = fs.readFileSync(path.join(__dirname, "bot-dee-tools.js"), "utf8");
  assert.match(attach, /applyPlaceVisualOverride\(clubSmartView\(card\), ownLook \|\| overrideVisual\)/);
  assert.match(attach, /catalogPlaceIdFromTokens\(classified\.placeTokens\)/);
  assert.match(attach, /attachPublishedBackgroundUrl/);
  assert.match(session, /attachPlaceWithRoom/);
  assert.match(session, /placeViews/);
  assert.match(session, /!vipExecute \|\| attachPlaceWithRoom/);
  assert.match(session, /classifyPlaceSearchFromConversation/);
  assert.match(session, /mergePlaceSmartViews/);
  assert.doesNotMatch(session, /!outcome && !shoutExecute && !vipExecute && \(!roomAttached\.handled \|\| attachPlaceWithRoom\)/);
});

test("room smart card for reservations in Miami keeps Miami place tokens and Place SMARTview", () => {
  const q = "Open a room smart card for reservations in Miami";
  const classified = tools.classifyPlaceSearchIntent(q);
  assert.equal(classified.intent, "venue");
  assert.ok(classified.placeTokens.includes("miami"));
  assert.ok(!classified.leftoverTokens.includes("miami"));
  assert.ok(!classified.leftoverTokens.includes("smart"));
  assert.ok(!classified.leftoverTokens.includes("card"));
  assert.ok(!classified.leftoverTokens.includes("room"));
  assert.equal(tools.placeSearchAlongsideRoom(classified), true);
  assert.equal(tools.scoreClubForPlace(KATA.id, KATA.data, classified), 0);

  const liv = {
    id: "liv-miami-fl",
    data: {
      locationName: "LIV Miami",
      city: "Miami",
      fullAddress: "Miami, Florida",
      categories: ["Clubs", "Nightlife"],
      type: "club",
      visibility: "public",
      active: true
    }
  };
  const ranked = tools.rankPublicClubs([KATA, DECADES, NYC_CLUB, liv], classified, 5);
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, "liv-miami-fl");

  const dest = tools.destinationSmartView(classified);
  assert.equal(dest.kind, "travel");
  assert.match(dest.title, /Miami/i);
  assert.equal(dest.floqrPublicData.smartBackgroundId, "bg-miami");
  assert.ok(dest.floqrPublicData.smartTags.includes("miami"));
  assert.equal(tools.catalogPlaceIdFromTokens(["miami"]), "miami");

  const reserv = require("./botdee-reservation-room");
  assert.equal(reserv.isReservationRoomUtterance(q), true);
  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", q);
  assert.equal(local.provider, "local-reservation-room");
  assert.ok(local.smartViews.some(row => row && row.kind === "botDeeReservationRoom"));
  assert.ok(!local.smartViews.some(row => row && (row.kind === "venue" || row.kind === "travel")));
  assert.ok(!local.smartViews.some(row => row && row.kind === "botDeeRoom"));
});

test("VIP reservations in Miami opens Room SMARTreservation without Place attach", () => {
  const reserv = require("./botdee-reservation-room");
  const vipMod = require("./headless-vip-core");
  const q = "VIP reservations in Miami";
  assert.equal(reserv.isReservationRoomUtterance(q), true);
  assert.equal(vipMod.isVipExecutePrompt(q), false);
  const classified = tools.classifyPlaceSearchIntent(q);
  assert.equal(classified.intent, "venue");
  assert.ok(classified.placeTokens.includes("miami"));
  assert.equal(tools.placeSearchAlongsideRoom(classified), true);
  const dest = tools.destinationSmartView(classified);
  assert.equal(dest.floqrPublicData.smartBackgroundId, "bg-miami");
  assert.ok(dest.floqrPublicData.smartTags.includes("miami"));

  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", q);
  assert.equal(local.provider, "local-reservation-room");
  assert.ok(local.smartViews.some(row => row && row.kind === "botDeeReservationRoom"));
  assert.ok(!local.smartViews.some(row => row && (row.kind === "venue" || row.kind === "travel")));
});

test("VIP follow-up keeps Miami Place SMARTview from earlier turns", () => {
  const history = [
    {role: "user", text: "VIP reservations in Miami"},
    {role: "model", text: "Which club?"},
    {role: "user", text: "at Aurelia"}
  ];
  const follow = tools.classifyPlaceSearchFromConversation("at Aurelia", history, {allowHistoryPlace: true});
  assert.equal(tools.placeSearchAlongsideRoom(follow), true);
  assert.ok(follow.placeTokens.includes("miami"));
  assert.match(tools.placeAttachQuery(follow, "at Aurelia"), /miami/i);

  const dateFollow = tools.classifyPlaceSearchFromConversation("2026-11-26", history.concat([
    {role: "model", text: "Pick a night"}
  ]), {allowHistoryPlace: true});
  assert.ok(dateFollow.placeTokens.includes("miami"));

  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", "at Aurelia", {history});
  assert.ok(local.smartViews.some(row => row && row.kind === "travel" && /miami/i.test(row.title || "")));

  const helpers = require("./bot-dee-functions").__botDeeHelpers;
  const vipOnly = {
    reply: "Tap a night.",
    smartViews: [{kind: "botDeeVip", venueName: "Aurelia"}]
  };
  const merged = helpers.mergePlaceSmartViews(vipOnly, {
    handled: true,
    smartViews: [tools.destinationSmartView(follow)],
    venueSearch: {intent: "venue", count: 1}
  });
  assert.equal(merged.smartViews[0].kind, "botDeeVip");
  assert.equal(merged.smartViews[1].kind, "travel");
  assert.equal(merged.smartViews[1].floqrPublicData.smartBackgroundId, "bg-miami");
  const again = helpers.mergePlaceSmartViews(merged, {
    handled: true,
    smartViews: [tools.destinationSmartView(follow)]
  });
  assert.equal(again.smartViews.filter(row => row.kind === "travel").length, 1);
});

test("Milan Fashion Week tags pick published bg-milan-fashion-week, not leftover night SVG", () => {
  const tags = ["milan", "fashion", "event", "runway", "fashion-week"];
  assert.equal(tools.catalogBackgroundIdForTags(tags), "bg-milan-fashion-week");
  const jpeg = "a".repeat(500001);
  assert.match(tools.publishedBackgroundDataUrl({
    approvalStatus: "published",
    contentType: "image/jpeg",
    imageBase64: jpeg
  }), /^data:image\/jpeg;base64,/);
  assert.equal(tools.publishedBackgroundDataUrl({
    approvalStatus: "published",
    contentType: "image/jpeg",
    imageBase64: jpeg.slice(0, 10)
  }).startsWith("data:image/jpeg"), true);

  const q = "Let's plan a trip to Milan";
  const classified = tools.classifyPlaceSearchIntent(q);
  assert.equal(classified.intent, "venue");
  assert.ok(classified.placeTokens.includes("milan"));
  const dest = tools.destinationSmartView(classified);
  assert.match(dest.title, /Milan/i);
  const reserveMilan = require("./botdee-session-intent").classifySessionWorkflow(
    "Let's talk about reservations for Milan"
  );
  const reserveTagged = tools.applyTaggedCatalogBackground({
    kind: "venue",
    title: "Milan",
    floqrPublicData: {
      smartBackgroundId: "bg-milan",
      smartTags: ["milan", "fashion", "destination:milan"]
    }
  }, reserveMilan);
  assert.equal(reserveTagged.floqrPublicData.smartBackgroundId, "bg-milan");

  const classifiedMilan = tools.classifyPlaceSearchIntent("reservations in Milan");
  const bareDest = tools.destinationSmartView(classifiedMilan);
  assert.equal(bareDest.floqrPublicData.smartBackgroundId, "bg-milan-fashion-week");
  const withWorkflow = tools.destinationSmartView(classifiedMilan, reserveMilan);
  assert.equal(withWorkflow.floqrPublicData.smartBackgroundId, "bg-milan");
  const repaired = tools.applyTaggedCatalogBackground({
    kind: "venue",
    title: "Milan",
    floqrPublicData: {
      smartBackgroundId: bareDest.floqrPublicData.smartBackgroundId,
      smartBackgroundUrl: "data:image/jpeg;base64,AAAA",
      smartTags: bareDest.floqrPublicData.smartTags
    }
  }, reserveMilan);
  assert.equal(repaired.floqrPublicData.smartBackgroundId, "bg-milan");
  assert.equal(repaired.floqrPublicData.smartBackgroundUrl, undefined);
  const parisReserve = require("./botdee-session-intent").classifySessionWorkflow(
    "talk about reservations in Paris"
  );
  const parisCard = tools.applyTaggedCatalogBackground({
    kind: "venue",
    floqrPublicData: {
      smartBackgroundId: "bg-paris-fashion-week",
      smartBackgroundUrl: "data:image/jpeg;base64,BBBB",
      smartTags: ["paris", "fashion"]
    }
  }, parisReserve);
  assert.equal(parisCard.floqrPublicData.smartBackgroundId, "bg-paris");
  assert.equal(parisCard.floqrPublicData.smartBackgroundUrl, undefined);

  const mergedParisMilan = {
    intents: ["reserve"],
    places: ["milan", "paris"],
    topics: [],
    backgroundHint: ""
  };
  const miamiCard = tools.applyTaggedCatalogBackground({
    kind: "venue",
    title: "Miami Beach",
    floqrPublicData: {
      smartBackgroundId: "bg-miami",
      smartTags: ["miami", "miami beach"]
    }
  }, mergedParisMilan);
  assert.equal(miamiCard.floqrPublicData.smartBackgroundId, "bg-miami");

  const milanCityCard = tools.applyTaggedCatalogBackground({
    kind: "venue",
    title: "Milan",
    floqrPublicData: {
      smartBackgroundId: "bg-milan",
      smartTags: ["milan", "fashion", "destination:milan"]
    }
  }, mergedParisMilan);
  assert.equal(milanCityCard.floqrPublicData.smartBackgroundId, "bg-milan");

  const overlayPick = tools.bestPublishedOverlayFromDocs([
    {id: "bg-milan-fashion-week", data: {tags: ["milan", "fashion", "fashion-week"], imageBase64: "f".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}},
    {id: "bg-milan", data: {tags: ["milan", "destination:milan"], imageBase64: "m".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}}
  ], ["milan", "fashion", "destination:milan"], reserveMilan, "bg-milan");
  assert.equal(overlayPick.id, "bg-milan");
  assert.notEqual(overlayPick.id, "bg-milan-fashion-week");

  const intentCore = require("./botdee-session-intent");
  const miamiWorkflow = {
    intents: ["reserve"],
    places: ["milan", "miami"],
    topics: [],
    backgroundHint: ""
  };
  const miamiStamped = intentCore.stampPlacePayload({
    kind: "venue",
    title: "Miami Beach",
    floqrPublicData: {
      smartBackgroundId: "bg-miami",
      smartTags: ["miami", "beach", "destination:miami"]
    }
  }, miamiWorkflow);
  const miamiOverlay = tools.bestPublishedOverlayFromDocs([
    {id: "bg-milan", data: {tags: ["milan", "destination:milan"], imageBase64: "m".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}},
    {id: "bg-miami", data: {tags: ["miami", "beach", "destination:miami"], imageBase64: "i".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}}
  ], miamiStamped.floqrPublicData.smartTags, miamiWorkflow, "bg-miami");
  assert.equal(miamiOverlay.id, "bg-miami");
  assert.equal(tools.cardReserveCityPlaceId(miamiStamped.floqrPublicData.smartTags, "bg-miami"), "miami");
  assert.equal(tools.cardReserveCityPlaceId(["miami", "beach", "milan"], "bg-miami"), "miami");
  const miamiBareTagsOverlay = tools.bestPublishedOverlayFromDocs([
    {id: "bg-milan", data: {tags: ["milan", "destination:milan"], imageBase64: "m".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}},
    {id: "bg-miami", data: {tags: ["miami", "beach", "destination:miami"], imageBase64: "i".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}}
  ], ["miami", "beach", "milan"], miamiWorkflow, "bg-miami");
  assert.equal(miamiBareTagsOverlay.id, "bg-miami");

  assert.equal(
    tools.cardReserveCityPlaceId(["vip", "nightlife", "destination:milan", "milan"], "bg-vip-nightlife"),
    "milan"
  );
  assert.equal(tools.cityPlaceIdFromBackgroundId("bg-vip-nightlife"), "");
  assert.equal(tools.catalogBackgroundIdForPlaceId("bali"), "bg-bali");
  const baliReserve = {intents: ["reserve"], places: ["bali"], topics: [], backgroundHint: ""};
  const baliOverlay = tools.bestPublishedOverlayFromDocs([
    {id: "bg-bali", data: {tags: ["bali", "travel", "destination:bali"], imageBase64: "b".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}}
  ], ["bali", "destination:bali"], baliReserve, "bg-bali");
  assert.equal(baliOverlay.id, "bg-bali");

  const workflow = require("./botdee-session-intent").classifySessionWorkflow("I like fashion week in Milan");
  const fashion = tools.applyTaggedCatalogBackground({
    kind: "venue",
    title: "milan Fashion Week",
    floqrPublicData: {
      smartBackgroundId: "bg-bali",
      smartTags: tags
    }
  }, workflow);
  assert.equal(fashion.floqrPublicData.smartBackgroundId, "bg-milan-fashion-week");
  const stamped = tools.destinationSmartView(classified, workflow);
  assert.equal(stamped.floqrPublicData.smartBackgroundId, "bg-milan-fashion-week");
  assert.equal(stamped.floqrPublicData.smartStencilId, "st-people");
  assert.ok(stamped.floqrPublicData.smartTags.includes("fashion-week"));
  assert.ok(stamped.floqrPublicData.smartTags.includes("milan"));

  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", q);
  assert.ok(!Array.isArray(local.smartViews) || !local.smartViews.some(row => row && row.kind === "botDeeVip"));
  const attach = fs.readFileSync(path.join(__dirname, "bot-dee-tools.js"), "utf8");
  assert.match(attach, /stampPublishedPlaceViews/);
  assert.match(attach, /catalogBackgroundIdForTags/);
  assert.match(attach, /PUBLISHED_DATA_URL_MAX = 900000/);
  const session = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(session, /stampPublishedPlaceViews/);
  assert.doesNotMatch(session, /venueAttached\.smartViews = venueAttached\.smartViews\.map\(view => intentCore\.stampPlacePayload/);
});

test("Let's plan for Bali is a Bali Place SMARTview, not leftover Miami", () => {
  const q = "Let's plan for Bali";
  const classified = tools.classifyPlaceSearchIntent(q);
  assert.equal(classified.intent, "venue");
  assert.ok(classified.placeTokens.includes("bali"));
  assert.ok(!classified.placeTokens.includes("miami"));
  assert.equal(tools.placeSearchAlongsideRoom(classified), true);
  assert.equal(tools.catalogPlaceIdFromTokens(classified.placeTokens), "bali");

  const dest = tools.destinationSmartView(classified);
  assert.match(dest.title, /Bali/i);
  assert.equal(dest.floqrPublicData.smartBackgroundId, "bg-bali");
  assert.ok(dest.floqrPublicData.smartTags.includes("bali"));
  assert.ok(!dest.floqrPublicData.smartTags.includes("miami"));

  const leftoverMiami = tools.applyPlaceVisualOverride(dest, {
    backgroundId: "bg-miami",
    stencilId: "st-beach",
    tags: ["miami", "beach", "city"],
    generic: true
  });
  assert.equal(leftoverMiami.floqrPublicData.smartBackgroundId, "bg-bali");
  assert.ok(leftoverMiami.floqrPublicData.smartTags.includes("bali"));
  assert.ok(!leftoverMiami.floqrPublicData.smartTags.includes("miami"));

  const history = [
    {role: "user", text: "Miami"},
    {role: "model", text: "FLOQR doesn't list that kind of spot there yet."}
  ];
  const follow = tools.classifyPlaceSearchFromConversation(q, history);
  assert.ok(follow.placeTokens.includes("bali"));
  assert.ok(!follow.placeTokens.includes("miami"));
  assert.match(tools.placeAttachQuery(follow, q), /bali/i);

  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", q, {history});
  assert.ok(local.smartViews.some(row => row && row.kind === "travel" && /bali/i.test(row.title || "")));
  assert.ok(!local.smartViews.some(row => row && row.kind === "travel" && /miami/i.test(row.title || "")));
  assert.ok(local.smartViews.some(row => row && row.floqrPublicData?.smartBackgroundId === "bg-bali"));
});

test("Hey is not a venue search even after Miami in history", () => {
  assert.equal(tools.skipPlaceSearchPrompt("Hey"), true);
  assert.equal(tools.skipPlaceSearchPrompt("hey!"), true);
  assert.equal(tools.classifyPlaceSearchIntent("Hey").intent, "none");
  const history = [
    {role: "user", text: "Miami"},
    {role: "model", text: "FLOQR doesn't list that kind of spot there yet."},
    {role: "user", text: "Let's talk Miami"}
  ];
  const hey = tools.classifyPlaceSearchFromConversation("Hey", history);
  assert.equal(hey.intent, "none");
  assert.deepEqual(hey.placeTokens, []);
  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", "Hey", {history});
  assert.equal(local.provider, "local-chitchat");
  assert.ok(!Array.isArray(local.smartViews) || !local.smartViews.length);
  const session = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(session, /skipPlaceSearchPrompt\(userPrompt\)/);
  assert.match(session, /!skipPlaceSearch && !shoutExecute/);
});

test("Miami and let's talk Miami attach Place SMARTview", () => {
  for (const q of ["Miami", "Let's talk Miami", "lets talk Miami"]) {
    const classified = tools.classifyPlaceSearchIntent(q);
    assert.equal(classified.intent, "venue", q);
    assert.ok(classified.placeTokens.includes("miami"), q);
    assert.ok(!classified.leftoverTokens.includes("talk"), q);
    assert.ok(!classified.leftoverTokens.includes("lets"), q);
    assert.equal(tools.placeSearchAlongsideRoom(classified), true, q);
    const dest = tools.destinationSmartView(classified);
    assert.match(dest.title, /Miami/i);
    assert.equal(dest.floqrPublicData.smartBackgroundId, "bg-miami");
    assert.equal(dest.kind, "travel");
    assert.doesNotMatch(String(dest.summary || ""), /Place SMARTview for/i);
    const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", q);
    assert.ok(local.smartViews.some(row => row && row.kind === "travel" && /miami/i.test(row.title || "")), q);
    assert.ok(local.smartViews.some(row => row && row.floqrPublicData?.smartBackgroundId === "bg-miami"), q);
  }
  const attach = fs.readFileSync(path.join(__dirname, "bot-dee-tools.js"), "utf8");
  assert.match(attach, /if \(placeSearchAlongsideRoom\(classified\)\) \{[\s\S]*destinationSmartView/);
  assert.match(attach, /const destCity = titleCasePlace/);
  assert.match(attach, /Place SMARTview\.\$\{cityOnly \? "" : " Say clubs or a venue name for onboarded FLOQR listings\."\}/);
});

test("Gemini dining path is kind=club and does not pitch products", () => {
  const instruction = bot.systemInstruction("patron");
  assert.match(instruction, /kind=club/);
  assert.match(instruction, /onboarded FLOQR venues only/);
  assert.match(instruction, /Never look up patrons for food or restaurant queries/);
  const decl = bot.toolDeclarations().find(tool => tool.name === "lookupPublicProfiles");
  assert.match(String(decl.description), /kind=club/);
  const session = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(session, /attachVenueSearch/);
  assert.match(session, /venueAttached && venueAttached\.handled/);
  assert.match(session, /peopleAttached = await peopleCards\.attachPeopleSearch/);
});
