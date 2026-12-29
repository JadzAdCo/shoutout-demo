/* The unsubscribe page. The link's signed token (after #t=) is the key, so no sign-in. Server: messageStop (functions/message-optout.js). */
(function () {
  "use strict";
  const byId = id => document.getElementById(id);
  const token = new URLSearchParams(location.hash.slice(1)).get("t") || "";
  const endpoint = `https://us-central1-${window.firebaseConfig.projectId}.cloudfunctions.net/messageStop`;
  let shown = null;

  function show(key, english) {
    shown = [key, english];
    const text = window.FLOQRI18n?.t?.(key);
    byId("stopStatus").textContent = text && text !== key ? text : english;
  }

  function invalid() {
    byId("stopActions").classList.add("hidden");
    show("pg.stop.invalid", "This link is not valid. You can stop messages in My Privacy.");
  }

  async function stop(all) {
    const buttons = [byId("stopEmailBtn"), byId("stopAllBtn")];
    buttons.forEach(button => { button.disabled = true; });
    try {
      const answer = await fetch(`${endpoint}?t=${encodeURIComponent(token)}`, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({all})});
      if (answer.status === 404) return invalid();
      if (!answer.ok) throw new Error(String(answer.status));
      byId("stopActions").classList.add("hidden");
      if (all) show("pg.stop.doneAll", "Done. You will not get event and offer messages from us by email, text, WhatsApp or Inbox.");
      else show("pg.stop.doneEmail", "Done. You will not get event and offer emails from us.");
    } catch (error) {
      console.warn("stop messages", error?.message || error);
      buttons.forEach(button => { button.disabled = false; });
      show("pg.stop.failed", "That did not work. Please try again.");
    }
  }

  byId("stopEmailBtn").addEventListener("click", () => stop(false));
  byId("stopAllBtn").addEventListener("click", () => stop(true));
  window.addEventListener("floqr:ui-language", () => { if (shown) show(...shown); });
  if (!token) invalid();
})();
