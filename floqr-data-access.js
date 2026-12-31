/* My Profile → My Privacy: requests to see the patron's details (ADR 0069). The patron answers here, signed in, and nowhere else.
 * Choices start unticked. The server checks every answer again and only accepts it once, in time, for what was asked. */
(function (root) {
  "use strict";
  const TEXT_VERSION = "2026-12-31"; // functions/data-access-core.js TEXT_VERSION: change both when the wording of the yes changes
  const TEXT = {
    title: "Requests to see your details",
    intro: "The FLOQR team asks to see some of your details. They see nothing unless you say yes, and only what you tick.",
    howLong: "Your yes lasts 24 hours. Each time, the details open for 15 minutes at most. You can stop it at any time, and AI agents are never allowed to see them.",
    why: "Why", allow: "Allow what I ticked", refuse: "No", stop: "Stop access now", tick: "Tick what the team may see first, or choose No.",
    until: "Until", answerBy: "Answer by (no answer means no)", opened: "Opened", never: "Not opened yet", failed: "That didn’t work. Reload the page and try again.",
    "reason.help": "To answer a question you sent us", "reason.signIn": "To fix a sign-in problem", "reason.payment": "To fix a payment problem", "reason.other": "Another reason",
    "group.contact": "Name, email and phone number", "group.address": "Saved address", "group.profile": "Language, country of residence, age range and travel", "group.signIn": "Sign-in methods, account status and last sign-in",
    "state.pending": "Waiting for your answer", "state.allowed": "You allowed it", "state.refused": "You said no", "state.stopped": "Stopped", "state.expired": "No answer, so no access", "state.ended": "Your yes has run out"
  };
  const doc = root.document;
  const host = () => doc.getElementById("dataAccessPatron");
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const t = key => {
    const value = root.FLOQRI18n?.t?.(`dataAccess.${key}`);
    return value && value !== `dataAccess.${key}` ? value : TEXT[key];
  };
  const when = ms => new Date(ms).toLocaleString(doc.documentElement.lang || undefined, {dateStyle: "medium", timeStyle: "short"});
  const call = async (name, data = {}) => (await root.firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};
  let rows = [];

  function card(row) {
    const list = keys => keys.map(key => `<li>${esc(t(`group.${key}`))}</li>`).join("");
    const pending = row.state === "pending";
    const choices = pending
      ? row.groups.map(key => `<label class="consent-checkbox"><input type="checkbox" value="${esc(key)}"/><span>${esc(t(`group.${key}`))}</span></label>`).join("")
      : "";
    const opened = row.openedAtMs.length ? `${esc(t("opened"))}: ${row.openedAtMs.map(ms => esc(when(ms))).join("; ")}` : esc(t("never"));
    return `<article class="queue-item" data-id="${esc(row.id)}">
      <p><strong>${esc(t(`state.${row.state}`))}</strong></p>
      ${pending ? `<p>${esc(t("intro"))}</p>` : ""}
      <p>${esc(t("why"))}: ${esc(t(`reason.${row.reason}`))}${row.note ? `. <q dir="auto">${esc(row.note)}</q>` : ""}</p>
      ${pending ? `<div class="profile-grid">${choices}</div><p class="sub small">${esc(t("howLong"))}</p><p class="sub small">${esc(t("answerBy"))}: ${esc(when(row.answerByMs))}</p>
        <div class="queue-actions"><button type="button" class="primary" data-do="allow">${esc(t("allow"))}</button><button type="button" data-do="refuse">${esc(t("refuse"))}</button></div>` : `<ul class="sub small">${list(row.allowed.length ? row.allowed : row.groups)}</ul>`}
      ${row.state === "allowed" ? `<p class="sub small">${esc(t("until"))}: ${esc(when(row.consentUntilMs))}</p>` : ""}
      ${["allowed", "stopped", "ended"].includes(row.state) && row.allowed.length ? `<p class="sub small">${opened}</p>` : ""}
      ${row.state === "allowed" ? `<div class="queue-actions"><button type="button" class="danger" data-do="stop">${esc(t("stop"))}</button></div>` : ""}
      <p class="status" role="status"></p>
    </article>`;
  }

  function paint() {
    const el = host();
    el.classList.toggle("hidden", !rows.length);
    el.innerHTML = rows.length ? `<h3>${esc(t("title"))}</h3>${rows.map(card).join("")}` : "";
  }

  async function load() {
    rows = (await call("myDataAccessRequests")).requests || [];
    paint();
  }

  async function act(button) {
    const box = button.closest("[data-id]");
    const say = message => { box.querySelector(".status").textContent = message; };
    const ticked = [...box.querySelectorAll("input:checked")].map(input => input.value);
    const what = button.dataset.do;
    if (what === "allow" && !ticked.length) return say(t("tick"));
    box.querySelectorAll("button").forEach(b => { b.disabled = true; });
    try {
      const {request} = what === "stop"
        ? await call("stopDataAccess", {id: box.dataset.id})
        : await call("answerDataAccessRequest", {id: box.dataset.id, allowed: what === "allow" ? ticked : [], textVersion: TEXT_VERSION});
      rows = rows.map(row => (row.id === request.id ? request : row));
      paint();
    } catch (_) {
      box.querySelectorAll("button").forEach(b => { b.disabled = false; });
      say(t("failed"));
    }
  }

  function start() {
    const el = host();
    if (!el || !root.firebase?.auth) return;
    el.addEventListener("click", event => {
      const button = event.target.closest("button[data-do]");
      if (button) act(button);
    });
    root.addEventListener("floqr:ui-language", () => { if (rows.length) paint(); });
    root.firebase.auth().onAuthStateChanged(async user => {
      rows = [];
      paint();
      if (!user) return;
      const features = root.FLOQRFeatureServices;
      await features?.ensureLoaded?.({db: root.firebase.firestore(), user});
      if (features?.canAccess?.("dataAccess")) load().catch(error => console.warn("data access requests", error?.message || error));
    });
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
  root.FLOQRDataAccess = {TEXT_VERSION, load};
})(window);
