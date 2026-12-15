"use strict";
/* BOT DEE must know what Translate is (owner report, 14 Dec 2026): help entries, a product intent and the feature list. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const knowledge = require("./botdee-knowledge-core");

test("help repository explains Translate, the phone-to-phone flow and its privacy", () => {
  const src = read("botdee-help-repository.js");
  for (const id of ["help-translate-overview", "help-translate-phone-to-phone"]) {
    assert.ok(src.includes(`id: "${id}"`), id);
  }
  for (const phrase of ["what is translate", "phone to phone", "share earbuds", "invite a friend translate"]) {
    assert.ok(src.includes(`"${phrase}"`), phrase);
  }
  assert.match(src, /translate\.html", \{from: "botdee"\}/);
  assert.doesNotMatch(src, /translate\.html\?[^"']*v=/);
});

test("the product intent catches natural ways to ask for Translate", () => {
  const src = read("intent-search.js");
  const block = src.slice(src.indexOf('id: "translate"'));
  const list = block.slice(block.indexOf("patterns: ["), block.indexOf("]", block.indexOf("patterns: [")) + 1);
  const patterns = eval(`(${list.replace("patterns:", "")})`);
  for (const text of ["translate", "i need a translator", "interpreter", "talk in another language", "phone to phone chat", "share earbuds", "shared earbuds"]) {
    assert.ok(patterns.some(re => re.test(text)), text);
  }
  assert.doesNotMatch(src, /translate\.html\?[^"']*v=/);
});

test("the built-in FloqR feature list describes Translate", () => {
  const items = knowledge.defaultSource("floqrFeatures");
  const row = items.find(item => item.id === "translate");
  assert.ok(row);
  assert.match(row.helps, /phone to phone/i);
  assert.equal(row.phase, "Beta");
});
