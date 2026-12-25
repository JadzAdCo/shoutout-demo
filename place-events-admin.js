/* Master Admin — SMART · Events and venues (s3.5.088, ADR 0033).
   Events shown on Place SMARTview cards ("Top events"): artist, event, venue, start and end in the venue's own time zone,
   ticket link, artist YouTube / Instagram handles and follower counts (typed in, with the date they were read).
   Ranking happens on the server: the larger of the two counts, pinned first, one event per artist, this week or this month.
   Venues and their types are edited with the place in SMARTview Studio (box "Venues").
   Writes go only through audited callables (SOS2FA + reason): savePlaceEvent / deletePlaceEvent. */
(function (root) {
  "use strict";
  if (root.FLOQRPlaceEventsAdmin) return;

  const t = (key, fallback) => {
    try {
      const out = root.FLOQRI18n?.t?.(key);
      if (out && out !== key) return out;
    } catch (_) {}
    return fallback;
  };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[c]));
  const byId = id => document.getElementById(id);

  /* Time zone suggested for each city the first time it is picked. The admin can type any IANA zone. */
  const PLACE_ZONES = {
    "washington-dc": "America/New_York", "new-york": "America/New_York", miami: "America/New_York",
    "miami-beach": "America/New_York", atlanta: "America/New_York", seattle: "America/Los_Angeles",
    vegas: "America/Los_Angeles", cancun: "America/Cancun", london: "Europe/London", paris: "Europe/Paris",
    monaco: "Europe/Monaco", milan: "Europe/Rome", barcelona: "Europe/Madrid", madrid: "Europe/Madrid",
    ibiza: "Europe/Madrid", lisbon: "Europe/Lisbon", mykonos: "Europe/Athens", bali: "Asia/Makassar",
    bangkok: "Asia/Bangkok", phuket: "Asia/Bangkok"
  };
  const ZONE_CHOICES = Array.from(new Set(Object.values(PLACE_ZONES))).sort();

  const state = {places: [], placeId: "", events: [], editingId: "", loaded: false};

  function status(text) {
    const el = byId("seStatus");
    if (el) el.textContent = text || "";
  }

  async function plainCall(name, data) {
    const fn = root.firebase?.app?.().functions("us-central1").httpsCallable(name);
    if (!fn) throw new Error("Functions SDK missing.");
    return fn(data || {});
  }

  async function auditedCall(name, data) {
    const studio = root.FLOQRSmartVisualStudio;
    if (!studio?.studioCallable) throw new Error("SMARTvisual Studio module missing.");
    return studio.studioCallable(name, data || {});
  }

  async function askReason(summary) {
    const prompt = root.FLOQRReasonPrompt;
    if (!prompt?.ask) {
      status(t("se.needReason", "Reason prompt module missing — nothing was saved."));
      return null;
    }
    return prompt.ask({summary, minLength: 8});
  }

  /* ---------- time zone helpers ---------- */

  function offsetMs(ms, zone) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    }).formatToParts(new Date(ms));
    const o = {};
    parts.forEach(p => { o[p.type] = p.value; });
    return Date.UTC(Number(o.year), Number(o.month) - 1, Number(o.day), Number(o.hour), Number(o.minute), Number(o.second)) - ms;
  }

  /* "2026-12-27T22:00" typed in the venue's zone -> UTC milliseconds. */
  function zonedToMs(local, zone) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(local || ""));
    if (!m) return 0;
    const base = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
    let guess = base;
    for (let i = 0; i < 2; i += 1) guess = base - offsetMs(guess, zone);
    return guess;
  }

  function msToZoned(ms, zone) {
    if (!ms) return "";
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
    }).formatToParts(new Date(ms));
    const o = {};
    parts.forEach(p => { o[p.type] = p.value; });
    return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`;
  }

  function validZone(zone) {
    try {
      new Intl.DateTimeFormat("en-US", {timeZone: zone}).format(new Date(0));
      return true;
    } catch (_) {
      return false;
    }
  }

  function whenLabel(row) {
    try {
      return new Intl.DateTimeFormat(undefined, {
        weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: row.timeZone || "UTC"
      }).format(new Date(row.startAtMs));
    } catch (_) {
      return new Date(row.startAtMs).toISOString();
    }
  }

  const reachOf = row => Math.max(Number(row.youtubeSubscribers) || 0, Number(row.instagramFollowers) || 0);

  /* ---------- screen ---------- */

  function renderShell() {
    const host = byId("seBody");
    if (!host) return;
    const placeOptions = state.places.map(p => (
      `<option value="${esc(p.canonicalId)}"${p.canonicalId === state.placeId ? " selected" : ""}>${esc(p.displayName)} (${esc(p.canonicalId)})</option>`
    )).join("");
    host.innerHTML = `
      <div class="se-grid">
        <aside class="card se-col">
          <label>${esc(t("se.place", "Place"))}
            <select id="sePlace">${placeOptions}</select></label>
          <div id="seList" class="se-list" role="list"></div>
        </aside>
        <div class="card se-col">
          <h3 id="seFormTitle"></h3>
          <label>${esc(t("se.artist", "Headline artist"))}<input id="seArtist" type="text" maxlength="120"></label>
          <label>${esc(t("se.eventName", "Event name (optional)"))}<input id="seEventName" type="text" maxlength="160"></label>
          <label>${esc(t("se.venue", "Venue"))}<input id="seVenue" type="text" maxlength="120"></label>
          <label>${esc(t("se.zone", "Venue time zone"))}<input id="seZone" type="text" list="seZones" maxlength="64"></label>
          <datalist id="seZones">${ZONE_CHOICES.map(z => `<option value="${esc(z)}"></option>`).join("")}</datalist>
          <label>${esc(t("se.start", "Starts (venue's local time)"))}<input id="seStart" type="datetime-local"></label>
          <label>${esc(t("se.end", "Ends (optional; 6 hours after the start if empty)"))}<input id="seEnd" type="datetime-local"></label>
          <label>${esc(t("se.ticket", "Ticket link (https only)"))}<input id="seTicket" type="url" maxlength="300"></label>
          <label>${esc(t("se.yt", "Artist YouTube handle"))}<input id="seYtHandle" type="text" maxlength="80"></label>
          <label>${esc(t("se.ytCount", "YouTube subscribers (public count)"))}<input id="seYtCount" type="number" min="0" step="1"></label>
          <label>${esc(t("se.ig", "Artist Instagram handle"))}<input id="seIgHandle" type="text" maxlength="80"></label>
          <label>${esc(t("se.igCount", "Instagram followers (public count)"))}<input id="seIgCount" type="number" min="0" step="1"></label>
          <label>${esc(t("se.asOf", "Counts read on"))}<input id="seAsOf" type="date"></label>
          <label class="se-check"><input id="sePinned" type="checkbox"> ${esc(t("se.pin", "Pin: always show first"))}</label>
          <label class="se-check"><input id="seHidden" type="checkbox"> ${esc(t("se.hide", "Hide from the card"))}</label>
          <p class="sub small">${esc(t("se.help", "Ranking uses the larger of the two counts. One event per artist is shown; this week, or this month when fewer than two fall in the week. An event is removed one day after it ends."))}</p>
          <p class="se-actions">
            <button type="button" id="seSave">${esc(t("se.save", "Save event"))}</button>
            <button type="button" id="seDelete" hidden>${esc(t("se.delete", "Delete event"))}</button>
            <button type="button" id="seClear" hidden>${esc(t("se.clear", "Start a new event"))}</button>
          </p>
        </div>
      </div>`;
    byId("sePlace")?.addEventListener("change", event => selectPlace(event.target.value));
    byId("seSave")?.addEventListener("click", () => saveEvent().catch(err => status(err?.message || "Save failed")));
    byId("seDelete")?.addEventListener("click", () => deleteEvent().catch(err => status(err?.message || "Delete failed")));
    byId("seClear")?.addEventListener("click", () => fillForm(null));
    fillForm(null);
    renderList();
  }

  function renderList() {
    const host = byId("seList");
    if (!host) return;
    const now = Date.now();
    const rows = state.events.slice().sort((a, b) => a.startAtMs - b.startAtMs);
    if (!rows.length) {
      host.innerHTML = `<p class="sub small">${esc(t("se.none", "No events for this place yet."))}</p>`;
      return;
    }
    host.innerHTML = rows.map(row => {
      const past = row.endAtMs && row.endAtMs < now;
      const flags = [row.pinned ? t("se.flagPinned", "pinned") : "", row.hidden ? t("se.flagHidden", "hidden") : "", past ? t("se.flagPast", "ended") : ""].filter(Boolean).join(", ");
      const reach = reachOf(row);
      return `<button type="button" role="listitem" class="se-row${row.eventId === state.editingId ? " active" : ""}" data-se-id="${esc(row.eventId)}">
        <strong>${esc(row.artistName || row.eventName)}</strong>
        <span>${esc(whenLabel(row))}${row.venueName ? " · " + esc(row.venueName) : ""}</span>
        <span>${esc(reach ? reach.toLocaleString() + " " + t("se.reach", "reach") : t("se.noReach", "no reach count"))}${flags ? " · " + esc(flags) : ""}</span>
      </button>`;
    }).join("");
    host.querySelectorAll("[data-se-id]").forEach(btn => btn.addEventListener("click", () => {
      fillForm(state.events.find(e => e.eventId === btn.getAttribute("data-se-id")) || null);
    }));
  }

  function fillForm(row) {
    state.editingId = row ? row.eventId : "";
    const zone = row?.timeZone || PLACE_ZONES[state.placeId] || "UTC";
    const set = (id, value) => { const el = byId(id); if (el) el.value = value == null ? "" : value; };
    set("seArtist", row?.artistName); set("seEventName", row?.eventName); set("seVenue", row?.venueName);
    set("seZone", zone);
    set("seStart", row ? msToZoned(row.startAtMs, zone) : "");
    set("seEnd", row && row.endAtMs ? msToZoned(row.endAtMs, zone) : "");
    set("seTicket", row?.ticketUrl);
    set("seYtHandle", row?.youtubeHandle); set("seYtCount", row?.youtubeSubscribers || "");
    set("seIgHandle", row?.instagramHandle); set("seIgCount", row?.instagramFollowers || "");
    set("seAsOf", row?.reachAsOf);
    const pin = byId("sePinned"); if (pin) pin.checked = !!row?.pinned;
    const hide = byId("seHidden"); if (hide) hide.checked = !!row?.hidden;
    const title = byId("seFormTitle");
    if (title) title.textContent = row ? t("se.editing", "Edit event") : t("se.adding", "New event");
    const del = byId("seDelete"); if (del) del.hidden = !row;
    const clear = byId("seClear"); if (clear) clear.hidden = !row;
    renderListActive();
  }

  function renderListActive() {
    document.querySelectorAll("#seList [data-se-id]").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-se-id") === state.editingId);
    });
  }

  function readForm() {
    const v = id => String(byId(id)?.value || "").trim();
    const zone = v("seZone") || "UTC";
    if (!validZone(zone)) throw new Error(t("se.badZone", "That time zone is not valid. Example: America/New_York."));
    const startAtMs = zonedToMs(v("seStart"), zone);
    if (!startAtMs) throw new Error(t("se.needStart", "Enter the start date and time."));
    const endAtMs = v("seEnd") ? zonedToMs(v("seEnd"), zone) : 0;
    if (endAtMs && endAtMs <= startAtMs) throw new Error(t("se.badEnd", "The end must be after the start."));
    if (!v("seArtist") && !v("seEventName")) throw new Error(t("se.needName", "Enter the artist or the event name."));
    return {
      eventId: state.editingId || "",
      placeId: state.placeId,
      artistName: v("seArtist"), eventName: v("seEventName"), venueName: v("seVenue"),
      timeZone: zone, startAtMs, endAtMs,
      ticketUrl: v("seTicket"),
      youtubeHandle: v("seYtHandle"), youtubeSubscribers: Number(v("seYtCount")) || 0,
      instagramHandle: v("seIgHandle"), instagramFollowers: Number(v("seIgCount")) || 0,
      reachAsOf: v("seAsOf"),
      pinned: byId("sePinned")?.checked ? 1 : 0,
      hidden: byId("seHidden")?.checked ? 1 : 0
    };
  }

  async function saveEvent() {
    let payload;
    try { payload = readForm(); } catch (err) { status(err.message); return; }
    const reason = await askReason(t("se.reasonSave", "Events and venues: save event"));
    if (reason == null) { status(t("se.cancelled", "Cancelled — nothing was saved.")); return; }
    status(t("se.saving", "Saving…"));
    await auditedCall("savePlaceEvent", {...payload, reason});
    status(t("se.saved", "Saved."));
    state.editingId = "";
    await loadEvents();
    fillForm(null);
  }

  async function deleteEvent() {
    if (!state.editingId) return;
    const reason = await askReason(t("se.reasonDelete", "Events and venues: delete event"));
    if (reason == null) { status(t("se.cancelled", "Cancelled — nothing was saved.")); return; }
    status(t("se.deleting", "Deleting…"));
    await auditedCall("deletePlaceEvent", {eventId: state.editingId, reason});
    status(t("se.deleted", "Deleted."));
    state.editingId = "";
    await loadEvents();
    fillForm(null);
  }

  async function loadEvents() {
    try {
      const res = await plainCall("listPlaceEvents", {placeId: state.placeId});
      state.events = Array.isArray(res?.data?.rows) ? res.data.rows : [];
    } catch (err) {
      state.events = [];
      status(err?.message || "Could not load events.");
    }
    renderList();
  }

  async function selectPlace(placeId) {
    state.placeId = placeId;
    state.editingId = "";
    fillForm(null);
    await loadEvents();
  }

  async function load() {
    if (state.loaded) return;
    state.loaded = true;
    status(t("se.loading", "Loading…"));
    try {
      const res = await plainCall("listSmartViewPlaces", {});
      state.places = Array.isArray(res?.data?.rows) ? res.data.rows : [];
    } catch (err) {
      state.places = [];
      status(err?.message || "Could not load places.");
    }
    state.placeId = state.places[0]?.canonicalId || "";
    renderShell();
    if (state.placeId) await loadEvents();
    status("");
  }

  root.FLOQRPlaceEventsAdmin = {load, state, zonedToMs, msToZoned};

  document.addEventListener("click", event => {
    const tab = event.target.closest && event.target.closest('[data-panel="smartEvents"]');
    if (tab) load().catch(err => status(err?.message || "Load failed"));
  });
})(typeof window !== "undefined" ? window : this);
