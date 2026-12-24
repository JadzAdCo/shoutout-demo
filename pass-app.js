/* Public door pass viewer — pass.html?t=<token>
   s3.4.023: every line on the page follows the UI language (11 languages) and is redrawn when the
   language changes, with English as the fallback before floqr-i18n.js has loaded. */
(function () {
  "use strict";

  function qs(name) {
    try { return new URL(location.href).searchParams.get(name) || ""; }
    catch (_) { return ""; }
  }

  function byId(id) { return document.getElementById(id); }

  /** UI-language text for `key`, or the English line with {vars} filled in. */
  const L = (key, en, vars) => {
    const dict = vars || {};
    try {
      const out = window.FLOQRI18n?.t?.(key, dict);
      if (out && out !== key) return out;
    } catch (_) {}
    return String(en).replace(/\{(\w+)\}/g, (m, name) => (Object.prototype.hasOwnProperty.call(dict, name) ? String(dict[name]) : m));
  };

  // What the page knows so far; render() turns it into text in the current language.
  const view = {token: "", phase: "loading", row: null, errorMessage: ""};

  function statusLine(state, reason) {
    if (state === "revoked" && reason === "cancelledRefunded") return L("pass.page.cancelledRefunded", "This table was cancelled and refunded, so this pass no longer works.");
    if (state === "revoked") return L("pass.page.revoked", "This pass was revoked. Ask the table owner or the venue for a new one.");
    if (state === "expired") return L("pass.page.expired", "This pass has expired.");
    if (state === "used") return L("pass.page.used", "Already checked in at the door.");
    return L("pass.page.showAtDoor", "Show this QR at the door with ID 21+.");
  }

  function render() {
    const title = byId("passTitle");
    const meta = byId("passMeta");
    const status = byId("passStatus");
    const owner = byId("passOwner");
    const chip = byId("passChip");
    const qrHost = byId("passQr");
    const row = view.row || {};

    if (view.phase === "missing") {
      if (title) title.textContent = L("pass.page.title", "Door pass");
      if (meta) meta.textContent = L("pass.page.missingToken", "Missing pass token. Open your pass from My Profile.");
      if (status) status.textContent = L("pass.page.noToken", "No token in URL.");
      return;
    }
    if (view.phase === "loading") {
      if (title) title.textContent = L("pass.page.title", "Door pass");
      if (meta) meta.textContent = L("pass.page.loading", "Loading pass…");
      return;
    }
    if (view.phase === "error") {
      if (title) title.textContent = L("pass.page.title", "Door pass");
      // An unknown or forged token must not look like a network blip at the door.
      if (view.errorCode === "not-found") {
        if (meta) meta.textContent = L("pass.page.notRecognizedMeta", "This QR does not match any FLOQR pass.");
        if (status) status.textContent = L("pass.page.notRecognized", "Pass not recognized.");
        if (qrHost) qrHost.classList.add("is-dead");
        return;
      }
      if (meta) meta.textContent = L("pass.page.showAtDoor", "Show this QR at the door with ID 21+.");
      // Server error text is English; show the translated line and keep the detail in the console.
      if (status) status.textContent = L("pass.page.loadFailed", "Could not load pass details.");
      return;
    }

    if (title) title.textContent = row.venueName || L("pass.page.title", "Door pass");
    // s3.4.015: Unused (Green) / Used (SkyBlue) / Revoked (Red) / Expired (Purple).
    const passStatus = window.FLOQRPassStatus;
    const state = passStatus ? passStatus.stateOf(row) : "unused";
    if (chip && passStatus) chip.innerHTML = passStatus.chip(row);
    if (meta) {
      const size = Number(row.partySize);
      const party = size > 0 ? L("pass.page.partyOf", "Party of {n}", {n: size}) : "";
      const bits = [nightText(row.night), row.label, party].filter(Boolean);
      meta.textContent = bits.join(" · ") || L("pass.page.showAtDoor", "Show this QR at the door with ID 21+.");
    }
    if (owner) {
      const lines = [];
      if (row.ownerName) lines.push(L("pass.page.tableOwner", "Table owner: {name}", {name: row.ownerName}));
      if (row.guestName && row.guestName !== row.ownerName) lines.push(L("pass.page.guest", "Guest: {name}", {name: row.guestName}));
      owner.textContent = lines.join(" · ");
    }
    const dead = state === "revoked" || state === "expired";
    if (qrHost) qrHost.classList.toggle("is-dead", dead);
    if (status) status.textContent = statusLine(state, passStatus ? passStatus.reasonOf(row) : "");
  }

  /** s3.5.071: the signed-in table owner gets "Send to friends"; everyone else sees only the pass. */
  function offerSend(token) {
    const link = byId("passSend");
    if (!link || view.phase !== "ready" || !firebase.auth) return;
    firebase.auth().onAuthStateChanged(async user => {
      link.classList.add("hidden");
      if (!user) return;
      try {
        const res = await firebase.app().functions("us-central1").httpsCallable("resolvePassToken")({token});
        const id = String(res.data?.sendReservationId || "");
        if (!id) return;
        link.href = `./patron-portal.html?tab=passes&send=${encodeURIComponent(id)}`;
        link.classList.remove("hidden");
      } catch (_) { /* the pass itself is already on screen */ }
    });
  }

  /* s3.5.080 (ADR 0034): a signed-in patron sees the pass in their own language and site chrome, on any device. */
  function followPatron() {
    if (!firebase.auth || !firebase.firestore) return;
    firebase.auth().onAuthStateChanged(async user => {
      if (!user) return;
      try {
        const profile = (await firebase.firestore().collection("users").doc(user.uid).get()).data() || {};
        window.FLOQRChromeScheme?.hydrateFromProfile?.(profile);
        const code = window.FLOQRI18n?.normalizeCode?.(profile.uiLanguage || profile.languageSettings?.preferredLanguage || profile.preferredLanguage);
        if (code) await window.FLOQRI18n.setLanguage(code, {persist: false});
      } catch (error) {
        console.warn("pass page profile", error?.message || error);
      }
    });
  }

  function nightText(night) {
    const day = new Date(`${night}T00:00:00Z`);
    if (!night || Number.isNaN(day.getTime())) return night || "";
    return day.toLocaleDateString(window.FLOQRI18n?.getLanguage?.() || "en", {weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
  }

  async function boot() {
    const token = String(qs("t") || qs("token") || "").trim();
    const tokenEl = byId("passToken");
    const qrHost = byId("passQr");
    view.token = token;

    if (!token) {
      view.phase = "missing";
      render();
      return;
    }

    if (tokenEl) tokenEl.textContent = token;
    render();
    try {
      window.FLOQRQr?.render?.(qrHost, token, {size: 200});
    } catch (_) { /* ignore */ }

    try {
      if (!firebase.apps.length && window.firebaseConfig) firebase.initializeApp(window.firebaseConfig);
      const call = firebase.app().functions("us-central1").httpsCallable("resolvePassToken");
      const res = await call({token});
      view.row = res.data || {};
      view.phase = "ready";
    } catch (err) {
      view.phase = "error";
      view.errorMessage = err?.message || "";
      view.errorCode = String(err?.code || "").replace(/^functions\//, "");
      try { console.warn("resolvePassToken failed", view.errorMessage); } catch (_) {}
    }
    render();
    offerSend(token);
    followPatron();

    try { window.FLOQRNav?.applyGlobalBack?.("floqrGlobalBack"); } catch (_) {}
    try { window.FLOQRNav?.bindHomeLogos?.(); } catch (_) {}
  }

  window.addEventListener("floqr:ui-language", render);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
