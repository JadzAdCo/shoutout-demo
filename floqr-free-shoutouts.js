/* Free ShoutOuts at bars (ADR 0059): the calls and the settings cards shared by Master Admin, Club Admin and the staff page.
 *   mountMaster()          Master Admin → Features → ShoutOut → Free ShoutOut
 *   mountVenue(clubId)     Club Admin → Feature Mgmt → ShoutOut → Template Mgmt
 *   decide(id, action)     approve or reject one ShoutOut; resolves to {changed, state} */
(function (root) {
  "use strict";
  const SCOPE = "entityManagement";
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const t = (key, fallback) => { const out = root.FLOQRI18n?.t?.(`freeSo.${key}`); return out && out !== `freeSo.${key}` ? out : fallback; };
  const call = async (name, data = {}) => (await root.firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};
  const decide = (shoutoutId, action) => call("decideShoutout", {shoutoutId, action});
  const waiting = clubLocationId => call("listWaitingShoutouts", {clubLocationId});

  /** What the automatic check said, in words. */
  const reviewText = review => ({fine: t("fine", "Gemini: looks fine."), no: t("no", "Gemini: breaks the rules.")}[review?.verdict]
    || t("unsure", "Not cleared automatically. Please read it."));

  // ---------- Master Admin (English, like the rest of the portal's settings) ----------

  const APPROVERS = {person: "A person", gemini: "Gemini", venue: "The venue chooses"};
  const WAITS = {15: "15 minutes", 30: "30 minutes", 60: "60 minutes", 120: "2 hours", 240: "4 hours"};
  const CLOSED = {
    "": "Live", off: "Off everywhere", venue_off: "Off", not_checked: "Waiting for your check", no_templates: "No free template chosen"
  };
  const options = (list, now) => Object.entries(list).map(([value, name]) => `<option value="${value}"${String(now) === value ? " selected" : ""}>${name}</option>`).join("");
  const errorText = error => String(error?.message || error || "Request failed.");
  const unlocked = () => !!root.FLOQRSOS2FA?.isUnlocked?.(SCOPE);
  let bound = false;

  function say(message, bad = false) {
    const el = byId("freeShoutoutStatus");
    if (el) { el.textContent = message; el.classList.toggle("is-error", bad); }
  }

  const saveMaster = (clubLocationId, change) => call("saveFreeShoutoutAdmin", {clubLocationId, change, sos2faSessionId: root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || ""});

  function barCard(bar) {
    const {venue} = bar;
    const state = venue.blocked ? "Blocked" : CLOSED[bar.closed] || "Off";
    return `<article class="queue-item" data-bar="${esc(bar.id)}">
      <strong>${esc(bar.name || bar.id)}</strong> <small>${esc([bar.city, state].filter(Boolean).join(" · "))}</small>
      ${bar.unitedStates ? "" : `<p class="sub small">Outside the United States a person always decides, and nothing goes to Gemini.</p>`}
      <div class="profile-grid">
        <label>Who approves <select data-set="approver">${options(APPROVERS, venue.approver)}</select></label>
        <label>Sponsor tag <input data-set="sponsor" maxlength="40" value="${esc(venue.sponsor)}"/></label>
        <label>Xibo display group ID <input data-set="xiboDisplayGroupId" inputmode="numeric" maxlength="9" value="${venue.xiboDisplayGroupId || ""}"/></label>
        <label>Xibo campaign ID of its ShoutOut layout <input data-set="xiboCampaignId" inputmode="numeric" maxlength="9" value="${venue.xiboCampaignId || ""}"/></label>
      </div>
      <div class="queue-actions">
        ${venue.checked ? "" : `<button type="button" class="primary" data-change='{"checked":true}'>It's the real bar, let it go live</button>`}
        <button type="button" data-change='{"on":${!venue.on}}'>${venue.on ? "Turn off" : "Turn on"}</button>
        <button type="button" data-change='{"blocked":${!venue.blocked}}'>${venue.blocked ? "Unblock" : "Block"}</button>
      </div>
    </article>`;
  }

  function paintMaster({settings, bars}) {
    byId("freeShoutoutHost").innerHTML = `
      <p><strong>Free ShoutOuts are ${settings.on ? "on" : "off"}.</strong> <button type="button" data-main='{"on":${!settings.on}}'>${settings.on ? "Switch everything off" : "Switch on"}</button></p>
      <div class="profile-grid">
        <label>One free ShoutOut per person and bar, every <select data-main-set="waitMinutes">${options(WAITS, settings.waitMinutes)}</select></label>
        <label>Who approves at new bars <select data-main-set="newVenueApprover">${options(APPROVERS, settings.newVenueApprover)}</select></label>
      </div>
      <p class="sub small">A person is staff with the Approve ShoutOuts duty, or the venue admin. With Gemini, anything it is unsure of still goes to a person.</p>
      <h3>TVs with ads (Xibo)</h3>
      <div class="profile-grid">
        <label>Xibo address <input type="url" data-main-set="xiboUrl" placeholder="https://yourname.xibo.cloud" value="${esc(settings.xiboUrl)}"/></label>
        <label>Time zone set in Xibo <input data-main-set="xiboTimeZone" value="${esc(settings.xiboTimeZone)}"/></label>
      </div>
      <p class="sub small">Xibo plays the ads. A ShoutOut, free or paid, comes up over them and then the ads return. In Xibo, make a full-screen layout with the bar's Display 1 link. For the code over the ads, add a small webpage with the same link, changing display.html to free-shoutout-corner.html.</p>
      <h3>Bars with free ShoutOuts</h3>
      <form id="freeShoutoutAdd" class="queue-actions"><label>Venue id from Entities <input name="club" required maxlength="120" autocomplete="off" spellcheck="false"/></label><button type="submit">Add this bar</button></form>
      ${bars.map(barCard).join("") || `<p class="sub">No bar has free ShoutOuts yet.</p>`}`;
    const host = byId("freeShoutoutHost");
    const save = async (clubId, change) => {
      say("Saving…");
      try {
        await saveMaster(clubId, change);
        paintMaster(await call("getFreeShoutoutAdmin"));
        say("Saved.");
      } catch (error) { say(errorText(error), true); }
    };
    const main = change => save("", {...settings, ...change});
    const barOf = el => el.closest("[data-bar]").dataset.bar;
    host.querySelectorAll("[data-main]").forEach(el => el.addEventListener("click", () => main(JSON.parse(el.dataset.main))));
    host.querySelectorAll("[data-main-set]").forEach(el => el.addEventListener("change", () => main({[el.dataset.mainSet]: el.value})));
    host.querySelectorAll("[data-change]").forEach(el => el.addEventListener("click", () => save(barOf(el), JSON.parse(el.dataset.change))));
    host.querySelectorAll("[data-set]").forEach(el => el.addEventListener("change", () => save(barOf(el), {[el.dataset.set]: el.value})));
    byId("freeShoutoutAdd").addEventListener("submit", event => {
      event.preventDefault();
      save(event.currentTarget.elements.club.value.trim(), {});
    });
  }

  async function mountMaster() {
    const host = byId("freeShoutoutHost");
    if (!host) return;
    if (!bound) {
      bound = true;
      document.addEventListener("floqr:sos2fa-unlocked", () => { if (byId("freeShoutoutPanel")?.classList.contains("active")) mountMaster(); });
    }
    if (!unlocked()) { host.innerHTML = `<p class="sub small">Unlock Entity Management with SOS2FA to change free ShoutOuts.</p>`; return; }
    host.innerHTML = `<p class="sub small">Loading…</p>`;
    try { paintMaster(await call("getFreeShoutoutAdmin")); } catch (error) { host.innerHTML = `<p class="sub small">${esc(errorText(error))}</p>`; }
  }

  // ---------- Club Admin ----------

  async function mountVenue(clubId) {
    const host = byId("freeShoutoutVenueHost");
    if (!host || !clubId) return;
    let data;
    try { data = await call("getFreeShoutoutAdmin", {clubLocationId: clubId}); } catch (_) { host.innerHTML = `<p class="sub">${esc(t("failed", "That didn't work. Try again."))}</p>`; return; }
    const {bar, templates} = data;
    const venue = bar.venue;
    if (!venue) { host.innerHTML = `<p class="sub">${esc(t("venueOff", "Free ShoutOuts aren't set up here yet. FloqR sets them up with you."))}</p>`; return; }
    host.innerHTML = `<form>
      ${venue.checked ? "" : `<p class="sub"><strong>${esc(t("notChecked", "Nothing plays until FloqR has checked this venue."))}</strong></p>`}
      <label class="consent-line"><input type="checkbox" name="on"${venue.on ? " checked" : ""}/> <span>${esc(t("venueOn", "Take free ShoutOuts"))}</span></label>
      ${venue.approver === "venue" && bar.unitedStates ? `<label>${esc(t("who", "Who approves"))} <select name="venueApprover">${options({person: esc(t("person", "A person")), gemini: esc(t("gemini", "Gemini, and a person when it isn't sure"))}, venue.venueApprover)}</select></label>` : ""}
      <fieldset><legend>${esc(t("templates", "Templates people can use for free"))}</legend>
        ${Object.entries(templates).map(([id, row]) => `<label class="consent-line"><input type="checkbox" name="template" value="${esc(id)}"${venue.templateIds.includes(id) ? " checked" : ""}/> <span>${esc(row.name)}</span></label>`).join("")}</fieldset>
      <div class="queue-actions"><button class="primary" type="submit">${esc(t("save", "Save"))}</button>
        <a class="buttonlike" href="./approve-shoutouts.html?location=${encodeURIComponent(clubId)}">${esc(t("phone", "Approval page for staff phones"))}</a></div>
      <p class="status" role="status" aria-live="polite"></p></form>`;
    const form = host.querySelector("form");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const button = form.querySelector("button");
      const status = form.querySelector("[role=status]");
      const change = {on: form.elements.on.checked, templateIds: [...form.querySelectorAll("[name=template]:checked")].map(box => box.value)};
      if (form.elements.venueApprover) change.venueApprover = form.elements.venueApprover.value;
      button.disabled = true;
      try { await call("saveFreeShoutoutAdmin", {clubLocationId: clubId, change}); status.textContent = t("saved", "Saved."); }
      catch (_) { status.textContent = t("failed", "That didn't work. Try again."); }
      button.disabled = false;
    });
  }

  root.FLOQRFreeShoutouts = {mountMaster, mountVenue, decide, waiting, reviewText, t};
})(window);
