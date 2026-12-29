/* Room SMARTreservation — VIP reserV mini room in BOT DEE chat.
   Reservation utterances attach only the mini room card (no Place / venue SMARTview). */
"use strict";

const intentCore = require("./botdee-session-intent");
const headless = require("./headless-vip-core");
const vipView = require("./botdee-vip-smartview");

const SCHEMA_VERSION = "floqr.botDeeReservationRoom/1";
const KIND = "botDeeReservationRoom";

const NON_RESERVATION_EXPLAINERS = [
  "tell me about group reservations",
  "tell me about group reservation",
  "what are group reservations",
  "how do group reservations work",
  "was sind gruppenreservierungen",
  "qu est ce qu une reservation de groupe",
  "que son las reservas de grupo"
];

const dates = require("./botdee-dates");

function text(value, max = 240) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function fold(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function botCore() {
  return require("./bot-dee-core");
}

function includesNonTriggerExplainer(raw) {
  const q = fold(raw);
  return NON_RESERVATION_EXPLAINERS.some(line => q.includes(fold(line)));
}

function explicitMinglRoomOnly(raw) {
  const normalized = String(raw || "").toLowerCase().replace(/\s+/g, " ");
  if (/\broom smartview\b/.test(normalized) && !/\b(?:vip|table|reserv)\b/.test(normalized)) {
    return true;
  }
  if (/^(?:start|open|create|make|launch|show)\s+(?:a\s+)?(?:group chat|room smartview)\b/.test(normalized)) {
    return !/\breserv/.test(normalized);
  }
  return false;
}

/** Booking verbs and “book a table” phrases in the 11 supported languages.
    Bare nouns (“reservation”, “reserva”, “حجز”) are not enough on their own. */
const RESERVE_ACT_ALIASES = Object.freeze([
  "book a table", "hold a table", "reserve",
  "reservieren", "tisch reserv",
  "réserver", "reserver", "reservation de table",
  "reservar", "reservar mesa", "reservar uma mesa", "resérvame", "reserva una mesa",
  "reserviere", "reservier", "buche einen tisch", "tisch buchen", "réserve", "réservez",
  "reserveer", "boek een tafel", "tafel boeken", "prenota", "prenotami", "забронируй", "зарезервир",
  "zarezerwuj", "zarezerwować", "κράτησε", "κλείσε μου τραπέζι", "κράτηση τραπεζιού",
  "prenotare", "riservare",
  "забронировать", "стол в клубе",
  "κλείσε τραπέζι",
  "zarezerwować",
  "reserveren", "tafel reserveren",
  "احجز"
]);

/** Product name alone ("VIP reserV") is not a reservation-room open. */
function hasReservationTriggerLanguage(raw) {
  const src = String(raw || "");
  const q = fold(src);
  if (!q && !String(src).trim()) return false;
  if (/^vip\s*reserv(?:ation)?s?$/.test(q)) return false;
  if (/\b(?:book|hold)\b/.test(q)) return true;
  if (/\breservations?\s+(?:for|in|at)\b/.test(q)) return true;
  if (/\b(?:reserve|reserving)\s+(?:a|an|the|my|our)\b/.test(q)) return true;
  if (/\b(?:talk|plan|discuss)\b.{0,32}\breservations?\b/.test(q)) return true;
  if (/\bdo\s+(?:a|an|my)\s+reservation\b/.test(q)) return true;
  if (/\b(?:table|booth|section|mezzanine)s?\b/.test(q) && /\b(?:at|for|on|in)\b/.test(q)) return true;
  if (/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(q)
    && /\b(?:table|vip|hold|book|reserv)/.test(q)) {
    return true;
  }
  try {
    if (require("./headless-vip-core").resolveClubQuery(src)) return true;
  } catch (_) { /* optional */ }
  const hay = intentCore.haystack(src);
  if (intentCore.hasAlias(hay, RESERVE_ACT_ALIASES)) return true;
  const places = (intentCore.classifySessionWorkflow(src).places || []);
  if (places.length && intentCore.hasAlias(hay, intentCore.ALIASES.reserve)) return true;
  return false;
}

function isReservationRoomUtterance(raw, opts) {
  const source = text(raw, 2000);
  if (!source || source.length < 3) return false;
  const bot = botCore();
  if (bot.isAckPrompt(source)) return false;
  if (bot.isGreetingPrompt(source)) return false;
  if (bot.isMoodPrompt(source)) return false;
  if (bot.isHelpPrompt(source) || bot.isPrivacyPrompt(source)) return false;
  if (/\b(?:how|help|what is|where do i|instructions?|explain|good to know)\b/i.test(source)
    && !/\b(?:vip|table|reserv)\b/i.test(source)) {
    return false;
  }
  if (includesNonTriggerExplainer(source)) return false;
  if (intentCore.isBotPlaceSelfQuote(source)) return false;
  if (explicitMinglRoomOnly(source)) return false;
  const workflow = (opts && opts.workflow) || intentCore.classifySessionWorkflow(source);
  if (!(workflow.intents || []).includes("reserve")) return false;
  return hasReservationTriggerLanguage(source);
}

function parseNamedNight(raw, nowMs = Date.now(), lang = "") {
  const read = dates.readDate(raw, {nowMs, lang});
  return !read ? "" : read.invalid ? "__invalid__" : read.iso;
}

function parseEventTime(raw) {
  const src = String(raw || "");
  const h24 = src.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (h24) {
    return {value: `${String(h24[1]).padStart(2, "0")}:${h24[2]}`, invalid: false};
  }
  const h12 = src.match(/\b(1[0-2]|0?[1-9])\s*(?::([0-5]\d))?\s*(am|pm)\b/i);
  if (h12) {
    let hour = Number(h12[1]) % 12;
    if (/pm/i.test(h12[3])) hour += 12;
    const min = h12[2] ? h12[2] : "00";
    return {value: `${String(hour).padStart(2, "0")}:${min}`, invalid: false};
  }
  if (/\b(?:noon|midday)\b/i.test(src)) return {value: "12:00", invalid: false};
  if (/\bmidnight\b/i.test(src)) return {value: "00:00", invalid: false};
  return {value: "", invalid: false};
}

function validateNightIso(iso, nowMs = Date.now()) {
  if (iso === "__invalid__") return {iso: "", invalid: true};
  if (!iso) return {iso: "", invalid: false};
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return {iso: "", invalid: true};
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) {
    return {iso: "", invalid: true};
  }
  const today = headless.tonightIso(nowMs);
  if (iso < today) return {iso, invalid: true};
  return {iso, invalid: false};
}

