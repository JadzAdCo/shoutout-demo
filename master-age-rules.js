/* Master Admin → Legal & Retention → Age Rules (s3.4.066, owner 14 Dec 2026).
   Per-country minimum ages (use FLOQR / venue and alcohol bookings), saved to privacySettings/ageRules through
   Master Admin callables (functions/age-rules-functions.js). Enforced since s3.4.072 by
   functions/age-gate-functions.js (assertAdult: patron's country; assertBookingAge: venue's country). Reasons are asked after Save (reason-prompt-on-save.mdc). */
(function (root) {
  "use strict";

  let bound = false;
  let busy = false;
  let rows = []; // [{cc, app, bookings}]
  let limits = {min: 13, max: 25};

  const byId = id => document.getElementById(id);
  const call = (name, data) => root.firebase.app().functions("us-central1").httpsCallable(name)(data || {}).then(r => r.data);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);

  function setStatus(message, isError) {
    const el = byId("ageRulesStatus");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    if (code.includes("not-found")) return "The age rules service isn't deployed yet. It goes live with this release.";
    return error?.message || String(error);
  }

  function render() {
    const host = byId("ageRulesTable");
    if (!host) return;
    const num = (i, key, v) => `<input type="number" min="${limits.min}" max="${limits.max}" step="1" data-age-row="${i}" data-age-key="${key}" value="${esc(v)}" aria-label="${key === "app" ? "Minimum age to use FLOQR" : "Minimum age for bookings"}"/>`;
    host.innerHTML = `<table class="data-table"><thead><tr><th>Country</th><th>Use FLOQR</th><th>Bookings / alcohol</th><th></th></tr></thead><tbody>${
      rows.map((r, i) => `<tr><td><input maxlength="2" size="3" data-age-row="${i}" data-age-key="cc" value="${esc(r.cc)}" aria-label="Two-letter country code"/></td><td>${num(i, "app", r.app)}</td><td>${num(i, "bookings", r.bookings)}</td><td><button type="button" class="linklike" data-age-remove="${i}" aria-label="Remove ${esc(r.cc)}">✕</button></td></tr>`).join("")
    }</tbody></table>`;
    byId("ageRulesSaveBtn").disabled = busy;
  }

  async function refresh() {
    setStatus("Loading…");
    try {
      const out = await call("getAgeRules");
      limits = out.limits || limits;
      rows = Object.keys(out.rules || {}).sort().map(cc => ({cc, app: out.rules[cc].app, bookings: out.rules[cc].bookings}));
      render();
      const last = (out.history || [])[0];
      setStatus(`${rows.length} countries · ${out.source === "saved" ? "saved settings" : "starting defaults (not saved yet)"}${last ? ` · last change: ${last.reason || ""}` : ""}. In force within a minute of saving.`);
    } catch (error) {
      setStatus(errorText(error), true);
    }
  }

  async function save() {
    const rules = {};
    for (const r of rows) {
      const cc = String(r.cc || "").trim().toUpperCase();
      if (!cc) continue;
      rules[cc] = {app: Number(r.app), bookings: Number(r.bookings)};
    }
    if (!root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    const reason = await root.FLOQRReasonPrompt.ask({summary: `Save age rules for ${Object.keys(rules).length} countries`, minLength: 8});
    if (reason === null) { setStatus("Cancelled. Nothing changed."); return; }
    busy = true; render();
    try {
      await call("saveAgeRules", {rules, reason});
      setStatus("Saved.");
      await refresh();
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      busy = false; render();
    }
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    byId("ageRulesTable")?.addEventListener("input", event => {
      const el = event.target.closest("[data-age-row]");
      if (!el) return;
      const row = rows[Number(el.dataset.ageRow)];
      if (row) row[el.dataset.ageKey] = el.dataset.ageKey === "cc" ? el.value.toUpperCase() : el.value;
    });
    byId("ageRulesTable")?.addEventListener("click", event => {
      const btn = event.target.closest("[data-age-remove]");
      if (!btn) return;
      rows.splice(Number(btn.dataset.ageRemove), 1);
      render();
    });
    byId("ageRulesAddBtn")?.addEventListener("click", () => { rows.push({cc: "", app: 18, bookings: 18}); render(); });
    byId("ageRulesSaveBtn")?.addEventListener("click", save);
  }

  function mount() {
    if (!root.firebase?.functions) return;
    bindOnce();
    refresh();
  }

  root.FLOQRMasterAgeRules = {mount, refresh};
})(window);
