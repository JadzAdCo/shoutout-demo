/* FloqR OIDC authorize — reuses the current FloqR session. No parallel signup. */
(function (global) {
  "use strict";

  let continuing = false;

  // A quiet renewal must never be sent to Search sign-in by the session shell's requireSignIn,
  // which runs on DOMContentLoaded; this script runs before that, so mark the page public now.
  if (new URLSearchParams(location.search).get("prompt") === "none") {
    document.body?.setAttribute("data-floqr-public", "");
  }

  // Studio signs in like FloqR itself (owner decision, Dec 12 2026): after the patron has
  // pressed Continue once on this device, later sign-ins for the same account go straight
  // through. A draft attach always asks again, because it moves a guest draft.
  const CONSENT_PREFIX = "floqr-oidc-consent:";
  function consentKey(clientId, uid) {
    return `${CONSENT_PREFIX}${clientId}:${uid}`;
  }
  // Kept 90 days on this device only (docs/RECORD-OF-PROCESSING.md, device storage). Cancel forgets it.
  const CONSENT_TTL_MS = 90 * 24 * 60 * 60 * 1000;
  function consentRemembered(clientId, uid) {
    try {
      if (!clientId || !uid) return false;
      const until = Number(localStorage.getItem(consentKey(clientId, uid)) || 0);
      if (until > Date.now()) return true;
      localStorage.removeItem(consentKey(clientId, uid));
      return false;
    } catch (_) {
      return false;
    }
  }
  function rememberConsent(clientId, uid) {
    try {
      if (clientId && uid) localStorage.setItem(consentKey(clientId, uid), String(Date.now() + CONSENT_TTL_MS));
    } catch (_) {
      /* private mode: the patron is simply asked again next time */
    }
  }
  function forgetConsent(clientId, uid) {
    try {
      if (clientId && uid) localStorage.removeItem(consentKey(clientId, uid));
    } catch (_) {
      /* nothing stored */
    }
  }

  // prompt=none: Studio is renewing quietly. Never show a page; answer exactly once.
  let answered = false;
  function isSilent() {
    return params().prompt === "none";
  }

  function t(key, fallback) {
    return global.FLOQRI18n?.t?.(key) || fallback;
  }
  function byId(id) {
    return document.getElementById(id);
  }
  function setStatus(msg, kind) {
    ["oidcStatus", "oidcConsentStatus"].forEach((id) => {
      const el = byId(id);
      if (!el) return;
      el.textContent = msg || "";
      el.classList.toggle("is-error", kind === "error");
      el.classList.toggle("is-busy", kind === "busy");
    });
  }
  function params() {
    return Object.fromEntries(new URLSearchParams(location.search));
  }

  function oidcErrorMessage(err) {
    const code = String(err?.code || "").toLowerCase();
    const msg = String(err?.message || err || "");
    const blob = `${code} ${msg}`;
    if (/unauthenticated|auth\/?/.test(blob) && /sign.?in|unauth/i.test(blob)) {
      return t("page.sinema.signInHint", "Sign in on Search / My Profile to continue. This page reuses your FloqR session — there is no second signup.");
    }
    if (/not-found|unimplemented|internal|404|not found/.test(blob)) {
      return t(
        "page.oidc.statusUnavailable",
        "Continue did not complete. FloqR authorize is not live yet."
      );
    }
    return msg || t("page.oidc.statusUnavailable", "Continue did not complete. FloqR authorize is not live yet.");
  }

  function showConsent(user) {
    byId("oidcGate")?.classList.add("hidden");
    byId("oidcConsent")?.classList.remove("hidden");
    const line = byId("oidcUserLine");
    if (line) line.textContent = user.displayName || user.email || user.uid;
    if (!continuing) {
      setStatus(t("page.oidc.statusReady", "Signed in. Continue to send FloqMedia an authorization code."));
    }
  }

  function setContinueBusy(busy) {
    const btn = byId("oidcContinueBtn");
    if (!btn) return;
    btn.disabled = !!busy;
    btn.classList.toggle("is-busy", !!busy);
    btn.setAttribute("aria-busy", busy ? "true" : "false");
    btn.textContent = busy
      ? t("page.oidc.statusWorking", "Sending you to Spatial Studio…")
      : t("page.oidc.continue", "Continue");
  }

  async function continueOidc() {
    if (continuing) return;
    continuing = true;
    setContinueBusy(true);
    setStatus(t("page.oidc.statusWorking", "Sending you to Spatial Studio…"), "busy");
    try {
      const fn = firebase.app().functions("us-central1").httpsCallable("issueFloqrOidcAuthCode");
      const q = params();
      const guest = byId("oidcGuestConfirm");
      const res = await fn({
        client_id: q.client_id,
        redirect_uri: q.redirect_uri,
        response_type: q.response_type,
        scope: q.scope,
        code_challenge: q.code_challenge,
        code_challenge_method: q.code_challenge_method,
        state: q.state,
        nonce: q.nonce,
        attachGuestDraft: !!(guest && guest.checked),
        draft_id: q.draft_id || ""
      });
      const redirect = res?.data?.redirect;
      if (!redirect) throw new Error("missing_redirect");
      rememberConsent(q.client_id, firebase.auth().currentUser?.uid);
      location.replace(redirect);
    } catch (err) {
      const code = String(err?.code || "").toLowerCase();
      // The server refused the client or redirect: never send the browser there.
      const refused = /invalid-argument|permission-denied/.test(code);
      if (isSilent()) {
        if (refused) {
          answered = true;
          return;
        }
        returnError(/unauthenticated/.test(code) ? "login_required" : "server_error");
        return;
      }
      continuing = false;
      setContinueBusy(false);
      // An automatic Continue failed: show the consent card so Continue and Cancel are reachable.
      const user = firebase.auth().currentUser;
      if (user) showConsent(user);
      setStatus(oidcErrorMessage(err), "error");
    }
  }

  /** Send the patron back to Studio with an OAuth error code, only to an allowed callback. */
  function returnError(code) {
    const q = params();
    const silent = isSilent();
    if (silent) {
      if (answered) return;
      answered = true;
    }
    try {
      const url = new URL(q.redirect_uri);
      const host = url.hostname;
      const pathOk = url.pathname === "/auth/callback" || url.pathname === "/spatial-studio/auth/callback";
      const studioHost = host === "studio.floqmedia.com";
      const legacyHost = host === "www.floqmedia.com" || host === "floqmedia.com";
      const localHost = host === "localhost" || host === "127.0.0.1";
      const allowed = pathOk && (
        ((studioHost || legacyHost) && url.protocol === "https:") || (localHost && !silent)
      );
      if (!allowed) {
        if (!silent) location.replace("./");
        return;
      }
      if (q.state) url.searchParams.set("state", q.state);
      url.searchParams.set("error", code);
      location.replace(url.toString());
    } catch (_) {
      location.replace("./");
    }
  }

  function deny() {
    const q = params();
    forgetConsent(q.client_id, firebase.auth().currentUser?.uid);
    returnError("access_denied");
  }

  function boot() {
    if (global.FLOQRNav?.applyGlobalBack) global.FLOQRNav.applyGlobalBack();
    if (global.FLOQRI18n?.apply) global.FLOQRI18n.apply(document);
    if (!global.firebase?.apps?.length && global.firebaseConfig) firebase.initializeApp(global.firebaseConfig);
    const q = params();
    if (q.client_id && q.client_id !== "floqmedia-spatial-studio") {
      setStatus(t("page.oidc.wrongClient", "This sign-in is only for FloqMedia Spatial Studio."), "error");
    }
    byId("oidcContinueBtn")?.addEventListener("click", () => {
      continueOidc();
    });
    byId("oidcDenyBtn")?.addEventListener("click", deny);
    if (!global.FLOQRSessionShell) {
      if (isSilent()) returnError("server_error");
      setStatus("Session shell missing.", "error");
      return;
    }
    // prompt=none: Studio is renewing quietly. Never show a page; answer with a code or an error.
    const silent = q.prompt === "none";
    const shell = global.FLOQRSessionShell.bind({
      auth: firebase.auth(),
      chrome: "[data-floqr-auth-chrome]",
      loginButtons: "[data-floqr-login-btn]",
      statusEl: "#oidcStatus",
      autoRedirect: !silent,
      onUser: (user) => {
        const remembered = !q.draft_id && q.prompt !== "consent" && consentRemembered(q.client_id, user.uid);
        if (silent) {
          if (answered || continuing) return;
          if (remembered) continueOidc();
          else returnError("consent_required");
          return;
        }
        if (global.FLOQRSessionShell.popupBlocked?.("#oidcStatus")) return;
        if (remembered) {
          continueOidc();
          return;
        }
        showConsent(user);
      }
    });
    if (silent) {
      Promise.resolve(shell?.ready).then((user) => {
        if (!user && !continuing) returnError("login_required");
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
