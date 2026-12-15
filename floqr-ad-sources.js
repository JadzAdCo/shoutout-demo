/* FLOQR ad sources (s3.5.001, ADR 0018). One ordered chain for every ad slot:
 *   1. FloqMedia Ads   — campaigns advertisers buy in FLOQR's own ads manager. Always first.
 *   2. Google Ad Manager — fills what FloqMedia leaves. Staff-only test slot today; patrons once the
 *                          owner's Ad Manager account and a consent tool are in place (ADR 0006).
 *   3. Meta Audience Network — serves only inside iOS and Android apps, so it is off on the web
 *                          and switches on with the FLOQR app.
 *   4. DOOH test feed  — staff test ads from the simulated exchange (ADR 0005).
 *   5. House ads       — FLOQR's own packaged ads, last.
 * Pure logic: no storage, no network. Each source is an adapter the page passes in, so a source can be
 * added or switched off without touching the slots. Loaded by index.html and translate.html; also
 * required by functions/ad-sources.test.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.FLOQRAdSources = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const SOURCES = Object.freeze([
    Object.freeze({id: "floqmedia", name: "FloqMedia Ads", role: "First look on every slot"}),
    Object.freeze({id: "google", name: "Google Ad Manager", role: "Fills what FloqMedia leaves"}),
    Object.freeze({id: "meta", name: "Meta Audience Network", role: "Fills what FloqMedia leaves, in the FLOQR app only"}),
    Object.freeze({id: "dooh-test", name: "DOOH test feed", role: "Staff test ads"}),
    Object.freeze({id: "house", name: "FLOQR house ads", role: "Last, when nothing else fills"})
  ]);
  const ORDER = Object.freeze(SOURCES.map(s => s.id));

  /** A FloqMedia campaign: a real campaign from FloqMedia Ads, not one of FLOQR's packaged demos. */
  function isFloqMediaAd(ad) {
    return !!ad && ad.packaged !== true && !ad.gamTest && !ad.doohFeed && !ad.metaAd;
  }

  /**
   * Which source fills this slot. `picked` is FloqMedia Ads' best campaign for the slot (or a packaged
   * house ad, or null). `adapters` may hold google / meta / dooh, each with chooseSplashAd(picked, slot);
   * `context.nativeApp` is true only inside the FLOQR iOS or Android app.
   * Returns {source, ad}; ad is null when nothing fills.
   */
  function choose(slot, picked, adapters = {}, context = {}) {
    if (isFloqMediaAd(picked)) return {source: "floqmedia", ad: picked};
    const google = adapters.google && typeof adapters.google.chooseSplashAd === "function"
      ? adapters.google.chooseSplashAd(picked, slot) : null;
    if (google) return {source: "google", ad: google};
    if (context.nativeApp === true && adapters.meta && typeof adapters.meta.chooseSplashAd === "function") {
      const meta = adapters.meta.chooseSplashAd(picked, slot);
      if (meta) return {source: "meta", ad: meta};
    }
    if (adapters.dooh && typeof adapters.dooh.chooseSplashAd === "function") {
      const test = adapters.dooh.chooseSplashAd(picked, slot);
      if (test && test !== picked) return {source: "dooh-test", ad: test};
    }
    if (picked) return {source: "house", ad: picked};
    return {source: "none", ad: null};
  }

  /** Status of each source for Master Admin → Ad Management → Ad sources, in chain order. */
  function status(input = {}) {
    const s = input && typeof input === "object" ? input : {};
    const active = Math.max(0, Number(s.floqmediaActive) || 0);
    const gam = s.gam && typeof s.gam === "object" ? s.gam : {};
    const feed = s.dooh && typeof s.dooh === "object" ? s.dooh : {};
    const houseOn = !(s.packagedAdsEnabled === false || s.packagedAdsEnabled === 0 || s.packagedAdsEnabled === "0");
    return [
      {id: "floqmedia", name: "FloqMedia Ads", on: true,
        state: active ? `On · ${active} active campaign${active === 1 ? "" : "s"}` : "On · no active campaigns yet",
        next: "Advertisers buy in Profile & Settings → Ad Campaigns, or Club Admin. Approve them in Ad Management."},
      {id: "google", name: "Google Ad Manager", on: !!gam.enabled,
        state: gam.enabled ? "Staff test only" : "Off",
        next: "Patrons: needs your Ad Manager account and a consent tool (on your to-do list)."},
      {id: "meta", name: "Meta Audience Network", on: false,
        state: "Off · web",
        next: "Meta serves ads only inside iOS and Android apps. Switches on with the FLOQR app."},
      {id: "dooh-test", name: "DOOH test feed", on: !!feed.enabled,
        state: feed.enabled ? "Staff test only" : "Off",
        next: "Test ads from the simulated exchange (ADR 0005)."},
      {id: "house", name: "FLOQR house ads", on: houseOn,
        state: houseOn ? "On · last in line" : "Off",
        next: "Packaged ads and Translate's own ads, shown when nothing else fills."}
    ];
  }

  return {SOURCES, ORDER, isFloqMediaAd, choose, status};
});
