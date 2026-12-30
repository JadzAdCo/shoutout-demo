"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadSharedData() {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.runInNewContext(read("shared-data.js"), sandbox, { filename: "shared-data.js" });
  return sandbox;
}

function loadExclusiveMatcher() {
  const app = read("patron-app.js");
  const start = app.indexOf("function normalizeTemplateQuery(");
  const end = app.indexOf("async function startTemplateShoutout(");
  assert.ok(start > 0 && end > start, "template query helpers exist");
  const sandbox = loadSharedData();
  vm.runInNewContext(`${app.slice(start, end)}\nwindow.match = exclusiveTemplateForQuery;`, sandbox);
  return sandbox.match;
}

test("venue-only templates are searchable by name and alias", () => {
  const { SHOUTOUT_TEMPLATES: t } = loadSharedData();
  assert.equal(t.zebbiesFootballTeamIntro.name, "Football Intro");
  assert.ok(t.zebbiesFootballTeamIntro.searchAliases.includes("football intro"));
  assert.ok(t.zebbiesFootballTeamIntro.searchAliases.includes("zebbies all star"));
  assert.ok(t.heistVaultDollars.searchAliases.includes("tengo mucho dolares"));
  const match = loadExclusiveMatcher();
  assert.equal(match("Zebbies All Star")?.id, "zebbiesFootballTeamIntro");
  assert.equal(match("football intro please")?.id, "zebbiesFootballTeamIntro");
  assert.equal(match("Tengo mucho dólares")?.id, "heistVaultDollars");
  assert.equal(match("clubs in Monaco"), null);
});

