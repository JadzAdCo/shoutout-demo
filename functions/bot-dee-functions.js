/* BOT DEE — executeBotSession callable (Auth + botDee gate + classification → Gemini + tools).
   Tools: contextualSearch + VIP / ShoutOut / FloqCAST / checkout (each re-validates role).
   Durable threads: getBotDeeThread + persist under botDeeThreads/{uid}.
   Master Admin: setBotDeeSettings (idle pause) under SOS2FA.
   s3.3.047: Mingl session invites + shared tab.
   s3.3.063: Place SMARTview attachVenueSearch SMARTbackground stamp.
   s3.3.087: stampPublishedPlaceViews after workflow (Milan Fashion Week published photo).
   s3.3.098–100: Place vs People routing + parser-first (BOTDEE_INTENT_PARSER). */
"use strict";

const admin = require("firebase-admin");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {GoogleGenAI, FunctionCallingConfigMode} = require("@google/genai");
const core = require("./data-classification-core");
const bot = require("./bot-dee-core");
const prefs = require("./botdee-personalization");
const threads = require("./bot-dee-thread");
const memory = require("./botdee-memory");
const smart = require("./botdee-smartview-core");
const peopleCards = require("./botdee-smartcard-functions");
const execution = require("./botdee-execution");
const whoami = require("./botdee-whoami-core");
const founderTold = require("./botdee-founder-told-core");
const currentFacts = require("./botdee-current-facts-core");
const groundingCheck = require("./botdee-grounding-check-core");
const {__featureServiceHelpers: audit} = require("./feature-services-functions");
const {__botDeeHelpers} = require("./data-classification-functions");
const {assertSos2faSession} = require("./sos2fa-functions");
const {isServerAdminAuth} = require("./admin-trust");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const {FieldValue} = admin.firestore;

const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");
const STRIPE_SECRET_KEY = defineSecret("STRIPE_SECRET_KEY");
// s3.4.046: patron feedback mail (feedback@floqmedia.com) — on executeBotSession only.
const SENDGRID_API_KEY = defineSecret("SENDGRID_API_KEY");

const CALL_OPTS = {
  region: "us-central1",
  timeoutSeconds: 90,
  memory: "512MiB",
  secrets: [GEMINI_API_KEY, STRIPE_SECRET_KEY]
};

const ADMIN_CALL_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB"};
const BOT_DEE_SETTINGS_DOC = "botDeeSettings/default";
const REASON_MIN = 8;

function asHttps(error) {
  if (error instanceof HttpsError) return error;
  if (error?.code === "invalid-argument") return new HttpsError("invalid-argument", error.message);
  if (error?.code === "failed-precondition") return new HttpsError("failed-precondition", error.message);
  console.error("BOT DEE session failed", error?.message || error);
  return new HttpsError("internal", "BOT DEE could not complete that request. Try again.");
}

function geminiKey() {
  // Gen2 binds secrets as process.env[KEY] — prefer that (defineSecret.value()
  // can disagree with Secret Manager on some revisions).
  const fromEnv = String(process.env.GEMINI_API_KEY || "").trim();
  if (fromEnv) return fromEnv;
  try {
    return String(GEMINI_API_KEY.value() || "").trim();
  } catch (_) {
    return "";
  }
}

function functionResponsePart(call, result) {
  return {
    functionResponse: {
      name: call.name,
      id: call.id,
      response: result && typeof result === "object" ? result : {ok: false, error: "empty_tool_result"}
    }
  };
}

async function loadAllowedFeatures(auth) {
  const fsCore = require("./feature-services-core");
  const viewer = await audit.viewerFor(auth);
  const snaps = await Promise.all(fsCore.FEATURE_KEYS.map(key => audit.loadFeature(key)));
  const keys = [];
  const labels = [];
  const featureFlags = {};
  snaps.forEach(feature => {
    if (!feature?.key) return;
    featureFlags[feature.key] = {
      IsFeatureEnabled: feature.IsFeatureEnabled,
      IsTestFeature: feature.IsTestFeature
    };
    if (fsCore.canAccessFeature(feature, viewer)) {
      keys.push(feature.key);
      labels.push(feature.label || feature.key);
    }
  });
  return {keys, labels, viewer, featureFlags};
}

/** botDeeKnowledge/BOT-DEE_whoamI, cached 5 min per instance; built-in bio when missing or unreadable. */
let whoamiCache = {row: null, atMs: 0};
/* BOT DEE Vision switch (botDeeFaceSettings/default.vision; on unless the owner sets false). Cached 60 s. */
let visionSwitchCache = {atMs: 0, on: false};
async function visionEnabled(nowMs = Date.now()) {
  if (nowMs - visionSwitchCache.atMs < 60 * 1000) return visionSwitchCache.on;
  let on = false;
  try {
    const faceCore = require("./botdee-face-core");
    const snap = await db.collection(faceCore.SETTINGS_COLLECTION).doc(faceCore.SETTINGS_DOC).get();
    on = faceCore.normalizeFaceSettings(snap.exists ? snap.data() : {}).vision === true;
  } catch (err) {
    console.warn("BOT DEE vision switch load failed", err?.message || err);
  }
  visionSwitchCache = {atMs: nowMs, on};
  return on;
}

/* s3.5.077 (ADR 0033): BOT DEE tells about its founder once per patron per 24 hours, tracked in botDeeFounderTold/{uid}. */
async function loadFounderTold(uid, nowMs = Date.now()) {
  const none = {highlights: false, more: false};
  if (!uid) return none;
  try {
    const snap = await db.collection(founderTold.COLLECTION).doc(uid).get();
    return founderTold.toldState(snap.exists ? snap.data() : null, nowMs);
  } catch (err) {
    console.warn("BOT DEE founder-told load failed", err?.message || err);
    return none;
  }
}

async function markFounderTold(uid, stage, nowMs = Date.now()) {
  if (!uid) return;
  try {
    const ref = db.collection(founderTold.COLLECTION).doc(uid);
    const snap = await ref.get();
    const row = founderTold.toldUpdate(snap.exists ? snap.data() : null, stage, nowMs);
    if (!row) return;
    const {expireAtMs, ...rest} = row;
    await ref.set({...rest, expireAt: admin.firestore.Timestamp.fromMillis(expireAtMs)});
  } catch (err) {
    console.warn("BOT DEE founder-told save failed", err?.message || err);
  }
}

async function loadWhoami(nowMs = Date.now()) {
  if (whoamiCache.atMs && nowMs - whoamiCache.atMs < 5 * 60 * 1000) return whoamiCache.row;
  let row = null;
  try {
    const snap = await db.collection(whoami.COLLECTION).doc(whoami.DOC_ID).get();
    row = snap.exists ? snap.data() : null;
  } catch (err) {
    console.warn("BOT DEE whoami load failed", err?.message || err);
  }
  whoamiCache = {row, atMs: nowMs};
  return row;
}

/* s3.5.055: owner-checked current facts (botDeeKnowledge/BOT-DEE_currentFacts).
   Cached 60 seconds per function instance, one read at a time, and a failed read keeps the last good list
   (botdee-current-facts-store.js, s3.6.024). An owner's save clears this instance at once and the others within 60 seconds. */
const currentFactsStore = require("./botdee-current-facts-store").shared;
const loadCurrentFacts = nowMs => currentFactsStore.load(nowMs);

async function runGeminiSession({apiKey, role, history, userPrompt, session, uiLanguage, allowedFeatures, personalization, modelContext, routingHints, webSearch, visionFrame, localNow}) {
  const lang = bot.normalizeUiLanguage(uiLanguage || session?.uiLanguage);
  const allowed = allowedFeatures || session?.allowedFeatures || null;
  const ai = new GoogleGenAI({apiKey});
  const contents = modelContext
    ? bot.contextToContents(modelContext, userPrompt)
    : bot.historyToContents(history, userPrompt);
  // s3.4.022 BOT DEE Vision: the patron's camera frame rides in the latest user turn. Never stored.
  const vision = visionFrame ? require("./botdee-vision-core") : null;
  if (vision) vision.attachFrame(contents, visionFrame);
  // Release 2 C: first names of friends who personally agreed BOT DEE may remember them (ADR 0010).
  let rememberedNames = [];
  if (session?.userId) {
    try {
      rememberedNames = await require("./botdee-name-consent-functions").grantedNames(session.userId);
    } catch (error) {
      console.warn("BOT DEE remembered names failed", error?.message || error);
    }
  }
  const hints = routingHints || {};
  // s3.3.098: a turn that names a catalog place and is not a clear person lookup must not
  // reach lookupPublicProfiles — the tool is removed, not just discouraged in the prompt.
  const declarations = (bot.toolDeclarations(allowed, {
    omitContextualSearch: bot.omitContextualSearchForPrompt(userPrompt, allowed)
  }) || []).filter(decl => !(hints.blockProfileLookup && decl && decl.name === "lookupPublicProfiles"));
  // Web answers beta (botDeeWebSearch): FloqR tools first; searchTheWeb is the fallback tool.
  const webCore = require("./botdee-web-core");
  if (webSearch) declarations.push(webCore.webToolDeclaration());
  // A plain "No" to the founder offer is small talk: no tools, so the model answers instead of searching.
  const tools = hints.declinedOffer ? undefined : [{functionDeclarations: declarations}];
  // The "already told" instruction is skipped when the patron asked again or said "please", and on the "tell me more" turn.
  const retelling = hints.whoamiMore || founderTold.retellOverride({prompt: userPrompt, history, route: whoami.founderRoute(userPrompt, history)});
  const toldLine = retelling ? "" : founderTold.toldInstruction(await loadFounderTold(session?.userId));
  const whoamiLine = [whoami.whoamiInstruction(await loadWhoami()), toldLine].filter(Boolean).join("\n");
  // s3.5.055: Gemini gets the real date and the owner's current facts on every turn (training data is older).
  const groundingLine = currentFacts.groundingInstruction(await loadCurrentFacts(), Date.now(), localNow);
  // s3.5.036: approved dialect lexicons (West African Pidgin) go into the system instruction, after the founder bio.
  let lexiconLine = "";
  try {
    lexiconLine = require("./botdee-context-core").lexiconInstruction(await require("./botdee-skills-functions").loadLiveLexicons(db));
  } catch (err) {
    console.warn("BOT DEE lexicon load failed", err?.message || err);
  }
  let floqrActed = false;
  let lastSearch = null;
  const actionLinks = [];
  const mediaItems = [];
  let rounds = 0;

  while (rounds < bot.MAX_TOOL_ROUNDS) {
    rounds += 1;
    const requestConfig = {
        systemInstruction: [
          bot.systemInstruction(role, lang, allowed, personalization),
          groundingLine,
          whoamiLine,
          lexiconLine,
          hints.whoamiMore ? whoami.moreInstruction() : "",
          hints.declinedOffer ? whoami.declineInstruction() : "",
          hints.placeGuardInstruction || "",
          webSearch ? webCore.WEB_TOOL_INSTRUCTION : "",
          vision ? vision.visionInstruction() : "",
          // s3.4.046: Gen Z / Gen Alpha — understand the patron's slang and mirror how they talk (nothing stored).
          styleCore.styleInstruction({history, prompt: userPrompt, lang}),
          require("./botdee-name-consent-core").rememberedInstruction(rememberedNames)
        ].filter(Boolean).join("\n\n"),
        tools,
        // AUTO must NOT set allowedFunctionNames — Gemini 400s with
        // "Please set allowed_function_names only when function calling mode is ANY"
        // and every turn silently fell back to contextualSearch.
        toolConfig: tools ? {
          functionCallingConfig: {
            mode: FunctionCallingConfigMode.AUTO
          }
        } : undefined,
        temperature: 0.4
    };
    const response = await ai.models.generateContent({model: bot.TEXT_MODEL, contents, config: requestConfig});

    const calls = response.functionCalls || [];
    // Diagnostics (Dec 25 2026): when a turn ends oddly, record why. Counts and codes only: no patron words, no reply text.
    const candidate = response.candidates && response.candidates[0];
    const finishReason = String(candidate?.finishReason || "");
    const blockReason = String(response.promptFeedback?.blockReason || "");
    if (blockReason || (finishReason && finishReason !== "STOP") || (!calls.length && !bot.extractText(response))) {
      console.warn("BOT DEE Gemini odd turn", {
        round: rounds,
        finishReason,
        blockReason,
        textChars: bot.extractText(response).length,
        functionCalls: calls.map(call => call && call.name).filter(Boolean),
        flaggedSafety: (candidate?.safetyRatings || [])
          .filter(rating => rating && (rating.blocked || ["MEDIUM", "HIGH"].includes(rating.probability)))
          .map(rating => rating.category)
      });
    }
    if (!calls.length) {
      let text = bot.extractText(response);
      const throwPack = bot.isShoutOutExecutePrompt(userPrompt)
        && !bot.hasShoutOutActionLink(actionLinks)
        ? bot.shoutOutExecuteFallback(lang, allowed)
        : null;
      if (!text && !throwPack) {
        // Dec 26 2026: an empty answer used to become the account search card, even for small talk. Ask once more, plainly, with no tools.
        try {
          const retry = await ai.models.generateContent({
            model: bot.TEXT_MODEL, contents, config: {...requestConfig, tools: undefined, toolConfig: undefined}
          });
          text = bot.extractText(retry);
          if (!text) console.warn("BOT DEE Gemini retry without tools was also empty");
        } catch (err) {
          console.warn("BOT DEE Gemini retry without tools failed", err?.message || err);
        }
      }
      const replyRaw = text
        || (throwPack ? throwPack.reply : bot.formatSearchFallback(lastSearch, lang, allowed));
      const resultCards = throwPack && !text
        ? [...throwPack.results, ...actionLinks]
        : [
          ...(throwPack ? [] : bot.resultsForClient(lastSearch, lang)),
          ...actionLinks
        ];
      return {
        reply: prefs.appendActionHistory(
          bot.sanitizeFeatureMentions(bot.redactPrivilegeReply(replyRaw), allowed),
          actionLinks
        ),
        results: resultCards,
        media: mediaItems.slice(0, 8),
        provider: "gemini",
        model: bot.TEXT_MODEL,
        toolRounds: rounds - (text ? 1 : 0),
        uiLanguage: lang
      };
    }

    const modelContent = response.candidates?.[0]?.content || {
      role: "model",
      parts: calls.map(call => ({functionCall: call}))
    };
    contents.push(modelContent);

    const webCall = webSearch ? calls.find(call => call && call.name === webCore.WEB_TOOL_NAME) : null;
    // FloqR first: the web call ends the session only when it is the sole call this round and FloqR has
    // neither acted nor found anything this turn. Otherwise the FloqR tools run and the web call is
    // answered "skipped", so Gemini replies from FloqR results (Bugbot #225).
    const floqrFound = bot.resultsForClient(lastSearch, lang).length > 0;
    const webAlone = !!webCall && calls.every(call => call && call.name === webCore.WEB_TOOL_NAME);
    if (webCall && webAlone && !floqrActed && !floqrFound) {
      // Stop here: the web answer is a separate grounded call made by executeBotSession.
      return {
        webRequest: {
          query: String(webCall.args?.query || userPrompt || "").slice(0, 400),
          floqrActed
        },
        reply: "",
        results: [...bot.resultsForClient(lastSearch, lang), ...actionLinks],
        media: mediaItems.slice(0, 8),
        provider: "gemini",
        model: bot.TEXT_MODEL,
        toolRounds: rounds,
        uiLanguage: lang
      };
    }

    const responseParts = [];
    for (const call of calls) {
      const args = call.args && typeof call.args === "object" ? call.args : {};
      if (webSearch && call.name === webCore.WEB_TOOL_NAME) {
        responseParts.push(functionResponsePart(call, {
          ok: false,
          skipped: "FloqR tools ran or found results this turn. Answer from the FloqR results; no web search."
        }));
        continue;
      }
      const result = await bot.runTool(call.name, args, session);
      if (session?.userId && execution.isConsequentialTool(call.name)) {
        try {
          await threads.writeExecutionReceipt(session.userId, call.name, args, result, Date.now());
        } catch (err) {
          console.warn("BOT DEE execution receipt failed", err?.message || err);
        }
      }
      if (call.name === "contextualSearch") lastSearch = result;
      else if (execution.isConsequentialTool(call.name) && result && result.ok !== false) floqrActed = true;
      bot.linksFromToolResult(result, lang).forEach(link => actionLinks.push(link));
      bot.mediaFromToolResult(result).forEach(item => {
        if (!mediaItems.some(existing => existing.url === item.url)) mediaItems.push(item);
      });
      responseParts.push(functionResponsePart(
        call,
        bot.stripPrivilegeFromToolResult(bot.stripMediaFromToolResult(result))
      ));
    }
    contents.push({role: "user", parts: responseParts});
  }

  const throwPack = bot.isShoutOutExecutePrompt(userPrompt)
    && !bot.hasShoutOutActionLink(actionLinks)
    ? bot.shoutOutExecuteFallback(lang, allowed)
    : null;
  const truncatedCards = throwPack
    ? [...throwPack.results, ...actionLinks]
    : [...bot.resultsForClient(lastSearch, lang), ...actionLinks];
  return {
    reply: prefs.appendActionHistory(
      bot.sanitizeFeatureMentions(
        bot.redactPrivilegeReply(throwPack ? throwPack.reply : bot.formatSearchFallback(lastSearch, lang, allowed)),
        allowed
      ),
      actionLinks
    ),
    results: truncatedCards,
    media: mediaItems.slice(0, 8),
    provider: "gemini",
    model: bot.TEXT_MODEL,
    toolRounds: rounds,
    truncated: true,
    uiLanguage: lang
  };
}

function shoutOutSmartOutcome(reply, lang, extra = {}) {
  const links = Array.isArray(extra.results) ? extra.results : [];
  return {
    reply,
    results: links,
    provider: extra.provider || "headless-shoutout",
    model: extra.model || "startShoutOutCheckout",
    toolRounds: extra.toolRounds == null ? 1 : extra.toolRounds,
    uiLanguage: lang,
    smartViews: Array.isArray(extra.smartViews) ? extra.smartViews : [],
    ...(extra.replyKey ? {replyKey: extra.replyKey, replyVars: extra.replyVars || null} : {}),
    shoutOutPreview: extra.shoutOutPreview || ""
  };
}

