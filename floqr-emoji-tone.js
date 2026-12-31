/* One emoji skin tone for the whole app (ADR 0066). The patron picks it once in Language settings or Mingl Chat settings.
 *   FLOQREmoji.tone("👍")       the emoji in the patron's tone
 *   FLOQREmoji.apply(text)      every hand or person emoji without a tone gets it; one that already has a tone keeps it
 * Text boxes on any page that loads this file are toned as the patron types. Stored as users.languageSettings.emojiSkinTone;
 * this browser keeps a copy so pages without the profile match. Never used for matches or ads. */
(function (root) {
  "use strict";
  if (root.FLOQREmoji) return;
  const TONES = Object.freeze({
    "yellow": "", "light": "\u{1F3FB}", "medium-light": "\u{1F3FC}", "medium": "\u{1F3FD}", "medium-dark": "\u{1F3FE}", "dark": "\u{1F3FF}"
  });
  const OLD = {"light-brown": "medium", "dark-brown": "dark"};
  const KEY = "floqr.emojiTone";
  const SEQUENCE = /\p{Emoji_Presentation}[\u{1F3FB}-\u{1F3FF}]?\uFE0F?(?:\u200D\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}]?\uFE0F?)*|\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}]?\uFE0F?(?:\u200D\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}]?\uFE0F?)*/gu;
  const BASE = /\p{Emoji_Modifier_Base}/gu;
  const clean = value => (Object.hasOwn(TONES, value) ? value : OLD[value] || "yellow");

  let current = "yellow";
  try { current = clean(root.localStorage.getItem(KEY)); } catch (_) { /* private mode */ }

  function set(value) {
    current = clean(value);
    try { root.localStorage.setItem(KEY, current); } catch (_) { /* private mode */ }
    return current;
  }

  function apply(text, tone = current) {
    const mark = TONES[clean(tone)];
    const value = String(text == null ? "" : text);
    if (!mark) return value;
    return value.replace(SEQUENCE, one => {
      if (/[\u{1F3FB}-\u{1F3FF}]/u.test(one)) return one;
      const people = one.match(BASE) || [];
      if (people.length !== 1) return one; // families and couples have no single tone
      return one.replace(/(\p{Emoji_Modifier_Base})\uFE0F?/u, `$1${mark}`);
    });
  }

  function toneBox(event) {
    const box = event.target;
    if (current === "yellow" || event.isComposing || !box || box.readOnly) return;
    if (box.tagName !== "TEXTAREA" && !(box.tagName === "INPUT" && /^(text|search)$/.test(box.type))) return;
    const before = box.value;
    const after = apply(before);
    if (after === before || (box.maxLength > 0 && after.length > box.maxLength)) return;
    const end = box.selectionEnd == null ? before.length : box.selectionEnd;
    const caret = apply(before.slice(0, end)).length;
    box.value = after;
    try { box.setSelectionRange(caret, caret); } catch (_) { /* not focused */ }
  }
  root.document?.addEventListener("input", toneBox, true);

  root.FLOQREmoji = {
    TONES, clean, set, apply, tone: apply, get: () => current,
    fromProfile: profile => set(profile?.languageSettings?.emojiSkinTone)
  };
})(typeof window !== "undefined" ? window : globalThis);
