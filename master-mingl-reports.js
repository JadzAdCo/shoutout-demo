/* Master Admin → Features → Mingl Reports (ADR 0066). Staff see the one message a patron reported, never the chat around it.
 * Opening the list and every decision are written to the audit log by the server. */
(function (root) {
  "use strict";
  const SCOPE = "entityManagement";
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const unlocked = () => !!root.FLOQRSOS2FA?.isUnlocked?.(SCOPE);
  const call = async (name, data) => (await root.firebase.app().functions("us-central1").httpsCallable(name)({...data, sos2faSessionId: root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || ""})).data || {};
  const REASONS = {underage: "Someone may be under 18", threat: "Threat or violence", harassment: "Harassment or hate", sexual: "Unwanted sexual content", scam: "Scam or spam", other: "Something else"};
  const URGENT = Object.keys(REASONS);
  const OUTCOMES = {noAction: "Closed, message kept", removeMessage: "Message removed"};
  const when = ms => (ms ? new Date(ms).toLocaleString() : "");
  let status = "open";
  let bound = false;

  function say(message, bad = false) {
    const el = byId("minglReportsStatus");
    if (el) { el.textContent = message; el.classList.toggle("is-error", bad); }
  }

  function card(r) {
    const media = !r.mediaUrl ? "" : r.mediaType === "video" ? `<video src="${esc(r.mediaUrl)}" controls preload="none"></video>`
      : `<p><a href="${esc(r.mediaUrl)}" target="_blank" rel="noopener noreferrer">Open the picture</a></p>`;
    return `<article class="queue-item" data-report="${esc(r.id)}">
      <strong>${esc(REASONS[r.reason] || r.reason)}</strong> <small>Reported ${esc(when(r.createdAtMs))}</small>
      <blockquote>${esc(r.body)}</blockquote>${media}
      ${r.wordsFromPhone ? `<p class="sub small">Private chat: these words came from the phone of the person who reported it. FLOQR can't check them, and pictures aren't included.</p>` : ""}
      <p class="sub small">From ${esc(r.senderName || "Member")}, sent ${esc(when(r.sentAtMs))}</p>
      ${r.note ? `<p>Note from the person who reported it: ${esc(r.note)}</p>` : ""}
      ${r.status === "closed" ? `<p class="sub small">${esc(OUTCOMES[r.outcome] || "Closed")}, ${esc(when(r.closedAtMs))}</p>` : `<div class="queue-actions">
        <button type="button" data-outcome="noAction">Close, keep the message</button>
        <button type="button" class="danger" data-outcome="removeMessage">Remove the message for both people</button></div>`}
    </article>`;
  }

  async function load() {
    const host = byId("minglReportsHost");
    host.innerHTML = `<p class="sub small">Loading…</p>`;
    try {
      const {reports} = await call("listMinglReports", {status});
      if (status === "open") reports.sort((a, b) => URGENT.indexOf(a.reason) - URGENT.indexOf(b.reason) || a.createdAtMs - b.createdAtMs);
      host.innerHTML = `<div class="queue-actions"><button type="button" data-show="open"${status === "open" ? ' class="primary"' : ""} aria-pressed="${status === "open"}">Open</button><button type="button" data-show="closed"${status === "closed" ? ' class="primary"' : ""} aria-pressed="${status === "closed"}">Closed</button></div>
        ${reports.map(card).join("") || `<p class="sub">${status === "open" ? "No open reports." : "No closed reports."}</p>`}`;
    } catch (error) {
      host.innerHTML = "";
      say(String(error?.message || "That didn't work. Try again."), true);
    }
  }

  async function decide(button) {
    const id = button.closest("[data-report]").dataset.report;
    const {outcome} = button.dataset;
    if (outcome === "removeMessage" && !button.dataset.sure) {
      button.dataset.sure = "1";
      button.textContent = "Yes, remove it. This can't be undone.";
      return;
    }
    button.disabled = true;
    try {
      await call("resolveMinglReport", {id, outcome});
      await load();
      say(`${OUTCOMES[outcome]}.`);
    } catch (error) { button.disabled = false; say(String(error?.message || "That didn't work. Try again."), true); }
  }

  function mount() {
    const host = byId("minglReportsHost");
    if (!host) return;
    if (!bound) {
      bound = true;
      document.addEventListener("floqr:sos2fa-unlocked", () => { if (byId("minglReportsPanel")?.classList.contains("active")) mount(); });
      host.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button?.dataset.show) { status = button.dataset.show; say(""); load(); }
        else if (button?.dataset.outcome) decide(button);
      });
    }
    if (!unlocked()) { host.innerHTML = `<p class="sub small">Unlock Entity Management with SOS2FA to see reported messages.</p>`; return; }
    say("");
    load();
  }

  root.FLOQRMinglReports = {mount};
})(window);