/* ADR 0047: BOT DEE never assumes a date. "Do you mean January 7, 2027?" comes first; no night is set until yes. */
const {longDate, askText: dateAskText, NO_TEXT: DATE_NO_TEXT} = dates;

const dateAnswer = (raw, opts = {}) => dates.answer(raw, opts.previousDraft && opts.previousDraft.dateAsk, opts);

function parseReservationFacts(raw, nowMs = Date.now(), lang = "") {
  const parsed = headless.parseVipExecute(raw, {nowMs, lang});
  const {dateAsk} = parsed;
  const nightCheck = validateNightIso(dateAsk ? "" : parseNamedNight(raw, nowMs, lang), nowMs);
  const timeParsed = parseEventTime(raw);
  const timeInvalid = /\b(?:at|@)\s*\d/.test(raw) && !timeParsed.value
    && /\b(?:am|pm|:\d{2})\b/i.test(raw);
  const places = intentCore.classifySessionWorkflow(raw).places || [];
  return {
    clubQuery: parsed.clubQuery,
    clubLocationId: parsed.clubQuery,
    venueName: parsed.clubQuery ? headless.clubDisplayName(parsed.clubQuery) : "",
    night: nightCheck.iso,
    nightInvalid: nightCheck.invalid,
    dateAsk,
    partySize: parsed.partySize,
    sectionQuery: parsed.sectionQuery,
    eventTime: timeParsed.value,
    timeInvalid: !!timeInvalid,
    cityPlaceId: places[0] || ""
  };
}

function roomTitle(facts, workflow) {
  if (facts.venueName) return facts.venueName;
  const placeId = facts.cityPlaceId || (workflow.places || [])[0] || "";
  if (placeId) return intentCore.placeLabel(placeId) || placeId;
  return "VIP reserV";
}

