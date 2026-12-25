/* s3.5.090 (ADR 0034): BOT DEE books a VIP Door Pass in chat. It prepares the Stripe payment link;
   the venue's price is read on the server and BOT DEE never takes card numbers. */
"use strict";

const headless = require("./headless-vip-core");

const ASK = /\bdoor\s*pass(?:es)?\b/i;
const BUY = /\b(book|buy|get|purchase|order|need|want|reserve|grab)\b/i;
const WORDS = {one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10};

/** A request to get one, not a question about the passes a patron already has. */
function isDoorPassAsk(raw) {
  const s = String(raw || "");
  return ASK.test(s) && BUY.test(s) && !/^\s*(how|what|where|why|when|is|are|does)\b/i.test(s);
}

function quantityOf(raw) {
  const m = String(raw || "").match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:vip\s+)?door\s*pass/i);
  const n = m ? (WORDS[m[1].toLowerCase()] || Number(m[1])) : 1;
  return Math.min(10, Math.max(1, n));
}

function parse(raw, previousDraft) {
  return {
    clubQuery: headless.resolveClubQuery(raw) || previousDraft?.clubQuery || "",
    night: headless.parseNight(raw) || "",
    quantity: quantityOf(raw)
  };
}

/** {reply, results} for the chat. */
async function run(userPrompt, {previousDraft, auth, returnBase, resolveClub, checkout}) {
  const asked = parse(userPrompt, previousDraft);
  const example = "“Buy 2 VIP Door Passes at Aurelia tonight”";
  if (!asked.clubQuery) return {reply: `Which venue is the VIP Door Pass for? Say it in one line, like ${example}.`, results: []};
  if (!asked.night) return {reply: `Which night? Say it in one line, like ${example}, or give a date like 2026-12-31.`, results: []};
  const clubLocationId = await resolveClub(asked.clubQuery);
  if (!clubLocationId) return {reply: "I could not find that venue.", results: []};
  const result = await checkout({
    auth,
    data: {orderType: "vipDoorPass", payload: {clubLocationId, night: asked.night, quantity: asked.quantity, botDee: true}, returnBase}
  });
  const total = result.amountCents ? `, ${(Number(result.amountCents) / 100).toFixed(2)} total` : "";
  return {
    reply: `Your VIP Door Pass order is ready: ${asked.quantity} for ${asked.night}${total}. Pay with the link below; the pass appears in your Passes Vault. I never take card numbers.`,
    results: result.checkoutUrl ? [{label: "Pay securely on Stripe", href: result.checkoutUrl}] : []
  };
}

module.exports = {isDoorPassAsk, quantityOf, parse, run};
