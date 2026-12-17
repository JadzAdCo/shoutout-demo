"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./botdee-outfits-core");

const ID = n => `av_${String(n).padStart(6, "0")}`;
const full = {outfits: Object.fromEntries(core.KEYS.map((k, i) => [k, {avatarId: ID(i + 1)}]))};
const NOON = {hour: 12, mmdd: "06-15"};
const pick = (extra = {}) => core.pickOutfit({config: full, fallbackAvatarId: ID(99), ...NOON, texts: [], current: "default", turnsSinceChange: 9, ...extra});

test("eight outfits in the owner's order", () => {
  assert.deepEqual(core.KEYS, ["default", "african", "christmas", "professional", "business", "chic", "streetwear", "pajamas"]);
  assert.equal(core.labelOf("streetwear"), "Streetwear");
});

test("config: bad ids, unknown outfits and bad windows are refused or ignored", () => {
  const out = core.normalizeAdminInput({outfits: {african: {avatarId: "../x"}, cape: {avatarId: ID(1)}}, nightStartHour: 30, christmasFrom: "13-40"});
  assert.equal(out.errors.length, 4);
  const cfg = core.normalizeConfig({outfits: {african: {avatarId: "../x"}}, nightStartHour: 30, christmasFrom: "13-40"});
  assert.equal(cfg.outfits.african.avatarId, "");
  assert.equal(cfg.nightStartHour, 22);
  assert.equal(cfg.christmasFrom, "12-01");
});

test("nothing mapped: only the face avatar is eligible, so nothing ever changes", () => {
  const none = core.pickOutfit({config: {}, fallbackAvatarId: ID(99), hour: 1, mmdd: "12-25", texts: ["wetin dey happen abeg oga"], current: "default", turnsSinceChange: 9});
  assert.equal(none.outfit, "default");
  assert.equal(none.changed, false);
  assert.deepEqual(core.eligibleKeys({}, ID(99)), ["default"]);
  assert.deepEqual(core.eligibleKeys({}, ""), []);
});

test("opening outfit follows the clock and the calendar", () => {
  const open = ({hour, mmdd}) => core.pickOutfit({config: full, fallbackAvatarId: ID(99), hour, mmdd, texts: [], current: "", turnsSinceChange: 0});
  assert.equal(open({hour: 0, mmdd: "06-15"}).outfit, "pajamas", "midnight");
  assert.equal(open({hour: 23, mmdd: "06-15"}).outfit, "pajamas");
  assert.equal(open({hour: 4, mmdd: "06-15"}).outfit, "pajamas");
  assert.equal(open({hour: 5, mmdd: "06-15"}).outfit, "default");
  assert.equal(open({hour: 14, mmdd: "12-17"}).outfit, "christmas");
  assert.equal(open({hour: 14, mmdd: "12-27"}).outfit, "default");
  assert.equal(open({hour: 1, mmdd: "12-25"}).outfit, "pajamas", "night beats season");
  assert.equal(open({hour: 1, mmdd: "12-25"}).changed, false, "nothing was worn yet, so no change line");
});

test("Pidgin or Naija talk asks for the African Outfit, even at midnight", () => {
  const r = pick({hour: 0, current: "pajamas", texts: ["abeg oga, wetin dey happen?"]});
  assert.equal(r.outfit, "african");
  assert.equal(r.changed, true);
  assert.match(r.line, /something that suits/);
  assert.equal(pick({texts: ["I have a meeting about na"]}).outfit, "default", "one everyday word is not enough");
});

test("street-savvy English asks for Streetwear; a plain 'fire' does not", () => {
  assert.equal(pick({texts: ["no cap that spot was bussin fr"]}).outfit, "streetwear");
  assert.equal(pick({texts: ["that sunset was fire"]}).outfit, "default");
});

test("business, professional and chic cues", () => {
  assert.equal(pick({texts: ["I need to negotiate the contract with an investor"]}).outfit, "business");
  assert.equal(pick({texts: ["help me prep for my interview, my resume is ready"]}).outfit, "professional");
  assert.equal(pick({texts: ["date night, somewhere with cocktails and a rooftop"]}).outfit, "chic");
  assert.equal(pick({texts: ["Merry Christmas! any xmas events?"]}).outfit, "christmas");
});

test("an unmapped outfit is skipped; the base outfit stays", () => {
  const cfg = {outfits: {african: {avatarId: ""}, pajamas: {avatarId: ID(8)}}};
  const r = core.pickOutfit({config: cfg, fallbackAvatarId: ID(99), hour: 12, mmdd: "06-15", texts: ["abeg wetin dey oga"], current: "default", turnsSinceChange: 9});
  assert.equal(r.outfit, "default");
  const off = core.pickOutfit({config: {outfits: {african: {avatarId: ID(2), enabled: false}}}, fallbackAvatarId: ID(99), ...NOON, texts: ["abeg wetin dey oga"], current: "default", turnsSinceChange: 9});
  assert.equal(off.outfit, "default");
});

test("no flicker: a change needs two turns, a cue outfit lingers, then BOT DEE returns to the base outfit", () => {
  assert.equal(pick({current: "default", turnsSinceChange: 1, texts: ["abeg wetin dey oga"]}).outfit, "default");
  assert.equal(pick({current: "african", turnsSinceChange: 3, texts: ["thanks"]}).outfit, "african", "lingers");
  const back = pick({current: "african", turnsSinceChange: 9, texts: ["thanks"]});
  assert.equal(back.outfit, "default");
  assert.equal(back.changed, true);
  assert.equal(back.line, "", "default has no excuse line");
});