function roomSubtitle(facts) {
  const bits = ["Room SMARTreservation", "VIP reserV"];
  if (facts.cityPlaceId && !facts.venueName) {
    bits.push(intentCore.placeLabel(facts.cityPlaceId) || facts.cityPlaceId);
  }
  return bits.join(" · ");
}

function backgroundHints(facts, workflow) {
  const tools = require("./bot-dee-tools");
  const placeId = facts.cityPlaceId || (workflow.places || [])[0] || "";
  if (facts.clubQuery) {
    return {backgroundId: "", clubLocationId: facts.clubQuery, cityPlaceId: placeId};
  }
  let backgroundId = "";
  if (placeId) {
    try {
      backgroundId = tools.catalogBackgroundIdForPlaceId(placeId) || "";
    } catch (_) { /* catalog optional */ }
  }
  return {backgroundId, clubLocationId: "", cityPlaceId: placeId};
}

function isBookingModeReply(raw) {
  const q = fold(raw);
  if (!q) return false;
  if (/\bheadless\b/.test(q) || /\bauto(?:matic)?\b/.test(q) && /\bbook/.test(q)) return true;
  if (/\binteractive\b/.test(q) || /\bstep by step\b/.test(q) || /\bmanual\b/.test(q)) return true;
  return false;
}

function bookingModeFromReply(raw) {
  const q = fold(raw);
  if (!q) return "";
  if (/\bheadless\b/.test(q) || (/\bauto/.test(q) && /\bbook/.test(q))) return "headless";
  if (/\binteractive\b/.test(q) || /\bstep by step\b/.test(q) || /\bmanual\b/.test(q)) return "interactive";
  return "";
}

function mergeDraft(previous, facts, bookingMode) {
  const prev = previous && typeof previous === "object" ? previous : {};
  const next = parseReservationFacts(prev.source || "");
  Object.assign(next, facts);
  return {
    ...prev,
    ...facts,
    bookingMode: bookingMode || prev.bookingMode || "",
    needsBookingMode: !(bookingMode || prev.bookingMode),
    roomOpen: prev.roomOpen === true
  };
}

function buildVipDraftFromFacts(facts) {
  const draft = headless.clipInteractiveDraft({
    clubQuery: facts.clubLocationId || facts.clubQuery || "",
    night: facts.night || "",
    sectionQuery: facts.sectionQuery || "",
    partySize: facts.partySize || headless.DEFAULT_PARTY,
    sectionId: "",
    sectionLabel: ""
  });
  if (draft.clubQuery && draft.sectionQuery) {
    const match = headless.applySectionMatch(draft, draft.sectionQuery).draft;
    return match;
  }
  return draft;
}

