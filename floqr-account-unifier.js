/* Client helper: required E.164 mobile is the FLOQR account unifier. */
(function (root) {
  "use strict";

  function t(key, fallback) {
    return root.FLOQRI18n?.t?.(key) || fallback;
  }

  function callable(name) {
    return root.firebase.app().functions("us-central1").httpsCallable(name);
  }

  function claimErrorCode(error) {
    return String(error?.details?.code || error?.code || "").replace(/^functions\//, "");
  }

  function isPhoneInUse(error) {
    const code = claimErrorCode(error);
    return code === "phone_in_use" || code === "already-exists";
  }

  function isMergedAccount(errorOrProfile) {
    if (errorOrProfile && typeof errorOrProfile.accountStatus === "string") {
      return errorOrProfile.accountStatus === "merged" || !!errorOrProfile.mergedInto;
    }
    const code = claimErrorCode(errorOrProfile);
    return code === "account_merged" || code === "failed-precondition";
  }

  function signInHref(flag) {
    const query = new URLSearchParams({profileRequired: "sign-in"});
    if (flag) query.set(flag, "1");
    return `./?${query.toString()}`;
  }

  async function redirectExistingSignIn(flag, message) {
    try {
      await root.firebase.auth().signOut();
    } catch (_) {}
    root.location.replace(signInHref(flag));
    return {ok: false, redirected: true, message};
  }

  async function claimRequiredPhone(phoneE164, statusEl) {
    const phone = String(phoneE164 || "").trim();
    if (!phone) {
      const message = t("profile.phone.required", "Mobile is required. Enter your mobile number in international format.");
      if (statusEl) statusEl.textContent = message;
      return {ok: false, message};
    }
    try {
      const result = await callable("claimPatronPhone")({phone});
      return {ok: true, phoneE164: result?.data?.phoneE164 || phone};
    } catch (error) {
      if (isPhoneInUse(error)) {
        const message = t("profile.phone.inUse", "This mobile is already on a FLOQR account. Sign in with that account. Same phone means the same person.");
        if (statusEl) statusEl.textContent = message;
        // s3.5.004: keep this sign-in and the form. Signing out and redirecting here lost the patron's typing
        // and, with ?start=search, sent them round in a loop (15 Dec bug report).
        return {ok: false, phoneInUse: true, message};
      }
      if (isMergedAccount(error) && /merged/i.test(String(error?.message || ""))) {
        const message = t("profile.phone.merged", "This sign-in was merged into another FLOQR account. Sign in with that account.");
        if (statusEl) statusEl.textContent = message;
        return redirectExistingSignIn("accountMerged", message);
      }
      const message = error?.message || t("portal.phone.invalid", "Enter a valid mobile number for SMS and WhatsApp.");
      if (statusEl) statusEl.textContent = message;
      return {ok: false, message};
    }
  }

  const SIGNIN_CONFLICT_KEY = "floqr.signInConflict";

  /* After any sign-in: if this email or mobile is already on another (older) patron profile,
     sign out and keep the masked hint for the login screen. Fails open if the check is unreachable. */
  async function checkSignInConflict() {
    let result;
    try {
      result = (await callable("checkSignInConflict")({}))?.data || {};
    } catch (error) {
      console.warn("checkSignInConflict unavailable", error?.code || error?.message || error);
      return {ok: true, conflict: false};
    }
    if (!result.conflict) return {ok: true, conflict: false};
    if (result.code === "account_merged" && result.canSignInAsMain) {
      try {
        const main = (await callable("accountLinkSignInAsMain")({}))?.data || {};
        if (main.customToken) {
          await root.firebase.auth().signInWithCustomToken(main.customToken);
          return {ok: false, conflict: true, relinked: true, message: ""};
        }
      } catch (error) {
        console.warn("accountLinkSignInAsMain failed", error?.code || error?.message || error);
      }
    }
    if (result.canLink && root.FLOQRAccountLink?.open) {
      // Keep this sign-in open: the dialog asks "Know this person?" and either links it or signs out.
      const message = String(result.message || "");
      const outcome = await root.FLOQRAccountLink.open(result);
      if (outcome === "linked") return {ok: false, conflict: true, relinked: true, message: ""};
      try { root.sessionStorage.setItem(SIGNIN_CONFLICT_KEY, message); } catch (_) {}
      try { await root.firebase.auth().signOut(); } catch (_) {}
      return {ok: false, conflict: true, message, maskedIdentifier: String(result.maskedIdentifier || "")};
    }
    const message = String(result.message || t("auth.alreadyHaveAccount", "You already have a FLOQR account. Sign in with that instead."));
    try { root.sessionStorage.setItem(SIGNIN_CONFLICT_KEY, message); } catch (_) {}
    try { await root.firebase.auth().signOut(); } catch (_) {}
    return {ok: false, conflict: true, message, maskedIdentifier: String(result.maskedIdentifier || "")};
  }

  function takeSignInConflictMessage() {
    try {
      const message = root.sessionStorage.getItem(SIGNIN_CONFLICT_KEY) || "";
      if (message) root.sessionStorage.removeItem(SIGNIN_CONFLICT_KEY);
      return message;
    } catch (_) {
      return "";
    }
  }

  root.FLOQRAccountUnifier = {
    claimRequiredPhone,
    checkSignInConflict,
    takeSignInConflictMessage,
    isMergedAccount,
    signInHref
  };
})(typeof window !== "undefined" ? window : this);
