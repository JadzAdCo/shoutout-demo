/* Country of residence (ADR docs/adr/0054-event-tracking.md): required, and confirmed by the patron.
 * users/{uid}.residenceCountry (two letters) + residenceConfirmedAtMs. It picks the consent rule: a confirmed US patron
 * is counted until they turn it off in My Privacy; everyone else is asked first.
 * countryCode / country stay the address and phone country: they may be a guess, so they only fill in the suggestion. */
(function (root) {
  "use strict";

  const SAVE_WAIT_MS = 8000;

  function t(key, fallback) {
    const s = root.FLOQRI18n?.t ? root.FLOQRI18n.t(key) : "";
    return s && s !== key ? s : fallback;
  }

  /** The country the patron confirmed, or "". */
  function confirmed(profile) {
    const code = profile?.residenceCountry;
    return /^[A-Z]{2}$/.test(code || "") && Number(profile.residenceConfirmedAtMs) > 0 ? code : "";
  }

  /** Best guess to show first: saved country, then phone number, then the country of the internet connection. */
  function suggest({profile, phone, ipCountryCode} = {}) {
    const geo = root.FLOQRGeoCatalog;
    const saved = confirmed(profile) || geo?.countryCodeOf?.(profile?.countryCode || profile?.country);
    if (saved) return saved;
    const ip = geo?.countryCodeOf?.(ipCountryCode) || "";
    const number = String(phone || profile?.phone || "");
    const fromPhone = number.startsWith("+") ? geo?.parsePhoneInput?.(number, "")?.iso2 || "" : "";
    if (!fromPhone) return ip;
    // Several countries share a code such as +1, so only the connection can tell them apart.
    const sharing = geo.countries.filter(row => row.dial === geo.dialOf(fromPhone));
    return sharing.length === 1 ? fromPhone : sharing.some(row => row.iso2 === ip) ? ip : "";
  }

  /** What to save when the patron confirms a country. Nothing if it is the one already confirmed. */
  const answer = (code, profile) => (code && code !== confirmed(profile) ? {residenceCountry: code, residenceConfirmedAtMs: Date.now()} : {});

  /** What My Privacy shows: the patron's own answer, or the US rule if there is none yet. */
  function privacyDefaults(profile) {
    const row = profile || {};
    const us = confirmed(row) === "US" && row.trackingAskFirst !== true;
    const analytics = typeof row.analyticsConsent === "boolean" ? row.analyticsConsent : us;
    const sharing = typeof row.dataSharingConsent === "boolean" ? row.dataSharingConsent : us && analytics && row.doNotSellOrShare !== true;
    return {analytics, sharing};
  }

  /** Saving My Privacy records an answer only if there was one or the box was changed; an untouched box is not an answer. */
  function privacyAnswers(profile, boxes) {
    const shown = privacyDefaults(profile);
    const answers = {};
    if (typeof profile?.analyticsConsent === "boolean" || boxes.analytics !== shown.analytics) answers.analyticsConsent = boxes.analytics;
    if (typeof profile?.dataSharingConsent === "boolean" || boxes.sharing !== shown.sharing) answers.dataSharingConsent = boxes.sharing;
    return answers;
  }

  const usNote = () => t("residence.usNote", "In the United States, FLOQR may count the pages and features you use and remember which ad brought you here, unless you turn this off in My Privacy. If you already said no, that stays.");

  /**
   * The field on Create your profile. The suggestion follows the phone country until the patron picks a country here.
   * Returns value() (the country, once the box is ticked) and analytics() (an answer only if the patron touched that box).
   */
  function bindSignup({selectEl, confirmEl, noteEl, countryEl, analyticsEl, profile, phone}) {
    if (!selectEl || !confirmEl) return null;
    let picked = !!confirmed(profile);
    let analyticsTouched = false;
    const paint = () => {
      const us = selectEl.value === "US";
      noteEl.textContent = us ? usNote() : "";
      noteEl.hidden = !us;
      if (analyticsEl && !analyticsTouched) analyticsEl.checked = privacyDefaults({analyticsConsent: profile?.analyticsConsent, ...answer(selectEl.value)}).analytics;
    };
    const show = code => { root.FLOQRGeoCatalog?.fillCountrySelect?.(selectEl, code); confirmEl.checked = false; paint(); };
    show(suggest({profile, phone, ipCountryCode: countryEl?.value}));
    if (picked) confirmEl.checked = true;
    selectEl.onchange = () => { picked = true; paint(); };
    if (countryEl) countryEl.addEventListener("change", () => { if (!picked && !confirmEl.checked) show(countryEl.value); });
    if (analyticsEl) analyticsEl.onchange = () => { analyticsTouched = true; };
    return {
      value: () => (confirmEl.checked ? selectEl.value : ""),
      analytics: () => (analyticsTouched ? {analyticsConsent: analyticsEl.checked} : {}),
      suggestIp: code => { if (!picked && !selectEl.value) show(root.FLOQRGeoCatalog?.countryCodeOf?.(code) || ""); }
    };
  }

  /** Asks a member who has not confirmed a country yet. One choice, one button. Resolves with what was saved, or null. */
  async function askIfNeeded({db, user, profile}) {
    const doc = root.document;
    if (!user || !root.FLOQRProfileStatus?.isComplete?.(profile) || confirmed(profile) || doc.getElementById("floqrResidenceAsk")) return null;
    const box = doc.createElement("dialog");
    box.id = "floqrResidenceAsk";
    box.setAttribute("aria-labelledby", "floqrResidenceTitle");
    box.style.cssText = "width:min(440px,calc(100vw - 32px));max-height:85vh;overflow:auto;padding:20px;border-radius:18px;background:#14141c;color:#fff;border:1px solid #4a4a5e;font-size:15px;line-height:1.45";
    doc.body.appendChild(box);
    const add = (tag, text, style, parent = box) => {
      const el = doc.createElement(tag);
      if (text) el.textContent = text;
      if (style) el.style.cssText = style;
      parent.appendChild(el);
      return el;
    };
    add("h2", t("residence.title", "Which country do you live in?"), "margin:0 0 8px;font-size:20px;color:#fff").id = "floqrResidenceTitle";
    add("p", t("residence.why", "FLOQR needs this to apply your country's privacy rules. You can change it in Profile & Settings."), "margin:0 0 14px");
    const label = add("label", t("residence.label", "Country of residence"), "display:grid;gap:6px;color:#fff;font-weight:600;margin:0 0 12px");
    const select = add("select", "", "width:100%;min-height:48px", label);
    const note = add("p", "", "margin:0 0 14px");
    const error = add("p", "", "margin:0 0 10px;color:#ffb4a8");
    error.setAttribute("role", "alert");
    const button = add("button", t("residence.button", "Confirm"), "width:100%;min-height:48px;border-radius:12px;border:1px solid #fff;background:#fff;color:#14141c;font:inherit;font-weight:700;cursor:pointer");
    button.type = "button";
    const paint = () => { note.textContent = select.value === "US" ? usNote() : ""; note.hidden = !note.textContent; };
    const fill = code => { root.FLOQRGeoCatalog?.fillCountrySelect?.(select, code); paint(); };
    const first = suggest({profile, phone: user.phoneNumber});
    fill(first);
    select.addEventListener("change", paint);
    box.addEventListener("cancel", event => event.preventDefault());
    box.showModal();
    // The connection's country is only looked up when the profile and phone say nothing.
    if (!first) root.FLOQRProfileLocale?.resolveIpCountry?.().then(hint => { if (!select.value) fill(suggest({phone: user.phoneNumber || profile.phone, ipCountryCode: hint?.ipCountryCode || hint?.ipCountry})); }).catch(() => {});
    return new Promise(resolve => {
      button.addEventListener("click", async () => {
        if (!select.value) { error.textContent = t("residence.required", "Choose the country you live in."); select.focus(); return; }
        button.disabled = true;
        const row = answer(select.value, profile);
        try {
          // Offline the save is queued, so don't hold the page for it.
          await Promise.race([db.collection("users").doc(user.uid).set(row, {merge: true}), new Promise(done => setTimeout(done, SAVE_WAIT_MS))]);
          box.remove();
          root.FLOQRTracking?.recheck?.();
          resolve(row);
        } catch (failure) {
          // Never lock someone out over this. The question comes back on the next visit.
          console.warn("FLOQR country of residence was not saved", failure?.message || failure);
          box.remove();
          resolve(null);
        }
      });
    });
  }

  root.FLOQRResidence = {confirmed, suggest, answer, privacyDefaults, privacyAnswers, bindSignup, askIfNeeded};
})(window);
