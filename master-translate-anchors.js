/* Master Admin → Legal & Retention → Translate Anchors.
   Switches the Share earbuds voice and camera anchors (two-speaker isolation) and records counsel review,
   through Master Admin callables (functions/translate-anchor-functions.js → privacySettings/translateAnchors).
   Counsel review is a "Review later" flag, never a blocker (owner decision, Dec 2026).
   Reasons are asked after Save in FLOQRReasonPrompt (reason-prompt-on-save.mdc). */
(function (root) {
  "use strict";

  let bound = false;
  let busy = false;
  let state = null;

  const byId = id => document.getElementById(id);
  const fns = () => root.firebase.app().functions("us-central1");
  const call = (name, data) => fns().httpsCallable(name)(data || {}).then(res => res.data);
  const esc = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const onOff = v => (v ? "On" : "Off");

  function setStatus(message, isError) {
    const el = byId("anchorsStatus");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    if (code.includes("not-found") || (code.includes("internal") && /not found/i.test(error?.message || ""))) {
      return "The Translate anchors service isn't deployed yet. It goes live with this release.";
    }
    return error?.message || String(error);
  }

  function setBusy(value) {
    busy = value;
    ["anchorsSaveBtn", "anchorsRefreshBtn"].forEach(id => { const el = byId(id); if (el) el.disabled = value; });
  }

  function render() {
    const s = state?.settings || {voice: true, camera: true, counselReview: "later"};
    byId("anchorsSummary").innerHTML = `<div class="report-table">
      <div><span>Voice anchors</span><strong>${onOff(s.voice)}</strong></div>
      <div><span>Camera anchors</span><strong>${onOff(s.camera)}</strong></div>
      <div><span>Counsel review</span><strong>${s.counselReview === "done" ? "Reviewed" : "Review later (not blocking)"}</strong></div>
      <div><span>Source</span><strong>${state?.saved ? "Set here" : "Built-in default"}</strong></div>
    </div>`;
    byId("anchorsVoice").checked = !!s.voice;
    byId("anchorsCamera").checked = !!s.camera;
    byId("anchorsCounselReview").value = s.counselReview === "done" ? "done" : "later";
    const hist = state?.history || [];
    byId("anchorsHistory").innerHTML = hist.length ? `<table><thead><tr><th>When</th><th>Change</th><th>Reason</th></tr></thead><tbody>${
      hist.map(h => {
        const when = h.at ? new Date(h.at).toLocaleString() : "—";
        const what = `Voice ${onOff(h.after?.voice)}, camera ${onOff(h.after?.camera)}; counsel ${h.after?.counselReview === "done" ? "reviewed" : "review later"}`;
        return `<tr><td>${esc(when)}</td><td>${esc(what)}</td><td>${esc(h.reason)}</td></tr>`;
      }).join("")
    }</tbody></table>` : `<p class="sub small">No changes yet.</p>`;
  }

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setStatus("Loading…");
    try {
      state = await call("getTranslateAnchorSettings");
      render();
      setStatus("");
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const form = {
      voice: byId("anchorsVoice").checked,
      camera: byId("anchorsCamera").checked,
      counselReview: byId("anchorsCounselReview").value === "done" ? "done" : "later"
    };
    const s = state?.settings;
    if (state?.saved && s && s.voice === form.voice && s.camera === form.camera && s.counselReview === form.counselReview) {
      setStatus("Nothing changed.");
      return;
    }
    if (!root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    const reason = await root.FLOQRReasonPrompt.ask({summary: `Translate anchors: voice ${onOff(form.voice)}, camera ${onOff(form.camera)}`, minLength: 8});
    if (reason === null) { setStatus("Cancelled — nothing was saved."); return; }
    setBusy(true);
    try {
      await call("saveTranslateAnchorSettings", {...form, reason});
      setStatus("Saved. Patrons get the change within a minute.");
    } catch (error) {
      setStatus(errorText(error), true);
      return;
    } finally {
      setBusy(false);
    }
    await refresh();
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    byId("anchorsSaveBtn")?.addEventListener("click", save);
    byId("anchorsRefreshBtn")?.addEventListener("click", refresh);
  }

  function mount() {
    if (!root.firebase?.functions) return;
    bindOnce();
    refresh();
  }

  root.FLOQRMasterTranslateAnchors = {mount, refresh};
})(window);