async function tryHeadlessShoutOut(userPrompt, session, uiLanguage, allowedFeatures, previousDraft, conversationTurns, previousTemplateRow) {
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const allowed = allowedFeatures || null;
  const headless = require("./headless-shoutout-core");
  const shoutView = require("./botdee-shoutout-smartview");
  const threads = require("./bot-dee-thread");
  const tools = require("./bot-dee-tools");
  const uid = session?.userId || session?.request?.auth?.uid || "";
  previousDraft = headless.reclaimTemplateNamedClub(previousDraft);
  const parsed = headless.parseShoutOutExecute(userPrompt);
  const fromThread = headless.fillFromConversation(conversationTurns, userPrompt);
  const askedTemplateId = previousDraft
    ? (previousDraft.templateId || headless.DEFAULT_TEMPLATE_ID)
    : (parsed.templateId || fromThread.templateId);
  const askedResolved = askedTemplateId || headless.DEFAULT_TEMPLATE_ID;
  const askedRow = previousTemplateRow
    && (previousTemplateRow.id === askedResolved || previousTemplateRow.templateId === askedResolved)
    ? previousTemplateRow
    : await tools.loadTemplateCollectableRow(askedTemplateId);
  headless.applyBareInteractiveReply(previousDraft, parsed, userPrompt, askedRow);
  if ((parsed.cancel || fromThread.cancel) && previousDraft) {
    try { await threads.persistHeadlessShoutOutDraft(uid, null); } catch (_) {}
    return shoutOutSmartOutcome("Cancelled — that ShoutOut was not sent.", lang, {
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [],
      shoutOutPreview: "closed"
    });
  }
  const filled = headless.combineHeadlessFill(parsed, fromThread);
  const merged = headless.reclaimTemplateNamedClub(headless.mergeInteractiveDraft(previousDraft, filled, {
    freshThrow: !!(parsed.clubQuery && parsed.message)
  }));
  const mergedId = merged.templateId || headless.DEFAULT_TEMPLATE_ID;
  const templateRow = askedRow && (askedRow.id === mergedId || askedRow.templateId === mergedId)
    ? askedRow
    : await tools.loadTemplateCollectableRow(merged.templateId);
  const earlyNeeds = headless.interactiveNeeds(merged, templateRow);
  if (headless.isListTemplatesPrompt(userPrompt)) {
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const names = headless.listHeadlessTemplates().map(row => row.name).slice(0, 10).join("; ");
    const view = shoutView.buildShoutOutSmartView({
      draft: merged,
      needs: earlyNeeds.length ? earlyNeeds : ["club"],
      venueName: merged.clubQuery,
      mode: "draft",
      templateRow
    });
    return shoutOutSmartOutcome(
      `Traditional is a ShoutOut board, not a club. Other boards: ${names}. Tap a chip or name the venue.`,
      lang,
      {model: "headless-draft", toolRounds: 0, smartViews: [view]}
    );
  }
  if (!merged.clubQuery) {
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const view = shoutView.buildShoutOutSmartView({
      draft: merged,
      needs: earlyNeeds.length ? earlyNeeds : ["club"],
      venueName: "",
      mode: "draft",
      templateRow
    });
    return shoutOutSmartOutcome(headless.missingAsk(["club"], templateRow), lang, {
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [view]
    });
  }
  try {
    merged.clubQuery = await tools.requireClubLocationId(merged.clubQuery);
  } catch (_error) {
    const templateOnly = headless.isTemplateOnlyName(merged.clubQuery);
    merged.clubQuery = "";
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const fallback = bot.shoutOutExecuteFallback(lang, allowed);
    const reply = templateOnly
      ? "That's a ShoutOut board, not a club. Which venue should this play on?"
      : "I couldn't find that club. Name the venue (Decades, Aurelia, Lima Twist) or open Search.";
    return shoutOutSmartOutcome(reply, lang, {
      results: fallback.results,
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [shoutView.buildShoutOutSmartView({draft: merged, needs: ["club"], mode: "draft"})]
    });
  }
  const confirm = parsed.confirmSubmit === true || merged.skipExtras === true;
  if (confirm) merged.skipExtras = true;
  if (merged.handleDecision === "include" && !merged.attribution) {
    try {
      merged.attribution = await tools.loadPatronShoutOutAttribution(uid);
    } catch (_) {}
  }
  const needs = headless.interactiveNeeds(merged, templateRow);
  const viewBase = {
    draft: merged,
    needs,
    venueName: merged.clubQuery,
    templateRow
  };
  if (needs.includes("compose") || merged.mediaDecision === "compose") {
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const view = shoutView.buildShoutOutSmartView({...viewBase, mode: "draft"});
    const fallback = bot.shoutOutExecuteFallback(lang, allowed);
    return shoutOutSmartOutcome(headless.missingAsk(["compose"], templateRow), lang, {
      results: fallback.results,
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [view]
    });
  }
  if (needs.length) {
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const view = shoutView.buildShoutOutSmartView({...viewBase, mode: "draft"});
    return shoutOutSmartOutcome(headless.missingAsk(needs, templateRow), lang, {
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [view]
    });
  }
  const priorNeeds = previousDraft ? headless.interactiveNeeds(previousDraft, templateRow) : [];
  if (headless.isBareNegative(userPrompt) && parsed.confirmSubmit !== true && previousDraft && !priorNeeds.length) {
    try { await threads.persistHeadlessShoutOutDraft(uid, null); } catch (_) {}
    return shoutOutSmartOutcome("Cancelled — that ShoutOut was not sent.", lang, {
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [],
      shoutOutPreview: "closed"
    });
  }
  // ADR 0047: the template is the patron's choice. The preview stays up with the templates to tap; nothing is sent yet.
  if (!merged.templateChosen) {
    merged.skipExtras = false;
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const ask = headless.templateAsk();
    return shoutOutSmartOutcome(ask.reply, lang, {
      ...ask,
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [shoutView.buildShoutOutSmartView({...viewBase, mode: "ready", needs: []})]
    });
  }
  if (!confirm) {
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
    const view = shoutView.buildShoutOutSmartView({...viewBase, mode: "ready", needs: []});
    return shoutOutSmartOutcome(
      "ShoutOut SMARTpreview is ready. Reply throw it to send, or cancel the shoutout.",
      lang,
      {model: "headless-draft", toolRounds: 0, smartViews: [view]}
    );
  }
  const result = await tools.startShoutOutCheckout({
    locationName: merged.clubQuery,
    clubLocationId: merged.clubQuery,
    mainText: merged.message || merged.playerName || merged.jerseyName,
    templateId: merged.templateId || headless.DEFAULT_TEMPLATE_ID,
    screenFormatId: merged.screenFormatId,
    includeAttribution: merged.handleDecision === "include",
    attribution: merged.attribution,
    mediaUrl: merged.mediaUrl || merged.facePhotoUrl,
    jerseyTeamId: merged.jerseyTeamId,
    jerseyName: merged.jerseyName,
    jerseyNumber: merged.jerseyNumber,
    playerName: merged.playerName,
    facePhotoUrl: merged.facePhotoUrl,
    userPrompt,
    returnBase: session?.request?.data?.returnBase
  }, session.request);
  const links = bot.linksFromToolResult(result, lang);
  if (result?.ok && (result.checkoutUrl || result.shoutoutId)) {
    try { await threads.persistHeadlessShoutOutDraft(uid, null); } catch (_) {}
  } else {
    try { await threads.persistHeadlessShoutOutDraft(uid, merged); } catch (_) {}
  }
  if (result?.ok && result.checkoutUrl) {
    const view = shoutView.buildShoutOutSmartView({
      ...viewBase,
      mode: "checkout",
      needs: [],
      venueName: result.venueName || merged.clubQuery,
      checkoutUrl: result.checkoutUrl
    });
    return shoutOutSmartOutcome(
      `Your ShoutOut at ${result.venueName || result.clubLocationId} is ready to pay. Open the secure Stripe link — I never take card numbers.`,
      lang,
      {results: links, smartViews: [view]}
    );
  }
  if (result?.ok && result.shoutoutId) {
    const view = shoutView.buildShoutOutSmartView({
      ...viewBase,
      mode: "submitted",
      needs: [],
      venueName: result.venueName || merged.clubQuery,
      shoutoutId: result.shoutoutId,
      portalHref: result.portalHref
    });
    return shoutOutSmartOutcome(
      `Your ShoutOut is in for club approval at ${result.venueName || result.clubLocationId}. It will play after the venue accepts it.`,
      lang,
      {results: links, smartViews: [view]}
    );
  }
  const fallback = bot.shoutOutExecuteFallback(lang, allowed);
  const view = shoutView.buildShoutOutSmartView({...viewBase, mode: "draft"});
  return shoutOutSmartOutcome(result?.error || fallback.reply, lang, {
    results: links.length ? links : fallback.results,
    smartViews: [view],
    model: "headless-draft"
  });
}

function vipSmartOutcome(reply, lang, extra = {}) {
  return {
    reply,
    results: extra.results || [],
    provider: extra.provider || "headless-vip",
    model: extra.model || "headless-vip",
    toolRounds: extra.toolRounds == null ? 1 : extra.toolRounds,
    uiLanguage: lang,
    smartViews: extra.smartViews || [],
    ...(extra.replyKey ? {replyKey: extra.replyKey, replyVars: extra.replyVars || null} : {}),
    ...(extra.offer ? {offer: extra.offer} : {}),
    geminiOnView: false
  };
}

function mergePlaceSmartViews(outcome, venueAttached) {
  if (!outcome || !venueAttached || !venueAttached.handled) return outcome;
  const isPlaceSmartView = row => row && (row.kind === "venue" || row.kind === "travel");
  const placeViews = (venueAttached.smartViews || [])
    .filter(isPlaceSmartView)
    .slice(0, 4);
  if (!placeViews.length) return outcome;
  const existing = Array.isArray(outcome.smartViews) ? outcome.smartViews.slice() : [];
  if (existing.some(isPlaceSmartView)) return outcome;
  return {
    ...outcome,
    smartViews: [...existing, ...placeViews],
    venueSearch: outcome.venueSearch || venueAttached.venueSearch
  };
}

function snapshotFromVipView(view) {
  const row = view && typeof view === "object" ? view : {};
  return {
    venueName: row.venueName,
    clubLocationId: row.clubLocationId,
    night: row.night,
    sectionId: row.sectionId,
    sectionLabel: row.sectionLabel,
    partySize: row.partySize,
    maxCapacity: row.maxCapacity,
    mode: row.mode
  };
}

function snapshotFromShoutView(view) {
  const row = view && typeof view === "object" ? view : {};
  return {
    venueName: row.venueName,
    clubLocationId: row.clubLocationId || row.locationId,
    templateId: row.templateId,
    templateName: row.templateName,
    handle: row.handle || row.attribution,
    mode: row.mode
  };
}

