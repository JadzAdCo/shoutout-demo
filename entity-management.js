/* Master Admin entity search + enable/disable + offboard + feature gates. */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const gates = () => window.FLOQRFeatureGates;

  let db = null;
  let auth = null;
  let functions = null;
  let catalog = {clubs:[], events:[], users:[]};
  let selected = null;
  let clubUrlFilter = "";
  let pendingManage = null;
  /** locationId → revealVenueDisplayUrls payload (session cache). */
  const displayUrlCache = new Map();

  function setStatus(msg) {
    const el = byId("entityManageStatus");
    if (el) el.textContent = msg || "";
  }

  function masterAdminUrl(locationId = "") {
    const id = String(locationId || "").trim();
    if (window.FLOQRNav?.adminPortalUrl) return window.FLOQRNav.adminPortalUrl(id);
    if (window.FLOQRNav?.adminHome) return window.FLOQRNav.adminHome({location: id, from: "master"});
    return `./admin.html?location=${encodeURIComponent(id)}&from=master`;
  }

  function absoluteUrl(href = "") {
    if (window.FLOQRNav?.publicUrl) return window.FLOQRNav.publicUrl(href);
    try { return new URL(href, window.location.href).toString(); }
    catch (_) { return String(href || ""); }
  }

  /** Admin pages stay on the address the admin is on. */
  function adminUrl(locationId) {
    return new URL(masterAdminUrl(locationId), window.location.href).toString();
  }

  /** Xibo fallback page per board; display-error.html never carries ?v=. */
  function xiboDiagUrl(locationId, board) {
    const url = new URL(absoluteUrl("./display-error.html"));
    url.searchParams.set("location", String(locationId || "").trim().toLowerCase());
    url.searchParams.set("board", String(board));
    url.searchParams.set("reason", "xibo_page_load_error");
    return url.toString();
  }

  function venueLocationIdForEntity(type, row = {}, id = "") {
    if (type === "club") return String(id || row.id || "").trim().toLowerCase();
    if (type === "event") {
      return String(row.clubLocationId || row.locationId || row.primaryLocationId || "").trim().toLowerCase();
    }
    return "";
  }

  function baseDisplayUrls(locationId) {
    const id = String(locationId || "").trim();
    const displayUrl = window.FLOQRNav?.stableDisplayUrl?.(id) || `./display.html?location=${encodeURIComponent(id)}`;
    const display2Url = window.FLOQRNav?.stableSecondaryDisplayUrl?.(id) || `./display2.html?location=${encodeURIComponent(id)}`;
    return {
      primaryUrl: absoluteUrl(displayUrl),
      secondaryUrl: absoluteUrl(display2Url),
      xiboDiagUrl1: xiboDiagUrl(id, 1),
      xiboDiagUrl2: xiboDiagUrl(id, 2)
    };
  }

  async function loadAccurateDisplayUrls(locationId) {
    const id = String(locationId || "").trim().toLowerCase();
    if (!id) return null;
    if (displayUrlCache.has(id)) return displayUrlCache.get(id);
    const fallback = {...baseDisplayUrls(id), primaryHasToken: false, secondaryHasToken: false, tokenRequired: null, fromCache: false};
    try {
      const result = await invokeCallable("revealVenueDisplayUrls", {locationId: id});
      const data = result?.data || result || {};
      const packed = {
        locationId: id,
        locationName: data.locationName || id,
        tokenRequired: data.tokenRequired === true,
        primaryHasToken: data.primaryHasToken === true,
        secondaryHasToken: data.secondaryHasToken === true,
        primaryUrl: textUrl(data.primaryUrl) || fallback.primaryUrl,
        secondaryUrl: textUrl(data.secondaryUrl) || fallback.secondaryUrl,
        xiboDiagUrl1: textUrl(data.xiboDiagUrl1) || fallback.xiboDiagUrl1,
        xiboDiagUrl2: textUrl(data.xiboDiagUrl2) || fallback.xiboDiagUrl2,
        warning: data.warning || "",
        fromCache: false
      };
      displayUrlCache.set(id, packed);
      return packed;
    } catch (err) {
      fallback.error = err?.message || String(err);
      fallback.warning = "Could not load board tokens — showing location-only Display URLs. Unlock SOS2FA / check Functions deploy.";
      displayUrlCache.set(id, fallback);
      return fallback;
    }
  }

  function textUrl(value) {
    const s = String(value || "").trim();
    return s || "";
  }

  function clubLinkOutputs(id, accurate = null) {
    const base = baseDisplayUrls(id);
    const d1 = accurate?.primaryUrl || base.primaryUrl;
    const d2 = accurate?.secondaryUrl || base.secondaryUrl;
    const x1 = accurate?.xiboDiagUrl1 || base.xiboDiagUrl1;
    const x2 = accurate?.xiboDiagUrl2 || base.xiboDiagUrl2;
    const profileUrl = window.FLOQRNav?.stampCurrentVersion?.(`./club-profile.html`, {location: id})
      || `./club-profile.html?location=${encodeURIComponent(id)}`;
    const tokenHint = accurate
      ? (accurate.primaryHasToken || accurate.secondaryHasToken
        ? " Includes live board token (?k=) when provisioned — paste into Xibo only."
        : " No board token on file — location-only URL.")
      : " Loading accurate Display URLs (with ?k= when provisioned)…";
    const displayHint = `Paste into the Xibo Webpage widget exactly as shown.${tokenHint}`;
    return {
      all: {
        label: "All venue links",
        hint: `Club Admin, Display 1/2 (accurate ?k= when set), Public profile, ShoutOut, and Xibo Diag fallbacks.${accurate?.warning ? ` ${accurate.warning}` : ""}`,
        links: [
          {name: "Club Admin", url: adminUrl(id)},
          {name: "Display 1 (ShoutOut)", url: d1},
          {name: "Display 2 (floqCast)", url: d2},
          {name: "Public profile", url: absoluteUrl(profileUrl)},
          {name: "Throw a ShoutOut", url: window.FLOQRNav?.shoutoutUrl?.({locationId: id}) || absoluteUrl(`./?start=shoutout&location=${encodeURIComponent(id)}`)},
          {name: "Xibo Diag · Display 1 fallback", url: x1},
          {name: "Xibo Diag · Display 2 fallback", url: x2}
        ]
      },
      admin: {label: "Open Club Admin", hint: "Club Admin console for this venue (opens as Master Admin).", links: [{name: "Club Admin", url: adminUrl(id)}]},
      display1: {label: "Display 1", hint: displayHint, links: [{name: "Display 1", url: d1}]},
      display2: {label: "Display 2", hint: displayHint, links: [{name: "Display 2", url: d2}]},
      profile: {label: "Public profile", hint: "Patron-facing Club Public Profile.", links: [{name: "Public profile", url: absoluteUrl(profileUrl)}]},
      shoutout: {label: "ShoutOut link", hint: "Opens this venue's ad splash, then its Throw a ShoutOut page (sign-in first when needed). Share it on flyers, QR codes and social posts.", links: [{name: "Throw a ShoutOut", url: window.FLOQRNav?.shoutoutUrl?.({locationId: id}) || absoluteUrl(`./?start=shoutout&location=${encodeURIComponent(id)}`)}]},
      xibo: {label: "Xibo Diag", hint: "Paste into the Xibo Webpage widget on each board's error / fallback layout. Load failures appear under Diagnostics → Display / Xibo Load Errors. Fallback location= must match the main Display URL venue.", links: [
        {name: "Display 1 fallback", url: x1},
        {name: "Display 2 fallback", url: x2}
      ]}
    };
  }

  function paintLinkOutput(host, entry, kind) {
    if (!host || !entry) return;
    markActiveLinkButton(kind);
    host.hidden = false;
    host.innerHTML = `
      <div class="entity-link-output-head">
        <h4 id="entityLinkOutputTitle">${esc(entry.label)}</h4>
        <button type="button" class="entity-link-close" data-entity-link-close aria-label="Close link output">Close</button>
      </div>
      <p class="sub small">${esc(entry.hint)}</p>
      ${entry.links.map((link, idx) => `
        <div class="entity-link-row">
          <label for="entityLinkUrl${idx}">${esc(link.name)}</label>
          <textarea id="entityLinkUrl${idx}" class="entity-link-url" rows="2" readonly spellcheck="false">${esc(link.url)}</textarea>
          <div class="entity-link-row-actions">
            <button type="button" class="primary" data-entity-link-copy="${idx}">Copy</button>
            <a class="buttonlike" href="${esc(link.url)}" target="_blank" rel="noopener">Open in new tab</a>
          </div>
        </div>`).join("")}
      <p class="sub small entity-link-copied" role="status" aria-live="polite"></p>
    `;
    fitLinkFields(host);
    host.querySelectorAll("[data-entity-link-copy]").forEach(btn => {
      btn.addEventListener("click", () => copyLinkOutput(host, btn));
    });
    host.querySelector("[data-entity-link-close]")?.addEventListener("click", () => {
      host.hidden = true;
      host.innerHTML = "";
      markActiveLinkButton("");
    });
    host.scrollIntoView?.({block: "nearest", behavior: "smooth"});
  }

  async function renderLinkOutput(kind) {
    const host = byId("entityLinkOutput");
    if (!host || !selected) return;
    const locationId = venueLocationIdForEntity(selected.type, selected.row, selected.id);
    if (!locationId) {
      paintLinkOutput(host, {
        label: "Venue links",
        hint: "This event has no club locationId — assign clubLocationId / locationId on the event to show Display and Club Admin links.",
        links: []
      }, kind);
      return;
    }
    paintLinkOutput(host, clubLinkOutputs(locationId, null)[kind] || clubLinkOutputs(locationId, null).all, kind);
    const accurate = await loadAccurateDisplayUrls(locationId);
    if (!selected || venueLocationIdForEntity(selected.type, selected.row, selected.id) !== locationId) return;
    paintLinkOutput(host, clubLinkOutputs(locationId, accurate)[kind] || clubLinkOutputs(locationId, accurate).all, kind);
  }

  function fitLinkFields(host = byId("entityLinkOutput")) {
    host?.querySelectorAll(".entity-link-url").forEach(field => {
      field.style.height = "auto";
      field.style.height = `${field.scrollHeight + 2}px`;
    });
  }
  window.addEventListener("resize", () => fitLinkFields());

  function markActiveLinkButton(kind) {
    document.querySelectorAll("[data-entity-link]").forEach(btn => {
      const on = btn.dataset.entityLink === kind;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-expanded", on ? "true" : "false");
    });
  }

  async function copyLinkOutput(host, btn) {
    const field = host.querySelector(`#entityLinkUrl${btn.dataset.entityLinkCopy}`);
    const note = host.querySelector(".entity-link-copied");
    const value = field?.value || "";
    try {
      await navigator.clipboard.writeText(value);
      if (note) note.textContent = "Copied to clipboard.";
    } catch (_) {
      field?.focus();
      field?.select();
      if (note) note.textContent = "Copy blocked by the browser — the link is selected; press Ctrl+C / long-press Copy.";
    }
  }

  function mergeClubRows(locationRows = [], clubRows = []) {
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
        displayScreenFormatIds: prev.displayScreenFormatIds || row.displayScreenFormatIds,
        primaryDisplayScreenFormatId: prev.primaryDisplayScreenFormatId || row.primaryDisplayScreenFormatId,
        displayFooterBrand: prev.displayFooterBrand || row.displayFooterBrand,
        city: prev.city || row.city,
        region: prev.region || row.region,
        country: prev.country || row.country
      });
    });
    return Array.from(merged.values());
  }

  function callableFn(name) {
    if (!functions) functions = firebase.app().functions("us-central1");
    return functions.httpsCallable(name);
  }

  async function invokeCallable(name, data = {}) {
    const sessionId = window.FLOQRSOS2FA?.getSessionId?.("entityManagement") || "";
    return callableFn(name)({...data, sos2faSessionId: sessionId});
  }

  function entityTitle(row, type) {
    if (type === "club") return row.locationName || row.brandName || row.id;
    if (type === "event") return row.title || row.name || row.id;
    return row.displayName || row.fullName || row.floqrHandle || row.email || row.uid || row.id;
  }

  function entityMeta(row, type) {
    if (type === "club") return [row.city, row.region || row.state, row.country, row.id].filter(Boolean).join(" · ");
    if (type === "event") return [row.city, row.clubLocationId || row.locationId, row.id].filter(Boolean).join(" · ");
    return [row.email, row.city, row.uid || row.id].filter(Boolean).join(" · ");
  }

  function matchesQuery(row, type, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return false;
    const blob = [
      entityTitle(row, type),
      entityMeta(row, type),
      row.id, row.uid, row.email, row.floqrHandle, row.username,
      row.streetAddress, row.address, row.brandName, row.locationLabel,
      ...(row.genres || []), ...(row.foundBy || [])
    ].join(" ").toLowerCase();
    return q.split(/\s+/).every(token => blob.includes(token));
  }

  function isMergedDuplicateClub(row = {}) {
    const status = String(row.status || "").toLowerCase();
    if (status === "merged") return true;
    if (row.active === false && (row.mergedInto || row.aliasOf || row.canonicalLocationId)
      && String(row.canonicalLocationId || row.mergedInto || row.aliasOf) !== String(row.id || "")) {
      return true;
    }
    return false;
  }

  function canonicalClubId(row = {}, id = "") {
    return String(row.canonicalLocationId || row.mergedInto || row.aliasOf || id || row.id || "").trim();
  }

  function statusBadge(row) {
    const g = gates();
    if (isMergedDuplicateClub(row)) return `<span class="entity-badge entity-badge-off">Merged duplicate</span>`;
    if (g?.entityIsOffboarded(row)) return `<span class="entity-badge entity-badge-off">Offboarded</span>`;
    if (!g?.entityIsAppEnabled(row)) return `<span class="entity-badge entity-badge-off">Disabled</span>`;
    if (g?.isSuperAdmin(row.email, row) || row.superAdmin) return `<span class="entity-badge entity-badge-super">Super Admin</span>`;
    return `<span class="entity-badge entity-badge-on">Enabled</span>`;
  }

  async function refreshCatalog(existingLocations = null) {
    let locationRows = existingLocations && existingLocations.length
      ? existingLocations.map(row => ({...row, id:row.id}))
      : [];
    if (!locationRows.length) {
      try {
        const snap = await db.collection("clubLocations").limit(500).get();
        snap.forEach(doc => locationRows.push({id:doc.id, ...doc.data()}));
      } catch (e) {}
      Object.entries(window.SHOUTOUT_CLUB_LOCATIONS || {}).forEach(([id, data]) => {
        if (!locationRows.some(c => c.id === id)) locationRows.push({id, ...data});
      });
    }
    const clubDocs = [];
    try {
      const snap = await db.collection("clubs").limit(500).get();
      snap.forEach(doc => clubDocs.push({id:doc.id, ...doc.data()}));
    } catch (e) {}
    const clubs = mergeClubRows(locationRows, clubDocs);

    const events = [];
    try {
      const snap = await db.collection("events").limit(300).get();
      snap.forEach(doc => events.push({id:doc.id, ...doc.data()}));
    } catch (e) {}
    Object.entries(window.SHOUTOUT_EVENTS || {}).forEach(([id, data]) => {
      if (!events.some(ev => ev.id === id)) events.push({id, ...data});
    });

    const users = [];
    try {
      users.push(...await window.FLOQRAdminScreens.rows("people", async () => {
        const snap = await db.collection("users").limit(400).get();
        return snap.docs.map(doc => ({uid:doc.id, id:doc.id, ...doc.data()}));
      }));
    } catch (e) {}

    catalog = {clubs, events, users};
    return catalog;
  }

  function searchResults(query) {
    const q = String(query || "").trim().toLowerCase();
    const typeFilter = byId("entityManageTypeFilter")?.value || "all";
    const rows = [];
    if (typeFilter === "all" || typeFilter === "club") {
      catalog.clubs.filter(row => matchesQuery(row, "club", q)).slice(0, 40).forEach(row => rows.push({type:"club", row}));
    }
    if (typeFilter === "all" || typeFilter === "event") {
      catalog.events.filter(row => matchesQuery(row, "event", q)).slice(0, 20).forEach(row => rows.push({type:"event", row}));
    }
    if (typeFilter === "all" || typeFilter === "user") {
      catalog.users.filter(row => matchesQuery(row, "user", q)).slice(0, 30).forEach(row => rows.push({type:"user", row}));
    }
    return rows;
  }

  let findTimer = 0;
  /** With the data access switch on, the rows have no email or number, so the server looks up the full one that was typed (ADR 0069). */
  function findTyped() {
    clearTimeout(findTimer);
    const query = String(byId("entityManageSearch")?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$|^\+[\d\s().-]{8,}$|^@[\w.-]{2,}$|^[\w-]{20,}$/.test(query)) return;
    findTimer = setTimeout(async () => {
      try {
        const found = await window.FLOQRAdminScreens.find(query);
        if (!found.length) return;
        found.forEach(row => {
          const known = catalog.users.find(user => user.uid === row.uid);
          const target = known || row;
          target.foundBy = [...(target.foundBy || []), query.toLowerCase()];
          if (!known) catalog.users.push(target);
        });
        if (String(byId("entityManageSearch")?.value || "").trim() === query) renderSearchResults();
      } catch (e) { setStatus(e.message || String(e)); }
    }, 600);
  }

  function renderSearchResults() {
    const wrap = byId("entityManageResults");
    if (!wrap) return;
    const query = String(byId("entityManageSearch")?.value || "").trim();
    if (!query) {
      wrap.innerHTML = `<p class="sub">Type a search to find a venue, event, or patron. No entities are listed until you search.</p>`;
      return;
    }
    const rows = searchResults(query);
    if (!rows.length) {
      wrap.innerHTML = `<p class="sub">No matching venues, events, or patrons. Try another search.</p>`;
      return;
    }
    wrap.innerHTML = rows.map(({type, row}) => {
      const id = row.id || row.uid;
      const selectedClass = selected && selected.type === type && selected.id === id ? "selected" : "";
      return `<button class="entity-result-card ${selectedClass}" type="button" data-entity-type="${esc(type)}" data-entity-id="${esc(id)}">
        <strong>${esc(entityTitle(row, type))}</strong>
        <span class="entity-type-pill">${esc(type)}</span>
        ${statusBadge(row)}
        <small>${esc(entityMeta(row, type))}</small>
      </button>`;
    }).join("");
    wrap.querySelectorAll("[data-entity-id]").forEach(btn => {
      btn.addEventListener("click", () => selectEntity(btn.dataset.entityType, btn.dataset.entityId));
    });
  }

  function findEntity(type, id) {
    const list = type === "club" ? catalog.clubs : type === "event" ? catalog.events : catalog.users;
    return list.find(row => String(row.id || row.uid) === String(id)) || null;
  }

  function selectEntity(type, id) {
    const row = findEntity(type, id);
    if (!row) {
      setStatus("Entity not found in catalog.");
      return;
    }
    if (type === "club" && isMergedDuplicateClub(row)) {
      const canonId = canonicalClubId(row, id);
      const canon = canonId && canonId !== String(id) ? findEntity("club", canonId) : null;
      if (canon) {
        setStatus(`“${entityTitle(row, "club")}” is a merged duplicate. Opening canonical venue ${canonId}.`);
        selected = {type: "club", id: canonId, row: canon};
        renderSearchResults();
        renderManagePanel();
        return;
      }
      setStatus(`This club id is a merged duplicate of ${canonId || "another venue"}. Save gates on the canonical venue only.`);
    }
    selected = {type, id, row};
    renderSearchResults();
    renderManagePanel();
  }

  function venueGateChecks(row) {
    const g = gates()?.normalizeVenueGates(row) || {};
    return Object.entries(gates()?.VENUE_GATE_LABELS || {}).map(([key, label]) => `
      <label class="entity-gate-toggle"><input type="checkbox" data-venue-gate="${esc(key)}" ${g[key] !== false ? "checked" : ""}/> ${esc(label)}</label>
    `).join("");
  }

  function renderManagePanel() {
    const wrap = byId("entityManageDetail");
    if (!wrap) return;
    if (!selected) {
      wrap.innerHTML = `<p class="sub">Search and select an entity to manage enable/disable, feature gates, or offboarding.</p>`;
      return;
    }
    const {type, row, id} = selected;
    const g = gates();
    const enabled = g?.entityIsAppEnabled(row);
    const offboarded = g?.entityIsOffboarded(row);
    const isSuper = type === "user" && (g?.isSuperAdmin(row.email, row) || row.superAdmin);
    const venueLocId = venueLocationIdForEntity(type, row, id);
    const showVenueLinks = (type === "club" || type === "event") && !!venueLocId;
    const linkKinds = showVenueLinks ? Object.entries(clubLinkOutputs(venueLocId)) : [];

    wrap.innerHTML = `
      <div class="entity-manage-head">
        <div class="entity-manage-title">
          <p class="eyebrow">${esc(type)}</p>
          <h3>${esc(entityTitle(row, type))}</h3>
          <p class="sub small">${esc(entityMeta(row, type))}</p>
          ${statusBadge(row)}
          ${type === "event" && venueLocId ? `<p class="sub small">Venue links use club location <code>${esc(venueLocId)}</code>.</p>` : ""}
          ${type === "event" && !venueLocId ? `<p class="sub small">No club locationId on this event — Display / Club Admin / Xibo links unavailable.</p>` : ""}
        </div>
        ${showVenueLinks ? `<div class="entity-link-buttons" role="group" aria-label="Venue links">
          ${linkKinds.map(([kind, entry]) => `<button type="button" class="buttonlike" data-entity-link="${esc(kind)}" aria-controls="entityLinkOutput" aria-expanded="false">${esc(entry.label)}</button>`).join("")}
        </div>` : ""}
      </div>
      ${showVenueLinks ? `<section id="entityLinkOutput" class="entity-link-output" aria-labelledby="entityLinkOutputTitle" hidden></section>` : ""}
      <div class="entity-manage-controls">
        <label class="entity-gate-toggle entity-enable-switch">
          <input id="entityAppEnabledToggle" type="checkbox" ${enabled ? "checked" : ""} ${offboarded || isSuper ? "disabled" : ""}/>
          <span>Allow application access</span>
        </label>
        <p class="sub small entity-enable-help">${type === "club"
          ? "Master switch for this venue. Unticked: Club Admin is locked, the venue is hidden from Search, and the server refuses its ShoutOut, floqCast, BartR and ad features. Reversible — the profile and data stay. Use Remove permanently for a venue that should not come back."
          : type === "event"
            ? "Unticked: the event is hidden and inactive. Reversible."
            : "Unticked: this account is blocked from FLOQR features. Reversible."}</p>
        ${isSuper ? `<p class="sub small">Super Admin is exempt from disable/offboard in this tool.</p>` : ""}
        ${offboarded ? `<p class="sub small">This entity is offboarded. Public profile datapoints were removed.</p>` : ""}
      </div>
      ${type === "club" && !offboarded ? `
        <div class="card entity-gate-card">
          <h4>Per-venue feature gates</h4>
          <p class="sub small">Opt venues into UberAds, WindowAds, BartR Stores, ShoutOut, floqCast, <strong>VIP reserV</strong>, and Door Passes. VIP reserV and Passes default off until you tick and save them.</p>
          ${isMergedDuplicateClub(row) ? `<p class="sub small" style="color:#b91c1c">Merged duplicate — gates will not apply to Search / VIP. Use canonical <code>${esc(canonicalClubId(row, id))}</code>.</p>` : ""}
          <div class="privacy-datapoint-grid">${venueGateChecks(row)}</div>
          <button id="saveVenueGatesBtn" class="primary" type="button" ${isMergedDuplicateClub(row) ? "disabled" : ""}>Save Venue Feature Gates</button>
        </div>` : ""}
      ${!isSuper && (type === "club" ? row.retired !== true : !offboarded) ? `
        <div class="card entity-offboard-card">
          <h4>${type === "club" ? "Remove permanently" : "Offboard"}</h4>
          <p class="sub small">${type === "club"
            ? "Takes this venue out of Search, BOT DEE and ShoutOut for good and clears its public profile. Reloading demo data does not bring it back. Requires typing the venue name to confirm."
            : "Removes the public profile and datapoints from the WebApp. Requires typing the entity name to confirm. This is intended for venues/entities that cease to exist publicly."}</p>
          <label>Type <strong>${esc(entityTitle(row, type))}</strong> to confirm
            <input id="entityOffboardConfirm" autocomplete="off" placeholder="${esc(entityTitle(row, type))}"/>
          </label>
          <button id="entityOffboardBtn" class="danger" type="button">${type === "club" ? "Remove permanently" : "Offboard Entity"}</button>
        </div>` : ""}
    `;

    wrap.querySelectorAll("[data-entity-link]").forEach(btn => {
      btn.addEventListener("click", () => renderLinkOutput(btn.dataset.entityLink));
    });

    byId("entityAppEnabledToggle")?.addEventListener("change", async (event) => {
      const next = !!event.target.checked;
      try {
        setStatus(next ? "Enabling entity..." : "Disabling entity...");
        await invokeCallable("setEntityAppEnabled", {entityType:type, entityId:id, enabled:next, email:row.email || ""});
        row.appEnabled = next;
        row.active = next;
        row.status = next ? "active" : "disabled";
        gates()?.invalidateVenueCache?.(id);
        setStatus(next ? "Entity enabled." : "Entity disabled — FLOQR application access revoked.");
        renderManagePanel();
        renderSearchResults();
        renderClubAdminUrlFilter();
      } catch (e) {
        event.target.checked = !next;
        setStatus(e.message || String(e));
      }
    });

    byId("saveVenueGatesBtn")?.addEventListener("click", async () => {
      if (type === "club" && isMergedDuplicateClub(row)) {
        setStatus(`Refused — ${id} is a merged duplicate. Open ${canonicalClubId(row, id)} and save there.`);
        return;
      }
      const nextGates = {};
      wrap.querySelectorAll("[data-venue-gate]").forEach(input => {
        nextGates[input.dataset.venueGate] = !!input.checked;
      });
      try {
        setStatus("Saving venue feature gates...");
        const res = await invokeCallable("setVenueFeatureGates", {clubId:id, gates:nextGates});
        const saved = res?.data?.featureGates || nextGates;
        row.featureGates = saved;
        gates()?.invalidateVenueCache?.(id);
        const vipOn = saved.vipReservations === true;
        setStatus(vipOn
          ? "Venue feature gates saved (VIP reserV on)."
          : "Venue feature gates saved.");
        renderManagePanel();
      } catch (e) {
        setStatus(e.message || String(e));
      }
    });

    byId("entityOffboardBtn")?.addEventListener("click", async () => {
      const confirmName = byId("entityOffboardConfirm")?.value || "";
      if (!confirmName) {
        setStatus("Type the entity name to confirm offboarding.");
        return;
      }
      const permanent = type === "club";
      // A row without personal details shows a handle or a short account ID, so the page checks what was typed and sends the ID.
      if (row.lean && confirmName.trim().toLowerCase() !== entityTitle(row, type).toLowerCase()) {
        setStatus("That doesn't match. Type the name shown above.");
        return;
      }
      if (!window.confirm(`${permanent ? "Permanently remove" : "Offboard"} "${entityTitle(row, type)}"? Public profile fields will be cleared. This cannot be undone from this tool.`)) return;
      try {
        setStatus(permanent ? "Removing venue..." : "Offboarding entity...");
        await invokeCallable("offboardEntity", {entityType:type, entityId:id, confirmName:row.lean ? id : confirmName, email:row.email || "", permanent, entityName:entityTitle(row, type)});
        if (permanent) row.retired = true;
        row.offboarded = true;
        row.appEnabled = false;
        row.active = false;
        row.status = "offboarded";
        gates()?.invalidateVenueCache?.(id);
        setStatus(permanent ? "Venue removed permanently." : "Entity offboarded. Public profile datapoints removed from the WebApp.");
        renderManagePanel();
        renderSearchResults();
        renderClubAdminUrlFilter();
      } catch (e) {
        setStatus(e.message || String(e));
      }
    });
  }

  /* s3.4.071 Features Mgmt → Patron Access. The switches are drawn only from saved settings that loaded: while they
     are loading, or if the read failed, there are no switches and Save stays off, so a form of defaults can never
     turn disabled features back on (Bugbot finding on #202). */
  function setAccessStatus(message) {
    const el = byId("patronAccessStatus");
    if (el) el.textContent = message || "";
  }

  function renderGlobalPatronGates() {
    const wrap = byId("globalPatronGatesForm");
    const save = byId("saveGlobalPatronGatesBtn");
    if (!wrap) return;
    const g = gates();
    const loaded = !!g?.patronGatesLoaded?.();
    if (save) save.disabled = !loaded;
    if (!loaded) {
      const err = g?.patronGatesError?.() || "";
      wrap.innerHTML = "";
      setAccessStatus(err ? `Could not load Patron Access (${err}). Nothing can be saved until it loads.` : "Loading Patron Access…");
      return;
    }
    const current = g.getPatronGates();
    const keys = g.PATRON_GATE_KEYS || Object.keys(g.PATRON_GATE_LABELS || {});
    const labels = g.PATRON_GATE_LABELS || {};
    wrap.innerHTML = keys.map(key => `
      <label class="entity-gate-toggle"><input type="checkbox" data-patron-gate="${esc(key)}" ${current[key] !== false ? "checked" : ""}/> ${esc(labels[key] || key)}</label>
    `).join("");
  }

  async function openPatronAccess() {
    if (!db) return;
    setAccessStatus("Loading Patron Access…");
    try { await gates()?.loadPatronGates?.(db); } catch (e) {}
    renderGlobalPatronGates();
    if (gates()?.patronGatesLoaded?.()) setAccessStatus("");
  }

  async function saveGlobalPatronGates() {
    const g = gates();
    if (!g?.patronGatesLoaded?.()) {
      setAccessStatus("Patron Access has not loaded, so nothing was saved.");
      return;
    }
    const inputs = document.querySelectorAll("[data-patron-gate]");
    const keys = g.PATRON_GATE_KEYS || [];
    if (inputs.length !== keys.length) {
      setAccessStatus("The switches did not all load, so nothing was saved. Open Patron Access again.");
      return;
    }
    const next = {};
    inputs.forEach(input => { next[input.dataset.patronGate] = !!input.checked; });
    const save = byId("saveGlobalPatronGatesBtn");
    if (save) save.disabled = true;
    try {
      setAccessStatus("Saving Patron Access…");
      const res = await invokeCallable("setPatronFeatureGates", {gates: next, loadedUpdatedAtMs: g.patronGatesUpdatedAtMs?.() || 0});
      g.setCachedPatronGates?.(next, res?.updatedAtMs ?? res?.data?.updatedAtMs);
      renderGlobalPatronGates();
      const off = keys.filter(k => next[k] === false).map(k => g.PATRON_GATE_LABELS?.[k] || k);
      setAccessStatus(off.length ? `Saved. Off for everyone except Super Admin: ${off.join(", ")}.` : "Saved. Every feature is on (Release Control still applies).");
    } catch (e) {
      const msg = e?.message || String(e);
      // Someone else saved meanwhile: show their switches, keep this admin's message, ask for a fresh save.
      await openPatronAccess();
      setAccessStatus(msg);
    } finally {
      if (save) save.disabled = !gates()?.patronGatesLoaded?.();
    }
  }

  function renderClubAdminUrlFilter() {
    const wrap = byId("clubAdminUrlList");
    const search = byId("clubAdminUrlSearch");
    if (!wrap) return;
    const q = String(search?.value || clubUrlFilter || "").trim().toLowerCase();
    clubUrlFilter = q;
    const rows = catalog.clubs
      .filter(row => row && row.id)
      .filter(row => !q || matchesQuery(row, "club", q))
      .sort((a, b) => entityTitle(a, "club").localeCompare(entityTitle(b, "club")))
      .slice(0, 40);
    wrap.innerHTML = rows.length ? rows.map(row => {
      const base = baseDisplayUrls(row.id);
      const admin = adminUrl(row.id);
      const where = [row.city, row.region || row.state || row.province, row.country].filter(Boolean).join(", ");
      const g = gates();
      const enabled = g?.entityIsAppEnabled(row);
      return `<div class="queue-item ${enabled ? "" : "entity-row-disabled"}" data-venue-links-for="${esc(row.id)}">
        <div class="message-envelope-head">
          <strong>${esc(entityTitle(row, "club"))}</strong>
          <span>${esc(row.id)}</span>
        </div>
        ${statusBadge(row)}
        <p>${esc(where || row.locationLabel || "Location details not added yet")}</p>
        <p class="sub small">Loading accurate Display URLs (with live ?k= when provisioned)…</p>
        <div class="entity-venue-links-block" data-venue-links-body="${esc(row.id)}">
          <p><strong>Club Admin:</strong> <a class="message-inline-link" href="${esc(admin)}" target="_blank" rel="noopener">${esc(admin)}</a></p>
          <p><strong>Display 1:</strong> <span class="entity-link-pending">${esc(base.primaryUrl)}</span></p>
          <p><strong>Display 2:</strong> <span class="entity-link-pending">${esc(base.secondaryUrl)}</span></p>
          <p><strong>Xibo Diag 1:</strong> <a class="message-inline-link" href="${esc(base.xiboDiagUrl1)}" target="_blank" rel="noopener">${esc(base.xiboDiagUrl1)}</a></p>
          <p><strong>Xibo Diag 2:</strong> <a class="message-inline-link" href="${esc(base.xiboDiagUrl2)}" target="_blank" rel="noopener">${esc(base.xiboDiagUrl2)}</a></p>
        </div>
        <div class="queue-actions">
          <button type="button" data-entity-link-all="${esc(row.id)}">Open all links panel</button>
          <button type="button" data-manage-club="${esc(row.id)}">Manage entity</button>
        </div>
      </div>`;
    }).join("") : "<p class='sub'>No club locations match this search.</p>";
    wrap.querySelectorAll("[data-manage-club]").forEach(btn => {
      btn.addEventListener("click", () => {
        pendingManage = {type:"club", id:btn.dataset.manageClub, query:btn.dataset.manageClub};
        document.querySelector('[data-panel="entityManagement"]')?.click();
      });
    });
    wrap.querySelectorAll("[data-entity-link-all]").forEach(btn => {
      btn.addEventListener("click", () => {
        pendingManage = {type:"club", id:btn.dataset.entityLinkAll, query:btn.dataset.entityLinkAll, openLinks:"all"};
        document.querySelector('[data-panel="entityManagement"]')?.click();
      });
    });
    hydrateVenueLinksList(rows.map(row => row.id));
  }

  async function hydrateVenueLinksList(locationIds = []) {
    const ids = [...new Set(locationIds.map(id => String(id || "").trim().toLowerCase()).filter(Boolean))];
    await Promise.all(ids.map(async (id) => {
      const accurate = await loadAccurateDisplayUrls(id);
      const host = document.querySelector(`[data-venue-links-body="${id.replace(/"/g, "")}"]`);
      if (!host) return;
      const admin = adminUrl(id);
      host.innerHTML = `
        <p><strong>Club Admin:</strong> <a class="message-inline-link" href="${esc(admin)}" target="_blank" rel="noopener">${esc(admin)}</a></p>
        <p><strong>Display 1${accurate.primaryHasToken ? " · token" : ""}:</strong> <a class="message-inline-link" href="${esc(accurate.primaryUrl)}" target="_blank" rel="noopener">${esc(accurate.primaryUrl)}</a></p>
        <p><strong>Display 2${accurate.secondaryHasToken ? " · token" : ""}:</strong> <a class="message-inline-link" href="${esc(accurate.secondaryUrl)}" target="_blank" rel="noopener">${esc(accurate.secondaryUrl)}</a></p>
        <p><strong>Xibo Diag 1:</strong> <a class="message-inline-link" href="${esc(accurate.xiboDiagUrl1)}" target="_blank" rel="noopener">${esc(accurate.xiboDiagUrl1)}</a></p>
        <p><strong>Xibo Diag 2:</strong> <a class="message-inline-link" href="${esc(accurate.xiboDiagUrl2)}" target="_blank" rel="noopener">${esc(accurate.xiboDiagUrl2)}</a></p>
        ${accurate.warning ? `<p class="sub small">${esc(accurate.warning)}</p>` : ""}
      `;
    }));
  }

  function applyPendingManage() {
    if (!pendingManage) return;
    if (!window.FLOQRSOS2FA?.isUnlocked?.("entityManagement")) return;
    const {type, id, query, openLinks} = pendingManage;
    pendingManage = null;
    if (byId("entityManageSearch")) byId("entityManageSearch").value = query || id || "";
    if (byId("entityManageTypeFilter")) byId("entityManageTypeFilter").value = type === "club" ? "club" : "all";
    if (id) selectEntity(type || "club", id);
    else renderSearchResults();
    if (openLinks && id) {
      setTimeout(() => renderLinkOutput(openLinks), 0);
    }
  }

  function onSos2faUnlocked() {
    applyPendingManage();
    renderSearchResults();
    renderManagePanel();
    openPatronAccess();
  }

  async function mount(options = {}) {
    db = options.db || firebase.firestore();
    auth = options.auth || firebase.auth();
    if (options.locations) await refreshCatalog(options.locations);
    else await refreshCatalog();
    try { await gates()?.loadPatronGates?.(db); } catch (e) {}
    renderGlobalPatronGates();
    if (gates()?.patronGatesLoaded?.()) setAccessStatus("");
    renderSearchResults();
    renderManagePanel();
    renderClubAdminUrlFilter();

    byId("entityManageSearch")?.addEventListener("input", () => { renderSearchResults(); findTyped(); });
    byId("entityManageTypeFilter")?.addEventListener("change", renderSearchResults);
    byId("entityManageRefreshBtn")?.addEventListener("click", async () => {
      setStatus("Refreshing entity catalog...");
      await refreshCatalog(options.locations || null);
      renderSearchResults();
      renderClubAdminUrlFilter();
      setStatus("Entity catalog refreshed.");
    });
    byId("saveGlobalPatronGatesBtn")?.addEventListener("click", saveGlobalPatronGates);
    byId("clubAdminUrlSearch")?.addEventListener("input", renderClubAdminUrlFilter);
    byId("clubAdminUrlManageSearchBtn")?.addEventListener("click", () => {
      const q = byId("clubAdminUrlSearch")?.value || "";
      pendingManage = {type:"club", query:q};
      document.querySelector('[data-panel="entityManagement"]')?.click();
    });
    byId("sos2faRelockBtn")?.addEventListener("click", () => {
      window.FLOQRSOS2FA?.lock?.("entityManagement");
      window.FLOQRSOS2FA?.syncGateUi?.("entityManagement", false);
      window.FLOQRSOS2FA?.requireUnlock?.("entityManagement");
    });
    if (window.FLOQRSOS2FA?.isUnlocked?.("entityManagement")) {
      window.FLOQRSOS2FA.syncGateUi("entityManagement", true);
      onSos2faUnlocked();
    } else {
      window.FLOQRSOS2FA?.syncGateUi?.("entityManagement", false);
    }
  }

  function updateLocations(locations = []) {
    catalog.clubs = locations.map(row => ({...row, id:row.id}));
    renderClubAdminUrlFilter();
    if (selected?.type === "club") {
      const fresh = findEntity("club", selected.id);
      if (fresh) selected.row = fresh;
      renderManagePanel();
    }
    renderSearchResults();
  }

  window.FLOQREntityManagement = {mount, updateLocations, refreshCatalog, selectEntity, renderClubAdminUrlFilter, onSos2faUnlocked, openPatronAccess};
})();
