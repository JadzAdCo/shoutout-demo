"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("Resume rows say who is in the room, or that it waits for a friend, and when it started", () => {
  assert.match(src, /translate\.resume\.waiting/);
  assert.match(src, /createdAtMs/);
  assert.match(src, /toLocaleTimeString/);
});

test("the host sees what to do instead of a dead Getting ready button", () => {
  assert.match(src, /isHost \? t\("translate\.r\.inviteFirst"/);
});

test("the QR picture opens the join link", () => {
  assert.match(src, /qr\.onclick = openJoinLink/);
});

test("a join or invite link opened signed out goes to sign-in first", () => {
  assert.match(src, /early\.join \|\| early\.invite\) && global\.FLOQRSessionShell\?\.bind/);
  assert.match(src, /autoRedirect: true/);
});
