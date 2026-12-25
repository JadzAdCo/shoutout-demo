/* Master Admin → Legal & Retention → Data Retention.
   Sets privacySettings/retention (receipt period, confirmedBy/confirmedAt, counsel review) and switches on
   the Firestore TTL policies, through Master Admin callables (functions/retention-settings-functions.js).
   Counsel review is a "Review later" flag, never a blocker (owner decision, 12 Dec 2026).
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

  function setStatus(message, isError) {
    const el = byId("retentionStatus");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    if (code.includes("not-found") || code.includes("internal") && /not found/i.test(error?.message || "")) {
      return "The retention service isn't deployed yet. It goes live with this release.";
    }
    return error?.message || String(error);
  }

  function setBusy(value) {
    busy = value;
    ["retentionSaveBtn", "retentionTtlBtn", "retentionRefreshBtn"].forEach(id => { const el = byId(id); if (el) el.disabled = value; });
  }

  const SOURCE_LABEL = {firestore: "set here", env: "server setting", default: "built-in default"};
  const TTL_LABEL = {ACTIVE: "On", CREATING: "Turning on…", NEEDS_REPAIR: "Needs repair", OFF: "Off", UNKNOWN: "Couldn't check"};

  /** s3.5.002: one plain status for automatic deletion, read live from Firestore each time the page loads. */
  function ttlHeadline(s) {
    const total = Number(s.ttlTotal) || 0;
    const off = s.ttlOff || [];
    const creating = s.ttlTurningOn || [];
    const unknown = s.ttlUnknown || [];
    const list = groups => groups.map(esc).join(", ");
    if (!total) return {text: "—", needsButton: false, tone: ""};
    if (off.length) {
      return {text: `On for ${esc(s.ttlActive)} of ${total}. Off: ${list(off)}. Use Turn on below.`, needsButton: true, tone: "is-error"};
    }
    if (unknown.length) {
      return {text: `On for ${esc(s.ttlActive)} of ${total}. Couldn't check: ${list(unknown)}. Refresh to try again.`, needsButton: false, tone: "is-error"};
    }
    if (creating.length) {
      return {text: `Switched on. Firestore is finishing ${creating.length} (${list(creating)}); this takes minutes to hours. Nothing to do.`, needsButton: false, tone: ""};
    }
    return {text: `On for all ${total} collections. Nothing to do.`, needsButton: false, tone: "is-ok"};
  }

  /** s3.5.096: a status, not a switch. The server decides whether an EU AI endpoint is live. */
  function euAiText(eu) {
    if (!eu) return "—";
    if (eu.ready) return "On: these calls run on an EU AI endpoint.";
    if (eu.endpointLive) return "Off: an EU AI endpoint is live, but the switch is not set.";
    return `Locked: no EU AI endpoint is live yet.${eu.switchSet ? " The database switch is set and is being ignored." : ""}`;
  }

  function render() {
    const s = state?.summary || {};
    const ttlNow = ttlHeadline(s);
    const doc = state?.doc || {};
    byId("retentionSummary").innerHTML = `<div class="report-table">
      <div><span>Receipt retention in force</span><strong>${esc(s.receiptRetentionYears)} years (${esc(SOURCE_LABEL[s.source] || s.source || "—")})</strong></div>
      <div><span>Passes deleted</span><strong>${esc(s.passKeepDays)} days after they expire</strong></div>
      <div><span>AI for EU and UK patrons' details</span><strong data-eu-ai>${euAiText(state?.euAi)}</strong></div>
      <div><span>Approved</span><strong>${s.confirmed ? `Yes — ${esc(doc.confirmedBy)} on ${esc(doc.confirmedAt)}` : "Not yet"}</strong></div>
      <div><span>Counsel review</span><strong>${s.counselReview === "done" ? "Reviewed" : "Review later (not blocking)"}</strong></div>
      <div><span>Automatic deletion</span><strong class="${ttlNow.tone}" data-ttl-headline>${ttlNow.text}</strong></div>
    </div>${(s.warnings || []).map(w => `<p class="status is-error">${esc(w)}</p>`).join("")}`;
    const ttlBtn = byId("retentionTtlBtn");
    if (ttlBtn) {
      // Only offered when a collection is actually off; the label says how many.
      ttlBtn.hidden = !ttlNow.needsButton;
      ttlBtn.textContent = ttlNow.needsButton ? `Turn on for ${(s.ttlOff || []).length} collection${(s.ttlOff || []).length === 1 ? "" : "s"}` : "Turn on automatic deletion";
    }
    byId("retentionYears").value = doc.receiptRetentionYears ?? s.receiptRetentionYears ?? s.defaultYears ?? 7;
    byId("retentionPassDays").value = s.passKeepDays ?? 30;
    byId("retentionConfirmedBy").value = doc.confirmedBy || root.firebase.auth().currentUser?.displayName || "";
    byId("retentionConfirmedAt").value = doc.confirmedAt || new Date().toISOString().slice(0, 10);
    byId("retentionCounselReview").value = doc.counselReview === "done" ? "done" : "later";
    byId("retentionNote").value = doc.note || "";
    const ttl = state?.ttl || [];
    byId("retentionTtl").innerHTML = ttl.length ? `<table><thead><tr><th>Collection</th><th>What is deleted</th><th>When</th><th>State</th></tr></thead><tbody>${
      ttl.map(row => `<tr><td><code>${esc(row.group)}</code></td><td>${esc(row.what)}</td><td>${esc(row.period)}</td><td>${esc(TTL_LABEL[row.state] || row.state)}${row.error ? ` <span class="sub small">${esc(row.error)}</span>` : ""}</td></tr>`).join("")
    }</tbody></table>` : "";
    const hist = state?.history || [];
    byId("retentionHistory").innerHTML = hist.length ? `<table><thead><tr><th>When</th><th>Change</th><th>Reason</th></tr></thead><tbody>${
      hist.map(h => {
        const when = h.at ? new Date(h.at).toLocaleString() : "—";
        const what = h.action === "enableTtl"
          ? `Automatic deletion switched on (${(h.results || []).filter(r => r.ok).length}/${(h.results || []).length} ok)`
          : `Receipts ${esc(h.before?.receiptRetentionYears ?? "—")} → ${esc(h.after?.receiptRetentionYears)} years; passes ${esc(h.before?.passKeepDays ?? "—")} → ${esc(h.after?.passKeepDays ?? "—")} days; approved by ${esc(h.after?.confirmedBy)} on ${esc(h.after?.confirmedAt)}; counsel ${h.after?.counselReview === "done" ? "reviewed" : "review later"}`;
        return `<tr><td>${esc(when)}</td><td>${what}</td><td>${esc(h.reason)}</td></tr>`;
      }).join("")
    }</tbody></table>` : `<p class="sub small">No changes yet.</p>`;
  }

  async function refresh() {
    if (busy) return;
    setBusy(true);
    setStatus("Loading…");
    try {
      state = await call("getRetentionSettings");
      render();
      setStatus("");
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      setBusy(false);
    }
  }

  function readForm() {
    return {
      receiptRetentionYears: Number(byId("retentionYears").value),
      passKeepDays: Number(byId("retentionPassDays").value),
      confirmedBy: String(byId("retentionConfirmedBy").value || "").trim(),
      confirmedAt: String(byId("retentionConfirmedAt").value || "").trim(),
      counselReview: byId("retentionCounselReview").value,
      note: String(byId("retentionNote").value || "").trim()
    };
  }

  function unchanged(form) {
    const doc = state?.doc;
    if (!doc) return false;
    return Number(doc.receiptRetentionYears) === form.receiptRetentionYears
      && Number(state?.summary?.passKeepDays) === form.passKeepDays
      && String(doc.confirmedBy || "") === form.confirmedBy
      && String(doc.confirmedAt || "") === form.confirmedAt
      && String(doc.counselReview || "later") === form.counselReview
      && String(doc.note || "") === form.note;
  }

  async function save() {
    const form = readForm();
    const min = state?.limits?.min ?? 1;
    const max = state?.limits?.max ?? 15;
    if (!Number.isFinite(form.receiptRetentionYears) || form.receiptRetentionYears < min || form.receiptRetentionYears > max) {
      setStatus(`Receipt retention must be ${min}–${max} years.`, true);
      return;
    }
    if (!Number.isInteger(form.passKeepDays) || form.passKeepDays < 7 || form.passKeepDays > 365) {
      setStatus("Delete passes after must be 7–365 days.", true);
      return;
    }
    if (unchanged(form)) { setStatus("Nothing changed."); return; }
    if (!root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    const shorter = form.passKeepDays < Number(state?.summary?.passKeepDays);
    const reason = await root.FLOQRReasonPrompt.ask({summary: `Data retention: receipts ${form.receiptRetentionYears} years, passes ${form.passKeepDays} days${shorter ? " (passes already past that are deleted within about a day)" : ""}, approved by ${form.confirmedBy || "you"}`, minLength: 8});
    if (reason === null) { setStatus("Cancelled — nothing was saved."); return; }
    setBusy(true);
    try {
      await call("saveRetentionSettings", {...form, reason});
      setStatus("Saved.");
    } catch (error) {
      setStatus(errorText(error), true);
      return;
    } finally {
      setBusy(false);
    }
    await refresh();
  }

  async function enableTtl() {
    if (!root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    const reason = await root.FLOQRReasonPrompt.ask({summary: "Turn on automatic deletion (Firestore TTL on expireAt) for the collections listed", minLength: 8});
    if (reason === null) { setStatus("Cancelled — nothing changed."); return; }
    setBusy(true);
    try {
      const out = await call("enableRetentionTtl", {reason});
      const failed = (out.results || []).filter(r => !r.ok);
      setStatus(failed.length
        ? `Turned on ${out.results.length - failed.length} of ${out.results.length}. Failed: ${failed.map(f => `${f.group} (${f.error})`).join("; ")}`
        : "Requested. Firestore takes from a few minutes to a few hours to finish; the table shows the state.", Boolean(failed.length));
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
    byId("retentionSaveBtn")?.addEventListener("click", save);
    byId("retentionTtlBtn")?.addEventListener("click", enableTtl);
    byId("retentionRefreshBtn")?.addEventListener("click", refresh);
  }

  function mount() {
    if (!root.firebase?.functions) return;
    bindOnce();
    refresh();
  }

  root.FLOQRMasterDataRetention = {mount, refresh};
})(window);
