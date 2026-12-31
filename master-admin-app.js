/* master-admin-app.js v29.09.94
   Clean Master Admin app.
   Domain enforcement is disabled during development.
   Access is controlled by the masterAdmin/superAdmin token claim, or SHOUTOUT_MASTER_ADMIN_EMAILS with a
   verified email, plus Google/Microsoft provider.
*/
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const setText = (id, value) => { const el = byId(id); if (el) el.textContent = value; };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const safeUser = user => (user?.email || user?.phoneNumber || "unknown").toLowerCase();
  const money = value => new Intl.NumberFormat("en-US", {style:"currency", currency:"USD", maximumFractionDigits:0}).format(value || 0);
  const CURRENT_VERSION = window.FLOQRNav?.currentVersion?.() || window.FLOQRNav?.appVersion || "s3.0.3";
  const DISPLAY_FORMAT_IDS = ["led-96x48","led-64x48","led-64x32"];
  let clubDisplaySetupLocationId = "";

  if (!window.firebaseConfig) {
    setText("masterStatus", "firebase-config.js missing window.firebaseConfig.");
    return;
  }

  firebase.initializeApp(window.firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const storage = firebase.storage ? firebase.storage() : null;
  const functions = firebase.functions ? firebase.functions() : null;
  let networkUsers = [];
  let networkLocations = [];
  let selectedEntityClubId = "";
  let selectedEntityPatronUid = "";
  let managedTemplates = {};
  let managedTemplatePreview = null;
  let recommendationRecords = [];

  const MASTER_ADMIN_EMAILS = (window.SHOUTOUT_MASTER_ADMIN_EMAILS || window.SHOUTOUT_ADMIN_EMAILS || []).map(x => String(x).toLowerCase());
  const ALLOWED_PROVIDERS = (window.SHOUTOUT_MASTER_ADMIN_ALLOWED_PROVIDERS || ["google.com", "microsoft.com"]).map(x => String(x).toLowerCase());
  const ENFORCE_DOMAINS = window.SHOUTOUT_MASTER_ADMIN_ENFORCE_DOMAINS === true;
  const ALLOWED_DOMAINS = (window.SHOUTOUT_MASTER_ADMIN_ALLOWED_DOMAINS || ["jadzadco.com", "jadzholdings.com"]).map(x => String(x).toLowerCase());
  const TEMPORARY_EXCEPTION_EMAILS = (window.SHOUTOUT_MASTER_ADMIN_TEMPORARY_EXCEPTION_EMAILS || []).map(x => String(x).toLowerCase());
  const REQUIRE_VERIFIED_EMAIL = window.SHOUTOUT_MASTER_ADMIN_REQUIRE_VERIFIED_EMAIL !== false;

  function bind(id, fn) {
    byId(id)?.addEventListener("click", fn);
  }

  function vipMasterCallable(name) {
    return firebase.app().functions("us-central1").httpsCallable(name);
  }

  async function refreshVipMasterProviders() {
    const list = byId("vipMasterProviderList");
    if (!list) return;
    try {
      const res = await vipMasterCallable("getVipPaymentCatalog")({});
      const providers = res?.data?.providers || [];
      const preferred = res?.data?.preferredBlurb || "";
      list.innerHTML = `<p class="sub small">${esc(preferred)}</p>` + providers.map(p => `
        <div class="queue-item">
          <strong>${esc(p.label)}${p.preferredForClubPos ? " ★ Club POS" : ""}</strong>
          <p>${esc(p.connectHint || "")}</p>
          <small>Sandbox: ${p.sandbox ? esc(p.sandboxLabel || "yes") : "none"}
            · open tab on table: ${p.openTabOnTable ? "yes" : "no"}
            · realtime sales: ${p.realtimeSales ? "yes" : "no"}
            · enabled: ${Number(p.IsProviderEnabled) === 0 ? "OFF" : "ON"}</small>
          <div class="queue-actions">
            <button type="button" data-vip-prov="${esc(p.id)}" data-on="1">Enable</button>
            <button type="button" data-vip-prov="${esc(p.id)}" data-on="0">Disable</button>
          </div>
        </div>`).join("");
      list.querySelectorAll("[data-vip-prov]").forEach(btn => {
        btn.addEventListener("click", async () => {
          try {
            await vipMasterCallable("setVipPosProviderEnabled")({
              provider: btn.getAttribute("data-vip-prov"),
              enabled: Number(btn.getAttribute("data-on"))
            });
            setText("vipMasterPayStatus", "Provider updated.");
            refreshVipMasterProviders();
          } catch (e) {
            setText("vipMasterPayStatus", e.message || String(e));
          }
        });
      });
    } catch (e) {
      list.innerHTML = `<p class="sub">${esc(e.message || String(e))}</p>`;
    }
  }

  async function refreshVipMasterBilling() {
    const list = byId("vipMasterBillingList");
    if (!list) return;
    try {
      const res = await vipMasterCallable("listVipBillingStatements")({network: true});
      const rows = res?.data?.statements || [];
      if (!rows.length) {
        list.innerHTML = "<p class='sub'>No network VIP statements yet.</p>";
        return;
      }
      list.innerHTML = rows.map(s => `
        <div class="queue-item">
          <strong>${esc(s.clubLocationId)} · ${esc(s.period || s.statementId)}</strong>
          <p>${esc(s.state)} · ${esc(s.collector || "—")} · fee ${esc(money(Number(s.feeCents || 0) / 100))}
            ${s.stripeInvoiceId ? ` · ${esc(s.stripeInvoiceId)}` : ""}</p>
        </div>`).join("");
    } catch (e) {
      list.innerHTML = `<p class="sub">${esc(e.message || String(e))}</p>`;
    }
  }

  function mountVipPaymentsMasterPanel() {
    if (!byId("featuresVipPayments")) return;
    if (!mountVipPaymentsMasterPanel._bound) {
      mountVipPaymentsMasterPanel._bound = true;
      byId("vipMasterSeedProviders")?.addEventListener("click", async () => {
        try {
          await vipMasterCallable("seedVipPosProviders")({});
          setText("vipMasterPayStatus", "POS providers seeded (Toast/SpotOn preferred for Club POS).");
          refreshVipMasterProviders();
        } catch (e) { setText("vipMasterPayStatus", e.message || String(e)); }
      });
      byId("vipMasterRefreshProviders")?.addEventListener("click", () => refreshVipMasterProviders());
      byId("vipMasterBillingRefresh")?.addEventListener("click", () => refreshVipMasterBilling());
    }
    refreshVipMasterProviders();
    refreshVipMasterBilling();
  }

  function masterAuthErrorMessage(e) {
    const code = e?.code || "error";
    const message = e?.message || String(e || "Unknown error");

    if (code === "auth/popup-closed-by-user") {
      return "The sign-in popup was closed before completion. If this happens repeatedly, use Microsoft sign-in because it now uses full-page redirect, or retry Google and complete the popup flow.";
    }
    if (code === "auth/popup-blocked") {
      return `The browser blocked the sign-in popup. Allow popups for ${location.host} and try again.`;
    }
    if (code === "auth/operation-not-allowed") {
      return "This provider is not enabled in Firebase Authentication.";
    }
    if (code === "auth/unauthorized-domain") {
      return "This domain is not authorized in Firebase Authentication.";
    }
    if (code === "auth/account-exists-with-different-credential") {
      return "This email exists with another sign-in provider. Sign in with the original provider first.";
    }

    return `${code}: ${message}`;
  }

  function buildMicrosoftProvider() {
    const p = new firebase.auth.OAuthProvider("microsoft.com");
    p.setCustomParameters({prompt:"select_account"});
    return p;
  }

  function isMicrosoftPopupIssue(e) {
    const code = e?.code || "";
    return code === "auth/popup-blocked" || code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request";
  }

  const MASTER_DEEPLINK_KEY = "floqr_master_admin_deeplink";
  const ENTITY_MGMT_PANEL_IDS = [
    "entityManagement",
    "clubAdminUrls",
    "allQueues",
    "clubOnboarding",
    "templateManagement",
    "recommendationModeration",
    "demoEmployees",
    "featuresServices",
    "featuresReleaseControl",
    "featuresBetaTesting",
    "featuresPatronAccess",
    "featuresVipPayments",
    "featuresBotDee",
    "featuresAuditTrail",
    "dataClassification",
    "dataAccessPanel",
    "adApprovalQueue",
    "adLiveCampaigns",
    "adStatsPanel",
    "adIntakePanel",
    "adSettingsPanel",
    "adSwitches",
    "mailSenderPanel",
    "freeShoutoutPanel",
    "minglReportsPanel",
    "doohSimFeed",
    "sinemaListingQueue",
    "smartvisualStudio",
    "smartviewStudioV2",
    "smartEvents"
  ];
  const AD_MGMT_PANEL_IDS = ["adApprovalQueue", "adLiveCampaigns", "adStatsPanel", "adIntakePanel", "adSettingsPanel", "adSwitches", "doohSimFeed", "sinemaListingQueue"];
  const FEATURES_MGMT_PANEL_IDS = ["featuresReleaseControl", "featuresBetaTesting", "featuresPatronAccess", "featuresVipPayments", "featuresBotDee", "featuresAuditTrail"];
  const PANEL_LABELS = {
    featuresServices: "Features",
    featuresReleaseControl: "Features · Release Control",
    featuresBetaTesting: "Features · Beta & Testing",
    featuresPatronAccess: "Features · Patron Access",
    featuresVipPayments: "Features · VIP reserV Payments",
    featuresBotDee: "Features · BOT DEE",
    featuresAuditTrail: "Features · Audit Trail",
    smartvisualStudio: "SMART · SMARTvisual Studio",
    smartviewStudioV2: "SMART · SMARTview Studio",
    smartEvents: "SMART · Events and venues",
    shoutoutCompletedLog: "Features · ShoutOut · Completed Log",
    shoutoutRetention: "Features · ShoutOut · Retention",
    twilioSmsLogs: "Features · Twilio / SendGrid · SMS Logs",
    twilioWhatsAppLogs: "Features · Twilio / SendGrid · WhatsApp Logs",
    twilioFeatureLogs: "Features · Twilio / SendGrid · Feature Logs",
    twilioComplianceLogs: "Features · Twilio / SendGrid · Compliance Logs",
    twilio_sendgridMailLogs: "Features · Twilio / SendGrid · SendGrid Mail Logs",
    mailSenderPanel: "Features · Twilio / SendGrid · Email Sender",
    freeShoutoutPanel: "Features · ShoutOut · Free ShoutOut",
    minglReportsPanel: "Features · Mingl Reports",
    dataAccessPanel: "Security · Data access requests",
    dataClassification: "Security · Data classification",
    adApprovalQueue: "Ads · Approval queue",
    adLiveCampaigns: "Ads · Live & scheduled",
    adStatsPanel: "Ads · Stats",
    adIntakePanel: "Ads · SMS / WhatsApp intake",
    adSettingsPanel: "Ads · Settings & billing",
    adSwitches: "Ads · Switches",
    doohSimFeed: "Ads · DOOH test feed",
    sinemaListingQueue: "Ads · Si-nema listings",
    adCampaignManagement: "Ads · Packaged demos",
    entityManagement: "Manage Entities",
    clubAdminUrls: "Venue Links",
    allQueues: "All ShoutOut Queues",
    clubOnboarding: "Entity Onboarding",
    templateManagement: "Templates",
    recommendationModeration: "Unapproved Recommendations",
    demoEmployees: "Demo Workers",
    networkDashboard: "Network Dashboard",
    translationOverrides: "Translation Overrides",
    legalDocuments: "Legal & Retention · Legal Documents",
    dataRetention: "Legal & Retention · Data Retention",
    ageRules: "Legal & Retention · Age Rules",
    ageReviews: "Legal & Retention · Age Reviews",
    translateAnchors: "Legal & Retention · Translate Anchors"
  };

  function hashPanelId() {
    const raw = String(location.hash || "").replace(/^#/, "").trim();
    if (!raw) return "";
    if (raw === "botDeeMasterSmartViewDemo") {
      window.__floqrBotDeeMgmtPage = "smartviews";
      window.__floqrBotDeeFocusId = "botDeeMasterSmartViewDemo";
      return "featuresBotDee";
    }
    if (raw === "botDeeMasterSmartPreviewDemo") {
      window.__floqrBotDeeMgmtPage = "smartpreview";
      window.__floqrBotDeeFocusId = "botDeeMasterSmartPreviewDemo";
      return "featuresBotDee";
    }
    const sub = /^featuresBotDee[-_:](\w+)$/.exec(raw);
    if (sub) {
      window.__floqrBotDeeMgmtPage = sub[1];
      return "featuresBotDee";
    }
    if (raw === "patronAccountMerge") return "duplicateRecords";
    if (raw === "demoWorkerMgmt" || raw === "demoPatronAccountMerge") return "demoEmployees";
    return raw;
  }

  function rememberMasterDeepLink(panelId = "") {
    const panel = String(panelId || hashPanelId() || "").trim();
    if (!panel || !byId(panel)) return;
    try {
      sessionStorage.setItem(MASTER_DEEPLINK_KEY, JSON.stringify({
        panel,
        href: `${location.pathname}${location.search}#${panel}`,
        at: Date.now()
      }));
    } catch (_) {}
  }

  function consumeMasterDeepLink() {
    try {
      const raw = sessionStorage.getItem(MASTER_DEEPLINK_KEY);
      if (raw) {
        sessionStorage.removeItem(MASTER_DEEPLINK_KEY);
        const parsed = JSON.parse(raw);
        const panel = String(parsed?.panel || "").trim();
        if (panel && byId(panel)) return panel;
      }
    } catch (_) {}
    const hash = hashPanelId();
    return hash && byId(hash) ? hash : "";
  }

  function panelLabel(panelId) {
    return PANEL_LABELS[panelId] || panelId || "Master Admin";
  }

  async function loginGoogle() {
    try {
      rememberMasterDeepLink();
      setText("masterStatus", "Opening Google sign-in...");
      await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    } catch(e) {
      setText("masterStatus", `${e.code || "error"}: ${e.message}`);
    }
  }

  async function loginMicrosoft() {
    const p = buildMicrosoftProvider();
    try {
      rememberMasterDeepLink();
      setText("masterStatus", "Opening Microsoft sign-in...");
      await auth.signInWithPopup(p);
    } catch(e) {
      if (isMicrosoftPopupIssue(e)) {
        try {
          rememberMasterDeepLink();
          setText("masterStatus", "Microsoft popup was blocked or closed. Redirecting instead...");
          await auth.signInWithRedirect(p);
          return;
        } catch(redirectError) {
          setText("masterStatus", masterAuthErrorMessage(redirectError));
          return;
        }
      }
      setText("masterStatus", masterAuthErrorMessage(e));
    }
  }

  async function logout() {
    await auth.signOut();
    window.location.reload();
  }

  function setupTabs() {
    const hideAllSubtabs = () => {
      /* Only the left-nav groups. In-page tablists (AI Crawling, country chips) use .admin-subtabs too. */
      document.querySelectorAll(".admin-tabs .admin-subtabs").forEach((el) => el.classList.add("hidden"));
      document.querySelectorAll(".admin-tab-parent").forEach((el) => el.setAttribute("aria-expanded", "false"));
    };

    const groupDefaultPanel = (group) => {
      const configured = String(group?.dataset?.defaultPanel || "").trim();
      if (configured && byId(configured)) return configured;
      return group?.querySelector(".admin-subtab")?.dataset.panel || "";
    };

    const activatePanel = (panelId, opts = {}) => {
      /* Legacy #featuresServices → Release Control (first Features page). */
      if (panelId === "featuresServices") panelId = "featuresReleaseControl";
      /* Card id, not a panel — Duplicate Records hosts Patron accounts (same mobile). */
      if (panelId === "patronAccountMerge") panelId = "duplicateRecords";
      if (panelId === "demoWorkerMgmt" || panelId === "demoPatronAccountMerge") panelId = "demoEmployees";
      if (!panelId || !byId(panelId)) return;
      rememberMasterDeepLink(panelId);
      document.querySelectorAll(".admin-panel-section").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll(".admin-tab:not(.admin-tab-parent)").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll(".admin-tabs .admin-subtab").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll(".admin-tab-parent").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll(".admin-l3tab, .admin-subtab[data-l3-target]").forEach((x) => x.classList.remove("active"));
      document.querySelectorAll("[data-l3-row]").forEach((x) => x.classList.add("hidden"));
      byId(panelId).classList.add("active");

      const sub = document.querySelector(`.admin-subtab[data-panel="${panelId}"]`);
      if (sub) {
        sub.classList.add("active");
        const group = sub.closest(".admin-tab-group");
        const parent = group?.querySelector(".admin-tab-parent");
        const subtabs = group?.querySelector(".admin-subtabs");
        parent?.classList.add("active");
        parent?.setAttribute("aria-expanded", "true");
        hideAllSubtabs();
        subtabs?.classList.remove("hidden");
      } else if (!opts.keepSubtabs) {
        hideAllSubtabs();
        document.querySelector(`.admin-tab[data-panel="${panelId}"]`)?.classList.add("active");
      }

      /* Pages nested one level deeper (Features → ShoutOut, Features → Twilio / SendGrid): keep the parent group,
         its page button and the third row of pages open and highlighted. */
      const l3 = document.querySelector(`.admin-l3tab[data-panel="${panelId}"]`);
      if (l3) {
        l3.classList.add("active");
        const row = l3.closest("[data-l3-row]");
        const group = l3.closest(".admin-tab-group");
        const parent = group?.querySelector(".admin-tab-parent");
        hideAllSubtabs();
        group?.querySelector(".admin-subtabs")?.classList.remove("hidden");
        row?.classList.remove("hidden");
        parent?.classList.add("active");
        parent?.setAttribute("aria-expanded", "true");
        const key = row?.getAttribute("data-l3-row") || "";
        const l2 = group?.querySelector(`.admin-subtab[data-l3-target="${key}"]`);
        l2?.classList.add("active");
        l2?.setAttribute("aria-expanded", "true");
      }

      if (panelId === "appLogging" && window.FLOQRAppLogging) window.FLOQRAppLogging.mount();
      if (panelId === "diagnosticsFloqCast" && window.FLOQRFloqCastDiagnostics) {
        window.FLOQRFloqCastDiagnostics.mount();
      }
      if (panelId === "diagnosticsShoutOut" && window.FLOQRShoutOutDiagnostics) {
        window.FLOQRShoutOutDiagnostics.mount();
      }
      if (panelId === "diagnosticsAiCrawl" && window.FLOQRAiCrawlDiagnostics) {
        window.FLOQRAiCrawlDiagnostics.mount();
      }
      if (panelId === "freeShoutoutPanel") window.FLOQRFreeShoutouts?.mountMaster?.();
      if (panelId === "dataAccessPanel") window.FLOQRDataAccessAdmin?.mount?.();
      if (panelId === "minglReportsPanel") window.FLOQRMinglReports?.mount?.();
      if (panelId === "mailSenderPanel") window.FLOQRMailSender?.mount?.();
      if ((panelId === "mailLogging" || panelId === "twilio_sendgridMailLogs") && window.FLOQRMailLogging) {
        window.FLOQRMailLogging.mount();
      }
      if (/^twilio(Sms|WhatsApp|Feature|Compliance)Logs$/.test(panelId) || panelId === "twilioLogging") {
        window.FLOQRTwilioLogging?.mount?.(panelId);
      }
      if (panelId === "networkDashboard") loadNetworkReports({force: false});
      if (panelId === "networkReconciliation") loadNetworkPaymentLedger();
      if (panelId === "securityLogs") {
        window.FLOQRDisplaySecurity?.loadDisplayAccessLogs?.();
        window.FLOQRDisplaySecurity?.loadAppCheckSecurityLogs?.();
      }
      if (panelId === "securitySystemMessages") window.FLOQRDisplaySecurity?.focusSecurityMessages?.();
      if (panelId === "displaySecurity") window.FLOQRDisplaySecurity?.populateClubList?.();
      if (panelId === "shoutoutCompletedLog" || panelId === "shoutoutRetention") {
        window.FLOQRMasterShoutouts?.onPanel?.(panelId);
      }
      if (panelId === "diagnosticsDisplayErrors") window.FLOQRDiagnosticsPanels?.focusDisplayLoadErrors?.();
      if (panelId === "diagnostics" || panelId === "diagnosticsManualTests" || panelId === "diagnosticArchives") {
        /* Summary strip from 5-min rollup first; full 27-collection refresh only via Run/Refresh. */
        window.FLOQRMasterAdminRollup?.paintForPanel?.(panelId);
        window.FLOQRDiagnostics?.mount?.({db, auth, storage});
        window.FLOQRDiagnosticsPanels?.ensureMounted?.();
      }
      if (panelId === "aiCrawling") {
        window.FLOQRMasterAdminRollup?.paintForPanel?.("aiCrawling");
        window.FLOQRAIDiscovery?.mountMasterAdminPanel?.({db, auth});
      }
      if (panelId === "duplicateRecords") {
        window.FLOQRMasterAdminRollup?.paintForPanel?.("duplicateRecords");
        window.FLOQRDuplicateRecords?.mount?.({db, auth});
      }
      if (panelId === "servicesCommerce") {
        window.FLOQRMasterAdminRollup?.paintForPanel?.("servicesCommerce");
        window.FLOQRMasterServices?.mount?.();
      }
      if (panelId === "templateManagement") {
        window.FLOQRMasterAdminRollup?.paintForPanel?.("templateManagement");
        loadManagedTemplates().catch(() => {});
      }
      if (panelId === "recommendationModeration") {
        window.FLOQRMasterAdminRollup?.paintForPanel?.("recommendationModeration");
        loadRecommendationModeration().catch(() => {});
      }
      if (panelId === "translationOverrides") {
        window.FLOQRMasterTranslationOverrides?.mount?.();
      }
      if (panelId === "legalDocuments") {
        window.FLOQRMasterLegalDocuments?.mount?.();
      }
      if (panelId === "dataRetention") {
        window.FLOQRMasterDataRetention?.mount?.();
      }
      if (panelId === "ageRules") {
        window.FLOQRMasterAgeRules?.mount?.();
      }
      if (panelId === "ageReviews") {
        window.FLOQRMasterAgeReviews?.mount?.();
      }
      if (panelId === "translateAnchors") {
        window.FLOQRMasterTranslateAnchors?.mount?.();
      }
      if (FEATURES_MGMT_PANEL_IDS.includes(panelId)) {
        window.FLOQRMasterFeatureServices?.mount?.(panelId);
      }
      if (panelId === "featuresVipPayments") {
        mountVipPaymentsMasterPanel();
      }
      if (panelId === "featuresPatronAccess") {
        window.FLOQREntityManagement?.openPatronAccess?.();
      }
      if (panelId === "demoEmployees") {
        window.FLOQRMasterDemoEmployees?.mount?.();
      }
      if (panelId === "dataClassification") {
        window.FLOQRMasterDataClassification?.mount?.();
      }
      if (AD_MGMT_PANEL_IDS.includes(panelId)) {
        window.FLOQRMasterAdManagement?.mount?.(panelId);
      }
      if (window.FLOQRSOS2FA?.isEntityMgmtPanel?.(panelId)) {
        window.FLOQRSOS2FA.mount({
          scope: "entityManagement",
          onUnlocked: () => window.FLOQREntityManagement?.onSos2faUnlocked?.()
        });
        window.FLOQRSOS2FA.onPanelActivate(panelId);
      } else {
        window.FLOQRSOS2FA?.onPanelActivate?.(panelId);
      }
      try {
        if (location.hash !== `#${panelId}`) history.replaceState(null, "", `#${panelId}`);
      } catch (_) {}
      try { window.FLOQRNav?.applyGlobalBack?.("floqrGlobalBack"); } catch (_) {}
    };

    const resumeDeepLinkPanel = (preferred = "") => {
      const panel = String(preferred || consumeMasterDeepLink() || hashPanelId() || "").trim();
      if (panel && byId(panel)) {
        activatePanel(panel);
        return panel;
      }
      return "";
    };

    document.querySelectorAll(".admin-tab[data-panel]").forEach((btn) => {
      btn.addEventListener("click", () => activatePanel(btn.dataset.panel));
    });

    document.querySelectorAll(".admin-tab-parent[data-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const group = btn.closest(".admin-tab-group");
        const subtabs = group?.querySelector(".admin-subtabs");
        const target = groupDefaultPanel(group);
        hideAllSubtabs();
        subtabs?.classList.remove("hidden");
        btn.classList.add("active");
        btn.setAttribute("aria-expanded", "true");
        if (target) activatePanel(target, {keepSubtabs: true});
      });
    });

    document.querySelectorAll(".admin-subtab[data-panel], .admin-l3tab[data-panel]").forEach((btn) => {
      btn.addEventListener("click", () => activatePanel(btn.dataset.panel));
    });

    document.querySelectorAll(".admin-subtab[data-l3-target]").forEach((btn) => {
      btn.addEventListener("click", () => activatePanel(btn.dataset.defaultPanel));
    });

    // Design notes: .cursor/rules/design-notes-master-admin-entity-mgmt.mdc
    const hashPanel = hashPanelId();
    if (hashPanel && byId(hashPanel)) {
      rememberMasterDeepLink(hashPanel);
      activatePanel(hashPanel);
    }

    window.addEventListener("hashchange", () => {
      const next = hashPanelId();
      if (next && byId(next)) activatePanel(next);
    });

    window.FLOQRMasterTabs = {activatePanel, resumeDeepLinkPanel, entityMgmtPanels: ENTITY_MGMT_PANEL_IDS};
  }

  function setupActionFeedback() {
    document.addEventListener("click", event => {
      const target = event.target?.closest?.("a,button");
      if (!target || !byId("masterAdminPage")?.contains(target)) return;
      const rawLabel = target.getAttribute("data-ai-label")
        || target.getAttribute("aria-label")
        || target.textContent
        || target.id
        || target.href
        || "action";
      const label = rawLabel.replace(/\s+/g, " ").trim().slice(0, 140) || "action";
      const href = target.tagName === "A" ? target.href : "";
      const skipLiveStatus = !!(target.closest("[data-ai-status-filter], .ai-crawl-pages, [data-ai-crawl-open], #runInstantCrawlBtn, #runManualCrawlBtn, #previewCrawlPlanBtn, #saveCrawlScheduleBtn, #extractSourceDetailsBtn, #aiDiscoveryCleanPastBtn"));
      const message = href
        ? `Clicked link: ${label}. Destination: ${href}`
        : `Clicked action: ${label}. Waiting for the feature-specific result message...`;
      setText("masterActionFeedback", message);
      if (target.closest("#diagnostics")) setText("diagnosticsStatus", message);
      if (target.closest("#diagnosticsDisplayErrors")) setText("displayLoadErrorsStatus", message);
      if (target.closest("#appLogging")) setText("appLoggingStatus", message);
      if (target.closest("#diagnosticsFloqCast")) setText("floqcastDiagStatus", message);
      if (target.closest("#diagnosticsShoutOut")) setText("shoutoutDiagStatus", message);
      const mergeRoot = target.closest("[data-patron-account-merge]");
      if (mergeRoot) {
        const mergeStatus = mergeRoot.querySelector("[data-merge-status]");
        if (mergeStatus) mergeStatus.textContent = message;
      } else if (target.closest("#duplicateRecords")) setText("duplicateRecordStatus", message);
      if (target.closest("#aiCrawling") && !skipLiveStatus) setText("aiDiscoveryStatus", message);
      if (target.closest("#staleRecordCleanup")) setText("staleRecordCleanupStatus", message);
    }, true);
  }

  function getProviderIds(user) {
    return (user?.providerData || []).map(p => String(p.providerId || "").toLowerCase());
  }

  function getEmailDomain(email) {
    return String(email || "").toLowerCase().split("@")[1] || "";
  }

  function hasFirebaseMfaEnrollment(user) {
    try {
      return !!(user && user.multiFactor && user.multiFactor.enrolledFactors && user.multiFactor.enrolledFactors.length > 0);
    } catch {
      return false;
    }
  }

  function masterSecurityCheck(user, claims, options = {}) {
    if (!user) return { ok:false, reason:"Not signed in." };

    const email = safeUser(user);
    const domain = getEmailDomain(email);
    const providers = getProviderIds(user);
    // Server-issued claim; some IdPs (Microsoft) report email_verified=false for real work accounts.
    const hasAdminClaim = claims?.masterAdmin === true || claims?.superAdmin === true;
    const hasFloqrAdmin = claims?.floqrAdmin === true || options.floqrAdminDocActive === true;

    if (!email || email === "unknown" || !email.includes("@")) {
      return { ok:false, reason:"Master Admin requires email-based Google or Microsoft sign-in." };
    }

    if (!hasAdminClaim && !MASTER_ADMIN_EMAILS.includes(email) && !hasFloqrAdmin) {
      return { ok:false, reason:`${email} is not listed in SHOUTOUT_MASTER_ADMIN_EMAILS and is not an assigned FloqR Admin.` };
    }

    const providerOk = providers.some(p => ALLOWED_PROVIDERS.includes(p));
    if (!providerOk) {
      return { ok:false, reason:`Master Admin must sign in with ${ALLOWED_PROVIDERS.join(" or ")}.` };
    }

    const isTemporaryException = TEMPORARY_EXCEPTION_EMAILS.includes(email);
    if (ENFORCE_DOMAINS && !ALLOWED_DOMAINS.includes(domain) && !isTemporaryException && !hasFloqrAdmin) {
      return { ok:false, reason:`Master Admin email must belong to ${ALLOWED_DOMAINS.join(" or ")}.` };
    }

    if (!hasAdminClaim && !hasFloqrAdmin && REQUIRE_VERIFIED_EMAIL && user.emailVerified === false) {
      return { ok:false, reason:"Master Admin email must be verified by the provider." };
    }

    const floqrAdminOnly = hasFloqrAdmin && !hasAdminClaim && !MASTER_ADMIN_EMAILS.includes(email);

    const domainMessage = hasAdminClaim
      ? "Master Admin claim present on the sign-in token."
      : floqrAdminOnly
        ? "Assigned FloqR Admin — Template Management access only."
      : ENFORCE_DOMAINS
        ? `Domain enforcement enabled for ${ALLOWED_DOMAINS.join(" or ")}.`
        : "Domain enforcement disabled; explicit email allow-list is active.";

    const mfaMessage = hasFirebaseMfaEnrollment(user)
      ? "Firebase MFA enrollment detected."
      : "MFA should be enforced by the identity provider for production Master Admin accounts.";

    return {
      ok:true,
      floqrAdminOnly,
      reason:`${floqrAdminOnly ? "FloqR Admin" : "Master admin"} verified. Providers: ${providers.join(", ")}. ${domainMessage} ${mfaMessage}`,
      shortStatus: floqrAdminOnly ? "Signed in as FloqR Admin (templates)." : "Signed in as Master Admin."
    };
  }

  async function readFloqrAdminActive(uid) {
    if (!uid) return false;
    try {
      const snap = await db.collection("floqrAdmins").doc(uid).get();
      return snap.exists && String(snap.data()?.status || "") === "active";
    } catch (error) {
      console.warn("floqrAdmins read failed", error?.message || error);
      return false;
    }
  }

  function applyFloqrAdminOnlyChrome(enabled) {
    document.documentElement.toggleAttribute("data-floqr-admin-only", !!enabled);
    document.querySelectorAll(".admin-tab-group, .admin-tab, .admin-subtab").forEach(el => {
      const panel = el.getAttribute("data-panel") || el.getAttribute("data-group") || "";
      const keep = !enabled || panel === "templateManagement" || panel === "entityManagement";
      if (el.classList.contains("admin-tab-group") && el.getAttribute("data-tab-group") === "entityManagement") {
        el.classList.toggle("hidden", false);
        return;
      }
      if (el.classList.contains("admin-subtab")) {
        el.classList.toggle("hidden", enabled && panel !== "templateManagement");
        return;
      }
      if (el.classList.contains("admin-tab-parent") && el.getAttribute("data-group") === "entityManagement") {
        el.classList.toggle("hidden", false);
        return;
      }
      if (el.classList.contains("admin-tab") || el.classList.contains("admin-tab-group")) {
        el.classList.toggle("hidden", enabled && el.getAttribute("data-group") !== "entityManagement" && el.getAttribute("data-tab-group") !== "entityManagement");
      }
    });
    if (enabled) {
      document.querySelector('[data-panel="templateManagement"]')?.click();
    }
  }

  async function refreshFloqrAdminList() {
    const wrap = byId("floqrAdminList");
    const options = byId("floqrAdminPatronOptions");
    if (options) {
      options.innerHTML = networkUsers.slice(0, 400).map(row => {
        const uid = row.uid || row.id;
        return `<option value="${esc(uid)}">${esc(`${row.displayName || row.email || uid} — ${row.email || uid}`)}</option>`;
      }).join("");
    }
    if (!wrap) return;
    try {
      const snap = await db.collection("floqrAdmins").where("status", "==", "active").limit(100).get();
      const rows = snap.docs.map(d => ({id: d.id, ...(d.data() || {})}));
      wrap.innerHTML = rows.length
        ? rows.map(row => `<div class="queue-item"><strong>${esc(row.displayName || row.email || row.uid || row.id)}</strong><p>${esc(row.email || "")}</p><small>uid ${esc(row.uid || row.id)} · granted by ${esc(row.grantedByEmail || "—")}</small></div>`).join("")
        : "<p class='sub'>No active FloqR Admins yet.</p>";
    } catch (error) {
      wrap.innerHTML = `<p class='sub'>Could not load FloqR Admins: ${esc(error?.message || error)}</p>`;
    }
  }

  async function assignFloqrAdmin() {
    const raw = String(byId("floqrAdminPatronSearch")?.value || "").trim();
    const patron = networkUsers.find(row => {
      const uid = String(row.uid || row.id || "");
      return uid === raw || String(row.email || "").toLowerCase() === raw.toLowerCase();
    }) || (raw && (await window.FLOQRAdminScreens.find(raw))[0]) || (raw && !raw.includes("@") ? {uid: raw, email: "", displayName: raw} : null);
    if (!patron?.uid && !patron?.id) {
      setText("floqrAdminAssignStatus", "Choose a patron uid or email first.");
      return;
    }
    const uid = patron.uid || patron.id;
    const email = String(patron.email || "").toLowerCase();
    await db.collection("floqrAdmins").doc(uid).set({
      uid,
      email,
      displayName: patron.displayName || patron.username || email || uid,
      status: "active",
      grantedByUid: auth.currentUser?.uid || "",
      grantedByEmail: safeUser(auth.currentUser),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    setText("floqrAdminAssignStatus", `Assigned FloqR Admin: ${patron.displayName || email || uid}. They can open Template Management after Google/Microsoft sign-in.`);
    refreshFloqrAdminList();
  }

  async function revokeFloqrAdmin() {
    const raw = String(byId("floqrAdminPatronSearch")?.value || "").trim();
    const uid = networkUsers.find(row => String(row.uid || row.id) === raw || String(row.email || "").toLowerCase() === raw.toLowerCase())?.uid
      || networkUsers.find(row => String(row.uid || row.id) === raw || String(row.email || "").toLowerCase() === raw.toLowerCase())?.id
      || (raw && (await window.FLOQRAdminScreens.find(raw))[0]?.uid)
      || (raw.includes("@") ? "" : raw);
    if (!uid) {
      setText("floqrAdminAssignStatus", "Choose a patron uid or email to revoke.");
      return;
    }
    await db.collection("floqrAdmins").doc(uid).set({
      uid,
      status: "revoked",
      grantedByUid: auth.currentUser?.uid || "",
      grantedByEmail: safeUser(auth.currentUser),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    setText("floqrAdminAssignStatus", `Revoked FloqR Admin for ${uid}.`);
    refreshFloqrAdminList();
  }

  function simpleRows(rows) {
    return `<div class="report-table">${rows.map(([k,v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }

  /** Lean reads — never default to 1000 fat docs (that freezes Master Admin on sign-in). */
  async function getCollectionSafe(name, limit = 200, fields = null) {
    try {
      const snap = await db.collection(name).limit(limit).get();
      return snap.docs.map(d => {
        const data = d.data() || {};
        if (!fields || !fields.length) return {id: d.id, ...data};
        const lean = {id: d.id};
        fields.forEach(key => {
          if (Object.prototype.hasOwnProperty.call(data, key)) lean[key] = data[key];
        });
        return lean;
      });
    } catch(e) {
      console.warn(`Could not read ${name}:`, e.message);
      return window.FLOQRAccessNotice?.report(name, e) || [];
    }
  }

  const USER_REPORT_FIELDS = [
    "uid", "email", "displayName", "fullName", "floqrHandle", "phone", "phoneNumber",
    "city", "favoriteGenres", "marketingConsent", "analyticsConsent", "photoURL"
  ];
  let patronSummary = null;
  /** ADR 0069: with the data access switch on, people come as handles or account IDs, and the reports use totals. */
  async function peopleRows() {
    try {
      const [people, totals] = await Promise.all([
        window.FLOQRAdminScreens.rows("people", () => getCollectionSafe("users", 200, USER_REPORT_FIELDS)),
        window.FLOQRAdminScreens.summary()
      ]);
      patronSummary = totals;
      return people;
    } catch (error) {
      console.warn("Could not read users:", error?.message || error);
      return [];
    }
  }
  const total = value => (value == null ? "Fewer than 5" : Number(value).toLocaleString());
  const topTotals = rows => (rows || []).map(row => `${row.value} (${row.n})`).join(", ") || "Not enough data yet";
  let networkReportsPromise = null;
  let networkReportsLoadedAt = 0;
  let lightLocationsPromise = null;

  function countBy(items, fn) {
    const out = {};
    items.forEach(item => {
      const key = fn(item);
      if (key) out[key] = (out[key] || 0) + 1;
    });
    return out;
  }

  function topList(counts, n=6) {
    return Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([k,v]) => `${k} (${v})`).join(", ") || "Not enough data yet";
  }

  function locationName(row = {}) {
    return row.locationName || row.clubName || row.brandName || row.name || row.id || "Unknown location";
  }

  function clubAdminUrl(id = "") {
    if (window.FLOQRNav?.adminPortalUrl) return window.FLOQRNav.adminPortalUrl(id);
    if (window.FLOQRNav?.adminHome) return window.FLOQRNav.adminHome({location: id, from: "master"});
    const url = new URL("./admin.html", window.location.href);
    url.searchParams.set("location", id);
    url.searchParams.set("from", "master");
    return `./admin.html?${url.searchParams.toString()}`;
  }

  function displayUrl(id = "") {
    return window.FLOQRNav?.stableDisplayUrl?.(id) || `./display.html?location=${encodeURIComponent(id)}`;
  }

  function secondaryDisplayUrl(id = "") {
    return window.FLOQRNav?.stableSecondaryDisplayUrl?.(id) || `./display2.html?location=${encodeURIComponent(id)}`;
  }

  function mergeClubSnapshots(locationRows = [], clubRows = []) {
    const merged = new Map();
    locationRows.forEach((row = {}) => {
      const id = String(row.id || row.clubId || "").trim();
      if (!id) return;
      merged.set(id, {...row, id});
    });
    clubRows.forEach((row = {}) => {
      const id = String(row.id || row.clubId || row.primaryLocationId || "").trim();
      if (!id) return;
      const prev = merged.get(id) || {id};
      merged.set(id, {
        ...row,
        ...prev,
        id,
        // Prefer display settings + address profile from clubLocations when present.
        displayScreenFormatIds: prev.displayScreenFormatIds || row.displayScreenFormatIds,
        primaryDisplayScreenFormatId: prev.primaryDisplayScreenFormatId || row.primaryDisplayScreenFormatId,
        secondaryDisplayScreenFormatId: prev.secondaryDisplayScreenFormatId || row.secondaryDisplayScreenFormatId,
        displayFooterBrand: prev.displayFooterBrand || row.displayFooterBrand,
        streetAddress: prev.streetAddress || row.streetAddress,
        address: prev.address || row.address,
        city: prev.city || row.city,
        region: prev.region || row.region,
        country: prev.country || row.country,
        sourceCollection: prev.sourceCollection || "clubs+clubLocations"
      });
    });
    return Array.from(merged.values());
  }

  function slugify(value = "") {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `club-${Date.now()}`;
  }

  function addressParts(fullAddress = "") {
    const parts = String(fullAddress || "").split(",").map(x => x.trim()).filter(Boolean);
    const city = parts.length >= 2 ? parts[parts.length - 3] || parts[parts.length - 2] : "";
    const regionZip = parts.length >= 2 ? parts[parts.length - 2] : "";
    const country = parts.length >= 1 ? parts[parts.length - 1] : "";
    const region = (regionZip.match(/[A-Za-z]{2,}/) || [""])[0];
    return {city, region, country: country || "United States"};
  }

  function ledPanelFromFormatId(formatId = "") {
    const format = (window.FLOQR_DISPLAY_FORMATS || {})[formatId] || {};
    return {
      widthCm: Number(format.widthCm || 0) || null,
      heightCm: Number(format.heightCm || 0) || null,
      pixelWidth: Number(format.pixelWidth || 0) || null,
      pixelHeight: Number(format.pixelHeight || 0) || null,
      pixelPitchMm: format.pixelPitchMm == null ? null : Number(format.pixelPitchMm),
      formatId: String(formatId || ""),
      label: String(format.label || formatId || "")
    };
  }

  function normalizeClubDisplayConfig({displayScreenFormatIds = [], primaryDisplayScreenFormatId = "", displayFooterBrand = "FLOQR ShoutOut"} = {}) {
    const formats = Array.from(new Set((displayScreenFormatIds || []).map(String).filter(id => DISPLAY_FORMAT_IDS.includes(id))));
    const selected = formats.length ? formats : ["led-96x48"];
    const primary = selected.includes(primaryDisplayScreenFormatId) ? primaryDisplayScreenFormatId : selected[0];
    const panel = ledPanelFromFormatId(primary);
    return {
      displayScreenFormatIds: selected,
      primaryDisplayScreenFormatId: primary,
      displayType: primary,
      screenFormatId: primary,
      ledPanel: {
        width: panel.widthCm,
        height: panel.heightCm,
        widthCm: panel.widthCm,
        heightCm: panel.heightCm,
        pixelWidth: panel.pixelWidth,
        pixelHeight: panel.pixelHeight,
        pixelPitchMm: panel.pixelPitchMm,
        formatId: primary,
        label: panel.label
      },
      displayFooterBrand: String(displayFooterBrand || "FLOQR ShoutOut").trim() || "FLOQR ShoutOut"
    };
  }

  function clubOnboardingPayload(input = {}) {
    const name = String(input.clubName || input["Club Name"] || "").trim();
    const suppliedFullAddress = String(input.fullAddress || input["Full Address"] || input.address || "").trim();
    const supplied = {
      streetAddress:String(input.streetAddress || input.addressLine1 || "").trim(),
      city:String(input.city || "").trim(),
      stateRegion:String(input.stateRegion || input.region || input.state || "").trim(),
      postalCode:String(input.postalCode || input.zipCode || "").trim(),
      country:String(input.country || "").trim()
    };
    const fullAddress = suppliedFullAddress || (window.FLOQRAddress?.fullAddress(supplied) || [supplied.streetAddress, supplied.city, supplied.stateRegion, supplied.postalCode, supplied.country].filter(Boolean).join(", "));
    const inferred = addressParts(fullAddress);
    const id = slugify(`${name}-${inferred.city || input.city || ""}-${inferred.region || input.region || ""}`);
    const genres = splitCSV(input.genres || input["Music Genres"] || input.musicGenres);
    const displayScreenFormatIds = Array.isArray(input.displayScreenFormatIds)
      ? input.displayScreenFormatIds
      : Array.from(document.querySelectorAll("[data-onboard-screen-format]:checked")).map(el => el.dataset.onboardScreenFormat);
    const primaryFromForm = String(input.primaryDisplayScreenFormatId || byId("clubOnboardPrimaryDisplayFormat")?.value || "").trim();
    const displayConfig = normalizeClubDisplayConfig({
      displayScreenFormatIds,
      primaryDisplayScreenFormatId: primaryFromForm,
      displayFooterBrand: "FLOQR ShoutOut"
    });
    return {
      id,
      clubId: id,
      locationName: name,
      clubName: name,
      brandName: name,
      streetAddress:supplied.streetAddress || (suppliedFullAddress ? fullAddress.split(",")[0].trim() : ""),
      addressLine1:supplied.streetAddress || (suppliedFullAddress ? fullAddress.split(",")[0].trim() : ""),
      fullAddress,
      address: fullAddress,
      city: supplied.city || inferred.city || "",
      region: supplied.stateRegion || inferred.region || "",
      stateRegion:supplied.stateRegion || inferred.region || "",
      postalCode:supplied.postalCode,
      country: supplied.country || inferred.country || "United States",
      locationLabel:window.FLOQRAddress?.publicLocation({city:supplied.city || inferred.city || "", stateRegion:supplied.stateRegion || inferred.region || "", country:supplied.country || inferred.country || "United States"}) || "",
      telephone: String(input.telephone || input.phone || input["Telephone #"] || "").trim(),
      officialWebsite: String(input.website || input.Website || "").trim(),
      email: String(input.email || input["Customer Email"] || "").trim(),
      socialMediaHandles: {
        instagram: String(input.instagram || input.Instagram || "").trim(),
        facebook: String(input.facebook || input.Facebook || "").trim(),
        x: String(input.x || input.X || "").trim(),
        tiktok: String(input.tiktok || input["Tic Tok"] || input.TikTok || input.Tiktok || "").trim()
      },
      genres,
      ...displayConfig,
      publicProfileType: "club",
      visibility: "public",
      services: ["shoutout", "guestList"],
      maxGuestListCampaigns: 6,
      mediaPolicy: {
        maxMainMedia: 1,
        maxPublicImages: 5,
        maxPublicVideos: 5,
        maxMarketingVideoSeconds: 15
      },
      masterAdminUids: auth.currentUser?.uid ? [auth.currentUser.uid] : [],
      adminEmails: [safeUser(auth.currentUser)].filter(x => x && x !== "unknown"),
      onboardingSource: "master-admin",
      onboardingVersion: `v${CURRENT_VERSION}`,
      updatedByUid: auth.currentUser?.uid || "",
      updatedByEmail: safeUser(auth.currentUser),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
  }

  function readClubOnboardingForm() {
    return clubOnboardingPayload({
      clubName: byId("clubOnboardName")?.value,
      streetAddress:byId("clubOnboardStreetAddress")?.value,
      city:byId("clubOnboardCity")?.value,
      stateRegion:byId("clubOnboardRegion")?.value,
      postalCode:byId("clubOnboardPostalCode")?.value,
      country:byId("clubOnboardCountry")?.value,
      telephone: byId("clubOnboardPhone")?.value,
      website: byId("clubOnboardWebsite")?.value,
      email: byId("clubOnboardEmail")?.value,
      instagram: byId("clubOnboardInstagram")?.value,
      facebook: byId("clubOnboardFacebook")?.value,
      x: byId("clubOnboardX")?.value,
      tiktok: byId("clubOnboardTiktok")?.value,
      genres: byId("clubOnboardGenres")?.value,
      displayScreenFormatIds: Array.from(document.querySelectorAll("[data-onboard-screen-format]:checked")).map(el => el.dataset.onboardScreenFormat),
      primaryDisplayScreenFormatId: byId("clubOnboardPrimaryDisplayFormat")?.value
    });
  }

  /**
   * Feature: Club onboarding — persist venue + provision Display 1/2 Xibo tokens.
   * Tokens are generated server-side and returned once for the onboarding preview warning.
   */
  async function saveClubOnboarding(payload) {
    if (!payload.locationName) throw new Error("Club Name is required.");
    if (!payload.streetAddress || !payload.city || !payload.region || !payload.country) throw new Error("Street address, city, state/region, and country are required.");
    await db.collection("clubLocations").doc(payload.id).set(payload, {merge:true});
    await db.collection("clubs").doc(payload.id).set({
      clubId: payload.id,
      clubName: payload.clubName,
      brandName: payload.brandName,
      primaryLocationId: payload.id,
      adminEmails: payload.adminEmails,
      masterAdminUids: payload.masterAdminUids,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    await db.collection("clubOnboardingRecords").doc(payload.id).set({
      ...payload,
      adminPortalUrl: clubAdminUrl(payload.id),
      displayUrl: displayUrl(payload.id),
      secondaryDisplayUrl: secondaryDisplayUrl(payload.id),
      status: "created"
    }, {merge:true});
    if (window.FLOQRAIIndex) {
      const indexRecord = window.FLOQRAIIndex.clubLocationIndexRecord(payload.id, payload);
      await window.FLOQRAIIndex.upsertAiIndex(db, `clubLocation_${payload.id}`, indexRecord);
    }

    // Provision private board secrets (?k=). Cleartext returned only when newly created.
    let displaySecrets = null;
    try {
      const fn = firebase.app().functions("us-central1").httpsCallable("provisionVenueDisplayTokens");
      const result = await fn({
        locationId: payload.id,
        tokenRequired: true,
        onlyIfMissing: true
      });
      displaySecrets = result?.data || null;
    } catch (err) {
      console.warn("[onboarding display tokens]", err?.message || err);
      displaySecrets = {ok: false, error: err?.message || "Token provision failed"};
    }

    return {...payload, displaySecrets};
  }

  /**
   * Feature: One-time Xibo token reveal on Master Admin club onboarding results.
   * Warns operators to paste into Xibo before leaving — Security portal only shows obfuscated values later.
   */
  function renderOnboardingResult(payload, targetId = "clubOnboardingPreview") {
    const wrap = byId(targetId);
    if (!wrap) return;
    const secrets = payload.displaySecrets || {};
    const reveal = secrets.revealOnce === true && secrets.primaryUrl && secrets.secondaryUrl;
    const tokenBlock = reveal ? `
      <div class="display-token-onetime" style="margin-top:12px;padding:12px;border:2px solid #dfff5a;border-radius:12px;background:rgba(223,255,90,.08)">
        <p><strong>⚠️ Copy into Xibo NOW — one-time full display tokens</strong></p>
        <p class="sub small">After you leave this onboarding result, Master Admin → Display Security only shows <em>obfuscated</em> tokens. You will need <strong>Rotate</strong> to get a new full URL.</p>
        <p><strong>Display 1 (ShoutOut) Xibo URL</strong></p>
        <p><code style="word-break:break-all">${esc(secrets.primaryUrl)}</code></p>
        <p><strong>Display 2 (floqCast) Xibo URL</strong></p>
        <p><code style="word-break:break-all">${esc(secrets.secondaryUrl)}</code></p>
        <p class="sub small">${esc(secrets.warning || "")}</p>
      </div>` : (secrets.primaryTokenObfuscated || secrets.warning ? `
      <div class="sub small" style="margin-top:10px">
        Display tokens: already provisioned (obfuscated D1 ${esc(secrets.primaryTokenObfuscated || "—")} · D2 ${esc(secrets.secondaryTokenObfuscated || "—")}).
        ${esc(secrets.warning || "Use Display Security → Rotate for a new one-time Xibo URL.")}
      </div>` : secrets.error ? `<p class="sub small">Display token provision warning: ${esc(secrets.error)}</p>` : "");
    wrap.innerHTML = `<div class="queue-item">
      <strong>${esc(payload.locationName)}</strong>
      <p>${esc(payload.fullAddress || "")}</p>
      <p><strong>Club Location ID:</strong> ${esc(payload.id)}</p>
      <p><strong>Venue Admin Portal URL:</strong> <a class="message-inline-link" href="${esc(clubAdminUrl(payload.id))}">${esc(clubAdminUrl(payload.id))}</a></p>
      <p><strong>ShoutOut URL (no token — do not use in Xibo when token required):</strong> <a class="message-inline-link" href="${esc(displayUrl(payload.id))}">${esc(displayUrl(payload.id))}</a></p>
      <p><strong>floqCast URL (no token):</strong> <a class="message-inline-link" href="${esc(secondaryDisplayUrl(payload.id))}">${esc(secondaryDisplayUrl(payload.id))}</a></p>
      ${tokenBlock}
    </div>`;
  }

  async function createClubFromForm() {
    try {
      setText("clubOnboardingStatus", "Creating club venue...");
      const payload = readClubOnboardingForm();
      await saveClubOnboarding(payload);
      renderOnboardingResult(payload);
      setText("clubOnboardingStatus", `Created ${payload.locationName}.`);
      await loadLightLocations();
      if (byId("networkDashboard")?.classList.contains("active")) await loadNetworkReports({force: true});
    } catch (e) {
      setText("clubOnboardingStatus", `Club onboarding failed: ${e.message || e}`);
    }
  }

  function parseCsv(text = "") {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      const next = text[i + 1];
      if (quoted && ch === '"' && next === '"') { cell += '"'; i += 1; continue; }
      if (ch === '"') { quoted = !quoted; continue; }
      if (!quoted && ch === ",") { row.push(cell); cell = ""; continue; }
      if (!quoted && (ch === "\n" || ch === "\r")) {
        if (ch === "\r" && next === "\n") i += 1;
        row.push(cell);
        if (row.some(x => String(x).trim())) rows.push(row);
        row = [];
        cell = "";
        continue;
      }
      cell += ch;
    }
    row.push(cell);
    if (row.some(x => String(x).trim())) rows.push(row);
    if (!rows.length) return [];
    const headers = rows.shift().map(x => x.trim());
    return rows.map(values => Object.fromEntries(headers.map((h, i) => [h, values[i] || ""])));
  }

  let previewedClubCsvRows = [];

  async function previewClubCsv() {
    const file = byId("clubOnboardingCsvFile")?.files?.[0];
    const report = byId("clubOnboardingCsvReport");
    if (!file || !report) return;
    const text = await file.text();
    previewedClubCsvRows = parseCsv(text).map(clubOnboardingPayload);
    report.innerHTML = previewedClubCsvRows.length ? previewedClubCsvRows.map(row => `<div class="queue-item">
      <strong>${esc(row.locationName || "Unnamed club")}</strong>
      <p>${esc(row.fullAddress || "")}</p>
      <small>${esc(row.id)} - ${esc((row.genres || []).join(", "))}</small>
    </div>`).join("") : "<p class='sub'>No importable club rows found.</p>";
  }

  async function importClubCsv() {
    const report = byId("clubOnboardingCsvReport");
    if (!previewedClubCsvRows.length) await previewClubCsv();
    if (!previewedClubCsvRows.length) return;
    setText("clubOnboardingStatus", `Importing ${previewedClubCsvRows.length} club(s)...`);
    const imported = [];
    for (const row of previewedClubCsvRows) {
      // Each new club gets one-time display tokens in displaySecrets (show in import report).
      imported.push(await saveClubOnboarding(row));
    }
    if (report) {
      report.innerHTML = imported.map(row => {
        const secrets = row.displaySecrets || {};
        const reveal = secrets.revealOnce === true;
        return `<div class="queue-item">
        <strong>${esc(row.locationName)}</strong>
        <p>Created: <a class="message-inline-link" href="${esc(clubAdminUrl(row.id))}">${esc(clubAdminUrl(row.id))}</a></p>
        ${reveal ? `<p class="sub small"><strong>⚠️ Copy Xibo URLs now</strong><br/>D1: <code style="word-break:break-all">${esc(secrets.primaryUrl)}</code><br/>D2: <code style="word-break:break-all">${esc(secrets.secondaryUrl)}</code></p>` : `<p class="sub small">Display tokens: ${esc(secrets.primaryTokenObfuscated || "see Display Security")}</p>`}
      </div>`;
      }).join("");
    }
    setText("clubOnboardingStatus", `Imported ${imported.length} club(s).`);
    await loadLightLocations();
    if (byId("networkDashboard")?.classList.contains("active")) await loadNetworkReports({force: true});
  }

  async function createPromoterOnboarding() {
    const identity = String(byId("promoterOnboardIdentity")?.value || "").trim();
    const name = String(byId("promoterOnboardName")?.value || "").trim();
    const clubId = String(byId("promoterOnboardClubId")?.value || "").trim();
    const payload = {
      promoterName: name,
      patronIdentity: identity,
      promoterCompany: String(byId("promoterOnboardCompany")?.value || "").trim(),
      independentPromoter: !!byId("promoterOnboardIndependent")?.checked,
      affiliatedClubLocationId: clubId,
      roleType: "Promoter",
      status: "pending-patron-match",
      createdByUid: auth.currentUser?.uid || "",
      createdByEmail: safeUser(auth.currentUser),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (!name || !identity) {
      byId("promoterOnboardingReport").innerHTML = "<p class='status'>Promoter name and patron email/username are required.</p>";
      return;
    }
    const docId = slugify(`${identity}-${clubId || name}`);
    await db.collection("promoterOnboardingRecords").doc(docId).set(payload, {merge:true});
    byId("promoterOnboardingReport").innerHTML = simpleRows([
      ["Promoter", name],
      ["Patron identity", identity],
      ["Affiliated club", clubId || "Not assigned yet"],
      ["Status", "Created; match this record to an existing patron before role activation"]
    ]);
  }

  function entitySearchText(row = {}) {
    return [
      row.id,
      row.locationName,
      row.clubName,
      row.brandName,
      row.address,
      row.fullAddress,
      row.city,
      row.region,
      row.country,
      row.onboardingSource,
      row.discoveryMode
    ].filter(Boolean).join(" ").toLowerCase();
  }

  function patronSearchText(row = {}) {
    return [row.uid, row.id, row.displayName, row.username, row.email, row.phoneNumber, ...eligibleServiceRoles(row)].filter(Boolean).join(" ").toLowerCase();
  }

  function eligibleServiceRoles(row = {}) {
    const sources = [
      ...(Array.isArray(row.requestedRoles) ? row.requestedRoles : []),
      ...(Array.isArray(row.electedRoles) ? row.electedRoles : []),
      ...(Array.isArray(row.approvedRoles) ? row.approvedRoles : []),
      row.requestedRole,
      row.electedRole,
      row.serviceSubtype,
      row.publicProfileType,
      row.roleType,
      row.role
    ].filter(Boolean).map(value => String(value).toLowerCase());
    const roles = [];
    const add = role => { if (!roles.includes(role)) roles.push(role); };
    sources.forEach(value => {
      if (value.includes("promoter")) add("Promoter");
      if (/\bdj\b|disc jockey/.test(value)) add("DJ");
      if (/waiter|waitress|hospitality/.test(value)) add("Waiter / Waitress");
      if (/bottle/.test(value)) add("Bottle Service");
      if (/bartender|barman|bar man/.test(value)) add("Bartender / Barman");
      if (/videographer|camera operator|cameraman|camera man|photographer|cinematographer|media ?creator/.test(value)) add("Videographer / Camera Operator");
    });
    return roles;
  }

  function updateEntityAssignmentSummary() {
    const wrap = byId("entityAssignmentSummary");
    const club = networkLocations.find(row => row.id === selectedEntityClubId);
    const patron = networkUsers.find(row => (row.uid || row.id) === selectedEntityPatronUid);
    const roles = patron ? eligibleServiceRoles(patron) : [];
    if (wrap) wrap.innerHTML = simpleRows([
      ["Selected entity", club ? `${locationName(club)} (${club.id})` : "Choose a club"],
      ["Selected patron", patron ? `${patron.displayName || patron.username || patron.email || patron.uid || patron.id} (${patron.email || patron.uid || patron.id})` : "Choose an eligible service patron"],
      ["Elected service role", roles.join(", ") || "No eligible role elected"],
      ["Activation", club && patron && roles.length ? "Ready to assign Club Admin portal access" : "Waiting for an entity and eligible patron"]
    ]);
    if (byId("assignEntityClubAdminBtn")) byId("assignEntityClubAdminBtn").disabled = !(club && patron && patron.profileCompleted === true && roles.length);
  }

  function renderEntityClubResults() {
    const wrap = byId("entityClubResults");
    if (!wrap) return;
    const query = String(byId("entityClubSearch")?.value || "").trim().toLowerCase();
    const exact = networkLocations.find(row => String(row.id).toLowerCase() === query || locationName(row).toLowerCase() === query);
    if (exact) selectedEntityClubId = exact.id;
    const options = byId("entityClubOptions");
    if (options) options.innerHTML = networkLocations.slice().sort((a,b) => locationName(a).localeCompare(locationName(b))).map(row => `<option value="${esc(row.id)}">${esc(`${locationName(row)} - ${window.FLOQRAddress?.publicLocation?.(row) || [row.city, row.country].filter(Boolean).join(", ")}`)}</option>`).join("");
    const rows = query ? networkLocations.filter(row => entitySearchText(row).includes(query)).slice(0, 16) : networkLocations.filter(row => row.id === selectedEntityClubId);
    wrap.innerHTML = rows.length ? rows.map(row => `<button class="entity-result-card ${row.id === selectedEntityClubId ? "selected" : ""}" type="button" data-entity-club-id="${esc(row.id)}">
      <strong>${esc(locationName(row))}</strong>
      <span>${esc([row.city, row.region, row.country].filter(Boolean).join(", ") || row.address || row.fullAddress || row.id)}</span>
      <small>${esc(row.onboardingSource || row.discoveryMode || "FLOQR clubLocations")}</small>
    </button>`).join("") : `<p class='sub'>${query ? "No matching imported or discovered club was found." : "Type to search or choose a club from the dropdown."}</p>`;
    wrap.querySelectorAll("[data-entity-club-id]").forEach(button => button.addEventListener("click", () => {
      selectedEntityClubId = button.dataset.entityClubId || "";
      byId("entityClubSearch").value = selectedEntityClubId;
      renderEntityClubResults();
      updateEntityAssignmentSummary();
    }));
  }

  function renderEntityPatronResults() {
    const wrap = byId("entityPatronResults");
    if (!wrap) return;
    const query = String(byId("entityPatronSearch")?.value || "").trim().toLowerCase();
    const eligible = networkUsers.filter(row => eligibleServiceRoles(row).length);
    const exact = eligible.find(row => String(row.uid || row.id).toLowerCase() === query || String(row.email || "").toLowerCase() === query || String(row.username || "").toLowerCase() === query);
    if (exact) selectedEntityPatronUid = exact.uid || exact.id;
    const options = byId("entityPatronOptions");
    if (options) options.innerHTML = eligible.slice().sort((a,b) => String(a.displayName || a.email || "").localeCompare(String(b.displayName || b.email || ""))).map(row => `<option value="${esc(row.uid || row.id)}">${esc(`${row.displayName || row.username || row.email || row.uid || row.id} - ${eligibleServiceRoles(row).join(", ")}`)}</option>`).join("");
    const rows = query ? eligible.filter(row => patronSearchText(row).includes(query)).slice(0, 16) : eligible.filter(row => (row.uid || row.id) === selectedEntityPatronUid);
    wrap.innerHTML = rows.length ? rows.map(row => {
      const uid = row.uid || row.id;
      const complete = row.profileCompleted === true;
      return `<button class="entity-result-card ${uid === selectedEntityPatronUid ? "selected" : ""}" type="button" data-entity-patron-uid="${esc(uid)}" ${complete ? "" : "disabled"}>
        <strong>${esc(row.displayName || row.username || row.email || uid)}</strong>
        <span>${esc(row.email || row.phoneNumber || uid)}</span>
        <span>${esc(eligibleServiceRoles(row).join(", "))}</span>
        <small>${complete ? "Completed patron profile — eligible" : "Profile incomplete — not eligible"}</small>
      </button>`;
    }).join("") : `<p class='sub'>${query ? "No matching elected service patron was found." : "Type to search or choose an elected service patron from the dropdown."}</p>`;
    wrap.querySelectorAll("[data-entity-patron-uid]").forEach(button => button.addEventListener("click", () => {
      selectedEntityPatronUid = button.dataset.entityPatronUid || "";
      byId("entityPatronSearch").value = selectedEntityPatronUid;
      renderEntityPatronResults();
      updateEntityAssignmentSummary();
    }));
  }

  async function assignSelectedEntityClubAdmin() {
    const club = networkLocations.find(row => row.id === selectedEntityClubId);
    const patron = networkUsers.find(row => (row.uid || row.id) === selectedEntityPatronUid);
    if (!club || !patron || patron.profileCompleted !== true || !eligibleServiceRoles(patron).length) {
      setText("entityOnboardingStatus", "Select one club and one completed patron who elected an eligible service role, including videographer/camera operator when applicable.");
      return;
    }
    const uid = patron.uid || patron.id;
    const email = String(patron.email || "").toLowerCase();
    setText("entityOnboardingStatus", `Assigning ${patron.displayName || email || uid} to ${locationName(club)}...`);
    if (club.sourceCollection && club.sourceCollection !== "clubLocations") {
      await db.collection("clubLocations").doc(club.id).set({
        locationName:locationName(club),
        brandName:club.brandName || club.proposedTitle || locationName(club),
        address:club.address || club.proposedAddress || "",
        city:club.city || "",
        region:club.region || club.stateRegion || "",
        country:club.country || "",
        telephone:club.telephone || club.phone || "",
        officialWebsite:club.officialWebsite || club.website || club.sourceUrl || "",
        socialMediaHandles:club.socialMediaHandles || {},
        onboardingSource:club.sourceCollection,
        sourceRecordId:club.sourceRecordId || "",
        active:true,
        status:"active",
        displayScreenFormatIds:club.displayScreenFormatIds || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || ["led-96x48"],
        primaryDisplayScreenFormatId:club.primaryDisplayScreenFormatId || "led-96x48",
        createdAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
    let backendActivated = false;
    if (functions) {
      try {
        const sessionId = window.FLOQRSOS2FA?.getSessionId?.("entityManagement") || "";
        const result = await functions.httpsCallable("assignClubAdmin")({clubId:club.id, clubLocationId:club.id, patronUid:uid, sos2faSessionId: sessionId});
        backendActivated = result?.data?.status === "active";
      } catch (error) {
        console.warn("assignClubAdmin callable unavailable; using assignment-record fallback:", error?.message || error);
      }
    }
    if (!backendActivated) {
      const assignmentId = `${club.id}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
      const assignment = {
        clubLocationId:club.id,
        clubLocationName:locationName(club),
        patronUid:uid,
        patronEmail:email,
        patronDisplayName:patron.displayName || patron.username || email || uid,
        electedServiceRoles:eligibleServiceRoles(patron),
        role:"Club Admin",
        status:"active",
        assignedByUid:auth.currentUser?.uid || "",
        assignedByEmail:safeUser(auth.currentUser),
        assignedAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      };
      await db.collection("clubAdminAssignments").doc(assignmentId).set(assignment, {merge:true});
      await db.collection("clubLocations").doc(club.id).set({
        adminUids:firebase.firestore.FieldValue.arrayUnion(uid),
        adminEmails:email ? firebase.firestore.FieldValue.arrayUnion(email) : (club.adminEmails || []),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      await db.collection("clubs").doc(club.id).set({
        adminUids:firebase.firestore.FieldValue.arrayUnion(uid),
        adminEmails:email ? firebase.firestore.FieldValue.arrayUnion(email) : [],
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
    setText("entityOnboardingStatus", `${patron.displayName || email || uid} now has Club Admin access to ${locationName(club)}. ${backendActivated ? "The patron profile and venue records were synchronized by the backend." : "The assignment record is active; deploy assignClubAdmin to synchronize custom claims/profile role fields."}`);
    updateEntityAssignmentSummary();
  }

  function managedTemplateScreenIds() {
    return Array.from(document.querySelectorAll("[data-template-screen-format]:checked")).map(el => el.dataset.templateScreenFormat);
  }

  function templateNumber(value, fallback, minimum, maximum) {
    const parsed = Number(value);
    return Math.min(maximum, Math.max(minimum, Number.isFinite(parsed) ? parsed : fallback));
  }

  function clearManagedTemplateForm() {
    ["templateManageId","templateManageName","templateManageCategory","templateManageTags","templateManageDescription","templateManageHowitWorks96","templateManageHowitWorks64x48","templateManageHowitWorks64x32"].forEach(id => { if (byId(id)) byId(id).value = ""; });
    if (byId("templateManageClass")) byId("templateManageClass").value = "neon";
    if (byId("templateManageMainLimit")) byId("templateManageMainLimit").value = "45";
    if (byId("templateManageLineCount")) byId("templateManageLineCount").value = "3";
    if (byId("templateManageLineLimit")) byId("templateManageLineLimit").value = "15";
    if (byId("templateManageSubLimit")) byId("templateManageSubLimit").value = "60";
    if (byId("templateManageMainTextSize")) byId("templateManageMainTextSize").value = "16";
    if (byId("templateManageSubTextSize")) byId("templateManageSubTextSize").value = "6";
    if (byId("templateManagePreviewMain")) byId("templateManagePreviewMain").value = "SHOUTOUT";
    if (byId("templateManagePreviewSub")) byId("templateManagePreviewSub").value = "FLOQR";
    if (byId("templateManagePrice")) byId("templateManagePrice").value = "0";
    if (byId("templateManageSupportsMedia")) byId("templateManageSupportsMedia").checked = false;
    if (byId("templateManageBackgroundEditable")) {
      byId("templateManageBackgroundEditable").checked = true;
      byId("templateManageBackgroundEditable").disabled = false;
    }
    document.querySelectorAll("[data-template-screen-format]").forEach(el => { el.checked = true; });
  }

  function fillManagedTemplateForm(template = {}) {
    if (byId("templateManageId")) byId("templateManageId").value = template.id || "";
    if (byId("templateManageName")) byId("templateManageName").value = template.name || "";
    if (byId("templateManageClass")) byId("templateManageClass").value = template.className || "neon";
    if (byId("templateManageCategory")) byId("templateManageCategory").value = template.category || "";
    if (byId("templateManageTags")) byId("templateManageTags").value = (template.tags || []).join(", ");
    if (byId("templateManageDescription")) byId("templateManageDescription").value = template.description || "";
    const how = template.howitWorks && typeof template.howitWorks === "object" ? template.howitWorks : {};
    const howStr = typeof template.howitWorks === "string" ? template.howitWorks : "";
    if (byId("templateManageHowitWorks96")) byId("templateManageHowitWorks96").value = how["led-96x48"] || howStr || "";
    if (byId("templateManageHowitWorks64x48")) byId("templateManageHowitWorks64x48").value = how["led-64x48"] || howStr || "";
    if (byId("templateManageHowitWorks64x32")) byId("templateManageHowitWorks64x32").value = how["led-64x32"] || howStr || "";
    if (byId("templateManageMainLimit")) byId("templateManageMainLimit").value = template.maxMainCharacters || 45;
    if (byId("templateManageLineCount")) byId("templateManageLineCount").value = template.lineCount || 3;
    if (byId("templateManageLineLimit")) byId("templateManageLineLimit").value = template.maxCharactersPerLine || 15;
    if (byId("templateManageSubLimit")) byId("templateManageSubLimit").value = template.maxSubCharacters ?? 60;
    if (byId("templateManageMainTextSize")) byId("templateManageMainTextSize").value = template.mainTextSizePercent || 20.8;
    if (byId("templateManageSubTextSize")) byId("templateManageSubTextSize").value = template.subTextSizePercent || 7.8;
    if (byId("templateManagePreviewMain")) byId("templateManagePreviewMain").value = template.defaultMain || "SHOUTOUT";
    if (byId("templateManagePreviewSub")) byId("templateManagePreviewSub").value = template.defaultSub || template.category || "FLOQR";
    if (byId("templateManagePrice")) {
      const cents = Math.max(0, Math.round(Number(template.priceCents || 0)));
      byId("templateManagePrice").value = (cents / 100).toFixed(2);
    }
    if (byId("templateManageSupportsMedia")) byId("templateManageSupportsMedia").checked = !!(template.supportsMedia || template.supportsImage || template.supportsVideo);
    if (byId("templateManageBackgroundEditable")) {
      const isPublishedTemplate = !!window.SHOUTOUT_TEMPLATES?.[template.id];
      byId("templateManageBackgroundEditable").checked = isPublishedTemplate || template.backgroundEditable !== false;
      byId("templateManageBackgroundEditable").disabled = isPublishedTemplate;
    }
    const flags = window.FLOQRScreenDatapoints?.applyTemplate?.({...template}) || template;
    document.querySelectorAll("[data-template-screen-format]").forEach(el => {
      const family = window.FLOQRScreenDatapoints?.familyOf?.(el.dataset.templateScreenFormat);
      el.checked = family ? window.FLOQRScreenDatapoints.as01(flags[`Is${family}`]) === 1 : false;
    });
    byId("templateManageId")?.scrollIntoView?.({behavior:"smooth", block:"center"});
  }

  async function loadManagedTemplates() {
    managedTemplates = Object.fromEntries(Object.entries(window.SHOUTOUT_TEMPLATES || {}).map(([id, data]) => [id, {id, source:"package", ...data}]));
    const rows = await getCollectionSafe("templates", 500);
    rows.forEach(row => {
      const packaged = window.SHOUTOUT_TEMPLATES?.[row.id];
      const merged = {...managedTemplates[row.id], ...row, id:row.id, source:"Firestore", backgroundEditable:packaged ? true : row.backgroundEditable !== false};
      managedTemplates[row.id] = window.FLOQRScreenDatapoints?.applyTemplate?.(merged) || merged;
    });
    renderTemplateManagement();
  }

  function renderTemplateManagement() {
    const wrap = byId("templateManagementList");
    if (!wrap) return;
    const query = String(byId("templateManagementSearch")?.value || "").trim().toLowerCase();
    const rows = Object.values(managedTemplates).filter(template => {
      if (!query) return true;
      const how = template.howitWorks && typeof template.howitWorks === "object" ? Object.values(template.howitWorks).join(" ") : (template.howitWorks || "");
      return [template.id, template.name, template.category, template.description, how, ...(template.tags || []), ...(template.screenFormatIds || [])].join(" ").toLowerCase().includes(query);
    }).sort((a,b) => String(a.name || a.id).localeCompare(String(b.name || b.id)));
    wrap.innerHTML = rows.map(template => {
      const how = template.howitWorks && typeof template.howitWorks === "object" ? template.howitWorks : {};
      const how96 = how["led-96x48"] || (typeof template.howitWorks === "string" ? template.howitWorks : "");
      const clubOwned = Array.isArray(template.venueIds) && template.venueIds.length;
      const scopeLabel = clubOwned
        ? ("Club-owned (" + (template.venueIds || []).join(", ") + ")")
        : (template.scope || "Shared");
      const letterFit = ["led-96x48", "led-64x48", "led-64x32"].map(id => {
        const caps = window.FLOQRTextLayout?.resolve?.(template, id);
        if (!caps?.supported) return null;
        return String(caps.formatLabel || id).replace(/^LED\s*/i, "") + ": " + caps.lineCount + "x" + caps.perLine + "=" + caps.main;
      }).filter(Boolean).join(" · ");
      const priceLabel = Number(template.priceCents) > 0
        ? ("$" + (Number(template.priceCents) / 100).toFixed(2))
        : "Free";
      const statusLabel = template.status === "deleted" ? "deactivated" : "active";
      const toggleLabel = template.status === "deleted" ? "Activate" : "Deactivate";
      const bgLabel = template.backgroundEditable === false ? "locked" : "editable";
      const tagNote = clubOwned
        ? "<em>(catalog; Club Admin may replace with venue Tag chips)</em>"
        : "<em>(FLOQR catalog — Club Admin read-only)</em>";
      return [
        '<div class="queue-item managed-template-row ' + (template.status === "deleted" ? "is-deactivated" : "") + '">',
        '<div class="message-envelope-head"><strong>' + esc(template.name || template.id) + '</strong><span>' + statusLabel + ' · ' + esc(scopeLabel) + '</span></div>',
        '<p><strong>Description:</strong> ' + esc(template.description || "No description") + '</p>',
        how96 ? ('<p class="sub small"><strong>How it works (96×48):</strong> ' + esc(how96) + '</p>') : '',
        '<p class="sub small"><strong>Tag:</strong> ' + esc((template.tags || []).join(", ") || "None") + ' ' + tagNote + '</p>',
        '<small>' + esc(template.id) + ' | ' + esc(priceLabel) + ' | Screens: ' + esc((template.screenFormatIds || []).join(", ") || "not tagged") + ' | Letter fit (1-3 m): ' + esc(letterFit || "n/a") + ' | Background: ' + bgLabel + '</small>',
        '<div class="queue-actions"><button type="button" data-template-view="' + esc(template.id) + '">View</button><button type="button" data-template-preview="' + esc(template.id) + '">Preview</button><button type="button" data-template-edit="' + esc(template.id) + '">Edit</button><button type="button" data-template-toggle="' + esc(template.id) + '">' + toggleLabel + '</button><button type="button" data-template-delete="' + esc(template.id) + '">Delete</button></div>',
        '</div>'
      ].join("");
    }).join("") || "<p class='sub'>No templates matched.</p>";
    wrap.querySelectorAll("[data-template-view]").forEach(button => button.addEventListener("click", () => viewManagedTemplate(managedTemplates[button.dataset.templateView] || {})));
    wrap.querySelectorAll("[data-template-preview]").forEach(button => button.addEventListener("click", () => viewManagedTemplate(managedTemplates[button.dataset.templatePreview] || {})));
    wrap.querySelectorAll("[data-template-edit]").forEach(button => button.addEventListener("click", () => fillManagedTemplateForm(managedTemplates[button.dataset.templateEdit] || {})));
    wrap.querySelectorAll("[data-template-toggle]").forEach(button => button.addEventListener("click", async () => {
      const template = managedTemplates[button.dataset.templateToggle] || {};
      const status = template.status === "deleted" ? "active" : "deleted";
      await db.collection("templates").doc(button.dataset.templateToggle).set({status, updatedAt:firebase.firestore.FieldValue.serverTimestamp(), updatedByUid:auth.currentUser?.uid || ""}, {merge:true});
      setText("templateManagementStatus", `${template.name || template.id} is now ${status}.`);
      await loadManagedTemplates();
    }));
    wrap.querySelectorAll("[data-template-delete]").forEach(button => button.addEventListener("click", async () => {
      const template = managedTemplates[button.dataset.templateDelete] || {};
      await db.collection("templates").doc(button.dataset.templateDelete).set({
        status:"deleted",
        deletedAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedByUid:auth.currentUser?.uid || ""
      }, {merge:true});
      setText("templateManagementStatus", `${template.name || template.id} deleted.`);
      await loadManagedTemplates();
    }));
  }

  function closeManagedTemplateView() { byId("templateViewModal")?.classList.add("hidden"); }

  function currentManagedTemplateDraft() {
    const id = slugify(byId("templateManageId")?.value || byId("templateManageName")?.value || "unsaved-template");
    const lineCount = Math.round(templateNumber(byId("templateManageLineCount")?.value, 3, 1, 8));
    const maxCharactersPerLine = Math.round(templateNumber(byId("templateManageLineLimit")?.value, 15, 1, 160));
    const requestedTotal = Math.round(templateNumber(byId("templateManageMainLimit")?.value, lineCount * maxCharactersPerLine, 1, 1000));
    const screenFormatIds = managedTemplateScreenIds();
    const screenFlags = window.FLOQRScreenDatapoints?.templateFirestoreFields?.({
      ...(window.FLOQRScreenDatapoints?.flagsFromLedIds?.(screenFormatIds, "isKey") || {})
    }) || {};
    return {
      id,
      name:String(byId("templateManageName")?.value || "Unsaved Template").trim() || "Unsaved Template",
      className:byId("templateManageClass")?.value || "neon",
      category:String(byId("templateManageCategory")?.value || "").trim(),
      tags:splitCSV(byId("templateManageTags")?.value),
      description:String(byId("templateManageDescription")?.value || "").trim(),
      howitWorks:{
        "led-96x48":String(byId("templateManageHowitWorks96")?.value || "").trim(),
        "led-64x48":String(byId("templateManageHowitWorks64x48")?.value || "").trim(),
        "led-64x32":String(byId("templateManageHowitWorks64x32")?.value || "").trim()
      },
      supportsMedia:!!byId("templateManageSupportsMedia")?.checked,
      backgroundEditable:window.SHOUTOUT_TEMPLATES?.[id] ? true : byId("templateManageBackgroundEditable")?.checked !== false,
      defaultMain:String(byId("templateManagePreviewMain")?.value || "SHOUTOUT").trim(),
      defaultSub:String(byId("templateManagePreviewSub")?.value || "FLOQR").trim(),
      maxMainCharacters:Math.min(requestedTotal, lineCount * maxCharactersPerLine),
      maxSubCharacters:Math.round(templateNumber(byId("templateManageSubLimit")?.value, 60, 0, 1000)),
      lineCount,
      maxCharactersPerLine,
      mainTextSizePercent:templateNumber(byId("templateManageMainTextSize")?.value, 20.8, 4, 40),
      subTextSizePercent:templateNumber(byId("templateManageSubTextSize")?.value, 7.8, 2, 20),
      Is96x48: screenFlags.Is96x48,
      Is64x48: screenFlags.Is64x48,
      Is64x32: screenFlags.Is64x32,
      screenFormatIds: screenFlags.screenFormatIds || (screenFormatIds.length ? screenFormatIds : [...(window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || [])]),
      status:managedTemplates[id]?.status || "active"
    };
  }

  function managedTemplateFormats(template = {}) {
    const formats = window.FLOQR_DISPLAY_FORMATS || {};
    const ids = template.screenFormatIds?.length ? template.screenFormatIds : (window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || Object.keys(formats));
    const selected = ids.map(id => formats[id]).filter(Boolean);
    return selected.length ? selected : Object.values(formats);
  }

  function managedTemplatePreviewLines(template = {}) {
    const maxLines = Math.round(templateNumber(template.lineCount, 3, 1, 8));
    const perLine = Math.round(templateNumber(template.maxCharactersPerLine, 15, 1, 160));
    const total = Math.round(templateNumber(template.maxMainCharacters, maxLines * perLine, 1, maxLines * perLine));
    const source = String(template.defaultMain || "SHOUTOUT").replace(/\s+/g, " ").trim().slice(0, total);
    const words = source.split(" ").filter(Boolean);
    const lines = [];
    let line = "";
    words.forEach(word => {
      let remaining = word;
      while (remaining.length > perLine && lines.length < maxLines) {
        if (line) { lines.push(line); line = ""; }
        if (lines.length < maxLines) lines.push(remaining.slice(0, perLine));
        remaining = remaining.slice(perLine);
      }
      if (!remaining || lines.length >= maxLines) return;
      const candidate = line ? `${line} ${remaining}` : remaining;
      if (candidate.length <= perLine) line = candidate;
      else { lines.push(line); line = remaining; }
    });
    if (line && lines.length < maxLines) lines.push(line);
    return lines.length ? lines.slice(0, maxLines) : ["SHOUTOUT"];
  }

  function renderManagedTemplateDisplay() {
    const template = managedTemplatePreview || {};
    const formats = managedTemplateFormats(template);
    const format = formats.find(item => item.id === byId("templatePreviewDisplayType")?.value) || formats[0];
    if (!format) return;
    const safeClass = /^[a-z0-9_-]+$/i.test(template.className || "") ? template.className : "neon";
    const mainSize = templateNumber(template.mainTextSizePercent, 20.8, 4, 40);
    const subSize = templateNumber(template.subTextSizePercent, 7.8, 2, 20);
    const maxSub = Math.round(templateNumber(template.maxSubCharacters, 60, 0, 1000));
    const subtext = String(template.defaultSub || template.category || "FLOQR").slice(0, maxSub);
    const preview = byId("templateViewPreview");
    const device = byId("templatePreviewDevice");
    device.style.aspectRatio = format.aspectRatio || `${format.pixelWidth} / ${format.pixelHeight}`;
    device.style.setProperty("--preview-aspect", format.pixelWidth / format.pixelHeight);
    device.setAttribute("aria-label", `${format.label} display preview at ${format.pixelWidth} by ${format.pixelHeight} pixels`);
    preview.className = `template-view-preview ${safeClass} ${template.supportsMedia ? "has-media" : "text-only"}`;
    preview.style.setProperty("--preview-main-size", mainSize);
    preview.style.setProperty("--preview-sub-size", subSize);
    preview.innerHTML = `<div class="template-preview-pixel-grid" aria-hidden="true"></div><div class="template-preview-content"><div class="template-preview-main">${managedTemplatePreviewLines(template).map(line => `<span>${esc(line)}</span>`).join("")}</div><div class="template-preview-sub">${esc(subtext)}</div></div>${template.supportsMedia ? '<div class="template-preview-media"><strong>MEDIA</strong><span>image / video area</span></div>' : ""}`;
    setText("templatePreviewDisplayMeta", `${format.label} physical display • ${format.pixelWidth} × ${format.pixelHeight} px • ${String(format.aspectRatio || "").replace(/\s/g, "")}`);
    byId("templateViewDetails").innerHTML = simpleRows([
      ["Template ID", template.id || "-"],
      ["Status", template.status === "deleted" ? "deactivated" : "active"],
      ["Selected display", `${format.label} / ${format.pixelWidth} × ${format.pixelHeight} px`],
      ["Category", template.category || "-"],
      ["Description", template.description || "No description"],
      ["How it works 96×48", (template.howitWorks && template.howitWorks["led-96x48"]) || (typeof template.howitWorks === "string" ? template.howitWorks : "") || "-"],
      ["How it works 64×48", (template.howitWorks && template.howitWorks["led-64x48"]) || "-"],
      ["How it works 64×32", (template.howitWorks && template.howitWorks["led-64x32"]) || "-"],
      ["Tags", (template.tags || []).join(", ") || "-"],
      ["Media", template.supportsMedia || template.supportsImage || template.supportsVideo ? "Image/video enabled" : "Text only"],
      ["Text limits", `${template.lineCount || 3} main lines / ${template.maxCharactersPerLine || 15} per line / ${template.maxMainCharacters || 45} main total / ${template.maxSubCharacters ?? 60} subtext`],
      ["Text sizing", `${mainSize}% main / ${subSize}% subtext (relative to display height)`],
      ["Compatible displays", (template.screenFormatIds || []).join(", ") || "Not tagged"],
      ["Background", template.backgroundEditable === false ? "Locked" : "Editable"]
    ]);
  }

  function viewManagedTemplate(template = {}) {
    managedTemplatePreview = template;
    byId("templateViewName").textContent = template.name || template.id || "Template";
    const formats = managedTemplateFormats(template);
    byId("templatePreviewDisplayType").innerHTML = formats.map(format => `<option value="${esc(format.id)}">${esc(format.label)} — ${format.pixelWidth} × ${format.pixelHeight} px</option>`).join("");
    renderManagedTemplateDisplay();
    byId("templateViewModal").classList.remove("hidden");
  }

  async function saveManagedTemplate() {
    const id = slugify(byId("templateManageId")?.value || byId("templateManageName")?.value || "");
    const name = String(byId("templateManageName")?.value || "").trim();
    if (!id || !name) { setText("templateManagementStatus", "Template ID and name are required."); return; }
    const supportsMedia = !!byId("templateManageSupportsMedia")?.checked;
    const screenFormatIds = managedTemplateScreenIds();
    if (!screenFormatIds.length) { setText("templateManagementStatus", "Select at least one compatible screen format."); return; }
    const screenFlags = window.FLOQRScreenDatapoints?.templateFirestoreFields?.({
      ...(managedTemplates[id] || {}),
      ...(window.FLOQRScreenDatapoints?.flagsFromLedIds?.(screenFormatIds, "isKey") || {})
    }) || {
      Is96x48: screenFormatIds.includes("led-96x48") ? 1 : 0,
      Is64x48: screenFormatIds.includes("led-64x48") ? 1 : 0,
      Is64x32: screenFormatIds.includes("led-64x32") ? 1 : 0,
      screenFormatIds
    };
    const lineCount = Math.round(templateNumber(byId("templateManageLineCount")?.value, 3, 1, 8));
    const maxCharactersPerLine = Math.round(templateNumber(byId("templateManageLineLimit")?.value, 15, 1, 160));
    const requestedTotal = Math.round(templateNumber(byId("templateManageMainLimit")?.value, lineCount * maxCharactersPerLine, 1, 1000));
    const maxMainCharacters = Math.min(requestedTotal, lineCount * maxCharactersPerLine);
    const maxSubCharacters = Math.round(templateNumber(byId("templateManageSubLimit")?.value, 60, 0, 1000));
    const mainTextSizePercent = templateNumber(byId("templateManageMainTextSize")?.value, 20.8, 4, 40);
    const subTextSizePercent = templateNumber(byId("templateManageSubTextSize")?.value, 7.8, 2, 20);
    const priceCents = Math.max(0, Math.round(Number(byId("templateManagePrice")?.value || 0) * 100));
    const priceLabel = priceCents > 0 ? `$${(priceCents / 100).toFixed(priceCents % 100 ? 2 : 0)}` : "Free";
    const payload = {
      id,
      name,
      className:byId("templateManageClass")?.value || "neon",
      category:String(byId("templateManageCategory")?.value || "").trim(),
      tags:splitCSV(byId("templateManageTags")?.value),
      description:String(byId("templateManageDescription")?.value || "").trim(),
      howitWorks:{
        "led-96x48":String(byId("templateManageHowitWorks96")?.value || "").trim(),
        "led-64x48":String(byId("templateManageHowitWorks64x48")?.value || "").trim(),
        "led-64x32":String(byId("templateManageHowitWorks64x32")?.value || "").trim()
      },
      supportsMedia,
      supportsImage:supportsMedia,
      supportsVideo:supportsMedia,
      backgroundEditable:window.SHOUTOUT_TEMPLATES?.[id] ? true : byId("templateManageBackgroundEditable")?.checked !== false,
      mediaMode:supportsMedia ? "Image/video placeholder" : "No image/video",
      maxMainCharacters,
      maxSubCharacters,
      lineCount,
      maxCharactersPerLine,
      mainTextSizePercent,
      subTextSizePercent,
      defaultMain:String(byId("templateManagePreviewMain")?.value || "SHOUTOUT").trim(),
      defaultSub:String(byId("templateManagePreviewSub")?.value || "FLOQR").trim(),
      priceCents,
      priceLabel,
      Is96x48: screenFlags.Is96x48,
      Is64x48: screenFlags.Is64x48,
      Is64x32: screenFlags.Is64x32,
      screenFormatIds: screenFlags.screenFormatIds || screenFormatIds,
      status:managedTemplates[id]?.status || "active",
      // Preserve club ownership — never force Shared over an exclusive venue template.
      scope: (() => {
        const existing = managedTemplates[id] || window.SHOUTOUT_TEMPLATES?.[id] || {};
        const venueIds = Array.isArray(existing.venueIds) ? existing.venueIds.map(String).filter(Boolean) : [];
        if (venueIds.length) return String(existing.scope || "Club");
        return String(existing.scope || "Shared") || "Shared";
      })(),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp(),
      updatedByUid:auth.currentUser?.uid || "",
      updatedByEmail:safeUser(auth.currentUser)
    };
    const existingOwned = managedTemplates[id] || window.SHOUTOUT_TEMPLATES?.[id] || {};
    if (Array.isArray(existingOwned.venueIds) && existingOwned.venueIds.length) {
      payload.venueIds = existingOwned.venueIds.map(String).filter(Boolean);
    }
    const collectableSource = {...existingOwned, ...payload, id};
    if (window.FLOQRTemplatePatronInputs?.stampTemplate) {
      window.FLOQRTemplatePatronInputs.stampTemplate(collectableSource);
      payload.collectableInputCount = collectableSource.collectableInputCount;
      payload.patronInputs = collectableSource.patronInputs;
      payload.patronInputFamily = collectableSource.patronInputFamily;
      const slotCount = Number(collectableSource.collectableInputCount) || 0;
      for (let i = 1; i <= slotCount; i++) {
        payload["collectableInput" + i] = collectableSource["collectableInput" + i];
      }
    }
    await db.collection("templates").doc(id).set(payload, {merge:true});
    setText("templateManagementStatus", `${name} saved with ${lineCount} line(s), ${maxCharactersPerLine} characters per line, ${maxMainCharacters} main and ${maxSubCharacters} subtext characters, ${mainTextSizePercent}%/${subTextSizePercent}% text sizing, ${screenFormatIds.length} display type(s), and a ${payload.backgroundEditable ? "customizable" : "locked"} background.`);
    await loadManagedTemplates();
    fillManagedTemplateForm(managedTemplates[id] || payload);
  }

  function recommendationStatus(record = {}) {
    const status = String(record.status || record.approvalStatus || "pending").toLowerCase();
    return ["pending", "approved", "rejected"].includes(status) ? status : "pending";
  }

  async function loadRecommendationModeration() {
    const packaged = (window.FLOQR_RECOMMENDATION_SEED_QUEUE || []).map(item => ({...item, sourceRecord:"package"}));
    const stored = await getCollectionSafe("shoutoutRecommendations", 1000);
    const records = new Map(packaged.map(item => [item.id, item]));
    stored.forEach(item => records.set(item.id, {...records.get(item.id), ...item, id:item.id, sourceRecord:"Firestore"}));
    recommendationRecords = Array.from(records.values()).map(item => ({...item, status:recommendationStatus(item)}));
    renderRecommendationModeration();
  }

  function renderRecommendationModeration() {
    const list = byId("recommendationModerationList");
    if (!list) return;
    const pending = recommendationRecords.filter(item => recommendationStatus(item) === "pending");
    const approved = recommendationRecords.filter(item => recommendationStatus(item) === "approved");
    const rejected = recommendationRecords.filter(item => recommendationStatus(item) === "rejected");
    setText("recommendationPendingCount", pending.length.toLocaleString());
    setText("recommendationApprovedCount", approved.length.toLocaleString());
    setText("recommendationRejectedCount", rejected.length.toLocaleString());
    setText("recommendationRightsCount", recommendationRecords.filter(item => item.rightsStatus === "original-non-lyrical").length.toLocaleString());

    const selectedStatus = byId("recommendationStatusFilter")?.value || "pending";
    const query = String(byId("recommendationModerationSearch")?.value || "").trim().toLowerCase();
    const visible = recommendationRecords
      .filter(item => selectedStatus === "all" || recommendationStatus(item) === selectedStatus)
      .filter(item => !query || [item.mainText, item.subText, item.genre, item.tone, item.sourceArtist, item.sourceTrack, item.sourceNote].join(" ").toLowerCase().includes(query))
      .sort((a,b) => `${a.sourceArtist || ""} ${a.sourceTrack || ""} ${a.mainText || ""}`.localeCompare(`${b.sourceArtist || ""} ${b.sourceTrack || ""} ${b.mainText || ""}`));

    list.innerHTML = visible.map(item => {
      const status = recommendationStatus(item);
      const mainText = String(item.mainText || item.main || "").trim();
      const subText = String(item.subText || item.sub || "").trim();
      const source = [item.sourceArtist, item.sourceTrack].filter(Boolean).join(" — ") || item.source || "Patron submission";
      const rights = item.rightsNote || (item.rightsStatus === "original-non-lyrical" ? "Original wording; no lyrics stored." : "Copyright/originality review required.");
      return `<div class="queue-item recommendation-review-row">
        <div class="message-envelope-head"><strong>${esc(mainText || "Untitled recommendation")}</strong><span>${esc(status)}</span></div>
        <p>${esc(subText)}</p>
        <small>${esc(source)} | ${esc(item.genre || "general")} | ${esc(item.tone || "general")} | ${mainText.length} main / ${subText.length} sub characters</small>
        <p class="sub small">${esc(rights)}${item.sourceNote ? ` ${esc(item.sourceNote)}` : ""}</p>
        <div class="queue-actions">
          <button type="button" data-recommendation-id="${esc(item.id)}" data-recommendation-status="approved" ${status === "approved" ? "disabled" : ""}>Approve</button>
          <button type="button" data-recommendation-id="${esc(item.id)}" data-recommendation-status="rejected" ${status === "rejected" ? "disabled" : ""}>Reject</button>
          <button type="button" data-recommendation-id="${esc(item.id)}" data-recommendation-status="pending" ${status === "pending" ? "disabled" : ""}>Return to Unapproved</button>
        </div>
      </div>`;
    }).join("") || "<p class='sub'>No recommendations match this review view.</p>";

    setText("recommendationModerationStatus", `${visible.length} shown. Only approved recommendations are available on the patron ShoutOut screen.`);
    list.querySelectorAll("[data-recommendation-id][data-recommendation-status]").forEach(button => {
      button.addEventListener("click", () => reviewRecommendation(button.dataset.recommendationId, button.dataset.recommendationStatus));
    });
  }

  async function reviewRecommendation(id, status) {
    const record = recommendationRecords.find(item => item.id === id);
    if (!record || !["pending", "approved", "rejected"].includes(status)) return;
    const now = firebase.firestore.FieldValue.serverTimestamp();
    const payload = {
      mainText:String(record.mainText || record.main || "").trim(),
      subText:String(record.subText || record.sub || "").trim(),
      genre:String(record.genre || "general"),
      tone:String(record.tone || "general"),
      source:String(record.source || "admin-review"),
      sourceType:String(record.sourceType || "admin-reviewed"),
      sourceArtist:String(record.sourceArtist || ""),
      sourceTrack:String(record.sourceTrack || ""),
      sourceNote:String(record.sourceNote || ""),
      rightsStatus:String(record.rightsStatus || "review-required"),
      rightsNote:String(record.rightsNote || "Copyright/originality review required."),
      seedVersion:String(record.seedVersion || ""),
      status,
      reviewedAt:now,
      reviewedByUid:auth.currentUser?.uid || "",
      reviewedByEmail:safeUser(auth.currentUser),
      approvedAt:status === "approved" ? now : null,
      rejectedAt:status === "rejected" ? now : null
    };
    setText("recommendationModerationStatus", `Saving ${status} review for ${payload.mainText || id}...`);
    await db.collection("shoutoutRecommendations").doc(id).set(payload, {merge:true});
    await loadRecommendationModeration();
    setText("recommendationModerationStatus", `${payload.mainText || id} is now ${status}.`);
  }

  function renderClubAdminUrls(locationRows = []) {
    const wrap = byId("clubAdminUrlList");
    if (!wrap) return;
    if (window.FLOQREntityManagement?.updateLocations) {
      window.FLOQREntityManagement.updateLocations(locationRows);
      populateClubDisplaySetupOptions(locationRows);
      return;
    }
    const rows = locationRows
      .filter(row => row && row.id)
      .sort((a,b) => locationName(a).localeCompare(locationName(b)));
    wrap.innerHTML = rows.length ? rows.map(row => {
      const admin = clubAdminUrl(row.id);
      const where = [row.city, row.region || row.state || row.province, row.country].filter(Boolean).join(", ");
      return `<div class="queue-item">
        <div class="message-envelope-head">
          <strong>${esc(locationName(row))}</strong>
          <span>${esc(row.id)}</span>
        </div>
        <p>${esc(where || row.locationLabel || "Location details not added yet")}</p>
        <p><strong>Venue Admin Portal URL:</strong> <a class="message-inline-link" href="${esc(admin)}" target="_blank" rel="noopener">${esc(admin)}</a></p>
      </div>`;
    }).join("") : "<p class='sub'>No club locations found yet.</p>";
    populateClubDisplaySetupOptions(locationRows);
  }

  function populateClubDisplaySetupOptions(locationRows = []) {
    const list = byId("clubDisplaySetupOptions");
    if (!list) return;
    const rows = (locationRows.length ? locationRows : networkLocations).filter(row => row && row.id);
    list.innerHTML = rows
      .sort((a, b) => locationName(a).localeCompare(locationName(b)))
      .map(row => `<option value="${esc(row.id)}">${esc(locationName(row))} (${esc(row.id)})</option>`)
      .join("");
  }

  function resolveClubDisplaySetupId(raw = "") {
    const value = String(raw || "").trim();
    if (!value) return "";
    const lower = value.toLowerCase();
    const match = networkLocations.find(row => {
      const id = String(row.id || "").toLowerCase();
      const name = locationName(row).toLowerCase();
      return id === lower || name === lower || `${name} (${id})` === lower;
    });
    return match?.id || (networkLocations.some(row => row.id === value) ? value : value);
  }

  function applyClubDisplaySetupForm(config = {}, locationId = "") {
    const formats = new Set(config.displayScreenFormatIds || []);
    document.querySelectorAll("[data-club-settings-screen-format]").forEach(input => {
      input.checked = formats.has(input.dataset.clubSettingsScreenFormat);
    });
    if (byId("clubDisplaySetupPrimaryFormat")) byId("clubDisplaySetupPrimaryFormat").value = config.primaryDisplayScreenFormatId || "led-96x48";
    if (byId("clubDisplaySetupFooterBrand")) byId("clubDisplaySetupFooterBrand").value = config.displayFooterBrand || "FLOQR ShoutOut";
    if (byId("clubDisplaySetupLocationId")) byId("clubDisplaySetupLocationId").value = locationId || "";
    clubDisplaySetupLocationId = locationId || "";
  }

  async function loadClubDisplaySetup() {
    const locationId = resolveClubDisplaySetupId(byId("clubDisplaySetupSearch")?.value || byId("clubDisplaySetupLocationId")?.value || "");
    if (!locationId) {
      setText("clubDisplaySetupStatus", "Choose a club location first.");
      return;
    }
    setText("clubDisplaySetupStatus", `Loading display settings for ${locationId}...`);
    const snap = await db.collection("clubLocations").doc(locationId).get();
    const staticLoc = (window.SHOUTOUT_CLUB_LOCATIONS || {})[locationId] || {};
    const data = snap.exists ? (snap.data() || {}) : staticLoc;
    if (!snap.exists && !staticLoc.locationName && !staticLoc.brandName) {
      setText("clubDisplaySetupStatus", `No clubLocations doc found for ${locationId}. You can still save to create/update it.`);
    }
    const config = normalizeClubDisplayConfig({
      displayScreenFormatIds: data.displayScreenFormatIds || staticLoc.displayScreenFormatIds || ["led-96x48"],
      primaryDisplayScreenFormatId: data.primaryDisplayScreenFormatId || data.displayType || data.screenFormatId || staticLoc.primaryDisplayScreenFormatId || "led-96x48",
      displayFooterBrand: data.displayFooterBrand || "FLOQR ShoutOut"
    });
    if (byId("clubDisplaySetupSearch")) byId("clubDisplaySetupSearch").value = locationId;
    applyClubDisplaySetupForm(config, locationId);
    const preview = byId("clubDisplaySetupPreview");
    if (preview) {
      preview.innerHTML = `<p><strong>${esc(locationName({...staticLoc, ...data, id:locationId}))}</strong></p>
        <p>Primary: ${esc(config.primaryDisplayScreenFormatId)} · Panel ${esc(config.ledPanel.widthCm || "?")}×${esc(config.ledPanel.heightCm || "?")} cm</p>
        <p>Formats: ${esc(config.displayScreenFormatIds.join(", "))}</p>
        <p>Footer brand: ${esc(config.displayFooterBrand)}</p>
        <p><a class="message-inline-link" href="${esc(displayUrl(locationId))}" target="_blank" rel="noopener">Open Display 1</a>
           · <a class="message-inline-link" href="${esc(secondaryDisplayUrl(locationId))}" target="_blank" rel="noopener">Open Display 2</a></p>`;
    }
    setText("clubDisplaySetupStatus", `Loaded display type setup for ${locationId}.`);
  }

  function applyHeist64x32Preset() {
    if (byId("clubDisplaySetupSearch")) byId("clubDisplaySetupSearch").value = "heist-washington-dc";
    applyClubDisplaySetupForm(normalizeClubDisplayConfig({
      displayScreenFormatIds: ["led-64x32"],
      primaryDisplayScreenFormatId: "led-64x32",
      displayFooterBrand: "FLOQR ShoutOut"
    }), "heist-washington-dc");
    setText("clubDisplaySetupStatus", "Heist DC preset applied locally — click Save Display Type Setup to write Firestore.");
  }

  async function saveClubDisplaySetup() {
    const locationId = resolveClubDisplaySetupId(byId("clubDisplaySetupSearch")?.value || clubDisplaySetupLocationId || "");
    if (!locationId) {
      setText("clubDisplaySetupStatus", "Choose a club location first.");
      return;
    }
    const formats = Array.from(document.querySelectorAll("[data-club-settings-screen-format]:checked")).map(el => el.dataset.clubSettingsScreenFormat);
    if (!formats.length) {
      setText("clubDisplaySetupStatus", "Select at least one display type.");
      return;
    }
    const config = normalizeClubDisplayConfig({
      displayScreenFormatIds: formats,
      primaryDisplayScreenFormatId: byId("clubDisplaySetupPrimaryFormat")?.value || formats[0],
      displayFooterBrand: byId("clubDisplaySetupFooterBrand")?.value || "FLOQR ShoutOut"
    });
    setText("clubDisplaySetupStatus", `Saving display type setup for ${locationId}...`);
    const staticLoc = (window.SHOUTOUT_CLUB_LOCATIONS || {})[locationId] || {};
    await db.collection("clubLocations").doc(locationId).set({
      id: locationId,
      clubId: locationId,
      locationName: staticLoc.locationName || locationId,
      brandName: staticLoc.brandName || staticLoc.locationName || locationId,
      ...config,
      updatedByUid: auth.currentUser?.uid || "",
      updatedByEmail: safeUser(auth.currentUser),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      displaySetupVersion: `v${CURRENT_VERSION}`
    }, {merge: true});
    clubDisplaySetupLocationId = locationId;
    if (byId("clubDisplaySetupLocationId")) byId("clubDisplaySetupLocationId").value = locationId;
    const preview = byId("clubDisplaySetupPreview");
    if (preview) {
      preview.innerHTML = `<p><strong>Saved</strong> ${esc(locationId)}</p>
        <p>Primary display type: ${esc(config.primaryDisplayScreenFormatId)}</p>
        <p>LED panel: ${esc(config.ledPanel.widthCm)}×${esc(config.ledPanel.heightCm)} cm (${esc(config.ledPanel.pixelWidth)}×${esc(config.ledPanel.pixelHeight)} px)</p>
        <p><a class="message-inline-link" href="${esc(displayUrl(locationId))}" target="_blank" rel="noopener">Open Display 1</a>
           · <a class="message-inline-link" href="${esc(secondaryDisplayUrl(locationId))}" target="_blank" rel="noopener">Open Display 2</a></p>`;
    }
    setText("clubDisplaySetupStatus", `Saved display type setup for ${locationId}.`);
    window.FLOQRActionFeedback?.success?.({title: "Display type saved", message: `${locationId} → ${config.primaryDisplayScreenFormatId}`});
  }

  function splitCSV(value) {
    if (Array.isArray(value)) return value.filter(Boolean).map(String);
    return String(value || "").split(/[,;|/]+/).map(x => x.trim()).filter(Boolean);
  }

  function norm(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function firstValue(...values) {
    return values.find(value => String(value || "").trim()) || "";
  }

  function profileStateRegion(profile = {}) {
    return firstValue(profile.state, profile.region, profile.province, profile.stateRegionProvince, profile.stateProvince, profile.regionProvince);
  }

  function profileAge(profile = {}) {
    const direct = firstValue(profile.age, profile.patronAge);
    if (direct) return String(direct);
    const birthYear = Number(profile.birthYear || 0);
    if (birthYear > 1900) return String(new Date().getFullYear() - birthYear);
    return "";
  }

  function datapointValue(profile = {}, key) {
    const map = {
      City: profile.city,
      "State / Region": profileStateRegion(profile),
      Country: profile.country,
      Age: profileAge(profile),
      Food: profile.foodChoices || profile.favoriteFoods,
      Music: profile.musicInterests || profile.favoriteGenres,
      Hobbies: profile.hobbies || profile.generalHobbies,
      Travel: profile.priorTravels || profile.travelInterests,
      FutureTravel: profile.futureTravelDestinations,
      Events: profile.nightlifeInterests || profile.nightlifeStyle,
      Beverages: profile.favoriteBeverages || profile.beverageChoices,
      Meet: profile.lookingToMeet
    };
    return map[key];
  }

  const PATRON_DIAGNOSTIC_KEYS = ["City", "State / Region", "Country", "Age", "Food", "Music", "Hobbies", "Travel", "Events", "Beverages", "Meet"];

  function datapointList(profile = {}, key) {
    const value = datapointValue(profile, key);
    return splitCSV(value).map(x => x.trim()).filter(Boolean);
  }

  function datapointText(profile = {}, key) {
    return datapointList(profile, key).join(", ");
  }

  function datapointOverlap(a = {}, b = {}, key) {
    const left = datapointList(a, key).map(norm).filter(Boolean);
    const right = datapointList(b, key).map(norm).filter(Boolean);
    return left.some(item => right.includes(item));
  }

  function isPatronProfile(profile = {}) {
    const roleText = [
      profile.memberLevel,
      profile.role,
      profile.approvedRole,
      ...(Array.isArray(profile.roles) ? profile.roles : []),
      ...(Array.isArray(profile.approvedRoles) ? profile.approvedRoles : [])
    ].join(" ").toLowerCase();
    if (!roleText.trim()) return true;
    return roleText.includes("patron") && !roleText.includes("master admin");
  }

  function patronName(profile = {}) {
    return profile.displayName || profile.fullName || profile.username || profile.email || profile.uid || profile.id || "Unknown patron";
  }

  function renderPatronDiagnostics(users = []) {
    if (patronSummary) {
      byId("patronDatapointSummary").innerHTML = simpleRows([
        ["Patrons scanned", patronSummary.scanned.toLocaleString()],
        ["Public profiles", total(patronSummary.publicProfiles)],
        ...Object.entries(patronSummary.tops).map(([label, rows]) => [label, topTotals(rows)])
      ]);
      byId("patronDatapointTable").innerHTML = "<p class='sub'>Totals only. To see one patron's details, ask them in Security, Data access requests.</p>";
      byId("patronOverlapReport").innerHTML = "<p class='sub'>Not shown: this list compares named patrons.</p>";
      return;
    }
    const patrons = users.filter(isPatronProfile);
    const rows = PATRON_DIAGNOSTIC_KEYS.map(key => [key, topList(countBy(patrons, p => datapointText(p, key)), 5)]);
    byId("patronDatapointSummary").innerHTML = simpleRows([
      ["Patrons scanned", patrons.length.toLocaleString()],
      ["Public profiles", patrons.filter(p => String(p.publicProfileVisibility || "").toLowerCase() === "public").length.toLocaleString()],
      ...rows
    ]);

    byId("patronDatapointTable").innerHTML = patrons.length ? patrons.map(profile => `
      <div class="queue-item">
        <strong>${esc(patronName(profile))}</strong>
        <p>${esc(profile.email || profile.username || profile.uid || profile.id || "")}</p>
        <div class="tag-row">
          ${PATRON_DIAGNOSTIC_KEYS.map(key => {
            const value = datapointText(profile, key);
            return value ? `<span>${esc(key)}: ${esc(value)}</span>` : "";
          }).join("")}
        </div>
      </div>`).join("") : "<p class='sub'>No patron profiles found.</p>";

    const pairs = [];
    for (let i = 0; i < patrons.length; i += 1) {
      for (let j = i + 1; j < patrons.length; j += 1) {
        const matched = PATRON_DIAGNOSTIC_KEYS.filter(key => datapointOverlap(patrons[i], patrons[j], key));
        if (matched.length >= 2) pairs.push({a:patrons[i], b:patrons[j], matched});
      }
    }
    pairs.sort((a,b) => b.matched.length - a.matched.length);
    byId("patronOverlapReport").innerHTML = pairs.length ? pairs.slice(0, 100).map(pair => `
      <div class="queue-item">
        <strong>${esc(patronName(pair.a))} + ${esc(patronName(pair.b))}</strong>
        <p>${esc(pair.matched.length)} common datapoints: ${esc(pair.matched.join(", "))}</p>
      </div>`).join("") : "<p class='sub'>No patron pairs have 2 or more matching datapoints yet.</p>";
  }

  function renderAdCampaignManagement(users = []) {
    const summary = byId("adCampaignManagementSummary");
    const list = byId("adCampaignManagementList");
    if (!summary || !list) return;
    if (!window.FLOQRAdCampaigns) {
      summary.innerHTML = "<p class='sub'>Ad campaign registry did not load.</p>";
      list.innerHTML = "";
      return;
    }
    const patrons = users.filter(isPatronProfile);
    const campaigns = window.FLOQRAdCampaigns.campaigns();
    const analytics = window.FLOQRAdCampaigns.campaignAnalytics(patrons);
    summary.innerHTML = simpleRows([
      ["Campaigns in pool (packaged + live paid)", campaigns.length.toLocaleString()],
      ["Draft / preview status", campaigns.filter(item => item.status === "preview").length.toLocaleString()],
      ["Needs verification", campaigns.filter(item => item.status === "needs-verification").length.toLocaleString()],
      ["Patron profiles scanned", patronSummary ? "Not used while patrons' details are locked" : patrons.length.toLocaleString()],
      ["Top campaign match", patronSummary ? "Not shown while patrons' details are locked" : analytics.sort((a,b) => b.matchedPatrons - a.matchedPatrons)[0]?.title || "Not enough patron data"],
      ["Inline package", window.FLOQRAdPricing?.packageFor?.("inline")?.packageLabel || "$45 / 7 days"],
      ["Mingl Gist package", window.FLOQRAdPricing?.packageFor?.("minglGist")?.packageLabel || "$25 / 7 days"]
    ]);
    window.FLOQRAdCampaigns.loadFirestoreSpotAds?.(db)
      .then(() => window.FLOQRAdCampaigns.renderAdminCampaignManager("adCampaignManagementList", patronSummary ? null : patrons))
      .catch(console.warn);
    window.FLOQRAdCampaigns.renderAdminCampaignManager("adCampaignManagementList", patronSummary ? null : patrons);
  }

  async function loadNetworkPaymentLedger() {
    const statusEl = byId("networkReconStatus");
    const listEl = byId("networkReconList");
    if (!listEl) return;
    if (statusEl) statusEl.textContent = "Loading FloqR payment ledger…";
    try {
      let rows = [];
      try {
        rows = await window.FLOQRAdminScreens.rows("payments", async () => {
          const snap = await db.collection("paymentLedger").orderBy("paidAt", "desc").limit(250).get();
          return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        });
      } catch (_) {
        const orderSnap = await db.collection("serviceOrders").where("paymentStatus", "==", "paid").limit(250).get();
        rows = orderSnap.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .filter(row => row.orderType === "shoutout");
      }
      const grossCents = rows.reduce((sum, row) => sum + Number(row.amountCents || 0), 0);
      const clubCents = rows.reduce((sum, row) => sum + Number(row.clubShareCents ?? row.venueShareCents ?? 0), 0);
      const floqrCents = rows.reduce((sum, row) => sum + Number(row.floqrShareCents || 0), 0);
      if (byId("netReconGross")) byId("netReconGross").textContent = money(grossCents);
      if (byId("netReconClubShare")) byId("netReconClubShare").textContent = money(clubCents);
      if (byId("netReconFloqrShare")) byId("netReconFloqrShare").textContent = money(floqrCents);
      if (byId("netReconCount")) byId("netReconCount").textContent = String(rows.length);
      const testCount = rows.filter(row => row.isTestPayment || row.environment === "test" || row.testPaymentMarker).length;
      listEl.innerHTML = rows.length
        ? rows.map(row => {
            const isTest = row.isTestPayment || row.environment === "test" || row.testPaymentMarker;
            const testBadge = isTest ? " · TEST" : "";
            return `<article class="queue-item">
            <div class="message-envelope-head"><strong>${esc(row.itemName || "Paid ShoutOut")}</strong><span>${esc(row.clubLocationId || "-")}${isTest ? " · <strong>TEST</strong>" : ""}</span></div>
            <p>${esc(row.invoiceNumber || row.id)} · Gross ${money(row.amountCents)} · Club ${money(row.clubShareCents ?? row.venueShareCents)} · FloqR ${money(row.floqrShareCents)}</p>
            <small>${esc(row.settlementStatus || row.paymentStatus || "paid")}${testBadge} · ${esc(row.paymentModel || "floqr-platform")}</small>
          </article>`;
          }).join("")
        : `<p class="sub">No priced FloqR ShoutOut payments recorded yet.</p>`;
      if (statusEl) {
        statusEl.textContent = testCount
          ? `Loaded ${rows.length} ledger entr${rows.length === 1 ? "y" : "ies"} (${testCount} TEST-marked).`
          : `Loaded ${rows.length} ledger entr${rows.length === 1 ? "y" : "ies"}.`;
      }
    } catch (error) {
      listEl.innerHTML = `<p class="sub">${esc(error.message || "Ledger load failed.")}</p>`;
      if (statusEl) statusEl.textContent = error.message || "Ledger load failed.";
    }
  }

  async function purgeNetworkTestPayments() {
    const statusEl = byId("networkReconStatus");
    if (!window.FLOQRPayments?.purgeTestPayments) {
      if (statusEl) statusEl.textContent = "Test payment purge is unavailable.";
      return;
    }
    if (!confirm("Permanently delete all Stripe TEST-marked payment ledger rows, related paid shoutouts, and test service orders? This cannot be undone.")) return;
    if (statusEl) statusEl.textContent = "Deleting Stripe test payments…";
    try {
      const result = await window.FLOQRPayments.purgeTestPayments({});
      const deleted = result.deleted || {};
      if (statusEl) {
        statusEl.textContent = `Deleted test payments — ledger ${deleted.paymentLedger || 0}, orders ${deleted.serviceOrders || 0}, shoutouts ${deleted.shoutouts || 0}.`;
      }
      await loadNetworkPaymentLedger();
    } catch (error) {
      if (statusEl) statusEl.textContent = error.message || "Test payment purge failed.";
    }
  }

  /** Light club list for Entity Management — does not pull patrons/shoutouts. */
  async function loadLightLocations() {
    if (lightLocationsPromise) return lightLocationsPromise;
    lightLocationsPromise = (async () => {
      const [locations, clubs] = await Promise.all([
        getCollectionSafe("clubLocations", 300),
        getCollectionSafe("clubs", 200)
      ]);
      const fallbackLocations = Object.entries(window.SHOUTOUT_CLUB_LOCATIONS || {}).map(([id, data]) => ({id, ...data}));
      const staticById = new Map(fallbackLocations.map(row => [row.id, row]));
      const locationMap = new Map((locations.length ? locations : fallbackLocations).map(row => {
        const staticRow = staticById.get(row.id) || {};
        return [row.id, {...staticRow, ...row}];
      }));
      fallbackLocations.forEach(row => {
        if (!locationMap.has(row.id) && (row.qaTemp || row.demo || /^temp-democlub-/.test(row.id))) {
          locationMap.set(row.id, row);
        }
      });
      networkLocations = mergeClubSnapshots(Array.from(locationMap.values()), clubs);
      renderEntityClubResults();
      return networkLocations;
    })().finally(() => { lightLocationsPromise = null; });
    return lightLocationsPromise;
  }

  async function loadNetworkReports(opts = {}) {
    const force = !!opts.force;
    const staleMs = 60 * 1000;
    if (!force && networkReportsLoadedAt && Date.now() - networkReportsLoadedAt < staleMs && networkUsers.length) {
      return {cached: true};
    }
    if (networkReportsPromise) return networkReportsPromise;
    networkReportsPromise = (async () => {
    const [users, shoutouts, liveDocs, locations, clubs, events, guestLists, onboardingRecords, discoveryRecords, promoterOnboarding, templateDocs] = await Promise.all([
      peopleRows(),
      getCollectionSafe("shoutouts", 250, ["status", "locationName", "clubName", "clubLocationId", "location", "createdAtMs"]),
      getCollectionSafe("liveContent", 100, ["locationId", "updatedAtMs"]),
      getCollectionSafe("clubLocations", 300),
      getCollectionSafe("clubs", 200),
      getCollectionSafe("events", 200, ["title", "eventName", "locationId", "genres"]),
      getCollectionSafe("guestListRequests", 100, ["status", "locationId"]),
      getCollectionSafe("clubOnboardingRecords", 100),
      getCollectionSafe("aiDiscoveryQueue", 100, ["proposedType", "categories", "proposedTitle", "proposedLocationName", "city", "country", "proposedAddress", "address"]),
      getCollectionSafe("promoterOnboardingRecords", 50),
      getCollectionSafe("templates", 150)
    ]);

    const fallbackLocations = Object.entries(window.SHOUTOUT_CLUB_LOCATIONS || {}).map(([id, data]) => ({id, ...data}));
    const staticById = new Map(fallbackLocations.map(row => [row.id, row]));
    const locationMap = new Map((locations.length ? locations : fallbackLocations).map(row => {
      const staticRow = staticById.get(row.id) || {};
      // Prefer live Firestore fields, but keep static QA promoter/media datapoints when missing.
      return [row.id, {
        ...staticRow,
        ...row,
        promotionGroups: (Array.isArray(row.promotionGroups) && row.promotionGroups.length)
          ? row.promotionGroups
          : (staticRow.promotionGroups || []),
        promoters: (Array.isArray(row.promoters) && row.promoters.length)
          ? row.promoters
          : (staticRow.promoters || []),
        featuredStaff: (Array.isArray(row.featuredStaff) && row.featuredStaff.length)
          ? row.featuredStaff
          : (staticRow.featuredStaff || []),
        featuredDjs: (Array.isArray(row.featuredDjs) && row.featuredDjs.length)
          ? row.featuredDjs
          : (staticRow.featuredDjs || []),
        qaTemp: row.qaTemp ?? staticRow.qaTemp,
        demo: row.demo ?? staticRow.demo
      }];
    }));
    // Ensure QA static temp clubs appear even if Firestore has no docs yet.
    fallbackLocations.forEach(row => {
      if (!locationMap.has(row.id) && (row.qaTemp || row.demo || /^temp-democlub-/.test(row.id))) {
        locationMap.set(row.id, row);
      }
    });
    onboardingRecords.forEach(row => {
      const id = slugify(row.clubLocationId || row.id || row.clubName || row.locationName || "imported-club");
      if (!locationMap.has(id)) locationMap.set(id, {...row, id, sourceCollection:"clubOnboardingRecords", sourceRecordId:row.id, onboardingSource:row.onboardingSource || "CSV/manual onboarding"});
    });
    discoveryRecords.filter(row => /club|lounge|bar|venue|nightclub/i.test(`${row.proposedType || ""} ${(row.categories || []).join(" ")}`)).forEach(row => {
      const id = slugify(`${row.proposedTitle || row.proposedLocationName || "discovered-club"}-${row.city || row.country || row.id}`);
      if (!locationMap.has(id)) locationMap.set(id, {...row, id, locationName:row.proposedTitle || row.proposedLocationName, address:row.proposedAddress || row.address || "", sourceCollection:"aiDiscoveryQueue", sourceRecordId:row.id, onboardingSource:"AI crawl discovery"});
    });
    const locationRows = mergeClubSnapshots(Array.from(locationMap.values()), clubs);
    networkUsers = users.map(row => ({...row, uid:row.uid || row.id}));
    try { window.networkUsers = networkUsers; } catch (_) { /* ignore */ }
    networkLocations = locationRows;
    renderEntityClubResults();
    renderEntityPatronResults();
    updateEntityAssignmentSummary();
    const pending = shoutouts.filter(x => (x.status || "pending") === "pending");
    const revenue = pending.length * 10 + liveDocs.length * 25;

    setText("netLocations", locationRows.length.toLocaleString());
    setText("netUsers", (patronSummary?.total ?? users.length).toLocaleString());
    setText("netPending", pending.length.toLocaleString());
    setText("netRevenue", money(revenue));

    const byLocation = countBy(pending, x => x.locationName || x.clubName || x.clubLocationId || x.location || "Unknown");
    byId("topLocationsReport").innerHTML = simpleRows([
      ["Top queue locations", topList(byLocation)],
      ["Live display docs", liveDocs.length.toLocaleString()],
      ["Seeded event records", events.length.toLocaleString()],
      ["Network status", "Prototype reporting live"]
    ]);

    const cityCounts = countBy(users, x => x.city);
    const genreCounts = {};
    users.forEach(u => (u.favoriteGenres || []).forEach(g => genreCounts[g] = (genreCounts[g] || 0) + 1));
    patronSummary?.tops.Music.forEach(row => { genreCounts[row.value] = (genreCounts[row.value] || 0) + row.n; });
    locationRows.forEach(l => (l.genres || []).forEach(g => genreCounts[g] = (genreCounts[g] || 0) + 1));

    byId("networkAudienceReport").innerHTML = simpleRows([
      ["Known patrons", (patronSummary?.total ?? users.length).toLocaleString()],
      ["Top cities", patronSummary ? topTotals(patronSummary.tops.City) : topList(cityCounts)],
      ["Marketing opt-ins", patronSummary ? total(patronSummary.marketing) : users.filter(u => u.marketingConsent).length.toLocaleString()],
      ["Analytics opt-ins", patronSummary ? total(patronSummary.analytics) : users.filter(u => u.analyticsConsent).length.toLocaleString()]
    ]);

    renderClubAdminUrls(locationRows);

    byId("networkMusicReport").innerHTML = simpleRows([
      ["Top genres", topList(genreCounts, 8)],
      ["Booking insight", "Compare patron searched genres with actual event programming"],
      ["High-value trend", "Afro House, Hip Hop, Deep House, EDM, Amapiano"],
      ["Recommended report", "Demand gap: searched genre vs booked event genre"]
    ]);

    byId("networkEventReport").innerHTML = simpleRows([
      ["Internal event records", events.length.toLocaleString()],
      ["Ticketmaster Discovery API", "Recommended for event discovery"],
      ["Ticketmaster Partner API", "Restricted to official distribution relationships"],
      ["Eventbrite API", "Useful for event creation, management, attendee/order workflows"]
    ]);

    if (window.FLOQRMasterAdManagement?.renderNetworkAdReport) {
      window.FLOQRMasterAdManagement.renderNetworkAdReport("networkAdReport").catch(error => {
        byId("networkAdReport").innerHTML = `<p class="sub">Could not load ad stats: ${esc(error?.message || error)}</p>`;
      });
    } else {
      byId("networkAdReport").innerHTML = "<p class='sub'>Ad measurement module did not load.</p>";
    }

    if (byId("networkTemplateCatalogReport") && window.FLOQRScreenDatapoints?.catalogReportHtml) {
      const catalog = window.FLOQRScreenDatapoints.mergeCatalog(window.SHOUTOUT_TEMPLATES, templateDocs);
      byId("networkTemplateCatalogReport").innerHTML = window.FLOQRScreenDatapoints.catalogReportHtml({templates: catalog});
    }

    renderPatronDiagnostics(users);
    renderAdCampaignManagement(users);

    byId("networkReconReport").innerHTML = simpleRows([
      ["Payment model", "Patron pays FloqR Stripe; clubs accrue 20% of priced ShoutOuts"],
      ["Priced template today", "Zebbies 4-Player Football Intro ($30)"],
      ["Free ShoutOut templates", "Not charged; not in payment ledger"],
      ["Club Stripe Connect", "Optional — club subscription / Commerce only"]
    ]);
    loadNetworkPaymentLedger();

    byId("ticketPartnerReport").innerHTML = `
      ${simpleRows([
        ["Ticketmaster Discovery API", "Open developer API for event discovery and outbound ticket links"],
        ["Ticketmaster Affiliate / Distribution", "Apply for affiliate access and Impact publisher tracking"],
        ["Ticketmaster Partner API", "Restricted; requires official distribution relationship"],
        ["Eventbrite API", "Good candidate for event publishing, checkout customization, attendees, orders, webhooks"],
        ["FLOQR near-term approach", "Start with outbound ticket links, then affiliate tracking, then direct checkout/reservation integrations"]
      ])}
      <p class="sub small">Use Events as a discovery layer first. Add affiliate tracking after program approval. Use FLOQR-owned VIP/table reservations for higher-margin revenue.</p>`;


    if (byId("promoterNetworkReport")) {
      const promoterCounts = {};
      guestLists.forEach(x => {
        const key = x.promoterName || x.promoterId || "Unknown promoter";
        promoterCounts[key] = promoterCounts[key] || {requests:0, guests:0, clubs:new Set()};
        promoterCounts[key].requests += 1;
        promoterCounts[key].guests += Number(x.partySize || 0);
        const club = x.locationName || x.clubLocationId || "";
        if (club) promoterCounts[key].clubs.add(club);
      });
      const referralRows = Object.entries(promoterCounts)
        .sort((a,b) => b[1].requests - a[1].requests)
        .map(([promoter,v]) => [promoter, `${v.requests} guest list requests / ${v.guests} guests${v.clubs.size ? ` · ${Array.from(v.clubs).slice(0,3).join(", ")}` : ""}`]);
      byId("promoterNetworkReport").innerHTML = referralRows.length
        ? `<p class="sub small"><strong>Guest-list referrals</strong></p>${simpleRows(referralRows)}`
        : "<p class='sub'>No guest-list promoter referrals yet. Club promotion groups below still list affiliated promoters (including QA temp clubs).</p>";
    }

    if (byId("promoterClubGroupsReport")) {
      const groupRows = [];
      locationRows.forEach(loc => {
        const groups = Array.isArray(loc.promotionGroups) ? loc.promotionGroups : [];
        const promoters = Array.isArray(loc.promoters) ? loc.promoters : [];
        if (!groups.length && !promoters.length) return;
        const names = [
          ...groups.map(g => (typeof g === "string" ? g : (g.name || g.displayName || ""))),
          ...promoters.map(p => (typeof p === "string" ? p : (p.name || p.displayName || "")))
        ].filter(Boolean);
        if (!names.length) return;
        const emails = groups.map(g => g?.email).filter(Boolean);
        groupRows.push([
          loc.locationName || loc.brandName || loc.id,
          `${names.join(" · ")}${emails.length ? ` (${emails.join(", ")})` : ""}${loc.qaTemp || loc.demo ? " · QA temp" : ""}`
        ]);
      });
      groupRows.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
      byId("promoterClubGroupsReport").innerHTML = groupRows.length
        ? simpleRows(groupRows)
        : "<p class='sub'>No club promotion groups published yet.</p>";
    }

    if (byId("promoterOnboardingNetworkReport")) {
      const rows = (promoterOnboarding || []).slice(0, 40).map(row => [
        row.promoterName || row.name || row.id || "Promoter",
        `${row.promoterCompany || row.company || "Independent"} · ${row.identity || row.email || row.username || "no identity"}${row.clubId || row.clubLocationId ? ` · club ${row.clubId || row.clubLocationId}` : ""}`
      ]);
      byId("promoterOnboardingNetworkReport").innerHTML = rows.length
        ? simpleRows(rows)
        : "<p class='sub'>No promoter onboarding records yet.</p>";
    }

    if (byId("masterActionFeedback") && /Promoters/i.test(byId("masterActionFeedback").textContent || "")) {
      const groupCount = (byId("promoterClubGroupsReport")?.querySelectorAll(".report-table > div, .report-row") || []).length;
      setText("masterActionFeedback", `Promoters loaded. ${guestLists.length} guest-list referral(s); club promotion groups listed below.`);
    }

    byId("allQueueList").innerHTML = pending.length ? pending.map(item => {
      const paidCents = Math.max(0, Math.round(Number(item.amountCents || item.priceCents || item.receipt?.amountCents || 0)));
      const paid = String(item.paymentStatus || "").toLowerCase() === "paid" || paidCents > 0;
      return `
      <div class="queue-item">
        <strong>${esc(item.mainText || "Untitled ShoutOut")}</strong>
        <p>${esc(item.subText || "")}</p>
        <small>
          ${esc(item.locationName || item.clubName || item.clubLocationId || "Unknown location")}
          • ${esc(item.referenceNumber || "")}
          • ${esc(item.submittedBy || "unknown")}
          ${paid ? ` • paid ${esc(money(paidCents / 100))}` : ""}
        </small>
      </div>`;
    }).join("") : "<p class='sub'>No pending ShoutOuts across the network.</p>";
    networkReportsLoadedAt = Date.now();
    return {ok: true};
    })().finally(() => { networkReportsPromise = null; });
    return networkReportsPromise;
  }

  async function purgeAllPendingShoutoutQueues() {
    const statusEl = byId("allQueueStatus");
    if (!window.FLOQRSOS2FA?.isUnlocked?.("entityManagement")) {
      if (statusEl) statusEl.textContent = "Unlock Entity Management with SOS2FA before purging queues.";
      document.querySelector('[data-panel="entityManagement"]')?.click();
      return;
    }
    const pendingCount = Number(byId("netPending")?.textContent?.replace(/,/g, "") || 0);
    const ok = window.confirm(`Purge ALL pending ShoutOuts across every venue?\n\nPaid pending items will be refunded via Stripe, then removed from the queue.\nThis cannot be undone.`);
    if (!ok) return;
    const confirmWord = window.prompt('Type PURGE to confirm.', "");
    if (String(confirmWord || "").trim().toUpperCase() !== "PURGE") {
      if (statusEl) statusEl.textContent = "Purge cancelled — confirmation word not entered.";
      return;
    }
    try {
      if (statusEl) statusEl.textContent = `Purging pending queues${pendingCount ? ` (${pendingCount} shown)` : ""}…`;
      const sessionId = window.FLOQRSOS2FA?.getSessionId?.("entityManagement") || "";
      const result = await firebase.app().functions("us-central1").httpsCallable("purgePendingShoutoutQueues")({
        confirm: "purge",
        sos2faSessionId: sessionId
      });
      const data = result?.data || {};
      if (statusEl) {
        statusEl.textContent = `Purged ${data.purged || 0} pending ShoutOut(s); refunded ${data.refunded || 0}. Errors: ${(data.errors || []).length}.`;
      }
      await loadNetworkReports({force: true});
    } catch (error) {
      if (statusEl) statusEl.textContent = error?.message || String(error);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupTabs();
    setupActionFeedback();
    setText("masterStatus", "Master admin app loaded. Sign in to continue.");

    bind("masterGoogleLoginBtn", loginGoogle);
    bind("masterMicrosoftLoginBtn", loginMicrosoft);
    bind("masterLogoutBtn", logout);
    bind("createClubOnboardingBtn", createClubFromForm);
    bind("loadClubDisplaySetupBtn", loadClubDisplaySetup);
    bind("saveClubDisplaySetupBtn", saveClubDisplaySetup);
    bind("applyHeist64x32PresetBtn", applyHeist64x32Preset);
    byId("clubDisplaySetupSearch")?.addEventListener("change", () => {
      const id = resolveClubDisplaySetupId(byId("clubDisplaySetupSearch")?.value || "");
      if (id && byId("clubDisplaySetupLocationId")) byId("clubDisplaySetupLocationId").value = id;
    });
    bind("previewClubOnboardingCsvBtn", previewClubCsv);
    bind("importClubOnboardingCsvBtn", importClubCsv);
    bind("createPromoterOnboardingBtn", createPromoterOnboarding);
    bind("assignEntityClubAdminBtn", assignSelectedEntityClubAdmin);
    bind("assignFloqrAdminBtn", assignFloqrAdmin);
    bind("revokeFloqrAdminBtn", revokeFloqrAdmin);
    bind("refreshNetworkReconBtn", loadNetworkPaymentLedger);
    bind("purgeTestPaymentsReconBtn", purgeNetworkTestPayments);
    bind("refreshAllQueuesBtn", () => loadNetworkReports({force: true}));
    bind("purgePendingShoutoutQueuesBtn", purgeAllPendingShoutoutQueues);
    bind("previewManagedTemplateBtn", () => viewManagedTemplate(currentManagedTemplateDraft()));
    bind("saveManagedTemplateBtn", saveManagedTemplate);
    bind("clearManagedTemplateBtn", clearManagedTemplateForm);
    bind("templateViewCloseBtn", closeManagedTemplateView);
    bind("templateViewCloseWindowBtn", closeManagedTemplateView);
    byId("templateViewModal")?.addEventListener("click", event => { if (event.target === byId("templateViewModal")) closeManagedTemplateView(); });
    byId("templatePreviewDisplayType")?.addEventListener("change", renderManagedTemplateDisplay);
    byId("entityClubSearch")?.addEventListener("input", renderEntityClubResults);
    byId("entityPatronSearch")?.addEventListener("input", renderEntityPatronResults);
    // With the data access switch on, the list has no emails: leaving the box looks up the full one that was typed (ADR 0069).
    byId("entityPatronSearch")?.addEventListener("change", async () => {
      const query = String(byId("entityPatronSearch")?.value || "").trim();
      if (!query.includes("@") && !query.startsWith("+")) return;
      const [found] = await window.FLOQRAdminScreens.find(query).catch(() => []);
      if (!found) return;
      if (!networkUsers.some(row => row.uid === found.uid)) networkUsers.push(found);
      byId("entityPatronSearch").value = found.uid;
      renderEntityPatronResults();
      updateEntityAssignmentSummary();
    });
    byId("templateManagementSearch")?.addEventListener("input", renderTemplateManagement);
    byId("recommendationStatusFilter")?.addEventListener("change", renderRecommendationModeration);
    byId("recommendationModerationSearch")?.addEventListener("input", renderRecommendationModeration);
    if (location.hash === "#clubDisplayTypeSetup" || /clubDisplayTypeSetup|display-type/i.test(location.hash)) {
      document.querySelector('[data-panel="clubOnboarding"]')?.click();
      setTimeout(() => byId("clubDisplayTypeSetup")?.scrollIntoView({behavior:"smooth", block:"start"}), 250);
    }

    auth.getRedirectResult().then(result => {
      if (result?.user) setText("masterStatus", `Microsoft redirect sign-in completed: ${result.user.email || result.user.displayName || result.user.uid}`);
    }).catch(e => setText("masterStatus", masterAuthErrorMessage(e)));

    async function readTokenClaims(user) {
      try {
        return (await user.getIdTokenResult(true)).claims || {};
      } catch (_) {
        try { return (await user.getIdTokenResult()).claims || {}; } catch (__) { return {}; }
      }
    }

    auth.onAuthStateChanged(async user => {
      if (!user) {
        byId("masterLogin").classList.remove("hidden");
        byId("masterPanel").classList.add("hidden");
        const intended = hashPanelId() || "";
        if (intended && byId(intended)) {
          rememberMasterDeepLink(intended);
          const entityHint = ENTITY_MGMT_PANEL_IDS.includes(intended)
            ? " After Google/Microsoft sign-in you will continue to that page; Entity Management still requires SOS2FA unlock."
            : " After sign-in you will continue to that page.";
          setText("masterStatus", `Sign in to open ${panelLabel(intended)}.${entityHint}`);
          byId("masterLogin")?.scrollIntoView?.({behavior: "smooth", block: "start"});
        }
        return;
      }

      const claims = await readTokenClaims(user);
      if (auth.currentUser?.uid !== user.uid) return;
      const floqrAdminDocActive = await readFloqrAdminActive(user.uid);
      if (auth.currentUser?.uid !== user.uid) return;
      const check = masterSecurityCheck(user, claims, {floqrAdminDocActive});
      if (!check.ok) {
        byId("masterLogin").classList.remove("hidden");
        byId("masterPanel").classList.add("hidden");
        setText("masterStatus", `Access denied: ${check.reason}`);
        return;
      }

      byId("masterLogin").classList.add("hidden");
      byId("masterPanel").classList.remove("hidden");
      setText("masterStatus", check.shortStatus || "Signed in as Master Admin.");
      setText("masterPanelSecurityStatus", check.reason);
      applyFloqrAdminOnlyChrome(!!check.floqrAdminOnly);
      if (!check.floqrAdminOnly) refreshFloqrAdminList().catch(() => {});
      const resumed = window.FLOQRMasterTabs?.resumeDeepLinkPanel?.() || "";
      if (resumed && ENTITY_MGMT_PANEL_IDS.includes(resumed) && !window.FLOQRSOS2FA?.isUnlocked?.("entityManagement")) {
        setText("masterActionFeedback", `${panelLabel(resumed)} is ready after SOS2FA unlock.`);
      } else if (resumed) {
        setText("masterActionFeedback", `Opened ${panelLabel(resumed)}.`);
      }
      /* Do not pull 1000 users/shoutouts on every sign-in — that freezes Master Admin
         (Features / Svc, Entity Mgmt, deep links). Also do not pull Diagnostics
         (27 collections + package file fetches), AI crawl queues, duplicate scans,
         commerce orders, templates, or recommendations. Those mount when their panel opens.
         Summary strips read masterAdminRollups/current (5-min schedule). */
      window.FLOQRMasterAdminRollup?.bind?.({db, auth});
      window.FLOQRMasterAdminRollup?.load?.({showEmpty: true}).catch(() => {});
      loadLightLocations().then(() => {
        if (window.FLOQREntityManagement) {
          window.FLOQREntityManagement.mount({db, auth, locations: networkLocations});
        }
      }).catch(error => console.warn("Light locations load failed", error?.message || error));
      if (hashPanelId() === "networkDashboard" || resumed === "networkDashboard") {
        loadNetworkReports({force: false});
      }
      /* Wire ShoutOut compliance button handlers only (no venue/log fetch until panel).
         Deep-linked heavy panels are mounted by resumeDeepLinkPanel → activatePanel. */
      if (window.FLOQRMasterShoutouts) window.FLOQRMasterShoutouts.mount();
      if (window.FLOQRAppLogging) window.FLOQRLog?.write?.({
        level: "info",
        category: "admin",
        action: "master_admin_session",
        message: "Master Admin portal session started",
        source: "master-admin"
      });
    });
  });
})();
