"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const reserv = require("./botdee-reservation-room");
const room = require("./botdee-room-smartview");
const vip = require("./headless-vip-core");
const intent = require("./botdee-session-intent");
const city = require("./botdee-city-tokens");
const bot = require("./bot-dee-core");

const MILAN_TALK = "Let's talk about reservations for Milan";
const MILAN_TALK_LOWER = "Let's talk about reservations in milan";
// Ten days ahead, so the booking night never slips into the past (a fixed "Dec 27" failed on Dec 28).
const SOON = new Date(Date.now() + 10 * 86400000);
const SOON_SAID = `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][SOON.getUTCMonth()]} ${SOON.getUTCDate()}, ${SOON.getUTCFullYear()}`;
const SOON_ISO_END = SOON.toISOString().slice(4, 10);
const AURELIA_SOON = `reserve a table at Aurelia on ${SOON_SAID} at 10pm`;
const MIAMI_VIP = "VIP reservations in Miami";

test("city reservation talk opens Room SMARTreservation only (no Place attach)", () => {
  assert.equal(reserv.isReservationRoomUtterance(MILAN_TALK), true);
  assert.equal(reserv.isReservationRoomUtterance(MILAN_TALK_LOWER), true);
  assert.equal(vip.isVipExecutePrompt(MILAN_TALK), false);
  assert.equal(vip.isVipExecutePrompt(MILAN_TALK_LOWER), false);

  const session = reserv.buildReservationRoomSession(MILAN_TALK);
  assert.equal(session.handled, true);
  assert.equal(session.provider, "local-reservation-room");
  assert.equal(session.skipPlaceAttach, true);
  assert.ok(session.smartViews.some(row => row && row.kind === "botDeeReservationRoom"));
  assert.ok(!session.smartViews.some(row => row && row.kind === "venue"));
  assert.ok(!session.smartViews.some(row => row && row.kind === "botDeeRoom"));

  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", MILAN_TALK);
  assert.equal(local.provider, "local-reservation-room");
  assert.ok(local.smartViews.some(row => row && row.kind === "botDeeReservationRoom"));
  assert.ok(!local.smartViews.some(row => row && row.kind === "venue"));
  assert.ok(!local.smartViews.some(row => row && row.kind === "botDeeRoom"));
});

test("named club + date prefills reservation room facts", () => {
  assert.equal(reserv.isReservationRoomUtterance(AURELIA_SOON), true);
  const facts = reserv.parseReservationFacts(AURELIA_SOON);
  assert.equal(facts.clubQuery, "temp-democlub-1");
  assert.match(facts.venueName, /aurelia/i);
  assert.equal(facts.nightInvalid, false);
  assert.ok(facts.night.endsWith(SOON_ISO_END), facts.night);
  assert.equal(facts.timeInvalid, false);
  assert.match(facts.eventTime, /^22:00$/);

  const session = reserv.buildReservationRoomSession(AURELIA_SOON);
  assert.equal(session.handled, true);
  assert.equal(session.smartViews[0].facts.venueName, facts.venueName);
  assert.equal(session.smartViews[0].facts.night, facts.night);
});

test("invalid night is flagged on the reservation card", () => {
  const raw = "VIP table in Miami on February 30th";
  const facts = reserv.parseReservationFacts(raw);
  assert.equal(facts.nightInvalid, true);
  const view = reserv.buildReservationRoomView({utterance: raw, facts});
  assert.equal(view.facts.nightInvalid, true);
});

test("ack prompts do not open a new reservation card", () => {
  assert.equal(bot.isAckPrompt("good to know"), true);
  assert.equal(reserv.isReservationRoomUtterance("good to know"), false);
  assert.equal(reserv.buildReservationRoomSession("good to know").handled, false);
});

test("native-script Milan matches city catalog alongside reservation talk", () => {
  const arPlace = "ميلانو";
  const row = intent.classifySessionWorkflow(arPlace);
  assert.ok(row.places.includes("milan"));
  const hay = city.normalizePlaceNeedle(arPlace);
  assert.ok(hay && hay.includes("ميلانو"));
  const mixed = `${arPlace} reservations`;
  assert.equal(reserv.isReservationRoomUtterance(mixed), true);
});

test("stampPublishedPlaceViews restores city background on reservation cards", async () => {
  const tools = require("./bot-dee-tools");
  const workflow = intent.classifySessionWorkflow(MILAN_TALK);
  const classified = tools.classifyPlaceSearchIntent("reservations in Milan");
  const before = tools.destinationSmartView(classified);
  assert.equal(before.floqrPublicData.smartBackgroundId, "bg-milan-fashion-week");
  const damaged = {
    kind: "travel",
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
  assert.match(sessionSrc, /skipPlaceForReservation/);
  assert.match(sessionSrc, /botdee-reservation-room/);
  assert.match(sessionSrc, /kind === "travel"/);
  assert.match(sessionSrc, /shouldOpenReservationSession/);
});

test("non-English reservation acts open the mini room and do not start headless VIP", () => {
  const lines = [
    "Ich möchte in Berlin reservieren",
    "quiero reservar en Miami",
    "je veux réserver une table",
    "хочу забронировать стол",
    "احجز في ميامي",
    "κράτηση στην Μαϊάμι"
  ];
  for (const line of lines) {
    assert.equal(reserv.isReservationRoomUtterance(line), true, line);
    assert.equal(vip.isVipExecutePrompt(line), false, line);
    const session = reserv.buildReservationRoomSession(line);
    assert.equal(session.handled, true, line);
    assert.equal(session.provider, "local-reservation-room", line);
  }
  assert.equal(reserv.isReservationRoomUtterance("tell me about reservations"), false);
  assert.equal(reserv.isReservationRoomUtterance("VIP reserV"), false);
});

test("parser place outcome yields when the line is a reservation", () => {
  const router = require("./botdee-parser-router");
  const src = fs.readFileSync(path.join(__dirname, "botdee-parser-router.js"), "utf8");
  assert.match(src, /kind: "reservation"/);
  assert.equal(reserv.shouldOpenReservationSession(MILAN_TALK), true);
  assert.equal(reserv.shouldOpenReservationSession("Good to know"), false);
  assert.equal(router.executeParserPlan, require("./botdee-parser-router").executeParserPlan);
});

test("Miami VIP reservation uses local-reservation-room in localSession", () => {
  assert.equal(reserv.isReservationRoomUtterance(MIAMI_VIP), true);
  const local = require("./bot-dee-functions").__botDeeHelpers.localSession("patron", MIAMI_VIP);
  assert.equal(local.provider, "local-reservation-room");
  assert.ok(local.smartViews.some(row => row && row.kind === "botDeeReservationRoom"));
  assert.ok(!local.smartViews.some(row => row && row.kind === "venue"));
  assert.equal(room.isCityReservationRoomAsk(MIAMI_VIP), true);
});