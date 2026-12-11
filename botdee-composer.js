/* BOT DEE composer + status toast (s3.4.025, owner design Dec 11 2026).
   1. The input starts as one line and grows with the patron's text up to 5 lines, then scrolls inside.
   2. Status lines (#botDeeChatStatus: "Voice turned off…", "Listening…") show as a toast above the composer
      for ~4 s and fade, so they never take space from the chat. Lines the patron must act on (microphone or
      camera blocked) stay until tapped. The status element stays in the page (role="status", visually
      hidden) so screen readers still hear every update; the toast itself is aria-hidden.
   Works wherever #botDeeChatForm is, including the SMARTview pop-out that borrows the composer. */
(function (global) {
  "use strict";

  const MAX_LINES = 5;
  const TOAST_MS = 4000;
  const FADE_MS = 400;
  const STICKY_KEYS = ["botdee.voice.micBlocked", "botdee.camera.blocked"];
  const STICKY_FALLBACK = /microphone access is blocked|camera access is blocked/i;

  const byId = id => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const t = key => {
    const value = global.FLOQRI18n?.t?.(key);
    return value && value !== key ? value : "";
  };

  /** Height for the input: one line minimum, MAX_LINES maximum (pure, unit-tested). */
  function fitHeight(scrollHeight, lineHeight, padding, maxLines = MAX_LINES) {
    const line = Number(lineHeight) || 22;
    const pad = Number(padding) || 0;
    const min = line + pad;
    const max = line * maxLines + pad;
    const wanted = Math.max(min, Number(scrollHeight) || 0);
    return {height: Math.min(wanted, max), scrolls: wanted > max};
  }

  /** Lines the patron has to act on stay until tapped (pure, unit-tested). */
  function isSticky(text, stickyTexts) {
    const value = String(text || "").trim();
    if (!value) return false;
    if ((stickyTexts || []).some(s => s && value === s)) return true;
    return STICKY_FALLBACK.test(value);
  }

  /* ---------- growing input ---------- */

  function resize(input) {
    if (!input || typeof global.getComputedStyle !== "function") return;
    const style = global.getComputedStyle(input);
    const line = parseFloat(style.lineHeight) || 22;
    const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
      + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
    input.style.height = "auto";
    const fit = fitHeight(input.scrollHeight + (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0), line, pad);
    input.style.height = `${fit.height}px`;
    input.style.overflowY = fit.scrolls ? "auto" : "hidden";
  }

  function bindInput() {
    const input = byId("botDeeChatInput");
    const form = byId("botDeeChatForm");
    if (!input || input.dataset.composerBound === "1") return;
    input.dataset.composerBound = "1";
    input.setAttribute("rows", "1");
    const again = () => global.requestAnimationFrame ? global.requestAnimationFrame(() => resize(input)) : resize(input);
    input.addEventListener("input", () => resize(input));
    // sendMessage clears the value without an input event: shrink back after a send.
    form?.addEventListener("submit", () => global.setTimeout(again, 0));
    input.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) global.setTimeout(again, 0);
    });
    global.addEventListener?.("resize", again);
    resize(input);
  }

  /* ---------- status toast ---------- */

  const toast = {el: null, timer: 0, fadeTimer: 0};

  function ensureToast() {
    const form = byId("botDeeChatForm");
    if (!form) return null;
    if (toast.el && toast.el.parentNode === form) return toast.el;
    const el = toast.el || document.createElement("div");
    el.className = "botdee-toast";
    el.id = "botDeeToast";
    el.hidden = true;
    el.setAttribute("aria-hidden", "true"); // #botDeeChatStatus (role=status) is what screen readers hear
    if (!toast.el) el.addEventListener("click", () => hideToast(true));
    form.appendChild(el);
    toast.el = el;
    return el;
  }

  function clearTimers() {
    global.clearTimeout(toast.timer);
    global.clearTimeout(toast.fadeTimer);
    toast.timer = 0;
    toast.fadeTimer = 0;
  }

  function hideToast(now) {
    const el = toast.el;
    if (!el) return;
    clearTimers();
    if (now) {
      el.hidden = true;
      el.classList.remove("is-fading");
      return;
    }
    el.classList.add("is-fading");
    toast.fadeTimer = global.setTimeout(() => { el.hidden = true; }, FADE_MS);
  }

  function showToast(text) {
    const el = ensureToast();
    if (!el) return;
    clearTimers();
    const value = String(text || "").trim();
    if (!value) {
      hideToast(false);
      return;
    }
    el.textContent = value;
    el.classList.remove("is-fading");
    el.hidden = false;
    const sticky = isSticky(value, STICKY_KEYS.map(t));
    el.classList.toggle("is-sticky", sticky);
    if (!sticky) toast.timer = global.setTimeout(() => hideToast(false), TOAST_MS);
  }

  function bindStatus() {
    const status = byId("botDeeChatStatus");
    if (!status || status.dataset.toastBound === "1" || typeof MutationObserver !== "function") return;
    status.dataset.toastBound = "1";
    status.classList.add("is-toasted");
    new MutationObserver(() => showToast(status.textContent)).observe(status, {
      childList: true,
      characterData: true,
      subtree: true
    });
    if (status.textContent.trim()) showToast(status.textContent);
  }

  function bind() {
    bindInput();
    bindStatus();
  }

  global.FLOQRBotDeeComposer = {bind, resize, fitHeight, isSticky, showToast, hideToast};

  if (typeof document !== "undefined" && document.addEventListener) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
    else bind();
  }
})(typeof window !== "undefined" ? window : globalThis);
