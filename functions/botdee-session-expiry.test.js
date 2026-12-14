"use strict";

/* s3.4.016 — owner, Dec 10: expire and remove stale reservation sessions; the chat and the card read
   the party size (and night, venue) from the same place. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const room = require("./botdee-reservation-room");

const NOW = Date.UTC(2026, 11, 12, 23);
const MIN = 60 * 1000;

test("a live hold keeps the whole reservation session", () => {
  const out = room.staleReservationDrafts({
    headlessVipDraft: {holdId: "h1", holdExpiresAtMs: NOW + 5 * MIN, draftUpdatedAtMs: NOW - 40 * MIN},
    reservationRoomDraft: {draftUpdatedAtMs: NOW - 40 * MIN}
  }, NOW);
  assert.deepEqual(out, {vip: false, room: false, holdLive: true});
});

test("an expired hold is removed right away; the room expires 30 minutes after its last change", () => {
  const out = room.staleReservationDrafts({
    headlessVipDraft: {holdId: "h1", holdExpiresAtMs: NOW - 1, draftUpdatedAtMs: NOW - MIN},
    reservationRoomDraft: {draftUpdatedAtMs: NOW - MIN}
  }, NOW);
  assert.equal(out.vip, true);
  assert.equal(out.room, false);
  const later = room.staleReservationDrafts({reservationRoomDraft: {draftUpdatedAtMs: NOW - 31 * MIN}}, NOW);
  assert.equal(later.room, true);
});

test("drafts saved before the stamp use the thread's last message time", () => {
  assert.equal(room.staleReservationDrafts({lastMessageAtMs: NOW - 45 * MIN, reservationRoomDraft: {night: "2026-12-12"}}, NOW).room, true);
  assert.equal(room.staleReservationDrafts({lastMessageAtMs: NOW - 5 * MIN, reservationRoomDraft: {night: "2026-12-12"}}, NOW).room, false);
});

test("thread load drops and deletes stale sessions; persists stamp the draft", () => {
  const src = fs.readFileSync(path.join(__dirname, "bot-dee-thread.js"), "utf8");
  assert.match(src, /staleReservationDrafts\(snap\.data\(\) \|\| \{\}, now\)/);
  assert.match(src, /patch\.reservationRoomDraft = admin\.firestore\.FieldValue\.delete\(\)/);
  assert.match(src, /patch\.headlessVipDraft = admin\.firestore\.FieldValue\.delete\(\)/);
  assert.match(src, /reservationRoomDraft: \{\.\.\.reserv\.clipReservationDraft\(draft\), draftUpdatedAtMs: now\}/);
  assert.match(src, /headlessVipDraft: \{\.\.\.headless\.clipInteractiveDraft\(draft\), draftUpdatedAtMs: now\}/);
});

test("party size: the room follows the VIP card (the +/- the patron tapped), so chat and card agree", () => {
  const {syncRoomFactsFromVip} = require("./bot-dee-functions").__botDeeHelpers;
  const roomDraft = {clubLocationId: "temp-democlub-1", night: "2026-12-12", partySize: 3, venueName: "Aurelia"};
  const synced = syncRoomFactsFromVip(roomDraft, {kind: "botDeeVip", partySize: 4, night: "2026-12-12", clubLocationId: "temp-democlub-1"});
  assert.equal(synced.partySize, 4);
  assert.equal(roomDraft.partySize, 3, "original draft is not mutated");
  assert.equal(syncRoomFactsFromVip(roomDraft, null), roomDraft);
  assert.equal(syncRoomFactsFromVip(roomDraft, {partySize: 3, night: "2026-12-12", clubLocationId: "temp-democlub-1"}), roomDraft, "no change, no write");
  const night = syncRoomFactsFromVip(roomDraft, {partySize: 3, night: "2026-12-19"});
  assert.equal(night.night, "2026-12-19");
  const src = fs.readFileSync(path.join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(src, /const facts = syncRoomFactsFromVip\(stored\.reservationRoomDraft, vipNested\);/);
});
