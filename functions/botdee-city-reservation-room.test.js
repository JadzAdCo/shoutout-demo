"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const room = require("./botdee-room-smartview");
const vip = require("./headless-vip-core");
const intent = require("./botdee-session-intent");
const city = require("./botdee-city-tokens");

const MILAN_TALK = "Let's talk about reservations for Milan";
const MILAN_TALK_LOWER = "Let's talk about reservations in milan";
const AURELIA_HOLD = "hold a table at Aurelia Friday V1";

test("city reservation talk opens Room SMARTview, not headless VIP", () => {
  assert.equal(room.isCityReservationRoomAsk(MILAN_TALK), true);
  assert.equal(room.isCityReservationRoomAsk(MILAN_TALK_LOWER), true);
  assert.equal(vip.isVipExecutePrompt(MILAN_TALK), false);
  assert.equal(vip.isVipExecutePrompt(MILAN_TALK_LOWER), false);

  const classified = room.classifyRoomIntent(MILAN_TALK);
  assert.equal(classified.handled, true);
  assert.equal(classified.route, "setup");
  assert.equal(classified.cityReservation, true);

  const session = room.buildRoomSession(MILAN_TALK);
  assert.equal(session.handled, true);
  assert.equal(session.provider, "local-room-smartview");
  assert.ok(session.smartViews.some(row => row && row.kind === "botDeeRoom"));
  assert.equal(session.smartViews[0].authorizedTitle, "Milan");
  assert.match(session.smartViews[0].authorizedDescription, /reservations in Milan/i);

  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", MILAN_TALK);
  assert.equal(local.provider, "local-room-smartview");
  assert.ok(!local.smartViews.some(row => row && row.kind === "botDeeVip"));
  assert.ok(local.smartViews.some(row => row && row.kind === "botDeeRoom"));
  assert.ok(local.smartViews.some(row => row && row.kind === "venue" && /milan/i.test(row.title || "")));
});

test("named club reservation still reaches headless VIP", () => {
  assert.equal(room.isCityReservationRoomAsk(AURELIA_HOLD), false);
  assert.equal(vip.isVipExecutePrompt(AURELIA_HOLD), true);
  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", AURELIA_HOLD);
  assert.notEqual(local.provider, "local-room-smartview");
});

test("native-script Milan matches city catalog alongside reservation talk", () => {
  const arPlace = "ميلانو";
  const row = intent.classifySessionWorkflow(arPlace);
  assert.ok(row.places.includes("milan"));
  const hay = city.normalizePlaceNeedle(arPlace);
  assert.ok(hay && hay.includes("ميلانو"));
  const mixed = `${arPlace} reservations`;
  assert.equal(room.isCityReservationRoomAsk(mixed), true);
});

test("stampPublishedPlaceViews restores city background on reservation cards", async () => {
  const tools = require("./bot-dee-tools");
  const workflow = intent.classifySessionWorkflow(MILAN_TALK);
  const classified = tools.classifyPlaceSearchIntent("reservations in Milan");
  const before = tools.destinationSmartView(classified);
  assert.equal(before.floqrPublicData.smartBackgroundId, "bg-milan-fashion-week");
  const damaged = {
    kind: "venue",
    title: "Milan",
    floqrPublicData: Object.assign({}, before.floqrPublicData, {
      smartBackgroundUrl: "data:image/jpeg;base64,CCCC"
    })
  };
  const after = await tools.stampPublishedPlaceViews([damaged], workflow);
  assert.equal(after[0].floqrPublicData.smartBackgroundId, "bg-milan");
  assert.notEqual(after[0].floqrPublicData.smartBackgroundId, "bg-milan-fashion-week");
  if (after[0].floqrPublicData.smartBackgroundUrl) {
    assert.match(String(after[0].floqrPublicData.smartBackgroundId || ""), /^bg-milan$/);
  }
});

test("reserve-city overlay scoring ignores fashion-week published ids", () => {
  const tools = require("./bot-dee-tools");
  const workflow = intent.classifySessionWorkflow(MILAN_TALK);
  const pick = tools.bestPublishedOverlayFromDocs([
    {id: "bg-milan-fashion-week", data: {tags: ["milan", "fashion", "fashion-week"], imageBase64: "x".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}},
    {id: "bg-paris-fashion-week", data: {tags: ["paris", "fashion"], imageBase64: "y".repeat(500001), contentType: "image/jpeg", approvalStatus: "published"}}
  ], ["milan", "fashion", "runway"], workflow, "bg-milan");
  assert.equal(pick, null);
});

test("reservation Milan workflow stamps city without fashion-week topic", () => {
  const workflow = intent.classifySessionWorkflow(MILAN_TALK);
  assert.ok(workflow.intents.includes("reserve"));
  assert.ok(workflow.places.includes("milan"));
  assert.equal(workflow.topics.includes("fashion-week"), false);
  assert.equal(workflow.backgroundHint, "");

  const card = intent.stampPlacePayload({
    kind: "venue",
    title: "Milan",
    floqrPublicData: {smartBackgroundId: "bg-milan", smartTags: ["milan", "fashion"]}
  }, workflow);
  assert.equal(card.floqrPublicData.smartBackgroundId, "bg-milan");

  const toolsSrc = fs.readFileSync(path.join(__dirname, "bot-dee-tools.js"), "utf8");
  const sessionSrc = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(toolsSrc, /reserveCityOnly/);
  assert.match(sessionSrc, /isCityReservationRoomAsk/);
});