/* Room chat commands (s3.4.002): host = originator, no voting. A guest can ask to be host; the host accepts. */
function parseCollabUtterance(prompt) {
  const p = String(prompt || "").trim().toLowerCase();
  if (/^(make me host|can i (?:be|become) (?:the )?host|i(?:'ll| will) host|request host)$/.test(p)) return {op: "request_host"};
  if (/^(accept host request|transfer host|yes,? transfer host)$/.test(p)) return {op: "respond_host", accept: true};
  if (/^(decline host request|keep host|no,? keep host)$/.test(p)) return {op: "respond_host", accept: false};
  return null;
}

async function handleCollabUtterance(uid, roomId, parsed, lang) {
  const store = require("./botdee-session-store");
  const sessionCore = require("./botdee-session-core");
  const actor = {actorEmail: "", actorRole: "patron"};
  const result = parsed.op === "request_host"
    ? await store.requestHost({uid, roomId, ...actor})
    : await store.respondHostRequest({uid, roomId, accept: parsed.accept === true, ...actor});
  if (!result || !result.ok) {
    return {
      reply: sessionCore.denialMessage(result?.error || "not_found"),
      results: [],
      provider: "local-room-collab",
      model: "room-collab",
      toolRounds: 0,
      uiLanguage: lang,
      smartViews: []
    };
  }
  const live = await store.loadRoom(roomId);
  const views = [];
  if (live) {
    const roomMod = require("./botdee-room-smartview");
    const view = roomMod.buildRoomSmartView({
      utterance: "",
      hasActiveRoom: true,
      participantCount: sessionCore.currentMembers(live.data).length,
      roomId: live.id
    });
    if (view) {
      view.roomId = live.id;
      view.hasActiveRoom = true;
      views.push(view);
    }
  }
  let reply = "Host request sent. The current host can accept or decline.";
  if (parsed.op === "respond_host") {
    reply = result.transferred
      ? "Host transferred. The new host now carries all host responsibility for this Room."
      : "Host request declined. You stay the host.";
  }
  return {
    reply,
    results: [],
    provider: "local-room-collab",
    model: "room-collab",
    toolRounds: 0,
    uiLanguage: lang,
    smartViews: views
  };
}

async function applyRoomCollabToOutcome(uid, roomId, outcome) {
  if (!roomId || !outcome) return outcome;
  const store = require("./botdee-session-store");
  const sessionCore = require("./botdee-session-core");
  const live = await store.loadRoom(roomId);
  if (!live || !sessionCore.isCurrentMember(live.data, uid) || !sessionCore.roomIsInviteable(live.data)) {
    return outcome;
  }
  const views = Array.isArray(outcome.smartViews) ? outcome.smartViews.slice() : [];
  const vipView = views.find(row => row && row.kind === "botDeeVip");
  const shoutView = views.find(row => row && row.kind === "botDeeShoutOut");
  if (sessionCore.isHostActor(live.data, uid) && vipView && vipView.mode !== "cancelled") {
    try {
      await store.proposeSharedTransaction({
        uid,
        roomId,
        kind: "vip",
        snapshot: snapshotFromVipView(vipView)
      });
    } catch (_) {}
  } else if (sessionCore.isHostActor(live.data, uid) && shoutView) {
    try {
      await store.proposeSharedTransaction({
        uid,
        roomId,
        kind: "shoutout",
        snapshot: snapshotFromShoutView(shoutView)
      });
    } catch (_) {}
  }
  const latest = await store.loadRoom(roomId);
  if (!latest) return outcome;
  const collab = sessionCore.publicCollab(latest.data, uid);
  const members = await store.publicMemberList(latest.data);
  const turns = await store.loadMemberTurns(latest.id, members);
  views.forEach(view => {
    if (!view) return;
    if (view.kind === "botDeeVip" || view.kind === "botDeeShoutOut" || view.kind === "botDeeRoom") {
      view.collab = collab;
      view.guestMode = !collab.viewerIsHost;
      view.roomId = roomId;
    }
    if (view.kind === "botDeeRoom") {
      view.members = members;
      view.turns = turns;
      view.participantCount = members.length || view.participantCount;
      view.status = sessionCore.publicRoomStatus(latest.data);
      view.viewerIsHost = sessionCore.isHostActor(latest.data, uid);
      view.hasActiveRoom = true;
    }
  });
  const alreadyVip = views.some(row => row && row.kind === "botDeeVip");
  if (!alreadyVip && collab.sharedTransaction && collab.sharedTransaction.kind === "vip") {
    try {
      const vip = require("./botdee-vip-smartview");
      const snap = collab.sharedTransaction.snapshot || {};
      const draft = {
        clubQuery: snap.clubLocationId,
        night: snap.night,
        sectionId: snap.sectionId,
        sectionLabel: snap.sectionLabel,
        partySize: snap.partySize,
        maxCapacity: snap.maxCapacity
      };
      const shared = vip.buildVipSmartView({
        draft,
        venueName: snap.venueName,
        mode: "ready"
      });
      shared.collab = collab;
      shared.guestMode = !collab.viewerIsHost;
      views.push(shared);
    } catch (_) {}
  }
  outcome.smartViews = views;
  return outcome;
}

function joinFailureOutcome(error, lang) {
  const map = {
    not_found: ["botdee.room.joinFailed", "That BOT DEE invite isn't available. Ask your Mingl friend to send a new one."],
    closed: ["botdee.room.joinClosed", "That BOT DEE session has ended."],
    full: ["botdee.room.joinFull", "That BOT DEE session is full (host plus 7 guests)."],
    missing_join: ["botdee.room.joinFailed", "That BOT DEE invite isn't available. Ask your Mingl friend to send a new one."],
    wrong_account: ["botdee.room.wrongAccount", "Sign in as the Mingl friend this BOT DEE invite was sent to."],
    expired: ["botdee.room.expired", "That BOT DEE invite expired. Ask your Mingl friend to send a new one."],
    revoked: ["botdee.room.revoked", "That BOT DEE invite was revoked."],
    used: ["botdee.room.used", "That BOT DEE invite was already used."],
    not_friend: ["botdee.room.notFriend", "BOT DEE session invites are Mingl friends only."],
    not_member: ["botdee.room.joinFailed", "That BOT DEE invite isn't available. Ask your Mingl friend to send a new one."]
  };
  const pair = map[error] || map.not_found;
  return {
    reply: pair[1],
    results: [],
    provider: "local-room-smartview",
    model: "roomJoinFailed",
    toolRounds: 0,
    uiLanguage: lang,
    smartViews: [],
    replyKey: pair[0],
    geminiOnView: false
  };
}

function isPrivateBotDeeOutcome(outcome) {
  if (!outcome) return false;
  const provider = String(outcome.provider || "");
  const model = String(outcome.model || "");
  if (provider === "headless-vip" || provider === "headless-shoutout") return true;
  if (provider === "local-reservation-room") return true;
  if (provider === "people-smartcard") return true;
  if (model === "roomJoinFailed") return true;
  if (Array.isArray(outcome.smartViews) && outcome.smartViews.some(row => row && (row.kind === "botDeeVip" || row.kind === "botDeeShoutOut"))) {
    return true;
  }
  return false;
}

function stripPlaceSmartViews(views) {
  return (Array.isArray(views) ? views : []).filter(row => {
    if (!row || typeof row !== "object") return false;
    if (row.kind === "botDeeReservationRoom") return true;
    if (row.kind === "botDeeVip" || row.kind === "botDeeShoutOut" || row.kind === "botDeeRoom") return true;
    if (row.kind === "venue" || row.kind === "place" || row.kind === "travel" || row.kind === "botDeePlace" || row.kind === "botDeePlaceMini") return false;
    if (row.floqrPublicData && (row.floqrPublicData.smartBackgroundId || row.floqrPublicData.placeTabs)) return false;
    return true;
  });
}

/**
 * s3.4.011 Room SMARTreservation venue step (see botdee-reservation-venue.js). Returns null to keep the room
 * as built, or {views, reply, replyKey, draftPatch, facts}.
 */
async function reservationVenueStep({reservMod, attached, previousDraft, userPrompt, uiLanguage, personalization, request, receivedAtMs}) {
  const venueMod = require("./botdee-reservation-venue");
  const headless = require("./headless-vip-core");
  const tools = require("./bot-dee-tools");
  const prev = previousDraft && typeof previousDraft === "object" ? previousDraft : null;
  const facts = attached.facts || {};
  // A booking-mode reply ("headless") or a reopen keeps the venue already chosen in the draft.
  if (!facts.clubLocationId && !attached.venueQuery && prev && prev.clubLocationId && !prev.awaitingVenue) return null;
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const name = (personalization && (personalization.preferredAddressName || personalization.profileFirstName)) || "";
  const decision = await venueMod.decideReservationVenue({
    facts,
    raw: userPrompt,
    previousDraft: prev,
    lang,
    name,
    voice: request.data?.inputChannel === "voice",
    geo: request.data?.geo,
    deps: {
      bookableIds: () => headless.listBookableVenues().map(row => row.id),
      lookupClub: query => headless.resolveClubQuery(query) || tools.resolveClubLocationId(query),
      loadClubs: async ids => {
        if (!ids.length) return [];
        const refs = ids.map(id => db.collection("clubLocations").doc(id));
        const snaps = await db.getAll(...refs);
        return snaps.map((snap, i) => ({id: ids[i], name: headless.clubDisplayName(ids[i]), data: snap.exists ? snap.data() || {} : {}}));
      },
      venueView: row => {
        const view = tools.clubSmartView(tools.publicClubCard(row.id, row.data || {}));
        if (view && row.km != null) view.floqrPublicData.distanceKm = Math.round(row.km * 10) / 10;
        return view;
      }
    }
  });
  if (decision.kind === "proceed") {
    if (!decision.clubLocationId || decision.clubLocationId === facts.clubLocationId) {
      return {draftPatch: decision.draftPatch || {}};
    }
    // Found by the FloqR venue lookup (not the alias list): rebuild the room for that club.
    const nextFacts = Object.assign({}, facts, {
      clubQuery: decision.clubLocationId,
      clubLocationId: decision.clubLocationId,
      venueName: headless.clubDisplayName(decision.clubLocationId)
    });
    const view = reservMod.buildReservationRoomView({
      utterance: userPrompt,
      facts: nextFacts,
      bookingMode: attached.bookingMode,
      needsBookingMode: !attached.bookingMode,
      nowMs: receivedAtMs
    });
    const out = {views: [view], facts: nextFacts, draftPatch: decision.draftPatch || {}};
    if (decision.reply) {
      // s3.4.012: near-miss venue ("Aurelius" → Aurelia) — say which venue BOT DEE took, then the room line.
      const roomLine = require("./botdee-dates").isIso(nextFacts.dateAsk)
        ? reservMod.dateAskText(nextFacts.dateAsk)
        : view.needsBookingMode
        ? reservMod.bookingModeAskText()
        : (attached.reply || "");
      out.reply = [decision.reply, roomLine].filter(Boolean).join(" ");
      out.replyKey = "";
    }
    return out;
  }
  const room = (attached.smartViews || []).filter(row => row && row.kind === "botDeeReservationRoom");
  return {
    views: [...(decision.keepRoom ? room : []), ...(decision.smartViews || [])],
    reply: decision.reply,
    replyKey: decision.replyKey,
    draftPatch: decision.draftPatch || {}
  };
}

/** Room facts follow the live VIP card for the values the card owns (night, party, venue). */
function syncRoomFactsFromVip(roomDraft, vipView) {
  const facts = Object.assign({}, roomDraft || {});
  const vip = vipView && typeof vipView === "object" ? vipView : null;
  if (!vip) return roomDraft;
  let changed = false;
  const party = Math.floor(Number(vip.partySize) || 0);
  if (party > 0 && party !== Math.floor(Number(facts.partySize) || 0)) { facts.partySize = party; changed = true; }
  const night = String(vip.night || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(night) && night !== facts.night) { facts.night = night; facts.nightInvalid = false; changed = true; }
  const club = String(vip.clubLocationId || "").trim();
  if (club && club !== facts.clubLocationId) { facts.clubLocationId = club; changed = true; }
  const venue = String(vip.venueName || "").trim();
  if (venue && !facts.venueName) { facts.venueName = venue; changed = true; }
  return changed ? facts : roomDraft;
}

async function mergeReservationRoomWithVip(outcome, stored, userPrompt, receivedAtMs, uid) {
  if (!stored.reservationRoomDraft) return outcome;
  const reservMod = require("./botdee-reservation-room");
  const next = outcome && typeof outcome === "object" ? {...outcome} : {reply: "", smartViews: []};
  let vipNested = null;
  const inline = Array.isArray(next.smartViews) ? next.smartViews : [];
  const vipInline = inline.find(row => row && row.kind === "botDeeVip");
  if (vipInline) {
    vipNested = vipInline;
    next.smartViews = inline.filter(row => !row || row.kind !== "botDeeVip");
  } else if (next.reservationVipView) {
    vipNested = next.reservationVipView;
  }
  // s3.4.016: one source of truth. Once the VIP reserV card is live, its night, party and venue are what
  // the patron picked (+/- updates the card first), so the room facts and every reply read them from there.
  const facts = syncRoomFactsFromVip(stored.reservationRoomDraft, vipNested);
  if (facts !== stored.reservationRoomDraft) {
    stored.reservationRoomDraft = facts;
    try {
      if (uid) await threads.persistReservationRoomDraft(uid, facts);
    } catch (_) { /* best effort; the next turn re-syncs */ }
  }
  const view = reservMod.buildReservationRoomView({
    utterance: userPrompt,
    facts,
    bookingMode: facts.bookingMode,
    needsBookingMode: facts.needsBookingMode,
    nowMs: receivedAtMs
  });
  if (vipNested) view.vip = vipNested;
  // s3.4.012: a VIP reserV follow-up (night, table, party, Hold it, I agree) updates the room the patron
  // already has. The chat page refreshes the docked card and does not post another Room SMARTreservation mini.
  view.refresh = true;
  const enriched = await reservMod.enrichReservationRoomView(view);
  next.smartViews = [enriched].concat(stripPlaceSmartViews(next.smartViews));
  next.skipPlaceAttach = true;
  delete next.reservationVipView;
  return next;
}

async function tryHeadlessVip(userPrompt, session, uiLanguage, allowedFeatures, previousDraft, joinedRoomId, history) {
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const allowed = allowedFeatures || null;
  const headless = require("./headless-vip-core");
  const vipView = require("./botdee-vip-smartview");
  const threadsMod = require("./bot-dee-thread");
  const tools = require("./bot-dee-tools");
  const uid = session?.userId || session?.request?.auth?.uid || "";
  const parsed = headless.parseVipExecute(userPrompt, {lang});
  const dates = require("./botdee-dates");
  const dateAnswer = dates.answer(userPrompt, previousDraft?.dateAsk, {history, lang});
  if (dateAnswer === "yes") parsed.night = previousDraft.dateAsk;
  if (parsed.cancel && previousDraft) {
    const cancelHoldId = String(previousDraft.holdId || "").trim();
    if (cancelHoldId) {
      const released = await tools.releaseVipHold({holdId: cancelHoldId}, session.request);
      const holdGone = !!(released?.ok || released?.code === "not-found");
      if (!holdGone) {
        const kept = headless.clipInteractiveDraft({...previousDraft, holdId: cancelHoldId});
        const stillVenue = headless.clubDisplayName(kept.clubQuery) || kept.clubQuery;
        try { await threadsMod.persistHeadlessVipDraft(uid, kept); } catch (_) {}
        const view = vipView.buildVipSmartView({
          draft: kept,
          needs: [],
          venueName: stillVenue,
          mode: "hold"
        });
        const table = kept.sectionLabel || kept.sectionId || "that table";
        return vipSmartOutcome(
          released?.error
            ? `VIP reserV is still holding ${table}. ${released.error} Finish I agree, or try cancel again.`
            : `VIP reserV is still holding ${table}. Finish I agree, or try cancel again.`,
          lang,
          {model: "headless-draft", toolRounds: 1, smartViews: [view]}
        );
      }
    }
    try { await threadsMod.persistHeadlessVipDraft(uid, null); } catch (_) {}
    const cancelledTable = previousDraft.sectionLabel || previousDraft.sectionId || "";
    const cancelledVenue = headless.clubDisplayName(previousDraft.clubQuery) || previousDraft.clubQuery || "";
    const cancelledView = vipView.buildVipSmartView({
      draft: {clubQuery: previousDraft.clubQuery || ""},
      needs: [],
      venueName: cancelledVenue,
      mode: "cancelled"
    });
    return vipSmartOutcome(
      cancelHoldId
        ? `Cancelled — the VIP reserV hold${cancelledTable ? ` on ${cancelledTable}` : ""} was released.`
        : "Cancelled — that VIP reserV hold was not created.",
      lang,
      {model: "headless-draft", toolRounds: cancelHoldId ? 1 : 0, smartViews: [cancelledView]}
    );
  }
  let merged = headless.mergeInteractiveDraft(previousDraft, parsed);
  if (headless.isOverviewPrompt(userPrompt)) {
    merged.sectionId = "";
    merged.sectionLabel = "";
    merged.sectionQuery = "";
    merged.matches = [];
  } else if (parsed.sectionQuery) {
    merged = headless.applySectionMatch(merged, parsed.sectionQuery).draft;
  } else if (
    !parsed.confirmHold
    && !parsed.acceptTerms
    && !parsed.cancel
    && !parsed.night
    && !parsed.partySize
    && headless.isFloorNavPrompt(userPrompt, merged)
  ) {
    merged = headless.applySectionMatch(merged, userPrompt).draft;
  }
  if (headless.isBareAffirmative(userPrompt) && merged.matches.length === 1 && !merged.sectionId) {
    merged.sectionId = merged.matches[0].id;
    merged.sectionLabel = merged.matches[0].label;
  }
  if (merged.sectionId && !merged.maxCapacity) {
    merged.maxCapacity = headless.sectionCapacity(merged.clubQuery, merged.sectionId);
  }
  const priorHoldId = String(previousDraft?.holdId || "").trim();
  merged = headless.detachStaleHold(previousDraft, merged);
  if (priorHoldId && priorHoldId !== merged.holdId) {
    const released = await tools.releaseVipHold({holdId: priorHoldId}, session.request);
    const holdGone = !!(released?.ok || released?.code === "not-found");
    if (!holdGone) {
      merged = headless.clipInteractiveDraft({...previousDraft, holdId: priorHoldId});
      const stillVenue = headless.clubDisplayName(merged.clubQuery) || merged.clubQuery;
      try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
      const view = vipView.buildVipSmartView({
        draft: merged,
        needs: [],
        venueName: stillVenue,
        mode: "hold"
      });
      const table = merged.sectionLabel || merged.sectionId || "that table";
      return vipSmartOutcome(
        released?.error
          ? `VIP reserV is still holding ${table}. ${released.error} Finish I agree, or say cancel, before picking another.`
          : `VIP reserV is still holding ${table}. Finish I agree, or say cancel, before picking another.`,
        lang,
        {model: "headless-draft", toolRounds: 1, smartViews: [view]}
      );
    }
  }
  try {
    if (merged.clubQuery) merged.clubQuery = await tools.requireClubLocationId(merged.clubQuery);
  } catch (error) {
    const fallback = bot.vipExecuteFallback(lang, allowed);
    return vipSmartOutcome(error.message || fallback.reply, lang, {
      results: fallback.results,
      model: "headless-draft",
      toolRounds: 0
    });
  }
  // ADR 0047: the date is settled before anything else. A night or hold already chosen stays until the patron says yes.
  const dateReply = parsed.dateAsk ? dates.askReply(parsed.dateAsk)
    : dateAnswer === "no" ? dates.noReply()
      : parsed.nightInvalid ? dates.whichReply() : null;
  if (dateReply) {
    if (!parsed.dateAsk) merged.dateAsk = dates.OPEN;
    try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
    const view = vipView.buildVipSmartView({
      draft: merged,
      venueName: headless.clubDisplayName(merged.clubQuery) || merged.clubQuery,
      mode: merged.holdId ? "hold" : "draft",
      holdExpiresAtMs: merged.holdExpiresAtMs
    });
    return vipSmartOutcome(dateReply.reply, lang, {...dateReply, model: "headless-draft", toolRounds: 0, smartViews: [view]});
  }
  const needs = headless.interactiveNeeds(merged);
  const venueName = headless.clubDisplayName(merged.clubQuery) || merged.clubQuery;
  let floor = null;
  if (merged.clubQuery && merged.night) {
    try {
      floor = await tools.getVipFloorStatus({
        clubLocationId: merged.clubQuery,
        night: merged.night
      }, session.request);
    } catch (_) {
      floor = null;
    }
  }
  const viewBase = {draft: merged, needs, venueName, floor};
  if (needs.length) {
    try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
    const view = vipView.buildVipSmartView({...viewBase, mode: "draft"});
    return vipSmartOutcome(headless.missingAsk(needs, merged), lang, {
      ...(needs.includes("club") ? {}
        : needs.includes("night") ? dates.whichReply()
          : needs.includes("section") ? {}
            : needs.includes("party") ? require("./botdee-party").askReply() : headless.fitReply(merged)),
      model: "headless-draft",
      toolRounds: 0,
      smartViews: [view]
    });
  }
  const wantsHold = parsed.confirmHold;
  const wantsTerms = parsed.acceptTerms || headless.isAcceptTermsPrompt(userPrompt);
  if (joinedRoomId && (wantsHold || wantsTerms)) {
    try {
      const store = require("./botdee-session-store");
      const sessionCore = require("./botdee-session-core");
      const live = await store.loadRoom(joinedRoomId);
      if (live && sessionCore.isCurrentMember(live.data, uid)) {
        if (!sessionCore.isHostActor(live.data, uid)) {
          try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
          const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
          view.guestMode = true;
          return vipSmartOutcome(
            "Only the host can Hold it or pay. Vote yes or no on the shared pick. Joining is not a payment.",
            lang,
            {model: "headless-draft", toolRounds: 0, smartViews: [view]}
          );
        }
        const written = await store.proposeSharedTransaction({
          uid,
          roomId: joinedRoomId,
          kind: "vip",
          snapshot: {
            venueName,
            clubLocationId: merged.clubQuery,
            night: merged.night,
            sectionId: merged.sectionId,
            sectionLabel: merged.sectionLabel,
            partySize: merged.partySize,
            maxCapacity: merged.maxCapacity,
            mode: "ready"
          }
        });
        if (!written?.ok) {
          try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
          const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
          return vipSmartOutcome(
            sessionCore.holdGateMessage(written?.error || written?.reason),
            lang,
            {model: "headless-draft", toolRounds: 0, smartViews: [view]}
          );
        }
        const latest = await store.loadRoom(joinedRoomId);
        if (!latest || !sessionCore.isCurrentMember(latest.data, uid) || !sessionCore.isHostActor(latest.data, uid)) {
          try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
          const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
          return vipSmartOutcome(
            "This Room SMARTview is not open for that hold. Vote with the group, or leave the room first.",
            lang,
            {model: "headless-draft", toolRounds: 0, smartViews: [view]}
          );
        }
        const gate = sessionCore.canCommitSharedChoice(latest.data);
        if (!gate.ok) {
          try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
          const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
          return vipSmartOutcome(
            gate.reason === "choice_not_ready"
              ? `Need ${gate.tally.needed} yes from ${gate.tally.memberCount} joined members before Hold it (${gate.tally.yes} so far).`
              : sessionCore.holdGateMessage(gate.reason),
            lang,
            {model: "headless-draft", toolRounds: 0, smartViews: [view]}
          );
        }
      } else {
        try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
        const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
        return vipSmartOutcome(
          "This Room SMARTview is not open for that hold. Vote with the group, or leave the room first.",
          lang,
          {model: "headless-draft", toolRounds: 0, smartViews: [view]}
        );
      }
    } catch (error) {
      console.warn("BOT DEE VIP room vote gate failed", error?.message || error);
      try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
      const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
      return vipSmartOutcome(
        "Could not confirm the room vote. Hold it stays with the host after 60% yes. Try again.",
        lang,
        {model: "headless-draft", toolRounds: 0, smartViews: [view]}
      );
    }
  }
  if (!merged.holdId && !wantsHold && !wantsTerms) {
    try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
    const view = vipView.buildVipSmartView({...viewBase, mode: "ready"});
    return vipSmartOutcome(
      `VIP reserV at ${venueName}: ${merged.sectionLabel || merged.sectionId} on ${merged.night} for ${merged.partySize}. Tap Hold it to reserve 30 minutes, or pick another table.`,
      lang,
      {model: "headless-draft", toolRounds: 0, smartViews: [view]}
    );
  }
  if (!merged.holdId) {
    const hold = await tools.createVipHold({
      clubLocationId: merged.clubQuery,
      night: merged.night,
      sectionId: merged.sectionId,
      partySize: merged.partySize
    }, session.request);
    if (!hold?.ok) {
      try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
      const view = vipView.buildVipSmartView({
        ...viewBase,
        mode: "draft",
        draft: {...merged, matches: hold?.sections || merged.matches}
      });
      return vipSmartOutcome(hold?.error || "That table could not be held. Pick another section.", lang, {
        model: "headless-draft",
        toolRounds: 1,
        smartViews: [view]
      });
    }
    merged.holdId = hold.holdId || hold.hold?.holdId || "";
    merged.holdExpiresAtMs = Math.max(0, Math.floor(Number(hold.expiresAtMs || hold.hold?.expiresAtMs) || 0));
  }
  if (merged.holdId && wantsTerms) {
    try {
      const consent = await tools.recordVipConsent({holdId: merged.holdId, checks: {terms: true}}, session.request);
      merged.consentId = consent.consentId || "";
      if (merged.consentId) {
        const checkout = await tools.createVipCheckout({
          holdId: merged.holdId,
          consentId: merged.consentId,
          returnBase: session?.request?.data?.returnBase
        }, session.request);
        if (checkout.checkoutUrl) {
          try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
        } else {
          try { await threadsMod.persistHeadlessVipDraft(uid, null); } catch (_) {}
        }
        const view = vipView.buildVipSmartView({
          ...viewBase,
          mode: checkout.checkoutUrl ? "checkout" : "pass",
          checkoutUrl: checkout.checkoutUrl || "",
          reservationId: checkout.reservationId || "",
          holdExpiresAtMs: merged.holdExpiresAtMs
        });
        return vipSmartOutcome(
          checkout.checkoutUrl
            ? "VIP reserV is ready to pay. Stripe opens in a pop-out — this chat stays here. I never take card numbers."
            : (checkout.message || `VIP reserV pass for ${merged.sectionLabel || merged.sectionId} at ${venueName}. Show this at the door.`),
          lang,
          {smartViews: [view]}
        );
      }
    } catch (error) {
      console.warn("BOT DEE VIP consent/checkout failed", error?.message || error);
    }
  }
  try { await threadsMod.persistHeadlessVipDraft(uid, merged); } catch (_) {}
  const view = vipView.buildVipSmartView({...viewBase, mode: "hold", draft: merged, holdExpiresAtMs: merged.holdExpiresAtMs});
  return vipSmartOutcome(
    `Held ${merged.sectionLabel || merged.sectionId} at ${venueName} for 30 minutes. Tap I agree to accept VIP Terms, then pay if a deposit is required.`,
    lang,
    {smartViews: [view]}
  );
}

function localSession(role, userPrompt, {active, uiLanguage, allowedFeatures, featureFlags, personalization, roomSmartViewDeclined, functionsReachable, geminiConfigured, history} = {}) {
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const allowed = allowedFeatures || null;
  const isActive = !!active;
  if (bot.isPrivilegeAskPrompt(userPrompt)) {
    return {
      reply: bot.privilegeRefuseReply(),
      results: [],
      provider: "local-privacy",
      model: "privilege-guard",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  // Dec 25 2026: "Merry Christmas" and other seasonal greetings are returned warmly, never sent to search.
  const seasonal = require("./botdee-seasonal-core").seasonalGreeting(userPrompt);
  if (seasonal) {
    return {
      reply: seasonal.reply,
      results: [],
      provider: "local-chitchat",
      model: "seasonal-greeting",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  // Dec 27 2026: a plain "No" to the founder offers is answered here, never sent to search.
  const declined = require("./botdee-whoami-core").declinedFounderOffer(userPrompt, history);
  if (declined) {
    return {
      reply: declined.reply,
      results: [],
      provider: "local-chitchat",
      model: "founder-offer-declined",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isAckPrompt(userPrompt)) {
    return {
      reply: bot.ackReply(role, userPrompt),
      results: [],
      provider: "local-chitchat",
      model: "ack",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isMoodPrompt(userPrompt)) {
    return {
      reply: bot.moodReply(),
      results: [],
      provider: "local-chitchat",
      model: "mood",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isChitchatPrompt(userPrompt)) {
    return {
      reply: isActive ? bot.stillHereReply() : bot.chitchatReply(role, allowed, personalization),
      results: [],
      provider: "local-chitchat",
      model: isActive ? "still-here" : "chitchat",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isIdentityPrompt(userPrompt)) {
    return {
      reply: bot.identityReply(),
      results: [],
      provider: "local-identity",
      model: "identity",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isVersionPrompt(userPrompt)) {
    const versionView = require("./botdee-version-smartview").buildVersionSmartView({
      role,
      sessionPath: "local-version",
      functionsReachable: functionsReachable !== false,
      geminiConfigured: geminiConfigured === true
    });
    return {
      reply: bot.versionReply(role, userPrompt),
      results: [],
      provider: "local-version",
      model: "version",
      toolRounds: 0,
      uiLanguage: lang,
      smartViews: [versionView]
    };
  }
  if (bot.isFeaturesSmartViewPrompt(userPrompt)) {
    const features = require("./features-smartview-core");
    const catalog = require("./features-smartview/catalog.json");
    const canAccessKeys = {};
    (Array.isArray(allowed) ? allowed : []).forEach(key => { canAccessKeys[key] = true; });
    const pack = features.buildSmartView(catalog, userPrompt, {role, canAccessKeys, featureFlags: featureFlags || {}});
    return {
      reply: pack.reply,
      results: [],
      provider: pack.provider,
      model: pack.model,
      toolRounds: 0,
      uiLanguage: lang,
      smartViews: pack.smartViews,
      replyKey: pack.replyKey
    };
  }
  if (bot.isPrivacyPrompt(userPrompt)) {
    return {
      reply: bot.privacyReply(),
      results: [],
      provider: "local-help",
      model: "privacy",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isHelpPrompt(userPrompt)) {
    return {
      reply: bot.helpReply(),
      results: [],
      provider: "local-help",
      model: "help",
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  if (bot.isShoutOutExecutePrompt(userPrompt)) {
    const pack = bot.shoutOutExecuteFallback(lang, allowed);
    return {
      reply: pack.reply,
      results: pack.results,
      provider: pack.provider,
      model: pack.model,
      toolRounds: 0,
      uiLanguage: lang
    };
  }
  const reserv = require("./botdee-reservation-room").buildReservationRoomSession(userPrompt, {history});
  if (reserv.handled) {
    return {
      reply: reserv.reply,
      results: [],
      provider: reserv.provider,
      model: reserv.model,
      toolRounds: 0,
      uiLanguage: lang,
      smartViews: reserv.smartViews || [],
      replyKey: reserv.replyKey,
      skipPlaceAttach: true
    };
  }
  const room = require("./botdee-room-smartview").buildRoomSession(userPrompt, {
    hasActiveRoom: false,
    declinedKeys: Array.isArray(roomSmartViewDeclined) ? roomSmartViewDeclined : []
  });
  const roomClassified = room.classified || {};
  const roomTakesPriority = !!(room.handled && (
    roomClassified.level === "explicit"
    || roomClassified.route === "setup"
    || roomClassified.route === "confirm"
    || roomClassified.route === "command"
    || roomClassified.command === "invite"
  ));
  const placeTools = require("./bot-dee-tools");
  const vipDraftHint = !!(Array.isArray(history) && history.some(turn => {
    if (turn.role !== "user") return false;
    const line = String(turn.text || "");
    return (/\bvip\b/i.test(line) && /\breserv/i.test(line))
      || bot.isVipExecutePrompt(line);
  }));
  const placeClassified = placeTools.classifyPlaceSearchFromConversation(userPrompt, history, {
    allowHistoryPlace: vipDraftHint || bot.isVipExecutePrompt(userPrompt)
  });
  const placeViews = placeTools.destinationPlaceViews(placeTools.placeAttachQuery(placeClassified, userPrompt), null, null);
  if (!roomTakesPriority && bot.isVipExecutePrompt(userPrompt) && !reserv.handled) {
    const pack = bot.vipExecuteFallback(lang, allowed);
    return {
      reply: pack.reply,
      results: pack.results,
      provider: pack.provider,
      model: pack.model,
      toolRounds: 0,
      uiLanguage: lang,
      smartViews: placeViews
    };
  }
  if (room.handled) {
    return {
      reply: room.reply,
      results: [],
      provider: room.provider,
      model: room.model,
      toolRounds: 0,
      uiLanguage: lang,
      smartViews: [...(room.smartViews || []), ...placeViews],
      replyKey: room.replyKey
    };
  }
  const search = bot.localizeSearchPayload(
    bot.contextualSearch(userPrompt, bot.geminiGroundingRole(role), allowed),
    lang,
    allowed
  );
  return {
    reply: bot.sanitizeFeatureMentions(bot.formatSearchFallback(search, lang, allowed), allowed),
    results: bot.resultsForClient(search, lang),
    provider: "local-fallback",
    model: "contextualSearch",
    toolRounds: 1,
    uiLanguage: lang,
    smartViews: placeViews
  };
}

const knowledgeCore = require("./botdee-knowledge-core");
const styleCore = require("./botdee-style-core");

/* The founder's own account, found from his sign-in email (not from a display name anyone can copy). */
const FOUNDER_EMAIL = String(process.env.FLOQR_FOUNDER_EMAIL || "bans.don@gmail.com").trim().toLowerCase();
let founderUidCache = {uid: "", atMs: 0};

async function founderUid(nowMs = Date.now()) {
  if (founderUidCache.atMs && nowMs - founderUidCache.atMs < 60 * 60 * 1000) return founderUidCache.uid;
  let uid = "";
  try {
    uid = (await admin.auth().getUserByEmail(FOUNDER_EMAIL)).uid || "";
  } catch (error) {
    console.warn("BOT DEE founder account lookup failed", error?.code || error?.message || error);
  }
  founderUidCache = {uid, atMs: nowMs};
  return uid;
}

/**
 * Founder music: his publicly shared music, through the normal public-profile lookup (sharing toggles apply),
 * counted only when the result is his own account. Otherwise null → Founder's Bio.
 */
async function founderMusic(request) {
  const uid = await founderUid();
  if (!uid) return null;
  const tools = require("./bot-dee-tools");
  for (const query of ["Don Banyong", "Donald Banyong"]) {
    try {
      const result = await tools.lookupPublicProfiles({query, kind: "user", limit: 10}, request);
      const genres = knowledgeCore.founderMusicFrom(result, uid);
      if (genres) return genres;
    } catch (error) {
      console.warn("BOT DEE founder music lookup failed", error?.message || error);
      return null;
    }
  }
  return null;
}

async function knowledgeOutcome({ask, request, uid, userPrompt, uiLanguage, voiceTurn, receivedAtMs, role, allowedFeatures, featureFlags}) {
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const base = {results: [], smartViews: [], provider: "local-knowledge", model: `knowledge-${ask.kind}`, toolRounds: 0, uiLanguage: lang, skipPlaceAttach: true};
  if (ask.kind === "music") {
    const genres = await founderMusic(request);
    let bioFact = "";
    if (!genres) {
      try {
        const row = await loadWhoami();
        bioFact = (row?.facts || []).find(f => /\bmusic\b/i.test(String(f))) || "";
      } catch (_) {}
    }
    return {...base, reply: knowledgeCore.musicReply({genres, lang, bioFact}), model: genres ? "knowledge-music-profile" : "knowledge-music-bio"};
  }
  const rows = await require("./botdee-knowledge-functions").loadPublishedKnowledge(db);
  if (ask.kind === "about") {
    const about = knowledgeCore.published("about", rows.about, lang);
    return {...base, reply: about.value};
  }
  const docKey = ask.subject === "floqr" ? "floqrFeatures" : "botdeeFeatures";
  const features = knowledgeCore.published(docKey, rows[docKey], lang);
  // Keep the product cards under the answer (Features SMARTview).
  try {
    const fsv = require("./features-smartview-core");
    const catalog = require("./features-smartview/catalog.json");
    const canAccessKeys = {};
    (Array.isArray(allowedFeatures) ? allowedFeatures : []).forEach(key => { canAccessKeys[key] = true; });
    const pack = fsv.buildSmartView(catalog, userPrompt, {role, canAccessKeys, featureFlags: featureFlags || {}});
    if (pack && Array.isArray(pack.smartViews)) base.smartViews = pack.smartViews;
  } catch (error) {
    console.warn("BOT DEE knowledge cards failed", error?.message || error);
  }
  if (ask.kind === "features") {
    return {...base, reply: knowledgeCore.featuresReply({items: features.value, subject: ask.subject, lang, spoken: voiceTurn})};
  }
  // What's New: only what was added since this patron last asked (waslastlyRequested), then log this ask.
  const seenRef = db.collection(knowledgeCore.SEEN_COLLECTION).doc(uid);
  let prev = null;
  try {
    const snap = await seenRef.get();
    prev = snap.exists ? snap.data() : null;
  } catch (error) {
    console.warn("BOT DEE what's new read failed", error?.message || error);
  }
  const answer = knowledgeCore.whatsNewReply({
    items: features.value,
    subject: ask.subject,
    lang,
    sinceMs: knowledgeCore.lastAnsweredMs(prev, ask.subject),
    nowMs: receivedAtMs,
    spoken: voiceTurn
  });
  try {
    const update = knowledgeCore.seenUpdate(prev, ask.subject, {askedAtMs: receivedAtMs, answeredAtMs: Date.now()});
    // Retention: 12 months after the last ask (Firestore TTL on expireAt — ADR 0007).
    await seenRef.set({...update, expireAt: admin.firestore.Timestamp.fromMillis(update.expireAtMs), updatedAt: FieldValue.serverTimestamp()});
  } catch (error) {
    console.warn("BOT DEE what's new log failed", error?.message || error);
  }
  return {...base, reply: answer.reply, model: `knowledge-whatsNew-${answer.count}`};
}

/* ---------- s3.4.046 patron feedback (ADR 0008, RoPA A10) ---------- */
const feedbackCore = require("./botdee-feedback-core");

function feedbackStateRef(uid) {
  return db.collection(feedbackCore.COLLECTION).doc(feedbackCore.stateDocId(uid));
}

/**
 * This turn's feedback step, or null. The draft is read only when the patron starts feedback or BOT DEE's last
 * message was one of his feedback questions (review on #270: no extra read on ordinary turns).
 * A draft the patron walked away from is dropped here.
 */
async function feedbackDecide({uid, userPrompt, uiLanguage, history}) {
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const lastBot = (Array.isArray(history) ? history : []).filter(h => h && h.role === "model").slice(-1)[0];
  if (!feedbackCore.classifyStart(userPrompt) && !feedbackCore.isFeedbackPrompt(lastBot && lastBot.text)) return null;
  const snap = await feedbackStateRef(uid).get();
  const state = snap.exists ? snap.data() : null;
  const nowMs = Date.now();
  const turn = feedbackCore.step({prompt: userPrompt, state, lang, nowMs});
  if (!turn) return null;
  if (turn.dropDraft) {
    await writeFeedbackState(uid, turn.stateWrite, nowMs);
    return null;
  }
  return {...turn, lang, nowMs};
}

async function writeFeedbackState(uid, stateWrite, nowMs) {
  // The state doc holds the open draft and today's count; it lapses an hour after the last change, or at the end
  // of the day once something was sent (TTL on expireAt).
  await feedbackStateRef(uid).set({
    ...stateWrite,
    uid,
    kind: "state",
    expireAt: admin.firestore.Timestamp.fromMillis(feedbackCore.stateExpireAtMs(stateWrite, nowMs)),
    updatedAt: FieldValue.serverTimestamp()
  });
}

/**
 * Claim the draft exactly once (review on #270): in a transaction, check it is still this draft and under the daily
 * limit, then clear it and count the send. Two overlapping "yes" turns → only one wins.
 */
async function claimFeedbackSend(uid, turn) {
  const ref = feedbackStateRef(uid);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const state = snap.exists ? snap.data() : {};
    const draft = state.draft || {};
    const sameDraft = draft.text === turn.send.text && String(draft.id || "") === String(turn.send.draftId || "") &&
      ["contact", "retry", "sending"].includes(draft.stage);
    const used = state.day === turn.stateWrite.day ? Number(state.sentCount) || 0 : 0;
    if (!sameDraft) return {ok: false, reason: "gone"};
    if (used >= feedbackCore.DAILY_LIMIT) return {ok: false, reason: "limit", used};
    const next = {day: turn.stateWrite.day, sentCount: used + 1, updatedAtMs: turn.nowMs, draft: null};
    tx.set(ref, {
      ...next,
      uid,
      kind: "state",
      expireAt: admin.firestore.Timestamp.fromMillis(feedbackCore.stateExpireAtMs(next, turn.nowMs)),
      updatedAt: FieldValue.serverTimestamp()
    });
    return {ok: true, used: used + 1};
  });
}

/** The patron's own email / phone from their sign-in account — read only when they agreed to be contacted. */
async function feedbackContactDetails(uid, choice) {
  if (!["email", "phone", "both"].includes(choice)) return {};
  try {
    const user = await admin.auth().getUser(uid);
    return {email: user.email || "", phone: user.phoneNumber || ""};
  } catch (error) {
    console.warn("BOT DEE feedback contact lookup failed", error?.code || error?.message || error);
    return {};
  }
}

async function sendPatronFeedback({uid, text, lang, channel, nowMs, plan, contactConsent}) {
  const {sendSystemMail} = require("./mail-log");
  const appVersion = (() => {
    try {
      return String(require("./botdee-version-changelog.json")[0].id || "");
    } catch (_) {
      return "";
    }
  })();
  let apiKey = "";
  try {
    apiKey = String(SENDGRID_API_KEY.value() || "").trim();
  } catch (_) {}
  if (!apiKey) throw new Error("SENDGRID_API_KEY missing");
  // Copy first (review on #270): if the mail then fails, the copy is removed; if it succeeds, it is marked delivered.
  const ref = db.collection(feedbackCore.COLLECTION).doc();
  const row = feedbackCore.sentRow({uid, text, lang, channel, appVersion, nowMs, delivered: false, contactConsent});
  await ref.set({...row, kind: "sent", expireAt: admin.firestore.Timestamp.fromMillis(row.expireAtMs), createdAt: FieldValue.serverTimestamp()});
  const mail = feedbackCore.email({text, lang, channel, uid, appVersion, nowMs, feedbackId: ref.id, plan});
  let result;
  try {
    // redactBody: the words (and any contact details) are not kept in the mail log.
    result = await sendSystemMail({
      apiKey,
      kind: "botdee-patron-feedback",
      source: "executeBotSession",
      trigger: "patron",
      to: mail.to,
      fromName: mail.fromName,
      subject: mail.subject,
      textBody: mail.textBody,
      packageVersion: appVersion,
      redactBody: true
    });
  } catch (error) {
    await ref.delete().catch(() => {});
    throw error;
  }
  try {
    await ref.set({delivered: true, mailLogId: String(result?.mailLogId || "").slice(0, 80)}, {merge: true});
  } catch (error) {
    // The mail went out; never tell the patron it failed (that would invite a duplicate send).
    console.warn("BOT DEE feedback copy update failed", error?.message || error);
  }
  return {feedbackId: ref.id, mailLogId: result?.mailLogId || ""};
}

async function feedbackOutcome({turn, uid, uiLanguage, voiceTurn}) {
  const lang = turn.lang || bot.normalizeUiLanguage(uiLanguage);
  const out = reply => ({reply, results: [], smartViews: [], provider: "local-feedback", model: "feedback", toolRounds: 0, uiLanguage: lang, skipPlaceAttach: true});
  if (!turn.send) {
    try {
      await writeFeedbackState(uid, turn.stateWrite, turn.nowMs);
    } catch (error) {
      console.warn("BOT DEE feedback state write failed", error?.message || error);
    }
    return out(turn.reply);
  }
  const claim = await claimFeedbackSend(uid, turn);
  if (!claim.ok) {
    return out(claim.reason === "limit"
      ? feedbackCore.PHRASES[feedbackCore.LANGS.includes(lang) ? lang : "en"].limit.replace("{n}", String(claim.used))
      : feedbackCore.sentReply(lang, {use: "none", note: ""})); // already sent by an overlapping turn
  }
  const contact = turn.send.contact || "none";
  const plan = feedbackCore.contactPlan(contact, await feedbackContactDetails(uid, contact));
  try {
    const sent = await sendPatronFeedback({
      uid, text: turn.send.text, lang: turn.send.lang || lang, channel: voiceTurn ? "voice" : "chat", nowMs: turn.nowMs,
      plan, contactConsent: plan.use
    });
    const sentLog = {event: "botdee.feedback_sent", feedbackId: sent.feedbackId, mailLogId: sent.mailLogId, lang, contact: plan.use};
    console.info(JSON.stringify(sentLog));
    return {...out(feedbackCore.sentReply(lang, plan)), model: "feedback-sent"};
  } catch (error) {
    console.error("BOT DEE feedback send failed", error?.message || error);
    // Give the send back and keep the words so "yes" can retry.
    const restore = {day: turn.stateWrite.day, sentCount: Math.max(0, claim.used - 1), updatedAtMs: turn.nowMs,
      draft: {stage: "retry", id: turn.send.draftId, text: turn.send.text, lang, contact, atMs: turn.nowMs}};
    try {
      await writeFeedbackState(uid, restore, turn.nowMs);
    } catch (_) {}
    return {...out(feedbackCore.PHRASES[feedbackCore.LANGS.includes(lang) ? lang : "en"].failed), model: "feedback-failed"};
  }
}

/* ---------- Release 2 C: remember a friend's name only with their consent (ADR 0010) ---------- */
async function nameConsentOutcome({ask, uid, uiLanguage}) {
  const core = require("./botdee-name-consent-core");
  const fns = require("./botdee-name-consent-functions");
  const lang = bot.normalizeUiLanguage(uiLanguage);
  const out = reply => ({reply, results: [], smartViews: [], provider: "local-name-consent", model: `name-${ask.kind}`, toolRounds: 0, uiLanguage: lang, skipPlaceAttach: true});
  if (ask.kind === "intro") return out(core.chat("intro", lang, {name: ask.name}));
  if (ask.kind === "list") {
    const names = await fns.grantedNames(uid);
    return out(names.length ? core.chat("list", lang, {names: names.join(", ")}) : core.chat("none", lang));
  }
  if (ask.kind === "forget") {
    const n = await fns.forgetByName(uid, ask.name);
    return out(core.chat(n ? "forgot" : "unknown", lang, {name: ask.name}));
  }
  const result = await fns.createOrReuse({uid, name: ask.name, patronFirstName: await readProfileFirstName(uid)});
  if (result.kind === "limit") return out(core.chat("limit", lang, {n: result.n}));
  return out(core.chat(result.kind, lang, {name: result.name, url: result.url || ""}));
}

/**
 * Typed-chat twin of the voice queue (s3.6.032): the patron typed while BOT DEE was still answering. One short AI call
 * restates what they wrote in BOT DEE's own words and asks whether they still want an answer. No routing, no tools, nothing
 * stored or logged; the browser keeps the queued text and sends it as a normal turn only if the patron says yes.
 */
exports.recapBotDeeQueued = onCall({...CALL_OPTS, timeoutSeconds: 30, memory: "256MiB"}, async request => {
  if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to chat with BOT DEE.");
  await audit.assertFeatureAccess(request.auth, "botDee", request);
  const queueCore = require("./botdee-queue-core");
  const queued = queueCore.cleanQueued(request.data?.queued);
  if (!queued.length) throw new HttpsError("invalid-argument", "Nothing was queued.");
  const apiKey = geminiKey();
  if (!apiKey) return {reply: ""};
  const lang = bot.normalizeUiLanguage(request.data?.uiLanguage);
  try {
    const ai = new GoogleGenAI({apiKey});
    const response = await ai.models.generateContent({
      model: bot.TEXT_MODEL,
      contents: [{role: "user", parts: [{text: queued.map((row, i) => `${i + 1}. ${row}`).join("\n")}]}],
      config: {systemInstruction: queueCore.recapSystemInstruction(queueCore.LANG_NAMES[lang] || "English"), temperature: 0.4}
    });
    return {reply: String(response?.text || "").trim().slice(0, 600)};
  } catch (error) {
    console.warn("BOT DEE queue recap failed", error?.code || error?.message || "error");
    return {reply: ""};
  }
});

exports.executeBotSession = onCall({...CALL_OPTS, secrets: [...CALL_OPTS.secrets, SENDGRID_API_KEY]}, async request => {
  try {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in to chat with BOT DEE.");
    }
    await audit.assertFeatureAccess(request.auth, "botDee", request);
    // VIP reserV maps a venue admin turned on (s3.4.052): headless-vip-core reads this cache synchronously.
    await require("./vip-live-plans").refresh(db).catch(() => null);

    const rawMessage = request.data?.message || request.data?.prompt || "";
    const storedUserText = bot.clipStoredText(rawMessage, bot.MAX_MESSAGE_CHARS);
    let userPrompt = bot.sanitizeUserPrompt(rawMessage);
    if (!userPrompt) throw new HttpsError("invalid-argument", "Send a message for BOT DEE.");

    const uiLanguage = bot.normalizeUiLanguage(
      request.data?.uiLanguage || request.data?.lang || request.data?.locale
    );
    // s3.6.024: the patron's time zone name only; their local date and time are worked out here from the server clock.
    // Prompt only, never stored or logged.
    const localNow = currentFacts.readLocalNow(request.data?.localNow);
    const clientHistory = bot.sanitizeHistory(request.data?.history);
    const facts = await __botDeeHelpers.roleFactsFor(request.auth);
    // Help tier: a service member finds patron help and service-member help, approved by a club or not.
    const role = core.resolveHelpRole(facts);
    const uid = request.auth.uid;
    const receivedAtMs = Date.now();
    const settings = await threads.loadSettings();
    const coercedThreadId = bot.coerceThreadId(request.data?.threadId, uid);
    let stored = {durable: false, history: [], idleEnded: false, lastMessageAtMs: 0};
    if (settings.durableThreads) {
      try {
        stored = await threads.loadThreadState(uid, settings);
      } catch (err) {
        console.warn("BOT DEE loadThread failed", err?.message || err);
      }
    }
    const consent = memory.normalizeConsent(stored.consent);
    let history = settings.durableThreads ? stored.history : clientHistory;
    let memories = [];
    let summary = "";
    let executions = [];
    const sessionReset = !!(stored.sessionReset || prefs.needsSessionReset(stored));
    if (settings.durableThreads) {
      let events = [];
      let archived = [];
      if (!sessionReset) {
        try {
          events = await threads.loadEventHistory(uid, 12);
        } catch (err) {
          console.warn("BOT DEE event load failed", err?.message || err);
        }
        if (!events.length && stored.idleEnded && memory.consentAllows(consent, "archive")) {
          try {
            archived = await threads.loadArchiveHistory(uid, 12);
          } catch (err) {
            console.warn("BOT DEE archive load failed", err?.message || err);
          }
        }
      }
      history = threads.assembleRetrievalTurns({
        docTurns: stored.history,
        events,
        archiveTurns: archived,
        idleEnded: stored.idleEnded,
        archiveConsent: memory.consentAllows(consent, "archive"),
        sessionReset,
        retrievalFromSeq: stored.retrievalFromSeq
      });
      if (memory.consentAllows(consent, "memory")) {
        try {
          memories = await threads.loadAuthorizedMemories(uid, consent);
        } catch (err) {
          console.warn("BOT DEE memory load failed", err?.message || err);
        }
      }
      if (!sessionReset) {
        try {
          summary = stored.summary || await threads.loadLatestSummary(uid);
        } catch (err) {
          console.warn("BOT DEE summary load failed", err?.message || err);
        }
      }
      try {
        executions = await threads.loadExecutionReceipts(uid, 12);
      } catch (err) {
        console.warn("BOT DEE execution load failed", err?.message || err);
      }
    }
    // chatTitles are user-chosen + Chats labels only. Never put them in Gemini
    // context (privilege-leak: a title must not carry Master Admin identity).
    let modelContext = execution.buildModelContext({
      turns: history,
      summary,
      memories: memory.consentAllows(consent, "memory") ? memories : [],
      executions
    });
    history = modelContext.recentTurns;
    // Offer-first (owner rule Dec 23 2026): hearing a city is not a request for its Place SMARTview. When BOT DEE
    // offered one, a yes (tapped, typed or spoken, any language) shows it; a no drops it; anything else carries on.
    const offerFirst = require("./botdee-offer-first");
    const pendingOffer = offerFirst.pendingOffer(history);
    const offerAnswer = pendingOffer ? offerFirst.classifyAnswer(userPrompt) : "";
    const offerAccepted = offerAnswer === "yes";
    const offerDeclined = offerAnswer === "no";
    if (offerAccepted) userPrompt = offerFirst.acceptedPrompt(pendingOffer.place, pendingOffer.entity);
    const active = bot.conversationIsActive(
      history,
      stored.lastMessageAtMs,
      settings.conversationIdleSeconds,
      receivedAtMs
    );
    let allowedFeatures = null;
    let featureFlags = {};
    try {
      const access = await loadAllowedFeatures(request.auth);
      allowedFeatures = access.keys;
      featureFlags = access.featureFlags || {};
    } catch (error) {
      console.warn("BOT DEE feature access load failed; fail closed to live defaults", error?.message || error);
      allowedFeatures = ["shoutOut", "botDee", "passes"];
    }
    try {
      await require("./bot-dee-tools").primeCityCatalog();
    } catch (_) { /* packaged city catalog still matches */ }
    const personalization = prefs.fromThread(stored);
    const session = Object.freeze({
      userId: uid,
      role,
      uiLanguage,
      allowedFeatures,
      lastUserPrompt: userPrompt,
      personalization,
      request,
      loadHelpVerbiage: async ids => {
        try {
          return await require("./help-verbiage-functions").loadPublishedMap(ids, require("firebase-admin/firestore").getFirestore());
        } catch (err) {
          console.warn("BOT DEE help verbiage load failed", err?.message || err);
          return {};
        }
      }
    });

    const apiKey = geminiKey();
    // s3.4.022 BOT DEE Vision (owner-approved Dec 10 2026): one camera snapshot on a cloned-voice turn, private
    // chat only, and only when the caller has BOT DEE Voice and the owner has not turned vision off.
    const visionCore = require("./botdee-vision-core");
    let visionFrame = "";
    if (request.data?.inputChannel === "voice" && request.data?.visionFrame && !stored.joinedRoomId) {
      visionFrame = visionCore.cleanVisionFrame(request.data.visionFrame);
      if (visionFrame && !(Array.isArray(allowedFeatures) && allowedFeatures.includes("botDeeVoice")
        && await visionEnabled())) {
        visionFrame = "";
      }
    }
    const visionTurn = !!(visionFrame && apiKey && visionCore.isVisualPrompt(userPrompt));
    // s3.4.032 goodbyes (owner rule Dec 11 2026): any language, "bye bye", "I'm out", "hang up"… On a voice call the
    // reply ends "…bye now, unless you change your mind" and the browser closes the call after 4 s of silence.
    const goodbyeCore = require("./botdee-goodbye-core");
    const goodbyeKind = goodbyeCore.goodbyeKind(userPrompt);
    const voiceTurn = request.data?.inputChannel === "voice";
    // s3.4.046 feedback (owner request Dec 11 2026): read back, then send to feedback@floqmedia.com on "yes".
    let feedbackTurn = null;
    if (!goodbyeKind) {
      try {
        feedbackTurn = await feedbackDecide({uid, userPrompt, uiLanguage, history});
      } catch (error) {
        console.warn("BOT DEE feedback state failed", error?.message || error);
      }
    }
    const knowledgeAsk = goodbyeKind || feedbackTurn ? null : knowledgeCore.classifyAsk(userPrompt);
    // Release 2 C: "remember my friend Amara" / "forget Amara" / "who do you remember" (ADR 0010).
    const nameAsk = goodbyeKind || feedbackTurn || knowledgeAsk ? null : require("./botdee-name-consent-core").classifyAsk(userPrompt);
    // BOT DEE Skills (ADR 0012): approved knowledge about a company, service or partner offer.
    let skillHit = null;
    if (!goodbyeKind && !feedbackTurn && !knowledgeAsk && !nameAsk) {
      try {
        const skillsFns = require("./botdee-skills-functions");
        skillHit = require("./botdee-skills-core").matchSkill(userPrompt, await skillsFns.loadLiveSkills(db));
      } catch (error) {
        console.warn("BOT DEE skill match failed", error?.message || error);
      }
    }
    let persistedConversationId = "";
    if (settings.durableThreads) {
      try {
        const persistedUser = await threads.persistUserTurn(uid, settings, storedUserText, {
          receivedAtMs,
          consent,
          conversationId: request.data?.conversationId,
          // BOT DEE Voice beta: the browser marks turns that came from Gemini Live (ask_botdee).
          channel: request.data?.inputChannel === "voice" ? "voice" : "",
          quiet: request.data?.quiet === true
        });
        if (persistedUser && persistedUser.conversationId) {
          persistedConversationId = persistedUser.conversationId;
        }
      } catch (err) {
        console.warn("BOT DEE persist user failed", err?.message || err);
        throw new HttpsError("unavailable", "BOT DEE could not save that message. Try again.");
      }
    } else {
      try {
        await threads.markHasUsedBotDee(uid, receivedAtMs);
      } catch (err) {
        console.warn("BOT DEE mark used failed", err?.message || err);
      }
    }
    const intentCore = require("./botdee-session-intent");
    const turnWorkflow = intentCore.classifySessionWorkflow(userPrompt);
    const sessionWorkflow = intentCore.mergeWorkflow(stored.sessionWorkflow, turnWorkflow);
    try {
      await threads.persistSessionWorkflow(uid, sessionWorkflow, receivedAtMs);
    } catch (err) {
      console.warn("BOT DEE persist session workflow failed", err?.message || err);
    }
    stored.sessionWorkflow = sessionWorkflow;
    let outcome;
    let entityDiag = null;
    if (offerDeclined) {
      outcome = {
        reply: offerFirst.DECLINED_REPLY,
        replyKey: "botdee.offer.declined",
        results: [],
        provider: "local-offer-first",
        model: "offer-declined",
        toolRounds: 0,
        uiLanguage,
        smartViews: [],
        sessionWorkflow,
        geminiOnView: false
      };
    }
    const roomDeclined = Array.isArray(request.data?.roomSmartViewDeclined)
      ? request.data.roomSmartViewDeclined.map(value => String(value || "").slice(0, 80)).filter(Boolean).slice(0, 24)
      : [];
    const roomLive = require("./botdee-room-live");
    const roomMod = require("./botdee-room-smartview");
    const roomConversationId = String(
      persistedConversationId || request.data?.conversationId || stored.currentConversationId || ""
    ).trim();
    const joinToken = String(request.data?.joinToken || request.data?.inviteToken || "").trim();
    const joinRoomId = String(request.data?.roomId || "").trim();
    if (
      stored.joinedRoomId
      && stored.joinedRoomConversationId
      && roomConversationId
      && stored.joinedRoomConversationId !== roomConversationId
      && !joinToken
      && stored.joinedRoomId !== joinRoomId
    ) {
      try { await threads.persistJoinedRoomId(uid, null); } catch (_) {}
      stored.joinedRoomId = "";
      stored.joinedRoomConversationId = "";
    }
    if (stored.joinedRoomId) {
      try {
        const liveRoom = await roomLive.loadRoom(stored.joinedRoomId);
        const sessionCore = require("./botdee-session-core");
        if (!liveRoom || !sessionCore.roomIsInviteable(liveRoom) || !roomLive.memberOf(liveRoom, uid)) {
          await threads.persistJoinedRoomId(uid, null);
          stored.joinedRoomId = "";
          stored.joinedRoomConversationId = "";
        }
      } catch (error) {
        console.warn("BOT DEE room load failed", error?.message || error);
      }
    }
    if (joinToken || joinRoomId) {
      try {
        await audit.assertFeatureAccess(request.auth, "mingl", request);
        const sessionStore = require("./botdee-session-store");
        const joined = await sessionStore.attachSession({
          uid,
          token: joinToken,
          roomId: joinRoomId,
          conversationId: roomConversationId,
          actorEmail: request.auth?.token?.email || "",
          actorRole: "patron"
        });
        if (joined.ok) {
          stored.joinedRoomId = joined.room.roomId;
          stored.joinedRoomConversationId = roomConversationId;
          const names = (joined.members || []).map(row => row.displayName || row.handle).filter(Boolean);
          const view = roomMod.buildRoomSmartView({
            utterance: userPrompt,
            hasActiveRoom: true,
            participantCount: names.length || joined.room.participantCount || 1,
            joinHref: ""
          });
          view.hasActiveRoom = true;
          view.roomsLive = true;
          view.lifecycle = joined.waiting ? "scheduled" : "active";
          view.joinHref = "";
          view.participantCount = names.length || joined.room.participantCount;
          view.roomId = joined.room.roomId;
          view.status = joined.room.status;
          view.scheduledStartMs = joined.room.scheduledStartMs;
          view.scheduledTimeZone = joined.room.scheduledTimeZone;
          view.scheduledLabel = joined.room.scheduledLabel;
          view.viewerIsHost = joined.room.hostUid === uid;
          view.members = joined.members || [];
          view.turns = joined.turns || [];
          view.needsConfirmation = false;
          outcome = {
            reply: joined.waiting
              ? "You're in this BOT DEE session. Tap Join Now on this Room SMARTview to open the group chat. Joining does not charge anyone."
              : (names.length
                ? `You're in this BOT DEE session with ${names.join(", ")}. Joining does not charge anyone. Shared tab needs a separate opt-in.`
                : "You're in this BOT DEE session with your Mingl friends. Joining does not charge anyone. Shared tab needs a separate opt-in."),
            results: [],
            provider: "local-room-smartview",
            model: "roomJoin",
            toolRounds: 0,
            uiLanguage,
            smartViews: [view],
            members: joined.members || [],
            turns: joined.turns || [],
            replyKey: joined.waiting ? "botdee.rs.joinedWaiting" : "botdee.rs.joined",
            geminiOnView: false
          };
        } else {
          outcome = joinFailureOutcome(joined.error, uiLanguage);
        }
      } catch (error) {
        console.warn("BOT DEE room join failed", error?.message || error);
        outcome = joinFailureOutcome("not_found", uiLanguage);
      }
    }
    // "People who like Afro Beats": answered only from patrons who opted in (ADR 0036), before any model call.
    const musicAsk = outcome || goodbyeKind || feedbackTurn
      ? null
      : require("./botdee-music-discovery-core").classifyMusicPeopleAsk(userPrompt);
    if (musicAsk) {
      const found = await peopleCards.attachMusicPeople({genre: musicAsk.genre, viewerUid: uid, uiLanguage, request});
      outcome = {
        ...found,
        results: [],
        provider: "local-music-optin",
        model: "musicPeople",
        toolRounds: 0,
        uiLanguage,
        skipPlaceAttach: true,
        geminiOnView: false
      };
    }
    const parserRouter = require("./botdee-parser-router");
    let parserForceRoom = false;
    let parserForceVip = false;
    let parserForceShout = false;
    // ADR 0047: the answer to "Do you mean January 7, 2027?" belongs to the feature that asked; no model call.
    const dateMod = require("./botdee-dates");
    const dateOpts = {history, nowMs: receivedAtMs, lang: bot.normalizeUiLanguage(uiLanguage)};
    const vipDateTurn = !outcome && !!dateMod.answer(userPrompt, stored.headlessVipDraft?.dateAsk, dateOpts);
    const dateTurn = vipDateTurn || (!outcome && !!(
      dateMod.answer(userPrompt, stored.reservationRoomDraft?.dateAsk, dateOpts)
      || dateMod.answer(userPrompt, stored.headlessDoorDraft?.dateAsk, dateOpts)
    ));
    if (vipDateTurn) parserForceVip = true;
  if (!outcome && !dateTurn) {
    const placeToolsParser = require("./bot-dee-tools");
    try {
      await placeToolsParser.primeCityCatalog();
    } catch (error) {
      console.warn("BOT DEE city catalog prime failed (parser-first)", error?.message || error);
    }
    try {
      const parserPlan = await parserRouter.planParserRoute({
        settings, apiKey, userPrompt, history, uiLanguage, localPeople: {intent: "none"}, skip: false
      });
      if (parserPlan && parserPlan.execute) {
        const parserResult = await parserRouter.executeParserPlan(parserPlan, {
          apiKey,
          role,
          history,
          userPrompt,
          session,
          uiLanguage,
          allowedFeatures,
          personalization,
          modelContext,
          sessionWorkflow,
          request,
          uid,
          placeTools: placeToolsParser,
          runGeminiSession,
          localSession,
          reservationDraft: stored.reservationRoomDraft || null,
          history,
          localSessionOpts: {
            active, uiLanguage, allowedFeatures, featureFlags, personalization,
            roomSmartViewDeclined: roomDeclined, functionsReachable: true, geminiConfigured: !!apiKey, history
          }
        });
        if (parserResult.kind === "reservation") {
          outcome = null;
        } else if (parserResult.kind === "outcome") {
          outcome = parserResult.outcome;
        } else if (parserResult.kind === "force" && parserResult.flags) {
          parserForceRoom = !!parserResult.flags.parserForceRoom;
          parserForceVip = !!parserResult.flags.parserForceVip;
          parserForceShout = !!parserResult.flags.parserForceShout;
        }
      }
    } catch (error) {
      console.warn("BOT DEE parser-first failed; local routing kept", error?.message || error);
    }
  }
    const reservMod = require("./botdee-reservation-room");
    const previousResDraft = stored.reservationRoomDraft || null;
    const reservationAttached = reservMod.buildReservationRoomSession(userPrompt, {
      workflow: turnWorkflow,
      previousDraft: previousResDraft,
      history,
      lang: dateOpts.lang,
      nowMs: receivedAtMs
    });
    const reservationRoomAsk = reservMod.isReservationRoomUtterance(userPrompt, {workflow: turnWorkflow});
    if (outcome && reservMod.shouldOpenReservationSession(userPrompt, {workflow: turnWorkflow, previousDraft: previousResDraft, ...dateOpts})) {
      const alreadyRoom = Array.isArray(outcome.smartViews)
        && outcome.smartViews.some(row => row && row.kind === "botDeeReservationRoom");
      if (!alreadyRoom) outcome = null;
    }
    const skipPlaceForReservation = !!(
      (reservationAttached.handled && reservationAttached.skipPlaceAttach)
      || (previousResDraft && (previousResDraft.roomOpen || previousResDraft.bookingMode))
    );
    const roomAttached = reservationRoomAsk
      ? {handled: false, classified: {}}
      : (parserForceRoom || !outcome)
        ? roomMod.buildRoomSession(userPrompt, {
          hasActiveRoom: !!stored.joinedRoomId,
          declinedKeys: roomDeclined,
          roomId: stored.joinedRoomId || ""
        })
        : {handled: false, classified: {}};
    const headlessShout = require("./headless-shoutout-core");
    let previousShoutDraft = headlessShout.freshDraft(stored.headlessShoutOutDraft, stored.headlessShoutOutDraftAtMs, Date.now());
    if (stored.headlessShoutOutDraft && !previousShoutDraft) {
      try { await threads.persistHeadlessShoutOutDraft(uid, null); } catch (_) {}
    }
    if (previousShoutDraft) {
      const cleanedDraft = headlessShout.reclaimTemplateNamedClub(previousShoutDraft);
      if (cleanedDraft.clubQuery !== (previousShoutDraft.clubQuery || "")) {
        previousShoutDraft = cleanedDraft;
        try { await threads.persistHeadlessShoutOutDraft(uid, cleanedDraft); } catch (_) {}
      } else {
        previousShoutDraft = cleanedDraft;
      }
    }
    let previousShoutRow = null;
    if (previousShoutDraft) {
      try {
        previousShoutRow = await require("./bot-dee-tools").loadTemplateCollectableRow(previousShoutDraft.templateId);
      } catch (_) {
        previousShoutRow = null;
      }
    }
    const chatLike = bot.isGreetingPrompt(userPrompt)
      || bot.isIdentityPrompt(userPrompt)
      || bot.isHelpPrompt(userPrompt)
      || bot.isVersionPrompt(userPrompt)
      || bot.isPrivacyPrompt(userPrompt)
      || bot.isPrivilegeAskPrompt(userPrompt)
      || bot.isFeaturesSmartViewPrompt(userPrompt)
      || bot.isMoodPrompt(userPrompt)
      || !!require("./botdee-seasonal-core").seasonalGreeting(userPrompt);
    const generalQuestion = headlessShout.looksLikeQuestion(userPrompt);
    const shoutFollowUp = !!(previousShoutDraft
      && !dateTurn
      && !chatLike
      && headlessShout.isInteractiveFollowUp(userPrompt, previousShoutDraft, previousShoutRow));
    const placeQuoted = intentCore.isBotPlaceSelfQuote(userPrompt);
    const shoutExecute = parserForceShout || (!placeQuoted && !chatLike && (
      bot.isShoutOutExecutePrompt(userPrompt)
      || shoutFollowUp
      || headlessShout.isListTemplatesPrompt(userPrompt)
    ));
    const previousVipDraft = stored.headlessVipDraft || null;
    const vipFollowUp = !!(previousVipDraft
      && !chatLike
      && require("./headless-vip-core").isInteractiveFollowUp(userPrompt, previousVipDraft, dateOpts));
    const roomClassified = roomAttached.classified || {};
    const roomTakesPriority = !!(roomAttached.handled && (
      roomClassified.level === "explicit"
      || roomClassified.route === "setup"
      || roomClassified.route === "confirm"
      || roomClassified.route === "command"
      || roomClassified.command === "invite"
    ));
    const askIntentNow = !!(turnWorkflow.placeWithoutProduct && !turnWorkflow.productClear
      && !(sessionWorkflow.intents || []).includes("reserve")
      && !(sessionWorkflow.intents || []).includes("shoutout"));
    const talkNow = !!turnWorkflow.talkOnly;
    const headlessVipMod = require("./headless-vip-core");
    const vipExecute = !reservationRoomAsk && !reservationAttached.handled && (
      parserForceVip || (!placeQuoted && !chatLike && !roomTakesPriority && !talkNow && !askIntentNow && (
        bot.isVipExecutePrompt(userPrompt)
        || vipFollowUp
        || (
          !generalQuestion
          && (sessionWorkflow.intents || []).includes("reserve")
          && headlessVipMod.resolveClubQuery(userPrompt)
        )
      ))
    );
    let venueAttached = null;
    const collabUtterance = stored.joinedRoomId ? parseCollabUtterance(userPrompt) : null;
    // s3.6.001 (ADR 0034): the VIP Door Pass conversation answers first, so "tomorrow" or "4" reach it.
    const door = require("./botdee-door-pass");
    if (!outcome && !reservationAttached.handled && (stored.headlessDoorDraft || door.isDoorPassAsk(userPrompt))) {
      let turn;
      try {
        const tools = require("./bot-dee-tools");
        turn = await door.run(userPrompt, {
          draft: stored.headlessDoorDraft, remember: !!stored.durable, history, lang: dateOpts.lang,
          auth: session.request.auth, returnBase: session?.request?.data?.returnBase,
          resolveClub: tools.resolveClubLocationId,
          venueInfo: async id => {
            const club = (await db.collection("clubLocations").doc(id).get()).data() || {};
            return {name: club.locationName || club.name || id, ...await require("./passes-extra").doorPrice(db, id)};
          },
          checkout: req => require("./commerce-functions").__checkoutHelpers.runCreateFloqrCheckoutSession({...session.request, data: req.data})
        });
      } catch (error) {
        console.warn("BOT DEE door pass failed", error?.message || error);
        turn = {handled: true, reply: error?.message || "The VIP Door Pass could not be prepared.", results: [], draft: stored.headlessDoorDraft};
      }
      if (stored.durable) {
        try { await require("./bot-dee-thread").persistHeadlessDoorDraft(uid, turn.draft); } catch (_) {}
      }
      if (turn.handled) {
        outcome = {...vipSmartOutcome(turn.reply, uiLanguage, {...(turn.date || {}), model: "headless-door-pass", toolRounds: 0, results: turn.results}), skipPlaceAttach: true};
      }
    }
    if (!outcome && collabUtterance) {
      try {
        outcome = await handleCollabUtterance(uid, stored.joinedRoomId, collabUtterance, uiLanguage);
      } catch (error) {
        console.warn("BOT DEE room collab utterance failed", error?.message || error);
      }
    }
    let peopleAttached = null;
    let ambiguousPlaceAttached = null;
    const placeTools = require("./bot-dee-tools");
    let peopleIntent = {intent: "none", needle: "", self: false};
    let skipPlaceSearch = false;
    let allowHistoryPlace = false;
    let placeClassified = {intent: "none", needle: "", tokens: [], placeTokens: [], cuisineTokens: [], leftoverTokens: []};
    let attachPlaceWithRoom = false;
    let placeQuery = "";
    let peopleQueryOverride = "";
    if (!outcome) {
    try {
      await placeTools.primeCityCatalog();
    } catch (error) {
      console.warn("BOT DEE city catalog prime failed", error?.message || error);
    }
    peopleIntent = peopleCards.classifyPeopleSearchIntent(userPrompt);
    skipPlaceSearch = placeTools.skipPlaceSearchPrompt(userPrompt);
    allowHistoryPlace = !!(vipFollowUp
      || (previousVipDraft && !chatLike && headlessVipMod.isInteractiveFollowUp(userPrompt, previousVipDraft, dateOpts))
      || placeTools.isBareVenueFollowUp(userPrompt));
    placeClassified = skipPlaceSearch
      ? {intent: "none", needle: "", tokens: [], placeTokens: [], cuisineTokens: [], leftoverTokens: []}
      : placeTools.classifyPlaceSearchFromConversation(userPrompt, history, {allowHistoryPlace});
    attachPlaceWithRoom = placeTools.placeSearchAlongsideRoom(placeClassified);
    placeQuery = placeTools.placeAttachQuery(placeClassified, userPrompt);
    if (talkNow) {
      outcome = {
        reply: intentCore.talkJoke(),
        results: [],
        provider: "local-session-intent",
        model: "session-talk",
        toolRounds: 0,
        uiLanguage,
        smartViews: [],
        sessionWorkflow,
        geminiOnView: false
      };
    }
    if (askIntentNow) {
      const views = await placeTools.stampPublishedPlaceViews(
        placeTools.destinationPlaceViews(placeQuery, null, sessionWorkflow),
        sessionWorkflow
      );
      const addressName = String(
        personalization && (personalization.preferredAddressName || personalization.profileFirstName) || ""
      ).trim();
      const shownCity = (views.find(v => v && v.kind === "travel") || {}).title || "";
      const ask = intentCore.askIntentMeta(sessionWorkflow, {name: addressName, lang: uiLanguage, place: shownCity});
      outcome = {
        reply: ask.reply,
        replyKey: ask.replyKey,
        replyVars: ask.replyVars,
        replyAfterCards: true,
        results: [],
        provider: "local-session-intent",
        model: "session-place-intent",
        toolRounds: 0,
        uiLanguage,
        smartViews: views,
        sessionWorkflow,
        geminiOnView: false
      };
    }
    // s3.6.074 (Issue 15): a typed name is searched in what FLOQR knows (public venues, eligible people) before
    // Gemini answers; one match asks "Want to see the SMARTview card for X?", several ask which one.
    // Counts and flags only (no typed text, no names of people): shown to the owner when the chat is opened with ?diag=1.
    entityDiag = {
      ran: false, outcomeSet: !!outcome, offerAccepted: !!offerAccepted, shoutExecute: !!shoutExecute,
      vipExecute: !!vipExecute, roomHandled: !!roomAttached.handled, chatLike: !!chatLike
    };
    if (!outcome && !offerAccepted && !shoutExecute && !vipExecute && !roomAttached.handled && !chatLike) {
      try {
        const entityMod = require("./botdee-entity-lookup");
        const needle = entityMod.extractNameNeedle(userPrompt);
        const cityWord = needle && placeTools.classifyPlaceSearchIntent(userPrompt).placeTokens.length > 0;
        entityDiag.ran = true;
        entityDiag.needleWords = needle ? needle.split(" ").length : 0;
        entityDiag.cityWord = !!cityWord;
        entityDiag.peopleIntent = String(peopleIntent.intent || "");
        if (needle && !cityWord && peopleIntent.intent !== "place_ambiguous") {
          const found = [];
          const clubRows = await placeTools.scanPublicClubRows();
          const clubMatches = entityMod.matchClubs(clubRows, needle, placeTools.isClubPublic);
          clubMatches.forEach(row => found.push(row));
          entityDiag.clubRows = clubRows.length;
          entityDiag.clubMatches = clubMatches.length;
          entityDiag.clubMatchIds = clubMatches.slice(0, 3).map(row => String(row.id || "").slice(0, 60));
          if (uid) {
            const peopleViews = await peopleCards.probeEligiblePeopleViews({needle, viewerUid: uid, uiLanguage, request, limit: 4});
            (peopleViews || []).forEach(view => {
              const name = String((view && (view.title || view.displayName)) || "").trim();
              const id = String((view && (view.subjectUid || view.uid || view.id)) || name);
              if (name) found.push({kind: "person", id, name, score: 1});
            });
          }
          const decision = entityMod.decide(found);
          entityDiag.found = found.length;
          entityDiag.decision = decision.kind;
          if (decision.kind === "offer") {
            const name = decision.match.name;
            outcome = {
              reply: offerFirst.entityOfferReply(name),
              replyKey: "botdee.offer.entity",
              replyVars: {name},
              results: [],
              provider: "local-entity-offer",
              model: "entity-offer",
              toolRounds: 0,
              uiLanguage,
              smartViews: [],
              sessionWorkflow,
              geminiOnView: false,
              offer: {kind: "place", place: name, entity: true}
            };
          } else if (decision.kind === "choose") {
            outcome = {
              reply: entityMod.chooseReply(needle, decision.matches),
              results: [],
              provider: "local-entity-offer",
              model: "entity-choose",
              toolRounds: 0,
              uiLanguage,
              smartViews: [],
              sessionWorkflow,
              geminiOnView: false
            };
          }
        }
      } catch (error) {
        if (entityDiag) entityDiag.error = String(error?.code || error?.name || "error").slice(0, 40);
        console.warn("BOT DEE entity lookup failed", error?.message || error);
      }
    }
    // s3.3.098: ambiguous city-or-person runs FIRST and blocks the full-card venue attach.
    if (!skipPlaceSearch && !shoutExecute && !vipExecute && !roomAttached.handled
      && peopleIntent.intent === "place_ambiguous") {
      try {
        ambiguousPlaceAttached = await placeTools.attachAmbiguousPlaceResponse({
          query: userPrompt,
          needle: peopleIntent.needle,
          workflow: sessionWorkflow,
          viewerUid: uid,
          uiLanguage,
          request
        });
        if (ambiguousPlaceAttached && Array.isArray(ambiguousPlaceAttached.smartViews)) {
          ambiguousPlaceAttached.smartViews = await placeTools.stampPublishedPlaceViews(
            ambiguousPlaceAttached.smartViews,
            sessionWorkflow
          );
        }
      } catch (error) {
        console.warn("BOT DEE ambiguous place attach failed", error?.message || error);
      }
    }
    if (!skipPlaceSearch && !shoutExecute && !skipPlaceForReservation
      && !(ambiguousPlaceAttached && ambiguousPlaceAttached.handled)
      && (!vipExecute || attachPlaceWithRoom) && (!roomAttached.handled || attachPlaceWithRoom)) {
      try {
        venueAttached = await placeTools.attachVenueSearch({
          query: placeQuery,
          workflow: sessionWorkflow,
          request
        });
        if (venueAttached && Array.isArray(venueAttached.smartViews)) {
          venueAttached.smartViews = await placeTools.stampPublishedPlaceViews(venueAttached.smartViews, sessionWorkflow);
        }
      } catch (error) {
        console.warn("BOT DEE venue search attach failed", error?.message || error);
      }
    }
    // s3.4.012: a reservation draft left in the thread (yesterday's VIP reserV) must not swallow an explicit
    // people lookup ("who is Lorna"). It used to skip People search and reply "could not finish".
    const explicitPeopleLookup = peopleIntent.intent === "person" || peopleIntent.intent === "self";
    if (!skipPlaceSearch && !shoutExecute && !vipExecute
      && (!skipPlaceForReservation || explicitPeopleLookup)
      && !roomAttached.handled && !(venueAttached && venueAttached.handled)
      && peopleIntent.intent !== "place_ambiguous" && !(ambiguousPlaceAttached && ambiguousPlaceAttached.handled)) {
      try {
        peopleAttached = await peopleCards.attachPeopleSearch({
          query: peopleQueryOverride || userPrompt,
          viewerUid: uid,
          uiLanguage,
          request,
          page: request.data?.peoplePage
        });
      } catch (error) {
        console.warn("BOT DEE people SMARTcard attach failed", error?.message || error);
      }
    }
    // s3.3.098 safety net: a People lookup that found nobody, whose needle MENTIONS a catalog
    // city ("Paris Hilton" with no such patron, "Paris arrondissements"), asks city-or-person
    // with a mini Place card instead of "No eligible public profile matched."
    const peopleFoundNobody = !!(peopleAttached && peopleAttached.handled
      && peopleAttached.peopleSearch && peopleAttached.peopleSearch.mode === "none");
    if (peopleFoundNobody && peopleIntent.intent === "person"
      && require("./botdee-place-needle").needleMentionsCatalogPlace(peopleIntent.needle || "")) {
      try {
        const cityNet = await placeTools.attachAmbiguousPlaceResponse({
          query: userPrompt,
          needle: peopleIntent.needle,
          workflow: sessionWorkflow,
          viewerUid: null, // People already searched and found nobody — no second probe
          uiLanguage,
          request
        });
        if (cityNet && cityNet.handled) {
          cityNet.smartViews = await placeTools.stampPublishedPlaceViews(cityNet.smartViews || [], sessionWorkflow);
          ambiguousPlaceAttached = cityNet;
          peopleAttached = null;
        }
      } catch (error) {
        console.warn("BOT DEE people→city safety net failed", error?.message || error);
      }
    }
    }
    // Founder / who-is-BOT-DEE (BOT-DEE_whoamI): before ack ("yes"), identity and people lookups ("who is Don Papi").
    const founderBase = outcome ? null : whoami.founderRoute(userPrompt, history);
    // "please" / "again" overrules the once-a-day gate (s3.5.079); a bare "again" right after the "already told" line counts too.
    const retell = outcome ? null : founderTold.retellOverride({prompt: userPrompt, history, route: founderBase});
    const founder = retell ? {kind: retell.kind} : founderBase;
    // s3.5.077: the founder story is told once per chat or day (botDeeFounderTold). Asked again: one short line.
    const told = founder ? await loadFounderTold(uid) : null;
    let founderStage = "";
    const toldAlready = !retell && founder && (founder.kind === "more" ? told.more : founder.kind === "highlights" && told.highlights);
    if (toldAlready) {
      outcome = {
        reply: founderTold.alreadyToldReply(),
        results: [],
        provider: "local-whoami",
        model: "whoami-told",
        toolRounds: 0,
        uiLanguage,
        geminiOnView: false
      };
    } else if (founder && founder.kind !== "more") {
      const after = told.highlights || told.more;
      outcome = {
        reply: founder.kind === "who" ? (after ? founderTold.whoReplyAfterTold() : whoami.whoReply()) : whoami.highlightsReply(await loadWhoami()),
        results: [],
        provider: "local-whoami",
        model: founder.kind === "who" ? "whoami-who" : "whoami-highlights",
        toolRounds: 0,
        uiLanguage,
        geminiOnView: false
      };
      if (founder.kind !== "who") founderStage = "highlights";
    } else if (founder && !apiKey) {
      founderStage = "more";
      outcome = {
        reply: whoami.moreFallbackReply(await loadWhoami()),
        results: [],
        provider: "local-whoami",
        model: "whoami-more",
        toolRounds: 0,
        uiLanguage,
        geminiOnView: false
      };
    } else if (founder) {
      founderStage = "more";
      try {
        outcome = await runGeminiSession({
          apiKey, role, history, userPrompt, session, uiLanguage, allowedFeatures, personalization, modelContext,
          routingHints: {whoamiMore: true},
          localNow
        });
      } catch (error) {
        console.warn("BOT DEE whoami more failed", error?.message || error);
        outcome = {
          reply: whoami.moreFallbackReply(await loadWhoami()),
          results: [],
          provider: "local-whoami",
          model: "whoami-more",
          toolRounds: 0,
          uiLanguage,
          geminiOnView: false
        };
      }
    }
    if (founderStage) await markFounderTold(uid, founderStage);
    // Greetings / identity stay chat-like even when Gemini is down or mis-calls search.
    if (outcome) {
      /* join already handled */
    } else if (goodbyeKind) {
      const lang = goodbyeCore.replyLang(userPrompt, uiLanguage);
      outcome = {
        reply: goodbyeCore.goodbyeReply({
          lang,
          name: personalization?.preferredAddressName || personalization?.profileFirstName || "",
          voice: voiceTurn,
          pick: Math.floor(Date.now() / 1000)
        }),
        results: [],
        smartViews: [],
        provider: "local-chitchat",
        model: `goodbye-${goodbyeKind}`,
        toolRounds: 0,
        uiLanguage,
        skipPlaceAttach: true,
        voiceAction: voiceTurn ? {type: "close", afterMs: goodbyeCore.CLOSE_AFTER_MS} : null
      };
    } else if (feedbackTurn) {
      outcome = await feedbackOutcome({turn: feedbackTurn, uid, uiLanguage, voiceTurn});
    } else if (visionTurn) {
      // Camera question: BOT DEE's own brain + the frame. No People lookup from a picture (owner rule).
      try {
        outcome = await runGeminiSession({
          apiKey, role, history, userPrompt, session, uiLanguage, allowedFeatures, personalization, modelContext,
          routingHints: {blockProfileLookup: true},
          visionFrame,
          localNow
        });
      } catch (error) {
        console.warn("BOT DEE vision turn failed", error?.message || error);
        outcome = {
          reply: visionCore.unavailableReply(uiLanguage),
          results: [],
          smartViews: [],
          provider: "gemini",
          model: "visionFallback",
          toolRounds: 0,
          uiLanguage,
          geminiOnView: false
        };
      }
      outcome.vision = true;
      outcome.skipPlaceAttach = true;
    } else if (nameAsk) {
      outcome = await nameConsentOutcome({ask: nameAsk, uid, uiLanguage});
    } else if (skillHit && require("./botdee-skills-core").skillReply(skillHit, bot.normalizeUiLanguage(uiLanguage))) {
      const answer = require("./botdee-skills-core").skillReply(skillHit, bot.normalizeUiLanguage(uiLanguage));
      outcome = {
        reply: answer.reply, results: [], smartViews: [], provider: "local-skill", model: `skill-${skillHit.id}`,
        toolRounds: 0, uiLanguage: answer.lang, skipPlaceAttach: true
      };
      await require("./botdee-skills-functions").recordSkillUsage(db, skillHit.id, {voice: !!voiceTurn});
    } else if (knowledgeAsk) {
      // s3.4.044 knowledge (owner rules Dec 11 2026): About BOT DEE, BOT DEE / FloqR features and What's New from
      // owner-approved copy in Master Admin → Knowledge; music from the founder's own public profile.
      outcome = await knowledgeOutcome({
        ask: knowledgeAsk, request, uid, userPrompt, uiLanguage, voiceTurn, receivedAtMs, role, allowedFeatures, featureFlags
      });
    } else if (shoutExecute) {
      try {
        outcome = await tryHeadlessShoutOut(
          userPrompt, session, uiLanguage, allowedFeatures, previousShoutDraft, history, previousShoutRow
        );
      } catch (error) {
        console.warn("BOT DEE headless ShoutOut failed", error?.message || error);
        outcome = null;
      }
      if (!outcome) {
        outcome = localSession(role, userPrompt, {
          active, uiLanguage, allowedFeatures, featureFlags, personalization, roomSmartViewDeclined: roomDeclined,
          functionsReachable: true,
          geminiConfigured: !!apiKey,
          history
        });
      }
    } else if (!outcome && reservationAttached.handled) {
      let views = Array.isArray(reservationAttached.smartViews) ? reservationAttached.smartViews.slice() : [];
      // s3.4.011 venue step: unsupported venue → "Sorry {name}…", unknown → spell / type it, none → 3 nearest.
      let venueStep = null;
      try {
        venueStep = await reservationVenueStep({
          reservMod,
          attached: reservationAttached,
          previousDraft: previousResDraft,
          userPrompt,
          uiLanguage,
          personalization,
          request,
          receivedAtMs
        });
      } catch (error) {
        console.warn("BOT DEE reservation venue step failed", error?.message || error);
      }
      if (venueStep && venueStep.views) views = venueStep.views;
      if (views[0] && views[0].kind === "botDeeReservationRoom") views[0] = await reservMod.enrichReservationRoomView(views[0]);
      const draft = Object.assign({}, reservationAttached.facts || {}, {
        needsBookingMode: !!reservationAttached.needsBookingMode,
        bookingMode: reservationAttached.bookingMode || ""
      }, venueStep ? venueStep.draftPatch || {} : {});
      if (venueStep && venueStep.facts) Object.assign(draft, venueStep.facts);
      try {
        await threads.persistReservationRoomDraft(uid, draft);
        await threads.persistHeadlessVipDraft(uid, reservMod.buildVipDraftFromFacts(draft));
        stored.reservationRoomDraft = draft;
      } catch (error) {
        console.warn("BOT DEE reservation room persist failed", error?.message || error);
      }
      outcome = {
        reply: venueStep && venueStep.reply ? venueStep.reply : reservationAttached.reply,
        replyKey: venueStep && venueStep.reply ? venueStep.replyKey : reservationAttached.replyKey,
        replyVars: venueStep && venueStep.reply ? null : reservationAttached.replyVars,
        results: [],
        provider: reservationAttached.provider,
        model: reservationAttached.model,
        toolRounds: 0,
        uiLanguage,
        smartViews: views,
        sessionWorkflow,
        geminiOnView: false,
        skipPlaceAttach: true
      };
      // Yes / No under "Do you mean January 7, 2027?"
      if (dateMod.isIso(draft.dateAsk) && outcome.reply.endsWith(reservMod.dateAskText(draft.dateAsk))) {
        outcome.offer = {kind: "bookingDate", date: draft.dateAsk};
      }
    } else if (vipExecute) {
      try {
        outcome = await tryHeadlessVip(
          userPrompt, session, uiLanguage, allowedFeatures, previousVipDraft, stored.joinedRoomId, history
        );
        if (outcome && stored.reservationRoomDraft) {
          outcome = await mergeReservationRoomWithVip(outcome, stored, userPrompt, receivedAtMs, uid);
        }
      } catch (error) {
        console.warn("BOT DEE headless VIP failed", error?.message || error);
        outcome = vipSmartOutcome(
          error?.message || "VIP reserV could not place that hold. Pick another table or night.",
          uiLanguage,
          {model: "headless-draft", toolRounds: 0, smartViews: []}
        );
      }
    } else if (roomAttached.handled) {
      const classified = roomAttached.classified || {};
      const confirmRoom = classified.command === "confirm" || classified.route === "confirm";
      const leaveRoom = classified.command === "leave" || classified.command === "make_private";
      const endRoom = classified.command === "end";
      const kickRoom = classified.command === "kick";
      const inviteRoom = classified.command === "invite";
      if (leaveRoom && stored.joinedRoomId) {
        try {
          const left = await roomLive.leaveRoom({uid, roomId: stored.joinedRoomId});
          const closedByHost = !!(left && left.closed);
          const members = closedByHost && Array.isArray(left.memberUids) && left.memberUids.length
            ? left.memberUids
            : [uid];
          for (const member of members) {
            try { await threads.persistJoinedRoomId(member, null); } catch (_) {}
          }
          stored.joinedRoomId = "";
          stored.joinedRoomConversationId = "";
          outcome = {
            reply: closedByHost
              ? "This Room SMARTview is closed. Private BOT DEE chat continues here."
              : "You left this Room SMARTview. Your private BOT DEE chat continues here.",
            results: [],
            provider: "local-room-smartview",
            model: closedByHost ? "roomEnd" : "roomLeave",
            toolRounds: 0,
            uiLanguage,
            smartViews: [],
            replyKey: closedByHost ? "botdee.rs.endedLive" : "botdee.rs.leftLive",
            geminiOnView: false
          };
        } catch (error) {
          console.warn("BOT DEE room leave failed", error?.message || error);
        }
      } else if (endRoom && stored.joinedRoomId) {
        try {
          const ended = await roomLive.endRoom({uid, roomId: stored.joinedRoomId});
          if (ended.ok) {
            const members = Array.isArray(ended.memberUids) && ended.memberUids.length
              ? ended.memberUids
              : [uid];
            for (const member of members) {
              try { await threads.persistJoinedRoomId(member, null); } catch (_) {}
            }
            stored.joinedRoomId = "";
            stored.joinedRoomConversationId = "";
            outcome = {
              reply: "This Room SMARTview is closed. Private BOT DEE chat continues here.",
              results: [],
              provider: "local-room-smartview",
              model: "roomEnd",
              toolRounds: 0,
              uiLanguage,
              smartViews: [],
              replyKey: "botdee.rs.endedLive",
              geminiOnView: false
            };
          } else {
            outcome = {
              reply: "Only the host can end this Room SMARTview. Say leave the room to leave without closing it.",
              results: [],
              provider: "local-room-smartview",
              model: "roomEndDenied",
              toolRounds: 0,
              uiLanguage,
              smartViews: roomAttached.smartViews || [],
              replyKey: "botdee.rs.endNeedsHost",
              geminiOnView: false
            };
          }
        } catch (error) {
          console.warn("BOT DEE room end failed", error?.message || error);
        }
      } else if (kickRoom && stored.joinedRoomId) {
        try {
          const resolved = await roomLive.resolveKickTarget({
            roomId: stored.joinedRoomId,
            needles: classified.namedNeedles
          });
          const target = resolved.hits && resolved.hits.length === 1 ? resolved.hits[0] : null;
          if (!target) {
            outcome = {
              reply: "Name the guest to remove, or use Remove on the members panel. Only the host can kick.",
              results: [],
              provider: "local-room-smartview",
              model: "roomKick",
              toolRounds: 0,
              uiLanguage,
              smartViews: roomAttached.smartViews || [],
              replyKey: "botdee.room.commandKick",
              geminiOnView: false
            };
          } else {
            const kicked = await roomLive.kickMember({
              hostUid: uid,
              roomId: stored.joinedRoomId,
              targetUid: target.uid
            });
            if (kicked && kicked.ok) {
              outcome = {
                reply: "That guest was removed from this BOT DEE session. They cannot read further room messages.",
                results: [],
                provider: "local-room-smartview",
                model: "roomKick",
                toolRounds: 0,
                uiLanguage,
                smartViews: roomAttached.smartViews || [],
                replyKey: "botdee.room.kicked",
                geminiOnView: false
              };
            } else {
              outcome = {
                reply: kicked && kicked.error === "not_host"
                  ? "Only the host can remove a guest. Kicked friends cannot read further room messages."
                  : "Could not remove that guest.",
                results: [],
                provider: "local-room-smartview",
                model: "roomKickDenied",
                toolRounds: 0,
                uiLanguage,
                smartViews: roomAttached.smartViews || [],
                replyKey: kicked && kicked.error === "not_host" ? "botdee.room.commandKick" : "botdee.room.kickFailed",
                geminiOnView: false
              };
            }
          }
        } catch (error) {
          console.warn("BOT DEE room kick failed", error?.message || error);
        }
      } else if (inviteRoom && Array.isArray(classified.namedNeedles) && classified.namedNeedles.length) {
        try {
          await audit.assertFeatureAccess(request.auth, "mingl", request);
          const sessionCore = require("./botdee-session-core");
          const sessionStore = require("./botdee-session-store");
          if (!stored.joinedRoomId) {
            const latest = await sessionStore.latestInviteableHostRoom({uid});
            if (latest && latest.id) {
              await threads.persistJoinedRoomId(uid, latest.id, roomConversationId);
              stored.joinedRoomId = latest.id;
              stored.joinedRoomConversationId = roomConversationId;
            }
          }
          if (!stored.joinedRoomId) {
            outcome = {
              reply: "Join Now or Set a schedule on Room SMARTview first, then I can invite that Mingl friend.",
              results: [],
              provider: "local-room-smartview",
              model: "roomInviteNeedsRoom",
              toolRounds: 0,
              uiLanguage,
              smartViews: roomAttached.smartViews || [],
              replyKey: "botdee.room.confirmFirst",
              geminiOnView: false
            };
          } else {
          const invited = await roomLive.inviteNamedGuests({
            uid,
            roomId: stored.joinedRoomId,
            needles: classified.namedNeedles,
            actorEmail: request.auth?.token?.email || "",
            actorRole: "patron"
          });
          const reason = invited && invited.error;
          if (invited && invited.ok) {
            outcome = {
              reply: "Invite sent to Inbox. Mingl friends only.",
              results: [],
              provider: "local-room-smartview",
              model: "roomInvite",
              toolRounds: 0,
              uiLanguage,
              smartViews: roomAttached.smartViews || [],
              replyKey: "botdee.room.invited",
              geminiOnView: false
            };
          } else if (reason === "self" || reason === "already_member" || reason === "full" || reason === "not_friend") {
            const replyKeys = {
              self: "botdee.room.self",
              already_member: "botdee.room.alreadyMember",
              full: "botdee.room.joinFull",
              not_friend: "botdee.room.notFriend"
            };
            outcome = {
              reply: sessionCore.denialMessage(reason),
              results: [],
              provider: "local-room-smartview",
              model: "roomInviteDenied",
              toolRounds: 0,
              uiLanguage,
              smartViews: roomAttached.smartViews || [],
              replyKey: replyKeys[reason],
              geminiOnView: false
            };
          } else {
            outcome = {
              reply: reason === "ambiguous"
                ? "More than one Mingl friend matches that name. Invite from Room SMARTview."
                : (sessionCore.denialMessage(reason) || "Could not send that invite."),
              results: [],
              provider: "local-room-smartview",
              model: "roomInviteDenied",
              toolRounds: 0,
              uiLanguage,
              smartViews: roomAttached.smartViews || [],
              replyKey: "botdee.room.inviteFailed",
              geminiOnView: false
            };
          }
          if (outcome && stored.joinedRoomId && Array.isArray(outcome.smartViews)) {
            outcome.smartViews.forEach(view => {
              if (view && view.kind === "botDeeRoom") view.roomId = stored.joinedRoomId;
            });
          }
          }
        } catch (error) {
          console.warn("BOT DEE room invite failed", error?.message || error);
        }
      } else if (confirmRoom) {
        try {
          await audit.assertFeatureAccess(request.auth, "mingl", request);
          let created = null;
          if (stored.joinedRoomId) {
            const rotated = await roomLive.rotateJoinToken({uid, roomId: stored.joinedRoomId});
            if (rotated.ok) created = rotated;
            else if (rotated.error === "not_host") {
              const existing = await roomLive.loadRoom(stored.joinedRoomId);
              outcome = {
                reply: "You're already in this BOT DEE session. Invite Mingl friends from the card — Confirm does not open a second room.",
                results: [],
                provider: "local-room-smartview",
                model: "roomConfirm",
                toolRounds: 0,
                uiLanguage,
                smartViews: roomAttached.smartViews || [],
                replyKey: "botdee.rs.alreadyOpen",
                geminiOnView: false
              };
              if (existing) {
                const view = (outcome.smartViews && outcome.smartViews[0]) || roomMod.buildRoomSmartView({
                  utterance: userPrompt,
                  classified,
                  hasActiveRoom: true,
                  participantCount: existing.participantCount
                });
                view.hasActiveRoom = true;
                view.roomsLive = true;
                view.lifecycle = "active";
                view.needsConfirmation = false;
                view.participantCount = existing.participantCount;
                view.roomId = existing.roomId;
                outcome.smartViews = [view];
              }
            }
          }
          if (!created && !outcome) {
            created = await roomLive.createRoom({
              hostUid: uid,
              conversationId: roomConversationId,
              title: classified.authorizedTitle || "BOT DEE group session"
            });
          }
          if (created && created.ok) {
            await threads.persistJoinedRoomId(uid, created.room.roomId, roomConversationId);
            stored.joinedRoomId = created.room.roomId;
            stored.joinedRoomConversationId = roomConversationId;
            const view = (roomAttached.smartViews && roomAttached.smartViews[0]) || roomMod.buildRoomSmartView({
              utterance: userPrompt,
              classified,
              hasActiveRoom: true,
              participantCount: created.room.participantCount || 1
            });
            view.hasActiveRoom = true;
            view.roomsLive = true;
            view.lifecycle = "active";
            view.needsConfirmation = false;
            view.joinHref = "";
            view.roomId = created.room.roomId;
            view.participantCount = created.room.participantCount;
            view.actions = {...(view.actions || {}), create: false, invite: true, end: true, tabOptIn: true, charge: false};
            outcome = {
              reply: "BOT DEE session is open. Invite Mingl friends from the card. Guests can invite too, up to host plus 7. Joining does not charge anyone.",
              results: [],
              provider: "local-room-smartview",
              model: "roomConfirm",
              toolRounds: 0,
              uiLanguage,
              smartViews: [view],
              replyKey: "botdee.room.confirmedLive",
              geminiOnView: false
            };
          }
        } catch (error) {
          console.warn("BOT DEE room confirm failed", error?.message || error);
        }
      }
      if (!outcome) {
        const placeViews = (attachPlaceWithRoom && venueAttached && venueAttached.handled)
          ? (venueAttached.smartViews || []).slice(0, 4)
          : [];
        outcome = {
          reply: roomAttached.reply,
          results: [],
          provider: roomAttached.provider,
          model: roomAttached.model,
          toolRounds: 0,
          uiLanguage,
          smartViews: [...(roomAttached.smartViews || []), ...placeViews],
          replyKey: roomAttached.replyKey,
          venueSearch: placeViews.length ? venueAttached.venueSearch : undefined,
          geminiOnView: false
        };
      }
    } else if (ambiguousPlaceAttached && ambiguousPlaceAttached.handled) {
      outcome = {
        reply: ambiguousPlaceAttached.reply,
        results: [],
        media: ambiguousPlaceAttached.media || [],
        provider: "floqr-venues",
        model: "placeAmbiguous",
        toolRounds: 0,
        uiLanguage,
        smartViews: ambiguousPlaceAttached.smartViews || [],
        replyKey: ambiguousPlaceAttached.replyKey,
        replyVars: ambiguousPlaceAttached.replyVars,
        venueSearch: ambiguousPlaceAttached.venueSearch,
        geminiOnView: false
      };
    } else if (venueAttached && venueAttached.handled) {
      outcome = {
        reply: venueAttached.reply,
        results: [],
        media: venueAttached.media || [],
        provider: "floqr-venues",
        model: "placeSearch",
        toolRounds: 0,
        uiLanguage,
        smartViews: venueAttached.smartViews || [],
        replyKey: venueAttached.replyKey,
        replyVars: venueAttached.replyVars,
        venueSearch: venueAttached.venueSearch,
        geminiOnView: false
      };
    } else if (peopleAttached && peopleAttached.handled) {
      outcome = {
        reply: peopleAttached.reply,
        results: [],
        provider: "people-smartcard",
        model: "peopleSearch",
        toolRounds: 0,
        uiLanguage,
        smartViews: peopleAttached.smartViews || [],
        peopleSearch: peopleAttached.peopleSearch,
        geminiOnView: false
      };
    } else if (peopleIntent.intent !== "none" && peopleIntent.intent !== "place_ambiguous") {
      const peopleCore = require("./botdee-smartcard-core");
      const placeNeedle = require("./botdee-place-needle");
      if (placeNeedle.needleResolvesToCatalogPlace(peopleIntent.needle || "")) {
        outcome = null;
      } else {
        outcome = {
          reply: peopleCore.fallbackReply("error"),
          results: [],
          provider: "people-smartcard",
          model: "peopleSearch",
          toolRounds: 0,
          uiLanguage,
          smartViews: [],
          peopleSearch: {
            schemaVersion: peopleCore.SCHEMA_VERSION,
            mode: "error",
            intent: peopleIntent.intent,
            geminiOnView: false,
            replyKey: peopleCore.replyKeyForMode("error")
          },
          geminiOnView: false
        };
      }
    } else if (
      bot.isPrivilegeAskPrompt(userPrompt)
      || !!require("./botdee-seasonal-core").seasonalGreeting(userPrompt)
      || bot.isAckPrompt(userPrompt)
      || bot.isMoodPrompt(userPrompt)
      || bot.isChitchatPrompt(userPrompt)
      || bot.isIdentityPrompt(userPrompt)
      || bot.isVersionPrompt(userPrompt)
      || bot.isFeaturesSmartViewPrompt(userPrompt)
      || bot.isHelpPrompt(userPrompt)
      || bot.isPrivacyPrompt(userPrompt)
    ) {
      outcome = localSession(role, userPrompt, {
        active, uiLanguage, allowedFeatures, featureFlags, personalization, roomSmartViewDeclined: roomDeclined,
        functionsReachable: true,
        geminiConfigured: !!apiKey,
        history
      });
    } else if (apiKey) {
      if (stored.joinedRoomId) {
        try {
          const roomTurns = await roomLive.loadTurns(stored.joinedRoomId, 12);
          if (roomTurns.length) {
            history = roomTurns;
            modelContext = execution.buildModelContext({
              turns: roomTurns,
              summary: "",
              memories: [],
              executions: []
            });
          }
        } catch (error) {
          console.warn("BOT DEE room turns load failed", error?.message || error);
        }
      }
      // Web answers beta: FloqR first, Gemini web search only when the FloqR session asks for it.
      // Private chat only — a Room SMARTview shares turns with friends, web answers stay off there.
      const webCore = require("./botdee-web-core");
      const webFeature = !stored.joinedRoomId
        && Array.isArray(allowedFeatures) && allowedFeatures.includes(webCore.FEATURE_KEY);
      const webHelpers = webFeature ? require("./botdee-web-functions").__webHelpers : null;
      const webSettings = webHelpers ? await webHelpers.loadWebSettings() : null;
      const webOn = !!(webSettings && webSettings.enabled === 1);
      try {
        outcome = await runGeminiSession({
          apiKey, role, history, userPrompt, session, uiLanguage, allowedFeatures, personalization, modelContext,
          routingHints: {
            ...placeTools.geminiRoutingHints(userPrompt, peopleIntent),
            declinedOffer: !!whoami.declinedFounderOffer(userPrompt, history)
          },
          webSearch: webOn,
          // Follow-ups ("how much is it?") still see the camera; the no-identify rule rides along.
          visionFrame: stored.joinedRoomId ? "" : visionFrame,
          localNow
        });
        if (outcome && outcome.webRequest) {
          const decision = webCore.decideWebFallback({
            featureAllowed: webFeature,
            settings: webSettings,
            apiKey,
            webRequested: true,
            floqrActed: outcome.webRequest.floqrActed,
            query: outcome.webRequest.query
          });
          if (decision.fallback) {
            outcome = await webHelpers.webFallbackOutcome({
              apiKey,
              uid,
              query: decision.query,
              userPrompt,
              uiLanguage,
              patronName: (personalization && (personalization.preferredAddressName || personalization.profileFirstName)) || "",
              conversationId: persistedConversationId,
              settings: webSettings,
              persist: !!settings.durableThreads,
              localNow
            });
          } else if (decision.blocked) {
            outcome = {
              reply: webCore.statusReply("blocked", uiLanguage),
              results: [],
              smartViews: [],
              provider: "gemini-web",
              model: "topicGate",
              toolRounds: outcome.toolRounds || 0,
              uiLanguage,
              geminiOnView: false
            };
          } else {
            // Gate closed (beta off / FloqR already acted): answer from FloqR search, no web.
            outcome = localSession(role, userPrompt, {
              active, uiLanguage, allowedFeatures, featureFlags, personalization, roomSmartViewDeclined: roomDeclined,
              functionsReachable: true,
              geminiConfigured: !!apiKey,
              history
            });
          }
        }
      } catch (error) {
        console.warn("BOT DEE Gemini failed; using contextualSearch fallback", error?.message || error);
        outcome = localSession(role, userPrompt, {
          active, uiLanguage, allowedFeatures, featureFlags, personalization, roomSmartViewDeclined: roomDeclined,
          functionsReachable: true,
          geminiConfigured: !!apiKey,
          history
        });
        outcome.geminiError = String(error?.message || error).slice(0, 180);
      }
    } else {
      outcome = localSession(role, userPrompt, {
        active, uiLanguage, allowedFeatures, featureFlags, personalization, roomSmartViewDeclined: roomDeclined,
        functionsReachable: true,
        geminiConfigured: false,
        history
      });
    }
    if (outcome && (outcome.skipPlaceAttach || skipPlaceForReservation)) {
      venueAttached = null;
    }
    outcome = mergePlaceSmartViews(outcome, venueAttached);
    if (outcome && Array.isArray(outcome.smartViews)) {
      if (outcome.skipPlaceAttach || skipPlaceForReservation || reservationRoomAsk) {
        outcome.smartViews = stripPlaceSmartViews(outcome.smartViews);
      } else {
        outcome.smartViews = await placeTools.stampPublishedPlaceViews(outcome.smartViews, sessionWorkflow);
      }
    }
    // s3.4.002 SMARTview minis beta: one full SMARTview OR minis per reply, never both.
    if (outcome && Array.isArray(outcome.smartViews)) {
      try {
        const miniPolicy = require("./botdee-mini-policy");
        outcome.smartViews = miniPolicy.applyMiniPolicy(outcome.smartViews, {
          enabled: Array.isArray(allowedFeatures) && allowedFeatures.includes(miniPolicy.FEATURE_KEY),
          peopleSearch: !!outcome.peopleSearch
        });
      } catch (error) {
        console.warn("BOT DEE mini policy skipped", error?.message || error);
      }
    }
    offerFirst.applyOfferFirst(outcome, {userPrompt, accepted: offerAccepted});
    outcome.sessionWorkflow = sessionWorkflow;
    // s3.3.098: keep the browser classifier on the same live city catalog as the server.
    try {
      const catalogMod = require("./botdee-city-catalog");
      const payload = catalogMod.clientPayload();
      const clientRev = Number(request.data && request.data.cityCatalogRevision);
      if (!Number.isFinite(clientRev) || clientRev !== payload.revision) outcome.cityCatalog = payload;
    } catch (_) { /* packaged client fallback */ }
    const versionCardOnly = Array.isArray(outcome.smartViews)
      && outcome.smartViews.some(row => row && row.kind === "botDeeVersion")
      && !String(outcome.reply || "").trim();
    outcome.reply = bot.sanitizeBotReply(outcome.reply, {allowEmpty: versionCardOnly});

    if (settings.durableThreads) {
      try {
        await threads.persistModelTurn(uid, settings, outcome.reply, {
          receivedAtMs,
          media: outcome.media,
          webAnswerId: outcome.webAnswerSaved ? outcome.webAnswerId : "",
          consent,
          allowEmpty: versionCardOnly,
          quiet: request.data?.quiet === true,
          conversationId: persistedConversationId
        });
        if (goodbyeKind || bot.isFarewellPrompt(userPrompt)) {
          await threads.markIdleEnded(uid, settings);
        }
      } catch (err) {
        console.warn("BOT DEE persist model failed", err?.message || err);
      }
    }
    if (stored.joinedRoomId && !isPrivateBotDeeOutcome(outcome)) {
      try {
        const sessionStore = require("./botdee-session-store");
        const allowedTurn = await sessionStore.consumeRate("turn", stored.joinedRoomId, {
          nowMs: Date.now(),
          windowMs: 60 * 1000,
          max: require("./botdee-session-core").TURN_RATE_PER_MIN
        });
        if (!allowedTurn) {
          console.warn("BOT DEE room turn rate limited", stored.joinedRoomId);
        }
        const written = allowedTurn
          ? await roomLive.appendTurn(stored.joinedRoomId, uid, "user", userPrompt)
          : {ok: false};
        if (written && written.ok && String(outcome.reply || "").trim()) {
          await roomLive.appendTurn(stored.joinedRoomId, uid, "model", outcome.reply);
        } else if (written && (written.error === "closed" || written.error === "not_found" || written.error === "not_member")) {
          await threads.persistJoinedRoomId(uid, null);
          stored.joinedRoomId = "";
          stored.joinedRoomConversationId = "";
        }
      } catch (err) {
        console.warn("BOT DEE room persist failed", err?.message || err);
      }
    }
    try {
      const alreadyVersion = Array.isArray(outcome.smartViews)
        && outcome.smartViews.some(row => row && row.kind === "botDeeVersion");
      const alreadyRoom = Array.isArray(outcome.smartViews)
        && outcome.smartViews.some(row => row && row.kind === "botDeeRoom");
      const alreadyShout = Array.isArray(outcome.smartViews)
        && outcome.smartViews.some(row => row && row.kind === "botDeeShoutOut");
      const alreadyVip = Array.isArray(outcome.smartViews)
        && outcome.smartViews.some(row => row && row.kind === "botDeeVip");
      if (
        !alreadyVersion
        && !alreadyRoom
        && !alreadyShout
        && !alreadyVip
        && !outcome.smartViews
        && /\b(smartview|smart view|research library|explain (?:my )?recommendation)\b/i.test(userPrompt)
      ) {
        outcome.smartViews = smart.mockCatalog();
      }
      if (stored.joinedRoomId && Array.isArray(outcome.smartViews)) {
        outcome.smartViews.forEach((view) => {
          if (view && view.kind === "botDeeRoom" && !view.roomId) {
            view.roomId = stored.joinedRoomId;
          }
        });
      }
      if (stored.joinedRoomId && outcome) {
        try {
          outcome = await applyRoomCollabToOutcome(uid, stored.joinedRoomId, outcome);
        } catch (err) {
          console.warn("BOT DEE room collab attach failed", err?.message || err);
        }
      }
    } catch (_) {}

    console.info(JSON.stringify({
      event: "botdee.session",
      uid,
      uiLanguage,
      provider: outcome.provider,
      durable: !!settings.durableThreads,
      results: (outcome.results || []).length,
      toolRounds: outcome.toolRounds || 0
    }));

    return {
      ok: true,
      role,
      uiLanguage,
      allowedFeatures,
      reply: outcome.reply,
      results: outcome.results || [],
      media: Array.isArray(outcome.media) ? outcome.media.slice(0, 8) : [],
      provider: outcome.provider,
      model: outcome.model,
      toolRounds: outcome.toolRounds || 0,
      durable: !!settings.durableThreads,
      threadId: coercedThreadId || bot.threadIdForUid(uid),
      conversationId: persistedConversationId,
      conversationIdleSeconds: settings.conversationIdleSeconds,
      consent,
      hasUsedBotDee: 1,
      smartViews: Array.isArray(outcome.smartViews) ? outcome.smartViews : [],
      shoutOutPreview: outcome.shoutOutPreview || "",
      peopleSearch: outcome.peopleSearch || null,
      venueSearch: outcome.venueSearch || null,
      replyKey: outcome.replyKey || outcome.peopleSearch?.replyKey || "",
      replyVars: outcome.replyVars && typeof outcome.replyVars === "object" ? outcome.replyVars : null,
      replyAfterCards: outcome.replyAfterCards === true,
      offer: outcome.offer || undefined,
      entityDiag: entityDiag || undefined,
      geminiOnView: outcome.geminiOnView === true,
      // s3.4.032: {type: "close", afterMs} on a voice goodbye — the browser ends the call after that much silence.
      voiceAction: outcome.voiceAction && outcome.voiceAction.type === "close" ? outcome.voiceAction : null,
      // Web answers beta: the inline placeholder + the same record the overlay re-renders on reopen.
      webAnswer: outcome.webAnswer && outcome.webAnswerId
        ? {...outcome.webAnswer, saved: outcome.webAnswerSaved === true}
        : null
    };
  } catch (error) {
    throw asHttps(error);
  }
});

/**
 * Master Admin — save BOT DEE conversation settings (idle pause seconds).
 * SOS2FA + reason; Functions-write only (clients read botDeeSettings/default).
 */
exports.setBotDeeSettings = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    }
    if (!isServerAdminAuth(request.auth)) {
      throw new HttpsError("permission-denied", "Master Admin only.");
    }
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError(
        "invalid-argument",
        `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`
      );
    }
    const nextIdle = bot.clampIdleSeconds(request.data?.conversationIdleSeconds);
    const ref = db.doc(BOT_DEE_SETTINGS_DOC);
    const snap = await ref.get();
    const before = bot.normalizeBotDeeSettings(snap.exists ? snap.data() : null);
    if (before.conversationIdleSeconds === nextIdle) {
      throw new HttpsError("failed-precondition", "Nothing changed — idle pause already has that value.");
    }
    const nowMs = Date.now();
    const after = {
      conversationIdleSeconds: nextIdle,
      revision: before.revision + 1,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16)
    };
    await ref.set({
      ...after,
      updatedAt: FieldValue.serverTimestamp()
    }, {merge: true});
    console.info(JSON.stringify({
      event: "botdee.settings_changed",
      actorEmail: after.updatedByEmail,
      before: {conversationIdleSeconds: before.conversationIdleSeconds},
      after: {conversationIdleSeconds: after.conversationIdleSeconds},
      reason: after.lastChangeReason
    }));
    return {ok: true, settings: bot.normalizeBotDeeSettings(after), before, after};
  } catch (error) {
    throw asHttps(error);
  }
});

/** Master Admin → Features Mgmt → BOT DEE → Personalization → Founder's Bio (botDeeKnowledge/BOT-DEE_whoamI). */
exports.getBotDeeFounderBio = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const snap = await db.collection(whoami.COLLECTION).doc(whoami.DOC_ID).get();
    const raw = snap.exists ? snap.data() || {} : null;
    const row = whoami.normalizeWhoami(raw);
    return {
      ok: true,
      bio: row.bio,
      facts: row.facts,
      isDefault: !raw,
      revision: Number(raw?.revision) || 0,
      updatedAtIso: String(raw?.updatedAtIso || ""),
      updatedByEmail: String(raw?.updatedByEmail || ""),
      limits: {maxBioChars: whoami.MAX_BIO_CHARS, maxFacts: whoami.MAX_FACTS, maxFactChars: whoami.MAX_FACT_CHARS}
    };
  } catch (error) {
    throw asHttps(error);
  }
});

const FOUNDER_BIO_ERRORS = {
  bio_too_short: "The bio needs at least 40 characters.",
  bio_too_long: `The bio can be at most ${whoami.MAX_BIO_CHARS} characters.`,
  facts_too_few: "Add at least 3 highlights, one per line.",
  facts_too_many: `Use at most ${whoami.MAX_FACTS} highlights.`,
  fact_too_long: `Each highlight can be at most ${whoami.MAX_FACT_CHARS} characters.`
};

exports.setBotDeeFounderBio = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError(
        "invalid-argument",
        `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`
      );
    }
    const checked = whoami.validateEdit({bio: request.data?.bio, facts: request.data?.facts});
    if (!checked.ok) throw new HttpsError("invalid-argument", FOUNDER_BIO_ERRORS[checked.error] || "Invalid founder bio.");
    const ref = db.collection(whoami.COLLECTION).doc(whoami.DOC_ID);
    const snap = await ref.get();
    const prev = snap.exists ? snap.data() || {} : {};
    const before = whoami.normalizeWhoami(snap.exists ? prev : null);
    if (before.bio === checked.bio && JSON.stringify(before.facts) === JSON.stringify(checked.facts)) {
      throw new HttpsError("failed-precondition", "Nothing changed.");
    }
    const nowMs = Date.now();
    const after = {
      bio: checked.bio,
      facts: checked.facts,
      revision: (Number(prev.revision) || 0) + 1,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16)
    };
    await ref.set({...after, updatedAt: FieldValue.serverTimestamp()});
    whoamiCache = {row: null, atMs: 0};
    console.info(JSON.stringify({
      event: "botdee.founder_bio_changed",
      actorEmail: after.updatedByEmail,
      revision: after.revision,
      bioChars: after.bio.length,
      facts: after.facts.length,
      reason: after.lastChangeReason
    }));
    return {ok: true, bio: after.bio, facts: after.facts, revision: after.revision, updatedAtIso: after.updatedAtIso, updatedByEmail: after.updatedByEmail};
  } catch (error) {
    throw asHttps(error);
  }
});

