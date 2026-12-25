/* Email sign-in that redirects to mobile sign-in (s3.5.092; ADR docs/adr/0037-email-to-sms-redirect.md).
 * When the typed email is a VERIFIED email of an account that signs in by mobile, explain, show the last two digits,
 * ask for the full number, then Firebase Auth sends and checks the SMS code. Exposes window.FLOQRSmsRedirect.intercept(email). */
(function (root) {
  "use strict";
  const doc = root.document;
  const byId = id => doc.getElementById(id);
  const L = (key, fallback, vars) => {
    let out = (root.FLOQRI18n?.t?.(key) && root.FLOQRI18n.t(key) !== key) ? root.FLOQRI18n.t(key) : fallback;
    Object.keys(vars || {}).forEach(k => { out = out.split(`{${k}}`).join(vars[k]); });
    return out;
  };
  let confirmation = null;
  let verifier = null;
  let currentEmail = "";

  const fn = name => root.firebase.app().functions("us-central1").httpsCallable(name);
  const say = text => { const el = byId("smsRedirectStatus"); if (el) el.textContent = text; };

  function show(hint, locked) {
    const box = byId("smsRedirectBox");
    if (!box) return;
    byId("smsRedirectIntro").textContent = L("redirect.intro",
      "This email belongs to an account that signs in with a mobile number. To sign in safely, type the full number that ends in {hint}. We will text you a code.", {hint});
    byId("smsRedirectCodeRow").hidden = true;
    byId("smsRedirectNumberRow").hidden = !!locked;
    box.hidden = false;
    say(locked ? L("redirect.locked", "Too many tries. Try again in 24 hours.") : "");
    byId("smsRedirectNumber")?.focus?.();
  }

  async function intercept(email) {
    currentEmail = String(email || "").trim().toLowerCase();
    const box = byId("smsRedirectBox");
    if (!box || !root.firebase?.app || !currentEmail) return false;
    box.hidden = true;
    try {
      const data = (await fn("emailSignInRoute")({email: currentEmail})).data || {};
      if (data.route !== "sms") return false;
      show(data.hint || "", data.locked);
      return true;
    } catch (_) { return false; } // any trouble: the normal email code, as before
  }

  async function sendCode() {
    const phone = "+" + String(byId("smsRedirectNumber")?.value || "").replace(/[^\d]/g, "");
    if (phone.length < 9) { say(L("redirect.enterFull", "Enter your full mobile number, with the country code.")); return; }
    try {
      say(L("redirect.checking", "Checking..."));
      await fn("checkSmsRedirectNumber")({email: currentEmail, phone});
      if (phone.startsWith("+1")) { // US and Canada: Firebase SMS code
        verifier = verifier || new root.firebase.auth.RecaptchaVerifier("smsRedirectRecaptcha", {size: "invisible"});
        confirmation = await root.firebase.auth().signInWithPhoneNumber(phone, verifier);
      } else { // everywhere else: the WhatsApp code FLOQR already signs in with
        const sent = (await fn("requestWhatsAppOtp")({phone})).data || {};
        confirmation = {confirm: async code => {
          const out = (await fn("verifyWhatsAppOtp")({phone, code, challengeId: sent.challengeId})).data || {};
          await root.firebase.auth().signInWithCustomToken(out.customToken);
        }};
      }
      byId("smsRedirectCodeRow").hidden = false;
      byId("smsRedirectCode")?.focus?.();
      say(L("redirect.sent", "Code sent. Enter it here."));
    } catch (error) {
      const left = error?.details?.attemptsLeft;
      if (error?.details?.code === "locked") { byId("smsRedirectNumberRow").hidden = true; say(L("redirect.locked", "Too many tries. Try again in 24 hours.")); }
      else if (error?.details?.code === "mismatch") say(L("redirect.noMatch", "That does not match. Tries left: {n}.", {n: String(left ?? "")}));
      else say(L("redirect.error", "We could not send the code. Try again."));
      try { verifier?.clear?.(); verifier = null; } catch (_) { /* ignore */ }
    }
  }

  async function confirmCode() {
    const code = String(byId("smsRedirectCode")?.value || "").trim();
    if (!confirmation || !code) return;
    try {
      await confirmation.confirm(code);
      say(L("redirect.signedIn", "Verified. You are signed in."));
      byId("smsRedirectBox").hidden = true;
    } catch (_) {
      say(L("redirect.badCode", "That code did not work. Check it and try again."));
    }
  }

  doc.addEventListener("DOMContentLoaded", () => {
    byId("smsRedirectSendBtn")?.addEventListener("click", sendCode);
    byId("smsRedirectConfirmBtn")?.addEventListener("click", confirmCode);
  });
  root.FLOQRSmsRedirect = {intercept};
})(window);
