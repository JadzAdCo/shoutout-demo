"use strict";

/* SMARTview minis + SMARTview Studio β (s3.4.002). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const featureCore = require("./feature-services-core");
const v2 = require("./botdee-smartview-v2-core");
const places = require("./smartview-places-core");

const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

function loadSmartView(enabled = true) {
  const store = new Map();
  const win = {
    addEventListener() {},
    sessionStorage: {getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, v)},
    FLOQRFeatureServices: {canAccess: key => enabled && key === "smartViewMinis"}
  };
  win.window = win;
  vm.runInNewContext(read("botdee-smartview.js"), {window: win, URL, console});
  return win.FLOQRBotDeeSmartView;
}

const venue = {
  kind: "venue",
  title: "Aurelia",
  floqrPublicData: {venueLogoUrl: "https://cdn.example/logo.png", venueHeroUrl: "https://cdn.example/hero.jpg", address: "1 Main St, Miami"}
};
const event = {kind: "event", title: "Jazz Night", floqrPublicData: {eventDay: "Fri", eventTime: "9 PM", venueAddress: "1 Main St, Miami"}};
const placeMini = {kind: "botDeePlaceMini", title: "Paris", miniLine: "Paris, France"};

test("smartViewMinis is a beta feature, off until Master Admin enables it", () => {
  const row = featureCore.catalogEntry("smartViewMinis");
  assert.equal(row.IsFeatureEnabled, 0);
  assert.equal(row.IsTestFeature, 1);
  assert.match(read("floqr-feature-services.js"), /key: "smartViewMinis"[^}]*IsFeatureEnabled: 0, IsTestFeature: 1/);
});

test("people mini tone uses only the shared gender datapoint; unknown otherwise", () => {
  assert.equal(v2.genderTone("Male"), "male");
  assert.equal(v2.genderTone("female"), "female");
  assert.equal(v2.genderTone("non-binary"), "unknown");
  assert.equal(v2.genderTone(""), "unknown");
  const shared = v2.publicFieldsSnapshot({displayName: "A"}, {datapoints: {gender: "female"}, sharedDatapoints: ["gender"]});
  assert.equal(shared.genderTone, "female");
  const hidden = v2.publicFieldsSnapshot({displayName: "A"}, {datapoints: {}, sharedDatapoints: []});
  assert.equal(hidden.genderTone, "unknown");
  assert.equal(v2.publicFieldsHash(shared), v2.publicFieldsHash({...shared, genderTone: "male"}), "tone must not re-trigger summaries");
});

test("place docs keep a full name for the Place mini", () => {
  const out = places.sanitizePlaceDoc({displayName: "Paris", fullName: "Paris, France"}, "paris");
  assert.equal(out.row.fullName, "Paris, France");
  assert.equal(places.publicPatronSlice({...out.row, published: 1}).fullName, "Paris, France");
});

test("minis render per spec: venue logo over image, event name/time/address, people tone", () => {
  const sv = loadSmartView();
  const v = sv.miniFromFull(venue);
  assert.equal(v.kind, "botDeeVenueMini");
  const vHtml = sv.renderCard(v);
  assert.match(vHtml, /botdee-sv-venue-mini-logo" src="https:\/\/cdn\.example\/logo\.png"/);
  assert.match(vHtml, /--botdee-venue-mini-bg:url\('https:\/\/cdn\.example\/hero\.jpg'\)/);
  assert.match(vHtml, /data-session-open="venue"/);
  const eHtml = sv.renderCard(sv.miniFromFull(event));
  assert.match(eHtml, /Jazz Night/);
  assert.match(eHtml, /Fri · 9 PM/);
  assert.match(eHtml, /1 Main St, Miami/);
  ["male", "female", "unknown"].forEach(tone => {
    const html = sv.renderCard({kind: "botDeePeopleMini", title: "Amara", genderTone: tone});
    assert.match(html, new RegExp(`botdee-sv-mini-tone-${tone}`));
  });
  assert.match(sv.renderCard({kind: "botDeePeopleMini", title: "Amara", genderTone: "x"}), /botdee-sv-mini-tone-unknown/);
  assert.match(sv.renderCard(placeMini), /Paris, France/);
});

test("chat reply never mixes a full SMARTview with minis (beta on); unchanged when beta is off", () => {
  const on = loadSmartView(true);
  assert.deepEqual(Array.from(on.applyChatMiniRule([venue, event, placeMini]), r => r.kind), ["botDeeVenueMini", "botDeeEventMini", "botDeePlaceMini"]);
  assert.deepEqual(Array.from(on.applyChatMiniRule([venue]), r => r.kind), ["venue"], "a lone full card stays full");
  const off = loadSmartView(false);
  assert.deepEqual(Array.from(off.applyChatMiniRule([venue, placeMini]), r => r.kind), ["venue", "botDeePlaceMini"]);
});

test("used minis are archived for the session and cleared when the BOT DEE session ends", () => {
  const src = read("botdee-smartview.js");
  assert.match(src, /function archiveMini\(card\)[\s\S]*card\.remove\(\)/);
  assert.match(src, /floqr-botdee-session-ended/);
  assert.match(read("bot-dee-chat.js"), /dispatchEvent\(new CustomEvent\("floqr-botdee-session-ended"/);
  const sv = loadSmartView();
  assert.equal(sv.usedMinis().length, 0);
});

test("SMARTview Studio β tab is wired in Master Admin behind SOS2FA", () => {
  const html = read("master-admin.html");
  assert.match(html, /data-panel="smartviewStudioV2"/);
  assert.match(html, /<section id="smartviewStudioV2"/);
  assert.match(html, /smartview-studio-v2\.js\?v=/);
  ["place", "venue", "event", "people", "room"].forEach(type => assert.match(html, new RegExp(`data-svs-type="${type}"`)));
  assert.match(read("sos2fa.js"), /"smartviewStudioV2"/);
  const js = read("smartview-studio-v2.js");
  ["saveSmartViewPlace", "publishSmartViewPlace", "setSmartVisualOverride"].forEach(fn => assert.match(js, new RegExp(fn)));
  assert.match(js, /askReason/);
  assert.match(js, /collection\("clubLocations"\)/);
});

test("SMARTbackground workflow asks for a reason once — at publish, not when queuing the draft", () => {
  const studio = read("smartvisuals-studio.js");
  const asks = studio.match(/reasonPrompt\.ask\(/g) || [];
  assert.equal(asks.length, 2, "publish draft + assign place look (separate workflows)");
  const create = studio.slice(studio.indexOf("function bindCreate()"), studio.indexOf("function sniffRasterBytes("));
  assert.doesNotMatch(create, /reasonPrompt|FLOQRReasonPrompt/);
  const publish = studio.slice(studio.indexOf("async function publishSelectedDraft()"), studio.indexOf("async function overlayPublishedDrafts()"));
  assert.match(publish, /reasonPrompt\.ask\(/);
  const fns = read("functions/smartvisuals-functions.js");
  assert.match(fns, /text\(request\.data\?\.reason, 500\) \|\| DRAFT_QUEUED_REASON/);
  const v2 = read("smartview-studio-v2.js");
  const savePlace = v2.slice(v2.indexOf("async function savePlace("), v2.indexOf("function renderVenueEditor("));
  assert.equal((savePlace.match(/askReason\(/g) || []).length, 1, "Place save asks once for all three callables");
});

test("server mini policy: one full card stays full; 2+ listings or any mini → all minis; off without the beta", () => {
  const policy = require("./botdee-mini-policy");
  const one = policy.applyMiniPolicy([venue], {enabled: true});
  assert.deepEqual(one.map(r => r.kind), ["venue"]);
  const two = policy.applyMiniPolicy([venue, {...venue, title: "Lima"}], {enabled: true});
  assert.deepEqual(two.map(r => r.kind), ["botDeeVenueMini", "botDeeVenueMini"]);
  assert.equal(two[0].placeView.title, "Aurelia", "mini keeps the full card to open");
  const mixed = policy.applyMiniPolicy([{kind: "travel", title: "Paris", floqrPublicData: {placeFullName: "Paris, France"}}, placeMini], {enabled: true});
  assert.deepEqual(mixed.map(r => r.kind), ["botDeePlaceMini", "botDeePlaceMini"]);
  assert.equal(mixed[0].miniLine, "Paris, France");
  assert.deepEqual(policy.applyMiniPolicy([venue, {...venue}], {enabled: false}).map(r => r.kind), ["venue", "venue"]);
  const people = {kind: "people", title: "A", floqrPublicData: {peopleV2: {presentation: "peopleSmartCard", displayName: "A", genderTone: "female"}}};
  assert.deepEqual(policy.applyMiniPolicy([people, {...people}], {enabled: true, peopleSearch: true}).map(r => r.kind), ["people", "people"]);
  assert.equal(policy.miniFromFull(people).genderTone, "female");
  const session = read("functions/bot-dee-functions.js");
  assert.match(session, /miniPolicy\.applyMiniPolicy\(outcome\.smartViews/);
  assert.match(session, /allowedFeatures\.includes\(miniPolicy\.FEATURE_KEY\)/);
  const sv = loadSmartView(true);
  assert.deepEqual(Array.from(sv.applyChatMiniRule([venue, {...venue}]), r => r.kind), ["botDeeVenueMini", "botDeeVenueMini"], "client matches server");
});

test("per-venue and per-event looks: own key wins; saving one never overwrites the city look", () => {
  const tools = read("functions/bot-dee-tools.js").replace(/\r/g, "");
  assert.match(tools, /function venueLookKey\(venueId\)/);
  assert.match(tools, /function eventLookKey\(venueId, eventName\)/);
  assert.match(tools, /loadExactVisualOverride\(venueLookKey\(card\.id\)\)/);
  assert.match(tools, /ownLook \|\| overrideVisual/);
  assert.match(read("functions/smartvisuals-functions.js"), /scopedLook = \/\^placeSmartView:\(venue\|event\):\/\.test\(roomKey\)/);
  const studio = read("smartview-studio-v2.js");
  assert.match(studio, /name="svsScope" value="one"/);
  assert.match(studio, /svsEventPick/);
  // Client and server build the same keys.
  const slug = name => String(name).toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
  assert.equal(`placeSmartView:event:v1:${slug("Jazz Night — Fri")}`, "placeSmartView:event:v1:jazz-night-fri");
  ["venueLookKey", "eventLookKey"].forEach(fn => {
    const serverBody = tools.slice(tools.indexOf(`function ${fn}(`), tools.indexOf("}\n", tools.indexOf(`function ${fn}(`)));
    const clientBody = studio.slice(studio.indexOf(`function ${fn}(`), studio.indexOf("}\n", studio.indexOf(`function ${fn}(`)));
    assert.equal(serverBody.replace(/\s+/g, " ").trim(), clientBody.replace(/\s+/g, " ").trim(), fn);
  });
});