/** Master Admin → Features Mgmt → BOT DEE → Knowledge → Current facts (botDeeKnowledge/BOT-DEE_currentFacts). */
exports.getBotDeeCurrentFacts = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const snap = await db.collection(currentFacts.COLLECTION).doc(currentFacts.DOC_ID).get();
    const raw = snap.exists ? snap.data() || {} : null;
    const row = currentFacts.normalizeFacts(raw);
    return {
      ok: true,
      facts: row.facts,
      isDefault: row.isDefault,
      clock: currentFacts.clockLine(),
      revision: Number(raw?.revision) || 0,
      updatedAtIso: String(raw?.updatedAtIso || ""),
      updatedByEmail: String(raw?.updatedByEmail || ""),
      limits: {maxFacts: currentFacts.MAX_FACTS, maxFactChars: currentFacts.MAX_FACT_CHARS}
    };
  } catch (error) {
    throw asHttps(error);
  }
});

const CURRENT_FACTS_ERRORS = {
  facts_empty: "Add at least one fact, one per line.",
  facts_too_many: `Use at most ${currentFacts.MAX_FACTS} facts.`,
  fact_too_long: `Each fact can be at most ${currentFacts.MAX_FACT_CHARS} characters.`,
  fact_date_invalid: "A date in [as of YYYY-MM-DD] or [expires YYYY-MM-DD] must be a real day and sit at the very end of the line.",
  fact_expiry_before_check: "A fact cannot expire on or before the day it was checked."
};

