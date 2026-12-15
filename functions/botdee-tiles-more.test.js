/* BOT DEE face and patron camera: same tile size, captions behind one "…more" link. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("one wrapper holds both tiles and exactly one more link (no repeated command)", () => {
  const html = read("botdee.html");
  assert.equal((html.match(/id="botDeeTilesMoreBtn"/g) || []).length, 1);
  const wrap = html.slice(html.indexOf('id="botDeeTiles"'), html.indexOf('id="botDeeTranscript"'));
  assert.match(wrap, /id="botDeeFace"/);
  assert.match(wrap, /id="botDeeCameraDock"/);
  assert.match(wrap, /id="botDeeTilesMoreBtn"/);
  assert.match(wrap, /aria-expanded="false"/);
});

test("both tiles use the same size variable and are square", () => {
  const css = read("bot-dee-chat.css");
  assert.match(css, /--botdee-tile: min\(190px, 44vw\)/);
  const sized = css.match(/width: var\(--botdee-tile\)/g) || [];
  assert.ok(sized.length >= 2, "face and camera dock both take --botdee-tile");
  assert.match(css, /\.botdee-tiles \.botdee-camera-preview \{[^}]*aspect-ratio: 1 \/ 1/);
});

test("captions hide only inside the tiles wrapper; the AI badge and the pop-out caption stay visible", () => {
  const css = read("bot-dee-chat.css");
  const rule = css.match(/\.botdee-tiles:not\(\[data-more="open"\]\)[^{]*\{[^}]*\}/g).join("\n");
  assert.match(rule, /botdee-face-caption/);
  assert.match(rule, /botdee-camera-note/);
  assert.doesNotMatch(rule, /botdee-face-badge/);
  assert.match(rule, /data-face-mode="room"/, "room-mode face keeps its caption rules");
  assert.doesNotMatch(read("botdee-smartview.css").match(/session-popout-stage > \.botdee-face \.botdee-face-caption \{[^}]*\}/)[0], /display:\s*none/);
});

test("the more link toggles state, aria and its own translated label", () => {
  const js = read("botdee-face.js");
  assert.match(js, /function bindMore\(\)/);
  assert.match(js, /box\.dataset\.more = open \? "open" : "closed"/);
  assert.match(js, /setAttribute\("aria-expanded"/);
  assert.match(js, /botdee\.tiles\.less/);
  assert.match(js, /bindMore\(\);\n\s*const panel = byId\("botDeeFace"\)/);
});

test("more and less are translated in all 11 languages", () => {
  const src = read("floqr-i18n.js");
  assert.equal((src.match(/"botdee\.tiles\.more":/g) || []).length, 11);
  assert.equal((src.match(/"botdee\.tiles\.less":/g) || []).length, 11);
});
