"use strict";
const {test} = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const music = require("./botdee-music-discovery-core");
const retired = require("./retired-venues");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("the owner's Afro Beats question is recognised, however it is spelled", () => {
  for (const ask of ["Show me people who like Afro Beats.", "who loves afrobeats?", "find people into Afro-Beats in Madrid", "personas que escucha afrobeats"]) {
    assert.deepStrictEqual(music.classifyMusicPeopleAsk(ask), {genre: "Afro Beats"}, ask);
  }
  for (const ask of ["Show me people who like sushi", "find hip hop clubs in Barcelona", "who is Lorna"]) {
    assert.strictEqual(music.classifyMusicPeopleAsk(ask), null, ask);
  }
});

test("public adults are found unless they untick Music interests", () => {
  const on = {publicProfileVisibility: "public", musicInterests: ["Afrobeats, House"]};
  assert.ok(music.mayBeFoundByMusic(on), "ticked by default, no save needed");
  assert.ok(music.mayBeFoundByMusic({...on, publicMinglDatapoints: ["music"]}));
  assert.ok(music.likesGenre(on, "Afro Beats"));
  for (const change of [{publicMinglDatapoints: []}, {publicMinglDatapoints: ["food"]}, {publicProfileVisibility: "followers"}, {publicProfileVisibility: undefined}, {ageBand: "under18"}, {offboarded: true}, {appEnabled: false}]) {
    assert.ok(!music.mayBeFoundByMusic({...on, ...change}), JSON.stringify(change));
  }
});

test("account deletion clears the public datapoints in both paths", () => {
  assert.strictEqual(read("functions/privacy-dsar-functions.js").match(/publicMinglDatapoints: \[\]/g).length, 2);
});

test("Volt Room is retired on the server and in the app, and a retired record stays retired", () => {
  assert.ok(retired.isRetired({}, "temp-democlub-2"));
  assert.ok(retired.isRetired({retired: true, active: true}, "any"));
  assert.ok(!retired.isRetired({}, "temp-democlub-1"));
  for (const id of retired.RETIRED_VENUE_IDS) assert.ok(read("shared-data.js").includes(`"${id}"`), id);
});

function panel() {
  const window = {FLOQRNav: {shoutoutHome: () => "./shoutout-search.html", shoutoutLink: ({locationId}) => `./?location=${locationId}`}};
  vm.runInNewContext(read("ai-assistant-ui.js"), {window, document: {addEventListener() {}, getElementById: () => null}, console});
  return window.FLOQRAIAssistant;
}

test("the background idea is carried out of the question", () => {
  assert.strictEqual(panel().backgroundIdea("Create a floral tattoo background for my ShoutOut.").idea, "floral tattoo");
  assert.strictEqual(panel().backgroundIdea("find tattoo shops"), null);
});

test("one short line sits above the cards, without repeating their names", () => {
  const cards = [{name: "Decades Nightclub"}, {name: "LIMA Twist"}];
  assert.strictEqual(panel().leadLine("Great spots in Washington, DC with EDM music include Decades Nightclub, LIMA Twist. They feature more.", cards),
    "Great spots in Washington, DC with EDM music include:");
});

test("suggestions use the patron's city and music, with nothing about behaviour", () => {
  const friday = panel().suggestions({city: "Madrid", musicInterests: ["Afrobeats"]}, new Date("2026-12-25T12:00:00"));
  assert.deepStrictEqual(Array.from(friday.items), ["Afrobeats tonight in Madrid", "This weekend's events", "Birthday ShoutOut"]);
  assert.strictEqual(panel().suggestions({}, new Date("2026-12-22T12:00:00")).why, "");
});

test("a venue card has name, place and music; a retired venue gets none", () => {
  const card = panel().venueCard({kind: "venue", title: "Decades", canonicalFloqrPageId: "decades", floqrPublicData: {city: "Washington, DC", genres: ["EDM"]}});
  assert.strictEqual(card.line, "Washington, DC · EDM");
  assert.strictEqual(card.href, "./botdee.html?openPlace=decades");
  assert.strictEqual(card.placeView.canonicalFloqrPageId, "decades", "the card carries the venue's public view so BOT DEE opens the Place SMARTview, not ShoutOut");
});

