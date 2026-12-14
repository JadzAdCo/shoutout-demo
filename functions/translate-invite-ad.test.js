/* Translate invite landing (s3.4.058): 10-second house ad, countdown, then Let's Talk. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const ad = require("../translate-invite-ad");

const read = rel => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

function fakeClock() {
  let now = 1000;
  let fn = null;
  return {
    now: () => now,
    setInterval: f => { fn = f; return 1; },
    clearInterval: () => { fn = null; },
    advance(ms) { now += ms; if (fn) fn(); },
    get active() { return !!fn; }
  };
}

test("the wait is 10 seconds and only house ads are served", () => {
  assert.equal(ad.COUNTDOWN_SECONDS, 10);
  assert.ok(ad.HOUSE_ADS.length >= 1);
  for (const a of ad.HOUSE_ADS) assert.ok(a.titleKey.startsWith("translate.landing.") && a.bodyKey.startsWith("translate.landing."));
  assert.equal(ad.pick(0).id, ad.HOUSE_ADS[0].id);
  assert.equal(ad.pick(1).id, ad.HOUSE_ADS[1 % ad.HOUSE_ADS.length].id);
  assert.ok(ad.pick(NaN) && ad.pick(-7) && ad.pick("x"), "never throws, always returns an ad");
});

test("secondsLeft counts from a deadline and is clamped to 0..10", () => {
  assert.equal(ad.secondsLeft(11000, 1000), 10);
  assert.equal(ad.secondsLeft(11000, 1001), 10);
  assert.equal(ad.secondsLeft(11000, 10001), 1);
  assert.equal(ad.secondsLeft(11000, 11000), 0);
  assert.equal(ad.secondsLeft(11000, 99999), 0);
  assert.equal(ad.secondsLeft(1000000, 1000), 10, "never above 10");
});

test("countdown ticks 10 → 0, finishes exactly once, and not a second early", () => {
  const clock = fakeClock();
  const ticks = [];
  let done = 0;
  const cd = ad.createCountdown({onTick: n => ticks.push(n), onDone: () => { done += 1; }}, clock);
  cd.start();
  assert.deepEqual(ticks, [10]);
  clock.advance(9000);
  assert.equal(done, 0, "9 seconds is not enough");
  assert.equal(cd.finished, false);
  clock.advance(999);
  assert.equal(done, 0);
  clock.advance(1);
  assert.equal(done, 1);
  assert.equal(cd.finished, true);
  assert.equal(clock.active, false, "timer is released");
  assert.equal(ticks[ticks.length - 1], 0);
  clock.advance(5000);
  assert.equal(done, 1, "never fires twice");
  cd.start();
  assert.equal(cd.running, false, "a finished countdown does not restart");
});

test("a throttled background timer cannot shorten the wait", () => {
  const clock = fakeClock();
  let done = 0;
  const cd = ad.createCountdown({onDone: () => { done += 1; }}, clock);
  cd.start();
  clock.advance(2000); // timer ran late, but only 2s of real time passed
  assert.equal(done, 0);
});

test("the ad module stores nothing, tracks nothing and loads nothing from outside", () => {
  const src = read("translate-invite-ad.js").replace(/\/\*[\s\S]*?\*\//g, "");
  for (const banned of ["localStorage", "sessionStorage", "document.cookie", "fetch(", "XMLHttpRequest", "sendBeacon", "createElement(\"script\")", "firebase", "httpsCallable", "http://", "https://"]) {
    assert.equal(src.includes(banned), false, `translate-invite-ad.js must not use ${banned}`);
  }
});

test("the page: invited friends land on the ad, and joining happens only on Let's Talk", () => {
  const html = read("translate.html");
  for (const id of ["trInviteLanding", "trLandLang", "trAd", "trAdTitle", "trAdBody", "trCountdown", "trLetsTalk", "trLandReady"]) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  assert.match(html, /id="trLetsTalk"[^>]*\bhidden\b/, "Let's Talk starts hidden");
  assert.ok(html.indexOf("translate-invite-ad.js") > -1 && html.indexOf("translate-invite-ad.js") < html.indexOf("translate-app.js"), "ad module loads before the app");
  assert.match(html, /<span class="tr-ad-label"[^>]*data-i18n="translate\.landing\.adLabel">Ad<\/span>/, "the ad is labelled");

  const app = read("translate-app.js");
  assert.match(app, /else if \(early\.invite\) showInviteLanding\(\)/, "?invite= opens the landing");
  assert.match(app, /\?join=|early\.join\) showJoinView/, "?join= code links keep the plain join card");
  const start = app.slice(app.indexOf("function startLandingCountdown"), app.indexOf("async function letsTalk"));
  assert.equal(start.includes("joinRoom"), false, "the countdown never joins by itself");
  assert.ok(start.includes('show($("trLetsTalk"), true)'));
  const talk = app.slice(app.indexOf("async function letsTalk"), app.indexOf("function showJoinView"));
  assert.ok(talk.includes('joinRoom("")'));
  assert.ok(app.includes('$("trLetsTalk").addEventListener("click", letsTalk)'));
  assert.ok(app.includes("startLandingCountdown()"), "the wait starts after sign-in and the 18+ check");
});

test("the countdown stays pinned bottom right of the screen and the ad is accessible", () => {
  const css = read("translate.css");
  assert.match(css, /\.tr-count\{position:fixed;right:\d+px;bottom:calc\(/);
  const html = read("translate.html");
  assert.match(html, /id="trCountdown"[^>]*role="timer"[^>]*aria-live="off"/, "no per-second screen-reader chatter");
  assert.match(html, /id="trLandReady"[^>]*aria-live="polite"/, "ready is announced once");
});

test("the 20 second chat gate counts to 20 and the landing countdown stays at 10", () => {
  assert.equal(ad.GATE_SECONDS, 20);
  assert.equal(ad.secondsLeft(21000, 1000, 20), 20);
  assert.equal(ad.secondsLeft(21000, 1000), 10, "landing default unchanged");
  const ticks = [];
  let now = 0;
  const timers = [];
  const cd = ad.createCountdown({seconds: 20, max: 20, onTick: n => ticks.push(n)}, {now: () => now, setInterval: f => { timers.push(f); return 1; }, clearInterval() {}});
  cd.start();
  assert.equal(ticks[0], 20);
});
