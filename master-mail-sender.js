/* Master Admin → Features → Twilio / SendGrid → Email Sender (ADR 0044). The server checks the address with SendGrid before saving. */
(function (root) {
  "use strict";
  const SCOPE = "entityManagement";
  let bound = false;
  let wanted = false;

  const byId = id => document.getElementById(id);
  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const unlocked = () => !!root.FLOQRSOS2FA?.isUnlocked?.(SCOPE);
  const errorText = error => String(error?.message || error || "Request failed.").replace(/^.*?:\s(?=[A-Z])/, "");

  async function call(data) {
    const sos2faSessionId = root.FLOQRSOS2FA?.getSessionId?.(SCOPE) || "";
    return (await root.firebase.app().functions("us-central1").httpsCallable("mailSender")({...data, sos2faSessionId}))?.data || {};
  }

  function setStatus(message, tone = "") {
    const el = byId("mailSenderStatus");
    if (el) { el.textContent = message || ""; el.classList.toggle("is-error", tone === "error"); }
  }

  const VERDICT = {
    verified: "SendGrid has verified this address.",
    "not-verified": "SendGrid has not verified this address. Emails go out from the default until it is.",
    unknown: "SendGrid did not answer, so the address could not be checked. The account may be under review."
  };

  function paint(state) {
    const domains = state.sendgrid?.domains || [];
    byId("mailSenderHost").innerHTML = `
      <div class="profile-grid"><label>FLOQR sends email from
        <input id="mailSenderAddress" type="email" maxlength="200" autocomplete="off" spellcheck="false" value="${esc(state.fromEmail)}"/></label></div>
      <p class="sub small">${esc(VERDICT[state.sendgrid?.state] || VERDICT.unknown)}${domains.length ? ` Verified domains: ${esc(domains.join(", "))}.` : ""}
        Default: ${esc(state.defaultFrom)}.${state.updatedAtMs ? ` Last changed ${esc(new Date(state.updatedAtMs).toLocaleString())} by ${esc(state.updatedByEmail)}.` : ""}</p>
      <div class="queue-actions">
        <button id="mailSenderSave" class="primary" type="button">Save</button>
        <button id="mailSenderTest" type="button">Send me a test email</button>
      </div>`;
    byId("mailSenderSave").addEventListener("click", event => run(event.currentTarget, async () => {
      const fromEmail = byId("mailSenderAddress").value.trim().toLowerCase();
      const reason = await root.FLOQRReasonPrompt.ask({summary: `Send every FLOQR email from ${fromEmail}`, minLength: 8});
      if (!reason) return;
      paint(await call({action: "save", fromEmail, reason}));
      setStatus(`Saved. Every FLOQR email comes from ${fromEmail} within a minute.`);
    }));
    byId("mailSenderTest").addEventListener("click", event => run(event.currentTarget, async () => {
      const result = await call({action: "test"});
      if (result.ok) setStatus(`SendGrid accepted the test from ${result.from} to ${result.to}. Check your inbox.`);
      else setStatus(`The test was not sent. SendGrid said: ${result.error}`, "error");
    }));
  }

  async function run(button, action) {
    button.disabled = true;
    setStatus("Working…");
    try {
      const before = byId("mailSenderStatus").textContent;
      await action();
      if (byId("mailSenderStatus").textContent === before) setStatus("");
    } catch (error) {
      setStatus(errorText(error), "error");
    }
    button.disabled = false;
  }

  async function mount() {
    const host = byId("mailSenderHost");
    if (!host) return;
    wanted = true;
    if (!bound) {
      bound = true;
      document.addEventListener("floqr:sos2fa-unlocked", () => { if (wanted) mount(); });
    }
    if (!unlocked()) { host.innerHTML = '<p class="sub small">Unlock Entity Management with SOS2FA to change the sender.</p>'; return; }
    host.innerHTML = '<p class="sub small">Loading…</p>';
    try { paint(await call({action: "get"})); } catch (error) { host.innerHTML = `<p class="sub small">${esc(errorText(error))}</p>`; }
  }

  root.FLOQRMailSender = {mount};
})(window);
