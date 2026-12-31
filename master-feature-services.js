/* Master Admin — Features Mgmt (Release Control, Beta & Testing, Audit Trail).
   Design notes: .cursor/rules/design-notes-feature-services.mdc */
(function (root) {
  "use strict";

  const SCOPE = "entityManagement";
  // Without this, a stuck connection reads as an empty list: "No active beta testers" while they are all still there.
  const FROM_SERVER = {source: "server"};
  const PANEL_IDS = Object.freeze([
    "featuresReleaseControl",
    "featuresBetaTesting",
    "featuresBotDee",
    "featuresAuditTrail"
  ]);
  const BOT_DEE_SETTINGS_DOC = "botDeeSettings/default";
  const DEFAULT_IDLE_SECONDS = 300;
  const MIN_IDLE_SECONDS = 15;
  const MAX_IDLE_SECONDS = 600;
  const AUDIT_LIMIT = 40;
  const RESULT_LIMIT = 20;
  const REASON_MIN = 8;
  const LOAD_TIMEOUT_MS = 20000;
  const AUDIT_JSON_MAX = 1200;
  /** Tester name lookup budget; well under LOAD_TIMEOUT_MS so a slow read falls back to emails instead of failing the panel. */
  const NAME_LOOKUP_TIMEOUT_MS = 6000;

  let bound = false;
  let seededOnce = false;
  let features = {};
  /** Last Features Mgmt sub-tab mounted (for SOS2FA re-entry). */
  let activePanelId = "featuresReleaseControl";
  /** Selected patron uid from search results (radio). */
  let selectedInviteUid = "";

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  }

  function setStatus(id, message) {
    const el = byId(id);
    if (el) el.textContent = message || "";
  }

  function db() {
    return root.firebase.firestore();
  }

  function isUnlocked() {
    return !!root.FLOQRSOS2FA?.isUnlocked?.(SCOPE);
  }

  function callable(name) {
    return root.firebase.app().functions("us-central1").httpsCallable(name);
  }

  async function call(name, data = {}) {
    const sessionId = root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || "";
    const result = await callable(name)({...data, sos2faSessionId: sessionId});
    return result?.data || {};
  }

  function errorText(error) {
    if (error?.code === "unavailable") return "FLOQR couldn't reach its database from this tab. Nothing is lost. Reload the page to try again.";
    return String(error?.message || error || "Request failed.").replace(/^.*?:\s(?=[A-Z])/, "");
  }

  function withTimeout(promise, label, ms = LOAD_TIMEOUT_MS) {
    let timer;
    return Promise.race([
      Promise.resolve(promise).finally(() => clearTimeout(timer)),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s. Tap Reload.`)), ms);
      })
    ]);
  }

  function formatWhen(ms) {
    const value = Number(ms || 0);
    return value ? new Date(value).toISOString().replace("T", " ").slice(0, 19) : "—";
  }

  function catalog() {
    return root.FLOQRFeatureServices?.CATALOG || [];
  }

  function testLink(base) {
    const nav = root.FLOQRNav;
    const [path, query = ""] = base.route.split("?");
    const params = Object.fromEntries(new URLSearchParams(query));
    return nav?.stampCurrentVersion?.(path, {...params, from: "features-services"}) || base.route;
  }

  async function loadFeatures() {
    const snap = await db().collection("featureServices").get(FROM_SERVER);
    const next = {};
    const canon = key => root.FLOQRFeatureServices?.canonicalizeFeatureKey?.(key) || key;
    catalog().forEach(base => { next[base.key] = root.FLOQRFeatureServices.normalize(base.key, null); });
    snap.forEach(doc => {
      const key = canon(doc.id);
      const row = root.FLOQRFeatureServices.normalize(key, doc.data());
      if (!row) return;
      // A legacy alias doc (supRstar → floqCast, floqAi → botDee, traditionalTheme → siteChrome) never
      // overrides the real doc. Saves write the real doc, so letting the alias win made those saves look lost.
      if (doc.id !== key && snap.docs.some(other => other.id === key)) return;
      next[key] = row;
    });
    features = next;
    return snap.size;
  }

  /** Each stage as the three saved switches. Off keeps the other two, so a feature comes back at the stage it had. */
  const STAGE_FLAGS = {off: {IsFeatureEnabled: 0}, testOnly: {IsFeatureEnabled: 1, IsTestFeature: 1, IsTestOnly: 1}, test: {IsFeatureEnabled: 1, IsTestFeature: 1, IsTestOnly: 0}, live: {IsFeatureEnabled: 1, IsTestFeature: 0, IsTestOnly: 0}};

  function stagePicker(base, row) {
    const current = stateOf(row);
    return `<select data-feature-stage="${esc(base.key)}" aria-label="${esc(`${base.label}: Stage`)}">${Object.keys(STAGE_FLAGS).map(state => `<option value="${state}"${state === current ? " selected" : ""}>${STAGE_NAME[state]}</option>`).join("")}</select>`;
  }

  /** The switch that sends Beta and Test icons to the test branch's version. It is not a feature, and on that version it does nothing. */
  const BETA_SWITCH = "betaSite";
  const onTestVersion = () => /^floqr-(test|stage)-/.test(root.location?.hostname || "");

  function renderBetaSwitch() {
    const host = byId("betaIconsSwitch");
    if (!host) return;
    host.innerHTML = onTestVersion() ? "" : `<div class="profile-grid"><label class="consent-checkbox"><input type="checkbox" data-beta-icons${Number(features[BETA_SWITCH]?.IsFeatureEnabled) === 1 ? " checked" : ""}/><span>Beta icons open the beta version</span></label></div><p class="sub small">Off: every icon opens its page here. On: icons marked Beta or Test open the version released from the test branch. This moves all of them at once.</p>`;
  }

  const STATE_TEXT = {
    off: "Off: nobody sees it",
    testOnly: "Test: Master Admins only. Opens the test version, which has its own accounts and made-up data",
    test: "Beta: granted beta testers see it on Search; Master Admins use the link here",
    live: "Production: every patron sees it on Search"
  };

  const SITE_CHROME_STATE_TEXT = {
    off: "Off: Nightlife stays the only site look",
    testOnly: "Test: Master Admins only",
    test: "Beta: granted beta testers (and Master Admins) choose Nightlife / Traditional / Black Tiffany / White-Black / Purple & White / Black & Dark Green via isSiteChrome in My Profile",
    live: "Production: every patron can choose Site chrome (isSiteChrome) in My Profile"
  };

  function stateTextFor(base, state) {
    if (base?.key === "siteChrome") return SITE_CHROME_STATE_TEXT[state] || STATE_TEXT[state];
    return STATE_TEXT[state];
  }

  const STAGE_NAME = {off: "Off", testOnly: "Test", test: "Beta", live: "Production"};

  function revisionText(row) {
    return `<span class="feature-revision" title="Number of saved changes to this feature">Revision ${esc(row.revision)}</span>`;
  }

  function featureCell(base, row) {
    const state = stateOf(row);
    const isSiteChrome = base.key === "siteChrome";
    const link = state === "off"
      ? `<small class="feature-open-note">Choose a stage to open it.</small>`
      : isSiteChrome
        ? `<a class="feature-open-link" href="${esc(testLink(base))}" target="_blank" rel="noopener">Open Appearance</a><small class="feature-open-note">isSiteChrome: 0 Nightlife · 1 Traditional · 2 Black Tiffany · 3 White/Black · 4 Purple & White · 5 Black & Dark Green</small>`
        : `<a class="feature-open-link" href="${esc(testLink(base))}" target="_blank" rel="noopener">Open ${esc(base.label)}</a>`;
    return `<strong>${esc(base.label)}</strong><small class="feature-state">${esc(stateTextFor(base, state))}</small>${link}`;
  }

  function stateOf(row) {
    return root.FLOQRFeatureServices?.stateOf?.(row) || "off";
  }

  function featureLabel(key) {
    return catalog().find(base => base.key === key)?.label || key;
  }

  function betaKeys() {
    return root.FLOQRFeatureServices?.BETA_ELIGIBLE_KEYS || [];
  }

  function renderFeatures() {
    const tbody = byId("featureServicesRows");
    if (!tbody) return;
    renderBetaSwitch();
    tbody.innerHTML = catalog().filter(base => base.key !== BETA_SWITCH).map(base => {
      const row = features[base.key] || base;
      const last = row.revision
        ? `<div>${revisionText(row)} · ${esc(row.updatedByEmail || "system")} · ${esc(formatWhen(row.updatedAtMs))}<small class="feature-reason">${esc(row.lastChangeReason || "")}</small></div>`
        : "<div><small>Packaged default (not saved yet)</small></div>";
      return `<tr>
        <td data-label="Feature" class="feature-name-cell">${featureCell(base, row)}</td>
        <td data-label="Stage" class="feature-flag-cell">${stagePicker(base, row)}</td>
        <td data-label="Last change" class="feature-last-cell">${last}</td>
      </tr>`;
    }).join("");
    renderInviteFeatures();
    syncSaveAllState();
  }

  /** Features whose chosen stage differs from the saved one, as the switches to save. */
  function pendingFeatureChanges() {
    return catalog().map(base => {
      const row = features[base.key] || {};
      const input = document.querySelector(base.key === BETA_SWITCH ? "#betaIconsSwitch [data-beta-icons]" : `#featureServicesRows [data-feature-stage="${CSS.escape(base.key)}"]`);
      if (!input) return null;
      const stage = base.key === BETA_SWITCH ? (input.checked ? "test" : "off") : input.value;
      if (stage === stateOf(row)) return null;
      const payload = {featureKey: base.key};
      ["IsFeatureEnabled", "IsTestFeature", "IsTestOnly"].forEach(field => { payload[field] = STAGE_FLAGS[stage][field] ?? Number(row[field] || 0); });
      return payload;
    }).filter(Boolean);
  }

  /** True while a Save all is running, so a tick mid-save cannot re-enable the button (double submit). */
  let savingFeatures = false;
  let savingTesters = false;

  function syncSaveAllState() {
    const btn = byId("featureServicesSaveAllBtn");
    if (!btn || savingFeatures) return;
    const count = pendingFeatureChanges().length;
    btn.textContent = count ? `Save all changes (${count})` : "Save all changes";
    btn.disabled = !count;
    btn.setAttribute("aria-disabled", count ? "false" : "true");
  }

  function featureCheckboxes(attrs, granted = {}) {
    return betaKeys().map(key => {
      const state = stateOf(features[key]);
      const checked = Number(granted[key]) === 1 && state !== "off" ? " checked" : "";
      const disabled = state === "off" ? " disabled" : "";
      const hint = STATE_TEXT[state] ? ` <small>(${esc(STAGE_NAME[state])})</small>` : "";
      return `<label class="toggle-inline"><input type="checkbox" ${attrs} data-feature-key="${esc(key)}"${checked}${disabled}/> ${esc(featureLabel(key))}${hint}</label>`;
    }).join(" ");
  }

  function shortFeatureLabel(key) {
    const map = {
      mingl: "Mingl",
      bartr: "BartR",
      rydr: "RydR",
      floqCast: "floqCast",
      botDee: "BOT DEE",
      vipReservations: "VIP",
      siteChrome: "Chrome",
      botDeeVoice: "Voice",
      botDeeFace: "Face",
      botDeePortrait: "Portrait",
      roomTravel: "Travel",
      smartViewMinis: "Minis",
      roomFloorPay: "Room pay",
      botDeeWebSearch: "Web",
      traditionalTheme: "Chrome"
    };
    return map[key] || featureLabel(key);
  }

  const OFF_COLUMN_HINT = "Off for everyone, so it can't be granted. Set it to Beta or Production in Release Control first.";

  /** FloqR profile name for a beta tester (users/{uid}); empty when the profile has none. */
  function profileName(profile) {
    const p = profile || {};
    const full = [p.firstName, p.lastName].map(v => String(v || "").trim()).filter(Boolean).join(" ");
    const handle = String(p.floqrHandle || "").trim();
    return String(p.displayName || p.fullName || full || (handle ? `@${handle.replace(/^@/, "")}` : "")).trim();
  }

  /** Reads each tester's own users/{uid} doc (Master Admin may read; no collection scan). */
  async function loadTesterNames(uids) {
    const names = {};
    if (await window.FLOQRAdminScreens.on()) {
      (await window.FLOQRAdminScreens.rows("people", null, {uids})).forEach(row => { names[row.uid] = row.displayName; });
      return names;
    }
    const results = await Promise.allSettled(uids.map(uid => db().collection("users").doc(uid).get()));
    results.forEach((result, i) => {
      if (result.status !== "fulfilled" || !result.value?.exists) return;
      const name = profileName(result.value.data());
      if (name) names[uids[i]] = name;
    });
    return names;
  }

  /** The same shape as a database answer, from the server's list while the data access switch is on (ADR 0069). */
  async function listDocs(list, direct) {
    if (!(await window.FLOQRAdminScreens.on())) return direct();
    const docs = (await window.FLOQRAdminScreens.rows(list)).map(row => ({id: row.id, data: () => row}));
    return {docs, empty: !docs.length};
  }

  function featureTableHeaders() {
    return betaKeys().map(key => {
      const state = stateOf(features[key]);
      const hint = STATE_TEXT[state] ? ` (${STAGE_NAME[state]})` : "";
      const off = state === "off";
      const title = off ? `${featureLabel(key)}: ${OFF_COLUMN_HINT}` : `${featureLabel(key)}${hint}`;
      const badge = off ? "<span class=\"beta-feat-off-badge\">Off</span>" : "";
      return `<th scope="col" class="beta-feat-col${off ? " is-off" : ""}" title="${esc(title)}">${esc(shortFeatureLabel(key))}${badge}</th>`;
    }).join("");
  }

  function featureTableCells(uid, granted = {}) {
    return betaKeys().map(key => {
      const state = stateOf(features[key]);
      const checked = Number(granted[key]) === 1 && state !== "off" ? " checked" : "";
      const disabled = state === "off" ? " disabled" : "";
      const title = state === "off"
        ? `${featureLabel(key)}: ${OFF_COLUMN_HINT}`
        : `${featureLabel(key)}${STATE_TEXT[state] ? ` (${STAGE_NAME[state]})` : ""}`;
      return `<td class="beta-feat-cell${state === "off" ? " is-off" : ""}"><label class="beta-feat-check" title="${esc(title)}"><input type="checkbox" data-tester-feature="${esc(uid)}" data-feature-key="${esc(key)}"${checked}${disabled}/><span class="visually-hidden">${esc(title)}</span></label></td>`;
    }).join("");
  }

  function renderInviteFeatures() {
    const box = byId("betaInviteFeatures");
    if (!box) return;
    const previous = Object.fromEntries([...box.querySelectorAll("input[data-invite-feature]")].map(input => [input.dataset.featureKey, input.checked ? 1 : 0]));
    box.innerHTML = `<legend>Features this tester may use</legend>${featureCheckboxes("data-invite-feature=\"1\"", previous)}`;
    syncInviteFeaturesVisibility();
  }

  /** PC: features always visible. Tablet/mobile (≤1024px): only after a patron is selected (.is-ready). */
  function syncInviteFeaturesVisibility() {
    const box = byId("betaInviteFeatures");
    if (!box) return;
    box.classList.toggle("is-ready", !!selectedInviteUid);
  }

  function syncInviteSubmitState() {
    const btn = byId("betaInviteSubmitBtn");
    if (!btn) return;
    const note = String(byId("betaInviteNote")?.value || "").trim();
    const ready = !!selectedInviteUid && note.length >= 3;
    btn.disabled = !ready;
    btn.setAttribute("aria-disabled", ready ? "false" : "true");
  }

  function selectInvitePatron(uid) {
    selectedInviteUid = String(uid || "");
    document.querySelectorAll("#betaPatronResults input[name=\"betaInvitePick\"]").forEach(input => {
      input.checked = input.value === selectedInviteUid;
    });
    syncInviteFeaturesVisibility();
    syncInviteSubmitState();
  }

  function checkedKeys(selector) {
    return [...document.querySelectorAll(selector)].filter(input => input.checked).map(input => input.dataset.featureKey);
  }

  /** Reason for the audit trail, asked after Save. Design notes: .cursor/rules/reason-prompt-on-save.mdc */
  async function askReason(summary, statusId) {
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus(statusId, "The reason window did not load. Reload the page and try again.");
      return null;
    }
    const reason = await promptApi.ask({summary, minLength: REASON_MIN});
    if (!reason) setStatus(statusId, "Cancelled — nothing was saved.");
    return reason;
  }

  function flagChangeSummary(key, payload) {
    const row = features[key] || {};
    if (key === BETA_SWITCH) return `Beta icons open the beta version: ${payload.IsFeatureEnabled ? "off → on" : "on → off"}`;
    return `${featureLabel(key)}: ${STAGE_NAME[stateOf(row)]} → ${STAGE_NAME[stateOf(payload)]}`;
  }

  /** One Save for every changed row: one reason, one callable per feature (each keeps its own audit record). */
  /** Holds a Save all button disabled for the whole batch (reason prompt, every callable, reload). */
  function lockSaveAll(id, locked) {
    const btn = byId(id);
    if (!btn) return;
    btn.disabled = locked;
    btn.setAttribute("aria-disabled", locked ? "true" : "false");
    btn.setAttribute("aria-busy", locked ? "true" : "false");
    if (locked) btn.textContent = "Saving…";
  }

  async function saveAllFeatures() {
    if (savingFeatures) return;
    const changes = pendingFeatureChanges();
    if (!changes.length) {
      setStatus("featureServicesStatus", "Nothing changed. Choose another stage first.");
      return;
    }
    savingFeatures = true;
    lockSaveAll("featureServicesSaveAllBtn", true);
    try {
      const summary = changes.map(payload => flagChangeSummary(payload.featureKey, payload)).join("; ");
      const reason = await askReason(summary, "featureServicesStatus");
      if (!reason) return;
      const saved = [];
      const failed = [];
      for (const payload of changes) {
        setStatus("featureServicesStatus", `Saving ${featureLabel(payload.featureKey)} (${saved.length + failed.length + 1} of ${changes.length})…`);
        try {
          await call("setFeatureServiceFlags", {...payload, reason});
          saved.push(featureLabel(payload.featureKey));
        } catch (error) {
          failed.push(`${featureLabel(payload.featureKey)}: ${errorText(error)}`);
        }
      }
      root.FLOQRAdminScreens?.forget?.();
      await refreshFeatures();
      const parts = [];
      if (saved.length) parts.push(`Saved ${saved.join(", ")}.`);
      if (failed.length) parts.push(`Not saved — ${failed.join("; ")}`);
      setStatus("featureServicesStatus", parts.join(" "));
    } finally {
      savingFeatures = false;
      syncSaveAllState();
    }
  }

  async function refreshFeatures() {
    if (!isUnlocked()) {
      setStatus("featureServicesStatus", "Unlock with SOS2FA to manage features.");
      return;
    }
    try {
      const count = await loadFeatures();
      const drifted = Object.values(features).some(row => row.persisted && row.linkFieldsDrifted);
      if ((count < catalog().length || drifted) && !seededOnce) {
        seededOnce = true;
        try {
          const seeded = await call("seedFeatureServices");
          if (seeded.created?.length || seeded.backfilled?.length) await loadFeatures();
        } catch (error) {
          console.warn("Features & Services seed/backfill failed", errorText(error));
          if (count < catalog().length) throw error;
        }
      }
      renderFeatures();
      setStatus("featureServicesStatus", "");
    } catch (error) {
      setStatus("featureServicesStatus", `Could not load features: ${errorText(error)}`);
    }
  }

  function leanUser(doc) {
    const data = doc.data() || {};
    return {
      uid: doc.id,
      displayName: data.displayName || "",
      fullName: data.fullName || "",
      floqrHandle: data.floqrHandle || "",
      email: data.email || "",
      phone: data.phone || data.phoneNumber || ""
    };
  }

  function userLabel(user) {
    return user.displayName || user.fullName || user.floqrHandle || user.email || user.uid;
  }

  function renderPatronHits(hits) {
    return hits.map(user => {
      const already = user.isActiveBetaTester ? " <small>Already a beta tester — use Save in the table below.</small>" : "";
      const handle = user.floqrHandle && userLabel(user) !== user.floqrHandle ? ` <small>@${esc(user.floqrHandle.replace(/^@+/, ""))}</small>` : "";
      return `<label class="queue-item beta-patron-pick"><input type="radio" name="betaInvitePick" value="${esc(user.uid)}"/> <span><strong>${esc(userLabel(user))}</strong>${handle} <small>${esc(user.email || "")}</small>${already}</span></label>`;
    }).join("");
  }

  function patronHitsHeader(count) {
    if (count < 2) return "";
    const more = count >= RESULT_LIMIT ? ` (showing the first ${RESULT_LIMIT}; type more of the name to narrow it)` : "";
    return `<p class="sub small">${count} patrons match. Pick one${more}.</p>`;
  }

  async function searchPatronsByEmailFallback(raw) {
    const emails = [...new Set([raw, raw.toLowerCase()])];
    const snaps = await Promise.all(emails.map(email => db().collection("users").where("email", "==", email).limit(5).get()));
    const seen = new Set();
    const hits = [];
    snaps.forEach(snap => {
      snap.docs.forEach(doc => {
        if (seen.has(doc.id)) return;
        seen.add(doc.id);
        hits.push(leanUser(doc));
      });
    });
    return hits.slice(0, RESULT_LIMIT);
  }

  async function searchPatrons() {
    const raw = String(byId("betaPatronSearch")?.value || "").trim();
    const out = byId("betaPatronResults");
    if (!out) return;
    selectedInviteUid = "";
    syncInviteFeaturesVisibility();
    syncInviteSubmitState();
    if (raw.length < 2) {
      out.innerHTML = "<p class=\"sub small\">Type at least 2 characters.</p>";
      return;
    }
    out.innerHTML = "<p class=\"sub small\">Searching…</p>";
    try {
      let hits = [];
      try {
        const result = await withTimeout(call("findBetaPatron", {query: raw}), "Patron search");
        hits = Array.isArray(result.people) ? result.people.slice(0, RESULT_LIMIT) : [];
      } catch (error) {
        if (!raw.includes("@") || await window.FLOQRAdminScreens.on()) throw error;
        hits = await withTimeout(searchPatronsByEmailFallback(raw), "Patron search");
      }
      out.innerHTML = hits.length
        ? patronHitsHeader(hits.length) + renderPatronHits(hits)
        : (await window.FLOQRAdminScreens.on())
          ? "<p class=\"sub small\">No patron has that email or FLOQR handle. Type the full one.</p>"
          : "<p class=\"sub small\">No patrons match that name, FLOQR handle or email. Try part of the name or the sign-in email.</p>";
    } catch (error) {
      out.innerHTML = `<p class="sub small">${esc(errorText(error))}</p>`;
    }
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function invite(uid) {
    const targetUid = String(uid || selectedInviteUid || "").trim();
    if (!targetUid) {
      setStatus("betaInviteStatus", "Search for a patron and select them first.");
      return;
    }
    const note = String(byId("betaInviteNote")?.value || "").trim();
    if (note.length < 3) {
      setStatus("betaInviteStatus", "Enter a short note (why they were picked) before inviting.");
      return;
    }
    const featureKeys = checkedKeys("#betaInviteFeatures input[data-invite-feature]")
      .filter(key => stateOf(features[key]) !== "off");
    if (!featureKeys.length) {
      setStatus("betaInviteStatus", "Tick at least one Production or Beta feature (Off features cannot be granted).");
      syncInviteFeaturesVisibility();
      return;
    }
    setStatus("betaInviteStatus", "Sending invitation…");
    try {
      const result = await call("createBetaInvite", {targetUid, featureKeys, note});
      const url = new URL(result.invitePath, window.FLOQR_PUBLIC_BASE || location.href).href;
      const copied = await copyText(url);
      const granted = featureKeys.map(featureLabel).join(", ");
      setStatus("betaInviteStatus", `Invitation for ${granted} sent to ${result.targetEmailMasked || "the patron"}'s Inbox. ${copied ? "Link copied to clipboard." : `Link: ${url}`} Expires ${formatWhen(result.expiresAtMs)} UTC.`);
      selectedInviteUid = "";
      if (byId("betaInviteNote")) byId("betaInviteNote").value = "";
      syncInviteFeaturesVisibility();
      syncInviteSubmitState();
      loadBeta({keepVisible: true}).catch(error => setStatus("betaInviteStatus", errorText(error)));
    } catch (error) {
      setStatus("betaInviteStatus", errorText(error));
    }
  }

  async function loadBeta(options = {}) {
    const testersEl = byId("betaTesterList");
    const invitesEl = byId("betaInviteList");
    const keepVisible = options.keepVisible === true;
    if (testersEl && !(keepVisible && testersEl.querySelector("table"))) testersEl.innerHTML = "<p class=\"sub small\">Loading beta testers…</p>";
    if (invitesEl && !(keepVisible && invitesEl.querySelector(".queue-item, p"))) invitesEl.innerHTML = "<p class=\"sub small\">Loading pending invites…</p>";
    const [testersResult, invitesResult] = await Promise.allSettled([
      withTimeout(listDocs("testers", () => db().collection("betaTesters").where("status", "==", "active").limit(100).get(FROM_SERVER)), "Beta testers"),
      withTimeout(listDocs("invites", () => db().collection("betaInvites").where("status", "==", "pending").limit(100).get(FROM_SERVER)), "Pending invites")
    ]);
    if (testersEl) {
      if (testersResult.status === "rejected") {
        testersEl.innerHTML = `<p class="sub small">${esc(errorText(testersResult.reason))}</p>`;
      } else {
        const testers = testersResult.value;
        if (testers.empty) {
          testersEl.innerHTML = "<p class=\"sub small\">No active beta testers.</p>";
        } else {
          const names = await withTimeout(loadTesterNames(testers.docs.map(doc => doc.id)), "Tester names", NAME_LOOKUP_TIMEOUT_MS).catch(() => ({}));
          const body = testers.docs.map(doc => {
            const row = doc.data();
            const uid = esc(doc.id);
            const name = names[doc.id] || "";
            const email = row.emailMasked || "";
            const who = esc(name || email || doc.id);
            const emailLine = name && email ? `<small class="beta-tester-email">${esc(email)}</small>` : "";
            const meta = `since ${esc(formatWhen(row.acceptedAtMs))} · by ${esc(row.invitedByEmail || "—")}`;
            const tip = esc([name, email].filter(Boolean).join(" · ") || doc.id);
            return `<tr data-tester-uid="${uid}">
              <td class="beta-tester-who" title="${tip}"><strong>${who}</strong>${emailLine}<small>${meta}</small></td>
              ${featureTableCells(uid, row.features || {})}
              <td class="beta-tester-actions">
                <button type="button" class="ghost" data-beta-revoke="${uid}">Revoke</button>
              </td>
            </tr>`;
          }).join("");
          testersEl.innerHTML = `<div class="beta-testers-scroll" role="region" aria-label="Active beta testers">
            <table class="beta-testers-table">
              <thead><tr><th scope="col">Tester</th>${featureTableHeaders()}<th scope="col">Actions</th></tr></thead>
              <tbody>${body}</tbody>
            </table>
          </div>
          <div class="queue-actions beta-testers-save-all"><button type="button" id="betaTestersSaveAllBtn" class="primary" data-floqr-save="skip" disabled aria-disabled="true">Save all tester changes</button></div>${betaKeys().some(key => stateOf(features[key]) === "off") ? `<p class="sub small beta-off-note">Greyed columns marked <span class="beta-feat-off-badge">Off</span> are off for everyone, so they can't be granted. Set the feature to Beta or Production in Release Control first.</p>` : ""}`;
        }
      }
    }
    if (invitesEl) {
      if (invitesResult.status === "rejected") {
        invitesEl.innerHTML = `<p class="sub small">${esc(errorText(invitesResult.reason))}</p>`;
      } else {
        const invites = invitesResult.value;
        const rows = invites.docs.map(doc => doc.data()).sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
        invitesEl.innerHTML = rows.length ? rows.map(row => `<div class="queue-item"><strong>${esc(row.targetName || row.targetEmailMasked || row.targetUid)}</strong>
            <small>${esc(row.targetEmailMasked || "")} · expires ${esc(formatWhen(row.expiresAtMs))} · by ${esc(row.createdByEmail || "")}</small>
            <button type="button" class="ghost" data-invite-revoke="${esc(row.inviteId)}">Revoke invite</button></div>`).join("")
          : "<p class=\"sub small\">No pending invitations.</p>";
      }
    }
  }

  function testerLabel(uid) {
    const button = document.querySelector(`#betaTesterList [data-beta-revoke="${CSS.escape(uid)}"]`);
    const row = button?.closest("tr[data-tester-uid], .queue-item");
    return row?.querySelector(".beta-tester-who strong, strong")?.textContent || "this beta tester";
  }

  async function revokeTester(uid) {
    const reason = await askReason(`Revoke beta access for ${testerLabel(uid)}`, "betaInviteStatus");
    if (!reason) return;
    try {
      await call("revokeBetaTester", {targetUid: uid, reason});
      setStatus("betaInviteStatus", "Beta access revoked.");
      loadBeta({keepVisible: true}).catch(error => setStatus("betaInviteStatus", errorText(error)));
    } catch (error) {
      setStatus("betaInviteStatus", errorText(error));
    }
  }

  /** Testers whose ticks differ from what was loaded (checked vs defaultChecked). */
  function pendingTesterChanges() {
    const byUid = new Map();
    document.querySelectorAll("#betaTesterList input[data-tester-feature]").forEach(input => {
      const uid = input.dataset.testerFeature;
      if (!byUid.has(uid)) byUid.set(uid, {uid, changed: false, featureKeys: []});
      const row = byUid.get(uid);
      if (input.checked !== input.defaultChecked) row.changed = true;
      if (input.checked && !input.disabled) row.featureKeys.push(input.dataset.featureKey);
    });
    return [...byUid.values()].filter(row => row.changed);
  }

  function syncTesterSaveAllState() {
    const btn = byId("betaTestersSaveAllBtn");
    if (!btn || savingTesters) return;
    const count = pendingTesterChanges().length;
    btn.textContent = count ? `Save all tester changes (${count})` : "Save all tester changes";
    btn.disabled = !count;
    btn.setAttribute("aria-disabled", count ? "false" : "true");
  }

  /** One Save for every changed tester: one reason, one setBetaTesterFeatures call per tester (each audited). */
  async function saveAllTesterFeatures() {
    if (savingTesters) return;
    const changes = pendingTesterChanges();
    if (!changes.length) {
      setStatus("betaInviteStatus", "Nothing changed — tick or untick a tester's feature first.");
      return;
    }
    const empty = changes.filter(row => !row.featureKeys.length);
    const ready = changes.filter(row => row.featureKeys.length);
    if (!ready.length) {
      setStatus("betaInviteStatus", `${empty.map(row => testerLabel(row.uid)).join(", ")}: a beta tester needs at least one feature. To remove all access, use Revoke.`);
      return;
    }
    savingTesters = true;
    lockSaveAll("betaTestersSaveAllBtn", true);
    try {
      const summary = ready.map(row => `${testerLabel(row.uid)} → ${row.featureKeys.map(featureLabel).join(", ")}`).join("; ");
      const reason = await askReason(`Beta features: ${summary}`, "betaInviteStatus");
      if (!reason) return;
      const saved = [];
      const failed = empty.map(row => `${testerLabel(row.uid)}: needs at least one feature (use Revoke to remove all)`);
      for (const row of ready) {
        const label = testerLabel(row.uid);
        setStatus("betaInviteStatus", `Saving ${label} (${saved.length + 1} of ${ready.length})…`);
        try {
          await call("setBetaTesterFeatures", {targetUid: row.uid, featureKeys: row.featureKeys, reason});
          saved.push(label);
        } catch (error) {
          failed.push(`${label}: ${errorText(error)}`);
        }
      }
      const parts = [];
      if (saved.length) parts.push(`Saved ${saved.join(", ")}.`);
      if (failed.length) parts.push(`Not saved — ${failed.join("; ")}`);
      const message = parts.join(" ");
      setStatus("betaInviteStatus", message);
      await loadBeta({keepVisible: true}).catch(error => setStatus("betaInviteStatus", errorText(error)));
      setStatus("betaInviteStatus", message);
    } finally {
      savingTesters = false;
      syncTesterSaveAllState();
    }
  }

  async function revokeInvite(inviteId) {
    try {
      await call("revokeBetaInvite", {inviteId});
      setStatus("betaInviteStatus", "Invitation revoked.");
      loadBeta({keepVisible: true}).catch(error => setStatus("betaInviteStatus", errorText(error)));
    } catch (error) {
      setStatus("betaInviteStatus", errorText(error));
    }
  }

  async function recordPromotion() {
    const testKeys = Object.values(features).filter(row => stateOf(row) === "test").map(row => row.key);
    const scope = testKeys.length ? testKeys.map(featureLabel).join(", ") : "no feature currently in testing";
    const reason = await askReason(`Promote test code to live (${scope})`, "featurePromotionStatus");
    if (!reason) return;
    setStatus("featurePromotionStatus", "Recording promotion…");
    try {
      const result = await call("logFeatureCodePromotion", {reason, featureKeys: testKeys});
      setStatus("featurePromotionStatus", `Promotion recorded (audit ${String(result.eventId || "").slice(0, 8)}). In GitHub, click Run workflow on the page that just opened.`);
      if (result.workflowUrl) root.open(result.workflowUrl, "_blank", "noopener");
    } catch (error) {
      setStatus("featurePromotionStatus", errorText(error));
    }
  }

  function auditWhen(row) {
    const iso = String(row.createdAtIso || "");
    return iso ? iso.replace("T", " ").replace(/\.\d+Z$/, "Z") : formatWhen(row.createdAtMs);
  }

  function truncated(value, className = "") {
    const text = String(value == null ? "" : value);
    return text ? `<span class="audit-trunc ${className}" title="${esc(text)}">${esc(text)}</span>` : "";
  }

  function auditChange(row) {
    if (!row.before && !row.after) return "";
    let text = `${JSON.stringify(row.before || {}, null, 1)}\n→\n${JSON.stringify(row.after || {}, null, 1)}`;
    if (text.length > AUDIT_JSON_MAX) text = `${text.slice(0, AUDIT_JSON_MAX)}\n… (truncated)`;
    return `<details class="audit-change"><summary>Before → after</summary><pre class="audit-json">${esc(text)}</pre></details>`;
  }

  function outcomeKey(outcome) {
    const value = String(outcome || "").toLowerCase();
    return ["success", "denied", "failure"].includes(value) ? value : "other";
  }

  /** Integrity chain hash (SHA-256) — not a person/record lookup id. */
  function auditChainHashHtml(row) {
    if (!row.chained || !row.hash) return "";
    const full = String(row.hash);
    const short = full.length > 16 ? `${full.slice(0, 12)}…` : full;
    return `<small class="audit-sub audit-mono" title="Integrity chain hash (SHA-256). Used by Verify integrity — not a patron id.&#10;${esc(full)}">chain ${esc(short)}</small>`;
  }

  function patronLabelFromDoc(data = {}, uid = "") {
    const name = String(data.displayName || data.fullName || data.floqrHandle || "").trim();
    const email = String(data.email || "").trim();
    if (name && email) return `${name} · ${email}`;
    if (name) return name;
    if (email) return email;
    return uid ? `uid ${uid.slice(0, 10)}…` : "";
  }

  async function resolveAuditTargetLabels(rows) {
    const labels = Object.create(null);
    const patronUids = [...new Set(
      rows
        .filter(row => String(row.targetType || "") === "patron" && row.targetId)
        .map(row => String(row.targetId))
    )].slice(0, AUDIT_LIMIT);
    if (await window.FLOQRAdminScreens.on()) {
      const people = await withTimeout(window.FLOQRAdminScreens.rows("people", null, {uids: patronUids}), "Audit patron labels", 8000).catch(() => []);
      people.forEach(row => { labels[row.uid] = row.displayName; });
      return labels;
    }
    await withTimeout(Promise.all(patronUids.map(async uid => {
      try {
        const snap = await db().collection("users").doc(uid).get();
        labels[uid] = patronLabelFromDoc(snap.exists ? snap.data() : {}, uid);
      } catch (_) {
        labels[uid] = `uid ${uid.slice(0, 10)}…`;
      }
    })), "Audit patron labels", 8000).catch(() => {});
    return labels;
  }

  function auditTargetHtml(row, labels = {}) {
    const type = String(row.targetType || "").trim();
    const id = String(row.targetId || "").trim();
    if (!type && !id) return "—";
    if (type === "patron" && id) {
      const label = labels[id] || row.detail?.targetEmailMasked || `uid ${id.slice(0, 10)}…`;
      return `<span class="audit-trunc" title="Patron Firebase uid: ${esc(id)}">${esc(`patron · ${label}`)}</span>`;
    }
    if (type === "demoAccount" && id) {
      return `<span class="audit-trunc" title="${esc(id)}">${esc(`demo · ${id}`)}</span>`;
    }
    if (type === "feature" && id) {
      return `<span class="audit-trunc" title="${esc(id)}">${esc(`feature · ${featureLabel(id)}`)}</span>`;
    }
    const raw = [type, id].filter(Boolean).join(": ");
    return truncated(raw) || "—";
  }

  function auditRowHtml(row, labels = {}) {
    const seq = row.chained ? `<span class="audit-seq">#${esc(row.seq)}</span>` : "";
    const hash = auditChainHashHtml(row);
    const role = row.actorRole ? `<small class="audit-sub">${esc(row.actorRole)}</small>` : "";
    return `<tr class="audit-row">
      <td data-label="When (UTC)"><time datetime="${esc(row.createdAtIso || "")}">${esc(auditWhen(row))}</time>${seq}${hash}</td>
      <td data-label="Event"><code class="audit-event">${esc(row.eventType || "—")}</code>${auditChange(row)}</td>
      <td data-label="Who">${truncated(row.actorEmail || row.actorUid || "—")}${role}${truncated(row.sourceIpTruncated, "audit-mono")}</td>
      <td data-label="Target">${auditTargetHtml(row, labels)}</td>
      <td data-label="Outcome"><span class="audit-outcome is-${outcomeKey(row.outcome)}">${esc(row.outcome || "—")}</span></td>
      <td data-label="Reason">${esc(row.reason || "—")}</td>
    </tr>`;
  }

  async function loadAudit() {
    const tbody = byId("featureAuditRows");
    if (!tbody) return;
    tbody.innerHTML = "<tr class=\"audit-empty\"><td colspan=\"6\">Loading audit trail…</td></tr>";
    setStatus("featureAuditStatus", "");
    try {
      const snap = await withTimeout(
        db().collection("featureServiceAuditLogs").orderBy("createdAtMs", "desc").limit(AUDIT_LIMIT).get(),
        "Audit trail"
      );
      if (snap.empty) {
        tbody.innerHTML = "<tr class=\"audit-empty\"><td colspan=\"6\">No activity yet.</td></tr>";
        return;
      }
      const rows = snap.docs.map(doc => doc.data() || {});
      const labels = await resolveAuditTargetLabels(rows);
      tbody.innerHTML = rows.map(row => auditRowHtml(row, labels)).join("");
    } catch (error) {
      tbody.innerHTML = `<tr class="audit-empty"><td colspan="6">${esc(errorText(error))}</td></tr>`;
      setStatus("featureAuditStatus", `Could not load audit trail: ${errorText(error)}`);
    }
  }

  async function verifyAudit() {
    setStatus("featureAuditStatus", "Verifying hash chain…");
    try {
      const result = await call("verifyFeatureServiceAuditChain", {limit: 2000});
      setStatus("featureAuditStatus", result.ok
        ? `Integrity OK — ${result.checked} chained records verified (head #${result.headSeq}).`
        : `Integrity FAILED at ${result.brokenAt || "head"} (${result.issue}). Escalate per the security incident process.`);
      await loadAudit();
    } catch (error) {
      setStatus("featureAuditStatus", errorText(error));
    }
  }

  function onPanelClick(event) {
    const pick = event.target.closest("input[name=\"betaInvitePick\"]");
    if (pick) {
      selectInvitePatron(pick.value);
      return;
    }
    const pickLabel = event.target.closest("label.beta-patron-pick");
    if (pickLabel && !event.target.closest("input")) {
      const radio = pickLabel.querySelector("input[name=\"betaInvitePick\"]");
      if (radio) {
        radio.checked = true;
        selectInvitePatron(radio.value);
      }
      return;
    }
    const target = event.target.closest("button");
    if (!target) return;
    if (target.id === "betaInviteSubmitBtn") invite(selectedInviteUid);
    else if (target.id === "featureServicesSaveAllBtn") saveAllFeatures();
    else if (target.id === "betaTestersSaveAllBtn") saveAllTesterFeatures();
    else if (target.dataset.betaRevoke) revokeTester(target.dataset.betaRevoke);
    else if (target.dataset.inviteRevoke) revokeInvite(target.dataset.inviteRevoke);
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    PANEL_IDS.forEach(id => byId(id)?.addEventListener("click", onPanelClick));
    byId("featureServicesReloadBtn")?.addEventListener("click", () => refreshFeatures());
    ["featureServicesRows", "betaIconsSwitch"].forEach(id => byId(id)?.addEventListener("change", () => syncSaveAllState()));
    byId("betaTesterList")?.addEventListener("change", () => syncTesterSaveAllState());
    byId("betaPatronSearchBtn")?.addEventListener("click", () => searchPatrons());
    byId("betaPatronSearch")?.addEventListener("keydown", event => { if (event.key === "Enter") searchPatrons(); });
    byId("betaInviteNote")?.addEventListener("input", () => syncInviteSubmitState());
    byId("featurePromotionBtn")?.addEventListener("click", () => recordPromotion());
    byId("featureAuditReloadBtn")?.addEventListener("click", () => loadAudit());
    byId("featureAuditVerifyBtn")?.addEventListener("click", () => verifyAudit());
    byId("botDeeSettingsSave")?.addEventListener("click", () => saveBotDeeSettings());
    byId("botDeeSettingsReload")?.addEventListener("click", () => loadBotDeeSettings());
    byId("botDeeCitySave")?.addEventListener("click", () => saveBotDeeCityToken());
    byId("botDeeCityReload")?.addEventListener("click", () => loadBotDeeCityTokens());
    byId("botDeeFounderSave")?.addEventListener("click", () => saveBotDeeFounderBio());
    byId("botDeeCurrentFactsSave")?.addEventListener("click", () => saveBotDeeCurrentFacts());
    byId("botDeePronunciationSave")?.addEventListener("click", () => saveBotDeePronunciation());
    byId("botDeePronunciationReload")?.addEventListener("click", () => loadBotDeePronunciation());
    byId("botDeeKnowledgeDoc")?.addEventListener("change", () => renderKnowledge());
    byId("botDeeKnowledgeLang")?.addEventListener("change", () => renderKnowledgeLang());
    byId("botDeeKnowledgeReload")?.addEventListener("click", () => loadBotDeeKnowledge());
    byId("botDeeKnowledgeProcess")?.addEventListener("click", () => processBotDeeKnowledge());
    byId("botDeeKnowledgeSaveLang")?.addEventListener("click", () => saveBotDeeKnowledgeLang());
    byId("botDeeKnowledgeApprove")?.addEventListener("click", () => approveBotDeeKnowledge());
    byId("botDeeSkillPick")?.addEventListener("change", () => renderSkill());
    byId("botDeeSkillNew")?.addEventListener("click", () => newSkill());
    byId("botDeeSkillSourceKind")?.addEventListener("change", () => renderSkillSourceKind());
    byId("botDeeLexAdd")?.addEventListener("click", () => { lexAddRow({}); lexCount(); });
    byId("botDeeLexBody")?.addEventListener("click", event => {
      const btn = event.target.closest?.("[data-lex-remove]");
      if (btn) { btn.closest("tr")?.remove(); lexCount(); }
    });
    byId("botDeeSkillLang")?.addEventListener("change", () => renderSkillLang());
    byId("botDeeSkillResult")?.addEventListener("input", () => renderSkillCount());
    byId("botDeeSkillText")?.addEventListener("input", () => renderSkillCount());
    byId("botDeeSkillSave")?.addEventListener("click", () => saveSkill());
    byId("botDeeOutfitsSave")?.addEventListener("click", () => saveBotDeeOutfits());
    byId("botDeeSkillProcess")?.addEventListener("click", () => skillAction("processBotDeeSkill", "Read and translate", "Reading and translating… (up to a few minutes)"));
    byId("botDeeSkillPause")?.addEventListener("click", () => toggleSkillPause());
    byId("botDeeSkillDelete")?.addEventListener("click", () => deleteSkill());
    byId("botDeeSkillSaveLang")?.addEventListener("click", () => saveSkillLang());
    byId("botDeeSkillApprove")?.addEventListener("click", () => skillAction("approveBotDeeSkill", "Approve and push live", "Pushing live…"));
    byId("botDeeSkillCapSave")?.addEventListener("click", () => saveSkillCap());
    byId("botDeeSkillWebhook")?.addEventListener("click", () => rotateSkillWebhook());
    byId("botDeeSkillNotify")?.addEventListener("change", event => setSkillNotify(event.target));
    byId("botDeeFounderReload")?.addEventListener("click", () => loadBotDeeFounderBio());
    byId("botDeeCurrentFactsReload")?.addEventListener("click", () => loadBotDeeCurrentFacts());
    byId("botDeeGroundingCheck")?.addEventListener("click", () => runBotDeeGroundingCheck());
    byId("botDeeCityPreview")?.addEventListener("click", () => previewBotDeeCityToken());
    byId("botDeeCityToken")?.addEventListener("input", () => scheduleCitySuggest());
    byId("botDeeGeminiSave")?.addEventListener("click", () => saveBotDeeGeminiSettings());
    byId("botDeeGeminiReload")?.addEventListener("click", () => loadBotDeeGeminiSettings());
    byId("botDeeMgmtSubtabs")?.addEventListener("click", event => {
      const btn = event.target?.closest?.("[data-botdee-page]");
      if (!btn) return;
      showBotDeeMgmtPage(btn.dataset.botdeePage);
    });
    byId("botDeeManifestReload")?.addEventListener("click", () => loadBotDeeManifest());
    byId("botDeeLegalSave")?.addEventListener("click", () => saveBotDeeLegalGate());
    byId("botDeeSlotSave")?.addEventListener("click", () => saveBotDeeProviderSlot());
    byId("botDeeMasterLoadFeaturesSmartView")?.addEventListener("click", () => {
      root.FLOQRFeaturesSmartView?.mount?.("botDeeMasterFeaturesSmartView");
    });
    if (typeof window.matchMedia === "function") {
      const mq = window.matchMedia("(max-width: 1024px)");
      const onMq = () => syncInviteFeaturesVisibility();
      if (mq.addEventListener) mq.addEventListener("change", onMq);
      else if (mq.addListener) mq.addListener(onMq);
    }
    document.addEventListener("floqr:sos2fa-unlocked", event => {
      if (event.detail?.scope !== SCOPE) return;
      const active = PANEL_IDS.find(id => byId(id)?.classList.contains("active"));
      if (active) mount(active);
    });
    syncInviteFeaturesVisibility();
    syncInviteSubmitState();
  }

  /** Ensure catalog flags are in memory (needed for beta feature checkboxes). */
  async function ensureFeaturesLoaded() {
    const persisted = Object.values(features).some(row => row && row.persisted);
    if (persisted) return;
    await withTimeout(loadFeatures(), "Feature catalog");
    renderInviteFeatures();
  }

  async function loadReleaseControl() {
    if (!isUnlocked()) {
      setStatus("featureServicesStatus", "Unlock with SOS2FA to manage features.");
      return;
    }
    setStatus("featureServicesStatus", "Loading feature flags…");
    try {
      await refreshFeatures();
      if (!String(byId("featureServicesStatus")?.textContent || "").trim()) {
        setStatus("featureServicesStatus", "");
      }
    } catch (error) {
      setStatus("featureServicesStatus", errorText(error));
    }
  }

  async function loadBetaTesting() {
    if (!isUnlocked()) {
      setStatus("betaInviteStatus", "Unlock with SOS2FA to manage beta testers.");
      return;
    }
    setStatus("betaInviteStatus", "Loading beta testers…");
    try {
      await ensureFeaturesLoaded();
      await withTimeout(loadBeta(), "Beta testers");
      if (!String(byId("betaInviteStatus")?.textContent || "").trim()) {
        setStatus("betaInviteStatus", "");
      }
    } catch (error) {
      setStatus("betaInviteStatus", errorText(error));
    }
  }

  async function loadAuditTrail() {
    if (!isUnlocked()) {
      setStatus("featureAuditStatus", "Unlock with SOS2FA to view the audit trail.");
      return;
    }
    setStatus("featureAuditStatus", "Loading audit trail…");
    try {
      await withTimeout(loadAudit(), "Audit trail");
      if (!String(byId("featureAuditStatus")?.textContent || "").trim()) {
        setStatus("featureAuditStatus", "");
      }
    } catch (error) {
      setStatus("featureAuditStatus", errorText(error));
    }
  }

  function clampIdleSeconds(raw) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return DEFAULT_IDLE_SECONDS;
    return Math.min(MAX_IDLE_SECONDS, Math.max(MIN_IDLE_SECONDS, n));
  }

  function showBotDeeMgmtPage(page) {
    const key = String(page || "pause").trim() || "pause";
    document.querySelectorAll("#featuresBotDee .botdee-mgmt-page[data-botdee-page]").forEach(el => {
      const on = el.dataset.botdeePage === key;
      el.classList.toggle("hidden", !on);
      el.hidden = !on;
    });
    document.querySelectorAll("#botDeeMgmtSubtabs [data-botdee-page]").forEach(btn => {
      const on = btn.dataset.botdeePage === key;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (key === "legal") loadBotDeeManifest();
    if (key === "smartviews") {
      root.FLOQRBotDeeUpgradeUi?.bind?.();
      root.FLOQRBotDeeUpgradeUi?.loadDemos?.("botDeeMasterSmartViewDemo");
    }
    if (key === "smartpreview") {
      root.FLOQRBotDeeUpgradeUi?.bind?.();
      root.FLOQRBotDeeUpgradeUi?.loadSmartPreviewDemos?.("botDeeMasterSmartPreviewDemo");
    }
    if (key === "pause") loadBotDeeSettings();
    if (key === "cities") loadBotDeeCityTokens();
    if (key === "personalization") loadBotDeeFounderBio();
    if (key === "gemini") loadBotDeeGeminiSettings();
    if (key === "pronunciation") loadBotDeePronunciation();
    if (key === "knowledge") {
      loadBotDeeKnowledge();
      loadBotDeeCurrentFacts();
    }
    if (key === "skills") loadBotDeeSkills();
    if (key === "outfits") loadBotDeeOutfits();
  }

  /* BOT DEE web answers beta — Gemini tab. Mirrors functions/botdee-web-core.js (TOPICS, DEFAULT_SETTINGS). */
  const BOT_DEE_GEMINI_DOC = "botDeeSettings/geminiWeb";
  const GEMINI_TOPICS = [
    {id: "politics", label: "Political debate and elections"},
    {id: "sexual", label: "Sexual or adult content"},
    {id: "religion", label: "Religious debate"},
    {id: "violence", label: "Graphic violence and extremism"},
    {id: "hate", label: "Hate and harassment"},
    {id: "weapons_drugs", label: "Weapons and illegal drugs"},
    {id: "self_harm", label: "Suicide and self-harm"},
    {id: "conspiracy", label: "Conspiracy theories and culture-war controversy"}
  ];
  const GEMINI_DEFAULTS = {
    enabled: 1,
    imageSearch: 1,
    maxImages: 6,
    timeoutMs: 15000,
    safetyThreshold: "BLOCK_LOW_AND_ABOVE",
    blockedTopics: GEMINI_TOPICS.map(row => row.id),
    extraBlockedTerms: []
  };

  function geminiSettingsFrom(data) {
    const src = data && typeof data === "object" ? data : {};
    const pick01 = (value, fallback) => (value === 0 || value === 1 ? value : fallback);
    return {
      enabled: pick01(src.enabled, GEMINI_DEFAULTS.enabled),
      imageSearch: pick01(src.imageSearch, GEMINI_DEFAULTS.imageSearch),
      maxImages: Number.isFinite(Number(src.maxImages)) ? Number(src.maxImages) : GEMINI_DEFAULTS.maxImages,
      timeoutMs: Number.isFinite(Number(src.timeoutMs)) ? Number(src.timeoutMs) : GEMINI_DEFAULTS.timeoutMs,
      safetyThreshold: src.safetyThreshold || GEMINI_DEFAULTS.safetyThreshold,
      blockedTopics: Array.isArray(src.blockedTopics) ? src.blockedTopics : GEMINI_DEFAULTS.blockedTopics.slice(),
      extraBlockedTerms: Array.isArray(src.extraBlockedTerms) ? src.extraBlockedTerms : []
    };
  }

  function renderGeminiForm(settings) {
    const row = geminiSettingsFrom(settings);
    const set = (id, fn) => { const el = byId(id); if (el) fn(el); };
    set("botDeeGeminiEnabled", el => { el.checked = row.enabled === 1; });
    set("botDeeGeminiImages", el => { el.checked = row.imageSearch === 1; });
    set("botDeeGeminiMaxImages", el => { el.value = String(row.maxImages); });
    set("botDeeGeminiTimeout", el => { el.value = String(Math.round(row.timeoutMs / 1000)); });
    set("botDeeGeminiSafety", el => { el.value = row.safetyThreshold; });
    set("botDeeGeminiTerms", el => { el.value = row.extraBlockedTerms.join("\n"); });
    const host = byId("botDeeGeminiTopics");
    if (host) {
      host.innerHTML = GEMINI_TOPICS.map(topic => `<label><input type="checkbox" data-gemini-topic="${esc(topic.id)}"${
        row.blockedTopics.includes(topic.id) ? " checked" : ""}/> ${esc(topic.label)}</label>`).join("");
    }
  }

  function readGeminiForm() {
    const num = (id, fallback) => {
      const n = Math.round(Number(byId(id)?.value));
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      enabled: byId("botDeeGeminiEnabled")?.checked ? 1 : 0,
      imageSearch: byId("botDeeGeminiImages")?.checked ? 1 : 0,
      maxImages: Math.min(12, Math.max(0, num("botDeeGeminiMaxImages", GEMINI_DEFAULTS.maxImages))),
      timeoutMs: Math.min(45, Math.max(5, num("botDeeGeminiTimeout", 15))) * 1000,
      safetyThreshold: byId("botDeeGeminiSafety")?.value || GEMINI_DEFAULTS.safetyThreshold,
      blockedTopics: [...document.querySelectorAll("#botDeeGeminiTopics [data-gemini-topic]")]
        .filter(el => el.checked).map(el => el.dataset.geminiTopic),
      extraBlockedTerms: String(byId("botDeeGeminiTerms")?.value || "")
        .split("\n").map(line => line.trim()).filter(Boolean)
    };
  }

  function renderGeminiMeta(data) {
    const meta = byId("botDeeGeminiMeta");
    if (!meta) return;
    if (!data || !data.updatedAtIso) {
      meta.textContent = "Not saved yet — defaults apply (on, images on, strictest safety, every topic blocked).";
      return;
    }
    meta.textContent = `Revision ${data.revision || 0} · ${data.updatedAtIso} · ${data.updatedByEmail || data.updatedByUid || ""} · ${data.lastChangeReason || ""}`;
  }

  async function loadBotDeeGeminiSettings() {
    if (!isUnlocked()) {
      setStatus("botDeeGeminiStatus", "Unlock with SOS2FA to manage BOT DEE web answers.");
      return;
    }
    setStatus("botDeeGeminiStatus", "Loading Gemini settings…");
    try {
      const snap = await db().doc(BOT_DEE_GEMINI_DOC).get();
      const data = snap.exists ? snap.data() || {} : null;
      renderGeminiForm(data);
      renderGeminiMeta(data);
      setStatus("botDeeGeminiStatus", "");
    } catch (error) {
      setStatus("botDeeGeminiStatus", errorText(error));
    }
  }

  async function saveBotDeeGeminiSettings() {
    if (!isUnlocked()) {
      setStatus("botDeeGeminiStatus", "Unlock with SOS2FA to manage BOT DEE web answers.");
      return;
    }
    const next = readGeminiForm();
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeGeminiStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const reason = await promptApi.ask({
      summary: `BOT DEE web answers: ${next.enabled ? "on" : "off"}, ${next.blockedTopics.length} blocked topics, ${next.extraBlockedTerms.length} extra words`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeGeminiStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeeGeminiStatus", "Saving…");
    try {
      const data = await call("setBotDeeGeminiWebSettings", {settings: next, reason});
      renderGeminiForm(data.settings);
      await loadBotDeeGeminiSettings();
      setStatus("botDeeGeminiStatus", `Saved — web answers ${data.settings?.enabled === 1 ? "on" : "off"}.`);
    } catch (error) {
      setStatus("botDeeGeminiStatus", errorText(error));
    }
  }

  function renderBotDeeMeta(row) {
    const meta = byId("botDeeSettingsMeta");
    if (!meta) return;
    if (!row || !row.updatedAtMs) {
      meta.textContent = "Using packaged default (300 seconds / 5 minutes) until you save.";
      return;
    }
    const when = formatWhen(row.updatedAtMs);
    const who = row.updatedByEmail || "—";
    const rev = row.revision != null ? ` · revision ${row.revision}` : "";
    meta.textContent = `Last saved ${when} UTC by ${who}${rev}`;
  }

  async function loadBotDeeManifest() {
    const pre = byId("botDeeManifestPre");
    const prompt = byId("botDeeLegalPrompt");
    const body = byId("botDeeLegalBody");
    const slotBody = byId("botDeeSlotBody");
    if (!isUnlocked()) {
      setStatus("botDeeManifestStatus", "Unlock with SOS2FA to load the BOT DEE capability report.");
      return;
    }
    setStatus("botDeeManifestStatus", "Loading capability report…");
    try {
      const data = await call("getBotDeeCapabilityManifest", {});
      if (pre) pre.textContent = data.reply || JSON.stringify(data.manifest || {}, null, 2);
      const gates = await call("getBotDeeLegalGates", {});
      if (prompt) prompt.textContent = gates.prompt || "";
      if (body) {
        body.innerHTML = (gates.gates || []).map(row => `<tr>
          <td>${esc(row.label)}</td>
          <td>${esc(row.status)}</td>
          <td>${esc(row.mode)}</td>
          <td>${row.evidenceRecorded ? "recorded" : "missing"}</td>
        </tr>`).join("");
      }
      const select = byId("botDeeLegalProvider");
      if (select && !select.options.length) {
        (gates.gates || []).forEach(row => {
          const opt = document.createElement("option");
          opt.value = row.id;
          opt.textContent = row.label;
          select.appendChild(opt);
        });
      }
      try {
        let slotData;
        try {
          slotData = await call("listBotDeeProviderSlots", {});
        } catch (slotErr) {
          slotData = await call("getBotDeeProviderSlots", {});
        }
        if (slotBody) {
          slotBody.innerHTML = (slotData.slots || []).map(row => `<tr>
          <td>${esc(row.label)}</td>
          <td>${row.enabled === 1 ? "1" : "0"}</td>
          <td>${esc(row.secretName)}</td>
          <td>${row.secretPresent === 1 ? "1" : "0"}</td>
          <td>${esc(row.legalEvidenceRef || "missing")}</td>
          <td>${row.expiresAtMs ? new Date(row.expiresAtMs).toISOString().slice(0, 10) : "none"}</td>
          <td>${esc(row.mode)}</td>
        </tr>`).join("");
        }
        const slotSelect = byId("botDeeSlotProvider");
        if (slotSelect && !slotSelect.options.length) {
          (slotData.slots || []).forEach(row => {
            const opt = document.createElement("option");
            opt.value = row.id;
            opt.textContent = row.label;
            slotSelect.appendChild(opt);
          });
        }
      } catch (slotError) {
        if (slotBody) slotBody.innerHTML = `<tr><td colspan="7">${esc(errorText(slotError))}</td></tr>`;
      }
      setStatus("botDeeManifestStatus", data.manifest?.deployedClaim
        ? "Registry claims a production deploy — verify Diagnostics."
        : "Not production-deployed. Providers remain mock-only until a slot is filled and live HTTP is separately wired.");
    } catch (error) {
      setStatus("botDeeManifestStatus", errorText(error));
    }
  }

  async function saveBotDeeLegalGate() {
    if (!isUnlocked()) {
      setStatus("botDeeManifestStatus", "Unlock with SOS2FA to record a provider gate.");
      return;
    }
    const providerId = String(byId("botDeeLegalProvider")?.value || "").trim();
    if (!providerId) {
      setStatus("botDeeManifestStatus", "Pick a provider.");
      return;
    }
    const evidenceRecorded = !!byId("botDeeLegalEvidence")?.checked;
    const status = byId("botDeeLegalApprove")?.checked && evidenceRecorded ? "approved" : "blocked";
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeManifestStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const reason = await promptApi.ask({
      summary: `BOT DEE legal gate ${providerId}: evidence ${evidenceRecorded ? "recorded" : "missing"} → ${status}`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeManifestStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeeManifestStatus", "Saving legal gate…");
    try {
      await call("setBotDeeLegalGate", {providerId, evidenceRecorded, status, reason});
      await loadBotDeeManifest();
      setStatus("botDeeManifestStatus", evidenceRecorded && status === "approved"
        ? "Gate saved. Live APIs still need a Functions deploy after owner approval."
        : "Gate saved as mock-only.");
    } catch (error) {
      setStatus("botDeeManifestStatus", errorText(error));
    }
  }

  async function saveBotDeeProviderSlot() {
    if (!isUnlocked()) {
      setStatus("botDeeManifestStatus", "Unlock with SOS2FA to save an integration slot.");
      return;
    }
    const providerId = String(byId("botDeeSlotProvider")?.value || "").trim();
    if (!providerId) {
      setStatus("botDeeManifestStatus", "Pick a fill slot.");
      return;
    }
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeManifestStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const enabled = byId("botDeeSlotEnabled")?.checked ? 1 : 0;
    const legalEvidenceRef = String(byId("botDeeSlotEvidenceRef")?.value || "").trim();
    const billingAccountRef = String(byId("botDeeSlotBillingRef")?.value || "").trim();
    const expiresRaw = String(byId("botDeeSlotExpires")?.value || "").trim();
    const expiresAtMs = expiresRaw ? Date.parse(`${expiresRaw}T23:59:59.000Z`) : 0;
    const reason = await promptApi.ask({
      summary: `BOT DEE slot ${providerId}: enabled ${enabled} · evidence ${legalEvidenceRef || "missing"}`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeManifestStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeeManifestStatus", "Saving integration slot…");
    try {
      await call("setBotDeeProviderSlot", {
        providerId,
        enabled,
        legalEvidenceRef,
        billingAccountRef,
        expiresAtMs: Number.isFinite(expiresAtMs) ? expiresAtMs : 0,
        reason
      });
      await loadBotDeeManifest();
      setStatus("botDeeManifestStatus", "Slot saved. Runtime stays mock until enabled=1, the named secret is present, evidence is saved, and live HTTP is separately wired.");
    } catch (error) {
      setStatus("botDeeManifestStatus", errorText(error));
    }
  }

  async function loadBotDeeSettings() {
    if (!isUnlocked()) {
      setStatus("botDeeSettingsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeeSettingsStatus", "Loading BOT DEE settings…");
    try {
      const snap = await db().doc(BOT_DEE_SETTINGS_DOC).get();
      const data = snap.exists ? snap.data() || {} : {};
      const idle = clampIdleSeconds(
        data.conversationIdleSeconds != null ? data.conversationIdleSeconds : DEFAULT_IDLE_SECONDS
      );
      const input = byId("botDeeIdleSeconds");
      if (input) input.value = String(idle);
      renderBotDeeMeta(snap.exists ? data : null);
      setStatus("botDeeSettingsStatus", "");
    } catch (error) {
      setStatus("botDeeSettingsStatus", errorText(error));
    }
  }

  async function saveBotDeeSettings() {
    if (!isUnlocked()) {
      setStatus("botDeeSettingsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const input = byId("botDeeIdleSeconds");
    const nextIdle = clampIdleSeconds(input?.value);
    if (input) input.value = String(nextIdle);

    let currentIdle = DEFAULT_IDLE_SECONDS;
    try {
      const snap = await db().doc(BOT_DEE_SETTINGS_DOC).get();
      if (snap.exists) {
        currentIdle = clampIdleSeconds(snap.data()?.conversationIdleSeconds);
      }
    } catch (_) {}
    if (currentIdle === nextIdle) {
      setStatus("botDeeSettingsStatus", "Nothing changed.");
      return;
    }

    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeSettingsStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const reason = await promptApi.ask({
      summary: `BOT DEE idle pause: ${currentIdle}s → ${nextIdle}s`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeSettingsStatus", "Cancelled — nothing was saved.");
      return;
    }

    setStatus("botDeeSettingsStatus", "Saving…");
    try {
      const data = await call("setBotDeeSettings", {
        conversationIdleSeconds: nextIdle,
        reason
      });
      const settings = data.settings || {conversationIdleSeconds: nextIdle};
      if (input) input.value = String(clampIdleSeconds(settings.conversationIdleSeconds));
      renderBotDeeMeta(data.after || settings);
      setStatus("botDeeSettingsStatus", `Saved — idle pause ${clampIdleSeconds(settings.conversationIdleSeconds)}s.`);
    } catch (error) {
      setStatus("botDeeSettingsStatus", errorText(error));
    }
  }

  /* Founder's Bio (botDeeKnowledge/BOT-DEE_whoamI) — read and written through Functions only. */
  let founderLoaded = null;

  function founderFactsFromInput() {
    return String(byId("botDeeFounderFacts")?.value || "").split(/\n+/).map(line => line.trim()).filter(Boolean);
  }

  function renderFounderMeta(data) {
    const meta = byId("botDeeFounderMeta");
    if (!meta) return;
    meta.textContent = data && !data.isDefault && data.updatedAtIso
      ? `Revision ${data.revision || 0} · saved ${data.updatedAtIso}${data.updatedByEmail ? ` by ${data.updatedByEmail}` : ""}`
      : "Built-in text (not edited yet).";
  }

  async function loadBotDeeFounderBio() {
    if (!isUnlocked()) {
      setStatus("botDeeFounderStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeeFounderStatus", "Loading founder's bio…");
    try {
      const data = await call("getBotDeeFounderBio", {});
      founderLoaded = {bio: String(data.bio || ""), facts: Array.isArray(data.facts) ? data.facts : []};
      const bio = byId("botDeeFounderBio");
      const facts = byId("botDeeFounderFacts");
      if (bio) bio.value = founderLoaded.bio;
      if (facts) facts.value = founderLoaded.facts.join("\n");
      renderFounderMeta(data);
      setStatus("botDeeFounderStatus", "");
    } catch (error) {
      setStatus("botDeeFounderStatus", errorText(error));
    }
  }

  async function saveBotDeeFounderBio() {
    if (!isUnlocked()) {
      setStatus("botDeeFounderStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const bio = String(byId("botDeeFounderBio")?.value || "").trim();
    const facts = founderFactsFromInput();
    if (founderLoaded && founderLoaded.bio === bio && JSON.stringify(founderLoaded.facts) === JSON.stringify(facts)) {
      setStatus("botDeeFounderStatus", "Nothing changed.");
      return;
    }
    if (facts.length < 3) {
      setStatus("botDeeFounderStatus", "Add at least 3 highlights, one per line.");
      return;
    }
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeFounderStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const reason = await promptApi.ask({
      summary: `BOT DEE founder's bio: ${bio.length} characters, ${facts.length} highlights`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeFounderStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeeFounderStatus", "Saving…");
    try {
      const data = await call("setBotDeeFounderBio", {bio, facts, reason});
      founderLoaded = {bio: data.bio, facts: data.facts};
      renderFounderMeta(data);
      setStatus("botDeeFounderStatus", "Saved. BOT DEE uses the new bio within 5 minutes.");
    } catch (error) {
      setStatus("botDeeFounderStatus", errorText(error));
    }
  }

  /* BOT DEE current facts (botDeeKnowledge/BOT-DEE_currentFacts, s3.5.055) — Functions only, SOS2FA + reason. */
  let currentFactsLoaded = null;

  function currentFactsFromInput() {
    return String(byId("botDeeCurrentFacts")?.value || "").split(/\n+/).map(line => line.replace(/^[-•*\s]+/, "").trim()).filter(Boolean);
  }

  /** s3.6.025: a short note on the date tags in the saved list: expired and lines with no
   *  [expires ...] date (those never expire). Shown in the
   *  existing line under the editor, so the panel takes no extra space. */
  function currentFactsDateSummary(facts, now = new Date()) {
    const list = Array.isArray(facts) ? facts : [];
    const today = now.toISOString().slice(0, 10);
    let expired = 0;
    let noExpiry = 0;
    list.forEach(line => {
      const m = /\[expires\s+(\d{4}-\d{2}-\d{2}|never)\]/i.exec(String(line));
      if (!m || m[1].toLowerCase() === "never") noExpiry += 1;
      else if (m[1] <= today) expired += 1;
    });
    const parts = [];
    if (expired) parts.push(`${expired} expired`);
    if (noExpiry) parts.push(`${noExpiry} never expire`);
    return parts.join(" · ");
  }

  function renderCurrentFactsMeta(data) {
    const meta = byId("botDeeCurrentFactsMeta");
    if (meta) {
      const base = data && !data.isDefault && data.updatedAtIso
        ? `Revision ${data.revision || 0} · ${Array.isArray(data.facts) ? data.facts.length : 0} facts · saved ${data.updatedAtIso}${data.updatedByEmail ? ` by ${data.updatedByEmail}` : ""}`
        : "Built-in facts (not edited yet).";
      const dates = currentFactsDateSummary(data?.facts);
      meta.textContent = dates ? `${base} · ${dates}` : base;
    }
    const clock = byId("botDeeCurrentFactsClock");
    if (clock && data?.clock) clock.textContent = `What Gemini is told now: ${String(data.clock).split(" Use it for")[0]}`;
  }

  async function loadBotDeeCurrentFacts() {
    if (!isUnlocked()) {
      setStatus("botDeeCurrentFactsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeeCurrentFactsStatus", "Loading current facts…");
    try {
      const data = await call("getBotDeeCurrentFacts", {});
      currentFactsLoaded = Array.isArray(data.facts) ? data.facts : [];
      const box = byId("botDeeCurrentFacts");
      if (box) box.value = currentFactsLoaded.join("\n");
      renderCurrentFactsMeta(data);
      setStatus("botDeeCurrentFactsStatus", "");
    } catch (error) {
      setStatus("botDeeCurrentFactsStatus", errorText(error));
    }
  }

  async function saveBotDeeCurrentFacts() {
    if (!isUnlocked()) {
      setStatus("botDeeCurrentFactsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const facts = currentFactsFromInput();
    if (!facts.length) {
      setStatus("botDeeCurrentFactsStatus", "Add at least one fact, one per line.");
      return;
    }
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeCurrentFactsStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const reason = await promptApi.ask({
      summary: `BOT DEE current facts: ${facts.length} fact(s)`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeCurrentFactsStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeeCurrentFactsStatus", "Saving…");
    try {
      const data = await call("setBotDeeCurrentFacts", {facts, reason});
      currentFactsLoaded = data.facts;
      renderCurrentFactsMeta(data);
      setStatus("botDeeCurrentFactsStatus", "Saved. BOT DEE uses the new facts within a minute.");
    } catch (error) {
      setStatus("botDeeCurrentFactsStatus", errorText(error));
    }
  }

  /* BOT DEE grounding check (s3.6.026) — runs the fixed question set against Gemini on the server. Read-only; nothing is saved. */
  let groundingRunning = false;

  /** Fill the result block: one summary line, then one line per failed question. Text only, never HTML. */
  function renderGroundingResult(data) {
    const box = byId("botDeeGroundingResult");
    if (!box) return;
    box.textContent = "";
    const results = Array.isArray(data?.results) ? data.results : [];
    const failed = results.filter(r => !r.ok);
    const head = document.createElement("div");
    head.textContent = `${data?.passed || 0} of ${data?.ran || 0} passed`
      + (data?.notRun ? ` · ${data.notRun} not run (time ran out)` : "")
      + (Array.isArray(data?.manual) && data.manual.length ? ` · ${data.manual.length} need a live web run` : "")
      + ` · ${data?.model || ""} · ${data?.ranAtIso || ""}`;
    box.appendChild(head);
    failed.forEach(r => {
      const row = document.createElement("div");
      row.textContent = `FAIL ${r.id}: ${(r.problems || []).join("; ")} — answer: ${r.answer || "(none)"}`;
      box.appendChild(row);
    });
    box.hidden = false;
  }

  async function runBotDeeGroundingCheck() {
    if (groundingRunning) return;
    if (!isUnlocked()) {
      setStatus("botDeeCurrentFactsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    groundingRunning = true;
    const button = byId("botDeeGroundingCheck");
    if (button) button.disabled = true;
    setStatus("botDeeCurrentFactsStatus", "Running the grounding questions… this takes up to a minute or two.");
    try {
      const sessionId = root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || "";
      const fn = root.firebase.app().functions("us-central1").httpsCallable("runBotDeeGroundingCheck", {timeout: 295000});
      const result = await fn({sos2faSessionId: sessionId});
      renderGroundingResult(result?.data || {});
      setStatus("botDeeCurrentFactsStatus", "");
    } catch (error) {
      setStatus("botDeeCurrentFactsStatus", errorText(error));
    } finally {
      groundingRunning = false;
      if (button) button.disabled = false;
    }
  }

  /* BOT DEE pronunciation (botDeeKnowledge/BOT-DEE_pronunciation, s3.4.032) — Functions only, SOS2FA + reason. */
  let pronunciationLoaded = null;

  function renderPronunciationMeta(data) {
    const meta = byId("botDeePronunciationMeta");
    if (!meta) return;
    meta.textContent = data && !data.isDefault && data.updatedAtIso
      ? `Revision ${data.revision || 0} · ${Array.isArray(data.entries) ? data.entries.length : 0} lines · saved ${data.updatedAtIso}${data.updatedByEmail ? ` by ${data.updatedByEmail}` : ""}`
      : "Built-in list (not edited yet).";
  }

  async function loadBotDeePronunciation() {
    if (!isUnlocked()) {
      setStatus("botDeePronunciationStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeePronunciationStatus", "Loading pronunciation list…");
    try {
      const data = await call("getBotDeePronunciationAdmin", {});
      pronunciationLoaded = String(data.text || "");
      const box = byId("botDeePronunciationText");
      if (box) box.value = pronunciationLoaded;
      renderPronunciationMeta(data);
      setStatus("botDeePronunciationStatus", "");
    } catch (error) {
      setStatus("botDeePronunciationStatus", errorText(error));
    }
  }

  async function saveBotDeePronunciation() {
    if (!isUnlocked()) {
      setStatus("botDeePronunciationStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const text = String(byId("botDeePronunciationText")?.value || "").trim();
    if (pronunciationLoaded !== null && pronunciationLoaded.trim() === text) {
      setStatus("botDeePronunciationStatus", "Nothing changed.");
      return;
    }
    if (!text) {
      setStatus("botDeePronunciationStatus", "Add at least one line, like: FloqR = Flocker");
      return;
    }
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeePronunciationStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const lines = text.split(/\n+/).filter(line => line.trim()).length;
    const reason = await promptApi.ask({summary: `BOT DEE pronunciation list: ${lines} lines`, minLength: REASON_MIN});
    if (reason === null) {
      setStatus("botDeePronunciationStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeePronunciationStatus", "Saving…");
    try {
      const data = await call("setBotDeePronunciationAdmin", {text, reason});
      pronunciationLoaded = String(data.text || text);
      const box = byId("botDeePronunciationText");
      if (box) box.value = pronunciationLoaded;
      renderPronunciationMeta(data);
      setStatus("botDeePronunciationStatus", "Saved. BOT DEE uses it on the next call (within 10 minutes for calls already open).");
    } catch (error) {
      setStatus("botDeePronunciationStatus", errorText(error));
    }
  }

  /* BOT DEE knowledge (botDeeKnowledge About / features, s3.4.034) — owner writes English, Gemini corrects and
     translates, owner approves. Functions only, SOS2FA + reason for every change. */
  const KNOWLEDGE_LANG_NAMES = {en: "English", de: "Deutsch", fr: "Français", es: "Español", it: "Italiano", pt: "Português", ru: "Русский", el: "Ελληνικά", pl: "Polski", nl: "Nederlands", ar: "العربية"};
  const KNOWLEDGE_STATUS = {
    "built-in": "Built-in English — not edited yet. BOT DEE uses it until you approve your own.",
    "not-processed": "Saved but not corrected and translated yet.",
    "awaiting-approval": "Corrected and translated — waiting for your approval. Patrons still see the last approved version.",
    approved: "Approved — this is what patrons see."
  };
  let knowledgeDocs = null;

  function knowledgeKey() {
    return String(byId("botDeeKnowledgeDoc")?.value || "about");
  }

  function renderKnowledgeLang() {
    const doc = knowledgeDocs?.[knowledgeKey()];
    const lang = String(byId("botDeeKnowledgeLang")?.value || "en");
    const box = byId("botDeeKnowledgeResult");
    if (box) box.value = doc ? String(doc.languages?.[lang] || "") : "";
    const dir = lang === "ar" ? "rtl" : "ltr";
    if (box) box.setAttribute("dir", dir);
  }

  function renderKnowledge() {
    const doc = knowledgeDocs?.[knowledgeKey()];
    if (!doc) return;
    const source = byId("botDeeKnowledgeSource");
    if (source) source.value = doc.sourceText || "";
    const fmt = byId("botDeeKnowledgeFormat");
    if (fmt) fmt.hidden = doc.kind !== "features";
    const langSel = byId("botDeeKnowledgeLang");
    if (langSel && !langSel.options.length) {
      Object.keys(KNOWLEDGE_LANG_NAMES).forEach(code => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = `${KNOWLEDGE_LANG_NAMES[code]} (${code})`;
        langSel.appendChild(opt);
      });
    }
    const meta = byId("botDeeKnowledgeMeta");
    if (meta) {
      const bits = [KNOWLEDGE_STATUS[doc.status] || ""];
      if (doc.missing?.length) bits.push(`Not translated yet: ${doc.missing.join(", ")} — run it again or write them by hand.`);
      if (doc.processedAtIso) bits.push(`Revision ${doc.revision} · processed ${doc.processedAtIso}${doc.updatedByEmail ? ` by ${doc.updatedByEmail}` : ""}`);
      if (doc.approvedAtIso) bits.push(`Last approved ${doc.approvedAtIso}${doc.approvedByEmail ? ` by ${doc.approvedByEmail}` : ""}`);
      meta.textContent = bits.filter(Boolean).join(" · ");
    }
    const approve = byId("botDeeKnowledgeApprove");
    if (approve) approve.disabled = doc.status !== "awaiting-approval";
    renderKnowledgeLang();
  }

  async function loadBotDeeKnowledge() {
    if (!isUnlocked()) {
      setStatus("botDeeKnowledgeStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeeKnowledgeStatus", "Loading…");
    try {
      const data = await call("getBotDeeKnowledgeAdmin", {});
      knowledgeDocs = data.docs || {};
      renderKnowledge();
      setStatus("botDeeKnowledgeStatus", "");
    } catch (error) {
      setStatus("botDeeKnowledgeStatus", errorText(error));
    }
  }

  /* ---------- BOT DEE Skills, Phase 1 (ADR 0012): Master Admin → Features Mgmt → BOT DEE → Skills ---------- */
  const SKILL_STATUS = {
    live: "Live",
    "live-update-waiting": "Live; a new version waits for approval",
    "awaiting-approval": "Waiting for approval",
    "live-built-in": "Live with its built-in text; not yet approved",
    draft: "Draft; not used by BOT DEE",
    paused: "Paused; BOT DEE does not use it"
  };
  let skillsState = {skills: [], settings: {charCap: 1500}};
  let skillDraftNew = false;

  function currentSkill() {
    if (skillDraftNew) return null;
    const id = byId("botDeeSkillPick")?.value;
    return skillsState.skills.find(s => s.id === id) || null;
  }

  function storeSkill(skill) {
    if (!skill) return;
    const list = skillsState.skills.filter(s => s.id !== skill.id);
    list.push(skill);
    skillsState.skills = list;
    skillDraftNew = false;
    renderSkillPick(skill.id);
  }

  function renderSkillPick(selectId) {
    const pick = byId("botDeeSkillPick");
    if (!pick) return;
    const keep = selectId || pick.value;
    pick.textContent = "";
    skillsState.skills
      .slice()
      .sort((a, b) => (a.house === b.house ? a.title.localeCompare(b.title) : a.house ? -1 : 1))
      .forEach(s => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = `${s.title}${s.house ? " (house)" : ""} · ${SKILL_STATUS[s.status] || s.status}`;
        pick.appendChild(opt);
      });
    if (keep && skillsState.skills.some(s => s.id === keep)) pick.value = keep;
    renderSkill();
  }

  /* s3.5.036: dialect lexicon skills (ADR 0012 update): a table of terms inside the same Skills page. */
  const LEX_TYPES = ["word", "phrase", "greeting"];
  const LEX_REGIONS = ["general", "nigeria", "cameroon"];
  const LEX_DIRECTIONS = [["both", "Both ways"], ["to_pidgin", "To Pidgin"], ["from_pidgin", "From Pidgin"]];

  function isLexSkill(skill) {
    return !!skill && skill.skillType === "dialect_lexicon";
  }

  function lexCell(tr, control) {
    const td = document.createElement("td");
    td.appendChild(control);
    tr.appendChild(td);
    return control;
  }

  function lexInput(label, value, max, width) {
    const el = document.createElement("input");
    el.type = "text";
    el.value = value || "";
    el.maxLength = max;
    el.setAttribute("aria-label", label);
    if (width) el.style.width = width;
    return el;
  }

  function lexSelect(label, options, value) {
    const el = document.createElement("select");
    el.setAttribute("aria-label", label);
    options.forEach(o => {
      const opt = document.createElement("option");
      opt.value = Array.isArray(o) ? o[0] : o;
      opt.textContent = Array.isArray(o) ? o[1] : o.charAt(0).toUpperCase() + o.slice(1);
      el.appendChild(opt);
    });
    el.value = value;
    return el;
  }

  function lexAddRow(entry) {
    const body = byId("botDeeLexBody");
    if (!body) return;
    const e = entry || {};
    const tr = document.createElement("tr");
    lexCell(tr, lexInput("Term", e.term, 80, "9em")).dataset.lex = "term";
    lexCell(tr, lexInput("Meaning", e.meaning, 160, "11em")).dataset.lex = "meaning";
    lexCell(tr, lexSelect("Type", LEX_TYPES, e.entryType || "word")).dataset.lex = "entryType";
    lexCell(tr, lexSelect("Region", LEX_REGIONS, e.region || byId("botDeeLexRegion")?.value || "general")).dataset.lex = "region";
    lexCell(tr, lexSelect("Direction", LEX_DIRECTIONS, e.direction || "both")).dataset.lex = "direction";
    lexCell(tr, lexInput("Aliases", (e.aliases || []).join(", "), 400, "11em")).dataset.lex = "aliases";
    lexCell(tr, lexInput("Context note", e.contextNote, 200, "11em")).dataset.lex = "contextNote";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "buttonlike danger";
    remove.textContent = "×";
    remove.setAttribute("data-lex-remove", "1");
    remove.setAttribute("aria-label", "Remove this term");
    lexCell(tr, remove);
    body.appendChild(tr);
  }

  function lexRows() {
    return Array.from(byId("botDeeLexBody")?.querySelectorAll("tr") || []).map(tr => {
      const row = {};
      tr.querySelectorAll("[data-lex]").forEach(el => { row[el.dataset.lex] = el.value; });
      return row;
    }).filter(r => (r.term || "").trim() || (r.meaning || "").trim());
  }

  function lexCount() {
    const out = byId("botDeeLexCount");
    if (out) out.textContent = `${lexRows().length} terms. BOT DEE uses a term only after you press Approve and push live; the longest phrase matches first.`;
  }

  function renderLexicon(skill) {
    const body = byId("botDeeLexBody");
    if (!body) return;
    body.textContent = "";
    const lex = skill && skill.lexicon ? skill.lexicon : {languageCode: "pcm", region: "general", entries: []};
    const set = (id, value) => { const el = byId(id); if (el) el.value = value; };
    set("botDeeLexCode", lex.languageCode || "pcm");
    set("botDeeLexRegion", lex.region || "general");
    (lex.entries || []).forEach(entry => lexAddRow(entry));
    lexCount();
  }

  function renderSkillSourceKind() {
    const kind = byId("botDeeSkillSourceKind")?.value || "text";
    const lexMode = kind === "lexicon";
    // A lexicon is a table, approved as it is: no keywords, website, text, translation or Gemini step.
    [["botDeeSkillLexiconBox", lexMode], ["botDeeSkillKeywordsBox", !lexMode], ["botDeeSkillLangBox", !lexMode], ["botDeeSkillResultBox", !lexMode],
      ["botDeeSkillProcess", !lexMode], ["botDeeSkillSaveLang", !lexMode], ["botDeeSkillCount", !lexMode]].forEach(([id, show]) => {
      const el = byId(id);
      if (el) el.hidden = !show;
    });
    const web = byId("botDeeSkillWebsiteBox");
    const text = byId("botDeeSkillTextBox");
    if (web) web.hidden = kind !== "website";
    if (text) text.hidden = kind !== "text";
  }

  function renderSkill() {
    const skill = currentSkill();
    const langSel = byId("botDeeSkillLang");
    if (langSel && !langSel.options.length) {
      Object.keys(KNOWLEDGE_LANG_NAMES).forEach(code => {
        const opt = document.createElement("option");
        opt.value = code;
        opt.textContent = `${KNOWLEDGE_LANG_NAMES[code]} (${code})`;
        langSel.appendChild(opt);
      });
    }
    const set = (id, value) => { const el = byId(id); if (el) el.value = value; };
    set("botDeeSkillTitle", skill ? skill.title : "");
    set("botDeeSkillKeywords", skill ? (skill.keywords || []).join(", ") : "");
    set("botDeeSkillSourceKind", isLexSkill(skill) ? "lexicon" : (skill ? skill.sourceKind : "text"));
    renderLexicon(isLexSkill(skill) ? skill : null);
    set("botDeeSkillWebsite", skill ? skill.website : "");
    set("botDeeSkillPaths", skill ? (skill.paths || []).join(", ") : "/");
    set("botDeeSkillText", skill && skill.sourceKind === "text" ? skill.sourceText : "");
    const title = byId("botDeeSkillTitle");
    if (title) title.disabled = !!(skill && skill.house);
    const kindSel = byId("botDeeSkillSourceKind");
    if (kindSel) {
      kindSel.disabled = !!(skill && (skill.house || isLexSkill(skill)));
      // An existing text or website skill cannot become a lexicon (and the other way round); a new skill can be either.
      const lexOpt = kindSel.querySelector('option[value="lexicon"]');
      if (lexOpt) lexOpt.disabled = !!(skill && !isLexSkill(skill));
    }
    renderSkillSourceKind();
    const meta = byId("botDeeSkillMeta");
    if (meta) {
      const bits = [];
      if (skill) {
        bits.push(SKILL_STATUS[skill.status] || skill.status);
        bits.push(skill.house ? "House skill" : "Partner skill (introduced as partner info)");
        if (isLexSkill(skill)) bits.push(`Dialect lexicon: ${(skill.lexicon?.entries || []).length} terms, ${skill.approvedLexiconEntries || 0} live`);
        else bits.push(`This month: ${skill.usageThisMonth?.chat || 0} chat and ${skill.usageThisMonth?.voice || 0} voice answers`);
        if (skill.missing?.length) bits.push(`Not translated yet: ${skill.missing.join(", ")}`);
        if (skill.approvedAtIso) bits.push(`Approved ${skill.approvedAtIso}${skill.approvedByEmail ? ` by ${skill.approvedByEmail}` : ""}`);
        if (skill.siteFetchedAtIso) bits.push(`Read from ${(skill.siteUrls || []).join(", ")} on ${skill.siteFetchedAtIso} (${skill.refreshedBy || "refresh"})`);
      } else {
        bits.push("New skill: fill in the fields and press Save.");
      }
      meta.textContent = bits.join(" · ");
    }
    const pause = byId("botDeeSkillPause");
    if (pause) {
      pause.hidden = !skill;
      pause.textContent = skill && skill.paused ? "Resume" : "Pause";
    }
    const del = byId("botDeeSkillDelete");
    if (del) del.hidden = !skill || skill.house;
    ["botDeeSkillProcess", "botDeeSkillSaveLang", "botDeeSkillApprove"].forEach(id => {
      const el = byId(id);
      if (el) el.disabled = !skill;
    });
    renderSkillLang();
  }

  function renderSkillLang() {
    const skill = currentSkill();
    const lang = byId("botDeeSkillLang")?.value || "en";
    const box = byId("botDeeSkillResult");
    if (box) {
      box.value = skill ? (skill.values?.[lang] || (lang === "en" ? skill.approvedEn : "") || "") : "";
      box.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    }
    const approve = byId("botDeeSkillApprove");
    if (approve && skill) approve.disabled = !["awaiting-approval", "live-update-waiting"].includes(skill.status);
    renderSkillCount();
  }

  function renderSkillCount() {
    const out = byId("botDeeSkillCount");
    if (!out) return;
    const cap = Number(skillsState.settings.charCap) || 1500;
    const lang = byId("botDeeSkillLang")?.value || "en";
    const limit = lang === "en" ? cap : Math.ceil(cap * 1.25);
    const n = (byId("botDeeSkillResult")?.value || "").length;
    out.textContent = `${n} / ${limit} characters${n > limit ? " — too long" : ""}`;
  }

  function renderSkillSettings() {
    const st = skillsState.settings || {};
    const cap = byId("botDeeSkillCap");
    if (cap) cap.value = st.charCap || 1500;
    const notify = byId("botDeeSkillNotify");
    if (notify) notify.checked = !!st.notifyOn;
    const run = byId("botDeeSkillsRun");
    if (run) {
      const bits = [`Website skills are re-read ${st.schedule || "every Monday"}.`];
      if (st.lastRunIso) bits.push(`Last run ${st.lastRunIso} (${st.lastTrigger}).`);
      bits.push(st.webhookConfigured ? "Webhook key set." : "No webhook key yet.");
      run.textContent = bits.join(" ");
    }
  }


  /* BOT DEE Outfits (ADR 0024): outfit → Anam avatar mapping with the avatar pictures. */
  let outfitsState = {outfits: [], avatars: []};

  function outfitAvatar(id) {
    return (outfitsState.avatars || []).find(a => a.id === id) || null;
  }

  function outfitThumb(row, id) {
    const img = row.querySelector("img");
    const found = outfitAvatar(id);
    const url = found && /^https:\/\//i.test(found.imageUrl) ? found.imageUrl : "";
    if (url) {
      img.src = url;
      img.alt = [found.name, found.variant].filter(Boolean).join(" · ") || "Avatar";
      img.hidden = false;
    } else {
      img.removeAttribute("src");
      img.alt = "";
      img.hidden = true;
    }
    const caption = row.querySelector("[data-outfit-avatar-name]");
    caption.textContent = found ? [found.name, found.variant].filter(Boolean).join(" · ") : (id ? "Picture not available for this id" : "");
  }

  function renderOutfits() {
    const host = byId("botDeeOutfitRows");
    if (!host) return;
    host.textContent = "";
    (outfitsState.outfits || []).forEach(o => {
      const row = document.createElement("div");
      row.dataset.outfitKey = o.key;
      row.style.cssText = "display:grid;grid-template-columns:72px 1fr;gap:10px;align-items:start;padding:6px 0;border-top:1px solid rgba(255,255,255,.12)";
      const img = document.createElement("img");
      img.style.cssText = "width:72px;height:72px;object-fit:cover;border-radius:8px;background:rgba(255,255,255,.08)";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      const body = document.createElement("div");
      const head = document.createElement("label");
      const on = document.createElement("input");
      on.type = "checkbox";
      on.checked = o.enabled !== false;
      on.dataset.outfitOn = "1";
      const title = document.createElement("strong");
      title.textContent = ` ${o.label}`;
      head.append(on, title);
      const pick = document.createElement("select");
      pick.dataset.outfitPick = "1";
      const none = document.createElement("option");
      none.value = "";
      none.textContent = o.key === "default" ? "Face avatar (BOT DEE’s current face)" : "No avatar (skipped)";
      pick.appendChild(none);
      (outfitsState.avatars || []).forEach(a => {
        const opt = document.createElement("option");
        opt.value = a.id;
        opt.textContent = [a.name, a.variant].filter(Boolean).join(" · ") || a.id;
        pick.appendChild(opt);
      });
      const idInput = document.createElement("input");
      idInput.type = "text";
      idInput.dataset.outfitId = "1";
      idInput.maxLength = 64;
      idInput.placeholder = "Avatar id from Anam Lab";
      idInput.value = o.avatarId || "";
      if (o.avatarId && !outfitAvatar(o.avatarId)) {
        const extra = document.createElement("option");
        extra.value = o.avatarId;
        extra.textContent = o.avatarId;
        pick.appendChild(extra);
      }
      pick.value = o.avatarId || "";
      const name = document.createElement("span");
      name.className = "sub small";
      name.dataset.outfitAvatarName = "1";
      const line = document.createElement("input");
      line.type = "text";
      line.dataset.outfitLine = "1";
      line.maxLength = 160;
      line.value = o.line || "";
      line.placeholder = "What BOT DEE says as he changes";
      line.hidden = o.key === "default";
      line.setAttribute("aria-label", `${o.label}: what BOT DEE says as he changes`);
      pick.addEventListener("change", () => { idInput.value = pick.value; outfitThumb(row, idInput.value.trim()); });
      idInput.addEventListener("input", () => {
        const id = idInput.value.trim();
        if ([...pick.options].some(opt => opt.value === id)) pick.value = id;
        outfitThumb(row, id);
      });
      body.append(head, document.createElement("br"), pick, idInput, name, line);
      row.append(img, body);
      host.appendChild(row);
      outfitThumb(row, o.avatarId || (o.usingFaceAvatar ? outfitsState.fallbackAvatarId : ""));
    });
  }

  function applyOutfitsData(data) {
    outfitsState = {outfits: data.outfits || [], avatars: data.avatars || [], fallbackAvatarId: data.fallbackAvatarId || ""};
    const set = (id, v) => { const el = byId(id); if (el) el.value = v; };
    const on = byId("botDeeOutfitsOn");
    if (on) on.checked = data.enabled !== false;
    set("botDeeOutfitNightFrom", data.nightStartHour);
    set("botDeeOutfitNightTo", data.nightEndHour);
    set("botDeeOutfitXmasFrom", data.christmasFrom);
    set("botDeeOutfitXmasTo", data.christmasTo);
    renderOutfits();
  }

  async function loadBotDeeOutfits() {
    if (!isUnlocked()) {
      setStatus("botDeeOutfitsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeeOutfitsStatus", "Loading…");
    try {
      const data = await call("getBotDeeOutfitsAdmin", {});
      applyOutfitsData(data);
      setStatus("botDeeOutfitsStatus", data.avatarNote || "");
    } catch (error) {
      setStatus("botDeeOutfitsStatus", errorText(error));
    }
  }

  function outfitsForm() {
    const outfits = {};
    document.querySelectorAll("#botDeeOutfitRows [data-outfit-key]").forEach(row => {
      outfits[row.dataset.outfitKey] = {
        enabled: row.querySelector("[data-outfit-on]").checked,
        avatarId: row.querySelector("[data-outfit-id]").value.trim(),
        line: row.querySelector("[data-outfit-line]").value.trim()
      };
    });
    return {
      enabled: !!byId("botDeeOutfitsOn")?.checked,
      nightStartHour: Number(byId("botDeeOutfitNightFrom")?.value),
      nightEndHour: Number(byId("botDeeOutfitNightTo")?.value),
      christmasFrom: String(byId("botDeeOutfitXmasFrom")?.value || "").trim(),
      christmasTo: String(byId("botDeeOutfitXmasTo")?.value || "").trim(),
      outfits
    };
  }

  async function saveBotDeeOutfits() {
    if (!isUnlocked()) {
      setStatus("botDeeOutfitsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    if (!(outfitsState.outfits || []).length) {
      setStatus("botDeeOutfitsStatus", "The outfits have not loaded yet. Reopen this tab and try again.");
      return;
    }
    const reason = await knowledgeReason("BOT DEE outfits: save the outfit and avatar mapping");
    if (reason === null) return;
    setStatus("botDeeOutfitsStatus", "Saving…");
    try {
      const data = await call("saveBotDeeOutfits", {config: outfitsForm(), reason});
      applyOutfitsData(data);
      setStatus("botDeeOutfitsStatus", "Saved. New chats use it right away.");
    } catch (error) {
      setStatus("botDeeOutfitsStatus", errorText(error));
    }
  }

  async function loadBotDeeSkills() {
    if (!isUnlocked()) {
      setStatus("botDeeSkillsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    setStatus("botDeeSkillsStatus", "Loading…");
    try {
      const data = await call("getBotDeeSkillsAdmin", {});
      skillsState = {skills: data.skills || [], settings: data.settings || {}};
      skillDraftNew = false;
      renderSkillPick();
      renderSkillSettings();
      setStatus("botDeeSkillsStatus", "");
    } catch (error) {
      setStatus("botDeeSkillsStatus", errorText(error));
    }
  }

  function newSkill() {
    skillDraftNew = true;
    renderSkill();
    byId("botDeeSkillTitle")?.focus();
  }

  function skillForm() {
    if (byId("botDeeSkillSourceKind")?.value === "lexicon") {
      return {
        skillType: "dialect_lexicon",
        title: byId("botDeeSkillTitle")?.value || "",
        languageCode: byId("botDeeLexCode")?.value || "",
        region: byId("botDeeLexRegion")?.value || "general",
        entries: lexRows(),
        kind: "partner"
      };
    }
    return {
      title: byId("botDeeSkillTitle")?.value || "",
      keywords: byId("botDeeSkillKeywords")?.value || "",
      sourceKind: byId("botDeeSkillSourceKind")?.value || "text",
      website: byId("botDeeSkillWebsite")?.value || "",
      paths: byId("botDeeSkillPaths")?.value || "",
      sourceText: byId("botDeeSkillText")?.value || "",
      kind: "partner"
    };
  }

  async function guardedSkillCall(name, payload, summary, busy) {
    if (!isUnlocked()) {
      setStatus("botDeeSkillsStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return null;
    }
    const reason = await knowledgeReason(summary);
    if (reason === null) return null;
    setStatus("botDeeSkillsStatus", busy);
    try {
      const data = await call(name, {...payload, reason});
      setStatus("botDeeSkillsStatus", "Done.");
      return data;
    } catch (error) {
      setStatus("botDeeSkillsStatus", errorText(error));
      return null;
    }
  }

  async function saveSkill() {
    const skill = currentSkill();
    const data = await guardedSkillCall("saveBotDeeSkill", {skillId: skill ? skill.id : "", skill: skillForm()},
      `BOT DEE skills: save ${skill ? skill.title : "a new skill"}`, "Saving…");
    if (data?.skill) storeSkill(data.skill);
  }

  async function skillAction(name, label, busy) {
    const skill = currentSkill();
    if (!skill) return;
    const data = await guardedSkillCall(name, {skillId: skill.id}, `BOT DEE skills: ${label} — ${skill.title}`, busy);
    if (data?.skill) storeSkill(data.skill);
    if (data?.missing?.length) setStatus("botDeeSkillsStatus", `Done. Not translated: ${data.missing.join(", ")} — run it again or write them by hand.`);
  }

  async function toggleSkillPause() {
    const skill = currentSkill();
    if (!skill) return;
    const paused = !skill.paused;
    const data = await guardedSkillCall("setBotDeeSkillPaused", {skillId: skill.id, paused},
      `BOT DEE skills: ${paused ? "pause" : "resume"} ${skill.title}`, paused ? "Pausing…" : "Resuming…");
    if (data?.skill) storeSkill(data.skill);
  }

  async function deleteSkill() {
    const skill = currentSkill();
    if (!skill || skill.house) return;
    const data = await guardedSkillCall("deleteBotDeeSkill", {skillId: skill.id},
      `BOT DEE skills: delete ${skill.title} and its usage counts`, "Deleting…");
    if (data?.ok) {
      skillsState.skills = skillsState.skills.filter(s => s.id !== skill.id);
      renderSkillPick();
    }
  }

  async function saveSkillLang() {
    const skill = currentSkill();
    if (!skill) return;
    const lang = byId("botDeeSkillLang")?.value || "en";
    const data = await guardedSkillCall("saveBotDeeSkillTranslation", {skillId: skill.id, lang, text: byId("botDeeSkillResult")?.value || ""},
      `BOT DEE skills: edit the ${KNOWLEDGE_LANG_NAMES[lang] || lang} text of ${skill.title}`, "Saving…");
    if (data?.skill) storeSkill(data.skill);
  }

  async function saveSkillCap() {
    const data = await guardedSkillCall("setBotDeeSkillSettings", {charCap: Number(byId("botDeeSkillCap")?.value)},
      "BOT DEE skills: change the character cap per skill", "Saving…");
    if (data?.ok) {
      skillsState.settings.charCap = data.charCap;
      renderSkillSettings();
      renderSkillCount();
    }
  }

  async function rotateSkillWebhook() {
    const data = await guardedSkillCall("rotateBotDeeSkillsWebhookKey", {},
      "BOT DEE skills: new webhook key for the website refresh (the old key stops working)", "Making a new key…");
    if (data?.key) {
      setStatus("botDeeSkillWebhookOut", `Copy now — shown once. POST ${data.url} with header ${data.header}: ${data.key}`);
      skillsState.settings.webhookConfigured = true;
      renderSkillSettings();
    }
  }

  async function setSkillNotify(box) {
    const on = !!box.checked;
    const data = await guardedSkillCall("setBotDeeSkillsNotify", {on},
      on ? "BOT DEE skills: email me when new text waits for approval" : "BOT DEE skills: stop approval emails", "Saving…");
    if (!data) {
      box.checked = !on;
      return;
    }
    skillsState.settings.notifyOn = data.on;
    setStatus("botDeeSkillsStatus", data.on ? `Approval emails go to ${data.notifyEmail}.` : "Approval emails are off.");
  }

  async function knowledgeReason(summary) {
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeKnowledgeStatus", "Reason prompt is unavailable — nothing was saved.");
      return null;
    }
    const reason = await promptApi.ask({summary, minLength: REASON_MIN});
    if (reason === null) setStatus("botDeeKnowledgeStatus", "Cancelled — nothing was saved.");
    return reason;
  }

  function storeKnowledgeDoc(doc) {
    if (!doc) return;
    knowledgeDocs = {...(knowledgeDocs || {}), [doc.docKey]: doc};
    renderKnowledge();
  }

  async function processBotDeeKnowledge() {
    if (!isUnlocked()) {
      setStatus("botDeeKnowledgeStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const docKey = knowledgeKey();
    const sourceText = String(byId("botDeeKnowledgeSource")?.value || "").trim();
    if (!sourceText) {
      setStatus("botDeeKnowledgeStatus", "Write the English original first.");
      return;
    }
    const reason = await knowledgeReason(`BOT DEE knowledge: correct and translate ${knowledgeDocs?.[docKey]?.label || docKey}`);
    if (reason === null) return;
    setStatus("botDeeKnowledgeStatus", "Gemini is correcting and translating into 11 languages… (up to a minute)");
    try {
      const data = await call("processBotDeeKnowledge", {docKey, sourceText, reason});
      storeKnowledgeDoc(data.doc);
      setStatus("botDeeKnowledgeStatus", "Done. Check each language, edit any by hand, then Approve for patrons.");
    } catch (error) {
      setStatus("botDeeKnowledgeStatus", errorText(error));
    }
  }

  async function saveBotDeeKnowledgeLang() {
    if (!isUnlocked()) {
      setStatus("botDeeKnowledgeStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const docKey = knowledgeKey();
    const lang = String(byId("botDeeKnowledgeLang")?.value || "en");
    const text = String(byId("botDeeKnowledgeResult")?.value || "").trim();
    if (!text) {
      setStatus("botDeeKnowledgeStatus", "This language is empty.");
      return;
    }
    const reason = await knowledgeReason(`BOT DEE knowledge: edit ${lang} of ${knowledgeDocs?.[docKey]?.label || docKey}`);
    if (reason === null) return;
    setStatus("botDeeKnowledgeStatus", "Saving…");
    try {
      const data = await call("saveBotDeeKnowledgeTranslation", {docKey, lang, text, reason});
      storeKnowledgeDoc(data.doc);
      setStatus("botDeeKnowledgeStatus", "Saved. Approve for patrons when every language looks right.");
    } catch (error) {
      setStatus("botDeeKnowledgeStatus", errorText(error));
    }
  }

  async function approveBotDeeKnowledge() {
    if (!isUnlocked()) {
      setStatus("botDeeKnowledgeStatus", "Unlock with SOS2FA to manage BOT DEE.");
      return;
    }
    const docKey = knowledgeKey();
    const reason = await knowledgeReason(`BOT DEE knowledge: approve ${knowledgeDocs?.[docKey]?.label || docKey} for patrons`);
    if (reason === null) return;
    setStatus("botDeeKnowledgeStatus", "Approving…");
    try {
      const data = await call("approveBotDeeKnowledge", {docKey, reason});
      storeKnowledgeDoc(data.doc);
      setStatus("botDeeKnowledgeStatus", "Approved. BOT DEE uses it within 5 minutes.");
    } catch (error) {
      setStatus("botDeeKnowledgeStatus", errorText(error));
    }
  }

  let citySuggestTimer = 0;
  let lastCityPreview = null;

  function scheduleCitySuggest() {
    clearTimeout(citySuggestTimer);
    citySuggestTimer = setTimeout(() => previewBotDeeCityToken({silent: true}), 280);
  }

  function formatCityAliases(row) {
    const langs = ["en", "de", "fr", "es", "it", "pt", "ru", "el", "pl", "nl", "ar"];
    return langs.map(lang => {
      const list = (row.aliasesByLang && row.aliasesByLang[lang]) || [];
      return list.length ? `${lang}: ${list.join(", ")}` : "";
    }).filter(Boolean).join(" · ");
  }

  function renderCityTable(rows) {
    const tbody = byId("botDeeCityBody");
    const suggest = byId("botDeeCitySuggest");
    if (!tbody) return;
    if (!rows.length) {
      tbody.innerHTML = "<tr><td colspan=\"3\">No city tokens yet.</td></tr>";
      return;
    }
    tbody.innerHTML = rows.map(row => `<tr>
      <td>${esc(row.placeId)} <span class="sub">${esc((row.canonicalTokens || []).join(", "))}</span></td>
      <td>${esc(formatCityAliases(row))}</td>
      <td>${row.enabled === 0 ? "0" : "1"}</td>
    </tr>`).join("");
    if (suggest) {
      const names = [];
      rows.forEach(row => {
        Object.values(row.aliasesByLang || {}).forEach(list => {
          (list || []).forEach(alias => names.push(alias));
        });
      });
      suggest.innerHTML = [...new Set(names)].slice(0, 80).map(name => `<option value="${esc(name)}"></option>`).join("");
    }
  }

  async function loadBotDeeCityTokens() {
    if (!isUnlocked()) {
      setStatus("botDeeCityStatus", "Unlock with SOS2FA to manage BOT DEE city tokens.");
      return;
    }
    setStatus("botDeeCityStatus", "Loading city tokens…");
    try {
      const data = await call("listBotDeeCityTokens", {});
      renderCityTable(data.rows || []);
      setStatus("botDeeCityStatus", `${(data.rows || []).length} places.`);
    } catch (error) {
      setStatus("botDeeCityStatus", errorText(error));
    }
  }

  async function previewBotDeeCityToken({silent} = {}) {
    const token = String(byId("botDeeCityToken")?.value || "").trim();
    const lang = String(byId("botDeeCityLang")?.value || "").trim();
    const box = byId("botDeeCityPreviewBox");
    if (!token || !lang) {
      lastCityPreview = null;
      if (box) { box.hidden = true; box.textContent = ""; }
      if (!silent) setStatus("botDeeCityStatus", "Pick a language and enter a city name.");
      return;
    }
    try {
      const data = await call("previewBotDeeCityToken", {sourceToken: token, sourceLang: lang});
      lastCityPreview = data.preview;
      if (box) {
        box.hidden = false;
        box.textContent = JSON.stringify(data.preview.aliasesByLang || {}, null, 2);
      }
      if (!silent) setStatus("botDeeCityStatus", `Filled 11 languages for ${data.preview.placeId}.`);
    } catch (error) {
      lastCityPreview = null;
      if (!silent) setStatus("botDeeCityStatus", errorText(error));
    }
  }

  async function saveBotDeeCityToken() {
    if (!isUnlocked()) {
      setStatus("botDeeCityStatus", "Unlock with SOS2FA to manage BOT DEE city tokens.");
      return;
    }
    const token = String(byId("botDeeCityToken")?.value || "").trim();
    const lang = String(byId("botDeeCityLang")?.value || "").trim();
    if (!lang) {
      setStatus("botDeeCityStatus", "Pick a language. BOT DEE cannot guess which language this city name is.");
      return;
    }
    if (!token) {
      setStatus("botDeeCityStatus", "Enter a city or place name.");
      return;
    }
    const promptApi = root.FLOQRReasonPrompt;
    if (!promptApi?.ask) {
      setStatus("botDeeCityStatus", "Reason prompt is unavailable — nothing was saved.");
      return;
    }
    const reason = await promptApi.ask({
      summary: `BOT DEE city token: ${token} (${lang})`,
      minLength: REASON_MIN
    });
    if (reason === null) {
      setStatus("botDeeCityStatus", "Cancelled — nothing was saved.");
      return;
    }
    setStatus("botDeeCityStatus", "Saving…");
    try {
      const payload = {
        sourceToken: token,
        sourceLang: lang,
        reason
      };
      if (lastCityPreview && lastCityPreview.aliasesByLang) {
        payload.aliasesByLang = lastCityPreview.aliasesByLang;
        payload.placeId = lastCityPreview.placeId;
      }
      const data = await call("upsertBotDeeCityToken", payload);
      setStatus("botDeeCityStatus", `Saved ${data.row?.placeId || token}.`);
      await loadBotDeeCityTokens();
    } catch (error) {
      setStatus("botDeeCityStatus", errorText(error));
    }
  }

  /** Mount only the active Features Mgmt sub-tab (isolates load time). */
  function mount(panelId) {
    bindOnce();
    const id = PANEL_IDS.includes(panelId) ? panelId : "featuresReleaseControl";
    activePanelId = id;
    if (id === "featuresReleaseControl") return loadReleaseControl();
    if (id === "featuresBetaTesting") return loadBetaTesting();
    if (id === "featuresBotDee") {
      root.FLOQRBotDeeUpgradeUi?.bind?.();
      const sub = String(root.__floqrBotDeeMgmtPage || "pause").trim() || "pause";
      delete root.__floqrBotDeeMgmtPage;
      const focusId = String(root.__floqrBotDeeFocusId || "").trim();
      delete root.__floqrBotDeeFocusId;
      showBotDeeMgmtPage(sub);
      if (focusId) {
        requestAnimationFrame(() => {
          const el = byId(focusId);
          el?.scrollIntoView?.({block: "nearest", behavior: "smooth"});
        });
      }
      return;
    }
    if (id === "featuresAuditTrail") return loadAuditTrail();
  }

  root.FLOQRMasterFeatureServices = {
    mount,
    refreshFeatures,
    loadAudit,
    auditRowHtml,
    featureCell,
    flagChangeSummary,
    pendingFeatureChanges,
    pendingTesterChanges,
    showBotDeeMgmtPage,
    PANEL_IDS,
    activePanelId: () => activePanelId
  };
})(window);