exports.setBotDeeCurrentFacts = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError(
        "invalid-argument",
        `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`
      );
    }
    const checked = currentFacts.validateEdit(request.data?.facts);
    if (!checked.ok) throw new HttpsError("invalid-argument", CURRENT_FACTS_ERRORS[checked.error] || "Invalid facts.");
    const ref = db.collection(currentFacts.COLLECTION).doc(currentFacts.DOC_ID);
    const snap = await ref.get();
    const prev = snap.exists ? snap.data() || {} : {};
    const before = currentFacts.normalizeFacts(snap.exists ? prev : null);
    if (!before.isDefault && JSON.stringify(before.facts) === JSON.stringify(checked.facts)) {
      throw new HttpsError("failed-precondition", "Nothing changed.");
    }
    const nowMs = Date.now();
    const after = {
      facts: checked.facts,
      revision: (Number(prev.revision) || 0) + 1,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16)
    };
    await ref.set({...after, updatedAt: FieldValue.serverTimestamp()});
    currentFactsStore.reset();
    console.info(JSON.stringify({
      event: "botdee.current_facts_changed",
      actorEmail: after.updatedByEmail,
      revision: after.revision,
      facts: after.facts.length,
      reason: after.lastChangeReason
    }));
    return {ok: true, facts: after.facts, revision: after.revision, updatedAtIso: after.updatedAtIso, updatedByEmail: after.updatedByEmail};
  } catch (error) {
    throw asHttps(error);
  }
});