test("main buttons are outlined in every theme, and the panel has one ask command", () => {
  const css = read("styles.css");
  assert.match(css, /linear-gradient\(var\(--floqr-cta-fill\),var\(--floqr-cta-fill\)\) padding-box,var\(--floqr-cta-line\) border-box/);
  const ui = read("ai-assistant-ui.js");
  assert.strictEqual((ui.match(/type="submit"/g) || []).length, 1);
  assert.match(ui, /toggle\.classList\.toggle\("hidden", open\)/);
});

test("the music lookup returns only the eligible patron, never the asker or a blocked one", async () => {
  const Module = require("module");
  const users = {
    me: {publicProfileVisibility: "public", musicInterests: ["Afrobeats"], displayName: "Me"},
    ada: {publicProfileVisibility: "public", musicInterests: ["Afrobeats"], displayName: "Ada"},
    bo: {publicProfileVisibility: "public", musicInterests: ["Afrobeats"], displayName: "Bo"},
    cy: {publicProfileVisibility: "private", musicInterests: ["Afrobeats"], displayName: "Cy"}
  };
  const snapOf = (id, data) => ({id, exists: !!data, data: () => data});
  const db = {
    collection: name => ({
      where: () => ({limit: () => ({get: async () => ({docs: Object.entries(users).map(([id, data]) => snapOf(id, data))})})}),
      doc: id => ({id, name, get: async () => snapOf(id, name === "users" ? users[id] : null)}),
      add: async () => ({})
    }),
    getAll: async (...refs) => refs.map(ref => snapOf(ref.id, ref.id === "me_bo" ? {active: true} : null))
  };
  const firestore = Object.assign(() => db, {FieldValue: {serverTimestamp: () => 0, delete: () => 0}});
  const load = Module._load;
  Module._load = function (request, ...rest) {
    if (request === "firebase-admin") return {apps: [1], firestore, initializeApp() {}};
    if (request === "./feature-services-functions") return {__featureServiceHelpers: {assertFeatureAccess: async () => {}}};
    return load.call(this, request, ...rest);
  };
  try {
    const cards = require("./botdee-smartcard-functions");
    const found = await cards.attachMusicPeople({genre: "Afro Beats", viewerUid: "me", uiLanguage: "en", request: {auth: {uid: "me"}}});
    assert.strictEqual(found.replyKey, "botdee.music.found");
    assert.deepStrictEqual(found.smartViews.map(view => view.floqrPublicData.peopleV2.displayName), ["Ada"]);
    assert.strictEqual(panel().personCard(found.smartViews[0], "Afro Beats").line, "Afro Beats");
    const none = await cards.attachMusicPeople({genre: "Jazz", viewerUid: "me", uiLanguage: "en", request: {auth: {uid: "me"}}});
    assert.strictEqual(none.reply, "I found no public profiles with that music yet.");
  } finally {
    Module._load = load;
  }
});

test("issue 3: the venue card opens the Place SMARTview and the BOT DEE page opens it once", () => {
  const ui = read("ai-assistant-ui.js");
  assert.match(ui, /openPlace=\$\{encodeURIComponent\(id\)\}/);
  assert.doesNotMatch(ui.slice(ui.indexOf("function venueCard"), ui.indexOf("function personCard")), /shoutoutLink/);
  const page = read("botdee-page.js");
  assert.match(page, /function openPlaceFromAsk/);
  assert.match(page, /removeItem\("floqr\.openPlace\.v1"\)/, "the handed-over view is used once");
  assert.match(page, /openSessionPopout\(\{kind: "place", card\}\)/);
});

test("issue 3: all four mini SMARTcards share one height", () => {
  const css = read("botdee-smartview.css");
  assert.match(css, /\.botdee-sv-people-mini-hit,\s*\.botdee-sv-venue-mini-hit,\s*\.botdee-sv-place-mini-hit \{[^}]*height: 88px;[^}]*max-height: 88px/);
});
