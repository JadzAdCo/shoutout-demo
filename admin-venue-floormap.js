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

  function render(draft) {
    if (!body) return;
    if (!draft) {
      body.innerHTML = "";
      setStatus("No floor map waiting. In Spatial Studio (studio.floqmedia.com), open your plan and choose Publish to venue.");
      return;
    }
    // The drawing is shown as an image, so nothing inside the file can run on this page.
    const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(draft.svg || "")}`;
    const when = draft.publishedAt ? new Date(draft.publishedAt).toLocaleString() : "";
    body.innerHTML = `
      <p class="sub small"><strong>${esc(draft.name)}</strong> · ${esc(draft.widthM)} m × ${esc(draft.depthM)} m · scale ${esc(draft.scale)} · draft from Spatial Studio ${esc(when)}</p>
      <img alt="Floor map draft: ${esc(draft.name)}" src="${src}" style="max-width:100%;background:#fff;border-radius:8px"/>
      <p class="sub small">Next: add sections, prices and capacity, then turn it on for VIP reserV. Until then guests keep seeing the current map.</p>
      <div class="queue-actions" style="margin-top:10px">
        <a id="clubFloorMapDraftDownload" download="${esc(draft.name || "floor-map")}.svg" href="${src}">Download SVG</a>
        <button type="button" id="clubFloorMapDraftDiscard">Discard draft</button>
      </div>`;
    byId("clubFloorMapDraftDiscard")?.addEventListener("click", discard);
    setStatus("");
  }

  async function load() {
    if (!clubId) {
      setStatus("Open this page for a venue to see its floor-map draft.");
      return;
    }
    setStatus("Loading floor-map draft…");
    try {
      const res = await callable("getVenueFloorMapDraft")({clubId});
      render(res?.data?.draft || null);
    } catch (err) {
      setStatus(/permission-denied/.test(String(err?.code || "")) ? "Only this venue's admins can see its floor-map draft." : "The floor-map draft did not load. Try again.");
    }
  }

  async function discard() {
    const btn = byId("clubFloorMapDraftDiscard");
    if (btn) btn.disabled = true;
    try {
      await callable("discardVenueFloorMapDraft")({clubId});
      render(null);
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
