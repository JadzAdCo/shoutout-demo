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
  assert.match(fn, /batch\.delete\(turnRef\)/);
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

test("unsend cannot leave behind a late or queued BOT DEE answer", () => {
  const fn = read("functions/translate-functions.js");
  const unsend = fn.slice(fn.indexOf("exports.changeTranslateTurn"), fn.indexOf("// ---------------------------------------------------------------- BOT DEE ideas in the chat"));
  assert.ok(unsend.indexOf("await batch.commit()") < unsend.lastIndexOf('where("forTurnId", "==", turnId)'), "sweeps late BOT DEE turns after deleting the question");
  const bot = fn.slice(fn.indexOf("exports.translateBotDeeIdea"), fn.indexOf("exports.updateTranslateMember"));
  assert.ok(bot.indexOf("sourceRef.get()") < bot.indexOf("askJson"), "skips generation if the question was already unsent");
  assert.match(bot, /db\(\)\.runTransaction\(async tx => \{[\s\S]*tx\.get\(sourceRef\)[\s\S]*tx\.set\(turnRef, turnDoc\)/, "checks the source turn still exists atomically when writing the answer");
  assert.match(bot, /cancelled: true/);

  const js = read("translate-app.js");
  const unsendFn = js.slice(js.indexOf("async function unsendTurn"), js.indexOf("function onTurnChanged"));
  assert.match(unsendFn, /room\.unsent\.add\(id\)/);
  const askFn = js.slice(js.indexOf("async function askBotDeeNow"), js.indexOf("Mode 4 · Face to face"));
  assert.match(askFn, /if \(forTurnId && room\.unsent\.has\(forTurnId\)\) return;/);
  assert.match(askFn, /out\.cancelled \|\| \(forTurnId && room\.unsent\.has\(forTurnId\)\)/);
});

