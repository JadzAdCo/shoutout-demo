/* s3.5.090 (ADR 0034): BOT DEE books a VIP Door Pass in chat. It prepares the Stripe payment link;
   the venue's price is read on the server and BOT DEE never takes card numbers.
   s3.6.003 (owner, Dec 25 2026): a real conversation. It asks for the club, the night and the number,
   remembers each answer for 30 minutes, and confirms the total before it makes the payment link. */
"use strict";

const headless = require("./headless-vip-core");
const dates = require("./botdee-dates");

const ASK = /\bdoor\s*pass(?:es)?\b/i;
const BUY = /\b(book|buy|get|purchase|order|need|want|reserve|grab|like|take|please|can i|could i)\b/i;
/* "VIP Door Pass" is the product name in every language; the verb around it is the patron's own. */
const BUY_LOCAL = /(?:^|[^\p{L}])(?:kauf|möchte|hätte|bestell|buch|achet|voudrai|veux|réserv|compr|quier|quisiera|resérv|reserv|koop|kopen|graag|wil|bestel|купи|хочу|закаж|vorrei|voglio|prenot|quero|queria|gostaria|θέλω|αγορ|αγόρ|kup|chc|poprosz|أريد|اريد|اشتر|احجز)/iu;
const NOT_BUY = /\b(see|show|find|scan|qr)\b|\bmy\s+(?:vip\s+)?door\s*pass/i;
const WORDS = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10};
const NUMBER = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)";
const YES = /^\s*(yes|yeah|yep|yup|sure|ok|okay|go ahead|confirm|do it|please do)\b/i;
const NO = /^\s*(no|nope|cancel|never ?mind|stop|forget it)\b/i;
const MAX_QTY = 10;
const DRAFT_MS = 30 * 60 * 1000;

/** A request to get one, not a question about the passes a patron already has. */
function isDoorPassAsk(raw) {
  const s = String(raw || "");
  if (!ASK.test(s) || NOT_BUY.test(s) || /^\s*(how|what|where|why|when|is|are|does)\b/i.test(s)) return false;
  return BUY.test(s) || BUY_LOCAL.test(s) || new RegExp(`^\\s*${NUMBER}\\s`, "i").test(s);
}

const clampQty = n => Math.min(MAX_QTY, Math.max(1, n));
const toNumber = v => WORDS[String(v).toLowerCase()] || Number(v);

/** The number asked for; 0 when the words do not say. `bare` accepts a reply that is only a number. */
function quantityOf(raw, bare = false) {
  const s = String(raw || "");
  const m = s.match(new RegExp(`\\b${NUMBER}\\s+(?:more\\s+)?(?:vip\\s+)?(?:door\\s*)?pass`, "i"))
    || (bare && s.match(new RegExp(`^\\s*(?:just\\s+|make it\\s+)?${NUMBER}(?:\\s+(?:of them|passes|please))*\\s*[.!]?\\s*$`, "i")));
  return m && toNumber(m[1]) ? clampQty(toNumber(m[1])) : 0;
}

/** The date in the words, settled or not (ADR 0047). */
function parseDoorNight(raw, nowMs = Date.now(), lang = "") {
  const read = dates.readDate(raw, {nowMs, lang});
  return read && !read.invalid ? read.iso : "";
}

function parse(raw, nowMs = Date.now(), lang = "") {
  const read = dates.readDate(raw, {nowMs, lang});
  const iso = read && !read.invalid ? read.iso : "";
  return {clubQuery: headless.resolveClubQuery(raw) || "", night: read?.ask ? "" : iso, dateAsk: read?.ask ? iso : "", quantity: quantityOf(raw)};
}

const money = (cents, currency) => new Intl.NumberFormat("en-US", {style: "currency", currency: String(currency || "usd").toUpperCase()})
  .format(cents / 100).replace(/\.00$/, "");
/* A night in another year always shows the year. */
const nightLabel = (night, nowMs = Date.now()) => new Intl.DateTimeFormat("en-US", {timeZone: "UTC", weekday: "long", month: "short", day: "numeric",
  ...(night.slice(0, 4) === headless.tonightIso(nowMs).slice(0, 4) ? {} : {year: "numeric"})})
  .format(new Date(`${night}T12:00:00Z`));

/**
 * One turn of the conversation. Returns {handled, reply, results, draft}; a null draft means forget it.
 * `remember` is false when the chat keeps no thread, so a complete one-line order goes straight to the link.
 */
