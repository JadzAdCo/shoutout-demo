"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const css = fs.readFileSync(path.join(__dirname, "..", "translate.css"), "utf8");
const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("in the chat the header shows the mode icon, with the name kept for screen readers and as a tooltip", () => {
  assert.match(css, /data-phase="chat"\] #trRoomTitle\{[^}]*font-size:0[^}]*mask:var\(--tr-mask\)/);
  assert.match(src, /trRoomTitle"\)\.className = mode === "meeting" \? "tr-mode-icon-meeting" : "tr-mode-icon-p2p"/);
  assert.match(src, /trRoomTitle"\)\.setAttribute\("aria-label", label\)/);
});
