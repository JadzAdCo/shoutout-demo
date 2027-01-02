"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const card = require("./botdee-clubs-events-card");
const parser = require("./botdee-intent-parser");
const catalog = require("./botdee-city-catalog");

const venues = [
  {id: "rex", name: "Rex Club", city: "Paris", country: "France", genres: ["Techno"], opensAt: "23:30", closesAt: "06:00", djTonight: "Guest DJ"},
  {id: "con", name: "Concrete", city: "Paris", country: "France", genres: ["Techno"], opensAt: "23:59", closesAt: "06:00", specialEvent: "Afterhours"},
  {id: "bad", name: "Badaboum", city: "Paris", country: "France", genres: ["Electro"], closedReason: "private_event"},
  {id: "mou", name: "Moulin Rouge", city: "Paris", country: "France", genres: ["Cabaret"], opensAt: "21:00", closesAt: "23:00"},
  {id: "sil", name: "Silencio", city: "Paris", country: "France", genres: ["House"], closedToday: true},
  {id: "unk", name: "Faust", city: "Paris", country: "France", genres: []}
];

test("Clubs card: EDM covers its sub-genres and leaves out cabaret", () => {
  const c = card.buildClubsCard({city: "Paris", genre: "EDM", venues});
  assert.equal(c.type, "clubs");
  assert.equal(c.count, 4);
  assert.deepEqual(c.cards.map(x => x.name), ["Rex Club", "Concrete", "Badaboum", "Silencio"]);
  assert.equal(c.more, null);
});

test("Clubs card: status line shows hours, private event, closed and unknown", () => {
  const c = card.buildClubsCard({city: "Paris", venues, limit: 10});
  const by = Object.fromEntries(c.cards.map(x => [x.id, x]));
  assert.equal(by.rex.line1, "Open 23:30 to 06:00");
  assert.equal(by.rex.line2, "DJ Guest DJ");
  assert.equal(by.con.line2, "Afterhours");
  assert.equal(by.bad.line1, "Closed: private event");
  assert.equal(by.bad.statusDot, "amber");
  assert.equal(by.sil.line1, "Closed today");
  assert.equal(by.unk.line1, "Hours not confirmed");
  assert.equal(by.unk.chip, "No genre");
  assert.equal(by.unk.line2, "No DJ listed");
});

test("Clubs card: shows four, offers the pop-out for the rest, every card has the six actions", () => {
  const c = card.buildClubsCard({city: "Paris", venues});
  assert.equal(c.cards.length, 4);
  assert.equal(c.more.label, "See all 6 clubs in Paris");
  assert.ok(c.cards.every(x => x.actions.length === 6 && x.picture.shape === "circle"));
});

test("Clubs card: no match gives an empty result, never an empty card", () => {
  const c = card.buildClubsCard({city: "Paris", genre: "Reggae", venues});
  assert.deepEqual(c, {empty: true, city: "Paris", genre: "Reggae"});
});

const now = new Date(2026, 11, 31, 20, 0, 0);
const at = (h, m = 0, dayOffset = 0) => new Date(2026, 11, 31 + dayOffset, h, m);
const events = [
  {id: "e1", name: "Stand-up Night", venueName: "Le Point Virgule", city: "Paris", category: "Comedy", start: at(21), end: at(22, 30), ticketStatus: "tickets"},
  {id: "e2", name: "Guest DJ NYE", venueName: "Rex Club", city: "Paris", category: "Club night", genre: "Techno", start: at(23, 30), end: at(30 - 24, 0, 1), ticketStatus: "tickets"},
  {id: "e3", name: "Live Concert", venueName: "Olympia", city: "Paris", category: "Concert", genre: "Rock", start: at(20), end: at(23), ticketStatus: "few_left"},
  {id: "e4", name: "Tomorrow Show", venueName: "Olympia", city: "Paris", category: "Concert", start: at(20, 0, 1)},
  {id: "e5", name: "No venue event", city: "Paris", category: "Comedy", start: at(21)}
];

test("Events card: tonight keeps tonight's events at any venue, sorted by start, drops events without a venue", () => {
  const c = card.buildEventsCard({city: "Paris", dateKind: "tonight", events, now});
  assert.equal(c.type, "events");
  assert.deepEqual(c.cards.map(x => x.id), ["e3", "e1", "e2"]);
  assert.equal(c.cards[1].subtitle, "Le Point Virgule, Paris");
  assert.equal(c.cards[1].picture.icon, "mic");
  assert.equal(c.cards[1].picture.shape, "square");
  assert.equal(c.cards[0].statusDot, "amber");
  assert.equal(c.cards[0].line2, "Few left");
  assert.equal(c.cards[1].line1, "21:00 to 22:30");
});

test("Events card: category filter keeps comedy only", () => {
  const c = card.buildEventsCard({city: "Paris", category: "comedy", dateKind: "tonight", events, now});
  assert.deepEqual(c.cards.map(x => x.id), ["e1"]);
});

test("Events card: an event after midnight still counts as tonight until 06:00", () => {
  const late = new Date(2027, 0, 1, 2, 0);
  const c = card.buildEventsCard({city: "Paris", dateKind: "tonight", events, now: late});
  assert.ok(c.cards.some(x => x.id === "e2"));
});

