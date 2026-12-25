"use strict";
/* s3.5.033: shared Translate chat background (ADR 0022). Pure helpers, the callables' guards, and the page's wiring. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./translate-core");
const root = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7)]).toString("base64");

test("readBackgroundImage accepts a small JPEG only", () => {
  assert.equal(core.readBackgroundImage(jpeg), jpeg);
  assert.equal(core.readBackgroundImage("data:image/jpeg;base64," + jpeg), jpeg);
  for (const bad of ["", null, "not base64!!", Buffer.from("GIF89a" + "x".repeat(400)).toString("base64"),
    Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(core.MAX_BG_BYTES + 10)]).toString("base64")]) {
    assert.throws(() => core.readBackgroundImage(bad), e => e.code === "bad_image");
  }
});

test("ownPublicPhotos lists only https photos, never videos", () => {
  const out = core.ownPublicPhotos({photoURL: "https://x.test/a.jpg", profileMediaSlots: [
    {type: "image", url: "https://x.test/b.jpg"}, {type: "video", url: "https://x.test/v.mp4"},
    {type: "image", url: "http://x.test/c.jpg"}, {type: "image", url: "https://x.test/a.jpg"}]});
  assert.deepEqual(out, ["https://x.test/a.jpg", "https://x.test/b.jpg"]);
  assert.deepEqual(core.ownPublicPhotos(null), []);
});

test("backgroundBlock needs an open, unexpired room and a member", () => {
  const room = {status: "open", expiresAtMs: 2000, memberUids: ["a"]};
  assert.equal(core.backgroundBlock(room, "a", 1000), "");
  assert.equal(core.backgroundBlock(room, "b", 1000), "not_a_member");
  assert.equal(core.backgroundBlock(room, "a", 3000), "room_expired");
  assert.equal(core.backgroundBlock({...room, status: "ended"}, "a", 1000), "room_ended");
  assert.equal(core.backgroundBlock(null, "a", 1000), "room_not_found");
});

test("the callables check membership, own pictures and the proposer; nothing is logged", () => {
  const src = root("functions/translate-functions.js");
  const a = src.slice(src.indexOf("exports.proposeTranslateBackground"), src.indexOf("exports.respondTranslateBackground"));
  assert.match(a, /backgroundBlock\(room, uid, nowMs\)/);
  assert.match(a, /ownPublicPhotos\(/);
  assert.match(a, /not_your_background/);
  assert.doesNotMatch(a, /console\./);
  const b = src.slice(src.indexOf("exports.respondTranslateBackground"), src.indexOf("BOT DEE ideas in the chat"));
  assert.match(b, /current\.byUid === uid/);
  assert.match(b, /background_gone/);
  assert.match(b, /accept === true/);
});

test("the offer is stored with the room's expiry and Functions-only rules", () => {
  assert.match(root("functions/translate-functions.js"), /expireAt: admin\.firestore\.Timestamp\.fromMillis\(Number\(room\.expiresAtMs\)/);
  const rules = root("firestore.rules");
  const at = rules.indexOf("match /translateBackgrounds/{backgroundId}");
  assert.ok(at > 0);
  assert.match(rules.slice(at, at + 500), /allow write: if false/);
  assert.match(root("functions/retention-settings-core.js"), /group: "translateBackgrounds"/);
});

test("the page paints only the chat area, asks the others, and offers all four sources", () => {
  const html = root("translate.html"), js = root("translate-app.js"), css = root("translate.css");
  assert.match(html, /id="trBgCameraInput"[^>]*capture/);
  assert.match(html, /id="trBgDeviceInput"/);
  assert.match(html, /id="trBgLibraryBtn"/);
  assert.match(html, /id="trBgAsk"/);
  assert.match(js, /getElementById|\$\("trRoomLog"\)/);
  assert.match(js, /log\.style\.backgroundImage/);
  assert.doesNotMatch(js, /trRoomHeader[^;]*backgroundImage|trRoomBar[^;]*backgroundImage/);
  assert.match(js, /respondTranslateBackground/);
  assert.match(js, /decision === "accepted"/);
  assert.match(css, /#trRoomLog\.tr-has-bg/);
});

test("Bugbot on #351: BOT DEE gets 120 s, stamps its answer when written, and a failed unsend lets it answer", () => {
  const fn = root("functions/translate-functions.js");
  assert.match(fn, /exports\.translateBotDeeIdea = onCall\(\{\.\.\.AI_OPTS, timeoutSeconds: 120\}/);
  assert.match(fn, /createdAtMs: Date\.now\(\), \/\/ when the answer is written/);
  const js = root("translate-app.js");
  assert.match(js, /if \(room\.turnEls\.has\(id\)\) room\.unsent\.delete\(id\)/);
});

test("Bugbot on #352: the room points at the new offer before the old picture is deleted, and the old answer watch stops", () => {
  const fn = root("functions/translate-functions.js");
  const a = fn.slice(fn.indexOf("exports.proposeTranslateBackground"), fn.indexOf("exports.respondTranslateBackground"));
  assert.ok(a.indexOf("await ref.update({background: {id: docRef.id") < a.indexOf("if (current?.id) { try {"));
  const js = root("translate-app.js");
  assert.match(js, /if \(room\.bg\.id === bg\.id\) return;\n\s+stopBgWatch\(\);/);
});

test("s3.5.035: empty Phone to phone rooms, header axis, join info at the top, wrap, no Beta pill", () => {
  const core = require("./translate-core");
  const now = 10 * 60 * 1000;
  const base = {status: "open", mode: "p2p", memberUids: ["a"], turnCount: 0, createdAtMs: 0};
  assert.equal(core.isEmptyUnlinkedRoom(base, now), true);
  assert.equal(core.isEmptyUnlinkedRoom(base, 4 * 60 * 1000), false, "younger than 5 minutes");
  assert.equal(core.isEmptyUnlinkedRoom({...base, memberUids: ["a", "b"]}, now), false);
  assert.equal(core.isEmptyUnlinkedRoom({...base, turnCount: 1}, now), false, "a prior chat stays");
  assert.equal(core.isEmptyUnlinkedRoom({...base, scheduledStartMs: now + 1}, now), false, "a scheduled room stays");
  assert.equal(core.isEmptyUnlinkedRoom({...base, mode: "meeting"}, now), false);
  const fn = root("functions/translate-functions.js");
  assert.match(fn, /exports\.cleanTranslateEmptyRooms = onSchedule\(\{[^}]*every 5 minutes/);
  const html = root("translate.html");
  assert.doesNotMatch(html, /floqr-page-title"><span/, "the written Translate title is gone");
  assert.doesNotMatch(html, /tr-logo-beta/, "s3.5.097: no Beta pill in the header");
  assert.ok(html.indexOf('id="trHearLang"') < html.indexOf('id="trResume"'));
  assert.ok(html.indexOf('id="trJoinForm"') < html.indexOf('id="trResume"'));
  assert.match(html, /class="tr-toprow">\s*<a id="floqrGlobalBack"[\s\S]*tr-top-title/);
  assert.match(root("translate-app.js"), /empty Phone to phone rooms are dropped after 5 minutes/);
});

test("s3.5.035: the full-search link shows only for more than 10 listings or more than 10 lines; scheduled rooms say so", () => {
  const js = root("translate-app.js");
  assert.match(js, /listings > 10/);
  assert.match(js, /linesOnScreen\(\) > 10/);
  assert.match(root("translate.css"), /main:has\(#trRoom:not\(\.hidden\)\) \.tr-toprow \.tr-top-title/);
  assert.match(js, /else wrap\.remove\(\)/);
  assert.match(js, /translate\.resume\.scheduled/);
  assert.match(root("functions/translate-functions.js"), /empty Phone to phone|isEmptyUnlinkedRoom/);
  assert.equal(require("./translate-core").isEmptyUnlinkedRoom({status: "open", mode: "p2p", memberUids: ["a"], turnCount: 0, createdAtMs: 0, scheduledStartMs: 5}, 1e9), false);
});
