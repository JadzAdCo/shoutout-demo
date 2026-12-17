/* Translate (beta) invite helpers: text-message and WhatsApp share links, who may see the text-message
 * link, friend search and schedule time handling. Pure functions, no storage, no network.
 * Loaded by translate.html before translate-app.js; also required by functions/translate-share.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FLOQRTranslateShare = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  /** Text-message links are for the US and Canada only (they open the phone's Messages app); WhatsApp works everywhere. */
  const SMS_REGIONS = ["US", "CA"];

  function body(text, url) {
    return `${String(text || "").trim()}\n${String(url || "").trim()}`.trim();
  }

  /** `sms:?&body=` opens the Messages app with no recipient on both iPhone and Android. */
  function smsHref(text, url) {
    return "sms:?&body=" + encodeURIComponent(body(text, url));
  }

  function whatsAppHref(text, url) {
    return "https://wa.me/?text=" + encodeURIComponent(body(text, url));
  }

  /** The region part of a browser locale: "en-US" -> "US", "fr-CA" -> "CA", "en" -> "". */
  function localeRegion(locale) {
    const m = /^[a-z]{2,3}[-_]([A-Za-z]{2})\b/.exec(String(locale || ""));
    return m ? m[1].toUpperCase() : "";
  }

  /**
   * Should the text-message link be offered? A phone number on the account decides when there is one
   * (+1 = US/Canada); otherwise the browser's region does.
   */
  function smsAllowed({phone, locale} = {}) {
    const digits = String(phone || "").trim();
    if (digits) return /^\+1\d{10}$/.test(digits.replace(/[\s().-]/g, ""));
    return SMS_REGIONS.includes(localeRegion(locale));
  }

  function fold(value) {
    return String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  }

  /** Patron search: names that contain the typed text (accents and case ignored). Nothing is listed until something is typed. */
  function filterFriends(list, query, limit = 6) {
    const q = fold(query);
    if (!q) return [];
    return (Array.isArray(list) ? list : []).filter(f => fold(f && f.name).includes(q)).slice(0, limit);
  }

  function pad(n) { return String(n).padStart(2, "0"); }

  /** Value for an <input type="datetime-local"> (the device's own clock), e.g. "2026-12-13T16:05". */
  function localInputValue(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /** The time picked in a datetime-local input as epoch ms, or NaN when it is empty or not a time. */
  function parseLocalInput(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(value || ""))) return NaN;
    return new Date(value).getTime();
  }

  /** How a scheduled time reads to the viewer, in their own time zone. */
  function whenLabel(ms, locale) {
    try {
      return new Date(ms).toLocaleString(locale || undefined, {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
    } catch (_) {
      return new Date(ms).toString();
    }
  }

  const onlyDigits = value => String(value || "").replace(/\D/g, "");

  /** US or Canadian number typed as the patron likes -> "+1XXXXXXXXXX", or "" when it isn't one. */
  function usCaNumber(input) {
    let d = onlyDigits(input);
    if (d.length === 11 && d[0] === "1") d = d.slice(1);
    return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? "+1" + d : "";
  }

  /** Any other country: must start with "+" and a country code, 8 to 15 digits, no leading 0 -> "+<digits>" or "". */
  function worldNumber(input) {
    const raw = String(input || "").trim();
    const d = onlyDigits(raw);
    return raw.startsWith("+") && /^[1-9]\d{7,14}$/.test(d) ? "+" + d : "";
  }

  function isEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || "").trim());
  }

  /** Links to the patron's own Messages, WhatsApp or Mail app with the invite filled in. FLOQR sends nothing. */
  function smsHrefTo(number, text, url) {
    return "sms:" + number + "?&body=" + encodeURIComponent(body(text, url));
  }

  function whatsAppHrefTo(number, text, url) {
    return "https://wa.me/" + onlyDigits(number) + "?text=" + encodeURIComponent(body(text, url));
  }

  function mailHref(address, subject, text, url) {
    return "mailto:" + String(address || "").trim() + "?subject=" + encodeURIComponent(subject || "") + "&body=" + encodeURIComponent(body(text, url));
  }

  /** "@Bot Dee" anywhere in a message asks BOT DEE (s3.5.025, ADR 0019). Same rule as functions/translate-core.js. */
  const BOT_MENTION = /@\s?bot[\s_-]?dee\b[:,]?/gi;
  function mentionsBotDee(text) {
    BOT_MENTION.lastIndex = 0;
    return BOT_MENTION.test(String(text || ""));
  }
  function botQuestion(text) {
    return String(text || "").replace(BOT_MENTION, " ").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 500);
  }

  /** s3.5.031: you may edit your own message for 5 minutes and unsend it for 15 (the server decides; this only shows the menu). */
  const EDIT_WINDOW_MS = 5 * 60 * 1000;
  const UNSEND_WINDOW_MS = 15 * 60 * 1000;
  function turnActions(turn, uid, nowMs) {
    if (!turn || turn.isBot === true || !uid || turn.speakerUid !== uid) return {edit: false, unsend: false};
    const age = Number(nowMs) - Number(turn.createdAtMs || 0);
    return {edit: age <= EDIT_WINDOW_MS, unsend: age <= UNSEND_WINDOW_MS};
  }

  return {EDIT_WINDOW_MS, UNSEND_WINDOW_MS, turnActions, mentionsBotDee, botQuestion, usCaNumber, worldNumber, isEmail, smsHrefTo, whatsAppHrefTo, mailHref, SMS_REGIONS, smsHref, whatsAppHref, localeRegion, smsAllowed, filterFriends, localInputValue, parseLocalInput, whenLabel};
});
