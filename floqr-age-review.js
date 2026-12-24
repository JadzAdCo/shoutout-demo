/* Age review request (s3.5.079; ADR docs/adr/0034-age-review.md).
   A patron the age check blocked can ask FLOQR to review their age. FLOQR verifies them outside the app and a
   Master Admin resets the age (Master Admin → Legal & Retention → Age Reviews). Shared by the age gate and My Profile. */
(function (global) {
  "use strict";

  function t(key, fallback, vars) {
    const s = global.FLOQRI18n?.t ? global.FLOQRI18n.t(key, vars) : "";
    const out = s && s !== key ? s : fallback;
    return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? m : String(vars[k]))) : out;
  }

  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
  const fn = name => global.firebase.app().functions("us-central1").httpsCallable(name);

  /** What to show for the patron's review state ({status, atMs} or null): pure, so it can be tested. */
  function plan(review) {
    const status = review && review.status;
    if (status === "pending") return {note: "pending", canAsk: false};
    if (status === "declined") return {note: "declined", canAsk: true};
    return {note: "", canAsk: true};
  }

  function noteText(note) {
    if (note === "pending") return t("ageReview.pending", "Your request was sent. FLOQR will review your age and let you know.");
    if (note === "declined") return t("ageReview.declined", "FLOQR reviewed your request and could not change your age.");
    return "";
  }

  /** Paints the request block into `host`. `onChange` runs after a request was sent. */
  function paint(host, review, onChange) {
    const p = plan(review);
    host.innerHTML = `<p class="field-hint floqr-age-review-note" role="status" aria-live="polite">${esc(noteText(p.note))}</p>` +
      (p.canAsk ? `<button type="button" class="buttonlike floqr-age-review-ask">${esc(t("ageReview.ask", "Ask FLOQR to review my age"))}</button>` : "");
    const btn = host.querySelector(".floqr-age-review-ask");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      const note = host.querySelector(".floqr-age-review-note");
      try {
        await fn("requestAgeReview")({});
        paint(host, {status: "pending"}, onChange);
        if (onChange) onChange();
      } catch (err) {
        const m = String(err?.message || "");
        note.textContent = m.includes("declined_recently")
          ? t("ageReview.tooSoon", "FLOQR reviewed your request recently. Please try again tomorrow.")
          : t("ageReview.error", "We could not send your request. Try again.");
        btn.disabled = false;
      }
    });
  }

  global.FLOQRAgeReview = {plan, paint, noteText};
})(window);
