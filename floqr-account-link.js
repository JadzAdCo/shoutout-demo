/* Owner-confirmed account link. After a sign-in that matches an older FLOQR account the patron sees only the
   edges of that account's email or mobile (server-masked). Yes = type the full identifier (3 tries) and sign in to
   that other account on a second Firebase app, then the server merges this login into it and signs the patron in. */
(function (root) {
  "use strict";

  const PROVIDERS = {
    "google.com": {label: "Google", make: () => new root.firebase.auth.GoogleAuthProvider()},
    "microsoft.com": {label: "Microsoft", make: () => new root.firebase.auth.OAuthProvider("microsoft.com")},
    "facebook.com": {label: "Facebook", make: () => new root.firebase.auth.FacebookAuthProvider()}
  };

  const t = (key, fallback) => root.FLOQRI18n?.t?.(key) || fallback;
  const call = name => root.firebase.app().functions("us-central1").httpsCallable(name);
  const code = error => String(error?.details?.code || error?.code || "").replace(/^functions\//, "");

  function el(tag, attrs = {}, text = "") {
    const node = root.document.createElement(tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
    if (text) node.textContent = text;
    return node;
  }

  /* info = {requestId, linkKind, linkMasked, linkProviders, message}. Resolves "linked" or "declined". */
  function open(info) {
    return new Promise(resolve => {
      const backdrop = el("div", {class: "floqr-link-backdrop", role: "dialog", "aria-modal": "true", "aria-labelledby": "floqrLinkTitle"});
      const card = el("div", {class: "floqr-link-card"});
      const title = el("h2", {id: "floqrLinkTitle"}, `${t("accountLink.title", "Duplicate account detected.")} ${t("accountLink.question", "Know this person?")}`);
      const masked = el("div", {class: "floqr-link-masked"}, info.linkMasked || info.maskedIdentifier || "");
      const status = el("div", {class: "floqr-link-status", "aria-live": "polite"});
      const row = el("div", {class: "floqr-link-row"});
      const yes = el("button", {type: "button"}, t("accountLink.yes", "Yes"));
      const no = el("button", {type: "button"}, t("accountLink.no", "No"));
      row.append(yes, no);
      card.append(title, masked, row, status);
      backdrop.append(card);
      root.document.body.append(backdrop);
      const say = (text, isError) => { status.textContent = text; status.dataset.error = isError ? "1" : ""; };
      const close = result => { backdrop.remove(); resolve(result); };

      no.addEventListener("click", async () => {
        try { await call("accountLinkDecline")({requestId: info.requestId}); } catch (_) {}
        close("declined");
      });

      yes.addEventListener("click", () => {
        row.remove();
        const hint = el("p", {}, t("accountLink.type", "To unlock, type the full email or mobile number shown above."));
        const input = el("input", {type: info.linkKind === "email" ? "email" : "tel", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": hint.textContent});
        const providers = (info.linkProviders || []).filter(p => PROVIDERS[p]);
        const actions = el("div", {class: "floqr-link-row"});
        if (!providers.length) say(t("accountLink.noProvider", "That account signs in another way. Sign in with it directly instead."), true);
        providers.forEach(id => {
          const button = el("button", {type: "button"}, `${PROVIDERS[id].label}: ${t("accountLink.signIn", "Sign in to that account")}`);
          button.addEventListener("click", () => confirm(id, input, button));
          actions.append(button);
        });
        card.insertBefore(hint, status);
        card.insertBefore(input, status);
        card.insertBefore(actions, status);
        input.focus();
      });

      async function confirm(providerId, input, button) {
        const typed = input.value.trim();
        if (!typed) { input.focus(); return; }
        button.disabled = true;
        say("");
        let proofApp;
        try {
          proofApp = root.firebase.apps.find(a => a.name === "linkProof") || root.firebase.initializeApp(root.firebase.app().options, "linkProof");
          const result = await proofApp.auth().signInWithPopup(PROVIDERS[providerId].make());
          const otherIdToken = await result.user.getIdToken(true);
          const response = await call("accountLinkConfirm")({requestId: info.requestId, typedIdentifier: typed, otherIdToken});
          say(t("accountLink.done", "Linked. Signing you in…"));
          await root.firebase.auth().signInWithCustomToken(response.data.customToken);
          close("linked");
        } catch (error) {
          const c = code(error);
          if (c === "mismatch") say(t("accountLink.mismatch", "That does not match. {n} tries left.").replace("{n}", String(error?.details?.attemptsLeft ?? "")), true);
          else if (c === "locked") say(t("accountLink.locked", "Too many tries. Try again in 24 hours."), true);
          else say(t("accountLink.error", "Could not link the accounts. Sign in again."), true);
          button.disabled = false;
        } finally {
          try { await proofApp?.auth().signOut(); } catch (_) {}
        }
      }
    });
  }

  root.FLOQRAccountLink = {open};
})(typeof window !== "undefined" ? window : this);
