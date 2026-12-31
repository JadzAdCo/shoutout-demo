/* Mingl calls for two (s3.7.018, ADR 0070): the rules, the callables against an in-memory Firestore, and the key both phones make. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {store} = require("./test-support/memory-firestore");
const core = require("./mingl-calls-core");
process.env.LIVEKIT_ENV = "LIVEKIT_URL=wss://calls.example.test\nLIVEKIT_API_KEY=testkey\nLIVEKIT_API_SECRET=" + "s".repeat(40);
const fns = require("./mingl-calls-functions");

const ROOM = "mingl_ana_don";
const run = (name, uid, data = {}) => fns[name].run({data, auth: uid ? {uid, token: {email: `${uid}@example.com`, email_verified: true}} : undefined, rawRequest: {headers: {}}});
const refused = (promise, message) => assert.rejects(promise, error => { assert.equal(error.message, message); return true; });
const claims = pass => JSON.parse(Buffer.from(pass.split(".")[1], "base64url"));
const rows = name => [...store.keys()].filter(k => k.startsWith(`${name}/`)).map(k => store.get(k));
const edit = (key, more) => store.set(key, {...store.get(key), ...more});
const asked = [];
let n = 0;
const newCall = () => `call-number-${String(++n).padStart(6, "0")}`;
const start = (uid = "don", more = {}) => run("startMinglCall", uid, {roomId: ROOM, callId: newCall(), video: true, epoch: 3, ...more});

test.beforeEach(() => {
  store.clear();
  asked.length = 0;
  globalThis.fetch = async (url, options) => { asked.push({url, room: JSON.parse(options.body).room, claims: claims(options.headers.Authorization)}); return {ok: true, status: 200}; };
  store.set("featureServices/minglCalls", {featureKey: "minglCalls", IsFeatureEnabled: 1, IsTestFeature: 1});
  for (const uid of ["ana", "don", "eve"]) {
    store.set(`users/${uid}`, {displayName: uid, residenceCountry: "US", ageBand: "18+", ageYears: 25, ageBandSetAtMs: Date.now()});
    store.set(`betaTesters/${uid}`, {IsBetaTester: 1, status: "active", features: {minglCalls: 1}});
  }
  store.set("minglConnections/ana_don", {connectionId: "ana_don", participants: ["ana", "don"], status: "mutual"});
  store.set(`chatRooms/${ROOM}`, {type: "mingl", connectionId: "ana_don", participants: ["ana", "don"], status: "open", private: {sinceMs: 1}});
});

test("the call server's three lines, however they were pasted", () => {
  const secret = "x".repeat(43);
  const want = {url: "wss://a.livekit.cloud", key: "APIabc", secret};
  assert.deepEqual(core.readServer(`LIVEKIT_URL=wss://a.livekit.cloud/\nLIVEKIT_API_KEY=APIabc\nLIVEKIT_API_SECRET=${secret}\n`), want);
  assert.deepEqual(core.readServer(`export LIVEKIT_URL="wss://a.livekit.cloud"\r\nexport LIVEKIT_API_KEY="APIabc"\r\nexport LIVEKIT_API_SECRET="${secret}"`), want);
  assert.deepEqual(core.readServer(`"LIVEKIT_URL=wss://a.livekit.cloud\nLIVEKIT_API_KEY=APIabc\nLIVEKIT_API_SECRET=${secret}"`), want);
  for (const bad of ["", "stand-in", "not-configured", `LIVEKIT_URL=http://a.test\nLIVEKIT_API_KEY=k\nLIVEKIT_API_SECRET=${secret}`, "LIVEKIT_URL=wss://a.test\nLIVEKIT_API_KEY=k\nLIVEKIT_API_SECRET=short"]) assert.equal(core.readServer(bad), null);
});

test("a call rings, is answered, and leaves one line and no names", async () => {
  const made = await start();
  assert.equal(made.url, "wss://calls.example.test");
  assert.equal(store.get("minglCallLines/ana").callId, made.callId);
  const got = await run("answerMinglCall", "ana", {callId: made.callId, accept: true, epoch: 4});
  const [one, two] = [claims(made.pass), claims(got.pass)];
  assert.equal(one.video.room, two.video.room);
  assert.notEqual(one.sub, two.sub);
  assert.equal(one.video.canPublishData, false);
  assert.ok(one.exp - one.nbf <= core.PASS_S + 10);
  assert.ok(!/ana|don|mingl/i.test(JSON.stringify([one, two])), "nothing about the people goes to the call server");
  const [body, signature] = [made.pass.split(".").slice(0, 2).join("."), made.pass.split(".")[2]];
  assert.equal(signature, crypto.createHmac("sha256", "s".repeat(40)).update(body).digest("base64url"));
  const call = store.get(`minglCalls/${made.callId}`);
  assert.equal(call.state, "active");
  assert.equal(call.epoch, 4, "both use the newer key");
  edit(`minglCalls/${made.callId}`, {answeredAtMs: Date.now() - 65000});
  await run("endMinglCall", "don", {callId: made.callId});
  await run("endMinglCall", "ana", {callId: made.callId});
  assert.equal(rows("minglCallLines").length, 0);
  const said = rows("chatMessages");
  assert.equal(said.length, 1);
  assert.deepEqual([said[0].systemKey, said[0].systemTime, said[0].senderUid], ["mm.callVideoDone", "1:05", "system"]);
  assert.equal(rows("inboxNotifications").length, 0);
  assert.deepEqual(asked.map(a => [a.url, a.room, a.claims.video.roomCreate]), [["https://calls.example.test/twirp/livekit.RoomService/DeleteRoom", call.server, true]]);
});

test("only matches in an open, private chat; signed in, with the feature, 18+", async () => {
  await assert.rejects(start(""), {code: "unauthenticated"});
  await refused(start("eve"), "chat_not_found");
  await refused(start("don", {roomId: "group_1"}), "chat_not_found");
  await refused(start("don", {callId: "short"}), "bad_request");
  await refused(start("don", {epoch: -1}), "bad_request");
  edit(`chatRooms/${ROOM}`, {private: null});
  await refused(start(), "call_needs_private");
  edit(`chatRooms/${ROOM}`, {private: {sinceMs: 1}, status: "closed"});
  await refused(start(), "chat_closed");
  edit(`chatRooms/${ROOM}`, {status: "open"});
  store.set("users/don", {displayName: "don", residenceCountry: "US"});
  await refused(start(), "age_required");
  edit("featureServices/minglCalls", {IsFeatureEnabled: 0});
  await assert.rejects(start("ana"), {code: "failed-precondition"});
  assert.equal(rows("minglCalls").length, 0);
});

test("Europe and the UAE wait, whichever of the two lives there", async () => {
  for (const [uid, country] of [["ana", "DE"], ["don", "FR"], ["ana", "GB"], ["ana", "AE"], ["don", "AE"]]) {
    edit(`users/${uid}`, {residenceCountry: country});
    await refused(start(), "country");
    edit(`users/${uid}`, {residenceCountry: "US"});
  }
});

test("one call per person", async () => {
  store.set("chatRooms/mingl_ana_eve", {type: "mingl", participants: ["ana", "eve"], status: "open", private: {sinceMs: 1}});
  store.set("minglConnections/ana_eve", {connectionId: "ana_eve", participants: ["ana", "eve"], status: "mutual"});
  const first = await start();
  await refused(start("don"), "in_a_call");
  await refused(start("ana"), "call_waiting");
  await refused(start("eve", {roomId: "mingl_ana_eve"}), "line_busy");
  await refused(run("answerMinglCall", "don", {callId: first.callId, accept: true, epoch: 1}), "own_call");
  await refused(run("answerMinglCall", "eve", {callId: first.callId, accept: true, epoch: 1}), "call_not_found");
  await refused(run("endMinglCall", "eve", {callId: first.callId}), "call_not_found");
  await run("answerMinglCall", "ana", {callId: first.callId, accept: true, epoch: 1});
  await refused(run("answerMinglCall", "ana", {callId: first.callId, accept: true, epoch: 1}), "answered_elsewhere");
  // Both phones went away without a word: the line is free again.
  edit(`minglCalls/${first.callId}`, {aliveUntilMs: Date.now() - 1});
  const next = await start("eve", {roomId: "mingl_ana_eve"});
  assert.equal(store.get("minglCallLines/ana").callId, next.callId);
  // Ending the old one leaves the new one alone.
  await run("endMinglCall", "don", {callId: first.callId});
  assert.equal(store.get("minglCallLines/ana").callId, next.callId);
});

test("a decline looks like no answer; a missed call is noted", async () => {
  const declined = await start();
  await run("answerMinglCall", "ana", {callId: declined.callId, accept: false});
  assert.equal(store.get(`minglCalls/${declined.callId}`).endReason, "not_answered");
  assert.equal(rows("inboxNotifications").length, 0);
  const missed = await start("don", {video: false});
  await run("endMinglCall", "don", {callId: missed.callId});
  assert.equal(store.get(`minglCalls/${missed.callId}`).endReason, "not_answered");
  assert.deepEqual(rows("chatMessages").map(m => m.systemKey), ["mm.callVideoMissed", "mm.callAudioMissed"]);
  const [note] = rows("inboxNotifications");
  assert.deepEqual([note.recipientUid, note.type], ["ana", "minglMissedCall"]);
  assert.ok(!/don/i.test(note.title + note.body), "no name in the note");
  const late = await start();
  edit(`minglCalls/${late.callId}`, {ringUntilMs: Date.now() - 1});
  await refused(run("answerMinglCall", "ana", {callId: late.callId, accept: true, epoch: 1}), "call_over");
});

test("still there: keeps the line, follows a newer key, and ends after an UnMingl or two hours", async () => {
  const one = await start();
  assert.equal((await run("minglCallAlive", "don", {callId: one.callId, epoch: 3})).state, "ringing");
  await run("answerMinglCall", "ana", {callId: one.callId, accept: true, epoch: 3});
  edit(`minglCalls/${one.callId}`, {aliveUntilMs: Date.now() + 1000});
  await run("minglCallAlive", "ana", {callId: one.callId, epoch: 5});
  await run("minglCallAlive", "don", {callId: one.callId, epoch: 4});
  assert.equal(store.get(`minglCalls/${one.callId}`).epoch, 5);
  assert.ok(store.get(`minglCalls/${one.callId}`).aliveUntilMs > Date.now() + 60000);
  edit(`chatRooms/${ROOM}`, {status: "closed"});
  assert.equal((await run("minglCallAlive", "don", {callId: one.callId, epoch: 5})).state, "ended");
  assert.equal(asked.length, 1, "both phones are put out of the call");
  assert.equal(rows("chatMessages").length, 0, "nothing more is written in a closed chat");
  edit(`chatRooms/${ROOM}`, {status: "open"});
  const two = await start();
  await run("answerMinglCall", "ana", {callId: two.callId, accept: true, epoch: 3});
  edit(`minglCalls/${two.callId}`, {answeredAtMs: Date.now() - core.MAX_CALL_MS - 1});
  assert.equal((await run("minglCallAlive", "don", {callId: two.callId, epoch: 3})).state, "ended");
});

test("a call can be ended after the feature was switched off", async () => {
  const one = await start();
  edit("featureServices/minglCalls", {IsFeatureEnabled: 0});
  assert.equal((await run("endMinglCall", "ana", {callId: one.callId})).state, "ended");
});

test("not set up, and too many calls", async () => {
  const kept = process.env.LIVEKIT_ENV;
  process.env.LIVEKIT_ENV = "stand-in";
  await refused(start(), "calls_not_set_up");
  process.env.LIVEKIT_ENV = kept;
  for (let i = 0; i < core.LIMITS.call.max; i++) await run("endMinglCall", "don", {callId: (await start()).callId});
  await refused(start(), "too_many_tries");
});

test("every record expires; export and deletion", async () => {
  const one = await start();
  await run("answerMinglCall", "ana", {callId: one.callId, accept: true, epoch: 3});
  for (const row of [...rows("minglCalls"), ...rows("minglCallLines"), ...rows("minglThrottle")]) assert.ok(row.expireAt.toMillis() <= Date.now() + core.KEEP_MS);
  const {exportCalls, eraseCalls} = fns.__minglCallHelpers;
  const out = await exportCalls("ana");
  assert.equal(out.callsOfTheLastDay.length, 1);
  assert.equal(out.callsOfTheLastDay[0].youCalled, false);
  assert.ok(!JSON.stringify(out).includes("don"), "the other person's account stays out");
  await eraseCalls("don");
  assert.deepEqual([rows("minglCalls").length, rows("minglCallLines").length, rows("minglThrottle").length], [0, 0, 0]);
  assert.equal(asked.length, 1);
});
