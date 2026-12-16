"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "translate-app.js"), "utf8");

test("a typed chat message can't be sent twice while the first is still being translated", () => {
  const at = src.indexOf('$("trTextForm").addEventListener("submit"');
  assert.ok(at > 0, "room text form handler exists");
  const body = src.slice(at, at + 1200);
  assert.match(body, /if \(textSending\) return;/);
  assert.match(body, /send\.disabled = true;/);
  assert.match(body, /input\.value = "";[\s\S]*await sendRoomText\(value\)/); // cleared before the slow call
  assert.match(body, /finally \{[\s\S]*textSending = false;[\s\S]*send\.disabled = false;/);
});
