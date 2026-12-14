/* s3.4.015 — FLOQR door pass status chip (owner, Dec 10).
   Unused = Green · Used = SkyBlue · Revoked = Red · Expired = Purple.
   Server sends pass.lifecycle {state}; older rows fall back to status + night (same rule as functions/passes-core.js). */
(function (root) {
  "use strict";
  if (root.FLOQRPassStatus) return;

  const STATES = {
    unused: {key: "pass.state.unused", label: "Unused", color: "#1fbf5b"},
    used: {key: "pass.state.used", label: "Used", color: "#4fc3f7"},
    revoked: {key: "pass.state.revoked", label: "Revoked", color: "#e53935"},
    expired: {key: "pass.state.expired", label: "Expired", color: "#8e44ad"}
  };
  // Revoked passes say why (owner, Dec 11): both are Red.
  const VOID_REASONS = {
    revoked: {key: "pass.state.revoked", label: "Revoked"},
    cancelledRefunded: {key: "pass.state.cancelledRefunded", label: "Cancelled and Refunded"}
  };
  const NIGHT_GRACE_MS = 34 * 3600 * 1000;

  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"}[c]));

  function t(key, fallback) {
    try {
      const out = root.FLOQRI18n?.t?.(key);
      if (out && out !== key) return out;
    } catch (_) {}
    return fallback;
  }

  function expiresAtMs(row) {
    const fixed = Number(row?.expiresAtMs || row?.lifecycle?.expiresAtMs || 0);
    if (fixed > 0) return fixed;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(row?.night || "").trim());
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) + NIGHT_GRACE_MS : 0;
  }

  /** "unused" | "used" | "revoked" | "expired" */
  function stateOf(row, nowMs) {
    const r = row && typeof row === "object" ? row : {};
    const fromServer = String(r.lifecycle?.state || r.state || "");
    if (STATES[fromServer]) return fromServer;
    const status = String(r.status || "");
    if (status === "void" || status === "revoked") return "revoked";
    if (status === "checkedIn") return "used";
    if (status === "expired") return "expired";
    const exp = expiresAtMs(r);
    if (exp && (nowMs == null ? Date.now() : nowMs) > exp) return "expired";
    return "unused";
  }

  /** "revoked" | "cancelledRefunded" for a revoked pass, "" otherwise. */
  function reasonOf(row, nowMs) {
    if (stateOf(row, nowMs) !== "revoked") return "";
    const r = row && typeof row === "object" ? row : {};
    const reason = String(r.lifecycle?.reason || r.voidReason || "");
    return VOID_REASONS[reason] ? reason : "revoked";
  }

  function label(state, reason) {
    if (state === "revoked" && VOID_REASONS[reason]) return t(VOID_REASONS[reason].key, VOID_REASONS[reason].label);
    const s = STATES[state] || STATES.unused;
    return t(s.key, s.label);
  }

  function chip(row, nowMs) {
    const state = stateOf(row, nowMs);
    const reason = reasonOf(row, nowMs);
    const why = reason ? ` data-pass-reason="${reason}"` : "";
    return `<span class="floqr-pass-chip is-${state}" data-pass-state="${state}"${why}>${esc(label(state, reason))}</span>`;
  }

  root.FLOQRPassStatus = {STATES, VOID_REASONS, stateOf, reasonOf, label, chip, expiresAtMs};
})(typeof window !== "undefined" ? window : this);