test("picker shows an Exclusive at {venue} section and Search routes template names", () => {
  const app = read("patron-app.js");
  assert.match(app, /template-section-exclusive/);
  assert.match(app, /tt\("template\.venueExclusive"/);
  assert.match(app, /window\.startTemplateShoutout = startTemplateShoutout/);
  assert.match(app, /exclusiveTemplateForQuery\(q\)/);
  const intents = read("intent-search.js");
  assert.match(intents, /id: "football-intro"[\s\S]*?templateId: "zebbiesFootballTeamIntro"/);
  assert.match(intents, /id: "tengo-muchos-dolares"[\s\S]*?templateId: "heistVaultDollars"/);
});

test("Tengo muchos dólares: words for 5s, then the money splash for 10s, every loop, then the brand slide", () => {
  const { SHOUTOUT_TEMPLATES: t } = loadSharedData();
  for (const id of ["heistVaultDollars", "heistRedLux"]) {
    assert.equal(t[id].moneyRain, true);
    assert.equal(t[id].moneyRainDelaySeconds, 5, `${id} words hold 5s`);
    assert.equal(t[id].moneySplashSeconds, 10, `${id} splash 10s`);
    assert.equal(t[id].messageDurationSeconds, 15, `${id} message phase = words + splash`);
  }
  const display = read("display-app.js");
  assert.match(display, /const MONEY_RAIN_DELAY_SECONDS = 40;/);
  const phase = display.slice(display.indexOf("function scheduleHeistMessageThenBrandSlide"), display.indexOf("function renderHeistIdentityRail"));
  assert.match(phase, /hideHeistBrandSlide\(\);[\s\S]{0,80}?replayMoneyRain\(template\);[\s\S]*?setTimeout/, "splash replays at the start of every message phase");
  const replay = display.slice(display.indexOf("function replayMoneyRain"), display.indexOf("function scheduleMoneyRain"));
  assert.match(replay, /layer\.classList\.remove\("is-blast", "is-flood", "is-stream"\)/);
  assert.doesNotMatch(display, /moneyRainStartMs/, "splash no longer keyed to approvedAt (it used to land after the first brand slide)");
  assert.match(display, /layer\.classList\.add\("is-blast", "is-flood"\)/);
  assert.match(display, /layer\.classList\.add\("is-stream"\)/);
  assert.match(display, /const MONEY_FLOOD_COLS = 8;/);
  assert.match(display, /const MONEY_FLOOD_ROWS = 6;/);
  assert.match(display, /const key = livePlaybackKey\(data\);/);
  assert.match(display, /function purgeDisplaySurface\(\) \{[\s\S]*?stopMoneyRain\(\);/);
  const css = read("display.css");
  assert.match(css, /\.money-rain\{position:absolute;inset:0;z-index:1;/);
  assert.match(css, /\.display-canvas\.money-rain-active \.display-text-overlay\{z-index:5\}/);
  assert.match(css, /\.money-rain\.is-blast \.money-blast,\.money-rain\.is-flood \.money-flood,\.money-rain\.is-stream \.money-stream\{display:block\}/);
  assert.match(css, /\.money-bill-flood\{--bw:25vw;/);
  assert.match(css, /@keyframes moneyDoorBlow/);
});

test("every club idles on Use ShoutOut @ {club} after a ShoutOut ends", () => {
  const display = read("display-app.js");
  assert.match(display, /return `Use ShoutOut @ \$\{clubName\}`;/);
  assert.match(display, /const isIdleDoc = !doc\.exists \|\| isIdlePayload\(payload\)/);
  const backend = read("functions/commerce-functions.js");
  assert.match(backend, /function idleLiveContentAfterExpiry\(/);
  assert.doesNotMatch(backend, /exports\.idleLiveContentAfterExpiry/);
  assert.doesNotMatch(backend, /keepHeist/);
  assert.match(backend, /template: "blackwhite",/);
  assert.match(backend, /mainText: `Use ShoutOut @ \$\{clubName\}`,/);
  assert.match(backend, /batch\.set\(doc\.ref, idleLiveContentAfterExpiry\(/);
  const admin = read("admin-app.js");
  // Full replace (merge:false) wipes idle defaultMain / prior board fields on approve.
  assert.match(admin, /liveContent"\)\.doc\(locationId\)\.set\(\{[\s\S]*?\}, \{merge:false\}\)/);
  assert.match(admin, /const main = `Use ShoutOut @ \$\{loc\.locationName \|\| locationId\}`;/);
});

test("approving after a 10-minute reset shows the new ShoutOut, not the idle board", () => {
  const display = read("display-app.js");
  const start = display.indexOf("function isIdlePayload(");
  const end = /\r?\n  \}\r?\n/.exec(display.slice(start));
  const body = display.slice(start, start + end.index + end[0].length);
  const isIdlePayload = new Function(`${body}; return isIdlePayload;`)();
  const leftoverIdle = {idleCta: true, source: "automaticTenMinuteReset"};
  assert.equal(isIdlePayload({...leftoverIdle, status: "approved", template: "heistVaultDollars", mainText: "@Ale"}), false);
  assert.equal(isIdlePayload({...leftoverIdle, status: "default"}), true);
  assert.equal(isIdlePayload({status: "default"}), true);
  assert.equal(isIdlePayload({idleCta: true}), true);
  assert.match(display, /const isIdleCta = isIdlePayload\(data\);/);
  assert.match(display, /const mainSource = isIdleCta && !isSoccerJersey/);

  const admin = read("admin-app.js");
  const approveStart = admin.indexOf("async function approve(");
  const approve = admin.slice(approveStart, admin.indexOf("}, {merge:false});", approveStart) + "}, {merge:false});".length);
  assert.match(approve, /idleCta: false,/);
  assert.match(approve, /\{merge:false\}/);
  assert.doesNotMatch(approve, /expiredAt: firebase\.firestore\.FieldValue\.delete\(\)/);
  const messaging = read("functions/text-approvals.js");
  assert.match(messaging, /status: "approved",\r?\n\s+idleCta: false,\r?\n\s+source,/);
  assert.match(messaging, /"messagingApproval"/);
  assert.match(messaging, /tx\.set\(db\.collection\("liveContent"\)\.doc\(clubLocationId\), liveContent\([^\n]*\)\);/); // a full replace, not a merge
  assert.doesNotMatch(messaging, /expiredAt: admin\.firestore\.FieldValue\.delete\(\)/);
});
