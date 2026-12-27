/* BOT DEE Release 2 B (s3.4.046): patron feedback to feedback@floqmedia.com, and Gen Z / Gen Alpha style. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const f = require("./botdee-feedback-core");
const style = require("./botdee-style-core");
const {exportBotDee, eraseBotDee} = require("./botdee-privacy");
const {fakeDb} = require("./fake-firestore.test-helper");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
const NOW = Date.parse("2026-12-13T02:00:00Z");

test("feedback starts in several languages; the words after the trigger become the feedback", () => {
  assert.deepEqual(f.classifyStart("I have feedback"), {text: ""});
  assert.deepEqual(f.classifyStart("feedback: the map is too slow on my phone"), {text: "the map is too slow on my phone"});
  assert.deepEqual(f.classifyStart("Tell the team that the VIP booking was amazing"), {text: "the VIP booking was amazing"});
  assert.deepEqual(f.classifyStart("Hey BOT DEE, I want to give feedback"), {text: ""});
  assert.deepEqual(f.classifyStart("j'ai un retour : la carte est lente"), {text: "la carte est lente"});
  assert.deepEqual(f.classifyStart("عندي ملاحظة: التطبيق رائع جدا"), {text: "التطبيق رائع جدا"});
  assert.deepEqual(f.classifyStart("у меня есть отзыв"), {text: ""});
  assert.deepEqual(f.classifyStart("report a bug"), {text: ""});
  assert.equal(f.classifyStart("what feedback do people give?"), null);
  assert.equal(f.classifyStart("book a VIP table for Friday"), null);
});

test("yes / no answers in several languages; long or unrelated replies are neither", () => {
  for (const yes of ["yes", "Yes!", "send it", "yep send it", "sí", "да", "نعم", "ja", "tak"]) assert.equal(f.answerKind(yes), "yes", yes);
  for (const no of ["no", "nah", "no thanks", "cancel", "nein", "нет", "لا"]) assert.equal(f.answerKind(no), "no", no);
  for (const other of ["what time is it", "yes but change the last word please", ""]) assert.equal(f.answerKind(other), "", other);
});

test("read back, yes, then the contact question; only the contact answer sends; no cancels; walking away drops it", () => {
  let turn = f.step({prompt: "I have feedback", state: null, lang: "en", nowMs: NOW});
  assert.equal(turn.reply, f.PHRASES.en.ask);
  turn = f.step({prompt: "The map is slow", state: turn.stateWrite, lang: "en", nowMs: NOW + 1000});
  assert.match(turn.reply, /“The map is slow”.*Shall I send it/);
  assert.equal(turn.send, undefined, "nothing is sent before yes");
  const confirmState = turn.stateWrite;
  const yes = f.step({prompt: "yes", state: confirmState, lang: "en", nowMs: NOW + 2000});
  assert.equal(yes.reply, f.PHRASES.en.contact, "owner Dec 12 2026: ask whether the team may contact them");
  assert.equal(yes.send, undefined);
  const contactState = yes.stateWrite;
  const byEmail = f.step({prompt: "email please", state: contactState, lang: "en", nowMs: NOW + 3000});
  assert.equal(byEmail.send.text, "The map is slow");
  assert.equal(byEmail.send.contact, "email");
  assert.equal(byEmail.send.draftId, confirmState.draft.id);
  const noContact = f.step({prompt: "no thanks", state: contactState, lang: "en", nowMs: NOW + 3000});
  assert.equal(noContact.send.contact, "none", "at this point 'no' means send without contact, not cancel");
  const cancel = f.step({prompt: "cancel", state: contactState, lang: "en", nowMs: NOW + 3000});
  assert.equal(cancel.send, undefined);
  assert.equal(cancel.reply, f.PHRASES.en.cancelled);
  const unclear = f.step({prompt: "hmm what", state: contactState, lang: "en", nowMs: NOW + 3000});
  assert.equal(unclear.reply, f.PHRASES.en.contactAgain);
  const stillUnclear = f.step({prompt: "hmm what", state: unclear.stateWrite, lang: "en", nowMs: NOW + 4000});
  assert.equal(stillUnclear.send.contact, "none", "after asking twice it goes without contact details");
  const cancelled = f.step({prompt: "no", state: confirmState, lang: "en", nowMs: NOW + 2000});
  assert.equal(cancelled.reply, f.PHRASES.en.cancelled);
  const movedOn = f.step({prompt: "find me a club in Miami", state: confirmState, lang: "en", nowMs: NOW + 2000});
  assert.equal(movedOn.dropDraft, true);
  const lapsed = f.step({prompt: "yes", state: confirmState, lang: "en", nowMs: NOW + f.DRAFT_TTL_MS + 5000});
  assert.equal(lapsed, null, "an hour-old draft is not sent by a later yes");
});

test("contact answers in several languages", () => {
  const cases = {email: "email", "by email please": "email", "call me": "phone", sms: "phone", "email and phone": "both", both: "both",
    beides: "both", "les deux": "both", почта: "email", "no thanks": "none", لا: "none", nein: "none", cancel: "cancel", "don't send it": "cancel", "what?": ""};
  for (const [say, kind] of Object.entries(cases)) assert.equal(f.contactKind(say), kind, say);
});

test("contact plan: only what the patron agreed to, with a fallback and an honest note", () => {
  assert.deepEqual(f.contactPlan("none", {email: "a@b.co", phone: "+1"}), {use: "none", email: "", phone: "", note: ""});
  assert.deepEqual(f.contactPlan("email", {email: "a@b.co", phone: "+1"}), {use: "email", email: "a@b.co", phone: "", note: ""});
  assert.deepEqual(f.contactPlan("phone", {email: "a@b.co", phone: ""}), {use: "email", email: "a@b.co", phone: "", note: "noPhone"});
  assert.deepEqual(f.contactPlan("both", {email: "", phone: "+1"}), {use: "phone", email: "", phone: "+1", note: "noEmail"});
  assert.equal(f.contactPlan("both", {}).note, "noContact");
  assert.equal(f.sentReply("en", f.contactPlan("phone", {email: "a@b.co"})), `${f.PHRASES.en.sentEmail} ${f.PHRASES.en.noPhone}`);
  assert.equal(f.sentReply("de", f.contactPlan("both", {})), f.PHRASES.de.noContact);
  assert.equal(f.sentReply("en", f.contactPlan("none", {})), f.PHRASES.en.sentNone);
});

test("a failed send leaves a retry draft: yes resends with the same contact choice, no drops it", () => {
  const state = {day: "2026-12-13", sentCount: 0, draft: {stage: "retry", id: "d1", text: "Rooftops please", lang: "en", contact: "phone", atMs: NOW}};
  const again = f.step({prompt: "yes", state, lang: "en", nowMs: NOW + 60000});
  assert.deepEqual(again.send, {text: "Rooftops please", lang: "en", contact: "phone", draftId: "d1"});
  assert.equal(f.step({prompt: "no", state, lang: "en", nowMs: NOW + 60000}).reply, f.PHRASES.en.cancelled);
});

test("BOT DEE recognises his own feedback questions (the draft is read only then)", () => {
  for (const lang of f.LANGS) {
    for (const kind of ["ask", "contact", "contactAgain", "failed"]) assert.ok(f.isFeedbackPrompt(f.PHRASES[lang][kind]), `${lang} ${kind}`);
    assert.ok(f.isFeedbackPrompt(f.PHRASES[lang].confirm.replace("{t}", "something")), `${lang} confirm`);
  }
  assert.equal(f.isFeedbackPrompt("Here are three rooftop bars in Miami."), false);
  assert.equal(f.isFeedbackPrompt(""), false);
});

test("feedback in one message goes straight to the read-back; other languages reply in that language", () => {
  const turn = f.step({prompt: "feedback: les tables VIP sont top", state: null, lang: "fr", nowMs: NOW});
  assert.match(turn.reply, /« les tables VIP sont top »/);
  assert.equal(turn.stateWrite.draft.stage, "confirm");
});

test("5 sends per day, counted per UTC day; the state doc lives to the end of that day once used", () => {
  const state = {day: "2026-12-13", sentCount: 5, draft: {stage: "contact", id: "d", text: "x y z", atMs: NOW}};
  const blocked = f.step({prompt: "email", state, lang: "en", nowMs: NOW + 1000});
  assert.match(blocked.reply, /5 messages/);
  assert.equal(blocked.send, undefined);
  const nextDay = f.step({prompt: "feedback: new day, new idea", state, lang: "en", nowMs: Date.parse("2026-12-14T09:00:00Z")});
  assert.equal(nextDay.stateWrite.sentCount, 0);
  assert.equal(f.stateExpireAtMs({sentCount: 0}, NOW), NOW + f.DRAFT_TTL_MS);
  assert.equal(f.stateExpireAtMs({sentCount: 1}, NOW), Date.parse("2026-12-14T00:00:00Z") + f.DRAFT_TTL_MS);
});

test("the email: words, language and uid always; account email/phone only with consent; the copy keeps only the choice", () => {
  const without = f.email({text: "The map is slow", lang: "de", channel: "voice", uid: "u123", appVersion: "s3.4.045", nowMs: NOW, feedbackId: "fb1", plan: f.contactPlan("none", {email: "a@b.co"})});
  assert.equal(without.to, "feedback@floqmedia.com");
  assert.equal("from" in without, false, "the sender is set in one place (mail-sender.js)");
  assert.match(without.textBody, /The map is slow/);
  assert.match(without.textBody, /Patron uid: u123/);
  assert.match(without.textBody, /Channel: voice call/);
  assert.match(without.textBody, /asked not to be contacted/);
  assert.doesNotMatch(without.textBody, /a@b\.co/, "no address without consent");
  const withEmail = f.email({text: "x", lang: "en", channel: "chat", uid: "u1", nowMs: NOW, feedbackId: "fb2", plan: f.contactPlan("email", {email: "a@b.co", phone: "+15550100"})});
  assert.match(withEmail.textBody, /agreed to be contacted about this feedback by email/);
  assert.match(withEmail.textBody, /Email: a@b\.co/);
  assert.doesNotMatch(withEmail.textBody, /\+15550100/, "only the channel they chose");
  const row = f.sentRow({uid: "u123", text: "The map is slow", lang: "de", channel: "voice", nowMs: NOW, delivered: true, contactConsent: "email"});
  assert.equal(row.expireAtMs, NOW + 365 * 24 * 60 * 60 * 1000);
  assert.equal(row.contactConsent, "email");
  assert.deepEqual(Object.keys(row).sort(), ["appVersion", "channel", "contactConsent", "delivered", "expireAtMs", "lang", "mailLogId", "sentAtMs", "text", "uid"]);
});

test("DSAR: export lists sent feedback and the open draft; erase deletes both (and the What's New log)", async () => {
  const db = fakeDb({
    "botDeePatronFeedback/fb1": {uid: "ana", kind: "sent", text: "Love it", lang: "en", channel: "chat", sentAtMs: 2},
    "botDeePatronFeedback/state_ana": {uid: "ana", kind: "state", draft: {stage: "confirm", text: "More rooftops", lang: "en"}},
    "botDeePatronFeedback/fb2": {uid: "bob", kind: "sent", text: "Not Ana's", lang: "en", sentAtMs: 3},
    "botDeeWhatsNewSeen/ana": {waslastlyRequested: {}}
  });
  const out = await exportBotDee(db, "ana");
  assert.deepEqual(out.feedbackSent.map(r => r.text), ["Love it"]);
  assert.deepEqual(out.feedbackDraft, {stage: "confirm", text: "More rooftops", lang: "en"});
  assert.deepEqual(await eraseBotDee(db, "ana"), {whatsNewSeenDeleted: 1, founderToldDeleted: 0, feedbackDeleted: 2, nameConsentsDeleted: 0});
  const after = await exportBotDee(db, "ana");
  assert.deepEqual(after.feedbackSent, []);
  assert.equal((await exportBotDee(db, "bob")).feedbackSent.length, 1, "another patron's feedback is untouched");
});

test("style packs: 200 English phrases and native slang in every language, no duplicates", () => {
  assert.equal(style.PACKS.en.length, 200);
  for (const lang of ["de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"]) {
    assert.ok(style.PACKS[lang].length >= 15, lang);
    const terms = style.PACKS[lang].map(r => r.term);
    assert.equal(new Set(terms).size, terms.length, `${lang} duplicates`);
  }
  const en = Object.fromEntries(style.PACKS.en.map(r => [r.term, r]));
  assert.equal(en.tweaking.echoOnly, true, "owner: allowed when context fits, only in the harmless sense");
  assert.equal(en.gyatt.neverSay, true);
  assert.equal(en.unalive.neverSay, true);
  assert.equal(en.fire.common, true);
});

test("style detection: slang speakers get mirrored, plain speakers don't, everyday words alone don't count", () => {
  assert.equal(style.detect({history: [], prompt: "no cap that party was bussin fr", lang: "en"}).level, 2);
  assert.equal(style.detect({history: [], prompt: "that was fire", lang: "en"}).level, 0);
  assert.equal(style.detect({history: [], prompt: "Can you book a VIP table for Friday?", lang: "en"}).level, 0);
  assert.equal(style.detect({history: [], prompt: "digga das war krass, läuft bei dir", lang: "de"}).level, 1);
  assert.equal(style.detect({history: [{role: "user", text: "ngl lowkey hyped"}, {role: "model", text: "no cap fr fr"}], prompt: "ok", lang: "en"}).level, 1,
    "only the patron's own messages count, not BOT DEE's");
  assert.equal(style.detect({history: [], prompt: "gyatt gyatt unalive", lang: "en"}).level, 0, "crude words never switch slang on");
});

test("style instruction: explains the words, mirrors only when warranted, guards echo-only and never-say words", () => {
  const heavy = style.styleInstruction({history: [{role: "user", text: "yo bro"}], prompt: "lowkey tweaking rn, he got w rizz ngl", lang: "en"});
  assert.match(heavy, /"tweaking" = acting wild/);
  assert.match(heavy, /Mirror their style/);
  assert.match(heavy, /never about drugs/);
  assert.match(heavy, /suave, eloquent and respectful/);
  const ask = style.styleInstruction({history: [], prompt: "what does gyatt mean?", lang: "en"});
  assert.match(ask, /Never say these yourself: "gyatt"/);
  assert.doesNotMatch(ask, /Mirror/);
  assert.equal(style.styleInstruction({history: [], prompt: "What time does the club open?", lang: "en"}), "");
});

test("wiring: chat branch, secret, voice routing, governance records", () => {
  const fns = read("functions/bot-dee-functions.js");
  assert.match(fns, /} else if \(feedbackTurn\) \{/);
  assert.match(fns, /secrets: \[\.\.\.CALL_OPTS\.secrets, SENDGRID_API_KEY\]/);
  assert.match(fns, /redactBody: true/);
  assert.match(fns, /styleCore\.styleInstruction\(\{history, prompt: userPrompt, lang\}\)/);
  assert.match(fns, /feedbackCore\.stateExpireAtMs\(stateWrite, nowMs\)/);
  // Review on #270: claim the draft once in a transaction; copy before mail, removed if the mail fails;
  // read the draft only when feedback is in play.
  assert.match(fns, /async function claimFeedbackSend[\s\S]*?db\.runTransaction/);
  assert.match(fns, /const claim = await claimFeedbackSend\(uid, turn\);\s*if \(!claim\.ok\)/);
  assert.ok(fns.indexOf("await ref.set({...row, kind: \"sent\"") < fns.indexOf("result = await sendSystemMail("), "copy written before the mail");
  assert.match(fns, /catch \(error\) \{\s*await ref\.delete\(\)\.catch/);
  assert.match(fns, /feedbackCore\.isFeedbackPrompt\(lastBot && lastBot\.text\)\) return null;/);
  assert.match(fns, /feedbackDecide\(\{uid, userPrompt, uiLanguage, history\}\)/);
  // Owner Dec 12 2026: contact details come from the sign-in account, and only when the patron agreed.
  assert.match(fns, /if \(!\["email", "phone", "both"\]\.includes\(choice\)\) return \{\};\s*try \{\s*const user = await admin\.auth\(\)\.getUser\(uid\)/);
  const voice = read("functions/botdee-voice-core.js");
  assert.match(voice, /give feedback.*call ask_botdee/);
  assert.match(voice, /whether the team may contact them by email, phone, both or not/);
  assert.match(voice, /VOICE_STYLE_LINE/);
  assert.match(read("firestore.rules"), /match \/botDeePatronFeedback\/\{docId\} \{\s*allow read, write: if false;/);
  assert.match(read("functions/data-classification-core.js"), /\["botDeePatronFeedback", "secret", 1,/);
  assert.equal(read("functions/data-classification-core.js"), read("floqr-data-classification.js"));
  assert.ok(require("./retention-settings-core").TTL_GROUPS.some(g => g.group === "botDeePatronFeedback"));
  const rop = read("docs/RECORD-OF-PROCESSING.md");
  assert.match(rop, /### A10\. BOT DEE patron feedback/);
  assert.match(rop, /botDeeWhatsNewSeen botDeePatronFeedback[\w ]*; do/);
  assert.match(read("docs/wiki/Data-Retention-Setup.md"), /botDeePatronFeedback/);
  assert.equal((read("floqr-i18n.js").match(/"pg\.privacy\.botDeeFeedback":/g) || []).length, 11);
  assert.match(read("privacy.html"), /data-i18n="pg\.privacy\.botDeeFeedback">[^<]*asks whether the team may contact you[^<]*write to \{mail:feedback\/floqmedia\.com\} to have it deleted/);
  assert.ok(fs.existsSync(path.join(ROOT, "docs/adr/0008-botdee-feedback-and-style.md")));
  assert.match(read("docs/adr/README.md"), /0008-botdee-feedback-and-style\.md/);
});