async function run(userPrompt, {draft, nowMs = Date.now(), lang = "", history, remember = true, auth, returnBase, resolveClub, venueInfo, checkout}) {
  const open = draft && nowMs - Number(draft.updatedAtMs || 0) < DRAFT_MS ? draft : null;
  const fresh = isDoorPassAsk(userPrompt);
  if (!fresh && !open) return {handled: false, reply: "", results: [], draft: null};

  // A follow-up is a short answer. A question, a longer line or another product is a new subject.
  const words = String(userPrompt || "").trim().split(/\s+/).length;
  if (!fresh && (words > 8 || /\?\s*$|^\s*(who|what|where|why|how|when|is|are|does|find|show)\b|\b(table|reserve|shout ?out|guest ?list|ticket)\b/i.test(userPrompt))) {
    return {handled: false, reply: "", results: [], draft: null};
  }
  const got = parse(userPrompt, nowMs, lang);
  const next = {...(open || {})};
  const say = (reply, keep = next, results = []) =>
    ({handled: true, reply, results, draft: keep ? {...keep, updatedAtMs: nowMs} : null});
  const sayDate = date => ({...say(date.reply), date});
  const asked = open?.askedFor || "";
  const word = require("./botdee-offer-first").classifyAnswer(userPrompt);
  // "Do you mean January 7, 2027?": yes sets the night, no asks for the date, another date replaces it.
  const onDate = asked === "date" && (!history || dates.answer(userPrompt, open.dateAsk, {history, nowMs, lang}));
  if (onDate && !got.night && !got.dateAsk) {
    if (word === "yes") got.night = open.dateAsk;
    if (word === "no") {
      next.askedFor = "night";
      next.dateAsk = dates.OPEN;
      return sayDate(dates.noReply());
    }
  }
  if (open && !got.night && !got.dateAsk && (NO.test(userPrompt) || word === "no")) return say("No problem, I have dropped the VIP Door Pass order.", null);

  // A short reply to "Which club?" may name a venue the alias list does not know.
  const clubWords = got.clubQuery || (asked === "club" && String(userPrompt).trim().split(/\s+/).length <= 6 ? String(userPrompt).trim() : "");
  const clubId = clubWords ? await resolveClub(clubWords) : "";
  const quantity = got.quantity || (asked === "quantity" || asked === "confirm" ? quantityOf(userPrompt, true) : 0);
  const agreed = asked === "confirm" && (YES.test(userPrompt) || word === "yes");
  // Anything else means the talk moved on: forget the order, so a later "yes" cannot revive it.
  if (!fresh && !clubId && !got.night && !got.dateAsk && !quantity && !agreed) return {handled: false, reply: "", results: [], draft: null};

  if (clubId) next.clubLocationId = clubId;
  if (got.night || got.dateAsk) {
    next.night = got.night;
    next.dateAsk = got.dateAsk;
  }
  if (quantity) next.quantity = quantity;

  if (!next.clubLocationId) {
    next.askedFor = "club";
    return say(got.clubQuery ? "I could not find that venue. Which club is it?" : "Which club is the VIP Door Pass for?");
  }
  const venue = await venueInfo(next.clubLocationId);
  if (!venue?.priceCents) return say(`${venue?.name || "That venue"} is not selling VIP Door Passes yet.`, null);
  const each = money(venue.priceCents, venue.currency);
  if (dates.isIso(next.dateAsk)) {
    next.askedFor = "date";
    return sayDate(dates.askReply(next.dateAsk));
  }
  if (!next.night || next.night < headless.tonightIso(nowMs)) {
    const past = !!next.night;
    delete next.night;
    delete next.dateAsk;
    next.askedFor = "night";
    return say(`${past ? "That night has passed. " : ""}${venue.name} sells VIP Door Passes at ${each} each. Which night?`);
  }
  if (!next.quantity) {
    next.askedFor = "quantity";
    return say(`How many for ${nightLabel(next.night, nowMs)}? Up to ${MAX_QTY}.`);
  }
  const total = money(venue.priceCents * next.quantity, venue.currency);
  const order = `${next.quantity} VIP Door Pass${next.quantity > 1 ? "es" : ""}, ${venue.name}, ${nightLabel(next.night, nowMs)}, ${total}`;
  if (remember && !(agreed && !got.night && !got.dateAsk && !got.quantity && !clubId)) {
    next.askedFor = "confirm";
    return say(`${order}. Shall I prepare the payment link? Reply yes or no.`);
  }
  const result = await checkout({
    auth,
    data: {orderType: "vipDoorPass", payload: {clubLocationId: next.clubLocationId, night: next.night, quantity: next.quantity, botDee: true}, returnBase}
  });
  if (!result?.checkoutUrl) return say("The payment link could not be prepared. Reply yes to try again.");
  return say(`${order}. Pay with the link below; the passes then appear in your Passes Vault. I never take card numbers.`, null,
    [{label: "Pay securely on Stripe", href: result.checkoutUrl}]);
}

module.exports = {isDoorPassAsk, quantityOf, parseDoorNight, parse, run, DRAFT_MS};
