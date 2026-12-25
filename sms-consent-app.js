/* SMS Consent Grant page — records smsNotificationConsent on the signed-in user. */
(function () {
  "use strict";

  const auth = firebase.auth();
  const db = firebase.firestore();

  function byId(id) {
    return document.getElementById(id);
  }

  /* s3.4.027: every status line goes through the page language (11 languages). */
  function L(key, english, vars) {
    let text = english;
    try {
      const out = window.FLOQRI18n?.t?.(key, vars);
      if (out && out !== key) return out;
    } catch (_) { /* packs not loaded yet */ }
    Object.entries(vars || {}).forEach(([name, value]) => { text = text.split(`{${name}}`).join(String(value)); });
    return text;
  }

  // s3.4.038: keep the error code (e.g. auth/popup-blocked) on screen after the translated line, for support.
  function detail(error) {
    const code = String(error?.code || "").trim();
    return code ? ` (${code})` : "";
  }

  // The status line is kept as a function so it can be redrawn when the language changes.
  let lastStatus = null;
  function setStatus(render) {
    const el = byId("smsConsentStatus");
    lastStatus = render;
    if (!el) return;
    el.removeAttribute("data-i18n");
    el.textContent = render();
  }
  window.addEventListener("floqr:ui-language", () => {
    if (lastStatus) setStatus(lastStatus);
  });

  function setControlsEnabled(user) {
    const signedIn = !!user;
    if (byId("smsConsentSaveBtn")) byId("smsConsentSaveBtn").disabled = !signedIn;
    if (byId("smsConsentWithdrawBtn")) byId("smsConsentWithdrawBtn").disabled = !signedIn;
    if (byId("smsConsentSignInBtn")) byId("smsConsentSignInBtn").classList.toggle("hidden", signedIn);
    if (byId("smsConsentGrantCheck")) byId("smsConsentGrantCheck").disabled = !signedIn;
  }

  async function loadConsent(user) {
    if (!user) {
      setStatus(() => L("pg.smsConsent.signInToGrant", "Sign in to grant or withdraw SMS notification consent."));
      setControlsEnabled(null);
      return;
    }
    setControlsEnabled(user);
    try {
      const snap = await db.collection("users").doc(user.uid).get();
      const profile = snap.exists ? snap.data() || {} : {};
      const on = !!profile.smsNotificationConsent;
      if (byId("smsConsentGrantCheck")) byId("smsConsentGrantCheck").checked = on;
      const email = user.email || "";
      if (on) setStatus(() => L("pg.smsConsent.statusOn", "SMS consent is ON for {email}. Manage it anytime under My Privacy.", {email: email || L("pg.smsConsent.thisAccount", "this account")}));
      else setStatus(() => L("pg.smsConsent.signedInAs", "Signed in as {email}. Check the box and save to opt in for SMS notifications.", {email: email || L("pg.smsConsent.thisAccount", "this account")}));
    } catch (error) {
      console.warn("sms consent: loadFailed", error?.code || "", error?.message || error);
      setStatus(() => L("pg.smsConsent.loadFailed", "Could not load consent status.") + detail(error));
    }
  }

  async function saveConsent(enabled) {
    const user = auth.currentUser;
    if (!user) {
      setStatus(() => L("pg.smsConsent.signInRequired", "Sign in required."));
      return;
    }
    if (enabled && !byId("smsConsentGrantCheck")?.checked) {
      setStatus(() => L("pg.smsConsent.checkBox", "Check the consent box before saving."));
      return;
    }
    try {
      if (enabled) setStatus(() => L("pg.smsConsent.saving", "Saving SMS consent…"));
      else setStatus(() => L("pg.smsConsent.withdrawing", "Withdrawing SMS consent…"));
      const payload = {
        smsNotificationConsent: !!enabled,
        notifySms: !!enabled,
        smsNotifications: !!enabled,
        smsNotificationConsentAt: firebase.firestore.FieldValue.serverTimestamp(),
        smsNotificationConsentSource: "sms-consent.html",
        privacyUpdatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      // Marketing is never part of this consent; withdrawing also clears any old marketing flag.
      if (!enabled) payload.marketingSmsConsent = false;
      await db.collection("users").doc(user.uid).set(payload, {merge: true});
      await db.collection("privacyConsents").add({
        uid: user.uid,
        email: user.email || "",
        smsNotificationConsent: !!enabled,
        source: "sms-consent.html",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      if (byId("smsConsentGrantCheck")) byId("smsConsentGrantCheck").checked = !!enabled;
      if (enabled) setStatus(() => L("pg.smsConsent.saved", "SMS consent saved. You can change this anytime on My Privacy."));
      else setStatus(() => L("pg.smsConsent.withdrawn", "SMS consent withdrawn. You will no longer be targeted for optional SMS notifications."));
    } catch (error) {
      console.warn("sms consent: saveFailed", error?.code || "", error?.message || error);
      setStatus(() => L("pg.smsConsent.saveFailed", "Could not save SMS consent.") + detail(error));
    }
  }

  function bind() {
    byId("smsConsentSignInBtn")?.addEventListener("click", async () => {
      try {
        setStatus(() => L("pg.smsConsent.openingGoogle", "Opening Google sign-in…"));
        await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
      } catch (error) {
        console.warn("sms consent: signInFailed", error?.code || "", error?.message || error);
      setStatus(() => L("pg.smsConsent.signInFailed", "Sign-in failed.") + detail(error));
      }
    });
    byId("smsConsentSaveBtn")?.addEventListener("click", () => saveConsent(true));
    byId("smsConsentWithdrawBtn")?.addEventListener("click", () => saveConsent(false));
    auth.onAuthStateChanged((user) => loadConsent(user));
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bind);
  } else {
    bind();
  }
})();
