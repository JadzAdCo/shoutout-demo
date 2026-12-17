/* Translate GDPR export + erasure (s3.4.033), run against a small in-memory Firestore. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const {exportTranslate, eraseTranslate} = require("./translate-privacy");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

const {FV, fakeDb} = require("./fake-firestore.test-helper");

const SEED = {
  "translateRooms/r1": {mode: "meeting", status: "open", hostUid: "host", code: "ABCDEF", memberUids: ["host", "ana", "ben"],
    members: {host: {name: "Hosta"}, ana: {name: "Ana", hearLanguage: "es", joinedAtMs: 5}, ben: {name: "Ben"}}, floorUid: "ana", createdAtMs: 1, expiresAtMs: 99},
  "translateRooms/r1/turns/t1": {speakerUid: "ana", speakerName: "Ana", transcript: "hola", translations: {en: "hello"}, createdAtMs: 6},
  "translateRooms/r1/turns/t2": {speakerUid: "ben", speakerName: "Ben", transcript: "hi", translations: {es: "hola"}, createdAtMs: 7},
  "translateRooms/r2": {mode: "p2p", status: "open", hostUid: "ana", code: "GHJKLM", memberUids: ["ana", "ben"],
    members: {ana: {name: "Ana"}, ben: {name: "Ben"}}, floorUid: "", createdAtMs: 2, expiresAtMs: 99},
  "translateRooms/r2/turns/t3": {speakerUid: "ana", transcript: "yo", createdAtMs: 8},
  "translateRooms/r3": {mode: "p2p", status: "open", hostUid: "ben", code: "NPQRST", memberUids: ["ben", "cy"], members: {ben: {}, cy: {}}},
  "translateRoomCodes/GHJKLM": {roomId: "r2", expiresAtMs: 99},
  "translateRoomCodes/ABCDEF": {roomId: "r1", expiresAtMs: 99},
  "translateThrottle/ana": {windowStartMs: 1, count: 4},
  "inboxNotifications/n1": {recipientUid: "ana", createdByUid: "host", type: "translateInvite", title: "Invite", body: "Hosta invited you"},
  "inboxNotifications/n2": {recipientUid: "ben", createdByUid: "ana", type: "translateInvite", title: "Invite", body: "Ana invited you"},
  "inboxNotifications/n3": {recipientUid: "ana", type: "receipt", title: "Receipt"}
};

test("export: the patron's rooms (own row only), what they said, invites both ways, rate limit", async () => {
  const out = await exportTranslate(fakeDb(SEED), "ana");
  assert.deepEqual(out.rooms.map(r => r.roomId).sort(), ["r1", "r2"]);
  const r1 = out.rooms.find(r => r.roomId === "r1");
  assert.equal(r1.youHosted, false);
  assert.equal(r1.you.name, "Ana");
  assert.equal(JSON.stringify(r1).includes("Ben"), false, "other members' data stays out of Ana's export");
  assert.deepEqual(r1.whatYouSaid.map(t => t.transcript), ["hola"]);
  assert.equal(out.rooms.find(r => r.roomId === "r2").youHosted, true);
  assert.deepEqual(out.invitesReceived.map(i => i.id), ["n1"]);
  assert.deepEqual(out.invitesSent.map(i => i.id), ["n2"]);
  assert.deepEqual(out.rateLimit, {windowStartMs: 1, count: 4});
});

test("erase: leaves rooms, ends hosted rooms, deletes own turns, invites, throttle; leaves others alone", async () => {
  const db = fakeDb(SEED);
  const counts = await eraseTranslate(db, FV, "ana", 50);
  assert.deepEqual(counts, {roomsLeft: 1, roomsEnded: 1, turnsDeleted: 2, invitedRoomsCleared: 0, invitesDeleted: 2, throttleDeleted: 1, backgroundsDeleted: 0});
  const r1 = db.docs.get("translateRooms/r1");
  assert.deepEqual(r1.memberUids, ["host", "ben"]);
  assert.equal(r1.members.ana, undefined);
  assert.equal(r1.floorUid, "", "floor is released");
  assert.equal(r1.status, "open");
  const r2 = db.docs.get("translateRooms/r2");
  assert.equal(r2.status, "ended");
  assert.equal(r2.members.ana, undefined, "host's own name removed too");
  assert.equal(db.docs.has("translateRoomCodes/GHJKLM"), false, "hosted room's code released");
  assert.equal(db.docs.has("translateRoomCodes/ABCDEF"), true, "other room's code untouched");
  assert.equal(db.docs.has("translateRooms/r1/turns/t1"), false);
  assert.equal(db.docs.has("translateRooms/r1/turns/t2"), true, "other people's turns stay");
  assert.equal(db.docs.has("translateRooms/r2/turns/t3"), false);
  assert.equal(db.docs.has("translateThrottle/ana"), false);
  assert.equal(db.docs.has("inboxNotifications/n1"), false);
  assert.equal(db.docs.has("inboxNotifications/n2"), false);
  assert.equal(db.docs.has("inboxNotifications/n3"), true, "non-Translate inbox rows are not this module's to delete");
  assert.ok(db.docs.has("translateRooms/r3"), "rooms the patron is not in are untouched");
});

test("erase releases the code of a hosted room whose code is in the host-only doc (#242)", async () => {
  const seed = {...SEED, "translateRooms/r2": {...SEED["translateRooms/r2"], code: undefined}, "translateRooms/r2/translateRoomPrivate/host": {code: "GHJKLM", hostUid: "ana"}};
  delete seed["translateRooms/r2"].code;
  const db = fakeDb(seed);
  await eraseTranslate(db, FV, "ana", 50);
  assert.equal(db.docs.has("translateRoomCodes/GHJKLM"), false);
  assert.equal(db.docs.has("translateRoomCodes/ABCDEF"), true);
});

test("erase is safe to run twice", async () => {
  const db = fakeDb(SEED);
  await eraseTranslate(db, FV, "ana");
  assert.deepEqual(await eraseTranslate(db, FV, "ana"), {roomsLeft: 0, roomsEnded: 0, turnsDeleted: 0, invitedRoomsCleared: 0, invitesDeleted: 0, throttleDeleted: 0, backgroundsDeleted: 0});
});

test("DSAR callables wire Translate export/erase, the recipientUid inbox field, and clear the age band", () => {
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /require\("\.\/translate-privacy"\)/);
  assert.match(dsar, /bundles\.translate = await translatePrivacy\.exportTranslate\(db, uid\)/);
  assert.match(dsar, /\{name: "inboxNotifications", field: "recipientUid"\}/);
  assert.equal((dsar.match(/await eraseFeatureData\(/g) || []).length, 2, "both delete paths erase Translate data");
  assert.equal((dsar.match(/ageBand: admin\.firestore\.FieldValue\.delete\(\)/g) || []).length, 2);
});

test("Translate invites expire with their room", () => {
  const fns = read("functions/translate-functions.js");
  assert.match(fns, /type: "translateInvite"[\s\S]*expireAt: admin\.firestore\.Timestamp\.fromMillis\(Number\(room\.expiresAtMs\)/);
});

test("invites are found by type and paged: 600 other Inbox rows can't hide 501 invites", async () => {
  const seed = {...SEED};
  for (let i = 0; i < 600; i += 1) seed[`inboxNotifications/a${String(i).padStart(4, "0")}`] = {recipientUid: "ana", type: "receipt"};
  for (let i = 0; i < 501; i += 1) seed[`inboxNotifications/i${String(i).padStart(4, "0")}`] = {recipientUid: "ana", type: "translateInvite", title: "Invite"};
  const out = await exportTranslate(fakeDb(seed), "ana");
  assert.equal(out.invitesReceived.length, 502, "n1 plus all 501");
  const db = fakeDb(seed);
  const counts = await eraseTranslate(db, FV, "ana", 50);
  assert.equal(counts.invitesDeleted, 503, "502 received + n2 sent");
  assert.equal([...db.docs.values()].filter(r => r.type === "receipt").length, 601, "other Inbox rows untouched");
});

test("invite queries filter on type in Firestore, not in memory", () => {
  const src = read("functions/translate-privacy.js");
  assert.match(src, /\.where\(field, "==", uid\)\.where\("type", "==", "translateInvite"\)/);
  assert.match(src, /q\.startAfter\(last\)/);
});

test("the room create/join counter ({uid}_rooms) is exported and erased too (s3.4.036)", async () => {
  const seed = {...SEED, "translateThrottle/ana_rooms": {windowStartMs: 3, count: 7}, "translateThrottle/ben_rooms": {windowStartMs: 3, count: 1}};
  const out = await exportTranslate(fakeDb(seed), "ana");
  assert.deepEqual(out.roomsRateLimit, {windowStartMs: 3, count: 7});
  const db = fakeDb(seed);
  const counts = await eraseTranslate(db, FV, "ana", 50);
  assert.equal(counts.throttleDeleted, 2);
  assert.equal(db.docs.has("translateThrottle/ana_rooms"), false);
  assert.equal(db.docs.has("translateThrottle/ben_rooms"), true, "other patrons' counters stay");
});

test("a scheduled room's start time is exported, and erasing its host clears it (s3.4.057)", async () => {
  const seed = {...SEED, "translateRooms/r2": {...SEED["translateRooms/r2"], scheduledStartMs: 123456, invitedUids: ["cy"]}};
  const exported = await exportTranslate(fakeDb(seed), "ana");
  assert.equal(exported.rooms.find(r => r.roomId === "r2").scheduledStartMs, 123456);
  const db = fakeDb(seed);
  await eraseTranslate(db, FV, "ana", 50);
  const r2 = db.docs.get("translateRooms/r2");
  assert.equal(r2.status, "ended");
  assert.equal(r2.scheduledStartMs, 0, "an ended room never shows as a scheduled notification");
});

test("R1 (#282): erasing a patron removes their uid from rooms they were only invited to", async () => {
  const db = fakeDb({...SEED, "translateRooms/r9": {mode: "p2p", status: "open", hostUid: "ben", memberUids: ["ben"],
    members: {ben: {}}, invitedUids: ["ana", "cy"], scheduledStartMs: 50, expiresAtMs: 99}});
  const counts = await eraseTranslate(db, FV, "ana", 10);
  assert.equal(counts.invitedRoomsCleared, 1);
  assert.deepEqual(db.docs.get("translateRooms/r9").invitedUids, ["cy"]);
});

test("R1 (#282): scheduling a room moves invites sent earlier to the room's new expiry", () => {
  const src = read("functions/translate-functions.js");
  assert.match(src, /\.where\("type", "==", "translateInvite"\)\s*\.where\("link", "==", `\.\/translate\.html\?invite=\$\{encodeURIComponent\(ref\.id\)\}`\)/);
  assert.match(src, /batch\.update\(inv\.ref, \{expireAt, scheduledStartMs: startMs\}\)/);
});

// s3.5.025 (ADR 0019): BOT DEE's answers are room turns marked askedByUid; the asker can export and erase them.
const BOT_SEED = {
  "translateRooms/rb": {mode: "meeting", status: "open", hostUid: "host", code: "QWERTY", memberUids: ["host", "ana", "ben"],
    members: {host: {name: "Hosta"}, ana: {name: "Ana"}, ben: {name: "Ben"}}, createdAtMs: 1, expiresAtMs: 99},
  "translateRooms/rb/turns/q1": {speakerUid: "ana", speakerName: "Ana", transcript: "@Bot Dee where to eat?", createdAtMs: 3},
  "translateRooms/rb/turns/b1": {speakerUid: "botdee", speakerName: "BOT DEE (AI)", isBot: true, askedByUid: "ana", transcript: "Try a taqueria.", translations: {es: "Prueba una taquería."}, createdAtMs: 4},
  "translateRooms/rb/turns/b2": {speakerUid: "botdee", speakerName: "BOT DEE (AI)", isBot: true, askedByUid: "ben", transcript: "Try ramen.", createdAtMs: 5}
};

test("export: BOT DEE answers the patron asked for are listed, other people's are not", async () => {
  const out = await exportTranslate(fakeDb(BOT_SEED), "ana");
  const room = out.rooms.find(r => r.roomId === "rb");
  assert.deepEqual(room.botDeeAnswersYouAskedFor.map(a => a.text), ["Try a taqueria."]);
  assert.equal(JSON.stringify(room).includes("ramen"), false);
});

test("erase: the patron's questions and the BOT DEE answers they asked for go; other people's answers stay", async () => {
  const db = fakeDb(BOT_SEED);
  const counts = await eraseTranslate(db, FV, "ana", 50);
  assert.equal(counts.turnsDeleted, 2);
  assert.equal(db.docs.has("translateRooms/rb/turns/q1"), false);
  assert.equal(db.docs.has("translateRooms/rb/turns/b1"), false);
  assert.equal(db.docs.has("translateRooms/rb/turns/b2"), true);
});

test("s3.5.033: the background offers a patron made are exported and erased with the room's pointer", async () => {
  const seed = {...SEED,
    "translateRooms/r1": {...SEED["translateRooms/r1"], background: {id: "b1", byUid: "ana", byName: "Ana"}},
    "translateRooms/r1/translateBackgrounds/b1": {byUid: "ana", source: "public", url: "https://x.test/a.jpg", createdAtMs: 9},
    "translateRooms/r2/translateBackgrounds/b2": {byUid: "ben", source: "upload", image: "AAAA", createdAtMs: 9}};
  const out = await exportTranslate(fakeDb(seed), "ana");
  assert.deepEqual(out.rooms.find(r => r.roomId === "r1").backgroundsYouOffered.map(b => b.id), ["b1"]);
  assert.equal(out.rooms.find(r => r.roomId === "r2").backgroundsYouOffered.length, 0, "someone else's offer is not in Ana's export");
  const db = fakeDb(seed);
  const counts = await eraseTranslate(db, FV, "ana", 50);
  assert.equal(counts.backgroundsDeleted, 1);
  assert.equal(db.docs.has("translateRooms/r1/translateBackgrounds/b1"), false);
  assert.equal(db.docs.get("translateRooms/r1").background, undefined);
  assert.equal(db.docs.has("translateRooms/r2/translateBackgrounds/b2"), true);
});
