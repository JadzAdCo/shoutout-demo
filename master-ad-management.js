/* Master Admin — Ad Management (approval queue, live campaigns, stats, SMS/WhatsApp intake, settings).
   Design notes: .cursor/rules/design-notes-ad-campaigns-business.mdc */
(function (root) {
  "use strict";

  const SCOPE = "entityManagement";
  const QUEUE_STATUSES = ["pending_approval", "awaiting_payment"];
  const LIVE_STATUSES = ["active", "paused"];
  const INTAKE_LIMIT = 100;
  const AUDIT_LIMIT = 50;
  const DAILY_DAYS = 14;
  const INTAKE_WEBHOOK = "https://us-central1-shoutoutdemo-5b402.cloudfunctions.net/adIntakeWebhook";

  const mounted = new Set();
  let unlockBound = false;

  function byId(id) {
    return document.getElementById(id);
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  }

  function db() {
    return root.firebase.firestore();
  }

  function isUnlocked() {
    return !!root.FLOQRSOS2FA?.isUnlocked?.(SCOPE);
  }

  async function call(name, data = {}) {
    const sessionId = root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || "";
    const result = await root.firebase.app().functions("us-central1").httpsCallable(name)({...data, sos2faSessionId: sessionId});
    return result?.data || {};
  }

  function errorText(error) {
    return String(error?.message || error || "Request failed.").replace(/^.*?:\s(?=[A-Z])/, "");
  }

  function formatWhen(ms) {
    const value = Number(ms || 0);
    return value ? new Date(value).toISOString().replace("T", " ").slice(0, 16) : "—";
  }

  function dateInput(ms) {
    const value = Number(ms || 0);
    return value ? new Date(value).toISOString().slice(0, 10) : "";
  }

  function money(cents, currency = "usd") {
    const value = Number(cents || 0) / 100;
    try {
      return new Intl.NumberFormat("en-US", {style: "currency", currency: String(currency || "usd").toUpperCase()}).format(value);
    } catch (_) {
      return `$${value.toFixed(2)}`;
    }
  }

  function ctr(impressions, clicks) {
    const i = Number(impressions || 0);
    return i ? `${((Number(clicks || 0) / i) * 100).toFixed(2)}%` : "—";
  }

  function setStatus(host, message, tone = "") {
    const el = host?.querySelector?.("[data-ad-status]");
    if (!el) return;
    el.textContent = message || "";
    el.dataset.tone = tone;
  }

  /* Confirmation next to the button that was pressed: the button stays greyed out for 3 seconds and a
   * "Saved" line stays beside it, so the result is visible without scrolling to the panel's status line. */
  const CONFIRM_MS = 3000;

  function busy(button, label) {
    if (!button) return () => {};
    const original = button.textContent;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    button.textContent = label;
    return () => { button.disabled = false; button.removeAttribute("aria-busy"); button.textContent = original; };
  }

  function confirmSaved(box, selector, message) {
    const button = box?.querySelector?.(selector);
    if (!button) return;
    button.disabled = true;
    const row = button.closest(".row") || button.parentElement;
    row.querySelectorAll("[data-saved-note]").forEach(el => el.remove());
    const note = root.document.createElement("p");
    note.className = "ad-saved-note";
    note.dataset.savedNote = "1";
    note.setAttribute("role", "status");
    note.setAttribute("aria-live", "polite");
    note.textContent = `✓ ${message}`;
    row.insertAdjacentElement("afterend", note);
    setTimeout(() => { button.disabled = false; }, CONFIRM_MS);
  }

  function askReason(label, min = 8) {
    const value = root.prompt(`${label}\n(at least ${min} characters, kept in the audit log)`) || "";
    if (value.trim().length < min) {
      if (value) root.alert(`Reason must be at least ${min} characters.`);
      return "";
    }
    return value.trim();
  }

  function lockedHtml() {
    return '<p class="sub small">Unlock Entity Management with SOS2FA to manage ads.</p>';
  }

  function creativeHtml(c) {
    if (c.videoUrl) {
      return `<video class="ad-mgmt-media" src="${esc(c.videoUrl)}" muted playsinline controls preload="metadata"></video>`;
    }
    const url = c.image || c.imageUrl || "";
    return url ? `<img class="ad-mgmt-media" src="${esc(url)}" alt="" loading="lazy">` : '<div class="ad-mgmt-media ad-mgmt-media-empty">No media</div>';
  }

  function demographicsText(c) {
    const d = c.demographics || {};
    const parts = [];
    if (d.ageMin || d.ageMax) parts.push(`Age ${d.ageMin || 18}–${d.ageMax || 99}`);
    if (Array.isArray(d.genders) && d.genders.length && !d.genders.includes("any")) parts.push(d.genders.join(", "));
    ["cities", "countries", "interests", "musicGenres"].forEach(key => {
      if (Array.isArray(d[key]) && d[key].length) parts.push(d[key].join(", "));
    });
    if (!parts.length && Array.isArray(c.targetTags) && c.targetTags.length) parts.push(c.targetTags.join(", "));
    return parts.join(" · ") || "Everyone (no targeting)";
  }

  function listToText(list) {
    return Array.isArray(list) ? list.join(", ") : "";
  }

  function textToList(value) {
    return String(value || "").split(",").map(v => v.trim()).filter(Boolean);
  }

  async function loadCampaigns(statuses) {
    const snap = await db().collection("spotAdCampaigns").where("status", "in", statuses).limit(200).get();
    return snap.docs.map(doc => ({id: doc.id, ...doc.data()}))
      .sort((a, b) => Number(b.updatedAtMs || b.createdAtMs || 0) - Number(a.updatedAtMs || a.createdAtMs || 0));
  }

  async function loadPrivate(ids) {
    const out = {};
    await Promise.all(ids.map(async id => {
      try {
        const snap = await db().collection("adCampaignPrivate").doc(id).get();
        if (snap.exists) out[id] = snap.data() || {};
      } catch (_) { /* contact block shows blank */ }
    }));
    return out;
  }

  async function loadStats(ids) {
    const out = {};
    await Promise.all(ids.map(async id => {
      try {
        const snap = await db().collection("adStats").doc(id).get();
        if (snap.exists) out[id] = snap.data() || {};
      } catch (_) { /* stats show zero */ }
    }));
    return out;
  }

  function editFormHtml(c) {
    const d = c.demographics || {};
    const genders = Array.isArray(d.genders) ? d.genders : ["any"];
    return `<details class="ad-mgmt-edit"><summary>Edit targeting &amp; dates</summary>
      <div class="ad-mgmt-grid">
        <label>Headline <input data-f="title" maxlength="80" value="${esc(c.title)}"></label>
        <label>Body <input data-f="body" maxlength="240" value="${esc(c.body)}"></label>
        <label>Link (https) <input data-f="sourceUrl" maxlength="600" value="${esc(c.sourceUrl)}"></label>
        <label>Min age <input data-f="ageMin" type="number" min="18" max="99" value="${esc(d.ageMin || 18)}"></label>
        <label>Max age <input data-f="ageMax" type="number" min="18" max="99" value="${esc(d.ageMax || 99)}"></label>
        <label>Gender <select data-f="gender">
          ${["any", "female", "male", "nonbinary"].map(g => `<option value="${g}"${genders[0] === g ? " selected" : ""}>${g}</option>`).join("")}
        </select></label>
        <label>Cities <input data-f="cities" value="${esc(listToText(d.cities))}"></label>
        <label>Countries <input data-f="countries" value="${esc(listToText(d.countries))}"></label>
        <label>Interests <input data-f="interests" value="${esc(listToText(d.interests))}"></label>
        <label>Music genres <input data-f="musicGenres" value="${esc(listToText(d.musicGenres))}"></label>
        <label>Audience notes <input data-f="notes" maxlength="400" value="${esc(d.notes || "")}"></label>
        <label>Start <input data-f="startDate" type="date" value="${esc(dateInput(c.startsAtMs || c.proposedStartsAtMs))}"></label>
        <label>End <input data-f="endDate" type="date" value="${esc(dateInput(c.endsAtMs || c.proposedEndsAtMs))}"></label>
      </div>
      <button type="button" class="secondary" data-act="save">Save changes</button>
    </details>`;
  }

  function readEdit(card) {
    const v = key => card.querySelector(`[data-f="${key}"]`)?.value ?? "";
    return {
      title: v("title"),
      body: v("body"),
      sourceUrl: v("sourceUrl").trim(),
      startDate: v("startDate"),
      endDate: v("endDate"),
      demographics: {
        ageMin: Number(v("ageMin")) || 18,
        ageMax: Number(v("ageMax")) || 99,
        genders: [v("gender") || "any"],
        cities: textToList(v("cities")),
        countries: textToList(v("countries")),
        interests: textToList(v("interests")),
        musicGenres: textToList(v("musicGenres")),
        notes: v("notes")
      }
    };
  }

  function campaignCardHtml(c, priv, stats, mode) {
    const paid = ["paid", "invoiced", "waived"].includes(c.paymentStatus);
    const contact = [priv?.contactName, priv?.contactEmail, priv?.contactPhone ? `${priv.contactChannel || "phone"} ${priv.contactPhone}` : ""].filter(Boolean).join(" · ");
    const actions = mode === "queue"
      ? `${c.status === "pending_approval" && paid ? '<button type="button" data-act="approve">Approve &amp; schedule</button>' : ""}
         ${!paid ? '<button type="button" class="secondary" data-act="waive">Approve without payment…</button>' : ""}
         ${c.paymentMode === "invoice" && c.paymentStatus !== "paid" ? '<button type="button" class="secondary" data-act="invoicePaid">Mark invoice paid…</button>' : ""}
         <button type="button" class="danger" data-act="reject">Reject…</button>`
      : `${c.status === "active" ? '<button type="button" class="secondary" data-act="pause">Pause…</button>' : '<button type="button" data-act="resume">Resume…</button>'}
         <button type="button" class="danger" data-act="end">End now…</button>
         <button type="button" class="secondary" data-act="resetStats">Clear stats…</button>`;
    return `<article class="ad-mgmt-card card" data-campaign="${esc(c.id)}">
      <div class="ad-mgmt-row">
        ${creativeHtml(c)}
        <div class="ad-mgmt-info">
          <h4>${esc(c.title || "Untitled ad")}</h4>
          <p class="small">${esc(c.body || "")}</p>
          <p class="small"><strong>Status:</strong> ${esc(c.status)} · <strong>Payment:</strong> ${esc(c.paymentStatus || "unpaid")} (${esc(c.paymentMode || "—")}) · ${esc(money(c.priceCents))}${c.invoiceNumber ? ` · <a href="./ad-invoice.html?n=${encodeURIComponent(c.invoiceNumber)}" target="_blank" rel="noopener">${esc(c.invoiceNumber)}</a>` : ""}</p>
          <p class="small"><strong>Posted by:</strong> ${esc(c.posterLabel || c.advertiser || "—")} (${esc(c.posterType || "—")}) · <strong>Source:</strong> ${esc(c.source || "portal")}${c.intakeChannel ? ` via ${esc(c.intakeChannel)}` : ""}</p>
          <p class="small"><strong>Placement:</strong> ${esc(c.placementType || "inline")} · ${esc(c.runDays || "—")} days · ${esc(formatWhen(c.startsAtMs || c.proposedStartsAtMs))} → ${esc(formatWhen(c.endsAtMs || c.proposedEndsAtMs))}</p>
          <p class="small"><strong>Audience:</strong> ${esc(demographicsText(c))}</p>
          ${contact ? `<p class="small"><strong>Contact (private):</strong> ${esc(contact)}</p>` : ""}
          ${c.sourceUrl ? `<p class="small"><strong>Link:</strong> <a href="${esc(c.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(c.sourceUrl)}</a></p>` : ""}
          ${mode === "live" ? `<p class="small"><strong>Measured:</strong> ${Number(stats?.impressions || 0)} impressions · ${Number(stats?.clicks || 0)} clicks · CTR ${ctr(stats?.impressions, stats?.clicks)}</p>` : ""}
        </div>
      </div>
      ${editFormHtml(c)}
      <div class="row ad-mgmt-actions">${actions}</div>
    </article>`;
  }

  async function runAction(host, card, act, campaign, reload) {
    const campaignId = campaign.id;
    try {
      if (act === "approve") {
        const edit = readEdit(card);
        await call("approveAdCampaign", {campaignId, startDate: edit.startDate, endDate: edit.endDate});
        setStatus(host, `Approved “${campaign.title}”. It is now live in rotation.`, "ok");
      } else if (act === "waive") {
        const reason = askReason("Why is this ad approved without payment?");
        if (!reason) return;
        const edit = readEdit(card);
        await call("approveAdCampaign", {campaignId, waivePayment: true, reason, startDate: edit.startDate, endDate: edit.endDate});
        setStatus(host, `Approved “${campaign.title}” with payment waived.`, "ok");
      } else if (act === "invoicePaid") {
        const reference = (root.prompt("Payment reference (check number, wire id…)") || "").trim();
        if (reference.length < 3) return;
        await call("markAdInvoicePaid", {campaignId, reference});
        setStatus(host, "Invoice marked paid. Approve it to put it live.", "ok");
      } else if (act === "reject") {
        const reason = askReason("Why is this ad rejected? The poster sees this reason.");
        if (!reason) return;
        const refund = campaign.paymentStatus === "paid" && !campaign.noRefund ? root.confirm("This ad was bought when rejected ads were still refunded. Refund the card payment through Stripe?") : false;
        const res = await call("rejectAdCampaign", {campaignId, reason, refund});
        setStatus(host, res?.refund?.status === "no-refund" ? "Rejected. No refund; any subscription is stopped." : `Rejected. Refund: ${res?.refund?.status || "not applicable"}.`, "ok");
      } else if (["pause", "resume", "end"].includes(act)) {
        const reason = askReason(`Reason to ${act} this ad`);
        if (!reason) return;
        await call("setAdCampaignState", {campaignId, state: act, reason});
        setStatus(host, `Ad ${act === "end" ? "ended" : act + "d"}.`, "ok");
      } else if (act === "resetStats") {
        const reason = askReason("Why clear this ad's impressions and clicks?");
        if (!reason || !root.confirm(`Clear all measured stats for “${campaign.title}”? This cannot be undone.`)) return;
        const res = await call("resetAdStats", {campaignId, reason});
        setStatus(host, `Cleared ${res.deleted || 0} stat records.`, "ok");
      } else if (act === "save") {
        const edit = readEdit(card);
        await call("updateAdCampaign", {campaignId, patch: edit, reason: "Master Admin edit"});
        setStatus(host, "Saved.", "ok");
      }
      await reload();
    } catch (error) {
      setStatus(host, errorText(error), "error");
    }
  }

  function bindCards(host, list, campaigns, reload) {
    list.querySelectorAll("[data-campaign]").forEach(card => {
      const campaign = campaigns.find(c => c.id === card.dataset.campaign);
      card.querySelectorAll("[data-act]").forEach(btn => {
        btn.addEventListener("click", async () => {
          btn.disabled = true;
          await runAction(host, card, btn.dataset.act, campaign, reload);
          btn.disabled = false;
        });
      });
    });
  }

  async function renderCampaignList(host, statuses, mode) {
    const list = host.querySelector("[data-ad-list]");
    if (!list) return;
    list.innerHTML = '<p class="sub small">Loading…</p>';
    try {
      const campaigns = await loadCampaigns(statuses);
      const ids = campaigns.map(c => c.id);
      const [priv, stats] = await Promise.all([loadPrivate(ids), mode === "live" ? loadStats(ids) : Promise.resolve({})]);
      if (!campaigns.length) {
        list.innerHTML = `<p class="sub small">${mode === "queue" ? "Nothing waiting. Paid ads appear here for approval." : "No live or paused ads."}</p>`;
        return;
      }
      list.innerHTML = campaigns.map(c => campaignCardHtml(c, priv[c.id], stats[c.id], mode)).join("");
      bindCards(host, list, campaigns, () => renderCampaignList(host, statuses, mode));
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load ads: ${esc(errorText(error))}</p>`;
    }
  }

  function shell(host, toolbarHtml) {
    host.innerHTML = `<div class="row ad-mgmt-toolbar">${toolbarHtml}</div>
      <p class="sub small" data-ad-status role="status" aria-live="polite"></p>
      <div data-ad-list></div>`;
  }

  function mountQueue(host) {
    shell(host, '<button type="button" class="secondary" data-refresh>Refresh</button>');
    host.querySelector("[data-refresh]").addEventListener("click", () => renderCampaignList(host, QUEUE_STATUSES, "queue"));
    return renderCampaignList(host, QUEUE_STATUSES, "queue");
  }

  function mountLive(host) {
    shell(host, '<button type="button" class="secondary" data-refresh>Refresh</button>');
    host.querySelector("[data-refresh]").addEventListener("click", () => renderCampaignList(host, LIVE_STATUSES, "live"));
    return renderCampaignList(host, LIVE_STATUSES, "live");
  }

  async function loadAllStats() {
    const snap = await db().collection("adStats").limit(500).get();
    return snap.docs.map(doc => ({id: doc.id, ...doc.data()}));
  }

  async function campaignTitles(ids) {
    const out = {};
    await Promise.all(ids.map(async id => {
      try {
        const snap = await db().collection("spotAdCampaigns").doc(id).get();
        if (snap.exists) out[id] = snap.data()?.title || id;
      } catch (_) { /* fall back to id */ }
    }));
    return out;
  }

  function packagedTitle(id) {
    const row = (root.FLOQRAdCampaigns?.campaigns?.() || []).find(c => c.id === id);
    return row ? `${row.title} (packaged demo)` : `${id} (packaged demo)`;
  }

  async function renderStats(host) {
    const list = host.querySelector("[data-ad-list]");
    list.innerHTML = '<p class="sub small">Loading…</p>';
    try {
      const rows = (await loadAllStats()).sort((a, b) => Number(b.impressions || 0) - Number(a.impressions || 0));
      const titles = await campaignTitles(rows.filter(r => !r.packaged).map(r => r.id));
      const totalI = rows.reduce((s, r) => s + Number(r.impressions || 0), 0);
      const totalC = rows.reduce((s, r) => s + Number(r.clicks || 0), 0);
      const sinceMs = Date.now() - DAILY_DAYS * 86400000;
      const sinceDay = new Date(sinceMs).toISOString().slice(0, 10);
      const dailySnap = await db().collection("adStatsDaily").where("day", ">=", sinceDay).limit(1000).get();
      const byDay = {};
      dailySnap.forEach(doc => {
        const d = doc.data() || {};
        byDay[d.day] = byDay[d.day] || {i: 0, c: 0};
        byDay[d.day].i += Number(d.impressions || 0);
        byDay[d.day].c += Number(d.clicks || 0);
      });
      const days = Object.keys(byDay).sort().reverse();
      list.innerHTML = `
        <p><strong>${totalI}</strong> impressions · <strong>${totalC}</strong> clicks · CTR <strong>${ctr(totalI, totalC)}</strong> (measured, de-duplicated per viewer)</p>
        <table class="ad-mgmt-table"><thead><tr><th>Ad</th><th>Impressions</th><th>Clicks</th><th>CTR</th><th>Last event</th><th></th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${esc(r.packaged ? packagedTitle(r.id) : (titles[r.id] || r.id))}</td><td>${Number(r.impressions || 0)}</td><td>${Number(r.clicks || 0)}</td><td>${ctr(r.impressions, r.clicks)}</td><td>${esc(formatWhen(r.lastEventAtMs))}</td><td><button type="button" class="secondary" data-reset="${esc(r.id)}">Clear</button></td></tr>`).join("") || '<tr><td colspan="6">No impressions recorded yet.</td></tr>'}
        </tbody></table>
        <h4>Last ${DAILY_DAYS} days</h4>
        <table class="ad-mgmt-table"><thead><tr><th>Day (UTC)</th><th>Impressions</th><th>Clicks</th><th>CTR</th></tr></thead><tbody>
        ${days.map(day => `<tr><td>${esc(day)}</td><td>${byDay[day].i}</td><td>${byDay[day].c}</td><td>${ctr(byDay[day].i, byDay[day].c)}</td></tr>`).join("") || '<tr><td colspan="4">No daily data yet.</td></tr>'}
        </tbody></table>`;
      list.querySelectorAll("[data-reset]").forEach(btn => btn.addEventListener("click", async () => {
        const reason = askReason("Why clear this ad's stats?");
        if (!reason || !root.confirm("Clear these stats? This cannot be undone.")) return;
        try {
          const res = await call("resetAdStats", {campaignId: btn.dataset.reset, reason});
          setStatus(host, `Cleared ${res.deleted || 0} stat records.`, "ok");
          renderStats(host);
        } catch (error) {
          setStatus(host, errorText(error), "error");
        }
      }));
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load stats: ${esc(errorText(error))}</p>`;
    }
  }

  function mountStats(host) {
    shell(host, '<button type="button" class="secondary" data-refresh>Refresh</button> <button type="button" class="danger" data-reset-all>Clear all ad stats…</button>');
    host.querySelector("[data-refresh]").addEventListener("click", () => renderStats(host));
    host.querySelector("[data-reset-all]").addEventListener("click", async () => {
      const reason = askReason("Why clear ALL ad impressions and clicks?");
      if (!reason) return;
      const typed = root.prompt("Type CLEAR to erase every ad stat record.") || "";
      if (typed.trim() !== "CLEAR") return;
      try {
        const res = await call("resetAdStats", {campaignId: "all", reason});
        setStatus(host, `Cleared ${res.deleted || 0} stat records.`, "ok");
        renderStats(host);
      } catch (error) {
        setStatus(host, errorText(error), "error");
      }
    });
    return renderStats(host);
  }

  async function renderIntake(host) {
    const list = host.querySelector("[data-ad-list]");
    list.innerHTML = '<p class="sub small">Loading…</p>';
    try {
      const snap = await db().collection("adIntakeSubmissions").orderBy("createdAtMs", "desc").limit(INTAKE_LIMIT).get();
      const rows = snap.docs.map(doc => doc.data() || {});
      list.innerHTML = `<table class="ad-mgmt-table"><thead><tr><th>Received</th><th>Channel</th><th>From</th><th>Media</th><th>Caption</th><th>Status</th><th>Ad</th></tr></thead><tbody>
        ${rows.map(r => `<tr>
          <td>${esc(formatWhen(r.createdAtMs))}</td>
          <td>${esc(r.channel || "sms")}</td>
          <td>${esc(r.phoneMasked || "—")}</td>
          <td>${r.mediaUrl ? `<a href="${esc(r.mediaUrl)}" target="_blank" rel="noopener noreferrer">${esc(r.creativeType || "media")}${r.durationSeconds ? ` ${Number(r.durationSeconds).toFixed(0)}s` : ""}</a>` : "—"}</td>
          <td>${esc(String(r.caption || "").slice(0, 80))}</td>
          <td>${esc(r.status || "")}${Number(r.expiresAtMs || 0) < Date.now() && !r.campaignId ? " (expired)" : ""}</td>
          <td>${esc(r.campaignId || "—")}</td>
        </tr>`).join("") || '<tr><td colspan="7">No texts or WhatsApp messages received yet.</td></tr>'}
        </tbody></table>`;
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load intake: ${esc(errorText(error))}</p>`;
    }
  }

  function mountIntake(host) {
    shell(host, `<button type="button" class="secondary" data-refresh>Refresh</button>
      <button type="button" class="secondary" data-purge="expired">Delete expired unpaid…</button>
      <button type="button" class="danger" data-purge="all-unpaid">Delete all unpaid…</button>`);
    host.insertAdjacentHTML("afterbegin", `<p class="sub small">Twilio inbound webhook for the advertising number (SMS and WhatsApp): <code>${esc(INTAKE_WEBHOOK)}</code>. Messages with a photo or a video of 30 seconds or less get a payment link back.</p>`);
    host.querySelector("[data-refresh]").addEventListener("click", () => renderIntake(host));
    host.querySelectorAll("[data-purge]").forEach(btn => btn.addEventListener("click", async () => {
      const scope = btn.dataset.purge;
      const reason = askReason(scope === "expired" ? "Why delete expired unpaid submissions?" : "Why delete ALL unpaid submissions (including links still open)?");
      if (!reason || !root.confirm("Delete the matching submissions and their media? This cannot be undone.")) return;
      try {
        const res = await call("purgeAdIntake", {scope, reason});
        setStatus(host, `Deleted ${res.deleted || 0} submissions.`, "ok");
        renderIntake(host);
      } catch (error) {
        setStatus(host, errorText(error), "error");
      }
    }));
    return renderIntake(host);
  }

  function settingsFormHtml(s) {
    const box = (key, label) => `<label class="ad-mgmt-check"><input type="checkbox" data-s="${key}"${Number(s[key]) === 1 ? " checked" : ""}> ${label}</label>`;
    return `<div class="ad-mgmt-grid">
      ${box("splashEnabled", "Show ads on the search loading splash")}
      <label>Splash seconds (3–10) <input type="number" min="3" max="10" data-s="splashSeconds" value="${esc(s.splashSeconds || 5)}"></label>
      ${box("packagedAdsEnabled", "Rotate packaged house ads when no paid ad matches")}
      ${box("showDemoAds", "Include demo / preview ads")}
      ${box("intakeEnabled", "Accept ads by SMS and WhatsApp")}
      <label>Club advertising, monthly price (US dollars, 0 = free) <input type="number" min="0" max="10000" step="0.01" data-s="clubAdMonthlyCents" data-s-dollars value="${esc(((Number(s.clubAdMonthlyCents) || 0) / 100).toFixed(2))}"></label>
      <label>Club advertising, yearly price (US dollars, 0 = free) <input type="number" min="0" max="10000" step="0.01" data-s="clubAdYearlyCents" data-s-dollars value="${esc(((Number(s.clubAdYearlyCents) || 0) / 100).toFixed(2))}"></label>
      <label>Max intake messages per phone per day <input type="number" min="1" max="50" data-s="maxIntakePerPhonePerDay" value="${esc(s.maxIntakePerPhonePerDay || 5)}"></label>
    </div>
    <button type="button" data-save-settings>Save settings</button>
    <p class="sub small">Last changed ${esc(formatWhen(s.updatedAtMs))}.</p>`;
  }

  /** s3.5.001 (ADR 0018): the ad-source order and each source's state, read-only. Status calls are best effort. */
  async function adSourcesHtml(settings) {
    const sources = root.FLOQRAdSources;
    if (!sources) return "";
    const [active, gam, dooh] = await Promise.all([
      db().collection("spotAdCampaigns").where("status", "==", "active").limit(200).get().then(snap => snap.size).catch(() => 0),
      call("adGamTestConfig").then(res => res.settings || {}).catch(() => ({})),
      call("doohSimCatalog").then(res => res.feed || {}).catch(() => ({}))
    ]);
    const rows = sources.status({floqmediaActive: active, gam, dooh, packagedAdsEnabled: settings.packagedAdsEnabled});
    return `<h4>Ad sources</h4>
      <p class="sub small">Every ad space asks the sources in this order and shows the first ad it gets. FloqMedia Ads always go first.</p>
      <table class="ad-mgmt-table"><thead><tr><th>#</th><th>Source</th><th>State</th><th>What it needs</th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr data-ad-source="${esc(r.id)}"><td>${i + 1}</td><td><strong>${esc(r.name)}</strong></td><td>${esc(r.state)}</td><td>${esc(r.next)}</td></tr>`).join("")}
      </tbody></table>`;
  }

  /** Latest invoices and how each was sent. Restricted data: this list is the only place a browser reads the collection. */
  function invoicesHtml(rows) {
    const sent = d => Object.entries(d || {}).filter(([, v]) => v && typeof v === "object").map(([channel, v]) => `${channel} ${v.ok === false ? "failed" : "sent"}`).join(", ") || d?.status || "—";
    const word = {paid: "Paid", invoiced: "Due", refunded: "Refunded", "partially-refunded": "Partly refunded", void: "Cancelled"};
    return `<h4 data-floqr-help-id="help-master-ad-invoices" data-floqr-help-title="Invoices" data-floqr-help-search="ad invoices|send invoice again|invoice failed|unpaid invoice"
        data-floqr-help-body="The latest 50 invoices for single ads, monthly ads, advertising subscriptions and Si-nema listings. Renewals are added within 6 hours of Stripe collecting them. Sent shows each channel; use Send again when one failed. Mark an unpaid invoice as paid in the Approval queue or Live ads. This is restricted data: names, emails and payment references.">Invoices (latest 50) <span class="small">· Restricted</span></h4>
      ${rows ? `<table class="ad-mgmt-table"><thead><tr><th>Issued (UTC)</th><th>Invoice</th><th>Billed to</th><th>For</th><th>Amount</th><th>Status</th><th>Sent</th><th></th></tr></thead><tbody>
      ${rows.map(v => `<tr><td>${esc(formatWhen(v.issuedAtMs))}</td><td><a href="./ad-invoice.html?n=${encodeURIComponent(v.invoiceNumber)}" target="_blank" rel="noopener">${esc(v.invoiceNumber)}</a></td><td>${esc(v.billToName || "—")}<br><span class="small">${esc(v.billToEmail || v.billToPhoneMasked || "")}</span></td><td>${esc(v.title || v.itemName || "")}</td><td>${esc(money(v.amountCents, v.currency))}</td><td>${esc(word[v.paymentStatus] || "Paid")}${v.paymentStatus === "invoiced" && v.dueAtMs ? ` ${esc(dateInput(v.dueAtMs))}` : ""}</td><td>${esc(sent(v.delivery))}</td><td><button type="button" class="secondary" data-resend-invoice="${esc(v.invoiceNumber)}">Send again</button></td></tr>`).join("") || '<tr><td colspan="8">No invoices yet.</td></tr>'}
      </tbody></table>` : '<p class="sub small">Invoices could not be loaded.</p>'}`;
  }

  async function renderSettings(host) {
    const list = host.querySelector("[data-ad-list]");
    list.innerHTML = '<p class="sub small">Loading…</p>';
    try {
      const [settingsSnap, accountsSnap, auditSnap, clubSubs, invoices] = await Promise.all([
        db().collection("adSettings").doc("global").get(),
        db().collection("adInvoiceAccounts").limit(100).get(),
        db().collection("adAuditLogs").orderBy("createdAtMs", "desc").limit(AUDIT_LIMIT).get(),
        db().collection("clubAdSubscriptions").limit(200).get().then(snap => snap.docs.map(doc => ({...(doc.data() || {}), id: doc.id}))).catch(() => []),
        db().collection("adInvoices").orderBy("issuedAtMs", "desc").limit(50).get().then(snap => snap.docs.map(doc => doc.data() || {})).catch(() => null)
      ]);
      const s = {...(root.FLOQRAdCampaigns?.settings?.() || {}), ...(settingsSnap.exists ? settingsSnap.data() : {})};
      const accounts = accountsSnap.docs.map(doc => doc.data() || {});
      const audit = auditSnap.docs.map(doc => doc.data() || {});
      const sourcesHtml = await adSourcesHtml(s);
      list.innerHTML = `${sourcesHtml}
        <h4>Rotation</h4>${settingsFormHtml(s)}
        <h4>Advertising service</h4>
        <p class="sub small">Everyone accepts the terms and the price before making ads. When you go from $0 to a price, every account is set back to 0 and gets a message with a link to accept it. Nobody is charged until they accept and pay. A later price change applies to new subscriptions. Setting both back to $0 stops every renewal. Terms: Legal &amp; Retention → Legal Documents.</p>
        <div class="ad-mgmt-grid">
          <label>Company that asked to advertise <input data-co="name" maxlength="80"></label>
          <label>Contact email <input data-co="email" type="email" maxlength="200"></label>
          <label>Language of the email <select data-co="lang">${[["en", "English"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"], ["nl", "Nederlands"], ["ru", "Русский"], ["it", "Italiano"], ["pt", "Português"], ["el", "Ελληνικά"], ["pl", "Polski"], ["ar", "العربية"]].map(([code, name]) => `<option value="${code}">${name}</option>`).join("")}</select></label>
        </div>
        <button type="button" class="secondary" data-invite-company>Email the terms and link</button>
        <table class="ad-mgmt-table"><thead><tr><th>Account</th><th>isFloqRadsvcsubscribed</th><th>Plan</th><th>Status</th><th>Paid until (UTC)</th><th>Last message</th><th></th></tr></thead><tbody>
        ${clubSubs.map(c => {
          const last = (c.acceptances || []).slice(-1)[0];
          const live = ["active", "trialing"].includes(c.status);
          const state = live ? `${c.status}${c.cancelAtPeriodEnd ? ", ends then" : ""}` : c.noticeDue ? "Waiting for them to accept the price" : c.isFloqRadsvcsubscribed === 1 ? (last?.priceCents ? "Accepted, not paid" : "Accepted, free") : c.status === "invited" ? "Invited" : c.status || "Not accepted";
          return `<tr><td>${esc(c.name || c.clubId || c.id)}${c.contactEmail ? `<br><span class="small">${esc(c.contactEmail)}</span>` : ""}</td><td>${c.isFloqRadsvcsubscribed === 1 ? 1 : 0}</td><td>${live ? `$${esc(((Number(c.priceCents) || 0) / 100).toFixed(2))} ${c.interval === "year" ? "a year" : "a month"}` : "—"}</td><td>${esc(state)}${c.cancelBillingRequired ? ". Account deleted: cancel it in Stripe" : ""}</td><td>${live ? esc(formatWhen(c.periodEndMs)) : "—"}</td><td>${c.notice ? `${esc(formatWhen(c.notice.atMs))}<br><span class="small">${esc((c.notice.sent || []).join(", ") || "not sent")}${c.notice.failed?.length ? `; failed: ${esc(c.notice.failed.join(", "))}` : ""}</span>` : "—"}</td><td>${live || !(c.kind === "company" || c.noticeDue) ? "" : `<button type="button" class="secondary" data-resend="${esc(c.id)}">Send link again</button>`}</td></tr>`;
        }).join("") || '<tr><td colspan="7">Nobody has accepted the terms yet.</td></tr>'}
        </tbody></table>
        ${invoicesHtml(invoices)}
        <h4>Invoice accounts (pay later, net terms)</h4>
        <p class="sub small">Only posters listed here can choose “Invoice me”. Poster key looks like <code>club:&lt;locationId&gt;</code>, <code>promoter:&lt;uid&gt;</code> or <code>promotionGroup:&lt;groupId&gt;</code>.</p>
        <div class="ad-mgmt-grid">
          <label>Poster key <input data-a="posterKey" placeholder="club:heist-dc"></label>
          <label>Contract ref <input data-a="contractRef" maxlength="120"></label>
          <label>Net days <input data-a="netDays" type="number" min="0" max="90" value="30"></label>
          <label>Billing email <input data-a="billingEmail" type="email"></label>
          <label class="ad-mgmt-check"><input type="checkbox" data-a="enabled" checked> Invoicing allowed</label>
        </div>
        <button type="button" class="secondary" data-save-account>Save invoice account</button>
        <table class="ad-mgmt-table"><thead><tr><th>Poster</th><th>Allowed</th><th>Net</th><th>Billing email</th><th>Contract</th></tr></thead><tbody>
        ${accounts.map(a => `<tr><td>${esc(a.posterKey)}</td><td>${a.enabled ? "Yes" : "No"}</td><td>${esc(a.netDays)}</td><td>${esc(a.billingEmail || "")}</td><td>${esc(a.contractRef || "")}</td></tr>`).join("") || '<tr><td colspan="5">No invoice accounts.</td></tr>'}
        </tbody></table>
        <h4>Ad audit log (latest ${AUDIT_LIMIT})</h4>
        <table class="ad-mgmt-table"><thead><tr><th>When (UTC)</th><th>Event</th><th>By</th><th>Ad</th><th>Reason</th></tr></thead><tbody>
        ${audit.map(a => `<tr><td>${esc(formatWhen(a.createdAtMs))}</td><td>${esc(a.eventType)}</td><td>${esc(a.actorEmail || a.actorUid || "system")}</td><td>${esc(a.campaignId || "")}</td><td>${esc(a.reason || "")}</td></tr>`).join("") || '<tr><td colspan="5">No audit events yet.</td></tr>'}
        </tbody></table>`;
      list.querySelector("[data-save-settings]").addEventListener("click", async () => {
        const settings = {};
        list.querySelectorAll("[data-s]").forEach(el => {
          settings[el.dataset.s] = el.type === "checkbox" ? (el.checked ? 1 : 0)
            : "sDollars" in el.dataset ? Math.round(Number(el.value) * 100) : Number(el.value);
        });
        try {
          const saved = await call("setAdSettings", {settings, reason: "Master Admin settings"});
          const failed = Number(saved?.clubAdRenewals?.failed) || 0;
          const told = saved?.adServiceNotice;
          setStatus(host, told ? `Settings saved. Advertising now has a price: ${told.told} of ${told.accounts} accounts were messaged${told.notReached ? `, ${told.notReached} could not be reached` : ""}.`
            : failed ? `Settings saved, but ${failed} club subscriptions could not be stopped. Cancel them in Stripe.` : "Settings saved. Patrons pick them up on their next search.", failed || told?.notReached ? "error" : "ok");
          renderSettings(host);
        } catch (error) {
          setStatus(host, errorText(error), "error");
        }
      });
      const adService = async (button, data, done) => {
        button.disabled = true;
        try {
          const result = await call("adServiceAdmin", data);
          setStatus(host, result.sent?.length ? done(result) : "Nothing could be sent. Check the address and try again.", result.sent?.length ? "ok" : "error");
          renderSettings(host);
        } catch (error) {
          setStatus(host, errorText(error), "error");
          button.disabled = false;
        }
      };
      list.querySelector("[data-invite-company]").addEventListener("click", event => {
        const field = key => list.querySelector(`[data-co="${key}"]`).value.trim();
        adService(event.currentTarget, {action: "invite", name: field("name"), email: field("email"), lang: field("lang")}, () => "Email sent.");
      });
      list.querySelectorAll("[data-resend]").forEach(button => button.addEventListener("click", () =>
        adService(button, {action: "resend", accountId: button.dataset.resend}, result => `Sent by ${result.sent.join(", ")}.`)));
      root.FLOQRHelpAttach?.mountAll?.(list);
      list.querySelectorAll("[data-resend-invoice]").forEach(button => button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const result = await call("resendAdInvoice", {invoiceNumber: button.dataset.resendInvoice});
          setStatus(host, result.failed || !result.channels.length ? "The invoice could not be sent on every channel. See the Sent column." : `Sent by ${result.channels.join(", ")}.`, result.failed || !result.channels.length ? "error" : "ok");
          renderSettings(host);
        } catch (error) {
          setStatus(host, errorText(error), "error");
          button.disabled = false;
        }
      }));
      list.querySelector("[data-save-account]").addEventListener("click", async () => {
        const v = key => list.querySelector(`[data-a="${key}"]`);
        const reason = askReason("Why change this invoice account?");
        if (!reason) return;
        try {
          await call("setAdInvoiceAccount", {
            posterKey: v("posterKey").value.trim(),
            contractRef: v("contractRef").value.trim(),
            netDays: Number(v("netDays").value),
            billingEmail: v("billingEmail").value.trim(),
            enabled: v("enabled").checked,
            reason
          });
          setStatus(host, "Invoice account saved.", "ok");
          renderSettings(host);
        } catch (error) {
          setStatus(host, errorText(error), "error");
        }
      });
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load settings: ${esc(errorText(error))}</p>`;
    }
  }

  function mountSettings(host) {
    shell(host, '<button type="button" class="secondary" data-refresh>Refresh</button>');
    host.querySelector("[data-refresh]").addEventListener("click", () => renderSettings(host));
    return renderSettings(host);
  }


  /* ---------- DOOH test feed: simulated OpenRTB 2.6 exchange (ADR 0005) ---------- */

  const DOOH_STEP_LABELS = {identity: "Screen", venue: "Venue type", display: "Display", audience: "Audience"};
  const DOOH_ERRORS = {
    required: "Required.", too_short: "Too short.", too_many: "Too many.", invalid: "Not valid.",
    invalid_option: "Choose from the list.", out_of_range: "Out of range."
  };
  const DOOH_SURFACES = {
    shoutout_display: "ShoutOut display", window_ad: "WindowAds shopfront", led_poster: "LED digital poster",
    digital_billboard: "Digital billboard", arena_led_wall: "Arena LED wall", delivery_car_led: "Delivery car with LED panel",
    led_truck: "LED ad truck", coffee_trailer: "Coffee or food trailer"
  };

  function doohField(name, label, inner, hint = "") {
    return `<div class="sinema-list-field" data-field-wrap="${esc(name)}"><label>${esc(label)}${inner}</label>${hint ? `<small>${esc(hint)}</small>` : ""}
      <small class="sinema-list-error" data-error-for="${esc(name)}" role="alert"></small></div>`;
  }

  function doohStepHtml(step, d, cat) {
    if (step === "identity") {
      return doohField("name", "Screen name", `<input name="name" maxlength="80" value="${esc(d.name || "")}"/>`)
        + doohField("venueName", "Venue name", `<input name="venueName" maxlength="120" value="${esc(d.venueName || "")}"/>`)
        + doohField("city", "City", `<input name="city" maxlength="60" value="${esc(d.city || "")}"/>`)
        + doohField("surfaceKind", "FLOQR surface", `<select name="surfaceKind"><option value="">—</option>${cat.surfaceKinds.map(k => `<option value="${esc(k)}"${d.surfaceKind === k ? " selected" : ""}>${esc(DOOH_SURFACES[k] || k)}</option>`).join("")}</select>`);
    }
    if (step === "venue") {
      return doohField("venueTypeId", "Venue type (OpenOOH 1.1)", `<select name="venueTypeId"><option value="">—</option>${Object.entries(cat.venueTypes).map(([id, label]) => `<option value="${esc(id)}"${Number(d.venueTypeId) === Number(id) ? " selected" : ""}>${esc(label)} (${esc(id)})</option>`).join("")}</select>`)
        + doohField("keywords", "Keywords (comma separated, lowercase, 1 to 10)", `<input name="keywords" maxlength="400" value="${esc((d.keywords || []).join(", "))}"/>`);
    }
    if (step === "display") {
      return doohField("width", "Width (px)", `<input name="width" type="number" min="160" max="7680" value="${esc(d.width || "")}"/>`)
        + doohField("height", "Height (px)", `<input name="height" type="number" min="160" max="7680" value="${esc(d.height || "")}"/>`)
        + doohField("mimes", "Formats it can play", `<div>${cat.mimes.map(m => `<label class="check-row"><input type="checkbox" name="mimes" value="${esc(m)}"${(d.mimes || []).includes(m) ? " checked" : ""}/> ${esc(m)}</label>`).join("")}</div>`)
        + doohField("maxDurationSec", "Longest ad (5 to 60 seconds)", `<input name="maxDurationSec" type="number" min="5" max="60" value="${esc(d.maxDurationSec || "")}"/>`)
        + doohField("allowAudio", "Sound", `<select name="allowAudio"><option value="">—</option><option value="false"${d.allowAudio === false ? " selected" : ""}>Muted</option><option value="true"${d.allowAudio === true ? " selected" : ""}>Sound on</option></select>`);
    }
    return doohField("multiplier", "Audience per play (people who see one play)", `<input name="multiplier" type="number" step="0.1" min="0.1" max="500" value="${esc(d.multiplier || "")}"/>`)
      + doohField("sourcetype", "Who measured it", `<select name="sourcetype"><option value="">—</option>${Object.entries(cat.sourceTypes).map(([id, label]) => `<option value="${esc(id)}"${Number(d.sourcetype) === Number(id) ? " selected" : ""}>${esc(label)}</option>`).join("")}</select>`)
      + doohField("vendor", "Measurement vendor domain (only when a vendor measured it)", `<input name="vendor" maxlength="120" placeholder="example.com" value="${esc(d.vendor || "")}"/>`)
      + doohField("basis", "How the number was made (at least 20 characters)", `<textarea name="basis" rows="2" maxlength="400">${esc(d.basis || "")}</textarea>`)
      + doohField("floorCpmCents", "Floor price (US cents per 1,000 impressions)", `<input name="floorCpmCents" type="number" min="0" max="10000" value="${esc(d.floorCpmCents ?? "")}"/>`);
  }

  function doohReadStep(step, form) {
    const val = name => form.querySelector(`[name="${name}"]`)?.value?.trim() || "";
    if (step === "identity") return {name: val("name"), venueName: val("venueName"), city: val("city"), surfaceKind: val("surfaceKind")};
    if (step === "venue") return {venueTypeId: Number(val("venueTypeId")) || "", keywords: val("keywords").split(/[,;]+/).map(k => k.trim().toLowerCase().replace(/\s+/g, "_")).filter(Boolean)};
    if (step === "display") {
      const audio = val("allowAudio");
      return {
        width: Number(val("width")) || "", height: Number(val("height")) || "",
        mimes: [...form.querySelectorAll('[name="mimes"]:checked')].map(b => b.value),
        maxDurationSec: Number(val("maxDurationSec")) || "",
        allowAudio: audio === "" ? null : audio === "true"
      };
    }
    return {multiplier: val("multiplier") === "" ? "" : Number(val("multiplier")), sourcetype: Number(val("sourcetype")) || "", vendor: val("vendor"), basis: val("basis"), floorCpmCents: val("floorCpmCents") === "" ? "" : Number(val("floorCpmCents"))};
  }

  function doohShowErrors(box, errors = []) {
    box.querySelectorAll("[data-error-for]").forEach(el => { el.textContent = ""; });
    errors.forEach(e => {
      const slot = box.querySelector(`[data-error-for="${CSS.escape(e.field)}"]`);
      if (slot) slot.textContent = DOOH_ERRORS[e.code] || DOOH_ERRORS.invalid;
    });
  }

  function doohOpenSetup(host, state, screen) {
    const box = host.querySelector("[data-dooh-setup]");
    const steps = state.catalog.steps;
    const current = screen || {id: "", data: {}, completedSteps: [], workflowStep: steps[0], status: "draft"};
    let step = state.setupStep && steps.includes(state.setupStep) ? state.setupStep : (current.workflowStep === "ready" ? steps[steps.length - 1] : current.workflowStep);
    state.setupStep = "";
    const reachable = s => (current.completedSteps || []).includes(s) || s === current.workflowStep;
    box.innerHTML = `<h3>${current.id ? `Set up ${esc(current.data.identity?.name || "screen")}` : "New test screen"}</h3>
      <ol class="sinema-list-steps">${steps.map((s, i) => `<li class="${s === step ? "is-active" : ""}"><button type="button" data-goto="${esc(s)}"${reachable(s) ? "" : " disabled"}>${i + 1}. ${esc(DOOH_STEP_LABELS[s])}</button></li>`).join("")}</ol>
      <form data-dooh-form class="profile-grid" novalidate>${doohStepHtml(step, current.data?.[step] || {}, state.catalog)}</form>
      <div class="row"><button type="button" class="secondary" data-dooh-close>Close</button><button type="button" data-dooh-next>Save and continue</button></div>`;
    box.querySelectorAll("[data-goto]").forEach(b => b.addEventListener("click", () => { state.setupStep = b.dataset.goto; doohOpenSetup(host, state, current); }));
    box.querySelector("[data-dooh-close]").addEventListener("click", () => { box.innerHTML = ""; });
    box.querySelector("[data-dooh-next]").addEventListener("click", async () => {
      const btn = box.querySelector("[data-dooh-next]");
      btn.disabled = true;
      doohShowErrors(box);
      try {
        const input = doohReadStep(step, box.querySelector("[data-dooh-form]"));
        const res = await call("doohSimScreenSave", current.id ? {screenId: current.id, step, input} : {step, input});
        if (res.screen.status === "ready") {
          box.innerHTML = "";
          setStatus(host, "Screen is ready. Request an ad from its card.", "ok");
        } else {
          doohOpenSetup(host, state, res.screen);
        }
        // The list shows a draft as soon as its first step is saved, so it is never created twice.
        await renderDoohFeed(host, state);
      } catch (error) {
        btn.disabled = false;
        const errors = error?.details?.errors || [];
        if (errors.length) { doohShowErrors(box, errors); setStatus(host, "Fix the marked fields to continue.", "error"); }
        else setStatus(host, errorText(error), "error");
      }
    });
  }

  function doohResultHtml(res) {
    const p = res.play;
    const json = obj => `<pre class="ad-mgmt-json">${esc(JSON.stringify(obj, null, 2))}</pre>`;
    const bid = res.response?.seatbid?.[0]?.bid?.[0];
    return `<div class="queue-item">
      <div class="message-envelope-head"><strong>${res.won ? `Won: ${esc(p.advertiser)}` : "No bid"}</strong><span>${esc(p.screenName)}</span></div>
      ${res.won ? `<p class="sub small">${esc(money(Math.round(p.priceCpm * 100)))} CPM × ${esc(p.multiplier)} impressions = ${esc(money(Math.round(p.priceCpm * p.multiplier / 10)))} per play · plays at ${esc(formatWhen(p.displayAtMs))} UTC</p>
        ${bid?.ext?.mediaUrl ? `<img class="ad-mgmt-media" alt="Test creative" src="${esc(bid.ext.mediaUrl)}"/>` : ""}
        <div class="row"><button type="button" data-dooh-pop="${esc(res.playId)}">Confirm play (proof of play)</button></div>`
        : `<p class="sub small">Why each test campaign passed: ${esc(Object.entries(p.noBidReasons || {}).map(([k, v]) => `${k}: ${v}`).join(" · ") || "request refused")}</p>`}
      <details><summary>Bid request (OpenRTB 2.6)</summary>${json(res.request)}</details>
      <details><summary>Exchange response</summary>${json(res.response)}</details>
    </div>`;
  }

  async function renderDoohLog(host) {
    const box = host.querySelector("[data-dooh-log]");
    try {
      const res = await call("doohSimPlayLog");
      const t = res.totals || {};
      box.innerHTML = `<h3>Play log</h3>
        <p class="sub small">Newest ${t.window || 0} requests: ${t.requests || 0} requests · ${t.won || 0} won · ${t.played || 0} played · ${t.missed || 0} missed · ${t.impressions || 0} impressions · ${esc(money(Math.round((t.costMicros || 0) / 10000)))} simulated spend</p>
        <table class="ad-mgmt-table"><thead><tr><th>Requested</th><th>Screen</th><th>Result</th><th>Campaign</th><th>CPM</th><th>Impressions</th><th>Cost</th></tr></thead><tbody>
        ${(res.plays || []).map(p => `<tr><td>${esc(formatWhen(p.requestedAtMs))}</td><td>${esc(p.screenName)}</td><td>${esc(p.status.replace(/_/g, " "))}</td><td>${esc(p.advertiser || "—")}</td><td>${p.priceCpm ? esc(money(Math.round(p.priceCpm * 100))) : "—"}</td><td>${esc(p.impressions || "—")}</td><td>${p.costMicros ? esc(money(Math.round(p.costMicros / 10000))) : "—"}</td></tr>`).join("") || '<tr><td colspan="7">No plays yet.</td></tr>'}
        </tbody></table>
        <h3>App plays</h3>
        <p class="sub small">Test ads shown in the app's venue search and ShoutOut splash (newest 50). A row is stored only after the ad has shown, with no patron id.</p>
        <table class="ad-mgmt-table"><thead><tr><th>Shown</th><th>Surface</th><th>Campaign</th><th>CPM</th><th>Cost</th></tr></thead><tbody>
        ${(res.appPlays || []).map(p => `<tr><td>${esc(formatWhen(p.playedAtMs))}</td><td>${esc(p.screenName || p.surface)}</td><td>${esc(p.advertiser || "—")}</td><td>${p.priceCpm ? esc(money(Math.round(p.priceCpm * 100))) : "—"}</td><td>${p.costMicros ? esc(money(Math.round(p.costMicros / 10000))) : "—"}</td></tr>`).join("") || '<tr><td colspan="5">No app plays yet.</td></tr>'}
        </tbody></table>`;
    } catch (error) {
      box.innerHTML = `<p class="sub small">Could not load the play log: ${esc(errorText(error))}</p>`;
    }
  }

  /* App feed: sends test ads to the FLOQR app's venue search and ShoutOut splash. Paid in-app ads still win.
   * Strict: turning it on needs at least one surface and a reason (kept in the audit log). */
  /* Short status pill (the surfaces are listed in full just below); full names in the tooltip. s3.4.053 */
  function appFeedPill(feed, surfaces) {
    if (!feed.enabled) return "<span>Off</span>";
    const names = feed.surfaces.map(k => surfaces[k]?.name || k);
    const label = names.length === 1 ? `On · ${names[0].replace(/^FLOQR app:\s*/i, "")}` : `On · ${names.length} surfaces`;
    return `<span title="${esc(names.join(", "))}">${esc(label)}</span>`;
  }

  function renderAppFeed(host, state, saved = "") {
    const box = host.querySelector("[data-dooh-app-feed]");
    if (!box || !state.catalog) return;
    const feed = state.feed || {enabled: false, surfaces: []};
    const surfaces = state.catalog.feedSurfaces || {};
    box.innerHTML = `<article class="queue-item">
      <div class="message-envelope-head"><strong>App feed: venue search and ShoutOut splash</strong>${appFeedPill(feed, surfaces)}</div>
      <p class="sub small">When on, a splash that would show the packaged demo shows a test ad from this simulated exchange instead, marked "Test ad". Paid and real campaigns always come first. The app sends only the surface name: no profile, device or location.</p>
      <form data-dooh-feed-form class="profile-grid" novalidate>
        ${doohField("enabled", "Feed", `<select name="enabled"><option value="">—</option><option value="true"${feed.enabled ? " selected" : ""}>On</option><option value="false"${feed.enabled ? "" : " selected"}>Off</option></select>`)}
        ${doohField("surfaces", "Surfaces (at least one when on)", `<div>${Object.entries(surfaces).map(([k, v]) => `<label class="check-row"><input type="checkbox" name="surfaces" value="${esc(k)}"${feed.surfaces.includes(k) ? " checked" : ""}/> ${esc(v.name)}</label>`).join("")}</div>`)}
        ${doohField("reason", "Reason for this change (at least 8 characters)", `<input name="reason" maxlength="300"/>`)}
      </form>
      <div class="row"><button type="button" data-dooh-feed-save>Save feed</button></div></article>`;
    if (saved) confirmSaved(box, "[data-dooh-feed-save]", saved);
    box.querySelector("[data-dooh-feed-save]").addEventListener("click", async event => {
      const form = box.querySelector("[data-dooh-feed-form]");
      const enabled = form.querySelector('[name="enabled"]').value;
      const input = {
        enabled: enabled === "" ? null : enabled === "true",
        surfaces: [...form.querySelectorAll('[name="surfaces"]:checked')].map(b => b.value),
        reason: form.querySelector('[name="reason"]').value.trim()
      };
      const done = busy(event.target, "Saving…");
      doohShowErrors(box);
      box.querySelectorAll("[data-saved-note]").forEach(el => el.remove());
      try {
        const res = await call("doohSimSetFeed", input);
        state.feed = res.feed;
        const message = res.feed.enabled ? "Saved. App feed is on: the packaged demo in these splashes is replaced by the test feed." : "Saved. App feed is off.";
        renderAppFeed(host, state, message);
        setStatus(host, message, "ok");
      } catch (error) {
        done();
        const errors = error?.details?.errors || [];
        if (errors.length) { doohShowErrors(box, errors); setStatus(host, "Fix the marked fields to save the feed.", "error"); }
        else setStatus(host, errorText(error), "error");
      }
    });
  }

  /* Google Ad Manager test slot (staff only): Google's sample ad unit in the app splash for FLOQR staff.
   * Strict: on needs a surface and a valid ad unit path; every change needs a reason (audited). */
  async function renderGamTest(host, saved = null) {
    const box = host.querySelector("[data-gam-test]");
    if (!box) return;
    let cfg;
    try {
      cfg = await call("adGamTestConfig");
    } catch (error) {
      box.innerHTML = `<p class="sub small">Could not load the Google Ad Manager test slot: ${esc(errorText(error))}</p>`;
      return;
    }
    const s = cfg.settings || {enabled: false, surfaces: [], adUnitPath: cfg.sampleAdUnit};
    const surfaces = cfg.surfaceCatalog || {};
    const consent = !!root.FLOQRGamTest?.consentGiven?.();
    box.innerHTML = `<article class="queue-item">
      <div class="message-envelope-head"><strong>Google Ad Manager test slot (staff only)</strong><span>${s.enabled ? `On: ${esc(s.surfaces.map(k => surfaces[k]?.name || k).join(", "))}` : "Off"}</span></div>
      <p class="sub small">When on, FLOQR staff see a Google ad in the app's venue search and ShoutOut splash in place of the packaged demo. Patrons never get the slot. Google's script loads only after a staff member allows it on their device. Ads are non-personalized and FLOQR sends Google no user data. The default ad unit is Google's own sample (${esc(cfg.sampleAdUnit || "")}).</p>
      <form data-gam-form class="profile-grid" novalidate>
        ${doohField("enabled", "Slot", `<select name="enabled"><option value="">—</option><option value="true"${s.enabled ? " selected" : ""}>On</option><option value="false"${s.enabled ? "" : " selected"}>Off</option></select>`)}
        ${doohField("surfaces", "Surfaces (at least one when on)", `<div>${Object.entries(surfaces).map(([k, v]) => `<label class="check-row"><input type="checkbox" name="surfaces" value="${esc(k)}"${(s.surfaces || []).includes(k) ? " checked" : ""}/> ${esc(v.name)}</label>`).join("")}</div>`)}
        ${doohField("adUnitPath", "Ad unit path (/network code/unit)", `<input name="adUnitPath" maxlength="200" value="${esc(s.adUnitPath || cfg.sampleAdUnit || "")}"/>`)}
        ${doohField("reason", "Reason for this change (at least 8 characters)", `<input name="reason" maxlength="300"/>`)}
      </form>
      <div class="row"><button type="button" data-gam-save>Save slot</button>
        <button type="button" class="secondary" data-gam-consent>${consent ? "Withdraw Google ads on this device" : "Allow Google ads on this device"}</button></div></article>`;
    if (saved) confirmSaved(box, saved.selector, saved.message);
    box.querySelector("[data-gam-consent]").addEventListener("click", async event => {
      busy(event.target, "Saving…");
      box.querySelectorAll("[data-saved-note]").forEach(el => el.remove());
      root.FLOQRGamTest?.setConsent?.(consent ? "withdraw" : "allow");
      const message = consent
        ? "Saved. Google ads are withdrawn on this device. Reload any open FLOQR app tab so Google's script stops; clear this site's cookies to remove any Google set."
        : "Saved. Google ads are allowed on this device. Open the app's venue search or ShoutOut to see the test slot.";
      setStatus(host, message, "ok");
      await renderGamTest(host, {selector: "[data-gam-consent]", message});
    });
    box.querySelector("[data-gam-save]").addEventListener("click", async event => {
      const form = box.querySelector("[data-gam-form]");
      const enabled = form.querySelector('[name="enabled"]').value;
      const input = {
        enabled: enabled === "" ? null : enabled === "true",
        surfaces: [...form.querySelectorAll('[name="surfaces"]:checked')].map(b => b.value),
        adUnitPath: form.querySelector('[name="adUnitPath"]').value.trim(),
        reason: form.querySelector('[name="reason"]').value.trim()
      };
      const done = busy(event.target, "Saving…");
      doohShowErrors(box);
      box.querySelectorAll("[data-saved-note]").forEach(el => el.remove());
      try {
        const res = await call("adGamTestSet", input);
        const message = res.settings.enabled ? "Saved. The Google Ad Manager test slot is on for staff." : "Saved. The Google Ad Manager test slot is off.";
        setStatus(host, message, "ok");
        await renderGamTest(host, {selector: "[data-gam-save]", message});
      } catch (error) {
        done();
        const errors = error?.details?.errors || [];
        if (errors.length) { doohShowErrors(box, errors); setStatus(host, "Fix the marked fields to save the slot.", "error"); }
        else setStatus(host, errorText(error), "error");
      }
    });
  }

  async function loadDoohCatalog(state) {
    if (state.catalog) return;
    const res = await call("doohSimCatalog");
    state.catalog = res.catalog;
    state.feed = res.feed || {enabled: false, surfaces: []};
  }

  async function renderDoohFeed(host, state) {
    const list = host.querySelector("[data-ad-list]");
    try {
      await loadDoohCatalog(state);
      renderAppFeed(host, state);
      renderGamTest(host);
      const screens = ((await call("doohSimScreens")).screens || []).filter(s => s.status !== "retired");
      list.innerHTML = screens.map(s => `<article class="queue-item" data-dooh-screen="${esc(s.id)}">
        <div class="message-envelope-head"><strong>${esc(s.data.identity?.name || "Unnamed screen")}</strong><span>${esc(s.status === "ready" ? "Ready" : `Setup: ${DOOH_STEP_LABELS[s.workflowStep] || s.workflowStep}`)}</span></div>
        <p class="sub small">${esc([s.data.identity?.venueName, s.data.identity?.city, DOOH_SURFACES[s.data.identity?.surfaceKind], s.data.venue ? state.catalog.venueTypes[s.data.venue.venueTypeId] : "", s.data.display ? `${s.data.display.width}×${s.data.display.height}` : ""].filter(Boolean).join(" · "))}</p>
        <div class="row">
          ${s.status === "ready"
            ? `<label>Plays in <input type="number" min="${state.catalog.minLeadSeconds}" max="${state.catalog.maxLeadSeconds}" value="30" data-dooh-lead/> s</label><button type="button" data-dooh-request>Request ad</button><button type="button" class="secondary" data-dooh-edit>Edit setup</button>`
            : `<button type="button" data-dooh-edit>Continue setup</button>`}
          <button type="button" class="secondary" data-dooh-retire>Retire</button>
        </div><div data-dooh-result></div></article>`).join("") || '<p class="sub small">No test screens yet. Add one to start.</p>';
      screens.forEach(s => {
        const card = list.querySelector(`[data-dooh-screen="${CSS.escape(s.id)}"]`);
        card.querySelector("[data-dooh-edit]")?.addEventListener("click", () => doohOpenSetup(host, state, s));
        const retire = card.querySelector("[data-dooh-retire]");
        retire.addEventListener("click", async () => {
          if (retire.dataset.armed !== "1") { retire.dataset.armed = "1"; retire.textContent = "Click again to retire"; return; }
          try { await call("doohSimRetireScreen", {screenId: s.id}); await renderDoohFeed(host, state); } catch (error) { setStatus(host, errorText(error), "error"); }
        });
        card.querySelector("[data-dooh-request]")?.addEventListener("click", async () => {
          const out = card.querySelector("[data-dooh-result]");
          out.innerHTML = '<p class="sub small">Asking the simulated exchange…</p>';
          try {
            const res = await call("doohSimRequestAd", {screenId: s.id, displayInSeconds: Number(card.querySelector("[data-dooh-lead]").value || 30)});
            out.innerHTML = doohResultHtml(res);
            out.querySelector("[data-dooh-pop]")?.addEventListener("click", async event => {
              event.target.disabled = true;
              try {
                const pop = await call("doohSimProofOfPlay", {playId: event.target.dataset.doohPop});
                setStatus(host, `Play confirmed: ${pop.play.impressions} impressions, ${money(Math.round(pop.play.costMicros / 10000))}.`, "ok");
                await renderDoohLog(host);
              } catch (error) {
                event.target.disabled = false;
                setStatus(host, errorText(error), "error");
              }
            });
            await renderDoohLog(host);
          } catch (error) {
            out.innerHTML = "";
            setStatus(host, errorText(error), "error");
          }
        });
      });
      await renderDoohLog(host);
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load the DOOH test feed: ${esc(errorText(error))}</p>`;
    }
  }

  function mountDoohFeed(host) {
    const state = {catalog: null, feed: null, setupStep: ""};
    shell(host, '<button type="button" data-dooh-new>New test screen</button><button type="button" class="secondary" data-refresh>Refresh</button>');
    host.insertAdjacentHTML("beforeend", '<div data-dooh-app-feed></div><div data-gam-test></div><div data-dooh-setup></div><div data-dooh-log></div>');
    host.querySelector("[data-refresh]").addEventListener("click", () => renderDoohFeed(host, state));
    host.querySelector("[data-dooh-new]").addEventListener("click", async () => {
      try {
        await loadDoohCatalog(state);
        doohOpenSetup(host, state, null);
      } catch (error) {
        setStatus(host, errorText(error), "error");
      }
    });
    return renderDoohFeed(host, state);
  }


  /* ---------- Si-nema ad network listings (ADR 0004) ---------- */

  const SINEMA_STATUSES = ["pending_approval", "awaiting_payment", "active", "rejected", "cancelled", "expired"];
  const SINEMA_CHECK_LABELS = {
    rightsVerified: "Signer may bind the business (name, role, poster identity checked)",
    marksVerified: "Trademarks belong to the advertiser; no third-party marks (delivery platforms, leagues, venues)",
    stencilChecked: "Stencil or brand kit matches the business and the chosen placements",
    creativeChecked: "Creative is clean: content rules, music and people cleared, fits the chosen surfaces"
  };

  async function sinemaMediaLinks(paths) {
    const out = [];
    for (const p of paths.filter(Boolean).slice(0, 13)) {
      try {
        out.push(`<a href="${esc(await root.firebase.storage().ref(p).getDownloadURL())}" target="_blank" rel="noopener">${esc(p.split("/").pop())}</a>`);
      } catch (_) {
        out.push(`<span>${esc(p.split("/").pop())} (not found)</span>`);
      }
    }
    return out.join(" · ") || "—";
  }

  function sinemaSummaryHtml(l) {
    const d = l.data || {};
    const rows = [
      ["Business", `${d.identity?.businessName || "—"} · posting as ${l.posterLabel || "—"} · ${l.contactEmail || "no email"}`],
      ["Description", d.identity?.description || d.creative?.description || "—"],
      ["Website", d.identity?.website || "—"],
      l.kind === "business"
        ? ["Stencil", d.stencil?.source === "capture" ? `Captured stencil ${d.stencil?.stencilTag || "—"}` : "Brand kit"]
        : ["Creative", `${d.creative?.title || "—"} · ${d.creative?.mediaKind || "—"}${d.creative?.durationSeconds ? ` · ${d.creative.durationSeconds}s` : ""}`],
      [l.kind === "business" ? "Placements" : "Surfaces", (l.kind === "business" ? d.stencil?.placementTypes : d.creative?.surfaceKinds || []).join(", ") || "—"],
      ["Scenes", `${(d.rules?.categories || []).join(", ")} · cities ${(d.rules?.cities || []).join(", ")}`],
      ["Never with", (d.rules?.exclusions || []).join(", ") || "(none, confirmed)"],
      ["Competitor category", d.rules?.competitorCategory || "—"],
      ["Tags", (d.rules?.tags || []).join(", ") || "—"],
      ["Portrayal rules", d.rules?.portrayalRules || "—"],
      ["Licence", `${d.licences?.version || "—"} signed by ${d.licences?.signerName || "—"} (${d.licences?.signerRole || "—"})${d.licences?.locationLicence ? " · location" : ""}${d.licences?.creativeRights ? " · creative rights" : ""}`],
      ["Pricing", d.pricing?.feeModel === "cpm" ? `CPM budget ${money(d.pricing.cpmBudgetCents)}` : (d.pricing?.packs || []).map(p => `${p.count} × ${p.key}`).join(", ") || "—"],
      ["Charged", l.quote ? `${money(l.quote.firstChargeCents)} first charge, then ${money(l.quote.monthlyCents)} / month · ${l.paymentStatus}` : l.paymentStatus]
    ];
    return `<table class="ad-mgmt-table"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}
      <tr><th>Media</th><td data-sinema-media>Loading…</td></tr></tbody></table>`;
  }

  function sinemaCardHtml(l, checks) {
    const reviewable = l.status === "pending_approval" || l.status === "awaiting_payment";
    const keys = checks[l.kind] || [];
    return `<article class="queue-item" data-sinema-id="${esc(l.id)}">
      <div class="message-envelope-head"><strong>${esc(l.data?.identity?.businessName || l.id)}</strong><span>${esc(l.kind)} · ${esc(l.status)}</span></div>
      ${sinemaSummaryHtml(l)}
      ${l.rejectReason ? `<p class="sub small">Rejected: ${esc(l.rejectReason)}</p>` : ""}
      ${reviewable ? `<fieldset class="ad-target-fieldset"><legend>Review checklist (all required to approve)</legend>
        ${keys.map(k => `<label class="check-row"><input type="checkbox" data-check="${esc(k)}"/> ${esc(SINEMA_CHECK_LABELS[k] || k)}</label>`).join("")}
        ${l.status === "awaiting_payment" ? '<label class="check-row"><input type="checkbox" data-waive/> Waive payment (reason required, kept in the audit log)</label>' : ""}
      </fieldset>
      <div class="row">
        <button type="button" data-sinema-act="approve" disabled>Approve</button>
        <button type="button" class="secondary" data-sinema-act="reject">${l.noRefund || l.paymentStatus !== "paid" ? "Reject" : "Reject and refund"}</button>
      </div>` : ""}
    </article>`;
  }

  async function renderSinemaListings(host) {
    const list = host.querySelector("[data-ad-list]");
    const status = host.querySelector("[data-sinema-status]")?.value || "pending_approval";
    list.innerHTML = '<p class="sub small">Loading…</p>';
    try {
      const res = await call("sinemaListingAdminQueue", {status});
      const rows = res.listings || [];
      const checks = res.reviewChecks || {};
      if (!rows.length) {
        list.innerHTML = `<p class="sub small">${status === "pending_approval" ? "Nothing waiting. Paid Si-nema listings appear here for review." : "No listings with this status."}</p>`;
        return;
      }
      list.innerHTML = rows.map(l => sinemaCardHtml(l, checks)).join("");
      rows.forEach(l => {
        const card = list.querySelector(`[data-sinema-id="${CSS.escape(l.id)}"]`);
        const d = l.data || {};
        sinemaMediaLinks([d.stencil?.logoPath, ...(d.stencil?.assetPaths || []), d.creative?.mediaPath]).then(html => {
          const cell = card.querySelector("[data-sinema-media]");
          if (cell) cell.innerHTML = html;
        });
        const approve = card.querySelector('[data-sinema-act="approve"]');
        const boxes = [...card.querySelectorAll("[data-check]")];
        const sync = () => { if (approve) approve.disabled = !boxes.every(b => b.checked); };
        boxes.forEach(b => b.addEventListener("change", sync));
        approve?.addEventListener("click", async () => {
          const waive = !!card.querySelector("[data-waive]")?.checked;
          const reason = waive ? askReason("Why is payment waived?", 5) : "";
          if (waive && !reason) return;
          const checklist = Object.fromEntries(boxes.map(b => [b.dataset.check, b.checked]));
          approve.disabled = true;
          setStatus(host, "Approving…");
          try {
            await call("sinemaListingReview", {listingId: l.id, decision: "approve", checklist, waivePayment: waive, reason});
            setStatus(host, "Approved. The owner was notified.", "ok");
            await renderSinemaListings(host);
          } catch (error) {
            sync();
            setStatus(host, errorText(error), "error");
          }
        });
        card.querySelector('[data-sinema-act="reject"]')?.addEventListener("click", async () => {
          const reason = askReason(`Reason for the owner (shown to them${l.noRefund || l.paymentStatus !== "paid" ? "" : "; bought when refunds were promised, so the payment is refunded"})`, 5);
          if (!reason) return;
          setStatus(host, "Rejecting…");
          try {
            const out = await call("sinemaListingReview", {listingId: l.id, decision: "reject", reason});
            setStatus(host, out.refund?.status === "no-refund" ? "Rejected. No refund; the subscription is stopped." : `Rejected.${out.refund?.status ? ` Refund ${out.refund.status}.` : ""}`, "ok");
            await renderSinemaListings(host);
          } catch (error) {
            setStatus(host, errorText(error), "error");
          }
        });
      });
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load Si-nema listings: ${esc(errorText(error))}</p>`;
    }
  }

  function mountSinemaListings(host) {
    shell(host, `<label>Status <select data-sinema-status>${SINEMA_STATUSES.map(s => `<option value="${s}">${s.replace(/_/g, " ")}</option>`).join("")}</select></label>
      <button type="button" class="secondary" data-refresh>Refresh</button>`);
    host.querySelector("[data-refresh]").addEventListener("click", () => renderSinemaListings(host));
    host.querySelector("[data-sinema-status]").addEventListener("change", () => renderSinemaListings(host));
    return renderSinemaListings(host);
  }


  /* ---------- Switches (ADR 0062) ---------- */

  async function renderComparison(target) {
    try {
      const {days} = await call("getAdCountComparison");
      target.innerHTML = !days.length ? '<p class="sub small">No paid ad views in the last 14 days.</p>' : `<table class="ad-mgmt-table">
        <thead><tr><th>Day (UTC)</th><th>Views, current counter</th><th>Views, server</th><th>Clicks, current counter</th><th>Clicks, server</th></tr></thead><tbody>
        ${days.map(row => `<tr><td>${esc(row.day.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"))}</td><td>${row.page.impressions}</td><td>${row.server.impressions}</td><td>${row.page.clicks}</td><td>${row.server.clicks}</td></tr>`).join("")}
        </tbody></table><p class="sub small">Server totals are added up at five past each hour.</p>`;
    } catch (error) {
      target.innerHTML = `<p class="sub small">Could not load the comparison: ${esc(errorText(error))}</p>`;
    }
  }

  async function renderSwitches(host) {
    const list = host.querySelector("[data-ad-list]");
    try {
      const {switches, keySaved, changes, log} = await call("getServiceSwitches");
      const nameOf = id => switches.find(row => row.id === id)?.label || id;
      const table = rows => `<table class="ad-mgmt-table"><thead><tr><th>Switch</th><th>Now</th><th></th></tr></thead><tbody>
        ${rows.map(row => `<tr><td>${esc(row.label)}</td><td><strong>${row.on ? "On" : "Off"}</strong></td><td><button type="button" class="secondary" data-switch="${esc(row.id)}" data-turn="${row.on ? "off" : "on"}">Turn ${row.on ? "off" : "on"}</button></td></tr>`).join("")}
        </tbody></table>`;
      list.innerHTML = `<h4>Ads</h4>
        <p class="sub small">Off stops paid ads and FLOQR's own ads. Open pages stop picking new ads within seconds; an ad already on screen stays until it closes. RydR and Translate then show FLOQR's own placeholder while people wait. Advertisers are not paused or refunded.</p>
        ${table(switches.filter(row => /^ads(:|$)/.test(row.id)))}
        <h4>Ad server</h4>
        <p class="sub small">On, FLOQR's server counts each paid ad beside the current counter, so the two can be compared before the server takes over. Patrons see no difference.</p>
        ${table(switches.filter(row => row.id.startsWith("adserver")))}
        <div data-compare></div>
        <h4>Event tracking</h4>
        <p class="sub small">${keySaved ? "The Segment key is saved." : "No Segment key is saved, so nothing can be sent and tracking can't be turned on yet."} Changes take up to a minute.</p>
        ${table(switches.filter(row => row.id.startsWith("tracking")))}
        <h4>Latest changes</h4>
        <p class="sub small" data-tone="${log.ok ? "ok" : "error"}">${log.ok ? `Log check passed: nothing was altered (${log.checked} checked).` : `Log check failed (${esc(log.issue)}). An entry was changed or removed. See Features → Audit Trail.`}</p>
        <div style="overflow-x:auto"><table class="ad-mgmt-table"><thead><tr><th>When (UTC)</th><th>Switch</th><th>Turned</th><th>By</th><th>Reason</th></tr></thead><tbody>
        ${changes.map(row => `<tr><td>${esc(formatWhen(row.atMs))}</td><td>${esc(nameOf(row.id))}</td><td>${row.on ? "On" : "Off"}</td><td>${esc(row.by)}</td><td>${esc(row.reason)}</td></tr>`).join("") || '<tr><td colspan="5">No changes yet.</td></tr>'}
        </tbody></table></div>`;
      renderComparison(list.querySelector("[data-compare]"));
      list.querySelectorAll("[data-switch]").forEach(button => button.addEventListener("click", async () => {
        const {switch: id, turn} = button.dataset;
        const reason = askReason(`Why turn ${turn} "${nameOf(id)}"?`);
        if (!reason) return;
        const done = busy(button, "Saving…");
        try {
          await call("setServiceSwitch", {id, on: turn === "on", reason});
          await renderSwitches(host);
          setStatus(host, `${nameOf(id)} is ${turn}.`, "ok");
        } catch (error) {
          done();
          setStatus(host, errorText(error), "error");
        }
      }));
    } catch (error) {
      list.innerHTML = `<p class="sub small">Could not load the switches: ${esc(errorText(error))}</p>`;
    }
  }

  function mountSwitches(host) {
    shell(host, '<button type="button" class="secondary" data-refresh>Refresh</button>');
    host.querySelector("[data-refresh]").addEventListener("click", () => renderSwitches(host));
    return renderSwitches(host);
  }

  const MOUNTERS = {
    adApprovalQueue: ["adApprovalQueueHost", mountQueue],
    adLiveCampaigns: ["adLiveCampaignsHost", mountLive],
    adStatsPanel: ["adStatsHost", mountStats],
    adIntakePanel: ["adIntakeHost", mountIntake],
    adSettingsPanel: ["adSettingsHost", mountSettings],
    adSwitches: ["adSwitchesHost", mountSwitches],
    doohSimFeed: ["doohSimFeedHost", mountDoohFeed],
    sinemaListingQueue: ["sinemaListingQueueHost", mountSinemaListings]
  };

  function bindUnlock() {
    if (unlockBound) return;
    unlockBound = true;
    document.addEventListener("floqr:sos2fa-unlocked", event => {
      if (event.detail?.scope && event.detail.scope !== SCOPE) return;
      [...mounted].forEach(panelId => {
        const host = byId(MOUNTERS[panelId][0]);
        if (host && host.dataset.mounted !== "1") mount(panelId);
      });
    });
  }

  function mount(panelId) {
    const entry = MOUNTERS[panelId];
    if (!entry) return;
    const host = byId(entry[0]);
    if (!host) return;
    bindUnlock();
    mounted.add(panelId);
    if (!isUnlocked()) {
      host.innerHTML = lockedHtml();
      return;
    }
    if (host.dataset.mounted === "1") return;
    host.dataset.mounted = "1";
    Promise.resolve(entry[1](host)).catch(error => {
      host.dataset.mounted = "";
      host.innerHTML = `<p class="sub small">${esc(errorText(error))}</p>`;
    });
  }

  async function renderNetworkAdReport(targetId) {
    const target = byId(targetId);
    if (!target) return;
    target.textContent = "Loading measured ad stats…";
    try {
      const [rows, paidSnap] = await Promise.all([
        loadAllStats(),
        db().collection("spotAdCampaigns").where("paymentStatus", "==", "paid").limit(500).get()
      ]);
      const totalI = rows.reduce((s, r) => s + Number(r.impressions || 0), 0);
      const totalC = rows.reduce((s, r) => s + Number(r.clicks || 0), 0);
      const revenue = paidSnap.docs.reduce((s, doc) => s + Number(doc.data()?.priceCents || 0), 0);
      const top = rows.sort((a, b) => Number(b.impressions || 0) - Number(a.impressions || 0)).slice(0, 5);
      const titles = await campaignTitles(top.filter(r => !r.packaged).map(r => r.id));
      target.innerHTML = `<p><strong>${totalI}</strong> impressions · <strong>${totalC}</strong> clicks · CTR <strong>${ctr(totalI, totalC)}</strong> · Paid ad revenue <strong>${esc(money(revenue))}</strong> (${paidSnap.size} paid ads)</p>
        <ul class="small">${top.map(r => `<li>${esc(r.packaged ? packagedTitle(r.id) : (titles[r.id] || r.id))}: ${Number(r.impressions || 0)} impressions, ${Number(r.clicks || 0)} clicks (${ctr(r.impressions, r.clicks)})</li>`).join("") || "<li>No impressions recorded yet.</li>"}</ul>`;
    } catch (error) {
      target.textContent = `Ad stats unavailable: ${errorText(error)}`;
    }
  }

  root.FLOQRMasterAdManagement = {mount, renderNetworkAdReport};
})(window);
