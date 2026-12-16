"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("messages already in a chat when it opens are shown but not spoken", () => {
  assert.match(src, /let historyLoaded = false;/);
  assert.match(src, /\.onSnapshot\(\{\s*includeMetadataChanges:\s*true\s*\},\s*snap\s*=>/);
  assert.match(src, /const history = !historyLoaded;\s*if \(!snap\.metadata\.fromCache\) historyLoaded = true;/);
  assert.match(src, /onTurn\(ch\.doc\.data\(\), !history\);/);
  assert.match(src, /function onTurn\(turn, speak = true\)/);
  assert.match(src, /if \(speak && !mine && room\.out !== "text"\) \{\s*room\.queue\.push/);
});
