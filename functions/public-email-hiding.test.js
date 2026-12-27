"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.join(__dirname, "..");
const AT = String.fromCharCode(64);

test("no page or script the site serves holds a public FLOQR address in one piece", () => {
  const found = fs.readdirSync(ROOT).filter(name => /\.(html|js)$/.test(name))
    .filter(name => new RegExp(`(sales|feedback|privacy|support)${AT}(floqr\\.app|floqmedia\\.com)`, "i").test(fs.readFileSync(path.join(ROOT, name), "utf8")));
  assert.deepEqual(found, []);
});

test("every page with a hidden address loads the script that fills it in", () => {
  for (const name of fs.readdirSync(ROOT).filter(file => file.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(ROOT, name), "utf8");
    if (/data-mail=|\{mail:/.test(html)) assert.match(html, /src="\.\/floqr-i18n\.js/, name);
  }
});
