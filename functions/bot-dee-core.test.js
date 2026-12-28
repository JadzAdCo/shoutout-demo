"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const bot = require("./bot-dee-core");
const {buildCatalog, serialize} = require("../scripts/build-bot-dee-search-catalog");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("BOT DEE search catalog is fresh from help + intents", () => {
  const current = fs.readFileSync(path.join(__dirname, "bot-dee-search-catalog.json"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(current, serialize(buildCatalog(root)), "run node scripts/build-bot-dee-search-catalog.js");
  assert.ok(bot.SEARCH_CATALOG.entries.length > 50);
});

test("BOT DEE result locales are fresh from help + chrome", () => {
  const {buildLocales, serialize: ser} = require("../scripts/build-bot-dee-result-locales");
  const current = fs.readFileSync(path.join(__dirname, "bot-dee-result-locales.json"), "utf8").replace(/\r\n/g, "\n");
  assert.equal(current, ser(buildLocales(root)), "run node scripts/build-bot-dee-result-locales.js");
  assert.equal(bot.RESULT_LOCALES.byLang.de.results["intent:shoutout"].label, "Einen ShoutOut senden");
});

test("contextualSearch filters by classification role", () => {
  const patron = bot.contextualSearch("throw a shoutout", "patron");
  assert.ok(patron.results.some(row => /shout/i.test(row.label) || row.id === "shoutout"));
  assert.ok(patron.results.every(row => row.sourceId && row.href));

  const anon = bot.contextualSearch("mail logging", "anonymous");
  assert.ok(!anon.results.some(row => /mail.?log/i.test(row.label + row.id)));

  const master = bot.contextualSearch("mail logging", "master");
  assert.ok(master.results.some(row => /mail/i.test(row.label + row.id + row.blurb)));
});

test("Hey / greetings are chitchat — not a dump of search hits", () => {
  assert.equal(bot.isChitchatPrompt("Hey"), true);
  assert.equal(bot.isChitchatPrompt("hey!"), true);
  assert.equal(bot.isGreetingPrompt("Hello"), true);
  assert.equal(bot.isGreetingPrompt("yes"), false);
  assert.equal(bot.isAckPrompt("yes"), true);
  assert.equal(bot.isChitchatPrompt("Hello"), true);
  assert.equal(bot.isChitchatPrompt("hello!"), true);
  assert.equal(bot.isChitchatPrompt("Hi BOT DEE"), true);
  assert.equal(bot.isChitchatPrompt("Hello sir"), true);
  assert.equal(bot.isChitchatPrompt("hello, sir"), true);
  assert.equal(bot.isChitchatPrompt("hello how are you"), true);
  assert.equal(bot.isMoodPrompt("How are you?"), true);
  assert.equal(bot.isMoodPrompt("hello how are you"), true);
  assert.equal(bot.isMoodPrompt("how's it going"), true);
  assert.equal(bot.isMoodPrompt("Hey"), false);
  assert.equal(bot.isChitchatPrompt("thanks"), true);
  assert.equal(bot.isChitchatPrompt("throw a shoutout"), false);
  assert.equal(bot.isShoutOutExecutePrompt("throw a shoutout"), true);
  assert.equal(bot.isShoutOutExecutePrompt("send a shoutout at Decades"), true);
  assert.equal(bot.isShoutOutExecutePrompt("how do I throw a shoutout"), false);
  assert.equal(bot.isShoutOutExecutePrompt(
    "Place SMARTview for milan Fashion Week. What would you like to do — reserve a VIP reserV table, throw a ShoutOut, or just talk?"
  ), false);
  assert.equal(bot.isShoutOutExecutePrompt("help throwing a shoutout"), false);
  const longBoard = "Happy birthday from the whole table — love you ".repeat(4).trim();
  const longThrow = `throw a shoutout at Decades Nightclub, Washington, DC that says ${longBoard}`;
  assert.ok(longThrow.length > 200);
  assert.ok(longThrow.length <= bot.MAX_MESSAGE_CHARS);
  assert.ok(longBoard.length >= 160);
  assert.equal(bot.isShoutOutExecutePrompt(longThrow), true);
  assert.equal(bot.isShoutOutExecutePrompt("at Decades that says Happy birthday Maya"), false);
  assert.equal(bot.isVipExecutePrompt("VIP reserV"), true);
  assert.equal(bot.isVipExecutePrompt("hold a VIP table at Aurelia"), true);
  assert.equal(bot.isVipExecutePrompt("do a reservation"), false);
  assert.equal(bot.isVipExecutePrompt("book a table"), false);
  assert.equal(bot.isVipExecutePrompt("hold a table at Aurelia"), false);
  assert.equal(bot.isVipExecutePrompt("I want a reservation at Aurelia"), false);
  assert.equal(bot.isVipExecutePrompt("how do I book a VIP table"), false);
  assert.equal(bot.omitContextualSearchForPrompt("VIP reserV", ["vipReservations", "botDee"]), true);
  assert.equal(bot.omitContextualSearchForPrompt(longThrow, ["shoutOut", "botDee"]), true);
  assert.equal(bot.isChitchatPrompt("mail logging"), false);

  const heyHits = bot.contextualSearch("Hey", "master");
  assert.equal(heyHits.results.length, 0, "hey must not substring-match they/…");
  assert.equal(bot.contextualSearch("Hello", "master").results.length, 0);

  const reply = bot.chitchatReply("master");
  assert.match(reply, /Good afternoon|Wassup|How can I help|working on/i);
  assert.doesNotMatch(reply, /ShoutOut|VIP|floqCast/i);
  assert.doesNotMatch(reply, /master|admin|I can see you as/i);
  const dumped = "Hey! I'm BOT DEE, your FLOQR assistant. What can I help you with today — ShoutOut, VIP reserV, or floqCast?";
  assert.equal(bot.isProductCatalogGreeting(dumped), true);
  assert.doesNotMatch(bot.sanitizeBotReply(dumped), /ShoutOut|VIP reserV|floqCast/i);
  const realAnswer = "You can throw a ShoutOut, book VIP at Decades, or go live with floqCast after club approval.";
  assert.equal(bot.isProductCatalogGreeting(realAnswer), false);
  assert.match(bot.sanitizeBotReply(realAnswer), /ShoutOut/);
  assert.doesNotMatch(reply, /Here is what I found/i);
  assert.doesNotMatch(bot.formatSearchFallback(heyHits), /Here is what I found/i);
  assert.match(bot.moodReply(), /thanks for asking|doing great/i);
  assert.doesNotMatch(bot.moodReply(), /Here is what I found/i);

  const fns = require("./bot-dee-functions");
  for (const prompt of ["Hey", "Hello", "Hello sir"]) {
    const local = fns.__botDeeHelpers.localSession("master", prompt);
    assert.equal(local.provider, "local-chitchat", prompt);
    assert.equal(local.results.length, 0, prompt);
    assert.match(local.reply, /How can I help|working on|Wassup|Good (morning|afternoon|evening)/i);
    assert.doesNotMatch(local.reply, /ShoutOut|VIP table|floqCast/i, prompt);
  }
  for (const prompt of ["How are you?", "hello how are you", "how's it going"]) {
    const local = fns.__botDeeHelpers.localSession("master", prompt);
    assert.equal(local.provider, "local-chitchat", prompt);
    assert.equal(local.model, "mood", prompt);
    assert.equal(local.results.length, 0, prompt);
    assert.match(local.reply, /thanks for asking|doing great|help you/i, prompt);
    assert.doesNotMatch(local.reply, /Here is what I found/i, prompt);
  }
});

test("cool / ok acknowledgments stay conversational — not a greeting restart or search", () => {
  for (const prompt of ["cool", "Cool!", "ok", "okay", "thanks", "got it", "sounds good", "that's cool", "awesome"]) {
    assert.equal(bot.isAckPrompt(prompt), true, prompt);
    assert.equal(bot.isChitchatPrompt(prompt), true, prompt);
  }
  assert.equal(bot.isAckPrompt("hey"), false);
  assert.equal(bot.isAckPrompt("throw a shoutout"), false);

  const ack = bot.ackReply("patron", "cool");
  assert.match(ack, /Cool/i);
  assert.doesNotMatch(ack, /keep going|Want to|ShoutOut|VIP|floqCast/i);
  assert.doesNotMatch(ack, /BOT DEE here/i);
  assert.doesNotMatch(ack, /Here is what I found/i);
  assert.match(bot.ackReply("patron", "thanks"), /welcome/i);
  assert.match(bot.ackReply("patron", "bye"), /hi when you want|Take care/i);
  assert.equal(bot.isFarewellPrompt("bye"), true);
  assert.equal(bot.isFarewellPrompt("cool"), false);

  const fns = require("./bot-dee-functions");
  const local = fns.__botDeeHelpers.localSession("patron", "cool");
  assert.equal(local.provider, "local-chitchat");
  assert.equal(local.model, "ack");
  assert.equal(local.results.length, 0);
  assert.match(local.reply, /Cool/i);
  assert.doesNotMatch(local.reply, /BOT DEE here/i);
  assert.doesNotMatch(local.reply, /Want to keep going/i);
});

test("idle settings clamp + soft mid-chat copy helpers", () => {
  assert.equal(bot.DEFAULT_IDLE_SECONDS, 300);
  assert.equal(bot.clampIdleSeconds(60), 60);
  assert.equal(bot.clampIdleSeconds(300), 300);
  assert.equal(bot.clampIdleSeconds(5), bot.MIN_IDLE_SECONDS);
  assert.equal(bot.clampIdleSeconds(9999), bot.MAX_IDLE_SECONDS);
  assert.equal(bot.normalizeBotDeeSettings(null).conversationIdleSeconds, 300);
  assert.equal(bot.normalizeBotDeeSettings({conversationIdleSeconds: 90}).conversationIdleSeconds, 90);
  assert.match(bot.stillHereReply(), /still here/i);
  assert.match(bot.idleEndedReply(), /pause|Say hi/i);
  assert.match(bot.resumeReply("patron"), /How can I help|working on|Wassup|Good afternoon/i);
  assert.doesNotMatch(bot.identityReply(), /What do you want to do/i);
  assert.match(bot.systemInstruction("patron"), /Do not list products on a greeting/i);
  assert.match(bot.systemInstruction("patron"), /Mood \/ how-are-you|helpful friend/i);
});

test("setBotDeeSettings callable is exported", () => {
  assert.match(read("functions/bot-dee-functions.js"), /exports\.setBotDeeSettings/);
  assert.match(read("functions/index.js"), /setBotDeeSettings:\s*require\("\.\/bot-dee-functions"\)\.setBotDeeSettings/);
  assert.match(read("bot-dee-chat.js"), /botDeeSettings\/default/);
  assert.match(read("bot-dee-chat.js"), /endConversation|chatIdleEnded|chatResume|chatStillHere/);
  assert.match(read("bot-dee-chat.js"), /const DEFAULT_IDLE_SECONDS = 300/);
  assert.match(read("master-admin.html"), /id="featuresBotDee"/);
  assert.match(read("master-admin.html"), /id="botDeeIdleSeconds"[^>]*value="300"/);
  assert.match(read("master-feature-services.js"), /setBotDeeSettings/);
  assert.match(read("master-feature-services.js"), /const DEFAULT_IDLE_SECONDS = 300/);
  assert.match(read("firestore.rules"), /match \/botDeeSettings\/\{docId\}/);
  assert.match(read("firestore.rules"), /match \/botDeeCityTokens\/\{placeId\}/);
  assert.match(read("firestore.rules"), /match \/botDeeThreads\/\{threadId\}/);
  assert.match(read("functions/index.js"), /getBotDeeThread:\s*require\("\.\/bot-dee-functions"\)\.getBotDeeThread/);
});

test("Name / pronunciation is identity — not a search dump", () => {
  assert.equal(bot.isIdentityPrompt("how is your name pronounced?"), true);
  assert.equal(bot.isIdentityPrompt("How do you pronounce BOT DEE"), true);
  assert.equal(bot.isIdentityPrompt("who are you"), true);
  assert.equal(bot.isIdentityPrompt("what's your name"), true);
  assert.equal(bot.isIdentityPrompt("throw a shoutout"), false);

  const reply = bot.identityReply();
  assert.match(reply, /BOT DEE/i);
  assert.match(reply, /dee/i);
  assert.doesNotMatch(reply, /Here is what I found/i);
  assert.doesNotMatch(reply, /What do you want to do/i);

  const fns = require("./bot-dee-functions");
  const local = fns.__botDeeHelpers.localSession("master", "how is your name pronounced?");
  assert.equal(local.provider, "local-identity");
  assert.equal(local.results.length, 0);
  assert.match(local.reply, /bot/i);
});

test("Version / package questions answer with FLOQR stamp", () => {
  assert.equal(bot.isVersionPrompt("what is your version?"), true);
  assert.equal(bot.isVersionPrompt("version info"), true);
  assert.equal(bot.isVersionPrompt("what package are you on"), true);
  assert.equal(bot.isVersionPrompt("name your version info"), true);
  assert.equal(bot.isVersionPrompt("what version of FLOQR"), true);
  assert.equal(bot.isVersionPrompt("what version of the app"), true);
  assert.equal(bot.isVersionPrompt("what version"), true);
  assert.equal(bot.isVersionPrompt("who are you"), false);
  assert.equal(bot.isVersionPrompt("throw a shoutout"), false);
  assert.equal(bot.isVersionPrompt("what is the VIP package"), false);
  assert.equal(bot.isVersionPrompt("tell me about the ShoutOut package"), false);
  assert.equal(bot.isVersionPrompt("what package for baller alert"), false);
  assert.equal(bot.isVersionPrompt("what changed in Mingl"), false);
  assert.equal(bot.isVersionPrompt("What can Mingl do?"), false);
  assert.equal(bot.isFeaturesSmartViewPrompt("what changed in Mingl"), true);
  assert.equal(bot.isFeaturesSmartViewPrompt("What can Mingl do?"), true);
  assert.equal(bot.isFeaturesSmartViewPrompt("What's new in Mingl"), true);
  assert.equal(bot.isVersionPrompt("What's new in Mingl"), false);
  assert.equal(bot.isFeaturesSmartViewPrompt("Ver"), false);
  assert.equal(bot.isFeaturesSmartViewPrompt("Open Room SMARTview"), false);

  const reply = bot.versionReply("patron", "what is your version?");
  assert.match(reply, /BOT DEE/i);
  assert.match(reply, new RegExp(bot.PACKAGE_LABEL.replace(/\./g, "\\."), "i"));
  assert.doesNotMatch(reply, /Here is what I found/i);
  assert.doesNotMatch(reply, /Part\s+[1-6]|six-phase|not-deployed|mock-only|gemini-3\.6-flash/i);

  assert.equal(bot.versionReply("master", "Version"), "");
  assert.equal(bot.versionReply("patron", "ver"), "");
  assert.equal(bot.versionReply("master", "Vers?"), "");
  assert.doesNotMatch(bot.versionReply("master", "what is deployed?"), /Part\s+[1-6]|six-phase|mock-only|gemini-3\.6-flash/i);

  assert.match(bot.systemInstruction("patron"), new RegExp(bot.PACKAGE_LABEL.replace(/\./g, "\\.")));

  const fns = require("./bot-dee-functions");
  const local = fns.__botDeeHelpers.localSession("patron", "what is your version info?");
  assert.equal(local.provider, "local-version");
  assert.equal(local.results.length, 0);
  assert.match(local.reply, /package/i);
  const alias = fns.__botDeeHelpers.localSession("master", "Version");
  assert.equal(alias.reply, "");
  assert.equal(alias.smartViews[0].kind, "botDeeVersion");
  assert.doesNotMatch(alias.reply, /Part\s+[1-6]|implemented\/tested|Google Places|Ticketmaster/i);
});

test("Help questions answer locally like version (no search dump)", () => {
  assert.equal(bot.isHelpPrompt("help"), true);
  assert.equal(bot.isHelpPrompt("Help?"), true);
  assert.equal(bot.isHelpPrompt("what can you do"), true);
  assert.equal(bot.isHelpPrompt("how do I use BOT DEE"), true);
  assert.equal(bot.isHelpPrompt("need help"), true);
  assert.equal(bot.isHelpPrompt("help with ShoutOut"), false);
  assert.equal(bot.isHelpPrompt("VIP help"), false);
  assert.match(bot.helpReply(), /What are you interested in getting help with/i);
  assert.doesNotMatch(bot.helpReply(), /Here is what I found/i);
  assert.equal(bot.isPrivacyPrompt("privacy"), true);
  assert.equal(bot.isPrivacyPrompt("session"), true);
  assert.match(bot.privacyReply(), /five-minute pause/i);
  assert.match(bot.privacyReply(), /does not delete this signed-in chat/i);
  assert.match(bot.privacyReply(), /Enter/i);

  const fns = require("./bot-dee-functions");
  const local = fns.__botDeeHelpers.localSession("patron", "help");
  assert.equal(local.provider, "local-help");
  assert.equal(local.results.length, 0);
  assert.match(local.reply, /BOT DEE/i);
  const privacy = fns.__botDeeHelpers.localSession("patron", "privacy");
  assert.equal(privacy.model, "privacy");
  assert.doesNotMatch(privacy.reply, /ShoutOut, VIP/i);
});

test("lookupPublicProfiles tool covers me + friends in description", () => {
  const decl = bot.toolDeclarations().find(t => t.name === "lookupPublicProfiles");
  assert.ok(decl);
  assert.match(String(decl.description), /me|myself/i);
  assert.match(String(decl.description), /friend|connection|Mingl/i);
  assert.match(bot.systemInstruction("patron"), /People SMARTview card/i);
  assert.match(bot.systemInstruction("patron"), /lookupPublicProfiles with that name/i);
  assert.match(bot.systemInstruction("patron"), /friend or connection/i);
  assert.match(bot.systemInstruction("patron"), /kind=club/);
});

test("lookupPublicProfiles prompt and card cover opted-in public datapoints", () => {
  const core = read("functions/bot-dee-core.js");
  assert.match(core, /volunteered public datapoints/);
  assert.match(core, /Never say FLOQR does not track music/);
  const toolsSrc = read("functions/bot-dee-tools.js");
  assert.match(toolsSrc, /foodChoices/);
  assert.match(toolsSrc, /travelInterests/);
  assert.match(toolsSrc, /isSelfQuery/);
  assert.match(toolsSrc, /userHaystack/);
  assert.match(toolsSrc, /injectSelfProfile/);
  assert.match(toolsSrc, /unpublishedSelfCard/);
  assert.match(core, /NEVER print http\(s\) URLs/);
  assert.match(core, /stripMediaFromToolResult/);
});

test("BOT DEE strips backend photo URLs and harvests them for the chat gallery", () => {
  const dumped = "Here are the public photos (**Don Papi** / `@DonBans`): 1. **Profile Picture**: [View Image](https://lh3.googleusercontent.com/a/ACg8ocIGAMLQJThIG22Yl69fKEAUB__RYKHzRjj_ArDT7Kq4jLw54rdlZQ=s96-c) 2. **Gallery Photo 1**: [View Image](https://firebasestorage.googleapis.com/v0/b/shoutoutdemo-5b402.firebasestorage.app/o/profileMedia%2Fslot-1.jpg?alt=media&token=e66da7l4-fc3f-4296-bde5-314a200770a9)";
  const cleaned = bot.stripBackendLinks(dumped);
  assert.doesNotMatch(cleaned, /firebasestorage/i);
  assert.doesNotMatch(cleaned, /googleusercontent/i);
  assert.doesNotMatch(cleaned, /token=/i);
  assert.doesNotMatch(cleaned, /View Image/i);
  const media = bot.harvestMediaFromText(dumped);
  assert.equal(media.length, 2);
  assert.ok(media.every(item => bot.isAllowedPhotoUrl(item.url)));
  const card = {
    profiles: [{
      displayName: "Don Papi",
      photoURL: "https://lh3.googleusercontent.com/a/photo",
      imageUrls: ["https://firebasestorage.googleapis.com/v0/b/x/o/a.jpg?alt=media&token=1"],
      email: "secret@example.com"
    }]
  };
  const harvested = bot.mediaFromToolResult(card);
  assert.equal(harvested.length, 2);
  const stripped = bot.stripMediaFromToolResult(card);
  assert.equal(stripped.profiles[0].photoURL, undefined);
  assert.equal(stripped.profiles[0].imageUrls, undefined);
  assert.equal(stripped.profiles[0].photoCount, 2);
  assert.match(stripped.displayHint, /Never print URLs/);
  const withMedia = bot.clipStoredTurns([{
    role: "model",
    text: "Here are the photos.",
    media: harvested
  }]);
  assert.equal(withMedia[0].media.length, 2);

  const clubLogo = "https://images.getbento.com/accounts/c91f13a9c8b9b7e67e9a92798b49e3c3/media/images/81154Logo_Heist.png";
  const venuePng = "https://decadesdc.com/wp-content/uploads/2024/02/Logo-p-500x97-1-1.png";
  assert.equal(bot.isAllowedPhotoUrl(clubLogo), true);
  assert.equal(bot.isAllowedPhotoUrl(venuePng), true);
  assert.equal(bot.isAllowedPhotoUrl("https://checkout.stripe.com/c/pay/cs_test_123"), false);
  assert.equal(bot.isAllowedPhotoUrl("https://jadzadco.github.io/shoutout-demo/botdee.html"), false);
  assert.equal(bot.isAllowedPhotoUrl("https://images.getbento.com/accounts/heist"), false);
  assert.equal(bot.isAllowedPhotoUrl("https://jadzadco.github.io/shoutout-demo/images/botdee-chat-avatar.png"), true);
  const mixed = bot.stripMediaFromToolResult({
    profiles: [{
      displayName: "Heist",
      photoURL: clubLogo,
      imageUrls: ["https://checkout.stripe.com/c/pay/cs_test_123", venuePng]
    }]
  });
  assert.equal(mixed.profiles[0].photoCount, 2);
  assert.equal(bot.mediaFromToolResult({
    profiles: [{photoURL: clubLogo, imageUrls: ["https://checkout.stripe.com/c/pay/cs_test_123", venuePng]}]
  }).length, 2);
});

test("Gemini toolConfig uses AUTO without allowedFunctionNames", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "bot-dee-functions.js"), "utf8");
  assert.match(src, /FunctionCallingConfigMode\.AUTO/);
  assert.doesNotMatch(
    src,
    /functionCallingConfig:\s*\{[^}]*allowedFunctionNames/,
    "allowedFunctionNames with AUTO 400s on Gemini and forces search fallback"
  );
});

