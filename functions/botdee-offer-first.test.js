"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const offer = require("./botdee-offer-first");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const cityCard = {kind: "travel", title: "Atlanta", floqrPublicData: {placeFullName: "Atlanta, Georgia"}};

test("a bare city mention swaps the full Place card for an offer", () => {
  const outcome = {reply: "Atlanta is a wonderful destination.", smartViews: [cityCard], replyAfterCards: true, venueSearch: {count: 1}};
  assert.equal(offer.applyOfferFirst(outcome, {userPrompt: "Atlanta", accepted: false}), true);
  assert.deepEqual(outcome.smartViews, []);
  assert.equal(outcome.reply, "Want to see a Place SMARTview for Atlanta, Georgia?");
  assert.equal(outcome.replyKey, "botdee.offer.place");
  assert.deepEqual(outcome.replyVars, {place: "Atlanta, Georgia"});
  assert.deepEqual(outcome.offer, {kind: "place", place: "Atlanta, Georgia"});
  assert.equal(outcome.venueSearch, undefined);
});

test("a mention inside a sentence is still only a mention", () => {
  const outcome = {reply: "x", smartViews: [cityCard]};
  assert.equal(offer.applyOfferFirst(outcome, {userPrompt: "I am flying to Atlanta next week", accepted: false}), true);
  assert.deepEqual(outcome.smartViews, []);
});

test("direct asks and accepted offers keep their card", () => {
  for (const prompt of ["Tell me about Atlanta", "show me Atlanta", "Atlanta SMARTview", "things to do in Atlanta", "best clubs in Atlanta", "Atlanta nightlife"]) {
    const outcome = {reply: "x", smartViews: [cityCard]};
    assert.equal(offer.applyOfferFirst(outcome, {userPrompt: prompt, accepted: false}), false, prompt);
    assert.equal(outcome.smartViews.length, 1);
  }
  const accepted = {reply: "x", smartViews: [cityCard]};
  assert.equal(offer.applyOfferFirst(accepted, {userPrompt: offer.acceptedPrompt("Atlanta"), accepted: true}), false);
  assert.equal(accepted.smartViews.length, 1);
});

test("minis, people and venue cards are not touched", () => {
  const views = [{kind: "botDeePlaceMini", title: "Atlanta"}, {kind: "botDeePeopleMini", title: "Dee"}, {kind: "venue", title: "Aurelia"}];
  const outcome = {reply: "Which one?", smartViews: views.slice()};
  assert.equal(offer.applyOfferFirst(outcome, {userPrompt: "Atlanta", accepted: false}), false);
  assert.deepEqual(outcome.smartViews, views);
});

test("the offer is recognised from BOT DEE's own last reply only", () => {
  const history = [{role: "user", text: "Atlanta"}, {role: "model", text: offer.offerReply("Atlanta, Georgia")}];
  assert.deepEqual(offer.pendingOffer(history), {place: "Atlanta, Georgia"});
  assert.equal(offer.pendingOffer([...history, {role: "user", text: "joke"}, {role: "model", text: "Why did the chicken…"}]), null);
  assert.equal(offer.pendingOffer([]), null);
  assert.equal(offer.pendingOffer(undefined), null);
});

test("yes and no work typed, spoken or tapped, in all 11 languages", () => {
  const yes = ["Yes", "yes!", "Yeah", "Sure", "ok", "Oui", "oui merci", "Ja", "Sí", "Si, claro", "Да", "Sì", "Sim", "Ναι", "Tak", "نعم", "yes please"];
  const no = ["No", "No, thanks", "no thank you", "Non merci", "Nein danke", "No, gracias", "Nee, bedankt", "Нет, спасибо", "No, grazie", "Não, obrigado", "Όχι, ευχαριστώ", "Nie, dziękuję", "لا، شكرا", "not now"];
  yes.forEach(text => assert.equal(offer.classifyAnswer(text), "yes", text));
  no.forEach(text => assert.equal(offer.classifyAnswer(text), "no", text));
  ["Atlanta", "tell me a joke", "yes I would like to book a table at Aurelia tonight please", "", "maybe"].forEach(text => assert.equal(offer.classifyAnswer(text), "", text));
});

test("every button label the chat shows is understood as an answer", () => {
  const i18n = read("floqr-i18n.js");
  for (const [key, want] of [["botdee.offer.yes", "yes"], ["botdee.offer.no", "no"]]) {
    const labels = [...i18n.matchAll(new RegExp(`"${key.replace(".", "\\.")}": "([^"\\n]*)"`, "g"))].map(m => m[1]);
    assert.equal(labels.length, 11, `${key} in 11 languages`);
    labels.forEach(label => assert.equal(offer.classifyAnswer(label), want, `${key}: ${label}`));
  }
  for (const key of ["botdee.offer.place", "botdee.offer.declined"]) {
    assert.equal((i18n.match(new RegExp(`"${key.replace(".", "\\.")}":`, "g")) || []).length, 11, key);
  }
  assert.equal((i18n.match(/"botdee\.offer\.place": "[^"\n]*\{place\}/g) || []).length, 11, "every language keeps {place}");
});

test("BOT DEE function: answers handled before routing, final gate before the reply leaves, offer returned", () => {
  const src = read("functions/bot-dee-functions.js");
  assert.match(src, /let userPrompt = bot\.sanitizeUserPrompt\(rawMessage\)/);
  assert.match(src, /const pendingOffer = offerFirst\.pendingOffer\(history\)/);
  assert.match(src, /if \(offerAccepted\) userPrompt = offerFirst\.acceptedPrompt\(pendingOffer\.place, pendingOffer\.entity\)/);
  assert.match(src, /if \(offerDeclined\) \{\s*outcome = \{[\s\S]*?model: "offer-declined"/);
  assert.ok(src.indexOf("offerFirst.applyOfferFirst(outcome") < src.indexOf("outcome.sessionWorkflow = sessionWorkflow;\n    // s3.3.098") || src.indexOf("offerFirst.applyOfferFirst(outcome") < src.indexOf("outcome.sessionWorkflow = sessionWorkflow;"));
  assert.match(src, /offer: outcome\.offer \|\| undefined/);
  assert.ok(src.indexOf("const pendingOffer") < src.indexOf("feedbackTurn = await feedbackDecide("), "yes is read before the feedback and acknowledgement routes");
});

test("chat shows localized offer text with Yes / No, thanks chips and keeps English in history", () => {
  const js = read("bot-dee-chat.js");
  assert.match(js, /function appendOfferChips\(offer\)/);
  assert.match(js, /\["botdee\.offer\.yes", "Yes"\], \["botdee\.offer\.no", "No, thanks"\]/);
  assert.match(js, /pushHistory\("model", offer \|\| dateKey \? String\(data\.reply \|\| reply\) : reply/);
  assert.match(js, /botdee\.offer\.declined/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-offer-chip\{[^}]*min-height:44px/);
});