test("Events card: a date it cannot resolve asks instead of guessing", () => {
  assert.deepEqual(card.buildEventsCard({city: "Paris", dateKind: "weekend", events, now}), {needsDate: true, city: "Paris", dateKind: "weekend"});
  assert.equal(card.buildEventsCard({city: "Paris", dateKind: "none", events, now}).needsDate, true);
});

test("Events card: nothing on gives an empty result", () => {
  const c = card.buildEventsCard({city: "Paris", category: "theatre", dateKind: "tonight", events, now});
  assert.equal(c.empty, true);
});

test("parser: club_search and event_search resolve to the venue workflow plus a card kind and filters", () => {
  catalog.invalidate();
  const club = parser.resolveParsedIntent(parser.validateParsed({intent: "club_search", placeMention: "Paris", placeCanonicalEnglish: "Paris", genre: "EDM", language: "en", confidence: 0.9}));
  assert.equal(club.dispatch, "venue_search");
  assert.equal(club.cardKind, "clubs");
  assert.equal(club.filters.genre, "EDM");
  assert.match(club.placeQuery, /EDM clubs in /i);
  const ev = parser.resolveParsedIntent(parser.validateParsed({intent: "event_search", placeMention: "Paris", placeCanonicalEnglish: "Paris", eventCategory: "comedy", dateMention: "tonight", dateKind: "tonight", language: "en", confidence: 0.9}));
  assert.equal(ev.cardKind, "events");
  assert.deepEqual(ev.filters, {category: "comedy", dateText: "tonight", dateKind: "tonight"});
});

test("parser: no city means no card, low confidence means fall back, invented date kind becomes none", () => {
  assert.equal(parser.resolveParsedIntent(parser.validateParsed({intent: "club_search", language: "en", confidence: 0.9})), null);
  assert.equal(parser.resolveParsedIntent(parser.validateParsed({intent: "event_search", placeMention: "Paris", placeCanonicalEnglish: "Paris", language: "en", confidence: 0.4})), null);
  assert.equal(parser.validateParsed({intent: "event_search", dateKind: "next century", language: "en", confidence: 0.9}).dateKind, "none");
});

test("words in the 11 supported languages map to the English genre and category", () => {
  const cases = [
    ["elektronische Musik", "edm"], ["musique électronique", "edm"], ["música electrónica", "edm"], ["музыка", "music"],
    ["техно", "techno"], ["τεχνο", "techno"], ["تكنو", "techno"], ["хип-хоп", "hip hop"]
  ];
  for (const [w, k] of [cases[0], cases[1], cases[2]]) assert.equal(card.canon(card.GENRE_ALIASES, w), k, w);
  for (const [w, k] of cases.slice(4)) assert.equal(card.canon(card.GENRE_ALIASES, w), k, w);
  const cat = [["comédie", "comedy"], ["comedia", "comedy"], ["commedia", "comedy"], ["komedia", "comedy"], ["komedie", "comedy"], ["комедия", "comedy"], ["κωμωδία", "comedy"], ["كوميديا", "comedy"],
    ["Konzert", "music"], ["concierto", "music"], ["concerto", "music"], ["koncert", "music"], ["концерт", "music"], ["συναυλία", "music"], ["موسيقى", "music"]];
  for (const [w, k] of cat) {
    const got = card.canon(card.CATEGORY_ALIASES, w);
    assert.equal(got, k, w);
  }
});

test("Clubs card: a Russian, Greek or Arabic genre word finds the English-tagged club", () => {
  const venues = [{id: "v1", name: "Rex Club", city: "Paris", genres: ["Techno"]}, {id: "v2", name: "Jazz Hall", city: "Paris", genres: ["Jazz"]}];
  for (const g of ["техно", "τεχνο", "تكنو", "Techno"]) {
    const c = card.buildClubsCard({city: "Paris", genre: g, venues});
    assert.deepEqual(c.cards.map(x => x.id), ["v1"], g);
  }
  assert.deepEqual(card.buildClubsCard({city: "Paris", genre: "джаз", venues}).cards.map(x => x.id), ["v2"]);
});

test("Events card: category words from other languages filter like the English ones", () => {
  const evs = [
    {id: "a", name: "Stand-up night", venueName: "Le Point Virgule", city: "Paris", category: "Comedy", start: new Date(2027, 0, 1, 21, 0).toISOString(), end: new Date(2027, 0, 1, 22, 30).toISOString()},
    {id: "b", name: "Live set", venueName: "Rex Club", city: "Paris", category: "Concert", genre: "Techno", start: new Date(2027, 0, 1, 23, 0).toISOString(), end: new Date(2027, 0, 2, 5, 0).toISOString()}
  ];
  const at = new Date(2027, 0, 1, 18, 0);
  for (const w of ["comédie", "comedia", "комедия", "كوميديا", "κωμωδία"]) {
    assert.deepEqual(card.buildEventsCard({city: "Paris", category: w, dateKind: "tonight", events: evs, now: at}).cards.map(x => x.id), ["a"], w);
  }
  for (const w of ["Konzert", "concierto", "концерт", "συναυλία", "موسيقى"]) {
    assert.deepEqual(card.buildEventsCard({city: "Paris", category: w, dateKind: "tonight", events: evs, now: at}).cards.map(x => x.id), ["b"], w);
  }
});
