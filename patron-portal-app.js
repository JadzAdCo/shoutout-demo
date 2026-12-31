/* patron-portal-app.js v29.08 */
(function(){
  "use strict";

  const byId = id => document.getElementById(id);
  const setText = (id, value) => {
    const el = byId(id);
    if (!el) return;
    const text = value == null ? "" : String(value);
    el.textContent = text;
    if (id === "portalStatus") el.classList.toggle("hidden", !text.trim());
  };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const splitCSV = value => String(value || "").split(",").map(x => x.trim()).filter(Boolean);
  const joinCSV = value => Array.isArray(value) ? value.join(", ") : String(value || "");
  const priorTravelsOf = profile => {
    if (Array.isArray(profile?.priorTravels) && profile.priorTravels.length) return profile.priorTravels;
    return Array.isArray(profile?.travelInterests) ? profile.travelInterests : splitCSV(profile?.travelInterests);
  };
  const futureTravelsOf = profile => (
    Array.isArray(profile?.futureTravelDestinations)
      ? profile.futureTravelDestinations
      : splitCSV(profile?.futureTravelDestinations)
  );
  const defaultPreferredLanguage = profile => {
    const saved = profile?.preferredLanguage || profile?.languageSettings?.preferredLanguage || "";
    if (saved && saved !== "auto") return saved;
    return window.FLOQRI18n?.getLanguage?.() || "";
  };
  function parsePersonalCorrections(value = "") {
    const seen = new Set();
    return String(value || "")
      .split(/\r?\n|,/)
      .map(line => {
        const match = line.match(/^\s*(.+?)\s*(?:->|=>|:)\s*(.+?)\s*$/);
        return match ? {from:match[1].trim(), to:match[2].trim()} : null;
      })
      .filter(Boolean)
      .filter(row => row.from && row.to && row.from.toLowerCase() !== row.to.toLowerCase())
      .filter(row => {
        const key = row.from.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 120);
  }
  const formatPersonalCorrections = rows => (Array.isArray(rows) ? rows : [])
    .map(row => `${row.from || ""} -> ${row.to || ""}`.trim())
    .filter(line => line !== "->")
    .join("\n");
  const linkify = value => esc(value).replace(/(https?:\/\/[^\s<]+|\.\/[^\s<]+)/g, match => `<a href="${match}" class="message-inline-link">${match}</a>`);

  function isScheduleInboxMessage(x = {}) {
    const href = String(x.link || x.body || "");
    if (/admin\.html/.test(href) && /tab=scheduling/.test(href)) return false;
    return x.type === "scheduleShift"
      || !!x.shiftId
      || /from=schedule-notify/.test(href)
      || (/scheduling\.html/.test(href) && /shift=/.test(href))
      || (/patron-portal\.html/.test(href) && /tab=work-calendar/.test(href));
  }

  function scheduleConfirmHref(x = {}) {
    const raw = String(x.link || "").trim();
    if (/admin\.html/.test(raw)) return raw;
    let shift = String(x.shiftId || "").trim();
    let owner = "";
    try {
      if (raw) {
        const src = new URL(raw, location.href);
        shift = src.searchParams.get("shift") || shift;
        owner = src.searchParams.get("owner") || "";
      }
    } catch (_error) {
      /* keep parsed shift */
    }
    if (!isScheduleInboxMessage(x) || !shift) return raw;
    const next = new URL("./patron-portal.html", location.href);
    next.searchParams.set("tab", "work-calendar");
    next.searchParams.set("shift", shift);
    if (owner) next.searchParams.set("owner", owner);
    next.searchParams.set("from", "schedule-notify");
    return `${next.pathname}${next.search}`;
  }

  function rewriteScheduleNotifyBody(body = "") {
    return String(body || "").replace(
      /(https?:\/\/[^\s<]*\/)?scheduling\.html\?([^\s<]+)/g,
      (full, _host, query) => {
        const params = new URLSearchParams(String(query || "").replace(/&amp;/g, "&"));
        if (params.get("from") !== "schedule-notify" && !params.get("shift")) return full;
        const next = new URLSearchParams();
        next.set("tab", "work-calendar");
        if (params.get("shift")) next.set("shift", params.get("shift"));
        if (params.get("owner")) next.set("owner", params.get("owner"));
        next.set("from", "schedule-notify");
        return `./patron-portal.html?${next.toString()}`;
      }
    );
  }

  function inboxLinkLabel(x = {}) {
    const href = String(x.link || "");
    const type = String(x.type || x.messageType || "").toLowerCase();
    if (/admin\.html/.test(href) && /tab=scheduling/.test(href)) return "Open Calendar & Scheduler";
    if (isScheduleInboxMessage(x)) return "Review & confirm shift";
    if (type === "betainvite" || /beta-invite\.html/.test(href)) return "Review beta invite";
    if (type === "botdeeroominvite" || (/botdee\.html/.test(href) && /(?:[?&]t=|[?&]room=)/.test(href))) {
      return "Review BOT DEE invite";
    }
    if (type === "pendingshoutout" || (/admin\.html/.test(href) && /(?:tab=queue|panel=panelQueue|panel=queue)\b/.test(href))) {
      return "Open pending ShoutOuts";
    }
    if (type === "templaterole" || /template-tags\.html/.test(href)) return "Open template tags";
    if (type === "paidvipreservreceipt" || /guest-list-reserv|vip-reservations|tab=vip/.test(href)) {
      return "Open Guest List & reserV";
    }
    if (
      type === "paidshoutoutreceipt"
      || type === "shoutoutsubmitted"
      || /tab=shoutouts/.test(href)
      || (/shoutout/i.test(type) && href)
    ) {
      return "Open My ShoutOuts";
    }
    return href ? "Open link" : "Open link";
  }
  const fmtDate = value => {
    if (!value) return "-";
    const d = value.toDate ? value.toDate() : value.seconds ? new Date(value.seconds * 1000) : new Date(value);
    return isNaN(d) ? "-" : d.toLocaleString();
  };

  function currentEditLocale() {
    return {
      country: byId("editCountry")?.value || currentProfile?.country || "",
      ...profileLocaleHint
    };
  }

  function countryUsesFeetInches(country = "") {
    return !!(window.FLOQRProfileLocale?.usesFeetInches?.({country}) ?? ["us", "usa", "u.s", "u.s.", "united states"].includes(String(country || "").trim().toLowerCase()));
  }

  function preferredHeightUnit(country = "") {
    return window.FLOQRProfileLocale?.preferredHeightUnit?.({country, ...profileLocaleHint}) || (countryUsesFeetInches(country) ? "ft" : "m");
  }

  function applyEditHeightUnit(opts = {}) {
    editHeightCtl?.setLocale?.(currentEditLocale(), opts);
    editPickupCtl?.paintPostal?.();
  }

  function heightDisplay(profile = {}) {
    return window.FLOQRProfileLocale?.heightDisplay?.(profile) || String(profile.height || "").trim();
  }

  function minglUploadErrorMessage(error) {
    const code = error?.code || "";
    const message = error?.message || String(error || "Unknown error");
    if (code === "storage/unauthorized" || /unauthorized|permission|storage rules/i.test(message)) {
      return "Mingl picture upload failed because Firebase Storage rules are blocking mingl-chat/{uid}/{roomId}. Publish this package's storage.rules, then try the picture again.";
    }
    return message;
  }

  const ROLE_LABELS = {
    patron: "Patron",
    promoter: "Promoter",
    dj: "DJ",
    hospitality: "Waiter / Waitress / Bottle Girl",
    clubAdmin: "Club Admin",
    masterAdmin: "Master Admin",
    busboyOrSecurity: "Bus Boys or Security",
    venueManager: "Venue Manager"
  };

  const PROFILE_TEMPLATES = {
    patron: {
      title: "Patron Social Profile",
      headline: "Nightlife, travel, music, and trusted follower visibility.",
      sections: ["Music interests", "Travel interests", "General hobbies", "Favorite nightlife style", "Looking to meet", "10 media slots: 8 photos and 2 short videos"]
    },
    promoter: {
      title: "Promoter Profile",
      headline: "Events, guest lists, VIP tables, music markets, and verified contact points.",
      sections: ["Active cities", "Upcoming events", "Guest list specialties", "VIP table style", "Approved venue relationships", "Public promo media"]
    },
    dj: {
      title: "DJ Profile",
      headline: "Sound, residency, booking identity, and show media.",
      sections: ["Genres", "Residencies", "Booking availability", "Mix links", "Crowd style", "Performance media"]
    },
    hospitality: {
      title: "Hospitality Profile",
      headline: "Bottle service, waiter/waitress, table support, and venue experience.",
      sections: ["Venue experience", "Service style", "Languages", "Available nights", "Bottle service specialties", "Professional media"]
    },
    busboyOrSecurity: {
      title: "Bus Boys or Security Profile",
      headline: "Floor support, door, and security presence for the venue.",
      sections: ["Venue experience", "Stations", "Available nights", "Languages", "Professional media"]
    },
    venueManager: {
      title: "Venue Manager Profile",
      headline: "Ops, staff coordination, and club-night management.",
      sections: ["Venues managed", "Ops specialties", "Available nights", "Team size", "Professional media"]
    }
  };

  // Role and template copy is stored in English; translate at display time (s3.4.013).
  const ROLE_LABEL_KEYS = {patron:"pp.role.patron", promoter:"pp.role.promoter", dj:"pp.role.dj", hospitality:"pp.role.hospitality", clubAdmin:"pp.role.clubAdmin", masterAdmin:"pp.role.masterAdmin", busboyOrSecurity:"pp.role.busboySecurity", venueManager:"pp.role.venueManager"};
  function roleLabel(type) {
    const key = ROLE_LABEL_KEYS[type];
    return key ? tt(key, null, ROLE_LABELS[type]) : (ROLE_LABELS[type] || type || tt("pp.role.patron", null, "Patron"));
  }
  function profileTemplateText(type, field) {
    const template = PROFILE_TEMPLATES[type] || PROFILE_TEMPLATES.patron;
    const id = PROFILE_TEMPLATES[type] ? type : "patron";
    return tt(`pp.tpl.${id}.${field}`, null, template[field]);
  }
  function templateHeadline(template) {
    const id = Object.keys(PROFILE_TEMPLATES).find(k => PROFILE_TEMPLATES[k] === template) || "patron";
    return profileTemplateText(id, "headline");
  }

  const LANGUAGE_LABELS = {
    en: "English",
    fr: "French",
    es: "Spanish",
    it: "Italian",
    de: "German",
    el: "Greek",
    pt: "Portuguese",
    nl: "Dutch",
    sv: "Swedish",
    da: "Danish",
    no: "Norwegian",
    fi: "Finnish",
    is: "Icelandic",
    ar: "Arabic",
    tr: "Turkish",
    zh: "Chinese",
    th: "Thai",
    ms: "Malay"
  };

  if (!window.firebaseConfig) { setText("portalStatus", "firebase-config.js missing window.firebaseConfig."); return; }

  firebase.initializeApp(window.firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const storage = firebase.storage();
  let currentProfile = {};
  let profileLocaleHint = {};
  let editHeightCtl = null;
  let editPickupCtl = null;
  let editGeoCtl = null;
  let currentLanguageSettings = {};
  let currentMessages = [];
  let messageRecipients = [];
  let messageRecipientsLoading = false;
  let messageRecipientsReady = false;
  let messageRecipientsPromise = null;
  let inboxComposeOpen = false;
  let currentShoutouts = [];
  let currentArchivedShoutouts = [];
  let activeShoutoutEditId = "";
  let activePortalMinglRoomId = "";
  let portalMinglUnsubscribe = null;
  let currentMinglConnections = [];
  let currentMinglFriendRows = [];
  let currentPortalUsers = [];
  let currentPortalDesignations = [];
  let currentUserBlocks = [];
  let currentBlockedUids = new Set();
  let portalMinglAttachmentFile = null;
  let profileMediaDraft = [];
  let memberConnectRefreshHandled = false;

  const PUBLIC_MINGL_DATAPOINTS = [
    {key:"location", label:"City, state/region, and country"},
    {key:"gender", label:"Gender"},
    {key:"height", label:"Height"},
    {key:"music", label:"Music interests"},
    {key:"events", label:"Event and nightlife interests"},
    {key:"travel", label:"Prior travels and future destinations"},
    {key:"hobbies", label:"General hobbies"},
    {key:"food", label:"Food choices"},
    {key:"beverage", label:"Favorite beverage choices"},
    {key:"meet", label:"Looking to meet"},
    {key:"media", label:"Public profile media"}
  ];

  // Stored member type (English, as saved). Use this for logic and writes; memberTypeLabel is display-only.
  function memberTypeRaw(profile = {}) {
    return String(profile.memberType || profile.memberLevel || "Patron").trim() || "Patron";
  }

  function memberTypeLabel(profile = {}) {
    const raw = memberTypeRaw(profile);
    const type = Object.keys(ROLE_LABELS).find(k => ROLE_LABELS[k].toLowerCase() === raw.toLowerCase() || k.toLowerCase() === raw.toLowerCase());
    return type ? roleLabel(type) : raw;
  }

  function notifyFlagOn(value, defaultOn = true) {
    if (value === undefined || value === null || value === "") return defaultOn;
    return window.FLOQRTabGates?.isTruthy?.(value) ?? ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
  }

  function serviceMembershipPatch(extra = {}) {
    return {
      IsPatron: 0,
      IsServiceMember: 1,
      IsserviceMember: 1,
      serviceMember: true,
      ...extra
    };
  }

  // Design notes: .cursor/rules/design-notes-staff-marketing-consent.mdc
  const staffConsentForms = {};

  function staffConsentApi() {
    return window.FLOQRStaffMarketingConsent || null;
  }

  function staffConsentText(key, vars = {}) {
    return staffConsentApi()?.t?.(`staffConsent.${key}`, vars) || "";
  }

  function staffConsentLang() {
    return window.FLOQRI18n?.getLanguage?.() || currentProfile?.uiLanguage || "en";
  }

  /** Returns a fresh accepted record when the form's box is ticked; otherwise reports and returns null. */
  function takeStaffConsent(formKey, statusElId, source) {
    const api = staffConsentApi();
    const form = staffConsentForms[formKey];
    if (!api || !form?.isChecked()) {
      setText(statusElId, staffConsentText("required") || "Tick the marketing consent box to continue.");
      byId(statusElId)?.scrollIntoView?.({behavior: "smooth", block: "nearest"});
      return null;
    }
    return api.acceptedRecord({source, lang: staffConsentLang()});
  }

  function mountStaffConsentForms() {
    const api = staffConsentApi();
    if (!api) return;
    if (!staffConsentForms.elect) {
      staffConsentForms.elect = api.mount(byId("becomeSmConsentMount"), {idPrefix: "becomeSm", buttons: [byId("becomeServiceMemberBtn")]});
    }
    if (!staffConsentForms.request) {
      staffConsentForms.request = api.mount(byId("smRequestConsentMount"), {idPrefix: "smRequest", buttons: [byId("smSubmitRoleRequestBtn")]});
    }
    if (!staffConsentForms.manage) {
      staffConsentForms.manage = api.mount(byId("staffConsentGiveMount"), {idPrefix: "staffManage", buttons: [byId("staffConsentGiveBtn")], help: false});
    }
  }

  function renderStaffConsentManager() {
    const api = staffConsentApi();
    if (!api || !byId("staffConsentManageCard")) return;
    const active = api.isActive(currentProfile || {});
    setText("staffConsentStatus", api.patronStatusText(currentProfile || {}));
    byId("staffConsentWithdrawBtn")?.classList.toggle("hidden", !active);
    byId("staffConsentGiveBtn")?.classList.toggle("hidden", active);
    byId("staffConsentGiveMount")?.classList.toggle("hidden", active);
  }

  function applyStaffConsentLocally(patch) {
    currentProfile = {
      ...currentProfile,
      marketingMediaConsent: {...(currentProfile?.marketingMediaConsent || {}), ...patch}
    };
    renderStaffConsentManager();
  }

  async function giveStaffConsent() {
    const user = auth.currentUser;
    if (!user) return;
    const consent = takeStaffConsent("manage", "staffConsentManageStatus", "portal-manage");
    if (!consent) return;
    try {
      await db.collection("users").doc(user.uid).set({
        marketingMediaConsent: consent,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge: true});
    } catch (error) {
      console.warn("Staff marketing consent save failed:", error?.code || error?.message);
      setText("staffConsentManageStatus", staffConsentText("saveFailed"));
      return;
    }
    staffConsentApi().recordOnServer(firebase, "accept", consent);
    staffConsentForms.manage?.reset();
    applyStaffConsentLocally(consent);
    setText("staffConsentManageStatus", staffConsentText("givenDone"));
  }

  async function withdrawStaffConsent() {
    const user = auth.currentUser;
    const api = staffConsentApi();
    if (!user || !api) return;
    if (!window.confirm(staffConsentText("withdrawConfirm"))) return;
    const record = api.withdrawnRecord();
    try {
      await db.collection("users").doc(user.uid).set({
        marketingMediaConsent: record,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge: true});
    } catch (error) {
      console.warn("Staff marketing consent withdrawal failed:", error?.code || error?.message);
      setText("staffConsentManageStatus", staffConsentText("saveFailed"));
      return;
    }
    api.recordOnServer(firebase, "withdraw");
    applyStaffConsentLocally(record);
    setText("staffConsentManageStatus", staffConsentText("withdrawnDone"));
  }

  function actionFeedback(messages, action) {
    if (window.FLOQRActionFeedback?.run) return window.FLOQRActionFeedback.run(messages, action);
    return action();
  }

  function bind(id, fn) { byId(id)?.addEventListener("click", fn); }

  function hidePortalFoSubtabs() {
    document.querySelectorAll('.admin-tab-group[data-tab-group="featureOrders"] .admin-subtabs').forEach(el => el.classList.add("hidden"));
    document.querySelectorAll('.admin-tab-group[data-tab-group="featureOrders"] .admin-tab-parent').forEach(btn => {
      btn.setAttribute("aria-expanded", "false");
    });
  }

  function expandPortalFoSubtabs() {
    const group = document.querySelector('.admin-tab-group[data-tab-group="featureOrders"]');
    const subtabs = group?.querySelector(".admin-subtabs");
    const parent = group?.querySelector(".admin-tab-parent");
    subtabs?.classList.remove("hidden");
    parent?.setAttribute("aria-expanded", "true");
    parent?.classList.add("active");
  }

  function persistPortalTab(panelId, extra = {}) {
    const Tabs = window.FLOQRPortalTabs;
    if (!Tabs?.persistHref || !panelId) return;
    try { sessionStorage.setItem(Tabs.STORAGE_KEY, panelId); } catch (_) { /* ignore */ }
    try {
      const next = Tabs.persistHref(window.location.href, panelId, extra);
      const cur = window.location.pathname + window.location.search + window.location.hash;
      if (next && next !== cur) history.replaceState(null, "", next);
    } catch (_) { /* ignore */ }
  }

  function showPortalPanel(panelId, tabPanelId = "") {
    let resolved = panelId;
    let foPane = "";
    if (panelId === "portalShoutouts") { resolved = "portalFeatureOrders"; foPane = "foShoutoutsPane"; }
    if (panelId === "portalVipReservations") { resolved = "portalFeatureOrders"; foPane = "foVipPane"; }
    if (panelId === "portalPaidServices") { resolved = "portalFeatureOrders"; foPane = "foInvoicesPane"; }
    if (panelId === "portalFeatureOrders" && !foPane) {
      foPane = document.querySelector("#featureOrdersSubtabs .admin-subtab.active")?.dataset?.foPane || "foStatusPane";
    }
    const tabId = tabPanelId === "portalShoutouts" || tabPanelId === "portalVipReservations" || tabPanelId === "portalPaidServices"
      ? "portalFeatureOrders"
      : (tabPanelId || resolved);
    document.querySelectorAll(".admin-tab").forEach(btn => {
      const isFoParent = btn.classList.contains("admin-tab-parent") && btn.dataset.group === "featureOrders";
      btn.classList.toggle("active", (!!tabId && btn.dataset.panel === tabId) || (resolved === "portalFeatureOrders" && isFoParent));
    });
    document.querySelectorAll(".admin-panel-section").forEach(section => section.classList.remove("active"));
    byId(resolved)?.classList.add("active");
    if (resolved === "portalFeatureOrders") {
      expandPortalFoSubtabs();
      showFeatureOrdersPane(foPane || "foStatusPane");
    } else {
      hidePortalFoSubtabs();
    }
    syncInboxComposeChrome();
    persistPortalTab(resolved, {
      sub: resolved === "portalFeatureOrders" ? (window.FLOQRPortalTabs?.subForFoPane?.(foPane) || "") : ""
    });
  }

  function showFeatureOrdersPane(paneId) {
    let target = String(paneId || "foStatusPane");
    if (target === "foBotDeePane") {
      const botDeeTab = document.querySelector('#featureOrdersSubtabs [data-fo-pane="foBotDeePane"]');
      const botDeeOn = botDeeTab && !botDeeTab.hidden && !botDeeTab.classList.contains("hidden");
      if (!botDeeOn) target = "foStatusPane";
    }
    ["foStatusPane", "foPassesPane", "foVipPane", "foShoutoutsPane", "foFloqCastsPane", "foBotDeePane", "foInvoicesPane"].forEach(id => {
      byId(id)?.classList.toggle("hidden", id !== target);
    });
    document.querySelectorAll("#featureOrdersSubtabs .admin-subtab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.foPane === target);
    });
    expandPortalFoSubtabs();
    document.querySelectorAll(".admin-tab").forEach(btn => {
      const isFoParent = btn.classList.contains("admin-tab-parent") && btn.dataset.group === "featureOrders";
      if (isFoParent) btn.classList.add("active");
      else if (btn.dataset.panel && btn.dataset.panel !== "portalFeatureOrders") btn.classList.remove("active");
    });
    byId("portalFeatureOrders")?.classList.add("active");
    if (target === "foPassesPane") loadPassesVault();
    if (target === "foVipPane") loadVipReservationsPanel();
    if (target === "foStatusPane") renderFeatureOrdersStatus();
    if (target === "foBotDeePane") {
      window.FLOQRBotDeeUpgradeUi?.bind?.();
      window.FLOQRBotDeeUpgradeUi?.loadConsent?.();
      window.FLOQRBotDeePersonalization?.bind?.();
    }
    if (target === "foShoutoutsPane") {
      const activeSub = document.querySelector("#shoutoutSubtabs .admin-subtab.active");
      if (!activeSub) showShoutoutPane("shoutoutSavedPane");
    }
    persistPortalTab("portalFeatureOrders", {
      sub: window.FLOQRPortalTabs?.subForFoPane?.(target) || ""
    });
  }

  function renderFeatureOrdersStatus() {
    const host = byId("featureOrdersStatusReport");
    if (!host) return;
    const t = (k, fallback) => window.FLOQRI18n?.t?.(k) || fallback;
    const shoutouts = Array.isArray(window.__floqrPortalShoutoutsCache) ? window.__floqrPortalShoutoutsCache : [];
    const saved = shoutouts.filter(s => String(s.status || "").toLowerCase() === "saved").length;
    const pending = shoutouts.filter(s => isPendingShoutout(s) && String(s.status || "").toLowerCase() !== "saved").length;
    const completed = shoutouts.filter(s => isCompletedShoutout(s) && !isPendingShoutout(s)).length;
    const shoutStatus = saved ? `Saved (${saved})` : pending ? `Pending (${pending})` : completed ? `Completed (${completed})` : "None this period";
    const vipBtn = document.querySelector('#featureOrdersSubtabs [data-fo-pane="foVipPane"]');
    const vipOn = vipBtn && !vipBtn.hidden && !vipBtn.classList.contains("hidden");
    const castBtn = document.querySelector('#featureOrdersSubtabs [data-fo-pane="foFloqCastsPane"]');
    const castOn = castBtn && !castBtn.hidden && !castBtn.classList.contains("hidden");
    const botDeeTab = document.querySelector('#featureOrdersSubtabs [data-fo-pane="foBotDeePane"]');
    const botDeeOn = botDeeTab && !botDeeTab.hidden && !botDeeTab.classList.contains("hidden");
    const rows = [
      {label: t("nav.passesVault", "Passes Vault"), status: t("portal.vault.sub", "All your passes and tickets in one place."), pane: "foPassesPane"},
      {label: t("nav.myShoutouts", "My ShoutOuts"), status: shoutStatus, pane: "foShoutoutsPane"},
      vipOn ? {label: t("nav.guestListReserv", "Guest List & reserV"), status: t("portal.fo.periodActive", "Active this period"), pane: "foVipPane"} : null,
      castOn ? {label: t("nav.myFloqCasts", "My FloqCAST"), status: t("portal.fo.periodActive", "Active this period"), pane: "foFloqCastsPane"} : null,
      botDeeOn ? {label: t("nav.myBotDee", "My BOT DEE"), status: t("portal.fo.periodActive", "Active this period"), pane: "foBotDeePane"} : null,
      {label: t("nav.myInvoices", "My Invoices"), status: t("portal.fo.invoicesHint", "Open for paid receipts"), pane: "foInvoicesPane"}
    ].filter(Boolean);
    host.innerHTML = rows.map(r =>
      `<button type="button" class="queue-item fo-status-row" data-fo-jump="${esc(r.pane)}">` +
      `<div class="message-envelope-head"><strong>${esc(r.label)}</strong><span>${esc(r.status)}</span></div>` +
      `</button>`
    ).join("") || `<p class="sub">${esc(t("portal.fo.noFeatures", "No features enabled yet."))}</p>`;
    host.querySelectorAll("[data-fo-jump]").forEach(btn => {
      btn.addEventListener("click", () => showFeatureOrdersPane(btn.getAttribute("data-fo-jump")));
    });
  }

  /* s3.4.015: the table owner sends guest passes (owner name, night, table, QR) and can revoke them. */
  function pt(key, fallback) {
    try {
      const out = window.FLOQRI18n?.t?.(key);
      if (out && out !== key) return out;
    } catch (_) {}
    return fallback;
  }

  async function loadVipReservationsPanel() {
    const status = byId("vipReservationsStatus");
    const list = byId("vipReservationsList");
    const book = byId("vipReservationsBookLink");
    if (book && window.FLOQRNav?.withFrom) {
      try { book.href = window.FLOQRNav.intentSearchHome ? "./vip.html?from=portal" : "./vip.html?from=portal"; } catch (_) { /* ignore */ }
    }
    if (!list) return;
    if (status) status.textContent = tt("pp.msg.loadingReservations", null, "Loading reservations…");
    try {
      const call = firebase.app().functions("us-central1").httpsCallable("getMyVipReservations");
      const res = await call({});
      const rows = res.data?.reservations || [];
      if (!rows.length) {
        list.innerHTML = `<p class="sub">${esc(window.FLOQRI18n?.t?.("portal.vipReservations.empty") || "No VIP reserV bookings yet.")}</p>`;
        if (status) status.textContent = "";
        return;
      }
      // s3.5.080 (ADR 0034): the QR and guest passes live in Passes Vault; this list is booking status.
      list.innerHTML = rows.map(r => {
        const amt = Number(r.amounts?.chargedCents || 0);
        const money = "$" + (amt / 100).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
        return `<div class="report-row" data-vip-res="${esc(r.reservationId)}">` +
          `<strong>${esc(r.venueName || r.clubLocationId)}</strong> · ${esc(r.sectionLabel || r.sectionId)} · ${esc(r.night)} · ${esc(r.status)} · ${money}</div>`;
      }).join("");
      if (status) status.textContent = "";
    } catch (err) {
      if (status) status.textContent = err?.message || String(err);
    }
  }

  /* s3.5.080 (ADR 0034): Passes Vault. Venue, club or event → event date → booking → one ticket per person. */
  const vaultState = p => window.FLOQRPassStatus ? window.FLOQRPassStatus.stateOf(p) : "unused";
  const vaultFill = (key, fallback, vars) => Object.entries(vars).reduce((out, [k, v]) => out.replace(`{${k}}`, String(v)), pt(key, fallback));

  function vaultItems(passes, reservations, uid) {
    const mine = passes.filter(p => p.patronUid === uid);
    const mirrored = new Set(mine.map(p => p.sourceReservationId).filter(Boolean));
    // A confirmed table whose pass was never opened has no pass row yet; it still belongs in the vault.
    const pending = reservations
      .filter(r => ["confirmed", "checkedIn"].includes(r.status) && !mirrored.has(r.reservationId))
      .map(r => ({passId: "", kind: "vipReservation", sourceReservationId: r.reservationId, venueName: r.venueName || r.clubLocationId,
        night: r.night, label: r.sectionLabel || r.sectionId, partySize: r.partySize, status: r.status === "checkedIn" ? "checkedIn" : "active"}));
    return mine.concat(pending);
  }

  /** A table for N is N tickets: the owner's, then one seat per guest (null = not assigned yet). */
  function vaultSeats(pass, passes) {
    const party = Math.floor(Number(pass.partySize) || 0);
    if (pass.kind !== "vipReservation" || party < 2) return [pass];
    // A revoked guest pass frees its seat.
    const guests = passes
      .filter(p => pass.passId && p.parentPassId === pass.passId && !["void", "revoked"].includes(p.status))
      .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
    return [pass].concat(Array.from({length: Math.max(party - 1, guests.length)}, (_, i) => guests[i] || null));
  }

  /** Bookings grouped under the club, venue or event name, then under each event date. */
  function vaultGroups(bookings) {
    const bucket = (rows, keyOf) => rows.reduce((map, b) => map.set(keyOf(b), (map.get(keyOf(b)) || []).concat(b)), new Map());
    const count = list => list.reduce((n, b) => n + b.seats.length, 0);
    return Array.from(bucket(bookings, b => b.pass.venueName || b.pass.clubLocationId || ""), ([name, rows]) => ({
      name,
      tickets: count(rows),
      dates: Array.from(bucket(rows, b => b.pass.night || ""), ([night, list]) => ({night, list, tickets: count(list)}))
    }));
  }

  function vaultDate(night) {
    const day = new Date(`${night}T00:00:00Z`);
    if (!night || Number.isNaN(day.getTime())) return night;
    return day.toLocaleDateString(window.FLOQRI18n?.getLanguage?.() || "en", {weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
  }

  /* A ticket a table owner may give away: a free seat, or a guest pass not used yet. Never ticket 1. */
  const vaultAssignable = (booking, index) => index > 0 && vaultState(booking.pass) === "unused" &&
    (!booking.seats[index] || vaultState(booking.seats[index]) === "unused");

  /* Group send replaces whoever holds a ticket, so it skips named tickets when transfers are off. */
  const vaultSendable = (booking, index) => vaultAssignable(booking, index) && booking.seats[index]?.transferable !== false;

  const vaultHolder = (seat, index) => index === 0 && (!seat || seat.kind === "vipReservation") ? pt("portal.vault.you", "You")
    : seat ? (seat.kind === "vipGuest" && seat.patronUid === firebase.auth().currentUser?.uid ? pt("portal.vault.you", "You") : seat.guestName || (seat.patronUid === firebase.auth().currentUser?.uid ? pt("portal.vault.you", "You") : pt("portal.passes.guest", "Guest")))
      : pt("portal.vault.unassigned", "Not assigned");

  const vaultTicketNo = (booking, index) => vaultFill("portal.vault.ticketN", "Ticket {n} of {total}", {n: index + 1, total: booking.seats.length});

  const vaultButton = (attr, key, fallback) => `<button type="button" class="buttonlike" ${attr}>${esc(pt(key, fallback))}</button>`;

  /* s3.5.090: four pass types, each with its own look. */
  const VAULT_TYPES = {
    table: ["portal.vault.typeTable", "VIP Table Pass"], door: ["portal.vault.typeDoor", "VIP Door Pass"],
    guest: ["portal.vault.typeGuest", "Guest Pass"], event: ["portal.vault.typeEvent", "Event Ticket"]
  };
  const vaultType = pass => pass.kind === "vipDoor" ? "door" : pass.kind === "eventTicket" ? "event"
    : ["vipReservation", "vipGuest"].includes(pass.kind) ? "table" : "guest";

  const VAULT_STATUS = {
    open: ["portal.vault.unassigned", "Not assigned"], sent: ["portal.vault.stAssigned", "Assigned"],
    asked: ["portal.vault.stAsked", "Transfer asked"], used: ["portal.vault.stUsed", "Used"],
    revoked: ["portal.vault.stRevoked", "Revoked"], expired: ["portal.vault.stExpired", "Expired"]
  };
  function vaultStatus(booking, seat) {
    const state = vaultState(seat || booking.pass);
    if (state !== "unused") return state;
    if ((seat || booking.pass).transferRequest) return "asked";
    return seat ? "sent" : "open";
  }
  const vaultChip = status => `<span class="vault-chip is-${status}">${esc(pt(...VAULT_STATUS[status]))}</span>`;
  const vaultKind = type => `<span class="vault-kind">${esc(pt(...VAULT_TYPES[type]))}</span>`;
  const vaultLogo = pass => /^https:\/\//i.test(pass.clubLogo || "")
    ? `<img class="vault-logo" src="${esc(pass.clubLogo)}" alt="" loading="lazy"/>`
    : `<span class="vault-logo" aria-hidden="true">${esc(String(pass.venueName || "F").charAt(0).toUpperCase())}</span>`;

  /* The code on a card asks to move the pass to whoever scans it. It does not open the door. */
  const vaultClaimUrl = code => new URL(`./pass.html?c=${encodeURIComponent(code)}`, window.location.href).href;

  /* A wallet-style pass: tap it for details; the code on the right is for another patron to scan. */
  function vaultTicketHtml(booking, seat, index) {
    const {pass} = booking;
    const status = vaultStatus(booking, seat);
    const code = (seat || pass).claimCode || "";
    const dead = ["used", "revoked", "expired"].includes(status);
    return `<button type="button" class="vault-ticket is-${status} type-${vaultType(pass)}" data-vault-seat="${index}" aria-pressed="false">` +
      `<span class="vault-ticket-body">` +
      `<span class="vault-ticket-top">${vaultLogo(pass)}${vaultKind(vaultType(pass))}${vaultChip(status)}</span>` +
      `<span class="vault-ticket-holder">${esc(vaultHolder(seat, index))}</span>` +
      `<span class="vault-ticket-meta">${esc(pass.venueName || pass.clubLocationId || "")}</span>` +
      `<span class="vault-ticket-meta">${esc([vaultDate(pass.night || ""), pass.label].filter(Boolean).join(" · "))}</span>` +
      (booking.seats.length > 1 ? `<span class="vault-ticket-meta">${esc(vaultTicketNo(booking, index))}</span>` : "") +
      `</span>` +
      `<span class="vault-stub"><span data-vault-code="${esc(code)}"></span><small>${esc(pt(dead ? VAULT_STATUS[status][0] : "portal.vault.scanClaim", dead ? VAULT_STATUS[status][1] : "Scan to claim"))}</small></span>` +
      `</button>`;
  }

  function vaultDrawCodes(root) {
    root.querySelectorAll("[data-vault-code]").forEach(el => {
      const code = el.getAttribute("data-vault-code");
      window.FLOQRQr?.render?.(el, code ? vaultClaimUrl(code) : "", {size: 160});
    });
  }

  function vaultBookingHtml(booking, index) {
    const {pass, seats} = booking;
    return `<section class="vault-booking" data-vault-booking="${index}" data-vault-res="${esc(pass.sourceReservationId || "")}">` +
      `<div class="vault-grid">${seats.map((seat, i) => vaultTicketHtml(booking, seat, i)).join("")}</div>` +
      `</section>`;
  }

  const vaultCall = name => firebase.app().functions("us-central1").httpsCallable(name);

  /* A table booked but never opened gets its pass row (and codes) here. */
  async function openTablePass(pass) {
    const made = (await vaultCall("getVipReservationPass")({reservationId: pass.sourceReservationId})).data || {};
    pass.passId = made.passId || "";
    return made.passToken || "";
  }

  /* One dialog for ticket details and sending: a bottom sheet on phones, centred on wider screens. */
  function openVaultSheet(title, html) {
    closeVaultSheet();
    const sheet = document.createElement("dialog");
    sheet.id = "passVaultSheet";
    sheet.className = "vault-sheet";
    sheet.innerHTML = `<div class="vault-sheet-head"><h3>${esc(title)}</h3>${vaultButton("data-vault-close", "portal.vault.close", "Close")}</div>${html}<p class="status" role="status" data-vault-sheet-status></p>`;
    document.body.appendChild(sheet);
    sheet.querySelector("[data-vault-close]").addEventListener("click", closeVaultSheet);
    sheet.addEventListener("close", () => sheet.remove());
    sheet.showModal();
    return sheet;
  }

  function closeVaultSheet() {
    const sheet = byId("passVaultSheet");
    if (!sheet) return;
    sheet.close();
    sheet.remove();
  }

  const vaultSheetSay = (sheet, message) => { sheet.querySelector("[data-vault-sheet-status]").textContent = message; };

  /* A ticket the patron can send: an unused table seat they own, or their own door or guest pass. */
  const vaultOwnSendable = (booking, index) => index === 0 && !["vipReservation", "vipGuest"].includes(booking.pass.kind) &&
    !!booking.pass.passId && vaultState(booking.pass) === "unused" && booking.pass.transferable !== false;
  const vaultCanSend = (booking, index) => vaultSendable(booking, index) || vaultOwnSendable(booking, index);

  function vaultDetailHtml(booking, index) {
    const {pass, seats} = booking;
    const seat = seats[index];
    const own = index === 0;
    const shown = seat || pass;
    const status = vaultStatus(booking, seat);
    const uid = firebase.auth().currentUser?.uid || "";
    const rows = [
      [pt("portal.vault.dDate", "Date"), vaultDate(pass.night || "")],
      [pt("portal.vault.dTable", "Table"), pass.label],
      [pt("portal.vault.dHolder", "Holder"), vaultHolder(seat, index)],
      [pt("portal.vault.dContact", "Contact"), own && pass.kind === "vipReservation" ? "" : [shown.guestPhone, shown.guestEmail].filter(Boolean).join(" · ")],
      [pt("portal.vault.dBought", "Bought by"), pass.ownerName || (pass.kind === "vipReservation" || pass.issuedByUid === uid ? pt("portal.vault.you", "You") : "")],
      [pt("portal.vault.dValid", "Valid"), pt("portal.vault.oneEntry", "One entry")]
    ].filter(([, value]) => value);
    const actions = [];
    let note = "";
    const asked = seat?.transferRequest;
    const off = shown.transferable === false;
    const offNote = pt("portal.vault.offNote", "Transfers are off here. This ticket can't be given to anyone else.");
    const approveButtons = () => {
      note = vaultFill("portal.vault.asks", "Asks to give this ticket to {name}", {name: [asked.guestName, asked.to].filter(Boolean).join(" · ")});
      actions.push(vaultButton("data-vault-approve", "portal.vault.approve", "Approve"), vaultButton("data-vault-decline", "portal.vault.decline", "Decline"));
    };
    if (vaultState(shown) !== "unused") {
      // Used, revoked and expired passes have nothing left to do.
    } else if (own && pass.kind === "vipGuest") {
      // A guest asks the table owner before their ticket moves.
      if (off) note = offNote;
      else if (asked) {
        note = vaultFill("portal.vault.waiting", "Waiting for {owner} to approve: {name}", {owner: pass.ownerName || pt("portal.vault.owner", "the table owner"), name: asked.guestName});
        actions.push(vaultButton("data-vault-cancel-ask", "portal.vault.cancelAsk", "Cancel request"));
      } else actions.push(vaultButton("data-vault-assign", "portal.vault.handOn", "Hand on"));
    } else if (asked && !off) {
      // Someone scanned the code, or a guest asked to hand on.
      approveButtons();
    } else if (vaultAssignable(booking, index)) {
      if (off) note = offNote;
      else actions.push(vaultButton("data-vault-assign", seat ? "portal.vault.reassign" : "portal.vault.assign", seat ? "Reassign" : "Assign"));
      if (seat) actions.push(vaultButton("data-vault-revoke", "portal.passes.revoke", "Revoke"));
    } else if (own && pass.kind !== "vipReservation") {
      if (off) note = offNote;
      else if (pass.passId) actions.push(vaultButton("data-vault-assign", "portal.vault.send", "Send"));
    }
    const code = shown.claimCode || "";
    return `<div class="vault-detail type-${vaultType(pass)} is-${status}">` +
      `<p class="vault-ticket-top">${vaultLogo(pass)}${vaultKind(vaultType(pass))}${vaultChip(status)}` +
      (seats.length > 1 ? `<span class="sub small">${esc(vaultTicketNo(booking, index))}</span>` : "") + `</p>` +
      `<div class="vault-detail-cols"><dl>${rows.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(value)}</dd>`).join("")}</dl>` +
      `<div class="vault-stub"><span data-vault-detail-code data-vault-code="${esc(code)}"></span><small data-vault-code-label>${esc(pt("portal.vault.scanClaim", "Scan to claim"))}</small>` +
      `<a class="sub small hidden" data-vip-pass-link href="#" target="_blank" rel="noopener">${esc(pt("pp.vip.openFullPass", "Open full pass"))}</a></div></div>` +
      (note ? `<p class="sub small">${esc(note)}</p>` : "") +
      (actions.length ? `<div class="vault-pass-actions">${actions.join("")}</div>` : "") +
      `<div class="hidden vault-send" data-vault-send-panel></div></div>`;
  }

  const vaultLink = url => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a>`;

  /** Sends one ticket to one person by their method. {url, delivered}; delivered false means hand the link over yourself. */
  async function vaultSendTicket(booking, index, person) {
    const {pass} = booking;
    const friendUid = person.method === "friend" ? person.uid : "";
    const guestName = friendUid ? "" : person.name;
    let passId = pass.passId;
    let url = "";
    if (vaultOwnSendable(booking, index)) {
      await vaultCall("passTransfer")({action: "give", passId, friendUid, guestName, guestPhone: person.phone, guestEmail: person.email});
      if (friendUid) return {url, delivered: true};
    } else {
      if (!pass.passId) await openTablePass(pass);
      const made = await vaultCall("distributePass")({
        passId: pass.passId, reservationId: pass.sourceReservationId, replacePassId: booking.seats[index]?.passId || "",
        friendUid, guestName, guestPhone: person.phone, guestEmail: person.email
      });
      passId = made.data?.passId;
      url = made.data?.passUrl || "";
    }
    // The pass already exists here, so a failed send still hands the owner the link.
    try {
      const shared = await vaultCall("sharePass")({passId, channel: friendUid ? "inbox" : person.method, toPhone: person.phone, toEmail: person.email});
      return {url: shared.data?.passUrl || url, delivered: shared.data?.delivery?.ok !== false};
    } catch (error) {
      console.warn("sharePass", error?.message || error);
      return {url, delivered: false};
    }
  }

  /* Result line above the vault: what was sent, and every link the owner still has to pass on. */
  async function vaultFinish(html) {
    closeVaultSheet();
    const notice = byId("passVaultNotice");
    if (notice) notice.innerHTML = html;
    await loadPassesVault();
    notice?.scrollIntoView({block: "nearest"});
  }

  /** Every chosen method runs in the one pass: ticket i goes to person i. */
  async function vaultSendAll(tickets, people, say) {
    const lines = [];
    let sent = 0;
    // One at a time: the server counts the party's seats on every pass it makes.
    for (const [i, person] of people.entries()) {
      say(`${i + 1} / ${people.length}`);
      try {
        const {url, delivered} = await vaultSendTicket(tickets[i].booking, tickets[i].index, person);
        if (delivered) sent += 1;
        else lines.push(`${esc(person.name)}: ${esc(pt("portal.passes.notSent", "Could not send it. Share this link yourself:"))} ${vaultLink(url)}`);
      } catch (err) {
        lines.push(`${esc(person.name)}: ${esc(err?.message || String(err))}`);
      }
    }
    await vaultFinish([esc(vaultFill("portal.vault.sentCount", "Sent {n} of {total}.", {n: sent, total: people.length}))].concat(lines).join("<br>"));
  }

  function openVaultSend(tickets) {
    const replaced = tickets.filter(t => t.index > 0 && t.booking.seats[t.index]).length;
    const sheet = openVaultSheet(vaultFill("portal.vault.sendTitle", "Send passes: {n}", {n: tickets.length}),
      (replaced ? `<p class="sub small">${esc(vaultFill("portal.vault.replaceWarn", "Already assigned: {n}. Their current passes will stop working.", {n: replaced}))}</p>` : "") +
      `<div class="vault-send" data-vault-send-panel></div>`);
    window.FLOQRPassSend.mount(sheet.querySelector("[data-vault-send-panel]"), {
      t: pt, call: vaultCall, max: tickets.length, onSend: (people, say) => vaultSendAll(tickets, people, say)
    });
  }

  function openVaultTicket(booking, index) {
    const {pass} = booking;
    const seat = booking.seats[index];
    const shown = seat || pass;
    const sheet = openVaultSheet(pass.venueName || pass.clubLocationId || "", vaultDetailHtml(booking, index));
    const fail = err => vaultSheetSay(sheet, err?.message || String(err));
    vaultDrawCodes(sheet);
    // The holder's own code, and a seat guest's, is the door code; show it where it can be rebuilt.
    if (shown.passId && vaultState(shown) === "unused" && (index === 0 || shown.qrStable)) {
      vaultCall("revealPass")({passId: shown.passId}).then(result => {
        const token = result.data?.passToken || "";
        if (!token || !sheet.isConnected) return;
        window.FLOQRQr?.render?.(sheet.querySelector("[data-vault-detail-code]"), token, {size: 160});
        sheet.querySelector("[data-vault-code-label]").textContent = pt("portal.vault.doorCode", "Door code");
        const link = sheet.querySelector("[data-vip-pass-link]");
        link.href = `./pass.html?t=${encodeURIComponent(token)}`;
        link.classList.remove("hidden");
      }).catch(err => console.warn("revealPass", err?.message || err));
    }
    const revoke = sheet.querySelector("[data-vault-revoke]");
    revoke?.addEventListener("click", async () => {
      if (revoke.getAttribute("data-confirm") !== "1") {
        revoke.setAttribute("data-confirm", "1");
        revoke.textContent = pt("portal.passes.revokeConfirm", "Tap again to revoke");
        return;
      }
      revoke.disabled = true;
      try {
        await vaultCall("revokePass")({passId: seat.passId, reason: "Table owner revoke"});
        await vaultFinish("");
      } catch (err) { fail(err); revoke.disabled = false; }
    });
    sheet.querySelector("[data-vault-approve]")?.addEventListener("click", async event => {
      const button = event.currentTarget;
      const asked = seat.transferRequest;
      button.disabled = true;
      try {
        if (!["vipReservation", "vipGuest"].includes(pass.kind)) {
          await vaultCall("passTransfer")({action: "approve", passId: seat.passId});
          return await vaultFinish(esc(pt("portal.passes.sent", "Guest pass sent.")));
        }
        // A scan on the table ticket itself asks for a free seat.
        const free = booking.seats.findIndex((s, i) => i > 0 && !s);
        const target = index === 0 ? free : index;
        if (target < 0) throw new Error(pt("portal.vault.noSeat", "Every seat at this table is already assigned."));
        const person = {method: asked.channel === "claim" ? "friend" : asked.channel, name: asked.guestName, uid: asked.friendUid,
          phone: asked.channel === "email" ? "" : asked.to, email: asked.channel === "email" ? asked.to : ""};
        const {url, delivered} = await vaultSendTicket(booking, target, person);
        await vaultFinish(delivered ? esc(pt("portal.passes.sent", "Guest pass sent."))
          : `${esc(pt("portal.passes.notSent", "Could not send it. Share this link yourself:"))} ${vaultLink(url)}`);
      } catch (err) { fail(err); button.disabled = false; }
    });
    const dropRequest = (selector, action, passId) => sheet.querySelector(selector)?.addEventListener("click", async () => {
      try {
        await vaultCall("passTransfer")({action, passId: passId()});
        await vaultFinish("");
      } catch (err) { fail(err); }
    });
    dropRequest("[data-vault-decline]", "decline", () => shown.passId);
    dropRequest("[data-vault-cancel-ask]", "cancel", () => pass.passId);
    const assign = sheet.querySelector("[data-vault-assign]");
    assign?.addEventListener("click", () => {
      // Index 0 of someone else's table is a guest's own ticket: the form asks the table owner instead of sending.
      const handOn = index === 0 && pass.kind === "vipGuest";
      const panel = sheet.querySelector("[data-vault-send-panel]");
      assign.classList.add("hidden");
      panel.classList.remove("hidden");
      window.FLOQRPassSend.mount(panel, {
        t: pt, call: vaultCall, max: 1, single: true,
        sendLabel: handOn ? pt("portal.vault.askOwner", "Ask the table owner") : "",
        onSend: async (people, say) => {
          const person = people[0];
          if (!handOn) return vaultSendAll([{booking, index}], people, say);
          await vaultCall("passTransfer")({action: "request", passId: pass.passId, channel: person.method, friendUid: person.uid,
            guestName: person.name, to: person.phone || person.email});
          return vaultFinish(esc(pt("portal.vault.askSent", "Request sent to the table owner.")));
        }
      });
    });
  }

  /* One Select for the whole vault, so tickets from different bookings go in one send or revoke. */
  function bindVault(list, bookings) {
    const toggle = list.querySelector("[data-vault-select]");
    const bulk = list.querySelector("[data-vault-bulk]");
    const sendBtn = list.querySelector("[data-vault-group]");
    const revokeBtn = list.querySelector("[data-vault-revoke-many]");
    const picked = new Set();
    let selecting = false;
    const tickets = [];
    list.querySelectorAll("[data-vault-booking]").forEach(section => {
      const booking = bookings[Number(section.dataset.vaultBooking)];
      section.querySelectorAll("[data-vault-seat]").forEach(el => tickets.push({el, booking, index: Number(el.dataset.vaultSeat)}));
    });
    const chosen = () => tickets.filter(t => picked.has(t));
    const revocable = () => chosen().filter(t => t.index > 0 && t.booking.seats[t.index] && vaultAssignable(t.booking, t.index));
    const sendable = () => chosen().filter(t => vaultCanSend(t.booking, t.index));
    const refresh = () => {
      tickets.forEach(t => {
        t.el.setAttribute("aria-pressed", String(picked.has(t)));
        t.el.disabled = selecting && !vaultCanSend(t.booking, t.index) && !vaultAssignable(t.booking, t.index);
      });
      if (!toggle) return;
      toggle.textContent = selecting ? pt("portal.vault.done", "Done") : pt("portal.vault.select", "Select");
      bulk.classList.toggle("hidden", !selecting);
      sendBtn.textContent = vaultFill("portal.vault.sendN", "Send ({n})", {n: sendable().length});
      sendBtn.disabled = !sendable().length;
      revokeBtn.textContent = vaultFill("portal.vault.revokeN", "Revoke ({n})", {n: revocable().length});
      revokeBtn.disabled = !revocable().length;
      revokeBtn.removeAttribute("data-confirm");
    };
    toggle?.addEventListener("click", () => { selecting = !selecting; picked.clear(); refresh(); });
    tickets.forEach(t => t.el.addEventListener("click", () => {
      if (!selecting) return openVaultTicket(t.booking, t.index);
      if (!picked.delete(t)) picked.add(t);
      return refresh();
    }));
    sendBtn?.addEventListener("click", () => openVaultSend(sendable()));
    revokeBtn?.addEventListener("click", async () => {
      if (revokeBtn.getAttribute("data-confirm") !== "1") {
        revokeBtn.setAttribute("data-confirm", "1");
        revokeBtn.textContent = pt("portal.passes.revokeConfirm", "Tap again to revoke");
        return;
      }
      revokeBtn.disabled = true;
      const failed = [];
      for (const t of revocable()) {
        const guest = t.booking.seats[t.index];
        try {
          await vaultCall("revokePass")({passId: guest.passId, reason: "Table owner revoke"});
        } catch (err) {
          failed.push(`${esc(guest.guestName || "")}: ${esc(err?.message || String(err))}`);
        }
      }
      await vaultFinish(failed.join("<br>"));
    });
    refresh();
  }

  // s3.5.080 (ADR 0034): tickets are redrawn when the patron's language changes.
  window.addEventListener("floqr:ui-language", () => {
    if (!byId("passVaultList")?.childElementCount) return;
    closeVaultSheet();
    loadPassesVault();
  });

  let passVaultLoad = 0;
  async function loadPassesVault() {
    const status = byId("passVaultStatus");
    const list = byId("passVaultList");
    if (!list) return;
    const load = ++passVaultLoad;
    const uid = firebase.auth().currentUser?.uid || "";
    if (!uid) return;
    if (status) status.textContent = pt("portal.vault.loading", "Loading your passes…");
    try {
      const [passRes, tableRes] = await Promise.all([
        vaultCall("listMyPasses")({}),
        // VIP reserV may be off for this patron; their passes still show.
        vaultCall("getMyVipReservations")({}).catch(() => ({data: {}}))
      ]);
      if (load !== passVaultLoad) return;
      let passes = passRes.data?.passes || [];
      // A table booked but never opened has no pass, so no code yet: make it once, then read again.
      const unopened = vaultItems(passes, tableRes.data?.reservations || [], uid).filter(p => !p.passId && p.status === "active");
      if (unopened.length) {
        await Promise.all(unopened.slice(0, 5).map(p => openTablePass({...p}).catch(err => console.warn("openTablePass", err?.message || err))));
        passes = (await vaultCall("listMyPasses")({})).data?.passes || passes;
        if (load !== passVaultLoad) return;
      }
      const bookings = vaultItems(passes, tableRes.data?.reservations || [], uid).map(pass => ({pass, seats: vaultSeats(pass, passes)}));
      const byNight = (a, b) => String(a.pass.night || "").localeCompare(String(b.pass.night || ""));
      const upcoming = bookings.filter(b => vaultState(b.pass) === "unused").sort(byNight);
      const past = bookings.filter(b => vaultState(b.pass) !== "unused").sort((a, b) => byNight(b, a));
      const ordered = upcoming.concat(past);
      const count = n => esc(vaultFill("portal.vault.tickets", "Tickets: {n}", {n}));
      const venues = rows => vaultGroups(rows).map(g =>
        `<details class="vault-venue" open><summary><strong>${esc(g.name)}</strong> · ${count(g.tickets)}</summary>` +
        g.dates.map(d =>
          `<details class="vault-date" open><summary>${esc(vaultDate(d.night))} · ${count(d.tickets)}</summary>` +
          d.list.map(b => vaultBookingHtml(b, ordered.indexOf(b))).join("") + `</details>`).join("") +
        `</details>`).join("");
      const tools = upcoming.some(b => b.seats.some((_, i) => vaultCanSend(b, i)))
        ? `<div class="vault-tools">${vaultButton("data-vault-select", "portal.vault.select", "Select")}<div class="hidden vault-bulk" data-vault-bulk><button type="button" class="buttonlike" data-vault-group></button><button type="button" class="buttonlike" data-vault-revoke-many></button></div></div>`
        : "";
      list.innerHTML = tools + (upcoming.length ? venues(upcoming) : `<p class="sub">${esc(pt("portal.vault.empty", "No upcoming passes or tickets."))}</p>`) +
        (past.length ? `<details class="vault-past"><summary>${esc(vaultFill("portal.vault.past", "Past passes ({n})", {n: past.length}))}</summary>${venues(past)}</details>` : "");
      vaultDrawCodes(list);
      bindVault(list, ordered);
      if (status) status.textContent = "";
      openSendFromLink(list);
    } catch (err) {
      if (status) status.textContent = err?.message || String(err);
    }
  }

  /** s3.5.071: ?send=<reservationId> from the door pass page. Opens the first free ticket, once. */
  let sendLinkOpened = false;
  function openSendFromLink(list) {
    const id = String(new URL(window.location.href).searchParams.get("send") || "");
    const booking = id && !sendLinkOpened ? list.querySelector(`[data-vault-res="${CSS.escape(id)}"]`) : null;
    if (!booking) return;
    const free = booking.querySelector(".vault-ticket.is-open") || booking.querySelectorAll("[data-vault-seat]")[1];
    if (!free) return;
    sendLinkOpened = true;
    free.click();
    byId("passVaultSheet")?.querySelector("[data-vault-assign]")?.click();
  }

  /** Mingl / BartR tabs and links follow Features & Services (FLOQRFeatureServices.linkState). */
  async function applyPortalFeatureLinks(user) {
    const fs = window.FLOQRFeatureServices;
    if (!fs?.ensureLoaded) return;
    try {
      await fs.ensureLoaded({db, user, profile: currentProfile});
    } catch (error) {
      console.warn("Portal feature links", error?.message || error);
    }
    fs.applyFeatureLinks(byId("portalPanel") || document);
    try {
      window.FLOQRChromeScheme?.syncAccessGate?.(byId("portalPanel") || document);
      window.FLOQRChromeScheme?.bindToggle?.(byId("portalPanel") || document);
    } catch (_) { /* ignore */ }
    const botDeeTab = document.querySelector('#featureOrdersSubtabs [data-fo-pane="foBotDeePane"]');
    const botDeeOn = botDeeTab && !botDeeTab.hidden && !botDeeTab.classList.contains("hidden");
    if (!botDeeOn && !byId("foBotDeePane")?.classList.contains("hidden")) {
      showFeatureOrdersPane("foStatusPane");
    }
    if (byId("foStatusPane") && !byId("foStatusPane").classList.contains("hidden")) renderFeatureOrdersStatus();
    if (!document.querySelector(".admin-panel-section.active")) showPortalPanel("portalOverview", "portalOverview");
  }

  function showShoutoutPane(paneId) {
    const target = String(paneId || "shoutoutSavedPane");
    ["shoutoutSavedPane", "shoutoutPendingPane", "shoutoutCompletedPane", "shoutoutArchivePane", "shoutoutTemplatesPane"].forEach(id => {
      byId(id)?.classList.toggle("hidden", id !== target);
    });
    document.querySelectorAll("#shoutoutSubtabs .admin-subtab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.soPane === target);
    });
  }

  function setupTabs() {
    document.querySelectorAll(".admin-tab[data-panel]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.classList.contains("admin-tab-parent") && btn.dataset.group === "featureOrders") {
          const group = btn.closest(".admin-tab-group");
          const defaultFo = group?.dataset?.defaultFo || "foStatusPane";
          showPortalPanel("portalFeatureOrders", "portalFeatureOrders");
          showFeatureOrdersPane(defaultFo);
          return;
        }
        showPortalPanel(btn.dataset.panel, btn.dataset.panel);
      });
    });
    document.getElementById("featureOrdersSubtabs")?.addEventListener("click", event => {
      const btn = event.target?.closest?.("[data-fo-pane]");
      if (!btn) return;
      showPortalPanel("portalFeatureOrders", "portalFeatureOrders");
      showFeatureOrdersPane(btn.dataset.foPane);
    });
    document.getElementById("shoutoutSubtabs")?.addEventListener("click", event => {
      const btn = event.target?.closest?.("[data-so-pane]");
      if (!btn) return;
      showShoutoutPane(btn.dataset.soPane);
    });
    restorePortalTabFromUrl();
    window.addEventListener("hashchange", () => {
      const hash = String(location.hash.replace(/^#/, "") || "").trim();
      if (hash && window.FLOQRPortalTabs?.knownPanel?.(hash) && byId(hash)) {
        showPortalPanel(hash, hash);
      }
    });
  }

  function restorePortalTabFromUrl() {
    const Tabs = window.FLOQRPortalTabs;
    let stored = "";
    try { stored = sessionStorage.getItem(Tabs?.STORAGE_KEY || "floqr.portalPanel") || ""; } catch (_) { /* ignore */ }
    const found = Tabs?.resolve?.({ href: window.location.href, stored }) || {};
    const tab = String(found.tab || new URL(window.location.href).searchParams.get("tab") || "").trim().toLowerCase();
    if (found.redirectMingl || ["chats","mingl","mingl-chat"].includes(tab)) {
      const params = new URLSearchParams({from:"portal"});
      const room = new URL(window.location.href).searchParams.get("room");
      if (room) params.set("room", room);
      window.location.href = window.FLOQRNav?.portalLink("./mingl-chat.html", room ? { room } : {}) || `./mingl-chat.html?${params.toString()}`;
      return;
    }
    const mapped = found.panelId || "";
    if (!mapped) return;
    const btn = document.querySelector(`[data-panel='${mapped}']`);
    if (btn) btn.click();
    else showPortalPanel(mapped, mapped);
    if (mapped === "portalFeatureOrders") {
      const sub = String(new URL(window.location.href).searchParams.get("sub") || new URL(window.location.href).searchParams.get("pane") || "").trim().toLowerCase();
      if (["passes", "pass", "door-pass", "doorpass"].includes(tab) || sub === "passes") {
        showFeatureOrdersPane("foPassesPane");
      } else if (["reservations", "vip", "vip-reservations", "guest-list-reserv", "vipreservations"].includes(tab) || sub === "vip" || sub === "reserv") {
        showFeatureOrdersPane("foVipPane");
      } else if (["shoutouts", "myshoutouts", "my-shoutouts", "shoutout", "templates", "my-templates"].includes(tab) || sub === "shoutouts") {
        showFeatureOrdersPane("foShoutoutsPane");
        if (tab === "templates" || tab === "my-templates" || sub === "templates") showShoutoutPane("shoutoutTemplatesPane");
        else if (sub === "completed") showShoutoutPane("shoutoutCompletedPane");
        else if (sub === "archive" || sub === "archived") showShoutoutPane("shoutoutArchivePane");
        else if (sub === "saved") showShoutoutPane("shoutoutSavedPane");
        else if (sub === "pending") showShoutoutPane("shoutoutPendingPane");
        else showShoutoutPane("shoutoutSavedPane");
      } else if (["paid-services", "invoices"].includes(tab) || sub === "invoices") {
        showFeatureOrdersPane("foInvoicesPane");
      } else if (sub === "floqcast" || sub === "floqcasts") {
        showFeatureOrdersPane("foFloqCastsPane");
      } else if (["botdee", "bot-dee", "my-botdee", "my-bot-dee"].includes(tab) || sub === "botdee" || sub === "bot-dee") {
        const botDeeTab = document.querySelector('#featureOrdersSubtabs [data-fo-pane="foBotDeePane"]');
        const botDeeOn = botDeeTab && !botDeeTab.hidden && !botDeeTab.classList.contains("hidden");
        showFeatureOrdersPane(botDeeOn ? "foBotDeePane" : "foStatusPane");
      } else {
        showFeatureOrdersPane("foStatusPane");
      }
    }
  }

  async function loginGoogle() {
    const provider = new firebase.auth.GoogleAuthProvider();
    try { provider.setCustomParameters({prompt: "select_account"}); } catch (_) {}
    /* Prefer popup on every device — GitHub Pages ↔ firebaseapp.com redirect often loses session. */
    try {
      setText("portalStatus", tt("pp.msg.openingGoogle", null, "Opening Google sign-in..."));
      await auth.signInWithPopup(provider);
    } catch (e) {
      const code = e?.code || "";
      if (code === "auth/popup-blocked") {
        try {
          setText("portalStatus", tt("pp.msg.googleBlocked", null, "Google popup was blocked. Trying full-page sign-in…"));
          await auth.signInWithRedirect(provider);
          return;
        } catch (redirectErr) {
          setText("portalStatus", `${redirectErr.code || "error"}: ${redirectErr.message || redirectErr}. Allow popups for ${location.host}, or use Email OTP on Search.`);
          return;
        }
      }
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setText("portalStatus", tt("pp.msg.googleCancelled", null, "Google was cancelled. Tap Continue with Google again."));
        return;
      }
      setText("portalStatus", `${code || "error"}: ${e?.message || e}`);
    }
  }

  async function logout() { await auth.signOut(); window.location.href = window.FLOQRNav?.searchHome() || "./?start=search"; }

  async function getCollectionSafe(name, filterFn, limit=1000) {
    try {
      const snap = await db.collection(name).limit(limit).get();
      const rows = snap.docs.map(d => ({id:d.id, _collection:name, ...d.data()}));
      return filterFn ? rows.filter(filterFn) : rows;
    } catch(e) { return window.FLOQRAccessNotice?.report(name, e) || []; }
  }

  async function getParticipantCollectionSafe(name, uid, limit=1000) {
    try {
      const snap = await db.collection(name).where("participants", "array-contains", uid).limit(limit).get();
      return snap.docs.map(d => ({id:d.id, _collection:name, ...d.data()}));
    } catch(e) { return window.FLOQRAccessNotice?.report(name, e) || []; }
  }

  async function queryCollectionSafe(name, field, value, limit=150) {
    if (!value) return [];
    try {
      const snap = await db.collection(name).where(field, "==", value).limit(limit).get();
      return snap.docs.map(d => ({id:d.id, _collection:name, ...d.data()}));
    } catch (e) {
      console.warn(`FLOQR portal query failed: ${name}.${field}`, e?.code || "", e?.message || e);
      return window.FLOQRAccessNotice?.report(name, e) || [];
    }
  }

  async function getDocsByIdsSafe(name, ids = [], limit=150) {
    const unique = Array.from(new Set((ids || []).map(id => String(id || "").trim()).filter(Boolean))).slice(0, limit);
    if (!unique.length) return [];
    const rows = await Promise.all(unique.map(async id => {
      try {
        const snap = await db.collection(name).doc(id).get();
        if (!snap.exists) return null;
        return {id:snap.id, _collection:name, ...snap.data()};
      } catch (e) { return null; }
    }));
    return rows.filter(Boolean);
  }

  function uniqueRows(rows = []) {
    const map = new Map();
    rows.flat().forEach(row => {
      if (!row) return;
      map.set(`${row._collection || "row"}:${row.id || row.referenceNumber || JSON.stringify(row)}`, row);
    });
    return Array.from(map.values());
  }

  function scopedQueryValue(user, source = "uid") {
    if (source === "email") return String(user?.email || "").trim().toLowerCase();
    if (source === "phone") return String(user?.phoneNumber || "").trim();
    return String(user?.uid || "").trim();
  }

  async function getUserScopedRows(name, user, fields, limit=150) {
    const queries = fields.map(([field, source]) => queryCollectionSafe(name, field, scopedQueryValue(user, source), limit));
    return uniqueRows(await Promise.all(queries));
  }

  function withTimeout(promise, ms, fallback) {
    let timer;
    return Promise.race([
      Promise.resolve(promise).finally(() => clearTimeout(timer)),
      new Promise(resolve => { timer = setTimeout(() => resolve(fallback), ms); })
    ]);
  }

  /** Fast path matching profile-menu counts: recipientUid only, short timeout. */
  async function loadAndRenderInbox(user) {
    const list = byId("myMessages");
    const loadingText = tt("inbox.loadingList", {}, "Loading your FloqR Inbox…");
    if (list && !currentMessages.length) {
      list.innerHTML = `<p class="sub">${esc(loadingText)}</p>`;
    }
    setText("portalStatus", loadingText);
    const uid = String(user?.uid || "").trim();
    const email = scopedQueryValue(user, "email");
    if (!uid) {
      if (list) list.innerHTML = `<p class="sub">${esc(tt("pp.msg.inboxSignIn", null, "Sign in to view FloqR Inbox."))}</p>`;
      return [];
    }
    try {
      const [inboxNotifications, directMessages] = await withTimeout(Promise.all([
        queryCollectionSafe("inboxNotifications", "recipientUid", uid, 80),
        queryCollectionSafe("messages", "recipientUid", uid, 80)
      ]), 12000, [[], []]);
      // Best-effort email-scoped rows (legacy) — never block the first paint.
      const emailExtra = email
        ? await withTimeout(Promise.all([
          queryCollectionSafe("inboxNotifications", "recipientEmail", email, 40),
          queryCollectionSafe("messages", "recipientEmail", email, 40),
          queryCollectionSafe("messages", "senderUid", uid, 40)
        ]), 4000, [[], [], []])
        : [[], [], []];
      const messages = uniqueRows([
        ...directMessages,
        ...emailExtra[1],
        ...emailExtra[2],
        ...inboxNotifications,
        ...emailExtra[0]
      ].map(row => {
        if (row._collection === "inboxNotifications" || (!row.messageType && (row.type || row.title))) {
          return {
            ...row,
            senderUid: row.senderUid || "system",
            senderName: row.senderName || "System Message",
            messageType: row.messageType || "system",
            subject: row.subject || row.title || "System Message",
            body: row.body || row.preview || "",
            type: row.type || "notification"
          };
        }
        return row;
      }).filter(x => !x.deleted));
      // Inbox metric = received only (exclude sent copies pulled via senderUid for thread context).
      const received = messages.filter(x => x.recipientUid === user.uid || (user.email && x.recipientEmail === user.email));
      const unreadMessages = received.filter(x => !x.read).length;
      setText("metricMessages", `${unreadMessages}/${received.length}`);
      setText("messageCountLabel", `(${unreadMessages}/${received.length})`);
      renderMessages(messages, user);
      setText("portalStatus", "");
      syncInboxComposeChrome();
      return messages;
    } catch (error) {
      console.warn("FloqR Inbox load failed", error?.message || error);
      if (list) {
        list.innerHTML = `<p class="sub">Could not load FloqR Inbox. Pull to refresh or reopen this tab.</p>`;
      }
      setText("portalStatus", tt("pp.msg.inboxFailed", null, "FloqR Inbox failed to load."));
      return [];
    }
  }

  function sortBySubmittedAtDesc(rows = []) {
    return rows.slice().sort((a, b) => {
      const aMs = Number(a?.submittedAt?.toMillis?.() || a?.submittedAt?.seconds * 1000 || a?.paidAt?.toMillis?.() || a?.createdAt?.toMillis?.() || a?.createdAt?.seconds * 1000 || 0);
      const bMs = Number(b?.submittedAt?.toMillis?.() || b?.submittedAt?.seconds * 1000 || b?.paidAt?.toMillis?.() || b?.createdAt?.toMillis?.() || b?.createdAt?.seconds * 1000 || 0);
      return bMs - aMs;
    });
  }

  async function loadPatronShoutoutHistory(user, serviceOrders = []) {
    const email = scopedQueryValue(user, "email");
    const phone = scopedQueryValue(user, "phone");
    const scoped = await getUserScopedRows("shoutouts", user, [
      ["submittedByUid", "uid"],
      ["submittedBy", "email"],
      ["submittedBy", "phone"]
    ]);
    // Paid Stripe shoutouts are written as shoutouts/stripe_<orderId>. Also recover via serviceOrders.
    const shoutoutOrders = (serviceOrders || []).filter(order => String(order.orderType || "") === "shoutout");
    const orderIds = shoutoutOrders
      .flatMap(order => [order.fulfilledRecordId, order.id ? `stripe_${order.id}` : ""])
      .filter(Boolean);
    const fromOrders = await getDocsByIdsSafe("shoutouts", orderIds, 200);
    // Client-side ownership filter for any recovered docs (email case / legacy rows).
    const owned = uniqueRows([scoped, fromOrders]).filter(row => {
      const byUid = row.submittedByUid && row.submittedByUid === user.uid;
      const byEmail = email && String(row.submittedBy || "").trim().toLowerCase() === email;
      const byPhone = phone && String(row.submittedBy || "").trim() === phone;
      const byOrder = orderIds.includes(row.id);
      return byUid || byEmail || byPhone || byOrder;
    });
    const ownedIds = new Set(owned.map(row => String(row.id || "")));

    // Patron archives (compliance) — always eligible for Completed.
    let fromArchives = [];
    try {
      const archiveSnap = await db.collection("patronShoutoutArchives").where("ownerUid", "==", user.uid).limit(100).get();
      fromArchives = archiveSnap.docs.map(doc => {
        const data = doc.data() || {};
        const snap = data.snapshot && typeof data.snapshot === "object" ? data.snapshot : {};
        return {
          id: String(data.shoutoutId || snap.shoutoutId || doc.id),
          ...snap,
          status: snap.status || "archived",
          complianceArchived: true,
          archivedAt: data.archivedAt || snap.archivedAt || null,
          _fromArchive: true
        };
      });
    } catch (_e) {}

    // Legacy gap: approve used to delete shoutouts/{id}. Rebuild Completed rows from paid serviceOrders
    // whenever the shoutout document is gone.
    const fromPaidGhosts = shoutoutOrders
      .filter(order => {
        const pay = String(order.paymentStatus || order.status || "").toLowerCase();
        return pay === "paid" || pay === "refunded" || pay === "partially-refunded";
      })
      .map(order => {
        const sid = String(order.fulfilledRecordId || (order.id ? `stripe_${order.id}` : "")).trim();
        if (!sid || ownedIds.has(sid)) return null;
        const payload = (order.payload && order.payload.shoutout) || {};
        const receipt = order.receipt && typeof order.receipt === "object" ? order.receipt : {};
        return {
          id: sid,
          ...payload,
          mainText: payload.mainText || order.itemName || receipt.templateName || "ShoutOut",
          subText: payload.subText || "",
          locationName: payload.locationName || receipt.locationName || order.locationName || "",
          clubLocationId: payload.clubLocationId || order.clubLocationId || "",
          template: payload.template || payload.templateId || "",
          templateName: payload.templateName || receipt.templateName || order.itemName || "",
          referenceNumber: payload.referenceNumber || receipt.referenceNumber || "",
          mediaUrl: payload.mediaUrl || "",
          mediaType: payload.mediaType || "",
          status: "completed",
          paymentStatus: String(order.paymentStatus || "paid").toLowerCase() === "refunded" ? "refunded" : "paid",
          amountCents: Number(order.amountCents || payload.amountCents || receipt.amountCents || 0),
          serviceOrderId: order.id || "",
          invoiceNumber: order.invoiceNumber || receipt.invoiceNumber || "",
          submittedByUid: order.ownerUid || user.uid,
          submittedBy: String(order.ownerEmail || order.customerEmail || email || "").toLowerCase(),
          submittedAt: order.paidAt || order.createdAt || null,
          paidAt: order.paidAt || null,
          completedAt: order.paidAt || order.updatedAt || order.createdAt || null,
          _recoveredFromOrder: true
        };
      })
      .filter(Boolean);

    return sortBySubmittedAtDesc(uniqueRows([owned, fromArchives, fromPaidGhosts]));
  }

  const SHOUTOUT_FINISHED_STATUSES = new Set(["ended", "expired", "completed", "played", "displayed", "done", "finished"]);
  const SHOUTOUT_APPROVED_OR_DONE = new Set([
    "approved", "live", "playing", "displayed", "completed", "done", "finished",
    "ended", "expired", "played", "archived", "refunded", "cancelled", "canceled", "rejected"
  ]);
  const SHOUTOUT_SAVED_STATUSES = new Set(["saved", "draft"]);
  const SHOUTOUT_PENDING_STATUSES = new Set([
    "preview", "unpaid", "pending", "pending_payment", "pending_approval",
    "awaiting_payment", "payment_pending", "needs_revision"
  ]);
  const SHOUTOUT_HISTORY_DAYS = 60;
  const SHOUTOUT_MEDIA_HISTORY_CAP = 10;

  function shoutoutStatus(row) {
    return String(row?.status || "pending").toLowerCase();
  }

  function shoutoutPaid(row) {
    const pay = String(row?.paymentStatus || "").toLowerCase();
    if (pay === "paid" || pay === "refunded" || pay === "partially-refunded") return true;
    return Number(row?.amountCents || 0) > 0 && !!row?.stripePaymentIntentId;
  }

  function shoutoutExpiresMs(row) {
    const value = row?.expiresAt || row?.playedUntil || row?.liveUntil;
    return Number(value?.toMillis?.() || (value?.seconds ? value.seconds * 1000 : 0) || 0);
  }

  function shoutoutDisplayFinished(row) {
    const status = shoutoutStatus(row);
    if (SHOUTOUT_FINISHED_STATUSES.has(status)) return true;
    const expires = shoutoutExpiresMs(row);
    return expires > 0 && expires < Date.now() && !SHOUTOUT_PENDING_STATUSES.has(status);
  }

  function shoutoutHasMedia(row) {
    const s = row && typeof row === "object" ? row : {};
    return !!(
      String(s.mediaUrl || s.photoUrl || s.imageUrl || s.backgroundUrl || s.gifUrl || s.mediaStoragePath || "").trim()
      || String(s.mediaType || "").trim()
      || (Array.isArray(s.media) && s.media.length)
    );
  }

  function shoutoutActivityMs(row) {
    const s = row && typeof row === "object" ? row : {};
    const raw = s.updatedAt || s.completedAt || s.approvedAt || s.paidAt || s.submittedAt || s.createdAt || s.archivedAt || null;
    if (!raw) return 0;
    if (typeof raw.toMillis === "function") {
      try { return Number(raw.toMillis()) || 0; } catch (_) { return 0; }
    }
    if (typeof raw.toDate === "function") {
      try { return raw.toDate().getTime(); } catch (_) { return 0; }
    }
    if (raw.seconds) return Number(raw.seconds) * 1000;
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return n < 1e12 ? n * 1000 : n;
    const parsed = Date.parse(String(raw));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function isCancelledShoutout(row) {
    const status = shoutoutStatus(row);
    return status === "cancelled" || status === "canceled" || status === "deleted" || row?.patronDeleted === true;
  }

  function isSavedShoutout(row) {
    if (row?.complianceArchived || isCancelledShoutout(row)) return false;
    return SHOUTOUT_SAVED_STATUSES.has(shoutoutStatus(row));
  }

  /** Pending = submitted / awaiting payment or club approval (not Saved drafts). */
  function isPendingShoutout(row) {
    if (row?.complianceArchived || isCancelledShoutout(row)) return false;
    if (isSavedShoutout(row)) return false;
    if (shoutoutDisplayFinished(row)) return false;
    const status = shoutoutStatus(row);
    if (SHOUTOUT_APPROVED_OR_DONE.has(status)) return false;
    return SHOUTOUT_PENDING_STATUSES.has(status) || !status;
  }

  /** Completed = club-approved / live / finished / refunded / rejected. Archived rows leave Completed for the Archive tab. */
  function isCompletedShoutout(row) {
    if (row?.complianceArchived || row?._fromArchive || isCancelledShoutout(row)) return false;
    const status = shoutoutStatus(row);
    if (status === "cancelled" || status === "canceled") return false;
    if (SHOUTOUT_APPROVED_OR_DONE.has(status)) return true;
    if (shoutoutDisplayFinished(row)) return true;
    return false;
  }

  /** Keep pending always; completed = last 60 days, plus up to 10 with media. */
  function applyShoutoutHistoryRetention(rows) {
    const list = Array.isArray(rows) ? rows.slice() : [];
    const cutoff = Date.now() - (SHOUTOUT_HISTORY_DAYS * 24 * 60 * 60 * 1000);
    const pending = list.filter(row => isPendingShoutout(row));
    const completed = list
      .filter(row => isCompletedShoutout(row) && !isPendingShoutout(row))
      .sort((a, b) => shoutoutActivityMs(b) - shoutoutActivityMs(a));
    const withinWindow = completed.filter(row => shoutoutActivityMs(row) >= cutoff || !shoutoutActivityMs(row));
    const mediaRanked = completed.filter(row => shoutoutHasMedia(row));
    const mediaKept = mediaRanked.slice(0, SHOUTOUT_MEDIA_HISTORY_CAP);
    const mediaIds = new Set(mediaKept.map(row => String(row?.id || "")));
    const retainedCompleted = [];
    const seen = new Set();
    [...withinWindow, ...mediaKept].forEach(row => {
      const id = String(row?.id || "");
      if (!id || seen.has(id)) return;
      const activity = shoutoutActivityMs(row);
      // Keep undated rows that passed withinWindow; only drop aged media outside the media cap.
      if (shoutoutHasMedia(row) && !mediaIds.has(id) && activity > 0 && activity < cutoff) return;
      seen.add(id);
      retainedCompleted.push(row);
    });
    return [...pending, ...retainedCompleted];
  }

  function shoutoutTemplateIsModifiable(row) {
    const id = row?.template || row?.templateId || "";
    if (window.FLOQRTemplateFlags?.isModifiable) return !!window.FLOQRTemplateFlags.isModifiable(id || row);
    const t = (window.SHOUTOUT_TEMPLATES || {})[id] || {};
    if (t.IsModifiable === 0 || t.IsModifiable === false) return false;
    if (t.IsModifiable === 1 || t.IsModifiable === true) return true;
    return t.backgroundEditable !== false;
  }

  function shoutoutAuditSnapshot(row) {
    return {
      shoutoutId: row.id || "",
      referenceNumber: row.referenceNumber || "",
      mainText: row.mainText || "",
      subText: row.subText || "",
      template: row.template || row.templateId || "",
      templateName: row.templateName || "",
      locationName: row.locationName || row.clubName || "",
      clubLocationId: row.clubLocationId || row.location || "",
      status: row.status || "",
      paymentStatus: row.paymentStatus || "",
      amountCents: Number(row.amountCents || 0),
      serviceOrderId: row.serviceOrderId || "",
      screenFormatId: row.screenFormatId || "",
      mediaUrl: row.mediaUrl || row.photoUrl || row.imageUrl || "",
      mediaType: row.mediaType || "",
      backgroundUrl: row.backgroundUrl || "",
      IsModifiable: shoutoutTemplateIsModifiable(row) ? 1 : 0
    };
  }

  async function compressImageToJpegBlob(sourceUrl, maxEdge = 720, quality = 0.55) {
    if (!sourceUrl || typeof sourceUrl !== "string") return null;
    if (!/^https?:/i.test(sourceUrl) && !sourceUrl.startsWith("blob:") && !sourceUrl.startsWith("data:")) return null;
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not load media for archive compression."));
      el.src = sourceUrl;
    });
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || img.width || 1, img.naturalHeight || img.height || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || img.width || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || img.height || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, width, height);
    return new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
  }

  async function uploadArchiveMediaBlob(user, archiveId, blob) {
    if (!user?.uid || !blob || !firebase.storage) return { url: "", path: "" };
    const path = `shoutouts/${user.uid}/archives/${archiveId}.jpg`;
    const ref = firebase.storage().ref().child(path);
    await ref.put(blob, { contentType: "image/jpeg", customMetadata: { purpose: "patron-shoutout-archive" } });
    const url = await ref.getDownloadURL();
    return { url, path };
  }

  function bindShoutoutListActions(root) {
    root?.querySelectorAll(".modify-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => startShoutoutEdit(currentShoutouts[Number(btn.dataset.shoutoutIndex)]));
    });
    root?.querySelectorAll(".diagnose-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        showShoutoutDiagnostic(btn.dataset.shoutoutRef || "");
        runShoutoutDiagnostic();
      });
    });
    root?.querySelectorAll(".archive-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => archiveCompletedShoutout(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not archive this ShoutOut.");
      }));
    });
    root?.querySelectorAll(".save-shoutout-template-btn").forEach(btn => {
      btn.addEventListener("click", () => saveCompletedShoutoutTemplate(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not save this ShoutOut template.");
      }));
    });
    root?.querySelectorAll(".reuse-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => reuseCompletedShoutout(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not re-use this ShoutOut.");
      }));
    });
    root?.querySelectorAll(".continue-saved-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => continueSavedShoutout(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not continue this saved ShoutOut.");
      }));
    });
    root?.querySelectorAll(".save-pending-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => savePendingShoutoutAsDraft(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not save this ShoutOut.");
      }));
    });
    root?.querySelectorAll(".delete-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => deletePatronShoutout(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not delete this ShoutOut.");
      }));
    });
    root?.querySelectorAll(".preview-shoutout-btn").forEach(btn => {
      btn.addEventListener("click", () => previewPatronShoutout(btn.dataset.shoutoutId || "").catch(err => {
        setText("portalStatus", err.message || "Could not open preview.");
      }));
    });
  }

  function renderShoutoutQueueItem(x, index, mode) {
    const status = shoutoutStatus(x);
    const canModify = mode === "open" && x.editable !== false && (status === "pending" || status === "pending_approval" || status === "preview" || status === "unpaid" || status === "pending_payment");
    const archived = !!x.complianceArchived || mode === "archive";
    const paid = shoutoutPaid(x) ? tt("portal.paid", {}, "Paid") : tt("portal.unpaid", {}, "Unpaid");
    const canSaveTemplate = (mode === "completed" || mode === "archive") && shoutoutTemplateIsModifiable(x);
    const canReuse = mode === "completed" || mode === "archive";
    const canContinueSaved = mode === "saved";
    const canSavePending = mode === "open";
    const canDelete = mode === "open" || mode === "saved";
    const canPreview = mode === "completed" || mode === "archive" || mode === "saved" || mode === "open";
    const mediaThumb = String(x.mediaUrl || x.archivedMediaUrl || x.photoUrl || "").trim();
    const mediaBadge = shoutoutHasMedia(x) || mediaThumb
      ? ` - ${esc(tt("portal.hasMedia", {}, "Media"))}`
      : "";
    return `<div class="queue-item ${new URL(window.location.href).searchParams.get("ref") === x.referenceNumber ? "highlight-item" : ""}">
      ${mediaThumb && (mode === "archive" || mode === "completed") ? `<div class="archive-media-thumb"><img src="${esc(mediaThumb)}" alt="" loading="lazy"/></div>` : ""}
      <strong>${esc(x.mainText || "ShoutOut")}</strong>
      <p>${esc(x.locationName || x.clubName || "")} - ${esc(x.status || "pending")} - ${esc(paid)}${archived ? ` - ${esc(tt("portal.archived", {}, "Archived"))}` : ""}${mediaBadge}</p>
      <small>${esc(fmtDate(x.savedAt || x.submittedAt || x.paidAt || x.archivedAt))}${x.referenceNumber ? ` - Ref: ${esc(x.referenceNumber)}` : ""}${x.screenFormatId ? ` · ${esc(x.screenFormatLabel || x.screenFormatId)}` : ""}</small>
      <p class="queue-actions">
        ${canContinueSaved ? `<button class="buttonlike continue-saved-shoutout-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.continueSavedShoutout", {}, "Continue editing"))}</button>` : ""}
        ${canModify ? `<button class="buttonlike modify-shoutout-btn" type="button" data-shoutout-index="${index}">${esc(tt("portal.modifyShoutout", {}, tt("pp.so.modify", null, "Modify ShoutOut")))}</button>` : ""}
        ${canPreview ? `<button class="buttonlike preview-shoutout-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.previewShoutout", {}, "Preview"))}</button>` : ""}
        ${canReuse ? `<button class="buttonlike reuse-shoutout-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.reuseShoutout", {}, "Re-Use ShoutOut"))}</button>` : ""}
        ${canSavePending ? `<button class="buttonlike save-pending-shoutout-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.saveShoutout", {}, "Save"))}</button>` : ""}
        ${canDelete ? `<button class="buttonlike delete-shoutout-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.deleteShoutout", {}, "Delete"))}</button>` : ""}
        ${canSaveTemplate ? `<button class="buttonlike save-shoutout-template-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.saveAsTemplate", {}, "Save as my template"))}</button>` : ""}
        ${mode === "completed" && !archived ? `<button class="buttonlike archive-shoutout-btn" type="button" data-shoutout-id="${esc(x.id || "")}">${esc(tt("portal.archiveShoutout", {}, "Archive"))}</button>` : ""}
        ${mode === "open" ? `<button class="buttonlike diagnose-shoutout-btn" type="button" data-shoutout-ref="${esc(x.referenceNumber || x.id || "")}">${esc(tt("portal.diagnose", {}, "Diagnose"))}</button>` : ""}
      </p>
    </div>`;
  }

  function findPortalShoutout(shoutoutId) {
    return currentShoutouts.find(item => item.id === shoutoutId)
      || currentArchivedShoutouts.find(item => item.id === shoutoutId)
      || null;
  }

  async function previewPatronShoutout(shoutoutId) {
    const row = findPortalShoutout(shoutoutId);
    if (!row) throw new Error(tt("portal.shoutoutMissing", {}, "ShoutOut not found."));
    if (!window.FLOQRTemplatePreview?.openShoutout) {
      throw new Error(tt("portal.previewUnavailable", {}, "Preview module missing — hard refresh and try again."));
    }
    window.FLOQRTemplatePreview.openShoutout(row);
  }

  /** Tells the server who did this, so the evidence log has the sign-in. Never holds up the page. */
  function recordShoutoutStep(shoutoutId, action) {
    try { firebase.app().functions("us-central1").httpsCallable("stampShoutoutActorContext")({shoutoutId, action}).catch(() => {}); } catch (_e) {}
  }

  /**
   * Save pending → reusable Saved draft.
   * Unpaid: convert status to saved. Paid: copy a new saved draft (leave paid pending for club approval).
   */
  async function savePendingShoutoutAsDraft(shoutoutId) {
    const user = auth.currentUser;
    const row = findPortalShoutout(shoutoutId);
    if (!user || !row?.id) throw new Error(tt("portal.shoutoutMissing", {}, "ShoutOut not found."));
    if (!isPendingShoutout(row)) throw new Error(tt("portal.savePendingOnly", {}, "Only pending ShoutOuts can be saved as drafts here."));
    setText("portalStatus", tt("portal.savingShoutout", {}, "Saving ShoutOut…"));
    const paid = shoutoutPaid(row);
    if (!paid) {
      await db.collection("shoutouts").doc(row.id).set({
        status: "saved",
        draft: true,
        editable: true,
        savedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge: true});
      recordShoutoutStep(row.id, "saved");
    } else {
      const snap = shoutoutAuditSnapshot(row);
      const ref = await db.collection("shoutouts").add({
        ...snap,
        template: snap.template || "neon",
        mainText: snap.mainText || "ShoutOut",
        subText: snap.subText || "",
        screenFormatId: snap.screenFormatId || "led-96x48",
        maxMainCharacters: Number(row.maxMainCharacters || 45),
        maxSubCharacters: Number(row.maxSubCharacters || 20),
        lineCount: Number(row.lineCount || 3),
        maxCharactersPerLine: Number(row.maxCharactersPerLine || 15),
        clubLocationId: snap.clubLocationId || "",
        locationName: snap.locationName || "",
        clubName: snap.locationName || "",
        location: snap.clubLocationId || "",
        submittedByUid: user.uid,
        submittedBy: user.email || user.uid,
        status: "saved",
        draft: true,
        editable: true,
        paymentRequired: false,
        paymentStatus: "unpaid",
        amountCents: 0,
        sourceShoutoutId: row.id,
        sourceReferenceNumber: row.referenceNumber || "",
        savedAt: firebase.firestore.FieldValue.serverTimestamp(),
        submittedAt: firebase.firestore.FieldValue.serverTimestamp(),
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      recordShoutoutStep(ref.id, "saved");
      try {
        await db.collection("shoutoutAudit").add({
          shoutoutId: ref.id,
          action: "saved_from_pending",
          sourceShoutoutId: row.id,
          referenceNumber: snap.referenceNumber || "",
          ownerUid: user.uid,
          actorUid: user.uid,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } catch (_e) { /* audit optional */ }
    }
    setText("portalStatus", tt("portal.savedToDrafts", {}, "Saved. Open the Saved tab to reuse or delete this draft."));
    await loadPortal(user);
    showFeatureOrdersPane("foShoutoutsPane");
    showShoutoutPane("shoutoutSavedPane");
  }

  async function deletePatronShoutout(shoutoutId) {
    const user = auth.currentUser;
    const row = findPortalShoutout(shoutoutId);
    if (!user || !row?.id) throw new Error(tt("portal.shoutoutMissing", {}, "ShoutOut not found."));
    if (!(isPendingShoutout(row) || isSavedShoutout(row))) {
      throw new Error(tt("portal.deletePendingOrSavedOnly", {}, "Only pending or saved ShoutOuts can be deleted here."));
    }
    const paid = shoutoutPaid(row) && isPendingShoutout(row);
    const confirmMsg = paid
      ? tt("portal.deletePaidPendingConfirm", {}, "This ShoutOut is paid and waiting for club approval. Cancel it anyway?")
      : tt("portal.deleteShoutoutConfirm", {}, "Delete this ShoutOut? You can also Save a reusable draft first.");
    if (!window.confirm(confirmMsg)) return;
    setText("portalStatus", tt("portal.deletingShoutout", {}, "Deleting ShoutOut…"));
    await db.collection("shoutouts").doc(row.id).set({
      status: "cancelled",
      patronDeleted: true,
      editable: false,
      cancelledAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    recordShoutoutStep(row.id, "cancelled");
    try {
      await db.collection("shoutoutAudit").add({
        shoutoutId: row.id,
        action: "patron_deleted",
        referenceNumber: row.referenceNumber || "",
        ownerUid: user.uid,
        actorUid: user.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch (_e) { /* optional */ }
    setText("portalStatus", tt("portal.shoutoutDeleted", {}, "ShoutOut deleted."));
    await loadPortal(user);
  }

  // Design notes: .cursor/rules/design-notes-completed-shoutouts.mdc
  async function archiveCompletedShoutout(shoutoutId) {
    const user = auth.currentUser;
    const row = currentShoutouts.find(item => item.id === shoutoutId);
    if (!user || !row?.id) return;
    setText("portalStatus", tt("portal.archiving", {}, "Archiving ShoutOut…"));
    const archiveId = `${user.uid}__${row.id}`.replace(/[^\w.-]/g, "_").slice(0, 700);
    const archiveRef = db.collection("patronShoutoutArchives").doc(archiveId);
    const snapshot = shoutoutAuditSnapshot(row);
    let archivedMediaUrl = "";
    let mediaStoragePath = "";
    const sourceMedia = String(row.mediaUrl || row.photoUrl || row.imageUrl || row.backgroundUrl || "").trim();
    const mediaType = String(row.mediaType || "").toLowerCase();
    if (sourceMedia && !mediaType.startsWith("video")) {
      try {
        const blob = await compressImageToJpegBlob(sourceMedia);
        if (blob) {
          const uploaded = await uploadArchiveMediaBlob(user, archiveId, blob);
          archivedMediaUrl = uploaded.url || "";
          mediaStoragePath = uploaded.path || "";
        }
      } catch (err) {
        console.warn("archive media compression skipped", err?.message || err);
      }
    } else if (sourceMedia && mediaType.startsWith("video")) {
      // Keep original video URL reference; do not re-encode (expensive). Mark as linked.
      archivedMediaUrl = sourceMedia;
      snapshot.mediaArchiveMode = "original-video-link";
    }
    if (archivedMediaUrl) {
      snapshot.mediaUrl = archivedMediaUrl;
      snapshot.archivedMediaUrl = archivedMediaUrl;
      snapshot.originalMediaUrl = sourceMedia;
      snapshot.hasMedia = true;
    } else {
      snapshot.hasMedia = !!sourceMedia;
      snapshot.originalMediaUrl = sourceMedia;
    }
    // create-once (firestore.rules: no update/delete). Re-archive only flags the shoutout.
    const existing = await archiveRef.get();
    if (!existing.exists) {
      await archiveRef.set({
        ownerUid: user.uid,
        shoutoutId: row.id,
        retained: true,
        compressed: true,
        reason: "patron-compliance-archive",
        snapshot,
        mediaStoragePath,
        archivedMediaUrl,
        hasMedia: !!snapshot.hasMedia,
        archivedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
    if (!row._recoveredFromOrder && !row._fromArchive) {
      try {
        await db.collection("shoutouts").doc(row.id).set({
          complianceArchived: true,
          archivedAt: firebase.firestore.FieldValue.serverTimestamp(),
          archivedByUid: user.uid,
          archiveReason: "patron-compliance-archive",
          archivedMediaUrl: archivedMediaUrl || "",
          archiveId
        }, {merge: true});
      } catch (err) {
        console.warn("shoutout archive flag skipped", err?.message || err);
      }
    }
    setText("portalStatus", tt("portal.archivedMoved", {}, "Archived. Open the Archive tab to view the compressed copy."));
    await loadPortal(user);
    showShoutoutPane("shoutoutArchivePane");
  }

  function shoutoutResumeDraft(row = {}, { resumeMode = "reuse" } = {}) {
    return {
      mainText: row.mainText || "",
      subText: row.subText || "",
      template: row.template || row.templateId || "blackwhite",
      templateName: row.templateName || "",
      locationId: row.clubLocationId || row.location || "",
      locationName: row.locationName || row.clubName || "",
      screenFormatId: row.screenFormatId || "",
      mediaUrl: row.mediaUrl || row.archivedMediaUrl || row.originalMediaUrl || "",
      mediaType: row.mediaType || "",
      backgroundUrl: row.backgroundUrl || "",
      attribution: row.attribution || "",
      includeAttribution: !!row.includeAttribution || !!row.attribution,
      attributionChoice: row.attributionChoice || "",
      soccerNameSource: row.soccerNameSource || "",
      jerseyPatronName: row.jerseyPatronName || row.jerseyName || "",
      jerseyNumber: row.subText || row.jerseyNumber || "",
      jerseyTeamId: row.jerseyTeamId || "",
      jerseyTeamLabel: row.jerseyTeamLabel || row.jerseyPlateLabel || "",
      jerseyPrimary: row.jerseyPrimary || "",
      jerseySecondary: row.jerseySecondary || "",
      jerseyAccent: row.jerseyAccent || "",
      sport: row.sport || "",
      nflDualLayout: !!row.nflDualLayout,
      sourceShoutoutId: row.id || "",
      savedShoutoutId: resumeMode === "saved" ? (row.id || "") : "",
      referenceNumber: row.referenceNumber || "",
      resumeMode,
      openEditor: true,
      createdAt: Date.now()
    };
  }

  async function reuseCompletedShoutout(shoutoutId) {
    const user = auth.currentUser;
    const row = currentShoutouts.find(item => item.id === shoutoutId)
      || currentArchivedShoutouts.find(item => item.id === shoutoutId);
    if (!user || !row) return;
    const draft = shoutoutResumeDraft(row, { resumeMode: "reuse" });
    try {
      sessionStorage.setItem("FLOQR_REUSE_SHOUTOUT", JSON.stringify(draft));
    } catch (_e) {}
    const params = new URLSearchParams({ start: "shoutout", from: "portal-reuse" });
    if (draft.locationId) params.set("location", draft.locationId);
    if (draft.template) params.set("template", draft.template);
    window.location.href = `./?${params.toString()}`;
  }

  async function continueSavedShoutout(shoutoutId) {
    const user = auth.currentUser;
    const row = currentShoutouts.find(item => item.id === shoutoutId);
    if (!user || !row || !isSavedShoutout(row)) {
      setText("portalStatus", tt("portal.shoutoutMissing", {}, "ShoutOut not found."));
      return;
    }
    const draft = shoutoutResumeDraft(row, { resumeMode: "saved" });
    try {
      sessionStorage.setItem("FLOQR_REUSE_SHOUTOUT", JSON.stringify(draft));
    } catch (_e) {}
    const params = new URLSearchParams({ start: "shoutout", from: "portal-saved" });
    if (draft.locationId) params.set("location", draft.locationId);
    if (draft.template) params.set("template", draft.template);
    if (draft.savedShoutoutId) params.set("savedId", draft.savedShoutoutId);
    window.location.href = `./?${params.toString()}`;
  }

  async function saveCompletedShoutoutTemplate(shoutoutId) {
    const user = auth.currentUser;
    const row = currentShoutouts.find(item => item.id === shoutoutId)
      || currentArchivedShoutouts.find(item => item.id === shoutoutId);
    if (!user || !row) return;
    if (!shoutoutTemplateIsModifiable(row)) {
      setText("portalStatus", tt("portal.templateNotModifiable", {}, "This ShoutOut template background is not modifiable, so it cannot be saved as a personal template."));
      return;
    }
    const variants = window.FLOQRStudio
      ? await window.FLOQRStudio.loadPatronTemplateVariants({db, uid: user.uid})
      : {mine: []};
    const existing = (variants.mine || []).find(item => item.sourceShoutoutId === row.id);
    const baseTemplateId = row.template || row.templateId || "blackwhite";
    const templates = window.SHOUTOUT_TEMPLATES || {};
    const base = templates[baseTemplateId] || {};
    const payload = {
      ownerUid: user.uid,
      ownerDisplayName: user.displayName || user.email || "FLOQR Member",
      ownerRole: "patron",
      variantScope: "patron",
      sourceShoutoutId: row.id,
      sourceReferenceNumber: row.referenceNumber || "",
      baseTemplateId,
      baseTemplateName: row.templateName || base.name || baseTemplateId,
      variantName: String(row.mainText || "My ShoutOut").slice(0, 80),
      defaultMain: String(row.mainText || "").slice(0, 120),
      defaultSub: String(row.subText || "").slice(0, 40),
      backgroundType: row.backgroundUrl ? "image" : (row.backgroundGradient ? "gradient" : "color"),
      backgroundUrl: row.backgroundUrl || "",
      backgroundColor: row.backgroundColor || "",
      backgroundGradient: row.backgroundGradient || "",
      visibility: "private",
      isPublicProfileItem: false,
      status: "active",
      lockedBaseTemplate: true,
      IsModifiable: 1,
      allowedCustomization: ["background", "wording"],
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (existing?.id) {
      await db.collection("patronTemplateVariants").doc(existing.id).set(payload, {merge: true});
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection("patronTemplateVariants").add(payload);
    }
    setText("portalStatus", tt("portal.templateSaved", {}, "Saved to My ShoutOut Templates."));
    await renderTemplateVariantSettings(user, currentProfile || {});
  }

  function simpleRows(rows) {
    return `<div class="report-table">${rows.map(([k,v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }

  function genderLabel(value) {
    const map = {female:"pp.gender.female", male:"pp.gender.male", nonbinary:"ads.c.genderNonbinary", "self-described":"pp.gender.selfDescribed"};
    return map[value] ? tt(map[value], null, value) : (value || "");
  }

  function visibilityLabel(value) {
    const map = {followers:"pp.followersOnly", public:"pp.public", private:"pp.private"};
    return map[value] ? tt(map[value], null, value) : (value || "");
  }

  function languageLabel(code) {
    if (code === "auto") return tt("lang.autoDetect", {}, "Auto-detect");
    const native = window.FLOQRI18n?.meta?.(code)?.native;
    if (native) return native;
    return (LANGUAGE_LABELS[code] ? tt(`pp.lang.${code}`, null, LANGUAGE_LABELS[code]) : "") || code || tt("lang.notSelected", {}, "Not selected");
  }

  function publicProfileBio(profile = {}, template = PROFILE_TEMPLATES.patron) {
    const mode = profile.publicProfileLanguageMode || "preferred";
    if (mode === "english") {
      return profile.publicProfileBioEnglish || profile.bioEnglish || profile.publicProfileBioOriginal || profile.bio || templateHeadline(template);
    }
    return profile.publicProfileBioOriginal || profile.bio || templateHeadline(template);
  }

  function publicProfileLanguageLabel(profile = {}) {
    return (profile.publicProfileLanguageMode || "preferred") === "english"
      ? tt("pp.lang.en", null, "English")
      : languageLabel(profile.preferredLanguage);
  }

  function buildProfileTranslationState(originalBio, englishBio, preferredLanguage) {
    const language = preferredLanguage || "en";
    const isEnglish = language === "en" || !language;
    const finalEnglishBio = englishBio || (isEnglish ? originalBio : "");
    return {
      publicProfileBioOriginal: originalBio,
      publicProfileBioEnglish: finalEnglishBio,
      publicProfileOriginalLanguage: language,
      publicProfileTranslationStatus: finalEnglishBio
        ? "provided"
        : "ai-ready-not-live",
      publicProfileTranslationProviderMode: window.FLOQR_AI_ENABLED ? "firebase-ai-logic-ready" : "local-placeholder"
    };
  }

  function defaultLanguageSettings(profile = {}) {
    return {
      aiGrammarEnabled:!!profile.languageSettings?.aiGrammarEnabled,
      correctionMode:profile.languageSettings?.correctionMode || "approvalRequired",
      highlightSpellingErrors:profile.languageSettings?.highlightSpellingErrors !== false,
      highlightGrammarSuggestions:profile.languageSettings?.highlightGrammarSuggestions !== false,
      preferredLanguage:profile.languageSettings?.preferredLanguage || profile.preferredLanguage || defaultPreferredLanguage(profile) || "auto",
      tonePreference:profile.languageSettings?.tonePreference || "keepTone",
      emojiSkinTone:window.FLOQREmoji.fromProfile(profile),
      personalDictionary:Array.isArray(profile.languageSettings?.personalDictionary) ? profile.languageSettings.personalDictionary : [],
      personalCorrections:Array.isArray(profile.languageSettings?.personalCorrections) ? profile.languageSettings.personalCorrections : []
    };
  }

  function fillLanguageSettings(profile = {}) {
    currentLanguageSettings = defaultLanguageSettings(profile);
    const settings = currentLanguageSettings;
    if (byId("languageAiGrammarEnabled")) byId("languageAiGrammarEnabled").checked = !!settings.aiGrammarEnabled;
    const mode = settings.correctionMode || "approvalRequired";
    document.querySelectorAll("input[name='languageCorrectionMode']").forEach(input => {
      input.checked = input.value === mode;
    });
    if (byId("languageHighlightSpellingErrors")) byId("languageHighlightSpellingErrors").checked = !!settings.highlightSpellingErrors;
    if (byId("languageHighlightGrammarSuggestions")) byId("languageHighlightGrammarSuggestions").checked = !!settings.highlightGrammarSuggestions;
    if (byId("languagePreferredLanguage")) byId("languagePreferredLanguage").value = settings.preferredLanguage || "auto";
    if (byId("uiAppLanguage") && window.FLOQRI18n) {
      byId("uiAppLanguage").innerHTML = window.FLOQRI18n.languageOptionsHtml(window.FLOQRI18n.getLanguage() || "en");
      renderUiLanguagePreview();
    }
    if (byId("languageTonePreference")) byId("languageTonePreference").value = settings.tonePreference || "keepTone";
    if (byId("languageEmojiSkinTone")) byId("languageEmojiSkinTone").value = settings.emojiSkinTone || "yellow";
    if (byId("languagePersonalDictionary")) byId("languagePersonalDictionary").value = (settings.personalDictionary || []).join(", ");
    if (byId("languagePersonalCorrections")) byId("languagePersonalCorrections").value = formatPersonalCorrections(settings.personalCorrections || []);
    renderLanguageSettingsReport(settings);
    updateChatGrammarControls();
  }

  function selectedCorrectionMode() {
    return document.querySelector("input[name='languageCorrectionMode']:checked")?.value || "approvalRequired";
  }

  function collectLanguageSettings() {
    return {
      aiGrammarEnabled:!!byId("languageAiGrammarEnabled")?.checked,
      correctionMode:selectedCorrectionMode(),
      highlightSpellingErrors:!!byId("languageHighlightSpellingErrors")?.checked,
      highlightGrammarSuggestions:!!byId("languageHighlightGrammarSuggestions")?.checked,
      preferredLanguage:byId("languagePreferredLanguage")?.value || "auto",
      tonePreference:byId("languageTonePreference")?.value || "keepTone",
      emojiSkinTone:window.FLOQREmoji.set(byId("languageEmojiSkinTone")?.value),
      personalDictionary:splitCSV(byId("languagePersonalDictionary")?.value || "").slice(0, 120),
      personalCorrections:parsePersonalCorrections(byId("languagePersonalCorrections")?.value || "")
    };
  }

  function tt(key, vars, fallback) {
    try {
      const fn = window.FLOQRI18n?.t;
      if (typeof fn === "function") {
        const out = fn(key, vars || {});
        if (out && out !== key) return out;
      }
    } catch (_) {}
    return fallback != null ? fallback : key;
  }

  function correctionModeLabel(mode) {
    const map = {
      suggestionsOnly: "lang.suggestionsOnly",
      approvalRequired: "lang.approvalRequired",
      autoFixMinor: "lang.autoFixMinor"
    };
    return tt(map[mode] || "lang.approvalRequired", {}, mode || "approvalRequired");
  }

  function toneLabel(value) {
    const map = {
      keepTone: "lang.toneKeep",
      friendly: "lang.toneFriendly",
      professional: "lang.toneProfessional",
      flirty: "lang.toneFlirty",
      casual: "lang.toneCasual",
      formal: "lang.toneFormal"
    };
    return tt(map[value] || "lang.toneKeep", {}, value || "keepTone");
  }

  function emojiSkinLabel(value) {
    const map = {
      yellow: "lang.emojiYellow",
      light: "mm.toneLight",
      "medium-light": "mm.toneMediumLight",
      medium: "mm.toneMedium",
      "medium-dark": "mm.toneMediumDark",
      dark: "mm.toneDark"
    };
    return tt(map[value] || "lang.emojiYellow", {}, value || "yellow");
  }

  function renderLanguageSettingsReport(settings = currentLanguageSettings) {
    const report = byId("languageSettingsReport");
    if (!report) return;
    const words = (settings.personalDictionary || []).length;
    const fixes = (settings.personalCorrections || []).length;
    report.innerHTML = simpleRows([
      [tt("lang.aiGrammar", {}, "AI Grammar"), settings.aiGrammarEnabled ? tt("lang.enabled", {}, "Enabled") : tt("lang.disabled", {}, "Disabled")],
      [tt("lang.correctionMode", {}, "Correction Mode"), correctionModeLabel(settings.correctionMode)],
      [tt("lang.preferredGrammar", {}, "Preferred Language (grammar / bio)"), languageLabel(settings.preferredLanguage || "auto")],
      [tt("lang.tone", {}, "Tone Preference"), toneLabel(settings.tonePreference)],
      [tt("lang.emojiSkin", {}, "Emoji Skin Tone"), emojiSkinLabel(settings.emojiSkinTone)],
      [tt("lang.wordList", {}, "My Word List"), tt("lang.savedWords", {n: words}, `${words} saved words`)],
      [tt("lang.personalCorrections", {}, "My Personal Corrections"), tt("lang.savedFixes", {n: fixes}, `${fixes} saved typo fixes`)],
      [tt("lang.draftPrivacy", {}, "Draft Privacy"), tt("lang.draftPrivacyBody", {}, "Draft text is processed only when you request correction and is not indexed.")]
    ]);
  }

  async function addPersonalDictionaryWord(word = "") {
    const user = auth.currentUser;
    const clean = String(word || "").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    if (!user || !clean) return false;
    const existing = splitCSV(byId("languagePersonalDictionary")?.value || "").concat(currentLanguageSettings.personalDictionary || []);
    const seen = new Set();
    const personalDictionary = existing.concat(clean)
      .map(item => String(item || "").trim())
      .filter(Boolean)
      .filter(item => {
        const key = item.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 120);
    currentLanguageSettings = {...currentLanguageSettings, personalDictionary};
    if (byId("languagePersonalDictionary")) byId("languagePersonalDictionary").value = personalDictionary.join(", ");
    renderLanguageSettingsReport(currentLanguageSettings);
    await db.collection("users").doc(user.uid).set({
      languageSettings:{
        ...currentLanguageSettings,
        personalDictionary,
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }
    }, {merge:true});
    return true;
  }

  async function addPersonalCorrection(from = "", to = "") {
    const user = auth.currentUser;
    const cleanFrom = String(from || "").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    const cleanTo = String(to || "").trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, "");
    if (!user || !cleanFrom || !cleanTo || cleanFrom.toLowerCase() === cleanTo.toLowerCase()) return false;
    const existing = parsePersonalCorrections(byId("languagePersonalCorrections")?.value || "")
      .concat(currentLanguageSettings.personalCorrections || []);
    const map = new Map();
    existing.forEach(row => {
      if (row?.from && row?.to) map.set(String(row.from).toLowerCase(), {from:row.from, to:row.to});
    });
    map.set(cleanFrom.toLowerCase(), {from:cleanFrom, to:cleanTo});
    const personalCorrections = Array.from(map.values()).slice(0, 120);
    currentLanguageSettings = {...currentLanguageSettings, personalCorrections};
    if (byId("languagePersonalCorrections")) byId("languagePersonalCorrections").value = formatPersonalCorrections(personalCorrections);
    renderLanguageSettingsReport(currentLanguageSettings);
    await db.collection("users").doc(user.uid).set({
      languageSettings:{
        ...currentLanguageSettings,
        personalCorrections,
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }
    }, {merge:true});
    return true;
  }

  async function saveLanguageSettings() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Saving language settings...",
      wait:"We are saving your grammar and spelling preferences.",
      success:"Language settings saved",
      redirecting:"Language settings saved, returning to Language Settings.",
      returnTo:"Language Settings"
    }, async () => {
      const languageSettings = {
        ...collectLanguageSettings(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      };
      await db.collection("users").doc(user.uid).set({languageSettings}, {merge:true});
      currentLanguageSettings = {...languageSettings};
      renderLanguageSettingsReport(currentLanguageSettings);
      updateChatGrammarControls();
      setText("portalStatus", tt("pp.msg.langSaved", null, "Language settings saved."));
    });
  }

  function langSpan(i18n, code, text) {
    const span = document.createElement("bdi");
    span.lang = code;
    span.dir = i18n.meta(code)?.dir || "ltr";
    span.textContent = text;
    return span;
  }

  function renderUiLanguagePreview() {
    const i18n = window.FLOQRI18n;
    const btn = byId("saveUiAppLanguageBtn");
    const hint = byId("uiAppLanguagePreview");
    if (!i18n?.tIn || !btn) return;
    const current = i18n.getLanguage?.() || "en";
    const picked = i18n.normalizeCode?.(byId("uiAppLanguage")?.value) || current;
    const pickedSave = i18n.tIn(picked, "app.save");
    const englishSave = i18n.tIn("en", "app.save");
    const bilingual = picked !== current && picked !== "en";
    btn.replaceChildren(langSpan(i18n, picked, pickedSave));
    if (bilingual) btn.append(" (", langSpan(i18n, "en", englishSave), ")");
    btn.setAttribute("aria-label", bilingual ? `${pickedSave} (${englishSave})` : pickedSave);
    if (!hint) return;
    if (picked === current) {
      hint.replaceChildren();
      hint.classList.add("hidden");
      return;
    }
    const info = i18n.meta(picked) || {};
    const lines = [langSpan(i18n, picked, i18n.tIn(picked, "lang.switchHint", {native: info.native || picked}))];
    if (picked !== "en") {
      const english = document.createElement("small");
      english.append("(", langSpan(i18n, "en", i18n.tIn("en", "lang.switchHint", {native: info.label || picked})), ")");
      lines.push(english);
    }
    hint.replaceChildren(...lines);
    hint.classList.remove("hidden");
  }

  async function saveUiAppLanguage() {
    const code = byId("uiAppLanguage")?.value || "en";
    const status = byId("uiAppLanguageStatus");
    try {
      if (status) status.textContent = "…";
      await window.FLOQRI18n?.setLanguage?.(code, {persist: true, markPrompt: true});
      window.FLOQRI18n?.applyDom?.();
      window.FLOQRNav?.applyGlobalBack?.("floqrGlobalBack");
      renderUiLanguagePreview();
      const native = window.FLOQRI18n?.meta?.(code)?.native || code;
      if (status) status.textContent = window.FLOQRI18n?.t?.("lang.languageSaved", {native}) || `FloqR language set to ${native}.`;
    } catch (error) {
      if (status) status.textContent = error.message || String(error);
    }
  }

  function getApprovedRoles(profile = currentProfile) {
    const roles = new Set();
    const raw = [
      profile.memberLevel,
      profile.role,
      profile.approvedRole,
      ...(Array.isArray(profile.approvedRoles) ? profile.approvedRoles : []),
      ...(Array.isArray(profile.roles) ? profile.roles : [])
    ].filter(Boolean).map(x => String(x).toLowerCase());
    raw.forEach(x => {
      if (x.includes("master")) roles.add("masterAdmin");
      if (x.includes("club")) roles.add("clubAdmin");
      if (x.includes("promoter")) roles.add("promoter");
      if (x.includes("dj")) roles.add("dj");
      if (x.includes("waiter") || x.includes("waitress") || x.includes("bottle") || x.includes("hospitality")) roles.add("hospitality");
      if (x.includes("bus") || x.includes("security")) roles.add("busboyOrSecurity");
      if (x.includes("venue manager") || x.includes("venuemanager")) roles.add("venueManager");
    });
    if (!roles.size) roles.add("patron");
    return Array.from(roles);
  }

  function canSendDirectInbox(profile = currentProfile) {
    return getApprovedRoles(profile).some(role => ["masterAdmin","clubAdmin","promoter","dj","hospitality","busboyOrSecurity","venueManager"].includes(role));
  }

  function normalizeSearchText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/^@+/, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function contextualTextMatch(query, value) {
    const tokens = normalizeSearchText(String(query || "").replace(/^@+/, ""))
      .split(/\s+/)
      .filter(Boolean)
      .map(token => token.replace(/^@+/, ""));
    const haystack = normalizeSearchText(value);
    return !tokens.length || tokens.every(token => haystack.includes(token));
  }

  function recipientText(recipient = {}) {
    const parts = [
      recipient.label, recipient.displayName, recipient.username, recipient.floqrHandle,
      recipient.roleLabel, recipient.locationName, recipient.clubLocationId
      // Full emails stay out of display; Club Admin local-parts are searchable aliases only.
    ];
    if (recipient.recipientType === "club_admin") {
      (recipient.supportEmails || []).forEach(email => {
        const local = String(email || "").split("@")[0].trim();
        if (local) parts.push(local.replace(/[._+-]+/g, " "));
      });
      parts.push("club admin", "support", "admin");
    }
    return parts.join(" ");
  }

  function recipientPublicSubtitle(recipient = {}) {
    const handle = String(recipient.floqrHandle || recipient.username || "").replace(/^@+/, "");
    if (handle) return `@${handle}`;
    if (recipient.locationName) return recipient.locationName;
    if (recipient.recipientType === "club_admin") return "Club support contact";
    if (recipient.recipientType === "club_csr") return "Customer service";
    return "";
  }

  function supportRecipientLabel(recipient = {}) {
    const role = recipient.roleLabel || "Internal Recipient";
    const location = recipient.locationName ? ` - ${recipient.locationName}` : "";
    const name = recipient.label || recipient.displayName || recipient.username || "Recipient";
    return `${name} (${role}${location})`;
  }

  function buildMessageRecipients(user, users = [], designations = []) {
    const canDirect = canSendDirectInbox(currentProfile);
    const byKey = new Map();
    const add = item => {
      const key = item.uid || item.email || item.label;
      if (!key || key === user.uid || item.email === user.email) return;
      byKey.set(key, item);
    };

    // One Club Admin row in the UI (not one card per support mailbox).
    const adminEmails = (window.SHOUTOUT_ADMIN_EMAILS || []).map(email => String(email || "").trim().toLowerCase()).filter(Boolean);
    if (adminEmails.length) {
      add({
        uid: "",
        email: adminEmails[0],
        label: "Club Admin",
        displayName: "Club Admin",
        roleLabel: "Club Admin",
        recipientType: "club_admin",
        // Keep emails for routing only; never surface in patron UI.
        supportEmails: adminEmails
      });
    }

    designations.filter(x => x.isCSR !== false).forEach(item => add({
      uid: item.workerUid || "",
      email: item.workerEmail || "",
      label: item.workerName || item.workerUsername || "Customer Service Representative",
      username: item.workerUsername || "",
      floqrHandle: item.workerFloqrHandle || item.workerUsername || "",
      roleLabel: "Customer Service Representative",
      recipientType: "club_csr",
      clubLocationId: item.clubLocationId || "",
      locationName: item.clubLocationName || item.clubLocationId || ""
    }));

    if (canDirect) {
      users.forEach(profile => add({
        uid: profile.uid || profile.id || "",
        email: profile.email || "",
        label: profile.displayName || profile.fullName || profile.username || profile.floqrHandle || "Member",
        username: profile.username || "",
        floqrHandle: profile.floqrHandle || profile.username || "",
        roleLabel: getApprovedRoles(profile).map(x => ROLE_LABELS[x] || x).join(", ") || "Member",
        recipientType: "member"
      }));
    }

    return Array.from(byKey.values()).sort((a,b) => supportRecipientLabel(a).localeCompare(supportRecipientLabel(b)));
  }

  function isInboxPanelActive() {
    return !!byId("portalMessages")?.classList.contains("active");
  }

  function syncInboxComposeChrome() {
    const onInbox = isInboxPanelActive();
    const compose = byId("portalCompose");
    const fab = byId("inboxNewMessageFab");
    if (compose) {
      compose.classList.toggle("hidden", !inboxComposeOpen);
      compose.hidden = !inboxComposeOpen;
      compose.setAttribute("aria-hidden", inboxComposeOpen ? "false" : "true");
    }
    if (fab) {
      const showFab = onInbox && !inboxComposeOpen;
      fab.classList.toggle("hidden", !showFab);
      fab.hidden = !showFab;
      fab.setAttribute("aria-hidden", showFab ? "false" : "true");
    }
  }

  function openInboxCompose() {
    inboxComposeOpen = true;
    syncInboxComposeChrome();
    const user = auth.currentUser;
    if (user) ensureMessageRecipients(user).catch(() => {});
    renderRecipientSearchResults();
    byId("composeRecipientSearch")?.focus();
    byId("portalCompose")?.scrollIntoView?.({behavior: "smooth", block: "nearest"});
  }

  function closeInboxCompose({clear = false} = {}) {
    inboxComposeOpen = false;
    if (clear) {
      ["composeRecipientUid", "composeRecipientEmail", "composeRecipientLabel", "composeRecipientSearch", "composeSubject", "composeBody"]
        .forEach(id => { if (byId(id)) byId(id).value = ""; });
      renderRecipientSearchResults({selected: true});
    }
    syncInboxComposeChrome();
  }

  async function loadCsrDesignations(user) {
    const groups = await Promise.all([
      queryCollectionSafe("clubEmployeeDesignations", "workerUid", user.uid, 100),
      queryCollectionSafe("clubEmployeeDesignations", "uid", user.uid, 100),
      queryCollectionSafe("clubEmployeeDesignations", "isCSR", true, 300)
    ]);
    return [...new Map(groups.flat().map(row => [row.id, row])).values()];
  }

  function ensureMessageRecipients(user) {
    if (!user) return Promise.resolve([]);
    if (messageRecipientsReady && messageRecipients.length) return Promise.resolve(messageRecipients);
    if (messageRecipientsPromise) return messageRecipientsPromise;
    messageRecipientsLoading = true;
    renderRecipientSearchResults();
    messageRecipientsPromise = (async () => {
      // Seed Club Admin + CSR immediately so typeahead works before the full contacts scan.
      const employeeDesignations = await loadCsrDesignations(user);
      currentPortalDesignations = employeeDesignations;
      messageRecipients = buildMessageRecipients(user, currentPortalUsers, employeeDesignations.filter(x => x.isCSR !== false));
      renderRecipientSearchResults();
      const allUsers = await (window.FLOQRPeople?.listSafe("contacts") || Promise.resolve([]));
      currentPortalUsers = allUsers;
      messageRecipients = buildMessageRecipients(user, allUsers, employeeDesignations.filter(x => x.isCSR !== false));
      messageRecipientsReady = true;
      messageRecipientsLoading = false;
      renderRecipientSearchResults();
      return messageRecipients;
    })().catch(error => {
      messageRecipientsLoading = false;
      messageRecipientsPromise = null;
      console.warn("Recipient directory", error?.message || error);
      renderRecipientSearchResults();
      return messageRecipients;
    });
    return messageRecipientsPromise;
  }

  function selectMessageRecipient(recipient) {
    byId("composeRecipientUid").value = recipient.uid || "";
    byId("composeRecipientEmail").value = recipient.email || "";
    byId("composeRecipientLabel").value = supportRecipientLabel(recipient);
    byId("composeRecipientSearch").value = supportRecipientLabel(recipient);
    renderRecipientSearchResults({selected: true});
  }

  function renderRecipientSearchResults(opts = {}) {
    const wrap = byId("recipientSearchResults");
    if (!wrap) return;
    const query = String(byId("composeRecipientSearch")?.value || "").trim();
    const selectedUid = byId("composeRecipientUid")?.value || "";
    const selectedEmail = byId("composeRecipientEmail")?.value || "";
    const selectedLabel = String(byId("composeRecipientLabel")?.value || "").trim();
    const hasSelection = !!(selectedUid || selectedEmail);
    const hint = window.FLOQRI18n?.t?.("inbox.recipientHint");
    const hintText = hint && hint !== "inbox.recipientHint"
      ? hint
      : "Start typing a name or @username to find a recipient.";
    const noMatch = window.FLOQRI18n?.t?.("inbox.recipientNoMatch");
    const noMatchText = noMatch && noMatch !== "inbox.recipientNoMatch"
      ? noMatch
      : "No allowed recipients matched this search.";
    const loading = window.FLOQRI18n?.t?.("inbox.recipientLoading");
    const loadingText = loading && loading !== "inbox.recipientLoading"
      ? loading
      : "Looking up recipients…";

    // Autocomplete only — never dump the full eligible directory when the field is empty.
    if (opts.selected || (hasSelection && query === selectedLabel)) {
      wrap.innerHTML = "";
      wrap.classList.remove("is-open");
      wrap.hidden = true;
      return;
    }
    if (normalizeSearchText(query).length < 2) {
      wrap.innerHTML = hasSelection ? "" : `<p class="sub small recipient-search-hint">${esc(hintText)}</p>`;
      wrap.classList.toggle("is-open", !hasSelection);
      wrap.hidden = !!hasSelection;
      return;
    }

    const rows = messageRecipients
      .filter(x => contextualTextMatch(query, recipientText(x)))
      .slice(0, 8);
    wrap.hidden = false;
    wrap.classList.add("is-open");
    if (!rows.length && messageRecipientsLoading) {
      wrap.innerHTML = `<p class="sub small recipient-search-hint">${esc(loadingText)}</p>`;
      return;
    }
    wrap.innerHTML = rows.length ? rows.map((item, index) => {
      const subtitle = recipientPublicSubtitle(item);
      const selected = (item.uid && item.uid === selectedUid) || (item.email && item.email === selectedEmail);
      return `<button type="button" class="${selected ? "selected" : ""}" data-recipient-index="${index}">
      <strong>${esc(item.label || item.displayName || "Recipient")}</strong>
      ${subtitle ? `<span>${esc(subtitle)}</span>` : ""}
      <small>${esc(item.roleLabel || "Internal Recipient")}${item.locationName ? ` - ${esc(item.locationName)}` : ""}</small>
    </button>`;
    }).join("") : `<p class="sub small recipient-search-hint">${esc(noMatchText)}</p>`;
    wrap.querySelectorAll("button[data-recipient-index]").forEach(btn => {
      btn.addEventListener("click", () => selectMessageRecipient(rows[Number(btn.dataset.recipientIndex)]));
    });
  }

  function fillProfileForm(profile, user) {
    byId("editFirstName").value = profile.firstName || "";
    byId("editLastName").value = profile.lastName || "";
    byId("editDisplayName").value = profile.displayName || user.displayName || "";
    byId("editFloqrHandle").value = window.FLOQRIdentity?.floqrHandleFromProfile?.(profile) || "";
    editGeoCtl?.fill?.({
      country: profile.countryCode || profile.country || "",
      countryCode: profile.countryCode || "",
      region: profile.regionCode || profile.region || profile.taxiRegion || "",
      regionCode: profile.regionCode || profile.taxiRegionCode || "",
      phone: profile.phone || user.phoneNumber || ""
    });
    // Filled only with a confirmed country, so choosing one here is the confirmation.
    window.FLOQRGeoCatalog?.fillCountrySelect?.(byId("editResidence"), window.FLOQRResidence?.confirmed?.(profile));
    if (byId("editTaxiPickupAddress")) byId("editTaxiPickupAddress").value = profile.taxiPickupAddress || profile.pickupAddress || "";
    byId("editLanguage").value = profile.preferredLanguage || defaultPreferredLanguage(profile) || "";
    byId("editGender").value = profile.gender || "";
    editHeightCtl?.fill?.({
      unit: profile.heightUnit,
      value: profile.height || "",
      locale: {country: profile.country || "", ...profileLocaleHint}
    });
    if (!editHeightCtl) {
      byId("editHeight").value = profile.height || "";
      if (byId("editHeightUnit")) {
        const unit = window.FLOQRProfileLocale?.normalizeHeightUnit?.(profile.heightUnit) || preferredHeightUnit(profile.country || "");
        byId("editHeightUnit").value = unit;
        byId("editHeightUnit").dataset.prevUnit = unit;
        if (profile.heightUnit) byId("editHeightUnit").dataset.userSelected = "true";
      }
    }
    editPickupCtl?.fill?.(window.FLOQRProfileLocale?.pickupFromProfile?.(profile) || {});
    applyEditHeightUnit();
    if (byId("editBirthMonth")) byId("editBirthMonth").value = profile.birthMonth || "";
    if (byId("editBirthDay")) byId("editBirthDay").value = profile.birthDay || "";
    byId("editInstagram").value = profile.instagramHandle || "";
    byId("editX").value = profile.xHandle || "";
    const accountType = String(profile.accountType || "").toLowerCase() === "business"
      || profile.IsBusinessAccount === 1
      || profile.IsBusinessAccount === true
      ? "business"
      : "personal";
    if (byId("editAccountType")) byId("editAccountType").value = accountType;
    if (byId("editBusinessName")) byId("editBusinessName").value = profile.businessName || "";
    byId("editBusinessNameWrap")?.classList.toggle("hidden", accountType !== "business");
    byId("editProfileType").value = profile.publicProfileType || "patron";
    byId("editProfileVisibility").value = profile.publicProfileVisibility || "followers";
    byId("editPublicProfileLanguageMode").value = profile.publicProfileLanguageMode || "preferred";
    byId("editMusicInterests").value = joinCSV(profile.musicInterests || profile.favoriteGenres);
    byId("editTravelInterests").value = joinCSV(priorTravelsOf(profile));
    if (byId("editFutureTravel")) byId("editFutureTravel").value = joinCSV(futureTravelsOf(profile));
    byId("editHobbies").value = joinCSV(profile.hobbies || profile.generalHobbies);
    byId("editFoodChoices").value = joinCSV(profile.foodChoices) || "Sushi, Tapas, Steakhouse";
    byId("editFavoriteBeverages").value = joinCSV(profile.favoriteBeverages) || "Champagne, Tequila, Mocktails";
    byId("editNightlifeStyle").value = profile.nightlifeStyle || joinCSV(profile.nightlifeInterests);
    byId("editLookingToMeet").value = profile.lookingToMeet || "";
    byId("editBio").value = profile.publicProfileBioOriginal || profile.bio || "";
    byId("editBioEnglish").value = profile.publicProfileBioEnglish || profile.bioEnglish || "";
    if (byId("editCommerceEnabled")) byId("editCommerceEnabled").checked = !!profile.commerceEnabled;
    if (byId("editCommerceStoreName")) byId("editCommerceStoreName").value = profile.commerceStoreName || `${profile.displayName || user.displayName || "My"} BartR shop`;
    if (byId("editCommerceContact")) byId("editCommerceContact").value = profile.commerceContact || profile.email || user.email || "";
    if (byId("editCommerceRefundPolicy")) byId("editCommerceRefundPolicy").value = profile.commerceRefundPolicy || "";
    byId("privacyMarketing").checked = !!profile.marketingConsent;
    MARKETING_CHOICES.forEach(([id, field]) => { if (byId(id)) byId(id).checked = profile.marketingConsent === true && profile[field] === true; });
    const privacyShown = window.FLOQRResidence?.privacyDefaults?.(profile) || {};
    byId("privacyAnalytics").checked = !!privacyShown.analytics;
    byId("privacySharing").checked = !!privacyShown.sharing;
    if (byId("privacyDoNotSell")) byId("privacyDoNotSell").checked = !!profile.doNotSellOrShare;
    // s3.5.025: the switch counts only when it was ticked under the "shown to everyone in the chat" wording (botDeeChatShared)
    if (byId("privacyBotDeeChat")) byId("privacyBotDeeChat").checked = profile.botDeeChatContext === true && profile.botDeeChatShared === true;
    const gpcNotice = byId("privacyGpcNotice");
    if (gpcNotice) {
      const gpcOn = !!window.FLOQRPrivacyPrefs?.detectGpc?.();
      gpcNotice.classList.toggle("hidden", !gpcOn);
    }
    try {
      window.FLOQRConsentMode?.updateFromPrefs?.(profile);
    } catch (_) { /* ignore */ }
    if (byId("privacyBirthdayNotifyOthers")) byId("privacyBirthdayNotifyOthers").checked = !!profile.birthdayNotifyOthers;
    if (byId("privacyBirthdayNotificationScope")) byId("privacyBirthdayNotificationScope").value = profile.birthdayNotificationScope || "none";
    if (byId("privacyNotifyEmail")) byId("privacyNotifyEmail").checked = notifyFlagOn(profile.notifyEmail ?? profile.emailNotifications, true);
    if (byId("privacyNotifySms")) byId("privacyNotifySms").checked = notifyFlagOn(profile.notifySms ?? profile.smsNotifications, true);
    renderPrivacyDatapoints(profile);
    fillLanguageSettings(profile);
  }

  function connectStatusMessage(result = {}) {
    if (result.transfersReady) {
      const mode = result.livemode ? tt("pp.stripe.live", null, "live mode") : tt("pp.stripe.test", null, "test mode");
      return tt("pp.stripe.ready", {mode}, `Stripe payouts are ready (${mode}).`);
    }
    if (!result.connected || result.capabilityStatus === "not-started") return tt("pp.stripe.notStarted", null, "Stripe payout onboarding has not started.");
    const due = Number(result.requirementsDue || 0);
    const capability = tt("pp.stripe.capability", {status:result.capabilityStatus || tt("pp.stripe.pending", null, "pending")}, `Stripe transfer capability: ${result.capabilityStatus || "pending"}.`);
    if (!due) return capability;
    return `${capability} ${due === 1 ? tt("pp.stripe.reqOne", null, "1 requirement needs attention.") : tt("pp.stripe.reqMany", {n:due}, `${due} requirements need attention.`)}`;
  }

  let lastMemberConnectResult = null;

  function paintMemberConnectStatus(result) {
    const statusEl = byId("memberStripeConnectStatus");
    const button = byId("memberStripeConnectBtn");
    if (!result) {
      if (statusEl && !statusEl.dataset.dynamic) statusEl.textContent = tt("pp.stripe.checking", null, "Checking payout onboarding status…");
      if (button) button.textContent = tt("pp.stripe.start", null, "Start Stripe payout onboarding");
      return;
    }
    if (statusEl) { statusEl.dataset.dynamic = "1"; statusEl.textContent = connectStatusMessage(result); }
    if (button) button.textContent = result.connected ? tt("pp.stripe.continue", null, "Continue / manage Stripe onboarding") : tt("pp.stripe.start", null, "Start Stripe payout onboarding");
  }

  async function refreshMemberConnectStatus() {
    const statusEl = byId("memberStripeConnectStatus");
    const button = byId("memberStripeConnectBtn");
    try {
      if (!window.FLOQRPayments?.getConnectStatus) throw new Error("Stripe Connect controls are not loaded.");
      const result = await window.FLOQRPayments.getConnectStatus({
        entityType:"member",
        entityId:auth.currentUser?.uid || "",
        status:value => { if (statusEl) statusEl.textContent = value; }
      });
      lastMemberConnectResult = result;
      paintMemberConnectStatus(result);
      return result;
    } catch (error) {
      if (statusEl) statusEl.textContent = error?.message || String(error);
      return null;
    }
  }

  async function startMemberConnectOnboarding() {
    const statusEl = byId("memberStripeConnectStatus");
    try {
      await window.FLOQRPayments.startConnectOnboarding({
        entityType:"member",
        entityId:auth.currentUser?.uid || "",
        status:value => { if (statusEl) statusEl.textContent = value; }
      });
    } catch (error) {
      if (statusEl) statusEl.textContent = error?.message || String(error);
    }
  }

  async function handleMemberConnectReturn() {
    const result = await refreshMemberConnectStatus();
    const state = new URL(window.location.href).searchParams.get("connect") || "";
    if (state === "refresh" && !memberConnectRefreshHandled) {
      memberConnectRefreshHandled = true;
      await startMemberConnectOnboarding();
    }
    return result;
  }

  function publicMinglDatapoints(profile = {}) {
    if (Array.isArray(profile.publicMinglDatapoints)) return profile.publicMinglDatapoints;
    return PUBLIC_MINGL_DATAPOINTS.map(point => point.key);
  }

  function renderPrivacyDatapoints(profile = {}) {
    const wrap = byId("privacyDatapointChoices");
    if (!wrap) return;
    const selected = new Set(publicMinglDatapoints(profile));
    wrap.innerHTML = PUBLIC_MINGL_DATAPOINTS.map(point => `<label>
      <input class="privacy-datapoint" type="checkbox" value="${esc(point.key)}" ${selected.has(point.key) ? "checked" : ""}/>
      <span>${esc(tt(`pp.dp.${point.key}`, null, point.label))}</span>
    </label>`).join("");
  }

  function selectedPrivacyDatapoints() {
    return Array.from(document.querySelectorAll(".privacy-datapoint"))
      .filter(input => input.checked)
      .map(input => input.value);
  }

  function renderMinglFriendSettings(allUsers = []) {
    const wrap = byId("minglFriendManagementReport");
    if (!wrap) return;
    const settings = currentProfile.minglFriendSettings || {};
    const userByUid = new Map((allUsers || []).map(profile => [profile.uid || profile.id, profile]));
    currentMinglFriendRows = (currentMinglConnections || [])
      .filter(connection => String(connection.status || "").toLowerCase() === "mutual")
      .map(connection => {
        const uid = (connection.participants || []).find(item => item !== auth.currentUser?.uid) || connection.requestedBy || connection.requestedTo || "";
        const profile = userByUid.get(uid) || connection.userSummaries?.[uid] || {};
        return {uid, profile, settings:settings[uid] || {}};
      })
      .filter(row => row.uid && !currentBlockedUids.has(row.uid));
    const query = String(byId("minglFriendSearchInput")?.value || "").trim().toLowerCase();
    const rows = currentMinglFriendRows.filter(row => {
      const haystack = `${row.profile.displayName || ""} ${row.profile.username || ""} ${row.profile.email || ""}`.toLowerCase();
      return !query || haystack.includes(query);
    });
    wrap.innerHTML = rows.length ? rows.map(row => {
      const name = row.profile.displayName || row.profile.username || row.profile.email || "Mingl Friend";
      return `<div class="queue-item mingl-friend-settings-row" data-friend-uid="${esc(row.uid)}">
        <strong>${esc(name)}</strong>
        <small>${esc(row.profile.username ? `@${row.profile.username}` : row.profile.email || "Mutual Mingl friend")}</small>
        <label><input type="checkbox" data-friend-setting="closeFriend" ${row.settings.closeFriend ? "checked" : ""}/> Close friend</label>
        <label><input type="checkbox" data-friend-setting="excludeViewing" ${row.settings.excludeViewing ? "checked" : ""}/> Exclude from viewing</label>
        <label><input type="checkbox" data-friend-setting="excludeContacting" ${row.settings.excludeContacting ? "checked" : ""}/> Exclude from contacting</label>
        <label><input type="checkbox" data-friend-setting="onlyDisappearingMessages" ${row.settings.onlyDisappearingMessages ? "checked" : ""}/> Only send disappearing messages</label>
        <p class="queue-actions"><button type="button" class="ghost unmingl-friend-btn" data-friend-uid="${esc(row.uid)}">UnMingl (block)</button></p>
      </div>`;
    }).join("") : `<p class="sub">${esc(tt("pp.mingl.noFriends", null, "No mutual Mingl friends matched this search yet."))}</p>`;
    document.querySelectorAll(".unmingl-friend-btn").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        unMinglFriend(btn.dataset.friendUid || "");
      });
    });
    renderBlockedList(allUsers);
  }

  function renderBlockedList(allUsers = []) {
    const wrap = byId("minglBlockedReport");
    if (!wrap) return;
    const userByUid = new Map((allUsers || []).map(profile => [profile.uid || profile.id, profile]));
    const selfUid = auth.currentUser?.uid || "";
    const rows = (currentUserBlocks || []).filter(block => block.active !== false && block.blockedBy === selfUid);
    wrap.innerHTML = rows.length ? rows.map(block => {
      const uid = block.blockedUid || (block.participants || []).find(x => x !== selfUid) || "";
      const profile = userByUid.get(uid) || block.userSummaries?.[uid] || {};
      const name = profile.displayName || profile.username || uid || "Blocked patron";
      return `<div class="queue-item">
        <strong>${esc(name)}</strong>
        <small>Blocked from public profile, services, Mingl Chat, and Mingl Gist</small>
        <p class="queue-actions"><button type="button" class="buttonlike unblock-mingl-btn" data-friend-uid="${esc(uid)}">Unblock</button></p>
      </div>`;
    }).join("") : `<p class="sub">${esc(tt("pp.mingl.noBlocks", null, "No UnMingl blocks yet."))}</p>`;
    document.querySelectorAll(".unblock-mingl-btn").forEach(btn => {
      btn.addEventListener("click", () => unblockMinglFriend(btn.dataset.friendUid || ""));
    });
  }

  async function refreshBlocks(user) {
    if (!window.FLOQRBlocks?.loadActiveBlocks || !user) {
      currentUserBlocks = [];
      currentBlockedUids = new Set();
      return;
    }
    currentUserBlocks = await window.FLOQRBlocks.loadActiveBlocks(db, user.uid);
    currentBlockedUids = window.FLOQRBlocks.blockedUidSet(currentUserBlocks, user.uid);
  }

  async function unMinglFriend(friendUid) {
    const user = auth.currentUser;
    if (!user || !friendUid || !window.FLOQRBlocks?.unMinglBlock) return;
    const profile = currentPortalUsers.find(x => (x.uid || x.id) === friendUid) || {};
    if (!window.confirm(`UnMingl ${profile.displayName || profile.username || "this patron"}? They will lose access to your public profile, public services, Mingl Chat, and Mingl Gist.`)) return;
    return actionFeedback({
      starting:"Applying UnMingl block…",
      wait:"Closing Mingl Chat and blocking public access.",
      success:"UnMingl applied",
      redirecting:"Block is active. Returning to Manage Mingl Friends.",
      returnTo:"Manage Mingl Friends"
    }, async () => {
      await window.FLOQRBlocks.unMinglBlock(db, {
        blockerUid: user.uid,
        blockedUid: friendUid,
        blockerProfile: currentProfile,
        blockedProfile: profile,
        reason: "unmingl"
      });
      await refreshBlocks(user);
      currentMinglConnections = currentMinglConnections.map(conn => {
        const other = (conn.participants || []).find(uid => uid !== user.uid);
        return other === friendUid ? {...conn, status: "blocked"} : conn;
      });
      renderMinglFriendSettings(currentPortalUsers);
      renderPortalMinglRequests(currentMinglConnections, user);
      setText("portalStatus", tt("pp.msg.unminglApplied", null, "UnMingl applied. Public profile, services, Mingl Chat, and Mingl Gist are blocked for that patron."));
    });
  }

  async function unblockMinglFriend(friendUid) {
    const user = auth.currentUser;
    if (!user || !friendUid || !window.FLOQRBlocks?.unblockUser) return;
    return actionFeedback({
      starting:"Removing UnMingl block…",
      wait:"Restoring discovery eligibility (a new Let's Mingl is still required for chat).",
      success:"UnMingl block removed",
      redirecting:"Returning to Manage Mingl Friends.",
      returnTo:"Manage Mingl Friends"
    }, async () => {
      await window.FLOQRBlocks.unblockUser(db, {blockerUid: user.uid, blockedUid: friendUid});
      await refreshBlocks(user);
      renderMinglFriendSettings(currentPortalUsers);
      setText("portalStatus", tt("pp.msg.unblockSaved", null, "Unblock saved. They still need a new Let's Mingl before Mingl Chat reopens."));
    });
  }

  async function saveMinglFriendSettings() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Saving Mingl friend settings…",
      wait:"FLOQR is applying your viewing, contact and disappearing-message preferences.",
      success:"Mingl friend settings saved",
      redirecting:"Your Mingl friend preferences are now active.",
      returnTo:"Manage Mingl Friends"
    }, async () => {
    const next = {...(currentProfile.minglFriendSettings || {})};
    document.querySelectorAll(".mingl-friend-settings-row").forEach(row => {
      const uid = row.dataset.friendUid;
      if (!uid) return;
      next[uid] = {
        closeFriend:!!row.querySelector("[data-friend-setting='closeFriend']")?.checked,
        excludeViewing:!!row.querySelector("[data-friend-setting='excludeViewing']")?.checked,
        excludeContacting:!!row.querySelector("[data-friend-setting='excludeContacting']")?.checked,
        onlyDisappearingMessages:!!row.querySelector("[data-friend-setting='onlyDisappearingMessages']")?.checked,
        updatedAt:new Date().toISOString()
      };
    });
    await db.collection("users").doc(user.uid).set({
      minglFriendSettings:next,
      minglFriendSettingsUpdatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    currentProfile.minglFriendSettings = next;
    setText("portalStatus", tt("pp.msg.friendsSaved", null, "Mingl friend settings saved."));
    });
  }

  async function saveProfile() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Saving profile...",
      wait:"We are saving your profile. Please wait a few seconds.",
      success:"Profile saved",
      redirecting:"Profile save succeeded, redirecting back to My Profile.",
      returnTo:"My Profile"
    }, async () => {
    const preferredLanguage = byId("editLanguage").value;
    const originalBio = byId("editBio").value.trim();
    const englishBio = byId("editBioEnglish").value.trim();
    const translationState = buildProfileTranslationState(originalBio, englishBio, preferredLanguage);
    const floqrHandle = window.FLOQRIdentity?.normalizeFloqrHandle?.(byId("editFloqrHandle").value) || "";
    if (floqrHandle && !window.FLOQRIdentity?.isValidFloqrHandle?.(floqrHandle)) {
      setText("portalStatus", tt("pp.msg.invalidHandle", null, "Please enter a valid FloqR / Mingl handle."));
      return;
    }
    const username = window.FLOQRIdentity?.normalizeFloqrHandle?.(byId("editFloqrHandle").value, {requireAt:false}) || "";
    const heightCheck = editHeightCtl?.validate?.(false) || window.FLOQRProfileLocale?.validateHeight?.(
      byId("editHeight")?.value || "",
      byId("editHeightUnit")?.value || preferredHeightUnit(byId("editCountry").value)
    );
    if (heightCheck && !heightCheck.ok && !heightCheck.empty) {
      setText("portalStatus", heightCheck.error);
      return;
    }
    const pickupCheck = editPickupCtl?.validate?.(false);
    if (pickupCheck && !pickupCheck.ok) {
      setText("portalStatus", pickupCheck.error);
      return;
    }
    const phoneCheck = editGeoCtl?.validateMobile?.({required: true})
      || window.FLOQRGeoCatalog?.validateMobile?.(
        byId("editCountry")?.value,
        byId("editPhoneNational")?.value,
        {required: true}
      );
    if (phoneCheck && !phoneCheck.ok) {
      setText("portalStatus", phoneCheck.error || (window.FLOQRI18n?.t?.("profile.phone.required") || "Mobile is required. Enter your mobile number in international format."));
      const hint = byId("editPhoneHint");
      if (hint) {
        hint.textContent = phoneCheck.error || hint.textContent;
        hint.classList.add("is-error");
        hint.hidden = false;
      }
      return;
    }
    const residence = byId("editResidence")?.value || "";
    if (!residence) {
      setText("portalStatus", tt("residence.required", null, "Choose the country you live in."));
      byId("editResidence")?.focus();
      return;
    }
    const pickupParts = pickupCheck?.ok && !pickupCheck.empty ? pickupCheck.parts : null;
    const countryCode = editGeoCtl?.countryCode?.() || byId("editCountry")?.value || "";
    const countryName = editGeoCtl?.countryName?.() || window.FLOQRGeoCatalog?.countryNameOf?.(countryCode) || "";
    const regionCode = pickupParts?.regionCode || editGeoCtl?.regionCode?.() || "";
    const regionName = pickupParts?.region || editGeoCtl?.regionName?.() || "";
    const cityValue = pickupParts?.city || byId("editTaxiCity")?.value.trim() || "";
    const phoneE164 = phoneCheck?.e164 || editGeoCtl?.e164?.() || "";
    const updates = {
      firstName: byId("editFirstName").value.trim(),
      lastName: byId("editLastName").value.trim(),
      displayName: byId("editDisplayName").value.trim(),
      floqrHandle,
      username,
      phone: phoneE164,
      city: cityValue,
      country: countryName,
      countryCode,
      region: regionName,
      regionCode,
      preferredLanguage: preferredLanguage || defaultPreferredLanguage(currentProfile),
      uiLanguage: window.FLOQRI18n?.normalizeCode?.(preferredLanguage) || window.FLOQRI18n?.getLanguage?.() || currentProfile?.uiLanguage || "",
      gender: byId("editGender").value,
      height: heightCheck?.empty ? (currentProfile?.height || "") : (heightCheck?.normalized || byId("editHeight").value.trim()),
      heightUnit: heightCheck?.empty
        ? (window.FLOQRProfileLocale?.normalizeHeightUnit?.(currentProfile?.heightUnit) || preferredHeightUnit(byId("editCountry").value))
        : (heightCheck?.unit || window.FLOQRProfileLocale?.normalizeHeightUnit?.(byId("editHeightUnit")?.value) || preferredHeightUnit(byId("editCountry").value)),
      birthMonth: byId("editBirthMonth")?.value || "",
      birthDay: byId("editBirthDay")?.value || "",
      instagramHandle: window.FLOQRIdentity?.normalizeInstagramHandle?.(byId("editInstagram").value) || "",
      xHandle: byId("editX").value.trim(),
      accountType: byId("editAccountType")?.value === "business" ? "business" : "personal",
      IsBusinessAccount: byId("editAccountType")?.value === "business" ? 1 : 0,
      businessName: byId("editAccountType")?.value === "business"
        ? (byId("editBusinessName")?.value.trim() || byId("editDisplayName")?.value.trim() || "")
        : "",
      publicProfileType: byId("editProfileType").value,
      publicProfileVisibility: byId("editProfileVisibility").value,
      publicProfileLanguageMode: byId("editPublicProfileLanguageMode").value,
      musicInterests: splitCSV(byId("editMusicInterests").value),
      travelInterests: splitCSV(byId("editTravelInterests").value),
      priorTravels: splitCSV(byId("editTravelInterests").value),
      futureTravelDestinations: splitCSV(byId("editFutureTravel")?.value || ""),
      hobbies: splitCSV(byId("editHobbies").value),
      foodChoices: splitCSV(byId("editFoodChoices").value || "Sushi, Tapas, Steakhouse"),
      favoriteBeverages: splitCSV(byId("editFavoriteBeverages").value || "Champagne, Tequila, Mocktails"),
      nightlifeStyle: byId("editNightlifeStyle").value.trim(),
      lookingToMeet: byId("editLookingToMeet").value.trim(),
      bio: originalBio,
      commerceEnabled:!!byId("editCommerceEnabled")?.checked && isUsMarketplaceEligible({country:byId("editCountry")?.value}),
      commerceStoreName:byId("editCommerceStoreName")?.value.trim() || `${byId("editDisplayName").value.trim() || "My"} BartR shop`,
      commerceContact:byId("editCommerceContact")?.value.trim() || "",
      commerceRefundPolicy:byId("editCommerceRefundPolicy")?.value.trim() || "",
      ...window.FLOQRResidence?.answer?.(residence, currentProfile),
      ...translationState,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    updates.fullName = `${updates.firstName} ${updates.lastName}`.trim();
    if (pickupParts) {
      updates.taxiStreetNumber = pickupParts.streetNumber || "";
      updates.taxiStreetName = pickupParts.streetName || "";
      updates.taxiCity = pickupParts.city || "";
      updates.taxiRegion = pickupParts.region || regionName;
      updates.taxiRegionCode = pickupParts.regionCode || regionCode;
      updates.taxiPostalCode = pickupParts.postalCode || "";
      updates.taxiPostalKind = pickupParts.postalKind || "";
      updates.taxiPickupAddress = pickupCheck.composed;
    }
    if (byId("editCommerceEnabled")?.checked && !isUsMarketplaceEligible(updates)) {
      setText("portalStatus", tt("pp.msg.storeUsOnly", null, "BartR seller store is limited to U.S.-based patrons and service members."));
      return;
    }
    if (updates.accountType === "business" && !updates.businessName) {
      setText("portalStatus", tt("pp.msg.businessNameNeeded", null, "Add a business name when electing a business account."));
      return;
    }
    const claimed = await window.FLOQRAccountUnifier?.claimRequiredPhone?.(updates.phone, byId("portalStatus"));
    if (!claimed?.ok) {
      if (!window.FLOQRAccountUnifier) {
        setText("portalStatus", window.FLOQRI18n?.t?.("profile.phone.required") || "Mobile is required. Enter your mobile number in international format.");
      }
      return;
    }
    await db.collection("users").doc(user.uid).set(updates, {merge:true});
    setText("portalStatus", tt("pp.msg.profileUpdated", null, "Profile updated."));
    try {
      await loadPortal(user);
    } catch (reloadError) {
      console.warn("Profile saved; portal reload failed", reloadError);
      setText("portalStatus", tt("pp.msg.profileUpdated", null, "Profile updated."));
    }
    });
  }

  function prepareProfileTranslation() {
    const originalBio = byId("editBio")?.value.trim() || "";
    const language = byId("editLanguage")?.value || "en";
    if (!originalBio) {
      setText("portalStatus", tt("pp.msg.bioNeeded", null, "Add a profile bio before preparing an English translation."));
      return;
    }
    if (language === "en" || !language) {
      byId("editBioEnglish").value = originalBio;
      setText("portalStatus", tt("pp.msg.bioPrepared", null, "English bio prepared from your profile bio."));
      return;
    }
    if (window.FLOQR_AI_ENABLED) {
      setText("portalStatus", tt("pp.msg.aiTranslationReady", null, "AI translation is ready for a safe Firebase AI or Cloud Functions provider. No frontend AI key is used."));
      return;
    }
    setText("portalStatus", tt("pp.msg.translationManual", null, "English translation field is ready. Add the English version manually until live AI translation is configured."));
  }

  /* s3.6.038: where a patron agreed to get events and offers. The server sends only where the tick is on (functions/message-optout.js). */
  const MARKETING_CHOICES = [["privacyMktEmail", "marketingEmail"], ["privacyMktSms", "marketingSmsConsent"], ["privacyMktWhatsApp", "marketingWhatsApp"], ["privacyMktInbox", "marketingInbox"]];

  function bindMarketingChoices() {
    const consent = byId("privacyMarketing");
    MARKETING_CHOICES.forEach(([id]) => byId(id)?.addEventListener("change", event => { if (event.target.checked) consent.checked = true; }));
    consent?.addEventListener("change", () => { if (!consent.checked) MARKETING_CHOICES.forEach(([id]) => { if (byId(id)) byId(id).checked = false; }); });
  }

  async function stopInboxMarketing() {
    const user = auth.currentUser;
    if (!user) return;
    await db.collection("users").doc(user.uid).set({marketingInbox: false, privacyUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()}, {merge: true});
    await db.collection("privacyConsents").add({uid: user.uid, email: user.email || "", type: "messageStop", channels: ["inbox"], source: "inbox-button", createdAt: firebase.firestore.FieldValue.serverTimestamp()});
    if (byId("privacyMktInbox")) byId("privacyMktInbox").checked = false;
    if (currentProfile) currentProfile.marketingInbox = false;
    setText("portalStatus", tt("pp.mkt.stopped", null, "Stopped. You will not get event and offer messages in your Inbox."));
  }

  async function savePrivacy() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Saving privacy choices...",
      wait:"We are saving your My Privacy selections. Please wait a few seconds.",
      success:"Privacy choices saved",
      redirecting:"My Privacy choices saved, redirecting back to My Privacy.",
      returnTo:"My Privacy"
    }, async () => {
    const prefs = {
      marketingConsent: byId("privacyMarketing").checked,
      ...window.FLOQRResidence?.privacyAnswers?.(currentProfile, {analytics: byId("privacyAnalytics").checked, sharing: byId("privacySharing").checked}),
      doNotSellOrShare: !!byId("privacyDoNotSell")?.checked,
      birthdayNotifyOthers: !!byId("privacyBirthdayNotifyOthers")?.checked,
      birthdayNotificationScope: byId("privacyBirthdayNotificationScope")?.value || "none",
      notifyEmail: !!byId("privacyNotifyEmail")?.checked,
      notifySms: !!byId("privacyNotifySms")?.checked,
      emailNotifications: !!byId("privacyNotifyEmail")?.checked,
      smsNotifications: !!byId("privacyNotifySms")?.checked,
      publicMinglDatapoints: selectedPrivacyDatapoints(),
      botDeeChatContext: !!byId("privacyBotDeeChat")?.checked,
      botDeeChatShared: !!byId("privacyBotDeeChat")?.checked,
      publicMinglDatapointsUpdatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      privacyUpdatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      privacyPolicyVersionAccepted: window.FLOQRPrivacyPrefs?.POLICY_VERSION || "s3.0.103"
    };
    MARKETING_CHOICES.forEach(([id, field]) => { prefs[field] = prefs.marketingConsent && !!byId(id)?.checked; });
    // A new yes after an unsubscribe. Saving an older yes again does not count as one.
    if (prefs.marketingEmail && currentProfile?.marketingEmail !== true) prefs.marketingEmailAt = firebase.firestore.FieldValue.serverTimestamp();
    // Unticking SMS notifications withdraws the SMS consent recorded on sms-consent.html.
    if (!prefs.notifySms) prefs.smsNotificationConsent = false;
    const gpcPatch = window.FLOQRPrivacyPrefs?.patchFromGpc?.(prefs);
    const merged = gpcPatch ? {...prefs, ...gpcPatch} : prefs;
    if (gpcPatch?.doNotSellOrShare && byId("privacyDoNotSell")) {
      byId("privacyDoNotSell").checked = true;
    }
    await db.collection("users").doc(user.uid).set(merged, {merge:true});
    await db.collection("privacyConsents").add({uid:user.uid, email:user.email || "", ...merged, createdAt: firebase.firestore.FieldValue.serverTimestamp()});
    try {
      window.FLOQRConsentMode?.updateFromPrefs?.({...currentProfile, ...merged});
    } catch (_) { /* ignore */ }
    setText("portalStatus", tt("pp.msg.privacySaved", null, "Privacy preferences saved."));
    await loadPortal(user);
    });
  }

  async function downloadData() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Preparing your data export...",
      wait:"We are building your download from FLOQR servers. Please wait a few seconds.",
      success:"Export ready",
      redirecting:"Export ready, redirecting back to My Privacy.",
      returnTo:"My Privacy"
    }, async () => {
      let payload = {profile: currentProfile, exportedAt: new Date().toISOString(), source: "local-fallback"};
      try {
        const callable = firebase.app().functions("us-central1").httpsCallable("exportPatronData");
        const result = await callable({});
        if (result?.data) payload = result.data;
      } catch (err) {
        console.warn("exportPatronData", err?.message || err);
        payload.notice = `Server export unavailable (${err?.message || "error"}); local profile snapshot only.`;
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type:"application/json"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "floqr-patron-data.json";
      a.click();
      URL.revokeObjectURL(url);
      setText("portalStatus", tt("pp.msg.exportDone", null, "Data export downloaded."));
    });
  }

  async function requestDelete() {
    const user = auth.currentUser;
    if (!user) return;
    if (!confirm("This anonymizes your profile and deletes your sign-in. Type OK only if you mean it.\n\nContinue?")) return;
    const typed = prompt('Type DELETE to confirm permanent account erasure.');
    if (String(typed || "").trim().toUpperCase() !== "DELETE") {
      setText("portalStatus", tt("pp.msg.deleteCanceled", null, "Delete canceled — type DELETE to confirm."));
      return;
    }
    return actionFeedback({
      starting:"Erasing your account...",
      wait:"We are fulfilling your data delete request. Please wait a few seconds.",
      success:"Account erased",
      redirecting:"Account erased, signing you out.",
      returnTo:"My Privacy"
    }, async () => {
      try {
        const callable = firebase.app().functions("us-central1").httpsCallable("requestPatronDelete");
        await callable({confirm: "delete"});
      } catch (err) {
        // Fallback ticket if callable not yet deployed.
        await db.collection("privacyConsents").add({
          type: "deleteRequest",
          uid: user.uid,
          email: user.email || "",
          requestedAt: firebase.firestore.FieldValue.serverTimestamp(),
          status: "pending",
          clientError: String(err?.message || err).slice(0, 200)
        });
        setText("portalStatus", tt("pp.msg.deleteTicket", null, "Delete ticket submitted for Master Admin fulfillment."));
        return;
      }
      setText("portalStatus", tt("pp.msg.anonymized", null, "Account data anonymized. Signing out…"));
      try { await auth.signOut(); } catch (_) { /* ignore */ }
    });
  }

  async function applyGpcOnLoad(user, profile = {}) {
    const prefsApi = window.FLOQRPrivacyPrefs;
    if (!user || !prefsApi?.detectGpc?.()) return profile;
    const patch = prefsApi.patchFromGpc(profile);
    if (!patch) return profile;
    try {
      await db.collection("users").doc(user.uid).set(patch, {merge: true});
      return {...profile, ...patch};
    } catch (err) {
      console.warn("GPC patch", err?.message || err);
      return profile;
    }
  }

  function mediaSlotDefaults(profile) {
    const existing = Array.isArray(profile.profileMediaSlots) ? profile.profileMediaSlots : [];
    const fallback = profile.photoURL || profile.profilePhotoUrl || profile.publicPhotoUrl || profile.avatarUrl || "";
    return Array.from({length:10}, (_, i) => {
      const previous = existing[i] || (i === 0 && fallback ? {url: fallback, type: "image"} : {});
      const type = i < 8 ? "image" : "video";
      return {slot:i + 1, type, url:"", storagePath:"", metadata:null, travelDatapointAdded:false, ...previous, type};
    });
  }

  function mediaUploadErrorMessage(error, user) {
    const code = error?.code || "";
    if (code === "storage/unauthorized") {
      return `Media upload blocked by Firebase Storage Rules. Allow signed-in user ${user?.uid || ""} to write under profileMedia/${user?.uid || "{uid}"}/images or videos.`;
    }
    if (code === "storage/canceled") return "Media upload was canceled.";
    if (code === "storage/quota-exceeded") return "Firebase Storage quota was exceeded.";
    return `Media upload failed: ${error?.message || "Unknown error"}`;
  }

  function rational(data, offset, littleEndian) {
    const numerator = data.getUint32(offset, littleEndian);
    const denominator = data.getUint32(offset + 4, littleEndian) || 1;
    return numerator / denominator;
  }

  function readIfdTag(data, tiffStart, ifdOffset, tagId, littleEndian) {
    if (!ifdOffset) return null;
    const entryCount = data.getUint16(tiffStart + ifdOffset, littleEndian);
    for (let i = 0; i < entryCount; i += 1) {
      const entry = tiffStart + ifdOffset + 2 + (i * 12);
      const tag = data.getUint16(entry, littleEndian);
      if (tag !== tagId) continue;
      return {
        type:data.getUint16(entry + 2, littleEndian),
        count:data.getUint32(entry + 4, littleEndian),
        valueOffset:data.getUint32(entry + 8, littleEndian),
        entry
      };
    }
    return null;
  }

  function gpsTriplet(data, tiffStart, tag, littleEndian) {
    if (!tag || tag.type !== 5 || tag.count < 3) return null;
    const start = tiffStart + tag.valueOffset;
    return rational(data, start, littleEndian) + (rational(data, start + 8, littleEndian) / 60) + (rational(data, start + 16, littleEndian) / 3600);
  }

  async function extractImageGpsMetadata(file) {
    if (!file || !/^image\/jpe?g$/i.test(file.type || "")) return null;
    const buffer = await file.arrayBuffer();
    const data = new DataView(buffer);
    if (data.getUint16(0) !== 0xffd8) return null;
    let offset = 2;
    while (offset < data.byteLength) {
      const marker = data.getUint16(offset);
      const size = data.getUint16(offset + 2);
      if (marker === 0xffe1) {
        const exifHeader = String.fromCharCode(...new Uint8Array(buffer, offset + 4, 4));
        if (exifHeader !== "Exif") return null;
        const tiffStart = offset + 10;
        const littleEndian = data.getUint16(tiffStart) === 0x4949;
        const firstIfd = data.getUint32(tiffStart + 4, littleEndian);
        const gpsPointer = readIfdTag(data, tiffStart, firstIfd, 0x8825, littleEndian);
        if (!gpsPointer) return null;
        const gpsIfd = gpsPointer.valueOffset;
        const latRefTag = readIfdTag(data, tiffStart, gpsIfd, 1, littleEndian);
        const latTag = readIfdTag(data, tiffStart, gpsIfd, 2, littleEndian);
        const lonRefTag = readIfdTag(data, tiffStart, gpsIfd, 3, littleEndian);
        const lonTag = readIfdTag(data, tiffStart, gpsIfd, 4, littleEndian);
        const readRef = tag => tag ? String.fromCharCode(data.getUint8(tag.entry + 8)) : "";
        let latitude = gpsTriplet(data, tiffStart, latTag, littleEndian);
        let longitude = gpsTriplet(data, tiffStart, lonTag, littleEndian);
        if (!latitude || !longitude) return null;
        if (readRef(latRefTag) === "S") latitude *= -1;
        if (readRef(lonRefTag) === "W") longitude *= -1;
        return {
          latitude:Number(latitude.toFixed(6)),
          longitude:Number(longitude.toFixed(6)),
          source:"image-exif-gps",
          label:`Photo location ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`
        };
      }
      offset += 2 + size;
    }
    return null;
  }

  function encodeMetadata(metadata) {
    return metadata ? encodeURIComponent(JSON.stringify(metadata)) : "";
  }

  function decodeMetadata(value) {
    try { return value ? JSON.parse(decodeURIComponent(value)) : null; }
    catch(e) { return null; }
  }

  function appendTravelMetadata(currentValues, metadataItems) {
    const values = new Set(splitCSV(currentValues));
    metadataItems.filter(Boolean).forEach(item => values.add(item.label || `${item.latitude}, ${item.longitude}`));
    return Array.from(values).join(", ");
  }

  function renderMediaSlots(profile) {
    const wrap = byId("profileMediaSlots");
    if (!wrap) return;
    const slots = mediaSlotDefaults(profile);
    wrap.innerHTML = slots.map(slot => {
      const accept = slot.type === "video" ? "video/mp4,video/webm,video/quicktime" : "image/jpeg,image/png,image/webp";
      const label = slot.type === "video" ? tt("pp.media.shortVideo", {n:slot.slot - 8}, `Short Video ${slot.slot - 8}`) : tt("pp.media.photo", {n:slot.slot}, `Photo ${slot.slot}`);
      const preview = slot.url ? (slot.type === "video" ? `<video src="${esc(slot.url)}" muted loop playsinline></video>` : `<img src="${esc(slot.url)}" alt="${esc(label)}"/>`) : `<span>${esc(label)}</span>`;
      const metadata = slot.metadata || null;
      return `<div class="profile-media-slot" data-slot="${slot.slot}">
        <div class="profile-media-preview">${preview}</div>
        <label>${esc(label)}<input class="profile-media-file" type="file" accept="${accept}"/></label>
        <input class="profile-media-url" type="hidden" value="${esc(slot.url || "")}"/>
        <input class="profile-media-path" type="hidden" value="${esc(slot.storagePath || "")}"/>
        <input class="profile-media-metadata" type="hidden" value="${esc(encodeMetadata(metadata))}"/>
        <div class="media-metadata-prompt ${metadata ? "" : "hidden"}">${metadata ? `<label><input class="profile-media-add-travel" type="checkbox" ${slot.travelDatapointAdded ? "checked" : ""}/> ${esc(tt("pp.media.addTravel", {place:metadata.label}, `Add ${metadata.label} to my travel datapoints.`))}</label>` : ""}</div>
        <button class="primary save-one-media-slot" type="button">${esc(tt("pp.media.saveSlot", null, "Save This Slot"))}</button>
      </div>`;
    }).join("");
    wrap.querySelectorAll(".profile-media-file").forEach(input => input.addEventListener("change", previewSelectedMedia));
    wrap.querySelectorAll(".save-one-media-slot").forEach(button => button.addEventListener("click", () => saveSingleMediaSlot(button.closest(".profile-media-slot"))));
  }

  async function saveMediaSlots() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Uploading media...",
      wait:"We are uploading your media. Please wait a few seconds.",
      success:"Media upload succeeded",
      redirecting:"Media upload succeeded, redirecting back to Public Media and Data Sharing.",
      returnTo:"Public Media and Data Sharing"
    }, async () => {
    try {
      const slotEls = Array.from(document.querySelectorAll(".profile-media-slot"));
      const slots = [];
      const travelMetadata = [];
      setText("portalStatus", tt("pp.msg.savingMedia", null, "Saving profile media..."));
      for (const slotEl of slotEls) {
        const slot = Number(slotEl.dataset.slot);
        const type = slot <= 8 ? "image" : "video";
        const file = slotEl.querySelector(".profile-media-file")?.files?.[0];
        let url = slotEl.querySelector(".profile-media-url")?.value || "";
        let storagePath = slotEl.querySelector(".profile-media-path")?.value || "";
        const metadata = decodeMetadata(slotEl.querySelector(".profile-media-metadata")?.value || "");
        const addTravel = !!slotEl.querySelector(".profile-media-add-travel")?.checked;
        if (file) {
          const folder = type === "video" ? "videos" : "images";
          const safeName = file.name.replace(/[^a-z0-9._-]/gi, "-").slice(-80);
          storagePath = `profileMedia/${user.uid}/${folder}/slot-${slot}-${Date.now()}-${safeName}`;
          const ref = storage.ref(storagePath);
          await ref.put(file, {contentType:file.type || (type === "video" ? "video/mp4" : "image/jpeg")});
          url = await ref.getDownloadURL();
        }
        slots.push({
          slot,
          type,
          url,
          storagePath,
          metadata,
          travelDatapointAdded:addTravel,
          updatedAt: new Date().toISOString()
        });
        if (addTravel && metadata) travelMetadata.push(metadata);
      }
      const update = {
        profileMediaSlots: slots,
        profileMediaUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      if (travelMetadata.length) {
        update.travelInterests = splitCSV(appendTravelMetadata(byId("editTravelInterests")?.value || joinCSV(priorTravelsOf(currentProfile)), travelMetadata));
        update.priorTravels = update.travelInterests;
        byId("editTravelInterests").value = joinCSV(update.travelInterests);
      }
      await db.collection("users").doc(user.uid).set(update, {merge:true});
      setText("portalStatus", tt("pp.msg.mediaSaved", null, "Profile media saved."));
      await loadPortal(user);
    } catch(e) {
      setText("portalStatus", mediaUploadErrorMessage(e, user));
      throw e;
    }
    });
  }

  async function previewSelectedMedia(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const slotEl = input.closest(".profile-media-slot");
    const preview = slotEl?.querySelector(".profile-media-preview");
    if (!file || !preview) return;
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/");
    preview.innerHTML = isVideo ? `<video src="${url}" muted loop playsinline controls></video>` : `<img src="${url}" alt="Selected profile media"/>`;
    const metadataWrap = slotEl.querySelector(".media-metadata-prompt");
    const metadataInput = slotEl.querySelector(".profile-media-metadata");
    if (!isVideo) {
      const metadata = await extractImageGpsMetadata(file);
      if (metadata && metadataWrap && metadataInput) {
        metadataInput.value = encodeMetadata(metadata);
        metadataWrap.classList.remove("hidden");
        metadataWrap.innerHTML = `<label><input class="profile-media-add-travel" type="checkbox"/> Add ${esc(metadata.label)} to my travel datapoints.</label>`;
        setText("portalStatus", tt("pp.msg.previewGeo", null, "Preview ready. Photo location metadata found. Choose whether to add it to Travel before saving."));
        return;
      }
    }
    if (metadataInput) metadataInput.value = "";
    if (metadataWrap) {
      metadataWrap.classList.add("hidden");
      metadataWrap.innerHTML = "";
    }
    setText("portalStatus", tt("pp.msg.previewReady", null, "Preview ready. Save this slot to upload it."));
  }

  async function saveSingleMediaSlot(slotEl) {
    const user = auth.currentUser;
    if (!user || !slotEl) return;
    const profile = currentProfile || {};
    const slots = mediaSlotDefaults(profile);
    const slotNumber = Number(slotEl.dataset.slot);
    const slotIndex = Math.max(0, slotNumber - 1);
    const type = slotNumber <= 8 ? "image" : "video";
    const file = slotEl.querySelector(".profile-media-file")?.files?.[0];
    const metadata = decodeMetadata(slotEl.querySelector(".profile-media-metadata")?.value || "");
    const addTravel = !!slotEl.querySelector(".profile-media-add-travel")?.checked;
    let url = slotEl.querySelector(".profile-media-url")?.value || "";
    let storagePath = slotEl.querySelector(".profile-media-path")?.value || "";
    if (!file && !url) {
      setText("portalStatus", tt("pp.msg.chooseMedia", null, "Choose an image or video first, then save this slot."));
      return;
    }
    return actionFeedback({
      starting:"Uploading media...",
      wait:`We are uploading media slot ${slotNumber}. Please wait a few seconds.`,
      success:"Media upload succeeded",
      redirecting:`Media slot ${slotNumber} upload succeeded, redirecting back to Public Media and Data Sharing.`,
      returnTo:"Public Media and Data Sharing"
    }, async () => {
    try {
      setText("portalStatus", tt("pp.msg.savingSlot", {n:slotNumber}, `Saving slot ${slotNumber}...`));
      if (file) {
        const folder = type === "video" ? "videos" : "images";
        const safeName = file.name.replace(/[^a-z0-9._-]/gi, "-").slice(-80);
        storagePath = `profileMedia/${user.uid}/${folder}/slot-${slotNumber}-${Date.now()}-${safeName}`;
        const ref = storage.ref(storagePath);
        await ref.put(file, {contentType:file.type || (type === "video" ? "video/mp4" : "image/jpeg")});
          url = await ref.getDownloadURL();
      }
      slots[slotIndex] = {slot:slotNumber, type, url, storagePath, metadata, travelDatapointAdded:addTravel, updatedAt:new Date().toISOString()};
      const update = {
        profileMediaSlots: slots,
        profileMediaUpdatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      if (addTravel && metadata) {
        update.travelInterests = splitCSV(appendTravelMetadata(byId("editTravelInterests")?.value || joinCSV(priorTravelsOf(currentProfile)), [metadata]));
        update.priorTravels = update.travelInterests;
        byId("editTravelInterests").value = joinCSV(update.travelInterests);
      }
      await db.collection("users").doc(user.uid).set(update, {merge:true});
      setText("portalStatus", tt("pp.msg.slotSaved", {n:slotNumber}, `Profile media slot ${slotNumber} saved.`));
      await loadPortal(user);
    } catch(e) {
      setText("portalStatus", mediaUploadErrorMessage(e, user));
      throw e;
    }
    });
  }

  function renderProfileMediaDraft() {
    const wrap = byId("profileMediaSlots");
    if (!wrap) return;
    wrap.innerHTML = profileMediaDraft.length ? profileMediaDraft.map((item, index) => {
      const preview = item.type === "video"
        ? `<video src="${esc(item.previewUrl || item.url || "")}" muted loop playsinline controls></video>`
        : `<img src="${esc(item.previewUrl || item.url || "")}" alt="Profile media ${index + 1}"/>`;
      return `<div class="profile-media-slot profile-media-order-card" data-media-index="${index}">
        <div class="profile-media-preview">${preview}</div>
        <strong>${esc(index === 0 ? tt("pp.media.hero", null, "Hero media") : tt("pp.media.position", {n:index + 1}, `Position ${index + 1}`))}</strong>
        <span class="sub small">${esc(item.file?.name || item.fileName || item.type)}</span>
        <div class="button-row">
          <button type="button" data-media-move="up" ${index === 0 ? "disabled" : ""}>${esc(tt("pp.media.moveUp", null, "Move up"))}</button>
          <button type="button" data-media-move="down" ${index === profileMediaDraft.length - 1 ? "disabled" : ""}>${esc(tt("pp.media.moveDown", null, "Move down"))}</button>
          <button type="button" data-media-remove>${esc(tt("pp.media.remove", null, "Remove"))}</button>
        </div>
      </div>`;
    }).join("") : `<p class="sub small">${esc(tt("pp.media.none", null, "No profile media selected yet."))}</p>`;
    wrap.querySelectorAll("[data-media-move]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.closest("[data-media-index]").dataset.mediaIndex);
      const next = button.dataset.mediaMove === "up" ? index - 1 : index + 1;
      if (next < 0 || next >= profileMediaDraft.length) return;
      [profileMediaDraft[index], profileMediaDraft[next]] = [profileMediaDraft[next], profileMediaDraft[index]];
      renderProfileMediaDraft();
    }));
    wrap.querySelectorAll("[data-media-remove]").forEach(button => button.addEventListener("click", () => {
      const index = Number(button.closest("[data-media-index]").dataset.mediaIndex);
      const removed = profileMediaDraft.splice(index, 1)[0];
      if (removed?.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(removed.previewUrl);
      renderProfileMediaDraft();
    }));
  }

  function renderMediaSlots(profile) {
    profileMediaDraft.forEach(item => { if (item.previewUrl?.startsWith("blob:")) URL.revokeObjectURL(item.previewUrl); });
    profileMediaDraft = (Array.isArray(profile.profileMediaSlots) ? profile.profileMediaSlots : [])
      .filter(item => item?.url).sort((a, b) => Number(a.order || a.slot || 0) - Number(b.order || b.slot || 0))
      .map(item => ({...item, existing:true, previewUrl:item.url}));
    renderProfileMediaDraft();
    const input = byId("profileMediaBatchInput");
    if (input) {
      input.value = "";
      input.onchange = event => {
        const files = Array.from(event.currentTarget.files || []);
        const proposed = [...profileMediaDraft, ...files.map(file => ({file, fileName:file.name, type:file.type.startsWith("video/") ? "video" : "image", previewUrl:URL.createObjectURL(file)}))];
        const images = proposed.filter(item => item.type === "image").length;
        const videos = proposed.filter(item => item.type === "video").length;
        if (images > 8 || videos > 2 || proposed.length > 10) {
          files.forEach(file => { const match = proposed.find(item => item.file === file); if (match?.previewUrl) URL.revokeObjectURL(match.previewUrl); });
          setText("portalStatus", tt("pp.msg.mediaMax", null, "Profile media supports a maximum of 8 images and 2 short videos (10 total)."));
          event.currentTarget.value = "";
          return;
        }
        profileMediaDraft = proposed;
        event.currentTarget.value = "";
        renderProfileMediaDraft();
      };
    }
  }

  async function saveMediaSlots() {
    const user = auth.currentUser;
    if (!user) return;
    return actionFeedback({
      starting:"Uploading profile media...",
      wait:"FLOQR is uploading the selected files and saving their order.",
      success:"Profile media saved",
      redirecting:"Your public-profile media order is updated.",
      returnTo:"Public Media and Data Sharing"
    }, async () => {
      try {
        const saved = [];
        for (let index = 0; index < profileMediaDraft.length; index += 1) {
          const item = profileMediaDraft[index];
          let url = item.url || "";
          let storagePath = item.storagePath || "";
          let metadata = item.metadata || null;
          if (item.file) {
            const folder = item.type === "video" ? "videos" : "images";
            const safeName = item.file.name.replace(/[^a-z0-9._-]/gi, "-").slice(-80);
            storagePath = `profileMedia/${user.uid}/${folder}/order-${index + 1}-${Date.now()}-${safeName}`;
            const ref = storage.ref(storagePath);
            await ref.put(item.file, {contentType:item.file.type || (item.type === "video" ? "video/mp4" : "image/jpeg")});
            url = await ref.getDownloadURL();
            if (item.type === "image") metadata = await extractImageGpsMetadata(item.file);
          }
          saved.push({slot:index + 1, order:index + 1, type:item.type, url, storagePath, fileName:item.fileName || "", metadata, travelDatapointAdded:!!item.travelDatapointAdded, updatedAt:new Date().toISOString()});
        }
        await db.collection("users").doc(user.uid).set({profileMediaSlots:saved, profileMediaUpdatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
        setText("portalStatus", tt("pp.msg.mediaOrderSaved", null, "Profile media and display order saved."));
        await loadPortal(user);
      } catch (error) {
        setText("portalStatus", mediaUploadErrorMessage(error, user));
        throw error;
      }
    });
  }

  function chips(items) {
    const values = Array.isArray(items) ? items : splitCSV(items);
    return values.length ? `<div class="profile-chip-row">${values.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : `<p class="sub small">${esc(tt("pp.preview.notAdded", null, "Not added yet."))}</p>`;
  }

  function renderProfilePreview(profile, user) {
    const profileType = profile.publicProfileType || "patron";
    const template = PROFILE_TEMPLATES[profileType] || PROFILE_TEMPLATES.patron;
    const media = mediaSlotDefaults(profile).filter(x => x.url).slice(0, 10);
    const heroMedia = media[0];
    const hero = heroMedia ? (heroMedia.type === "video" ? `<video src="${esc(heroMedia.url)}" muted loop playsinline autoplay></video>` : `<img src="${esc(heroMedia.url)}" alt="Profile media"/>`) : `<span>${esc(profileTemplateText(profileType, "title"))}</span>`;
    const displayLanguage = publicProfileLanguageLabel(profile);
    const displayBio = publicProfileBio(profile, template);
    const notAdded = tt("pp.preview.notAdded", null, "Not added yet.");
    const gallery = media.length ? `<div class="public-profile-gallery">${media.map((item, index) => {
      const mediaEl = item.type === "video" ? `<video src="${esc(item.url)}" muted loop playsinline controls></video>` : `<img src="${esc(item.url)}" alt="Profile gallery ${index + 1}"/>`;
      return `<figure>${mediaEl}</figure>`;
    }).join("")}</div>` : `<p class="sub small">${esc(tt("pp.preview.noGallery", null, "No public gallery media yet."))}</p>`;
    byId("profileTemplatePreview").innerHTML = `<article class="public-profile-card profile-${esc(profileType)}">
      <div class="public-profile-hero">${hero}</div>
      <div class="public-profile-body">
        <p class="eyebrow">${esc(tt("pp.preview.eyebrow", {role:roleLabel(profileType), lang:displayLanguage}, `${ROLE_LABELS[profileType] || "Patron"} Profile - ${displayLanguage}`))}</p>
        <h3>${esc(profile.displayName || user.displayName || user.email || tt("pp.preview.member", null, "FLOQR Member"))}</h3>
        <p>${esc(displayBio)}</p>
        <div class="profile-section"><strong>${esc(tt("portal.field.height", null, "Height"))}</strong><p>${esc(heightDisplay(profile) || notAdded)}</p></div>
        <div class="profile-section"><strong>${esc(tt("pp.preview.music", null, "Music"))}</strong>${chips(profile.musicInterests || profile.favoriteGenres)}</div>
        <div class="profile-section"><strong>${esc(tt("pp.preview.priorTravels", null, "Prior Travels"))}</strong>${chips(priorTravelsOf(profile))}</div>
        <div class="profile-section"><strong>${esc(tt("pp.preview.futureTravel", null, "Future Travel"))}</strong>${chips(futureTravelsOf(profile))}</div>
        <div class="profile-section"><strong>${esc(tt("pp.preview.hobbies", null, "Hobbies"))}</strong>${chips(profile.hobbies || profile.generalHobbies)}</div>
        <div class="profile-section"><strong>${esc(tt("portal.field.foodChoices", null, "Food Choices"))}</strong>${chips(profile.foodChoices)}</div>
        <div class="profile-section"><strong>${esc(tt("portal.field.favoriteBeverages", null, "Favorite Beverages"))}</strong>${chips(profile.favoriteBeverages)}</div>
        <div class="profile-section"><strong>${esc(tt("pp.preview.nightlifeStyle", null, "Nightlife Style"))}</strong><p>${esc(profile.nightlifeStyle || notAdded)}</p></div>
        <div class="profile-section"><strong>${esc(tt("pp.lookingToMeet", null, "Looking To Meet"))}</strong><p>${esc(profile.lookingToMeet || notAdded)}</p></div>
      </div>
    </article><section class="public-profile-gallery-wrap"><h3>${esc(tt("pp.preview.gallery", null, "Image Gallery"))}</h3>${gallery}</section>`;
  }

  function renderTemplateVariantCard(variant = {}, mine = false) {
    const templates = window.SHOUTOUT_TEMPLATES || {};
    const base = templates[variant.baseTemplateId] || templates.blackwhite || {};
    const style = window.FLOQRStudio?.variantBackgroundStyle ? window.FLOQRStudio.variantBackgroundStyle(variant) : "";
    return `<div class="template ${esc(base.className || "neon")}">
      <div class="template-mini-preview" style="${esc(style)}"><strong>${esc(base.defaultMain || "SHOUTOUT")}</strong><span>${esc(variant.variantName || base.category || "Variant")}</span></div>
      <div class="name">${esc(variant.variantName || "Saved Background")}</div>
      <div class="tag">${esc(variant.baseTemplateName || base.name || tt("pp.tplv.official", null, "Official template"))} - ${esc(variant.visibility || "private")}</div>
      <div class="tag-row">${(variant.tags || []).slice(0,4).map(tag => `<span>${esc(tag)}</span>`).join("")}</div>
      <p class="sub small">${mine ? esc(tt("pp.tplv.bgOnly", null, "Only the background is customized. Official layout remains locked.")) : esc(tt("pp.tplv.createdBy", {name:variant.ownerDisplayName || tt("pp.preview.member", null, "FLOQR Member")}, `Created by ${variant.ownerDisplayName || "FLOQR member"}.`))}</p>
    </div>`;
  }

  async function renderTemplateVariantSettings(user, profile) {
    if (!window.FLOQRStudio || !user) return;
    const variants = await window.FLOQRStudio.loadPatronTemplateVariants({db, uid:user.uid});
    const mine = variants.mine || [];
    const community = (variants.community || []).filter(x => x.ownerUid !== user.uid);
    const mineWrap = byId("myTemplateVariants");
    const communityWrap = byId("communityTemplateVariants");
    if (mineWrap) mineWrap.innerHTML = mine.length ? mine.map(x => renderTemplateVariantCard(x, true)).join("") : `<div class="empty">${esc(tt("pp.tplv.noMine", null, "No saved ShoutOut template variants yet."))}</div>`;
    if (communityWrap) communityWrap.innerHTML = community.length ? community.map(x => renderTemplateVariantCard(x, false)).join("") : `<div class="empty">${esc(tt("pp.tplv.noCommunity", null, "No community template variants yet."))}</div>`;
    const publicMine = mine.filter(x => x.visibility === "public" && x.isPublicProfileItem !== false);
    const preview = byId("profileTemplatePreview");
    if (preview && publicMine.length) {
      preview.insertAdjacentHTML("beforeend", `<section class="public-profile-gallery-wrap"><h3>${esc(tt("pp.tplv.public", null, "Public ShoutOut Templates"))}</h3><div class="template-grid">${publicMine.map(x => renderTemplateVariantCard(x, true)).join("")}</div></section>`);
    }
    if (window.FLOQRAINotifications) {
      await window.FLOQRAINotifications.renderAiNotificationPreferences(byId("aiNotificationPreferencesMount"), {db, user, profile});
    }
  }

  function renderRoleGuide() {
    /* Profile template guide lives in help-service-members ? popout (FLOQRHelpAttach + i18n). */
  }

  function smStatusText(key, vars = {}, fallback = "") {
    const text = window.FLOQRI18n?.t?.(`portal.serviceMembers.${key}`, vars || {});
    return text && text !== `portal.serviceMembers.${key}` ? text : fallback;
  }

  function showSmStatus(elId, key, vars = {}, fallback = "") {
    const el = byId(elId);
    if (!el) return;
    el.textContent = smStatusText(key, vars, fallback);
    if (el.textContent) el.scrollIntoView?.({behavior: "smooth", block: "nearest"});
  }

  function normalizeMessage(x) {
    const isSystem = x.type === "notification" || x.messageType === "system" || x.senderUid === "system";
    return {
      ...x,
      senderName: isSystem ? "System Message" : (x.senderName || x.senderEmail || "Member"),
      subject: x.subject || x.title || "Message",
      body: x.body || x.preview || "",
      createdAt: x.createdAt || x.submittedAt || x.approvedAt || x.timestamp,
      read: !!x.read
    };
  }

  function renderMessages(messages, user) {
    currentMessages = messages
      .filter(x => !x.deleted)
      .map(normalizeMessage)
      .sort((a,b) => {
      const da = a.createdAt?.seconds || 0;
      const dbb = b.createdAt?.seconds || 0;
      return dbb - da;
    });
    byId("myMessages").innerHTML = currentMessages.length ? currentMessages.map((x, index) => {
      const connection = currentMinglConnections.find(item => (item.connectionId || item.id) === x.connectionId);
      const canAcceptMingl = x.messageType === "mingl_request"
        && x.recipientUid === user.uid
        && x.connectionId
        && (!connection || (connection.status !== "mutual" && (!connection.requestedTo || connection.requestedTo === user.uid)));
      const alreadyMutual = x.messageType === "mingl_request" && connection?.status === "mutual";
      const canDelete = (x.recipientUid === user.uid || x.recipientEmail === user.email) && x.id && x._collection;
      return `<div class="queue-item message-envelope ${x.read ? "read" : "unread"}" data-message-index="${index}">
      <div class="message-envelope-head">
        <strong>${esc(x.subject)}</strong>
        <span>${esc(x.read ? "Read" : "Unread")}</span>
      </div>
      <p><b>Sender:</b> ${esc(x.senderName)}</p>
      <p><b>Timestamp:</b> ${esc(fmtDate(x.createdAt))}</p>
      <div class="message-body hidden">${linkify(rewriteScheduleNotifyBody(x.body))}${x.link ? `<p><a href="${esc(isScheduleInboxMessage(x) ? scheduleConfirmHref(x) : x.link)}" class="buttonlike">${esc(inboxLinkLabel(x))}</a></p>` : ""}
        ${canAcceptMingl ? `<p class="queue-actions"><button type="button" class="primary accept-mingl-inbox-btn" data-connection-id="${esc(connection?.connectionId || connection?.id || x.connectionId)}">${esc(tt("pp.mingl.accept", null, "Accept Mingl"))}</button><button type="button" class="deny-mingl-inbox-btn" data-connection-id="${esc(connection?.connectionId || connection?.id || x.connectionId)}">Deny</button></p>` : ""}
        ${alreadyMutual ? `<p><a class="buttonlike" href="${esc(window.FLOQRNav?.portalLink("./mingl-chat.html", { room: `mingl_${connection.id || connection.connectionId || ""}` }) || `./mingl-chat.html?room=mingl_${connection.id || connection.connectionId || ""}&from=portal`)}">${esc(tt("pp.mingl.openChat", null, "Open Mingl Chat"))}</a></p>` : ""}
        ${x.messageCategory === "marketing" ? `<p class="queue-actions"><button type="button" class="stop-marketing-inbox-btn">${esc(tt("pp.mkt.stopThese", null, "Stop these messages"))}</button></p>` : ""}
        ${canDelete ? `<p class="queue-actions"><button type="button" class="ghost delete-inbox-btn" data-message-index="${index}">Delete</button></p>` : ""}
      </div>
    </div>`;
    }).join("") : `<p class="sub">${esc(tt("pp.msg.noInbox", null, "No FloqR Inbox messages yet."))}</p>`;
    document.querySelectorAll(".message-envelope").forEach(el => {
      el.addEventListener("click", () => openMessage(el, user));
    });
    document.querySelectorAll(".message-envelope a").forEach(a => a.addEventListener("click", event => event.stopPropagation()));
    document.querySelectorAll(".accept-mingl-inbox-btn").forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        acceptPortalMinglRequest(button.dataset.connectionId || "");
      });
    });
    document.querySelectorAll(".deny-mingl-inbox-btn").forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        denyPortalMinglRequest(button.dataset.connectionId || "");
      });
    });
    document.querySelectorAll(".stop-marketing-inbox-btn").forEach(button => {
      button.addEventListener("click", async event => {
        event.stopPropagation();
        button.disabled = true;
        try {
          await stopInboxMarketing();
        } catch (error) {
          button.disabled = false;
          setText("portalStatus", `${tt("pg.stop.failed", null, "That did not work. Please try again.")} ${error?.code || ""}`.trim());
        }
      });
    });
    document.querySelectorAll(".delete-inbox-btn").forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        deleteInboxMessage(Number(button.dataset.messageIndex), user);
      });
    });
  }

  async function deleteInboxMessage(index, user) {
    const msg = currentMessages[index];
    if (!msg?.id || !msg._collection || !user) return;
    const isRecipient = msg.recipientUid === user.uid || msg.recipientEmail === user.email;
    if (!isRecipient) {
      setText("portalStatus", tt("pp.msg.onlyDeleteOwn", null, "You can only delete messages sent to you."));
      return;
    }
    if (!window.confirm("Delete this FloqR Inbox message? It will be removed from your inbox.")) return;
    return actionFeedback({
      starting:"Deleting FloqR Inbox message…",
      wait:"Removing the message from your inbox.",
      success:"Message deleted",
      redirecting:"Returning to FloqR Inbox.",
      returnTo:"FloqR Inbox"
    }, async () => {
      await db.collection(msg._collection).doc(msg.id).set({
        deleted: true,
        deletedAt: firebase.firestore.FieldValue.serverTimestamp(),
        deletedByUid: user.uid,
        read: true
      }, {merge: true});
      currentMessages = currentMessages.filter((_, i) => i !== index);
      const visible = currentMessages.filter(x => !x.deleted);
      const received = visible.filter(x => x.recipientUid === user.uid || (user.email && x.recipientEmail === user.email));
      const unread = received.filter(x => !x.read).length;
      setText("metricMessages", `${unread}/${received.length}`);
      setText("messageCountLabel", `(${unread}/${received.length})`);
      renderMessages(visible, user);
      setText("portalStatus", tt("pp.msg.messageDeleted", null, "Message deleted from FloqR Inbox."));
    });
  }

  function pairId(a, b) {
    return [a, b].filter(Boolean).sort().join("_");
  }

  function fieldValue() {
    return firebase.firestore.FieldValue.serverTimestamp();
  }

  function portalUserSummary(user, profile = currentProfile) {
    return {
      displayName: profile.displayName || user.displayName || user.email || "Patron",
      photoURL: profile.photoURL || user.photoURL || ""
    };
  }

  function requestOtherUid(connection = {}, user) {
    return (connection.participants || []).find(uid => uid && uid !== user.uid) || connection.requesterUid || connection.targetUid || connection.requestedBy || connection.requestedTo || "";
  }

  async function getPortalMinglConnections(user, allUsers = [], queriedConnections = []) {
    if (queriedConnections.length) return queriedConnections.filter(row => (row.participants || []).includes(user.uid));
    const ids = allUsers
      .map(profile => profile.uid || profile.id)
      .filter(uid => uid && uid !== user.uid)
      .slice(0, 250)
      .map(uid => pairId(user.uid, uid));
    const rows = [];
    for (const id of ids) {
      try {
        const snap = await db.collection("minglConnections").doc(id).get();
        if (snap.exists && (snap.data().participants || []).includes(user.uid)) rows.push({id:snap.id, ...snap.data()});
      } catch(e) {}
    }
    return rows;
  }

  async function ensurePortalMinglChatRoom(connection = {}, user) {
    const connectionId = connection.connectionId || connection.id || pairId(connection.requestedBy, connection.requestedTo);
    const participants = connection.participants || [connection.requestedBy, connection.requestedTo].filter(Boolean);
    const roomId = `mingl_${connectionId}`;
    const summaries = {
      ...(connection.userSummaries || {}),
      [user.uid]: portalUserSummary(user)
    };
    await db.collection("chatRooms").doc(roomId).set({
      id:roomId,
      type:"mingl",
      title:"Mingl Chat",
      connectionId,
      participants,
      userSummaries:summaries,
      lastMessage:"",
      unreadCounts:{},
      updatedAt:fieldValue(),
      createdAt:fieldValue()
    }, {merge:true});
    try {
      await db.collection("chatMessages").add({
        roomId,
        roomType:"mingl",
        messageType:"system",
        connectionId,
        participants,
        senderUid:"system",
        senderName:"System Message",
        body:"Friend or Mingl Request approved. Both patrons can now Mingl in this chat.",
        createdAt:fieldValue()
      });
    } catch(e) {}
    return roomId;
  }

  async function acceptPortalMinglRequest(connectionId) {
    const user = auth.currentUser;
    if (!user || !connectionId) return;
    return actionFeedback({
      starting:"Approving Mingl request...",
      wait:"We are approving this Friend or Mingl Request and opening Mingl Chat.",
      success:"Mingl request approved",
      redirecting:"Both patrons approved. Redirecting back to Mingl.",
      returnTo:"Mingl"
    }, async () => {
      const ref = db.collection("minglConnections").doc(connectionId);
      const snap = await ref.get();
      if (!snap.exists) throw new Error("Mingl request was not found.");
      const connection = {id:snap.id, ...snap.data()};
      if (!(connection.participants || []).includes(user.uid)) throw new Error("You are not a participant on this Mingl request.");
      await ref.set({
        status:"mutual",
        acceptedByUid:user.uid,
        acceptedAt:fieldValue(),
        updatedAt:fieldValue()
      }, {merge:true});
      const roomId = await ensurePortalMinglChatRoom({...connection, status:"mutual"}, user);
      await db.collection("inboxNotifications").add({
        type:"minglRequestAccepted",
        title:"Friend or Mingl Request Approved",
        subject:"Friend or Mingl Request Approved",
        body:"Both patrons approved. Mingl Chat is now open.",
        recipientUid:requestOtherUid(connection, user),
        createdByUid:user.uid,
        connectionId,
        link: window.FLOQRNav?.portalLink("./mingl-chat.html", { room: roomId }) || `./mingl-chat.html?room=${roomId}&from=portal`,
        read:false,
        createdAt:fieldValue()
      });
      await loadPortal(user);
      const roomSnap = await db.collection("chatRooms").doc(roomId).get();
      if (roomSnap.exists) openPortalMinglChat({id:roomSnap.id, ...roomSnap.data()});
    });
  }

  async function denyPortalMinglRequest(connectionId) {
    const user = auth.currentUser;
    if (!user || !connectionId) return;
    return actionFeedback({
      starting:"Declining Mingl request…",
      wait:"FLOQR is updating this Friend or Mingl Request.",
      success:"Mingl request declined",
      redirecting:"The request status is updated in both patrons’ Mingl activity.",
      returnTo:"Mingl Requests"
    }, async () => {
      const ref = db.collection("minglConnections").doc(connectionId);
      const snap = await ref.get();
      if (!snap.exists) throw new Error("Mingl request was not found.");
      const connection = {id:snap.id, ...snap.data()};
      if (!(connection.participants || []).includes(user.uid)) throw new Error("You are not a participant on this Mingl request.");
      if (connection.requestedTo && connection.requestedTo !== user.uid) throw new Error("Only the receiving patron can deny this request.");
      await ref.set({
        status:"denied",
        deniedByUid:user.uid,
        deniedAt:fieldValue(),
        updatedAt:fieldValue()
      }, {merge:true});
      const requesterUid = connection.requestedBy || requestOtherUid(connection, user);
      if (requesterUid) {
        await db.collection("inboxNotifications").add({
          type:"minglRequestDenied",
          title:"Friend or Mingl Request Update",
          subject:"Friend or Mingl Request Update",
          body:`${currentProfile.displayName || user.displayName || "A FLOQR patron"} declined the Friend or Mingl Request.`,
          recipientUid:requesterUid,
          createdByUid:user.uid,
          connectionId,
          read:false,
          createdAt:fieldValue()
        });
      }
      await loadPortal(user);
    });
  }

  async function getPortalMinglRooms(user, allUsers = [], queriedRooms = []) {
    if (queriedRooms.length) return queriedRooms.filter(room => room.type === "mingl");
    const possibleConnections = allUsers
      .map(profile => profile.uid || profile.id)
      .filter(uid => uid && uid !== user.uid)
      .slice(0, 250)
      .map(uid => pairId(user.uid, uid));
    const rooms = [];
    for (const connectionId of possibleConnections) {
      try {
        const connectionSnap = await db.collection("minglConnections").doc(connectionId).get();
        if (!connectionSnap.exists) continue;
        const connection = {id:connectionSnap.id, ...connectionSnap.data()};
        if (connection.status !== "mutual" || !(connection.participants || []).includes(user.uid)) continue;
        const roomSnap = await db.collection("chatRooms").doc(`mingl_${connectionId}`).get();
        if (roomSnap.exists) rooms.push({id:roomSnap.id, ...roomSnap.data()});
      } catch(e) {}
    }
    return rooms;
  }

  function renderPortalMinglChats(chats, user) {
    const wrap = byId("myChats");
    if (!wrap) return;
    wrap.innerHTML = chats.length ? "" : "<p class='sub'>No Mingl chats yet. Use the public Mingl room to send a Let's Mingl request, then both patrons must approve before chat opens.</p>";
    chats.forEach((room, index) => {
      const otherUid = (room.participants || []).find(uid => uid !== user.uid);
      const other = room.userSummaries?.[otherUid] || {};
      const item = document.createElement("button");
      item.type = "button";
      item.className = "queue-item mingl-chat-item";
      item.dataset.portalMinglIndex = String(index);
      item.innerHTML = `<strong>${esc(other.displayName || room.title || "Mingl Chat")}</strong><span>${esc(room.lastMessage || "Open chat history")}</span><small>Unread: ${esc(room.unreadCounts?.[user.uid] || 0)}</small>`;
      item.addEventListener("click", () => openPortalMinglChat(room));
      wrap.appendChild(item);
    });
  }

  function firestoreTimeMs(value) {
    if (!value) return 0;
    if (value.toDate) return value.toDate().getTime();
    if (value.seconds) return value.seconds * 1000;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function minglRequestStatus(connection = {}, user = {}) {
    const status = String(connection.status || "pending").toLowerCase();
    if (["mutual", "approved", "accepted"].includes(status)) return "Accepted";
    if (["denied", "rejected", "declined"].includes(status)) return "Denied";
    if (connection.requestedTo === user.uid) return "Mingl/Follow Back";
    return "Sent";
  }

  function shouldShowMinglRequest(connection = {}) {
    const status = String(connection.status || "pending").toLowerCase();
    const unresolved = !["mutual", "approved", "accepted", "denied", "rejected", "declined"].includes(status);
    const updatedMs = firestoreTimeMs(connection.updatedAt || connection.createdAt);
    const recent = updatedMs && updatedMs >= Date.now() - (10 * 24 * 60 * 60 * 1000);
    return unresolved || recent;
  }

  function minglRequestStatusLabel(label) {
    const map = {"Mingl/Follow Back":"pp.mreq.status.followBack", Sent:"pp.mreq.status.sent", Accepted:"pp.mreq.status.accepted", Denied:"pp.mreq.status.denied"};
    return map[label] ? tt(map[label], null, label) : label;
  }

  function updateMinglRequestSummary(requests = [], user = {}) {
    const summary = byId("minglRequestsSummaryButton");
    if (!summary) return;
    const counts = requests.reduce((acc, connection) => {
      const label = minglRequestStatus(connection, user);
      acc[label] = (acc[label] || 0) + 1;
      return acc;
    }, {});
    const line = label => tt("pp.mreq.summary", {status:minglRequestStatusLabel(label), n:counts[label]}, `Mingl Requests: ${label} (${counts[label]})`);
    if (counts["Mingl/Follow Back"]) summary.textContent = line("Mingl/Follow Back");
    else if (counts.Sent) summary.textContent = line("Sent");
    else if (counts.Accepted) summary.textContent = line("Accepted");
    else if (counts.Denied) summary.textContent = line("Denied");
    else summary.textContent = tt("pp.mreq.none", null, "Mingl Requests: No recent requests");
  }

  function renderPortalMinglRequests(connections = [], user) {
    const wrap = byId("portalMinglRequests");
    if (!wrap) return;
    const requests = connections
      .filter(shouldShowMinglRequest)
      .sort((a,b) => (b.updatedAt?.seconds || b.createdAt?.seconds || 0) - (a.updatedAt?.seconds || a.createdAt?.seconds || 0));
    updateMinglRequestSummary(requests, user);
    wrap.innerHTML = requests.length ? "" : `<p class="sub">${esc(tt("pp.mreq.empty", null, "No Mingl requests from the last 10 days and no unresolved requests."))}</p>`;
    requests.forEach(connection => {
      const id = connection.connectionId || connection.id;
      const otherUid = requestOtherUid(connection, user);
      const other = connection.userSummaries?.[otherUid] || {};
      const received = connection.requestedTo === user.uid;
      const statusLabel = minglRequestStatus(connection, user);
      const personLabel = received ? "From" : "Sent to";
      const item = document.createElement("div");
      item.className = "queue-item";
      item.innerHTML = `<div class="message-envelope-head">
        <strong>${esc(other.displayName || connection.requesterName || connection.targetName || "Mingl Member")}</strong>
        <span>${esc(minglRequestStatusLabel(statusLabel))}</span>
      </div>
      <p>${esc(personLabel)}: ${esc(other.displayName || connection.requesterName || connection.targetName || "Mingl Member")}</p>
      <p>${esc(statusLabel === "Mingl/Follow Back" ? tt("pp.mreq.received", null, "Friend or Mingl Request received. Mingl back to open chat.") : statusLabel === "Sent" ? tt("pp.mreq.sentWaiting", null, "Friend or Mingl Request sent. Waiting for the other patron to Mingl back.") : tt("pp.mreq.statusLine", {status:minglRequestStatusLabel(statusLabel)}, `Friend or Mingl Request status: ${statusLabel}.`))}</p>
      <small>${esc(tt("pp.mreq.time", {time:fmtDate(connection.updatedAt || connection.createdAt)}, `Time: ${fmtDate(connection.updatedAt || connection.createdAt)}`))}</small>
      <div class="queue-actions">
        ${statusLabel === "Mingl/Follow Back" ? `<button type="button" class="primary accept-mingl-request-btn" data-connection-id="${esc(id)}">${esc(tt("pp.mingl.accept", null, "Accept Mingl"))}</button><button type="button" class="deny-mingl-request-btn" data-connection-id="${esc(id)}">${esc(tt("pp.mingl.deny", null, "Deny"))}</button>` : `<button type="button" disabled>${esc(minglRequestStatusLabel(statusLabel))}</button>`}
      </div>`;
      wrap.appendChild(item);
    });
    wrap.querySelectorAll(".accept-mingl-request-btn").forEach(button => {
      button.addEventListener("click", () => acceptPortalMinglRequest(button.dataset.connectionId || ""));
    });
    wrap.querySelectorAll(".deny-mingl-request-btn").forEach(button => {
      button.addEventListener("click", () => denyPortalMinglRequest(button.dataset.connectionId || ""));
    });
  }

  function otherMinglUser(room = {}) {
    const user = auth.currentUser;
    const otherUid = (room.participants || []).find(uid => uid !== user?.uid);
    return {
      uid:otherUid || "",
      summary:room.userSummaries?.[otherUid] || {}
    };
  }

  function updateChatGrammarControls() {
    const enabled = !!currentLanguageSettings.aiGrammarEnabled;
    const button = byId("portalImproveMinglMessageBtn");
    const hint = byId("portalMinglGrammarHint");
    if (button) button.classList.toggle("hidden", !enabled);
    if (hint && !enabled) {
      hint.classList.add("hidden");
      hint.textContent = "";
    }
    highlightMinglDraft();
  }

  function highlightMinglDraft() {
    const input = byId("portalMinglMessageInput");
    const hint = byId("portalMinglGrammarHint");
    if (!input || !hint) return;
    input.classList.remove("grammar-spelling-warning", "grammar-grammar-warning");
    hint.classList.add("hidden");
    hint.textContent = "";
    if (!currentLanguageSettings.aiGrammarEnabled || !input.value.trim() || !window.FLOQRGrammar?.localDetectPossibleTypos) return;
    const issues = window.FLOQRGrammar.localDetectPossibleTypos(input.value, currentLanguageSettings.preferredLanguage || "auto", {
      personalDictionary:currentLanguageSettings.personalDictionary || [],
      personalCorrections:currentLanguageSettings.personalCorrections || []
    });
    if (!issues.length) return;
    const hasSpelling = issues.some(issue => issue.type === "spelling");
    const hasGrammar = issues.some(issue => issue.type !== "spelling");
    if (hasSpelling && currentLanguageSettings.highlightSpellingErrors) input.classList.add("grammar-spelling-warning");
    if (hasGrammar && currentLanguageSettings.highlightGrammarSuggestions) input.classList.add("grammar-grammar-warning");
    const summary = issues.slice(0, 3).map(issue => `${issue.original} -> ${issue.suggestion}`).join(", ");
    hint.textContent = tt("pp.mingl.possibleCorrection", {summary}, `Possible correction: ${summary}`);
    hint.classList.remove("hidden");
  }

  function firstChangedPair(original = "", suggested = "") {
    const originalTokens = String(original || "").match(/[A-Za-z0-9@#'_-]+/g) || [];
    const suggestedTokens = String(suggested || "").match(/[A-Za-z0-9@#'_-]+/g) || [];
    for (let i = 0; i < originalTokens.length; i++) {
      if ((originalTokens[i] || "").toLowerCase() !== (suggestedTokens[i] || "").toLowerCase()) return {from:originalTokens[i] || "", to:suggestedTokens[i] || ""};
    }
    return {from:originalTokens[0] || "", to:suggestedTokens[0] || ""};
  }

  function firstChangedToken(original = "", suggested = "") {
    const originalTokens = String(original || "").match(/[\p{L}\p{N}@#'’_-]+/gu) || [];
    const suggestedTokens = String(suggested || "").match(/[\p{L}\p{N}@#'’_-]+/gu) || [];
    for (let i = 0; i < originalTokens.length; i++) {
      if ((originalTokens[i] || "").toLowerCase() !== (suggestedTokens[i] || "").toLowerCase()) return originalTokens[i];
    }
    return originalTokens[0] || "";
  }

  function showGrammarSuggestionModal({original, suggested, explanation, provider}) {
    return new Promise(resolve => {
      const correctionCandidate = firstChangedPair(original, suggested);
      const wordCandidate = correctionCandidate.from;
      const correctionTo = correctionCandidate.to;
      const modal = document.createElement("div");
      modal.className = "floqr-grammar-modal";
      modal.innerHTML = `<div class="floqr-grammar-dialog">
        <h2>${esc(tt("pp.grammar.title", null, "Suggested Correction"))}</h2>
        <div class="grammar-compare">
          <div><strong>${esc(tt("pp.grammar.original", null, "Original"))}</strong><p>${esc(original)}</p></div>
          <div><strong>${esc(tt("pp.grammar.suggested", null, "Suggested"))}</strong><p>${esc(suggested)}</p></div>
        </div>
        <p class="sub small">${esc(explanation || "")}${provider ? ` (${esc(provider)})` : ""}</p>
        <div class="button-row">
          <button class="primary" type="button" data-grammar-choice="use">${esc(tt("pp.grammar.use", null, "Use Suggestion"))}</button>
          <button type="button" data-grammar-choice="keep">${esc(tt("pp.grammar.keep", null, "Keep Original"))}</button>
          ${wordCandidate ? `<button type="button" data-grammar-choice="add-word" data-word="${esc(wordCandidate)}">${esc(tt("pp.grammar.addWord", {word:wordCandidate}, `Add "${wordCandidate}" to My Word List`))}</button>` : ""}
          ${wordCandidate && correctionTo ? `<button type="button" data-grammar-choice="add-correction" data-from="${esc(wordCandidate)}" data-to="${esc(correctionTo)}">${esc(tt("pp.grammar.saveCorrection", {from:wordCandidate, to:correctionTo}, `Save "${wordCandidate} -> ${correctionTo}"`))}</button>` : ""}
          <button type="button" data-grammar-choice="edit">${esc(tt("pp.grammar.edit", null, "Edit Manually"))}</button>
        </div>
      </div>`;
      document.body.appendChild(modal);
      modal.addEventListener("click", event => {
        const button = event.target.closest("[data-grammar-choice]");
        if (!button) return;
        const choice = button.dataset.grammarChoice;
        const word = button.dataset.word || "";
        const from = button.dataset.from || "";
        const to = button.dataset.to || "";
        modal.remove();
        resolve({choice, word, from, to});
      });
    });
  }

  function safeStorageFileName(name = "image") {
    return String(name || "image").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "image";
  }

  function portalMinglAnimationClass(type = "") {
    const key = String(type || "").toLowerCase();
    if (key === "bounce") return "animate-bounce";
    if (key === "explode") return "animate-explode";
    if (key === "graffiti") return "animate-graffiti";
    return "";
  }

  function portalMinglMediaHtml(msg = {}) {
    if (!msg.mediaUrl || msg.unsent) return "";
    const label = esc(msg.mediaFileName || "Shared picture");
    return `<figure class="mingl-message-media"><img src="${esc(msg.mediaUrl)}" alt="${label}" loading="lazy"><figcaption>${label}</figcaption></figure>`;
  }

  function portalMinglMessageReadByOther(msg = {}) {
    const user = auth.currentUser;
    if (!user || msg.senderUid !== user.uid) return false;
    const readBy = msg.readBy || {};
    return (msg.participants || []).some(uid => uid && uid !== user.uid && readBy[uid] === true);
  }

  function portalMinglReadReceiptHtml(msg = {}, mine = false) {
    if (!mine || msg.senderUid === "system" || msg.messageType === "system" || msg.unsent) return "";
    return portalMinglMessageReadByOther(msg)
      ? ` <span class="mingl-read-receipt" title="Read by recipient">${window.FLOQREmoji?.tone("👍") || "👍"} Read</span>`
      : ` <span class="mingl-read-receipt unread" title="Not read yet">Sent</span>`;
  }

  function markPortalMinglMessagesRead(rows = []) {
    const user = auth.currentUser;
    if (!user || !activePortalMinglRoomId) return;
    const unreadIncoming = rows.filter(msg => (
      msg.id &&
      msg.senderUid &&
      msg.senderUid !== user.uid &&
      msg.senderUid !== "system" &&
      (msg.participants || []).includes(user.uid) &&
      !(msg.readBy || {})[user.uid]
    ));
    if (!unreadIncoming.length) return;
    unreadIncoming.forEach(msg => {
      db.collection("chatMessages").doc(msg.id).set({
        readBy:{[user.uid]:true},
        readAtBy:{[user.uid]:firebase.firestore.FieldValue.serverTimestamp()},
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true}).catch(error => console.warn("Portal Mingl read receipt skipped:", error.message));
    });
    db.collection("chatRooms").doc(activePortalMinglRoomId).set({
      unreadCounts:{[user.uid]:0},
      lastReadAtBy:{[user.uid]:firebase.firestore.FieldValue.serverTimestamp()},
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true}).catch(error => console.warn("Portal Mingl unread reset skipped:", error.message));
  }

  function clearPortalMinglAttachment() {
    portalMinglAttachmentFile = null;
    const input = byId("portalMinglImageInput");
    const preview = byId("portalMinglAttachmentPreview");
    if (input) input.value = "";
    if (preview) {
      preview.classList.add("hidden");
      preview.innerHTML = "";
    }
  }

  function renderPortalMinglAttachmentPreview() {
    const input = byId("portalMinglImageInput");
    const preview = byId("portalMinglAttachmentPreview");
    portalMinglAttachmentFile = input?.files?.[0] || null;
    if (!preview) return;
    if (!portalMinglAttachmentFile) {
      preview.classList.add("hidden");
      preview.innerHTML = "";
      return;
    }
    if (!/^image\//.test(portalMinglAttachmentFile.type)) {
      setText("portalStatus", tt("pp.mingl.imagesOnly", null, "Mingl chat picture sharing accepts image files only."));
      clearPortalMinglAttachment();
      return;
    }
    const url = URL.createObjectURL(portalMinglAttachmentFile);
    preview.classList.remove("hidden");
    preview.innerHTML = `<img src="${esc(url)}" alt=""><div><strong>${esc(portalMinglAttachmentFile.name)}</strong><button type="button" data-clear-portal-mingl-attachment>${esc(tt("pp.mingl.removePicture", null, "Remove Picture"))}</button></div>`;
    preview.querySelector("[data-clear-portal-mingl-attachment]")?.addEventListener("click", clearPortalMinglAttachment);
  }

  async function uploadPortalMinglImage(roomId, file) {
    if (!file) return {};
    if (!/^image\//.test(file.type)) throw new Error(tt("pp.mingl.imagesOnly", null, "Mingl chat picture sharing accepts image files only."));
    if (file.size > 8 * 1024 * 1024) throw new Error("Mingl chat pictures must be 8MB or smaller.");
    const user = auth.currentUser;
    if (!user) throw new Error("Sign in before sharing a picture.");
    const path = `mingl-chat/${user.uid}/${roomId}/${Date.now()}-${safeStorageFileName(file.name)}`;
    const snap = await storage.ref().child(path).put(file, {contentType:file.type, customMetadata:{uploadedBy:user.uid, roomId}});
    return {
      mediaUrl:await snap.ref.getDownloadURL(),
      mediaType:"image",
      mediaFileName:file.name,
      mediaStoragePath:path
    };
  }

  async function updateOwnPortalMinglMessage(messageId, patch) {
    const user = auth.currentUser;
    if (!user || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== user.uid) return;
    await db.collection("chatMessages").doc(messageId).set({
      ...patch,
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
  }

  async function autoCorrectPortalMinglMessage(messageId) {
    const user = auth.currentUser;
    if (!user || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== user.uid) return;
    const original = snap.data().body || "";
    if (!original.trim()) return;
    const result = window.FLOQRGrammar?.suggestGrammarCorrection
      ? await window.FLOQRGrammar.suggestGrammarCorrection(original, {
        uid:user.uid,
        product:"mingl",
        inputType:"sent-message",
        correctionMode:"autoFixMinor",
        personalDictionary:currentLanguageSettings.personalDictionary || [],
        personalCorrections:currentLanguageSettings.personalCorrections || []
      })
      : {correctedText:original.replace(/\s+/g, " ").trim()};
    const corrected = result.correctedText || original;
    if (corrected !== original) {
      await updateOwnPortalMinglMessage(messageId, {
        body:corrected,
        edited:true,
        aiGrammarApplied:true,
        editedAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  }

  async function unsendPortalMinglMessage(messageId) {
    const user = auth.currentUser;
    if (!user || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== user.uid) return;
    if (portalMinglMessageReadByOther({id:snap.id, ...snap.data()})) {
      setText("portalStatus", tt("pp.mingl.alreadyRead", null, "This Mingl message has already been read and cannot be unsent."));
      return;
    }
    await updateOwnPortalMinglMessage(messageId, {
      body:"Message unsent.",
      unsent:true,
      edited:true,
      editedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function showPortalMinglMessageActions(messageId, anchor) {
    if (!messageId) return;
    document.querySelector(".mingl-message-action-popout")?.remove();
    let message = null;
    try {
      const snap = await db.collection("chatMessages").doc(messageId).get();
      message = snap.exists ? {id:snap.id, ...snap.data()} : null;
    } catch (error) {}
    const readByRecipient = message ? portalMinglMessageReadByOther(message) : false;
    const unsendDisabled = readByRecipient || message?.unsent === true;
    const unsendTitle = message?.unsent ? tt("pp.mingl.alreadyUnsent", null, "Message already unsent") : readByRecipient ? tt("pp.mingl.recipientRead", null, "Recipient has already read this message") : tt("pp.mingl.unsendUnread", null, "Unsend while unread");
    const popout = document.createElement("div");
    popout.className = "mingl-message-action-popout";
    popout.innerHTML = `<div class="mingl-message-action-menu" role="menu" aria-label="${esc(tt("pp.mingl.actionsAria", null, "Mingl message actions"))}">
      <button type="button" data-action="bounce">${esc(tt("pp.mingl.act.bounce", null, "Bounce"))}</button>
      <button type="button" data-action="explode">${esc(tt("pp.mingl.act.explode", null, "Explode"))}</button>
      <button type="button" data-action="graffiti">${esc(tt("pp.mingl.act.graffiti", null, "Throw Graffiti"))}</button>
      <button type="button" data-action="edit">${esc(tt("pp.mingl.act.edit", null, "Edit"))}</button>
      <button type="button" data-action="autocorrect">${esc(tt("pp.mingl.act.autocorrect", null, "Auto Correct"))}</button>
      <button type="button" data-action="deleteAfterRead">${esc(tt("pp.mingl.act.deleteAfterRead", null, "Delete after read"))}</button>
      <button type="button" data-action="unsend" ${unsendDisabled ? "disabled" : ""} title="${esc(unsendTitle)}">${esc(tt("pp.mingl.act.unsend", null, "Unsend"))}</button>
      ${readByRecipient ? `<small class="mingl-action-note">${esc(tt("pp.mingl.unsendLocked", null, "Recipient has read this message, so Unsend is locked."))}</small>` : ""}
    </div>`;
    document.body.appendChild(popout);
    const rect = anchor?.getBoundingClientRect?.() || {left:24, bottom:160};
    popout.style.left = `${Math.min(Math.max(12, rect.left), window.innerWidth - 280)}px`;
    popout.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 260)}px`;
    popout.addEventListener("click", async event => {
      const button = event.target.closest("[data-action]");
      if (!button || button.disabled) return;
      const action = button.dataset.action;
      popout.remove();
      try {
        if (action === "edit") await editPortalMinglMessage(messageId);
        else if (action === "autocorrect") await autoCorrectPortalMinglMessage(messageId);
        else if (action === "unsend") await unsendPortalMinglMessage(messageId);
        else if (action === "deleteAfterRead") await updateOwnPortalMinglMessage(messageId, {deleteAfterRead:true, deleteAfterReadSetAt:firebase.firestore.FieldValue.serverTimestamp()});
        else await updateOwnPortalMinglMessage(messageId, {animationType:action, animatedAt:firebase.firestore.FieldValue.serverTimestamp()});
      } catch (error) {
        setText("portalStatus", error?.message || "Mingl message action failed.");
      }
    });
  }

  function expireReadOncePortalMinglMessages(rows = []) {
    const user = auth.currentUser;
    if (!user) return;
    rows.filter(msg => msg.id && msg.deleteAfterRead === true && msg.deletedAfterRead !== true && msg.senderUid !== user.uid && (msg.participants || []).includes(user.uid)).forEach(msg => {
      db.collection("chatMessages").doc(msg.id).set({
        body:"Message deleted after read.",
        deletedAfterRead:true,
        expiredByUid:user.uid,
        expiredAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true}).catch(error => console.warn("Portal delete-after-read expiry skipped:", error.message));
    });
  }

  async function uploadPortalMinglBackground() {
    const user = auth.currentUser;
    const file = byId("portalMinglBackgroundInput")?.files?.[0];
    if (!user || !activePortalMinglRoomId || !file) return;
    try {
      if (!/^image\//.test(file.type)) throw new Error("Chat background must be an image.");
      if (file.size > 8 * 1024 * 1024) throw new Error("Chat background must be 8MB or smaller.");
      const roomSnap = await db.collection("chatRooms").doc(activePortalMinglRoomId).get();
      if (!roomSnap.exists) throw new Error("Mingl chat room was not found.");
      const room = {id:roomSnap.id, ...roomSnap.data()};
      if (!(room.participants || []).includes(user.uid)) throw new Error("Mingl chat is available only to approved participants.");
      const otherUid = (room.participants || []).find(uid => uid !== user.uid) || "";
      const path = `mingl-chat-backgrounds/${user.uid}/${activePortalMinglRoomId}/${Date.now()}-${safeStorageFileName(file.name)}`;
      const snap = await storage.ref().child(path).put(file, {contentType:file.type, customMetadata:{uploadedBy:user.uid, roomId:activePortalMinglRoomId}});
      const url = await snap.ref.getDownloadURL();
      await db.collection("chatRooms").doc(activePortalMinglRoomId).set({
        memberBackgrounds:{[user.uid]:url},
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      if (otherUid) {
        const requesterName = currentProfile.displayName || user.displayName || user.email || "A Mingl member";
        await db.collection("chatMessages").add({
          roomId:activePortalMinglRoomId,
          roomType:"mingl",
          connectionId:room.connectionId || "",
          participants:room.participants || [],
          senderUid:"system",
          senderName:"System Message",
          messageType:"backgroundConsent",
          body:`${requesterName} wishes to change your mutual chat background. Please approve or decline the shared background.`,
          backgroundUrl:url,
          backgroundRequestedByUid:user.uid,
          backgroundTargetUid:otherUid,
          backgroundConsentStatus:"pending",
          createdAt:firebase.firestore.FieldValue.serverTimestamp()
        });
      }
      applyPortalMinglBackground(url);
      setText("portalStatus", otherUid ? tt("pp.mingl.bgUpdatedAsk", null, "Your chat background was updated. The other patron was asked to consent before it becomes shared.") : tt("pp.mingl.bgUpdated", null, "Mingl chat background updated."));
    } catch (error) {
      setText("portalStatus", error?.message || "Could not update Mingl chat background.");
    }
  }

  function applyPortalMinglBackground(url = "") {
    const wrap = byId("portalMinglMessages");
    if (!wrap) return;
    wrap.style.backgroundImage = url ? `linear-gradient(rgba(7,12,32,.68),rgba(7,12,32,.82)), url("${String(url).replace(/"/g, "%22")}")` : "";
    wrap.style.backgroundSize = url ? "cover" : "";
    wrap.style.backgroundPosition = url ? "center" : "";
  }

  function appendPortalMinglBubble(msg, user, pending = false) {
    const wrap = byId("portalMinglMessages");
    if (!wrap || !user) return;
    const empty = wrap.querySelector(".mingl-empty-state");
    if (empty) empty.remove();
    const mine = msg.senderUid === user.uid;
    const system = msg.senderUid === "system" || msg.messageType === "system";
    const node = document.createElement("div");
    node.className = `mingl-message ${mine ? "mine" : ""} ${system ? "system" : ""} ${pending ? "pending" : ""} ${portalMinglAnimationClass(msg.animationType)}`;
    node.dataset.messageId = msg.id || "";
    if (mine && !system && !pending) {
      node.tabIndex = 0;
      node.dataset.ownMessage = "1";
    }
    node.innerHTML = system
      ? `<p>${esc(msg.body || "")}</p><small>${esc(pending ? "Sending..." : fmtDate(msg.createdAt))}</small>`
      : `<p>${esc(msg.body || "")}</p>${portalMinglMediaHtml(msg)}<small>${esc(pending ? "Sending..." : fmtDate(msg.createdAt))}${msg.edited ? " - edited" : ""}${msg.unsent ? " - unsent" : ""}${msg.deleteAfterRead ? " - delete after read" : ""}${mine && !pending ? " - tap for actions" : ""}</small>`;
    wrap.appendChild(node);
    wrap.scrollTop = wrap.scrollHeight;
    return node;
  }

  async function openPortalMinglChat(room) {
    if (!room?.id) return;
    // Private chats (ADR 0067) are opened only where their keys are: the Mingl Chat page.
    if (room.private) { window.location.href = `./mingl-chat.html?room=${encodeURIComponent(room.id)}`; return; }
    activePortalMinglRoomId = room.id;
    showPortalPanel("portalMinglChatPage", "portalChats");
    const panel = byId("portalMinglChatPanel");
    panel?.classList.remove("hidden");
    const other = otherMinglUser(room);
    const displayName = other.summary.displayName || room.title || "Mingl Chat";
    setText("portalMinglChatTitle", displayName);
    setText("portalMinglChatStatus", tt("pp.mingl.mutualChat", null, "Mutual Mingl chat"));
    const avatar = byId("portalMinglChatAvatar");
    if (avatar) {
      const photo = other.summary.photoURL || other.summary.profilePhotoUrl || "";
      avatar.innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : esc(displayName.slice(0, 1).toUpperCase() || "M");
    }
    applyPortalMinglBackground(room.memberBackgrounds?.[auth.currentUser?.uid] || room.sharedBackgroundUrl || "");
    clearPortalMinglAttachment();
    updateChatGrammarControls();
    subscribePortalMinglMessages();
    byId("portalMinglChatPage")?.scrollIntoView({behavior:"smooth", block:"start"});
  }

  function backToMinglDashboard() {
    showPortalPanel("portalChats", "portalChats");
  }

  function renderPortalMinglMessages(rows) {
    const user = auth.currentUser;
    const wrap = byId("portalMinglMessages");
    if (!wrap || !user) return;
    expireReadOncePortalMinglMessages(rows);
    markPortalMinglMessagesRead(rows);
    const sorted = rows.sort((a,b) => (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0));
    wrap.innerHTML = sorted.length ? sorted.map(msg => {
      const mine = msg.senderUid === user.uid;
      const system = msg.senderUid === "system" || msg.messageType === "system";
      const backgroundConsentActions = msg.messageType === "backgroundConsent" && msg.backgroundTargetUid === user.uid && (msg.backgroundConsentStatus || "pending") === "pending"
        ? `<div class="queue-actions background-consent-actions"><button class="primary" type="button" data-bg-consent="approve" data-message-id="${esc(msg.id || "")}">${esc(tt("pp.mingl.approveBg", null, "Approve Background"))}</button><button type="button" data-bg-consent="decline" data-message-id="${esc(msg.id || "")}">${esc(tt("pp.mingl.keepBg", null, "Keep My Background"))}</button></div>`
        : "";
      return `<div class="mingl-message ${mine ? "mine" : ""} ${system ? "system" : ""} ${msg.unsent ? "unsent" : ""} ${portalMinglAnimationClass(msg.animationType)}" data-message-id="${esc(msg.id || "")}" ${mine && !system && !msg.unsent ? 'tabindex="0" data-own-message="1"' : ""}>
        <p>${esc(msg.body || "")}</p>
        ${portalMinglMediaHtml(msg)}
        ${backgroundConsentActions}
        <small>${esc(fmtDate(msg.createdAt))}${msg.edited ? " - edited" : ""}${msg.unsent ? " - unsent" : ""}${msg.deleteAfterRead ? " - delete after read" : ""}${portalMinglReadReceiptHtml(msg, mine)}${mine && !system && !msg.unsent ? " - tap for actions" : ""}</small>
      </div>`;
    }).join("") : `<p class="sub mingl-empty-state">${esc(tt("pp.mingl.startConversation", null, "Start the conversation."))}</p>`;
    wrap.querySelectorAll("[data-own-message]").forEach(node => {
      node.addEventListener("click", () => showPortalMinglMessageActions(node.dataset.messageId, node));
      node.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          showPortalMinglMessageActions(node.dataset.messageId, node);
        }
      });
    });
    wrap.querySelectorAll("[data-bg-consent]").forEach(button => {
      button.addEventListener("click", () => respondToPortalMinglBackgroundConsent(button.dataset.messageId || "", button.dataset.bgConsent === "approve"));
    });
    wrap.scrollTop = wrap.scrollHeight;
  }

  async function respondToPortalMinglBackgroundConsent(messageId, approved) {
    const user = auth.currentUser;
    if (!user || !activePortalMinglRoomId || !messageId) return;
    try {
      const messageRef = db.collection("chatMessages").doc(messageId);
      const snap = await messageRef.get();
      if (!snap.exists) throw new Error("Background request was not found.");
      const msg = snap.data();
      if (msg.backgroundTargetUid !== user.uid) throw new Error("Only the requested patron can respond to this background request.");
      await messageRef.set({
        backgroundConsentStatus:approved ? "approved" : "declined",
        responseByUid:user.uid,
        respondedAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      const roomSnap = await db.collection("chatRooms").doc(activePortalMinglRoomId).get();
      const room = roomSnap.exists ? roomSnap.data() : {};
      if (approved && msg.backgroundUrl) {
        await db.collection("chatRooms").doc(activePortalMinglRoomId).set({
          sharedBackgroundUrl:msg.backgroundUrl,
          memberBackgrounds:{[user.uid]:msg.backgroundUrl},
          updatedAt:firebase.firestore.FieldValue.serverTimestamp()
        }, {merge:true});
        applyPortalMinglBackground(msg.backgroundUrl);
      }
      await db.collection("chatMessages").add({
        roomId:activePortalMinglRoomId,
        roomType:"mingl",
        connectionId:room.connectionId || msg.connectionId || "",
        participants:msg.participants || room.participants || [],
        senderUid:"system",
        senderName:"System Message",
        messageType:"system",
        body:approved ? "Shared chat background approved." : "Shared chat background declined. Each patron will keep their own chat background.",
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
      setText("portalStatus", approved ? "Shared Mingl chat background approved." : "Shared background declined. Your side stays unchanged.");
    } catch (error) {
      setText("portalStatus", error?.message || "Could not update background consent.");
    }
  }

  function subscribePortalMinglMessages() {
    const wrap = byId("portalMinglMessages");
    if (!wrap || !activePortalMinglRoomId) return;
    if (portalMinglUnsubscribe) portalMinglUnsubscribe();
    wrap.innerHTML = "<p class='sub'>Loading Mingl messages...</p>";
    try {
      portalMinglUnsubscribe = db.collection("chatMessages")
        .where("roomId", "==", activePortalMinglRoomId)
        .where("participants", "array-contains", auth.currentUser.uid)
        .onSnapshot(snap => renderPortalMinglMessages(snap.docs.map(doc => ({id:doc.id, ...doc.data()}))), () => {
          getCollectionSafe("chatMessages", msg => msg.roomId === activePortalMinglRoomId).then(renderPortalMinglMessages);
        });
    } catch(e) {
      getCollectionSafe("chatMessages", msg => msg.roomId === activePortalMinglRoomId).then(renderPortalMinglMessages);
    }
  }

  async function sendPortalMinglMessage() {
    const user = auth.currentUser;
    const input = byId("portalMinglMessageInput");
    const body = input?.value.trim();
    const attachmentFile = portalMinglAttachmentFile || byId("portalMinglImageInput")?.files?.[0] || null;
    if (!user || !activePortalMinglRoomId || (!body && !attachmentFile)) return;
    const tempId = `temp-${Date.now()}`;
    let mediaPayload = {};
    let pending = null;
    try {
      const roomSnap = await db.collection("chatRooms").doc(activePortalMinglRoomId).get();
      if (!roomSnap.exists) throw new Error("Mingl chat room was not found.");
      const room = roomSnap.data();
      if (!(room.participants || []).includes(user.uid)) throw new Error("Mingl chat is available only to approved participants.");
      const unreadCounts = {...(room.unreadCounts || {})};
      (room.participants || []).forEach(uid => { if (uid !== user.uid) unreadCounts[uid] = Number(unreadCounts[uid] || 0) + 1; });
      if (attachmentFile) mediaPayload = await uploadPortalMinglImage(activePortalMinglRoomId, attachmentFile);
      input.value = "";
      clearPortalMinglAttachment();
      highlightMinglDraft();
      pending = appendPortalMinglBubble({
        id:tempId,
        senderUid:user.uid,
        senderName:currentProfile.displayName || user.displayName || user.email || "Member",
        body:body || "Shared a picture.",
        createdAt:new Date(),
        ...mediaPayload
      }, user, true);
      await db.collection("chatMessages").add({
        roomId:activePortalMinglRoomId,
        roomType:"mingl",
        connectionId:room.connectionId || "",
        participants:room.participants || [],
        senderUid:user.uid,
        senderName:currentProfile.displayName || user.displayName || user.email || "Member",
        body:body || "Shared a picture.",
        ...mediaPayload,
        edited:false,
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
      await db.collection("chatRooms").doc(activePortalMinglRoomId).set({
        lastMessage:body || "Shared a picture.",
        unreadCounts,
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      setText("portalStatus", "");
    } catch (error) {
      input.value = body;
      portalMinglAttachmentFile = attachmentFile;
      setText("portalStatus", minglUploadErrorMessage(error) || "Mingl message could not be sent.");
      if (pending) pending.remove();
      highlightMinglDraft();
    }
  }

  async function editPortalMinglMessage(messageId) {
    const user = auth.currentUser;
    if (!user || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== user.uid) return;
    const next = prompt("Edit Mingl message", snap.data().body || "");
    if (next == null || !next.trim()) return;
    await db.collection("chatMessages").doc(messageId).set({
      body:next.trim(),
      edited:true,
      editedAt:firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
  }

  async function improvePortalMinglDraft() {
    const input = byId("portalMinglMessageInput");
    const draft = input?.value.trim();
    if (!input || !draft) return;
    if (!window.FLOQRGrammar?.suggestGrammarCorrection) {
      setText("portalStatus", tt("pp.mingl.grammarUnavailable", null, "AI grammar correction is not available yet."));
      return;
    }
    setText("portalStatus", tt("pp.mingl.checkingGrammar", null, "Checking draft grammar..."));
    const result = await window.FLOQRGrammar.suggestGrammarCorrection(draft, {
      uid:auth.currentUser?.uid || "",
      product:"mingl",
      inputType:"chat",
      preferredLanguage:currentLanguageSettings.preferredLanguage || "auto",
      tonePreference:currentLanguageSettings.tonePreference || "keepTone",
      correctionMode:currentLanguageSettings.correctionMode || "approvalRequired",
      personalDictionary:currentLanguageSettings.personalDictionary || [],
      personalCorrections:currentLanguageSettings.personalCorrections || []
    });
    const suggestion = result.correctedText || draft;
    if (suggestion === draft) {
      setText("portalStatus", result.provider === "gemini-unavailable" || result.provider === "personal-fallback"
        ? tt("pp.mingl.geminiUnavailable", null, "Gemini grammar correction is unavailable. FLOQR only used your saved personal corrections and Word List.")
        : tt("pp.mingl.noGrammarChange", null, "No grammar change suggested."));
      highlightMinglDraft();
      return;
    }
    if (currentLanguageSettings.correctionMode === "autoFixMinor" && Number(result.confidence || 0) >= 0.7) {
      window.FLOQRGrammar.applyCorrectionToInput(input, suggestion);
      setText("portalStatus", tt("pp.mingl.minorFix", null, "Minor typo fix applied. Tap Send when ready."));
      highlightMinglDraft();
      return;
    }
    const decision = await showGrammarSuggestionModal({
      original:draft,
      suggested:suggestion,
      explanation:result.explanation || "",
      provider:result.provider || ""
    });
    const choice = typeof decision === "string" ? decision : decision?.choice;
    if (choice === "use") {
      window.FLOQRGrammar.applyCorrectionToInput(input, suggestion);
      setText("portalStatus", tt("pp.mingl.suggestionApplied", null, "Suggestion applied. Tap Send when ready."));
    } else if (choice === "add-word") {
      const added = await addPersonalDictionaryWord(decision?.word || firstChangedToken(draft, suggestion));
      setText("portalStatus", added ? tt("pp.mingl.wordAdded", null, "Word added to My Word List. Original draft kept.") : tt("pp.mingl.wordAddFailed", null, "Could not add word to My Word List."));
      input.focus();
    } else if (choice === "add-correction") {
      const pair = decision?.from && decision?.to ? decision : firstChangedPair(draft, suggestion);
      const added = await addPersonalCorrection(pair.from, pair.to);
      setText("portalStatus", added ? tt("pp.mingl.correctionSaved", null, "Personal correction saved. It will be used when this typo appears again.") : tt("pp.mingl.correctionFailed", null, "Could not save personal correction."));
      input.focus();
    } else if (choice === "edit") {
      input.focus();
      setText("portalStatus", tt("pp.mingl.editDraft", null, "Edit your draft, then tap Send when ready."));
    } else {
      setText("portalStatus", tt("pp.mingl.originalKept", null, "Original draft kept."));
    }
    highlightMinglDraft();
  }

  function insertPortalEmoji(emoji) {
    const input = byId("portalMinglMessageInput");
    if (!input) return;
    input.value = `${input.value}${emoji}`;
    input.focus();
  }

  function shoutoutModifyUrl(item) {
    const url = new URL("./patron-portal.html", window.location.href);
    url.searchParams.set("tab", "shoutouts");
    if (item.referenceNumber) url.searchParams.set("ref", item.referenceNumber);
    if (item.id) url.searchParams.set("id", item.id);
    return url.toString();
  }

  function portalShoutoutTextCaps(item = {}) {
    const template = window.SHOUTOUT_TEMPLATES?.[item.template || item.templateId] || {id:item.template || item.templateId || "blackwhite", className:item.templateClassName || ""};
    return window.FLOQRTextLayout?.resolve?.(template, item.screenFormatId) || {
      supported:true,
      main:Number(item.maxMainCharacters || 45),
      sub:Number(item.maxSubCharacters ?? 20),
      lineCount:Number(item.lineCount || 3),
      perLine:Number(item.maxCharactersPerLine || 15),
      mainTextSizePercent:Number(item.mainTextSizePercent || 20.8),
      subTextSizePercent:Number(item.subTextSizePercent || 7.8)
    };
  }

  function fitPortalShoutoutText(value = "", caps = {}, type = "main") {
    const limit = Math.max(0, Number(type === "sub" ? caps.sub : caps.main));
    const cleaned = String(value || "").replace(/\s+/g, " ").trim();
    if (type === "sub" || caps.lineCount <= 1) return cleaned.slice(0, limit);
    const rows = [];
    let row = "";
    cleaned.slice(0, limit + caps.lineCount - 1).split(/\s+/).filter(Boolean).forEach(word => {
      const chunks = [];
      for (let index = 0; index < word.length; index += caps.perLine) chunks.push(word.slice(index, index + caps.perLine));
      chunks.forEach(chunk => {
        const next = row ? `${row} ${chunk}` : chunk;
        if (next.length <= caps.perLine) row = next;
        else if (rows.length < caps.lineCount) { rows.push(row); row = chunk; }
      });
    });
    if (row && rows.length < caps.lineCount) rows.push(row);
    return rows.slice(0, caps.lineCount).join("\n");
  }

  function updatePortalShoutoutTextHint(item = currentShoutouts.find(x => x.id === activeShoutoutEditId) || {}) {
    const caps = portalShoutoutTextCaps(item);
    const mainInput = byId("editShoutoutMain");
    const subInput = byId("editShoutoutSub");
    if (mainInput) mainInput.maxLength = Math.max(0, caps.main + Math.max(0, caps.lineCount - 1));
    if (subInput) subInput.maxLength = Math.max(0, caps.sub);
    const count = Array.from(String(mainInput?.value || "").replace(/\r?\n/g, "")).length;
    setText("editShoutoutTextHint", caps.supported === false
      ? (caps.advice || "This template is not supported on the saved display size.")
      : `${count}/${caps.main} visible main characters; ${caps.lineCount} line(s), about ${caps.perLine} per line; subtext ${caps.sub}.`);
    return caps;
  }

  function startShoutoutEdit(item) {
    activeShoutoutEditId = item.id || "";
    byId("editShoutoutMain").value = item.mainText || "";
    byId("editShoutoutSub").value = item.subText || "";
    const caps = updatePortalShoutoutTextHint(item);
    byId("saveShoutoutEditBtn").disabled = caps.supported === false;
    byId("resubmitShoutoutEditBtn").disabled = caps.supported === false;
    setText("shoutoutEditStatus", caps.supported === false ? (caps.advice || "Choose a supported template and display before editing.") : `Editing ${item.referenceNumber || item.id || "pending ShoutOut"}. Changes apply only while the ShoutOut is pending.`);
    byId("shoutoutEditCard").classList.remove("hidden");
    byId("shoutoutEditCard").scrollIntoView({behavior:"smooth", block:"start"});
  }

  function showShoutoutDiagnostic(refOrId = "") {
    byId("shoutoutDiagnosticCard").classList.remove("hidden");
    byId("diagnosticShoutoutRef").value = refOrId || byId("diagnosticShoutoutRef").value || "";
    byId("shoutoutDiagnosticCard").scrollIntoView({behavior:"smooth", block:"start"});
  }

  function cancelShoutoutEdit() {
    activeShoutoutEditId = "";
    byId("editShoutoutMain").value = "";
    byId("editShoutoutSub").value = "";
    byId("shoutoutEditCard").classList.add("hidden");
  }

  async function saveShoutoutEdit(options = {}) {
    const user = auth.currentUser;
    if (!user || !activeShoutoutEditId) return;
    const item = currentShoutouts.find(x => x.id === activeShoutoutEditId);
    if (!item) { setText("shoutoutEditStatus", tt("pp.so.notFound", null, "Could not find that pending ShoutOut.")); return; }
    const ownsItem = item.submittedByUid === user.uid
      || String(item.submittedBy || "").trim().toLowerCase() === String(user.email || "").trim().toLowerCase()
      || (!!user.phoneNumber && String(item.submittedBy || "").trim() === String(user.phoneNumber || "").trim());
    const pending = String(item.status || "pending").toLowerCase() === "pending" && item.editable !== false;
    if (!ownsItem || !pending) { setText("shoutoutEditStatus", tt("pp.so.locked", null, "This ShoutOut can no longer be modified.")); return; }
    const caps = portalShoutoutTextCaps(item);
    if (caps.supported === false) { setText("shoutoutEditStatus", caps.advice || "This template is not supported on the saved display."); return; }
    const mainText = fitPortalShoutoutText(byId("editShoutoutMain").value, caps, "main");
    const subText = fitPortalShoutoutText(byId("editShoutoutSub").value, caps, "sub");
    if (!mainText) { setText("shoutoutEditStatus", tt("pp.so.mainRequired", null, "Main message is required.")); return; }
    const update = {
      mainText,
      subText,
      textLayoutVersion:window.FLOQRTextLayout?.version || "",
      textProfileId:caps.profileId || item.textProfileId || "full",
      maxMainCharacters:caps.main,
      maxSubCharacters:caps.sub,
      lineCount:caps.lineCount,
      maxCharactersPerLine:caps.perLine,
      minimumFontPixels:caps.minimumFontPixels || item.minimumFontPixels || 0,
      mainTextSizePercent:caps.mainTextSizePercent || 20.8,
      subTextSizePercent:caps.subTextSizePercent || 7.8,
      modifiedByUid:user.uid,
      modifiedAt:firebase.firestore.FieldValue.serverTimestamp()
    };
    if (options.resubmit) {
      update.status = "pending";
      update.editable = true;
      update.resubmittedAt = firebase.firestore.FieldValue.serverTimestamp();
      update.resubmittedByUid = user.uid;
    }
    await db.collection("shoutouts").doc(activeShoutoutEditId).set(update, {merge:true});
    recordShoutoutStep(activeShoutoutEditId, options.resubmit ? "submitted" : "edited");
    try {
      await db.collection("shoutoutAudit").add({
        shoutoutId:activeShoutoutEditId,
        referenceNumber:item.referenceNumber || "",
        action:options.resubmit ? "modified_resubmitted" : "modified",
        actorUid:user.uid,
        actorEmail:user.email || "",
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch(e) {}
    setText("portalStatus", options.resubmit ? "ShoutOut updated and resubmitted for approval." : "ShoutOut updated and still pending for approval.");
    cancelShoutoutEdit();
    await loadPortal(user);
  }

  async function runShoutoutDiagnostic() {
    const user = auth.currentUser;
    if (!user) return;
    const needle = byId("diagnosticShoutoutRef").value.trim();
    if (!needle) { setText("shoutoutDiagnosticReport", tt("pp.so.enterRef", null, "Enter a reference number or document id.")); return; }
    setText("shoutoutDiagnosticReport", tt("pp.so.searching", null, "Searching ShoutOut records..."));
    const matches = x => x.id === needle || x.referenceNumber === needle || x.shoutoutId === needle;
    const auditReadable = db.collection("shoutoutAudit").where("shoutoutId", "==", needle).limit(50).get()
      .then(snap => snap.docs.map(d => ({id:d.id, ...d.data()})))
      .catch(() => null);
    const [ownShoutouts, byDocId, liveContent, ownInbox, audit] = await Promise.all([
      getUserScopedRows("shoutouts", user, [["submittedByUid", "uid"], ["submittedBy", "email"], ["submittedBy", "phone"]]),
      getDocsByIdsSafe("shoutouts", [needle], 1),
      getCollectionSafe("liveContent", matches),
      getUserScopedRows("inboxNotifications", user, [["recipientUid", "uid"], ["recipientEmail", "email"]]),
      auditReadable
    ]);
    const pending = uniqueRows([ownShoutouts.filter(matches), byDocId]);
    const notifications = ownInbox.filter(matches);
    const rows = [
      ["Pending ShoutOut queue", pending.length ? pending.map(x => `${x.referenceNumber || x.id} - ${x.status || "pending"} - ${x.locationName || x.clubLocationId || ""}`).join(" | ") : "Not found"],
      ["Live display content", liveContent.length ? liveContent.map(x => `${x.referenceNumber || x.id} - ${x.status || "live"} - ${x.locationName || x.clubLocationId || ""}`).join(" | ") : "Not found"],
      ["System messages", notifications.length ? notifications.map(x => `${x.title || x.subject || "Notification"} - ${fmtDate(x.createdAt)}`).join(" | ") : "Not found"],
      ["Audit trail", audit === null ? "Available to Master Admins only" : audit.length ? audit.map(x => `${x.action || "audit"} - ${fmtDate(x.createdAt)} - ${x.actorEmail || ""}`).join(" | ") : "Not found"]
    ];
    byId("shoutoutDiagnosticReport").innerHTML = simpleRows(rows);
  }

  async function openMessage(el, user) {
    const index = Number(el.dataset.messageIndex);
    const msg = currentMessages[index];
    el.querySelector(".message-body")?.classList.remove("hidden");
    if (!msg || msg.read || !msg.id || !msg._collection) return;
    const isRecipient = msg.recipientUid === user.uid || msg.recipientEmail === user.email;
    if (!isRecipient) return;
    const update = {
      read: true,
      readAt: firebase.firestore.FieldValue.serverTimestamp(),
      openedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (!msg.firstOpenedAt) update.firstOpenedAt = firebase.firestore.FieldValue.serverTimestamp();
    try {
      await db.collection(msg._collection).doc(msg.id).set(update, {merge:true});
      msg.read = true;
      el.classList.remove("unread");
      el.classList.add("read");
      el.querySelector(".message-envelope-head span").textContent = tt("pp.inbox.read", null, "Read");
    } catch(e) {
      console.warn("Could not mark message read:", e.message);
    }
  }

  function isUsMarketplaceEligible(profile = {}) {
    if (window.FLOQRProfileLocale?.isUnitedStates?.(profile.country || profile.countryCode)) return true;
    const iso = window.FLOQRGeoCatalog?.countryCodeOf?.(profile.countryCode || profile.country);
    if (iso === "US") return true;
    const value = String(profile.country || "").trim().toLowerCase();
    return ["us", "usa", "u.s.", "u.s.a.", "united states", "united states of america"].includes(value);
  }

  const moneyCents = cents => new Intl.NumberFormat("en-US", {style:"currency", currency:"USD"}).format(Number(cents || 0) / 100);

  async function renderBartrSellerBackend(user, profile = {}) {
    const eligible = isUsMarketplaceEligible(profile);
    const enabled = !!profile.commerceEnabled;
    const tools = byId("bartrSellerTools");
    const eligibility = byId("bartrEligibilityStatus");
    const summary = byId("bartrStoreSummary");
    if (eligibility) {
      if (!eligible) eligibility.textContent = tt("pp.bartr.notEligible", null, "BartR marketplace selling is limited to U.S.-based patrons and service members. Set Country to United States in My Profile to qualify.");
      else if (!enabled) eligibility.textContent = tt("pp.bartr.notEnabled", null, "Enable BartR seller store under My Profile, then publish products here. Shoppers browse the shared BartR frontend.");
      else eligibility.textContent = tt("pp.bartr.ready", null, "Your listings can appear on the shared BartR frontend. FloqR collects payment; you fulfill (ship merch or deliver digital/Mixcloud access).");
    }
    if (byId("djCommercePolicyNote") && window.FLOQRDjCommerce?.POLICY_SUMMARY) {
      byId("djCommercePolicyNote").textContent = window.FLOQRDjCommerce.POLICY_SUMMARY;
    }
    if (summary) {
      summary.innerHTML = simpleRows([
        ["Store name", profile.commerceStoreName || "—"],
        ["Contact", profile.commerceContact || user.email || "—"],
        ["Refund policy", profile.commerceRefundPolicy || "Not set"],
        ["Marketplace region", eligible ? "United States" : (profile.country || "Not set")],
        ["Seller store", enabled ? "Enabled" : "Disabled"],
        ["DJ audio rule", "Curation + Mixcloud links OK; downloads need rights cert"]
      ]);
    }
    tools?.classList.toggle("hidden", !(eligible && enabled));
    if (!(eligible && enabled)) {
      if (byId("commerceSellerReport")) byId("commerceSellerReport").innerHTML = "";
      if (byId("commerceOrdersReport")) byId("commerceOrdersReport").innerHTML = "<p class='sub'>Enable a U.S. BartR seller store to manage listings and fulfillment.</p>";
      return;
    }
    const [productSnap, orderSnap] = await Promise.all([
      db.collection("commerceProducts").where("sellerEntityId", "==", user.uid).limit(100).get().catch(() => null),
      db.collection("serviceOrders").where("sellerEntityId", "==", user.uid).limit(100).get().catch(() => null)
    ]);
    const products = productSnap ? productSnap.docs.map(doc => ({id:doc.id, ...doc.data()})) : [];
    const orders = orderSnap ? orderSnap.docs.map(doc => ({id:doc.id, ...doc.data()})) : [];
    if (byId("commerceSellerReport")) {
      byId("commerceSellerReport").innerHTML = products.length
        ? products.map(product => `<div class="queue-item"><div class="message-envelope-head"><strong>${esc(product.name || "Product")}</strong><span>${product.active === false ? "Inactive" : "Live on BartR"}</span></div><p>${esc(product.category || "")} · ${esc(product.productType || "physical")} · ${moneyCents(product.priceCents)} · ${Number(product.inventory || 0)} available${product.mixcloudUrl ? ` · <a href="${esc(product.mixcloudUrl)}" target="_blank" rel="noopener">Mixcloud</a>` : ""}${product.externalPlaylistUrl ? ` · <a href="${esc(product.externalPlaylistUrl)}" target="_blank" rel="noopener">Playlist</a>` : ""}</p><p class="queue-actions">${product.active === false ? "" : `<button type="button" data-deactivate-product="${esc(product.id)}">Deactivate</button>`}</p></div>`).join("")
        : "<p class='sub'>No BartR products yet. Publish your first listing above.</p>";
      document.querySelectorAll("[data-deactivate-product]").forEach(button => {
        button.addEventListener("click", () => deactivateBartrProduct(button.dataset.deactivateProduct, user));
      });
    }
    const paid = orders.filter(order => String(order.paymentStatus || "").toLowerCase() === "paid" || order.orderType === "commerce");
    if (byId("commerceOrdersReport")) {
      byId("commerceOrdersReport").innerHTML = paid.length
        ? paid.map(order => `<article class="queue-item"><div class="message-envelope-head"><strong>${esc(order.itemName || order.productSnapshot?.name || "BartR sale")}</strong><span>${esc(order.shippingStatus || order.fulfillmentStatus || order.paymentStatus || "paid")}</span></div><p>${esc(order.invoiceNumber || order.id)} - ${moneyCents(order.amountCents)}</p><small>FloqR collected payment · Vendor ships · ${esc(order.customerEmail || order.ownerEmail || "Customer")}</small></article>`).join("")
        : `<p class="sub">${esc(tt("pp.bartr.noSales", null, "No paid BartR sales yet."))}</p>`;
    }
  }

  async function deactivateBartrProduct(productId, user) {
    if (!productId) return;
    await db.collection("commerceProducts").doc(productId).set({active:false, updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    setText("portalStatus", tt("pp.bartr.deactivated", null, "Product deactivated on BartR."));
    await renderBartrSellerBackend(user, currentProfile || {});
  }

  async function publishBartrProduct() {
    const user = auth.currentUser;
    if (!user) return setText("portalStatus", tt("pp.msg.signIn", null, "Please sign in."));
    const profile = currentProfile || {};
    if (!isUsMarketplaceEligible(profile)) return setText("portalStatus", tt("pp.bartr.usOnly", null, "BartR selling is limited to U.S.-based patrons and service members."));
    if (!profile.commerceEnabled) return setText("portalStatus", tt("pp.bartr.enableFirst", null, "Enable BartR seller store in My Profile first."));
    const name = byId("commerceProductName")?.value.trim() || "";
    const priceCents = Math.round(Number(byId("commerceProductPrice")?.value || 0) * 100);
    const productType = byId("commerceProductType")?.value || "physical";
    if (!name || priceCents < 50) return setText("portalStatus", tt("pp.bartr.namePrice", null, "Add a product name and a price of at least $0.50."));
    if (!byId("commerceNoPlacementGuarantee")?.checked) {
      return setText("portalStatus", tt("pp.bartr.confirmNoPlacement", null, "Confirm you will not sell guaranteed playlist placement before publishing."));
    }
    const mixcloudUrl = byId("commerceMixcloudUrl")?.value.trim() || "";
    const externalPlaylistUrl = byId("commercePlaylistUrl")?.value.trim() || "";
    const rightsCert = byId("commerceRightsCert")?.value || "";
    const downloadUrl = byId("commerceDownloadUrl")?.value.trim() || "";
    const validation = window.FLOQRDjCommerce?.validateDjListing?.({
      productType, mixcloudUrl, externalPlaylistUrl, rightsCert, downloadUrl
    });
    if (validation && !validation.ok) {
      return setText("portalStatus", validation.errors.join(" "));
    }
    if (["playlistCuration", "mixcloudShow"].includes(productType) && !byId("commerceNoAudioDelivery")?.checked) {
      return setText("portalStatus", tt("pp.bartr.confirmNoAudio", null, "Confirm you will not deliver uncleared audio files for playlist/Mixcloud products."));
    }
    const digitalTypes = ["playlistCuration", "mixcloudShow", "djConsultation", "photoLicense", "videoLicense", "clearedMixDownload"];
    const requiresShipping = productType === "physical" && byId("commerceProductShipping")?.checked !== false;
    return actionFeedback({
      starting:"Publishing to BartR…",
      wait:"Saving your listing to the shared marketplace.",
      success:"Product published",
      redirecting:"Your listing is live on BartR. FloqR collects payment; you fulfill.",
      failed:"Could not publish product",
      returnTo:"BartR Store"
    }, async () => {
      await db.collection("commerceProducts").add({
        sellerEntityId:user.uid,
        sellerEntityType:"member",
        sellerUid:user.uid,
        sellerName:profile.commerceStoreName || profile.displayName || user.displayName || "BartR vendor",
        sellerCountry:profile.country || "United States",
        marketplaceCountry:"US",
        marketplace:"bartr",
        name,
        category:byId("commerceProductCategory")?.value || "Other",
        productType,
        previewMediaType:byId("commerceProductPreviewType")?.value || "image",
        mediaLicense:byId("commerceProductLicense")?.value || "personal",
        priceCents,
        inventory:Math.max(0, Number(byId("commerceProductInventory")?.value || 0)),
        imageUrl:byId("commerceProductImage")?.value.trim() || "",
        mixcloudUrl,
        mixcloudSubscribeUrl:byId("commerceMixcloudSubscribeUrl")?.value.trim() || "",
        externalPlaylistUrl,
        downloadUrl: productType === "clearedMixDownload" ? downloadUrl : "",
        rightsCert: productType === "clearedMixDownload" ? rightsCert : (productType === "mixcloudShow" ? "mixcloudHosted" : ""),
        noPlacementGuarantee:true,
        noUnclearedAudioDelivery:!!byId("commerceNoAudioDelivery")?.checked,
        description:byId("commerceProductDescription")?.value.trim() || "",
        requiresShipping,
        digitalDelivery: digitalTypes.includes(productType),
        refundPolicySnapshot:profile.commerceRefundPolicy || "",
        contactSnapshot:profile.commerceContact || user.email || "",
        active:true,
        createdAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      });
      ["commerceProductName","commerceProductPrice","commerceProductImage","commerceProductDescription","commerceMixcloudUrl","commercePlaylistUrl","commerceMixcloudSubscribeUrl","commerceDownloadUrl"].forEach(id => { if (byId(id)) byId(id).value = ""; });
      if (byId("commerceProductImageFile")) byId("commerceProductImageFile").value = "";
      window.FLOQRUrlMediaField?.renderPreview?.(byId("commerceProductImagePreview"), "");
      await renderBartrSellerBackend(user, profile);
    });
  }

  function renderPolicies(profile) {
    const roles = getApprovedRoles(profile).map(x => ROLE_LABELS[x] || x);
    const canDirect = canSendDirectInbox(profile);
    const tt = (key, vars, fallback) => {
      const value = window.FLOQRI18n?.t?.(key, vars || {});
      return value && value !== key ? value : (fallback || key);
    };
    const roleText = esc(roles.join(", ") || "Patron");
    const summary = byId("messagePolicySummary");
    if (summary) summary.innerHTML = `<ul>
      <li>${tt("inbox.policySystem", null, "System notifications are internal FloqR Inbox messages and use System Message as the sender.")}</li>
      <li>${tt("inbox.policyClubOps", null, "Club ops alerts (scheduling, guest list, VIP, door) land in FloqR Inbox as System Messages — they are not ShoutOuts.")}</li>
      <li>${tt("inbox.policyPatronBlocked", null, "Patron-to-patron direct FloqR Inbox messages remain blocked unless the sender is an approved Master Admin, Club Admin, Promoter, DJ, Waiter, Waitress, or Bottle Girl.")}</li>
      <li>${tt("inbox.policyStaffRoles", null, "Approved staff roles may message patrons only in a patron-originated context (payment, guest list, ShoutOut, reservation, or support).")}</li>
      <li>${tt("inbox.policyRoles", null, "Your current approved role set:")} ${roleText}</li>
    </ul>`;
    if (byId("chatPolicySummary")) {
      byId("chatPolicySummary").innerHTML = `<ul>
        <li>${esc(tt("pp.chatPolicy.1", null, "Mingl Chat is separate from Inbox."))}</li>
        <li>${esc(tt("pp.chatPolicy.2", null, "Master Admin is excluded from member Mingl Chat."))}</li>
        <li>${esc(tt("pp.chatPolicy.3", null, "Patron-to-patron Mingl Chat requires both patrons to Mingl back."))}</li>
        <li>${esc(tt("pp.chatPolicy.4", null, "Role members cannot initiate Mingl Chat with patrons unless the thread is tied to a patron-originated action such as a payment, guest list request, ShoutOut purchase, reservation, or support question."))}</li>
        <li>${esc(tt("pp.chatPolicy.5", null, "Role-specific Mingl permissions must be enforced by Firestore rules or a server function before production launch."))}</li>
      </ul>`;
    }
    if (byId("composePolicyNote")) {
      byId("composePolicyNote").textContent = canDirect ? tt("inbox.composeNoteStaff") : tt("inbox.composeNotePatron");
    }
    if (byId("sendMessageBtn")) byId("sendMessageBtn").disabled = false;
    if (byId("composeRecipientSearch")) byId("composeRecipientSearch").disabled = false;
    if (byId("composeSubject")) byId("composeSubject").disabled = false;
    if (byId("composeBody")) byId("composeBody").disabled = false;
  }

  const SERVICE_ROLE_LABELS = {
    clubAdmin: "Club Admin",
    dj: "DJ",
    promoter: "Promoter",
    hospitality: "Waiter / Waitress / Bottle Girl",
    busboyOrSecurity: "Bus Boys or Security",
    venueManager: "Venue Manager",
    bartender: "Bartender / Barman",
    mediaCreator: "Videographer / Camera Operator"
  };

  function publicProfileTypeForRole(roleType) {
    if (roleType === "hospitality" || roleType === "bartender") return "hospitality";
    if (roleType === "busboyOrSecurity" || roleType === "venueManager" || roleType === "dj" || roleType === "promoter") return roleType;
    return "patron";
  }

  let smVenuePicker = null;
  const serviceAccess = window.FLOQRServiceAccess || {};

  function clubLocationLabel(id) {
    const loc = (window.SHOUTOUT_CLUB_LOCATIONS || {})[id] || {};
    if (window.FLOQRVenuePicker?.venueLabel) return window.FLOQRVenuePicker.venueLabel({id, ...loc});
    return [loc.locationName || loc.name, loc.city, loc.region || loc.state, loc.country].filter(Boolean).join(" · ") || id;
  }

  function initSmVenuePicker() {
    const mount = byId("smVenuePickerMount");
    if (!mount || !window.FLOQRVenuePicker || smVenuePicker) return;
    smVenuePicker = window.FLOQRVenuePicker.mount({
      container: mount,
      db,
      staticCatalog: window.SHOUTOUT_CLUB_LOCATIONS || {}
    });
  }

  function smWorkerRoleLabel(request = {}) {
    if (request.serviceSubtype) return request.serviceSubtype;
    const type = String(request.roleType || "").toLowerCase();
    if (SERVICE_ROLE_LABELS[type]) return SERVICE_ROLE_LABELS[type];
    if (type === "busboy" || type === "security") return "Bus Boys or Security";
    return request.roleLabel || "Waiter / Waitress / Bottle Girl";
  }

  function smDesignationId(clubLocationId, uid) {
    return `${clubLocationId}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  function smAdminClubIds(profile = {}, designations = [], uid = "") {
    const ids = new Set();
    (Array.isArray(profile.clubAdminLocationIds) ? profile.clubAdminLocationIds : []).forEach(id => { if (id) ids.add(String(id)); });
    (Array.isArray(designations) ? designations : []).forEach(row => {
      if (String(row.workerUid || row.uid || "") !== String(uid)) return;
      if (String(row.status || "").toLowerCase() === "rejected") return;
      const roles = `${row.roleElectionType || ""} ${(row.workerRoles || []).join(" ")}`;
      if (/club\s*admin/i.test(roles) && row.clubLocationId) ids.add(String(row.clubLocationId));
    });
    return [...ids];
  }

  function showServiceMemberPane(paneId) {
    ["serviceMembersRequestPane", "serviceMembersAdminPane"].forEach(id => {
      byId(id)?.classList.toggle("hidden", id !== paneId);
    });
    document.querySelectorAll("#serviceMembersSubtabs .admin-subtab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.smPane === paneId);
    });
  }

  async function electBecomeServiceMember() {
    const user = auth.currentUser;
    if (!user) {
      setText("portalStatus", tt("pp.msg.signInFirst", null, "Please sign in first."));
      return;
    }
    const consent = takeStaffConsent("elect", "portalStatus", "portal-elect");
    if (!consent) return;
    await db.collection("users").doc(user.uid).set(serviceMembershipPatch({
      memberType: /^patron$/i.test(memberTypeRaw(currentProfile)) ? "Service Member" : memberTypeRaw(currentProfile),
      memberLevel: /^patron$/i.test(memberTypeRaw(currentProfile)) ? "Service Member" : (currentProfile.memberLevel || memberTypeRaw(currentProfile)),
      marketingMediaConsent: consent,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }), {merge: true});
    staffConsentApi().recordOnServer(firebase, "accept", consent);
    staffConsentForms.elect?.reset();
    currentProfile = {
      ...currentProfile,
      IsPatron: 0,
      IsServiceMember: 1,
      IsserviceMember: 1,
      serviceMember: true,
      marketingMediaConsent: consent
    };
    renderStaffConsentManager();
    setText("portalStatus", tt("pp.msg.nowServiceMember", null, "You are now a service member. The Services & Service Members tab is available."));
    await renderStaffCalendarLinks(user, currentPortalDesignations);
    showPortalPanel("portalServiceMembers", "portalServiceMembers");
  }

  async function submitServiceMemberRequest() {
    const user = auth.currentUser;
    if (!user) {
      showSmStatus("smRoleStatus", "statusSignIn", {}, tt("pp.msg.signInFirst", null, "Please sign in first."));
      return;
    }
    const serviceSubtype = (byId("smServiceSpecialty")?.value || "").trim();
    const notes = (byId("smRoleNotes")?.value || "").trim();
    const relatedLocations = smVenuePicker?.getSelectedIds?.() || [];
    const roleType = serviceAccess.roleTypeForSpecialty?.(serviceSubtype) || "hospitality";
    const publicName = serviceAccess.displayWorkerName?.(user, currentProfile) || user.displayName || user.email || "FLOQR member";
    if (!serviceSubtype) {
      showSmStatus("smRoleStatus", "statusChooseRole", {}, "Choose your service role.");
      return;
    }
    if (!relatedLocations.length) {
      showSmStatus("smRoleStatus", "statusChooseClub", {}, "Select at least one club for the association request.");
      return;
    }
    const venueNames = (smVenuePicker?.getSelectedVenues?.() || relatedLocations.map(id => ({id, name: clubLocationLabel(id)}))).map(venue => venue.name);
    const freshSnap = await db.collection("users").doc(user.uid).get().catch(() => null);
    const freshProfile = freshSnap?.exists ? freshSnap.data() : currentProfile;
    const alreadyRequested = window.FLOQREmployeeNetwork?.duplicateElectionVenues(freshProfile, venueNames) || [];
    if (alreadyRequested.length) {
      showSmStatus("smRoleStatus", "statusAlreadyRequested", {clubs: alreadyRequested.join(", ")},
        `You already sent a request to ${alreadyRequested.join(", ")}. Remove that club and try again.`);
      return;
    }
    const consent = takeStaffConsent("request", "smRoleStatus", "portal-request");
    if (!consent) return;
    const request = {
      uid: user.uid,
      email: user.email || "",
      roleType,
      publicName,
      serviceSubtype,
      notes,
      relatedLocations,
      ...staffConsentApi().requestStamp(consent),
      status: "pending",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    await db.collection("roleRequests").add(request);
    const batch = db.batch();
    relatedLocations.forEach(clubLocationId => {
      const associationRef = db.collection("workerAssociationRequests").doc();
      batch.set(associationRef, {
        ...request,
        clubLocationId,
        roleLabel: serviceSubtype,
        workerUid: user.uid,
        status: "pending",
        requestedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      const notificationRef = db.collection("clubAdminNotifications").doc();
      batch.set(notificationRef, {
        type: "workerAssociationRequest",
        clubLocationId,
        workerAssociationRequestId: associationRef.id,
        workerUid: user.uid,
        workerName: publicName,
        roleLabel: serviceSubtype,
        serviceSubtype,
        status: "unread",
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    });
    batch.set(db.collection("users").doc(user.uid), serviceMembershipPatch({
      requestedRoles: firebase.firestore.FieldValue.arrayUnion(serviceSubtype),
      requestedClubLocationIds: relatedLocations,
      hasMadeElectionRequest: 1,
      electedRequestMadeTo: firebase.firestore.FieldValue.arrayUnion(...venueNames),
      publicProfileType: serviceAccess.publicProfileTypeForSpecialty?.(serviceSubtype) || publicProfileTypeForRole(roleType),
      serviceSubtype,
      memberType: serviceSubtype,
      memberLevel: serviceSubtype,
      marketingMediaConsent: consent,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }), {merge: true});
    await batch.commit();
    staffConsentApi().recordOnServer(firebase, "accept", consent, {clubLocationIds: relatedLocations});
    staffConsentForms.request?.reset();
    applyStaffConsentLocally(consent);
    if (roleType === "dj") await db.collection("djProfiles").doc(user.uid).set(request, {merge: true});
    if (roleType === "promoter") await db.collection("promoterProfiles").doc(user.uid).set(request, {merge: true});
    showSmStatus("smRoleStatus", "statusSubmitted", {count: relatedLocations.length},
      `Association request submitted to ${relatedLocations.length} club(s) for approval.`);
  }

  async function loadServiceMemberAdmin(clubLocationId) {
    const wrap = byId("smPendingRequests");
    if (!wrap) return;
    if (!clubLocationId) {
      wrap.innerHTML = `<p class="sub">${esc(tt("pp.staff.noClub", null, "No Club Admin club is linked to this account yet."))}</p>`;
      return;
    }
    const requests = await queryCollectionSafe("workerAssociationRequests", "clubLocationId", clubLocationId, 200);
    const pending = requests.filter(request => String(request.status || "pending").toLowerCase() === "pending");
    wrap.innerHTML = pending.length ? pending.map(request => `<div class="queue-item">
      <strong>${esc(request.publicName || request.displayName || request.email || "Worker request")}</strong>
      <p>${esc(smWorkerRoleLabel(request))}</p>
      <small>${esc(request.email || "")}</small>
      <div class="queue-actions"><button type="button" data-sm-request="${esc(request.id)}" data-sm-status="approved">Approve</button><button type="button" data-sm-request="${esc(request.id)}" data-sm-status="rejected">Reject</button></div>
    </div>`).join("") : `<p class="sub">${esc(tt("pp.staff.noPending", null, "No pending worker requests for this club yet."))}</p>`;
    wrap.querySelectorAll("[data-sm-request]").forEach(button => {
      button.addEventListener("click", () => setServiceMemberRequest(button.dataset.smRequest, button.dataset.smStatus, clubLocationId));
    });
  }

  async function setServiceMemberRequest(requestId, status, clubLocationId) {
    const requestSnap = await db.collection("workerAssociationRequests").doc(requestId).get()
      .catch(e => { window.FLOQRAccessNotice?.report("workerAssociationRequests", e); return null; });
    const request = requestSnap?.exists ? {id: requestSnap.id, ...requestSnap.data()} : null;
    if (!request) return;
    const role = smWorkerRoleLabel(request);
    const uid = request.uid || request.workerUid;
    if (status === "approved" && uid) {
      await db.collection("clubEmployeeDesignations").doc(smDesignationId(clubLocationId, uid)).set({
        clubLocationId,
        clubLocationName: clubLocationLabel(clubLocationId),
        workerUid: uid,
        workerEmail: request.email || "",
        workerName: request.publicName || request.displayName || request.email || "Club worker",
        workerRoles: firebase.firestore.FieldValue.arrayUnion(role),
        roleElectionType: role,
        ...(staffConsentApi()?.designationStamp?.(request) || {}),
        status: "approved",
        approvedByUid: auth.currentUser?.uid || "",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge: true});
      const userPatch = serviceMembershipPatch({
        approvedRoles: firebase.firestore.FieldValue.arrayUnion(role),
        approvedLocations: firebase.firestore.FieldValue.arrayUnion(clubLocationId),
        memberType: role,
        memberLevel: role,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      // Firestore rules only let a patron update their own users doc; the designation row above is the club link.
      try {
        await db.collection("users").doc(uid).set(userPatch, {merge: true});
      } catch (e) {
        console.warn("Worker approved, but user profile mirror was not updated:", e.message);
      }
      await db.collection("inboxNotifications").add({
        recipientUid: uid,
        type: "workerAssociation",
        title: "Club association approved",
        body: `${clubLocationLabel(clubLocationId)} approved your ${role} association.`,
        clubLocationId,
        senderUid: "system",
        senderName: "System Message",
        createdByUid: auth.currentUser?.uid || "",
        read: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    }
    await db.collection("workerAssociationRequests").doc(requestId).set({
      status,
      reviewedByUid: auth.currentUser?.uid || "",
      reviewedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    setText("smAdminStatus", smStatusText("statusAdminDone", {status},
      `Worker association ${status}.`));
    byId("smAdminStatus")?.scrollIntoView?.({behavior: "smooth", block: "nearest"});
    await loadServiceMemberAdmin(clubLocationId);
  }

  function renderServiceMemberElectMatches() {
    const query = String(byId("smElectSearch")?.value || "").trim().toLowerCase();
    const wrap = byId("smElectMatches");
    if (!wrap) return;
    if (query.length < 2) {
      wrap.innerHTML = `<p class="sub">${esc(tt("pp.staff.typeTwo", null, "Type at least two characters to search patrons."))}</p>`;
      return;
    }
    const matches = currentPortalUsers.filter(profile => {
      const hay = [profile.displayName, profile.fullName, profile.username, profile.email].filter(Boolean).join(" ").toLowerCase();
      return hay.includes(query);
    }).slice(0, 12);
    wrap.innerHTML = matches.length ? matches.map(profile => {
      const uid = profile.uid || profile.id;
      return `<div class="queue-item">
        <strong>${esc(profile.displayName || profile.fullName || profile.username || profile.email || "Patron")}</strong>
        <p>${esc(profile.username ? `@${profile.username}` : profile.email || "")}</p>
        <button type="button" data-sm-elect-uid="${esc(uid)}">${esc(tt("pp.staff.elect", null, "Elect this patron"))}</button>
      </div>`;
    }).join("") : "<p class='sub'>No patron matched that search. They must have a FloqR profile first.</p>";
    wrap.querySelectorAll("[data-sm-elect-uid]").forEach(button => {
      button.addEventListener("click", () => electServiceMember(button.dataset.smElectUid));
    });
  }

  async function electServiceMember(forcedUid) {
    const clubLocationId = byId("smAdminClubSelect")?.value || "";
    if (!clubLocationId) {
      setText("smAdminStatus", tt("pp.msg.selectClub", null, "Select a club first."));
      return;
    }
    const query = byId("smElectSearch")?.value || "";
    const role = byId("smElectRole")?.value || "Club Admin";
    const match = forcedUid
      ? currentPortalUsers.find(profile => (profile.uid || profile.id) === forcedUid)
      : currentPortalUsers.find(profile => {
        const hay = [profile.displayName, profile.fullName, profile.username, profile.email].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(String(query).toLowerCase());
      });
    if (!match || !(match.uid || match.id)) {
      setText("smAdminStatus", tt("pp.msg.noPatronMatch", null, "No patron matched the role election search. The person must be a patron first."));
      return;
    }
    const uid = match.uid || match.id;
    await db.collection("clubEmployeeDesignations").doc(smDesignationId(clubLocationId, uid)).set({
      clubLocationId,
      clubLocationName: clubLocationLabel(clubLocationId),
      workerUid: uid,
      workerEmail: match.email || "",
      workerName: match.displayName || match.fullName || match.username || match.email || "Club worker",
      workerUsername: match.username || "",
      workerRoles: firebase.firestore.FieldValue.arrayUnion(role),
      roleElectionType: role,
      promoterCompany: byId("smElectCompany")?.value.trim() || "",
      independentPromoter: !!byId("smElectIndependent")?.checked,
      electedByUid: auth.currentUser?.uid || "",
      electedByEmail: auth.currentUser?.email || "",
      status: "elected",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    const electPatch = serviceMembershipPatch({
      approvedRoles: firebase.firestore.FieldValue.arrayUnion(role),
      approvedLocations: firebase.firestore.FieldValue.arrayUnion(clubLocationId),
      memberType: role,
      memberLevel: role,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    try {
      await db.collection("users").doc(uid).set(electPatch, {merge: true});
    } catch (error) {
      // Roles on another patron's profile are backend-only; the designation saved above is what grants the role.
      if (error?.code !== "permission-denied") throw error;
    }
    setText("smAdminStatus", `${match.displayName || match.email || "Patron"} elected as ${role} for ${clubLocationLabel(clubLocationId)}.`);
  }

  async function renderStaffCalendarLinks(user, designations = []) {
    const uid = user?.uid || "";
    const clubIds = [...new Set((Array.isArray(designations) ? designations : [])
      .filter(row => String(row.workerUid || row.uid || "") === uid && String(row.status || "").toLowerCase() !== "rejected")
      .map(row => String(row.clubLocationId || ""))
      .filter(Boolean))];
    const clubsById = {};
    await Promise.all(clubIds.map(async id => {
      try {
        const snap = await db.collection("clubLocations").doc(id).get();
        clubsById[id] = snap.exists ? (snap.data() || {}) : {};
      } catch (_error) {
        clubsById[id] = {};
      }
    }));
    const datapoints = window.FLOQRTabGates?.fromAffiliation
      ? window.FLOQRTabGates.fromAffiliation({user: currentProfile || user, uid, designations, clubsById})
      : {serviceMember: false, affiliatedPaidScheduling: false, workCalendarEligible: 0, isClubAdmin: false};
    window.FLOQRTabGates?.bind?.([{
      tab: "#portalWorkCalendarTab",
      panel: "#portalWorkCalendar",
      when: [
        {datapoint: "serviceMember", equals: true},
        {datapoint: "affiliatedPaidScheduling", equals: true}
      ],
      reason: "work-calendar"
    }, {
      tab: "#portalServiceMembersTab",
      panel: "#portalServiceMembers",
      when: {datapoint: "servicesTabVisible", equals: true},
      reason: "services-service-members"
    }, {
      tab: "#serviceMembersAdminSubtab",
      when: {datapoint: "isClubAdmin", equals: true},
      reason: "service-members-admin"
    }], datapoints);
    byId("becomeServiceMemberCard")?.classList.toggle("hidden", !!datapoints.servicesTabVisible);
    byId("serviceMembersSubtabs")?.classList.toggle("hidden", !datapoints.isClubAdmin);
    const pageParams = new URL(location.href).searchParams;
    const wantServices = ["service-members", "servicemembers", "role-request"].includes(String(pageParams.get("tab") || "").toLowerCase());
    if (wantServices) {
      const type = pageParams.get("type") || pageParams.get("role") || "";
      const specialty = serviceAccess.specialtyFromQueryType?.(type) || "";
      if (specialty && byId("smServiceSpecialty")) byId("smServiceSpecialty").value = specialty;
      if (datapoints.servicesTabVisible) showPortalPanel("portalServiceMembers", "portalServiceMembers");
      else showPortalPanel("portalProfile", "portalProfile");
    }
    const confirmDeepLink = pageParams.get("from") === "schedule-notify" || !!pageParams.get("shift");
    if (confirmDeepLink) {
      window.FLOQRTabGates?.apply?.({
        tab: "#portalWorkCalendarTab",
        panel: "#portalWorkCalendar",
        visible: true,
        reason: "schedule-confirm-link"
      });
      showPortalPanel("portalWorkCalendar", "portalWorkCalendar");
    }
    const shoutTab = String(pageParams.get("tab") || "").toLowerCase();
    if (["shoutouts", "myshoutouts", "my-shoutouts", "shoutout", "templates", "my-templates"].includes(shoutTab)) {
      showPortalPanel("portalShoutouts", "portalShoutouts");
      const sub = String(pageParams.get("sub") || "").trim().toLowerCase();
      if (shoutTab === "templates" || shoutTab === "my-templates" || sub === "templates") showShoutoutPane("shoutoutTemplatesPane");
      else if (sub === "completed") showShoutoutPane("shoutoutCompletedPane");
      else if (sub === "archive" || sub === "archived") showShoutoutPane("shoutoutArchivePane");
      else showShoutoutPane("shoutoutPendingPane");
    }
    const frameQuery = new URLSearchParams({
      embed: "1",
      from: "portal"
    });
    let locationId = datapoints.affiliatedPaidSchedulingClubIds?.[0] || "";
    const owner = String(pageParams.get("owner") || "").trim();
    if (owner.startsWith("club:")) locationId = owner.slice(5) || locationId;
    if (locationId) frameQuery.set("location", locationId);
    if (pageParams.get("shift")) frameQuery.set("shift", pageParams.get("shift"));
    if (owner) frameQuery.set("owner", owner);
    if (pageParams.get("from") === "schedule-notify") frameQuery.set("from", "schedule-notify");
    const href = `./staff-worksheet.html?${frameQuery.toString()}`;
    const frame = byId("portalWorkCalendarFrame");
    if (frame && (datapoints.workCalendarEligible || confirmDeepLink)) frame.src = href;
    const card = byId("staffCalendarCard");
    card?.classList.toggle("hidden", !datapoints.workCalendarEligible);
    initSmVenuePicker();
    const adminIds = datapoints.clubAdminLocationIds?.length
      ? datapoints.clubAdminLocationIds
      : smAdminClubIds(currentProfile || user, designations, uid);
    const clubSelect = byId("smAdminClubSelect");
    if (clubSelect) {
      clubSelect.innerHTML = adminIds.map(id => `<option value="${esc(id)}">${esc(clubLocationLabel(id))}</option>`).join("");
      if (adminIds[0]) loadServiceMemberAdmin(adminIds[0]).catch(() => {});
    }
    if (!datapoints.isClubAdmin) showServiceMemberPane("serviceMembersRequestPane");
  }

  async function loadPortal(user) {
    const ref = db.collection("users").doc(user.uid);
    const snap = await ref.get();
    let profile = snap.exists ? snap.data() : {};
    if (!snap.exists) {
      await ref.set({
        displayName:user.displayName || "",
        email:user.email || "",
        photoURL:user.photoURL || "",
        memberLevel:"Patron",
        memberType:"Patron",
        IsPatron: 1,
        IsServiceMember: 0,
        IsserviceMember: 0,
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
    profile = await applyGpcOnLoad(user, profile);
    currentProfile = {uid:user.uid, email:user.email || "", ...profile};
    messageRecipients = [];
    messageRecipientsReady = false;
    messageRecipientsLoading = false;
    messageRecipientsPromise = null;
    inboxComposeOpen = false;

    // Inbox MUST paint before template studio / BartR / AI prefs — those can hang and left Inbox on Loading forever.
    const inboxReady = loadAndRenderInbox(user);
    ensureMessageRecipients(user).catch(() => {});
    refreshBlocks(user).catch(() => {});

    try {
      await window.FLOQRI18n?.init?.(currentProfile);
      window.FLOQRI18n?.applyDom?.();
      // Re-stamp global Back after i18n so it stays "< Back" (not "← Back to Search").
      window.FLOQRNav?.applyGlobalBack?.("floqrGlobalBack");
      try {
        window.FLOQRChromeScheme?.hydrateFromProfile?.(currentProfile);
        window.FLOQRChromeScheme?.bindToggle?.();
      } catch (_) {}
    } catch (_) {}
    fillProfileForm(profile, user);
    window.FLOQRResidence?.askIfNeeded?.({db, user, profile})
      .then(row => {
        if (!row) return;
        Object.assign(currentProfile, row);
        fillProfileForm({...profile, ...row}, user);
      })
      .catch(error => console.warn("Country of residence question failed", error?.message || error));
    paintMemberConnectStatus(lastMemberConnectResult);
    renderStaffConsentManager();
    try {
      const policyHref = window.FLOQRCanonical?.privacyPolicyUrl?.() || "./privacy.html";
      const dnsHref = `${policyHref}#do-not-sell`;
      if (byId("privacyPolicyLink")) byId("privacyPolicyLink").href = policyHref;
      if (byId("privacyDoNotSellLink")) byId("privacyDoNotSellLink").href = dnsHref;
    } catch (_) { /* ignore */ }
    renderMediaSlots(profile);
    renderProfilePreview(profile, user);
    renderRoleGuide();
    renderPolicies(profile);
    setText("metricMemberLevel", memberTypeLabel(profile));
    setText("metricMemberSince", fmtDate(profile.createdAt));

    // Wait for inbox paint (already started); never block it on templates/BartR.
    const messages = await inboxReady;
    Promise.all([
      renderTemplateVariantSettings(user, profile).catch(error => console.warn("template variants", error?.message || error)),
      renderBartrSellerBackend(user, profile).catch(error => console.warn("BartR seller", error?.message || error))
    ]).catch(() => {});

    const [guestLists, queriedChats, queriedConnections, serviceOrders] = await Promise.all([
      getUserScopedRows("guestListRequests", user, [["submittedByUid","uid"],["guestEmail","email"]]),
      getParticipantCollectionSafe("chatRooms", user.uid),
      getParticipantCollectionSafe("minglConnections", user.uid),
      queryCollectionSafe("serviceOrders", "ownerUid", user.uid, 300)
    ]);
    const shoutouts = await loadPatronShoutoutHistory(user, serviceOrders);
    currentMinglConnections = await getPortalMinglConnections(user, [], queriedConnections);
    const chats = (await getPortalMinglRooms(user, [], queriedChats)).filter(room => {
      const other = (room.participants || []).find(uid => uid !== user.uid);
      return !other || !currentBlockedUids.has(other);
    });
    renderMinglFriendSettings(currentPortalUsers);
    const unreadChats = chats.reduce((sum,x) => sum + Number(x.unreadCounts?.[user.uid] || 0), 0);
    setText("metricChats", `${unreadChats}/${chats.length}`);
    setText("chatCountLabel", `(${unreadChats}/${chats.length})`);

    byId("profileSummary").innerHTML = simpleRows([
      [tt("portal.field.name", {}, "Name"), profile.fullName || profile.displayName || user.displayName || "-"],
      [tt("portal.field.email", {}, "Email"), user.email || "-"],
      [tt("portal.field.city", {}, "City"), profile.city || "-"],
      [tt("portal.field.country", {}, "Country"), profile.country || "-"],
      [tt("portal.field.gender", {}, "Gender"), genderLabel(profile.gender) || "-"],
      [tt("portal.field.height", {}, "Height"), heightDisplay(profile) || "-"],
      [tt("portal.field.foodChoices", {}, "Food Choices"), joinCSV(profile.foodChoices) || "-"],
      [tt("portal.field.favoriteBeverages", {}, "Favorite Beverages"), joinCSV(profile.favoriteBeverages) || "-"],
      [tt("portal.field.preferredLanguage", {}, "Preferred Language"), profile.preferredLanguage ? languageLabel(profile.preferredLanguage) : "-"],
      [tt("portal.field.publicProfileLanguage", {}, "Public Profile Language"), publicProfileLanguageLabel(profile)],
      [tt("portal.field.englishTranslation", {}, "English Translation"), profile.publicProfileTranslationStatus || "not prepared"],
      [tt("portal.field.memberType", {}, "Member Type"), memberTypeLabel(profile)],
      [tt("portal.field.accountType", {}, "Account type"), String(profile.accountType || "").toLowerCase() === "business" || profile.IsBusinessAccount === 1 ? `${tt("portal.accountType.business", null, "Business")}${profile.businessName ? ` · ${profile.businessName}` : ""}` : tt("portal.accountType.personal", null, "Personal")],
      [tt("portal.field.publicProfile", {}, "Public Profile"), roleLabel(profile.publicProfileType || "patron")],
      [tt("portal.field.visibility", {}, "Visibility"), visibilityLabel(profile.publicProfileVisibility || "followers")]
    ]);
    const businessOk = window.FLOQRPatronAdCampaigns?.showPanel?.(currentProfile);
    if (businessOk && !window.__floqrPatronAdsBound) {
      window.FLOQRPatronAdCampaigns.bind(currentProfile, user);
      window.__floqrPatronAdsBound = true;
    } else if (businessOk) {
      window.FLOQRPatronAdCampaigns.refreshMine?.(user);
    }
    if (byId("paidServicesReport")) {
      byId("paidServicesReport").innerHTML = serviceOrders.length
        ? serviceOrders.sort((a,b) => Number(b.createdAt?.seconds || 0) - Number(a.createdAt?.seconds || 0)).map(order => {
          const receipt = order.receipt && typeof order.receipt === "object" ? order.receipt : {};
          const title = order.itemName || receipt.title || receipt.itemName || order.orderType || "FLOQR service";
          const venue = receipt.venueName || receipt.locationName || order.venueName || order.clubLocationId || "";
          const when = receipt.serviceDate || receipt.night || receipt.paidAtIso || "";
          const card = receipt.cardLast4 || order.cardLast4
            ? `${receipt.cardBrand || order.cardBrand || "Card"} •••• ${receipt.cardLast4 || order.cardLast4}`
            : "";
          return `<div class="queue-item"><div class="message-envelope-head"><strong>${esc(title)}</strong><span>${esc(order.paymentStatus || order.status || "pending")}</span></div>` +
            `<p>${esc(order.invoiceNumber || order.id)}</p>` +
            `<small>Total: $${(Number(order.amountCents || 0)/100).toFixed(2)}` +
            `${venue ? ` · ${esc(venue)}` : ""}` +
            `${when ? ` · ${esc(String(when).slice(0, 19))}` : ""}` +
            `${card ? ` · ${esc(card)}` : ""}` +
            ` · Fulfillment: ${esc(order.fulfillmentStatus || order.shippingStatus || "pending")}` +
            `${order.trackingNumber ? ` · Tracking: ${esc(order.trackingNumber)}` : ""}</small></div>`;
        }).join("")
        : `<p class="sub">${esc(tt("pp.msg.noPaidServices", null, "No paid services or BartR orders yet."))}</p>`;
    }

    currentShoutouts = applyShoutoutHistoryRetention(shoutouts);
    window.__floqrPortalShoutoutsCache = currentShoutouts;
    const savedShoutouts = currentShoutouts.filter(isSavedShoutout);
    const pendingShoutouts = currentShoutouts.filter(isPendingShoutout);
    const completedShoutouts = currentShoutouts.filter(row => isCompletedShoutout(row) && !isPendingShoutout(row) && !isSavedShoutout(row));
    currentArchivedShoutouts = (shoutouts || [])
      .filter(row => row?._fromArchive || row?.complianceArchived)
      .map(row => ({
        ...row,
        mediaUrl: row.archivedMediaUrl || row.mediaUrl || row.snapshot?.mediaUrl || "",
        mainText: row.mainText || row.snapshot?.mainText || "ShoutOut",
        complianceArchived: true
      }))
      .sort((a, b) => shoutoutActivityMs(b) - shoutoutActivityMs(a));
    // Prefer archive collection rows when present (richer compressed media).
    try {
      const archiveSnap = await db.collection("patronShoutoutArchives").where("ownerUid", "==", user.uid).limit(100).get();
      if (!archiveSnap.empty) {
        currentArchivedShoutouts = archiveSnap.docs.map(doc => {
          const data = doc.data() || {};
          const snap = data.snapshot && typeof data.snapshot === "object" ? data.snapshot : {};
          return {
            id: String(data.shoutoutId || snap.shoutoutId || doc.id),
            ...snap,
            mediaUrl: data.archivedMediaUrl || snap.archivedMediaUrl || snap.mediaUrl || "",
            archivedMediaUrl: data.archivedMediaUrl || snap.archivedMediaUrl || "",
            originalMediaUrl: snap.originalMediaUrl || "",
            status: "archived",
            complianceArchived: true,
            archivedAt: data.archivedAt || null,
            hasMedia: data.hasMedia === true || !!data.archivedMediaUrl,
            _fromArchive: true,
            _archiveDocId: doc.id
          };
        }).sort((a, b) => shoutoutActivityMs(b) - shoutoutActivityMs(a));
      }
    } catch (_e) {}
    const savedHost = byId("savedShoutouts");
    const pendingHost = byId("myShoutouts");
    const completedHost = byId("completedShoutouts");
    const archiveHost = byId("archivedShoutouts");
    if (savedHost) {
      savedHost.innerHTML = savedShoutouts.length
        ? savedShoutouts.map(x => renderShoutoutQueueItem(x, currentShoutouts.indexOf(x), "saved")).join("")
        : `<p class="sub">${esc(tt("portal.noSavedShoutouts", {}, "No saved ShoutOut drafts yet."))}</p>`;
      bindShoutoutListActions(savedHost);
    }
    if (pendingHost) {
      pendingHost.innerHTML = pendingShoutouts.length
        ? pendingShoutouts.map(x => renderShoutoutQueueItem(x, currentShoutouts.indexOf(x), "open")).join("")
        : `<p class="sub">${esc(tt("portal.noPendingShoutouts", {}, "No pending ShoutOuts."))}</p>`;
      bindShoutoutListActions(pendingHost);
    }
    if (completedHost) {
      completedHost.innerHTML = completedShoutouts.length
        ? completedShoutouts.map(x => renderShoutoutQueueItem(x, currentShoutouts.indexOf(x), "completed")).join("")
        : `<p class="sub">${esc(tt("portal.noCompletedShoutouts", {}, "No completed ShoutOuts yet."))}</p>`;
      bindShoutoutListActions(completedHost);
    }
    // Paid throws land in Completed, not Saved. If Saved is the default empty tab and
    // Completed has history, open Completed so patrons see their past ShoutOuts.
    {
      const paramsEarly = new URL(window.location.href).searchParams;
      // `sub` is an alias for `pane` in Feature & Orders deep links — honor it too.
      const deepLinked = !!(paramsEarly.get("id") || paramsEarly.get("ref") || paramsEarly.get("pane") || paramsEarly.get("sub"));
      const activeSo = document.querySelector("#shoutoutSubtabs .admin-subtab.active")?.getAttribute("data-so-pane") || "";
      if (!deepLinked
        && activeSo === "shoutoutSavedPane"
        && !savedShoutouts.length
        && !pendingShoutouts.length
        && completedShoutouts.length) {
        showShoutoutPane("shoutoutCompletedPane");
      }
    }
    if (archiveHost) {
      archiveHost.innerHTML = currentArchivedShoutouts.length
        ? currentArchivedShoutouts.map(x => renderShoutoutQueueItem(x, 0, "archive")).join("")
        : `<p class="sub">${esc(tt("portal.noArchivedShoutouts", {}, "No archived ShoutOuts yet."))}</p>`;
      bindShoutoutListActions(archiveHost);
    }
    const params = new URL(window.location.href).searchParams;
    const requestedId = params.get("id");
    const requestedRef = params.get("ref");
    const requestedItem = currentShoutouts.find(x => (requestedId && x.id === requestedId) || (requestedRef && x.referenceNumber === requestedRef))
      || currentArchivedShoutouts.find(x => (requestedId && x.id === requestedId) || (requestedRef && x.referenceNumber === requestedRef));
    if (requestedItem) {
      if (requestedItem.complianceArchived || requestedItem._fromArchive) showShoutoutPane("shoutoutArchivePane");
      else if (isSavedShoutout(requestedItem)) showShoutoutPane("shoutoutSavedPane");
      else if (isCompletedShoutout(requestedItem) && !isPendingShoutout(requestedItem)) showShoutoutPane("shoutoutCompletedPane");
      else showShoutoutPane("shoutoutPendingPane");
    }
    if (requestedItem && !activeShoutoutEditId && requestedItem.editable !== false && String(requestedItem.status || "pending").toLowerCase() === "pending") {
      startShoutoutEdit(requestedItem);
    } else if ((requestedId || requestedRef) && !requestedItem) {
      showShoutoutDiagnostic(requestedRef || requestedId);
      runShoutoutDiagnostic();
    }
    byId("myGuestLists").innerHTML = guestLists.length ? guestLists.map(x => `<div class="queue-item"><strong>${esc(x.locationName || x.clubLocationId || tt("pp.gl.guestList", null, "Guest List"))}</strong><p>${esc(tt("pp.gl.line", {event:x.eventOrDay || "", n:x.partySize || 1, status:x.status || "pending"}, `${x.eventOrDay || ""} - Party of ${x.partySize || 1} - ${x.status || "pending"}`))}</p><small>${esc(tt("pp.gl.promoter", {name:x.promoterName || x.promoterId || ""}, `Promoter: ${x.promoterName || x.promoterId || ""}`))}</small></div>`).join("") : `<p class="sub">${esc(tt("pp.gl.empty", null, "No guest list requests yet."))}</p>`;
    renderPortalMinglRequests(currentMinglConnections, user);
    renderPortalMinglChats(chats, user);
    setText("portalStatus", "");
    // Directory / calendar enrichment continues after inbox is already visible.
    Promise.resolve(messageRecipientsPromise || ensureMessageRecipients(user)).then(async () => {
      const allUsers = currentPortalUsers;
      const employeeDesignations = currentPortalDesignations;
      await renderStaffCalendarLinks(user, employeeDesignations);
      if (!currentMinglConnections.length) currentMinglConnections = await getPortalMinglConnections(user, allUsers, queriedConnections);
      renderMinglFriendSettings(allUsers);
      renderPortalMinglRequests(currentMinglConnections, user);
      if (!queriedChats.length) {
        const legacyChats = await getPortalMinglRooms(user, allUsers, queriedChats);
        renderPortalMinglChats(legacyChats, user);
      }
      setText("portalStatus", "");
    }).catch(() => setText("portalStatus", tt("pp.msg.directoryLoading", null, "Some directory tools may still be loading.")));
    const requestedRoom = params.get("room");
    if (requestedRoom && !activePortalMinglRoomId) {
      const room = chats.find(x => x.id === requestedRoom);
      if (room) openPortalMinglChat(room);
      else setText("portalStatus", tt("pp.msg.chatNotFound", null, "Requested Mingl Chat was not found or is not available for this account."));
    }
    byId("privacyReport").innerHTML = simpleRows([
      ["Marketing Consent", profile.marketingConsent ? "Yes" : "No"],
      ["Country of residence", window.FLOQRGeoCatalog?.countryNameOf?.(window.FLOQRResidence?.confirmed?.(profile)) || "Not confirmed"],
      ["Analytics Consent", window.FLOQRResidence?.privacyDefaults?.(profile).analytics ? "Yes" : "No"],
      ["Data Sharing Consent", window.FLOQRResidence?.privacyDefaults?.(profile).sharing ? "Yes" : "No"],
      ["Do Not Sell or Share", profile.doNotSellOrShare ? "Yes" : "No"],
      ["Public Mingl Datapoints", publicMinglDatapoints(profile).map(key => PUBLIC_MINGL_DATAPOINTS.find(point => point.key === key)?.label || key).join(", ") || "None"]
    ]);
    syncInboxComposeChrome();
  }

  async function sendPortalMessage() {
    const user = auth.currentUser;
    if (!user) return;
    const recipientUid = byId("composeRecipientUid")?.value.trim();
    const recipientEmail = byId("composeRecipientEmail")?.value.trim().toLowerCase();
    const recipientLabel = byId("composeRecipientLabel")?.value.trim();
    const selectedRecipient = messageRecipients.find(x => (recipientUid && x.uid === recipientUid) || (recipientEmail && x.email === recipientEmail));
    const subject = byId("composeSubject")?.value.trim() || "Message";
    const body = byId("composeBody")?.value.trim();
    if ((!recipientUid && !recipientEmail) || !selectedRecipient || !body) { setText("portalStatus", tt("pp.msg.selectRecipient", null, "Select an internal recipient from search and enter a message.")); return; }
    return actionFeedback({
      starting:"Sending message...",
      wait:"We are sending your message. Please wait a few seconds.",
      success:"Message sent",
      redirecting:"Message sent, redirecting back to FloqR Inbox.",
      returnTo:"FloqR Inbox"
    }, async () => {
    await db.collection("messages").add({
      messageType:selectedRecipient.recipientType === "club_csr" || selectedRecipient.recipientType === "club_admin" ? "patron_support" : "role_direct",
      senderUid:user.uid,
      senderEmail:user.email || "",
      senderName:currentProfile.displayName || user.displayName || user.email || "Member",
      senderRoles:getApprovedRoles(currentProfile),
      recipientUid:recipientUid || "",
      recipientEmail,
      recipientName:recipientLabel || selectedRecipient.label || recipientEmail || "Recipient",
      recipientType:selectedRecipient.recipientType || "member",
      clubLocationId:selectedRecipient.clubLocationId || "",
      locationName:selectedRecipient.locationName || "",
      subject,
      body,
      read:false,
      openedAt:null,
      firstOpenedAt:null,
      createdAt:firebase.firestore.FieldValue.serverTimestamp()
    });
    setText("portalStatus", tt("pp.msg.messageSent", null, "Message sent."));
    closeInboxCompose({clear: true});
    await loadPortal(user);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupTabs();
    bind("portalGoogleLoginBtn", loginGoogle);
    bind("saveProfileBtn", saveProfile);
    byId("editAccountType")?.addEventListener("change", () => {
      const business = byId("editAccountType")?.value === "business";
      byId("editBusinessNameWrap")?.classList.toggle("hidden", !business);
    });
    window.FLOQRIdentity?.bindInstagramInput?.(byId("editInstagram"));
    window.FLOQRIdentity?.bindFloqrHandleInput?.(byId("editFloqrHandle"));
    bind("memberStripeConnectBtn", startMemberConnectOnboarding);
    bind("memberStripeConnectRefreshBtn", refreshMemberConnectStatus);
    bind("prepareProfileTranslationBtn", prepareProfileTranslation);
    bind("saveMediaSlotsBtn", saveMediaSlots);
    bind("savePrivacyBtn", savePrivacy);
    bindMarketingChoices();
    bind("saveLanguageSettingsBtn", saveLanguageSettings);
    bind("saveUiAppLanguageBtn", saveUiAppLanguage);
    byId("uiAppLanguage")?.addEventListener("change", renderUiLanguagePreview);
    renderUiLanguagePreview();
    window.addEventListener("floqr:ui-language", () => {
      renderLanguageSettingsReport(currentLanguageSettings);
      if (currentProfile) renderPolicies(currentProfile);
      window.FLOQRI18n?.applyDom?.();
      // Re-render runtime-built profile cards so they follow the new language too (s3.4.017).
      try {
        if (currentProfile && auth.currentUser) {
          renderProfilePreview(currentProfile, auth.currentUser);
          renderPrivacyDatapoints(currentProfile);
          setText("metricMemberLevel", memberTypeLabel(currentProfile));
          renderPortalMinglRequests(currentMinglConnections, auth.currentUser);
        }
        paintMemberConnectStatus(lastMemberConnectResult);
      } catch (_) { /* best effort */ }
      renderStaffConsentManager();
      renderUiLanguagePreview();
    });
    bind("saveMinglFriendSettingsBtn", saveMinglFriendSettings);
    bind("exportDataBtn", downloadData);
    bind("deleteDataBtn", requestDelete);
    bind("smSubmitRoleRequestBtn", submitServiceMemberRequest);
    serviceAccess.fillSpecialtySelect?.(byId("smServiceSpecialty"));
    initSmVenuePicker();
    bind("becomeServiceMemberBtn", electBecomeServiceMember);
    mountStaffConsentForms();
    bind("staffConsentGiveBtn", giveStaffConsent);
    bind("staffConsentWithdrawBtn", withdrawStaffConsent);
    bind("smElectBtn", () => electServiceMember());
    byId("smElectSearch")?.addEventListener("input", renderServiceMemberElectMatches);
    byId("smAdminClubSelect")?.addEventListener("change", () => {
      loadServiceMemberAdmin(byId("smAdminClubSelect")?.value || "").catch(() => {});
    });
    document.getElementById("serviceMembersSubtabs")?.addEventListener("click", event => {
      const btn = event.target?.closest?.("[data-sm-pane]");
      if (!btn || btn.classList.contains("hidden") || btn.hidden) return;
      showServiceMemberPane(btn.dataset.smPane);
    });
    bind("commerceSaveProductBtn", publishBartrProduct);
    window.FLOQRUrlMediaField?.bind?.({
      urlInputId:"commerceProductImage",
      fileInputId:"commerceProductImageFile",
      previewId:"commerceProductImagePreview",
      statusId:"portalStatus",
      allowVideo:true,
      maxBytes:30 * 1024 * 1024,
      upload: async file => {
        const user = auth.currentUser;
        if (!user) throw new Error("Sign in before uploading product media.");
        const kind = String(file.type || "").startsWith("video/") ? "videos" : "images";
        return window.FLOQRUrlMediaField.upload(file, {
          pathPrefix:`profileMedia/${user.uid}/${kind}`,
          allowVideo:true,
          maxBytes: kind === "videos" ? 60 * 1024 * 1024 : 12 * 1024 * 1024
        });
      }
    });
    byId("commerceProductType")?.addEventListener("change", () => {
      const type = byId("commerceProductType")?.value || "physical";
      const digital = type !== "physical";
      if (byId("commerceProductShipping")) {
        byId("commerceProductShipping").disabled = digital;
        byId("commerceProductShipping").checked = !digital;
      }
      if (type === "photoLicense") { byId("commerceProductCategory").value = "Photography"; byId("commerceProductPreviewType").value = "image"; }
      if (type === "videoLicense") { byId("commerceProductCategory").value = "Video"; byId("commerceProductPreviewType").value = "video"; }
    });
    bind("sendMessageBtn", sendPortalMessage);
    bind("inboxNewMessageFab", openInboxCompose);
    bind("closeComposeBtn", () => closeInboxCompose({clear: false}));
    bind("portalSendMinglMessageBtn", sendPortalMinglMessage);
    bind("portalImproveMinglMessageBtn", improvePortalMinglDraft);
    bind("backToMinglDashboardBtn", backToMinglDashboard);
    bind("portalClearMinglImageBtn", clearPortalMinglAttachment);
    bind("saveShoutoutEditBtn", () => saveShoutoutEdit({resubmit:false}));
    bind("resubmitShoutoutEditBtn", () => saveShoutoutEdit({resubmit:true}));
    bind("cancelShoutoutEditBtn", cancelShoutoutEdit);
    bind("runShoutoutDiagnosticBtn", runShoutoutDiagnostic);
    byId("editShoutoutMain")?.addEventListener("input", event => {
      const item = currentShoutouts.find(x => x.id === activeShoutoutEditId) || {};
      const caps = portalShoutoutTextCaps(item);
      const fitted = fitPortalShoutoutText(event.currentTarget.value, caps, "main");
      if (event.currentTarget.value !== fitted) event.currentTarget.value = fitted;
      updatePortalShoutoutTextHint(item);
    });
    byId("editShoutoutSub")?.addEventListener("input", event => {
      const item = currentShoutouts.find(x => x.id === activeShoutoutEditId) || {};
      const caps = portalShoutoutTextCaps(item);
      const fitted = fitPortalShoutoutText(event.currentTarget.value, caps, "sub");
      if (event.currentTarget.value !== fitted) event.currentTarget.value = fitted;
    });
    byId("composeRecipientSearch")?.addEventListener("input", () => {
      byId("composeRecipientUid").value = "";
      byId("composeRecipientEmail").value = "";
      byId("composeRecipientLabel").value = "";
      renderRecipientSearchResults();
    });
    byId("portalMinglMessageInput")?.addEventListener("input", highlightMinglDraft);
    editHeightCtl = window.FLOQRProfileLocale?.bindHeightFields?.({
      unit: "editHeightUnit",
      height: "editHeight",
      hint: "editHeightHint",
      locale: currentEditLocale
    }) || null;
    editGeoCtl = window.FLOQRGeoCatalog?.bind?.({
      countryEl: byId("editCountry"),
      regionEl: byId("editTaxiRegion"),
      regionTextEl: byId("editTaxiRegionText"),
      regionLabelEl: byId("editTaxiRegionLabel"),
      dialEl: byId("editPhoneDial"),
      nationalEl: byId("editPhoneNational"),
      hiddenEl: byId("editPhone"),
      onCountry: () => {
        applyEditHeightUnit({fromCountry: true});
        editPickupCtl?.paintPostal?.();
        editPickupCtl?.validate?.(false);
      }
    }) || null;
    window.FLOQRPlaceSuggest?.bindPlaceField?.({
      input: "editTravelInterests",
      hint: "editPriorTravelHint",
      suggest: "editPriorTravelSuggest"
    });
    window.FLOQRPlaceSuggest?.bindPlaceField?.({
      input: "editFutureTravel",
      hint: "editFutureTravelHint",
      suggest: "editFutureTravelSuggest"
    });
    editPickupCtl = window.FLOQRProfileLocale?.bindPickupFields?.({
      ids: {
        street: "editTaxiStreet",
        city: "editTaxiCity",
        region: "editTaxiRegion",
        regionText: "editTaxiRegionText",
        postal: "editTaxiPostal",
        postalLabel: "editTaxiPostalLabel",
        composed: "editTaxiPickupAddress",
        hint: "editTaxiHint"
      },
      locale: currentEditLocale
    }) || null;
    window.FLOQRProfileLocale?.resolveIpCountry?.().then(hint => {
      profileLocaleHint = hint || {};
      if (!byId("editCountry")?.value && (hint.ipCountryCode || hint.ipCountry)) {
        editGeoCtl?.setCountry?.(hint.ipCountryCode || hint.ipCountry, {silent: true});
      }
      applyEditHeightUnit();
    }).catch(() => {});
    byId("editCountry")?.addEventListener("change", () => applyEditHeightUnit({fromCountry: true}));
    byId("portalMinglImageInput")?.addEventListener("change", renderPortalMinglAttachmentPreview);
    byId("portalMinglBackgroundInput")?.addEventListener("change", uploadPortalMinglBackground);
    byId("portalMinglMessageInput")?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendPortalMinglMessage();
      }
    });
    byId("minglFriendSearchInput")?.addEventListener("input", () => renderMinglFriendSettings(currentPortalUsers));
    ["languageAiGrammarEnabled","languageHighlightSpellingErrors","languageHighlightGrammarSuggestions","languagePreferredLanguage","languageTonePreference","languageEmojiSkinTone","languagePersonalDictionary","languagePersonalCorrections"].forEach(id => {
      byId(id)?.addEventListener("change", () => {
        currentLanguageSettings = collectLanguageSettings();
        renderLanguageSettingsReport(currentLanguageSettings);
        updateChatGrammarControls();
      });
    });
    document.querySelectorAll("input[name='languageCorrectionMode']").forEach(input => {
      input.addEventListener("change", () => {
        currentLanguageSettings = collectLanguageSettings();
        renderLanguageSettingsReport(currentLanguageSettings);
        updateChatGrammarControls();
      });
    });
    document.querySelectorAll("[data-portal-mingl-emoji]").forEach(button => {
      button.addEventListener("click", () => insertPortalEmoji(button.dataset.portalMinglEmoji || ""));
    });

    auth.onAuthStateChanged(async user => {
      if (!user) {
        byId("portalLogin").classList.remove("hidden");
        byId("portalPanel").classList.add("hidden");
        const conflictMessage = window.FLOQRAccountUnifier?.takeSignInConflictMessage?.() || "";
        setText("portalStatus", conflictMessage || "Please sign in to continue.");
        return;
      }
      const signInGuard = await window.FLOQRAccountUnifier?.checkSignInConflict?.();
      if (signInGuard?.conflict) return;
      byId("portalLogin").classList.add("hidden");
      byId("portalPanel").classList.remove("hidden");
      setText("portalStatus", "");
      handleMemberConnectReturn();
      loadPortal(user);
      applyPortalFeatureLinks(user);
    });
  });
})();
