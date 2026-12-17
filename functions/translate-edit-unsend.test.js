/* s3.5.031: edit (5 minutes) and unsend (15 minutes) of your own Translate message. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const tr = require("./translate-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = 10_000_000;
const room = {status: "open", expiresAtMs: NOW + 1e6, memberUids: ["ana", "ben"], members: {ana: {name: "Ana"}, ben: {name: "Ben", muted: 1}}};
const turn = (over = {}) => ({speakerUid: "ana", transcript: "hola", createdAtMs: NOW - 60_000, ...over});

test("windows are 5 minutes to edit and 15 to unsend", () => {
  assert.equal(tr.EDIT_WINDOW_MS, 5 * 60 * 1000);
  assert.equal(tr.UNSEND_WINDOW_MS, 15 * 60 * 1000);
  assert.equal(tr.turnChangeBlock(room, turn({createdAtMs: NOW - 4 * 60_000}), "ana", "edit", NOW), "");
  assert.equal(tr.turnChangeBlock(room, turn({createdAtMs: NOW - 6 * 60_000}), "ana", "edit", NOW), "edit_window_over");
  assert.equal(tr.turnChangeBlock(room, turn({createdAtMs: NOW - 6 * 60_000}), "ana", "unsend", NOW), "");
  assert.equal(tr.turnChangeBlock(room, turn({createdAtMs: NOW - 16 * 60_000}), "ana", "unsend", NOW), "unsend_window_over");
});

test("only the sender, in an open room, on a human message", () => {
  assert.equal(tr.turnChangeBlock(room, turn(), "ben", "unsend", NOW), "not_your_message");
  assert.equal(tr.turnChangeBlock(room, turn({isBot: true, speakerUid: "ana"}), "ana", "unsend", NOW), "not_your_message");
  assert.equal(tr.turnChangeBlock(room, turn(), "zed", "unsend", NOW), "not_a_member");
  assert.equal(tr.turnChangeBlock(room, null, "ana", "edit", NOW), "turn_not_found");
  assert.equal(tr.turnChangeBlock({...room, status: "ended"}, turn(), "ana", "edit", NOW), "room_ended");
  assert.equal(tr.turnChangeBlock({...room, expiresAtMs: NOW}, turn(), "ana", "unsend", NOW), "room_expired");
});

test("a muted member cannot edit (a new translation), but may still unsend (take their words back)", () => {
  const mine = turn({speakerUid: "ben"});
  assert.equal(tr.turnChangeBlock(room, mine, "ben", "edit", NOW), "muted");
  assert.equal(tr.turnChangeBlock(room, mine, "ben", "unsend", NOW), "");
});

test("cleanTurnId keeps only safe ids", () => {
  assert.equal(tr.cleanTurnId("aB3_-9"), "aB3_-9");
  assert.equal(tr.cleanTurnId("a/b"), "");
  assert.equal(tr.cleanTurnId("x".repeat(41)), "");
  assert.equal(tr.cleanTurnId(null), "");
});

test("the callable deletes (never keeps text), re-translates edits, and takes the BOT DEE answers with an unsent question", () => {
  const src = read("functions/translate-functions.js");
  const fn = src.slice(src.indexOf("exports.changeTranslateTurn"), src.indexOf("// ---------------------------------------------------------------- BOT DEE ideas in the chat"));
  assert.match(fn, /await assertAccess\(request\)/);
  assert.match(fn, /tr\.turnChangeBlock\(room, turn, uid, action, nowMs\)/);
  assert.match(fn, /await turnRef\.delete\(\)/);
  assert.match(fn, /where\("forTurnId", "==", turnId\)/);
  assert.match(fn, /isBot === true/);
  assert.match(fn, /tr\.roomPrompt\(me\.name, me\.hearLanguage, targets, \{typed: true\}\)/);
  assert.match(fn, /editedAtMs: nowMs/);
  assert.doesNotMatch(fn, /unsent: true|status: "unsent"/, "no placeholder or soft delete is kept");
  assert.match(src, /forTurnId: tr\.cleanTurnId\(request\.data\.forTurnId\)|tr\.cleanTurnId\(request\.data\?\.forTurnId\)/);
});

test("the browser helper mirrors the server windows", () => {
  const S = require("../translate-share");
  assert.equal(S.EDIT_WINDOW_MS, tr.EDIT_WINDOW_MS);
  assert.equal(S.UNSEND_WINDOW_MS, tr.UNSEND_WINDOW_MS);
  const mineTurn = turn({createdAtMs: NOW - 6 * 60_000});
  assert.deepEqual(S.turnActions(mineTurn, "ana", NOW), {edit: false, unsend: true});
  assert.deepEqual(S.turnActions(turn({createdAtMs: NOW - 16 * 60_000}), "ana", NOW), {edit: false, unsend: false});
  assert.deepEqual(S.turnActions(turn(), "ben", NOW), {edit: false, unsend: false});
  assert.deepEqual(S.turnActions(turn({isBot: true}), "ana", NOW), {edit: false, unsend: false});
});

test("review fix (Bugbot on #350): an answer still being written cannot appear after its question is unsent", () => {
  const src = read("functions/translate-functions.js");
  const un = src.slice(src.indexOf('if (action === "unsend")'), src.indexOf("const text = typedOrThrow(request.data?.text);"));
  assert.ok(un.indexOf("await turnRef.delete()") < un.indexOf('where("forTurnId"'), "the question goes first, then the answers already written");
  const bot = src.slice(src.indexOf("exports.translateBotDeeIdea"), src.indexOf("exports.updateTranslateMember"));
  assert.match(bot, /runTransaction\(async tx => \{\s*const question = await tx\.get\(ref\.collection\(tr\.TURNS\)\.doc\(forTurnId\)\);\s*if \(!question\.exists\) return false;\s*tx\.set\(turnRef, turnData\);/);
  assert.match(bot, /return \{allowed: true, empty: true, gone: true\}/);
  const js = read("translate-app.js");
  assert.match(js, /room\.unsent\.add\(id\)/);
  assert.match(js, /!room\.unsent\.has\(forTurnId\)/);
  const unsendFn = js.slice(js.indexOf("async function unsendTurn"), js.indexOf("function onTurnChanged"));
  assert.ok(unsendFn.indexOf('call("changeTranslateTurn"') < unsendFn.indexOf("room.unsent.add(id)"), "only mark unsent after server confirms delete");
});
