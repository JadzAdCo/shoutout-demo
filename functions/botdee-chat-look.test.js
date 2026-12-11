/* BOT DEE chat look (s3.4.025, owner design approved Dec 11 2026 on the "BOT DEE chat bubbles and composer
   proposal" canvas): square corners, 4 px side bars and protruding wedges, ~2 mm wider bubbles each side,
   one-row header, status toast, one-line growing composer on one axis. */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");
const css = read("bot-dee-chat.css");
const block = selector => {
  const i = css.indexOf(`${selector} {`);
  assert.ok(i >= 0, `missing ${selector}`);
  return css.slice(i, css.indexOf("}", i));
};

function loadComposer() {
  const sandbox = {window: {}};
  vm.createContext(sandbox);
  vm.runInContext(read("botdee-composer.js"), sandbox);
  return sandbox.window.FLOQRBotDeeComposer;
}

test("bubbles: patron square bottom-right + right bar; BOT DEE square top-left + left bar; cyan wedges", () => {
  const user = block(".botdee-bubble-user");
  assert.match(user, /border-right: 4px solid #00d4fe;/);
  assert.match(user, /border-radius: 14px 14px 0 14px;/);
  const userTail = block(".botdee-bubble-user::after");
  assert.match(userTail, /bottom: -1px;/);
  assert.match(userTail, /background: #00d4fe;/);
  const bot = block(".botdee-bubble-bot");
  assert.match(bot, /border-left: 4px solid #00d4fe;/);
  assert.match(bot, /border-radius: 0 14px 14px 14px;/);
  assert.doesNotMatch(bot, /box-shadow: inset/, "the old 3 px inset bar is replaced by a real 4 px border");
  const tail = block(".botdee-bubble-tail");
  assert.match(tail, /top: -1px;/);
  assert.match(tail, /background: #00d4fe;/);
  assert.match(css, /\[dir="rtl"\] \.botdee-bubble-user \{[^}]*border-left: 4px solid #00d4fe;/);
  assert.match(css, /\[dir="rtl"\] \.botdee-bubble-bot \{[^}]*border-right: 4px solid #00d4fe;/);
});

test("bubbles: 4 mm wider in total, split across both, main chat only", () => {
  assert.match(block(".botdee-shell > .botdee-chat-page > .botdee-transcript"), /margin-inline: -10px;/);
  assert.match(block(".botdee-shell > .botdee-chat-page > .botdee-transcript .botdee-bubble-bot"), /margin-inline-start: 13px;/);
  assert.match(block(".botdee-shell > .botdee-chat-page > .botdee-transcript .botdee-bubble-user"), /margin-inline-end: 6px;/);
});

test("header: Back is a round arrow in the title row; bottom space is the safe area only", () => {
  const back = block(".botdee-shell > #floqrGlobalBack.global-back-btn");
  assert.match(back, /position: absolute;/);
  assert.match(back, /width: 44px !important;/);
  assert.match(back, /font-size: 0 !important;/);
  assert.match(css, /#floqrGlobalBack:not\(\[hidden\]\)\) \.botdee-chat-header-main \{\n  padding-inline-start: 54px;/);
  assert.match(block(".botdee-shell"), /padding: 8px 14px calc\(4px \+ env\(safe-area-inset-bottom, 0px\) \+ var\(--botdee-kb, 0px\)\);/);
});

test("composer: one row on one axis, one line that grows to 5", () => {
  const form = block(".botdee-chat-form");
  assert.match(form, /display: flex;/);
  assert.match(form, /align-items: flex-end;/);
  const area = block(".botdee-chat-form textarea");
  assert.match(area, /height: 44px;/);
  assert.match(area, /resize: none;/);
  assert.match(area, /font-size: 16px;/);
  assert.match(block(".botdee-chat-form .botdee-chat-send"), /width: auto !important;/);
  assert.match(read("botdee.html"), /<textarea id="botDeeChatInput" rows="1"/);
  assert.match(read("botdee.html"), /<script src="\.\/bot-dee-chat\.js\?v=[^"]+"><\/script>\n<script src="\.\/botdee-composer\.js\?v=/);
  const c = loadComposer();
  assert.deepEqual({...c.fitHeight(10, 22, 24)}, {height: 46, scrolls: false}, "never below one line");
  assert.deepEqual({...c.fitHeight(90, 22, 24)}, {height: 90, scrolls: false});
  assert.deepEqual({...c.fitHeight(400, 22, 24)}, {height: 134, scrolls: true}, "5 lines, then scroll");
});

test("status toast: status line kept for screen readers, toast fades, blocked mic/camera stay", () => {
  assert.match(block(".botdee-chat-status.is-toasted"), /clip-path: inset\(50%\);/);
  assert.match(block(".botdee-toast"), /bottom: calc\(100% \+ 8px\);/);
  assert.match(block(".botdee-toast.is-fading"), /opacity: 0;/);
  const js = read("botdee-composer.js");
  assert.match(js, /const TOAST_MS = 4000;/);
  assert.match(js, /setAttribute\("aria-hidden", "true"\)/);
  const c = loadComposer();
  assert.equal(c.isSticky("Microphone access is blocked. Allow it in your browser settings.", []), true);
  assert.equal(c.isSticky("Mikrofon blockiert", ["Mikrofon blockiert"]), true, "translated text via i18n");
  assert.equal(c.isSticky("Voice turned off after 1 minute of silence. Tap the mic to talk again.", []), false);
  assert.equal(c.isSticky("", []), false);
});