// s3.6.026: owner-only grounding check. Runs the fixed question set (botdee-grounding-questions.json) against Gemini with the
// server's own key, using the owner's saved facts for questions that carry none. Read-only: nothing is stored, no answer or
// question is logged (only the event name and counts), and the result goes back to the Master Admin who asked. One run at a
// time per server copy. No pause between runs (owner decision, 28 Dec 2026).
let groundingCheckBusy = false;

exports.runBotDeeGroundingCheck = onCall({region: "us-central1", timeoutSeconds: 300, memory: "512MiB", secrets: [GEMINI_API_KEY]}, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    await assertSos2faSession(request);
    if (groundingCheckBusy) throw new HttpsError("failed-precondition", "A grounding check is already running. Wait for it to finish.");
    const apiKey = geminiKey();
    if (!apiKey) throw new HttpsError("failed-precondition", "BOT DEE has no Gemini key configured.");
    const only = Array.isArray(request.data?.only) ? request.data.only.slice(0, 64).map(id => String(id).slice(0, 64)) : null;
    groundingCheckBusy = true;
    try {
      const factsRow = await loadCurrentFacts(Date.now());
      const out = await groundingCheck.runChecks({ai: new GoogleGenAI({apiKey}), liveFactsRow: factsRow, only});
      console.log("botdee.grounding_check", {ran: out.ran, passed: out.passed, notRun: out.notRun});
      return {ok: true, model: bot.TEXT_MODEL, ranAtIso: new Date().toISOString(), ...out};
    } finally {
      groundingCheckBusy = false;
    }
  } catch (error) {
    throw asHttps(error);
  }
});

