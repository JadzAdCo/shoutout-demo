"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "botdee-smartview.js"), "utf8");

test("no SMART card draws the BOT DEE badge or a SMARTstencil image", () => {
  assert.ok(!/class="botdee-sv-place-chrome"/.test(src), "badge image removed");
  assert.ok(!/class="botdee-sv-place-stencil"/.test(src), "stencil image removed");
});
