/* Google Ad Manager test slot in the FLOQR app (staff only, test only).
 * When a Master Admin switches it on, FLOQR staff see a Google Publisher Tag (GPT) ad in the venue search
 * and ShoutOut splash in place of the packaged demo. Paid and real campaigns still win.
 * - Patrons never get the slot: the server answers { enabled: false } for anyone who is not staff.
 * - Google's script loads only after the staff member allows it on this device (consent step).
 * - Ads are requested as non-personalized. FLOQR sends Google no profile, uid or location.
 * ADR: docs/adr/0006-gam-test-slot.md
 */
(function (root) {
  "use strict";

  const GPT_SRC = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
  const CONSENT_KEY = "floqrGamTestConsent";
  const DECLINE_KEY = "floqrGamTestNotNow";
  const SLOT_ID = "floqrGamTestSlot";
  const SURFACE_BY_SLOT = {
    clubs: "search", events: "search", lounges: "search", "lounge-club": "search", "beach-clubs": "search",
    shoutout: "shoutout",
    translate: "translate"
  };
  const AD_UNIT_RE = /^\/\d{3,12}(\/[A-Za-z0-9._-]{1,100}){1,5}$/;

  const state = { config: { enabled: false }, epoch: 0, gpt: null, slot: null, setupQueued: false, refreshedAtMs: 0 };
  const REFRESH_EVERY_MS = 60 * 1000;

  function callable(name) {
    return root.firebase?.app?.().functions?.("us-central1")?.httpsCallable?.(name);
  }

  function signedIn() {
    return !!root.firebase?.auth?.().currentUser;
  }

  function storage(kind) {
    try { return root[kind] || null; } catch (_) { return null; }
  }

  function consentGiven() {
    try {
      const saved = JSON.parse(storage("localStorage")?.getItem(CONSENT_KEY) || "null");
      return pageChoice.allow || (!!saved && saved.choice === "allow" && Number(saved.v) === Number(state.config.consentVersion || 1));
    } catch (_) {
      return pageChoice.allow;
    }
  }

  /* Storage can throw (private mode, quota, blocked): the choice then lasts for this page only. */
  const pageChoice = { allow: false };

  function setConsent(choice) {
    pageChoice.allow = choice === "allow";
    try {
      const local = storage("localStorage");
      if (choice === "allow") {
        local?.setItem(CONSENT_KEY, JSON.stringify({ v: Number(state.config.consentVersion || 1), choice: "allow", at: Date.now() }));
        storage("sessionStorage")?.removeItem(DECLINE_KEY);
      } else if (choice === "withdraw") {
        local?.removeItem(CONSENT_KEY);
      } else {
        storage("sessionStorage")?.setItem(DECLINE_KEY, "1");
      }
    } catch (_) { /* keep the page-only choice */ }
  }

  function declinedThisSession() {
    try { return storage("sessionStorage")?.getItem(DECLINE_KEY) === "1"; } catch (_) { return false; }
  }

  /** Ask the server once per sign-in. Non-staff always get { enabled: false }. */
  async function refresh() {
    if (!signedIn()) return state.config;
    const fn = callable("adGamTestConfig");
    if (!fn) return state.config;
    const epoch = state.epoch;
    state.refreshedAtMs = Date.now();
    try {
      const res = await fn({});
      if (epoch !== state.epoch) return state.config;
      const data = res?.data || {};
      state.config = data.enabled === true && Array.isArray(data.surfaces) && AD_UNIT_RE.test(String(data.adUnitPath || ""))
        ? { enabled: true, surfaces: data.surfaces, adUnitPath: data.adUnitPath, size: data.size || [300, 250], consentVersion: data.consentVersion || 1 }
        : { enabled: false };
    } catch (_) {
      state.config = { enabled: false };
    }
    return state.config;
  }

  function reset() {
    state.epoch += 1;
    state.config = { enabled: false };
    state.refreshedAtMs = 0;
    destroySlot();
  }

  /** The splash's choice: paid and real campaigns win; for staff with the slot on, the GAM test replaces the packaged demo. */
  function chooseSplashAd(pickedAd, slot) {
    // A switch change in Master Admin reaches an open staff session within a minute (next splash after that).
    if (signedIn() && Date.now() - state.refreshedAtMs > REFRESH_EVERY_MS) refresh();
    if (pickedAd && (pickedAd.paid || !pickedAd.packaged)) return null;
    const surface = SURFACE_BY_SLOT[slot];
    const cfg = state.config;
    if (!surface || !cfg.enabled || !cfg.surfaces.includes(surface) || !signedIn()) return null;
    if (!consentGiven() && declinedThisSession()) return null;
    return { gamTest: true, surface, adUnitPath: cfg.adUnitPath, size: cfg.size, needsConsent: !consentGiven(), paid: false, packaged: false };
  }

  function loadGpt() {
    if (state.gpt) return state.gpt;
    root.googletag = root.googletag || { cmd: [] };
    if (!state.setupQueued) {
      // Queued once, however many times the script has to be retried.
      state.setupQueued = true;
      root.googletag.cmd.push(() => {
        const pubads = root.googletag.pubads();
        pubads.setPrivacySettings({ nonPersonalizedAds: true }); // no profile-based ads; FLOQR sends no user data
        pubads.addEventListener("slotRenderEnded", (event) => {
          if (event.slot !== state.slot) return;
          const note = root.document.querySelector("[data-gam-test-note]");
          if (note) note.hidden = !event.isEmpty;
        });
        root.googletag.enableServices();
      });
    }
    state.gpt = new Promise((resolve, reject) => {
      const s = root.document.createElement("script");
      s.async = true;
      s.src = GPT_SRC;
      s.onload = () => resolve(root.googletag);
      s.onerror = () => { state.gpt = null; s.remove?.(); reject(new Error("gpt_load_failed")); };
      root.document.head.appendChild(s);
    });
    return state.gpt;
  }

  function destroySlot() {
    if (!state.slot || !root.googletag?.destroySlots) { state.slot = null; return; }
    const old = state.slot;
    state.slot = null;
    root.googletag.cmd.push(() => root.googletag.destroySlots([old]));
  }

  function showSlot(media, ad, t, justAllowed = false) {
    const allowed = justAllowed ? `<p class="gam-test-allowed" role="status" aria-live="polite">✓ ${esc(t("ad.splash.gamAllowed", "Saved: Google ads are allowed on this device."))}</p>` : "";
    media.innerHTML = `<div class="gam-test-slot">${allowed}<div id="${SLOT_ID}" style="width:${Number(ad.size[0])}px;min-height:${Number(ad.size[1])}px"></div>
      <p class="sub small" data-gam-test-note hidden>${esc(t("ad.splash.gamEmpty", "Google returned no test ad this time."))}</p></div>`;
    destroySlot();
    loadGpt().then((gt) => {
      gt.cmd.push(() => {
        if (!root.document.getElementById(SLOT_ID)) return; // splash already closed
        if (state.slot) { gt.destroySlots([state.slot]); state.slot = null; } // an earlier splash queued before the script loaded
        const defined = gt.defineSlot(ad.adUnitPath, ad.size, SLOT_ID);
        if (!defined) return;
        state.slot = defined.addService(gt.pubads());
        gt.display(SLOT_ID);
      });
    }).catch(() => {
      const note = media.querySelector("[data-gam-test-note]");
      if (note) { note.textContent = t("ad.splash.gamBlocked", "Google's ad script could not load (blocked or offline)."); note.hidden = false; }
    });
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /** Draws the consent step or the slot into the splash media box. */
  function render(media, ad, { t = (k, f) => f, onDecline } = {}) {
    if (!media || !ad?.gamTest) return;
    if (!ad.needsConsent && consentGiven()) { showSlot(media, ad, t); return; }
    media.innerHTML = `<div class="gam-test-consent" role="group" aria-label="${esc(t("ad.splash.gamConsentTitle", "Staff test: Google ad"))}">
      <strong>${esc(t("ad.splash.gamConsentTitle", "Staff test: Google ad"))}</strong>
      <p>${esc(t("ad.splash.gamConsentBody", "This splash can show a Google Ad Manager test ad. Google will load its ad script on this device and may set cookies. Ads are non-personalized, and FLOQR sends Google no profile or location."))}</p>
      <div class="row"><button type="button" data-gam-allow>${esc(t("ad.splash.gamAllow", "Allow on this device"))}</button><button type="button" class="secondary" data-gam-not-now>${esc(t("ad.splash.gamNotNow", "Not now"))}</button></div></div>`;
    media.querySelector("[data-gam-allow]").addEventListener("click", (event) => {
      event.currentTarget.disabled = true; // one tap only; the confirmation replaces the card
      setConsent("allow");
      showSlot(media, { ...ad, needsConsent: false }, t, true);
    });
    media.querySelector("[data-gam-not-now]").addEventListener("click", () => {
      setConsent("not_now");
      if (typeof onDecline === "function") onDecline();
    });
  }

  root.FLOQRGamTest = { refresh, reset, chooseSplashAd, render, setConsent, consentGiven, SURFACE_BY_SLOT, _state: state };
})(typeof window !== "undefined" ? window : globalThis);
