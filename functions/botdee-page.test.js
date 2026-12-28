"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("BOT DEE page is botdee.html and every entry point goes there", () => {
  const nav = read("floqr-nav.js");
  assert.match(nav, /intentSearchHome\(\) \{\s*return buildUrl\("\.\/botdee\.html"\);/);
  assert.match(nav, /start === "intent"[\s\S]{0,200}location\.replace\(buildUrl\("\.\/botdee\.html"/, "old ?start=intent links redirect");
  assert.match(read("index.html"), /id="intentSearchBtnCard"[^>]*class="[^"]*botdee-icon-card[^"]*"[^>]*href="\.\/botdee\.html\?from=search"/);
  assert.match(read("index.html"), /intentSearchBtnCard[\s\S]*?botdee-(?:nightlife|traditional|whiteblack)\.jpg/);
  assert.match(read("styles.css"), /\.botdee-icon-face,\.floqcast-icon-face,\.shoutout-icon-face,\.vip-icon-face,\.settings-icon-face(?:,\.[a-z]+-icon-face)*\{[^}]*background:transparent/);
  assert.ok(fs.existsSync(path.join(root, "botdee.html")), "botdee.html is the canonical page");
  assert.equal(fs.existsSync(path.join(root, "floqai.html")), false, "floqai.html removed");
  assert.equal(fs.existsSync(path.join(root, "floqai-search.html")), false, "floqai-search.html removed");
  assert.match(read("floqr-feature-services.js"), /key: "botDee"[^}]*route: "\.\/botdee\.html"/);
  assert.match(read("functions/feature-services-core.js"), /key: "botDee"[^}]*route: "\.\/botdee\.html"/);
  assert.match(read("floqr-feature-services.js"), /label: "BOT DEE"/);
  assert.match(read("functions/feature-services-core.js"), /label: "BOT DEE"/);
  assert.match(read("global-profile-status.js"), /intentSearchHome/);
});

test("BOT DEE header is title only — no ? bubble or Showing answers for…", () => {
  const html = read("botdee.html");
  assert.match(html, /botdee-chat-header-main/);
  assert.match(html, /botdee-title-row feature-landing-title-row/);
  assert.match(html, /id="botDeeChatsToggle"/);
  assert.match(html, /id="botDeeChatsPanel"/);
  assert.match(html, /data-i18n="nav\.backToSearchArrow"/);
  assert.match(html, /floqr-page-title"[^>]*data-i18n="page\.botdee\.title"/);
  assert.doesNotMatch(html, /id="botDeePrefsOpen"|botdee-prefs-row/);
  assert.match(html, /id="botDeePersonalizationDialog"/);
  assert.doesNotMatch(html, /help-popout|botdee-help-popout|botDeeScopeNote|Showing answers for/);
  assert.doesNotMatch(html, /aria-label="Help"|summary[^>]*>\?</);
  assert.match(read("bot-dee-chat.js"), /isProductCatalogGreeting/);
  assert.match(read("patron-portal.html"), /id="botDeePersonalizationPanel"/);
  assert.match(read("patron-portal.html"), /id="botDeePrefName"/);
  assert.match(read("patron-portal.html"), /class="botdee-pref-demeanor-list"/);
  assert.match(read("patron-portal.html"), /class="botdee-pref-demeanor-option"/);
  assert.match(read("botdee.html"), /class="botdee-pref-demeanor-list"/);
  assert.match(read("botdee.html"), /class="botdee-pref-demeanor-option"/);
  assert.match(read("admin.css"), /\.portal-botdee-panel input\[type=radio\][^}]*-webkit-appearance:none/);
  assert.match(read("admin.css"), /\.portal-botdee-panel input\[type=radio\][^}]*max-width:22px/);
  assert.match(read("admin.css"), /label\.botdee-pref-demeanor-option[^{]*\{[^}]*grid-template-columns:22px minmax\(0,1fr\)/);
  assert.match(read("admin.css"), /label\.botdee-pref-demeanor-option[^{]*\{[^}]*overflow-wrap:normal/);
  assert.match(read("admin.css"), /label\.botdee-pref-demeanor-option[^{]*\{[^}]*writing-mode:horizontal-tb/);
  assert.match(read("styles.css"), /\.portal-botdee-panel input\[type=radio\][^}]*max-width:22px/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-pref-dialog input\[type="radio"\][^}]*-webkit-appearance: none/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-pref-dialog input\[type="radio"\][^}]*max-width: 22px/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-pref-demeanor-option[^{]*\{[^}]*grid-template-columns: 22px minmax\(0, 1fr\)/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-pref-demeanor-option span[^}]*overflow-wrap: break-word/);
  assert.match(read("patron-portal.html"), /botdee-personalization-ui\.js/);
  assert.match(read("bot-dee-chat.js"), /isVersionPrompt/);
  assert.match(read("bot-dee-chat.js"), /versionReply/);
  assert.match(read("bot-dee-chat.js"), /isHelpPrompt/);
  assert.match(read("bot-dee-chat.js"), /helpReply/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatVersion"/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatHelp"/);
  assert.match(read("functions/bot-dee-core.js"), /function isHelpPrompt/);
  assert.match(read("functions/bot-dee-core.js"), /function helpReply/);
  assert.match(read("functions/bot-dee-functions.js"), /isHelpPrompt\(userPrompt\)/);
  assert.doesNotMatch(read("botdee-page.js"), /showScope|botDeeScopeNote|Showing answers/);
});

