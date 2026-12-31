/* Master Admin — SMARTview Studio (beta, s3.4.002).
   One screen per SMARTview type: pick → edit → see the full card and its mini side by side → save.
   Writes only through existing audited callables (SOS2FA + reason):
     Place  : saveSmartViewPlace / publishSmartViewPlace (content) + setSmartVisualOverride placeSmartView:<id> (look)
     Venue  : setSmartVisualOverride placeSmartView:venue:<id> (this venue only) or placeSmartView:venue (all venues)
     Event  : setSmartVisualOverride placeSmartView:event:<venue>:<event> (this event only) or placeSmartView:event (all events)
     People : read-only preview — the patron owns their People SMARTview; the mini tone comes from the shared gender datapoint
     Room   : preview of the Room mini and rules; Room look follows the room title (SMARTvisuals resolver)
   The old SMARTvisual Studio tab stays for asset upload / review / publish. */
(function (root) {
  "use strict";
  if (root.FLOQRSmartViewStudioV2) return;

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

  const TYPES = [
    {id: "place", label: "Place"},
    {id: "venue", label: "Venue"},
    {id: "event", label: "Event"},
    {id: "people", label: "People"},
    {id: "room", label: "Room"}
  ];

  const state = {
    type: "place",
    places: [],
    venues: [],
    selectedId: "",
    row: null,
    look: {backgroundId: "", backgroundIds: [], stencilId: "", tags: []},
    scope: "one",
    eventIndex: 0,
    edit: {things: [], security: [], commute: [], venues: [], backgrounds: [], removed: []},
    loaded: false
  };

  /* Same keys as functions/bot-dee-tools.js venueLookKey / eventLookKey. */
  function venueLookKey(venueId) {
    return `placeSmartView:venue:${String(venueId || "").trim().slice(0, 58)}`;
  }

  function eventLookKey(venueId, eventName) {
    const slug = String(eventName || "").toLowerCase().normalize("NFD").replace(/\p{M}+/gu, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
    return `placeSmartView:event:${String(venueId || "").trim().slice(0, 32)}:${slug}`;
  }

  function lookKeyFor(kind) {
    const v = state.row;
    if (state.scope === "all" || !v) return `placeSmartView:${kind}`;
    if (kind === "event") {
      const ev = (v.events || [])[state.eventIndex];
      return ev ? eventLookKey(v.id, ev.eventName) : `placeSmartView:event`;
    }
    return venueLookKey(v.id);
  }

  function sv() {
    return root.FLOQRBotDeeSmartView || null;
  }

  function catalog() {
    return root.FLOQRSmartVisualsCatalog || {assets: []};
  }

  function published(type) {
    return (catalog().assets || []).filter(a => a && a.type === type && a.approvalStatus === "published");
  }

  function lines(value) {
    return String(value || "").split(/\n+/).map(s => s.trim()).filter(Boolean);
  }

  function status(text) {
    const el = byId("svsStatus");
    if (el) el.textContent = text || "";
  }

  async function call(name, data) {
    const studio = root.FLOQRSmartVisualStudio;
    if (!studio?.studioCallable) throw new Error("SMARTvisual Studio module missing.");
    return studio.studioCallable(name, data || {});
  }

  async function plainCall(name, data) {
    const fn = root.firebase?.app?.().functions("us-central1").httpsCallable(name);
    if (!fn) throw new Error("Functions SDK missing.");
    return fn(data || {});
  }

  async function askReason(summary) {
    const prompt = root.FLOQRReasonPrompt;
    if (!prompt?.ask) {
      status(t("svs.needReason", "Reason prompt module missing — nothing was saved."));
      return null;
    }
    return prompt.ask({summary, minLength: 8});
  }

  /* ---------- data ---------- */

  async function loadPlaces() {
    try {
      const res = await plainCall("listSmartViewPlaces", {});
      state.places = Array.isArray(res?.data?.rows) ? res.data.rows : [];
    } catch (err) {
      state.places = [];
      status(err?.message || "Could not load places.");
    }
  }

  async function loadVenues() {
    try {
      const snap = await root.firebase.firestore().collection("clubLocations").limit(200).get();
      state.venues = snap.docs.map(doc => {
        const d = doc.data() || {};
        const events = (Array.isArray(d.events) ? d.events : []).filter(Boolean).slice(0, 8).map(ev => (
          typeof ev === "string" ? {eventName: ev} : {
            eventName: String(ev.eventName || ev.name || ""),
            eventDay: String(ev.eventDay || ev.day || ""),
            eventTime: String(ev.eventTime || ev.time || "")
          }
        )).filter(ev => ev.eventName);
        return {
          id: doc.id,
          name: String(d.locationName || d.brandName || d.name || doc.id),
          city: String(d.city || d.publicCity || ""),
          country: String(d.country || ""),
          address: String(d.streetAddress || d.fullAddress || d.address || d.locationLabel || ""),
          logoUrl: String(d.logoUrl || d.brandLogoUrl || ""),
          heroUrl: String(d.coverPhotoUrl || d.coverImageUrl || d.mainPhotoUrl || d.mainMediaUrl || ""),
          bio: String(d.description || d.publicBio || d.tagline || ""),
          events
        };
      }).sort((a, b) => a.name.localeCompare(b.name));
    } catch (err) {
      state.venues = [];
      status(err?.message || "Could not load venues.");
    }
  }

  async function loadLook(roomKey) {
    state.look = {backgroundId: "", backgroundIds: [], stencilId: "", tags: []};
    try {
      const snap = await root.firebase.firestore().collection("smartVisualOverrides").doc(roomKey).get();
      if (snap.exists) {
        const d = snap.data() || {};
        state.look = {
          backgroundId: String(d.backgroundId || ""),
          backgroundIds: Array.isArray(d.backgroundIds) ? d.backgroundIds.map(String).slice(0, 8) : [],
          stencilId: String(d.stencilId || ""),
          tags: Array.isArray(d.tags) ? d.tags.slice(0, 12) : []
        };
      }
    } catch (_) { /* unreadable: start empty */ }
  }

  /* ---------- previews ---------- */

  function backgroundUrl(id) {
    const asset = (catalog().assets || []).find(a => a.id === id);
    if (!asset) return "";
    return String(asset.studioPreviewSrc || (asset.path ? `./${asset.path}` : ""));
  }

  function placePayloadFromForm() {
    const id = state.selectedId || "place";
    const name = byId("svsPlaceName")?.value.trim() || id;
    readPlaceRows();
    const e = state.edit;
    const pic = e.backgrounds[0] || null;
    return {
      kind: "travel",
      title: name,
      summary: "",
      images: [],
      floqrPublicData: {
        city: name,
        placeFullName: byId("svsPlaceFullName")?.value.trim() || name,
        smartBackgroundId: pic ? `place-${id}-${pic.id}` : state.look.backgroundId,
        smartBackgroundUrl: pic ? pic.url : backgroundUrl(state.look.backgroundId),
        smartBackgroundLocked: pic ? 1 : 0,
        smartStencilId: state.look.stencilId,
        smartTags: state.look.tags,
        placeTabs: {
          things: e.things.filter(r => r.text).map(r => ({title: r.text})),
          security: e.security.filter(r => r.text).map(r => ({title: r.text})),
          commute: e.commute.filter(r => r.text).slice(0, 6).map(r => ({title: r.text}))
        }
      },
      actions: [],
      sources: [{provider: "floqr", reuseRights: "place"}]
    };
  }

  /* ---------- Place content as typed rows (ADR 0060) and pictures (ADR 0065) ---------- */

  const COMMUTE_KINDS = [["airport", "Airport"], ["transit", "Transit"], ["taxi", "Taxi"], ["late_night", "Late night"], ["other", "Other"]];
  const VENUE_TYPES = [["bigroom", "Big-room club"], ["underground", "Underground"], ["beach", "Beach or rooftop"], ["lounge", "Lounge or cocktail bar"], ["live", "Live music"], ["club", "Club"], ["other", "Other"]];
  const LIST_SPECS = {
    things: {max: 8, label: "Things to do", textMax: 240},
    security: {max: 12, label: "Security", textMax: 240},
    commute: {max: 6, label: "Commute", textMax: 240, kinds: COMMUTE_KINDS},
    venues: {max: 24, label: "Venues", textMax: 80, kinds: VENUE_TYPES}
  };
  const newId = () => Math.random().toString(36).slice(2, 10);

  function editFromRow(r) {
    const typed = r && r.schemaV === 2;
    const old = field => String(r && r[field] || "").split(/\n+/).map(x => x.trim()).filter(Boolean);
    const venueOld = old("venueList").map(line => {
      const p = line.split("|").map(x => x.trim());
      const type = VENUE_TYPES.some(v => v[0] === String(p[1] || "").toLowerCase()) ? p[1].toLowerCase() : "other";
      return {id: newId(), name: p[0], type, address: p[2] || ""};
    });
    return {
      things: typed && Array.isArray(r.things) ? r.things.map(x => ({...x})) : (r && Array.isArray(r.thingsToDo) ? r.thingsToDo : []).map(text => ({id: newId(), text})),
      security: typed && Array.isArray(r.security) ? r.security.map(x => ({...x})) : old("securityDetails").map(text => ({id: newId(), text})),
      commute: typed && Array.isArray(r.commute) ? r.commute.map(x => ({...x})) : old("commuteDetails").map(text => ({id: newId(), text, kind: "other"})),
      venues: typed && Array.isArray(r.venues) ? r.venues.map(x => ({...x})) : venueOld,
      backgrounds: r && Array.isArray(r.backgrounds) ? r.backgrounds.map(x => ({...x})) : [],
      removed: []
    };
  }

  function rowHtml(field, row) {
    const spec = LIST_SPECS[field];
    const sel = spec.kinds ? `<select data-svs-f="${field === "venues" ? "type" : "kind"}" aria-label="${esc(field === "venues" ? "Venue type" : "Kind")}">${spec.kinds.map(k => `<option value="${k[0]}"${k[0] === (row.type || row.kind) ? " selected" : ""}>${esc(k[1])}</option>`).join("")}</select>` : "";
    const main = field === "venues"
      ? `<input data-svs-f="name" maxlength="80" placeholder="Venue name" value="${esc(row.name || "")}"/>${sel}<input data-svs-f="address" maxlength="160" placeholder="Address (optional)" value="${esc(row.address || "")}"/>`
      : `${sel}<input data-svs-f="text" maxlength="${spec.textMax}" placeholder="One short line" value="${esc(row.text || "")}"/>`;
    return `<div class="svs-row" data-svs-row="${esc(row.id)}" style="display:flex;gap:.4rem;align-items:center;margin:.25rem 0">${main}<button type="button" data-svs-del="${field}" aria-label="Remove" title="Remove">×</button></div>`;
  }

  function listEditorHtml(field) {
    const spec = LIST_SPECS[field];
    const rows = state.edit[field];
    return `<div class="svs-list" data-svs-list="${field}"><span style="display:block;font-weight:600">${esc(t(`svs.list.${field}`, spec.label))} <small>(${rows.length}/${spec.max})</small></span>
      ${rows.map(r => rowHtml(field, r)).join("")}
      ${rows.length < spec.max ? `<button type="button" data-svs-add="${field}">+ ${esc(t("svs.addRow", "Add"))}</button>` : ""}</div>`;
  }

  function readPlaceRows() {
    const e = state.edit;
    ["things", "security", "commute", "venues"].forEach(field => {
      const host = document.querySelector(`[data-svs-list="${field}"]`);
      if (!host) return;
      e[field] = Array.from(host.querySelectorAll("[data-svs-row]")).map(row => {
        const get = f => String(row.querySelector(`[data-svs-f="${f}"]`)?.value || "").trim();
        const id = row.getAttribute("data-svs-row");
        if (field === "venues") return {id, name: get("name"), type: get("type") || "other", address: get("address")};
        if (field === "commute") return {id, text: get("text"), kind: get("kind") || "other"};
        return {id, text: get("text")};
      });
    });
  }

  function typedPayload() {
    readPlaceRows();
    const e = state.edit;
    return {
      things: e.things.filter(r => r.text).slice(0, 8).map(r => ({id: r.id, text: r.text})),
      security: e.security.filter(r => r.text).slice(0, 12).map(r => ({id: r.id, text: r.text})),
      commute: e.commute.filter(r => r.text).slice(0, 6).map(r => ({id: r.id, text: r.text, kind: r.kind})),
      venues: e.venues.filter(r => r.name).slice(0, 24).map(r => ({id: r.id, name: r.name, type: r.type, address: r.address || ""})),
      backgrounds: e.backgrounds.map(b => ({id: b.id, path: b.path, url: b.url}))
    };
  }

  function picturesHtml() {
    const rows = state.edit.backgrounds;
    return `<div class="svs-pics"><span style="display:block;font-weight:600">${esc(t("svs.pictures", "Pictures for this place"))} <small>(${rows.length}/8)</small></span>
      <p class="sub small">${esc(rows.length > 1 ? t("svs.picturesRandom", "Each time the card is shown, one of these is picked at random.") : t("svs.picturesHint", "Browse to a picture on this computer. Add more and the card picks one at random each time."))}</p>
      <div style="display:flex;flex-wrap:wrap;gap:.5rem">${rows.map(b => `<span data-svs-pic="${esc(b.id)}" style="position:relative"><img src="${esc(b.url)}" alt="" style="width:6rem;height:4rem;object-fit:cover;border-radius:.4rem"/><button type="button" data-svs-picdel="${esc(b.id)}" aria-label="Remove picture" style="position:absolute;top:0;right:0">×</button></span>`).join("")}</div>
      ${rows.length < 8 ? `<input type="file" id="svsPicFile" accept="image/jpeg,image/png,image/webp" multiple aria-label="${esc(t("svs.addPictures", "Add pictures"))}"/>` : ""}</div>`;
  }

  /* Shrink a picked picture so it fits the 512 KiB Storage rule, then return a JPEG blob. */
  async function shrinkPicture(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Use a JPEG, PNG or WebP picture.");
    const bitmap = await createImageBitmap(file);
    let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    for (let quality = 0.9; quality >= 0.5; quality -= 0.1) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size < 500 * 1024) return blob;
      if (quality <= 0.55) scale *= 0.8;
    }
    throw new Error("That picture is too large to shrink. Try a smaller one.");
  }

  async function addPictures(files) {
    const id = state.selectedId;
    for (const file of Array.from(files || [])) {
      if (state.edit.backgrounds.length >= 8) break;
      try {
        status(t("svs.uploading", "Uploading picture…"));
        const blob = await shrinkPicture(file);
        const picId = newId() + newId();
        const path = `placeBackgrounds/${id}/${picId}.jpg`;
        const ref = root.firebase.storage().ref().child(path);
        await ref.put(blob, {contentType: "image/jpeg"});
        const url = await ref.getDownloadURL();
        state.edit.backgrounds.push({id: picId, path, url});
      } catch (err) {
        status(err?.message || t("svs.uploadFailed", "The picture could not be uploaded."));
        return;
      }
    }
    status(t("svs.pictureReady", "Picture added. It goes live when you save and publish."));
    renderPlaceEditor();
  }

  function wirePlaceEditor(editor) {
    editor.addEventListener("click", ev => {
      const add = ev.target.closest("[data-svs-add]");
      const del = ev.target.closest("[data-svs-del]");
      const picDel = ev.target.closest("[data-svs-picdel]");
      if (!add && !del && !picDel) return;
      readPlaceRows();
      if (add) {
        const f = add.getAttribute("data-svs-add");
        state.edit[f].push(f === "venues" ? {id: newId(), name: "", type: "club", address: ""} : (f === "commute" ? {id: newId(), text: "", kind: "transit"} : {id: newId(), text: ""}));
      } else if (del) {
        const f = del.getAttribute("data-svs-del");
        const id = del.closest("[data-svs-row]").getAttribute("data-svs-row");
        state.edit[f] = state.edit[f].filter(r => r.id !== id);
      } else {
        const id = picDel.getAttribute("data-svs-picdel");
        const gone = state.edit.backgrounds.find(b => b.id === id);
        if (gone) state.edit.removed.push(gone.path);
        state.edit.backgrounds = state.edit.backgrounds.filter(b => b.id !== id);
      }
      renderPlaceEditor();
    });
    editor.addEventListener("change", ev => {
      if (ev.target && ev.target.id === "svsPicFile") addPictures(ev.target.files);
    });
  }

  function venuePayload(venue, kind) {
    const v = venue || {};
    const ev = kind === "event" ? (v.events || [])[state.eventIndex] || (v.events || [])[0] || {eventName: "Sample event"} : null;
    return {
      kind: kind === "event" ? "event" : "venue",
      title: ev ? ev.eventName : (v.name || "Sample venue"),
      summary: v.bio || "",
      images: v.heroUrl ? [{url: v.heroUrl}] : [],
      floqrPublicData: {
        city: v.city,
        country: v.country,
        address: v.address,
        venueAddress: v.address,
        venueName: v.name,
        venueHeroUrl: v.heroUrl,
        venueLogoUrl: v.logoUrl,
        heroUrl: v.heroUrl,
        eventDay: ev ? ev.eventDay : "",
        eventTime: ev ? ev.eventTime : "",
        smartBackgroundId: state.look.backgroundId,
        smartBackgroundUrl: backgroundUrl(state.look.backgroundId),
        smartStencilId: state.look.stencilId,
        smartTags: state.look.tags
      },
      canonicalFloqrPageId: v.id || "",
      actions: v.id ? [{id: "open-public-page", href: `./club-profile.html?location=${encodeURIComponent(v.id)}`, label: "Open FLOQR Public Page"}] : [],
      sources: [{provider: "floqr", reuseRights: "club"}]
    };
  }

  function peoplePayload(name, tone, photo) {
    return {
      kind: "people",
      title: name,
      floqrPublicData: {
        peopleV2: {
          presentation: "peopleSmartCard",
          subjectUid: "preview",
          displayName: name,
          genderTone: tone,
          photo: photo ? {url: photo} : null,
          handles: [],
          media: {photos: photo ? [{url: photo}] : [], videos: []},
          summary: {text: "Preview only. The patron writes their own SMARTsummary.", excerpt: "", clampLines: 4}
        }
      }
    };
  }

  function paintPreview(fullPayload, miniPayload) {
    const fullHost = byId("svsPreviewFull");
    const miniHost = byId("svsPreviewMini");
    const api = sv();
    if (!api || !fullHost || !miniHost) return;
    try {
      fullHost.innerHTML = fullPayload ? api.renderCard(fullPayload) : `<p class="sub small">${esc(t("svs.noFull", "No full card for this type."))}</p>`;
    } catch (err) {
      fullHost.innerHTML = `<p class="status">${esc(err?.message || "Preview failed")}</p>`;
    }
    try {
      const mini = miniPayload || (api.miniFromFull ? api.miniFromFull(fullPayload) : null);
      miniHost.innerHTML = mini ? api.renderCard(mini) : `<p class="sub small">${esc(t("svs.noMini", "This type has no mini."))}</p>`;
    } catch (err) {
      miniHost.innerHTML = `<p class="status">${esc(err?.message || "Preview failed")}</p>`;
    }
    // Previews are pictures, not live links.
    [fullHost, miniHost].forEach(host => host.querySelectorAll("button, a").forEach(el => {
      el.setAttribute("tabindex", "-1");
      el.addEventListener("click", e => e.preventDefault());
    }));
  }

  /* ---------- look (background / stencil / tags) ---------- */

  function lookHtml(scopeNote, withoutBackgrounds) {
    const bgs = published("background");
    const sts = published("stencil");
    const opt = (rows, sel) => `<option value="">${esc(t("svs.none", "— none —"))}</option>` + rows.map(a => (
      `<option value="${esc(a.id)}"${a.id === sel ? " selected" : ""}>${esc(a.name || a.id)}</option>`
    )).join("");
    return `<fieldset class="svs-fieldset">
      <legend>${esc(t("svs.stepLook", "2 · Look"))}</legend>
      <p class="sub small">${esc(scopeNote)}</p>
      ${withoutBackgrounds ? "" : `
      <label>${esc(t("svs.background", "SMARTbackground"))}
        <select id="svsBackground">${opt(bgs, state.look.backgroundId)}</select></label>
      <div class="svs-more-bg">
        <span style="display:block;font-weight:600;margin:0 0 .35rem">${esc(t("svs.backgroundMore", "More SMARTbackgrounds (optional): one of all picked is shown at random each time"))}</span>
        <div id="svsBackgroundMore" role="group" aria-label="${esc(t("svs.backgroundMoreShort", "More SMARTbackgrounds"))}" style="max-height:9.5rem;overflow-y:auto;border:1px solid rgba(255,255,255,.25);border-radius:.6rem;padding:.25rem .5rem">${bgs.map(a => `<label data-bg="${esc(a.id)}" style="display:flex;flex-direction:row;align-items:center;gap:.6rem;padding:.4rem .1rem;cursor:pointer;color:inherit"${a.id === state.look.backgroundId ? " hidden" : ""}><input type="checkbox" value="${esc(a.id)}"${state.look.backgroundIds.includes(a.id) && a.id !== state.look.backgroundId ? " checked" : ""} style="width:1.1rem;height:1.1rem;flex:none"><span>${esc(a.name || a.id)}</span></label>`).join("")}</div>
      </div>`}
      <label>${esc(t("svs.stencil", "SMARTstencil"))}
        <select id="svsStencil">${opt(sts, state.look.stencilId)}</select></label>
      <label>${esc(t("svs.tags", "Tags (comma separated)"))}
        <input id="svsTags" type="text" value="${esc(state.look.tags.join(", "))}"/></label>
    </fieldset>`;
  }

  // The main background never appears in the "more" list; picking a new main hides its row and clears its tick.
  function syncMoreBackgrounds() {
    const main = byId("svsBackground")?.value || "";
    byId("svsBackgroundMore")?.querySelectorAll("label[data-bg]").forEach(row => {
      const isMain = row.getAttribute("data-bg") === main;
      row.hidden = isMain;
      if (isMain) { const box = row.querySelector("input"); if (box) box.checked = false; }
    });
  }

  function readLook() {
    /* The Place editor has no catalog picker (it has pictures): keep the saved catalog look as it is. */
    if (!byId("svsBackground")) {
      state.look = {
        backgroundId: state.look.backgroundId,
        backgroundIds: state.look.backgroundIds,
        stencilId: byId("svsStencil")?.value || "",
        tags: String(byId("svsTags")?.value || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 12)
      };
      return;
    }
    const mainBackground = byId("svsBackground")?.value || "";
    const moreBackgrounds = Array.from(byId("svsBackgroundMore")?.querySelectorAll("input:checked") || []).map(o => o.value).filter(id => id && id !== mainBackground);
    state.look = {
      backgroundId: mainBackground,
      backgroundIds: mainBackground && moreBackgrounds.length ? [mainBackground, ...moreBackgrounds].slice(0, 8) : [],
      stencilId: byId("svsStencil")?.value || "",
      tags: String(byId("svsTags")?.value || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 12)
    };
  }

  async function saveLook(roomKey, summary) {
    readLook();
    if (!state.look.backgroundId && !state.look.stencilId) {
      status(t("svs.pickLook", "Pick a SMARTbackground or SMARTstencil first."));
      return false;
    }
    const reason = await askReason(summary);
    if (reason == null) { status(t("svs.cancelled", "Cancelled — nothing was saved.")); return false; }
    await call("setSmartVisualOverride", {roomKey, ...state.look, reason});
    return true;
  }

  /* ---------- editors ---------- */

  function listHtml(rows, emptyText) {
    if (!rows.length) return `<p class="sub small">${esc(emptyText)}</p>`;
    return rows.map(r => `<button type="button" class="svs-item${r.id === state.selectedId ? " is-selected" : ""}" data-svs-pick="${esc(r.id)}">
      <b>${esc(r.label)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ""}</button>`).join("");
  }

  function renderList() {
    const host = byId("svsList");
    if (!host) return;
    const q = String(byId("svsSearch")?.value || "").toLowerCase();
    let rows = [];
    if (state.type === "place") {
      rows = state.places.map(p => ({id: p.canonicalId, label: p.displayName, sub: `${p.canonicalId} · ${p.published === 1 ? "published" : "draft"}`}));
    } else if (state.type === "venue" || state.type === "event") {
      rows = state.venues.map(v => ({id: v.id, label: v.name, sub: [v.city, state.type === "event" ? `${v.events.length} events` : ""].filter(Boolean).join(" · ")}));
    }
    rows = rows.filter(r => !q || `${r.label} ${r.sub}`.toLowerCase().includes(q));
    const empty = state.type === "place"
      ? t("svs.emptyPlaces", "No Place SMARTviews yet. Type a new city id and press New place.")
      : t("svs.emptyVenues", "No venues found.");
    host.innerHTML = (state.type === "people" || state.type === "room") ? "" : listHtml(rows, empty);
    host.querySelectorAll("[data-svs-pick]").forEach(btn => btn.addEventListener("click", () => select(btn.getAttribute("data-svs-pick"))));
    const newRow = byId("svsNewRow");
    if (newRow) newRow.hidden = state.type !== "place";
    const searchRow = byId("svsSearchRow");
    if (searchRow) searchRow.hidden = state.type === "people" || state.type === "room";
  }

  async function select(id) {
    state.selectedId = id;
    renderList();
    const editor = byId("svsEditor");
    if (editor) editor.innerHTML = `<p class="status">${esc(t("svs.loading", "Loading…"))}</p>`;
    if (state.type === "place") {
      let row = null;
      try {
        const res = await plainCall("getSmartViewPlace", {canonicalId: id});
        row = res?.data?.row || null;
      } catch (_) { /* new place */ }
      state.row = row || {canonicalId: id, displayName: id.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase())};
      await loadLook(`placeSmartView:${id}`);
      state.edit = editFromRow(state.row);
      renderPlaceEditor();
    } else if (state.type === "venue" || state.type === "event") {
      state.row = state.venues.find(v => v.id === id) || null;
      state.eventIndex = 0;
      await loadLook(lookKeyFor(state.type));
      renderVenueEditor();
    }
  }

  function renderPlaceEditor() {
    const r = state.row || {};
    const editor = byId("svsEditor");
    editor.innerHTML = `
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.stepContent", "1 · Content"))} — <code>${esc(r.canonicalId)}</code> ${r.published === 1 ? `<span class="svs-pill">published</span>` : `<span class="svs-pill is-draft">draft</span>`}</legend>
        <label>${esc(t("svs.displayName", "Name on the card"))}<input id="svsPlaceName" maxlength="120" value="${esc(r.displayName || "")}"/></label>
        <label>${esc(t("svs.fullName", "Full name on the mini (e.g. Paris, France)"))}<input id="svsPlaceFullName" maxlength="160" value="${esc(r.fullName || "")}"/></label>
        <label>${esc(t("svs.aliases", "Other names people type (one per line)"))}<textarea id="svsPlaceAliases" rows="3">${esc((r.aliases || []).join("\n"))}</textarea></label>
        ${listEditorHtml("things")}
        ${listEditorHtml("security")}
        ${listEditorHtml("commute")}
        ${listEditorHtml("venues")}
        ${picturesHtml()}
      </fieldset>
      ${lookHtml(t("svs.lookPlace", "Applies to this place only."), true)}
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.stepSave", "3 · Save"))}</legend>
        <p class="button-row">
          <button type="button" id="svsSaveDraft">${esc(t("svs.saveDraft", "Save draft"))}</button>
          <button type="button" id="svsSavePublish" class="primary">${esc(t("svs.savePublish", "Save & publish"))}</button>
        </p>
        <p class="sub small">${esc(t("svs.saveHint", "Every save asks for SOS2FA and a reason, and is written to the audit log. Patrons see changes after Publish."))}</p>
      </fieldset>`;
    editor.querySelectorAll("input, textarea, select").forEach(el => el.addEventListener("input", () => { readLook(); paintPreview(placePayloadFromForm()); }));
    byId("svsSaveDraft").addEventListener("click", () => savePlace(false));
    byId("svsSavePublish").addEventListener("click", () => savePlace(true));
    if (!editor.dataset.svsWired) { editor.dataset.svsWired = "1"; wirePlaceEditor(editor); }
    paintPreview(placePayloadFromForm());
  }

  async function savePlace(publish) {
    const id = state.selectedId;
    const typed = typedPayload();
    const payload = {
      canonicalId: id,
      displayName: byId("svsPlaceName")?.value.trim(),
      fullName: byId("svsPlaceFullName")?.value.trim(),
      aliases: lines(byId("svsPlaceAliases")?.value),
      ...typed,
      IsThingstodo: typed.things.length ? 1 : 0,
      published: publish ? 1 : 0
    };
    const reason = await askReason(publish
      ? t("svs.reasonPublishPlace", "SMARTview Studio: save and publish Place SMARTview")
      : t("svs.reasonSavePlace", "SMARTview Studio: save Place SMARTview draft"));
    if (reason == null) { status(t("svs.cancelled", "Cancelled — nothing was saved.")); return; }
    try {
      status(t("svs.saving", "Saving…"));
      /* Version check (ADR 0060): name the revision this form was loaded from; the server refuses a stale save. */
      const expectedRevision = Number(state.row && state.row.revision || 0);
      await call("saveSmartViewPlace", {...payload, reason, expectedRevision});
      readLook();
      if (state.look.backgroundId || state.look.stencilId) {
        await call("setSmartVisualOverride", {roomKey: `placeSmartView:${id}`, ...state.look, reason});
      }
      if (publish) await call("publishSmartViewPlace", {canonicalId: id, reason});
      for (const gone of state.edit.removed.splice(0)) {
        try { await root.firebase.storage().ref().child(gone).delete(); } catch (_) { /* already gone */ }
      }
      try {
        const fresh = await plainCall("getSmartViewPlace", {canonicalId: id});
        if (fresh?.data?.row) state.row = fresh.data.row;
      } catch (_) { /* the next save reloads the place */ }
      status(publish ? t("svs.published", "Saved and published.") : t("svs.saved", "Draft saved."));
      await loadPlaces();
      renderList();
    } catch (err) {
      status(err?.message || t("svs.denied", "Save denied."));
    }
  }

  function renderVenueEditor() {
    const v = state.row;
    const kind = state.type;
    const editor = byId("svsEditor");
    const eventsNote = kind === "event"
      ? (v && v.events.length ? v.events.map(e => [e.eventName, e.eventDay, e.eventTime].filter(Boolean).join(" · ")).join("\n") : t("svs.noEvents", "This venue has no events listed."))
      : "";
    editor.innerHTML = `
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.stepContent", "1 · Content"))}</legend>
        <p class="sub small">${esc(kind === "event"
          ? t("svs.eventContentOwner", "Event name, time and venue address come from the venue's own page. The Club Admin edits them there.")
          : t("svs.venueContentOwner", "Name, logo, photo and address come from the venue's public page. The Club Admin edits them there."))}</p>
        ${v ? `<dl class="svs-facts">
          <div><dt>Name</dt><dd>${esc(v.name)}</dd></div>
          <div><dt>Address</dt><dd>${esc(v.address || "—")}</dd></div>
          <div><dt>Logo</dt><dd>${v.logoUrl ? "yes" : "missing"}</dd></div>
          <div><dt>Photo</dt><dd>${v.heroUrl ? "yes" : "missing"}</dd></div>
          ${kind === "event" ? `<div><dt>Events</dt><dd><pre class="svs-pre">${esc(eventsNote)}</pre></dd></div>` : ""}
        </dl>
        <p><a class="buttonlike" href="./club-profile.html?location=${encodeURIComponent(v.id)}" target="_blank" rel="noopener">${esc(t("svs.openPublic", "Open public page"))}</a></p>` : ""}
      </fieldset>
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.scope", "Which cards get this look?"))}</legend>
        ${kind === "event" && v && v.events.length ? `<label>${esc(t("svs.whichEvent", "Event"))}
          <select id="svsEventPick">${v.events.map((e, i) => `<option value="${i}"${i === state.eventIndex ? " selected" : ""}>${esc([e.eventName, e.eventDay, e.eventTime].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>` : ""}
        <label class="svs-radio"><input type="radio" name="svsScope" value="one"${state.scope === "one" ? " checked" : ""}/>
          ${esc(kind === "event" ? t("svs.scopeOneEvent", "This event only") : t("svs.scopeOneVenue", "This venue only"))}</label>
        <label class="svs-radio"><input type="radio" name="svsScope" value="all"${state.scope === "all" ? " checked" : ""}/>
          ${esc(kind === "event" ? t("svs.scopeAllEvents", "Every Event SMARTview (default)") : t("svs.scopeAllVenues", "Every Venue SMARTview (default)"))}</label>
        <p class="sub small"><code>${esc(lookKeyFor(kind))}</code></p>
      </fieldset>
      ${lookHtml(kind === "event"
        ? t("svs.lookEventScoped", "A look for one event wins over the default for all events.")
        : t("svs.lookVenueScoped", "A look for one venue wins over the city look and the default for all venues."))}
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.stepSave", "3 · Save"))}</legend>
        <p class="button-row"><button type="button" id="svsSaveLook" class="primary">${esc(t("svs.saveLook", "Save look"))}</button></p>
      </fieldset>`;
    editor.querySelectorAll("#svsBackground, #svsStencil, #svsTags").forEach(el => el.addEventListener("input", () => { syncMoreBackgrounds(); readLook(); paintPreview(venuePayload(v, kind)); }));
    editor.querySelectorAll("#svsBackgroundMore input").forEach(el => el.addEventListener("change", () => { readLook(); paintPreview(venuePayload(v, kind)); }));
    editor.querySelectorAll('input[name="svsScope"]').forEach(el => el.addEventListener("change", async () => {
      state.scope = el.value === "all" ? "all" : "one";
      await loadLook(lookKeyFor(kind));
      renderVenueEditor();
    }));
    byId("svsEventPick")?.addEventListener("change", async event => {
      state.eventIndex = Number(event.target.value) || 0;
      await loadLook(lookKeyFor(kind));
      renderVenueEditor();
    });
    byId("svsSaveLook").addEventListener("click", async () => {
      try {
        const ok = await saveLook(lookKeyFor(kind), kind === "event"
          ? `${t("svs.reasonEventLook", "SMARTview Studio: set Event SMARTview look")} (${lookKeyFor(kind)})`
          : `${t("svs.reasonVenueLook", "SMARTview Studio: set Venue SMARTview look")} (${lookKeyFor(kind)})`);
        if (ok) status(t("svs.lookSaved", "Look saved."));
      } catch (err) {
        status(err?.message || t("svs.denied", "Save denied."));
      }
    });
    paintPreview(venuePayload(v, kind));
  }

  function renderPeopleEditor() {
    const editor = byId("svsEditor");
    editor.innerHTML = `
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.peopleHead", "People SMARTview — preview"))}</legend>
        <p class="sub small">${esc(t("svs.peopleOwner", "Each patron owns their People SMARTview (photo, SMARTsummary, what they share). Master Admin cannot edit it here."))}</p>
        <p class="sub small">${esc(t("svs.peopleTone", "Mini background: blue = male, pink = female, Tiffany blue = not shared or unknown. Only the gender the patron chose to share publicly is used."))}</p>
        <label>${esc(t("svs.sampleName", "Sample name"))}<input id="svsPeopleName" value="Amara J."/></label>
        <label>${esc(t("svs.sampleTone", "Gender shared"))}
          <select id="svsPeopleTone"><option value="unknown">Not shared</option><option value="female">Female</option><option value="male">Male</option></select></label>
        <label>${esc(t("svs.samplePhoto", "Photo URL (https, optional)"))}<input id="svsPeoplePhoto" placeholder="https://…"/></label>
      </fieldset>`;
    const paint = () => {
      const name = byId("svsPeopleName").value.trim() || "Sample";
      const tone = byId("svsPeopleTone").value;
      const photo = /^https:\/\//.test(byId("svsPeoplePhoto").value.trim()) ? byId("svsPeoplePhoto").value.trim() : "";
      const full = peoplePayload(name, tone, photo);
      paintPreview(full, {kind: "botDeePeopleMini", title: name, miniLine: name, heroUrl: photo, genderTone: tone, peopleView: full});
    };
    editor.querySelectorAll("input, select").forEach(el => el.addEventListener("input", paint));
    paint();
  }

  /* s3.4.014: Room SMARTreservation card image — default for every venue, or one venue (Venue Admin can set their own). */
  const CARD_IMAGE_SOURCES = [
    ["auto", "Auto (venue main photo, then logo)"],
    ["main", "Venue main public-page photo"],
    ["logo", "Venue logo / icon"],
    ["smartBackground", "SMARTbackground"],
    ["url", "Image URL (https)"],
    ["none", "No image"]
  ];
  const roomState = {venueId: "default", setting: {source: "auto"}};

  function roomVenue() {
    return roomState.venueId === "default" ? null : state.venues.find(v => v.id === roomState.venueId) || null;
  }

  function readCardImageForm() {
    const source = byId("svsCardSource")?.value || "auto";
    return {
      source,
      backgroundId: byId("svsCardBackground")?.value || "",
      imageUrl: String(byId("svsCardUrl")?.value || "").trim()
    };
  }

  function cardImagePreviewUrl(setting, venue) {
    const v = venue || {};
    if (setting.source === "none") return "";
    if (setting.source === "main") return v.heroUrl || "";
    if (setting.source === "logo") return v.logoUrl || "";
    if (setting.source === "url") return /^https:\/\//i.test(setting.imageUrl) ? setting.imageUrl : "";
    if (setting.source === "smartBackground") return backgroundUrl(setting.backgroundId);
    return v.heroUrl || v.logoUrl || "";
  }

  async function loadCardImage() {
    roomState.setting = {source: "auto"};
    try {
      const res = await plainCall("getReservationCardImage", {clubLocationId: roomState.venueId});
      roomState.setting = res?.data?.setting || {source: "auto"};
    } catch (_) { /* not set yet, or not deployed */ }
  }

  function renderRoomEditor() {
    const editor = byId("svsEditor");
    const s = roomState.setting || {source: "auto"};
    const venueOpts = [`<option value="default"${roomState.venueId === "default" ? " selected" : ""}>${esc(t("svs.cardDefault", "Default for every venue"))}</option>`]
      .concat(state.venues.map(v => `<option value="${esc(v.id)}"${v.id === roomState.venueId ? " selected" : ""}>${esc(v.name)}</option>`)).join("");
    const bgOpts = published("background").map(a => `<option value="${esc(a.id)}"${a.id === s.backgroundId ? " selected" : ""}>${esc(a.name || a.id)}</option>`).join("");
    editor.innerHTML = `
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.roomHead", "Room SMARTreservation — preview"))}</legend>
        <p class="sub small">${esc(t("svs.roomNote", "Rooms are created by patrons in BOT DEE. Their look follows the room title (e.g. a Milan trip uses the Milan SMARTbackground). Room rules: host is the patron who started it; host pays last; holds only for VIP; flights and hotels pay instantly."))}</p>
        <label>${esc(t("svs.roomTitle", "Sample room title"))}<input id="svsRoomTitle" value="${esc(roomVenue()?.name || "Milan trip")}"/></label>
      </fieldset>
      <fieldset class="svs-fieldset">
        <legend>${esc(t("svs.cardImageHead", "Card image"))}</legend>
        <p class="sub small">${esc(t("svs.cardImageNote", "Background of the Room SMARTreservation card. A venue's own choice (Venue Admin → VIP reserV) wins over the default."))}</p>
        <label>${esc(t("svs.cardFor", "Applies to"))}<select id="svsCardVenue">${venueOpts}</select></label>
        <label>${esc(t("svs.cardSource", "Image"))}<select id="svsCardSource">${CARD_IMAGE_SOURCES.map(([id, label]) => `<option value="${id}"${id === s.source ? " selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
        <label id="svsCardBackgroundRow"${s.source === "smartBackground" ? "" : " hidden"}>${esc(t("svs.background", "SMARTbackground"))}<select id="svsCardBackground">${bgOpts}</select></label>
        <label id="svsCardUrlRow"${s.source === "url" ? "" : " hidden"}>${esc(t("svs.cardUrl", "Image URL (https)"))}<input id="svsCardUrl" type="url" value="${esc(s.imageUrl || "")}" placeholder="https://…"/></label>
        <p class="button-row"><button type="button" id="svsSaveCardImage" class="primary">${esc(t("svs.saveCardImage", "Save card image"))}</button></p>
      </fieldset>`;
    const paint = () => {
      const setting = readCardImageForm();
      byId("svsCardBackgroundRow").hidden = setting.source !== "smartBackground";
      byId("svsCardUrlRow").hidden = setting.source !== "url";
      const title = byId("svsRoomTitle").value.trim() || "Room";
      paintPreview(null, {kind: "botDeeReservationRoom", title, miniLine: title, heroUrl: cardImagePreviewUrl(setting, roomVenue())});
    };
    editor.querySelectorAll("#svsRoomTitle, #svsCardSource, #svsCardBackground, #svsCardUrl").forEach(el => el.addEventListener("input", paint));
    byId("svsCardVenue").addEventListener("change", async event => {
      roomState.venueId = event.target.value || "default";
      await loadCardImage();
      renderRoomEditor();
    });
    byId("svsSaveCardImage").addEventListener("click", async () => {
      const setting = readCardImageForm();
      const where = roomState.venueId === "default" ? "default" : (roomVenue()?.name || roomState.venueId);
      const reason = await askReason(`${t("svs.reasonCardImage", "SMARTview Studio: set Room SMARTreservation card image")} (${where})`);
      if (reason == null) { status(t("svs.cancelled", "Cancelled — nothing was saved.")); return; }
      try {
        status(t("svs.saving", "Saving…"));
        await call("saveReservationCardImage", {clubLocationId: roomState.venueId, ...setting, reason});
        roomState.setting = setting;
        status(t("svs.cardImageSaved", "Card image saved."));
      } catch (err) {
        status(err?.message || t("svs.denied", "Save denied."));
      }
    });
    paint();
  }

  function setType(type) {
    state.type = type;
    state.selectedId = "";
    state.row = null;
    state.scope = "one";
    state.eventIndex = 0;
    document.querySelectorAll("[data-svs-type]").forEach(btn => {
      const on = btn.getAttribute("data-svs-type") === type;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    renderList();
    const editor = byId("svsEditor");
    if (type === "people") return renderPeopleEditor();
    if (type === "room") return loadCardImage().then(renderRoomEditor);
    if (editor) editor.innerHTML = `<p class="sub small">${esc(t("svs.pickOne", "Pick one on the left to edit it."))}</p>`;
    paintPreview(null, null);
  }

  async function ensureCatalog() {
    if (root.FLOQRSmartVisualsCatalog) return;
    try {
      const res = await fetch("./smartvisuals/catalog.json", {credentials: "same-origin"});
      root.FLOQRSmartVisualsCatalog = await res.json();
    } catch (_) { /* look pickers will be empty */ }
  }

  async function load() {
    if (state.loaded) return;
    state.loaded = true;
    await ensureCatalog();
    document.querySelectorAll("[data-svs-type]").forEach(btn => btn.addEventListener("click", () => setType(btn.getAttribute("data-svs-type"))));
    byId("svsSearch")?.addEventListener("input", renderList);
    byId("svsNewPlace")?.addEventListener("click", () => {
      const raw = String(byId("svsNewPlaceId")?.value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(raw)) { status(t("svs.badId", "Use letters, numbers and dashes, e.g. monte-carlo.")); return; }
      select(raw);
    });
    status(t("svs.loading", "Loading…"));
    await Promise.all([loadPlaces(), loadVenues()]);
    status("");
    setType("place");
  }

  root.FLOQRSmartViewStudioV2 = {load, setType, state};

  document.addEventListener("click", event => {
    const tab = event.target.closest && event.target.closest('[data-panel="smartviewStudioV2"]');
    if (tab) load().catch(err => status(err?.message || "Load failed"));
  });
})(typeof window !== "undefined" ? window : this);
