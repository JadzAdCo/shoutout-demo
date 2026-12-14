/* DOOH test feed in the FLOQR app: venue search splash and ShoutOut splash.
 * Paid and real in-app campaigns always come first. A test ad fetched from the simulated DOOH exchange
 * takes the place of the packaged demo only, and the app reports the play once the image has shown. The feed is off unless a Master Admin turns it on (Ad Management → DOOH test feed).
 * Requests carry only the surface name: no profile, device or location. ADR: docs/adr/0005-dooh-simulated-feed.md
 */
(function (root) {
  "use strict";

  const SURFACE_BY_SLOT = {
    clubs: "search", events: "search", lounges: "search", "lounge-club": "search", "beach-clubs": "search",
    shoutout: "shoutout"
  };
  const SURFACES = ["search", "shoutout"];
  const SAFE_MEDIA = /^\.\/images\/[\w./-]+\.(png|jpe?g|webp)$/i;

  const state = { disabled: false, ready: {}, inflight: {}, played: new WeakSet(), epoch: 0 };

  function callable(name) {
    return root.firebase?.app?.().functions?.("us-central1")?.httpsCallable?.(name);
  }

  function signedIn() {
    return !!root.firebase?.auth?.().currentUser;
  }

  function fresh(ad, nowMs = Date.now()) {
    return !!ad && nowMs - Number(ad.fetchedAtMs || 0) < Number(ad.maxAgeMs || 0) - 30 * 1000;
  }

  /** Fetch one test ad for a surface and keep it until a splash takes it. */
  async function prefetch(surface) {
    if (state.disabled || !SURFACES.includes(surface) || !signedIn()) return null;
    if (fresh(state.ready[surface])) return state.ready[surface];
    if (state.inflight[surface]) return state.inflight[surface];
    const fn = callable("doohFeedSplashAd");
    if (!fn) return null;
    const epoch = state.epoch;
    state.inflight[surface] = fn({ surface })
      .then((res) => {
        if (epoch !== state.epoch) return null; // signed out (or another user) while this was in flight
        const data = res?.data || {};
        if (data.enabled === false) { state.disabled = true; return null; }
        const ad = data.ad;
        if (!ad || !SAFE_MEDIA.test(String(ad.image || ""))) return null;
        state.ready[surface] = { ...ad, fetchedAtMs: Date.now() }; // age is measured on this device's clock
        return state.ready[surface];
      })
      .catch(() => null)
      .finally(() => { delete state.inflight[surface]; });
    return state.inflight[surface];
  }

  function prefetchAll() {
    return Promise.all(SURFACES.map(prefetch));
  }

  /** The splash's choice: paid and real campaigns always win; a fresh test ad replaces only the packaged demo (or no ad). */
  function chooseSplashAd(pickedAd, slot) {
    if (pickedAd && (pickedAd.paid || !pickedAd.packaged)) return pickedAd;
    const surface = SURFACE_BY_SLOT[slot];
    if (!surface || state.disabled || !signedIn()) return pickedAd;
    const ad = state.ready[surface];
    if (!fresh(ad) || !SAFE_MEDIA.test(String(ad.image || ""))) {
      delete state.ready[surface];
      prefetch(surface);
      return pickedAd;
    }
    delete state.ready[surface];
    prefetch(surface); // the next splash gets its own ad
    return {
      title: ad.advertiser,
      body: "Test ad from the DOOH test feed",
      badge: "Test ad",
      image: ad.image,
      videoUrl: "",
      htmlBody: "",
      creativeType: "image",
      campaignId: ad.campaignId,
      advertiser: ad.advertiser,
      placementType: "dooh-feed",
      callToAction: "",
      sourceUrl: "",
      packaged: false,
      paid: false,
      doohFeed: true,
      surface
    };
  }

  /** Proof of play: once per ad shown, after the image has loaded. */
  async function confirmPlay(ad) {
    if (!ad?.doohFeed || !ad.surface || !ad.campaignId || state.played.has(ad)) return false;
    state.played.add(ad);
    const fn = callable("doohFeedSplashPlayed");
    if (!fn || !signedIn()) return false;
    try {
      const res = await fn({ surface: ad.surface, campaignId: ad.campaignId });
      return !!res?.data?.ok;
    } catch (_) {
      return false;
    }
  }


  /** Sign-out: drop fetched ads and ask again after the next sign-in. */
  function reset() {
    state.epoch += 1;
    state.disabled = false;
    state.ready = {};
    state.inflight = {};
  }

  root.FLOQRDoohFeed = { prefetch, prefetchAll, chooseSplashAd, confirmPlay, reset, SURFACE_BY_SLOT, _state: state };
})(typeof window !== "undefined" ? window : globalThis);
