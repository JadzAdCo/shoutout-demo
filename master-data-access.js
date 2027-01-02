/* Master Admin → Security → Data access requests (ADR 0069). Staff ask, the patron answers in FLOQR, and only then can the details
 * be opened, for 15 minutes at a time. The details live in this page only while the window is open: they are never stored here. */
(function (root) {
  "use strict";
  const SCOPE = "entityManagement";
  const CHECK_MS = 15000;
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const unlocked = () => !!root.FLOQRSOS2FA?.isUnlocked?.(SCOPE);
  const call = async (name, data) => (await root.firebase.app().functions("us-central1").httpsCallable(name)({...data, sos2faSessionId: root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || ""})).data || {};
  const when = ms => (ms ? new Date(ms).toLocaleString() : "");
  const GROUPS = {contact: "Name, email and phone number", address: "Saved address", profile: "Language, country, age range and travel", signIn: "Sign-in methods, account status and last sign-in"};
  const REASONS = {help: "To answer their question", signIn: "To fix a sign-in problem", payment: "To fix a payment problem", other: "Another reason"};
  const STATES = {pending: "Waiting for the patron", allowed: "The patron said yes", refused: "The patron said no", stopped: "Stopped", expired: "No answer, so no access", ended: "The yes has run out"};
  const FIELDS = {
    displayName: "Name", email: "Email", phone: "Phone", taxiStreetNumber: "Street number", taxiStreetName: "Street", taxiCity: "City", taxiRegion: "State or region",
    taxiPostalCode: "Postal code", countryCode: "Country code", preferredLanguage: "Language", residenceCountry: "Country of residence", ageBand: "Age range",
    priorTravels: "Past travel", futureTravelDestinations: "Travel plans", emailVerified: "Email confirmed", phoneVerified: "Phone confirmed", accountStatus: "Account status",
    signInMethods: "Sign-in methods", createdAt: "Account created", lastSignInAt: "Last sign-in", disabled: "Account disabled"
  };
  const ERRORS = {
    own_account: "You can't approve your own request, so this can't be your own account.", no_account: "No active account has that ID.",
    unavailable: "This feature is off for that patron. Change its stage in Features, Release Control.", already_open: "There is already an open request to this patron.",
    said_no: "This patron said no or stopped access in the last 24 hours. Try again after that.", too_many: "This patron has already had 3 requests in 7 days.",
    needs_passkey: "Unlock again with your passkey first. The unlock must be less than 15 minutes old.", not_allowed: "The patron hasn't allowed this, stopped it, or their yes has run out.",
    no_ai: "AI agents can't use this page.", incomplete: "Tick at least one kind of detail, choose a reason and write at least 10 characters."
  };
  let bound = false;
  let open = null; // {id, untilMs, details}
  let timers = [];

  function say(message, bad = false) {
    const el = byId("dataAccessStatus");
    if (el) { el.textContent = message; el.classList.toggle("is-error", bad); }
  }
  const fail = error => say(ERRORS[error?.message] || "That didn't work. Try again.", true);

  /** Takes the details out of the page and out of memory. */
  function close(message = "") {
    timers.forEach(clearInterval);
    timers = [];
    open = null;
    const box = byId("dataAccessOpen");
    if (box) box.innerHTML = "";
    if (message) say(message);
  }

  function noticeText(notice) {
    if (!notice?.channel) return "No email or text: this patron has no confirmed address or number. They see it in their FLOQR Inbox.";
    const kind = notice.channel === "sms" ? "Text" : "Email";
    if (notice.sent) return `${kind} sent. They also see it in their FLOQR Inbox.`;
    return notice.sender === "stand-in" ? `${kind} not sent: no sender is connected yet. They see it in their FLOQR Inbox.` : `${kind} failed. They see it in their FLOQR Inbox.`;
  }

  function card(r) {
    return `<article class="queue-item" data-request="${esc(r.id)}">
      <strong>${esc(STATES[r.state] || r.state)}</strong> <small>Asked ${esc(when(r.createdAtMs))}</small>
      <p class="sub small">Account ${esc(r.patronUid)}</p>
      <p>${esc(REASONS[r.reason] || r.reason)}. ${esc(r.note)}</p>
      <p class="sub small">Asked for: ${esc(r.groups.map(key => GROUPS[key]).join("; "))}${r.allowed.length ? `<br/>Allowed: ${esc(r.allowed.map(key => GROUPS[key]).join("; "))}` : ""}</p>
      <p class="sub small">${esc(noticeText(r.notice))}</p>
      ${r.state === "allowed" ? `<p class="sub small">Until ${esc(when(r.consentUntilMs))}. Times opened: ${r.openedAtMs.length}.</p>` : ""}
      ${["pending", "allowed"].includes(r.state) ? `<div class="queue-actions">${r.state === "allowed" ? `<button type="button" class="primary" data-do="open">Open for 15 minutes</button>` : ""}<button type="button" data-do="stop">${r.state === "allowed" ? "I'm done, end it" : "Take the request back"}</button></div>` : ""}
    </article>`;
  }

  const FORM = `<form id="dataAccessForm">
      <p class="sub">Try to fix the problem without their details first. If you can't, ask here. The patron answers in FLOQR; you can't answer for them.</p>
      <label>Account ID <input name="patronUid" required maxlength="128" autocomplete="off"/></label>
      <fieldset><legend>What you need to see</legend><div class="profile-grid">${Object.entries(GROUPS).map(([key, label]) => `<label class="consent-checkbox"><input type="checkbox" name="groups" value="${key}"/><span>${esc(label)}</span></label>`).join("")}</div></fieldset>
      <label>Reason <select name="reason" required><option value="">Choose</option>${Object.entries(REASONS).map(([key, label]) => `<option value="${key}">${esc(label)}</option>`).join("")}</select></label>
      <label>Why, in your own words (the patron reads this) <textarea name="note" required minlength="10" maxlength="300"></textarea></label>
      <label>Tell them by <select name="channel"><option value="email">Email</option><option value="sms">Text message</option></select></label>
      <div class="queue-actions"><button type="submit" class="primary">Ask the patron</button></div>
    </form>
    <div id="dataAccessOpen"></div>
    <h3>Your requests</h3><div id="dataAccessRows"></div>`;

  async function load() {
    const {requests} = await call("listDataAccessRequests", {});
    byId("dataAccessRows").innerHTML = requests.map(card).join("") || `<p class="sub">No requests yet.</p>`;
  }

  async function ask(form) {
    const data = new FormData(form);
    const button = form.querySelector("[type=submit]");
    button.disabled = true;
    try {
      const {request} = await call("createDataAccessRequest", {
        patronUid: String(data.get("patronUid")).trim(), groups: data.getAll("groups"), reason: data.get("reason"), note: data.get("note"), channel: data.get("channel")
      });
      form.reset();
      say(`Asked. ${noticeText(request.notice)}`);
      await load();
    } catch (error) { fail(error); }
    button.disabled = false;
  }

  function show() {
    const left = Math.max(0, open.untilMs - Date.now());
    const line = byId("dataAccessLeft");
    if (!left) return close("Closed: the 15 minutes are over.");
    if (line) line.textContent = `Closes in ${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
  }

  async function openDetails(id) {
    close();
    const result = await call("openDataAccess", {id});
    open = {id, untilMs: result.openUntilMs};
    byId("dataAccessOpen").innerHTML = `<section class="queue-item"><h3>Details the patron allowed</h3>
      <p class="sub small"><span id="dataAccessLeft"></span>. Don't copy, photograph or share them, and don't have an AI agent working in this browser.</p>
      ${Object.entries(result.details).map(([group, fields]) => `<h4>${esc(GROUPS[group])}</h4><dl>${Object.entries(fields).map(([field, value]) => `<dt>${esc(FIELDS[field] || field)}</dt><dd>${esc(Array.isArray(value) ? value.join(", ") : value === "" ? "Not given" : typeof value === "object" ? JSON.stringify(value) : value)}</dd>`).join("")}</dl>`).join("")}
      <div class="queue-actions"><button type="button" data-do="hide">Hide now</button></div></section>`;
    show();
    timers = [setInterval(show, 1000), setInterval(async () => {
      // A Stop by the patron, or no answer from the server, hides the details.
      const still = await call("checkDataAccess", {id}).catch(() => ({open: false}));
      if (open?.id === id && !still.open) { close("Closed: the patron stopped access, or it couldn't be checked."); load().catch(() => {}); }
    }, CHECK_MS)];
  }

  function mount() {
    const host = byId("dataAccessHost");
    if (!host) return;
    if (!bound) {
      bound = true;
      document.addEventListener("floqr:sos2fa-unlocked", () => { if (byId("dataAccessPanel")?.classList.contains("active")) mount(); });
      document.addEventListener("visibilitychange", () => { if (document.hidden && open) close("Hidden because you left this page. Open it again if you still need it."); });
      root.addEventListener("pagehide", () => close());
      document.addEventListener("click", event => { if (open && event.target.closest(".admin-tab,.admin-subtab")) close(); }, true);
      host.addEventListener("submit", event => { event.preventDefault(); ask(event.target); });
      host.addEventListener("click", async event => {
        const button = event.target.closest("button[data-do]");
        if (!button) return;
        const id = button.closest("[data-request]")?.dataset.request;
        say("");
        if (button.dataset.do === "hide") return close("Hidden.");
        button.disabled = true;
        try {
          if (button.dataset.do === "open") await openDetails(id);
          else { close(); await call("stopDataAccess", {id}); }
          await load();
        } catch (error) { fail(error); button.disabled = false; }
      });
    }
    close();
    if (!unlocked()) { host.innerHTML = `<p class="sub small">Unlock with SOS2FA to ask a patron or open what they allowed.</p>`; return; }
    say("");
    host.innerHTML = FORM;
    load().catch(fail);
  }

  root.FLOQRDataAccessAdmin = {mount};
})(window);
