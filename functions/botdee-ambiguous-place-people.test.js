"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const tools = require("./bot-dee-tools");
const cards = require("./botdee-smartcard-core");

function mockCompactPeople(name, uid) {
  return {
    title: name,
    kind: "patron",
    floqrPublicData: {
      peopleV2: {
        subjectUid: uid,
        displayName: name,
        presentation: "peopleSmartCard",
        photo: {url: "https://example.com/photo.jpg", kind: "image"},
        summary: {text: "Public bio", excerpt: "Public bio", clampLines: 4}
      }
    }
  };
}

const placeMini = {
  kind: "botDeePlaceMini",
  title: "Paris",
  miniLine: "Paris",
  heroUrl: "",
  placeView: {kind: "travel", title: "Paris"}
};

test("ambiguous attach: zero people → city-or-person key and place mini only", () => {
  const out = tools.buildAmbiguousPlaceAttachResult({
    destCity: "Paris",
    placeMini,
    peopleMinis: [],
    classified: {intent: "venue"}
  });
  assert.equal(out.replyKey, "botdee.place.ambiguousCityOrPerson");
  assert.equal(out.smartViews.length, 1);
  assert.equal(out.smartViews[0].kind, "botDeePlaceMini");
  assert.equal(out.venueSearch.peopleCount, 0);
  assert.match(out.reply, /city or a person/i);
});

test("ambiguous attach: two people → with-people key, people minis before place", () => {
  const p1 = tools.peopleMiniSmartView(mockCompactPeople("Paris L.", "uid-paris-1"));
  const p2 = tools.peopleMiniSmartView(mockCompactPeople("Paris R.", "uid-paris-2"));
  assert.equal(p1.kind, "botDeePeopleMini");
  const out = tools.buildAmbiguousPlaceAttachResult({
    destCity: "Paris",
    placeMini,
    peopleMinis: [p1, p2],
    classified: {intent: "venue"}
  });
  assert.equal(out.replyKey, "botdee.place.ambiguousCityOrPersonWithPeople");
  assert.equal(out.smartViews.length, 3);
  assert.equal(out.smartViews[0].kind, "botDeePeopleMini");
  assert.equal(out.smartViews[1].kind, "botDeePeopleMini");
  assert.equal(out.smartViews[2].kind, "botDeePlaceMini");
  assert.equal(out.venueSearch.peopleCount, 2);
  assert.match(out.reply, /these people below/i);
});

test("tell me about paris stays clear city path, not ambiguous people attach", () => {
  assert.equal(cards.classifyPeopleSearchIntent("Tell me about paris").intent, "none");
  const pl = tools.classifyPlaceSearchIntent("Tell me about paris");
  assert.equal(pl.intent, "venue");
  const ambiguous = cards.classifyPeopleSearchIntent("Who is Paris");
  assert.equal(ambiguous.intent, "place_ambiguous");
});