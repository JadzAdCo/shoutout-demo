/* Verified contact (s3.5.091; ADR docs/adr/0036-verified-contact.md).
   A patron must keep a verified email and a verified mobile. Verified means Firebase Auth confirmed it: the emailed link
   (verifyBeforeUpdateEmail) or the texted code (linkWithPhoneNumber). FLOQR does not use a typed-only email or number.
   While one is missing, "My Profile" in the profile menu and the profile card blink red. Everywhere: blink only.
   In My Profile: one compact row per contact, with one button each. */
(function (root) {
  "use strict";

  const SYNC_KEY = "floqr.contactSyncAt";
  const SYNC_EVERY_MS = 10 * 60 * 1000;
  let status = {needs: [], email: "", phone: "", emailPending: false};

  function t(key, fallback) {
    const s = root.FLOQRI18n?.t?.(key);
    return s && s !== key ? s : fallback;
  }
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
  const byId = id => document.getElementById(id);
  const fn = name => root.firebase.app().functions("us-central1").httpsCallable(name);

  /** Pure: which contacts still need verifying, from a sync answer. */
  function missing(answer) {
    const needs = Array.isArray(answer?.needs) ? answer.needs.filter(k => k === "email" || k === "phone") : [];
    return needs;
  }

  function injectStyle() {
    if (byId("floqrContactVerifyStyle")) return;
    const style = document.createElement("style");
    style.id = "floqrContactVerifyStyle";
    style.textContent = `@keyframes floqrContactBlink{0%,100%{box-shadow:0 0 0 0 rgba(220,38,38,0);border-color:inherit}50%{box-shadow:0 0 0 3px rgba(220,38,38,.9);border-color:#dc2626}}
html[data-contact-missing] #floqrGlobalProfileBtn,html[data-contact-missing] a.profile-menu-link[href*="tab=profile"],html[data-contact-missing] .profile-required-card{animation:floqrContactBlink 1.2s ease-in-out infinite}
html[data-contact-missing] a.profile-menu-link[href*="tab=profile"]{color:#dc2626}
@media (prefers-reduced-motion:reduce){html[data-contact-missing] #floqrGlobalProfileBtn,html[data-contact-missing] a.profile-menu-link[href*="tab=profile"],html[data-contact-missing] .profile-required-card{animation:none;box-shadow:0 0 0 3px #dc2626}}
.contact-verify{display:grid;gap:6px;margin:6px 0}.contact-verify-row{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center}.contact-verify-row input{max-width:9em}.contact-verify .ok{color:#15803d}.contact-verify .bad{color:#b91c1c}`;
    document.head.appendChild(style);
  }

  function setMissing(needs) {
    const root_ = document.documentElement;
    if (needs.length) root_.setAttribute("data-contact-missing", needs.join(","));
    else root_.removeAttribute("data-contact-missing");
  }

  async function sync(force) {
    try {
      const last = Number(sessionStorage.getItem(SYNC_KEY) || 0);
      if (!force && Date.now() - last < SYNC_EVERY_MS) return status;
      const user = root.firebase.auth().currentUser;
      if (!user) return status;
      await user.reload().catch(() => {});
      await user.getIdToken(true).catch(() => {});
      const answer = (await fn("syncVerifiedContact")({})).data;
      try { sessionStorage.setItem(SYNC_KEY, String(Date.now())); } catch (_) {}
      status = {...answer, needs: missing(answer)};
      setMissing(status.needs);
      paint();
    } catch (_) { /* a missing network never blocks the page */ }
    return status;
  }

  function paint() {
    const box = byId("contactVerifyBox");
    if (!box) return;
    const emailOk = !status.needs.includes("email");
    const phoneOk = !status.needs.includes("phone");
    box.hidden = emailOk && phoneOk && !box.dataset.touched;
    box.innerHTML =
      `<div class="contact-verify-row" data-kind="email"><span class="${emailOk ? "ok" : "bad"}">${esc(emailOk ? t("contact.email.verified", "Email verified") : t("contact.email.notVerified", "Email not verified. FLOQR cannot use it yet."))}</span>` +
      (emailOk ? "" : `<button type="button" class="buttonlike" data-contact="email">${esc(t("contact.email.send", "Send verification link"))}</button>`) + `</div>` +
      `<div class="contact-verify-row" data-kind="phone"><span class="${phoneOk ? "ok" : "bad"}">${esc(phoneOk ? t("contact.phone.verified", "Mobile verified") : t("contact.phone.notVerified", "Mobile not verified. FLOQR cannot use it yet."))}</span>` +
      (phoneOk ? "" : `<button type="button" class="buttonlike" data-contact="phone">${esc(t("contact.phone.send", "Send code"))}</button>`) + `</div>` +
      `<p class="field-hint" id="contactVerifyMsg" role="status" aria-live="polite"></p><div id="contactVerifyRecaptcha"></div>`;
    box.querySelector('[data-contact="email"]')?.addEventListener("click", sendEmailLink);
    box.querySelector('[data-contact="phone"]')?.addEventListener("click", sendPhoneCode);
  }

  const say = msg => { const m = byId("contactVerifyMsg"); if (m) m.textContent = msg || ""; };
  function errorText(err) {
    const code = String(err?.code || "");
    if (code.includes("requires-recent-login")) return t("contact.error.recent", "For your security, sign in again, then try once more.");
    if (code.includes("already-in-use") || code.includes("already-exists") || code.includes("email-already") || code.includes("account-exists")) return t("contact.error.inUse", "This email or number is already on another FLOQR account.");
    return t("contact.error.generic", "We could not do that. Try again.");
  }

  async function sendEmailLink() {
    const email = String(byId("profileEmail")?.value || "").trim();
    const user = root.firebase.auth().currentUser;
    if (!user || !email) { say(t("contact.error.generic", "We could not do that. Try again.")); return; }
    try {
      await user.verifyBeforeUpdateEmail(email, {url: `${root.location.origin}${root.location.pathname}?contact=email`});
      say(t("contact.email.sent", "Link sent. Open the email, click the link, then come back."));
    } catch (err) { say(errorText(err)); }
  }

  let verifier = null;
  async function sendPhoneCode() {
    const user = root.firebase.auth().currentUser;
    const phone = String(byId("profilePhone")?.value || "").trim();
    if (!user || !/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s().-]/g, ""))) { say(t("contact.error.generic", "We could not do that. Try again.")); return; }
    try {
      const number = phone.replace(/[\s().-]/g, "");
      let confirmation;
      if (number.startsWith("+1")) { // US and Canada: Firebase SMS code
        verifier = verifier || new root.firebase.auth.RecaptchaVerifier("contactVerifyRecaptcha", {size: "invisible"});
        confirmation = await user.linkWithPhoneNumber(number, verifier);
      } else { // everywhere else: the WhatsApp code FLOQR already uses to sign in
        const call = name => root.firebase.app().functions("us-central1").httpsCallable(name);
        const sent = (await call("requestWhatsAppOtp")({phone: number})).data || {};
        confirmation = {confirm: async code => { await call("verifyContactPhoneWhatsApp")({phone: number, code, challengeId: sent.challengeId}); }};
      }
      const row = document.querySelector('.contact-verify-row[data-kind="phone"]');
      row.insertAdjacentHTML("beforeend", `<input id="contactVerifyCode" inputmode="numeric" autocomplete="one-time-code" maxlength="8" aria-label="${esc(t("contact.phone.codeLabel", "Code from SMS or WhatsApp"))}" placeholder="${esc(t("contact.phone.codeLabel", "Code from SMS or WhatsApp"))}"/><button type="button" class="buttonlike" id="contactVerifyConfirm">${esc(t("contact.phone.confirm", "Verify"))}</button>`);
      byId("contactVerifyConfirm").addEventListener("click", async () => {
        try {
          await confirmation.confirm(String(byId("contactVerifyCode").value || "").trim());
          await sync(true);
          say("");
        } catch (err) { say(errorText(err)); }
      });
      say(t("contact.phone.sent", "Code sent. Enter it here."));
    } catch (err) { verifier = null; say(errorText(err)); }
  }

  function mountBox() {
    if (byId("contactVerifyBox") || !byId("profilePhoneHint")) return;
    const box = document.createElement("div");
    box.id = "contactVerifyBox";
    box.className = "contact-verify";
    box.hidden = true;
    byId("profilePhoneHint").closest("label").insertAdjacentElement("afterend", box);
  }

  function start() {
    injectStyle();
    mountBox();
    if (!root.firebase?.auth) return;
    root.firebase.auth().onAuthStateChanged(user => { if (user) sync(false); else setMissing([]); });
    if (/[?&]contact=email/.test(root.location.search)) sync(true);
  }

  root.FLOQRContactVerify = {missing, sync, errorText};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})(window);
