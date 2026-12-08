/* FLOQR feature gates — platform + per-venue + Super Admin exemption. */
(function (root) {
  "use strict";

  const SUPER_ADMIN_EMAILS = (root.SHOUTOUT_SUPER_ADMIN_EMAILS || ["bans.don@gmail.com"]).map(x => String(x).toLowerCase());
  const MASTER_ADMIN_EMAILS = (root.SHOUTOUT_MASTER_ADMIN_EMAILS || root.SHOUTOUT_ADMIN_EMAILS || []).map(x => String(x).toLowerCase());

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

  const VENUE_GATE_LABELS = Object.freeze({
    uberAds: "UberAds",
    windowAds: "WindowAds",
    bartrStores: "BartR Stores",
    shoutOut: "ShoutOut Capability",
    floqCast: "floqCast live video",
    vipReservations: "VIP reserV tables",
    passes: "Door Passes (QR)"
  });

  let cachedPatronGates = null;
  let patronGatesLoaded = false;
  let venueGateCache = new Map();

  function listPatronGateRows() {
    const svc = root.FLOQRFeatureServices;
    if (svc?.listPatronGateRows) return svc.listPatronGateRows();
    return [
      {gate: "shoutOut", label: "ShoutOut", sortOrder: 10},
      {gate: "mingl", label: "Mingl", sortOrder: 20},
      {gate: "bartr", label: "Trade by BartR", sortOrder: 30},
      {gate: "rydr", label: "RydR", sortOrder: 40},
      {gate: "floqCast", label: "floqCast", sortOrder: 50},
      {gate: "botDee", label: "BOT DEE", sortOrder: 60},
      {gate: "vipReservations", label: "VIP reserV", sortOrder: 70},
      {gate: "passes", label: "Passes", sortOrder: 75},
      {gate: "siteChrome", label: "Site chrome", sortOrder: 80},
      {gate: "sinema", label: "Si-nema", sortOrder: 85}
    ];
  }

  function buildDefaultPatronGates() {
    return Object.fromEntries(listPatronGateRows().map(row => [row.gate, true]));
  }

  function buildPatronGateLabels() {
    return Object.fromEntries(listPatronGateRows().map(row => [row.gate, row.label]));
  }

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

  function normalizePatronGates(raw = {}) {
    const out = buildDefaultPatronGates();
    Object.keys(out).forEach(key => {
      if (raw && Object.prototype.hasOwnProperty.call(raw, key)) out[key] = raw[key] !== false;
    });
    // Legacy patronFeatureGates.floqAi → botDee for one release.
    if (raw && Object.prototype.hasOwnProperty.call(raw, "floqAi")
      && !Object.prototype.hasOwnProperty.call(raw, "botDee")) {
      out.botDee = raw.floqAi !== false;
    }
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

  function ensurePatronGateCache() {
    if (!cachedPatronGates) cachedPatronGates = buildDefaultPatronGates();
    return cachedPatronGates;
  }

  function patronMayUse(featureKey, userOrEmail, profile = null) {
    if (isSuperAdmin(userOrEmail, profile)) return true;
    const gates = ensurePatronGateCache();
    return gates[featureKey] !== false;
  }

  function venueMayUse(featureKey, clubRow = {}) {
    if (!entityIsAppEnabled(clubRow)) return false;
    const gates = normalizeVenueGates(clubRow);
    return gates[featureKey] !== false;
  }

  async function loadPatronGates(db) {
    if (!db) return ensurePatronGateCache();
    try {
      const snap = await db.collection("platformSettings").doc("patronFeatureGates").get();
      if (snap.exists) cachedPatronGates = normalizePatronGates(snap.data() || {});
      else cachedPatronGates = buildDefaultPatronGates();
      patronGatesLoaded = true;
    } catch (e) {
      cachedPatronGates = buildDefaultPatronGates();
    }
    return cachedPatronGates;
  }

  function getPatronGates() {
    return { ...ensurePatronGateCache() };
  }

  function setCachedPatronGates(raw) {
    cachedPatronGates = normalizePatronGates(raw);
    patronGatesLoaded = true;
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
      ["floqCast", ["floqcastBtnCard"]],
      ["vipReservations", ["vipReservBtnCard"]],
      ["sinema", ["sinemaBtnCard"]],
      ["botDee", ["botDeeMark", "botDeeHelpBtn", "intentSearchOpenBtn", "askFloqrOpenBtn", "intentSearchBtnCard"]]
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
    root.FLOQRFeatureServices?.applySearchUi?.();
    root.FLOQRFeatureServices?.applyFeatureLinks?.();
  }

  root.FLOQRFeatureGates = {
    SUPER_ADMIN_EMAILS,
    get DEFAULT_PATRON_GATES() {
      return buildDefaultPatronGates();
    },
    DEFAULT_VENUE_GATES,
    get PATRON_GATE_LABELS() {
      return buildPatronGateLabels();
    },
    VENUE_GATE_LABELS,
    listPatronGateRows,
    buildDefaultPatronGates,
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
    patronGatesLoaded: () => patronGatesLoaded
  };
})(window);