/* ---- BOT DEE pronunciation (s3.4.032, owner request Dec 11 2026) ----
   How BOT DEE says names when he speaks. botDeeKnowledge/BOT-DEE_pronunciation, Functions-only.
   getBotDeePronunciation: any signed-in patron (brand words only, no personal data) — read when a call starts.
   get/setBotDeePronunciationAdmin: Master Admin, SOS2FA + reason, audit log line. */
const pronunciation = require("./botdee-pronunciation-core");
let pronunciationCache = {raw: null, atMs: 0};

async function loadPronunciationDoc(nowMs = Date.now()) {
  if (pronunciationCache.atMs && nowMs - pronunciationCache.atMs < 5 * 60 * 1000) return pronunciationCache.raw;
  const snap = await db.collection(pronunciation.COLLECTION).doc(pronunciation.DOC_ID).get();
  pronunciationCache = {raw: snap.exists ? snap.data() || {} : null, atMs: nowMs};
  return pronunciationCache.raw;
}

exports.getBotDeePronunciation = onCall(CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to talk to BOT DEE.");
    let raw = null;
    try {
      raw = await loadPronunciationDoc();
    } catch (err) {
      console.warn("BOT DEE pronunciation load failed; built-in list", err?.message || err);
    }
    return {ok: true, entries: pronunciation.entriesFromDoc(raw).filter(e => e.enabled)};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.getBotDeePronunciationAdmin = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const snap = await db.collection(pronunciation.COLLECTION).doc(pronunciation.DOC_ID).get();
    const raw = snap.exists ? snap.data() || {} : null;
    const entries = pronunciation.entriesFromDoc(raw);
    return {
      ok: true,
      entries,
      text: pronunciation.formatLines(entries),
      isDefault: !raw,
      revision: Number(raw?.revision) || 0,
      updatedAtIso: String(raw?.updatedAtIso || ""),
      updatedByEmail: String(raw?.updatedByEmail || ""),
      maxEntries: pronunciation.MAX_ENTRIES
    };
  } catch (error) {
    throw asHttps(error);
  }
});

