/* BOT DEE name consent page (Release 2 C, ADR 0010).
   ?c=TOKEN&lang=xx   the friend: read what BOT DEE asks in their language, confirm 18+, agree or decline
   ?w=TOKEN&lang=xx   the friend: withdraw — the name and the consent record are deleted at once
   ?manage=ID         the patron (signed in): QR code / link for the friend, a sentence to read aloud for verbal
                      consent (recorded here, checked by BOT DEE, kept as proof), status, and "Forget"
   All wording comes from the server in the chosen language; the English below is only a fallback. */
(function (global) {
  "use strict";

  const LANGS = {en: "English", de: "Deutsch", fr: "Français", es: "Español", it: "Italiano", pt: "Português", ru: "Русский", el: "Ελληνικά", pl: "Polski", nl: "Nederlands", ar: "العربية"};
  const EN_PAGE = {title: "May BOT DEE remember your name?", adult: "I am 18 or older", agree: "I agree", decline: "No thanks", agreed: "Thank you. BOT DEE will remember your first name for 12 months.", withdrawKeep: "Keep this link to withdraw at any time:", declined: "No problem. Nothing was saved.", expired: "This link has expired or was already used.", withdrawTitle: "Withdraw your consent", withdrawBtn: "Withdraw and delete my name", withdrawn: "Done. Your name and the record of your consent are deleted.", language: "Language", needAdult: "Please confirm you are 18 or older.", error: "Something went wrong. Please try again."};
  const EN_MANAGE = {signIn: "Sign in to see this consent card.", notFound: "This consent card isn't available any more.", micBlocked: "The microphone isn't available. Use the QR code or the link instead.", checking: "Checking…", stop: "Stop", record: "Record", copied: "Link copied."};
  const MAX_RECORD_MS = 10000;

  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(global.location.search);
  const state = {mode: params.get("c") ? "friend" : params.get("w") ? "withdraw" : params.get("manage") ? "manage" : "none", page: EN_PAGE, manage: EN_MANAGE, view: null};

  function show(id, on) {
    const el = $(id);
    if (el) el.classList.toggle("nc-hidden", !on);
  }

  function setText(id, text) {
    const el = $(id);
    if (el) el.textContent = text == null ? "" : String(text);
  }

  function status(text) {
    setText("ncStatus", text);
  }

  function fill(template, vars) {
    return String(template || "").replace(/\{(\w+)\}/g, (all, key) => (vars[key] == null ? all : String(vars[key])));
  }

  function uiLang() {
    const fromI18n = global.FLOQRI18n?.getLanguage?.() || global.FLOQRI18n?.lang || "";
    const code = String(fromI18n || navigator.language || "en").slice(0, 2).toLowerCase();
    return LANGS[code] ? code : "en";
  }

  function chosenLang() {
    const value = String($("ncLang")?.value || params.get("lang") || uiLang()).slice(0, 2).toLowerCase();
    return LANGS[value] ? value : "en";
  }

  function applyDir(lang) {
    const card = document.querySelector(".nc-card");
    if (card) card.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
  }

  function callable(name) {
    return global.firebase.app().functions("us-central1").httpsCallable(name);
  }

  async function call(name, data) {
    const result = await callable(name)(data || {});
    return result?.data || {};
  }

  function fillLanguages(selected) {
    const sel = $("ncLang");
    if (!sel || sel.options.length) {
      if (sel) sel.value = selected;
      return;
    }
    Object.entries(LANGS).forEach(([code, label]) => {
      const opt = document.createElement("option");
      opt.value = code;
      opt.textContent = label;
      sel.appendChild(opt);
    });
    sel.value = selected;
  }

  function renderQr(hostId, url) {
    const host = $(hostId);
    if (!host) return;
    host.textContent = "";
    if (url && global.FLOQRQr?.render) global.FLOQRQr.render(host, url, {size: 220});
  }

  function showWithdrawLink(url) {
    show("ncWithdrawLink", true);
    setText("ncWithdrawKeep", state.page.withdrawKeep);
    const a = $("ncWithdrawHref");
    if (a) {
      a.href = url;
      a.textContent = url;
    }
    renderQr("ncWithdrawQr", url);
  }

  /* ---------------- friend ---------------- */

  async function loadFriend() {
    const lang = chosenLang();
    applyDir(lang);
    status("");
    try {
      const data = await call("getBotDeeNameConsent", {token: params.get("c"), lang});
      state.page = data.text || EN_PAGE;
      setText("ncTitle", state.page.title);
      setText("ncLangLabel", state.page.language);
      if (!data.ok) {
        show("ncFriend", false);
        status(state.page.expired);
        return;
      }
      setText("ncStatement", data.statement);
      setText("ncAdultLabel", state.page.adult);
      setText("ncAgree", state.page.agree);
      setText("ncDecline", state.page.decline);
      show("ncFriend", true);
    } catch (_) {
      status(state.page.error);
    }
  }

  async function respond(decision) {
    if (decision === "agree" && !$("ncAdult")?.checked) {
      status(state.page.needAdult);
      return;
    }
    $("ncAgree").disabled = true;
    $("ncDecline").disabled = true;
    try {
      const data = await call("respondBotDeeNameConsent", {token: params.get("c"), decision, lang: chosenLang(), adult: decision === "agree"});
      show("ncFriend", false);
      if (data.status === "granted") {
        status(state.page.agreed);
        showWithdrawLink(data.withdrawUrl);
      } else if (data.status === "declined") {
        status(state.page.declined);
      } else {
        status(state.page.expired);
      }
    } catch (_) {
      status(state.page.error);
      $("ncAgree").disabled = false;
      $("ncDecline").disabled = false;
    }
  }

  /* ---------------- withdraw ---------------- */

  async function loadWithdraw() {
    const lang = chosenLang();
    applyDir(lang);
    try {
      const data = await call("getBotDeeNameConsent", {token: "", lang});
      state.page = data.text || EN_PAGE;
    } catch (_) {}
    setText("ncTitle", state.page.withdrawTitle);
    setText("ncLangLabel", state.page.language);
    setText("ncWithdrawBtn", state.page.withdrawBtn);
    show("ncWithdraw", true);
  }

  async function withdraw() {
    $("ncWithdrawBtn").disabled = true;
    try {
      const data = await call("withdrawBotDeeNameConsent", {token: params.get("w")});
      show("ncWithdraw", false);
      status(data.ok ? state.page.withdrawn : state.page.expired);
    } catch (_) {
      status(state.page.error);
      $("ncWithdrawBtn").disabled = false;
    }
  }

  /* ---------------- patron ---------------- */

  async function loadManage() {
    const friendLang = chosenLang();
    status("");
    try {
      const data = await call("getBotDeeNameConsentManage", {consentId: params.get("manage"), friendLang, uiLang: uiLang()});
      state.manage = data.text || EN_MANAGE;
      if (!data.ok) {
        setText("ncTitle", "BOT DEE");
        show("ncManage", false);
        status(state.manage.notFound);
        return;
      }
      state.view = data;
      const t = state.manage;
      const vars = {name: data.name};
      setText("ncTitle", fill(t.title, vars));
      setText("ncLangLabel", fill(t.friendLang, vars));
      setText("ncCopy", t.copy);
      setText("ncShare", t.share);
      setText("ncForget", fill(t.forget, vars));
      show("ncManage", true);
      if (data.status === "granted") {
        const date = data.grantedAtMs ? new Date(data.grantedAtMs).toLocaleDateString(uiLang()) : "";
        setText("ncManageStatus", fill(t.granted, {...vars, date}));
        show("ncManagePending", false);
        return;
      }
      setText("ncManageStatus", fill(t.pending, vars));
      show("ncManagePending", true);
      setText("ncScan", fill(t.scan, vars));
      setText("ncFriendLink", data.friendUrl);
      renderQr("ncFriendQr", data.friendUrl);
      setText("ncVerbalH", fill(t.verbalH, vars));
      setText("ncVerbalHint", fill(t.verbalHint, vars));
      setText("ncVerbal", data.verbal);
      const verbal = $("ncVerbal");
      if (verbal) verbal.setAttribute("dir", friendLang === "ar" ? "rtl" : "ltr");
      setText("ncRecord", t.record);
    } catch (err) {
      status(err?.code === "functions/unauthenticated" ? state.manage.signIn : EN_PAGE.error);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(state.view?.friendUrl || "");
      status(state.manage.copied);
    } catch (_) {}
  }

  async function shareLink() {
    const url = state.view?.friendUrl || "";
    if (navigator.share) {
      try {
        await navigator.share({url, title: "BOT DEE"});
      } catch (_) {}
    } else {
      copyLink();
    }
  }

  let recorder = null;

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || "").replace(/^data:[^,]*,/, ""));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  async function toggleRecord() {
    const button = $("ncRecord");
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio: true});
    } catch (_) {
      status(state.manage.micBlocked);
      return;
    }
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = e => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach(track => track.stop());
      button.textContent = state.manage.record;
      button.disabled = true;
      status(state.manage.checking);
      try {
        const blob = new Blob(chunks, {type: recorder.mimeType || "audio/webm"});
        const data = await call("recordBotDeeVerbalConsent", {
          consentId: params.get("manage"),
          lang: chosenLang(),
          audio: await blobToBase64(blob),
          mimeType: blob.type
        });
        if (data.status === "granted") {
          status(fill(state.manage.recorded, {name: state.view?.name || ""}));
          show("ncManagePending", false);
          showWithdrawLink(data.withdrawUrl);
        } else {
          status(state.manage.notClear || EN_PAGE.error);
        }
      } catch (_) {
        status(EN_PAGE.error);
      } finally {
        button.disabled = false;
      }
    };
    recorder.start();
    button.textContent = state.manage.stop;
    setTimeout(() => {
      if (recorder && recorder.state === "recording") recorder.stop();
    }, MAX_RECORD_MS);
  }

  async function forget() {
    try {
      const data = await call("forgetBotDeeName", {consentId: params.get("manage")});
      show("ncManage", false);
      status(data.ok ? fill(state.manage.forgotten, {name: state.view?.name || ""}) : state.manage.notFound);
    } catch (_) {
      status(EN_PAGE.error);
    }
  }

  /* ---------------- start ---------------- */

  function start() {
    const initial = String(params.get("lang") || uiLang()).slice(0, 2).toLowerCase();
    fillLanguages(LANGS[initial] ? initial : "en");
    const reload = {friend: loadFriend, withdraw: loadWithdraw, manage: loadManage}[state.mode];
    $("ncLang")?.addEventListener("change", () => reload && reload());
    $("ncAgree")?.addEventListener("click", () => respond("agree"));
    $("ncDecline")?.addEventListener("click", () => respond("decline"));
    $("ncWithdrawBtn")?.addEventListener("click", withdraw);
    $("ncCopy")?.addEventListener("click", copyLink);
    $("ncShare")?.addEventListener("click", shareLink);
    $("ncRecord")?.addEventListener("click", toggleRecord);
    $("ncForget")?.addEventListener("click", forget);
    if (state.mode === "manage") {
      const auth = global.firebase.auth();
      auth.onAuthStateChanged(user => {
        if (user) loadManage();
        else status(EN_MANAGE.signIn);
      });
      return;
    }
    if (reload) reload();
    else status(EN_PAGE.expired);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(window);
