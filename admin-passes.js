/* FLOQR Club Admin — Passes (QR door) issue / list / check-in. */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const t = (key, fallback) => {
    try {
      return window.FLOQRI18n?.t?.(key) || fallback || key;
    } catch (_) {
      return fallback || key;
    }
  };
  const esc = value => String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  function callable(name) {
    return firebase.app().functions("us-central1").httpsCallable(name);
  }

  function localYmd(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function fillNights(selectEl) {
    if (!selectEl || selectEl.options.length) return;
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(today.getTime() + i * 86400000);
      const opt = document.createElement("option");
      opt.value = localYmd(d);
      opt.textContent = d.toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"});
      selectEl.appendChild(opt);
    }
  }

  function setStatus(msg) {
    const el = byId("passesAdminStatus");
    if (el) el.textContent = msg || "";
  }

  function locationId() {
    const fromAdmin = window.FLOQRAdmin?.getLocationId?.()
      || window.FLOQRAdmin?.locationId
      || "";
    return String(fromAdmin || new URLSearchParams(location.search).get("location") || "").trim();
  }

  /* s3.5.080 (ADR 0034): ticket transfers are on unless the venue turns them off. */
  function showTransfers(res) {
    const venue = byId("passesAdminTransfers");
    const date = byId("passesAdminTransfersDate");
    if (!venue || !date) return;
    venue.checked = !res.off;
    date.checked = !res.off && !res.nightOff;
    venue.disabled = false;
    date.disabled = res.off === true;
    const price = byId("passesAdminDoorPrice");
    if (price) {
      price.value = ((Number(res.doorPriceCents) || 0) / 100).toFixed(2);
      price.disabled = false;
    }
  }

  async function transferSettings(change) {
    const clubLocationId = locationId();
    if (!clubLocationId || !byId("passesAdminTransfers")) return;
    const night = byId("passesAdminNight")?.value || "";
    try {
      const res = await callable("passTransfer")({action: change ? "setSettings" : "settings", clubLocationId, night, ...change});
      showTransfers(res.data || {});
      if (change) setStatus(t("admin.passesTransferSaved", "Transfer setting saved."));
    } catch (err) {
      // Door staff and promoters cannot change it; leave the boxes greyed out.
      byId("passesAdminTransfers").disabled = true;
      byId("passesAdminTransfersDate").disabled = true;
      if (byId("passesAdminDoorPrice")) byId("passesAdminDoorPrice").disabled = true;
      if (change) setStatus(err?.message || String(err));
    }
  }

  async function refreshList() {
    const list = byId("passesAdminList");
    const clubLocationId = locationId();
    if (!list || !clubLocationId) return;
    const night = byId("passesAdminNight")?.value || "";
    setStatus(t("admin.passesLoading", "Loading passes…"));
    list.innerHTML = `<p class="sub">${esc(t("admin.passesLoading", "Loading passes…"))}</p>`;
    try {
      const res = await callable("listClubPasses")({clubLocationId, night: night || undefined});
      const rows = res.data?.passes || [];
      if (!rows.length) {
        list.innerHTML = `<p class="sub">${esc(t("admin.passesEmpty", "No passes for this night yet."))}</p>`;
        setStatus(t("admin.passesReady", "Ready."));
        return;
      }
      list.innerHTML = rows.map(r => {
        const id = esc(r.passId || r.id || "");
        const guest = esc(r.guestName || r.label || "Guest");
        const kind = esc(r.kind || "guestEntry");
        const nightLabel = esc(r.night || "—");
        // s3.4.015: Unused / Used / Revoked / Expired chip; Revoke while the pass is still unused.
        const passStatus = window.FLOQRPassStatus;
        const state = passStatus ? passStatus.stateOf(r) : "unused";
        const chip = passStatus ? passStatus.chip(r) : esc(r.status || "active");
        const owner = r.ownerName && r.ownerName !== r.guestName ? ` · ${esc(t("admin.passesOwner", "Table of"))} ${esc(r.ownerName)}` : "";
        const live = state === "unused";
        return `<div class="report-row" data-pass-id="${id}" data-pass-state="${esc(state)}">
          <strong>${guest}</strong>
          <span>${kind} · ${nightLabel}${owner} · ${chip}</span>
          <span class="button-row">
            ${state === "unused" || state === "used" ? `<button type="button" class="buttonlike" data-pass-reveal="${id}">${esc(t("admin.passesReveal", "Show QR"))}</button>` : ""}
            ${live ? `<button type="button" class="primary" data-pass-checkin="${id}">${esc(t("admin.passesCheckIn", "Check in"))}</button>` : ""}
            ${live ? `<button type="button" class="buttonlike danger" data-pass-revoke="${id}">${esc(t("admin.passesRevoke", "Revoke"))}</button>` : ""}
          </span>
          <div class="passes-admin-qr hidden" data-pass-qr="${id}"></div>
        </div>`;
      }).join("");
      list.querySelectorAll("[data-pass-reveal]").forEach(btn => {
        btn.addEventListener("click", () => revealPass(btn.getAttribute("data-pass-reveal")));
      });
      list.querySelectorAll("[data-pass-checkin]").forEach(btn => {
        btn.addEventListener("click", () => checkInPass(btn.getAttribute("data-pass-checkin")));
      });
      list.querySelectorAll("[data-pass-revoke]").forEach(btn => {
        btn.addEventListener("click", () => revokePass(btn.getAttribute("data-pass-revoke"), btn));
      });
      setStatus(t("admin.passesReady", "Ready."));
    } catch (err) {
      const msg = err?.message || String(err);
      list.innerHTML = `<p class="sub">${esc(msg)}</p>`;
      setStatus(msg);
    }
  }

  async function revealPass(passId) {
    if (!passId) return;
    setStatus(t("admin.passesRevealing", "Loading QR…"));
    try {
      const res = await callable("revealPass")({passId});
      const token = res.data?.passToken || "";
      const url = res.data?.passUrl || (token ? `./pass.html?t=${encodeURIComponent(token)}` : "");
      const safeId = String(passId).replace(/"/g, "");
      const host = document.querySelector(`[data-pass-qr="${safeId}"]`);
      if (host) {
        host.classList.remove("hidden");
        host.innerHTML = url
          ? `<p class="sub"><a href="${esc(url)}" target="_blank" rel="noopener">${esc(t("admin.passesOpenFull", "Open full pass"))}</a></p><div class="floqr-qr" data-qr-host></div>`
          : `<p class="sub">No token</p>`;
        const qrHost = host.querySelector("[data-qr-host]");
        if (qrHost && token && window.FLOQRQr?.render) {
          window.FLOQRQr.render(qrHost, token, {size: 160});
        }
      }
      setStatus(t("admin.passesReady", "Ready."));
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  }

  async function checkInPass(passId) {
    const clubLocationId = locationId();
    if (!passId || !clubLocationId) return;
    if (!byId("passesAdminId21")?.checked) {
      setStatus(t("admin.passesNeedId21", "Confirm ID 21+ before check-in."));
      return;
    }
    setStatus(t("admin.passesCheckingIn", "Checking in…"));
    try {
      await callable("checkInPass")({
        clubLocationId,
        passId,
        id21Checked: true
      });
      setStatus(t("admin.passesCheckedIn", "Checked in."));
      await refreshList();
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  }

  /** s3.4.015: revoke an unused pass (a table pass also revokes the guest passes sent from it). Two taps, no browser dialog. */
  async function revokePass(passId, btn) {
    if (!passId) return;
    if (btn && btn.getAttribute("data-confirm") !== "1") {
      btn.setAttribute("data-confirm", "1");
      btn.textContent = t("admin.passesRevokeConfirm", "Tap again to revoke");
      setTimeout(() => {
        if (btn.isConnected) {
          btn.removeAttribute("data-confirm");
          btn.textContent = t("admin.passesRevoke", "Revoke");
        }
      }, 4000);
      return;
    }
    setStatus(t("admin.passesRevoking", "Revoking pass…"));
    try {
      const res = await callable("revokePass")({passId, reason: "Club Admin revoke"});
      const kids = Number(res.data?.revokedGuestPasses || 0);
      setStatus(kids
        ? `${t("admin.passesRevoked", "Pass revoked.")} +${kids}`
        : t("admin.passesRevoked", "Pass revoked."));
      await refreshList();
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  }

  async function issuePass() {
    const clubLocationId = locationId();
    if (!clubLocationId) return;
    const guestName = byId("passesAdminGuestName")?.value?.trim() || "";
    const guestPhone = byId("passesAdminGuestPhone")?.value?.trim() || "";
    const guestEmail = byId("passesAdminGuestEmail")?.value?.trim() || "";
    const night = byId("passesAdminIssueNight")?.value || byId("passesAdminNight")?.value || localYmd();
    const kind = byId("passesAdminKind")?.value || "guestEntry";
    const label = byId("passesAdminLabel")?.value?.trim() || "";
    setStatus(t("admin.passesIssuing", "Issuing pass…"));
    try {
      const res = await callable("issuePass")({
        clubLocationId,
        kind,
        night,
        label,
        guestName,
        guestPhone,
        guestEmail
      });
      const token = res.data?.passToken || "";
      const url = res.data?.passUrl || (token ? `./pass.html?t=${encodeURIComponent(token)}` : "");
      const out = byId("passesAdminIssueResult");
      if (out) {
        out.innerHTML = url
          ? `<p class="sub">${esc(t("admin.passesIssued", "Pass issued."))} <a href="${esc(url)}" target="_blank" rel="noopener">${esc(t("admin.passesOpenFull", "Open full pass"))}</a></p>`
          : `<p class="sub">${esc(t("admin.passesIssued", "Pass issued."))}</p>`;
      }
      setStatus(t("admin.passesIssued", "Pass issued."));
      await refreshList();
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  }

  function bind() {
    if (bind._done || !byId("panelPasses")) return;
    bind._done = true;
    fillNights(byId("passesAdminNight"));
    fillNights(byId("passesAdminIssueNight"));
    byId("passesAdminRefresh")?.addEventListener("click", () => refreshList());
    byId("passesAdminNight")?.addEventListener("change", () => { refreshList(); transferSettings(); });
    byId("passesAdminTransfers")?.addEventListener("change", e => transferSettings({off: !e.target.checked}));
    byId("passesAdminTransfersDate")?.addEventListener("change", e => transferSettings({nightOff: !e.target.checked}));
    byId("passesAdminDoorPrice")?.addEventListener("change", e => transferSettings({doorPriceCents: Math.round((Number(e.target.value) || 0) * 100)}));
    byId("passesAdminIssue")?.addEventListener("click", () => issuePass());
    const door = byId("passesAdminDoorLink");
    if (door) {
      const loc = locationId();
      door.href = `./vip-door.html?location=${encodeURIComponent(loc)}`;
    }
  }

  function render() {
    if (!byId("panelPasses")) return;
    bind();
    refreshList();
    transferSettings();
  }

  window.FLOQRAdminPasses = {render, refreshList, bind};
})();
