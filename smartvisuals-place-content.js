/* Master Admin — Place SMARTview content (aliases, things to do, security) for smartViewPlaces. */
(function (global) {
  "use strict";

  const t = (key, fallback) => {
    const value = global.FLOQRI18n?.t?.(key);
    return value && value !== key ? value : fallback;
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[c]));
  }

  function byId(id) {
    return global.document.getElementById(id);
  }

  function callable(name) {
    return global.firebase?.functions?.().httpsCallable(name);
  }

  function canonicalFromRoomKey(roomKey) {
    const raw = String(roomKey || "");
    const match = raw.match(/^placeSmartView:([a-z0-9][a-z0-9-]{0,62})$/);
    return match ? match[1] : "";
  }

  function needSos2fa(statusEl) {
    if (global.FLOQRMasterAdmin?.sos2faUnlocked?.()) return false;
    if (statusEl) statusEl.textContent = t("master.sos2faRequired", "Unlock Entity Management (SOS2FA) first.");
    return true;
  }

  async function loadPlace(canonicalId) {
    const fn = callable("getSmartViewPlace");
    if (!fn || !canonicalId) return null;
    const result = await fn({canonicalId});
    return result?.data?.row || null;
  }

  function renderForm(host, row, canonicalId) {
    const aliases = Array.isArray(row?.aliases) ? row.aliases.join("\n") : "";
    const things = Array.isArray(row?.thingsToDo) ? row.thingsToDo.join("\n") : "";
    const security = row?.securityDetails || "";
    const commute = row?.commuteDetails || "";
    const published = row?.published === 1;
    host.innerHTML = `
      <section class="sv-studio-place-content card" data-place-content="${esc(canonicalId)}">
        <h4 data-floqr-help-id="help-smartview-place-content"
            data-floqr-help-title="Place SMARTview content"
            data-floqr-help-search="place smartview content|aliases|things to do|security tab|monaco monte carlo|washington dc"
            data-floqr-help-body="Edit smartViewPlaces for this canonical city. Aliases (Monaco/Monte Carlo, DC variants), things-to-do lines, and security copy publish to BOT DEE Place tabs after Save and Publish (SOS2FA + reason).">${esc(t("sv.placeContentHead", "Place SMARTview content"))} — <code>${esc(canonicalId)}</code></h4>
        <p class="sub small">${esc(t("sv.placeContentHint", "Aliases (one per line), things to do, and security copy feed BOT DEE Place tabs. SOS2FA + reason required to save or publish."))}</p>
        <label>${esc(t("sv.placeDisplayName", "Display name"))}
          <input type="text" id="svPlaceDisplayName" maxlength="120" value="${esc(row?.displayName || canonicalId)}"/>
        </label>
        <label>${esc(t("sv.placeAliases", "Aliases"))}
          <textarea id="svPlaceAliases" rows="4" placeholder="Monaco&#10;Monte Carlo">${esc(aliases)}</textarea>
        </label>
        <label>${esc(t("sv.placeThings", "Things to do (3–5 lines)"))}
          <textarea id="svPlaceThings" rows="5">${esc(things)}</textarea>
        </label>
        <label>${esc(t("sv.placeSecurity", "Security tab"))}
          <textarea id="svPlaceSecurity" rows="4">${esc(security)}</textarea>
        </label>
        <label>${esc(t("sv.placeCommute", "Commute tab (one per line, max 6)"))}
          <textarea id="svPlaceCommute" rows="4">${esc(commute)}</textarea>
        </label>
        <p class="button-row">
          <button type="button" class="buttonlike primary" data-sv-place-save="1">${esc(t("sv.placeContentSave", "Save Place content"))}</button>
          <button type="button" class="buttonlike" data-sv-place-publish="1" ${published ? "disabled" : ""}>${esc(t("sv.placeContentPublish", "Publish"))}</button>
        </p>
        <p id="svPlaceContentStatus" class="status" aria-live="polite">${published ? esc(t("sv.placePublished", "Published.")) : ""}</p>
      </section>`;
    host.querySelector("[data-sv-place-save]")?.addEventListener("click", () => savePlace(canonicalId, false));
    host.querySelector("[data-sv-place-publish]")?.addEventListener("click", () => savePlace(canonicalId, true));
  }

  async function savePlace(canonicalId, publish) {
    const status = byId("svPlaceContentStatus");
    if (needSos2fa(status)) return;
    const reasonPrompt = global.FLOQRReasonPrompt;
    if (!reasonPrompt?.ask) {
      if (status) status.textContent = t("reason.moduleMissing", "Reason prompt missing.");
      return;
    }
    const summary = publish
      ? t("sv.placePublishSummary", "Publish Place SMARTview content")
      : t("sv.placeSaveSummary", "Save Place SMARTview content");
    const reason = await reasonPrompt.ask({summary, minLength: 8});
    if (reason == null) {
      if (status) status.textContent = t("sv.cancelled", "Cancelled — nothing was saved.");
      return;
    }
    const aliases = String(byId("svPlaceAliases")?.value || "").split(/\n/).map(s => s.trim()).filter(Boolean);
    const thingsToDo = String(byId("svPlaceThings")?.value || "").split(/\n/).map(s => s.trim()).filter(Boolean);
    const payload = {
      canonicalId,
      displayName: String(byId("svPlaceDisplayName")?.value || "").trim(),
      aliases,
      thingsToDo,
      securityDetails: String(byId("svPlaceSecurity")?.value || "").trim(),
      commuteDetails: String(byId("svPlaceCommute")?.value || "").trim(),
      IsThingstodo: thingsToDo.length ? 1 : 0,
      published: publish ? 1 : 0
    };
    try {
      const saveFn = callable("saveSmartViewPlace");
      await saveFn({...payload, reason});
      if (publish) {
        const pubFn = callable("publishSmartViewPlace");
        await pubFn({canonicalId, reason});
      }
      if (status) {
        status.textContent = publish
          ? t("sv.placeContentPublished", "Place content saved and published.")
          : t("sv.placeContentSaved", "Place content saved (draft). Publish when ready.");
      }
    } catch (err) {
      if (status) status.textContent = err?.message || t("sv.studioDenied", "Save denied.");
    }
  }

  async function syncForRoomKey(roomKey) {
    const host = byId("svStudioPlaceContent");
    if (!host) return;
    const canonicalId = canonicalFromRoomKey(roomKey);
    if (!canonicalId || ["venue", "restaurant", "hotel", "travel"].includes(canonicalId)) {
      host.innerHTML = `<p class="sub small">${esc(t("sv.placeContentPickCity", "Pick a city placeSmartView card (e.g. placeSmartView:paris) to edit Firestore place content."))}</p>`;
      return;
    }
    host.innerHTML = `<p class="status">${esc(t("sv.loading", "Loading…"))}</p>`;
    try {
      const row = await loadPlace(canonicalId);
      renderForm(host, row || {canonicalId, displayName: canonicalId}, canonicalId);
    } catch (err) {
      host.innerHTML = `<p class="status">${esc(err?.message || "Load failed")}</p>`;
    }
  }

  function mount() {
    const assign = byId("svStudioPlaceAssign");
    if (!assign) return;
    let lastKey = "";
    const tick = () => {
      const key = global.document.getElementById("svStudioPlaceKey")?.value
        || assign.querySelector(".is-selected")?.getAttribute("data-sv-saved-place")
        || "";
      if (key && key !== lastKey) {
        lastKey = key;
        syncForRoomKey(key).catch(() => {});
      }
    };
    assign.addEventListener("click", () => setTimeout(tick, 60));
    global.document.getElementById("svStudioPlaceKey")?.addEventListener("change", tick);
    setInterval(tick, 1500);
    tick();
  }

  if (global.document.readyState === "loading") {
    global.document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  global.FLOQRSmartVisualsPlaceContent = {syncForRoomKey};
})(typeof window !== "undefined" ? window : globalThis);