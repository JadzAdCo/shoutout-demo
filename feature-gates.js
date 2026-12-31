/* FLOQR feature gates — platform + per-venue + Super Admin exemption. */
(function (root) {
  "use strict";

  const SUPER_ADMIN_EMAILS = (root.SHOUTOUT_SUPER_ADMIN_EMAILS || ["bans.don@gmail.com"]).map(x => String(x).toLowerCase());
  const MASTER_ADMIN_EMAILS = (root.SHOUTOUT_MASTER_ADMIN_EMAILS || root.SHOUTOUT_ADMIN_EMAILS || []).map(x => String(x).toLowerCase());

  /* s3.4.071 Patron Access: one switch per Features Mgmt catalog feature (functions/feature-services-core.js
     PATRON_GATE_KEYS; a test keeps the two lists equal). Off = hidden and refused for everyone except Super Admin. */
  const PATRON_GATE_KEYS = Object.freeze([
    "shoutOut", "mingl", "bartr", "rydr", "floqCast", "botDee", "vipReservations", "passes", "siteChrome", "sinema",
    "botDeeVoice", "botDeeFace", "botDeePortrait", "roomTravel", "smartViewMinis", "roomFloorPay", "botDeeWebSearch", "translate", "minglMessaging", "minglPrivate", "minglCalls", "betaSite", "dataAccess"
  ]);
  const PATRON_GATE_ALIASES = Object.freeze({supRstar: "floqCast", floqAi: "botDee", traditionalTheme: "siteChrome"});
  const DEFAULT_PATRON_GATES = Object.freeze(Object.fromEntries(PATRON_GATE_KEYS.map(key => [key, true])));

  const DEFAULT_VENUE_GATES = Object.freeze({
    uberAds: true,
    windowAds: true,
    bartrStores: true,
    shoutOut: true,
    floqCast: true,
    /* Opt-in: only clubs subscribed to VIP reserV appear in VIP venue search. */
    vipReservations: false,
    /* Opt-in: Club Admin Passes (QR door) tab — seed on for VIP beta clubs. */
    passes: false
  });

  const PATRON_GATE_LABELS = Object.freeze({
    shoutOut: "ShoutOut",
    mingl: "Mingl",
    bartr: "BartR",
    rydr: "RydR",
    floqCast: "floqCast",
    botDee: "BOT DEE (Quick Search and Help)",
    vipReservations: "VIP reserV",
    passes: "Door Passes",
    siteChrome: "Site chrome",
    sinema: "Si-nema",
    botDeeVoice: "BOT DEE voice",
    botDeeFace: "BOT DEE face",
    botDeePortrait: "My AI portrait",
    roomTravel: "Room travel",
    smartViewMinis: "SMARTview minis",
    roomFloorPay: "Room FloorPlan + SharedPayment",
    botDeeWebSearch: "BOT DEE web answers",
    translate: "Translate",
    minglMessaging: "Mingl messaging",
    minglPrivate: "Private Mingl chats",
    minglCalls: "Mingl calls",
    betaSite: "Beta site (beta testers only)",
    dataAccess: "Requests to see a patron's details"
  });

  const VENUE_GATE_LABELS = Object.freeze({
    uberAds: "UberAds",
    windowAds: "WindowAds",
    bartrStores: "BartR Stores",
    shoutOut: "ShoutOut Capability",
    floqCast: "floqCast live video",
    vipReservations: "VIP reserV tables",
    passes: "Door Passes (QR)"
  });

  let cachedPatronGates = { ...DEFAULT_PATRON_GATES };
  let patronGatesLoaded = false;
  let patronGatesError = "";
  let patronGatesUpdatedAtMs = 0;
  let venueGateCache = new Map();

  function emailOf(userOrEmail) {
    if (!userOrEmail) return "";
    if (typeof userOrEmail === "string") return userOrEmail.toLowerCase();
    return String(userOrEmail.email || userOrEmail.token?.email || "").toLowerCase();
  }

  function isSuperAdmin(userOrEmail, profile = null) {
    const email = emailOf(userOrEmail);
    if (email && SUPER_ADMIN_EMAILS.includes(email)) return true;
    if (profile?.superAdmin === true) return true;
    if (userOrEmail?.superAdmin === true) return true;
    return false;
  }

  function isMasterAdminEmail(userOrEmail) {
    const email = emailOf(userOrEmail);
    return !!email && (MASTER_ADMIN_EMAILS.includes(email) || SUPER_ADMIN_EMAILS.includes(email));
  }

  /** Same rule as functions/feature-services-core.js normalizePatronGates. */
  function normalizePatronGates(raw = {}) {
    const src = raw && typeof raw === "object" ? raw : {};
    const out = { ...DEFAULT_PATRON_GATES };
    Object.keys(src).forEach(rawKey => {
      const key = PATRON_GATE_ALIASES[rawKey] || rawKey;
      if (!PATRON_GATE_KEYS.includes(key)) return;
      if (key !== rawKey && Object.prototype.hasOwnProperty.call(src, key)) return;
      out[key] = src[rawKey] !== false;
    });
    return out;
  }

  function normalizeVenueGates(raw = {}) {
    const out = { ...DEFAULT_VENUE_GATES };
    const source = raw?.featureGates && typeof raw.featureGates === "object" ? raw.featureGates : raw;
    Object.keys(DEFAULT_VENUE_GATES).forEach(key => {
      if (source && Object.prototype.hasOwnProperty.call(source, key)) out[key] = source[key] !== false;
    });
    // Legacy clubLocations.featureGates.supRstar → floqCast for one release.
    if (source && Object.prototype.hasOwnProperty.call(source, "supRstar")
      && !Object.prototype.hasOwnProperty.call(source, "floqCast")) {
      out.floqCast = source.supRstar !== false;
    }
    return out;
  }

  function entityIsOffboarded(row = {}) {
    if (row.retired === true || (root.FLOQR_OBSOLETE_LOCATION_IDS || []).includes(String(row.id || row.locationId || ""))) return true;
    return row.offboarded === true || String(row.status || "").toLowerCase() === "offboarded";
  }

  function entityIsAppEnabled(row = {}) {
    if (entityIsOffboarded(row)) return false;
    if (row.appEnabled === false) return false;
    if (row.active === false && String(row.status || "").toLowerCase() === "disabled") return false;
    if (String(row.status || "").toLowerCase() === "disabled") return false;
    return true;
  }

  function entityIsPubliclyVisible(row = {}) {
    if (!row) return false;
    if (entityIsOffboarded(row)) return false;
    if (row.publicVisible === false || row.publicProfileEnabled === false) return false;
    if (row.active === false) return false;
    if (["deleted", "offboarded", "disabled"].includes(String(row.status || "").toLowerCase())) return false;
    return true;
  }

  /** Switch on, Super Admin, or a beta tester granted this feature (owner, 14 Dec 2026: don't block beta testers). */
  function patronMayUse(featureKey, userOrEmail, profile = null) {
    if (isSuperAdmin(userOrEmail, profile)) return true;
    const key = PATRON_GATE_ALIASES[featureKey] || featureKey;
    if (cachedPatronGates[key] !== false) return true;
    let grants = {};
    try { grants = root.FLOQRFeatureServices?.getViewer?.()?.betaFeatures || {}; } catch (_) { grants = {}; }
    const g = grants[key];
    return g === 1 || g === true || g === "1";
  }

  function venueMayUse(featureKey, clubRow = {}) {
    if (!entityIsAppEnabled(clubRow)) return false;
    const gates = normalizeVenueGates(clubRow);
    return gates[featureKey] !== false;
  }

  async function loadPatronGates(db) {
    if (!db) return cachedPatronGates;
    try {
      const snap = await db.collection("platformSettings").doc("patronFeatureGates").get();
      if (snap.exists) cachedPatronGates = normalizePatronGates(snap.data() || {});
      else cachedPatronGates = { ...DEFAULT_PATRON_GATES };
      patronGatesUpdatedAtMs = Number(snap.exists ? snap.data()?.updatedAtMs || 0 : 0);
      patronGatesLoaded = true;
      patronGatesError = "";
    } catch (e) {
      /* s3.4.071: patrons keep the all-on defaults (the server still enforces), but Master Admin must not save
         a form drawn from defaults: patronGatesLoaded stays false and the error is shown. */
      cachedPatronGates = { ...DEFAULT_PATRON_GATES };
      patronGatesLoaded = false;
      patronGatesError = e?.message || String(e);
    }
    return cachedPatronGates;
  }

  function getPatronGates() {
    return { ...cachedPatronGates };
  }

  function setCachedPatronGates(raw, updatedAtMs) {
    cachedPatronGates = normalizePatronGates(raw);
    patronGatesLoaded = true;
    patronGatesError = "";
    if (updatedAtMs !== undefined) patronGatesUpdatedAtMs = Number(updatedAtMs) || 0;
    return cachedPatronGates;
  }

  async function loadVenueRecord(db, clubId) {
    const id = String(clubId || "").trim();
    if (!id || !db) return null;
    if (venueGateCache.has(id)) return venueGateCache.get(id);
    try {
      const snap = await db.collection("clubLocations").doc(id).get();
      const staticRow = (root.SHOUTOUT_CLUB_LOCATIONS || {})[id] || {};
      const row = snap.exists ? { id, ...staticRow, ...snap.data() } : { id, ...staticRow };
      venueGateCache.set(id, row);
      return row;
    } catch (e) {
      const fallback = { id, ...(root.SHOUTOUT_CLUB_LOCATIONS || {})[id] };
      venueGateCache.set(id, fallback);
      return fallback;
    }
  }

  /** Packaged catalog row, or Firestore-merged cache after loadVenueRecord. */
  function getCachedVenue(clubId) {
    const id = String(clubId || "").trim();
    if (!id) return null;
    if (venueGateCache.has(id)) return venueGateCache.get(id);
    const staticRow = (root.SHOUTOUT_CLUB_LOCATIONS || {})[id];
    return staticRow ? { id, ...staticRow } : null;
  }

  function invalidateVenueCache(clubId) {
    if (clubId) venueGateCache.delete(String(clubId));
    else venueGateCache.clear();
  }

  function applyPatronGateUi(userOrEmail, profile = null) {
    const map = [
      ["bartr", ["bartrBtnCard", "confirmGoBartrBtn"]],
      ["rydr", ["rydrBtnCard"]],
      ["mingl", ["minglBtnCard", "confirmGoMinglBtn"]],
      ["shoutOut", ["shoutoutBtnCard", "clubShoutoutBtn"]],
      ["botDee", ["botDeeMark", "botDeeHelpBtn", "intentSearchOpenBtn", "askFloqrOpenBtn"]]
    ];
    map.forEach(([key, ids]) => {
      const allowed = patronMayUse(key, userOrEmail, profile);
      ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle("hidden", !allowed);
        el.setAttribute("aria-disabled", allowed ? "false" : "true");
        if ("disabled" in el) el.disabled = !allowed;
      });
    });
    document.querySelectorAll("[data-botdee-gate]").forEach(el => {
      const allowed = patronMayUse("botDee", userOrEmail, profile);
      el.classList.toggle("hidden", !allowed);
    });
  }

  root.FLOQRFeatureGates = {
    SUPER_ADMIN_EMAILS,
    DEFAULT_PATRON_GATES,
    PATRON_GATE_KEYS,
    DEFAULT_VENUE_GATES,
    PATRON_GATE_LABELS,
    VENUE_GATE_LABELS,
    isSuperAdmin,
    isMasterAdminEmail,
    normalizePatronGates,
    normalizeVenueGates,
    entityIsOffboarded,
    entityIsAppEnabled,
    entityIsPubliclyVisible,
    patronMayUse,
    venueMayUse,
    loadPatronGates,
    getPatronGates,
    setCachedPatronGates,
    loadVenueRecord,
    getCachedVenue,
    invalidateVenueCache,
    applyPatronGateUi,
    patronGatesLoaded: () => patronGatesLoaded,
    patronGatesError: () => patronGatesError,
    patronGatesUpdatedAtMs: () => patronGatesUpdatedAtMs
  };
})(window);
