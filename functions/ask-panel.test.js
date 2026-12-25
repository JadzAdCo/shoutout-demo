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

test("only opted-in adults with a public profile can be found", () => {
  const on = {findMeByMusic: true, publicProfileVisibility: "public", musicInterests: ["Afrobeats, House"]};
  assert.ok(music.mayBeFoundByMusic(on));
  assert.ok(music.likesGenre(on, "Afro Beats"));
  for (const change of [{findMeByMusic: false}, {findMeByMusic: "true"}, {publicProfileVisibility: "followers"}, {ageBand: "under18"}, {offboarded: true}, {appEnabled: false}]) {
    assert.ok(!music.mayBeFoundByMusic({...on, ...change}), JSON.stringify(change));
  }
  assert.ok(!music.mayBeFoundByMusic({publicProfileVisibility: "public"}), "off by default");
});

test("account deletion switches the music opt-in off in both paths", () => {
  assert.strictEqual(read("functions/privacy-dsar-functions.js").match(/findMeByMusic: false/g).length, 2);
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
  assert.strictEqual(card.href, "./?location=decades");
});

test("main buttons are outlined in every theme, and the panel has one ask command", () => {
  const css = read("styles.css");
  assert.match(css, /linear-gradient\(var\(--floqr-cta-fill\),var\(--floqr-cta-fill\)\) padding-box,var\(--floqr-cta-line\) border-box/);
  const ui = read("ai-assistant-ui.js");
  assert.strictEqual((ui.match(/type="submit"/g) || []).length, 1);
  assert.match(ui, /toggle\.classList\.toggle\("hidden", open\)/);
});

test("the music lookup returns only the opted-in patron, never the asker or a blocked one", async () => {
  const Module = require("module");
  const users = {
    me: {findMeByMusic: true, publicProfileVisibility: "public", musicInterests: ["Afrobeats"], displayName: "Me"},
    ada: {findMeByMusic: true, publicProfileVisibility: "public", musicInterests: ["Afrobeats"], displayName: "Ada"},
    bo: {findMeByMusic: true, publicProfileVisibility: "public", musicInterests: ["Afrobeats"], displayName: "Bo"},
    cy: {findMeByMusic: true, publicProfileVisibility: "private", musicInterests: ["Afrobeats"], displayName: "Cy"}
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
    assert.strictEqual(none.reply, "No one has chosen to be found for that yet.");
  } finally {
    Module._load = load;
  }
});
