"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");

const PAGES = {
  "mingl-chat.html": {nameKey: "page.minglChat.title", action: "featureHeader.chat"},
  "rydr.html": {nameKey: "page.rydr.title", action: null},
  "commerce.html": {nameKey: "page.bartr.title", action: "featureHeader.myBartr"},
  "guest-list.html": {nameKey: "pp.gl.guestList", action: null},
  "shoutout-search.html": {nameKey: "nav.shoutout", action: "featureHeader.myShoutouts"},
  "floqcast-search.html": {nameKey: "page.floqcast.title", action: null},
  "sinema.html": {nameKey: "page.sinema.title", action: "featureHeader.myTickets"}
};

function config(html) {
  const match = /<script src="\.\/floqr-feature-header\.js\?v=[^"]+" data-fh='([^']+)'><\/script>/.exec(html);
  assert.ok(match, "feature header script tag present");
  return JSON.parse(match[1]);
}

test("every feature page loads the shared header with its own name", () => {
  for (const [file, want] of Object.entries(PAGES)) {
    const html = read(file);
    assert.match(html, /floqr-feature-header\.css\?v=/, `${file} css`);
    const cfg = config(html);
    assert.equal(cfg.nameKey, want.nameKey, file);
    assert.ok(cfg.name, `${file} has a fallback name`);
    assert.ok(html.indexOf("floqr-feature-header.js") > html.indexOf("</main>"), `${file}: script after main`);
  }
});

test("a page has at most one action and only to a screen that exists", () => {
  for (const [file, want] of Object.entries(PAGES)) {
    const cfg = config(read(file));
    if (!want.action) { assert.equal(cfg.action, undefined, file); continue; }
    assert.equal(cfg.action.key, want.action, file);
    const href = cfg.action.href;
    if (href.startsWith("#")) assert.match(read(file), new RegExp(`id="${href.slice(1)}"`), `${file} anchor`);
    else assert.ok(fs.existsSync(path.join(root, href.slice(2).split("?")[0])), `${file} target`);
  }
});

test("the shared header keeps the page's own Back button and has no second action or logo", () => {
  const js = read("floqr-feature-header.js");
  assert.match(js, /getElementById\("floqrGlobalBack"\)/);
  assert.match(js, /left\.appendChild\(back\)/);
  assert.equal((js.match(/floqr-fh-action-link/g) || []).length, 1);
  const css = read("floqr-feature-header.css");
  assert.match(css, /grid-template-columns:1fr auto 1fr/);
  assert.match(css, /min-height:56px/);
  assert.doesNotMatch(css, /beta/i);
});

test("the action labels exist in all 11 languages", () => {
  const i18n = read("floqr-i18n.js");
  for (const key of ["featureHeader.chat", "featureHeader.myBartr", "featureHeader.myShoutouts", "featureHeader.myTickets"]) {
    assert.equal((i18n.match(new RegExp(`"${key}":`, "g")) || []).length, 11, key);
  }
});
