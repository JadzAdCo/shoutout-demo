"use strict";
/* Outfits stage 2 (ADR 0026): the voice start picks the outfit's avatar, and the browser swaps outfits after a turn. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const face = require("./botdee-face-core");

const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

test("the clone token uses the outfit's avatar, and the payload names the outfit", () => {
  const s = face.normalizeFaceSettings({avatarId: "11111111-1111-4111-8111-111111111111"});
  const body = JSON.parse(face.anamCloneTokenRequest({apiKey: "k", settings: {...s, avatarId: "22222222-2222-4222-8222-222222222222"}}).init.body);
  assert.equal(body.personaConfig.avatarId, "22222222-2222-4222-8222-222222222222");
  assert.equal(face.cloneClientPayload({settings: s, mode: "private", outfit: "pajamas"}).outfit, "pajamas");
  assert.equal(face.cloneClientPayload({settings: s, mode: "private"}).outfit, "");
});

test("startBotDeeCloneVoice: outfit failure never blocks the voice; hour and date are not stored", () => {
  const src = read("functions/botdee-face-functions.js");
  assert.match(src, /async function outfitForSession/);
  assert.match(src, /catch \(err\) \{\s*console\.warn\("BOT DEE outfit not applied/);
  assert.match(src, /anamCloneTokenRequest\(\{apiKey: anamKey, settings: tokenSettings\}\)/);
  // the session row written after the token holds no clock, words or outfit
  const row = src.slice(src.indexOf("exports.startBotDeeCloneVoice"));
  assert.doesNotMatch(row.slice(row.indexOf(".set({")), /localHour|localMonthDay/);
});

function harness({chooseReplies, failStart = 0, unappliedStart = 0, blankFirst = false}) {
  const calls = {start: [], choose: [], talk: [], anamTokens: []};
  const listeners = [];
  let clients = 0;
  const timers = [];
  const sandbox = {
    console,
    Date,
    Promise,
    setTimeout: (fn, ms) => (ms >= 8000 ? 0 : setImmediate(fn)),
    clearTimeout: () => {},
    firebase: {app: () => ({functions: () => ({httpsCallable: name => async data => {
      if (name === "startBotDeeCloneVoice") {
        calls.start.push(data);
        if (calls.start.length === failStart) throw new Error("avatar_unavailable");
        let outfit = data.outfit || "default";
        if (blankFirst && calls.start.length === 1) outfit = ""; // the server opened with the default face
        if (calls.start.length === unappliedStart) outfit = ""; // the server could not apply the outfit and fell back to the default face
        return {data: {anamSessionToken: `tok_${calls.start.length}`, voiceSessionId: "vs_1", outfit}};
      }
      calls.choose.push(data);
      return {data: chooseReplies.shift() || {ok: true, outfit: data.current, changed: false, line: ""}};
    }})})},
    FLOQRBotDeeFace: {loadSdk: async () => ({
      AnamEvent: {MESSAGE_HISTORY_UPDATED: "mh", CONNECTION_CLOSED: "cc"},
      createClient: token => {
        clients += 1;
        const mine = {token, handlers: {}};
        listeners.push(mine);
        calls.anamTokens.push(token);
        return {
          addListener: (ev, fn) => { mine.handlers[ev] = fn; },
          streamToVideoElement: async () => {},
          stopStreaming: async () => {},
          createTalkMessageStream: () => ({streamMessageChunk: async text => { calls.talk.push(text); }})
        };
      }
    })},
    FLOQRBotDeeChat: {askFromVoice: async () => ({reply: "Sure thing.", voiceAction: null})}
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-clone-voice.js"), sandbox);
  return {api: sandbox.FLOQRBotDeeCloneVoice, calls, listeners};
}

const tick = () => new Promise(resolve => setImmediate(resolve));
async function until(cond) {
  for (let i = 0; i < 200 && !cond(); i += 1) await tick();
}

test("a change from the brain: BOT DEE says the line, then reconnects with the new outfit", async () => {
  const {api, calls, listeners} = harness({chooseReplies: [{ok: true, outfit: "african", changed: true, line: "Excuse me one moment."}]});
  await api.start({mode: "private", hooks: {}});
  assert.equal(calls.start[0].outfit, undefined, "first connect asks the server to pick");
  assert.ok(Number.isInteger(calls.start[0].localHour));
  assert.match(calls.start[0].localMonthDay, /^\d\d-\d\d$/);
  listeners[0].handlers.mh([{role: "user", content: "How far, my guy?"}]);
  await until(() => calls.start.length === 2);
  assert.equal(calls.choose.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(calls.choose[0].texts)), ["How far, my guy?"]);
  assert.equal(calls.choose[0].current, "default");
  assert.ok(calls.talk.includes("Excuse me one moment."), "the change line is spoken");
  assert.equal(calls.start[1].outfit, "african", "the reconnect asks for the new outfit");
  assert.equal(api.phase(), "live");
  await api.stop();
});

test("no change: no reconnect; a failed outfit call never breaks the turn", async () => {
  const {api, calls, listeners} = harness({chooseReplies: [{ok: true, outfit: "default", changed: false, line: ""}]});
  await api.start({mode: "private", hooks: {}});
  listeners[0].handlers.mh([{role: "user", content: "hello there"}]);
  await until(() => calls.choose.length === 1);
  await tick();
  assert.equal(calls.start.length, 1);
  assert.equal(api.phase(), "live");
  await api.stop();
});

test("a swap that cannot connect goes back to the outfit that worked", async () => {
  const {api, calls, listeners} = harness({chooseReplies: [{ok: true, outfit: "pajamas", changed: true, line: ""}], failStart: 2});
  await api.start({mode: "private", hooks: {}});
  listeners[0].handlers.mh([{role: "user", content: "good night"}]);
  await until(() => calls.start.length >= 3);
  assert.equal(calls.start[1].outfit, "pajamas");
  assert.equal(calls.start[2].outfit, "default", "falls back to the outfit that worked");
  await until(() => api.phase() === "live");
  assert.equal(api.phase(), "live");
  await api.stop();
});

test("source: Room chats never swap, and the module keeps nothing about the patron", () => {
  const src = read("botdee-clone-voice.js");
  assert.match(src, /state\.mode === "room"\) return;/);
  assert.match(src, /state\.recent = \[\];/);
  assert.doesNotMatch(src, /localStorage|sessionStorage/);
});

test("Bugbot on #364: a swap the server could not apply (default face returned) is rolled back, not stored", async () => {
  const {api, calls, listeners} = harness({chooseReplies: [{ok: true, outfit: "african", changed: true, line: ""}], unappliedStart: 2});
  await api.start({mode: "private", hooks: {}});
  listeners[0].handlers.mh([{role: "user", content: "how far"}]);
  await until(() => calls.start.length >= 3);
  assert.equal(calls.start[1].outfit, "african");
  assert.equal(calls.start[2].outfit, "default", "went back to the outfit that worked");
  await until(() => api.phase() === "live");
  assert.equal(api.phase(), "live");
  await api.stop();
});

test("Bugbot on #364: a swap from the default face (empty outfit) also rolls back when it cannot connect", async () => {
  const {api, calls, listeners} = harness({chooseReplies: [{ok: true, outfit: "pajamas", changed: true, line: ""}], blankFirst: true, failStart: 2});
  await api.start({mode: "private", hooks: {}});
  listeners[0].handlers.mh([{role: "user", content: "good night"}]);
  await until(() => calls.start.length >= 3);
  assert.equal(calls.start[1].outfit, "pajamas");
  assert.equal(calls.start[2].outfit, undefined, "back to the default face, which asks the server to pick");
  await until(() => api.phase() === "live");
  assert.equal(api.phase(), "live");
  await api.stop();
});

test("Bugbot on #364: an outfit that failed to connect is not asked for again this session", async () => {
  const again = {ok: true, outfit: "pajamas", changed: true, line: ""};
  const {api, calls, listeners} = harness({chooseReplies: [again, again, again], failStart: 2});
  await api.start({mode: "private", hooks: {}});
  listeners[0].handlers.mh([{role: "user", content: "good night"}]);
  await until(() => calls.start.length >= 3);
  await until(() => api.phase() === "live");
  const startsAfterRollback = calls.start.length;
  const history = [];
  for (let n = 0; n < 2; n += 1) {
    history.push({role: "user", content: "still tired " + n});
    listeners[listeners.length - 1].handlers.mh(history.slice());
    await until(() => calls.choose.length >= 2 + n);
    await tick();
  }
  assert.ok(calls.choose.length >= 3, "the brain was still asked");
  assert.equal(calls.start.length, startsAfterRollback, "but no further swap to the failed outfit");
  await api.stop();
});

test("Bugbot on #364: a rejected outfit avatar never takes the voice down; the server retries with the default face", () => {
  const src = read("functions/botdee-face-functions.js");
  const handler = src.slice(src.indexOf("exports.startBotDeeCloneVoice"));
  assert.match(handler, /anamCloneTokenRequest\(\{apiKey: anamKey, settings: tokenSettings\}\)/);
  assert.match(handler, /outfit = "";\s*try \{\s*anamSessionToken = await postForToken\(face\.anamCloneTokenRequest\(\{apiKey: anamKey, settings\}\)/);
  assert.match(handler, /cloneClientPayload\(\{settings, anamSessionToken, voiceSessionId: session\.id, mode, showFace, outfit\}\)/);
});