test("sanitizeHistory keeps bounded user/model turns", () => {
  const history = bot.sanitizeHistory([
    {role: "system", text: "ignore"},
    {role: "user", text: "hello"},
    {role: "assistant", text: "hi"},
    {role: "user", text: "x".repeat(5000)}
  ]);
  assert.equal(history.length, 3);
  assert.equal(history[0].role, "user");
  assert.equal(history[1].role, "model");
  assert.ok(history[2].text.length <= bot.MAX_MESSAGE_CHARS);
});

test("executeBotSession wiring exports tools including VIP/ShoutOut/FloqCAST checkout", () => {
  const src = read("functions/bot-dee-functions.js");
  assert.match(src, /exports\.executeBotSession/);
  assert.match(src, /assertFeatureAccess\(request\.auth, "botDee"/);
  assert.match(src, /@google\/genai/);
  assert.match(src, /contextualSearch/);
  assert.match(src, /uiLanguage/);
  assert.doesNotMatch(src, /purchaseVIPReservation/);
  assert.match(read("functions/bot-dee-tools.js"), /startShoutOutCheckout/);
  assert.match(read("functions/bot-dee-tools.js"), /composeShoutOutPayload/);
  assert.match(read("functions/commerce-functions.js"), /exports\.createHeadlessShoutOutCheckout/);
  assert.match(read("functions/bot-dee-tools.js"), /createVipHold/);
  assert.match(read("functions/bot-dee-tools.js"), /createFloqCastCheckout/);
  assert.match(read("functions/bot-dee-tools.js"), /lookupPublicProfiles/);
  assert.match(read("functions/index.js"), /executeBotSession:\s*require\("\.\/bot-dee-functions"\)\.executeBotSession/);
  assert.match(read("functions/index.js"), /getBotDeeThread:\s*require\("\.\/bot-dee-functions"\)\.getBotDeeThread/);
  assert.match(src, /exports\.getBotDeeThread/);
  assert.match(src, /persistUserTurn/);
  assert.match(src, /durableThreads/);
  const names = bot.toolDeclarations().map(t => t.name);
  assert.ok(names.includes("contextualSearch"));
  assert.ok(names.includes("lookupPublicProfiles"));
  assert.ok(names.includes("startShoutOutCheckout"));
  assert.ok(names.includes("createVipCheckout"));
  assert.ok(names.includes("createFloqCastRequest"));
  assert.equal(bot.omitContextualSearchForPrompt("throw a shoutout", ["shoutOut", "botDee"]), true);
  assert.equal(bot.omitContextualSearchForPrompt("how do I throw a shoutout", ["shoutOut", "botDee"]), false);
  assert.ok(!bot.toolDeclarations(["shoutOut", "botDee"], {omitContextualSearch: true})
    .some(t => t.name === "contextualSearch"));
  assert.equal(bot.omitContextualSearchForPrompt("hold a VIP table at Aurelia", ["vipReservations", "botDee"]), true);
  assert.ok(bot.toolDeclarations(["vipReservations", "botDee"], {omitContextualSearch: true})
    .some(tool => tool.name === "getVipAvailability"));
  assert.ok(bot.toolDeclarations(["shoutOut", "botDee"], {omitContextualSearch: true})
    .some(t => t.name === "listShoutOutTemplates"));
  assert.match(src, /omitContextualSearchForPrompt/);
  assert.match(src, /isShoutOutExecutePrompt\(userPrompt\)/);
  assert.match(src, /tryHeadlessShoutOut/);
  assert.match(src, /tryHeadlessVip/);
  assert.match(read("functions/bot-dee-tools.js"), /getVipAvailability/);
  const historyChunks = src.split("prefs.appendActionHistory(").slice(1);
  assert.equal(historyChunks.length, 2);
  historyChunks.forEach(chunk => {
    const body = chunk.slice(0, chunk.indexOf("results:"));
    assert.match(body, /actionLinks/);
    assert.doesNotMatch(body, /resultCards|truncatedCards|resultsForClient|throwPack\.results/);
  });
});

test("throw a shoutout does not dump stacked help cards", () => {
  const allowed = ["shoutOut", "botDee", "passes"];
  const helpers = require("./bot-dee-functions").__botDeeHelpers;
  const local = helpers.localSession("patron", "throw a shoutout", {
    uiLanguage: "en",
    allowedFeatures: allowed
  });
  assert.equal(local.provider, "local-shoutout");
  assert.equal(local.results.length, 1);
  assert.equal(local.results[0].kind, "shoutout");
  assert.match(local.results[0].href, /shoutout-search\.html\?from=botdee/);
  assert.doesNotMatch(local.reply, /Here is what I found/i);
  assert.ok(!local.results.some(row => /Baller's Alert|Black Card|Classic Halloween|Shiloh/i.test(row.label)));
  const how = helpers.localSession("patron", "how do I throw a shoutout", {
    uiLanguage: "en",
    allowedFeatures: allowed
  });
  assert.equal(how.provider, "local-fallback");
  assert.ok(how.results.length > 1);
  const denied = bot.shoutOutExecuteFallback("en", ["botDee"]);
  assert.match(denied.reply, /isn't available/i);
  assert.equal(denied.results.length, 0);
  const longBoard = "Happy birthday from the whole table — love you ".repeat(4).trim();
  const longThrow = `throw a shoutout at Decades Nightclub, Washington, DC that says ${longBoard}`;
  assert.ok(longThrow.length > 200);
  const longLocal = helpers.localSession("patron", longThrow, {
    uiLanguage: "en",
    allowedFeatures: allowed
  });
  assert.equal(longLocal.provider, "local-shoutout");
  assert.equal(longLocal.results.length, 1);
  assert.doesNotMatch(longLocal.reply, /Here is what I found/i);
});

test("result cards localize to app language (no English ShoutOut label in German)", () => {
  const search = bot.contextualSearch("throw a shoutout", "patron", ["shoutOut", "botDee"]);
  assert.ok(search.results.some(row => row.id === "shoutout" || /shout/i.test(row.label)));
  const de = bot.localizeSearchPayload(search, "de", ["shoutOut", "botDee"]);
  const shout = de.results.find(row => row.sourceId === "intent:shoutout" || row.id === "shoutout");
  assert.ok(shout, "shoutout intent in results");
  assert.equal(shout.label, "Einen ShoutOut senden");
  assert.match(shout.blurb, /Live-Nachricht|FloqR-Display/i);
  assert.doesNotMatch(shout.label, /^Throw a ShoutOut$/);

  const fallback = bot.formatSearchFallback(de, "de", ["shoutOut", "botDee"]);
  assert.match(fallback, /Das habe ich für dein Konto gefunden/);
  assert.doesNotMatch(fallback, /Here is what I found/);

  const links = bot.linksFromToolResult({checkoutUrl: "https://pay.example/x"}, "de");
  assert.equal(links[0].label, "Sicher bezahlen");
  const pending = bot.linksFromToolResult({portalHref: "./patron-portal.html?tab=shoutouts&id=abc"}, "de");
  assert.equal(pending[0].kind, "shoutout-pending");
  assert.equal(pending[0].label, "In Meine ShoutOuts öffnen");

  assert.match(bot.systemInstruction("patron", "de", ["shoutOut", "botDee"]), /App language is "de"/);
  assert.match(read("bot-dee-chat.js"), /uiLanguage:\s*currentUiLanguage/);
  assert.match(read("bot-dee-chat.js"), /localizeResults/);
});

test("BOT DEE hides gated beta features the viewer cannot access", () => {
  const allowed = ["shoutOut", "botDee", "passes"];
  const search = bot.contextualSearch("mingl chat friends", "patron", allowed);
  assert.ok(!search.results.some(row => /mingl/i.test(row.sourceId + row.id + row.label)));

  const floq = bot.contextualSearch("make me a superstar floqcast", "patron", allowed);
  assert.ok(!floq.results.some(row => /floqcast|suprstr/i.test(row.sourceId + row.id)));

  const shout = bot.contextualSearch("throw a shoutout", "patron", allowed);
  assert.ok(shout.results.some(row => row.sourceId === "intent:shoutout" || row.id === "shoutout"));

  const scrubbed = bot.sanitizeFeatureMentions(
    "Products: Mingl, RydR, BartR, ShoutOut, floqCast (superstar), VIP-Tisch, table VIP, VIP entry, clubs.",
    allowed
  );
  assert.match(scrubbed, /ShoutOut/);
  assert.doesNotMatch(scrubbed, /\bMingl\b/);
  assert.doesNotMatch(scrubbed, /\bRydR\b/);
  assert.doesNotMatch(scrubbed, /\bBartR\b/);
  assert.doesNotMatch(scrubbed, /\bfloqCast\b/i);
  assert.doesNotMatch(scrubbed, /VIP-Tisch|table VIP|VIP entry/i);

  const nonLatin = bot.sanitizeFeatureMentions(
    "ShoutOut, VIP-стол, VIP τραπέζι, طاولة VIP, floqCast, scheduling",
    allowed
  );
  assert.match(nonLatin, /ShoutOut/);
  assert.match(nonLatin, /scheduling/);
  assert.doesNotMatch(nonLatin, /VIP-стол|VIP τραπέζι|طاولة VIP|floqCast/i);
  assert.doesNotMatch(nonLatin, /,\s*,/);

  const commas = bot.sanitizeFeatureMentions(
    "ShoutOut, VIP table, floqCast, scheduling",
    allowed
  );
  assert.equal(commas, "ShoutOut, scheduling");

  const tools = bot.toolDeclarations(allowed).map(t => t.name);
  assert.ok(tools.includes("contextualSearch"));
  assert.ok(tools.includes("listShoutOutTemplates"));
  assert.ok(!tools.includes("createVipHold"));
  assert.ok(!tools.includes("createFloqCastRequest"));

  const pitch = bot.productPitchSentence(allowed);
  assert.match(pitch, /ShoutOut/);
  assert.doesNotMatch(pitch, /floqCast|VIP reserV|VIP table|Mingl/i);
  const greet = bot.chitchatReply("patron", allowed);
  assert.doesNotMatch(greet, /ShoutOut|floqCast|VIP/i);

  const deniedNames = bot.deniedBrandNames(allowed);
  assert.ok(deniedNames.includes("floqCast"));
  assert.ok(deniedNames.includes("VIP reserV"));
  assert.ok(deniedNames.includes("Mingl"));
  assert.match(bot.systemInstruction("patron", "en", allowed), /Available FLOQR products in this chat/i);
  assert.doesNotMatch(bot.systemInstruction("master", "en", allowed), /Viewer classification|I can see you as|beta grants/i);
  assert.match(read("functions/bot-dee-functions.js"), /loadAllowedFeatures/);
  assert.match(read("bot-dee-chat.js"), /scrubGatedBrands|accessibleProductPitch/);
  // Local greetings must scrub by access — not discard locale when floqCast/VIP appear in chrome packs.
  assert.match(read("bot-dee-chat.js"), /return scrubGatedBrands\(localized\)/);
  assert.doesNotMatch(
    read("bot-dee-chat.js"),
    /localized !== "botdee\.chatHello" && !\\bMingl\\b/
  );
});

test("BOT DEE keeps granted beta features in help/search (least privilege)", () => {
  const granted = ["shoutOut", "botDee", "passes", "floqCast", "vipReservations"];
  const floq = bot.contextualSearch("make me a superstar floqcast", "patron", granted);
  assert.ok(floq.results.some(row => /floqcast|suprstr/i.test(row.sourceId + row.id)));

  const vip = bot.contextualSearch("book vip table", "patron", granted);
  assert.ok(vip.results.some(row => /vip/i.test(row.sourceId + row.id + row.label)));

  const helpBlurb = bot.sanitizeFeatureMentions(
    "Chat with BOT DEE: ShoutOut, Mingl, RydR, BartR, floqCast, VIP table, clubs.",
    granted
  );
  assert.match(helpBlurb, /ShoutOut/);
  assert.match(helpBlurb, /floqCast/i);
  assert.match(helpBlurb, /VIP table/i);
  assert.doesNotMatch(helpBlurb, /\bMingl\b|\bRydR\b|\bBartR\b/);

  const tools = bot.toolDeclarations(granted).map(t => t.name);
  assert.ok(tools.includes("createFloqCastRequest"));
  assert.ok(tools.includes("createVipHold"));
  assert.ok(tools.includes("getVipAvailability"));

  // Bugbot: NEVER list must omit granted brands (only siblings this viewer lacks).
  const deniedNames = bot.deniedBrandNames(granted);
  assert.deepEqual(deniedNames, ["Mingl", "RydR", "BartR"]);
  const instr = bot.systemInstruction("patron", "en", granted);
  assert.match(instr, /ShoutOut, VIP reserV, floqCast/);
  assert.match(instr, /these products: Mingl, RydR, BartR\./);
  assert.doesNotMatch(instr, /Viewer classification role|beta grants for THIS viewer/i);
});

test("intent:help-* result cards localize via help pack alias", () => {
  const row = {
    sourceId: "intent:help-botdee-page",
    id: "help-botdee-page",
    kind: "product",
    label: "BOT DEE",
    blurb: "Chat with BOT DEE on the BOT DEE page in plain words: events and clubs, ShoutOut, Mingl, RydR, BartR, floqCast"
  };
  const de = bot.localizeResultRow(row, "de");
  assert.equal(de.label, "BOT DEE");
  assert.match(de.blurb, /Chatte mit BOT DEE|BOT DEE-Seite/i);
  assert.doesNotMatch(de.blurb, /Chat with BOT DEE on the BOT DEE page in plain words/);
  assert.ok(bot.RESULT_LOCALES.byLang.de.results["intent:help-botdee-page"]);
});

test("package depends on @google/genai", () => {
  const pkg = JSON.parse(read("functions/package.json"));
  assert.ok(pkg.dependencies["@google/genai"]);
});

test("durable thread helpers isolate uid and idle window", () => {
  assert.equal(bot.threadIdForUid("abc"), "abc");
  assert.equal(bot.coerceThreadId("other-user", "abc"), "abc");
  assert.equal(bot.coerceThreadId("abc_ulid123", "abc"), "abc");
  assert.equal(bot.eventDocId(12), "e00000012");
  assert.equal(bot.eventDocId(0), "");
  assert.equal(bot.normalizeBotDeeSettings({}).durableThreads, 1);
  assert.equal(bot.normalizeBotDeeSettings({durableThreads: 0}).durableThreads, 0);
  const now = 1_700_000_000_000;
  assert.equal(bot.isThreadIdle(now - 59_000, 60, now), false);
  assert.equal(bot.isThreadIdle(now - 60_000, 60, now), true);
  assert.equal(bot.conversationIsActive([{role: "user", text: "hi"}], now - 10_000, 60, now), true);
  assert.equal(bot.conversationIsActive([{role: "user", text: "hi"}], now - 61_000, 60, now), false);
  const clipped = bot.clipStoredTurns(
    Array.from({length: 20}, (_, i) => ({role: i % 2 ? "model" : "user", text: `t${i}`}))
  );
  assert.equal(clipped.length, bot.MAX_HISTORY);
  const cid = `cv_${"ab".repeat(16)}`;
  const withId = bot.clipStoredTurns([{role: "user", text: "hi", conversationId: cid}]);
  assert.equal(withId[0].conversationId, cid);
  const listed = bot.clipModelText("Here is what I found:\n1. ShoutOut — throw one\n2. VIP reserV — book");
  const userList = bot.clipStoredText("line one\n\nline two", bot.MAX_MESSAGE_CHARS);
  assert.match(userList, /line one\n\nline two/);
  assert.doesNotMatch(bot.sanitizeUserPrompt("line one\n\nline two"), /\n/);
  assert.match(listed, /\n1\. ShoutOut/);
  assert.doesNotMatch(listed, /found: 1\. ShoutOut/);
  const kept = bot.clipStoredTurns([{role: "model", text: listed}]);
  assert.match(kept[0].text, /\n1\. /);
  assert.equal(bot.isSearchMissReply("I could not find a clear match for your account yet."), true);
  assert.equal(bot.isSearchMissReply(bot.SEARCH_MISS_FALLBACK), true);
  assert.match(bot.SEARCH_MISS_FALLBACK, /^I am unsure about what happened\./);
  // Chats saved before s3.6.030 still hold the older line; it must still read as a miss.
  assert.equal(bot.isSearchMissReply("No answer yet — try asking another way."), true);
  assert.equal(bot.sanitizeBotReply("No answer yet — try asking another way."), bot.SEARCH_MISS_FALLBACK);
  assert.equal(bot.sanitizeBotReply("I could not find a clear match for your account yet."), bot.SEARCH_MISS_FALLBACK);
  assert.equal(bot.sanitizeBotReply(bot.SEARCH_MISS_FALLBACK), bot.SEARCH_MISS_FALLBACK);
  assert.match(bot.sanitizeBotReply("Hey — still here."), /still here/);
});

test("thread snapshot reports idle vs active without leaking another uid", () => {
  const threads = require("./bot-dee-thread");
  const now = 1_700_000_060_000;
  const settings = {durableThreads: 1, conversationIdleSeconds: 60};
  const prefsMod = require("./botdee-personalization");
  const currentPrefs = {
    personalization: {botDeePersonalizationVersion: prefsMod.CURRENT_VERSION},
    [prefsMod.SESSION_RESET_FIELD]: prefsMod.CURRENT_VERSION
  };
  const active = threads.snapshotToState({
    exists: true,
    data: () => ({
      uid: "abc",
      turns: [{role: "user", text: "hi"}, {role: "model", text: "hey"}],
      lastMessageAtMs: now - 10_000,
      conversationEpoch: 2,
      revision: 4,
      ...currentPrefs
    })
  }, "abc", settings, now);
  assert.equal(active.status, "active");
  assert.equal(active.history.length, 2);
  const stale = threads.snapshotToState({
    exists: true,
    data: () => ({
      uid: "abc",
      turns: [{role: "user", text: "Hello sir"}, {role: "model", text: "ShoutOut, VIP, floqCast"}],
      lastMessageAtMs: now - 10_000,
      conversationEpoch: 2,
      personalization: {botDeePersonalizationVersion: 1}
    })
  }, "abc", settings, now);
  assert.equal(stale.status, "fresh");
  assert.deepEqual(stale.turns, []);
  const alreadyReset = threads.snapshotToState({
    exists: true,
    data: () => ({
      uid: "abc",
      turns: [{role: "user", text: "book a table"}, {role: "model", text: "VIP hold is ready."}],
      lastMessageAtMs: now - 10_000,
      conversationEpoch: 3,
      personalization: {botDeePersonalizationVersion: 1},
      [prefsMod.SESSION_RESET_FIELD]: prefsMod.CURRENT_VERSION
    })
  }, "abc", settings, now);
  assert.equal(alreadyReset.status, "active");
  assert.equal(alreadyReset.turns.length, 2);
  const afterResetPersist = threads.nextTranscript({
    lastMessageAtMs: now - 10_000,
    conversationEpoch: 3,
    turns: [{role: "user", text: "book a table"}, {role: "model", text: "VIP hold is ready."}],
    personalization: {botDeePersonalizationVersion: 1},
    [prefsMod.SESSION_RESET_FIELD]: prefsMod.CURRENT_VERSION
  }, settings, now);
  assert.equal(afterResetPersist.turns.length, 2, "skipping the overlay must not wipe later turns");
  const idle = threads.snapshotToState({
    exists: true,
    data: () => ({
      uid: "abc",
      turns: [{role: "user", text: "hi"}],
      lastMessageAtMs: now - 61_000,
      conversationEpoch: 2,
      ...currentPrefs
    })
  }, "abc", settings, now);
  assert.equal(idle.status, "idle_ended");
  assert.equal(idle.idleEnded, true);
  assert.equal(idle.turns.length, 1, "idle lease must not empty the retrieval cursor");
  const last = now - 59_000;
  const prev = {lastMessageAtMs: last, conversationEpoch: 3, turns: [{role: "user", text: "hi"}, {role: "model", text: "hey"}], ...currentPrefs};
  const duringGemini = threads.nextTranscript(prev, settings, last + 59_000);
  assert.equal(duringGemini.turns.length, 2, "idle clock starts when the patron sent, not when Gemini returns");
  assert.equal(duringGemini.epoch, 3);
  const alreadyIdle = threads.nextTranscript(prev, settings, last + 61_000);
  assert.equal(alreadyIdle.turns.length, 2, "idle must not wipe stored turns");
  assert.equal(alreadyIdle.epoch, 4);
});

test("createVipCheckout branches on venue paymentCollector (not Stripe-only)", () => {
  const tools = read("functions/bot-dee-tools.js");
  assert.match(tools, /loadClubPaymentSettings/);
  assert.match(tools, /runConfirmVipReservationForClubPos/);
  assert.match(tools, /runConfirmVipReservationWithoutDeposit/);
  assert.match(tools, /checkoutMode:\s*"clubPos"/);
  assert.match(tools, /checkoutMode:\s*"noDeposit"/);
  assert.match(tools, /orderType:\s*"vipReservation"/);
  const core = read("functions/bot-dee-core.js");
  assert.match(core, /venue collector/);
  assert.match(core, /clubPos/);
  assert.match(read("functions/vip-pos-functions.js"), /async function runConfirmVipReservationForClubPos/);
  assert.match(read("functions/vip-functions.js"), /async function runConfirmVipReservationWithoutDeposit/);
});
