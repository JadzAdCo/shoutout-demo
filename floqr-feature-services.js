/* FLOQR Features & Services — feature link visibility (linkState), Search tiles, test-feature page guard.
   Design notes: .cursor/rules/design-notes-feature-services.mdc */
(function (root) {
  "use strict";
  if (root.FLOQRFeatureServices) return;

  const COLLECTION = "featureServices";
  const BETA_COLLECTION = "betaTesters";
  const GUARD_TIMEOUT_MS = 8000;

  // Mirrors functions/feature-services-core.js FEATURE_CATALOG (keys, routes, defaults).
  const CATALOG = Object.freeze([
    {key: "shoutOut", label: "ShoutOut", patronGate: "shoutOut", buttonIds: ["shoutoutBtnCard", "clubShoutoutBtn"], route: "./?start=shoutout", sortOrder: 10, IsFeatureEnabled: 1, IsTestFeature: 0},
    {key: "mingl", label: "Mingl", patronGate: "mingl", buttonIds: ["minglBtnCard", "confirmGoMinglBtn"], route: "./?start=mingl", sortOrder: 20, IsFeatureEnabled: 0, IsTestFeature: 1},
    {key: "bartr", label: "Trade by BartR", patronGate: "bartr", buttonIds: ["bartrBtnCard", "confirmGoBartrBtn"], route: "./commerce.html?from=search", sortOrder: 30, IsFeatureEnabled: 0, IsTestFeature: 1},
    {key: "rydr", label: "RydR", patronGate: "rydr", buttonIds: ["rydrBtnCard"], route: "./rydr.html?from=search", sortOrder: 40, IsFeatureEnabled: 0, IsTestFeature: 1},
    {key: "floqCast", label: "floqCast", patronGate: "", buttonIds: ["floqcastBtnCard"], route: "./floqcast-search.html?from=search", sortOrder: 50, IsFeatureEnabled: 0, IsTestFeature: 1},
    {key: "botDee", label: "BOT DEE", patronGate: "botDee", buttonIds: ["intentSearchBtnCard"], route: "./botdee.html", sortOrder: 60, IsFeatureEnabled: 1, IsTestFeature: 1},
    {key: "vipReservations", label: "VIP reserV", patronGate: "", buttonIds: ["vipReservBtnCard"], route: "./vip.html?from=search", sortOrder: 70, IsFeatureEnabled: 0, IsTestFeature: 1},
    {key: "passes", label: "Passes", patronGate: "", buttonIds: [], route: "./patron-portal.html?tab=passes", sortOrder: 75, IsFeatureEnabled: 1, IsTestFeature: 0},
    // No Search tile — Site chrome toggle lives in My Profile → Appearance.
    {key: "siteChrome", label: "Site chrome", patronGate: "", buttonIds: [], route: "./patron-portal.html?tab=appearance", sortOrder: 80, IsFeatureEnabled: 0, IsTestFeature: 1},
    // Search tile `sinemaBtnCard` — Master Admin / granted beta see it when Enable Feature=1.
    {key: "sinema", label: "Si-nema", patronGate: "", buttonIds: ["sinemaBtnCard"], route: "./sinema.html?from=search", sortOrder: 85, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — BOT DEE Voice (Gemini Live) mic lives in the botdee.html composer.
    {key: "botDeeVoice", label: "BOT DEE Voice", patronGate: "", buttonIds: [], route: "./botdee.html", sortOrder: 90, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — BOT DEE Face (Anam avatar) shows above the BOT DEE transcript while Voice is on.
    {key: "botDeeFace", label: "BOT DEE Face", patronGate: "", buttonIds: [], route: "./botdee.html", sortOrder: 92, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — My AI portrait (Gemini image edit of your own photo) lives on botdee-portrait.html.
    {key: "botDeePortrait", label: "My AI portrait", patronGate: "", buttonIds: [], route: "./botdee-portrait.html", sortOrder: 93, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — Room travel (Duffel / LiteAPI / Viator, mock-only) lives inside the BOT DEE Room.
    {key: "roomTravel", label: "Room travel", patronGate: "", buttonIds: [], route: "./botdee.html", sortOrder: 95, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — SMARTview minis beta changes how BOT DEE shows cards in chat.
    {key: "smartViewMinis", label: "SMARTview minis", patronGate: "", buttonIds: [], route: "./botdee.html", sortOrder: 96, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — FloorPlan + SharedPayment pop-outs inside the BOT DEE Room (mock payments in beta).
    {key: "roomFloorPay", label: "Room FloorPlan + SharedPayment", patronGate: "", buttonIds: [], route: "./botdee.html", sortOrder: 97, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — BOT DEE web answers (Gemini Google Search fallback) show as a placeholder + pop-out in chat.
    {key: "botDeeWebSearch", label: "BOT DEE web answers (Gemini)", patronGate: "", buttonIds: [], route: "./botdee.html", sortOrder: 98, IsFeatureEnabled: 0, IsTestFeature: 1},
    // Search tile `translateBtnCard` (spot 4) — Master Admin / granted beta see it while it is a test feature.
    {key: "translate", label: "Translate", patronGate: "", buttonIds: ["translateBtnCard"], route: "./translate.html?from=search", sortOrder: 65, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — Mingl messaging (Ringl Codes, translated chats, BOT DEE in a chat) lives in mingl-chat.html.
    {key: "minglMessaging", label: "Mingl messaging", patronGate: "", buttonIds: [], route: "./mingl-chat.html", sortOrder: 25, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — private Mingl chats (ADR 0067). Needs minglMessaging too. Off until an outside security check.
    {key: "minglPrivate", label: "Private Mingl chats", patronGate: "", buttonIds: [], route: "./mingl-chat.html", sortOrder: 26, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No Search tile — audio and video calls in a private Mingl chat (ADR 0070). Needs minglPrivate too.
    {key: "minglCalls", label: "Mingl calls", patronGate: "", buttonIds: [], route: "./mingl-chat.html", sortOrder: 27, IsFeatureEnabled: 0, IsTestFeature: 1},
    // No tile of its own — while on, every icon with the Beta label opens its page on the beta site (ADR 0068).
    {key: "betaSite", label: "Beta site", patronGate: "", buttonIds: [], route: "./beta.html", sortOrder: 99, IsFeatureEnabled: 0, IsTestFeature: 1},
    {key: "dataAccess", label: "Requests to see a patron's details", patronGate: "", buttonIds: [], route: "./patron-portal.html#portalPrivacy", sortOrder: 100, IsFeatureEnabled: 0, IsTestFeature: 1, IsTestOnly: 1}
  ].map(row => Object.freeze(row)));

  const BETA_ELIGIBLE_KEYS = Object.freeze(CATALOG.map(row => row.key).filter(key => !["shoutOut", "betaSite"].includes(key)));
  const FEATURE_KEY_ALIASES = Object.freeze({supRstar: "floqCast", floqAi: "botDee", traditionalTheme: "siteChrome"});

  let features = defaults();
  let viewer = {uid: "", isMasterAdmin: false, isBetaTester: false, betaFeatures: {}};
  let viewerUser = null;
  let viewerProfile = null;

  function flag(value) {
    return value === 1 || value === true || value === "1" ? 1 : 0;
  }

  function canonicalizeFeatureKey(key) {
    const k = String(key || "").trim();
    return FEATURE_KEY_ALIASES[k] || k;
  }

  function defaults() {
    return Object.fromEntries(CATALOG.map(row => [row.key, normalize(row.key, null)]));
  }

  // Mirrors functions/feature-services-core.js featureLinkFields (the server writes these with the flags).
  function deriveLinkFields(row) {
    const enabled = flag(row?.IsFeatureEnabled);
    return {
      enableFeatureLink: enabled,
      enableBetaFeatureLink: enabled === 1 && flag(row?.IsTestFeature) === 1 ? 1 : 0
    };
  }

  function normalize(key, raw) {
    const base = CATALOG.find(row => row.key === canonicalizeFeatureKey(key));
    if (!base) return null;
    const data = raw || {};
    const has = field => Object.prototype.hasOwnProperty.call(data, field);
    const flags = {
      IsFeatureEnabled: has("IsFeatureEnabled") ? flag(data.IsFeatureEnabled) : base.IsFeatureEnabled,
      IsTestFeature: has("IsTestFeature") ? flag(data.IsTestFeature) : base.IsTestFeature
    };
    // Only counts together with IsTestFeature, as on the server (withStage).
    flags.IsTestOnly = flags.IsTestFeature === 1 && flag(has("IsTestOnly") ? data.IsTestOnly : !has("IsTestFeature") && base.IsTestOnly) === 1 ? 1 : 0;
    const derived = deriveLinkFields(flags);
    const stored = has("enableFeatureLink") && has("enableBetaFeatureLink");
    return {
      ...base,
      ...flags,
      // Same as server normalizeFeature: flags are source of truth. A stored
      // enableFeatureLink=0 on an enabled test doc must not hide the Search tile.
      enableFeatureLink: derived.enableFeatureLink,
      enableBetaFeatureLink: derived.enableBetaFeatureLink,
      linkFieldsStored: stored,
      linkFieldsDrifted: !!raw && (!stored || flag(data.enableFeatureLink) !== derived.enableFeatureLink || flag(data.enableBetaFeatureLink) !== derived.enableBetaFeatureLink),
      revision: Number(data.revision || 0),
      updatedByEmail: data.updatedByEmail || "",
      updatedAtMs: Number(data.updatedAtMs || 0),
      lastChangeReason: data.lastChangeReason || "",
      persisted: !!raw
    };
  }

  function t(key, fallback) {
    try {
      const value = root.FLOQRI18n?.t?.(key);
      return value && value !== key ? value : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function unavailableMessage() {
    return t("feature.unavailable", "This feature isn't available on your account yet.");
  }

  // UI hint only; firestore.rules isMasterAdmin() and the callables are the enforcement point.
  const RULES_MASTER_ADMIN_EMAILS = ["bans.don@gmail.com", "don.b@jadzholdings.com"];

  function isMasterAdminUser(user, profile) {
    if (!user) return false;
    const gates = root.FLOQRFeatureGates;
    if (gates && (gates.isMasterAdminEmail(user) || gates.isSuperAdmin(user, profile))) return true;
    return RULES_MASTER_ADMIN_EMAILS.includes(String(user.email || "").toLowerCase());
  }

  // Same rule as functions/feature-services-core.js (featureState / canAccessFeature / searchTileVisible).
  function stateOf(row) {
    if (!row || flag(row.IsFeatureEnabled) !== 1) return "off";
    if (flag(row.IsTestFeature) === 1 && flag(row.IsTestOnly) === 1) return "testOnly";
    return flag(row.IsTestFeature) === 1 || row.key === "betaSite" ? "test" : "live";
  }

  function hasBetaGrant(key, who = viewer) {
    if (who.isMasterAdmin === true || who.isBetaTester !== true) return false;
    if (key === "betaSite") return true;
    return flag((who.betaFeatures || {})[key]) === 1;
  }

  function canAccess(key, who = viewer, rows = features) {
    const canon = canonicalizeFeatureKey(key);
    const state = stateOf(rows[canon]);
    if (state === "off") return false;
    if (state === "live") return true;
    return who.isMasterAdmin === true || (state === "test" && hasBetaGrant(canon, who));
  }

  /** Search tiles: Production → all; Beta → Master Admin (QA) or granted beta tester; Test → Master Admin. */
  function searchVisible(key, who = viewer, rows = features) {
    return canAccess(key, who, rows);
  }

  function isBetaOnly(key, rows = features) {
    return stateOf(rows[canonicalizeFeatureKey(key)]) === "test";
  }

  /**
   * The one rule every feature link uses (Search tiles, profile menus, My Profile tabs, BOT DEE results).
   * show = enableFeatureLink==1 AND the access rule. beta = shown AND enableBetaFeatureLink==1 (render the Beta pill).
   * surface "search": test features for Master Admins (QA) and granted beta testers.
   * Any other surface: Master Admins also see test features via canAccess.
   */
  function linkState(key, {surface = "link", who = viewer, rows = features} = {}) {
    const canon = canonicalizeFeatureKey(key);
    const row = rows[canon];
    if (!row) return {key: canon, show: false, beta: false, state: "off", enableFeatureLink: 0, enableBetaFeatureLink: 0};
    const fields = deriveLinkFields(row);
    const allowed = surface === "search" ? searchVisible(canon, who, rows) : canAccess(canon, who, rows);
    const show = fields.enableFeatureLink === 1 && allowed;
    const state = stateOf(row);
    return {key: canon, show, beta: show && fields.enableBetaFeatureLink === 1 && state !== "testOnly", test: show && state === "testOnly", state, ...fields};
  }

  function betaGrantsFrom(row) {
    if (!row || flag(row.IsBetaTester) !== 1 || row.status !== "active" || (row.expiresAtMs && Number(row.expiresAtMs) <= Date.now())) return {};
    const raw = row.features || {};
    const merged = {...raw};
    if (flag(raw.supRstar) === 1 && flag(merged.floqCast) !== 1) merged.floqCast = 1;
    if (flag(raw.floqAi) === 1 && flag(merged.botDee) !== 1) merged.botDee = 1;
    if (flag(raw.traditionalTheme) === 1 && flag(merged.siteChrome) !== 1) merged.siteChrome = 1;
    return Object.fromEntries(BETA_ELIGIBLE_KEYS.filter(key => flag(merged[key]) === 1).map(key => [key, 1]));
  }

  async function hasAdminClaim(user) {
    try {
      const claims = (await user?.getIdTokenResult?.())?.claims || {};
      return claims.masterAdmin === true || claims.superAdmin === true;
    } catch (_) {
      return false;
    }
  }

  let loaded = null;

  async function load({db, user, profile} = {}) {
    const database = db || root.firebase?.firestore?.();
    const next = defaults();
    let betaRow = null;
    let claimAdmin = false;
    if (database && user?.uid) {
      const [featureSnap, betaSnap, claim] = await Promise.all([
        database.collection(COLLECTION).get().catch(error => {
          console.warn("Features & Services unavailable; using packaged defaults", error?.message || error);
          return null;
        }),
        database.collection(BETA_COLLECTION).doc(user.uid).get().catch(() => null),
        hasAdminClaim(user),
        // s3.4.071: every page that shows feature links also reads the Patron Access switches.
        root.FLOQRFeatureGates?.loadPatronGates?.(database).catch?.(() => null)
      ]);
      featureSnap?.forEach(doc => {
        const canon = canonicalizeFeatureKey(doc.id);
        const row = normalize(canon, doc.data());
        if (!row) return;
        // Prefer a real floqCast doc over a legacy featureServices/supRstar row.
        if (doc.id === "supRstar" && next.floqCast && next.floqCast.persisted) return;
        // Prefer a real botDee doc over a legacy featureServices/floqAi row.
        if (doc.id === "floqAi" && next.botDee && next.botDee.persisted) return;
        // Prefer siteChrome doc over legacy traditionalTheme alias row.
        if (doc.id === "traditionalTheme" && next.siteChrome && next.siteChrome.persisted) return;
        next[canon] = row;
      });
      betaRow = betaSnap?.exists ? betaSnap.data() || {} : null;
      claimAdmin = claim;
    }
    features = next;
    viewerUser = user || null;
    viewerProfile = profile || null;
    const isMasterAdmin = claimAdmin || isMasterAdminUser(user, profile);
    const betaFeatures = isMasterAdmin ? {} : betaGrantsFrom(betaRow);
    viewer = {uid: user?.uid || "", isMasterAdmin, isBetaTester: Object.keys(betaFeatures).length > 0, betaFeatures};
    const result = {features: getFeatures(), viewer: getViewer()};
    loaded = {uid: user?.uid || "", promise: Promise.resolve(result)};
    try {
      root.FLOQRChromeScheme?.markFeaturesAccessResolved?.();
    } catch (_) { /* ignore */ }
    try {
      root.dispatchEvent?.(new CustomEvent("floqr:features-loaded", {detail: result}));
    } catch (_) { /* ignore */ }
    try {
      root.FLOQRChromeScheme?.syncAccessGate?.();
    } catch (_) { /* ignore */ }
    return result;
  }

  /** Loads once per signed-in uid and shares the result between surfaces on the same page. */
  function ensureLoaded({db, user, profile} = {}) {
    const uid = user?.uid || "";
    if (loaded && loaded.uid === uid) return loaded.promise;
    const promise = load({db, user, profile}).catch(error => {
      console.warn("Feature links fell back to packaged defaults", error?.message || error);
      loaded = null;
      return {features: getFeatures(), viewer: getViewer()};
    });
    loaded = {uid, promise};
    return promise;
  }

  function getViewer() {
    return {...viewer, betaFeatures: {...viewer.betaFeatures}};
  }

  /* s3.4.071 Patron Access: every catalog feature has a switch (Master Admin → Features Mgmt → Patron Access).
     Off hides the feature for everyone except Super Admin and beta testers granted it (owner, 14 Dec 2026). */
  function patronGateAllows(base) {
    const gates = root.FLOQRFeatureGates;
    if (!gates?.patronMayUse) return true;
    if (flag(viewer.betaFeatures?.[canonicalizeFeatureKey(base.key)]) === 1) return true;
    return gates.patronMayUse(base.patronGate || base.key, viewerUser, viewerProfile);
  }

  /** Search tiles, profile avatar menus, and My Profile tabs share this F&S gate. */
  function featureLinkAllowed(base, link) {
    return !!(base && link && link.show && patronGateAllows(base));
  }

  /* One app, one home page (owner, Dec 31 2026): Master Admin gives each feature a stage. Production features open this
     site; Beta and Test features open the same page in the version released through the test pipeline. ADR 0068, 0069.
     Test has its own accounts and data, so its icons open the page there directly instead of handing the sign-in over. */
  const BETA_SITE = "https://floqr-test-54ec91-web.web.app";
  const TEST_SITE = "https://floqr-test-54ec91-web.web.app";

  function betaHref(key, page = "") {
    const base = CATALOG.find(row => row.key === canonicalizeFeatureKey(key));
    if (!base || base.key === "betaSite" || [BETA_SITE, TEST_SITE].includes(root.location?.origin) || !canAccess("betaSite")) return "";
    const state = stateOf(features[base.key]);
    const target = (page || base.route).replace(/^\.\//, "");
    if (state === "testOnly") return `${TEST_SITE}/${target}`;
    return state === "test" ? `${BETA_SITE}/beta.html?back=${encodeURIComponent(target)}` : "";
  }

  /** Points a tile or link at the beta site, or back at its own page when href is "". */
  function pointToBeta(el, href) {
    if (href && !el.dataset.floqrBetaBound) {
      el.dataset.floqrBetaBound = "1";
      if (el.tagName === "A") el.dataset.floqrOwnHref = el.getAttribute("href") || "";
      // Runs before the page's own click handlers, which would open the live page.
      el.addEventListener("click", event => {
        if (!el.dataset.floqrBetaHref) return;
        event.stopImmediatePropagation();
        if (el.tagName === "A") return;
        event.preventDefault();
        root.location.assign(el.dataset.floqrBetaHref);
      }, true);
    }
    if (!el.dataset.floqrBetaBound) return;
    if (href) el.dataset.floqrBetaHref = href;
    else delete el.dataset.floqrBetaHref;
    if (el.tagName === "A") el.setAttribute("href", href || el.dataset.floqrOwnHref);
  }

  function stageLabel(link) {
    return link.test ? t("cat.testPill", "Test") : t("cat.betaPill", "Beta");
  }

  function applySearchUi(doc = document) {
    CATALOG.forEach(base => {
      const link = linkState(base.key, {surface: "search"});
      const allowed = featureLinkAllowed(base, link);
      const beta = allowed && (link.beta || link.test);
      base.buttonIds.forEach(id => {
        const el = doc.getElementById(id);
        if (!el) return;
        el.classList.toggle("hidden", !allowed);
        el.classList.toggle("feature-beta", beta);
        el.setAttribute("aria-disabled", allowed ? "false" : "true");
        if (el.tagName === "BUTTON") el.disabled = !allowed;
        if (beta) el.dataset.betaLabel = stageLabel(link);
        else delete el.dataset.betaLabel;
        pointToBeta(el, beta ? betaHref(base.key) : "");
      });
    });
  }

  function ensureLinkStyles(doc) {
    let style = doc.getElementById("floqrFeatureLinkStyles");
    if (!style) {
      style = doc.createElement("style");
      style.id = "floqrFeatureLinkStyles";
      doc.head?.appendChild(style);
    }
    // Injected so gated menu links stay hidden for every patron even if styles.css
    // still has .user-dropdown .profile-menu-link{display:block!important} only.
    style.textContent = [
      ".feature-beta-pill{display:inline-block;margin-inline-start:6px;padding:1px 7px;border-radius:999px;background:#dfff5a;color:#10132a;font-size:10px;font-weight:900;letter-spacing:.04em;line-height:1.5;text-transform:uppercase;vertical-align:middle}",
      ".user-dropdown .profile-menu-link.hidden,",
      ".user-dropdown .profile-menu-line.hidden,",
      ".user-dropdown [data-patron-menu].hidden,",
      ".user-dropdown [data-floqr-feature-link].hidden,",
      ".user-dropdown a.profile-menu-link[hidden],",
      ".user-dropdown [data-patron-menu][hidden],",
      ".user-dropdown [data-floqr-feature-link][hidden],",
      ".floqr-global-profile-status .user-dropdown .profile-menu-link.hidden,",
      ".floqr-global-profile-status .user-dropdown .profile-menu-link[hidden],",
      ".floqr-global-profile-status .user-dropdown [data-floqr-feature-link].hidden,",
      ".floqr-global-profile-status .user-dropdown [data-floqr-feature-link][hidden]{display:none!important}"
    ].join("");
  }

  function setBetaPill(el, beta, doc, label) {
    const existing = el.querySelector(":scope > .feature-beta-pill");
    el.classList.toggle("feature-beta-link", beta);
    if (!beta) {
      existing?.remove();
      return;
    }
    const pill = existing || doc.createElement("span");
    pill.className = "feature-beta-pill";
    pill.textContent = label;
    if (!existing) el.appendChild(pill);
  }

  function setLinkVisible(el, visible, selector, key) {
    // A sub-tab pane (.fo-pane) is opened by its tab, which also loads it. The gate may only hide it.
    const isSubPane = selector && root.document?.querySelector(selector)?.classList.contains("fo-pane");
    const panelSelector = visible && isSubPane ? "" : selector;
    const gates = root.FLOQRTabGates;
    if (gates?.apply) {
      gates.apply({tab: el, panel: panelSelector || null, visible, reason: `feature-link:${key}`});
      return;
    }
    el.classList.toggle("hidden", !visible);
    el.hidden = !visible;
    el.setAttribute("aria-hidden", visible ? "false" : "true");
    if (!visible) el.classList.remove("active");
    const panel = panelSelector ? root.document?.querySelector(panelSelector) : null;
    if (panel) {
      panel.classList.toggle("hidden", !visible);
      if (!visible) panel.classList.remove("active");
    }
  }

  /**
   * Shows/hides every <… data-floqr-feature-link="key"> under scope and adds the Beta pill.
   * Optional: data-floqr-feature-surface="search" and data-floqr-feature-panel="#panelId" (tab + panel).
   */
  const linkScopes = new Set();

  function applyFeatureLinks(scope = root.document) {
    const doc = scope?.ownerDocument || scope;
    if (!scope?.querySelectorAll || !doc?.createElement) return [];
    ensureLinkStyles(doc);
    if (!linkScopes.size) root.addEventListener?.("floqr:ui-language", () => {
      linkScopes.forEach(node => { if (node === doc || node.isConnected) applyFeatureLinks(node); });
    });
    linkScopes.add(scope);
    return [...scope.querySelectorAll("[data-floqr-feature-link]")].map(el => {
      const key = el.dataset.floqrFeatureLink;
      const base = CATALOG.find(row => row.key === key);
      const link = linkState(key, {surface: el.dataset.floqrFeatureSurface || "link"});
      const visible = featureLinkAllowed(base, link);
      setLinkVisible(el, visible, el.dataset.floqrFeaturePanel || "", key);
      const staged = visible && (link.beta || link.test);
      setBetaPill(el, staged, doc, stageLabel(link));
      // Tabs that open a panel on this page stay here: they show the live account.
      const own = el.tagName === "A" ? el.dataset.floqrOwnHref || el.getAttribute("href") || "" : "";
      if (own) pointToBeta(el, staged && /^(\.\/)?[a-z0-9-]*(\.html)?(\?[^#]*)?$/i.test(own) ? betaHref(key, own) : "");
      return {key, visible, beta: visible && link.beta, test: visible && link.test};
    });
  }

  function waitForUser(auth) {
    return new Promise(resolve => {
      const stop = auth.onAuthStateChanged(user => {
        stop();
        resolve(user || null);
      });
    });
  }

  function ensureGuardStyles(doc) {
    if (doc.getElementById("floqrFeatureGuardStyles")) return;
    const style = doc.createElement("style");
    style.id = "floqrFeatureGuardStyles";
    style.textContent = [
      "body.feature-guard-pending>*{visibility:hidden}",
      "body.feature-guard-denied>*:not(.feature-guard-block){display:none!important}",
      ".feature-guard-block{max-width:560px;margin:12vh auto;padding:28px;border-radius:24px;background:#10132a;color:#fff;font:800 18px/1.45 system-ui,sans-serif;text-align:center;box-shadow:0 18px 60px rgba(0,0,0,.45)}",
      ".feature-guard-block a{display:inline-block;margin-top:18px;color:#dfff5a}"
    ].join("");
    doc.head.appendChild(style);
  }

  function showDenied(doc) {
    const body = doc.body;
    body.classList.remove("feature-guard-pending");
    body.classList.add("feature-guard-denied");
    if (doc.querySelector(".feature-guard-block")) return;
    const block = doc.createElement("div");
    block.className = "feature-guard-block";
    block.setAttribute("role", "alert");
    const message = doc.createElement("p");
    message.textContent = unavailableMessage();
    const back = doc.createElement("a");
    back.href = root.FLOQRNav?.stampCurrentVersion?.("./", {start: "search"}) || "./?start=search";
    back.target = root.self !== root.top ? "_parent" : "_self";
    back.textContent = t("feature.backToSearch", "Back to Search");
    block.append(message, back);
    body.prepend(block);
  }

  function showAllowed(doc) {
    doc.body.classList.remove("feature-guard-pending", "feature-guard-denied");
    doc.querySelector(".feature-guard-block")?.remove();
  }

  function firebaseAuth() {
    try {
      const fb = root.firebase;
      if (!fb) return null;
      if (!fb.apps?.length && root.firebaseConfig) fb.initializeApp(root.firebaseConfig);
      return fb.auth();
    } catch (error) {
      console.warn("Feature guard could not start Firebase Auth", error?.message || error);
      return null;
    }
  }

  function pageName() {
    return String(root.location?.pathname || "").split("/").pop() || "index.html";
  }

  function isAgentBrowser() {
    try {
      if (root.FLOQR_AGENT_CLIENT === true) return true;
      if (root.localStorage?.getItem?.("floqrAgentClient") === "1") return true;
      if (root.navigator?.webdriver) return true;
      const ua = String(root.navigator?.userAgent || "");
      if (/HeadlessChrome|Playwright|Puppeteer|Cursor|FLOQR-Agent/i.test(ua)) return true;
    } catch (_) { /* ignore */ }
    return false;
  }

  function logDenied(key) {
    try {
      const fns = root.firebase?.app?.().functions?.("us-central1");
      if (!fns) return;
      const payload = {featureKey: key, page: pageName()};
      if (isAgentBrowser()) payload.clientKind = "agent";
      fns.httpsCallable("logFeatureAccessAttempt")(payload)
        .catch(error => console.warn("Feature access log failed", error?.message || error));
    } catch (error) {
      console.warn("Feature access log unavailable", error?.message || error);
    }
  }

  /** <body data-floqr-feature="bartr"> — fail closed. Signed-out visitors go to the general FLOQR sign-in. */
  function guardPage({featureKey, doc = document} = {}) {
    const key = String(featureKey || "");
    if (!CATALOG.some(row => row.key === key)) return Promise.resolve(true);
    ensureGuardStyles(doc);
    doc.body.classList.add("feature-guard-pending");
    const auth = firebaseAuth();
    if (!auth) {
      showDenied(doc);
      return Promise.resolve(false);
    }
    const timer = setTimeout(() => showDenied(doc), GUARD_TIMEOUT_MS);
    return new Promise(resolve => {
      auth.onAuthStateChanged(async user => {
        if (!user) {
          clearTimeout(timer);
          if (!root.FLOQRSessionShell?.redirectToLogin?.()) showDenied(doc);
          resolve(false);
          return;
        }
        let ok = false;
        try {
          await load({user});
          ok = canAccess(key);
        } catch (error) {
          console.warn("Feature guard check failed", error?.message || error);
        }
        clearTimeout(timer);
        if (ok && key === "botDee") {
          try {
            await root.FLOQRBotDeeAccess?.requireUsage?.();
          } catch (error) {
            console.warn("BOT DEE hasUsedBotDee check failed; treating as first use", error?.message || error);
            root.FLOQRBotDeeAccess?.applyUsageFlag?.(0);
          }
        }
        if (ok) {
          showAllowed(doc);
        } else {
          showDenied(doc);
          logDenied(key);
        }
        resolve(ok);
      });
    });
  }

  function getFeatures() {
    return Object.fromEntries(Object.entries(features).map(([key, row]) => [key, {...row}]));
  }

  function autoGuard() {
    if (document.head && document.getElementById) ensureLinkStyles(document);
    const key = document.body?.dataset?.floqrFeature;
    if (!key) return;
    guardPage({featureKey: key});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoGuard);
  else autoGuard();

  root.FLOQRFeatureServices = {
    CATALOG,
    BETA_ELIGIBLE_KEYS,
    canonicalizeFeatureKey,
    normalize,
    stateOf,
    canAccess,
    searchVisible,
    hasBetaGrant,
    isBetaOnly,
    deriveLinkFields,
    linkState,
    betaGrantsFrom,
    load,
    ensureLoaded,
    applySearchUi,
    applyFeatureLinks,
    betaHref,
    guardPage,
    waitForUser,
    getFeatures,
    getViewer,
    unavailableMessage
  };
})(window);