test("BOT DEE page is a guarded satellite with chat only (no Quick intent search)", () => {
  const html = read("botdee.html");
  assert.match(html, /<body class="botdee-standalone botdee-page" data-floqr-feature="botDee">/, "off/test feature shows the not-available card, no bounce to event search");
  assert.doesNotMatch(html, /data-floqr-public/);
  assert.match(html, /data-floqr-chrome/);
  assert.match(html, /data-floqr-chrome-icon="botDee"/);
  assert.match(html, /id="botDeeChatPage"/);
  assert.match(html, /id="botDeeTranscript"/);
  assert.match(html, /id="botDeeShoutOutPreviewDock"/);
  assert.ok(html.indexOf("botDeeShoutOutPreviewDock") > html.indexOf("botDeeTranscript"));
  assert.ok(html.indexOf("botDeeChatForm") > html.indexOf("botDeeShoutOutPreviewDock"));
  assert.match(html, /id="botDeeChatForm"/);
  assert.doesNotMatch(html, /botDeeIntentFallback|Quick intent search|intentSearchPage|intentSearchInput/);
  assert.doesNotMatch(html, /intent-search\.js|botdee-search\.js/);
  const order = [
    "firebase-config.js",
    "floqr-session-shell.js",
    "floqr-help-loader.js",
    "floqr-feature-services.js",
    "botdee-personalization-ui.js",
    "bot-dee-chat.js",
    "botdee-page.js"
  ].map(file => html.indexOf(`./${file}`));
  assert.ok(order.every(i => i > 0), "scripts present");
  assert.deepEqual([...order].sort((a, b) => a - b), order, "script order");
  assert.doesNotMatch(html, /botDeeScopeNote|help-popout/);
  assert.doesNotMatch(html, /id="botDeeSettingsBubble"|botDeeMemoryPopout|botDeeMemoryPanel|botdee-upgrade-ui/);
  assert.match(html, /botdee-smartview\.js/);
  assert.match(html, /botdee-smartview\.css/);
  assert.doesNotMatch(html, /botDeeLibraryPanel|botDeeSmartViewDemo|botdee-upgrade-ui/);
  assert.match(read("patron-portal.html"), /id="foBotDeePane"/);
  assert.match(read("patron-portal.html"), /data-i18n="nav\.myBotDee"/);
  assert.match(read("patron-portal.html"), /botdee-upgrade-ui\.js/);
  const page = read("botdee-page.js");
  assert.doesNotMatch(page, /bindIntentSearch\(|showScope/);
  assert.match(page, /FLOQRBotDeeChat\?\.bind/);
  assert.match(page, /requireUsage/);
  assert.match(page, /botDeeChatInput/);
  assert.match(read("bot-dee-chat.js"), /executeBotSession/);
  assert.match(read("bot-dee-chat.js"), /isPrivilegeAskPrompt/);
  assert.match(read("bot-dee-chat.js"), /botdee\.privilegeRefuse/);
  assert.doesNotMatch(read("bot-dee-chat.js"), /role:\s*["']master["']/);
  assert.match(read("bot-dee-chat.js"), /getBotDeeThread/);
  assert.match(read("bot-dee-chat.js"), /Restoring your conversation/);
  assert.match(read("bot-dee-chat.js"), /durableEnabled/);
  assert.match(read("bot-dee-chat.js"), /restoreOrWelcome/);
  assert.match(read("bot-dee-chat.js"), /function displayReply/);
  assert.match(read("bot-dee-chat.js"), /function stripBackendLinks/);
  assert.match(read("bot-dee-chat.js"), /botdee-photo-gallery/);
  assert.match(read("bot-dee-chat.js"), /function openPhotoViewer/);
  assert.match(read("bot-dee-chat.js"), /botdee-photo-popout\.html/);
  assert.match(read("bot-dee-chat.js"), /playPhotoFlyout/);
  assert.match(read("bot-dee-chat.js"), /animatePhotoPopout/);
  assert.match(read("bot-dee-chat.js"), /popup=yes/);
  assert.doesNotMatch(read("bot-dee-chat.js"), /openIntentFallback|botDeeIntentFallback/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-photo-gallery/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-photo-flyout/);
  assert.match(read("bot-dee-chat.css"), /body\.botdee-photo-popout-page/);
  const popout = read("botdee-photo-popout.html");
  assert.match(popout, /data-floqr-public/);
  assert.match(popout, /botdee-photo-popout-x/);
  assert.match(popout, /window\.close/);
  assert.doesNotMatch(popout, /floqr-session-shell/);
  assert.match(read("bot-dee-chat.js"), /botdee\.chatEmpty/);
  assert.match(read("bot-dee-chat.js"), /I am unsure about what happened\. Can you please try again or ask the question in another way\?/);
  assert.match(read("functions/bot-dee-core.js"), /SEARCH_MISS_FALLBACK = "I am unsure about what happened\. Can you please try again or ask the question in another way\?"/);
  assert.match(read("functions/bot-dee-functions.js"), /receivedAtMs/);
  assert.match(read("functions/bot-dee-functions.js"), /storedUserText/);
  assert.match(read("functions/bot-dee-functions.js"), /clipStoredText\(rawMessage/);
  assert.match(read("functions/bot-dee-thread.js"), /nextTranscript/);
  assert.match(read("functions/bot-dee-thread.js"), /lastMessageAtMs: receivedAtMs/);
  assert.match(read("bot-dee-chat.js"), /restoreInFlight/);
  assert.match(read("bot-dee-chat.js"), /if \(restoreInFlight/);
  assert.match(read("bot-dee-chat.js"), /setBusy\(true\)/);
  assert.match(read("bot-dee-chat.js"), /isChitchatPrompt/);
  assert.match(read("bot-dee-chat.js"), /isMoodPrompt/);
  assert.match(read("bot-dee-chat.js"), /botdee\.chatHello/);
  assert.match(read("bot-dee-chat.js"), /botdee\.chatMood/);
  assert.match(read("bot-dee-chat.js"), /Local chatbot first only when durable threads are off/);
  assert.match(read("bot-dee-chat.js"), /Shift\+Enter|shiftKey/);
  assert.match(read("bot-dee-chat.js"), /event\.key !== "Enter"/);
  assert.match(read("botdee.html"), /placeholder="Ask BOT DEE \(AI\)…"/);
  assert.doesNotMatch(read("botdee.html"), /placeholder="Ask BOT DEE… Enter sends/);
  assert.match(read("botdee.html"), /botDeeComposerHint/);
  assert.match(read("botdee.html"), /Press Enter to send a message/);
  assert.doesNotMatch(read("botdee.html"), /id="botDeePrefsOpen"/);
  assert.match(read("botdee.html"), /id="botDeePersonalizationDialog"/);
  assert.match(read("botdee.html"), /botdee-personalization-ui\.js/);
  assert.match(read("patron-portal.html"), /id="botDeePersonalizationPanel"/);
  assert.match(read("botdee-help-repository.js"), /id: "help-botdee-privacy-session"/);
  /* s3.4.011: the repeated per-bubble BOT DEE icon is gone; bot bubbles are left speech bubbles with a tail. */
  assert.doesNotMatch(read("bot-dee-chat.js"), /botdee-msg-avatar/);
  assert.match(read("bot-dee-chat.js"), /botdee-bubble-tail/);
  assert.match(read("bot-dee-chat.css"), /\.botdee-bubble-tail/);
  assert.doesNotMatch(read("bot-dee-chat.css"), /\.botdee-msg-avatar/);
  assert.ok(fs.existsSync(path.join(root, "images", "botdee-chat-avatar.png")), "chat avatar PNG present");
});

test("floating BOT DEE agent is not shown on template select", () => {
  const search = read("botdee-search.js");
  assert.match(search, /function syncAgentVisibility/);
  assert.match(search, /Template select already has the lens Search field/);
  assert.match(search, /const onIntent = document\.getElementById\("intentSearchPage"\)/);
  assert.doesNotMatch(
    search,
    /const onTemplates = document\.getElementById\("templateSelectPage"\)[\s\S]{0,120}const show = !!\(onIntent \|\| onTemplates\)/,
    "template select must not toggle the floating agent visible"
  );
  assert.match(search, /const show = !!onIntent;/);
});

test("BOT DEE page chrome is localized", () => {
  const html = read("botdee.html");
  ["page.botdee.title", "botdee.prompt", "botdee.chatSend", "botdee.chatsPanelTitle", "botdee.chatsSavedHint", "botdee.chatsRenameTitle"]
    .forEach(key => assert.match(html, new RegExp(`data-i18n="${key.replace(/\./g, "\\.")}"`)));
  assert.doesNotMatch(html, /botdee\.helpIntro|botdee\.intentFallback|botdee\.hint|botdee\.placeholder|botdee\.scope/);
  assert.match(html, /data-i18n-placeholder="botdee\.chatPlaceholderAi"/); // s3.4.062: the chat box says BOT DEE is an AI
  const helpRepo = read("botdee-help-repository.js");
  assert.match(helpRepo, /id: "help-botdee-page"/);
  assert.match(helpRepo, /Press Enter to send a message/);
  assert.match(helpRepo, /Shift\+Enter starts a new line/);
  assert.doesNotMatch(helpRepo, /Quick intent search|FloqAi/);
  assert.match(helpRepo, /title: "BOT DEE"/);
  assert.match(helpRepo, /Ask FloqR with BOT DEE/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatWelcome"/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatHelp"/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatRestoring"/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatsPlus"/);
  assert.match(read("floqr-i18n.js"), /"botdee\.chatsNew"/);
  assert.match(helpRepo, /The \+ at the top right opens saved chats/);
  assert.match(helpRepo, /refresh or open another phone/);
  assert.doesNotMatch(read("floqr-i18n-help.js"), /FloqAi/);
  // Patron-facing chrome + help title/body values never say FloqAi (legacy search aliases OK).
  const chromeVals = [...read("floqr-i18n.js").matchAll(/:\s*"([^"]*)"/g)].map(m => m[1]);
  assert.ok(chromeVals.every(v => !/\bFloqAi\b/.test(v)), "chrome pack values must say BOT DEE, not FloqAi");
  const helpBodies = [...read("floqr-i18n-help.js").matchAll(/\b(?:title|body):\s*"([^"]*)"/g)].map(m => m[1]);
  assert.ok(helpBodies.every(v => !/\bFloqAi\b/.test(v)), "help title/body packs must say BOT DEE, not FloqAi");
  assert.match(read("botdee-search.js"), /Hi, I am BOT DEE/);
  assert.doesNotMatch(read("botdee-search.js"), /Hi, I am FloqAi/);
  assert.doesNotMatch(read("floqr-auth-gate.js"), /floqai-search\.html/);
});

test("BOT DEE history collapse is visual only and Back goes to Search", () => {
  const html = read("botdee.html");
  const chat = read("bot-dee-chat.js");
  const css = read("bot-dee-chat.css");
  const page = read("botdee-page.js");
  const nav = read("floqr-nav.js");
  assert.match(html, /botDeeChatsToggle/);
  assert.match(html, /botdee-chats-toggle-mark"[^>]*>\+/);
  assert.match(chat, /function landCollapsed/);
  assert.match(chat, /Visual collapse only/);
  assert.match(chat, /hydrateHistory\(recall\)/);
  assert.match(chat, /setChatsOpen\(false\)/);
  assert.match(chat, /mark\.textContent = chatsOpen \? "−" : "\+"/);
  assert.match(chat, /history: history\.slice/);
  assert.match(css, /\.botdee-chats-toggle/);
  assert.match(css, /min-width: 44px/);
  assert.match(css, /--botdee-kb/);
  assert.doesNotMatch(css, /\.botdee-shell,\s*\.botdee-chat-page \{\s*overflow: visible/);
  assert.match(css, /\.page\.botdee-chat-page\.active/);
  assert.match(css, /display: flex !important/);
  assert.match(css, /\.botdee-transcript \{[\s\S]*overflow: auto/);
  assert.match(css, /\.botdee-msg \{[\s\S]*flex: 0 0 auto/);
  assert.match(css, /\.botdee-chats-rename/);
  assert.match(css, /min-width: 44px/);
  assert.match(html, /id="botDeeRenameDialog"/);
  const pkgStamp = `s${require("./package.json").version}`;
  assert.ok(html.includes(`bot-dee-chat.js?v=${pkgStamp}`), pkgStamp);
  assert.match(chat, /renameBotDeeChat/);
  assert.match(chat, /function openRenameDialog/);
  assert.match(chat, /function scrollTranscriptToLatest/);
  assert.doesNotMatch(chat, /scrollIntoView/);
  assert.match(chat, /function armRenameClickSwallow/);
  assert.match(chat, /function disarmRenameClickSwallow/);
  assert.match(chat, /function leftoverRenameClick/);
  assert.match(chat, /pointercancel/);
  assert.doesNotMatch(chat, /swallowRenameUntil/);
  assert.doesNotMatch(
    chat,
    /addEventListener\("contextmenu"[\s\S]{0,280}(?<!dis)armRenameClickSwallow\(/,
    "right-click rename must not arm a leftover-click swallow"
  );
  assert.match(chat, /function conversationIdFromTurns/);
  assert.match(chat, /SWALLOW_CLICK_MS/);
  assert.match(chat, /if \(!open\) \{\s*renameTarget = null;\s*disarmRenameClickSwallow\(\);/);
  assert.match(chat, /if \(role === "model" && !rawText\) return ""/);
  assert.match(page, /searchHome/);
  assert.doesNotMatch(page, /stampCurrentVersion/);
  assert.match(nav, /pageName\(\) === "botdee\.html"/);
  assert.match(nav, /nav\.backToSearchArrow/);
  ["botdee.chatsPlus", "botdee.chatsPanelTitle", "botdee.chatsNew", "botdee.chatsResume", "botdee.chatsEmptyGuest", "botdee.chatsSavedHint", "botdee.chatsRename", "botdee.chatsRenameTitle"]
    .forEach(key => assert.match(read("floqr-i18n.js"), new RegExp(`"${key.replace(/\./g, "\\.")}"`)));
});
