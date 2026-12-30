"use strict";
/**
 * BOT DEE offer-first for city cards (owner rule, Dec 23 2026).
 *
 * Hearing a city is not a request to see its Place SMARTview. When BOT DEE would attach a full city card
 * the patron did not ask for, it asks first ("Want to see a Place SMARTview for Atlanta?") with Yes / No,
 * thanks. The card appears only after a yes, tapped, typed or spoken, in any of the 11 languages.
 * Direct asks ("tell me about Atlanta", "show me clubs in Atlanta", "SMARTview") still get the card at once.
 *
 * No new storage: the offer is recognised from BOT DEE's own last reply in the conversation history that is
 * already kept (and already expires) with the thread.
 */

const FULL_PLACE_KINDS = new Set(["travel", "place", "botDeePlace"]);
const OFFER_RE = /^Want to see a Place SMARTview for (.{1,80})\?$/;
const ENTITY_OFFER_RE = /^Want to see the SMARTview card for (.{1,80})\?$/;

function offerReply(place) {
  return `Want to see a Place SMARTview for ${cleanPlace(place)}?`;
}

function entityOfferReply(name) {
  return `Want to see the SMARTview card for ${cleanPlace(name)}?`;
}

const DECLINED_REPLY = "No problem. Just ask whenever you want it.";

function cleanPlace(place) {
  return String(place || "").replace(/[?\n\r]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "that place";
}

/** The place BOT DEE last offered, when its most recent reply was the offer. */
function pendingOffer(history) {
  const turns = Array.isArray(history) ? history : [];
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (!turn || (turn.role !== "model" && turn.role !== "assistant")) continue;
    const said = String(turn.text || "").trim();
    const match = OFFER_RE.exec(said);
    if (match) return {place: match[1].trim()};
    const entity = ENTITY_OFFER_RE.exec(said);
    return entity ? {place: entity[1].trim(), entity: true} : null;
  }
  return null;
}

/** What the patron said back to the offer, in any of the 11 languages (also the Yes / No, thanks button labels). */
const YES = [
  "yes", "yeah", "yep", "yup", "sure", "ok", "okay", "please", "show me", "go ahead", "why not", "of course",
  "oui", "ouais", "d accord", "bien sur", "volontiers", "ja", "jawohl", "klar", "gerne", "gern", "bitte",
  "si", "sí", "sì", "si claro", "sí claro", "claro", "vale", "por favor", "dale", "jazeker", "graag", "prima", "oke",
  "да", "ага", "конечно", "хорошо", "давай", "угу", "ладно", "certo", "va bene", "sì grazie", "si grazie", "volentieri", "per favore",
  "sim", "pode", "com certeza", "por favor", "ναι", "ναί", "εντάξει", "βεβαίως", "βεβαιως", "ευχαρίστως",
  "tak", "jasne", "oczywiście", "oczywiscie", "dobrze", "proszę", "prosze",
  "نعم", "أجل", "اجل", "ايوه", "أيوه", "حسنا", "حسناً", "طبعا", "طبعاً", "تمام", "بالتأكيد"
];
const NO = [
  "no", "nope", "nah", "no thanks", "no thank you", "not now", "not really", "no need", "never mind",
  "non", "non merci", "pas maintenant", "nein", "nein danke", "nicht jetzt", "no gracias", "ahora no",
  "nee", "nee bedankt", "nee dank je", "нет", "не надо", "нет спасибо", "не сейчас", "no grazie", "non ora",
  "não", "nao", "não obrigado", "nao obrigado", "agora não", "όχι", "οχι", "όχι ευχαριστώ", "οχι ευχαριστω",
  "nie", "nie dziękuję", "nie dziekuje", "nie teraz", "لا", "لا شكرا", "لا شكراً", "لا الآن", "ليس الآن"
];

function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[’'`´]/g, " ")
    .replace(/[.,!?¡¿;:"“”«»()\-–—…،؟؛]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const YES_SET = new Set(YES.map(normalize));
const NO_SET = new Set(NO.map(normalize));
const POLITE = new Set(["thanks", "thank you", "merci", "danke", "gracias", "grazie", "obrigado", "obrigada", "bedankt", "спасибо", "dziękuję", "ευχαριστώ", "شكرا", "please", "pls"]);

function classifyAnswer(text) {
  let said = normalize(text);
  if (!said || said.length > 40) return "";
  if (YES_SET.has(said)) return "yes";
  if (NO_SET.has(said)) return "no";
  for (const polite of POLITE) {
    if (said.endsWith(` ${polite}`)) { said = said.slice(0, -polite.length - 1).trim(); break; }
  }
  if (YES_SET.has(said)) return "yes";
  if (NO_SET.has(said)) return "no";
  return "";
}

/** The patron asked for it: a card, a guide, a venue search, "tell me about…". Anything else is just a mention. */
const EXPLICIT_RE = /(smart\s*view|smartview|smart\s*card|\bcards?\b|\bshow\b|\bshow me\b|tell me about|tell me more|\bthings? to do\b|what to do|\bguide\b|\bexplore\b|\bvisit(?:ing)?\b|\bclubs?\b|\bbars?\b|\blounges?\b|\bnightclubs?\b|\bvenues?\b|\brestaurants?\b|\bdining\b|\beat\b|\bfood\b|\bevents?\b|\bnightlife\b|\bwhere (?:to|can)\b|\bmap\b)/i;

function isExplicitAsk(prompt) {
  return EXPLICIT_RE.test(String(prompt || ""));
}

/** What BOT DEE says and runs after a yes: the existing "tell me about" path, which builds the full Place card. */
function acceptedPrompt(place, entity) {
  // A named club, person or event is shown with a direct ask, so the card appears at once.
  return entity ? `Show me ${cleanPlace(place)}` : `Tell me about ${cleanPlace(place)}`;
}

function placeNameOf(view) {
  const pd = (view && view.floqrPublicData) || {};
  return cleanPlace(pd.placeFullName || (view && (view.title || view.miniLine)) || "");
}

/**
 * Last step before a reply leaves: swap an unasked full city card for the offer.
 * `accepted` = the patron just said yes to an offer. Returns true when it replaced anything.
 */
function applyOfferFirst(outcome, {userPrompt, accepted} = {}) {
  if (!outcome || accepted || isExplicitAsk(userPrompt) || !Array.isArray(outcome.smartViews)) return false;
  const full = outcome.smartViews.filter(view => view && FULL_PLACE_KINDS.has(view.kind));
  if (!full.length) return false;
  const place = placeNameOf(full[0]);
  outcome.smartViews = outcome.smartViews.filter(view => !(view && FULL_PLACE_KINDS.has(view.kind)));
  outcome.reply = offerReply(place);
  outcome.replyKey = "botdee.offer.place";
  outcome.replyVars = {place};
  outcome.replyAfterCards = false;
  outcome.geminiOnView = false;
  outcome.venueSearch = undefined;
  outcome.offer = {kind: "place", place};
  return true;
}

module.exports = {
  FULL_PLACE_KINDS, DECLINED_REPLY, offerReply, entityOfferReply, pendingOffer, classifyAnswer, isExplicitAsk, acceptedPrompt,
  applyOfferFirst, placeNameOf
};
