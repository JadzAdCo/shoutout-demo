/* Master Admin → Legal & Retention → Age Reviews (s3.5.079; ADR docs/adr/0034-age-review.md).
   Patrons the age check blocked can ask FLOQR to review their age. FLOQR verifies the patron outside the app; here a
   Master Admin resets the age (the patron confirms again) or declines. Callables: functions/age-review-functions.js.
   Reasons are asked on every action (reason-prompt-on-save.mdc); never type an ID number or document into a reason. */
(function (root) {
  "use strict";

  let bound = false;
  let busy = false;
  let rows = [];

  const byId = id => document.getElementById(id);
  const call = (name, data) => root.firebase.app().functions("us-central1").httpsCallable(name)(data || {}).then(r => r.data);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
  const when = ms => (ms ? new Date(ms).toLocaleString() : "");

  function setStatus(message, isError) {
    const el = byId("ageReviewsStatus");
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", Boolean(isError));
  }

  function errorText(error) {
    const code = String(error?.code || "");
    if (code.includes("permission-denied")) return "Permission denied. Sign in as Master Admin.";
    if (code.includes("not-found") && !String(error?.message || "").includes("patron")) return "The age review service isn't deployed yet. It goes live with this release.";
    if (String(error?.message || "").includes("no_age_on_record")) return "This patron has no age on record, so there is nothing to reset.";
    return error?.message || String(error);
  }

  function ageText(r) {
    if (!r.ageBand) return "none";
    if (r.ageBand === "under18") return "under minimum age";
    return r.ageYears == null ? "18 or older" : `${r.ageYears} or older`;
  }

  function render() {
    const host = byId("ageReviewsTable");
    if (!host) return;
    if (!rows.length) { host.innerHTML = ""; return; }
    host.innerHTML = `<table class="data-table"><thead><tr><th>Patron</th><th>Country</th><th>Age on record</th><th>Review</th><th></th></tr></thead><tbody>${
      rows.map((r, i) => {
        const st = r.review?.status || "none";
        const last = (r.review?.history || []).slice(-1)[0];
        return `<tr><td>${esc(r.name || "(no name)")}<br/><span class="small">${esc(r.email)}</span></td><td>${esc(r.country)}</td><td>${esc(ageText(r))}</td>` +
          `<td>${esc(st)}${r.review?.requestedAtMs ? `<br/><span class="small">asked ${esc(when(r.review.requestedAtMs))}</span>` : ""}${last && last.action !== "requested" ? `<br/><span class="small">${esc(last.action)}: ${esc(last.reason)}</span>` : ""}</td>` +
          `<td><button type="button" data-age-reset="${i}"${busy || !r.ageBand ? " disabled" : ""}>Reset age</button> ` +
          `<button type="button" data-age-decline="${i}"${busy || st !== "pending" ? " disabled" : ""}>Decline</button></td></tr>`;
      }).join("")
    }</tbody></table>`;
  }

  async function load(lookup) {
    setStatus("Loading…");
    try {
      const out = await call("listAgeReviews", {lookup: lookup || ""});
      rows = out.rows || [];
      render();
      setStatus(out.note || (lookup ? `${rows.length} found` : `${rows.length} pending request${rows.length === 1 ? "" : "s"}`));
    } catch (error) {
      setStatus(errorText(error), true);
    }
  }

  async function act(index, action) {
    const r = rows[index];
    if (!r || !root.FLOQRReasonPrompt) { setStatus("The reason prompt did not load. Reload the page and try again.", true); return; }
    let verified = false;
    if (action === "reset") {
      verified = root.confirm(`Has FLOQR verified ${r.name || "this patron"} (${r.email || r.uid})?\n\nThe patron will be asked to confirm their age again. Their age on record is cleared.`);
      if (!verified) { setStatus("Cancelled. Nothing changed."); return; }
    }
    const summary = action === "reset" ? `Reset the age of ${r.email || r.uid}. Say how FLOQR verified them (never an ID number).` : `Decline the age review of ${r.email || r.uid}`;
    const reason = await root.FLOQRReasonPrompt.ask({summary, minLength: 8});
    if (reason === null) { setStatus("Cancelled. Nothing changed."); return; }
    busy = true; render();
    try {
      await call(action === "reset" ? "resetPatronAge" : "declineAgeReview", {uid: r.uid, reason, verified});
      setStatus(action === "reset" ? "Age reset. The patron will be asked to confirm again." : "Request declined.");
      await load(byId("ageReviewsLookup")?.value.trim() || "");
    } catch (error) {
      setStatus(errorText(error), true);
    } finally {
      busy = false; render();
    }
  }

  function bindOnce() {
    if (bound) return;
    bound = true;
    byId("ageReviewsFindBtn")?.addEventListener("click", () => load(byId("ageReviewsLookup")?.value.trim() || ""));
    byId("ageReviewsLookup")?.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); load(e.target.value.trim()); } });
    byId("ageReviewsTable")?.addEventListener("click", event => {
      const reset = event.target.closest("[data-age-reset]");
      const decline = event.target.closest("[data-age-decline]");
      if (reset) act(Number(reset.dataset.ageReset), "reset");
      else if (decline) act(Number(decline.dataset.ageDecline), "declined");
    });
  }

  function mount() {
    if (!root.firebase?.functions) return;
    bindOnce();
    load("");
  }

  root.FLOQRMasterAgeReviews = {mount, load};
})(window);