test("switched off: no change after the session starts", () => {
  const cfg = {...full, enabled: false};
  const r = core.pickOutfit({config: cfg, fallbackAvatarId: ID(99), hour: 1, mmdd: "06-15", texts: ["abeg wetin dey oga"], current: "default", turnsSinceChange: 9});
  assert.equal(r.outfit, "default");
  assert.equal(r.changed, false);
});

test("lexicon phrases of two or more words count as Pidgin cues", () => {
  const rows = [{skillType: "dialect_lexicon", sourceKind: "lexicon", approved: {lexicon: {entries: [{term: "zip zap zop"}, {term: "abeg"}]}}}];
  const s = core.detectSignals(["zip zap zop, my guy"], rows);
  assert.ok(s.african >= 1);
});

test("clock input is validated and only known outfit keys pass", () => {
  assert.deepEqual(core.cleanClock({localHour: 25, localMonthDay: "99-99"}), {hour: null, mmdd: ""});
  assert.deepEqual(core.cleanClock({localHour: 7, localMonthDay: "12-17"}), {hour: 7, mmdd: "12-17"});
  assert.equal(core.cleanKey("../../x"), "");
  assert.equal(core.cleanKey("pajamas"), "pajamas");
});

test("wiring: callables exported, deploy-listed, Functions-only rules, classified, no patron data stored", () => {
  const root = path.join(__dirname, "..");
  const read = f => fs.readFileSync(path.join(root, f), "utf8");
  for (const name of ["getBotDeeOutfitsAdmin", "saveBotDeeOutfits", "chooseBotDeeOutfit"]) {
    assert.match(read("functions/index.js"), new RegExp(`${name}: require\\("./botdee-outfits-functions"\\)`));
    assert.match(read(".github/workflows/functions-ci.yml"), new RegExp(`${name} \\\\`));
  }
  assert.match(read("firestore.rules"), /match \/botDeeOutfits\/\{docId\} \{\s+allow read, write: if false;/);
  assert.match(read("functions/data-classification-core.js"), /\["botDeeOutfits", "internal", 0,/);
  assert.equal(read("floqr-data-classification.js").includes('["botDeeOutfits"'), true);
  const fn = read("functions/botdee-outfits-functions.js");
  assert.doesNotMatch(fn, /console\.(info|log|warn)\([^)]*texts/, "the patron's words are never logged");
  assert.doesNotMatch(fn, /\.set\([^)]*texts/);
});

test("Bugbot s3.5.043: unapproved lexicon rows never pick an outfit; an unavailable outfit is left; Christmas talk lingers; a save cannot blank the mapping", () => {
  // working table only (no approved snapshot) or paused → no cue
  const draft = [{skillType: "dialect_lexicon", sourceKind: "lexicon", lexicon: {entries: [{term: "zip zap zop"}]}}];
  assert.equal(core.detectSignals(["zip zap zop"], draft).african, 0);
  const approved = [{skillType: "dialect_lexicon", sourceKind: "lexicon", approved: {lexicon: {entries: [{term: "zip zap zop"}]}}}];
  assert.ok(core.detectSignals(["zip zap zop"], approved).african >= 1);
  assert.equal(core.detectSignals(["zip zap zop"], [{...approved[0], paused: true}]).african, 0);
  // the owner removes the avatar of the outfit being worn: it must change
  const cfg = {outfits: {african: {avatarId: ""}}};
  const left = core.pickOutfit({config: cfg, fallbackAvatarId: ID(99), ...NOON, texts: [], current: "african", turnsSinceChange: 0});
  assert.equal(left.outfit, "default");
  assert.equal(left.changed, true);
  const off = core.pickOutfit({config: {...cfg, enabled: false}, fallbackAvatarId: ID(99), ...NOON, texts: [], current: "african", turnsSinceChange: 9});
  assert.equal(off.changed, true, "switched off still leaves an unavailable outfit");
  // Christmas chosen from talk in June lingers like the other talk outfits
  const stay = pick({current: "christmas", turnsSinceChange: 3, texts: ["thanks"]});
  assert.equal(stay.outfit, "christmas");
  assert.equal(pick({current: "christmas", turnsSinceChange: 9, texts: ["thanks"]}).outfit, "default");
  // in season, Christmas is the base outfit and stays
  assert.equal(pick({current: "christmas", mmdd: "12-20", turnsSinceChange: 9, texts: ["thanks"]}).outfit, "christmas");
  // per-call lexicon tables do not pile up in the cache
  assert.ok(require("fs").readFileSync(path.join(__dirname, "botdee-outfits-core.js"), "utf8").includes("new WeakMap()"));
  // save: the server refuses an empty map and keeps stored rows for missing ones; the page refuses before the load
  const fn = require("fs").readFileSync(path.join(__dirname, "botdee-outfits-functions.js"), "utf8");
  assert.match(fn, /have not loaded yet/);
  assert.match(fn, /stored\.outfits\[key\]/);
  assert.match(require("fs").readFileSync(path.join(__dirname, "..", "master-feature-services.js"), "utf8"), /outfitsState\.outfits \|\| \[\]\)\.length/);
});
