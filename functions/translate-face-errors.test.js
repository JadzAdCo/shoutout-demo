"use strict";
// s3.6.022: Face to face errors say what went wrong, retry once on the server, and mark the speaker's panel.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const tr = require("./translate-core");

const root = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const server = fs.readFileSync(path.join(__dirname, "translate-functions.js"), "utf8");
const app = root("translate-app.js");
const i18n = root("floqr-i18n.js");

test("withOneRetry runs a failing call once more and reports two attempts", async () => {
  let calls = 0;
  const out = await tr.withOneRetry(async n => { calls += 1; if (n === 1) throw new Error("boom"); return "ok"; });
  assert.deepEqual(out, {value: "ok", attempts: 2});
  assert.equal(calls, 2);
});

test("withOneRetry does not retry a success, a non-retryable error, or a slow first attempt", async () => {
  let calls = 0;
  assert.deepEqual(await tr.withOneRetry(async () => { calls += 1; return 1; }), {value: 1, attempts: 1});
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(tr.withOneRetry(async () => { calls += 1; throw new Error("no"); }, {retryable: () => false}), /no/);
  assert.equal(calls, 1);
  calls = 0;
  let t = 0;
  await assert.rejects(tr.withOneRetry(async () => { calls += 1; t += 30000; throw new Error("slow"); }, {now: () => t}), /slow/);
  assert.equal(calls, 1, "a first attempt that used the time budget is not repeated");
});

test("withOneRetry throws the second error when both attempts fail", async () => {
  await assert.rejects(tr.withOneRetry(async n => { throw new Error(`fail ${n}`); }), /fail 2/);
});

test("askJson retries only model failures, and logs codes and attempt numbers, never content", () => {
  const body = server.slice(server.indexOf("async function askJson("), server.indexOf("// ---------------------------------------------------------------- Mode 1"));
  assert.match(body, /tr\.withOneRetry\(attempt/);
  assert.match(body, /err instanceof HttpsError && err\.code === "unavailable"/);
  assert.match(body, /code: "translate_unavailable", attempt: n/);
  assert.match(body, /code: "translate_unreadable", attempt: n/);
  assert.doesNotMatch(body, /console\.(error|warn|log)\([^)]*(parts|body|transcript|text)\b/);
});

test("every error code the Face to face turn can throw has its own message in the browser", () => {
  const turn = server.slice(server.indexOf("exports.translatePairTurn"), server.indexOf("/** Speech for one earbud."));
  const codes = new Set([...turn.matchAll(/HttpsError\("[a-z-]+", "([a-z_]+)"\)/g)].map(m => m[1]));
  for (const c of ["translate_unavailable", "translate_unreadable", "languages_required", "speaker_required", "duo_only"]) {
    // speaker_required and duo_only cannot come from the screen: they are checked, and fall through to the generic text on purpose.
    if (c === "speaker_required" || c === "duo_only") continue;
    assert.ok(codes.has(c) || server.includes(`"${c}"`), `server never throws ${c}`);
    assert.match(app, new RegExp(`${c}: t\\("translate\\.err\\.`), `translate-app.js has no message for ${c}`);
  }
  for (const c of ["try_again", "text_required"]) assert.match(app, new RegExp(`${c}: t\\("translate\\.err\\.`));
});

test("platform errors (slow call, dropped connection) are not shown as 'went wrong'", () => {
  assert.match(app, /deadline-exceeded[\s\S]{0,120}translate\.err\.slow/);
  assert.match(app, /failed to fetch[\s\S]{0,200}translate\.err\.network/);
  assert.ok(app.indexOf("translate.err.network") < app.indexOf('t("translate.err.generic"', app.indexOf("function errorText")));
});

test("a failed Face to face turn marks the speaker's panel and keeps typed text", () => {
  assert.match(app, /function duoError\(n, err\)[\s\S]{0,200}classList\.add\("tr-err"\)/);
  assert.match(app, /if \(session === duo\.session\) duoError\(n, err\)/);
  assert.match(app, /duoStopMic\(\);\s*duoError\(n, err\)/);
  assert.match(app, /if \(await duoSendText\(n, value\)\) input\.value = ""/, "typed text is only cleared after a success");
  assert.match(root("translate.css"), /\.tr-duo-seat\.tr-err\{box-shadow:/);
});

test("a voice that fails never fails the translation", () => {
  assert.match(server, /try \{ duoOut\.speech = await synthesizeSpeech[\s\S]{0,160}\} catch \(_\) \{ \/\* text only \*\/ \}/);
  const play = app.slice(app.indexOf("async function duoPlay("), app.indexOf("function duoEnd()"));
  assert.match(play, /catch \(_\) \{[\s\S]{0,140}A\(\)\.speak/);
});

test("the five new messages exist in all 11 languages", () => {
  for (const k of ["unavailable", "unreadable", "languages", "network", "slow"]) {
    const n = (i18n.match(new RegExp(`"translate\\.err\\.${k}":`, "g")) || []).length;
    assert.equal(n, 11, `translate.err.${k} in ${n} languages`);
  }
});