function buildReservationRoomView(opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  const utterance = text(options.utterance, 2000);
  const workflow = options.workflow || intentCore.classifySessionWorkflow(utterance);
  const facts = options.facts || parseReservationFacts(utterance, options.nowMs);
  const hints = backgroundHints(facts, workflow);
  const title = roomTitle(facts, workflow);
  const vipDraft = buildVipDraftFromFacts(facts);
  const bookingMode = text(options.bookingMode, 24);
  const needsBookingMode = options.needsBookingMode !== false && !bookingMode;
  const vipSmart = vipView.buildVipSmartView({
    draft: vipDraft,
    venueName: facts.venueName || title,
    mode: "draft",
    surface: "reservation-room"
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: KIND,
    generatedAtIso: new Date(Number(options.nowMs) || Date.now()).toISOString(),
    title,
    subtitle: roomSubtitle(facts),
    miniLine: title,
    cityPlaceId: hints.cityPlaceId,
    clubLocationId: hints.clubLocationId,
    backgroundId: hints.backgroundId,
    backgroundUrl: text(options.backgroundUrl, 500),
    clubImageUrl: text(options.clubImageUrl, 500),
    facts: {
      night: facts.night,
      nightInvalid: !!facts.nightInvalid,
      eventTime: facts.eventTime,
      timeInvalid: !!facts.timeInvalid,
      partySize: facts.partySize || 0,
      venueName: facts.venueName || "",
      clubLocationId: facts.clubLocationId || ""
    },
    bookingMode,
    needsBookingMode,
    vip: vipSmart,
    openOnAttach: false
  };
}

function introReplyKey() {
  return "botdee.rsv.intro";
}

function introReplyText() {
  return "Here’s a Room SMARTreservation for VIP reserV. Tap the card to open the room — pick interactive or headless before booking runs.";
}

function bookingModeAskKey() {
  return "botdee.rsv.bookingModeAsk";
}

function bookingModeAskText() {
  return "Before booking runs, do you want VIP reserV interactive (you pick each step) or headless (BOT DEE books from the facts in the room)?";
}

function shouldOpenReservationSession(raw, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  if (isReservationRoomUtterance(raw, options)) return true;
  if (options.previousDraft && bookingModeFromReply(raw)) return true;
  if (dateAnswer(raw, options)) return true;
  // s3.4.011: BOT DEE asked which venue (or to spell it) — the next spelled / typed name continues the room.
  if (options.previousDraft && options.previousDraft.awaitingVenue
    && venueStep().venueTextFromTurn(raw, options.previousDraft).query) return true;
  return false;
}

function venueStep() {
  return require("./botdee-reservation-venue");
}

/** Facts for a follow-up that only names the venue: keep the night / party / time from the draft. */
function followUpFacts(venueText, previous, nowMs, lang) {
  const facts = parseReservationFacts(`at ${venueText}`, nowMs, lang);
  const prev = previous && typeof previous === "object" ? previous : {};
  if (!facts.dateAsk && !facts.night && dates.isIso(prev.dateAsk)) facts.dateAsk = prev.dateAsk;
  ["night", "partySize", "eventTime", "cityPlaceId", "sectionQuery"].forEach(key => {
    if (!facts[key] && prev[key]) facts[key] = prev[key];
  });
  return facts;
}

/** Facts after an answer to the date question: everything already given stays; only the night changes. */
function dateFacts(raw, answer, previous, nowMs, lang) {
  const said = parseReservationFacts(raw, nowMs, lang);
  const facts = {...said};
  ["clubLocationId", "venueName", "partySize", "eventTime", "cityPlaceId", "sectionQuery"].forEach(key => {
    if (!facts[key] && previous[key]) facts[key] = previous[key];
  });
  facts.clubQuery = facts.clubQuery || facts.clubLocationId || "";
  if (answer !== "date") Object.assign(facts, {night: answer === "yes" ? previous.dateAsk : "", nightInvalid: false, dateAsk: answer === "no" ? dates.OPEN : ""});
  return facts;
}

function smartBackgroundUrl(backgroundId) {
  try {
    const resolver = require("./smartvisuals-resolver");
    const urls = resolver.urlsFor({backgroundId}, resolver.loadCatalog());
    return urls && urls.backgroundUrl ? urls.backgroundUrl : "";
  } catch (_) {
    return "";
  }
}

async function enrichReservationRoomView(view, deps = {}) {
  if (!view || typeof view !== "object") return view;
  const next = Object.assign({}, view);
  if (!next.cardImageUrl && next.clubLocationId) {
    // s3.4.014: Venue Admin / Master Admin card image (venue -> default -> club main image -> logo).
    try {
      const cardImage = require("./botdee-reservation-card-image");
      const db = deps.db || require("firebase-admin").firestore();
      const [clubSnap, defSnap] = await Promise.all([
        db.collection("clubLocations").doc(next.clubLocationId).get(),
        db.collection(cardImage.DEFAULT_DOC.collection).doc(cardImage.DEFAULT_DOC.id).get()
      ]);
      const club = clubSnap && clubSnap.exists ? clubSnap.data() || {} : {};
      const def = defSnap && defSnap.exists ? defSnap.data() || {} : null;
      const picked = cardImage.resolveCardImage({
        club,
        venueSetting: club.reservationCardImage || null,
        defaultSetting: def,
        backgroundUrlFor: deps.backgroundUrlFor || smartBackgroundUrl
      });
      next.cardImageUrl = picked.url;
      next.cardImageFrom = picked.from;
      if (!next.clubImageUrl && picked.from.startsWith("auto")) next.clubImageUrl = picked.url;
    } catch (_) { /* optional */ }
  }
  if (!next.backgroundUrl && next.backgroundId) {
    try {
      const resolver = require("./smartvisuals-resolver");
      const catalog = resolver.loadCatalog();
      const urls = resolver.urlsFor({backgroundId: next.backgroundId}, catalog);
      if (urls && urls.backgroundUrl) next.backgroundUrl = urls.backgroundUrl;
    } catch (_) { /* optional */ }
  }
  // An admin choice of "none" (venue or default) resolves to an empty URL: no fallback image.
  const adminNone = (next.cardImageFrom === "venue" || next.cardImageFrom === "default") && !next.cardImageUrl;
  next.heroUrl = adminNone ? "" : text(next.cardImageUrl || next.clubImageUrl || next.backgroundUrl, 500);
  return next;
}

/** Fill what this turn did not say from the draft. A date question still open is asked again. */
function keepFacts(facts, previous) {
  ["clubLocationId", "venueName", "partySize", "eventTime", "cityPlaceId", "sectionQuery"].forEach(key => {
    if (!facts[key] && previous[key]) facts[key] = previous[key];
  });
  facts.clubQuery = facts.clubQuery || facts.clubLocationId || "";
  if (!facts.night && !facts.dateAsk) {
    Object.assign(facts, {night: previous.night || "", nightInvalid: !!previous.nightInvalid});
    if (dates.isIso(previous.dateAsk)) facts.dateAsk = previous.dateAsk;
  }
}

function buildReservationRoomSession(raw, opts = {}) {
  const options = opts && typeof opts === "object" ? opts : {};
  if (!shouldOpenReservationSession(raw, options)) {
    return {handled: false};
  }
  const workflow = options.workflow || intentCore.classifySessionWorkflow(raw);
  const previous = options.previousDraft;
  const answer = isReservationRoomUtterance(raw, options) ? "" : dateAnswer(raw, options);
  const venueTurn = answer ? {query: "", spelled: false} : venueStep().venueTextFromTurn(raw, previous);
  const followUp = !!(previous && previous.awaitingVenue && venueTurn.query && !isReservationRoomUtterance(raw, options));
  const modeFromReply = bookingModeFromReply(raw);
  // "interactive" or "headless" answers the booking question only: the club, night and party stay (s3.6.042).
  const modeOnly = !!(previous && modeFromReply && !answer && !followUp && !isReservationRoomUtterance(raw, options));
  const facts = answer ? dateFacts(raw, answer, previous, options.nowMs, options.lang)
    : followUp ? followUpFacts(venueTurn.query, previous, options.nowMs, options.lang) : parseReservationFacts(raw, options.nowMs, options.lang);
  if (modeOnly) keepFacts(facts, previous);
  facts.venueQuery = venueTurn.query;
  const bookingMode = modeFromReply || (previous && previous.bookingMode) || "";
  const draft = mergeDraft(previous, facts, bookingMode);
  const view = buildReservationRoomView({
    utterance: raw,
    workflow,
    facts,
    bookingMode,
    needsBookingMode: !bookingMode,
    backgroundUrl: options.backgroundUrl,
    clubImageUrl: options.clubImageUrl,
    nowMs: options.nowMs
  });
  const smartViews = [view];
  let replyKey = introReplyKey();
  let reply = introReplyText();
  if (view.needsBookingMode) {
    replyKey = bookingModeAskKey();
    reply = bookingModeAskText();
  } else if (modeFromReply) {
    replyKey = modeFromReply === "headless" ? "botdee.rsv.modeHeadless" : "botdee.rsv.modeInteractive";
    reply = modeFromReply === "headless"
      ? "Headless VIP reserV — I’ll book from the facts in your room. Say hold it when the table is ready."
      : "Interactive VIP reserV — pick club, night, table, and party size in the room.";
  } else if (previous && previous.needsBookingMode === false) {
    replyKey = "botdee.rsv.reopen";
    reply = "Your Room SMARTreservation is still here — tap the card to continue VIP reserV in the room.";
  }
  let replyVars = null;
  if (answer === "no") {
    ({reply, replyKey, replyVars} = dates.noReply());
  } else if (facts.dateAsk) {
    // Asked before anything else: the night has to be right first.
    ({reply, replyKey, replyVars} = dates.askReply(facts.dateAsk));
  } else if (answer && facts.night && !facts.nightInvalid) {
    replyKey = view.needsBookingMode ? "botdee.rsv.dateYesMode" : "botdee.rsv.dateYes";
    reply = `Great, ${longDate(facts.night)}. ${reply}`;
    replyVars = {date: facts.night};
  }
  return {
    handled: true,
    workflow,
    facts: draft,
    bookingMode,
    needsBookingMode: !bookingMode,
    reply,
    replyKey,
    replyVars,
    smartViews,
    provider: "local-reservation-room",
    model: "reservationRoom",
    geminiOnView: false,
    skipPlaceAttach: true,
    venueQuery: venueTurn.query,
    venueSpelled: venueTurn.spelled,
    followUp
  };
}

function clipReservationDraft(draft) {
  if (!draft || typeof draft !== "object") return null;
  return {
    clubLocationId: text(draft.clubLocationId || draft.clubQuery, 120),
    cityPlaceId: text(draft.cityPlaceId, 80),
    night: text(draft.night, 12),
    nightInvalid: !!draft.nightInvalid,
    dateAsk: text(draft.dateAsk, 12),
    eventTime: text(draft.eventTime, 8),
    timeInvalid: !!draft.timeInvalid,
    partySize: Math.max(0, Math.min(40, Math.floor(Number(draft.partySize) || 0))),
    bookingMode: text(draft.bookingMode, 24),
    needsBookingMode: !!draft.needsBookingMode,
    roomOpen: !!draft.roomOpen,
    venueName: text(draft.venueName, 80),
    awaitingVenue: !!draft.awaitingVenue,
    venueAttempts: Math.max(0, Math.min(9, Math.floor(Number(draft.venueAttempts) || 0))),
    venueQuery: text(draft.venueQuery, 60),
    unsupportedClubId: text(draft.unsupportedClubId, 120)
  };
}

/* s3.4.016 (owner, Dec 10): a reservation session lives while it is in use, then expires and is removed.
   A VIP hold lives until its 30-minute hold clock runs out; anything else lives 30 minutes after its
   last change. Drafts saved before this rule have no stamp: they count as stale once the thread has
   been quiet for 30 minutes. */
const RESERVATION_SESSION_TTL_MS = 30 * 60 * 1000;

function staleReservationDrafts(data, nowMs = Date.now()) {
  const row = data && typeof data === "object" ? data : {};
  const now = Number(nowMs) || Date.now();
  const vip = row.headlessVipDraft && typeof row.headlessVipDraft === "object" ? row.headlessVipDraft : null;
  const room = row.reservationRoomDraft && typeof row.reservationRoomDraft === "object" ? row.reservationRoomDraft : null;
  const lastTouch = draft => Number(draft && draft.draftUpdatedAtMs) || Number(row.lastMessageAtMs) || 0;
  const holdUntil = vip ? Math.max(0, Math.floor(Number(vip.holdExpiresAtMs) || 0)) : 0;
  const holdLive = !!(vip && vip.holdId && holdUntil > now);
  const idleFor = draft => now - lastTouch(draft);
  const vipStale = !!vip && !holdLive && (
    (vip.holdId && holdUntil > 0 && holdUntil <= now) || idleFor(vip) > RESERVATION_SESSION_TTL_MS
  );
  const roomStale = !!room && !holdLive && idleFor(room) > RESERVATION_SESSION_TTL_MS;
  return {vip: vipStale, room: roomStale, holdLive};
}

module.exports = {
  SCHEMA_VERSION,
  KIND,
  RESERVATION_SESSION_TTL_MS,
  staleReservationDrafts,
  clipReservationDraft,
  NON_RESERVATION_EXPLAINERS,
  isReservationRoomUtterance,
  parseNamedNight,
  dateAskText,
  DATE_NO_TEXT,
  parseEventTime,
  validateNightIso,
  parseReservationFacts,
  buildReservationRoomView,
  enrichReservationRoomView,
  shouldOpenReservationSession,
  buildReservationRoomSession,
  isBookingModeReply,
  bookingModeFromReply,
  mergeDraft,
  buildVipDraftFromFacts,
  introReplyKey,
  bookingModeAskKey,
  bookingModeAskText
};
