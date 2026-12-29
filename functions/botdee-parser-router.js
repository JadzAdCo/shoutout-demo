/* s3.3.100 — parser-first dispatch for executeBotSession (workflows unchanged). */
"use strict";

const parser = require("./botdee-intent-parser");
const peopleCards = require("./botdee-smartcard-functions");
const peopleCore = require("./botdee-smartcard-core");

async function miniPlaceFromParsed(parsed, workflow, placeTools) {
  if (!parsed) return null;
  const place = parser.resolvePlace(parsed);
  if (!place) return null;
  try {
    return await placeTools.buildMiniPlaceLinkForQuery(place.needle, workflow);
  } catch (_) {
    return null;
  }
}

async function shortPlaceGeminiIntro({apiKey, uiLanguage, destCity, placeQuery, userPrompt, runGeminiSession}) {
  const lang = uiLanguage || "en";
  const city = String(destCity || placeQuery || "").trim();
  if (!apiKey || !city || typeof runGeminiSession !== "function") return "";
  try {
    const pack = await runGeminiSession({
      apiKey,
      role: "patron",
      history: [],
      userPrompt: `In ${lang === "en" ? "English" : lang}, write at most two short sentences welcoming a patron to ${city}. `
        + `Use only these facts: it is a nightlife destination on FLOQR; a Place SMARTview card is on screen with things to do and practical details. `
        + `Do not ask questions. Patron wrote: ${String(userPrompt || "").slice(0, 120)}`,
      session: {uiLanguage: lang, allowedFeatures: ["botDee"]},
      uiLanguage: lang,
      allowedFeatures: ["botDee"],
      personalization: null,
      modelContext: null,
      routingHints: {blockProfileLookup: true, placeGuardInstruction: placeToolsPlaceGuard()}
    });
    const text = String(pack && pack.reply || "").trim();
    return text.split(/\n+/).slice(0, 2).join(" ").slice(0, 400);
  } catch (_) {
    return "";
  }
}

function placeToolsPlaceGuard() {
  try {
    return require("./bot-dee-tools").PLACE_GUARD_INSTRUCTION;
  } catch (_) {
    return "";
  }
}

function tellAboutFallback(destCity) {
  const place = String(destCity || "").trim();
  if (!place) return "";
  return `${place} is a wonderful destination. I've added a Place SMARTview with things to do and practical details — tap the card to explore.`;
}

/**
 * Run parser-first when plan.execute. Returns:
 *   {kind:'outcome', outcome} — turn complete
 *   {kind:'force', flags} — set shout/vip/room on legacy path
 *   {kind:'fallback'} — use local classifiers
 */
