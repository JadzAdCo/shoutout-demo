/* FLOQR Club Admin — floor-map draft from FloqMedia Spatial Studio ("Publish to venue").
   Owner decision Dec 13 2026: a published plan lands here as a draft. The admin reviews it,
   adds sections, prices and capacity, then turns it on for VIP reserV. Nothing goes live here. */
(function () {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const card = byId("clubFloorMapDraftCard");
  if (!card) return;

  const params = new URL(window.location.href).searchParams;
  const clubId = params.get("location") || params.get("club") || "";
  const status = byId("clubFloorMapDraftStatus");
  const body = byId("clubFloorMapDraftBody");

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
  }
  function setStatus(message) {
    if (status) status.textContent = message || "";
  }
  function callable(name) {
    return firebase.app().functions("us-central1").httpsCallable(name);
  }

  // Editor state for turning the draft into the VIP reserV map.
  let sections = [];
  let currency = "USD";
  let types = {};
  let currencies = ["USD"];
  let live = null;
  let drawing = null;
  let saveTimer = 0;

  const REASONS = {
    sections_required: "Draw at least one section on the map.",
    currency_required: "Choose the currency.",
    label_required: "Give the section a name or number.",
    label_duplicate: "Two sections have the same name.",
    type_required: "Choose the section type.",
    place_required: "Draw the section on the map.",
    capacity_required: "Enter the most guests (1 to 100).",
    included_required: "Enter the guests included (1 up to the most guests).",
    minimum_required: "Enter the minimum spend (at least 1.00).",
    deposit_required: "Enter the deposit (at least 1.00, no more than the minimum spend).",
    extra_fee_invalid: "Enter the extra-guest fee, or 0.",
    confirm_required: "Tick the box to confirm prices and capacity.",
    label_invalid: "Use letters or numbers in the section name.",
    map_too_large: "This map is too large to turn on. Publish a simpler drawing from Spatial Studio.",
    section_has_bookings: "Some sections you removed or renamed have bookings from today on. Keep their names until those nights pass:",
    off_has_bookings: "These tables are only on the Spatial Studio map and have bookings from today on. Keep the map on until those nights pass:"
  };

  const cents = (value) => {
    const n = Number(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(n) && String(value ?? "").trim() !== "" ? Math.round(n * 100) : null;
  };
  const amount = (c) => (Number.isFinite(c) ? (c / 100).toFixed(2) : "");
  const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

  /** Same rules as the server (functions/venue-floormap-core.js validateSections). */
  function problem(row, i) {
    if (!String(row.label || "").trim()) return "label_required";
    const key = String(row.label).trim().toLowerCase();
    if (sections.findIndex((r) => String(r.label || "").trim().toLowerCase() === key) !== i) return "label_duplicate";
    const table = String(row.label).trim().replace(/[\/\\#?[\]*]/g, "-").replace(/\s+/g, "-");
    if (!table || table === "." || table === ".." || /^__.*__$/.test(table)) return "label_invalid";
    if (sections.findIndex((r) => String(r.label || "").trim().replace(/[\/\\#?[\]*]/g, "-").replace(/\s+/g, "-").toLowerCase() === table.toLowerCase()) !== i) return "label_duplicate";
    if (!types[row.type]) return "type_required";
    const r = row.rect;
    if (!r || !(r.w >= 0.005 && r.h >= 0.005)) return "place_required";
    if (!whole(row.maxCapacity, 1, 100)) return "capacity_required";
    if (!whole(row.includedGuests, 1, row.maxCapacity)) return "included_required";
    if (!whole(row.minimumCents, 100, 100000000)) return "minimum_required";
    if (!whole(row.depositCents, 100, row.minimumCents)) return "deposit_required";
    if (!whole(row.extraGuestFeeCents ?? 0, 0, 10000000)) return "extra_fee_invalid";
    return "";
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await callable("saveVenueFloorMapSections")({clubId, sections, currency});
        const note = byId("clubFloorMapSaved");
        if (note) note.textContent = `Saved ${new Date().toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})}`;
      } catch (_) {
        const note = byId("clubFloorMapSaved");
        if (note) note.textContent = "Not saved. Check your connection.";
      }
    }, 800);
  }

  function drawBoxes() {
    const stage = byId("clubFloorMapStage");
    if (!stage) return;
    stage.querySelectorAll(".fm-box").forEach((n) => n.remove());
    sections.forEach((row, i) => {
      if (!row.rect) return;
      const box = document.createElement("div");
      box.className = "fm-box";
      box.style.cssText = `position:absolute;left:${row.rect.x * 100}%;top:${row.rect.y * 100}%;width:${row.rect.w * 100}%;height:${row.rect.h * 100}%;border:2px solid #16a34a;background:rgba(22,163,74,.18);color:#fff;font:600 12px/1.2 system-ui;padding:2px;pointer-events:none;text-shadow:0 1px 2px #000`;
      box.textContent = String(row.label || `#${i + 1}`);
      stage.append(box);
    });
  }

  function renderRows() {
    const host = byId("clubFloorMapSections");
    if (!host) return;
    const typeOptions = (sel) => `<option value="">Type</option>` + Object.entries(types).map(([k, v]) => `<option value="${esc(k)}"${k === sel ? " selected" : ""}>${esc(v)}</option>`).join("");
    host.innerHTML = sections.map((row, i) => {
      const issue = problem(row, i);
      return `<div class="fm-row" data-i="${i}" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;align-items:end;padding:8px 0;border-top:1px solid rgba(255,255,255,.12)">
        <label style="display:grid;gap:2px">Name<input data-k="label" value="${esc(row.label)}" maxlength="24" required/></label>
        <label style="display:grid;gap:2px">Type<select data-k="type" required>${typeOptions(row.type)}</select></label>
        <label style="display:grid;gap:2px">Most guests<input data-k="maxCapacity" type="number" min="1" max="100" step="1" value="${esc(row.maxCapacity ?? "")}" required/></label>
        <label style="display:grid;gap:2px">Guests included<input data-k="includedGuests" type="number" min="1" step="1" value="${esc(row.includedGuests ?? "")}" required/></label>
        <label style="display:grid;gap:2px">Minimum spend (${esc(currency)})<input data-k="minimumCents" data-money="1" inputmode="decimal" value="${esc(amount(row.minimumCents))}" required/></label>
        <label style="display:grid;gap:2px">Deposit (${esc(currency)})<input data-k="depositCents" data-money="1" inputmode="decimal" value="${esc(amount(row.depositCents))}" required/></label>
        <label style="display:grid;gap:2px">Fee per extra guest (${esc(currency)})<input data-k="extraGuestFeeCents" data-money="1" inputmode="decimal" value="${esc(amount(row.extraGuestFeeCents ?? 0))}"/></label>
        <button type="button" data-redraw="${i}">Redraw on map</button>
        <button type="button" data-remove="${i}">Remove</button>
        <p class="sub small" role="${issue ? "alert" : "status"}" style="grid-column:1/-1;margin:0">${issue ? esc(REASONS[issue]) : "Complete."}</p>
      </div>`;
    }).join("");
    host.querySelectorAll(".fm-row").forEach((rowEl) => {
      const i = Number(rowEl.dataset.i);
      rowEl.querySelectorAll("[data-k]").forEach((input) => {
        input.addEventListener("change", () => {
          const k = input.dataset.k;
          const v = input.value;
          if (input.dataset.money) sections[i][k] = cents(v);
          else if (k === "label" || k === "type") sections[i][k] = v.trim();
          else sections[i][k] = v === "" ? null : Number(v);
          // Update in place: rebuilding the rows here would pull the field out from under the cursor.
          refreshIssues();
          drawBoxes();
          renderSteps();
          scheduleSave();
        });
      });
    });
    host.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
      sections.splice(Number(b.dataset.remove), 1);
      renderAll();
      scheduleSave();
    }));
    host.querySelectorAll("[data-redraw]").forEach((b) => b.addEventListener("click", () => {
      drawing = {index: Number(b.dataset.redraw)};
      setStatus("Drag on the map to place this section.");
    }));
  }

  function refreshIssues() {
    document.querySelectorAll("#clubFloorMapSections .fm-row").forEach((rowEl) => {
      const i = Number(rowEl.dataset.i);
      const issue = sections[i] ? problem(sections[i], i) : "";
      const note = rowEl.querySelector("p");
      if (!note) return;
      note.textContent = issue ? REASONS[issue] : "Complete.";
      note.setAttribute("role", issue ? "alert" : "status");
    });
  }

  function renderSteps() {
    const issues = sections.map(problem);
    const allDone = sections.length > 0 && issues.every((x) => !x);
    const confirm = byId("clubFloorMapConfirm");
    const on = byId("clubFloorMapTurnOn");
    const steps = byId("clubFloorMapSteps");
    if (steps) {
      steps.innerHTML = [
        [sections.length > 0, "1. Draw each bookable section on the map"],
        [allDone, "2. Fill in every field for every section"],
        [allDone && !!confirm?.checked, "3. Confirm prices and capacity, then turn it on"]
      ].map(([ok, label]) => `<li>${ok ? "✓" : "○"} ${esc(label)}</li>`).join("");
    }
    if (confirm) confirm.disabled = !allDone;
    if (on) on.disabled = !(allDone && confirm?.checked);
  }

  function renderAll() {
    drawBoxes();
    renderRows();
    renderSteps();
  }

  function rectFrom(a, b) {
    const x = Math.max(0, Math.min(a.x, b.x)), y = Math.max(0, Math.min(a.y, b.y));
    return {x, y, w: Math.min(1, Math.max(a.x, b.x)) - x, h: Math.min(1, Math.max(a.y, b.y)) - y};
  }

  function bindDrawing() {
    const stage = byId("clubFloorMapStage");
    if (!stage) return;
    const at = (e) => {
      const r = stage.getBoundingClientRect();
      return {x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))};
    };
    let start = null;
    let ghost = null;
    stage.addEventListener("pointerdown", (e) => {
      if (!drawing) return;
      e.preventDefault();
      start = at(e);
      ghost = document.createElement("div");
      ghost.style.cssText = "position:absolute;border:2px dashed #facc15;pointer-events:none";
      stage.append(ghost);
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", (e) => {
      if (!start || !ghost) return;
      const r = rectFrom(start, at(e));
      ghost.style.left = `${r.x * 100}%`; ghost.style.top = `${r.y * 100}%`; ghost.style.width = `${r.w * 100}%`; ghost.style.height = `${r.h * 100}%`;
    });
    stage.addEventListener("pointerup", (e) => {
      if (!start || !drawing) return;
      const r = rectFrom(start, at(e));
      ghost?.remove();
      ghost = null;
      start = null;
      if (r.w < 0.005 || r.h < 0.005) {
        setStatus("Drag a larger box to place the section.");
        return;
      }
      const round = (v) => Math.round(v * 10000) / 10000;
      const rect = {x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h)};
      if (drawing.index >= 0 && sections[drawing.index]) sections[drawing.index].rect = rect;
      else sections.push({label: "", type: "", rect, maxCapacity: null, includedGuests: null, minimumCents: null, depositCents: null, extraGuestFeeCents: 0});
      drawing = null;
      setStatus("Now fill in the section's details below.");
      renderAll();
      scheduleSave();
    });
  }

  function render(data) {
    if (!body) return;
    const draft = data?.draft || null;
    live = data?.live || null;
    const inUseLabels = Array.isArray(data?.inUseLabels) ? data.inUseLabels : [];
    const eventNights = Array.isArray(data?.eventNights) ? data.eventNights : [];
    if (!draft) {
      body.innerHTML = live ? `<p class="sub small">A Spatial Studio map is live on VIP reserV (${esc(live.sections)} sections).</p><div class="queue-actions"><button type="button" id="clubFloorMapTurnOff">Turn off the Spatial Studio map</button></div>` : "";
      byId("clubFloorMapTurnOff")?.addEventListener("click", turnOff);
      setStatus(live ? "" : "No floor map waiting. In Spatial Studio (studio.floqmedia.com), open your plan and choose Publish to venue.");
      return;
    }
    types = data.sectionTypes || {};
    currencies = Array.isArray(data.currencies) && data.currencies.length ? data.currencies : ["USD"];
    sections = Array.isArray(draft.sections) ? draft.sections.map((r) => ({...r})) : [];
    currency = currencies.includes(draft.currency) ? draft.currency : currencies[0];
    // The drawing is shown as an image, so nothing inside the file can run on this page.
    const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(draft.svg || "")}`;
    const when = draft.publishedAt ? new Date(draft.publishedAt).toLocaleString() : "";
    body.innerHTML = `
      <p class="sub small"><strong>${esc(draft.name)}</strong> · ${esc(draft.widthM)} m × ${esc(draft.depthM)} m · scale ${esc(draft.scale)} · from Spatial Studio ${esc(when)}${live ? " · <strong>live on VIP reserV</strong>" : " · draft"}</p>
      ${inUseLabels.length ? `<p class="sub small">Tables guests book now: ${esc(inUseLabels.join(", "))}. Give a section the same name to keep that table's bookings and event-night prices.</p>` : ""}
      ${eventNights.length ? `<p class="sub small">Event nights with their own table prices: ${esc(eventNights.map((e) => `${e.name || e.night} (${e.night}, ${e.currency})`).join("; "))}. Those prices carry over for tables with the same name if you keep the currency ${esc(eventNights[0].currency)}. Otherwise those nights use the prices you enter here.</p>` : ""}
      <ol id="clubFloorMapSteps" class="sub small" style="list-style:none;padding:0"></ol>
      <div id="clubFloorMapStage" style="position:relative;touch-action:none;user-select:none;max-width:100%;background:#fff;border-radius:8px;overflow:hidden">
        <img alt="Floor map draft: ${esc(draft.name)}" src="${src}" style="display:block;width:100%;height:auto" draggable="false"/>
      </div>
      <div class="queue-actions" style="margin-top:10px">
        <button type="button" id="clubFloorMapAdd">Draw a section</button>
        <label>Currency <select id="clubFloorMapCurrency">${currencies.map((c) => `<option${c === currency ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
        <span id="clubFloorMapSaved" class="sub small"></span>
      </div>
      <div id="clubFloorMapSections"></div>
      <label class="sub small" style="display:flex;gap:6px;margin-top:10px"><input type="checkbox" id="clubFloorMapConfirm"/> I checked every section's prices and capacity. Guests will book with these.</label>
      <div class="queue-actions" style="margin-top:10px">
        <button type="button" id="clubFloorMapTurnOn">Turn on for VIP reserV</button>
        ${live ? `<button type="button" id="clubFloorMapTurnOff">Turn off the Spatial Studio map</button>` : ""}
        <a id="clubFloorMapDraftDownload" download="${esc(draft.name || "floor-map")}.svg" href="${src}">Download SVG</a>
        <button type="button" id="clubFloorMapDraftDiscard">Discard draft</button>
      </div>`;
    byId("clubFloorMapAdd")?.addEventListener("click", () => {
      drawing = {index: -1};
      setStatus("Drag on the map to draw the section.");
    });
    byId("clubFloorMapCurrency")?.addEventListener("change", (e) => {
      currency = e.target.value;
      renderAll();
      scheduleSave();
    });
    byId("clubFloorMapConfirm")?.addEventListener("change", renderSteps);
    byId("clubFloorMapTurnOn")?.addEventListener("click", turnOn);
    byId("clubFloorMapTurnOff")?.addEventListener("click", turnOff);
    byId("clubFloorMapDraftDiscard")?.addEventListener("click", discard);
    bindDrawing();
    renderAll();
    setStatus(sections.length ? "" : "Press Draw a section, then drag a box over each bookable table, booth or area.");
  }

  async function turnOn() {
    const btn = byId("clubFloorMapTurnOn");
    if (btn) btn.disabled = true;
    setStatus("Turning on…");
    try {
      clearTimeout(saveTimer);
      const res = await callable("turnOnVenueFloorMap")({clubId, sections, currency, confirmed: byId("clubFloorMapConfirm")?.checked === true});
      const count = res?.data?.sections || sections.length;
      setStatus(`Live on VIP reserV with ${count} section${count === 1 ? "" : "s"}. Guests see it within a minute.`);
      await load({keepStatus: true});
    } catch (err) {
      const reason = String(err?.message || "");
      const index = err?.details?.index;
      const labels = Array.isArray(err?.details?.labels) ? ` ${err.details.labels.join(", ")}.` : "";
      setStatus(`${REASONS[reason] || "It did not turn on. Try again."}${labels}${Number.isInteger(index) && index >= 0 ? ` (section ${index + 1})` : ""}`);
      renderSteps();
    }
  }

  async function turnOff() {
    try {
      await callable("turnOffVenueFloorMap")({clubId});
      setStatus("The Spatial Studio map is off. VIP reserV uses the venue's previous map, if it has one.");
      await load({keepStatus: true});
    } catch (err) {
      const reason = String(err?.message || "");
      const labels = Array.isArray(err?.details?.labels) ? ` ${err.details.labels.join(", ")}.` : "";
      setStatus(`${REASONS[reason] || "It did not turn off. Try again."}${labels}`);
    }
  }

  async function load({keepStatus = false} = {}) {
    if (!clubId) {
      setStatus("Open this page for a venue to see its floor-map draft.");
      return;
    }
    const before = status?.textContent || "";
    setStatus("Loading floor-map draft…");
    try {
      const res = await callable("getVenueFloorMapDraft")({clubId});
      render(res?.data || null);
      if (keepStatus) setStatus(before);
    } catch (err) {
      setStatus(/permission-denied/.test(String(err?.code || "")) ? "Only this venue's admins can see its floor-map draft." : "The floor-map draft did not load. Try again.");
    }
  }

  async function discard() {
    const btn = byId("clubFloorMapDraftDiscard");
    if (btn) btn.disabled = true;
    try {
      await callable("discardVenueFloorMapDraft")({clubId});
      await load();
    } catch (_) {
      if (btn) btn.disabled = false;
      setStatus("The draft was not discarded. Try again.");
    }
  }

  function start() {
    if (!window.firebase?.apps?.length) {
      setTimeout(start, 300);
      return;
    }
    firebase.auth().onAuthStateChanged((user) => {
      if (user) {
        load();
        return;
      }
      // Signed out: never leave the previous admin's draft on screen.
      if (body) body.innerHTML = "";
      setStatus("");
    });
  }
  start();
})();
