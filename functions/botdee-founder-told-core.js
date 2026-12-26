/* BOT DEE tells about its founder once (owner rule, Dec 24 2026). ADR 0033.
   Store: botDeeFounderTold/{uid} = {highlightsAtMs, moreAtMs, expireAt}. One small key/value row per patron:
   the key is the patron's uid, the value is when BOT DEE last shared the founder highlights and the longer story.
   Purpose: do not repeat the founder story in a chat or within a day. No message text, no IP.
   Retention: expireAt = 24 hours after the last telling, deleted by a Firestore TTL policy. Functions-only. */
"use strict";

const whoami = require("./botdee-whoami-core");

const COLLECTION = "botDeeFounderTold";
const WINDOW_MS = 24 * 60 * 60 * 1000;
const STAGES = Object.freeze(["highlights", "more"]);

function ms(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** What has already been told inside the window: {highlights, more}. A missing or old row means nothing yet. */
function toldState(row, nowMs = Date.now()) {
  const data = row && typeof row === "object" ? row : {};
  const fresh = at => !!ms(at) && nowMs - ms(at) < WINDOW_MS && ms(at) <= nowMs + 60 * 1000;
  return {highlights: fresh(data.highlightsAtMs), more: fresh(data.moreAtMs)};
}

/** The row after BOT DEE tells one stage. Keeps the other stage only while it is still inside the window. */
function toldUpdate(prev, stage, nowMs = Date.now()) {
  if (!STAGES.includes(stage)) return null;
  const keep = toldState(prev, nowMs);
  const row = {};
  if (keep.highlights) row.highlightsAtMs = ms(prev.highlightsAtMs);
  if (keep.more) row.moreAtMs = ms(prev.moreAtMs);
  row[`${stage}AtMs`] = nowMs;
  row.expireAtMs = nowMs + WINDOW_MS;
  return row;
}

const TOLD_MARK = "I've already told you about my founder";

/** The short answer when the patron asks again. No highlights, no bio. Says how to hear it once more. */
function alreadyToldReply() {
  return `${TOLD_MARK}, Don Banyong, in this chat or earlier today, so I won't repeat the story unless you ask me again. `
    + "Just say \"please, tell me about my founder again\" if you'd like to hear it once more. "
    + "Or ask me anything else, such as places to go, things to do or what FLOQR can do for you.";
}

/* The patron can overrule the gate by asking politely or asking again: "please", "again", "once more", "one more time",
   "repeat", "retell". It works on a founder question ("please tell me about your founder", "tell me more about your
   founder again") and, right after BOT DEE said he had already told them, on a bare "again" or "please". */
const OVERRIDE_RE = /\b(?:please|pls|plz|kindly|again|once more|one more time|once again|another time|repeat|retell|re tell|say it again)\b/;

/** → null | {kind: "highlights" | "more"}: the patron asked for the story again, so the "told already" gate is skipped. */
function retellOverride({prompt, history, route} = {}) {
  const q = whoami.norm(prompt);
  if (!q || q.length > 160 || !OVERRIDE_RE.test(q)) return null;
  const wantsMore = /\bmore\b/.test(q.replace(/\b(?:once|one) more(?: time)?\b/g, ""));
  if (route && (route.kind === "highlights" || route.kind === "more")) return {kind: wantsMore ? "more" : route.kind};
  if (route) return null;
  if (q.length <= 80 && whoami.lastModelText(history).includes(TOLD_MARK)) return {kind: wantsMore ? "more" : "highlights"};
  return null;
}

/** The "who are you" answer once the founder story has been told: no offer to tell it again. */
function whoReplyAfterTold() {
  return "I'm BOT DEE, FLOQR's AI chatbot, designed after my founder.";
}

/** Replaces the founder rules in the model's instruction once the story has been told. */
function toldInstruction(state) {
  const told = state && (state.highlights || state.more);
  if (!told) return "";
  return [
    "FOUNDER STORY ALREADY TOLD: you have already shared the founder highlights with this patron in this chat or earlier today.",
    "Do not share the highlights or the founder bio again, and do not offer to. If they ask about your founder again, say in one short sentence that you already told them, then help with something else."
  ].join("\n");
}

module.exports = {TOLD_MARK, retellOverride, COLLECTION, WINDOW_MS, STAGES, toldState, toldUpdate, alreadyToldReply, whoReplyAfterTold, toldInstruction};
