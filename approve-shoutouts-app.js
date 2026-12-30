/* Staff phone page: approve or reject the ShoutOuts waiting at one venue, with a live preview. ADR 0059.
 * The server decides who may see and do this; listWaitingShoutouts returns no sender details. */
(function () {
  "use strict";
  if (!firebase.apps.length) firebase.initializeApp(window.firebaseConfig);
  const {waiting, decide, reviewText, t} = window.FLOQRFreeShoutouts;
  const EVERY_MS = 20000;
  const locationId = String(new URLSearchParams(location.search).get("location") || "").trim();
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const say = message => { byId("approveStatus").textContent = message; };
  let shown = "";
  let busy = false;
  let timer = 0;

  function previewUrl(item) {
    const url = new URL("./display.html", location.href);
    const params = {location: locationId, main: item.mainText, sub: item.subText, template: item.template, media: item.mediaUrl, mediaType: item.mediaType, screenFormatId: item.screenFormatId};
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value || ""));
    return url.href;
  }

  function paint(items) {
    const list = byId("approveList");
    const key = items.map(item => item.id).join();
    if (key === shown && list.childElementCount) return; // a repaint would restart the preview under someone's thumb
    shown = key;
    if (!items.length) { list.innerHTML = `<p class="sub">${esc(t("nothing", "Nothing is waiting."))}</p>`; return; }
    list.innerHTML = items.map((item, index) => `<article class="queue-item" data-id="${esc(item.id)}">
      ${index === 0 ? `<iframe class="approve-preview" title="${esc(item.mainText)}" src="${esc(previewUrl(item))}"></iframe>` : ""}
      <p>${item.free ? `<small>${esc(t("free", "Free"))}</small> ` : ""}<strong>${esc(item.mainText)}</strong><br/>${esc(item.subText)}</p>
      ${item.free ? `<p class="sub small">${esc(reviewText(item.review))}</p>` : ""}
      <div class="queue-actions"><button type="button" class="approve" data-do="approve">${esc(t("approve", "Approve"))}</button>
        <button type="button" class="reject" data-do="reject">${esc(t("reject", "Reject"))}</button></div></article>`).join("");
    list.querySelectorAll("[data-do]").forEach(button => button.addEventListener("click", () => choose(button)));
  }

  async function choose(button) {
    if (busy) return;
    busy = true;
    const card = button.closest("[data-id]");
    card.querySelectorAll("button").forEach(one => { one.disabled = true; });
    let message;
    try {
      const {changed, state} = await decide(card.dataset.id, button.dataset.do);
      if (!changed) message = t("gone", "Someone already decided this one.");
      else if (button.dataset.do === "reject") message = t("rejected", "Rejected.");
      else message = state === "playing" ? t("onScreen", "Approved. It's on the screen now.") : t("approved", "Approved. It plays when the screen is free.");
    } catch (_) {
      message = t("failed", "That didn't work. Try again.");
      card.querySelectorAll("button").forEach(one => { one.disabled = false; });
    }
    busy = false;
    await load();
    say(message);
  }

  async function load() {
    clearTimeout(timer);
    if (busy) return;
    try {
      const {waiting: items} = await waiting(locationId);
      byId("approvePanel").classList.remove("hidden");
      say("");
      paint(items);
    } catch (error) {
      if (/permission-denied|unauthenticated/.test(String(error?.code))) {
        byId("approvePanel").classList.add("hidden");
        say(t("noAccess", "You don't have the Approve ShoutOuts duty at this venue. Ask the venue admin."));
        return;
      }
      say(t("failed", "That didn't work. Try again."));
    }
    timer = setTimeout(() => { if (!document.hidden) load(); }, EVERY_MS);
  }

  document.addEventListener("visibilitychange", () => { if (!document.hidden && firebase.auth().currentUser) load(); });
  byId("approveVenue").textContent = window.SHOUTOUT_CLUB_LOCATIONS?.[locationId]?.locationName || "FLOQR";
  firebase.auth().onAuthStateChanged(user => {
    const signedIn = !!user && !user.isAnonymous;
    byId("approveSignIn").classList.toggle("hidden", signedIn);
    if (signedIn) return load();
    clearTimeout(timer);
    byId("approvePanel").classList.add("hidden");
    say(t("signIn", "Sign in to FloqR first, then open this page again."));
  });
})();
