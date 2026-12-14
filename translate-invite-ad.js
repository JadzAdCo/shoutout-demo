/* Translate (beta) invite landing: the 10-second house ad and countdown an invited friend sees before
 * "Let's Talk". Pure logic, no storage, no network, no third-party scripts, nothing is tracked.
 * House ads (FLOQR's own) are the only ones served. Paid ads come later through Si-nema ad network
 * phase 2 and need owner sign-off: `pick` is the single place that would change.
 * Loaded by translate.html before translate-app.js; also required by functions/translate-invite-ad.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FLOQRTranslateInviteAd = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const COUNTDOWN_SECONDS = 10;
  /** The pause before a Translate chat opens, for each person in the room (owner, 14 Dec 2026). House ads only. */
  const GATE_SECONDS = 20;

  /** FLOQR's own ads. Text comes from the 11-language dictionary (key) with the English as the fallback. */
  const HOUSE_ADS = [
    {id: "translate", mark: "translate", titleKey: "translate.landing.ad1.title", bodyKey: "translate.landing.ad1.body",
      title: "Talk in any language with Translate", body: "Hear your friend in your language, live. Open Translate any time from FLOQR Search."},
    {id: "botdee", mark: "botdee", titleKey: "translate.landing.ad2.title", bodyKey: "translate.landing.ad2.body",
      title: "Plan the night with BOT DEE", body: "Ask BOT DEE about clubs, tables and ShoutOuts near you."}
  ];

  /** Which ad to show. `seed` is any number (the caller passes the time) so tests can pin the choice. */
  function pick(seed) {
    const n = Math.abs(Math.floor(Number(seed) || 0));
    return HOUSE_ADS[n % HOUSE_ADS.length];
  }

  /** Whole seconds left, counted from a deadline so a throttled background timer can't shorten the wait. */
  function secondsLeft(deadlineMs, nowMs, max = COUNTDOWN_SECONDS) {
    const left = Math.ceil((Number(deadlineMs) - Number(nowMs)) / 1000);
    return Math.max(0, Math.min(max, Number.isFinite(left) ? left : max));
  }

  /**
   * Countdown: calls onTick(secondsLeft) when the displayed second changes and onDone() once at zero.
   * `deps` lets tests supply a clock and timers.
   */
  function createCountdown({seconds = COUNTDOWN_SECONDS, max = COUNTDOWN_SECONDS, onTick, onDone} = {}, deps = {}) {
    const now = deps.now || Date.now;
    const setTimer = deps.setInterval || setInterval;
    const clearTimer = deps.clearInterval || clearInterval;
    const total = Math.max(1, Math.min(max, Math.floor(seconds)));
    let timer = null;
    let deadline = 0;
    let shown = -1;
    let finished = false;

    function tick() {
      const left = Math.min(total, secondsLeft(deadline, now(), max));
      if (left !== shown) {
        shown = left;
        if (onTick) onTick(left);
      }
      if (left <= 0 && !finished) {
        finished = true;
        stop();
        if (onDone) onDone();
      }
    }
    function start() {
      if (timer || finished) return;
      deadline = now() + total * 1000;
      shown = -1;
      tick();
      timer = setTimer(tick, 250);
    }
    function stop() {
      if (timer) clearTimer(timer);
      timer = null;
    }
    return {start, stop, get running() { return !!timer; }, get finished() { return finished; }};
  }

  return {COUNTDOWN_SECONDS, GATE_SECONDS, HOUSE_ADS, pick, secondsLeft, createCountdown};
});
