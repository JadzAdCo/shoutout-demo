/* FLOQR advertising: read and accept the terms and the price (ADR 0042).
   ad-service.html?club=<id>    a club admin, signed in
   ad-service.html#t=<token>    an outside company, by the private link in its email (no account)
   ad-service.html?terms=1       the terms to read, for the other ad forms
   ad-service.html#stop=<token> a company that is not interested: its details are deleted
   The server decides everything: this page sends back the terms and the price it showed, and the server refuses if either changed. */
(function (root) {
  "use strict";

  const params = new URLSearchParams(root.location.search);
  const hash = new URLSearchParams(root.location.hash.slice(1));
  const clubId = params.get("club") || "";
  const token = hash.get("t") || "";
  const stopToken = hash.get("stop") || "";
  let view = null;
  let paint = () => {};

  const byId = id => document.getElementById(id);
  const esc = value => root.FLOQRLegalDocs.esc(value);
  const lang = () => String(root.FLOQRI18n?.getLanguage?.() || "en");
  const callable = name => root.firebase.app().functions("us-central1").httpsCallable(name);
  const who = () => (token ? {token} : {clubId});
  const money = cents => root.FLOQRClubAd.money(cents);

  function T(key, english, vars = {}) {
    const found = root.FLOQRI18n?.t?.(key);
    return String(found && found !== key ? found : english).replace(/\{(\w+)\}/g, (m, name) => (name in vars ? vars[name] : m));
  }

  const setStatus = message => { byId("adServiceStatus").textContent = message || ""; };
  const reason = error => String(error?.message || "").replace(/^.*?:\s(?=[A-Z])/, "") || T("clubAd.subFailed", "That did not work. Try again.");

  function show(render) {
    paint = render;
    render();
  }

  /** Runs once per press: the button stays off while it works and comes back with the reason if it fails. */
  async function press(button, action) {
    button.disabled = true;
    setStatus("");
    try {
      await action();
    } catch (error) {
      setStatus(reason(error));
      button.disabled = false;
    }
  }

  const priceLabel = (interval, cents) => (interval === "year" ? T("clubAd.perYear", "{price} a year", {price: money(cents)}) : T("clubAd.perMonth", "{price} a month", {price: money(cents)}));

  const governs = () => (lang().slice(0, 2) === "en" ? "" : `<p class="small">${esc(T("pg.legal.englishGoverns", "Legal documents are shown in English, the version that governs."))}</p>`);

  function plans() {
    const s = view.service;
    return [["month", s.monthlyCents], ["year", s.yearlyCents]].filter(([, cents]) => cents);
  }

  function acceptScreen(cancelled) {
    const {service, account, terms} = view;
    const offered = plans();
    const points = service.free
      ? [T("adsvc.pointFree", "It is free now. If FLOQR starts charging, you get a message first, and you are never charged unless you accept the price.")]
      : [T("adsvc.pointRenews", "Renews automatically until you cancel."), T("adsvc.pointNoRefund", "Subscription payments are not refunded, except where the law requires it.")];
    points.push(T("adsvc.pointReview", "FLOQR approves every ad before it runs."));
    byId("adServiceBody").innerHTML = `
      <h2>${esc(account.name)}</h2>
      ${service.free ? "" : `<fieldset class="ad-service-plans"><legend>${esc(T("adsvc.choose", "Choose a plan"))}</legend>${offered.map(([interval, cents], i) =>
        `<label><input type="radio" name="plan" value="${interval}" ${i ? "" : "checked"}> ${esc(priceLabel(interval, cents))}</label>`).join("")}</fieldset>`}
      <ul>${points.map(point => `<li>${esc(point)}</li>`).join("")}</ul>
      <h3>${esc(T("adsvc.terms", "Terms and conditions"))}</h3>
      ${governs()}
      <div class="ad-service-terms" tabindex="0" lang="en" dir="ltr">${root.FLOQRLegalDocs.renderBody(terms.body)}</div>
      <label class="ad-service-agree"><input type="checkbox" id="adServiceAgree"><span id="adServiceAgreeText"></span></label>
      <button type="button" class="primary" id="adServiceAccept" disabled>${esc(service.free ? T("adsvc.accept", "Accept") : T("adsvc.acceptPay", "Accept and pay"))}</button>`;
    const chosen = () => {
      const interval = byId("adServiceBody").querySelector("[name=plan]:checked")?.value || "";
      return {interval, priceCents: (offered.find(([key]) => key === interval) || [0, 0])[1]};
    };
    const agree = byId("adServiceAgree");
    // The sentence names the price, so a different plan has to be accepted again.
    const sentence = () => {
      const {interval, priceCents} = chosen();
      byId("adServiceAgreeText").textContent = service.free
        ? T("adsvc.agreeFree", "I accept the terms and conditions for {name}.", {name: account.name})
        : T("adsvc.agreePaid", "I accept the terms and conditions and the price of {price} for {name}. I understand that subscription payments are not refunded.", {name: account.name, price: priceLabel(interval, priceCents)});
      agree.checked = false;
      byId("adServiceAccept").disabled = true;
    };
    sentence();
    byId("adServiceBody").querySelectorAll("[name=plan]").forEach(input => input.addEventListener("change", sentence));
    agree.addEventListener("change", () => { byId("adServiceAccept").disabled = !agree.checked; });
    byId("adServiceAccept").addEventListener("click", event => press(event.currentTarget, async () => {
      if (!service.free) setStatus(T("ads.c.redirecting", "Opening secure checkout…"));
      const result = (await callable("clubAdSubscribe")({...who(), ...chosen(), accept: agree.checked, termsHash: terms.hash, lang: lang()}))?.data || {};
      if (result.checkoutUrl) { root.location.assign(result.checkoutUrl); return; }
      await load(false);
    }));
    if (cancelled) setStatus(T("adsvc.cancelled", "The payment was not completed. Nothing was charged."));
  }

  /** Accepted: a company makes its ads here; a club goes to Club Admin, where its ad is drafted from its own record. */
  function readyScreen() {
    const {service, account} = view;
    byId("adServiceBody").innerHTML = `<h2>${esc(account.name)}</h2><p>${esc(T("adsvc.ready", "You can make ads now. FLOQR approves each ad before it runs."))}</p><div id="adServiceAd"></div><div id="adServiceInvoices"></div>`;
    root.FLOQRAdInvoices.mount(byId("adServiceInvoices"), {clubId: token ? "" : account.id, token});
    root.FLOQRClubAd.mount(byId("adServiceAd"), {clubId: account.id, token, club: {brandName: account.name}, service, adHref: token ? "" : `./admin.html?location=${encodeURIComponent(account.id)}&panel=inappmarketing`});
  }

  function stopScreen() {
    byId("adServiceBody").innerHTML = `<p>${esc(T("adsvc.stopAsk", "Stop messages about FLOQR advertising and delete your details?"))}</p>
      <button type="button" class="primary" id="adServiceStop">${esc(T("adsvc.stopDo", "Stop and delete"))}</button>`;
    byId("adServiceStop").addEventListener("click", event => press(event.currentTarget, async () => {
      await callable("adServiceTerms")({token: stopToken, action: "stop"});
      show(() => { byId("adServiceBody").innerHTML = `<p>${esc(T("adsvc.stopped", "Done. Your details are deleted."))}</p>`; });
    }));
  }

  async function readTerms() {
    try {
      const {terms} = (await callable("adServiceTerms")({action: "terms"})).data;
      show(() => { byId("adServiceBody").innerHTML = `<h2>${esc(T("adsvc.terms", "Terms and conditions"))}</h2>${governs()}<div lang="en" dir="ltr">${root.FLOQRLegalDocs.renderBody(terms.body)}</div>`; });
    } catch (error) {
      setStatus(reason(error));
    }
  }

  function signInScreen() {
    byId("adServiceBody").innerHTML = `<p>${esc(T("adsvc.signIn", "Sign in with the FLOQR account that manages this club."))}</p>
      <button type="button" class="primary" id="adServiceSignIn">${esc(T("pg.smsConsent.signIn", "Sign in with Google"))}</button>
      <p class="small">${esc(T("adsvc.signInOther", "If you sign in another way, sign in to FLOQR first, then open this link again."))}</p>`;
    byId("adServiceSignIn").addEventListener("click", event => press(event.currentTarget, () => root.firebase.auth().signInWithPopup(new root.firebase.auth.GoogleAuthProvider())));
  }

  async function load(first) {
    try {
      const paid = first && params.get("paid") === "1";
      view = (await callable("adServiceTerms")({...who(), paid}))?.data;
      if (view.service.canPost) { show(readyScreen); return; }
      if (paid) {
        show(() => { byId("adServiceBody").innerHTML = `<h2>${esc(view.account.name)}</h2><p>${esc(T("adsvc.confirming", "Your payment is being confirmed. Reload this page in a minute."))}</p>`; });
        return;
      }
      show(() => acceptScreen(first && params.get("cancelled") === "1"));
    } catch (error) {
      const message = reason(error);
      show(() => { byId("adServiceBody").innerHTML = `<p>${esc(message)}</p>`; });
    }
  }

  function start() {
    if (!root.firebase.apps.length) root.firebase.initializeApp(root.firebaseConfig);
    root.addEventListener("floqr:ui-language", () => paint());
    if (params.get("terms") === "1") { readTerms(); return; }
    if (stopToken) { show(stopScreen); return; }
    if (token) { load(true); return; }
    if (!clubId) { show(() => { byId("adServiceBody").innerHTML = `<p>${esc(T("adsvc.noLink", "Open this page from the link in your message, or from Make an ad in Club Admin."))}</p>`; }); return; }
    root.firebase.auth().onAuthStateChanged(user => { if (user) load(true); else show(signInScreen); });
  }

  start();
})(window);
