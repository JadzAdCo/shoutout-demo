/* Mingl calls, the server's rules: who may be rung, when a line is free, the pass into the call server and the line in the chat.
 * Pure functions only. ADR: docs/adr/0070-mingl-calls.md */
"use strict";

const crypto = require("node:crypto");

const FEATURE_KEY = "minglCalls";
const CALLS = "minglCalls";       // {callId}: one call; the two people may read it, only the server writes
const LINES = "minglCallLines";   // {uid}: the call that rings for, or holds, this person; only they may read it

const RING_MS = 45 * 1000;
const ALIVE_MS = 150 * 1000;      // a line is free again this long after its phone last said it was there
const MAX_CALL_MS = 2 * 60 * 60 * 1000;
const KEEP_MS = 24 * 60 * 60 * 1000;
const PASS_S = 5 * 60;            // long enough to join; the call server renews it while connected
const LIMITS = {call: {max: 30, windowMs: 60 * 60 * 1000}};

/** Internet calling is regulated in the UAE, so calls stay closed there until a local lawyer clears them. */
const CLOSED_COUNTRIES = new Set(["AE"]);
const callsClosedIn = user => CLOSED_COUNTRIES.has(String(user?.residenceCountry || user?.countryCode || "").trim().toUpperCase());

const isId = value => typeof value === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(value);
const newId = () => crypto.randomBytes(18).toString("base64url");
const epochOf = value => (Number.isSafeInteger(value) && value >= 0 ? value : null);

/** Is this call still ringing or going on? */
function live(call, nowMs) {
  if (!call) return false;
  if (call.state === "ringing") return call.ringUntilMs > nowMs;
  return call.state === "active" && call.aliveUntilMs > nowMs && call.answeredAtMs + MAX_CALL_MS > nowMs;
}

/** The text block LiveKit's own page offers to copy: LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET, one on each line. */
function readServer(block) {
  const row = name => (new RegExp(`(?:^|[\\s"'])(?:export\\s+)?${name}\\s*=\\s*["']?([^\\s"']+)`).exec(String(block || "")) || [])[1] || "";
  const url = row("LIVEKIT_URL"), key = row("LIVEKIT_API_KEY"), secret = row("LIVEKIT_API_SECRET");
  if (!/^wss:\/\/[^/]+/.test(url) && !/^ws:\/\/127\.0\.0\.1(:\d+)?$/.test(url)) return null;
  return key && secret.length >= 32 ? {url: url.replace(/\/+$/, ""), key, secret} : null;
}

const part = value => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A signed pass (JWT, HS256) for LiveKit. */
function sign(server, claims, nowMs) {
  const now = Math.floor(nowMs / 1000);
  const body = `${part({alg: "HS256", typ: "JWT"})}.${part({iss: server.key, nbf: now - 10, exp: now + PASS_S, ...claims})}`;
  return `${body}.${crypto.createHmac("sha256", server.secret).update(body).digest("base64url")}`;
}
/** Into one call, as one of its two people. The call server gets a made-up name, never the account or a person's name. */
const joinPass = (server, room, seat, nowMs) => sign(server, {
  sub: seat,
  video: {room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false, canUpdateOwnMetadata: false, canPublishSources: ["camera", "microphone"]},
  roomConfig: {maxParticipants: 2, emptyTimeout: 60, departureTimeout: 20}
}, nowMs);
const closePass = (server, room, nowMs) => sign(server, {sub: "floqr", video: {room, roomCreate: true}}, nowMs);

const length = ms => {
  const s = Math.max(0, Math.round(ms / 1000));
  const two = n => String(n).padStart(2, "0");
  return s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
/** The line both people see in the chat afterwards. */
function chatLine(call, nowMs) {
  if (call.answeredAtMs) {
    const time = length(nowMs - call.answeredAtMs);
    return call.video ? {systemKey: "mm.callVideoDone", systemTime: time, body: `Video call, ${time}`} : {systemKey: "mm.callAudioDone", systemTime: time, body: `Audio call, ${time}`};
  }
  return call.video ? {systemKey: "mm.callVideoMissed", body: "Video call, not answered"} : {systemKey: "mm.callAudioMissed", body: "Audio call, not answered"};
}

module.exports = {
  FEATURE_KEY, CALLS, LINES, RING_MS, ALIVE_MS, MAX_CALL_MS, KEEP_MS, PASS_S, LIMITS,
  callsClosedIn, isId, newId, epochOf, live, readServer, joinPass, closePass, length, chatLine
};
