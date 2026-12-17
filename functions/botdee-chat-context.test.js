"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const core = require("./botdee-chat-context-core");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const US = {country: "United States", city: "Austin", foodChoices: ["Sushi", "Tapas"], publicMinglDatapoints: ["food", "location"]};

test("off unless the switch is exactly true", () => {
  for (const value of [undefined, false, "true", 1, "on", null]) {
    const out = core.chatContextFor({...US, botDeeChatContext: value}, {});
    assert.equal(out.allowed, false);
    assert.equal(out.reason, "switch_off");
    assert.deepEqual(out.food, []);
    assert.equal(out.city, "");
  }
});

test("on: shares only the datapoints the patron made public", () => {
  const all = core.chatContextFor({...US, botDeeChatContext: true, botDeeChatShared: true}, {});
  assert.equal(all.allowed, true);
  assert.deepEqual(all.food, ["Sushi", "Tapas"]);
  assert.equal(all.city, "Austin");
  const foodOnly = core.chatContextFor({...US, botDeeChatContext: true, botDeeChatShared: true, publicMinglDatapoints: ["food"]}, {});
  assert.deepEqual(foodOnly.food, ["Sushi", "Tapas"]);
  assert.equal(foodOnly.city, "");
  const cityOnly = core.chatContextFor({...US, botDeeChatContext: true, botDeeChatShared: true, publicMinglDatapoints: ["location"]}, {});
  assert.deepEqual(cityOnly.food, []);
  assert.equal(cityOnly.city, "Austin");
});

test("a patron who never chose public datapoints shares nothing with BOT DEE (Mingl's own default does not count)", () => {
  const out = core.chatContextFor({country: "Canada", city: "Toronto", foodChoices: ["Pho"], botDeeChatContext: true, botDeeChatShared: true}, {});
  assert.equal(out.allowed, false);
  assert.equal(out.reason, "nothing_public");
});

test("EU, UK and unknown countries stay off until the EU AI endpoint is ready", () => {
  for (const profile of [
    {...US, country: "Germany"},
    {...US, country: "", countryCode: "FR"},
    {...US, country: "United Kingdom"},
    {...US, country: "gb"},
    {...US, country: ""},
    {...US, country: "", countryCode: ""}
  ]) {
    const off = core.chatContextFor({...profile, botDeeChatContext: true, botDeeChatShared: true}, {});
    assert.equal(off.reason, "eu_ai_not_ready", JSON.stringify(profile));
    assert.equal(core.chatContextFor({...profile, botDeeChatContext: true, botDeeChatShared: true}, {euAiReady: "yes"}).allowed, false);
    assert.equal(core.chatContextFor({...profile, botDeeChatContext: true, botDeeChatShared: true}, {euAiReady: true}).allowed, true);
  }
});

test("non-EU markets do not wait for the EU endpoint", () => {
  for (const country of ["United States", "Canada", "United Arab Emirates", "Nigeria", "US", "CA"]) {
    assert.equal(core.chatContextFor({...US, country, botDeeChatContext: true, botDeeChatShared: true}, {}).allowed, true, country);
  }
});

test("values are trimmed, capped and stripped of control characters", () => {
  const out = core.chatContextFor({
    country: "US",
    botDeeChatContext: true, botDeeChatShared: true,
    publicMinglDatapoints: ["food", "location"],
    city: "  Aus\u0000tin\n  ",
    foodChoices: "a,b,c,d,e,f,g,h,i,j," + "x".repeat(100)
  }, {});
  assert.equal(out.city, "Aus tin");
  assert.equal(out.food.length, 8);
  assert.ok(out.food.every(item => item.length <= 40));
});

test("the My Privacy page has the switch, off until the patron ticks it, and saves it", () => {
  const html = read("patron-portal.html");
  assert.match(html, /<input id="privacyBotDeeChat" type="checkbox"\/>/);
  assert.doesNotMatch(html, /id="privacyBotDeeChat"[^>]*checked/);
  const app = read("patron-portal-app.js");
  assert.match(app, /byId\("privacyBotDeeChat"\)\.checked = profile\.botDeeChatContext === true/);
  assert.match(app, /botDeeChatContext: !!byId\("privacyBotDeeChat"\)\?\.checked/);
});

test("account deletion switches it off (both erase paths) and the export carries it with the profile", () => {
  const src = read("functions/privacy-dsar-functions.js");
  const matches = src.match(/botDeeChatContext: false/g) || [];
  assert.ok(matches.length >= 2, "both delete paths clear the switch");
  assert.doesNotMatch(src, /stripSensitive[^}]*botDeeChatContext/s);
});

test("classification lists the field", () => {
  assert.match(read("functions/data-classification-core.js"), /\["users", "botDeeChatContext"/);
  assert.match(read("floqr-data-classification.js"), /"botDeeChatContext"/);
});

test("privacy notice and ADR exist", () => {
  assert.match(read("privacy.html"), /data-i18n="pg\.privacy\.botDeeChatContext"/);
  assert.ok(fs.existsSync(path.join(root, "docs/adr/0015-botdee-chat-context.md")));
  assert.match(read("docs/RECORD-OF-PROCESSING.md"), /BOT DEE in Translate chat/);
});
