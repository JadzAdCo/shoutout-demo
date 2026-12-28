"use strict";

/* s3.4.013 — VIP reserV card UX from the owner's Dec 10 review: quiet selections, one summary line,
   Hold it only when night + table + party are set, and a Section / Full floor plan toggle. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

function loadSmartView() {
  const {createContext, runInContext} = require("vm");
  const ctx = createContext({window: {}, document: null, console, URL, URLSearchParams,
    location: {href: "https://jadzadco.github.io/shoutout-demo/botdee.html", origin: "https://jadzadco.github.io", pathname: "/shoutout-demo/botdee.html"}});
  ctx.window = ctx;
  ctx.global = ctx;
  ctx.FLOQRI18n = {t: (key, fallback) => fallback || key};
  runInContext(read("botdee-smartview.js"), ctx);
  return ctx.FLOQRBotDeeSmartView;
}

const vip = extra => Object.assign({kind: "botDeeVip", mode: "draft", venueName: "Aurelia", clubLocationId: "temp-democlub-1",
  nights: [{prompt: "Saturday", label: "Sat, Dec 12", selected: true}]}, extra || {});

test("selection chips on the VIP card send quietly", () => {
  const sv = loadSmartView();
  const html = sv.renderVipCard(vip({sectionId: "B1", partySize: 4}));
  const chips = html.match(/<button[^>]*botdee-vip-chip[^>]*>/g) || [];
  assert.ok(chips.length > 0);
  chips.forEach(chip => assert.match(chip, /data-vip-quiet="1"/));
});

test("Hold it stays disabled until night, table and party are set", () => {
  const sv = loadSmartView();
  assert.equal(sv.vipSelectionReady(vip()), false);
  assert.equal(sv.vipSelectionReady(vip({sectionId: "B1"})), false);
  assert.equal(sv.vipSelectionReady(vip({sectionId: "B1", partySize: 4})), true);
  assert.equal(sv.vipSelectionReady(vip({nights: [], sectionId: "B1", partySize: 4})), false);

  const notReady = sv.renderVipCard(vip({sectionId: "B1"}));
  assert.match(notReady, /data-vip-prompt="hold it" disabled/);
  assert.match(notReady, /data-vip-hold-needs/);
  const ready = sv.renderVipCard(vip({sectionId: "B1", partySize: 4}));
  assert.doesNotMatch(ready, /data-vip-prompt="hold it" disabled/);
  assert.doesNotMatch(ready, /data-vip-hold-needs/);
});

test("one key/value summary once every choice is made", () => {
  const sv = loadSmartView();
  assert.equal(sv.vipSelectionSummary(vip({sectionId: "B1"})), null);
  const summary = sv.vipSelectionSummary(vip({sectionId: "B1", sectionLabel: "Booth B1", partySize: 4}));
  assert.equal(summary.text, "Venue: Aurelia · Night: Sat, Dec 12 · Table: Booth B1 · Party: 4");
  const again = sv.vipSelectionSummary(vip({sectionId: "B1", sectionLabel: "Booth B1", partySize: 4}));
  assert.equal(again.key, summary.key);
  const changed = sv.vipSelectionSummary(vip({sectionId: "B1", sectionLabel: "Booth B1", partySize: 6}));
  assert.notEqual(changed.key, summary.key);
});

test("the VIP view is found inside a reservation room payload", () => {
  const sv = loadSmartView();
  const inner = vip({sectionId: "B1"});
  assert.equal(sv.vipViewFromViews([inner]), inner);
  assert.equal(sv.vipViewFromViews([{kind: "botDeeReservationRoom", vip: inner}]), inner);
  assert.equal(sv.vipViewFromViews([{kind: "botDeeReservationRoom"}]), null);
});

test("chat client hides quiet turns from the transcript, restore and recap", () => {
  const src = read("bot-dee-chat.js");
  assert.match(src, /const quietTurn = !!\(opts && opts\.quiet === true && !voiceTurn\)/);
  assert.match(src, /if \(!quietTurn\) appendBubble\("user", text\)/);
  assert.match(src, /quiet: quietTurn \|\| undefined/);
  assert.match(src, /if \(row\.quiet !== true\) \{\s*appendBubble\(/);
  assert.match(src, /pushHistory\(row\.role, text, row\.quiet === true \? true : undefined\)/);
  assert.match(src, /filter\(row => !\(row && row\.quiet\)\)/);
  // The quiet path still records conversation/thread ids (no early return before them).
  const quietAt = src.indexOf("if (quietVip) {");
  const threadAt = src.indexOf("if (data.threadId) threadId", quietAt);
  assert.ok(quietAt > 0 && threadAt > quietAt);
  assert.doesNotMatch(src.slice(quietAt, threadAt), /return \{reply, quiet: true\}/);
});

test("server keeps the quiet flag on stored turns", () => {
  const core = require("./bot-dee-core.js");
  const out = core.clipStoredTurns([{role: "user", text: "party 4", quiet: true}, {role: "model", text: "Got it."}]);
  assert.equal(out[0].quiet, true);
  assert.equal(out[1].quiet, undefined);
  assert.match(read("functions/bot-dee-functions.js"), /quiet: request\.data\?\.quiet === true/);
  assert.match(read("functions/bot-dee-thread.js"), /if \(options\.quiet === true\) userTurn\.quiet = true;/);
  assert.match(read("functions/bot-dee-thread.js"), /if \(options\.quiet === true\) modelTurn\.quiet = true;/);
});

test("new VIP strings exist in all 11 languages", () => {
  const src = read("floqr-i18n.js");
  ["botdee.vip.holdNeeds", "botdee.vip.mapScope", "botdee.vip.scopeSection", "botdee.vip.scopeFull"].forEach(key => {
    const hits = src.split("\n").filter(line => line.trim().startsWith(`"${key}":`));
    assert.equal(hits.length, 11, key);
  });
});