exports.setBotDeePronunciationAdmin = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError(
        "invalid-argument",
        `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`
      );
    }
    const parsed = pronunciation.parseLines(request.data?.text);
    if (parsed.errors.length) {
      throw new HttpsError("invalid-argument", `Line ${parsed.errors.slice(0, 5).join(", ")}: write it as  Written, Other spelling = How to say it`);
    }
    if (!parsed.entries.length) throw new HttpsError("invalid-argument", "Add at least one line.");
    const ref = db.collection(pronunciation.COLLECTION).doc(pronunciation.DOC_ID);
    const snap = await ref.get();
    const prev = snap.exists ? snap.data() || {} : {};
    if (JSON.stringify(pronunciation.entriesFromDoc(snap.exists ? prev : null)) === JSON.stringify(parsed.entries)) {
      throw new HttpsError("failed-precondition", "Nothing changed.");
    }
    const nowMs = Date.now();
    const after = {
      entries: parsed.entries,
      revision: (Number(prev.revision) || 0) + 1,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16)
    };
    await ref.set({...after, updatedAt: FieldValue.serverTimestamp()});
    pronunciationCache = {raw: null, atMs: 0};
    console.info(JSON.stringify({
      event: "botdee.pronunciation_changed",
      actorEmail: after.updatedByEmail,
      revision: after.revision,
      entries: after.entries.length,
      reason: after.lastChangeReason
    }));
    return {
      ok: true,
      entries: after.entries,
      text: pronunciation.formatLines(after.entries),
      revision: after.revision,
      updatedAtIso: after.updatedAtIso,
      updatedByEmail: after.updatedByEmail
    };
  } catch (error) {
    throw asHttps(error);
  }
});

const CITY_TOKENS_COL = "botDeeCityTokens";

exports.listBotDeeCityTokens = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const city = require("./botdee-city-tokens");
    const snap = await db.collection(CITY_TOKENS_COL).limit(400).get();
    const docs = snap.docs.map(doc => ({placeId: doc.id, ...(doc.data() || {})}));
    const rows = city.mergeCatalog(docs).map(city.publicTokenRow);
    return {ok: true, langs: city.ALLOWED_LANGS, rows};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.previewBotDeeCityToken = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const city = require("./botdee-city-tokens");
    const preview = city.autocompleteAliases(request.data?.sourceToken, request.data?.sourceLang);
    if (!preview.ok) {
      const msg = preview.error === "language_required"
        ? "Pick a language. BOT DEE cannot guess which language this city name is."
        : preview.error === "protected_brand"
          ? "That word is a protected FLOQR brand — not a city token."
          : "Enter a city or place name.";
      throw new HttpsError("invalid-argument", msg);
    }
    return {ok: true, preview};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.upsertBotDeeCityToken = onCall(ADMIN_CALL_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in as Master Admin.");
    if (!isServerAdminAuth(request.auth)) throw new HttpsError("permission-denied", "Master Admin only.");
    const {email, sessionId} = await assertSos2faSession(request);
    const reason = String(request.data?.reason || "").trim();
    if (reason.length < REASON_MIN) {
      throw new HttpsError(
        "invalid-argument",
        `Enter a reason of at least ${REASON_MIN} characters. It is saved in the audit trail.`
      );
    }
    const city = require("./botdee-city-tokens");
    const sanitized = city.sanitizeWrite(request.data || {});
    if (!sanitized.ok) {
      const msg = sanitized.error === "language_required"
        ? "Pick a language. BOT DEE cannot guess which language this city name is."
        : sanitized.error === "protected_brand"
          ? "That word is a protected FLOQR brand — not a city token."
          : sanitized.error === "place_id_invalid"
            ? "Place id must be lowercase letters, numbers, and hyphens."
            : "Enter a city or place name.";
      throw new HttpsError("invalid-argument", msg);
    }
    const ref = db.collection(CITY_TOKENS_COL).doc(sanitized.row.placeId);
    const snap = await ref.get();
    const before = snap.exists ? snap.data() : null;
    const nowMs = Date.now();
    const after = {
      ...sanitized.row,
      revision: Number(before && before.revision || 0) + 1,
      updatedAtMs: nowMs,
      updatedAtIso: new Date(nowMs).toISOString(),
      updatedByUid: request.auth.uid,
      updatedByEmail: email || request.auth.token?.email || "",
      lastChangeReason: reason.slice(0, 500),
      sos2faSessionHash: String(sessionId || "").slice(0, 16)
    };
    await ref.set({...after, updatedAt: FieldValue.serverTimestamp()}, {merge: true});
    await audit.writeChainedAudit(audit.auditRecord(request, {
      eventType: "botdee.city_token_upserted",
      outcome: "success",
      targetType: "botDeeCityTokens",
      targetId: sanitized.row.placeId,
      before,
      after: {placeId: after.placeId, enabled: after.enabled, sourceLang: after.sourceLang, sourceToken: after.sourceToken},
      reason: after.lastChangeReason
    }));
    try { require("./bot-dee-tools").invalidateCityCatalog(); } catch (_) {}
    return {ok: true, row: city.publicTokenRow(city.mergeCatalog([after]).find(r => r.placeId === after.placeId) || after)};
  } catch (error) {
    throw asHttps(error);
  }
});

async function readProfileFirstName(uid) {
  if (!uid) return "";
  try {
    const snap = await db.collection("users").doc(uid).get();
    const data = snap.exists ? snap.data() : {};
    return prefs.firstNameFromDisplayName(data.displayName || data.firstName || "");
  } catch (_) {
    return "";
  }
}

const GET_THREAD_OPTS = {region: "us-central1", timeoutSeconds: 30, memory: "256MiB", maxInstances: 20};

exports.saveBotDeePersonalization = onCall(GET_THREAD_OPTS, async request => {
  try {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in to save BOT DEE settings.");
    }
    await audit.assertFeatureAccess(request.auth, "botDee", request);
    const saved = await threads.savePersonalization(request.auth.uid, request.data || {});
    if (!saved.ok) throw new HttpsError("invalid-argument", "Could not save BOT DEE settings.");
    return {ok: true, personalization: saved.personalization};
  } catch (error) {
    throw asHttps(error);
  }
});

exports.getBotDeeThread = onCall(GET_THREAD_OPTS, async request => {
  try {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in to chat with BOT DEE.");
    }
    await audit.assertFeatureAccess(request.auth, "botDee", request);
    const uid = request.auth.uid;
    const settings = await threads.loadSettings();
    if (!settings.durableThreads) {
      const hasUsedBotDee = await threads.readHasUsedBotDee(uid);
      const profileFirstName = await readProfileFirstName(uid);
      return {
        ok: true,
        durable: false,
        status: "fresh",
        threadId: bot.threadIdForUid(uid),
        turns: [],
        idleSeconds: settings.conversationIdleSeconds,
        remainingMs: settings.conversationIdleSeconds * 1000,
        consent: memory.normalizeConsent({}),
        hasUsedBotDee,
        personalization: prefs.normalizePersonalization({}, {profileFirstName}),
        profileFirstName,
        chatTitles: {},
        [prefs.LAST_USED_FIELD]: 0
      };
    }
    const state = await threads.loadThreadState(uid, settings);
    let eventTurns = [];
    let archiveTurns = [];
    const sessionReset = !!(state.sessionReset || prefs.needsSessionReset(state));
    if (!sessionReset) {
      try {
        eventTurns = await threads.loadEventHistory(uid, 12);
      } catch (_) {}
      if (!eventTurns.length && !state.turns.length && state.idleEnded && state.archiveRetained) {
        try {
          archiveTurns = await threads.loadArchiveHistory(uid, 12);
        } catch (_) {}
      }
    }
    const retrievalTurns = threads.assembleRetrievalTurns({
      docTurns: state.turns,
      events: eventTurns,
      archiveTurns,
      idleEnded: state.idleEnded,
      archiveConsent: state.archiveRetained,
      sessionReset,
      retrievalFromSeq: state.retrievalFromSeq
    });
    // What the browser gets at session start: last 5 days, at most 2,000 words (ADR 0046). BOT DEE's own context is not changed.
    const chats = require("./botdee-saved-chats");
    let savedChats = [];
    let olderChats = false;
    let recent = {turns: [], olderSeq: 0};
    try {
      ({savedChats, olderChats} = await chats.listSavedChats(db, uid));
      if (!sessionReset) recent = await chats.recentChat(db, uid, state);
    } catch (err) {
      console.warn("BOT DEE saved chats failed", err?.message || err);
    }
    const profileFirstName = await readProfileFirstName(uid);
    const currentConversationId = threads.clipConversationId(state.currentConversationId)
      || threads.conversationIdFromTurns(retrievalTurns);
    const archiveConversationId = threads.clipConversationId(state.archiveConversationId)
      || threads.conversationIdFromTurns(archiveTurns);
    if (currentConversationId) {
      recent.turns.forEach(row => {
        if (row && !row.conversationId) row.conversationId = currentConversationId;
      });
    }
    if (archiveConversationId) {
      archiveTurns.forEach(row => {
        if (row && !row.conversationId) row.conversationId = archiveConversationId;
      });
    }
    const titleSlices = {
      currentConversationId,
      archiveConversationId,
      liveConversationId: currentConversationId,
      currentTurns: retrievalTurns,
      archiveTurns
    };
    let chatTitles = threads.migrateChatTitles(state.chatTitles, titleSlices);
    if (threads.chatTitlesNeedWrite(state.chatTitles)) {
      try {
        const saved = await threads.persistChatTitles(uid, state.chatTitles, Date.now(), titleSlices);
        if (saved && saved.chatTitles) chatTitles = saved.chatTitles;
      } catch (_) {}
    }
    return {
      ok: true,
      durable: true,
      status: state.status,
      threadId: state.threadId,
      turns: recent.turns,
      olderSeq: recent.olderSeq,
      archiveTurns: archiveTurns.filter(row => (Number(row.atMs) || 0) >= Date.now() - chats.RECENT_DAYS * 86400000),
      consent: state.consent,
      hasUsedBotDee: state.hasUsedBotDee === 1 ? 1 : 0,
      conversationEpoch: state.conversationEpoch,
      currentConversationId,
      archiveConversationId,
      lastMessageAtMs: state.lastMessageAtMs,
      remainingMs: state.remainingMs,
      idleSeconds: settings.conversationIdleSeconds,
      personalization: prefs.normalizePersonalization(state.personalization, {profileFirstName}),
      profileFirstName,
      chatTitles,
      savedChats,
      olderChats,
      recentSinceMs: Date.now() - chats.RECENT_DAYS * 86400000,
      [prefs.LAST_USED_FIELD]: Number(state[prefs.LAST_USED_FIELD]) || 0
    };
  } catch (error) {
    throw asHttps(error);
  }
});

/** Clr and New chat (ADR 0046): save the caller's current chat and start a new one. Deletes nothing. */
exports.clearBotDeeChat = onCall(GET_THREAD_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to chat with BOT DEE.");
    await audit.assertFeatureAccess(request.auth, "botDee", request);
    const settings = await threads.loadSettings();
    if (!settings.durableThreads) throw new HttpsError("failed-precondition", "Chats are not being saved.");
    return await require("./botdee-saved-chats").clearChat(db, request.auth.uid, {
      nextId: request.data?.conversationId,
      FieldValue
    });
  } catch (error) {
    throw asHttps(error);
  }
});

/** "Load more" (ADR 0046): another 5 days or 2,000 words of one chat, or the names of 5 more days of saved chats. */
exports.openBotDeeSavedChat = onCall(GET_THREAD_OPTS, async request => {
  try {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to chat with BOT DEE.");
    await audit.assertFeatureAccess(request.auth, "botDee", request);
    const chats = require("./botdee-saved-chats");
    if (request.data?.list === "older") return await chats.listSavedChats(db, request.auth.uid, {beforeMs: request.data?.beforeMs || Date.now()});
    const chat = await chats.openChat(db, request.auth.uid, request.data?.chatId, request.data?.beforeSeq);
    if (!chat) throw new HttpsError("not-found", "That chat is no longer saved.");
    return chat;
  } catch (error) {
    throw asHttps(error);
  }
});

exports.renameBotDeeChat = onCall(GET_THREAD_OPTS, async request => {
  try {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in to rename a BOT DEE chat.");
    }
    await audit.assertFeatureAccess(request.auth, "botDee", request);
    const uid = request.auth.uid;
    const result = await threads.renameChat(uid, request.data?.chatId, request.data?.title, Date.now(), {
      conversationId: request.data?.conversationId
    });
    if (!result.ok) {
      if (result.error === "invalid_chat_id" || result.error === "empty_title") {
        throw new HttpsError("invalid-argument", "Enter a chat title.");
      }
      throw new HttpsError("failed-precondition", "Could not rename that chat.");
    }
    return {
      ok: true,
      chatId: result.chatId,
      title: result.title,
      chatTitles: result.chatTitles
    };
  } catch (error) {
    if (error?.code === "permission-denied") {
      throw new HttpsError("permission-denied", "You can only rename your own chats.");
    }
    throw asHttps(error);
  }
});

exports.__botDeeHelpers = {
  runGeminiSession,
  localSession,
  tryHeadlessShoutOut,
  tryHeadlessVip,
  mergePlaceSmartViews,
  syncRoomFactsFromVip,
  geminiKey,
  BOT_DEE_SETTINGS_DOC
};