async function executeParserPlan(plan, ctx) {
  if (!plan || !plan.execute || !plan.resolved) return {kind: "fallback"};
  const resolved = plan.resolved;
  const dispatch = resolved.dispatch;
  const placeTools = ctx.placeTools;
  const uiLanguage = ctx.uiLanguage;
  const sessionWorkflow = ctx.sessionWorkflow;
  const request = ctx.request;
  const uid = ctx.uid;
  const userPrompt = ctx.userPrompt;
  const reserv = require("./botdee-reservation-room");
  const intentCore = require("./botdee-session-intent");
  const reserveWorkflow = ctx.sessionWorkflow || intentCore.classifySessionWorkflow(userPrompt);
  if (reserv.shouldOpenReservationSession(userPrompt, {previousDraft: ctx.reservationDraft, workflow: reserveWorkflow, history: ctx.history})) {
    return {kind: "reservation"};
  }
  if (dispatch === "vip" && (reserveWorkflow.intents || []).includes("reserve")) {
    return {kind: "fallback"};
  }

  if (dispatch === "room" || dispatch === "vip" || dispatch === "shoutout") {
    return {kind: "force", flags: {parserForceRoom: dispatch === "room", parserForceVip: dispatch === "vip", parserForceShout: dispatch === "shoutout"}};
  }

  if (dispatch === "gemini") {
    if (!ctx.apiKey || !ctx.runGeminiSession) return {kind: "fallback"};
    const peopleIntent = resolved.people || {intent: "none"};
    const hints = placeTools.geminiRoutingHints(userPrompt, peopleIntent, {chatIntent: resolved.chatIntent});
    let outcome;
    try {
      outcome = await ctx.runGeminiSession({
        apiKey: ctx.apiKey,
        role: ctx.role,
        history: ctx.history,
        userPrompt,
        session: ctx.session,
        uiLanguage,
        allowedFeatures: ctx.allowedFeatures,
        personalization: ctx.personalization,
        modelContext: ctx.modelContext,
        routingHints: hints
      });
    } catch (error) {
      if (typeof ctx.localSession === "function") {
        outcome = ctx.localSession(ctx.role, userPrompt, ctx.localSessionOpts || {});
        outcome.geminiError = String(error?.message || error).slice(0, 180);
      } else {
        return {kind: "fallback"};
      }
    }
    outcome.geminiOnView = true;
    const mini = await miniPlaceFromParsed(plan.parsed, sessionWorkflow, placeTools);
    if (mini) {
      outcome.smartViews = [...(Array.isArray(outcome.smartViews) ? outcome.smartViews : []), mini];
    }
    outcome.provider = outcome.provider || "gemini";
    outcome.model = resolved.chatIntent === "language_help" ? "languageHelp" : (outcome.model || "gemini");
    return {kind: "outcome", outcome};
  }

  if (dispatch === "ambiguous") {
    const attached = await placeTools.attachAmbiguousPlaceResponse({
      query: userPrompt,
      needle: resolved.people.needle,
      workflow: sessionWorkflow,
      viewerUid: uid,
      uiLanguage,
      request
    });
    if (!attached || !attached.handled) return {kind: "fallback"};
    attached.smartViews = await placeTools.stampPublishedPlaceViews(attached.smartViews || [], sessionWorkflow);
    return {
      kind: "outcome",
      outcome: {
        reply: attached.reply,
        results: [],
        media: attached.media || [],
        provider: "floqr-venues",
        model: "placeAmbiguous",
        toolRounds: 0,
        uiLanguage,
        smartViews: attached.smartViews || [],
        replyKey: attached.replyKey,
        replyVars: attached.replyVars,
        venueSearch: attached.venueSearch,
        geminiOnView: false
      }
    };
  }

  if (dispatch === "venue_search" || dispatch === "place_info") {
    const placeQuery = resolved.placeQuery || "";
    const venueAttached = await placeTools.attachVenueSearch({
      query: placeQuery,
      workflow: sessionWorkflow,
      request
    });
    if (!venueAttached || !venueAttached.handled) return {kind: "fallback"};
    venueAttached.smartViews = await placeTools.stampPublishedPlaceViews(venueAttached.smartViews || [], sessionWorkflow);
    const classified = venueAttached.classified || {};
    const destCity = (classified.placeTokens || []).find(Boolean) || placeQuery;
    let reply = venueAttached.reply || "";
    let replyKey = venueAttached.replyKey;
    let replyVars = venueAttached.replyVars;
    let geminiOnView = false;
    let replyAfterCards = false;
    if (dispatch === "place_info") {
      const intro = await shortPlaceGeminiIntro({
        apiKey: ctx.apiKey,
        uiLanguage,
        destCity,
        placeQuery,
        userPrompt,
        runGeminiSession: ctx.runGeminiSession
      });
      if (intro) {
        reply = intro;
        geminiOnView = true;
        replyAfterCards = true;
      } else if (!reply) {
        reply = tellAboutFallback(destCity);
        replyKey = replyKey || "botdee.place.tellAbout";
        replyVars = replyVars || {place: String(destCity || "").replace(/^\w/, c => c.toUpperCase())};
      }
    }
    return {
      kind: "outcome",
      outcome: {
        reply,
        results: [],
        media: venueAttached.media || [],
        provider: "floqr-venues",
        model: dispatch === "place_info" ? "placeSearchGeminiIntro" : "placeSearch",
        toolRounds: 0,
        uiLanguage,
        smartViews: venueAttached.smartViews || [],
        replyKey,
        replyVars,
        venueSearch: venueAttached.venueSearch,
        geminiOnView,
        replyAfterCards
      }
    };
  }

  if (dispatch === "person" || dispatch === "self") {
    const query = dispatch === "self"
      ? "Who am I?"
      : (peopleCore.canonicalPeopleLookupQuery(resolved.people) || userPrompt);
    const attached = await peopleCards.attachPeopleSearch({
      query,
      viewerUid: uid,
      uiLanguage,
      request,
      page: request?.data?.peoplePage
    });
    if (!attached || !attached.handled) return {kind: "fallback"};
    return {
      kind: "outcome",
      outcome: {
        reply: attached.reply,
        results: [],
        provider: "people-smartcard",
        model: "peopleSearch",
        toolRounds: 0,
        uiLanguage,
        smartViews: attached.smartViews || [],
        peopleSearch: attached.peopleSearch,
        geminiOnView: false
      }
    };
  }

  return {kind: "fallback"};
}

module.exports = {
  planParserRoute: parser.planParserRoute,
  executeParserPlan,
  miniPlaceFromParsed
};