/* FLOQR privacy preferences + GPC / Do Not Sell signals.
 * Design notes: .cursor/rules/design-notes-privacy-compliance-safe-rollout.mdc
 */
(function (global) {
  "use strict";

  const POLICY_VERSION = "s3.0.103";
  const GPC_STORAGE_KEY = "floqrGpcApplied:v1";

  function truthy(value) {
    if (value === true || value === 1) return true;
    const s = String(value == null ? "" : value).trim().toLowerCase();
    return s === "1" || s === "true" || s === "yes" || s === "on";
  }

  function falsyExplicit(value) {
    if (value === false || value === 0) return true;
    const s = String(value == null ? "" : value).trim().toLowerCase();
    return s === "0" || s === "false" || s === "no" || s === "off";
  }

  function detectGpc() {
    try {
      if (global.navigator && global.navigator.globalPrivacyControl === true) return true;
    } catch (_) { /* ignore */ }
    return false;
  }

  function readLocalGpcStamp() {
    try {
      return global.localStorage?.getItem(GPC_STORAGE_KEY) || "";
    } catch (_) {
      return "";
    }
  }

  function stampLocalGpc() {
    try {
      global.localStorage?.setItem(GPC_STORAGE_KEY, new Date().toISOString());
    } catch (_) { /* ignore */ }
  }

  /**
   * True only when the person confirmed the US as their country of residence (residenceCountry).
   * countryCode / country are the address country, which sign-up can fill from a guess, so they don't count.
   */
  function isUnitedStates(profile = {}) {
    return String(profile.residenceCountry || "").trim().toUpperCase() === "US";
  }

  /**
   * Personalized ads / sale-or-share of profile tags — false when opted out or GPC.
   * No answer yet: allowed in the United States only; elsewhere (or not confirmed) it needs a yes.
   */
  function allowsPersonalizedAds(profile = {}) {
    if (detectGpc()) return false;
    if (truthy(profile.doNotSellOrShare)) return false;
    if (falsyExplicit(profile.dataSharingConsent)) return false;
    if (truthy(profile.dataSharingConsent)) return true;
    // No ad answer: a "no" to the tracking question counts as a no here too.
    return isUnitedStates(profile) && !falsyExplicit(profile.analyticsConsent);
  }

  /**
   * Marketing SMS/email: explicit false blocks; unset allowed until cutover (grandfather).
   * Pass enforceOptIn true after cutover to require marketingConsent === true.
   */
  function allowsMarketing(profile = {}, {enforceOptIn = false} = {}) {
    if (falsyExplicit(profile.marketingConsent)) return false;
    if (truthy(profile.doNotSellOrShare) && !truthy(profile.marketingConsent)) return false;
    if (enforceOptIn) return truthy(profile.marketingConsent);
    return true;
  }

  function patchFromGpc(profile = {}) {
    if (!detectGpc()) return null;
    stampLocalGpc();
    if (truthy(profile.doNotSellOrShare) && readLocalGpcStamp()) return null;
    return {
      doNotSellOrShare: true,
      gpcAppliedAt: new Date().toISOString(),
      privacyPolicyVersionAccepted: profile.privacyPolicyVersionAccepted || POLICY_VERSION
    };
  }

  global.FLOQRPrivacyPrefs = {
    POLICY_VERSION,
    detectGpc,
    allowsPersonalizedAds,
    isUnitedStates,
    allowsMarketing,
    patchFromGpc,
    truthy,
    falsyExplicit
  };
})(typeof window !== "undefined" ? window : globalThis);
