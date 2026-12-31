/* SOS2FA — Master Admin one-time code gate for Entity Management (server-side Email / SMS OTP).
   Design notes: .cursor/rules/design-notes-feature-services.mdc */
(function (root) {
  "use strict";

  const STORAGE_PREFIX = "floqr_sos2fa_";
  const DEFAULT_TTL_MS = 60 * 60 * 1000;
  const WRONG_CODE_MESSAGE = "Wrong code entered, please enter the correct code to proceed";
  const lowerList = list => (list || []).map(x => String(x).trim().toLowerCase()).filter(Boolean);
  const SUPER_ADMIN_EMAILS = lowerList(root.SHOUTOUT_SUPER_ADMIN_EMAILS || ["bans.don@gmail.com"]);
  const MASTER_ADMIN_EMAILS = lowerList(root.SHOUTOUT_MASTER_ADMIN_EMAILS || root.SHOUTOUT_ADMIN_EMAILS);
  const LISTED_ADMIN_EMAILS = [...new Set([...MASTER_ADMIN_EMAILS, ...SUPER_ADMIN_EMAILS])];
  const ENTITY_MGMT_PANELS = [
    "clubAdminUrls",
    "entityManagement",
    "allQueues",
    "clubOnboarding",
    "templateManagement",
    "recommendationModeration",
    "demoEmployees",
    "featuresServices",
    "featuresReleaseControl",
    "featuresBetaTesting",
    "featuresPatronAccess",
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
    "doohSimFeed",
    "sinemaListingQueue",
    "smartvisualStudio",
    "smartviewStudioV2",
    "smartEvents"
  ];

  let uiBound = false;
  let functions = null;
  let challengeRequested = false;
  const unlockCallbacks = new Map();
  const claimsByUid = new Map();
  const pendingClaims = new Map();

  function byId(id) {
    return document.getElementById(id);
  }

  function normalizeEmail(value) {
    return String(value || "").trim().toLowerCase();
  }

  function hasAdminClaim(claims) {
    return claims?.masterAdmin === true || claims?.superAdmin === true;
  }

  function hasVerifiedListedEmail(user) {
    return user?.emailVerified === true && LISTED_ADMIN_EMAILS.includes(normalizeEmail(user.email));
  }

  /* Same trust as functions/admin-trust.js isServerAdminAuth: claim, or listed email that is verified.
     Profile fields are patron-editable and never count. */
  function isMasterAdminUser(user, claims) {
    if (!user) return false;
    const resolved = claims === undefined ? claimsByUid.get(user.uid) : claims;
    return hasAdminClaim(resolved) || hasVerifiedListedEmail(user);
  }

  /* verifySos2faRecoveryCode accepts only a listed email with email_verified === true (no claim path). */
  function canUseRecoveryCode(user) {
    return hasVerifiedListedEmail(user);
  }

  async function readClaims(user) {
    try {
      return (await user.getIdTokenResult(true))?.claims || {};
    } catch (_) {
      try {
        return (await user.getIdTokenResult())?.claims || {};
      } catch (__) {
        return {};
      }
    }
  }

  function loadClaims(user, {force = false} = {}) {
    if (!user) return Promise.resolve({});
    if (!force && claimsByUid.has(user.uid)) return Promise.resolve(claimsByUid.get(user.uid));
    if (!force && pendingClaims.has(user.uid)) return pendingClaims.get(user.uid);
    const pending = readClaims(user).then(claims => {
      claimsByUid.set(user.uid, claims);
      pendingClaims.delete(user.uid);
      return claims;
    });
    pendingClaims.set(user.uid, pending);
    return pending;
  }

  function syncRecoveryUi(user) {
    document.querySelectorAll(".sos2fa-recovery").forEach(el => el.classList.toggle("hidden", !canUseRecoveryCode(user)));
  }

  function isEntityMgmtPanel(panelId) {
    return ENTITY_MGMT_PANELS.includes(String(panelId || ""));
  }

  function storageKey(scope) {
    return `${STORAGE_PREFIX}${String(scope || "default")}`;
  }

  function readSession(scope) {
    try {
      const raw = sessionStorage.getItem(storageKey(scope));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.sessionId || !parsed?.exp) return null;
      if (Date.now() > Number(parsed.exp)) {
        sessionStorage.removeItem(storageKey(scope));
        return null;
      }
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function isUnlocked(scope) {
    return !!readSession(scope)?.sessionId;
  }

  function getSessionId(scope) {
    return readSession(scope)?.sessionId || "";
  }

  function unlock(scope, payload = {}) {
    const ttlMs = Number(payload.expiresInSeconds) > 0 ? Number(payload.expiresInSeconds) * 1000 : DEFAULT_TTL_MS;
    const exp = Date.now() + ttlMs;
    sessionStorage.setItem(storageKey(scope), JSON.stringify({
      ok: true,
      sessionId: String(payload.sessionId || ""),
      exp,
      at: Date.now()
    }));
  }

  function lock(scope) {
    sessionStorage.removeItem(storageKey(scope));
    challengeRequested = false;
  }

  function callable(name) {
    if (!functions) functions = firebase.app().functions("us-central1");
    return functions.httpsCallable(name);
  }

  function setStatus(message) {
    const el = byId("sos2faStatus");
    if (el) el.textContent = message || "";
  }

  function ensureGatedWrappers() {
    ENTITY_MGMT_PANELS.forEach(id => {
      if (id === "entityManagement") return;
      const section = byId(id);
      if (!section || section.dataset.entityMgmtWrapped === "1") return;
      section.dataset.entityMgmtWrapped = "1";
      section.dataset.entityMgmtGated = "1";
      const wrap = document.createElement("div");
      wrap.className = "entity-mgmt-content";
      while (section.firstChild) wrap.appendChild(section.firstChild);
      section.appendChild(wrap);
    });
    const entitySection = byId("entityManagement");
    if (entitySection) entitySection.dataset.entityMgmtGated = "1";
  }

  function parkGate() {
    const gate = byId("sos2faGate");
    const parking = byId("entityMgmtSos2faParking");
    if (gate && parking && gate.parentElement !== parking) parking.appendChild(gate);
  }

  function activeEntityPanel() {
    const active = document.querySelector(".admin-panel-section.active");
    return active && isEntityMgmtPanel(active.id) ? active : null;
  }

  function syncGateUi(scope, unlocked) {
    ensureGatedWrappers();
    const gate = byId("sos2faGate");
    const active = activeEntityPanel();

    ENTITY_MGMT_PANELS.forEach(id => {
      const section = byId(id);
      if (!section) return;
      if (id === "entityManagement") {
        byId("entityManageSecureBody")?.classList.toggle("hidden", !unlocked);
      } else {
        section.querySelectorAll(".entity-mgmt-content").forEach(el => el.classList.toggle("hidden", !unlocked));
      }
    });

    if (!gate) return;
    if (!unlocked && active) {
      active.prepend(gate);
      gate.classList.remove("hidden");
    } else {
      gate.classList.add("hidden");
      parkGate();
    }
  }

  async function logActivity(action, detail) {
    const sessionId = getSessionId("entityManagement");
    if (!sessionId) return;
    try {
      await callable("logEntityManagementActivity")({action, detail, sos2faSessionId: sessionId});
    } catch (_) {}
  }

  async function sendCode() {
    const authUser = firebase.auth().currentUser;
    if (!authUser) throw new Error("Sign in as a Master Admin before SOS2FA.");
    if (!isMasterAdminUser(authUser, await loadClaims(authUser))) {
      throw new Error("SOS2FA Entity Management unlock is limited to Master Admins.");
    }
    setStatus("Requesting SOS2FA code…");
    const result = await callable("requestSos2faCode")({});
    const data = result?.data || {};
    challengeRequested = true;
    setStatus(data.notes || data.delivery || "SOS2FA code sent. Enter the six-digit code.");
    syncGateUi("entityManagement", false);
    return data;
  }

  async function verifyCode({code} = {}) {
    const authUser = firebase.auth().currentUser;
    if (!authUser) throw new Error("Sign in as a Master Admin before SOS2FA.");
    const sms = String(code || byId("sos2faCode")?.value || "").trim();
    if (!/^\d{6}$/.test(sms)) throw new Error("Enter the six-digit SOS2FA code.");
    if (!challengeRequested) throw new Error("Request SOS2FA Code first.");

    try {
      const result = await callable("verifySos2faCode")({code: sms});
      const data = result?.data || {};
      unlock("entityManagement", data);
      challengeRequested = false;
      setStatus("SOS2FA unlocked for this browser session.");
      syncGateUi("entityManagement", true);
      await logActivity("entity_management_unlocked", {panel: activeEntityPanel()?.id || "entityManagement"});
      fireUnlock("entityManagement");
      return true;
    } catch (error) {
      const message = String(error?.message || error?.details || error || "");
      if (/wrong code entered/i.test(message)) {
        setStatus(WRONG_CODE_MESSAGE);
        throw new Error(WRONG_CODE_MESSAGE);
      }
      throw error;
    }
  }

  /** Opens the panel with an unlock the server has already confirmed. */
  async function openSession(data, via) {
    unlock("entityManagement", data);
    challengeRequested = false;
    setStatus("SOS2FA unlocked for this browser session.");
    syncGateUi("entityManagement", true);
    await logActivity("entity_management_unlocked", {panel: activeEntityPanel()?.id || "entityManagement", via});
    fireUnlock("entityManagement");
  }

  async function verifyRecoveryCode() {
    const authUser = firebase.auth().currentUser;
    if (!authUser) throw new Error("Sign in as a Master Admin before SOS2FA.");
    if (root.FLOQRSos2faPasskey?.usesRecoveryKey()) return root.FLOQRSos2faPasskey.unlockWithRecoveryKey();
    if (!canUseRecoveryCode(authUser)) {
      throw new Error("The recovery code is limited to the listed Super Admin accounts with a verified email. Use Request SOS2FA Code.");
    }
    const input = byId("sos2faRecoveryCode");
    const recoveryCode = String(input?.value || "").trim();
    if (!recoveryCode) throw new Error("Enter the recovery code.");
    setStatus("Checking recovery code…");
    const result = await callable("verifySos2faRecoveryCode")({recoveryCode});
    if (input) input.value = "";
    unlock("entityManagement", result?.data || {});
    challengeRequested = false;
    setStatus("SOS2FA unlocked with the recovery code for this browser session.");
    syncGateUi("entityManagement", true);
    await logActivity("entity_management_unlocked", {panel: activeEntityPanel()?.id || "entityManagement", via: "recovery-code"});
    fireUnlock("entityManagement");
    return true;
  }

  async function requireUnlock(scope) {
    const authUser = firebase.auth().currentUser;
    if (!authUser) {
      syncGateUi(scope, false);
      return false;
    }
    const claims = await loadClaims(authUser);
    if (firebase.auth().currentUser?.uid !== authUser.uid) return false;
    syncRecoveryUi(authUser);
    if (!isMasterAdminUser(authUser, claims)) {
      setStatus("Only a Master Admin may unlock Entity Management with SOS2FA.");
      syncGateUi(scope, false);
      byId("sos2faActions")?.classList.add("hidden");
      byId("sos2faSendBtn")?.classList.add("hidden");
      return false;
    }
    byId("sos2faActions")?.classList.remove("hidden");
    byId("sos2faSendBtn")?.classList.remove("hidden");
    document.dispatchEvent(new CustomEvent("floqr:sos2fa-gate", {detail: {scope}}));
    if (isUnlocked(scope)) {
      syncGateUi(scope, true);
      return true;
    }
    syncGateUi(scope, false);
    return false;
  }

  function onPanelActivate(panelId) {
    if (!isEntityMgmtPanel(panelId)) {
      parkGate();
      byId("sos2faGate")?.classList.add("hidden");
      return;
    }
    requireUnlock("entityManagement");
  }

  function fireUnlock(scope) {
    const cb = unlockCallbacks.get(scope);
    if (typeof cb === "function") cb();
    document.dispatchEvent(new CustomEvent("floqr:sos2fa-unlocked", {detail: {scope}}));
  }

  function bindUi(scope) {
    if (uiBound) return;
    uiBound = true;
    byId("sos2faSendBtn")?.addEventListener("click", async () => {
      try {
        await sendCode();
        byId("sos2faCode")?.focus();
      } catch (e) {
        setStatus(e.message || String(e));
      }
    });
    byId("sos2faVerifyBtn")?.addEventListener("click", async () => {
      try {
        await verifyCode();
      } catch (e) {
        if (e.message !== WRONG_CODE_MESSAGE) setStatus(e.message || String(e));
      }
    });
    byId("sos2faLockBtn")?.addEventListener("click", async () => {
      lock(scope);
      syncGateUi(scope, false);
      setStatus("Entity Management locked. Unlock with SOS2FA to continue.");
      try {
        await logActivity("entity_management_locked", {});
      } catch (_) {}
    });
    byId("sos2faRecoveryBtn")?.addEventListener("click", async () => {
      try {
        await verifyRecoveryCode();
      } catch (e) {
        setStatus(e.message || String(e));
      }
    });
    byId("sos2faRecoveryCode")?.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        byId("sos2faRecoveryBtn")?.click();
      }
    });
    byId("sos2faCode")?.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        byId("sos2faVerifyBtn")?.click();
      }
    });
  }

  function mount(options = {}) {
    const scope = options.scope || "entityManagement";
    if (typeof options.onUnlocked === "function") unlockCallbacks.set(scope, options.onUnlocked);
    bindUi(scope);
    ensureGatedWrappers();
    return requireUnlock(scope, options);
  }

  root.FLOQRSOS2FA = {
    name: "SOS2FA",
    fullName: "Social OS 2FA",
    ENTITY_MGMT_PANELS,
    isMasterAdminUser,
    // Older callers (seed tools) use this name; it is the Master Admin check.
    isSuperAdminUser: isMasterAdminUser,
    canUseRecoveryCode,
    loadClaims,
    isEntityMgmtPanel,
    isUnlocked,
    getSessionId,
    sessionId: (scope) => getSessionId(scope || "entityManagement"),
    unlock,
    lock,
    sendCode,
    verifyCode,
    verifyRecoveryCode,
    openSession,
    requireUnlock,
    onPanelActivate,
    mount,
    syncGateUi,
    logActivity,
    DEFAULT_TTL_MS,
    WRONG_CODE_MESSAGE
  };
})(window);
