/* My AI portrait (beta) — botdee-portrait.html. Feature key "botDeePortrait" (test feature: Master Admins + granted
 * beta testers), 18+ only. The photo is resized in the browser, sent once to makeBotDeePortrait and never stored.
 * Server: functions/botdee-portrait-functions.js. Wiring: docs/FEATURE-WIRING.md → "My AI portrait (beta)". */
(function (global) {
  "use strict";

  const CONSENT_VERSION = "portrait-consent-v1"; // must match functions/botdee-portrait-core.js
  const MAX_SIDE = 1600;
  const JPEG_QUALITY = 0.9;

  let photo = null; // {base64, mimeType}
  let current = null;
  let canUseForFace = false;
  let busy = false;
  let pickSeq = 0; // only the newest photo pick may set `photo`

  function t(key, fallback) {
    const s = global.FLOQRI18n?.t?.(key);
    return !s || s === key ? fallback : s;
  }
  const $ = id => document.getElementById(id);
  const show = (el, on) => el && el.classList.toggle("hidden", !on);

  async function call(name, data) {
    const res = await firebase.app().functions("us-central1").httpsCallable(name, {timeout: 130000})(data || {});
    return res.data;
  }

  function status(msg, kind) {
    const el = $("ptStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.dataset.kind = kind || "";
  }

  function errorText(err) {
    const code = String(err?.message || err?.code || err || "");
    const map = {
      portrait_refused: t("portrait.err.refused", "We couldn't find exactly one adult face in that photo. Try a clear photo of just you."),
      portrait_no_image: t("portrait.err.noImage", "No portrait came back this time. Try again or use another photo."),
      portrait_failed: t("portrait.err.failed", "The portrait service didn't answer. Try again in a minute."),
      portrait_busy: t("portrait.err.busy", "You've made several portraits today. Try again tomorrow."),
      portrait_not_configured: t("portrait.err.setup", "My AI portrait isn't set up on the server yet."),
      image_too_large: t("portrait.err.tooLarge", "That photo is too large. Try another one."),
      image_too_small: t("portrait.err.tooSmall", "That photo is too small. Use a larger, clearer one."),
      bad_image: t("portrait.err.badImage", "That file isn't a photo we can use. Try a JPG or PNG."),
      consent_outdated: t("portrait.err.outdated", "This page was updated. Reload it and try again."),
      portrait_delete_failed: t("portrait.err.deleteFailed", "We couldn't delete your portrait just now. Try again in a minute."),
      no_photo: t("portrait.err.noPhoto", "Choose a photo of yourself first."),
      consent_: t("portrait.err.consent", "Tick both boxes to continue."),
      age_required: t("ageGate.sub", "Enter your date of birth once. We keep only your age in years (up to 25) to apply your country's age rules, never the date."),
      age_restricted: global.FLOQRAgeGate?.blockedText?.(err?.details?.minAge) || t("ageGate.under18", "This feature is for people 18 and over."),
      master_admin_only: t("portrait.err.adminOnly", "Only a Master Admin can set the BOT DEE Face portrait.")
    };
    for (const [k, v] of Object.entries(map)) if (code.includes(k)) return v;
    return t("portrait.err.generic", "Something went wrong. Try again.");
  }

  function canMake() {
    return !!photo && $("ptIsMe").checked && $("ptAgree").checked && !busy;
  }
  function refreshButton() {
    $("ptMake").disabled = !canMake();
  }

  function setBusy(on) {
    busy = on;
    document.body.classList.toggle("pt-busy", on);
    refreshButton();
    ["ptDelete", "ptUseFace"].forEach(id => { if ($(id)) $(id).disabled = on; });
  }

  function paintCurrent() {
    show($("ptCurrent"), !!current);
    if (!current) return;
    $("ptImage").src = current.url;
    $("ptImage").alt = t("portrait.imageAlt", "Your AI portrait");
    // The Storage object is served with Content-Disposition: attachment and the right extension, so this saves it.
    $("ptDownload").href = current.url;
    show($("ptUseFace"), canUseForFace);
    show($("ptFaceNote"), canUseForFace);
    $("ptUseFace").textContent = current.usedForBotDeeFace
      ? t("portrait.usedFace", "Used for BOT DEE Face")
      : t("portrait.useFace", "Use for BOT DEE Face");
  }

  /** Resize to at most MAX_SIDE on the long edge and re-encode as JPEG (drops EXIF, including location). */
  function readPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error("bad_image"));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        resolve({dataUrl, base64: dataUrl.split(",")[1] || "", mimeType: "image/jpeg"});
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("bad_image"));
      };
      img.src = url;
    });
  }

  async function onFile() {
    const file = $("ptFile").files?.[0];
    const seq = ++pickSeq;
    photo = null;
    show($("ptPreview"), false);
    refreshButton();
    if (!file) return;
    try {
      const read = await readPhoto(file);
      if (seq !== pickSeq) return; // a newer pick replaced this one while it decoded
      photo = {base64: read.base64, mimeType: read.mimeType};
      $("ptPreview").src = read.dataUrl;
      $("ptPreview").alt = t("portrait.previewAlt", "The photo you chose");
      show($("ptPreview"), true);
      status("");
    } catch (err) {
      if (seq === pickSeq) status(errorText(err), "error");
    }
    refreshButton();
  }

  async function onMake(ev) {
    ev.preventDefault();
    if (!canMake()) return status(errorText(photo ? "consent_" : "no_photo"), "error");
    setBusy(true);
    status(t("portrait.working", "Making your portrait. This can take up to a minute…"));
    try {
      const out = await call("makeBotDeePortrait", {
        imageBase64: photo.base64,
        mimeType: photo.mimeType,
        background: $("ptBackground").value,
        consent: {isMe: $("ptIsMe").checked, agree: $("ptAgree").checked, version: CONSENT_VERSION}
      });
      current = out.portrait;
      paintCurrent();
      status(t("portrait.done", "Your portrait is ready."), "ok");
      $("ptCurrent").scrollIntoView({behavior: "smooth", block: "start"});
    } catch (err) {
      status(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    setBusy(true);
    try {
      await call("deleteBotDeePortrait");
      current = null;
      paintCurrent();
      status(t("portrait.deleted", "Your portrait was deleted."), "ok");
    } catch (err) {
      status(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function onUseFace() {
    setBusy(true);
    try {
      await call("useBotDeePortraitForFace");
      if (current) current.usedForBotDeeFace = true;
      paintCurrent();
      status(t("portrait.faceSet", "BOT DEE Face will show this portrait while it sleeps."), "ok");
    } catch (err) {
      status(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function onSignedIn() {
    // 18+ only. Asks the date of birth once; the server keeps only the band.
    const adult = global.FLOQRAgeGate ? await global.FLOQRAgeGate.ensureAdult() : true;
    if (!adult) {
      $("ptForm").querySelectorAll("input, select, button").forEach(el => { el.disabled = true; });
      return status(global.FLOQRAgeGate?.blockedText?.() || t("ageGate.under18", "This feature is for people 18 and over."), "error");
    }
    try {
      const out = await call("getBotDeePortrait");
      current = out.portrait;
      canUseForFace = out.canUseForFace === true;
      paintCurrent();
    } catch (err) {
      status(errorText(err), "error");
    }
  }

  function bind() {
    $("ptFile").addEventListener("change", () => { onFile(); });
    $("ptIsMe").addEventListener("change", refreshButton);
    $("ptAgree").addEventListener("change", refreshButton);
    $("ptForm").addEventListener("submit", onMake);
    $("ptDelete").addEventListener("click", onDelete);
    $("ptUseFace").addEventListener("click", onUseFace);
  }

  function boot() {
    bind();
    if (global.FLOQRNav?.applyGlobalBack) global.FLOQRNav.applyGlobalBack();
    if (!global.firebase) return status(t("portrait.err.generic", "Something went wrong. Try again."), "error");
    if (!global.firebase.apps?.length && global.firebaseConfig) firebase.initializeApp(global.firebaseConfig);
    firebase.auth().onAuthStateChanged(u => {
      if (u) onSignedIn().catch(() => {});
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window);
