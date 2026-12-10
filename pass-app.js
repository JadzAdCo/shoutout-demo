/* Public door pass viewer — pass.html?t=<token> */
(function () {
  "use strict";

  function qs(name) {
    try { return new URL(location.href).searchParams.get(name) || ""; }
    catch (_) { return ""; }
  }

  function byId(id) { return document.getElementById(id); }

  async function boot() {
    const token = String(qs("t") || qs("token") || "").trim();
    const title = byId("passTitle");
    const meta = byId("passMeta");
    const status = byId("passStatus");
    const tokenEl = byId("passToken");
    const qrHost = byId("passQr");

    if (!token) {
      if (meta) meta.textContent = "Missing pass token. Open your pass from My Profile.";
      if (status) status.textContent = "No token in URL.";
      return;
    }

    if (tokenEl) tokenEl.textContent = token;
    try {
      window.FLOQRQr?.render?.(qrHost, token, {size: 200});
    } catch (_) { /* ignore */ }

    try {
      if (!firebase.apps.length && window.firebaseConfig) firebase.initializeApp(window.firebaseConfig);
      const call = firebase.app().functions("us-central1").httpsCallable("resolvePassToken");
      const res = await call({token});
      const row = res.data || {};
      if (title) title.textContent = row.venueName || "Door pass";
      // s3.4.015: Unused (Green) / Used (SkyBlue) / Revoked (Red) / Expired (Purple).
      const passStatus = window.FLOQRPassStatus;
      const state = passStatus ? passStatus.stateOf(row) : "unused";
      const chip = byId("passChip");
      if (chip && passStatus) chip.innerHTML = passStatus.chip(row);
      if (meta) {
        const party = Number(row.partySize) > 0 ? `Party of ${Number(row.partySize)}` : "";
        const bits = [row.night, row.label, party].filter(Boolean);
        meta.textContent = bits.join(" · ") || "Show this QR at the door with ID 21+.";
      }
      const owner = byId("passOwner");
      if (owner) {
        const lines = [];
        if (row.ownerName) lines.push(`Table owner: ${row.ownerName}`);
        if (row.guestName && row.guestName !== row.ownerName) lines.push(`Guest: ${row.guestName}`);
        owner.textContent = lines.join(" · ");
      }
      const dead = state === "revoked" || state === "expired";
      if (qrHost) qrHost.classList.toggle("is-dead", dead);
      if (status) {
        status.textContent = state === "revoked"
          ? "This pass was revoked. Ask the table owner or the venue for a new one."
          : (state === "expired" ? "This pass has expired." : (state === "used" ? "Already checked in at the door." : "Show this QR at the door with ID 21+."));
      }
    } catch (err) {
      if (meta) meta.textContent = "Show this QR at the door with ID 21+.";
      if (status) status.textContent = err?.message || "Could not load pass details.";
    }

    try { window.FLOQRNav?.applyGlobalBack?.("floqrGlobalBack"); } catch (_) {}
    try { window.FLOQRNav?.bindHomeLogos?.(); } catch (_) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
