/* Translate beta (s3.4.026) — pure logic, rules, wiring and page checks. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const tr = require("./translate-core");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = 1_800_000_000_000;

function wavBase64(bytes = 4000) {
  return Buffer.alloc(bytes, 7).toString("base64");
}

test("languages normalize to supported ISO codes", () => {
  assert.equal(tr.normalizeLang("es-MX"), "es");
  assert.equal(tr.normalizeLang("EN_us"), "en");
  assert.equal(tr.normalizeLang("xx"), "");
  assert.equal(tr.normalizeLang(""), "");
  assert.ok(tr.LANGUAGE_CODES.includes("ar"));
  assert.equal(tr.languageName("ja"), "Japanese");
});

test("audio clips are type-checked and size-capped", () => {
  const ok = tr.readAudio(wavBase64(), "audio/x-wav");
  assert.equal(ok.mimeType, "audio/wav");
  assert.ok(ok.bytes >= 3990);
  assert.throws(() => tr.readAudio(wavBase64(), "video/mp4"), /bad_audio_type/);
  assert.throws(() => tr.readAudio("!!!", "audio/wav"), /bad_audio/);
  assert.throws(() => tr.readAudio(wavBase64(200), "audio/wav"), /audio_too_short/);
  assert.throws(() => tr.readAudio(wavBase64(tr.MAX_AUDIO_BYTES + 10), "audio/wav"), /audio_too_long/);
  assert.equal(tr.readAudio("data:audio/wav;base64," + wavBase64(), "audio/wav").mimeType, "audio/wav");
});

test("model replies parse even inside code fences", () => {
  assert.deepEqual(tr.parseJsonReply("```json\n{\"a\":1}\n```"), {a: 1});
  assert.equal(tr.parseJsonReply("no json here"), null);
  assert.equal(tr.parseJsonReply("{broken"), null);
});

test("pair results route the translation to the other earbud", () => {
  const left = {name: "Marcus", language: "en"};
  const right = {name: "Sofía", language: "es"};
  const fromLeft = tr.normalizePairResult({speaker: "left", sourceLanguage: "en", transcript: "Hi", translation: "Hola", confidence: 0.9}, left, right);
  assert.equal(fromLeft.targetEarbud, "right");
  assert.equal(fromLeft.targetLanguage, "es");
  const fromRight = tr.normalizePairResult({speaker: "RIGHT", transcript: "Hola", translation: "Hello"}, left, right);
  assert.equal(fromRight.targetEarbud, "left");
  assert.equal(fromRight.targetLanguage, "en");
  const unsure = tr.normalizePairResult({speaker: "both", transcript: "ok"}, left, right);
  assert.equal(unsure.speaker, "unknown");
  assert.equal(unsure.targetEarbud, "");
  assert.equal(tr.normalizePairResult({}, left, right).empty, true);
  assert.equal(tr.normalizePairResult({speaker: "left", transcript: "x", confidence: 7}, left, right).confidence, 1);
});

test("prompts name both people and their languages and forbid answering", () => {
  const p = tr.pairPrompt({name: "Marcus", language: "en"}, {name: "Sofía", language: "es"});
  assert.match(p, /LEFT earbud: Marcus, speaks English \(en\)/);
  assert.match(p, /RIGHT earbud: Sofía, speaks Spanish \(es\)/);
  assert.match(p, /Never reply to the speaker yourself/);
  const r = tr.roomPrompt("Kenji", "ja", ["en", "es"]);
  assert.match(r, /"en" \(English\), "es" \(Spanish\)/);
  assert.match(tr.introPrompt("right"), /right earbud/);
});

test("intro results keep only a clean name and a supported language", () => {
  const row = tr.normalizeIntro({name: "<b>Sofía</b>", language: "es-ES", transcript: "Me llamo Sofía"});
  assert.equal(row.name, "bSofía/b");
  assert.equal(row.language, "es");
  assert.equal(tr.normalizeIntro(null).language, "");
});

test("room results keep only the languages members hear", () => {
  const out = tr.normalizeRoomResult({sourceLanguage: "ja", transcript: "こんにちは", translations: {en: "Hello", es: "Hola", de: "Hallo"}}, ["en", "es"]);
  assert.deepEqual(out.translations, {en: "Hello", es: "Hola"});
  assert.equal(out.empty, false);
  assert.equal(tr.normalizeRoomResult({transcript: ""}, ["en"]).empty, true);
});

test("rooms: caps, joins, floor and mute rules", () => {
  const room = tr.newRoom({mode: "meeting", hostUid: "host", hostName: "Marcus", hearLanguage: "en", code: "ABCDEF", nowMs: NOW});
  assert.equal(room.cap, 8);
  assert.equal(room.oneSpeaker, 1);
  assert.equal(tr.joinBlock(room, "u2", NOW), "");
  assert.equal(tr.joinBlock({...room, status: "ended"}, "u2", NOW), "room_ended");
  assert.equal(tr.joinBlock(room, "u2", NOW + tr.ROOM_TTL_MS + 1), "room_expired");
  const full = {...room, memberUids: ["a", "b", "c", "d", "e", "f", "g", "h"]};
  assert.equal(tr.joinBlock(full, "z", NOW), "room_full");
  assert.equal(tr.joinBlock(full, "a", NOW), "");

  const live = {...room, memberUids: ["host", "u2", "u3"], members: {host: {}, u2: {}, u3: {muted: 1}}};
  assert.equal(tr.speakBlock(live, "host", NOW), "");
  assert.equal(tr.speakBlock(live, "u2", NOW), "raise_hand");
  assert.equal(tr.speakBlock({...live, floorUid: "u2"}, "u2", NOW), "");
  assert.equal(tr.speakBlock({...live, floorUid: "u2"}, "host", NOW), "");
  assert.equal(tr.speakBlock({...live, floorUid: "host"}, "u2", NOW), "not_your_turn");
  assert.equal(tr.speakBlock(live, "u3", NOW), "muted");
  assert.equal(tr.speakBlock(live, "stranger", NOW), "not_a_member");
  assert.equal(tr.speakBlock({...live, oneSpeaker: 0}, "u2", NOW), "");

  const pair = tr.newRoom({mode: "p2p", hostUid: "a", hearLanguage: "en", code: "ABCDEF", nowMs: NOW});
  assert.equal(pair.cap, 2);
  assert.equal(pair.oneSpeaker, 0);
  assert.equal(tr.joinBlock({...pair, memberUids: ["a", "b"]}, "c", NOW), "room_full");
});

test("room targets are the distinct languages members hear", () => {
  const room = {members: {a: {hearLanguage: "en"}, b: {hearLanguage: "es"}, c: {hearLanguage: "en"}, d: {hearLanguage: "zz"}}};
  assert.deepEqual(tr.roomTargets(room), ["en", "es"]);
});

test("join codes are 6 unambiguous characters", () => {
  const code = tr.newCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(tr.normalizeCode(" ab-cd ef "), "ABCDEF");
  assert.equal(tr.normalizeCode("ABCDE0"), "");
  assert.equal(tr.normalizeCode("ABC"), "");
});

test("only the host sees the join code", () => {
  const room = tr.newRoom({mode: "p2p", hostUid: "a", hearLanguage: "en", code: "ABCDEF", nowMs: NOW});
  assert.equal(tr.publicRoom(room, "a").code, "ABCDEF");
  assert.equal(tr.publicRoom(room, "b").code, undefined);
});

test("throttle allows a burst then blocks until the window resets", () => {
  let row = null;
  for (let i = 0; i < 3; i++) row = tr.nextThrottle(row, NOW, 3).row;
  assert.equal(tr.nextThrottle(row, NOW + 1, 3).allowed, false);
  assert.equal(tr.nextThrottle(row, NOW + 61 * 60 * 1000, 3).allowed, true);
});

test("Firestore rules: rooms and turns member-read, everything Functions-write", () => {
  const rules = read("firestore.rules");
  assert.match(rules, /match \/translateRooms\/\{roomId\} \{\s*allow read: if signedIn\(\)\s*&& request\.auth\.uid in resource\.data\.memberUids;\s*allow write: if false;/);
  assert.match(rules, /match \/translateRoomCodes\/\{code\} \{\s*allow read, write: if false;/);
  assert.match(rules, /match \/translateThrottle\/\{uid\} \{\s*allow read, write: if false;/);
});

test("callables are exported and in the [firebase-deploy-translate] subset", () => {
  const index = read("functions/index.js");
  const ci = read(".github/workflows/functions-ci.yml");
  for (const name of ["translateIntro", "translatePairTurn", "translateSpeech", "createTranslateRoom", "joinTranslateRoom", "translateRoomTurn", "updateTranslateMember", "hostTranslateRoom", "leaveTranslateRoom", "listTranslateFriends", "inviteTranslateFriend", "getAgeBand", "setAgeBand"]) {
    const mod = name.endsWith("AgeBand") ? "age-gate-functions" : "translate-functions";
    assert.match(index, new RegExp(`${name}: require\\("./${mod}"\\)\\.${name}`));
    assert.match(ci, new RegExp(`\\b${name}\\b`));
  }
  assert.match(ci, /\[firebase-deploy-translate\\\]/);
});

test("every callable checks the translate feature gate", () => {
  const src = read("functions/translate-functions.js");
  const handlers = src.match(/exports\.\w+ = onCall\(/g) || [];
  const gates = src.match(/await assertAccess\(request\)/g) || [];
  assert.equal(handlers.length, 11);
  assert.equal(gates.length, handlers.length);
  assert.match(src, /audit\.assertFeatureAccess\(request\.auth, tr\.FEATURE_KEY, request\)/);
});

test("Search tile sits in spot 4 after BOT DEE, hidden until the feature allows it", () => {
  const page = read("index.html");
  assert.match(page, /id="translateBtnCard"[^>]*class="shoutout-icon-card translate-icon-card hidden"[^>]*data-feature-key="translate"[\s\S]*translate-nightlife\.png/);
  assert.ok(page.indexOf('id="intentSearchBtnCard"') < page.indexOf('id="translateBtnCard"'));
  assert.ok(page.indexOf('id="translateBtnCard"') < page.indexOf('id="vipReservBtnCard"'));
  const chrome = read("floqr-chrome-scheme.js");
  for (const c of ["nightlife", "traditional", "whiteblack", "blacktiffany", "blackdarkgreen", "purplewhite"]) {
    assert.match(chrome, new RegExp(`translate-${c}\\.png`));
    assert.ok(fs.existsSync(path.join(ROOT, `images/chrome/translate-${c}.png`)), c);
  }
});

test("translate.html is a guarded page that loads its app", () => {
  const page = read("translate.html");
  assert.match(page, /<body[^>]*data-floqr-feature="translate"/);
  assert.match(page, /floqr-feature-services\.js/);
  assert.match(page, /translate-app\.js/);
  assert.match(page, /translate-audio\.js/);
});

test("#242: the join code is host-only, never on the member-readable room doc", () => {
  const fns = read("functions/translate-functions.js");
  assert.match(fns, /const \{code: joinCode, \.\.\.room\} = tr\.newRoom/);
  assert.match(fns, /batch\.set\(ref, \{\.\.\.room, expireAt\}\)/);
  assert.match(fns, /batch\.set\(hostSecretRef\(ref\), \{code: joinCode, hostUid: uid, expireAt\}\)/);
  assert.doesNotMatch(fns, /doc\(room\.code\)/);
  assert.doesNotMatch(fns, /encodeURIComponent\(room\.code\)/);
  // friend invites carry the room id; only the invited uid can join with it
  assert.match(fns, /link: `\.\/translate\.html\?invite=\$\{encodeURIComponent\(ref\.id\)\}`/);
  assert.match(fns, /invitedUids: admin\.firestore\.FieldValue\.arrayUnion\(targetUid\)/);
  assert.match(fns, /!\(room\.invitedUids \|\| \[\]\)\.includes\(uid\)\) \{\s*throw new HttpsError\("permission-denied", "not_invited"\)/);
  // rooms opened before the fix get the code moved off the room doc
  assert.match(fns, /batch\.update\(roomRef, \{code: admin\.firestore\.FieldValue\.delete\(\)\}\)/);
  const rules = read("firestore.rules");
  assert.match(rules, /match \/translateRoomPrivate\/\{docId\} \{\s*allow read: if signedIn\(\)\s*&& request\.auth\.uid == resource\.data\.hostUid;\s*allow write: if false;/);
  const app = read("translate-app.js");
  assert.match(app, /collection\("translateRoomPrivate"\)\.doc\("host"\)/);
});

// ---------------------------------------------------------------- s3.4.031 review fixes

test("a join code is released only by the room it still points at", () => {
  assert.equal(tr.codeBelongsTo({roomId: "roomA"}, "roomA"), true);
  assert.equal(tr.codeBelongsTo({roomId: "roomB"}, "roomA"), false, "code reused by a newer room must survive");
  assert.equal(tr.codeBelongsTo(null, "roomA"), false);
  assert.equal(tr.codeBelongsTo({roomId: "roomA"}, ""), false);
});

test("ending or leaving a room never deletes a join code blindly", () => {
  const src = read("functions/translate-functions.js");
  assert.doesNotMatch(src, /collection\(tr\.CODES\)\.doc\(room\.code\)\.delete/);
  assert.equal((src.match(/releaseCode\(await roomCode\(ref, room\), ref\.id\)/g) || []).length, 2, "the code comes from the host-only doc (#242)");
});

test("creating and joining rooms are throttled (no fast code guessing)", () => {
  const src = read("functions/translate-functions.js");
  for (const name of ["createTranslateRoom", "joinTranslateRoom"]) {
    const start = src.indexOf(`exports.${name}`);
    const body = src.slice(start, src.indexOf("\nexports.", start + 10));
    assert.match(body, /consumeThrottle\(uid, nowMs, ROOM_BUCKET\)/, `${name} must consume the room throttle`);
  }
});

test("invite text is honest about storage", () => {
  const body = tr.inviteBody("Ana <b>");
  assert.match(body, /^Ana b invited you/);
  assert.match(body, /Audio is never recorded/);
  assert.match(body, /deleted after 24 hours/);
  assert.doesNotMatch(body, /Nothing is recorded/);
  assert.match(tr.inviteBody(""), /^A Mingl friend invited/);
});

test("turns: rules limit reads to the member's join time and the page subscribes from the server join time", () => {
  const rules = read("firestore.rules");
  assert.match(rules, /resource\.data\.createdAtMs >= get\(\/databases\/\$\(database\)\/documents\/translateRooms\/\$\(roomId\)\)\.data\.members\[request\.auth\.uid\]\.get\('joinedAtMs', 0\)/);
  const app = read("translate-app.js");
  assert.doesNotMatch(app, /joinedAtMs = Date\.now\(\)/, "no phone-clock join time");
  assert.match(app, /room\.joinedAtMs = serverJoinedAt\(first\.data\(\)\)/);
});

test("#248 fix: older member rows keep reading turns; rooms have their own limit", () => {
  const rules = read("firestore.rules");
  assert.match(rules, /\.members\[request\.auth\.uid\]\.get\('joinedAtMs', 0\)/);
  const fns = read("functions/translate-functions.js");
  assert.match(fns, /const ROOM_BUCKET = \{suffix: "_rooms", limit: 30, error: "room_busy"\}/);
  assert.equal((fns.match(/consumeThrottle\(uid, nowMs, ROOM_BUCKET\)/g) || []).length, 2, "create and join use the room bucket");
  assert.match(read("translate-app.js"), /room_busy: t\("translate\.err\.roomBusy"/);
});

test("#252 review: the page lets pre-s3.4.031 members back in, like the rules", () => {
  const app = read("translate-app.js");
  assert.match(app, /if \(!row \|\| !\(data\?\.memberUids \|\| \[\]\)\.includes\(user\.uid\)\) return -1;/);
  assert.match(app, /if \(room\.joinedAtMs < 0\) throw new Error\("not_a_member"\)/);
});
