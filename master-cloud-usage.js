/* Master Admin → Diagnostics → Cloud Usage (s3.4.082).
   Anam minutes against the plan and Gemini calls per feature, from the getCloudUsage callable
   (functions/cloud-usage-functions.js). Counts only; no patron data. Mounts itself when its panel becomes active,
   so master-admin-app.js needs no change. */
(function (root) {
  "use strict";

  let bound = false;
  let loading = false;

  const byId = id => document.getElementById(id);
  const call = (name, data) => root.firebase.app().functions("us-central1").httpsCallable(name)(data || {}).then(r => r.data);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
  const fmt = n => Number(n || 0).toLocaleString("en-US");

  const ANAM_REASONS = {
    no_key: "The Anam key is not set for this function.",
    key_or_access: "Anam refused the key. Check the key and plan in lab.anam.ai.",
    timeout: "Anam did not answer in time. Try again.",
    unreachable: "Anam could not be reached. Try again."
  };

  function setStatus(message, isError) {
    const el = byId("cloudUsageStatus");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    if (code.includes("not-found")) return "The usage service isn't deployed yet. It goes live with this release.";
    return error?.message || String(error);
  }

  function renderAnam(a) {
    const host = byId("cloudUsageAnam");
    if (!host) return;
    if (!a || !a.available) {
      const why = ANAM_REASONS[a?.reason] || (a?.reason ? `Anam answered with ${esc(a.reason)}.` : "Anam usage is unavailable.");
      host.innerHTML = `<table class="data-table"><thead><tr><th>Anam (voice and face)</th><th>Status</th></tr></thead><tbody><tr><td>Minutes this period</td><td>${esc(why)}</td></tr></tbody></table>`;
      return;
    }
    const levelText = {ok: "OK", warn: "Above 80% of the plan", over: "Plan used up; extra minutes are billed"}[a.level] || "";
    const over = a.minutesOver > 0 ? ` · over by ${esc(a.minutesOver)} min (about $${esc(a.estimatedOverageUsd.toFixed(2))})` : "";
    host.innerHTML = `<table class="data-table"><thead><tr><th>Anam (voice and face)</th><th>Minutes used</th><th>Plan</th><th>Used</th><th>Period</th><th>Level</th></tr></thead><tbody><tr>`
      + `<td>${esc(fmt(a.sessions))} sessions${a.truncated ? " (list capped)" : ""}</td><td>${esc(a.minutesUsed)}</td><td>${esc(a.planMinutes)}</td>`
      + `<td>${a.percentUsed == null ? "–" : esc(a.percentUsed) + "%"}</td><td>${esc(a.periodStart)} to ${esc(a.periodEnd)}</td><td>${esc(levelText)}${over}</td></tr></tbody></table>`;
  }

  function renderGemini(g) {
    const host = byId("cloudUsageGemini");
    if (!host) return;
    const rows = (g?.rows || []).map(r => `<tr><td>${esc(r.label)}</td><td>${esc(fmt(r.calls))}</td><td>${esc(fmt(r.inputTokens))}</td><td>${esc(fmt(r.outputTokens))}</td></tr>`).join("");
    host.innerHTML = `<table class="data-table"><thead><tr><th>Gemini, last ${esc(g?.days || 30)} days</th><th>Calls</th><th>Input tokens</th><th>Output tokens</th></tr></thead><tbody>${
      rows || `<tr><td colspan="4">No calls counted yet. Counting starts with this release.</td></tr>`
    }</tbody></table>`;
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    setStatus("Loading…");
    try {
      const days = Number(byId("cloudUsageDays")?.value) || 30;
      const out = await call("getCloudUsage", {days});
      renderAnam(out.anam);
      renderGemini(out.gemini);
      setStatus(`${fmt(out.gemini?.totalCalls)} Gemini calls counted · updated ${new Date(out.generatedAt).toLocaleTimeString()}`);
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      loading = false;
    }
  }

  function mount() {
    if (!root.firebase?.functions) return;
    if (!bound) {
      bound = true;
      byId("cloudUsageRefreshBtn")?.addEventListener("click", refresh);
      byId("cloudUsageDays")?.addEventListener("change", refresh);
    }
    refresh();
  }

  function watch() {
    const section = byId("cloudUsage");
    if (!section || typeof MutationObserver !== "function") return;
    let wasActive = section.classList.contains("active");
    if (wasActive) mount();
    new MutationObserver(() => {
      const active = section.classList.contains("active");
      if (active && !wasActive) mount();
      wasActive = active;
    }).observe(section, {attributes: true, attributeFilter: ["class"]});
  }

  root.FLOQRMasterCloudUsage = {mount, refresh};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch);
  else watch();
})(window);
