/* patron-app.js v29.09.1 */
/* s3.4.023: L(key, english, vars) returns the line in the UI language, or the English line with
   {vars} filled in when the language packs have not loaded yet. Shared by every block below. */
var FLOQR_PATRON_L = function (key, en, vars) {
  const dict = vars || {};
  try {
    const out = window.FLOQRI18n?.t?.(key, dict);
    if (out && out !== key) return out;
  } catch (_) {}
  return String(en).replace(/\{(\w+)\}/g, (m, name) => (Object.prototype.hasOwnProperty.call(dict, name) ? String(dict[name]) : m));
};
(function () {
  "use strict";
  const L = FLOQR_PATRON_L;
  const byId = id => document.getElementById(id);
  const setText = (id, value) => { const el = byId(id); if (el) el.textContent = value; };
  const setStatus = value => {
    const el = byId("authStatus");
    if (!el) return;
    el.textContent = value || "";
    el.classList.toggle("hidden", !value);
  };
  const qs = (name, fallback = "") => new URL(window.location.href).searchParams.get(name) || fallback;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const unique = items => [...new Set(items.filter(Boolean))].sort();
  const FOOTBALL_TEAM_INTRO_TEMPLATE_ID = "zebbiesFootballTeamIntro";
  const FOOTBALL_TEAM_MEMBER_COUNT = 4;
  const FOOTBALL_AI_TIMEOUT_MS = 5000;
  const floqrId = () => window.FLOQRIdentity || {};
  /* s3.4.023: the club-action list titles, suggestion source labels and house ads in the UI language. */
  const CLUB_ACTION_TITLES = {
    "reserve-a-table": ["pa.clubAction.reserveATable", "Reserve A Table"],
    "join-guest-list": ["pa.clubAction.joinGuestList", "Join Guest List"],
    "pay-vip-entry": ["pa.clubAction.payVipEntry", "Pay VIP Entry"],
    "pay-event-entry": ["pa.clubAction.payEventEntry", "Pay Event Entry"],
    "pay-std-entry": ["pa.clubAction.payStdEntry", "Pay Std Entry"]
  };
  function clubActionTitle(type) {
    const slug = String(type || "").replace("club-action:", "");
    const row = CLUB_ACTION_TITLES[slug];
    if (row) return L(row[0], row[1]);
    return L("pa.clubAction.generic", "Continue");
  }
  const PROVIDER_MODE_LABELS = {
    contextual: ["pa.mode.contextual", "contextual"],
    trending: ["pa.mode.trending", "trending"],
    generic: ["pa.mode.generic", "generic"],
    "birthday context": ["pa.mode.birthday", "birthday context"],
    "curated-fallback": ["pa.mode.curated", "curated"]
  };
  function providerModeLabel(mode) {
    const text = String(mode || "");
    const row = PROVIDER_MODE_LABELS[text];
    if (row) return L(row[0], row[1]);
    const approved = /^Master Admin approved\s*(.*)$/.exec(text);
    if (approved) return L("pa.mode.masterApproved", "Master Admin approved {genre}", {genre: approved[1] || ""}).trim();
    const withContext = /^(\S+) - (.*)$/.exec(text);
    if (withContext && PROVIDER_MODE_LABELS[withContext[1]]) return `${providerModeLabel(withContext[1])} - ${withContext[2]}`;
    return text;
  }
  function localizedAdContent(slot) {
    const ad = AD_CONTENT[slot] || AD_CONTENT.default;
    const id = AD_CONTENT[slot] ? slot : "default";
    return {
      ...ad,
      title: ad.title === "Advertise Here" ? L("pa.ad.advertiseHere", "Advertise Here") : ad.title,
      body: L(`pa.ad.${id}.body`, ad.body),
      badge: L(`pa.ad.${id}.badge`, ad.badge)
    };
  }

  function tt(key, vars, fallback) {
    try {
      const fn = window.FLOQRI18n?.t;
      if (typeof fn === "function") {
        const out = fn(key, vars || {});
        if (out && out !== key) return out;
      }
    } catch (_) {}
    return fallback != null ? fallback : key;
  }

  if (!window.firebaseConfig) { setStatus("firebase-config.js missing window.firebaseConfig."); return; }
  firebase.initializeApp(window.firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const storage = firebase.storage ? firebase.storage() : null;
  const functions = firebase.app().functions("us-central1");

  let currentUser = null;
  let selectedLocationId = null;
  let selectedTemplate = "blackwhite";
  let shoutoutTemplateChosen = false;
  let selectedScreenFormatId = "led-96x48";
  let selectedTemplateVariant = null;
  let confirmationResult = null;
  let locations = {};
  let locationAliases = {};
  let templates = {};
  let events = {};
  let pendingDirectLocation = qs("location", qs("club", ""));
  let pendingDirectEvent = qs("event", "");
  let directVenueShoutoutOpened = false;
  let pendingReturnTo = qs("returnTo", "");
  let cachedUserProfile = null;
  let profileLocaleHint = {};
  let profileHeightCtl = null;
  let profilePickupCtl = null;
  let profileGeoCtl = null;
  let residenceCtl = null;
  let lastProfileReadError = null;
  let minglCandidates = [];
  let minglConnections = [];
  let activeMinglRoomId = "";
  let minglMessagesUnsubscribe = null;
  let minglAttachmentFile = null;
  let templateVariants = {mine:[], community:[], club:[]};
  let locationContextPromise = null;
  let confirmationReturnTimer = null;
  let confirmationCountdownTimer = null;
  let pendingCheckoutUrl = "";
  let pendingTemplateQuery = "";
  let shoutoutTemplateVenueIds = null;
  let personalizedSuggestionTimer = null;
  let pastShoutoutMemoryPromise = null;
  let approvedRecommendationLibrary = [];
  let approvedRecommendationLibraryPromise = null;
  let emailOtpChallengeId = "";
  let emailOtpExpiresAt = 0;
  let emailOtpTimer = null;
  let emailOtpSentAutoCloseTimer = null;
  let whatsappOtpChallengeId = "";
  let whatsappOtpPhone = "";
  let whatsappOtpExpiresAt = 0;
  let whatsappOtpTimer = null;
  let whatsappOtpDelivery = "";
  let whatsappOtpPollTimer = null;
  let whatsappOtpStatusToken = "";

  function isMergedLocation(loc = {}) {
    const status = String(loc.status || "").toLowerCase();
    return status === "merged" || status === "deleted" || !!loc.aliasOf || !!loc.mergedInto;
  }
  function canonicalLocationId(id = "") {
    const key = String(id || "").toLowerCase();
    const loc = locations[key] || window.SHOUTOUT_CLUB_LOCATIONS[key] || {};
    return String(locationAliases[key]?.canonicalLocationId || loc.canonicalLocationId || loc.aliasOf || loc.mergedInto || key || "zebbies-garden-washington-dc").toLowerCase();
  }
  function locationId() { return canonicalLocationId(selectedLocationId || pendingDirectLocation || "zebbies-garden-washington-dc"); }
  function getLocation(id = locationId()) {
    const canonical = canonicalLocationId(id);
    const packaged = window.SHOUTOUT_CLUB_LOCATIONS[canonical] || window.SHOUTOUT_CLUB_LOCATIONS[id] || {};
    const live = locations[canonical] || locations[id] || {};
    const row = Object.keys(live).length
      ? { ...packaged, ...live }
      : (packaged.locationName ? packaged : window.SHOUTOUT_CLUB_LOCATIONS["zebbies-garden-washington-dc"]);
    if (Array.isArray(packaged.soccerJerseyTeamIds) && packaged.soccerJerseyTeamIds.length) {
      row.soccerJerseyTeamIds = packaged.soccerJerseyTeamIds.slice();
    }
    if (Array.isArray(packaged.templates) && packaged.templates.includes("soccerJersey")) {
      row.templates = Array.from(new Set([...(row.templates || packaged.templates || []), "soccerJersey"]));
    }
    ["VenueSupports96x48", "VenueSupports64x48", "VenueSupports64x32"].forEach(key => {
      if (packaged[key] === 1 || packaged[key] === "1") row[key] = 1;
    });
    if (Array.isArray(packaged.displayScreenFormatIds) && packaged.displayScreenFormatIds.length) {
      row.displayScreenFormatIds = Array.from(new Set([...(row.displayScreenFormatIds || []), ...packaged.displayScreenFormatIds]));
    }
    if (packaged.primaryDisplayScreenFormatId) row.primaryDisplayScreenFormatId = packaged.primaryDisplayScreenFormatId;
    if (packaged.secondaryDisplayScreenFormatId) row.secondaryDisplayScreenFormatId = packaged.secondaryDisplayScreenFormatId;
    return window.FLOQRScreenDatapoints?.applyVenue?.(row) || row;
  }
  function getTemplate(id = selectedTemplate) {
    const row = templates[id] || window.SHOUTOUT_TEMPLATES[id] || window.SHOUTOUT_TEMPLATES.neon;
    return window.FLOQRScreenDatapoints?.applyTemplate?.(row) || row;
  }
  function currentTemplateSupportsMedia() {
    const t = getTemplate();
    return !!(t.supportsMedia || t.supportsImage || t.supportsVideo);
  }
  function currentTemplateAccepts() {
    const t = getTemplate();
    if (t.supportsVideo || t.supportsMedia) return "image/*,video/mp4,video/quicktime,video/webm";
    if (t.supportsImage) return "image/*";
    return "";
  }
  function isFootballTeamIntro(templateId = selectedTemplate) {
    return String(templateId || "") === FOOTBALL_TEAM_INTRO_TEMPLATE_ID;
  }
  function footballIntroAllowedHere() {
    const venueIds = window.SHOUTOUT_TEMPLATES?.[FOOTBALL_TEAM_INTRO_TEMPLATE_ID]?.venueIds || [];
    return venueIds.includes(locationId());
  }
  function footballIntroDefaultMain() {
    const loc = getLocation() || {};
    const brand = String(loc.brandName || loc.locationName || "Zebbies").trim().toUpperCase();
    return `${brand} FOOTBALL INTRO`;
  }
  const BALLER_COMPANY_PRESETS = {
    "none": "",
    "were-outside": "WE'RE OUTSIDE LLC",
    "bad-boy": "BAD BOY INC.",
    "baddbches": "BADDB$CHES CORP"
  };
  const BALLER_COMPANY_MAX = 18;
  function ballerCompanyNormalize(value = "") {
    return String(value || "").trim().toUpperCase().slice(0, BALLER_COMPANY_MAX);
  }
  let lastValidBallerFace = null; // {file, previewUrl, uploadResult} — keep on cancel / API failure
  let ballerFaceRequestSeq = 0;
  function isBallerCardTemplate(id = selectedTemplate) {
    const t = getTemplate(id);
    if (t?.ballerCard === true) return true;
    return ["blackCard", "ballersAlert", "blackCardAmex", "ballersAlertAmex"].includes(String(id || t?.id || ""));
  }
  function isBallerAlertTemplate(id = selectedTemplate) {
    const t = getTemplate(id);
    if (!isBallerCardTemplate(id)) return false;
    return t?.ballerAlert === true || t?.requiresFacePhoto === true || String(id || t?.id || "") === "ballersAlert" || String(id || t?.id || "") === "ballersAlertAmex";
  }
  function isMasterAdminViewer() {
    const services = window.FLOQRFeatureServices;
    if (services?.getViewer?.()?.isMasterAdmin === true) return true;
    const g = window.FLOQRFeatureGates;
    if (g?.isMasterAdminEmail?.(currentUser) || g?.isSuperAdmin?.(currentUser, cachedUserProfile)) return true;
    return false;
  }
  function ballerWithAt(handle = "") {
    const raw = String(handle || "").trim();
    if (!raw) return "";
    return raw.startsWith("@") ? raw : `@${raw.replace(/^@+/, "")}`;
  }
  function ballerNameFromSource() {
    // Preserve casing, accents, Unicode, and a leading @ when the source is a handle.
    const source = byId("ballerNameSource")?.value || "displayName";
    const profile = cachedUserProfile || {};
    const emailName = String(currentUser?.email || "").split("@")[0] || "";
    const username = profile.username || emailName || currentUser?.displayName || "patron";
    if (source === "manual") return String(byId("ballerManualName")?.value || "").trim();
    if (source === "floqrHandle") return ballerWithAt(username);
    if (source === "instagram") {
      const ig = String(profile.instagramHandle || profile.socialMediaHandles?.instagram || "").trim();
      return ballerWithAt(ig || username);
    }
    return String(profile.displayName || currentUser?.displayName || username).trim();
  }
  function ballerCompanyFromFields() {
    const preset = byId("ballerCompanyPreset")?.value || "none";
    if (preset === "none" || preset === "") return "";
    if (preset === "custom") return ballerCompanyNormalize(byId("ballerCustomCompany")?.value || "");
    return ballerCompanyNormalize(BALLER_COMPANY_PRESETS[preset] || "");
  }
  function ballerCardPayloadFields() {
    if (!isBallerCardTemplate()) return {};
    const t = getTemplate();
    const formatId = byId("shoutoutScreenFormat")?.value || selectedScreenFormatId || "";
    const formatBg = (t.backgroundUrlByFormat && (t.backgroundUrlByFormat[formatId] || t.backgroundUrlByFormat[String(formatId).replace(/^p125-/, "led-")])) || "";
    const name = ballerNameFromSource();
    const company = ballerCompanyFromFields();
    const placement = ballerFacePlacementFields();
    const prior = lastValidBallerFace?.uploadResult || {};
    return {
      ballerCard: true,
      ballerAlert: isBallerAlertTemplate(),
      ballerBrand: t.ballerBrand || (String(t.id || "").includes("Amex") ? "amex" : "ballers"),
      ballerNameSource: byId("ballerNameSource")?.value || "displayName",
      ballerCompanyPreset: byId("ballerCompanyPreset")?.value || "none",
      ballerCompany: company,
      displayName: name,
      companyName: company,
      backgroundUrl: formatBg || t.defaultBackgroundUrl || "",
      mainText: name,
      subText: company,
      ...placement,
      maskMediaUrl: prior.maskMediaUrl || "",
      maskMediaStoragePath: prior.maskMediaStoragePath || "",
      originalMediaUrl: prior.originalMediaUrl || "",
      originalMediaStoragePath: prior.originalMediaStoragePath || ""
    };
  }
  function syncBallerCardFields() {
    const baller = isBallerCardTemplate();
    const alert = isBallerAlertTemplate();
    byId("ballerCardFields")?.classList.toggle("hidden", !baller);
    byId("ballerFaceHint")?.classList.toggle("hidden", !alert);
    byId("ballerFaceActions")?.classList.toggle("hidden", !alert);
    byId("ballerFacePlacement")?.classList.toggle("hidden", !alert);
    if (baller) {
      byId("mainText")?.closest("label")?.classList.add("hidden");
      document.querySelector(".attribution-controls")?.classList.add("hidden");
    }
    const source = byId("ballerNameSource")?.value || "displayName";
    byId("ballerManualNameWrap")?.classList.toggle("hidden", !baller || source !== "manual");
    const preset = byId("ballerCompanyPreset")?.value || "none";
    byId("ballerCustomCompanyWrap")?.classList.toggle("hidden", !baller || preset !== "custom");
    if (!baller) return;
    const caps = templateDisplayCaps();
    const nameLimit = Math.max(1, Number(caps.main || caps.maxMainCharacters || 28));
    const companyLimit = Math.min(BALLER_COMPANY_MAX, Math.max(1, Number(caps.sub || caps.maxSubCharacters || BALLER_COMPANY_MAX)));
    if (byId("ballerManualName")) byId("ballerManualName").maxLength = nameLimit;
    if (byId("ballerCustomCompany")) byId("ballerCustomCompany").maxLength = companyLimit;
    const name = String(ballerNameFromSource() || "").slice(0, nameLimit);
    const company = ballerCompanyNormalize(ballerCompanyFromFields()).slice(0, companyLimit);
    if (byId("mainText")) byId("mainText").value = name;
    if (byId("subText")) byId("subText").value = company;
    const mediaCard = byId("shoutoutMediaCard");
    if (mediaCard && alert) {
      const note = mediaCard.querySelector(".single-media-upload-note");
      if (note) {
        note.textContent = L("pa.facePhotoRequiredUploadPhotoLibrary", "Face photo required — Upload photo (library/files) or Take photo (camera). Gemini isolates the person; you place the face under the warrior helmet.");
      }
      const label = mediaCard.querySelector(".file-upload-label");
      // Visually hide the native label but keep the input in the accessibility tree / clickable.
      if (label) {
        label.classList.add("baller-file-input-host");
        label.classList.remove("hidden");
        label.setAttribute("aria-hidden", "true");
      }
      const input = byId("shoutoutMediaUpload");
      if (input) {
        input.accept = "image/*";
        input.removeAttribute("capture"); // never force camera-only
      }
      mediaCard.classList.remove("hidden");
      ensureBallerFaceActions(mediaCard);
    } else if (mediaCard) {
      byId("ballerFaceActions")?.classList.add("hidden");
      const label = mediaCard.querySelector(".file-upload-label");
      if (label) {
        label.classList.remove("baller-file-input-host");
        label.classList.remove("hidden");
        label.removeAttribute("aria-hidden");
      }
    }
  }

  function ensureBallerFaceActions(mediaCard) {
    let actions = byId("ballerFaceActions");
    if (!actions && mediaCard) {
      actions = document.createElement("div");
      actions.id = "ballerFaceActions";
      actions.className = "baller-face-actions button-row";
      // One Upload control only — no duplicate "Take photo" beside the native picker sheet.
      actions.innerHTML = `
        <button type="button" id="ballerUploadPhotoBtn" class="primary">${esc(L("pa.uploadPhoto", "Upload photo"))}</button>
        <button type="button" id="ballerFaceRetryBtn" class="hidden">${esc(L("pa.retryBackgroundRemoval", "Retry background removal"))}</button>
        <div id="ballerUploadChooser" class="baller-upload-chooser hidden" role="menu" aria-label="${esc(L("pa.facePhotoSource", "Face photo source"))}">
          <button type="button" id="ballerUploadLibraryBtn" role="menuitem">${esc(L("pa.photoLibraryFiles", "Photo library / files"))}</button>
          <button type="button" id="ballerUploadCameraBtn" role="menuitem">${esc(L("pa.cameraFaceGuide", "Camera \u2014 face guide"))}</button>
        </div>
        <p id="ballerFaceStatus" class="status" aria-live="polite"></p>`;
      const note = mediaCard.querySelector(".single-media-upload-note");
      if (note?.nextSibling) mediaCard.insertBefore(actions, note.nextSibling);
      else mediaCard.appendChild(actions);
    } else if (actions) {
      // Migrate older markup that still had a standalone Take photo button.
      byId("ballerTakePhotoBtn")?.remove();
      if (!byId("ballerUploadChooser") && byId("ballerUploadPhotoBtn")) {
        const chooser = document.createElement("div");
        chooser.id = "ballerUploadChooser";
        chooser.className = "baller-upload-chooser hidden";
        chooser.setAttribute("role", "menu");
        chooser.setAttribute("aria-label", L("pa.facePhotoSource", "Face photo source"));
        chooser.innerHTML = `
          <button type="button" id="ballerUploadLibraryBtn" role="menuitem">${esc(L("pa.photoLibraryFiles", "Photo library / files"))}</button>
          <button type="button" id="ballerUploadCameraBtn" role="menuitem">${esc(L("pa.cameraFaceGuide", "Camera \u2014 face guide"))}</button>`;
        byId("ballerUploadPhotoBtn").insertAdjacentElement("afterend", chooser);
        actions.dataset.bound = "";
      }
    }
    const input = byId("shoutoutMediaUpload");
    // Keep the input operable: display:none file inputs break programmatic click / change on Safari.
    const label = mediaCard?.querySelector(".file-upload-label");
    if (label && isBallerAlertTemplate()) {
      label.classList.add("baller-file-input-host");
      label.classList.remove("hidden");
      label.setAttribute("aria-hidden", "true");
    }
    if (!input || actions?.dataset.bound === "1") return;
    actions.dataset.bound = "1";
    const hideChooser = () => byId("ballerUploadChooser")?.classList.add("hidden");
    byId("ballerUploadPhotoBtn")?.addEventListener("click", () => {
      const chooser = byId("ballerUploadChooser");
      if (!chooser) {
        input.accept = "image/*";
        input.removeAttribute("capture");
        input.click();
        return;
      }
      chooser.classList.toggle("hidden");
    });
    byId("ballerUploadLibraryBtn")?.addEventListener("click", () => {
      hideChooser();
      input.accept = "image/*";
      input.removeAttribute("capture");
      input.click();
    });
    byId("ballerUploadCameraBtn")?.addEventListener("click", () => {
      hideChooser();
      openBallerFaceCameraCapture().catch((err) => {
        // Explicit Cancel only — do not treat getUserMedia AbortError as cancel.
        if (err?.ballerCameraCancelled === true || err?.name === "BallerCameraCancelled") {
          setBallerFaceStatus(L("pa.cameraCancelledChoosePhotoLibraryOr", "Camera cancelled — choose Photo library or try Camera again."));
          return;
        }
        console.warn("baller face camera modal", err?.message || err);
        setBallerFaceStatus(L("pa.cameraUnavailableUsePhotoLibrary", "Camera unavailable \u2014 use Photo library. {detail}", {detail: String(err?.message || "").slice(0, 100)}));
        input.accept = "image/*";
        input.removeAttribute("capture");
        input.click();
      });
    });
    byId("ballerFaceRetryBtn")?.addEventListener("click", () => {
      const prior = lastValidBallerFace?.uploadResult;
      const source = prior?.originalMediaStoragePath
        ? {...prior, mediaUrl: prior.originalMediaUrl || prior.mediaUrl, mediaStoragePath: prior.originalMediaStoragePath}
        : prior;
      if (source?.mediaStoragePath) retryBallerPortraitMask(source).catch(() => {});
    });
  }

  function showBallerFaceLocalPreview(file, objectUrl) {
    const preview = byId("shoutoutMediaPreview");
    const mediaUrlField = byId("shoutoutMediaUrl");
    const mediaTypeField = byId("shoutoutMediaType");
    if (mediaUrlField) {
      if (mediaUrlField.dataset.previewUrl && mediaUrlField.dataset.previewUrl.startsWith("blob:")) {
        try { URL.revokeObjectURL(mediaUrlField.dataset.previewUrl); } catch (_) {}
      }
      mediaUrlField.dataset.previewUrl = objectUrl;
      // Keep value empty until Storage URL exists — preview reads dataset.previewUrl.
      if (!mediaUrlField.value || mediaUrlField.value.startsWith("blob:")) mediaUrlField.value = "";
    }
    if (mediaTypeField) mediaTypeField.value = "image";
    if (preview) {
      preview.classList.remove("hidden");
      preview.innerHTML = `<div class="media-preview-stage baller-face-local-preview"><img src="${esc(objectUrl)}" alt="${esc(L("pa.selectedFacePhoto", "Selected face photo"))}"><div class="media-preview-overlay"><strong>${esc(ballerNameFromSource() || L("pa.yourNameCaps", "YOUR NAME"))}</strong><span>${esc(L("pa.facePhotoSelectedRemovingBackground", "Face photo selected \u2014 removing background\u2026"))}</span></div></div>`;
    }
    lastValidBallerFace = {
      ...(lastValidBallerFace || {}),
      file,
      previewUrl: objectUrl
    };
    if (typeof window.updatePreview === "function") window.updatePreview();
  }

  async function processBallerFaceSelection(file) {
    if (!file || !String(file.type || "").startsWith("image/")) {
      setBallerFaceStatus(L("pa.chooseAnImageFileJpegPng", "Choose an image file (JPEG, PNG, or WebP)."), {retry: false});
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    showBallerFaceLocalPreview(file, objectUrl);
    setBallerFaceStatus(L("pa.uploadingFacePhoto", "Uploading face photo…"));
    try {
      if (!currentUser?.uid) throw new Error(L("pa.signInToPreviewBackgroundRemoval", "Sign in to preview background removal."));
      if (!storage && !firebase.storage) throw new Error(L("pa.firebaseStorageIsNotLoaded", "Firebase Storage is not loaded."));
      const referenceNumber = `baller-preview-${Date.now()}`;
      const safeName = `${referenceNumber}-${file.name}`.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
      const storagePath = `shoutouts/${currentUser.uid}/${referenceNumber}/original/${safeName}`;
      const ref = (storage || firebase.storage()).ref().child(storagePath);
      await ref.put(file, {contentType: file.type || "image/jpeg", customMetadata: {uploadedBy: currentUser.uid, kind: "baller-face-original"}});
      const mediaUrl = await ref.getDownloadURL();
      const mediaUrlField = byId("shoutoutMediaUrl");
      if (mediaUrlField) {
        mediaUrlField.value = mediaUrl;
        // Keep blob preview until cutout is ready so the LED never goes blank mid-flight.
        if (!mediaUrlField.dataset.previewUrl) mediaUrlField.dataset.previewUrl = objectUrl;
      }
      if (byId("shoutoutMediaType")) byId("shoutoutMediaType").value = "image";
      const uploaded = {
        mediaUrl,
        mediaType: "image",
        mediaFileName: file.name,
        mediaStoragePath: storagePath,
        originalMediaUrl: mediaUrl,
        originalMediaStoragePath: storagePath,
        selectedMediaVersion: "original"
      };
      lastValidBallerFace = {file, previewUrl: objectUrl, uploadResult: uploaded};
      if (typeof window.updatePreview === "function") window.updatePreview();
      const enhanced = await maybeEnhanceBallerFace(uploaded, referenceNumber);
      if (enhanced?.mediaUrl) {
        if (mediaUrlField) {
          mediaUrlField.value = enhanced.mediaUrl;
          delete mediaUrlField.dataset.previewUrl;
        }
        try { URL.revokeObjectURL(objectUrl); } catch (_) {}
        const preview = byId("shoutoutMediaPreview");
        if (preview) {
          preview.classList.remove("hidden");
          preview.innerHTML = `<div class="media-preview-stage baller-face-local-preview"><img src="${esc(enhanced.mediaUrl)}" alt="${esc(L("pa.backgroundRemovedFace", "Background-removed face"))}"><div class="media-preview-overlay"><strong>${esc(ballerNameFromSource() || L("pa.yourNameCaps", "YOUR NAME"))}</strong><span>${esc(enhanced.aiEnhancementApplied ? L("pa.backgroundRemovedAdjustZoom", "Background removed \u2014 adjust zoom/position") : L("pa.originalPhotoRemovalUnavailable", "Original photo (background removal unavailable)"))}</span></div></div>`;
        }
        lastValidBallerFace = {file, previewUrl: enhanced.mediaUrl, uploadResult: enhanced};
        if (typeof window.updatePreview === "function") window.updatePreview();
      }
    } catch (error) {
      console.warn("baller face selection failed", error?.message || error);
      setBallerFaceStatus(L("pa.couldNotProcessPhoto", "Could not process photo: {detail}", {detail: String(error?.message || error).slice(0, 160)}), {retry: true});
      if (typeof window.updatePreview === "function") window.updatePreview();
    }
  }

  function setBallerFaceStatus(msg, {retry = false} = {}) {
    const el = byId("ballerFaceStatus");
    if (el) el.textContent = msg || "";
    byId("ballerFaceRetryBtn")?.classList.toggle("hidden", !retry);
  }

  function loadImageFromSrc(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(L("pa.couldNotDecodePortraitImage", "Could not decode portrait image.")));
      img.src = src;
    });
  }

  async function bitmapToImageElement(bitmap, objectUrl) {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    try { bitmap.close?.(); } catch (_) {}
    const img = await loadImageFromSrc(canvas.toDataURL("image/png"));
    if (objectUrl) img._floqrObjectUrl = objectUrl;
    return img;
  }

  /**
   * Load an image for canvas compositing. Firebase Storage download URLs often fail
   * `new Image()` + crossOrigin (tainted / opaque decode) → "Could not decode portrait image."
   * Prefer fetch→blob→createImageBitmap, then object URL Image().
   */
  async function loadImageElement(url) {
    const src = String(url || "").trim();
    if (!src) throw new Error(L("pa.couldNotDecodePortraitImageEmpty", "Could not decode portrait image. (empty URL)"));
    if (src.startsWith("blob:") || src.startsWith("data:")) {
      try {
        if (typeof createImageBitmap === "function") {
          const blob = src.startsWith("blob:")
            ? await (await fetch(src)).blob()
            : await (await fetch(src)).blob();
          const bmp = await createImageBitmap(blob);
          return bitmapToImageElement(bmp, "");
        }
      } catch (_) { /* fall through to Image() */ }
      return loadImageFromSrc(src);
    }
    let objectUrl = "";
    try {
      const res = await fetch(src, { mode: "cors", credentials: "omit", cache: "no-store" });
      if (!res.ok) throw new Error(L("pa.portraitFetchFailed", "Portrait fetch failed ({status})", {status: res.status}));
      const blob = await res.blob();
      if (!blob || !blob.size) throw new Error(L("pa.portraitFetchReturnedAnEmptyImage", "Portrait fetch returned an empty image."));
      if (typeof createImageBitmap === "function") {
        try {
          const bmp = await createImageBitmap(blob);
          return bitmapToImageElement(bmp, "");
        } catch (_) { /* fall through */ }
      }
      objectUrl = URL.createObjectURL(blob);
      const img = await loadImageFromSrc(objectUrl);
      img._floqrObjectUrl = objectUrl;
      return img;
    } catch (first) {
      if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (_) {} }
      try {
        return await loadImageFromSrc(src);
      } catch (_) {
        throw new Error(L("pa.couldNotDecodePortraitImageDetail", "Could not decode portrait image. {detail}", {detail: String(first?.message || first).slice(0, 140)}));
      }
    }
  }

  /**
   * In-app camera with an oval face guide (Baller's Alert). Prefer over capture=user —
   * native sheets already offer Take Photo under Upload and do not frame the face.
   */
  async function openBallerFaceCameraCapture() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(L("pa.cameraApiNotAvailableInThis", "Camera API not available in this browser."));
    }
    const existing = byId("ballerFaceCameraModal");
    existing?.remove();
    const modal = document.createElement("div");
    modal.id = "ballerFaceCameraModal";
    modal.className = "baller-face-camera-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", L("pa.faceCamera", "Face camera"));
    modal.innerHTML = `
      <div class="baller-face-camera-dialog">
        <p class="baller-face-camera-title">${esc(L("pa.centerYourFaceInTheOval", "Center your face in the oval"))}</p>
        <div class="baller-face-camera-stage">
          <video id="ballerFaceCameraVideo" playsinline autoplay muted></video>
          <div class="baller-face-camera-oval" aria-hidden="true"></div>
        </div>
        <p class="baller-face-camera-hint">${esc(L("pa.fillTheOvalHint", "Fill the oval \u2014 shoulders optional. Background is removed after capture."))}</p>
        <div class="button-row baller-face-camera-actions">
          <button type="button" id="ballerFaceCameraCaptureBtn" class="primary">${esc(L("pa.captureFace", "Capture face"))}</button>
          <button type="button" id="ballerFaceCameraCancelBtn">${esc(L("pa.cancel", "Cancel"))}</button>
        </div>
        <p id="ballerFaceCameraStatus" class="status" aria-live="polite"></p>
      </div>`;
    document.body.appendChild(modal);
    const video = byId("ballerFaceCameraVideo");
    const statusEl = byId("ballerFaceCameraStatus");
    let stream = null;
    const cleanup = () => {
      try { stream?.getTracks?.().forEach((t) => t.stop()); } catch (_) {}
      modal.remove();
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 1280 },
          height: { ideal: 1280 }
        }
      });
      video.srcObject = stream;
      await video.play().catch(() => {});
    } catch (err) {
      cleanup();
      throw err;
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const rejectCancelled = () => {
        const cancelErr = new Error(L("pa.cameraCancelled", "Camera cancelled."));
        cancelErr.name = "BallerCameraCancelled";
        cancelErr.ballerCameraCancelled = true;
        reject(cancelErr);
      };
      byId("ballerFaceCameraCancelBtn")?.addEventListener("click", () => {
        if (settled) return;
        settled = true;
        cleanup();
        rejectCancelled();
      }, { once: true });
      byId("ballerFaceCameraCaptureBtn")?.addEventListener("click", async () => {
        if (settled) return;
        const captureBtn = byId("ballerFaceCameraCaptureBtn");
        if (captureBtn) captureBtn.disabled = true;
        try {
          const w = video.videoWidth || 720;
          const h = video.videoHeight || 720;
          if (!w || !h) throw new Error(L("pa.cameraFrameNotReady", "Camera frame not ready."));
          // Map the on-screen oval (inset 11% / 19% of the 3:4 stage over object-fit:cover)
          // back into source video pixels so the crop matches what the user framed.
          const stageAspect = 3 / 4;
          const videoAspect = w / h;
          let visibleW;
          let visibleH;
          let offX;
          let offY;
          if (videoAspect > stageAspect) {
            visibleH = h;
            visibleW = h * stageAspect;
            offX = (w - visibleW) / 2;
            offY = 0;
          } else {
            visibleW = w;
            visibleH = w / stageAspect;
            offX = 0;
            offY = (h - visibleH) / 2;
          }
          const ovalW = visibleW * 0.62;
          const ovalH = visibleH * 0.78;
          const sx = offX + (visibleW - ovalW) / 2;
          const sy = offY + (visibleH - ovalH) / 2;
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(ovalW));
          canvas.height = Math.max(1, Math.round(ovalH));
          const ctx = canvas.getContext("2d");
          // Mirror like a selfie preview.
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(video, sx, sy, ovalW, ovalH, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.92));
          // Cancel during toBlob — do not upload or resolve.
          if (settled) return;
          if (!blob) throw new Error(L("pa.couldNotCaptureFaceFrame", "Could not capture face frame."));
          const file = new File([blob], `baller-face-${Date.now()}.jpg`, { type: "image/jpeg" });
          settled = true;
          cleanup();
          await processBallerFaceSelection(file);
          resolve(file);
        } catch (err) {
          if (settled) return;
          if (captureBtn) captureBtn.disabled = false;
          if (statusEl) statusEl.textContent = String(err?.message || err).slice(0, 160);
          else {
            settled = true;
            cleanup();
            reject(err);
          }
        }
      });
    });
  }

  function releaseLoadedImage(img) {
    const u = img && img._floqrObjectUrl;
    if (u) { try { URL.revokeObjectURL(u); } catch (_) {} }
  }

  /** Draw original photo, apply full-frame alpha mask with destination-in (portrait layer only). */
  async function compositeBallerPortraitCutout(originalUrl, maskUrl) {
    // Prefer the local File blob when still available — avoids Storage CORS decode races.
    let originalSrc = originalUrl;
    let localObjectUrl = "";
    if (lastValidBallerFace?.file && lastValidBallerFace.file instanceof Blob) {
      localObjectUrl = URL.createObjectURL(lastValidBallerFace.file);
      originalSrc = localObjectUrl;
    }
    let orig;
    let mask;
    try {
      [orig, mask] = await Promise.all([loadImageElement(originalSrc), loadImageElement(maskUrl)]);
      const w = orig.naturalWidth || orig.width;
      const h = orig.naturalHeight || orig.height;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(orig, 0, 0, w, h);

      const mCanvas = document.createElement("canvas");
      mCanvas.width = w;
      mCanvas.height = h;
      const mctx = mCanvas.getContext("2d");
      mctx.drawImage(mask, 0, 0, w, h);
      const imageData = mctx.getImageData(0, 0, w, h);
      const d = imageData.data;
      for (let i = 0; i < d.length; i += 4) {
        // Grayscale coverage → alpha (keep midtones for soft edges). Never feed opaque B/W to destination-in.
        const coverage = d[i + 3] > 0 ? Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) : d[i];
        d[i] = 255;
        d[i + 1] = 255;
        d[i + 2] = 255;
        d[i + 3] = coverage;
      }
      mctx.putImageData(imageData, 0, 0);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(mCanvas, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error(L("pa.portraitCompositeFailed", "Portrait composite failed."));
      return blob;
    } finally {
      releaseLoadedImage(orig);
      releaseLoadedImage(mask);
      if (localObjectUrl) { try { URL.revokeObjectURL(localObjectUrl); } catch (_) {} }
    }
  }

  async function uploadBallerCutoutBlob(blob, referenceNumber, uid) {
    if (!storage) throw new Error(L("pa.firebaseStorageIsNotInitialized", "Firebase Storage is not initialized."));
    const path = `shoutouts/${uid}/${referenceNumber || Date.now()}/enhanced/baller-cutout-${Date.now()}.png`;
    const ref = storage.ref().child(path);
    const snap = await ref.put(blob, {contentType: "image/png", customMetadata: {uploadedBy: uid, kind: "baller-portrait-cutout"}});
    const url = await snap.ref.getDownloadURL();
    return {url, path};
  }

  async function maybeEnhanceBallerFace(uploadResult, referenceNumber) {
    if (!isBallerAlertTemplate() || !uploadResult?.mediaStoragePath) return uploadResult || {};
    if (uploadResult.mediaType && uploadResult.mediaType !== "image" && !String(uploadResult.mediaType).startsWith("image")) {
      return uploadResult;
    }
    const seq = ++ballerFaceRequestSeq;
    setBallerFaceStatus(L("pa.removingBackgroundGemini", "Removing background (Gemini)…"));
    try {
      const client = firebase.app().functions(window.FLOQR_AI_FUNCTIONS_REGION || undefined);
      const callable = client.httpsCallable(window.FLOQR_AI_GEMINI_MEDIA_FUNCTION || "aiEnhanceShoutOutMedia");
      const result = await Promise.race([
        callable({
          mediaStoragePath: uploadResult.mediaStoragePath,
          referenceNumber,
          enhancementType: "baller-portrait-mask",
          prompt: "Segment primary person for Baller's Alert face oval."
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error(L("pa.portraitBackgroundRemovalTimedOut", "Portrait background removal timed out"))), 90000))
      ]);
      if (seq !== ballerFaceRequestSeq) return lastValidBallerFace?.uploadResult || uploadResult;
      const data = result?.data || {};
      if (data.status === "masked" && data.maskMediaUrl) {
        setBallerFaceStatus(L("pa.compositingCutout", "Compositing cutout…"));
        const cutoutBlob = await compositeBallerPortraitCutout(
          data.originalMediaUrl || uploadResult.mediaUrl,
          data.maskMediaUrl
        );
        if (seq !== ballerFaceRequestSeq) return lastValidBallerFace?.uploadResult || uploadResult;
        const cutout = await uploadBallerCutoutBlob(cutoutBlob, referenceNumber, currentUser.uid);
        const next = {
          ...uploadResult,
          mediaUrl: cutout.url,
          mediaType: "image",
          mediaStoragePath: cutout.path,
          originalMediaUrl: uploadResult.mediaUrl,
          originalMediaStoragePath: uploadResult.mediaStoragePath,
          maskMediaUrl: data.maskMediaUrl,
          maskMediaStoragePath: data.maskMediaStoragePath || "",
          enhancedMediaUrl: cutout.url,
          enhancedMediaStoragePath: cutout.path,
          selectedMediaVersion: "enhanced",
          aiEnhancementApplied: true,
          aiEnhancementType: "baller-portrait-mask",
          aiEnhancementProvider: data.provider || "gemini",
          aiEnhancementModel: data.model || "",
          aiMediaSafetyStatus: data.aiMediaSafetyStatus || "passed",
          aiMediaSafetyNotes: data.limitations || data.aiMediaSafetyNotes || "",
          portraitMaskWidth: data.width || null,
          portraitMaskHeight: data.height || null
        };
        lastValidBallerFace = {uploadResult: next, previewUrl: cutout.url};
        setBallerFaceStatus(data.limitations
          ? L("pa.backgroundRemovedCoarseMaskHairEdges", "Background removed (coarse mask — hair edges approximate).")
          : L("pa.backgroundRemovedAdjustFaceZoomPosition", "Background removed. Adjust face zoom/position if needed."));
        return next;
      }
      throw new Error(data.aiMediaSafetyNotes || "Mask response incomplete.");
    } catch (error) {
      console.warn("baller portrait mask fallback", error?.message || error);
      setBallerFaceStatus(L("pa.backgroundRemovalFailedOriginalKept", "Background removal failed \u2014 original kept. {detail}", {detail: String(error?.message || "").slice(0, 160)}), {retry: true});
      return {
        ...uploadResult,
        aiEnhancementType: "none",
        aiMediaSafetyStatus: "fallback",
        aiMediaSafetyNotes: `Original face photo retained. ${String(error?.message || error).slice(0, 220)}`
      };
    }
  }

  async function retryBallerPortraitMask(uploadResult) {
    const referenceNumber = `retry-${Date.now()}`;
    const next = await maybeEnhanceBallerFace(uploadResult, referenceNumber);
    if (next?.mediaUrl && byId("shoutoutMediaUrl")) byId("shoutoutMediaUrl").value = next.mediaUrl;
    if (typeof window.updatePreview === "function") window.updatePreview();
    return next;
  }

  function ballerFacePlacementFields() {
    if (!isBallerAlertTemplate()) return {};
    const scale = Number(byId("ballerFaceScale")?.value || 100);
    const posY = Number(byId("ballerFacePosY")?.value || 28);
    return {
      ballerFaceScale: Math.max(100, Math.min(220, scale)) / 100,
      ballerFaceObjectPositionY: Math.max(0, Math.min(70, posY))
    };
  }
    function isSoccerJerseyTemplate(templateId = selectedTemplate) {
    const id = String(templateId || selectedTemplate || "");
    const t = getTemplate(id);
    if (id === "soccerJersey" || t.id === "soccerJersey" || t.requiresTeamSelect === true) return true;
    if (t.consolidatedTemplateId === "soccerJersey" || t.aliasOf === "soccerJersey") return true;
    return t.layout === "soccer-jersey" || t.layout === "nfl-jersey" || /^(soccer|nba|nfl)/i.test(id) || t.jerseyNumberField === true;
  }
  function isNflDualJerseyTemplate(templateId = selectedTemplate) {
    const t = getTemplate(templateId || selectedTemplate);
    return !!(t && (t.layout === "nfl-jersey" || t.nflDualLayout || (t.sport === "nfl" && t.defaultBackgroundUrl)));
  }
  /** Jersey pair kits (PHILA v1, Maryland Terps v2 when published): Name + Number + optional ShoutOut. */
  function isNbaJerseyPairTemplate(templateId = selectedTemplate) {
    const t = getTemplate(templateId || selectedTemplate);
    if (!t || t.nbaJerseyPair !== true) return false;
    if (t.catalogPublished === false || t.productionAssetsReady === false) return false;
    return !!(t.frontBackgroundUrl || t.nbaDualFaces);
  }
  function templateHasJerseyColorways(templateId = selectedTemplate) {
    const t = getTemplate(templateId || selectedTemplate);
    return !!(t && Array.isArray(t.jerseyColorways) && t.jerseyColorways.length > 1);
  }
  function populateJerseyColorwaySelect(preferredId = "") {
    const select = byId("jerseyColorway");
    if (!select) return;
    const t = getTemplate();
    const list = Array.isArray(t?.jerseyColorways) ? t.jerseyColorways : [];
    if (!list.length) {
      select.innerHTML = "";
      return;
    }
    const current = preferredId || select.value || t.defaultJerseyColorway || list[0].id || "";
    select.innerHTML = list.map(cw => {
      const label = cw.i18nKey
        ? tt(cw.i18nKey, {}, cw.label || cw.id)
        : (cw.label || cw.id);
      return `<option value="${esc(cw.id)}">${esc(label)}</option>`;
    }).join("");
    if (current && [...select.options].some(opt => opt.value === current)) select.value = current;
    else select.value = list[0].id;
  }
  function resolveActiveJerseyColorway() {
    const t = getTemplate();
    if (!t) return null;
    const id = byId("jerseyColorway")?.value || t.defaultJerseyColorway || "";
    return window.FLOQRResolveJerseyColorway?.(t, id) || null;
  }
  function isJerseyShoutDualTemplate(templateId = selectedTemplate) {
    return isNflDualJerseyTemplate(templateId) || isNbaJerseyPairTemplate(templateId);
  }
  function isConsolidatedSoccerTemplate(templateId = selectedTemplate) {
    const id = String(templateId || selectedTemplate || "");
    const t = getTemplate(id);
    return id === "soccerJersey" || t.requiresTeamSelect === true || t.consolidatedTemplateId === "soccerJersey" || t.aliasOf === "soccerJersey" || /^soccer/i.test(id);
  }
  function resolveSelectedSoccerTeam() {
    const selectId = byId("soccerTeamId")?.value || "";
    if (selectId && window.FLOQRResolveSoccerTeam) return window.FLOQRResolveSoccerTeam(selectId);
    const templateId = String(selectedTemplate || "");
    if (/^soccer/i.test(templateId) && templateId !== "soccerJersey") {
      return window.FLOQRResolveSoccerTeam?.(templateId) || getTemplate(templateId);
    }
    return null;
  }
  // FloqR card opt-in for every non-jersey template; "none" tells the board not to credit anyone.
  function floqrCardAttributionFields() {
    const includeAttribution = !!byId("includeAttribution")?.checked;
    const attribution = includeAttribution ? currentAttributionValue() : "";
    return {
      includeAttribution: includeAttribution && !!attribution,
      attribution,
      attributionChoice: includeAttribution && attribution ? (byId("attributionChoice")?.value || "displayName") : "none"
    };
  }
  function soccerJerseyPayloadFields() {
    if (!isSoccerJerseyTemplate()) return floqrCardAttributionFields();
    const nameSource = byId("soccerNameSource")?.value || "displayName";
    const shoutDual = isJerseyShoutDualTemplate();
    const jerseyPatronName = graphemes(String(soccerNameFromSource() || "").toUpperCase()).slice(0, 8).join("");
    // FloqR card attribution is opt-in and independent of jersey name (Instagram may ride the card only).
    const includeAttribution = !!byId("includeAttribution")?.checked;
    const attributionChoice = byId("attributionChoice")?.value || "displayName";
    const attribution = shoutDual
      ? (includeAttribution ? currentAttributionValue() : "")
      : soccerJerseyAttributionFromSource();
    const jerseyAttribution = {
      attribution,
      includeAttribution: shoutDual ? includeAttribution : !!attribution,
      attributionChoice: shoutDual ? attributionChoice : (nameSource === "instagram" ? "instagram" : nameSource === "floqrHandle" ? "floqrHandle" : "displayName"),
      soccerNameSource: nameSource,
      jerseyPatronName
    };
    const templateId = String(selectedTemplate || "");
    if (/^(nba|nfl)/i.test(templateId) && !isConsolidatedSoccerTemplate(templateId)) {
      const t = getTemplate(templateId);
      const cw = resolveActiveJerseyColorway();
      const frontUrl = cw?.frontBackgroundUrl || t.frontBackgroundUrl || "";
      const backUrl = cw?.backBackgroundUrl || t.backBackgroundUrl || t.defaultBackgroundUrl || "";
      const defaultUrl = cw?.defaultBackgroundUrl || t.defaultBackgroundUrl || backUrl || "";
      return {
        ...jerseyAttribution,
        template: templateId,
        templateName: t.name || templateId,
        jerseyTeamId: "",
        jerseyTeamLabel: (t.jerseyStateField && String(byId("jerseyState")?.value || "").trim())
          ? String(byId("jerseyState").value || "").toUpperCase().replace(/[^A-Z0-9 '&-]/g, "").slice(0, 16)
          : (t.jerseyTeamLabel || String(t.teamName || t.name || "").replace(/^(NBA|NFL)\s+/i, "").toUpperCase()),
        jerseyPrimary: cw?.jerseyPrimary || t.jerseyPrimary || "",
        jerseySecondary: cw?.jerseySecondary || t.jerseySecondary || "",
        jerseyAccent: cw?.jerseyAccent || t.jerseyAccent || t.jerseySecondary || "",
        jerseyPlateInk: t.jerseyPlateInk || "",
        overlayInk: cw?.overlayInk || t.overlayInk || "",
        overlayOutline: cw?.overlayOutline || t.overlayOutline || "",
        jerseyColorway: cw?.id || t.defaultJerseyColorway || "",
        jerseyOverlayWordmark: t.jerseyOverlayWordmark ? "1" : "",
        jerseyCssBack: (cw?.defaultBackgroundUrl || t.defaultBackgroundUrl) ? false : (t.jerseyCssBack !== false),
        backgroundUrl: t.nbaDualFaces
          ? (frontUrl || defaultUrl || "")
          : (defaultUrl || ""),
        frontBackgroundUrl: frontUrl,
        backBackgroundUrl: backUrl,
        pairMessageTheme: cw?.pairMessageTheme || t.pairMessageTheme || "",
        sport: t.sport || (templateId.startsWith("nfl") ? "nfl" : "nba"),
        league: t.league || "",
        nflDualLayout: !!t.nflDualLayout || t.layout === "nfl-jersey",
        nbaDualFaces: !!t.nbaDualFaces,
        nbaJerseyPair: !!t.nbaJerseyPair,
        jerseySceneMs: Number(t.jerseySceneMs || 0) || undefined,
        messageSceneMs: Number(t.messageSceneMs || 0) || undefined,
        seasonStatus: t.seasonStatus || ""
      };
    }
    const team = resolveSelectedSoccerTeam();
    const teamId = byId("soccerTeamId")?.value || team?.id || "";
    if (!team && isConsolidatedSoccerTemplate() && String(selectedTemplate) === "soccerJersey") {
      return {jerseyTeamId: "", jerseyTeamLabel: "", requiresTeamSelect: true};
    }
    const resolved = team || {};
    return {
      ...jerseyAttribution,
      template: "soccerJersey",
      templateName: "Soccer Jersey",
      jerseyTeamId: teamId || resolved.id || "",
      jerseyTeamLabel: resolved.jerseyTeamLabel || String(resolved.teamName || resolved.name || "").replace(/^Soccer\s+/i, "").toUpperCase(),
      jerseyPrimary: resolved.jerseyPrimary || "",
      jerseySecondary: resolved.jerseySecondary || "",
      jerseyAccent: resolved.jerseyAccent || resolved.jerseySecondary || "",
      jerseyCssBack: resolved.defaultBackgroundUrl ? false : (resolved.jerseyCssBack !== false),
      backgroundUrl: resolved.defaultBackgroundUrl || "",
      sport: "soccer",
      league: resolved.league || ""
    };
  }
  function populateSoccerTeamSelect(preferredTeamId = "") {
    const select = byId("soccerTeamId");
    if (!select) return;
    const allowed = allowedSoccerTeamIds();
    const groups = (window.FLOQRSoccerTeamOptions?.() || [])
      .map(group => ({
        ...group,
        teams: (group.teams || []).filter(team => !allowed || allowed.includes(team.id))
      }))
      .filter(group => group.teams.length);
    const fallback = allowed && allowed.length === 1 ? allowed[0] : "";
    const current = preferredTeamId || select.value || fallback || "";
    select.innerHTML = `<option value="">${esc(L("pa.selectATeam", "Select a team\u2026"))}</option>${groups.map(group =>
      `<optgroup label="${esc(group.league)}">${group.teams.map(team =>
        `<option value="${esc(team.id)}">${esc(team.teamName || team.name)}</option>`
      ).join("")}</optgroup>`
    ).join("")}`;
    if (current && [...select.options].some(opt => opt.value === current)) select.value = current;
    else if (fallback && [...select.options].some(opt => opt.value === fallback)) select.value = fallback;
  }
  function normalizeSoccerTemplateSelection(templateId, query = "") {
    const id = String(templateId || "");
    if (!id) return id;
    if (id === "soccerJersey") return id;
    if (/^soccer/i.test(id) && id !== "soccerJersey") {
      selectedTemplate = "soccerJersey";
      populateSoccerTeamSelect(id);
      return "soccerJersey";
    }
    const matches = window.FLOQRFindSoccerTeamsMatching?.(query) || [];
    if (matches.length && (id === "soccerJersey" || /soccer|jersey|football/i.test(query))) {
      populateSoccerTeamSelect(matches[0].id);
    }
    return id;
  }
  function graphemes(value = "") {
    const text = String(value ?? "");
    try {
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        return [...new Intl.Segmenter(undefined, {granularity: "grapheme"}).segment(text)].map(part => part.segment);
      }
    } catch (_) {}
    return Array.from(text);
  }
  function glyphCap(value = "", max = 0) {
    const limit = Math.max(0, Number(max) || 0);
    return graphemes(value).slice(0, limit).join("");
  }
  function soccerNameFromSource() {
    const profile = cachedUserProfile || {};
    const source = byId("soccerNameSource")?.value || "displayName";
    const emailName = (currentUser?.email || "").split("@")[0] || "";
    const username = profile.username || emailName || currentUser?.displayName || "patron";
    if (source === "manual") return String(byId("soccerManualName")?.value || "").trim();
    if (source === "instagram") return floqrId().normalizeInstagramHandle?.(profile.instagramHandle || byId("profileInstagram")?.value || username) || cleanHandle(username);
    if (source === "floqrHandle") return floqrId().normalizeFloqrHandle?.(profile.floqrHandle || profile.username || username) || floqrId().normalizeFloqrHandle?.(username);
    return String(profile.displayName || currentUser?.displayName || username).trim();
  }
  function soccerJerseyAttributionFromSource() {
    if (!isSoccerJerseyTemplate()) return "";
    return graphemes(soccerNameFromSource()).slice(0, 30).join("");
  }
  const nameShoutout = () => window.FLOQRNameShoutout || {};
  function isNameOnlyTemplate() {
    return !!nameShoutout().isNameOnly?.(getTemplate());
  }
  function nameShoutoutKindLabel(kind) {
    const fallbacks = {ownMingl: L("pa.yourMinglHandle", "Your Mingl handle"), ownInstagram: L("pa.yourInstagram", "Your Instagram"), ownName: L("pa.yourDisplayName", "Your display name"), mingl: "Mingl", instagram: "Instagram"};
    return tt(`nameShoutout.kind.${kind}`, null, fallbacks[kind] || "");
  }
  async function loadNameShoutoutPool() {
    const me = currentUser?.uid || "";
    const people = await (window.FLOQRPeople?.listSafe("public") || Promise.resolve([]));
    return people.filter(profile => profile.id !== me);
  }
  function bindNameShoutoutInput() {
    nameShoutout().bind?.({
      input: byId("nameShoutoutInput"),
      list: byId("nameShoutoutSuggestions"),
      maxLength: () => nameShoutout().maxName?.(getTemplate()) || 14,
      getContext: () => ({profile: cachedUserProfile || {}, user: currentUser || {}, identity: floqrId()}),
      loadPool: loadNameShoutoutPool,
      kindLabel: nameShoutoutKindLabel,
      onChange: () => { syncSoccerJerseyFields(); updatePreview(); }
    });
  }
  // Returns true when the active template takes only a name / @handle.
  function syncNameShoutoutFields() {
    const nameOnly = isNameOnlyTemplate();
    byId("nameShoutoutFields")?.classList.toggle("hidden", !nameOnly);
    document.querySelector(".shoutout-recommendations-card")?.classList.toggle("hidden", nameOnly);
    if (!nameOnly) return false;
    byId("mainText")?.closest("label")?.classList.add("hidden");
    document.querySelector(".attribution-controls")?.classList.add("hidden");
    if (byId("includeAttribution")) byId("includeAttribution").checked = false;
    bindNameShoutoutInput();
    const input = byId("nameShoutoutInput");
    const limit = nameShoutout().maxName?.(getTemplate()) || 14;
    const name = glyphCap(String(input?.value || "").replace(/\s+/g, " ").trim(), limit);
    if (byId("mainText")) byId("mainText").value = name;
    if (byId("subText")) byId("subText").value = "";
    return true;
  }
  function isUseShoutOutPlaceholder(value = "") {
    const text = String(value || "").trim();
    return /^use\s*shout\s*out\b/i.test(text) || /^enter shoutout here\b/i.test(text);
  }
  function syncSoccerJerseyFields() {
    syncBallerCardFields();
    const soccer = isSoccerJerseyTemplate();
    const shoutDual = isJerseyShoutDualTemplate();
    byId("soccerJerseyFields")?.classList.toggle("hidden", !soccer);
    // NFL / PHILA pair: keep ShoutOut main message + FloqR-card attribution controls visible.
    // Baller cards own the main/attribution chrome via syncBallerCardFields (called first).
    if (!isBallerCardTemplate()) {
      byId("mainText")?.closest("label")?.classList.toggle("hidden", soccer && !shoutDual);
      document.querySelector(".attribution-controls")?.classList.toggle("hidden", soccer && !shoutDual);
    }
    const source = byId("soccerNameSource")?.value || "displayName";
    byId("soccerManualNameWrap")?.classList.toggle("hidden", !soccer || source !== "manual");
    const consolidated = isConsolidatedSoccerTemplate();
    const stateOn = !!getTemplate()?.jerseyStateField;
    const stateInput = byId("jerseyState");
    byId("jerseyStateWrap")?.classList.toggle("hidden", !soccer || !stateOn);
    if (stateOn && stateInput && stateInput.dataset.ready !== "1") {
      stateInput.value = getTemplate()?.jerseyPlateLabel || "MARYLAND";
      stateInput.dataset.ready = "1";
    }
    const colorwaysOn = soccer && templateHasJerseyColorways();
    byId("jerseyColorwayWrap")?.classList.toggle("hidden", !colorwaysOn);
    byId("jerseyColorwayHint")?.classList.toggle("hidden", !colorwaysOn);
    if (colorwaysOn) populateJerseyColorwaySelect(byId("jerseyColorway")?.value || getTemplate()?.defaultJerseyColorway || "");
    byId("soccerTeamId")?.closest("label")?.classList.toggle("hidden", !consolidated);
    byId("soccerTeamHint")?.classList.toggle("hidden", !consolidated);
    const floqrAttrHint = document.querySelector(".attribution-controls .sub.small");
    const floqrAttrLabel = document.querySelector(".attribution-controls .consent-line span");
    if (shoutDual) {
      if (floqrAttrLabel) floqrAttrLabel.textContent = L("pa.showFromHandleOnTheFloqr", "Show FROM @handle on the FloqR card (Instagram / display name — not the jersey name)");
      if (floqrAttrHint) {
        floqrAttrHint.textContent = isNbaJerseyPairTemplate()
          ? L("pa.optionalFloqrCardOnlyJerseyName", "Optional FloqR card only. Jersey name + number above; leave ShoutOut blank to show the jersey pair for 7s only.")
          : L("pa.optionalFloqrCardOnlyJerseyName2", "Optional FloqR card only. Jersey name above stays separate. Pick Instagram here when you want FROM @instagram on the card.");
      }
    } else if (floqrAttrLabel) {
      floqrAttrLabel.textContent = L("pa.showMyNameOrSocialHandle", "Show my name or social handle in the animated identity rail");
    }
    if (syncNameShoutoutFields()) return;
    if (!soccer) return;
    if (consolidated) {
      const select = byId("soccerTeamId");
      if (select && select.options.length <= 1) populateSoccerTeamSelect(select.value || "");
    }
    const caps = templateDisplayCaps();
    const nameLimit = Math.max(1, Math.min(8, Number(caps.jerseyNameMax || 8)));
    const numberLimit = Math.min(2, Math.max(1, Number(caps.jerseyNumberMax || caps.sub || caps.maxSubCharacters || 2)));
    if (byId("soccerManualName")) {
      byId("soccerManualName").maxLength = nameLimit;
      byId("soccerManualName").placeholder = L("pa.nameOnJerseyMax", "Name on jersey (max {max})", {max: nameLimit});
    }
    // HTML maxlength counts UTF-16 units and blocks emoji — rely on grapheme glyphCap instead.
    if (byId("soccerJerseyNumber")) byId("soccerJerseyNumber").removeAttribute("maxlength");
    const name = glyphCap(String(soccerNameFromSource() || "").toUpperCase(), nameLimit);
    // Any characters allowed for jersey mark (emoji/special); hard-capped at 2 graphemes.
    const mark = glyphCap(byId("soccerJerseyNumber")?.value || "", numberLimit);
    if (byId("soccerJerseyNumber") && byId("soccerJerseyNumber").value !== mark) byId("soccerJerseyNumber").value = mark;
    if (shoutDual) {
      // ShoutOut copy stays in #mainText; jersey name is payload.jerseyPatronName only.
      if (byId("subText")) byId("subText").value = mark;
      const main = byId("mainText");
      if (main) {
        const shoutLimit = Math.max(1, Number(caps.main || caps.maxMainCharacters || 64));
        // HTML maxlength is UTF-16 and blocks emoji — grapheme glyphCap is the real gate.
        main.removeAttribute("maxlength");
        if (isUseShoutOutPlaceholder(main.value)) main.value = "";
        main.value = glyphCap(main.value || "", shoutLimit);
        main.placeholder = isNbaJerseyPairTemplate()
          ? L("pa.optionalShoutoutBlankJerseyPair7s", "Optional ShoutOut (blank = jersey pair 7s only · max {max})", {max: shoutLimit})
          : caps.lineCount >= 4
            ? L("pa.shoutoutTextMaxLinesEmojiOk", "ShoutOut text (max {max} · {lines} lines · emoji OK)", {max: shoutLimit, lines: caps.lineCount})
            : L("pa.shoutoutTextMax3LinesEmoji", "ShoutOut text (max {max} · 3 lines · emoji OK)", {max: shoutLimit});
      }
      return;
    }
    if (byId("mainText")) byId("mainText").value = name;
    if (byId("subText")) byId("subText").value = mark;
  }
  function footballThemePayload() {
    const themeId = byId("footballColorTheme")?.value || "stadiumGold";
    const theme = floqrId().footballTheme?.(themeId) || {id:themeId, accent:"#dfff5a"};
    return {colorTheme:themeId, themeAccent:theme.accent || "#dfff5a"};
  }
  function footballBackgroundPayload() {
    const backgroundColor = byId("footballBackgroundColor")?.value || "";
    const backgroundUrl = window.FLOQRSafeRender?.safeUrl(byId("footballBackgroundUrl")?.value) || "";
    return {
      backgroundColor:/^#[0-9a-fA-F]{6}$/.test(backgroundColor) ? backgroundColor : "",
      backgroundUrl
    };
  }
  function autofillFootballIdentityValue(slot) {
    const caps = templateDisplayCaps(getTemplate(FOOTBALL_TEAM_INTRO_TEMPLATE_ID));
    const nameLimit = Math.max(1, Number(caps.maxPlayerNameCharacters || 14));
    const identityType = byId(`footballTeamIdentity${slot}`)?.value || "displayName";
    const input = byId(`footballTeamIdentityValue${slot}`);
    if (!input) return;
    input.value = floqrId().resolvePlayerIdentityLabel?.(identityType, cachedUserProfile || {}, "", nameLimit) || input.value;
    updatePreview();
  }
  function footballTeamDraftMembers() {
    const caps = templateDisplayCaps(getTemplate(FOOTBALL_TEAM_INTRO_TEMPLATE_ID));
    const nameLimit = Math.max(1, Number(caps.maxPlayerNameCharacters || 14));
    return Array.from({length:FOOTBALL_TEAM_MEMBER_COUNT}, (_, index) => {
      const slot = index + 1;
      const input = byId(`footballTeamPhoto${slot}`);
      const identityType = byId(`footballTeamIdentity${slot}`)?.value || "displayName";
      const identityValue = String(byId(`footballTeamIdentityValue${slot}`)?.value || "").trim();
      const name = floqrId().resolvePlayerIdentityLabel?.(identityType, cachedUserProfile || {}, identityValue, nameLimit)
        || identityValue
        || `PLAYER ${slot}`;
      return {
        slot,
        identityType,
        identityValue,
        name:String(name).trim().slice(0, nameLimit) || `PLAYER ${slot}`,
        position:String(byId(`footballTeamPosition${slot}`)?.value || "Team Member").trim().slice(0, 24),
        file:input?.files?.[0] || null,
        mediaUrl:input?.dataset.previewUrl || "",
        originalMediaUrl:input?.dataset.previewUrl || "",
        selectedMediaVersion:"original"
      };
    });
  }
  function resetFootballTeamEditor() {
    for (let slot = 1; slot <= FOOTBALL_TEAM_MEMBER_COUNT; slot += 1) {
      const input = byId(`footballTeamPhoto${slot}`);
      if (input?.dataset.previewUrl) URL.revokeObjectURL(input.dataset.previewUrl);
      if (input) {
        input.value = "";
        delete input.dataset.previewUrl;
      }
      const preview = byId(`footballTeamPreview${slot}`);
      if (preview) preview.innerHTML = `<span>${slot}</span>`;
    }
    if (byId("footballAiTreatment")) byId("footballAiTreatment").checked = false;
    if (byId("footballPhotoConsent")) byId("footballPhotoConsent").checked = false;
    if (byId("footballTeamMessage")) byId("footballTeamMessage").value = "TONIGHT, WE TAKE THE FIELD TOGETHER";
    if (byId("footballBackgroundUrl")) byId("footballBackgroundUrl").value = "";
    if (byId("footballBackgroundFile")) byId("footballBackgroundFile").value = "";
    window.FLOQRUrlMediaField?.renderPreview?.(byId("footballBackgroundPreview"), "");
    if (byId("footballBackgroundColor")) byId("footballBackgroundColor").value = "#071713";
    if (byId("footballColorTheme")) byId("footballColorTheme").value = "stadiumGold";
    for (let slot = 1; slot <= FOOTBALL_TEAM_MEMBER_COUNT; slot += 1) {
      const identitySelect = byId(`footballTeamIdentity${slot}`);
      if (identitySelect) identitySelect.value = "displayName";
      autofillFootballIdentityValue(slot);
    }
    setText("footballTeamStatus", "");
  }
  function renderFootballTeamPhotoPreview(input) {
    const slot = Number(input?.dataset.slot || 0);
    const file = input?.files?.[0];
    if (!slot || !file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      input.value = "";
      setText("footballTeamStatus", L("pa.playerChooseAJpgPngOr", "Player {slot}: choose a JPG, PNG, or WEBP image.", {slot}));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      input.value = "";
      setText("footballTeamStatus", L("pa.playerTheImageMustBe10", "Player {slot}: the image must be 10 MB or smaller.", {slot}));
      return;
    }
    if (input.dataset.previewUrl) URL.revokeObjectURL(input.dataset.previewUrl);
    input.dataset.previewUrl = URL.createObjectURL(file);
    const preview = byId(`footballTeamPreview${slot}`);
    if (preview) preview.innerHTML = `<img src="${esc(input.dataset.previewUrl)}" alt="${esc(L("pa.playerPreview", "Player {slot} preview", {slot}))}">`;
    setText("footballTeamStatus", L("pa.photosReady", "{count} of 4 photos ready.", {count: footballTeamDraftMembers().filter(member => member.file).length}));
    updatePreview();
  }
  function populateFootballThemeSelect() {
    const themeSelect = byId("footballColorTheme");
    if (!themeSelect || themeSelect.options.length) return;
    Object.values(floqrId().FOOTBALL_COLOR_THEMES || {}).forEach(theme => {
      themeSelect.add(new Option(theme.label, theme.id));
    });
    themeSelect.value = "stadiumGold";
  }
  function bindFootballTeamEditor() {
    populateFootballThemeSelect();
    document.querySelectorAll("[data-football-team-photo]").forEach(input => input.addEventListener("change", () => renderFootballTeamPhotoPreview(input)));
    document.querySelectorAll("[data-football-team-identity]").forEach(select => {
      select.addEventListener("change", () => autofillFootballIdentityValue(Number(select.dataset.slot || 0)));
    });
    document.querySelectorAll("[data-football-team-identity-value],[data-football-team-position]").forEach(input => input.addEventListener("input", updatePreview));
    byId("footballTeamMessage")?.addEventListener("input", updatePreview);
    byId("footballColorTheme")?.addEventListener("change", updatePreview);
    byId("footballBackgroundColor")?.addEventListener("input", updatePreview);
    byId("footballBackgroundUrl")?.addEventListener("input", updatePreview);
    window.FLOQRUrlMediaField?.bind?.({
      urlInputId:"footballBackgroundUrl",
      fileInputId:"footballBackgroundFile",
      previewId:"footballBackgroundPreview",
      statusId:"footballTeamStatus",
      pathPrefix: currentUser?.uid ? `shoutouts/${currentUser.uid}/backgrounds` : "shoutouts/anonymous/backgrounds",
      allowVideo:false,
      maxBytes:12 * 1024 * 1024,
      upload: async file => {
        if (!currentUser?.uid) throw new Error(L("pa.signInBeforeUploadingABackground", "Sign in before uploading a background image."));
        return window.FLOQRUrlMediaField.upload(file, {
          pathPrefix:`shoutouts/${currentUser.uid}/backgrounds`,
          allowVideo:false,
          maxBytes:12 * 1024 * 1024
        });
      },
      onChange:updatePreview
    });
    for (let slot = 1; slot <= FOOTBALL_TEAM_MEMBER_COUNT; slot += 1) autofillFootballIdentityValue(slot);
  }
  async function uploadFootballTeamMembers(referenceNumber) {
    if (!storage) throw new Error(L("pa.firebaseStorageIsNotInitialized", "Firebase Storage is not initialized."));
    if (!byId("footballPhotoConsent")?.checked) throw new Error(L("pa.confirmThatYouHavePermissionTo", "Confirm that you have permission to use all four photos."));
    const drafts = footballTeamDraftMembers();
    if (drafts.some(member => !member.file)) throw new Error(L("pa.uploadAllFourPlayerPhotosBefore", "Upload all four player photos before checkout."));
    drafts.forEach(member => {
      if (!/^image\/(jpeg|png|webp)$/i.test(member.file.type)) throw new Error(L("pa.playerOnlyJpgPngAndWebp", "Player {slot}: only JPG, PNG, and WEBP images are allowed.", {slot: member.slot}));
      if (member.file.size > 10 * 1024 * 1024) throw new Error(L("pa.playerTheImageMustBe10", "Player {slot}: the image must be 10 MB or smaller.", {slot: member.slot}));
    });

    const originals = [];
    for (const member of drafts) {
      setText("footballTeamStatus", L("pa.uploadingPlayerOf4", "Uploading player {slot} of 4...", {slot: member.slot}));
      const safeName = `${member.slot}-${member.file.name}`.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
      const mediaStoragePath = `shoutouts/${currentUser.uid}/${referenceNumber}/original/team/${Date.now()}-${safeName}`;
      const ref = storage.ref().child(mediaStoragePath);
      const snap = await ref.put(member.file, {
        contentType:member.file.type,
        customMetadata:{uploadedBy:currentUser.uid, referenceNumber, footballTeamSlot:String(member.slot)}
      });
      const mediaUrl = await snap.ref.getDownloadURL();
      originals.push({
        slot:member.slot,
        identityType:member.identityType || "displayName",
        identityValue:member.identityValue || "",
        name:member.name,
        position:member.position,
        mediaUrl,
        originalMediaUrl:mediaUrl,
        enhancedMediaUrl:"",
        mediaStoragePath,
        originalMediaStoragePath:mediaStoragePath,
        enhancedMediaStoragePath:"",
        selectedMediaVersion:"original",
        aiEnhancementApplied:false,
        aiEnhancementProvider:"",
        aiEnhancementModel:"",
        aiMediaSafetyStatus:"notChecked",
        aiMediaSafetyNotes:"",
        mediaFileName:member.file.name
      });
    }

    if (!byId("footballAiTreatment")?.checked) {
      setText("footballTeamStatus", L("pa.fourOriginalPhotosUploadedOpening30", "Four original photos uploaded. Opening $30 checkout..."));
      return originals;
    }

    setText("footballTeamStatus", L("pa.animatingPortraitsUpTo5Seconds", "Animating portraits (up to 5 seconds). Originals remain if enhancement fails..."));
    const callable = functions.httpsCallable(window.FLOQR_AI_GEMINI_MEDIA_FUNCTION || "aiEnhanceShoutOutMedia");
    let fallbackCount = 0;
    const motionPrompt = "Subtle cinematic portrait motion for an LED stadium display. Preserve this person's recognizable face and natural identity. Add gentle Ken Burns-style zoom and parallax only—no filters, uniforms, logos, text, or stylized football gear. Keep lighting natural and high-contrast for a live venue screen.";
    const enhanceAll = Promise.all(originals.map(async member => {
      try {
        const response = await callable({
          mediaStoragePath:member.originalMediaStoragePath,
          referenceNumber,
          enhancementType:"football-portrait-motion",
          prompt:motionPrompt
        });
        const data = response?.data || {};
        if (data.status !== "enhanced" || !data.enhancedMediaUrl) throw new Error(L("pa.noEnhancedImageReturned", "No enhanced image returned."));
        return {
          ...member,
          mediaUrl:data.enhancedMediaUrl,
          enhancedMediaUrl:data.enhancedMediaUrl,
          mediaStoragePath:data.enhancedMediaStoragePath || member.mediaStoragePath,
          enhancedMediaStoragePath:data.enhancedMediaStoragePath || "",
          selectedMediaVersion:"enhanced",
          aiEnhancementApplied:true,
          aiEnhancementType:"football-portrait-motion",
          aiEnhancementProvider:data.provider || "gemini",
          aiEnhancementModel:data.model || "",
          aiMediaSafetyStatus:data.aiMediaSafetyStatus || "passed",
          aiMediaSafetyNotes:data.aiMediaSafetyNotes || "Portrait motion completed."
        };
      } catch (error) {
        fallbackCount += 1;
        return {...member, aiEnhancementType:"none", aiMediaSafetyStatus:"fallback", aiMediaSafetyNotes:`Original retained: ${String(error?.message || error).slice(0, 180)}`};
      }
    }));
    let enhanced = originals;
    try {
      enhanced = await Promise.race([
        enhanceAll,
        new Promise((_, reject) => setTimeout(() => reject(new Error(L("pa.aiEnhancementTimedOutAfter5", "AI enhancement timed out after 5 seconds."))), FOOTBALL_AI_TIMEOUT_MS))
      ]);
    } catch (error) {
      fallbackCount = 4;
      enhanced = originals.map(member => ({...member, aiEnhancementType:"none", aiMediaSafetyStatus:"fallback", aiMediaSafetyNotes:String(error?.message || "Timed out; originals retained.").slice(0, 180)}));
    }
    setText("footballTeamStatus", fallbackCount ? L("pa.animatedPortraitSReadyOriginalPhoto", "{ready} animated portrait(s) ready; {kept} original photo(s) retained. Opening $30 checkout...", {ready: 4 - fallbackCount, kept: fallbackCount}) : L("pa.fourAnimatedPortraitsReadyOpening30", "Four animated portraits ready. Opening $30 checkout..."));
    return enhanced;
  }
  function safeUser() { return (currentUser?.email || currentUser?.phoneNumber || "unknown").toLowerCase(); }
  function safeReturnTo(value = "") {
    if (!value) return "";
    try {
      const target = new URL(value, window.location.href);
      if (target.origin !== window.location.origin) return "";
      const basePath = window.location.pathname.slice(0, window.location.pathname.lastIndexOf("/") + 1);
      if (!target.pathname.startsWith(basePath)) return "";
      if (/(?:^|\/)display\.html$/i.test(target.pathname)) return "";
      target.searchParams.delete("v");
      return target.toString();
    } catch (e) { return ""; }
  }

  /* Sign-in return guard. If the page we return to sends the patron straight back here
     (it still sees no session, or it wants a profile step this page already passed),
     stop after a few bounces and stay on Search instead of looping, which looks like a hang. */
  const RETURN_BOUNCE_KEY = "floqr.returnToBounces";
  const RETURN_BOUNCE_WINDOW_MS = 60 * 1000;
  const RETURN_BOUNCE_LIMIT = 2;
  let returnLoopNotice = "";
  function returnTargetKey(url) {
    try {
      const target = new URL(url, window.location.href);
      return `${target.pathname}${target.search}${target.hash}`;
    } catch (_) { return String(url || ""); }
  }
  function readReturnBounces(now = Date.now()) {
    try {
      const raw = JSON.parse(sessionStorage.getItem(RETURN_BOUNCE_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter(x => x && typeof x.k === "string" && now - Number(x.t) < RETURN_BOUNCE_WINDOW_MS) : [];
    } catch (_) { return []; }
  }
  function returnBounceLimitReached(url) {
    const key = returnTargetKey(url);
    return readReturnBounces().filter(x => x.k === key).length >= RETURN_BOUNCE_LIMIT;
  }
  function recordReturnBounce(url) {
    const now = Date.now();
    const list = readReturnBounces(now);
    list.push({k: returnTargetKey(url), t: now});
    try { sessionStorage.setItem(RETURN_BOUNCE_KEY, JSON.stringify(list.slice(-10))); } catch (_) {}
  }
  /** Same-origin return URL to open now, or "" when there is none or it already bounced back too often. */
  function takeReturnUrl() {
    const returnUrl = safeReturnTo(pendingReturnTo);
    if (!returnUrl) return "";
    pendingReturnTo = "";
    if (returnBounceLimitReached(returnUrl)) {
      console.warn("FLOQR sign-in: returnTo keeps sending the patron back; staying on Search", returnTargetKey(returnUrl));
      returnLoopNotice = tt("app.returnLoopStopped", null, "Signed in. The page you opened kept sending you back to sign-in, so you are on Search instead. Open it again from here.");
      setStatus(returnLoopNotice);
      return "";
    }
    recordReturnBounce(returnUrl);
    return returnUrl;
  }
  /* The page that sent the patron here asked for a completed profile (profile-access-guard.js).
     Both use FLOQRProfileStatus.isComplete (s3.4.069), or the two pages loop. */
  function profileStepRequired(profile) {
    if (qs("profileRequired", "") !== "create-profile" || !safeReturnTo(pendingReturnTo)) return false;
    return !profileAlreadySaved(profile);
  }
  async function userLocationContext() {
    if (!window.FLOQRLocationAI) {
      return {uid:currentUser?.uid || "", locationSource:"unknown", preferredGenres:[], preferredVenueTypes:[], preferredCities:[], interests:[]};
    }
    if (!locationContextPromise) {
      locationContextPromise = window.FLOQRLocationAI.getUserLocationContext({
        ...(cachedUserProfile || {}),
        profile:cachedUserProfile || {},
        uid:currentUser?.uid || ""
      });
    }
    return locationContextPromise;
  }
  function locationSourceLabel(source) {
    if (source === "gps") return tt("listing.sourceGps", {}, "GPS");
    if (source === "ip") return tt("listing.sourceIp", {}, "IP estimate");
    return tt("listing.sourceProfile", {}, "profile city");
  }
  /* Nearest to the user first (GPS → IP → profile city), then name A→Z; name order when location is unknown. */
  function sortListingNearest(matches, context, coordsOf, nameOf) {
    const Geo = window.FLOQRGeoSearch;
    const origin = context && context.latitude != null && context.longitude != null ? context : null;
    if (origin) {
      const Place = window.FLOQRPlaceI18n;
      const cityRaw = context.locationCity || "";
      const place = (cityRaw && (Place?.city?.(cityRaw) || cityRaw)) || tt("listing.yourLocation", {}, "your location");
      const source = locationSourceLabel(context.locationSource);
      setText("locationRankingStatus", tt("listing.sortNearest", {place, source}, `Nearest to ${place} first (${source}), then by name.`));
    } else {
      setText("locationRankingStatus", tt("listing.sortByName", {}, "Sorted by name. Allow location to see the closest first."));
    }
    if (!Geo) return matches;
    return Geo.sortNearest(matches, origin, {coordsOf, nameOf}).map(entry => entry.item);
  }
  function resetUserLocationContext() {
    locationContextPromise = null;
  }
  function detectRenderContext() {
    const ua = navigator.userAgent || "";
    const width = window.innerWidth || document.documentElement.clientWidth || 0;
    const isTouch = navigator.maxTouchPoints > 0 || matchMedia("(pointer: coarse)").matches;
    const isTablet = /iPad|Tablet/i.test(ua) || (isTouch && width >= 700 && width <= 1180);
    const isMobile = !isTablet && (/Mobi|Android|iPhone|iPod/i.test(ua) || width <= 640);
    const os = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/i.test(ua) ? "ios" : /Windows/i.test(ua) ? "windows" : /Mac OS X/i.test(ua) ? "mac" : "other";
    document.documentElement.lang = (window.FLOQRI18n?.getLanguage?.() || navigator.language || "en").slice(0, 12);
    document.body.dataset.device = isMobile ? "mobile" : isTablet ? "tablet" : "desktop";
    document.body.dataset.os = os;
    document.body.dataset.touch = isTouch ? "true" : "false";
    document.body.dataset.lang = window.FLOQRI18n?.getLanguage?.() || navigator.language || "en";
    document.body.classList.toggle("device-mobile", isMobile);
    document.body.classList.toggle("device-tablet", isTablet);
    document.body.classList.toggle("device-desktop", !isMobile && !isTablet);
  }
  function floqrHistoryBackOr(fallback) {
    try {
      if (window.history && window.history.length > 1 && document.referrer) {
        const ref = String(document.referrer || "");
        const sameOrigin = !ref || ref.startsWith(location.origin);
        if (sameOrigin) { history.back(); return true; }
      }
    } catch (_) {}
    if (typeof fallback === "function") fallback();
    return false;
  }

  function closeUserDropdown() {
    const menu = byId("userDropdown");
    if (!menu) return;
    menu.classList.add("hidden");
    menu.setAttribute("aria-hidden", "true");
  }

  const SHOUTOUT_TRAIL_PAGES = new Set([
    "clubActionsPage", "templateSelectPage", "editorPage", "confirmationPage", "adSplashPage"
  ]);
  let activeShoutoutTrail = null;
  (function restoreShoutoutTrailFromUrl() {
    const trailId = String(qs("shoutoutTrailId", "") || "").trim();
    if (!trailId) return;
    activeShoutoutTrail = {
      correlationId: trailId,
      startedAtMs: Date.now(),
      reason: "deeplink",
      pages: []
    };
    try { sessionStorage.setItem("floqrShoutoutTrailId", trailId); } catch (_) {}
    window.FLOQRLog?.ensureShoutoutTrail?.("deeplink");
  })();

  function isShoutoutDeepLink() {
    const start = String(qs("start") || "").toLowerCase();
    return start === "shoutout" || !!(pendingDirectLocation || pendingDirectEvent);
  }

  function chosenShoutoutLocationId() {
    return String(selectedLocationId || pendingDirectLocation || "").trim();
  }

  function chosenShoutoutTemplateId() {
    return shoutoutTemplateChosen ? String(selectedTemplate || "").trim() : "";
  }

  function resetShoutoutTrail() {
    activeShoutoutTrail = null;
    shoutoutTemplateChosen = false;
    try { sessionStorage.removeItem("floqrShoutoutTrailId"); } catch (_) {}
    window.FLOQRLog?.clearShoutoutTrail?.();
  }

  function beginNewShoutoutTrail(reason = "shoutout_button") {
    const shared = window.FLOQRLog?.startShoutoutTrail?.(reason);
    activeShoutoutTrail = {
      correlationId: shared?.correlationId || window.FLOQRLog?.correlationId?.("so") || `so_${Date.now().toString(36)}`,
      startedAtMs: shared?.startedAtMs || Date.now(),
      reason: String(reason || "shoutout_button").slice(0, 40),
      pages: []
    };
    try { sessionStorage.setItem("floqrShoutoutTrailId", activeShoutoutTrail.correlationId); } catch (_) {}
    return activeShoutoutTrail;
  }

  function ensureShoutoutTrail(reason = "flow") {
    if (activeShoutoutTrail?.correlationId) return activeShoutoutTrail;
    const shared = window.FLOQRLog?.ensureShoutoutTrail?.(reason);
    activeShoutoutTrail = {
      correlationId: shared?.correlationId || window.FLOQRLog?.correlationId?.("so") || `so_${Date.now().toString(36)}`,
      startedAtMs: shared?.startedAtMs || Date.now(),
      reason: String(reason || "flow").slice(0, 40),
      pages: []
    };
    try { sessionStorage.setItem("floqrShoutoutTrailId", activeShoutoutTrail.correlationId); } catch (_) {}
    return activeShoutoutTrail;
  }

  function logShoutoutPageCall(pageId, extra = {}) {
    if (!pageId) return;
    if (SHOUTOUT_TRAIL_PAGES.has(pageId) === false && !extra.force) return;
    const trail = ensureShoutoutTrail(pageId);
    const atMs = Date.now();
    const step = {
      pageId,
      atMs,
      atIso: new Date(atMs).toISOString(),
      template: extra.template != null ? extra.template : chosenShoutoutTemplateId(),
      locationId: extra.locationId != null ? extra.locationId : chosenShoutoutLocationId(),
      screenFormatId: extra.screenFormatId != null ? extra.screenFormatId : (chosenShoutoutLocationId() ? selectedScreenFormatId || "" : ""),
      destHost: extra.destHost || ""
    };
    const prev = trail.pages[trail.pages.length - 1];
    if (prev?.pageId === pageId && (atMs - Number(prev.atMs || 0)) < 2500) return;
    trail.pages.push(step);
    window.FLOQRLog?.shoutoutPageCall?.(pageId, {
      locationId: step.locationId,
      template: step.template,
      screenFormatId: step.screenFormatId,
      destHost: step.destHost,
      sourcePage: extra.sourcePage || "",
      pageIndex: trail.pages.length,
      source: extra.source || "patron-app"
    });
  }

  function resetPageScroll() {
    const jump = () => {
      try { window.scrollTo(0, 0); } catch (_) {}
      try { document.documentElement.scrollTop = 0; } catch (_) {}
      try { document.body.scrollTop = 0; } catch (_) {}
      try {
        const page = document.querySelector(".page.active");
        if (page) page.scrollTop = 0;
      } catch (_) {}
    };
    jump();
    return jump;
  }

  function showPage(id) {
    if (!id || !byId(id)) return;
    document.documentElement.classList.remove("floqr-shoutout-direct");
    closeUserDropdown();
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    byId(id)?.classList.add("active");
    resetPageScroll();
    if (SHOUTOUT_TRAIL_PAGES.has(id)) logShoutoutPageCall(id);
    if (id === "landingPage" || id === "categoryPage") {
      try { window.FLOQRChromeScheme?.syncFromStorage?.({force: true}); } catch (_) {}
    }
    if (id === "templateSelectPage") {
      window.FLOQRBotDee?.setMode?.("templates");
      window.FLOQRBotDee?.ensureTemplateMode?.();
    } else if (id === "intentSearchPage") {
      window.FLOQRBotDee?.setMode?.("intent");
      window.FLOQRBotDee?.syncVisibility?.();
    } else {
      window.FLOQRBotDee?.syncVisibility?.();
    }
    if (id === "editorPage") {
      const focus = () => focusFirstEditorInput();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(focus));
      else setTimeout(focus, 0);
      setTimeout(focus, 50);
      setTimeout(focus, 200);
    }
  }
  function bind(id, fn) { byId(id)?.addEventListener("click", fn); }

  function getInitials(user, profile = {}) {
    // Prefer Firestore profile name (e.g. Priya Shah) over stale Auth displayName (e.g. Temp Waitress 1).
    const name = profile.displayName || profile.fullName || user?.displayName || user?.email || user?.phoneNumber || "Guest";
    return name.split(/[ @._-]+/).filter(Boolean).slice(0,2).map(x => x[0].toUpperCase()).join("") || "?";
  }

  function profilePhotoUrl(user, profile = {}) {
    return profile.photoURL || profile.photoUrl || profile.avatarUrl || profile.publicPhotoUrl || profile.profilePhotoUrl || user?.photoURL || "";
  }

  function updateUserMenu(user, profile = cachedUserProfile || {}) {
    const photoURL = profilePhotoUrl(user, profile);
    const displayName = profile.displayName || profile.fullName || user?.displayName || user?.email || user?.phoneNumber || L("pa.pleaseSignInOrSignUp", "Please Sign-In or Sign-Up:");
    const email = user?.email || user?.phoneNumber || "Guest";
    const userPhoto = byId("userPhoto");
    const dropdownPhoto = byId("dropdownUserPhoto");
    const initials = byId("userInitials");

    if (userPhoto) {
      userPhoto.src = photoURL || "";
      userPhoto.classList.toggle("hidden", !photoURL);
    }
    if (dropdownPhoto) {
      dropdownPhoto.src = photoURL || "";
      dropdownPhoto.classList.toggle("hidden", !photoURL);
    }
    if (initials) {
      initials.textContent = user ? getInitials(user, profile) : "?";
      initials.classList.toggle("hidden", !!photoURL);
    }
    setText("dropdownUserName", displayName);
    setText("dropdownUserEmail", email);
    window.FLOQRIntentSearch?.syncPatronCard(user, profile || {});
  }

  /** When Firestore profile name beats a stale Auth displayName (demo Temp Waitress N), sync Auth once. */
  async function syncAuthDisplayNameFromProfile(user, profile = {}) {
    if (!user?.updateProfile || !profile) return;
    const wanted = String(profile.displayName || profile.fullName || "").trim();
    if (!wanted || wanted === String(user.displayName || "").trim()) return;
    try {
      const patch = { displayName: wanted };
      const photo = profilePhotoUrl(user, profile);
      if (photo && photo !== user.photoURL) patch.photoURL = photo;
      await user.updateProfile(patch);
    } catch (error) {
      console.warn("Auth displayName sync skipped", error?.message || error);
    }
  }

  function userDropdownHasContent(menu) {
    if (!menu) return false;
    // Empty slim box = open before render, or stale open from bfcache with wiped children.
    return !!(menu.querySelector("#dropdownUserName") || menu.querySelector(".profile-menu-link") || menu.querySelector("#dropdownSignOutBtn"));
  }

  function toggleUserDropdown(event) {
    if (event) event.stopPropagation();
    const menu = byId("userDropdown");
    if (!menu) return;
    const willOpen = menu.classList.contains("hidden");
    if (willOpen) {
      if (currentUser) ensureProfileMenuEnhancements(currentUser);
      if (!userDropdownHasContent(menu)) {
        closeUserDropdown();
        return;
      }
      menu.classList.remove("hidden");
      menu.setAttribute("aria-hidden", "false");
    } else {
      closeUserDropdown();
    }
  }

  function closeUserDropdownOnOutsideClick(event) {
    const menu = byId("userMenu");
    if (menu && !menu.contains(event.target)) closeUserDropdown();
  }

  function closeUserDropdownOnNavClick(event) {
    const link = event.target?.closest?.("a.profile-menu-link, a[data-patron-menu]");
    if (!link || !byId("userDropdown")?.contains(link)) return;
    closeUserDropdown();
  }

  const AD_CONTENT = {
    "lounge-club": { title: "Gran Coramino Tequila", body: "A smooth premium tequila experience associated with Kevin Hart. Perfect for a Lounge-Club moment.", badge: "Sponsored Lounge-Club Moment", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ff64d8%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2362eaff%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23ff64d8%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%2362eaff%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3EGRAN%20CORAMINO%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3ETEQUILA%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "clubs": { title: "Gucci Fragrances", body: "Luxury fragrance energy for a night out. Own the room before the first song drops.", badge: "Sponsored Club Moment", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ffd45a%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23ff64d8%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23ffd45a%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%23ff64d8%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3EGUCCI%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3EFRAGRANCES%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "events": { title: "Nike Air Max", body: "Step into the night with Nike energy. Built for movement, style, and the next event.", badge: "Sponsored Event Moment", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%2362eaff%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23dfff5a%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%2362eaff%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%23dfff5a%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3ENIKE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3EAIR%20MAX%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "lounges": { title: "Teremana Tequila", body: "Dwayne Johnson's tequila brand brings a premium toast to the lounge experience.", badge: "Sponsored Lounge Moment", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23dfff5a%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2362eaff%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23dfff5a%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%2362eaff%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3ETEREMANA%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3ETEQUILA%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "beach-clubs": { title: "Advertise Here", body: "Beach club audiences are premium, social, and ready to discover your brand.", badge: "Beach Club Media Slot", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ff64d8%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23dfff5a%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23ff64d8%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%23dfff5a%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3EADVERTISE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3EHERE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "shoutout": { title: "Advertise Here", body: "Put your brand in front of patrons right before they create a live LED ShoutOut.", badge: "ShoutOut Media Slot", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ff64d8%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23dfff5a%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23ff64d8%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%23dfff5a%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3EADVERTISE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3EHERE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "mingl": { title: "Advertise Here", body: "Reach social patrons right before they browse Mingl people and Gist stories.", badge: "Mingl Media Slot", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ff64d8%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%2362eaff%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23ff64d8%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%2362eaff%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3EMINGL%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22800%22%3EGIST%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" },
    "default": { title: "Advertise Here", body: "Your brand can own this moment before patrons browse nightlife.", badge: "FLOQR Media Slot", image: "data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20900%20520%22%3E%0A%3Cdefs%3E%3ClinearGradient%20id%3D%22g%22%20x1%3D%220%22%20x2%3D%221%22%3E%3Cstop%20stop-color%3D%22%23ff64d8%22/%3E%3Cstop%20offset%3D%221%22%20stop-color%3D%22%23dfff5a%22/%3E%3C/linearGradient%3E%3C/defs%3E%0A%3Crect%20width%3D%22900%22%20height%3D%22520%22%20rx%3D%2244%22%20fill%3D%22%2309091c%22/%3E%0A%3Ccircle%20cx%3D%22170%22%20cy%3D%22110%22%20r%3D%22155%22%20fill%3D%22%23ff64d8%22%20opacity%3D%22.20%22/%3E%0A%3Ccircle%20cx%3D%22730%22%20cy%3D%22385%22%20r%3D%22185%22%20fill%3D%22%23dfff5a%22%20opacity%3D%22.20%22/%3E%0A%3Crect%20x%3D%22245%22%20y%3D%22135%22%20width%3D%22410%22%20height%3D%22240%22%20rx%3D%2234%22%20fill%3D%22none%22%20stroke%3D%22url%28%23g%29%22%20stroke-width%3D%2214%22/%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22245%22%20fill%3D%22%23fff%22%20font-size%3D%2256%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%20font-weight%3D%22900%22%3EADVERTISE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22310%22%20fill%3D%22%23dfff5a%22%20font-size%3D%2230%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3EHERE%3C/text%3E%0A%3Ctext%20x%3D%22450%22%20y%3D%22450%22%20fill%3D%22%23c9cee5%22%20font-size%3D%2224%22%20text-anchor%3D%22middle%22%20font-family%3D%22Arial%22%3ESponsored%20FLOQR%20Media%20Slot%3C/text%3E%0A%3C/svg%3E" }
  };

  const AD_SPLASH_MS = 5000;
  const SPLASH_AD_SLOTS = ["clubs", "events", "lounges", "lounge-club", "beach-clubs", "shoutout", "mingl", "rydr"];
  let pendingCategoryAfterAd = null;
  let adTimer = null;
  let adStatementTimers = [];

  function splashDurationMs() {
    const seconds = Number(window.FLOQRAdCampaigns?.settings?.().splashSeconds || 0);
    return seconds >= 3 && seconds <= 10 ? seconds * 1000 : AD_SPLASH_MS;
  }

  function safeAdHref(value) {
    const raw = String(value || "").trim();
    if (/^\.\/[\w./?=&%#-]*$/.test(raw)) return raw;
    try {
      const url = new URL(raw);
      return url.protocol === "https:" ? url.href : "";
    } catch (_) {
      return "";
    }
  }

  function clearSplashAd() {
    const media = byId("adCreativeMedia");
    media?.querySelectorAll("video").forEach(video => { try { video.pause(); } catch (_) {} });
    if (media) media.innerHTML = "";
    byId("adCreative")?.classList.add("hidden");
  }

  /** Picks the next campaign for this path (paid Firestore ads outrank packaged demos) and counts the impression server-side. */
  function renderSplashAd(type, venueId = "") {
    clearSplashAd();
    const ads = window.FLOQRAdCampaigns;
    const figure = byId("adCreative");
    const media = byId("adCreativeMedia");
    if (!ads?.pickCampaign || !figure || !media) return null;
    const enabled = ads.settings?.().splashEnabled;
    if (enabled === 0 || enabled === false || enabled === "0") return null;
    const slot = SPLASH_AD_SLOTS.includes(type) ? type : "default";
    const picked = ads.pickCampaign(slot, cachedUserProfile || {}, { locationId: venueId });
    /* s3.5.001 ad sources (ADR 0018): FloqMedia Ads first, then Google, Meta (FLOQR app only), the DOOH test feed, house ads. */
    const gam = window.FLOQRGamTest;
    const chosen = window.FLOQRAdSources
      ? window.FLOQRAdSources.choose(slot, picked, {google: gam, dooh: window.FLOQRDoohFeed}, {nativeApp: false})
      : {source: "house", ad: picked};
    const gamAd = chosen.source === "google" ? chosen.ad : null;
    if (gamAd) {
      gam.render(media, gamAd, { t: L, onDecline: () => figure.classList.add("hidden") });
      setText("adCreativeTitle", L("ad.splash.gamTitle", "Google Ad Manager test"));
      setText("adCreativeBody", L("ad.splash.gamBody", "Staff only. Patrons do not see this slot."));
      const gamBadge = figure.querySelector(".splash-ad-badge");
      if (gamBadge) {
        gamBadge.setAttribute("data-i18n", "ad.splash.testAd");
        gamBadge.textContent = L("ad.splash.testAd", "Test ad");
      }
      byId("adCreativeCta")?.classList.add("hidden");
      figure.classList.remove("hidden");
      return gamAd;
    }
    const ad = chosen.ad;
    if (!ad || (!ad.image && !ad.videoUrl)) return null;
    if (ad.creativeType === "video" && ad.videoUrl) {
      const video = document.createElement("video");
      video.src = ad.videoUrl;
      video.muted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.setAttribute("muted", "");
      media.appendChild(video);
      video.play?.()?.catch?.(() => {});
    } else {
      const img = document.createElement("img");
      img.src = ad.image;
      img.alt = ad.title || L("pa.sponsored", "Sponsored");
      img.decoding = "async";
      if (ad.doohFeed) img.onload = () => { feed?.confirmPlay?.(ad); };
      media.appendChild(img);
    }
    setText("adCreativeTitle", ad.title || "");
    setText("adCreativeBody", ad.doohFeed ? L("ad.splash.testAdBody", "Test ad from the DOOH test feed") : (ad.body || ""));
    const badge = figure.querySelector(".splash-ad-badge");
    if (badge) {
      // Swap the i18n key too, so a language change while the splash is up keeps the right label.
      const badgeKey = ad.doohFeed ? "ad.splash.testAd" : "ad.splash.sponsored";
      badge.setAttribute("data-i18n", badgeKey);
      badge.textContent = ad.doohFeed ? L("ad.splash.testAd", "Test ad") : L("ad.splash.sponsored", "Sponsored");
    }
    const cta = byId("adCreativeCta");
    if (cta) {
      const href = safeAdHref(ad.sourceUrl);
      cta.classList.toggle("hidden", !href);
      if (href) {
        cta.href = href;
        cta.textContent = ad.callToAction || L("ad.splash.learnMore", "Learn more");
        cta.onclick = () => { window.FLOQRAdTracking?.click?.(ad, slot); };
      }
    }
    figure.classList.remove("hidden");
    if (!ad.doohFeed) window.FLOQRAdTracking?.impression?.(ad, slot);
    return ad;
  }

  /** Search paths get the FloqMedia house card; only club actions on a picked venue show that venue. */
  function applySplashHeader(venuePicked) {
    byId("splashHouseCard")?.classList.toggle("hidden", venuePicked);
    byId("adTitle")?.classList.toggle("hidden", !venuePicked);
    byId("adBody")?.classList.toggle("hidden", !venuePicked);
    byId("splashClubLogoWrap")?.classList.toggle("hidden", !venuePicked);
    document.querySelector("#adSplashPage .splash-logo-row")?.classList.toggle("splash-logo-row-single", !venuePicked);
  }

  function showAdSplash(type, nextFn, options = {}) {
    pendingCategoryAfterAd = nextFn;
    const venuePicked = !!options.venue && !!(selectedLocationId || pendingDirectLocation);
    applySplashHeader(venuePicked);
    if (venuePicked) renderSplashVenue();
    showPage("adSplashPage");
    const ad = renderSplashAd(type, venuePicked ? locationId() : "");
    /* Paid/house splash still holds. Venue-picked with no creative continues as soon as templates are ready. */
    if (ad || !venuePicked) {
      startSplashHold();
      return;
    }
    const fn = pendingCategoryAfterAd;
    pendingCategoryAfterAd = null;
    if (typeof fn === "function") Promise.resolve().then(fn);
  }

  function renderSplashVenue() {
    const activeLocation = getLocation?.() || {};
    const clubName = activeLocation.locationName || activeLocation.brandName || "Club";
    const clubLogoUrl = activeLocation.logoUrl || activeLocation.clubLogoUrl || "";
    setText("adTitle", clubName);
    setText("adBody", L("ad.splash.venueBody", "Your shoutout goes live after this splash."));
    const clubLogo = byId("splashClubLogo");
    const clubLogoFallback = byId("splashClubLogoFallback");
    if (clubLogo) {
      if (clubLogoUrl) {
        clubLogo.src = clubLogoUrl;
        clubLogo.onerror = () => {
          clubLogo.classList.add("hidden");
          if (clubLogoFallback) {
            clubLogoFallback.textContent = String(clubName || "Club").slice(0, 24).toUpperCase();
            clubLogoFallback.classList.remove("hidden");
          }
        };
        clubLogo.classList.remove("hidden");
        clubLogoFallback?.classList.add("hidden");
      } else {
        clubLogo.classList.add("hidden");
        if (clubLogoFallback) {
          clubLogoFallback.textContent = String(clubName || "Club").slice(0, 24).toUpperCase();
          clubLogoFallback.classList.remove("hidden");
        }
      }
    }
  }

  function startSplashHold(durationMs) {
    const statementPrimary = byId("splashStatementPrimary");
    const statementSecondary = byId("splashStatementSecondary");
    statementPrimary?.classList.remove("is-hidden");
    statementSecondary?.classList.remove("is-hidden");
    clearAdSplashTimers();
    const ms = Number(durationMs) > 0 ? Number(durationMs) : splashDurationMs();
    adStatementTimers = [
      setTimeout(() => statementPrimary?.classList.add("is-hidden"), ms * 0.4),
      setTimeout(() => statementSecondary?.classList.add("is-hidden"), ms * 0.7)
    ];
    adTimer = setTimeout(() => {
      clearAdSplashTimers();
      clearSplashAd();
      const fn = pendingCategoryAfterAd;
      pendingCategoryAfterAd = null;
      if (typeof fn === "function") fn();
    }, ms);
  }

  function clearAdSplashTimers() {
    clearTimeout(adTimer);
    adStatementTimers.forEach(clearTimeout);
    adTimer = null;
    adStatementTimers = [];
  }

  function cancelAdSplash() {
    clearAdSplashTimers();
    clearSplashAd();
    pendingCategoryAfterAd = null;
    showPage("categoryPage");
  }


  /* Search boot: packaged shared-data first, so sign-in never waits on Firestore.
   * loadLiveCatalog() then adds live clubs and current events in the background, and the
   * region/country/city query refreshes the matching venues when the user filters. */
  const REGION_QUERY_LIMIT = 120;
  const LIVE_CATALOG_PAGE = 500;
  const LIVE_CATALOG_MAX = 3000;
  const LIVE_EVENT_LOOKBACK_DAYS = 7;
  let liveCatalogPromise = null;

  function applyPackagedTemplates() {
    const next = {};
    Object.entries(window.SHOUTOUT_TEMPLATES || {}).forEach(([id, data]) => {
      const row = {id, ...data, backgroundEditable: data.backgroundEditable !== false};
      next[id] = window.FLOQRScreenDatapoints?.applyTemplate?.(row) || row;
    });
    return next;
  }

  async function loadTemplates() {
    templates = applyPackagedTemplates();
  }
  async function loadTemplateVariants() {
    if (!window.FLOQRStudio || !currentUser) {
      templateVariants = {mine:[], community:[], club:[]};
      return templateVariants;
    }
    const patronVariants = await window.FLOQRStudio.loadPatronTemplateVariants({db, uid:currentUser.uid});
    const clubVariants = await window.FLOQRStudio.loadClubTemplateVariants({db, clubLocationId:locationId()});
    templateVariants = {...patronVariants, club:clubVariants};
    return templateVariants;
  }
  async function loadLocationAliases() {
    locationAliases = {};
    Object.entries(window.SHOUTOUT_CLUB_LOCATIONS || {}).forEach(([id, loc]) => {
      if (loc.canonicalLocationId || loc.aliasOf || loc.mergedInto) {
        locationAliases[id.toLowerCase()] = {
          id,
          aliasId: id,
          canonicalLocationId: loc.canonicalLocationId || loc.aliasOf || loc.mergedInto,
          aliasName: loc.locationName || loc.brandName || id,
          status: "active"
        };
      }
    });
  }
  function visibleLocationEntry([id, loc]) {
    const obsoleteIds = new Set((window.FLOQR_OBSOLETE_LOCATION_IDS || []).map(value => String(value || "").toLowerCase()));
    const key = String(id || loc?.id || "").toLowerCase();
    const g = window.FLOQRFeatureGates;
    if (!loc || obsoleteIds.has(key) || isMergedLocation(loc)) return false;
    if (g) {
      if (g.entityIsOffboarded(loc) || !g.entityIsPubliclyVisible(loc)) return false;
      if (!g.entityIsAppEnabled(loc) && String(loc.status || "").toLowerCase() === "disabled") return false;
    }
    return loc.active !== false && String(loc.status || "active") !== "deleted" && String(loc.status || "active") !== "offboarded";
  }
  async function loadLocations() {
    await loadLocationAliases();
    locations = Object.fromEntries(
      Object.entries(window.SHOUTOUT_CLUB_LOCATIONS || {})
        .filter(visibleLocationEntry)
        .map(([id, data]) => [id, window.FLOQRScreenDatapoints?.applyVenue?.({id, ...data}) || {id, ...data}])
    );
  }
  async function loadEvents() {
    events = {...(window.SHOUTOUT_EVENTS || {})};
  }

  /** Every page of a live query, up to LIVE_CATALOG_MAX documents. */
  async function eachLiveDoc(query, visit) {
    let last = null;
    for (let read = 0; read < LIVE_CATALOG_MAX; read += LIVE_CATALOG_PAGE) {
      const snap = await (last ? query.startAfter(last) : query).limit(LIVE_CATALOG_PAGE).get();
      snap.docs.forEach(visit);
      if (snap.docs.length < LIVE_CATALOG_PAGE) return;
      last = snap.docs[snap.docs.length - 1];
    }
    console.warn(`Live search catalog stopped at ${LIVE_CATALOG_MAX} records`);
  }

  /** Clubs published after the package was built (AI Crawling import, onboarding). Packaged clubs keep their packaged row. */
  async function addLiveLocations() {
    await eachLiveDoc(db.collection("clubLocations").where("active", "==", true), doc => {
      const data = doc.data() || {};
      if (locations[doc.id] || !visibleLocationEntry([doc.id, data])) return;
      locations[doc.id] = window.FLOQRScreenDatapoints?.applyVenue?.({id: doc.id, ...data}) || {id: doc.id, ...data};
    });
  }

  /** A packaged club or event that was deleted or switched off in Master Admin leaves search too. */
  async function dropRemovedRows() {
    await Promise.all([
      eachLiveDoc(db.collection("clubLocations").where("active", "==", false), doc => { delete locations[doc.id]; }),
      eachLiveDoc(db.collection("events").where("active", "==", false), doc => { delete events[doc.id]; })
    ]);
  }

  /** Current and future events. Text dates ("Recurring Friday") sort after ISO days, so they are included. */
  async function addLiveEvents() {
    const since = new Date(Date.now() - LIVE_EVENT_LOOKBACK_DAYS * 86400000).toISOString().slice(0, 10);
    await eachLiveDoc(db.collection("events").where("eventDate", ">=", since).orderBy("eventDate"), doc => {
      const data = doc.data() || {};
      if (events[doc.id] || data.active === false || String(data.status || "active") === "deleted") return;
      if (window.FLOQREventLifecycle && !window.FLOQREventLifecycle.isCurrentOrUpcoming(data)) return;
      events[doc.id] = {id: doc.id, ...data};
    });
  }

  /** Adds live clubs and events to main search once per catalog load; a failed read is retried the next time Search opens. */
  function loadLiveCatalog() {
    if (liveCatalogPromise) return liveCatalogPromise;
    const run = Promise.allSettled([addLiveLocations(), addLiveEvents(), dropRemovedRows()]).then(results => {
      const failed = results.filter(result => result.status === "rejected");
      failed.forEach(result => console.warn("Live search catalog skipped", result.reason?.message || result.reason));
      if (failed.length && liveCatalogPromise === run) liveCatalogPromise = null;
      if (failed.length < results.length && byId("listingPage")?.classList.contains("active")) {
        refreshFilterOptions();
        renderGrid();
      }
    });
    liveCatalogPromise = run;
    return run;
  }

  /** Bounded geo fetch when the patron picks country / region / city: refreshes those rows, packaged ones included. */
  async function hydrateLocationsByRegionQuery() {
    const country = String(byId("countryFilter")?.value || "").trim();
    const region = String(byId("regionFilter")?.value || "").trim();
    const city = String(byId("cityFilter")?.value || "").trim();
    if (!country && !region && !city) return;
    try {
      let query = db.collection("clubLocations");
      // Single equality field avoids composite-index requirements; refine client-side for the rest.
      if (city) query = query.where("city", "==", city);
      else if (region) query = query.where("region", "==", region);
      else query = query.where("country", "==", country);
      const snap = await query.limit(REGION_QUERY_LIMIT).get();
      snap.forEach(doc => {
        const data = doc.data() || {};
        if (country && data.country && data.country !== country) return;
        if (region && data.region && data.region !== region) return;
        if (city && data.city && data.city !== city) return;
        if (!visibleLocationEntry([doc.id, data])) {
          if (data.canonicalLocationId || data.aliasOf || data.mergedInto) {
            locationAliases[doc.id.toLowerCase()] = {
              id: doc.id,
              canonicalLocationId: data.canonicalLocationId || data.aliasOf || data.mergedInto,
              aliasName: data.locationName || data.brandName || doc.id,
              status: "active"
            };
          }
          return;
        }
        locations[doc.id] = window.FLOQRScreenDatapoints?.applyVenue?.({id: doc.id, ...data}) || {id: doc.id, ...data};
      });
    } catch (e) {
      console.warn("Region venue query skipped", e?.message || e);
    }
  }

  async function hydrateEventsByRegionQuery() {
    const country = String(byId("countryFilter")?.value || "").trim();
    const region = String(byId("regionFilter")?.value || "").trim();
    const city = String(byId("cityFilter")?.value || "").trim();
    if (!country && !region && !city) return;
    try {
      let query = db.collection("events");
      if (city) query = query.where("city", "==", city);
      else if (region) query = query.where("region", "==", region);
      else query = query.where("country", "==", country);
      const snap = await query.limit(REGION_QUERY_LIMIT).get();
      snap.forEach(doc => {
        const data = doc.data() || {};
        if (String(data.status || "active") === "deleted") return;
        if (window.FLOQREventLifecycle && !window.FLOQREventLifecycle.isCurrentOrUpcoming(data)) return;
        if (country && data.country && data.country !== country) return;
        if (region && data.region && data.region !== region) return;
        if (city && data.city && data.city !== city) return;
        events[doc.id] = {id: doc.id, ...data};
      });
    } catch (e) {
      console.warn("Region event query skipped", e?.message || e);
    }
  }
  async function resolveLocationAlias(id = "") {
    const key = String(id || "").toLowerCase();
    const known = canonicalLocationId(key);
    if (known && known !== key) return known;
    try {
      const alias = await db.collection("clubLocationAliases").doc(key).get();
      if (alias.exists && alias.data()?.canonicalLocationId) {
        locationAliases[key] = {id:alias.id, ...alias.data()};
        return String(alias.data().canonicalLocationId).toLowerCase();
      }
    } catch(e) {}
    try {
      const locDoc = await db.collection("clubLocations").doc(key).get();
      if (locDoc.exists) {
        const data = locDoc.data() || {};
        const canonical = String(data.canonicalLocationId || data.aliasOf || data.mergedInto || "").toLowerCase();
        if (canonical && canonical !== key) {
          locationAliases[key] = {id:key, canonicalLocationId:canonical, aliasName:data.locationName || data.brandName || key, status:"active"};
          return canonical;
        }
      }
    } catch(e) {}
    return key;
  }
  async function loadLocationById(id) {
    const requested = String(id || "").toLowerCase();
    const canonical = await resolveLocationAlias(requested);
    if (locations[canonical]) return locations[canonical];
    try {
      const doc = await db.collection("clubLocations").doc(canonical).get();
      if (doc.exists) {
        const data = {id:doc.id, ...doc.data()};
        if (isMergedLocation(data) && data.canonicalLocationId && data.canonicalLocationId !== canonical) return loadLocationById(data.canonicalLocationId);
        locations[doc.id] = data;
        return locations[doc.id];
      }
    } catch(e) {}
    return window.SHOUTOUT_CLUB_LOCATIONS[canonical] || window.SHOUTOUT_CLUB_LOCATIONS[requested] || window.SHOUTOUT_CLUB_LOCATIONS["zebbies-garden-washington-dc"];
  }

  function updateLoginUI(user) {
    const signedInAs = byId("signedInAs");
    if (signedInAs) {
      signedInAs.textContent = "";
      signedInAs.classList.add("hidden");
    }
    const welcomeLine = document.querySelector(".login-welcome-line");
    if (welcomeLine) welcomeLine.classList.toggle("hidden", !!user);
    byId("signedInActions")?.classList.toggle("hidden", !user);
    byId("loginActions")?.classList.toggle("hidden", !!user);
    byId("backToWelcomeBtn")?.classList.toggle("hidden", !!user);
    byId("dropdownSignInBtn")?.classList.toggle("hidden", !!user);
    byId("dropdownSignOutBtn")?.classList.toggle("hidden", !user);
    // Profile / user menu only after sign-in — never on Welcome guest sign-in
    const menu = byId("userMenu");
    if (menu) {
      const show = !!user;
      menu.classList.toggle("hidden", !show);
      menu.hidden = !show;
      menu.setAttribute("aria-hidden", show ? "false" : "true");
      if (!show) closeUserDropdown();
    }
    updateUserMenu(user);
    if (!user) {
      // Soft sign-out must re-paint login/welcome with last-used Site chrome (no manual refresh).
      try {
        window.FLOQRChromeScheme?.syncFromStorage?.({force: true});
        window.dispatchEvent(new CustomEvent("floqr:auth-signed-out"));
      } catch (_) { /* ignore */ }
    }
  }

  
  function profileAlreadySaved(profile) {
    if (window.FLOQRProfileStatus) return window.FLOQRProfileStatus.isComplete(profile);
    if (!profile || typeof profile !== "object") return false;
    const flag = profile.profileCompleted;
    if (flag === true || flag === 1 || flag === "1" || flag === "true") return true;
    return !!String(profile.floqrHandle || profile.username || "").trim();
  }

  /* Wait (at most 3 seconds) until every save already sent to Firestore is acknowledged. */
  async function settlePendingWrites() {
    try {
      if (typeof db.waitForPendingWrites !== "function") return;
      await Promise.race([db.waitForPendingWrites(), new Promise(resolve => setTimeout(resolve, 3000))]);
    } catch (_) { /* offline: the caller keeps what it has */ }
  }

  async function getUserProfile() {
    if (!currentUser) return null;
    lastProfileReadError = null;
    try {
      const ref = db.collection("users").doc(currentUser.uid);
      let doc = await ref.get();
      // SMARTview opens Search in a new tab (start=search&smartvisualInvite=…).
      // A cache miss or a doc that has not yet shown profileCompleted must be
      // confirmed on the server before the blank create-profile card opens.
      // s3.5.006: a merge write still in flight (the page saves uiLanguage the moment it opens)
      // makes Firestore answer with only the written fields, even from a server read, so a
      // finished profile looked empty and the create-profile card opened. Wait for the write to
      // settle, then read the server again.
      if (doc.metadata?.hasPendingWrites || !profileAlreadySaved(doc.exists ? doc.data() : null)) {
        await settlePendingWrites();
        try {
          const serverDoc = await ref.get({source: "server"});
          if (serverDoc.exists) doc = serverDoc;
        } catch (_) { /* offline: keep the first read */ }
      }
      cachedUserProfile = doc.exists ? doc.data() : null;
      resetUserLocationContext();
      if (cachedUserProfile) {
        updateUserMenu(currentUser, cachedUserProfile);
        syncAuthDisplayNameFromProfile(currentUser, cachedUserProfile).catch(() => {});
      }
      return cachedUserProfile;
    } catch (e) {
      lastProfileReadError = e;
      console.warn("Could not read user profile:", e.message);
      throw e;
    }
  }

  /* A patron sent back to finish a half-saved profile keeps the handle and name they already have. */
  function prefillSignupFromSavedProfile(profile) {
    if (!profile || typeof profile !== "object") return;
    const handle = String(profile.floqrHandle || profile.username || "").trim().replace(/^@+/, "");
    const name = String(profile.displayName || "").trim();
    if (handle && byId("profileUsername")) byId("profileUsername").value = handle;
    if (name && byId("profileDisplayName")) byId("profileDisplayName").value = name;
    if (profile.firstName && byId("profileFirstName")) byId("profileFirstName").value = String(profile.firstName).trim();
    if (profile.lastName && byId("profileLastName")) byId("profileLastName").value = String(profile.lastName).trim();
    if (profile.email && byId("profileEmail") && !byId("profileEmail").value) byId("profileEmail").value = String(profile.email).trim();
  }

  function prefillSignupProfile() {
    if (!currentUser) return;
    const displayName = currentUser.displayName || "";
    const emailName = (currentUser.email || "").split("@")[0] || "";
    const cleanName = (displayName || emailName || "patron").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 24);

    if (byId("profileUsername") && !byId("profileUsername").value) byId("profileUsername").value = String(floqrId().normalizeFloqrHandle?.(cleanName) || cleanName).replace(/^@+/, "");
    if (byId("profileDisplayName") && !byId("profileDisplayName").value) byId("profileDisplayName").value = displayName;
    /* s3.4.069 required section: names from the sign-in provider, email from the account (locked when the account has one). */
    const parts = String(displayName || "").trim().split(/\s+/).filter(Boolean);
    if (byId("profileFirstName") && !byId("profileFirstName").value && parts.length) byId("profileFirstName").value = parts[0];
    if (byId("profileLastName") && !byId("profileLastName").value && parts.length > 1) byId("profileLastName").value = parts.slice(1).join(" ");
    const emailEl = byId("profileEmail");
    if (emailEl) {
      if (currentUser.email) { emailEl.value = currentUser.email; emailEl.readOnly = true; }
      else emailEl.readOnly = false;
    }
  }

  function cleanHandle(value) {
    return floqrId().normalizeInstagramHandle?.(value) || "";
  }

  function currentAttributionValue() {
    if (!byId("includeAttribution")?.checked) return "";
    const profile = cachedUserProfile || {};
    const choice = byId("attributionChoice")?.value || "displayName";
    const emailName = (currentUser?.email || "").split("@")[0] || "";
    const username = profile.username || emailName || currentUser?.displayName || "patron";
    if (choice === "instagram") return floqrId().normalizeInstagramHandle?.(profile.instagramHandle || byId("profileInstagram")?.value || username) || cleanHandle(username);
    if (choice === "floqrHandle" || choice === "username") return floqrId().normalizeFloqrHandle?.(profile.floqrHandle || profile.username || username) || floqrId().normalizeFloqrHandle?.(username);
    return String(profile.displayName || currentUser?.displayName || username).trim().slice(0, 30);
  }

  function syncAttribution() {
    const enabled = !!byId("includeAttribution")?.checked;
    byId("attributionChoiceWrap")?.classList.toggle("hidden", !enabled);
    // Soccer / NBA / NFL kits keep #subText as the jersey mark — FloqR-card attribution is payload-only.
    // (Previously only NFL dual was exempt; NBA/soccer syncAttribution wiped the inputted number.)
    if (!isSoccerJerseyTemplate() && byId("subText")) {
      byId("subText").value = fitTemplateText(currentAttributionValue(), "sub");
    }
    if (typeof updateTemplateCharacterCapHint === "function") updateTemplateCharacterCapHint();
    updatePreview();
  }

  function showSignupProfile() {
    prefillSignupProfile();
    residenceCtl = window.FLOQRResidence?.bindSignup?.({
      selectEl: byId("profileResidence"), confirmEl: byId("profileResidenceConfirm"), noteEl: byId("profileResidenceNote"),
      countryEl: byId("profileCountry"), analyticsEl: byId("profileAnalyticsConsent"),
      profile: cachedUserProfile, phone: currentUser?.phoneNumber
    }) || null;
    showPage("signupProfilePage");
  }

  function splitCSV(value) {
    return String(value || "").split(",").map(x => x.trim()).filter(Boolean);
  }

  function profileSaveErrorMessage(error) {
    const code = error?.code || "";
    const message = error?.message || String(error || L("pa.unknownError", "Unknown error"));
    if (code === "permission-denied" || /missing or insufficient permissions/i.test(message)) {
      return L("pa.profileSaveWasBlockedByFirestore", "Profile save was blocked by Firestore rules. Publish this package's firestore.rules and confirm users/{uid} allows the signed-in user to create/update their own profile.");
    }
    return message;
  }

  function profileReadErrorMessage(error) {
    const code = error?.code || "";
    const message = error?.message || String(error || L("pa.unknownError", "Unknown error"));
    if (code === "permission-denied" || /missing or insufficient permissions/i.test(message)) {
      return L("pa.floqrCouldNotReadYourExisting", "FLOQR could not read your existing profile because Firestore rules are blocking users/{uid}. Your saved profile data was not changed. Please publish this package's firestore.rules, then sign in again.");
    }
    return message;
  }

  function minglUploadErrorMessage(error) {
    const code = error?.code || "";
    const message = error?.message || String(error || L("pa.unknownError", "Unknown error"));
    if (code === "storage/unauthorized" || /unauthorized|permission|storage rules/i.test(message)) {
      return L("pa.minglPictureUploadFailedBecauseFirebase", "Mingl picture upload failed because Firebase Storage rules are blocking mingl-chat/{uid}/{roomId}. Publish this package's storage.rules, then try the picture again.");
    }
    return message;
  }

  function preserveExistingProfileData(updates, existing = {}) {
    const protectedUpdates = {...updates};
    Object.entries(protectedUpdates).forEach(([key, value]) => {
      if (["uid", "email", "phoneNumber", "photoURL", "providerIds", "analyticsConsent", "marketingConsent", "profileCompleted", "updatedAt"].includes(key)) return;
      const existingValue = existing[key];
      const isBlankString = typeof value === "string" && !value.trim();
      const isBlankArray = Array.isArray(value) && value.length === 0;
      if ((isBlankString || isBlankArray) && existingValue !== undefined && existingValue !== null && String(existingValue).length > 0) {
        delete protectedUpdates[key];
      }
    });
    return protectedUpdates;
  }

  async function saveProfile() {
    const status = byId("profileStatus");
    try {
      if (!currentUser) {
        status.textContent = L("pa.pleaseSignInFirst", "Please sign in first.");
        return;
      }

      const rawHandle = "@" + byId("profileUsername").value.trim().replace(/^@+/, "");
      const firstName = byId("profileFirstName")?.value.trim() || "";
      const lastName = byId("profileLastName")?.value.trim() || "";
      const email = String(currentUser.email || byId("profileEmail")?.value || "").trim();
      const missing = window.FLOQRProfileStatus?.missingRequired?.({
        firstName, lastName, handle: rawHandle, email,
        phone: byId("profilePhoneNational")?.value || "",
        residence: residenceCtl?.value() || ""
      }) || [];
      if (missing.length) {
        const names = {
          firstName: L("pg.index.firstName", "First name"),
          lastName: L("pg.index.lastName", "Last name"),
          handle: L("pg.index.minglName", "Mingl name"),
          email: L("pg.index.email", "Email"),
          phone: L("pg.index.cellPhone", "Cell phone"),
          residence: L("residence.label", "Country of residence")
        };
        status.textContent = L("pg.index.requiredMissing", "Fill in every required field: {fields}.", {fields: missing.map(k => names[k]).join(", ")});
        const firstEl = {firstName: "profileFirstName", lastName: "profileLastName", handle: "profileUsername", email: "profileEmail", phone: "profilePhoneNational", residence: byId("profileResidence")?.value ? "profileResidenceConfirm" : "profileResidence"}[missing[0]];
        byId(firstEl)?.focus();
        return;
      }
      const floqrHandle = floqrId().normalizeFloqrHandle?.(rawHandle) || rawHandle;
      if (!floqrHandle || !floqrId().isValidFloqrHandle?.(floqrHandle)) {
        status.textContent = L("pa.pleaseChooseAValidFloqrMingl", "Please choose a valid FloqR / Mingl handle (letters, numbers, underscores, dashes).");
        return;
      }
      const username = floqrId().normalizeFloqrHandle?.(rawHandle, {requireAt:false}) || floqrHandle.replace(/^@+/, "");

      const heightCheck = profileHeightCtl?.validate?.(false) || window.FLOQRProfileLocale?.validateHeight?.(
        byId("profileHeight")?.value || "",
        byId("profileHeightUnit")?.value || preferredHeightUnit(byId("profileCountry")?.value || "")
      );
      if (heightCheck && !heightCheck.ok && !heightCheck.empty) {
        status.textContent = heightCheck.error;
        return;
      }
      const pickupCheck = profilePickupCtl?.validate?.(false);
      if (pickupCheck && !pickupCheck.ok) {
        status.textContent = pickupCheck.error;
        return;
      }
      const phoneCheck = profileGeoCtl?.validateMobile?.({required: true})
        || window.FLOQRGeoCatalog?.validateMobile?.(
          byId("profileCountry")?.value,
          byId("profilePhoneNational")?.value,
          {required: true}
        );
      if (phoneCheck && !phoneCheck.ok) {
        status.textContent = phoneCheck.error || L("profile.phone.required", "Mobile is required. Enter your mobile number in international format.");
        return;
      }
      const pickupParts = pickupCheck?.ok && !pickupCheck.empty ? (pickupCheck.parts || {}) : {};
      const countryCode = profileGeoCtl?.countryCode?.() || byId("profileCountry")?.value || "";
      const countryName = profileGeoCtl?.countryName?.() || window.FLOQRGeoCatalog?.countryNameOf?.(countryCode) || byId("profileCountry")?.value.trim() || "";
      const regionCode = pickupParts.regionCode || profileGeoCtl?.regionCode?.() || "";
      const regionName = pickupParts.region || profileGeoCtl?.regionName?.() || "";
      const profile = {
        uid: currentUser.uid,
        floqrHandle,
        username,
        firstName,
        lastName,
        fullName: `${firstName} ${lastName}`.trim(),
        displayName: byId("profileDisplayName").value.trim() || `${firstName} ${lastName}`.trim() || currentUser.displayName || "",
        email,
        phoneNumber: currentUser.phoneNumber || "",
        photoURL: currentUser.photoURL || "",
        providerIds: (currentUser.providerData || []).map(p => p.providerId),
        phone: phoneCheck?.e164 || profileGeoCtl?.e164?.() || "",
        country: countryName,
        countryCode,
        region: regionName,
        regionCode,
        city: pickupParts.city || byId("profileTaxiCity")?.value.trim() || "",
        taxiStreetNumber: pickupParts.streetNumber || "",
        taxiStreetName: pickupParts.streetName || "",
        taxiCity: pickupParts.city || "",
        taxiRegion: pickupParts.region || regionName,
        taxiRegionCode: pickupParts.regionCode || regionCode,
        taxiPostalCode: pickupParts.postalCode || "",
        taxiPostalKind: pickupParts.postalKind || "",
        taxiPickupAddress: pickupCheck?.composed || byId("profileTaxiPickupAddress")?.value.trim() || "",
        ageRange: byId("profileAgeRange").value,
        gender: byId("profileGender")?.value || "",
        height: heightCheck?.normalized || byId("profileHeight")?.value.trim() || "",
        heightUnit: heightCheck?.unit || window.FLOQRProfileLocale?.normalizeHeightUnit?.(byId("profileHeightUnit")?.value) || preferredHeightUnit(byId("profileCountry")?.value || ""),
        favoriteGenres: splitCSV(byId("profileGenres").value),
        nightlifeInterests: splitCSV(byId("profileInterests").value),
        musicInterests: splitCSV(byId("profileGenres").value),
        foodChoices: splitCSV(byId("profileFoodChoices")?.value || "Sushi, Tapas, Steakhouse"),
        favoriteBeverages: splitCSV(byId("profileBeverageChoices")?.value || "Champagne, Tequila, Mocktails"),
        instagramHandle: floqrId().normalizeInstagramHandle?.(byId("profileInstagram").value) || "",
        xHandle: byId("profileX").value.trim(),
        ...window.FLOQRResidence?.answer?.(residenceCtl?.value() || "", cachedUserProfile),
        ...residenceCtl?.analytics(),
        marketingConsent: byId("profileMarketingConsent").checked,
        referredByPromoterId: new URL(window.location.href).searchParams.get("promoter") || "",
        preferredLanguage: window.FLOQRI18n?.getLanguage?.() || "",
        uiLanguage: window.FLOQRI18n?.getLanguage?.() || "",
        languageSettings: {
          preferredLanguage: window.FLOQRI18n?.getLanguage?.() || "auto"
        },
        profileCompleted: true,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };

      const profileRef = db.collection("users").doc(currentUser.uid);
      let existingSnap;
      try {
        existingSnap = await profileRef.get();
      } catch (readError) {
        status.textContent = profileReadErrorMessage(readError);
        return;
      }
      const existingProfile = existingSnap.exists ? existingSnap.data() : {};
      const savePayload = existingSnap.exists
        ? preserveExistingProfileData(profile, existingProfile)
        : {...profile, createdAt: firebase.firestore.FieldValue.serverTimestamp()};

      const claimed = await window.FLOQRAccountUnifier?.claimRequiredPhone?.(savePayload.phone, status);
      if (!claimed?.ok) {
        if (!window.FLOQRAccountUnifier) {
          status.textContent = L("profile.phone.required", "Mobile is required. Enter your mobile number in international format.");
        }
        return;
      }

      await profileRef.set(savePayload, { merge: true });
      cachedUserProfile = {...existingProfile, ...savePayload};

      status.textContent = L("pa.profileSaved", "Profile saved.");
      window.FLOQRTracking?.recheck?.();
      await continueToMainCategories();
    } catch (e) {
      console.error(e);
      status.textContent = profileSaveErrorMessage(e);
    }
  }

  async function continueToMainCategories() {
    const returnUrl = takeReturnUrl();
    if (returnUrl) {
      window.location.replace(returnUrl);
      return;
    }
    try {
      await Promise.all([
        window.FLOQRFeatureGates?.loadPatronGates?.(db),
        window.FLOQRFeatureServices?.load?.({db, user: currentUser, profile: cachedUserProfile})
      ]);
      window.FLOQRFeatureGates?.applyPatronGateUi?.(currentUser, cachedUserProfile);
      window.FLOQRFeatureServices?.applySearchUi?.();
      window.FLOQRFeatureServices?.applyFeatureLinks?.(document);
      window.FLOQRChromeScheme?.syncAccessGate?.();
      window.FLOQRSmartVisuals?.refreshSearchNotifications?.();
    } catch (e) {
      console.warn("Search feature visibility failed", e?.message || e);
    }
    setStatus(returnLoopNotice);
    returnLoopNotice = "";
    if (isShoutoutDeepLink()) {
      byId("landingPage")?.classList.remove("active");
      await openDirectVenueShoutout();
      return;
    }
    showPage("categoryPage");
    window.FLOQRNav?.applyStartPage(showPage);
    if (byId("minglLandingPage")?.classList.contains("active") && !featureServiceAllows("mingl")) showPage("categoryPage");
    if (byId("intentSearchPage")?.classList.contains("active") && !featureServiceAllows("botDee")) showPage("categoryPage");
    runStartVenueQuery();
    window.FLOQRResidence?.askIfNeeded?.({db, user: currentUser, profile: cachedUserProfile})
      .then(row => { if (row) cachedUserProfile = {...cachedUserProfile, ...row}; })
      .catch(error => console.warn("Country of residence question failed", error?.message || error));
  }

  function rememberSignedInHint(user) {
    try {
      if (user) localStorage.setItem("floqr.signedInHint", "1");
      else localStorage.removeItem("floqr.signedInHint");
    } catch (_) {}
    document.documentElement.classList.remove("floqr-auth-resolving");
  }

  const VENUE_LISTING_TYPES = ["events", "clubs", "lounges", "lounge-club", "beach-clubs"];
  /* Search placeholder carries the prompt (cat.botdeePlaceholder); speech bubble retired. */
  const CATEGORY_BOTDEE_DIALOG = [];
  const CATEGORY_BOTDEE_DIALOG_MS = 5000;

  function venueTypeLabel(type) {
    return window.FLOQRVenueQuery?.typeLabel?.(type, key => tt(key, {}, key)) || type;
  }

  function listingTitleFor(type) {
    if (type === "events") return tt("listing.searchEvents", {}, "Search Events");
    if (type === "clubs") return tt("listing.searchClubs", {}, "Search Clubs");
    if (type === "all") return tt("listing.searchAll", {}, "Search Events & Clubs");
    return `${tt("app.search", {}, "Search")} ${venueTypeLabel(type)}`;
  }

  function setListingType(type) {
    byId("listingType").value = type;
    byId("listingTitle").textContent = listingTitleFor(type);
    byId("listingIntro").textContent = tt("listing.intro", {}, "Search naturally by city, country, venue, genre, artist, event day, or activity date.");
  }

  function parsedListingQuery(query, entry) {
    const VQ = window.FLOQRVenueQuery;
    return VQ && String(query || "").trim() ? VQ.parse(query, {entry}) : null;
  }

  function describeVenueQuery(parsed) {
    const Place = window.FLOQRPlaceI18n;
    const typeLabel = venueTypeLabel(parsed.type);
    const parts = [tt("cat.botdeeSearching", {type: typeLabel}, `Searching ${typeLabel}`)];
    parsed.genres.forEach(genre => parts.push(Place?.optionLabel?.("genre", genre) || genre));
    if (parsed.place) {
      const place = parsed.place.label;
      parts.push(tt("cat.botdeeIn", {place}, `in ${place}`));
    } else if (parsed.nearMe) {
      parts.push(tt("cat.botdeeNearYou", {}, "near you"));
    }
    return parts.join(" · ");
  }

  function openVenueSearch(type, query) {
    setListingType(type);
    const input = byId("locationSearch");
    if (input) input.value = query;
    showListing();
  }

  function submitCategoryVenueQuery(query) {
    const q = String(query || "").trim();
    if (!q) return false;
    const exclusiveTemplate = exclusiveTemplateForQuery(q);
    if (exclusiveTemplate) {
      startTemplateShoutout(exclusiveTemplate);
      return true;
    }
    const parsed = parsedListingQuery(q, "category");
    const type = parsed?.typeSource === "query" ? parsed.type : "all";
    showAdSplash(type === "all" ? "events" : type, () => openVenueSearch(type, q));
    return true;
  }

  function runStartVenueQuery() {
    const url = new URL(window.location.href);
    const q = url.searchParams.get("q");
    if (!q || !byId("categoryPage")?.classList.contains("active")) return;
    url.searchParams.delete("q");
    try { history.replaceState(null, "", url.toString()); } catch (_) {}
    const input = byId("categoryBotDeeInput");
    if (input) input.value = q;
    submitCategoryVenueQuery(q);
  }

  function bindCategoryBotDee() {
    const form = byId("categoryBotDeeForm");
    const input = byId("categoryBotDeeInput");
    if (!form || !input || form.dataset.bound === "1") return;
    form.dataset.bound = "1";

    const shell = byId("categoryBotDeeSearch");
    input.addEventListener("input", () => {
      shell?.classList.toggle("is-listening", !!input.value.trim());
    });

    form.addEventListener("submit", event => {
      event.preventDefault();
      if (!submitCategoryVenueQuery(input.value)) input.focus();
    });
  }


  async function loadSearchCatalog() {
    await Promise.all([
      loadTemplates(),
      loadLocations(),
      loadEvents()
    ]);
    liveCatalogPromise = null;
    void loadLiveCatalog();
    await loadTemplateVariants();
  }

  async function afterLogin() {
    /* Read the profile first. A patron who signed in only to go back to another page
       (returnTo) must not wait for every venue, event and template to load. */
    let profile = null;
    try {
      profile = await getUserProfile();
    } catch (readError) {
      setStatus(profileReadErrorMessage(readError));
      showPage("landingPage");
      return;
    }
    if (profile?.mergedInto || profile?.accountStatus === "merged") {
      setStatus(tt("profile.phone.merged", null, "This sign-in was merged into another FLOQR account. Sign in with that account."));
      try { await auth.signOut(); } catch (_) {}
      showPage("landingPage");
      return;
    }
    if (!profileAlreadySaved(profile) || profileStepRequired(profile)) {
      await loadSearchCatalog();
      prefillSignupFromSavedProfile(profile);
      showSignupProfile();
      return;
    }
    if (window.FLOQRFeatureGates?.entityIsOffboarded(profile) || profile.appEnabled === false || String(profile.status || "").toLowerCase() === "disabled") {
      if (!window.FLOQRFeatureGates?.isSuperAdmin(currentUser, profile)) {
        setStatus(L("pa.thisAccountIsDisabledOrOffboarded", "This account is disabled or offboarded and cannot use FLOQR features."));
        showPage("landingPage");
        return;
      }
    }
    // Language and Site Chrome are saved for this browser first, so the page we return to opens in them too.
    try {
      await window.FLOQRI18n?.init?.(profile);
      window.FLOQRI18n?.applyDom?.();
      await window.FLOQRI18n?.maybePromptReturningPatron?.({...profile, uid: currentUser?.uid, email: currentUser?.email});
    } catch (_) {}
    try {
      window.FLOQRChromeScheme?.hydrateFromProfile?.(profile);
      window.FLOQRChromeScheme?.bindToggle?.();
    } catch (_) {}

    // Capture public IP for this ShoutOut session (server x-forwarded-for).
    try { window.FLOQRClientIp?.ensure?.(); } catch (_) {}

    const earlyReturn = takeReturnUrl();
    if (earlyReturn) {
      window.location.replace(earlyReturn);
      return;
    }
    await loadSearchCatalog();

    await continueToMainCategories();
  }

  const AUTH_REDIRECT_PENDING_KEY = "floqr.authRedirectPending";
  const AUTH_PREFER_POPUP_KEY = "floqr.authPreferPopup";

  function oauthAuthErrorMessage(e, label = "Sign-in") {
    const code = e?.code || "error";
    const message = e?.message || String(e || L("pa.unknownError", "Unknown error"));
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return L("pa.wasCancelledTapContinueWithAgain", "{provider} was cancelled. Tap Continue with {provider} again.", {provider: label});
    }
    if (code === "auth/popup-blocked") {
      return L("pa.yourBrowserBlockedTheWindowAllow", "Your browser blocked the {provider} window. Allow popups for {host}, then tap Continue with {provider} again.", {provider: label, host: location.host});
    }
    if (code === "auth/unauthorized-domain") {
      return L("pa.thisSiteIsNotAuthorizedFor", "This site is not authorized for sign-in. Add {host} under Firebase Authentication → Settings → Authorized domains.", {host: location.host});
    }
    if (code === "auth/operation-not-allowed") {
      return L("pa.isNotEnabledInFirebaseAuthentication", "{provider} is not enabled in Firebase Authentication.", {provider: label});
    }
    if (code === "auth/account-exists-with-different-credential") {
      return L("pa.thisEmailAlreadyExistsWithAnother", "This email already exists with another sign-in method. Sign in with the original provider first.");
    }
    if (code === "auth/invalid-credential" || code === "auth/invalid-oauth-client-id") {
      return L("pa.oauthConfigurationAppearsInvalidCheckFirebase", "{provider} OAuth configuration appears invalid. Check Firebase provider settings.", {provider: label});
    }
    return `${code}: ${message}`;
  }

  async function signInProviderRedirect(provider, label) {
    try {
      sessionStorage.setItem(AUTH_REDIRECT_PENDING_KEY, label);
      setStatus(L("pa.openingSecureSignIn", "Opening {provider} secure sign-in…", {provider: label}));
      await auth.signInWithRedirect(provider);
    } catch (redirectErr) {
      try { sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY); } catch (_) {}
      setStatus(oauthAuthErrorMessage(redirectErr, label));
    }
  }

  /**
   * Prefer popup from the user tap on every device (incl. iPhone).
   * Do NOT redirect-first on mobile: jadzadco.github.io ↔ *.firebaseapp.com full-page
   * redirect often returns no session under ITP (s3.2.35 regression: "full-page sign-in
   * did not finish"). Never redirect on popup-closed. Redirect only when popup-blocked.
   */
  async function signInProvider(provider, label) {
    try {
      setStatus(L("pa.openingSignIn", "Opening {provider} sign-in...", {provider: label}));
      await auth.signInWithPopup(provider);
      try { sessionStorage.removeItem(AUTH_PREFER_POPUP_KEY); } catch (_) {}
    } catch (e) {
      const code = e?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setStatus(oauthAuthErrorMessage(e, label));
        return;
      }
      if (code === "auth/popup-blocked") {
        let preferPopup = false;
        try { preferPopup = sessionStorage.getItem(AUTH_PREFER_POPUP_KEY) === "1"; } catch (_) {}
        if (preferPopup) {
          setStatus(oauthAuthErrorMessage(e, label) + " " + L("pa.orUseEmailSmsOtp", "Or use Email / SMS OTP."));
          return;
        }
        await signInProviderRedirect(provider, label);
        return;
      }
      setStatus(oauthAuthErrorMessage(e, label));
    }
  }
  async function loginGoogle() {
    const provider = new firebase.auth.GoogleAuthProvider();
    try { provider.setCustomParameters({prompt: "select_account"}); } catch (_) {}
    await signInProvider(provider, "Google");
  }
  async function loginFacebook() { await signInProvider(new firebase.auth.FacebookAuthProvider(), "Facebook"); }
  function microsoftAuthErrorMessage(e) {
    return oauthAuthErrorMessage(e, "Microsoft");
  }
  function buildMicrosoftProvider() {
    const p = new firebase.auth.OAuthProvider("microsoft.com");
    p.setCustomParameters({prompt:"select_account"});
    return p;
  }
  async function loginMicrosoft() {
    await signInProvider(buildMicrosoftProvider(), "Microsoft");
  }
  function showEmailOtpPanel() {
    const panel = byId("emailOtpPanel");
    const button = byId("showEmailOtpBtn");
    if (!panel || !button) return;
    const willOpen = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !willOpen);
    panel.setAttribute("aria-hidden", String(!willOpen));
    button.classList.toggle("email-selected", willOpen);
    button.setAttribute("aria-expanded", String(willOpen));
    button.setAttribute("aria-pressed", String(willOpen));
    button.textContent = willOpen ? L("pa.emailSignInSelected", "Email sign-in selected") : L("pa.continueWithYourOwnEmail", "Continue with your own Email");
    if (willOpen && !emailOtpChallengeId) {
      setText("emailOtpStatus", L("pa.emailSignInSelectedEnterYour", "Email sign-in selected. Enter your email address to receive a secure code."));
    }
    if (willOpen) byId("emailOtpAddress")?.focus();
  }
  function closeEmailOtpSentModal() {
    if (emailOtpSentAutoCloseTimer) {
      clearTimeout(emailOtpSentAutoCloseTimer);
      emailOtpSentAutoCloseTimer = null;
    }
    const modal = byId("emailOtpSentModal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
  }

  function showEmailOtpSentModal(email = "", delivery = {}) {
    const modal = byId("emailOtpSentModal");
    if (!modal) return;
    const emailLine = byId("emailOtpSentEmail");
    if (emailLine) {
      const deliveredTo = String(delivery.deliveredTo || email || "").trim();
      const redirected = !!delivery.redirected;
      const intended = String(delivery.intendedEmail || email || "").trim();
      if (redirected && deliveredTo && intended && deliveredTo.toLowerCase() !== intended.toLowerCase()) {
        emailLine.textContent = L("pa.sentToDemo", "Sent to {email} (demo → {intended})", {email: deliveredTo, intended});
      } else if (deliveredTo) {
        emailLine.textContent = L("pa.sentTo", "Sent to {email}", {email: deliveredTo});
      } else {
        emailLine.textContent = "";
      }
    }
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
    byId("emailOtpSentCloseBtn")?.focus?.();
    if (emailOtpSentAutoCloseTimer) clearTimeout(emailOtpSentAutoCloseTimer);
    // Auto-close shortly after the backend confirmed SendGrid accepted the message.
    emailOtpSentAutoCloseTimer = setTimeout(closeEmailOtpSentModal, 4500);
  }

  function updateEmailOtpCountdown() {
    const status = byId("emailOtpStatus");
    if (!status || !emailOtpExpiresAt) return;
    const seconds = Math.max(0, Math.ceil((emailOtpExpiresAt - Date.now()) / 1000));
    status.textContent = seconds ? L("pa.codeSentExpiresIn", "Code sent. Expires in {minutes}:{seconds}.", {minutes: Math.floor(seconds / 60), seconds: String(seconds % 60).padStart(2, "0")}) : L("otp.expired", "This code expired. Request a new one.");
    if (!seconds && emailOtpTimer) { clearInterval(emailOtpTimer); emailOtpTimer = null; }
  }
  function brokenDemoEmailHint(email = "") {
    const normalized = String(email || "").trim().toLowerCase();
    if (!normalized.endsWith("@floqr-demo.com")) return "";
    if (/^temp_[a-z0-9]+_\d+@floqr-demo\.com$/.test(normalized)) return "";
    if (/^temp_[a-z0-9]+_n@floqr-demo\.com$/.test(normalized)) {
      return L("pa.demoAccountsUseAClubNumber", "Demo accounts use a club number 1–10, not the letter N. Example: temp_waitress_1@floqr-demo.com");
    }
    return L("pa.enterAValidDemoEmailSuch", "Enter a valid demo email such as temp_waitress_1@floqr-demo.com (number 1–10).");
  }

  async function requestEmailOtp() {
    const email = String(byId("emailOtpAddress")?.value || "").trim().toLowerCase();
    if (!email) { setText("emailOtpStatus", L("pa.enterYourEmailAddressFirst", "Enter your email address first.")); byId("emailOtpAddress")?.focus?.(); return; }
    const demoHint = brokenDemoEmailHint(email);
    if (demoHint) { setText("emailOtpStatus", demoHint); byId("emailOtpAddress")?.focus?.(); return; }
    if (!functions) { setText("emailOtpStatus", L("pa.firebaseFunctionsIsUnavailableOnThis", "Firebase Functions is unavailable on this page.")); return; }
    // s3.5.092: a verified email of an account that signs in by mobile goes to mobile sign-in instead (ADR 0037).
    if (await window.FLOQRSmsRedirect?.intercept?.(email)) return;
    try {
      setText("emailOtpStatus", L("pa.sendingYourSecureSignInCode", "Sending your secure sign-in code..."));
      const response = await functions.httpsCallable("requestEmailOtp")({email});
      const data = response.data || {};
      emailOtpChallengeId = data.challengeId || "";
      if (!emailOtpChallengeId) throw new Error(L("pa.theEmailCodeCouldNotBe", "The email code could not be confirmed. Please try again."));
      emailOtpExpiresAt = Date.now() + Number(data.expiresInSeconds || 360) * 1000;
      clearInterval(emailOtpTimer);
      emailOtpTimer = setInterval(updateEmailOtpCountdown, 1000);
      updateEmailOtpCountdown();
      showEmailOtpSentModal(email, data);
      if (data.redirected && data.deliveredTo) {
        setText("emailOtpStatus", L("pa.codeSentToEnterThe8", "Code sent to {email}. Enter the 8-character code from that inbox.", {email: data.deliveredTo}));
      }
      byId("emailOtpCode")?.focus();
    } catch (error) {
      const message = error?.message || L("pa.theEmailCodeCouldNotBe2", "The email code could not be sent.");
      setText("emailOtpStatus", email.endsWith("@floqr-demo.com") ? `${message} ${emailHaveCodeHint()}` : message);
    }
  }
  function emailHaveCodeHint() {
    return otpText("app.emailHaveCodeHint", "Enter the 8-character code you were given, then press Verify and Continue.");
  }
  /* Same id the server uses for the challenge (sha256 of the email), so a code issued elsewhere can be verified here. */
  async function emailOtpChallengeIdFor(email) {
    if (!window.crypto?.subtle || !window.TextEncoder) return emailOtpChallengeId;
    const digest = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  }
  function useExistingEmailOtpCode() {
    const email = String(byId("emailOtpAddress")?.value || "").trim().toLowerCase();
    if (!email) {
      setText("emailOtpStatus", otpText("app.emailHaveCodeNeedEmail", "Type the email address the code is for, then enter the code."));
      byId("emailOtpAddress")?.focus?.();
      return;
    }
    const demoHint = brokenDemoEmailHint(email);
    if (demoHint) { setText("emailOtpStatus", demoHint); byId("emailOtpAddress")?.focus?.(); return; }
    clearInterval(emailOtpTimer);
    emailOtpTimer = null;
    emailOtpExpiresAt = 0;
    setText("emailOtpStatus", emailHaveCodeHint());
    byId("emailOtpCode")?.focus?.();
  }
  async function verifyEmailOtp() {
    const email = String(byId("emailOtpAddress")?.value || "").trim().toLowerCase();
    const code = String(byId("emailOtpCode")?.value || "").trim().toUpperCase();
    if (!functions) { setText("emailOtpStatus", L("pa.firebaseFunctionsIsUnavailableOnThis", "Firebase Functions is unavailable on this page.")); return; }
    if (!email) { setText("emailOtpStatus", L("pa.enterYourEmailAddressFirst", "Enter your email address first.")); byId("emailOtpAddress")?.focus?.(); return; }
    if (!/^[A-Z2-9]{8}$/.test(code)) {
      setText("emailOtpStatus", L("pa.enterThe8CharacterCodeFrom", "Enter the 8-character code from the email (not the Master Admin QA ref)."));
      return;
    }
    try {
      const challengeId = await emailOtpChallengeIdFor(email);
      if (!challengeId) { setText("emailOtpStatus", L("pa.requestANewCodeFirst", "Request a new code first.")); return; }
      setText("emailOtpStatus", L("pa.verifyingCode", "Verifying code..."));
      const response = await functions.httpsCallable("verifyEmailOtp")({email, code, challengeId});
      await auth.signInWithCustomToken(response.data.customToken);
      clearInterval(emailOtpTimer);
      emailOtpTimer = null;
      emailOtpChallengeId = "";
      setText("emailOtpStatus", L("pa.emailVerifiedYouAreSignedIn", "Email verified. You are signed in."));
    } catch (error) {
      const message = error?.message || L("pa.theEmailCodeCouldNotBe3", "The email code could not be verified.");
      setText("emailOtpStatus", message);
      if (/already used|incorrect|expired|different email/i.test(message)) {
        // Force a fresh challenge for the next attempt.
        emailOtpChallengeId = "";
        emailOtpExpiresAt = 0;
      }
    }
  }
  async function logout() {
    closeUserDropdown();
    try {
      window.FLOQRChromeScheme?.syncFromStorage?.({force: true});
      window.dispatchEvent(new CustomEvent("floqr:auth-signed-out"));
    } catch (_) { /* ignore */ }
    await auth.signOut();
    // Soft land on welcome with current chrome first; hard nav is backup for stale SPA state.
    showPage("landingPage");
    updateLoginUI(null);
    try {
      window.FLOQRChromeScheme?.syncFromStorage?.({force: true});
    } catch (_) { /* ignore */ }
    try {
      const file = String(window.location.pathname.split("/").pop() || "").toLowerCase();
      const onSearch = !file || file === "index.html";
      if (!onSearch) window.location.replace("./");
    } catch (_) {
      window.location.href = "./";
    }
  }
  window.jadzPatronLogout = logout;

  function otpText(key, fallback, vars) {
    const value = window.FLOQRI18n?.t ? window.FLOQRI18n.t(key, vars) : "";
    const text = value && value !== key ? value : fallback;
    return Object.entries(vars || {}).reduce((out, [name, v]) => out.replace(`{${name}}`, v), text);
  }
  function showWhatsAppOtpPanel() {
    const panel = byId("whatsappOtpPanel");
    const button = byId("showWhatsAppOtpBtn");
    if (!panel || !button) return;
    const willOpen = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !willOpen);
    panel.setAttribute("aria-hidden", String(!willOpen));
    button.setAttribute("aria-expanded", String(willOpen));
    if (willOpen) byId("whatsappNationalNumber")?.focus();
  }
  function buildWhatsAppPhone() {
    const countryCode = byId("whatsappCountryCode")?.value || "";
    const local = String(byId("whatsappNationalNumber")?.value || "").replace(/[^\d]/g, "").replace(/^0+/, "");
    return local ? `${countryCode}${local}` : "";
  }
  function updateWhatsAppOtpCountdown() {
    if (!whatsappOtpExpiresAt) return;
    const seconds = Math.max(0, Math.ceil((whatsappOtpExpiresAt - Date.now()) / 1000));
    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    if (whatsappOtpDelivery === "failed") return;
    setText("whatsappOtpStatus", !seconds
      ? otpText("otp.expired", "This code expired. Request a new one.")
      : whatsappOtpDelivery === "delivered"
        ? otpText("otp.delivered", "Code delivered to WhatsApp. Expires in {time}.", {time})
        : whatsappOtpDelivery === "slow"
          ? otpText("otp.notConfirmed", "WhatsApp has not confirmed delivery yet. If no code arrives, use Email sign-in. Expires in {time}.", {time})
          : otpText("otp.delivering", "Waiting for WhatsApp to deliver your code… Expires in {time}.", {time}));
    if (!seconds) { clearInterval(whatsappOtpTimer); whatsappOtpTimer = null; whatsappOtpChallengeId = ""; stopWhatsAppOtpPoll(); }
  }
  function stopWhatsAppOtpPoll() {
    clearTimeout(whatsappOtpPollTimer);
    whatsappOtpPollTimer = null;
  }
  // Twilio accepting a message is not delivery. Ask until WhatsApp says delivered or failed.
  // The status check needs the secret token the server returned with this code, so only the
  // device that asked for the code can see its delivery status. Polls are keyed on the token:
  // a resend issues a new one, which stops the old poll.
  function pollWhatsAppOtpDelivery(challengeId, phone, statusToken, startedAt = Date.now()) {
    stopWhatsAppOtpPoll();
    // Without a way to ask, say delivery is unconfirmed (offers Email) rather than wait forever.
    const giveUp = () => { whatsappOtpDelivery = "slow"; updateWhatsAppOtpCountdown(); };
    if (!statusToken) { giveUp(); return; }
    whatsappOtpPollTimer = setTimeout(async () => {
      if (statusToken !== whatsappOtpStatusToken) return;
      let data = {};
      try {
        data = (await functions.httpsCallable("getWhatsAppOtpStatus")({phone, challengeId, statusToken})).data || {};
      } catch (error) {
        const code = String(error?.code || "").replace(/^functions\//, "");
        if (code === "permission-denied" || code === "invalid-argument" || code === "not-found") {
          if (statusToken === whatsappOtpStatusToken) giveUp();
          return;
        }
        /* otherwise keep asking until the window closes */
      }
      if (statusToken !== whatsappOtpStatusToken) return;
      if (data.failed) {
        whatsappOtpDelivery = "failed";
        whatsappOtpChallengeId = "";
        whatsappOtpExpiresAt = 0;
        clearInterval(whatsappOtpTimer);
        whatsappOtpTimer = null;
        setText("whatsappOtpStatus", data.message || otpText("otp.notDelivered", "WhatsApp could not deliver the code. Try again or use another sign-in option."));
        return;
      }
      if (data.delivered) { whatsappOtpDelivery = "delivered"; updateWhatsAppOtpCountdown(); return; }
      if (Date.now() - startedAt > 45000) { whatsappOtpDelivery = "slow"; updateWhatsAppOtpCountdown(); }
      if (Date.now() - startedAt < 180000) pollWhatsAppOtpDelivery(challengeId, phone, statusToken, startedAt);
    }, 3000);
  }
  async function requestWhatsAppOtp() {
    const phone = buildWhatsAppPhone();
    if (!phone) { setText("whatsappOtpStatus", otpText("otp.enterPhone", "Enter your phone number first.")); byId("whatsappNationalNumber")?.focus(); return; }
    if (!functions) { setText("whatsappOtpStatus", L("pa.firebaseFunctionsIsUnavailableOnThis", "Firebase Functions is unavailable on this page.")); return; }
    try {
      stopWhatsAppOtpPoll();
      whatsappOtpDelivery = "";
      setText("whatsappOtpStatus", otpText("otp.sending", "Sending your code…"));
      const response = await functions.httpsCallable("requestWhatsAppOtp")({phone});
      const data = response.data || {};
      whatsappOtpChallengeId = data.challengeId || "";
      whatsappOtpStatusToken = data.statusToken || "";
      whatsappOtpPhone = phone;
      whatsappOtpExpiresAt = Date.now() + Number(data.expiresInSeconds || 300) * 1000;
      whatsappOtpDelivery = data.delivered ? "delivered" : "pending";
      clearInterval(whatsappOtpTimer);
      whatsappOtpTimer = setInterval(updateWhatsAppOtpCountdown, 1000);
      updateWhatsAppOtpCountdown();
      if (!data.delivered && whatsappOtpChallengeId) pollWhatsAppOtpDelivery(whatsappOtpChallengeId, phone, whatsappOtpStatusToken);
      byId("whatsappOtpCode")?.focus();
    } catch (error) {
      setText("whatsappOtpStatus", error?.message || L("pa.whatsappCouldNotSendTheCode", "WhatsApp could not send the code."));
    }
  }
  async function verifyWhatsAppOtp() {
    const code = String(byId("whatsappOtpCode")?.value || "").replace(/\D/g, "");
    if (!functions || !whatsappOtpChallengeId) { setText("whatsappOtpStatus", otpText("otp.expired", "This code expired. Request a new one.")); return; }
    if (code.length !== 6) { setText("whatsappOtpStatus", otpText("otp.enterCode", "Enter the 6-digit code.")); return; }
    try {
      setText("whatsappOtpStatus", otpText("otp.verifying", "Verifying code…"));
      const response = await functions.httpsCallable("verifyWhatsAppOtp")({phone: whatsappOtpPhone, code, challengeId: whatsappOtpChallengeId});
      await auth.signInWithCustomToken(response.data.customToken);
      clearInterval(whatsappOtpTimer);
      whatsappOtpTimer = null;
      whatsappOtpChallengeId = "";
      stopWhatsAppOtpPoll();
      setText("whatsappOtpStatus", otpText("otp.verified", "Verified. You are signed in."));
    } catch (error) {
      const message = error?.message || L("pa.theCodeCouldNotBeVerified", "The code could not be verified.");
      setText("whatsappOtpStatus", message);
      if (/cannot be used|expired|Too many/i.test(message)) { whatsappOtpChallengeId = ""; whatsappOtpExpiresAt = 0; }
    }
  }
  function showSmsOtpPanel() {
    byId("smsOtpPanel")?.classList.remove("hidden");
    setupPhoneAuth();
    setStatus(L("pa.enterYourPhoneNumberThenSend", "Enter your phone number, then send the SMS OTP."));
  }
  function setupPhoneAuth() {
    if (!byId("recaptcha-container") || window.recaptchaVerifier) return;
    window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier("recaptcha-container", {size:"normal"});
  }
  function buildSmsPhoneNumber() {
    const countryCode = byId("phoneCountryCode")?.value || "";
    const local = (byId("phoneNationalNumber")?.value || byId("phoneNumber")?.value || "").replace(/[^\d]/g, "");
    const phone = `${countryCode}${local}`;
    if (byId("phoneNumber")) byId("phoneNumber").value = phone;
    return phone;
  }
  async function sendPhoneCode() {
    try {
      setupPhoneAuth();
      const phone = buildSmsPhoneNumber();
      if (!phone.startsWith("+")) { setStatus(L("pa.useInternationalFormatForExample12025550123", "Use international format, for example +12025550123.")); return; }
      if (phone.replace(/[^\d]/g, "").length < 8) { setStatus(L("pa.enterAValidPhoneNumber", "Enter a valid phone number.")); return; }
      confirmationResult = await auth.signInWithPhoneNumber(phone, window.recaptchaVerifier);
      byId("phoneCodeBlock")?.classList.remove("hidden");
      setStatus(L("pa.codeSentEnterItBelow", "Code sent. Enter it below."));
    } catch(e) { setStatus(`${e.code || "error"}: ${e.message}`); }
  }
  async function verifyPhoneCode() { try { if (!confirmationResult) { setStatus(L("pa.sendTheOtpFirst", "Send the OTP first.")); return; } await confirmationResult.confirm(byId("phoneCode").value.trim()); } catch(e) { setStatus(`${e.code || "error"}: ${e.message}`); } }


  function openGuestListForSelectedLocation() {
    const id =
      selectedLocation?.id ||
      selectedClub?.id ||
      selectedClub?.locationId ||
      selectedClub?.clubLocationId ||
      new URL(window.location.href).searchParams.get("location") ||
      "";

    const url = new URL("./guest-list.html", window.location.href);
    if (id) url.searchParams.set("location", id);

    const promoter = new URL(window.location.href).searchParams.get("promoter");
    if (promoter) url.searchParams.set("promoter", promoter);

    window.location.href = url.toString();
  }


  function openCategory(type) {
    showAdSplash(type, () => openCategoryAfterAd(type));
  }

  function openCategoryAfterAd(type) {
    if (type !== "shoutout") shoutoutTemplateVenueIds = null;
    if (type === "clubs" || type === "lounges" || type === "lounge-club" || type === "beach-clubs") {
      byId("clubActionsPage")?.setAttribute("data-category-type", type);
      showPage("clubActionsPage");
      return;
    }

    byId("listingType").value = type;
    byId("listingTitle").textContent =
      type === "events" ? tt("listing.searchEvents", {}, "Search Events") :
      type === "shoutout" ? tt("listing.chooseLocationShoutout", {}, "Choose Location for ShoutOut") :
      type.startsWith("club-action:") ? clubActionTitle(type) :
      tt("listing.searchClubs", {}, "Search Clubs");
    byId("listingIntro").textContent =
      type === "shoutout" ? tt("listing.introShoutout", {}, "Pick the exact location where your ShoutOut should appear.") :
      type.startsWith("club-action:") ? tt("listing.introClubAction", {}, "Select the exact venue/location for this action. Payment and booking integration will be connected later.") :
      tt("listing.intro", {}, "Search naturally by city, country, venue, genre, artist, event day, or activity date.");
    const search = byId("locationSearch");
    if (search) search.value = "";
    showListing();
  }

  function populateFilters() {
    const country = byId("countryFilter"), region = byId("regionFilter"), city = byId("cityFilter"), genre = byId("genreFilter");
    if (!country) return;
    country.innerHTML = `<option value="">${esc(tt("listing.filter.allCountries", {}, "All countries"))}</option>`;
    region.innerHTML = `<option value="">${esc(tt("listing.filter.allRegions", {}, "All states / regions"))}</option>`;
    city.innerHTML = `<option value="">${esc(tt("listing.filter.allCities", {}, "All cities"))}</option>`;
    genre.innerHTML = `<option value="">${esc(tt("listing.filter.allGenres", {}, "All genres"))}</option>`;
    const source = byId("listingType").value === "events"
      ? Object.values(events).filter(e => window.FLOQRAISearch?.isSearchableEvent ? window.FLOQRAISearch.isSearchableEvent(e) : true)
      : Object.values(locations);
    const Place = window.FLOQRPlaceI18n;
    unique(source.map(x => x.country)).forEach(x => country.append(new Option(Place?.optionLabel?.("country", x) || x, x)));
    unique(source.map(x => x.region)).forEach(x => region.append(new Option(Place?.optionLabel?.("region", x) || x, x)));
    unique(source.map(x => x.city)).forEach(x => city.append(new Option(Place?.optionLabel?.("city", x) || x, x)));
    unique(source.flatMap(x => x.genres || [])).forEach(x => genre.append(new Option(Place?.optionLabel?.("genre", x) || x, x)));
  }
  /** Rebuild the options after live clubs arrive without losing what the patron already picked. */
  function refreshFilterOptions() {
    const picked = ["countryFilter", "regionFilter", "cityFilter", "genreFilter"].map(id => [byId(id), byId(id)?.value || ""]);
    populateFilters();
    picked.forEach(([el, value]) => { if (el && value) el.value = value; });
  }
  function bindFilters() {
    ["locationSearch","countryFilter","regionFilter","cityFilter","genreFilter"].forEach(id => {
      const el = byId(id);
      if (el && !el.dataset.bound) {
        const run = async () => {
          if (id !== "locationSearch" && id !== "genreFilter") {
            const listingType = byId("listingType")?.value || "clubs";
            if (listingType === "events" || listingType === "all") await hydrateEventsByRegionQuery();
            if (listingType !== "events") await hydrateLocationsByRegionQuery();
          }
          renderGrid();
        };
        el.addEventListener("input", () => { if (id === "locationSearch") renderGrid(); });
        el.addEventListener("change", () => { run().catch(() => renderGrid()); });
        el.dataset.bound = "1";
      }
    });
  }
  function showListing() { showPage("listingPage"); populateFilters(); bindFilters(); renderGrid(); void loadLiveCatalog(); }

  function renderGrid() {
    let type = byId("listingType").value || "clubs";
    const parsed = parsedListingQuery(byId("locationSearch")?.value, type);
    if (parsed && parsed.typeSource === "query" && parsed.type !== type && (VENUE_LISTING_TYPES.includes(type) || type === "all")) {
      type = parsed.type;
      setListingType(type);
      populateFilters();
    }
    if (type === "events") return renderEventGrid();
    if (type === "all") return renderAllGrid();
    return renderLocationGrid();
  }
  async function renderAllGrid() {
    const grid = byId("locationGrid");
    grid.innerHTML = `<section class="listing-section"><h3>${esc(tt("listing.sectionEvents", {}, "Events"))}</h3><div class="club-grid" data-listing-part="events"></div></section><section class="listing-section"><h3>${esc(tt("listing.sectionVenues", {}, "Clubs & venues"))}</h3><div class="club-grid" data-listing-part="venues"></div></section>`;
    await Promise.all([
      renderEventGrid(grid.querySelector('[data-listing-part="events"]')),
      renderLocationGrid(grid.querySelector('[data-listing-part="venues"]'))
    ]);
  }

  const SEARCH_STOP_WORDS = new Set(["a","an","and","am","are","at","for","i","in","interested","interest","into","like","likes","looking","near","of","on","people","person","the","to","want","who","with","going","go","club","clubs","venue","venues","event","events","night","nightlife"]);
  const SEARCH_ALIASES = {
    hiphop: ["hiphop","hip hop","hip-hop","rap"],
    hop: ["hop","hope"],
    girl: ["girl","girls","female","woman","women","lady","ladies"],
    girls: ["girl","girls","female","woman","women","lady","ladies"],
    female: ["female","girl","girls","woman","women"],
    woman: ["woman","women","female","girl","girls"],
    women: ["woman","women","female","girl","girls"],
    car: ["car","cars","fast car","fast cars","coupe","luxury car","exotic car"],
    cars: ["car","cars","fast car","fast cars","coupe","luxury car","exotic car"],
    fast: ["fast","fast car","fast cars","car","cars","coupe"],
    fastcar: ["fast car","fast cars","car","cars","coupe","luxury car"],
    fastcars: ["fast cars","fast car","car","cars","coupe","luxury car"],
    latina: ["latina","latin","latino","reggaeton","salsa","bachata","latin events","latin night"],
    latin: ["latin","latina","latino","reggaeton","salsa","bachata","latin events","latin night"],
    afrobeats: ["afrobeats","afro beats","afrobeat","afro beat"],
    afrobeat: ["afrobeat","afro beat","afrobeats","afro beats"],
    rnb: ["rnb","r b","r&b","r and b"],
    edm: ["edm","electronic dance music"],
    loungeclub: ["loungeclub","lounge club","lounge-club"],
    beachclub: ["beachclub","beach club","beach-club"]
  };

  function normalizeSearchText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function compactSearchText(value) {
    return normalizeSearchText(value).replace(/[^a-z0-9]/g, "");
  }

  function searchTokens(value) {
    return normalizeSearchText(value).split(/\s+/).filter(token => token && !SEARCH_STOP_WORDS.has(token));
  }

  function searchFields(value) {
    const text = normalizeSearchText(value);
    return { text, compact: text.replace(/[^a-z0-9]/g, ""), tokens: text.split(/\s+/).filter(Boolean) };
  }

  function editDistanceWithin(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return false;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      const curr = [i];
      let rowMin = curr[0];
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
        rowMin = Math.min(rowMin, curr[j]);
      }
      if (rowMin > limit) return false;
      for (let j = 0; j < curr.length; j += 1) prev[j] = curr[j];
    }
    return prev[b.length] <= limit;
  }

  function tokenMatchesSearchField(token, field) {
    const variants = SEARCH_ALIASES[compactSearchText(token)] || [token];
    return variants.some(variant => {
      const normalized = normalizeSearchText(variant);
      const compact = compactSearchText(variant);
      if (!compact) return true;
      if (field.text.includes(normalized) || field.compact.includes(compact)) return true;
      const tolerance = compact.length >= 6 ? 2 : compact.length >= 3 ? 1 : 0;
      return tolerance > 0 && field.tokens.some(candidate => editDistanceWithin(compact, candidate, tolerance));
    });
  }

  function contextualSearchMatch(query, value) {
    const tokens = searchTokens(query);
    if (!tokens.length) return true;
    const field = searchFields(value);
    return tokens.every(token => tokenMatchesSearchField(token, field));
  }

  async function getCollectionSafe(name, filterFn, limit = 1000) {
    try {
      const snap = await db.collection(name).limit(limit).get();
      const rows = snap.docs.map(d => ({id:d.id, ...d.data()}));
      return filterFn ? rows.filter(filterFn) : rows;
    } catch(e) {
      console.warn(`Could not read ${name}:`, e.message);
      return window.FLOQRAccessNotice?.report(name, e) || [];
    }
  }

  async function getDocsByIdsSafe(name, ids = []) {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean))).slice(0, 250);
    const rows = [];
    for (const id of uniqueIds) {
      try {
        const snap = await db.collection(name).doc(id).get();
        if (snap.exists) rows.push({id:snap.id, ...snap.data()});
      } catch(e) {
        console.warn(`Could not read ${name}/${id}:`, e.message);
      }
    }
    return rows;
  }

  async function getParticipantCollectionSafe(name, uid, limit = 1000, fallbackIds = []) {
    try {
      const snap = await db.collection(name).where("participants", "array-contains", uid).limit(limit).get();
      return snap.docs.map(d => ({id:d.id, ...d.data()}));
    } catch(e) {
      console.warn(`Could not read participant ${name}:`, e.message);
      return fallbackIds.length ? getDocsByIdsSafe(name, fallbackIds) : [];
    }
  }

  function pairId(a, b) {
    return [a, b].filter(Boolean).sort().join("_");
  }

  function minglLogoForProfile(profile = cachedUserProfile || {}) {
    const gender = String(profile.gender || profile.sex || profile.genderIdentity || "").toLowerCase();
    if (gender.includes("female") || gender.includes("woman")) return "./images/mingl-pink-logo.png";
    if (gender.includes("male") || gender.includes("man")) return "./images/mingl-blue-logo.png";
    return "./images/mingl-chrome-logo.png";
  }

  function profileStateRegion(profile = {}) {
    return profile.state || profile.region || profile.province || profile.stateRegionProvince || profile.stateProvince || profile.regionProvince || "";
  }

  function profileLocationParts(profile = {}) {
    return [profile.city, profileStateRegion(profile), profile.country].filter(Boolean);
  }

  function publicProfileHaystack(profile) {
    return [
      profile.displayName,
      profile.username,
      profile.floqrHandle,
      profile.instagramHandle,
      profile.publicProfileBioOriginal || profile.publicProfileBioEnglish || profile.bio,
      ...(publicDatapointAllowed(profile, "location") ? profileLocationParts(profile) : []),
      ...(publicDatapointAllowed(profile, "gender") ? [profile.gender] : []),
      ...(publicDatapointAllowed(profile, "height") ? [profile.height] : []),
      ...(publicDatapointAllowed(profile, "events") ? [profile.nightlifeStyle, ...(profile.nightlifeInterests || [])] : []),
      ...(publicDatapointAllowed(profile, "meet") ? [profile.lookingToMeet] : []),
      ...(publicDatapointAllowed(profile, "music") ? (profile.musicInterests || profile.favoriteGenres || []) : []),
      ...(publicDatapointAllowed(profile, "travel") ? [
        ...(profile.priorTravels?.length ? profile.priorTravels : (profile.travelInterests || [])),
        ...(profile.futureTravelDestinations || [])
      ] : []),
      ...(publicDatapointAllowed(profile, "hobbies") ? (profile.hobbies || profile.generalHobbies || []) : []),
      ...(publicDatapointAllowed(profile, "food") ? (profile.foodChoices || []) : []),
      ...(publicDatapointAllowed(profile, "beverage") ? (profile.favoriteBeverages || []) : [])
    ].join(" ");
  }

  function normValue(value) {
    return normalizeSearchText(value).replace(/\s+/g, " ").trim();
  }

  function valueSet(value) {
    const items = Array.isArray(value) ? value : splitCSV(value);
    return new Set(items.map(normValue).filter(Boolean));
  }

  function setsOverlap(a, b) {
    for (const item of a) if (b.has(item)) return true;
    return false;
  }

  function valuesContextuallyOverlap(a, b) {
    const left = Array.from(valueSet(a));
    const right = Array.from(valueSet(b));
    return left.some(item => right.some(candidate => contextualSearchMatch(item, candidate) || contextualSearchMatch(candidate, item)));
  }

  function contextualValueEquals(a, b) {
    const left = normValue(a);
    const right = normValue(b);
    return !!left && !!right && (contextualSearchMatch(left, right) || contextualSearchMatch(right, left));
  }

  function normalizedServiceRole(value = "") {
    const role = String(value || "").toLowerCase();
    if (role.includes("promoter")) return "promoter";
    if (role.includes("dj")) return "dj";
    if (/hospitality|waitress|waiter|bottle|bartender/.test(role)) return "hospitality";
    if (/videographer|camera operator|cameraman|photographer|media ?creator/.test(role)) return "mediaCreator";
    return "";
  }

  function profileServiceRole(profile = {}) {
    return normalizedServiceRole(profile.publicProfileType || profile.serviceRole || profile.role || (profile.electedRoles || []).join(","));
  }

  function profileMatchScore(a = {}, b = {}) {
    const overlaps = PROFILE_DATAPOINTS.filter(point => publicDatapointAllowed(a, point.key) && publicDatapointAllowed(b, point.key))
      .filter(point => valuesContextuallyOverlap(point.get(a), point.get(b)) || contextualValueEquals(point.get(a), point.get(b)));
    let score = overlaps.length;
    const roleA = profileServiceRole(a);
    const roleB = profileServiceRole(b);
    if (roleA && roleB && roleA === roleB && publicDatapointAllowed(a, "serviceRole") && publicDatapointAllowed(b, "serviceRole")) score += 2;
    return score;
  }

  const PROFILE_DATAPOINTS = [
    {key:"gender", label:"Gender", get:p => p.gender},
    {key:"height", label:"Height", get:p => heightDisplay(p) || p.height},
    {key:"music", label:"Music", get:p => p.musicInterests || p.favoriteGenres},
    {key:"events", label:"Events", get:p => p.nightlifeInterests || p.nightlifeStyle},
    {key:"travel", label:"Travel", get:p => [
      ...(Array.isArray(p.priorTravels) && p.priorTravels.length ? p.priorTravels : (p.travelInterests || [])),
      ...(p.futureTravelDestinations || [])
    ]},
    {key:"hobbies", label:"Hobbies", get:p => p.hobbies || p.generalHobbies},
    {key:"food", label:"Food", get:p => p.foodChoices},
    {key:"beverage", label:"Beverages", get:p => p.favoriteBeverages},
    {key:"meet", label:"Meet", get:p => p.lookingToMeet},
    {key:"location", label:"Location", get:p => profileLocationParts(p)},
    {key:"serviceRole", label:"Service role", get:p => p.publicProfileType || p.serviceRole || p.role || (p.electedRoles || []).join(",")}
  ];

  function dataPointValues(value) {
    if (Array.isArray(value)) return value.filter(Boolean);
    return splitCSV(value).length ? splitCSV(value) : (value ? [String(value)] : []);
  }

  function publicMinglDatapoints(profile = {}) {
    if (Array.isArray(profile.publicMinglDatapoints)) return profile.publicMinglDatapoints;
    return PROFILE_DATAPOINTS.map(point => point.key).concat("media");
  }

  function publicDatapointAllowed(profile = {}, key = "") {
    return publicMinglDatapoints(profile).includes(key);
  }

  function profileSearchHaystack(profile = {}) {
    return [
      publicProfileHaystack(profile),
      ...PROFILE_DATAPOINTS.filter(point => publicDatapointAllowed(profile, point.key)).flatMap(point => dataPointValues(point.get(profile)))
    ].join(" ");
  }

  function queryIntentScore(query, profile = {}) {
    const tokens = searchTokens(query);
    if (!tokens.length) return 0;
    const haystack = searchFields(profileSearchHaystack(profile));
    return tokens.reduce((sum, token) => sum + (tokenMatchesSearchField(token, haystack) ? 1 : 0), 0);
  }

  function sharedDataPointLabels(a = {}, b = {}) {
    const labels = PROFILE_DATAPOINTS
      .filter(point => publicDatapointAllowed(a, point.key) && publicDatapointAllowed(b, point.key))
      .filter(point => valuesContextuallyOverlap(point.get(a), point.get(b)) || contextualValueEquals(point.get(a), point.get(b)))
      .map(point => point.label);
    const roleA = profileServiceRole(a);
    const roleB = profileServiceRole(b);
    if (roleA && roleB && roleA === roleB && publicDatapointAllowed(a, "serviceRole") && publicDatapointAllowed(b, "serviceRole") && !labels.includes("Service role")) {
      labels.push("Service role");
    }
    return labels;
  }

  function profileContactLine(profile = {}) {
    const floqr = floqrId().floqrHandleFromProfile?.(profile) || "";
    const instagram = floqrId().normalizeInstagramHandle?.(profile.instagramHandle || "") || "";
    return [floqr, instagram].filter(Boolean).map(value => `<small class="mingl-contact-handle">${esc(value)}</small>`).join("");
  }

  function isPublicMinglCandidate(profile = {}) {
    const visibility = String(profile.publicProfileVisibility || "").toLowerCase();
    return visibility === "public" && publicDatapointAllowed(profile, "media") && !!profileMinglPhoto(profile) && profileMatchScore(cachedUserProfile || {}, profile) >= 3;
  }

  function profileMinglPhoto(profile = {}) {
    const media = Array.isArray(profile.profileMediaSlots) ? profile.profileMediaSlots.find(x => x?.url && x.type !== "video") : null;
    return media?.url || profile.photoURL || profile.avatarUrl || "";
  }

  function connectionFor(uid) {
    const id = pairId(currentUser?.uid, uid);
    return minglConnections.find(x => x.id === id || x.connectionId === id);
  }

  function connectionStatusFor(uid) {
    const c = connectionFor(uid);
    if (!c) return {state:"none"};
    if (c.status === "mutual") return {state:"mutual", connection:c};
    if (c.requestedBy === currentUser?.uid) return {state:"sent", connection:c};
    return {state:"received", connection:c};
  }

  function minglRequestBody(targetProfile = {}, sharedLabels = [], nextStatus = "pending") {
    const actorName = cachedUserProfile?.displayName || currentUser?.displayName || currentUser?.email || "A FLOQR patron";
    const targetName = targetProfile.displayName || targetProfile.username || "a FLOQR patron";
    const action = nextStatus === "mutual" ? "accepted a Friend or Mingl Request with" : "sent a Friend or Mingl Request to";
    const location = profileLocationParts(cachedUserProfile || {}).join(", ");
    return [
      `${actorName} ${action} ${targetName}.`,
      sharedLabels.length ? `Matched on shared interests (${sharedLabels.length} areas).` : "Shared interests were matched by the Mingl algorithm.",
      "Both patrons must approve before full Mingl Chat opens."
    ].filter(Boolean).join("\n");
  }

  async function recordMinglRequest({connectionId, targetUid, targetProfile, nextStatus, sharedLabels}) {
    const now = firebase.firestore.FieldValue.serverTimestamp();
    const body = minglRequestBody(targetProfile, sharedLabels, nextStatus);
    const base = {
      title:"Friend or Mingl Request",
      subject:"Friend or Mingl Request",
      body,
      connectionId,
      requesterUid:currentUser.uid,
      requesterEmail:currentUser.email || "",
      requesterName:cachedUserProfile?.displayName || currentUser.displayName || currentUser.email || "Patron",
      targetUid,
      targetName:targetProfile.displayName || targetProfile.username || "Mingl Member",
      sharedDatapoints:sharedLabels,
      requesterLocation:profileLocationParts(cachedUserProfile || {}).join(", "),
      status:nextStatus,
      link:"./patron-portal.html?tab=inbox",
      minglLink:"./mingl-chat.html",
      read:false,
      createdAt:now
    };
    const writes = [
      db.collection("inboxNotifications").add({recipientUid:targetUid, recipientEmail:targetProfile.email || "", type:"minglRequest", ...base}),
      db.collection("inboxNotifications").add({recipientUid:currentUser.uid, recipientEmail:currentUser.email || "", type:"minglRequestReceipt", ...base}),
      db.collection("messages").add({messageType:"mingl_request", senderUid:currentUser.uid, senderEmail:currentUser.email || "", senderName:base.requesterName, recipientUid:targetUid, recipientEmail:targetProfile.email || "", ...base}),
      db.collection("minglAudit").add({type:"mingl_request", actorUid:currentUser.uid, participants:[currentUser.uid, targetUid], ...base})
    ];
    await Promise.allSettled(writes);
  }

  function joinList(value) {
    return Array.isArray(value) ? value.slice(0, 4).join(", ") : String(value || "");
  }

  function currentProfileLocale() {
    return {
      country: byId("profileCountry")?.value || cachedUserProfile?.country || "",
      ...profileLocaleHint
    };
  }

  function countryUsesFeetInches(country = "") {
    return !!(window.FLOQRProfileLocale?.usesFeetInches?.({country}) ?? ["us", "usa", "u.s", "u.s.", "united states"].includes(String(country || "").trim().toLowerCase()));
  }

  function preferredHeightUnit(country = "") {
    return window.FLOQRProfileLocale?.preferredHeightUnit?.({country, ...profileLocaleHint}) || (countryUsesFeetInches(country) ? "ft" : "m");
  }

  function applyProfileHeightUnit(opts = {}) {
    profileHeightCtl?.setLocale?.(currentProfileLocale(), opts);
    profilePickupCtl?.paintPostal?.();
  }

  function heightDisplay(profile = {}) {
    return window.FLOQRProfileLocale?.heightDisplay?.(profile) || String(profile.height || "").trim();
  }

  function portalChatUrl(roomId = "") {
    const params = new URLSearchParams({ from: "mingl" });
    if (roomId) params.set("room", roomId);
    return `./mingl-chat.html?${params.toString()}`;
  }

  function featureServiceAllows(featureKey) {
    const fs = window.FLOQRFeatureServices;
    return !fs || fs.canAccess(featureKey);
  }

  async function showShoutoutLanding() {
    const g = window.FLOQRFeatureGates;
    if (g && !g.patronMayUse("shoutOut", currentUser, cachedUserProfile)) {
      setStatus(L("pa.shoutoutIsCurrentlyDisabledForPatrons", "ShoutOut is currently disabled for patrons."));
      return;
    }
    const draft = readReuseShoutoutDraft();
    if (draft?.locationId) {
      try {
        await selectLocationForShoutOut(draft.locationId);
        return;
      } catch (err) {
        console.warn("reuse location select failed", err?.message || err);
      }
    }
    shoutoutTemplateVenueIds = null;
    const trail = beginNewShoutoutTrail("shoutout_button");
    logShoutoutPageCall("shoutoutButton", { force: true, sourcePage: "categoryPage", source: "search-tile" });
    /* Standardized feature landing (GPS + top 4 + ShoutOut facts) — not FloqR listing. */
    const href = window.FLOQRNav?.shoutoutHome
      ? window.FLOQRNav.shoutoutHome({from: "search", shoutoutTrailId: trail.correlationId})
      : `./shoutout-search.html?from=search&shoutoutTrailId=${encodeURIComponent(trail.correlationId)}`;
    location.assign(href);
  }

  function normalizeTemplateQuery(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  function exclusiveTemplateForQuery(query) {
    const q = normalizeTemplateQuery(query);
    if (q.length < 4) return null;
    const matcher = window.FLOQRTemplateMatch;
    return Object.values(window.SHOUTOUT_TEMPLATES || {}).find(template => {
      if (!Array.isArray(template.venueIds) || !template.venueIds.length) return false;
      if (String(template.status || "active") !== "active") return false;
      const phrases = [template.name, ...(template.searchAliases || [])].map(normalizeTemplateQuery).filter(p => p.length >= 4);
      return phrases.some(phrase => matcher ? matcher.phraseMatches(q, phrase) : q.includes(phrase));
    }) || null;
  }

  async function startTemplateShoutout(templateOrId) {
    const template = typeof templateOrId === "string" ? window.SHOUTOUT_TEMPLATES?.[templateOrId] : templateOrId;
    if (!template?.venueIds?.length) {
      if (template?.name && template.seasonal === true) pendingTemplateQuery = template.name;
      showShoutoutLanding();
      return;
    }
    const g = window.FLOQRFeatureGates;
    if (g && !g.patronMayUse("shoutOut", currentUser, cachedUserProfile)) {
      setStatus(L("pa.shoutoutIsCurrentlyDisabledForPatrons", "ShoutOut is currently disabled for patrons."));
      return;
    }
    pendingTemplateQuery = template.name || "";
    const venueIds = template.venueIds.map(id => String(id).toLowerCase());
    await Promise.all(venueIds.map(id => loadLocationById(id).catch(() => null)));
    if (venueIds.length === 1) {
      shoutoutTemplateVenueIds = null;
      showAdSplash("shoutout", () => selectLocationForShoutOut(venueIds[0]).catch(err => setStatus(err?.message || String(err))));
      return;
    }
    shoutoutTemplateVenueIds = new Set(venueIds);
    openCategory("shoutout");
  }
  window.startTemplateShoutout = startTemplateShoutout;

  function readReuseShoutoutDraft() {
    try {
      const raw = sessionStorage.getItem("FLOQR_REUSE_SHOUTOUT");
      if (!raw) return null;
      const draft = JSON.parse(raw);
      if (!draft || typeof draft !== "object") return null;
      if (draft.createdAt && Date.now() - Number(draft.createdAt) > 2 * 60 * 60 * 1000) {
        sessionStorage.removeItem("FLOQR_REUSE_SHOUTOUT");
        return null;
      }
      return draft;
    } catch (_e) {
      return null;
    }
  }

  function applyReuseShoutoutDraft(options = {}) {
    const draft = readReuseShoutoutDraft();
    if (!draft) return false;
    if (options.clear !== false) {
      try { sessionStorage.removeItem("FLOQR_REUSE_SHOUTOUT"); } catch (_e) {}
    }
    if (draft.template) selectedTemplate = draft.template;
    if (draft.screenFormatId) selectedScreenFormatId = draft.screenFormatId;
    const pastTemplate = String(draft.template || "");
    const pastIsJersey = isSoccerJerseyTemplate(pastTemplate)
      || /^(soccer|nba|nfl)/i.test(pastTemplate)
      || ["soccer", "nba", "nfl"].includes(String(draft.sport || "").toLowerCase());
    if (pastIsJersey) {
      const pastNflDual = isNflDualJerseyTemplate(pastTemplate)
        || !!draft.nflDualLayout
        || String(draft.sport || "").toLowerCase() === "nfl";
      if (byId("soccerNameSource")) {
        byId("soccerNameSource").value = draft.soccerNameSource || "manual";
      }
      if (byId("soccerManualName")) {
        byId("soccerManualName").value = String(
          draft.jerseyPatronName || draft.jerseyName || (pastNflDual ? "" : draft.mainText) || ""
        ).trim();
      }
      if (byId("soccerJerseyNumber")) {
        byId("soccerJerseyNumber").value = String(draft.jerseyNumber || draft.subText || "").trim();
      }
      if (byId("soccerTeamId") && draft.jerseyTeamId) {
        byId("soccerTeamId").value = String(draft.jerseyTeamId || "");
      }
      if (byId("jerseyColorway") && draft.jerseyColorway) {
        populateJerseyColorwaySelect(String(draft.jerseyColorway || ""));
      }
      if (byId("jerseyState") && (draft.jerseyTeamLabel || draft.jerseyPlateLabel)) {
        byId("jerseyState").value = String(draft.jerseyTeamLabel || draft.jerseyPlateLabel || "").trim();
        byId("jerseyState").dataset.ready = "1";
      }
      if (byId("includeAttribution")) {
        byId("includeAttribution").checked = !!(draft.includeAttribution && (draft.attribution || draft.attributionChoice));
      }
      if (pastNflDual && byId("mainText") && draft.mainText) {
        byId("mainText").value = fitTemplateText(draft.mainText || "", "main");
      }
      if (typeof syncSoccerJerseyFields === "function") syncSoccerJerseyFields();
      if (typeof syncAttribution === "function") syncAttribution();
      if (pastNflDual && byId("mainText") && draft.mainText) {
        byId("mainText").value = fitTemplateText(draft.mainText || "", "main");
      }
    } else {
      const mainInput = byId("mainText");
      if (mainInput && draft.mainText) mainInput.value = fitTemplateText(draft.mainText || "", "main");
      if (byId("subText") && draft.subText != null) byId("subText").value = fitTemplateText(draft.subText || "", "sub");
      if (byId("includeAttribution")) byId("includeAttribution").checked = !!draft.includeAttribution || !!draft.attribution || !!draft.subText;
      if (typeof syncAttribution === "function") syncAttribution();
    }
    if (draft.mediaUrl && byId("mediaUrl")) byId("mediaUrl").value = draft.mediaUrl;
    if (draft.mediaUrl && byId("shoutoutMediaUrl")) byId("shoutoutMediaUrl").value = draft.mediaUrl;
    if (draft.mediaType && byId("shoutoutMediaType")) byId("shoutoutMediaType").value = draft.mediaType;
    if (typeof updatePreview === "function") updatePreview();
    return true;
  }

  async function showMinglLanding() {
    if (!currentUser) {
      setStatus(L("pa.pleaseSignInBeforeUsingMingl", "Please sign in before using Mingl."));
      showPage("landingPage");
      return;
    }
    if (!featureServiceAllows("mingl")) {
      setStatus(window.FLOQRFeatureServices?.unavailableMessage?.() || L("pa.thisFeatureIsnTAvailableOn", "This feature isn't available on your account yet."));
      showPage("categoryPage");
      return;
    }
    const profile = await getUserProfile();
    const logo = byId("minglLandingLogo");
    if (logo) logo.src = minglLogoForProfile(profile || {});
    updateMinglGrammarControls();
    showPage("minglLandingPage");
    await loadMingl();
  }

  window.showShoutoutLanding = showShoutoutLanding;
  window.showMinglLanding = showMinglLanding;

  function focusMinglPeopleSearch() {
    const search = byId("minglSearch");
    search?.scrollIntoView({behavior:"smooth", block:"center"});
    setTimeout(() => search?.focus(), 180);
  }

  function openMinglChatShortcut() {
    window.location.href = portalChatUrl();
  }

  async function loadMingl() {
    if (!currentUser) return;
    const blocks = window.FLOQRBlocks?.loadActiveBlocks
      ? await window.FLOQRBlocks.loadActiveBlocks(db, currentUser.uid)
      : [];
    const blocked = window.FLOQRBlocks?.blockedUidSet
      ? window.FLOQRBlocks.blockedUidSet(blocks, currentUser.uid)
      : new Set();
    const people = await (window.FLOQRPeople?.listSafe("public") || Promise.resolve([]));
    const users = people.filter(x => {
      const uid = x.uid || x.id;
      return uid !== currentUser.uid && !blocked.has(uid) && isPublicMinglCandidate(x);
    });
    const fallbackConnectionIds = users.map(profile => pairId(currentUser.uid, profile.uid || profile.id));
    const connections = await getParticipantCollectionSafe("minglConnections", currentUser.uid, 1000, fallbackConnectionIds);
    minglCandidates = users;
    minglConnections = connections.filter(conn => {
      const other = (conn.participants || []).find(uid => uid !== currentUser.uid);
      return !other || !blocked.has(other);
    });
    renderMinglSelfCard();
    renderMinglPeople();
    renderMinglChats();
    renderMinglRequests();
  }

  function renderProfileDatapoints(profile = {}, prefix = "profile") {
    return `<div class="profile-datapoint-grid">${PROFILE_DATAPOINTS.filter(point => publicDatapointAllowed(profile, point.key)).map((point, index) => {
      const values = dataPointValues(point.get(profile));
      if (!values.length) return "";
      const id = `${prefix}-${point.key}-${index}`;
      return `<details class="profile-datapoint">
        <summary>${esc(L(`pa.datapoint.${point.key}`, point.label))}</summary>
        <div>${values.map(value => `<span>${esc(value)}</span>`).join("")}</div>
      </details>`;
    }).join("")}</div>`;
  }

  function setupDatapointPopouts(root = document) {
    root.querySelectorAll(".profile-datapoint").forEach(detail => {
      if (detail.dataset.bound === "1") return;
      detail.dataset.bound = "1";
      detail.addEventListener("toggle", () => {
        if (!detail.open) return;
        document.querySelectorAll(".profile-datapoint[open]").forEach(other => {
          if (other !== detail) other.removeAttribute("open");
        });
      });
    });
  }

  function renderMinglSelfCard() {
    const wrap = byId("minglSelfCard");
    if (!wrap || !currentUser) return;
    const profile = cachedUserProfile || {};
    const photo = profileMinglPhoto(profile) || currentUser.photoURL || "";
    wrap.innerHTML = `
      <div class="mingl-self-photo">${photo ? `<img src="${esc(photo)}" alt="${esc(profile.displayName || L("pa.yourProfileAlt", "Your profile"))}">` : `<span>${esc((profile.displayName || currentUser.displayName || "M").slice(0,1).toUpperCase())}</span>`}</div>
      <div>
        <p class="eyebrow">${esc(L("pa.minglProfile", "Mingl Profile"))}</p>
        <h3>${esc(profile.displayName || currentUser.displayName || currentUser.email || L("pa.yourProfile", "Your Profile"))}</h3>
        ${profileContactLine(profile) ? `<div class="mingl-contact-row">${profileContactLine(profile)}</div>` : ""}
        ${renderProfileDatapoints(profile, "self")}
      </div>`;
    setupDatapointPopouts(wrap);
  }

  async function renderMinglPeople() {
    const grid = byId("minglPeopleGrid");
    if (!grid) return;
    const query = byId("minglSearch")?.value || "";
    const usedFloqrSearch = !!(query && window.floqrSearch && window.FLOQRAISearch);
    const searchedProfiles = usedFloqrSearch
      ? (await window.floqrSearch(query, {
          records:window.FLOQRAISearch.profilesToRecords(minglCandidates),
          db,
          currentUser,
          profile:cachedUserProfile,
          role:"patron",
          source:"mingl"
        })).map(record => record.data).filter(Boolean)
      : minglCandidates;
    const matches = searchedProfiles
      .map(profile => ({
        profile,
        sharedScore: profileMatchScore(cachedUserProfile || {}, profile),
        intentScore: queryIntentScore(query, profile)
      }))
      .filter(item => !query || usedFloqrSearch || item.intentScore > 0 || contextualSearchMatch(query, publicProfileHaystack(item.profile)))
      .sort((a,b) => (b.intentScore + b.sharedScore) - (a.intentScore + a.sharedScore))
      .slice(0, 40);
    grid.innerHTML = matches.length ? "" : `<div class="empty">${esc(tt("page.minglLanding.emptySearch", null, "No public Mingl profiles matched that search yet. Try interests like fast cars, Latin events, Afro House, travel, food, city, or hobbies."))}</div>`;
    matches.forEach(({profile, sharedScore, intentScore}, index) => {
      const uid = profile.uid || profile.id;
      const status = connectionStatusFor(uid);
      const photoUrl = profileMinglPhoto(profile);
      const card = document.createElement("div");
      card.className = "mingl-person-card";
      const buttonText = status.state === "mutual"
        ? tt("page.minglLanding.openChat", null, "Open Mingl Chat")
        : status.state === "sent"
          ? tt("page.minglLanding.requestSent", null, "Mingl Request Sent")
          : status.state === "received"
            ? tt("page.minglLanding.minglBack", null, "Mingl Back")
            : tt("page.minglLanding.letsMingl", null, "Let's Mingl");
      const matchMeta = tt("page.minglLanding.sharedMatches", {n: sharedScore}, `${sharedScore} shared profile matches`)
        + (query ? ` - ${tt("page.minglLanding.searchSignals", {n: intentScore}, `${intentScore} search signals`)}` : "");
      const memberFallback = tt("page.minglLanding.member", null, "Mingl Member");
      const sharedLabels = sharedDataPointLabels(cachedUserProfile || {}, profile).slice(0, 5);
      const isMutual = status.state === "mutual";
      const matchReasonOnly = !isMutual;
      const matchReasonText = sharedLabels.length > 1
        ? L("mingl.matchReasonCount", "Matched on {n} shared interest areas", {n: sharedLabels.length})
        : L("mingl.matchReason", "Matched on shared interests");
      card.innerHTML = `
        <div class="mingl-person-photo">${photoUrl ? `<img src="${esc(photoUrl)}" alt="${esc(profile.displayName || L("pa.minglProfileAlt", "Mingl profile"))}">` : `<span>${esc((profile.displayName || profile.username || "M").slice(0,1).toUpperCase())}</span>`}</div>
        <div>
          <h3>${esc(profile.displayName || profile.username || memberFallback)}</h3>
          ${profileContactLine(profile) ? `<div class="mingl-contact-row">${profileContactLine(profile)}</div>` : ""}
          <small>${esc(matchMeta)}</small>
          ${matchReasonOnly
            ? (sharedLabels.length ? `<div class="mingl-shared-row mingl-match-reason-only"><span>${esc(matchReasonText)}</span></div>` : "")
            : (sharedLabels.length ? `<div class="mingl-shared-row">${sharedLabels.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : "")}
          ${matchReasonOnly ? "" : `<div class="mingl-nested-datapoints">${renderProfileDatapoints(profile, `match-${esc(uid)}`)}</div>`}
          <button class="primary" type="button" ${status.state === "sent" ? "disabled" : ""}>${esc(buttonText)}</button>
        </div>`;
      card.querySelector("button").addEventListener("click", () => handleMinglAction(profile));
      grid.appendChild(card);
      if ((index + 1) % 4 === 0) {
        const ad = window.FLOQRAdCampaigns
          ? window.FLOQRAdCampaigns.pickCampaign?.("mingl", cachedUserProfile || {})
          : localizedAdContent(AD_CONTENT.mingl ? "mingl" : "default");
        if (ad) {
          const adCard = document.createElement("div");
          adCard.className = "mingl-person-ad-card";
          const href = safeAdHref(ad.sourceUrl);
          const mediaHtml = ad.creativeType === "video" && ad.videoUrl
            ? `<video src="${esc(ad.videoUrl)}" muted autoplay loop playsinline></video>`
            : (ad.image ? `<img src="${esc(ad.image)}" alt="${esc(ad.title || L("pa.sponsored", "Sponsored"))}">` : `<span>${esc(L("pa.adShort", "Ad"))}</span>`);
          adCard.innerHTML = `
            <div class="mingl-person-photo">${mediaHtml}</div>
            <div>
              <span class="ad-badge">${esc(ad.badge || L("pa.sponsored", "Sponsored"))}</span>
              <h3>${esc(ad.title || L("pa.sponsored", "Sponsored"))}</h3>
              <p>${esc(ad.body || "")}</p>
              ${href ? `<a class="button-link" href="${esc(href)}" target="_blank" rel="sponsored noopener">${esc(ad.callToAction || L("ad.splash.learnMore", "Learn more"))}</a>` : `<small>${esc(ad.callToAction || L("ad.splash.learnMore", "Learn more"))}</small>`}
            </div>`;
          grid.appendChild(adCard);
          window.FLOQRAdTracking?.impression?.(ad, "mingl");
          window.FLOQRAdTracking?.bindClick?.(adCard.querySelector("a"), ad, "mingl");
        }
      }
    });
    setupDatapointPopouts(grid);
  }

  async function handleMinglAction(profile) {
    const targetUid = profile.uid || profile.id;
    if (window.FLOQRBlocks?.isBlockedPair) {
      const blocked = await window.FLOQRBlocks.isBlockedPair(db, currentUser.uid, targetUid);
      if (blocked) {
        setStatus(L("pa.unminglIsActiveWithThisPatron", "UnMingl is active with this patron. Unblock them in Patron Portal → Manage Mingl Friends first."));
        return;
      }
    }
    const status = connectionStatusFor(targetUid);
    if (status.state === "mutual") {
      openMinglChat(status.connection);
      return;
    }
    return (window.FLOQRActionFeedback?.run || ((messages, action) => action()))({
      starting: status.state === "received" ? L("pa.openingMinglChat", "Opening Mingl Chat...") : L("pa.sendingLetSMinglRequest", "Sending Let's Mingl request..."),
      wait: status.state === "received" ? L("pa.weAreConfirmingTheMutualMingl", "We are confirming the mutual Mingl approval.") : L("pa.weAreSendingYourFriendOr", "We are sending your Friend or Mingl Request."),
      success: status.state === "received" ? L("pa.minglApproved", "Mingl approved") : L("pa.letSMinglRequestSent", "Let's Mingl request sent"),
      redirecting: status.state === "received" ? L("pa.bothPatronsApprovedOpeningMinglChat", "Both patrons approved. Opening Mingl Chat.") : L("pa.friendOrMinglRequestSentReturning", "Friend or Mingl Request sent, returning to Mingl."),
      returnTo:"Mingl"
    }, async () => {
    const id = pairId(currentUser.uid, targetUid);
    const connectionRef = db.collection("minglConnections").doc(id);
    const sharedLabels = sharedDataPointLabels(cachedUserProfile || {}, profile).slice(0, 8);
    const summary = {
      [currentUser.uid]: {
        displayName: cachedUserProfile?.displayName || currentUser.displayName || currentUser.email || "Patron",
        photoURL: currentUser.photoURL || cachedUserProfile?.photoURL || ""
      },
      [targetUid]: {
        displayName: profile.displayName || profile.username || "Mingl Member",
        photoURL: profile.photoURL || ""
      }
    };
    const nextStatus = status.state === "received" ? "mutual" : "pending";
    const existing = status.connection || {};
    // Preserve existing participant order so Firestore rules / merges stay stable.
    const participants = Array.isArray(existing.participants) && existing.participants.length === 2
      ? existing.participants.slice()
      : [currentUser.uid, targetUid];
    if (!participants.includes(currentUser.uid)) participants[0] = currentUser.uid;
    if (!participants.includes(targetUid)) participants[1] = targetUid;
    const payload = {
      connectionId:id,
      participants,
      requestedBy: status.state === "received" ? (existing.requestedBy || targetUid) : currentUser.uid,
      requestedTo: status.state === "received" ? (existing.requestedTo || currentUser.uid) : targetUid,
      status: nextStatus,
      userSummaries: {...(existing.userSummaries || {}), ...summary},
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    if (status.state === "received" || status.state === "sent") {
      await connectionRef.set(payload, {merge:true});
    } else {
      await connectionRef.set({
        ...payload,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    }
    await recordMinglRequest({connectionId:id, targetUid, targetProfile:profile, nextStatus, sharedLabels});
    if (nextStatus === "mutual") {
      const roomId = await ensureMinglChatRoom(id, participants, summary);
      await addMinglSystemMessage(roomId, id, participants, minglRequestBody(profile, sharedLabels, "mutual"));
    }
    setStatus(nextStatus === "mutual" ? L("pa.youBothMingledBackChatIs", "You both Mingled back. Chat is now open.") : L("pa.minglRequestSent", "Mingl request sent."));
    await loadMingl();
    });
  }

  async function denyMinglRequest(connection, profile = {}) {
    const connectionId = connection?.connectionId || connection?.id;
    if (!currentUser || !connectionId) return;
    return (window.FLOQRActionFeedback?.run || ((messages, action) => action()))({
      starting:L("pa.decliningMinglRequest", "Declining Mingl request…"),
      wait:L("pa.floqrIsUpdatingThisFriendOr", "FLOQR is updating this Friend or Mingl Request."),
      success:L("pa.minglRequestDeclined", "Mingl request declined"),
      redirecting:L("pa.theRequestStatusHasBeenUpdated", "The request status has been updated."),
      returnTo:"Mingl"
    }, async () => {
      const ref = db.collection("minglConnections").doc(connectionId);
      await ref.set({
        status:"denied",
        deniedByUid:currentUser.uid,
        deniedAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      const otherUid = (connection.participants || []).find(uid => uid !== currentUser.uid) || connection.requestedBy || "";
      if (otherUid) {
        await db.collection("inboxNotifications").add({
          type:"minglRequestDenied",
          title:"Friend or Mingl Request Update",
          subject:"Friend or Mingl Request Update",
          body:`${cachedUserProfile?.displayName || currentUser.displayName || "A FLOQR patron"} declined the Friend or Mingl Request.`,
          recipientUid:otherUid,
          createdByUid:currentUser.uid,
          connectionId,
          read:false,
          createdAt:firebase.firestore.FieldValue.serverTimestamp()
        });
      }
      await db.collection("minglAudit").add({
        type:"mingl_request_denied",
        actorUid:currentUser.uid,
        participants:connection.participants || [currentUser.uid, otherUid].filter(Boolean),
        connectionId,
        targetName:profile.displayName || profile.username || "Mingl Member",
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
      await loadMingl();
    });
  }

  async function ensureMinglChatRoom(connectionId, participants, summaries) {
    const roomId = `mingl_${connectionId}`;
    await db.collection("chatRooms").doc(roomId).set({
      id: roomId,
      type: "mingl",
      title: "Mingl Chat",
      connectionId,
      participants,
      userSummaries: summaries || {},
      lastMessage: "",
      unreadCounts: {},
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    return roomId;
  }

  async function addMinglSystemMessage(roomId, connectionId, participants, body) {
    try {
      await db.collection("chatMessages").add({
        roomId,
        roomType:"mingl",
        messageType:"system",
        connectionId,
        participants,
        senderUid:"system",
        senderName:"System Message",
        body,
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch(e) {
      console.warn("Could not write Mingl system message:", e.message);
    }
  }

  async function renderMinglChats() {
    const list = byId("minglChatList");
    if (!list || !currentUser) return;
    const fallbackRoomIds = minglConnections
      .filter(connection => connection.status === "mutual")
      .map(connection => `mingl_${connection.connectionId || connection.id}`)
      .filter(Boolean);
    const rooms = (await getParticipantCollectionSafe("chatRooms", currentUser.uid, 1000, fallbackRoomIds)).filter(x => x.type === "mingl");
    list.innerHTML = rooms.length ? "" : `<p class='sub'>${esc(L("pa.noMinglChatsYet", "No Mingl chats yet. Send a Mingl request and wait for them to Mingl back."))}</p>`;
    rooms.forEach(room => {
      const otherUid = (room.participants || []).find(uid => uid !== currentUser.uid);
      const other = room.userSummaries?.[otherUid] || {};
      const item = document.createElement("button");
      item.type = "button";
      item.className = "mingl-chat-item";
      item.innerHTML = `<strong>${esc(other.displayName || room.title || L("pa.minglChat", "Mingl Chat"))}</strong><span>${esc(room.lastMessage || L("pa.openChat", "Open chat"))}</span>`;
      item.addEventListener("click", () => openMinglChat(room));
      list.appendChild(item);
    });
  }

  function renderMinglRequests() {
    const wrap = byId("minglRequestsList");
    if (!wrap || !currentUser) return;
    const rows = minglConnections
      .filter(connection => ["pending","sent","received"].includes(String(connection.status || "pending").toLowerCase()))
      .sort((a,b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
    const sentRows = rows.filter(connection => connectionStatusFor((connection.participants || []).find(uid => uid !== currentUser.uid) || connection.requestedTo || connection.requestedBy || "").state === "sent");
    const receivedRows = rows.filter(connection => connectionStatusFor((connection.participants || []).find(uid => uid !== currentUser.uid) || connection.requestedTo || connection.requestedBy || "").state === "received");
    const statusBtn = byId("minglRequestStatusBtn");
    if (statusBtn) statusBtn.textContent = `(${sentRows.length}/${receivedRows.length})`;
    renderMinglRequestStatusPopout(sentRows, receivedRows);
    wrap.innerHTML = rows.length ? "" : `<p class='sub'>${esc(tt("page.minglLanding.noRequests", null, "No pending Mingl requests."))}</p>`;
    const sections = [
      {
        title: tt("page.minglLanding.sectionSent", null, "Sent Mingl/Friend Request"),
        rows: sentRows,
        empty: tt("page.minglLanding.emptySent", null, "No sent requests waiting for a Mingl back.")
      },
      {
        title: tt("page.minglLanding.sectionReceived", null, "Received Mingl/Friend Request"),
        rows: receivedRows,
        empty: tt("page.minglLanding.emptyReceived", null, "No received requests waiting on you.")
      }
    ];
    sections.forEach(section => {
      if (!section.rows.length) return;
      const heading = document.createElement("h3");
      heading.className = "mingl-request-section-title";
      heading.textContent = section.title;
      wrap.appendChild(heading);
      section.rows.forEach(connection => renderMinglRequestItem(wrap, connection));
    });
    if (!sentRows.length && !receivedRows.length && rows.length) rows.forEach(connection => renderMinglRequestItem(wrap, connection));
  }

  function renderMinglRequestItem(wrap, connection) {
      const otherUid = (connection.participants || []).find(uid => uid !== currentUser.uid) || connection.requestedTo || connection.requestedBy || "";
      const profile = minglCandidates.find(x => (x.uid || x.id) === otherUid) || connection.userSummaries?.[otherUid] || {};
      const state = connectionStatusFor(otherUid).state;
      const item = document.createElement("div");
      item.className = "queue-item mingl-request-item";
      const memberFallback = tt("page.minglLanding.member", null, "Mingl Member");
      const label = state === "received"
        ? tt("page.minglLanding.receivedLabel", null, "Received request")
        : state === "sent"
          ? tt("page.minglLanding.sentLabel", null, "Sent request")
          : tt("page.minglLanding.pendingLabel", null, "Pending request");
      const detail = state === "received"
        ? tt("page.minglLanding.receivedDetail", null, "This patron wants to Mingl with you. Tap Mingl Back to approve.")
        : state === "sent"
          ? tt("page.minglLanding.sentDetail", null, "Waiting for this patron to Mingl back.")
          : tt("page.minglLanding.pendingDetail", null, "Friend or Mingl Request is pending.");
      const action = state === "received"
        ? `<button class="primary" data-mingl-action="accept" type="button">${esc(tt("page.minglLanding.accept", null, "Accept Mingl"))}</button><button data-mingl-action="deny" type="button">${esc(tt("page.minglLanding.deny", null, "Deny"))}</button>`
        : state === "mutual" ? `<button class="primary" data-mingl-action="open" type="button">${esc(tt("page.minglLanding.openChat", null, "Open Mingl Chat"))}</button>` : "";
      const shared = (connection.sharedDatapoints || []).slice(0,4).filter(Boolean);
      const sharedPrefix = tt("page.minglLanding.sharedPrefix", null, "Shared:");
      item.innerHTML = `<div class="mingl-request-copy">
        <strong>${esc(profile.displayName || profile.username || memberFallback)}</strong>
        <span>${esc(label)}</span>
        <small>${esc(detail)}</small>
        ${shared.length ? `<small class="mingl-request-shared">${esc(sharedPrefix)} ${esc(shared.join(", "))}</small>` : ""}
      </div>
      ${action ? `<div class="mingl-request-actions">${action}</div>` : ""}`;
      item.querySelector("[data-mingl-action='accept']")?.addEventListener("click", () => handleMinglAction({...profile, uid:otherUid}));
      item.querySelector("[data-mingl-action='deny']")?.addEventListener("click", () => denyMinglRequest(connection, profile));
      item.querySelector("[data-mingl-action='open']")?.addEventListener("click", () => openMinglChat(connection));
      wrap.appendChild(item);
  }

  function renderMinglRequestStatusPopout(sentRows = [], receivedRows = []) {
    const popout = byId("minglRequestStatusPopout");
    if (!popout) return;
    const itemName = connection => {
      const otherUid = (connection.participants || []).find(uid => uid !== currentUser.uid) || connection.requestedTo || connection.requestedBy || "";
      const profile = minglCandidates.find(x => (x.uid || x.id) === otherUid) || connection.userSummaries?.[otherUid] || {};
      return profile.displayName || profile.username || tt("page.minglLanding.member", null, "Mingl Member");
    };
    const noneLabel = esc(tt("page.minglLanding.none", null, "None"));
    const sentWaiting = esc(tt("page.minglLanding.statusSentWaiting", null, "waiting for Mingl back."));
    const receivedWaiting = esc(tt("page.minglLanding.statusReceivedWaiting", null, "waiting for you."));
    popout.innerHTML = `<div class="mingl-request-status-grid">
      <section><strong>${esc(tt("page.minglLanding.sectionSent", null, "Sent Mingl/Friend Request"))}</strong><p>${sentRows.length} ${sentWaiting}</p>${sentRows.slice(0,5).map(row => `<span>${esc(itemName(row))}</span>`).join("") || `<span>${noneLabel}</span>`}</section>
      <section><strong>${esc(tt("page.minglLanding.sectionReceived", null, "Received Mingl/Friend Request"))}</strong><p>${receivedRows.length} ${receivedWaiting}</p>${receivedRows.slice(0,5).map(row => `<span>${esc(itemName(row))}</span>`).join("") || `<span>${noneLabel}</span>`}</section>
    </div>`;
  }

  function minglLanguageSettings() {
    const settings = cachedUserProfile?.languageSettings || {};
    return {
      aiGrammarEnabled: settings.aiGrammarEnabled === true,
      correctionMode: settings.correctionMode || "approvalRequired",
      highlightSpellingErrors: settings.highlightSpellingErrors !== false,
      highlightGrammarSuggestions: settings.highlightGrammarSuggestions !== false,
      preferredLanguage: settings.preferredLanguage || "auto",
      tonePreference: settings.tonePreference || "keepTone"
    };
  }

  function updateMinglGrammarControls() {
    const settings = minglLanguageSettings();
    const button = byId("improveMinglMessageBtn");
    const hint = byId("minglGrammarHint");
    if (button) button.classList.toggle("hidden", !settings.aiGrammarEnabled);
    if (hint && !settings.aiGrammarEnabled) {
      hint.textContent = L("pa.enableGrammarHelpInMyProfile", "Enable grammar help in My Profile and Settings > Language Settings.");
      hint.classList.add("hidden");
    }
  }

  function highlightMinglDraft() {
    const input = byId("minglMessageInput");
    const hint = byId("minglGrammarHint");
    if (!input) return;
    const settings = minglLanguageSettings();
    input.classList.remove("grammar-spelling-warning", "grammar-grammar-warning");
    if (!settings.aiGrammarEnabled || !window.FLOQRGrammar?.localDetectPossibleTypos) {
      if (hint) hint.classList.add("hidden");
      return;
    }
    const issues = window.FLOQRGrammar.localDetectPossibleTypos(input.value || "", settings.preferredLanguage);
    const hasSpelling = issues.some(issue => issue.type === "spelling");
    const hasGrammar = issues.some(issue => issue.type === "grammar");
    input.classList.toggle("grammar-spelling-warning", settings.highlightSpellingErrors && hasSpelling);
    input.classList.toggle("grammar-grammar-warning", settings.highlightGrammarSuggestions && hasGrammar);
    if (hint) {
      hint.textContent = issues.length ? L("pa.possibleTypoOrGrammarIssueFound", "Possible typo or grammar issue found. Tap Fix Grammar to review a suggestion.") : "";
      hint.classList.toggle("hidden", !issues.length);
    }
  }

  function appendMinglBubble(message = {}) {
    const wrap = byId("minglMessages");
    if (!wrap) return null;
    wrap.querySelector(".mingl-empty-state")?.remove();
    const bubble = document.createElement("div");
    bubble.className = `mingl-message ${message.mine ? "mine" : ""} ${message.system ? "system" : ""} ${message.pending ? "pending" : ""}`.trim();
    if (message.id) bubble.dataset.messageId = message.id;
    const label = message.system ? L("pa.systemMessage", "System Message") : (message.mine ? "" : (message.senderName || L("pa.member", "Member")));
    bubble.innerHTML = `${label ? `<strong>${esc(label)}</strong>` : ""}<p>${esc(message.body || "")}</p>${minglMessageMediaHtml(message)}<small>${esc(message.time || new Date().toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}))}${message.pending ? " - sending" : ""}</small>`;
    wrap.appendChild(bubble);
    wrap.scrollTop = wrap.scrollHeight;
    return bubble;
  }

  function showMinglGrammarSuggestion(original, result, input) {
    document.querySelector(".floqr-grammar-modal")?.remove();
    const modal = document.createElement("div");
    modal.className = "floqr-grammar-modal";
    modal.innerHTML = `<div class="floqr-grammar-dialog" role="dialog" aria-modal="true" aria-label="${esc(L("pa.suggestedCorrection", "Suggested Correction"))}">
      <h2>${esc(L("pa.suggestedCorrection", "Suggested Correction"))}</h2>
      <div class="grammar-compare">
        <div><strong>${esc(L("pa.original", "Original"))}</strong><p>${esc(original)}</p></div>
        <div><strong>${esc(L("pa.suggested", "Suggested"))}</strong><p>${esc(result.correctedText || original)}</p></div>
      </div>
      <p class="sub">${esc(result.explanation || L("pa.reviewTheSuggestionBeforeReplacingYour", "Review the suggestion before replacing your draft."))}</p>
      <div class="button-row">
        <button class="primary" type="button" data-grammar-use>${esc(L("pa.useSuggestion", "Use Suggestion"))}</button>
        <button type="button" data-grammar-keep>${esc(L("pa.keepOriginal", "Keep Original"))}</button>
        <button type="button" data-grammar-edit>${esc(L("pa.editManually", "Edit Manually"))}</button>
      </div>
    </div>`;
    document.body.appendChild(modal);
    modal.querySelector("[data-grammar-use]")?.addEventListener("click", () => {
      window.FLOQRGrammar?.applyCorrectionToInput?.(input, result.correctedText || original);
      modal.remove();
      highlightMinglDraft();
      input?.focus();
    });
    modal.querySelector("[data-grammar-keep]")?.addEventListener("click", () => {
      modal.remove();
      input?.focus();
    });
    modal.querySelector("[data-grammar-edit]")?.addEventListener("click", () => {
      modal.remove();
      input?.focus();
    });
  }

  async function openMinglChat(connectionOrRoom) {
    const roomId = connectionOrRoom.id?.startsWith("mingl_") ? connectionOrRoom.id : `mingl_${connectionOrRoom.connectionId || connectionOrRoom.id}`;
    window.location.href = portalChatUrl(roomId);
    return;
    activeMinglRoomId = roomId;
    const panel = byId("minglChatPanel");
    panel?.classList.remove("hidden");
    const roomDoc = await db.collection("chatRooms").doc(roomId).get();
    const room = roomDoc.exists ? {id:roomDoc.id, ...roomDoc.data()} : connectionOrRoom;
    const otherUid = (room.participants || []).find(uid => uid !== currentUser.uid);
    const other = room.userSummaries?.[otherUid] || {};
    const title = other.displayName || L("pa.minglChat", "Mingl Chat");
    setText("minglChatTitle", title);
    setText("minglChatStatus", L("pa.minglChatIsOpenMessagesStay", "Mingl chat is open. Messages stay in this conversation."));
    const avatar = byId("minglChatAvatar");
    if (avatar) {
      avatar.innerHTML = other.photoURL || other.profilePhotoUrl
        ? `<img src="${esc(other.photoURL || other.profilePhotoUrl)}" alt="${esc(title)}">`
        : esc(title.slice(0, 1).toUpperCase() || "M");
    }
    updateMinglGrammarControls();
    loadMinglMessages();
  }

  function minglMessageAnimationClass(type = "") {
    const key = String(type || "").toLowerCase();
    if (key === "bounce") return "animate-bounce";
    if (key === "explode") return "animate-explode";
    if (key === "graffiti") return "animate-graffiti";
    return "";
  }

  function minglMessageMediaHtml(msg = {}) {
    if (!msg.mediaUrl || msg.unsent) return "";
    const fileName = esc(msg.mediaFileName || L("pa.sharedPicture", "Shared picture"));
    return `<figure class="mingl-message-media"><img src="${esc(msg.mediaUrl)}" alt="${fileName}" loading="lazy"><figcaption>${fileName}</figcaption></figure>`;
  }

  function minglMessageReadByOther(msg = {}) {
    if (!currentUser || msg.senderUid !== currentUser.uid) return false;
    const readBy = msg.readBy || {};
    return (msg.participants || []).some(uid => uid && uid !== currentUser.uid && readBy[uid] === true);
  }

  function minglReadReceiptHtml(msg = {}, mine = false) {
    if (!mine || msg.senderUid === "system" || msg.messageType === "system" || msg.unsent) return "";
    return minglMessageReadByOther(msg)
      ? ` <span class="mingl-read-receipt" title="${esc(L("pa.readByRecipient", "Read by recipient"))}">👍 ${esc(L("pa.read", "Read"))}</span>`
      : ` <span class="mingl-read-receipt unread" title="${esc(L("pa.notReadYet", "Not read yet"))}">${esc(L("pa.sent", "Sent"))}</span>`;
  }

  function markMinglMessagesRead(rows = []) {
    if (!currentUser || !activeMinglRoomId) return;
    const unreadIncoming = rows.filter(msg => (
      msg.id &&
      msg.senderUid &&
      msg.senderUid !== currentUser.uid &&
      msg.senderUid !== "system" &&
      (msg.participants || []).includes(currentUser.uid) &&
      !(msg.readBy || {})[currentUser.uid]
    ));
    if (!unreadIncoming.length) return;
    unreadIncoming.forEach(msg => {
      db.collection("chatMessages").doc(msg.id).set({
        readBy:{[currentUser.uid]:true},
        readAtBy:{[currentUser.uid]:firebase.firestore.FieldValue.serverTimestamp()},
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true}).catch(error => console.warn("Mingl read receipt skipped:", error.message));
    });
    db.collection("chatRooms").doc(activeMinglRoomId).set({
      unreadCounts:{[currentUser.uid]:0},
      lastReadAtBy:{[currentUser.uid]:firebase.firestore.FieldValue.serverTimestamp()},
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true}).catch(error => console.warn("Mingl unread reset skipped:", error.message));
  }

  function safeStorageFileName(name = "image") {
    return String(name || "image").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "image";
  }

  function clearMinglAttachment() {
    minglAttachmentFile = null;
    const input = byId("minglImageInput");
    const preview = byId("minglAttachmentPreview");
    if (input) input.value = "";
    if (preview) {
      preview.classList.add("hidden");
      preview.innerHTML = "";
    }
  }

  function renderMinglAttachmentPreview() {
    const input = byId("minglImageInput");
    const preview = byId("minglAttachmentPreview");
    minglAttachmentFile = input?.files?.[0] || null;
    if (!preview) return;
    if (!minglAttachmentFile) {
      preview.classList.add("hidden");
      preview.innerHTML = "";
      return;
    }
    if (!/^image\//.test(minglAttachmentFile.type)) {
      setStatus(L("pa.minglChatPictureSharingAcceptsImage", "Mingl chat picture sharing accepts image files only."));
      clearMinglAttachment();
      return;
    }
    const url = URL.createObjectURL(minglAttachmentFile);
    preview.classList.remove("hidden");
    preview.innerHTML = `<img src="${esc(url)}" alt=""><div><strong>${esc(minglAttachmentFile.name)}</strong><button type="button" data-clear-mingl-attachment>${esc(L("pa.removePicture", "Remove Picture"))}</button></div>`;
    preview.querySelector("[data-clear-mingl-attachment]")?.addEventListener("click", clearMinglAttachment);
  }

  async function uploadMinglAttachment(roomId, file) {
    if (!file) return {};
    if (!storage) throw new Error(L("pa.firebaseStorageIsNotInitializedFor", "Firebase Storage is not initialized for Mingl pictures."));
    if (!/^image\//.test(file.type)) throw new Error(L("pa.minglChatPictureSharingAcceptsImage", "Mingl chat picture sharing accepts image files only."));
    if (file.size > 8 * 1024 * 1024) throw new Error(L("pa.minglChatPicturesMustBe8mb", "Mingl chat pictures must be 8MB or smaller."));
    const path = `mingl-chat/${currentUser.uid}/${roomId}/${Date.now()}-${safeStorageFileName(file.name)}`;
    const snap = await storage.ref().child(path).put(file, {contentType:file.type, customMetadata:{uploadedBy:currentUser.uid, roomId}});
    return {
      mediaUrl: await snap.ref.getDownloadURL(),
      mediaType: "image",
      mediaFileName: file.name,
      mediaStoragePath: path
    };
  }

  async function updateOwnMinglMessage(messageId, patch) {
    if (!currentUser || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== currentUser.uid) return;
    await db.collection("chatMessages").doc(messageId).set({
      ...patch,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
  }

  async function autoCorrectMinglMessage(messageId) {
    if (!currentUser || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== currentUser.uid) return;
    const original = snap.data().body || "";
    if (!original.trim()) return;
    let corrected = original;
    if (window.FLOQRGrammar?.suggestGrammarCorrection) {
      const result = await window.FLOQRGrammar.suggestGrammarCorrection(original, {
        uid:currentUser.uid,
        product:"mingl",
        inputType:"sent-message",
        correctionMode:"autoFixMinor"
      });
      corrected = result.correctedText || original;
    } else {
      corrected = original.replace(/\s+/g, " ").trim();
    }
    if (corrected !== original) {
      await updateOwnMinglMessage(messageId, {
        body:corrected,
        edited:true,
        aiGrammarApplied:true,
        editedAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    }
  }

  async function animateMinglMessage(messageId, animationType) {
    await updateOwnMinglMessage(messageId, {
      animationType,
      animatedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function unsendMinglMessage(messageId) {
    if (!currentUser || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== currentUser.uid) return;
    if (minglMessageReadByOther({id:snap.id, ...snap.data()})) {
      setStatus(L("pa.thisMinglMessageHasAlreadyBeen", "This Mingl message has already been read and cannot be unsent."));
      return;
    }
    await updateOwnMinglMessage(messageId, {
      body:"Message unsent.",
      unsent:true,
      edited:true,
      editedAt:firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  async function markMinglDeleteAfterRead(messageId) {
    await updateOwnMinglMessage(messageId, {
      deleteAfterRead:true,
      deleteAfterReadSetAt:firebase.firestore.FieldValue.serverTimestamp()
    });
  }

  function expireReadOnceMinglMessages(rows = []) {
    if (!currentUser) return;
    rows.filter(msg => msg.id && msg.deleteAfterRead === true && msg.deletedAfterRead !== true && msg.senderUid !== currentUser.uid && (msg.participants || []).includes(currentUser.uid)).forEach(msg => {
      db.collection("chatMessages").doc(msg.id).set({
        body:"Message deleted after read.",
        deletedAfterRead:true,
        expiredByUid:currentUser.uid,
        expiredAt:firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true}).catch(error => console.warn("Delete-after-read expiry skipped:", error.message));
    });
  }

  async function showMinglMessageActions(messageId, anchor) {
    if (!messageId) return;
    document.querySelector(".mingl-message-action-popout")?.remove();
    let message = null;
    try {
      const snap = await db.collection("chatMessages").doc(messageId).get();
      message = snap.exists ? {id:snap.id, ...snap.data()} : null;
    } catch (error) {}
    const readByRecipient = message ? minglMessageReadByOther(message) : false;
    const unsendDisabled = readByRecipient || message?.unsent === true;
    const unsendTitle = message?.unsent ? L("pa.messageAlreadyUnsent", "Message already unsent") : readByRecipient ? L("pa.recipientHasAlreadyReadThisMessage", "Recipient has already read this message") : L("pa.unsendWhileUnread", "Unsend while unread");
    const popout = document.createElement("div");
    popout.className = "mingl-message-action-popout";
    popout.innerHTML = `<div class="mingl-message-action-menu" role="menu" aria-label="${esc(L("pa.minglMessageActions", "Mingl message actions"))}">
      <button type="button" data-action="bounce">${esc(L("pa.bounce", "Bounce"))}</button>
      <button type="button" data-action="explode">${esc(L("pa.explode", "Explode"))}</button>
      <button type="button" data-action="graffiti">${esc(L("pa.throwGraffiti", "Throw Graffiti"))}</button>
      <button type="button" data-action="edit">${esc(L("pa.edit", "Edit"))}</button>
      <button type="button" data-action="autocorrect">${esc(L("pa.autoCorrect", "Auto Correct"))}</button>
      <button type="button" data-action="deleteAfterRead">${esc(L("pa.deleteAfterReadAction", "Delete after read"))}</button>
      <button type="button" data-action="unsend" ${unsendDisabled ? "disabled" : ""} title="${esc(unsendTitle)}">${esc(L("pa.unsend", "Unsend"))}</button>
      ${readByRecipient ? `<small class="mingl-action-note">${esc(L("pa.unsendLocked", "Recipient has read this message, so Unsend is locked."))}</small>` : ""}
    </div>`;
    document.body.appendChild(popout);
    const rect = anchor?.getBoundingClientRect?.() || {left:24, top:160, bottom:180};
    popout.style.left = `${Math.min(Math.max(12, rect.left), window.innerWidth - 280)}px`;
    popout.style.top = `${Math.min(rect.bottom + 8, window.innerHeight - 260)}px`;
    popout.addEventListener("click", async event => {
      const button = event.target.closest("[data-action]");
      if (!button || button.disabled) return;
      const action = button.dataset.action;
      popout.remove();
      try {
        if (action === "edit") await editMinglMessage(messageId);
        else if (action === "autocorrect") await autoCorrectMinglMessage(messageId);
        else if (action === "unsend") await unsendMinglMessage(messageId);
        else if (action === "deleteAfterRead") await markMinglDeleteAfterRead(messageId);
        else await animateMinglMessage(messageId, action);
      } catch (error) {
        setStatus(L("pa.minglMessageActionFailed", "Mingl message action failed: {detail}", {detail: error.message || error}));
      }
    });
  }

  function renderMinglMessages(rows = []) {
    const wrap = byId("minglMessages");
    if (!wrap || !activeMinglRoomId) return;
    expireReadOnceMinglMessages(rows);
    markMinglMessagesRead(rows);
    rows.sort((a,b) => {
      const at = a.createdAt?.seconds || 0;
      const bt = b.createdAt?.seconds || 0;
      return at - bt;
    });
    wrap.innerHTML = rows.length ? rows.map(msg => {
      const mine = msg.senderUid === currentUser.uid;
      const system = msg.senderUid === "system" || msg.messageType === "system";
      const label = system ? L("pa.systemMessage", "System Message") : (mine ? "" : (msg.senderName || L("pa.member", "Member")));
      const actionHint = mine && !system && !msg.unsent ? " " + L("pa.tapForActions", "Tap for actions.") : "";
      const deletedNote = msg.deleteAfterRead ? " - " + L("pa.deleteAfterRead", "delete after read") : "";
      return `<div class="mingl-message ${mine ? "mine" : ""} ${system ? "system" : ""} ${msg.unsent ? "unsent" : ""} ${minglMessageAnimationClass(msg.animationType)}" data-message-id="${esc(msg.id || "")}" ${mine && !system && !msg.unsent ? 'tabindex="0" data-own-message="1"' : ""}>
        ${label ? `<strong>${esc(label)}</strong>` : ""}
        <p>${esc(msg.body || "")}</p>
        ${minglMessageMediaHtml(msg)}
        <small>${esc(msg.createdAt?.toDate ? msg.createdAt.toDate().toLocaleString() : "")}${msg.edited ? ` - ${esc(L("pa.edited", "edited"))}` : ""}${msg.unsent ? ` - ${esc(L("pa.unsent", "unsent"))}` : ""}${deletedNote}${minglReadReceiptHtml(msg, mine)}${actionHint}</small>
      </div>`;
    }).join("") : `<p class='mingl-empty-state'>${esc(L("pa.startTheConversation", "Start the conversation."))}</p>`;
    wrap.querySelectorAll("[data-own-message]").forEach(node => {
      node.addEventListener("click", () => showMinglMessageActions(node.dataset.messageId, node));
      node.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          showMinglMessageActions(node.dataset.messageId, node);
        }
      });
    });
    wrap.scrollTop = wrap.scrollHeight;
  }

  function loadMinglMessages() {
    const wrap = byId("minglMessages");
    if (!wrap || !activeMinglRoomId) return;
    if (minglMessagesUnsubscribe) minglMessagesUnsubscribe();
    wrap.innerHTML = `<p class='sub'>${esc(L("pa.loadingMinglMessages", "Loading Mingl messages..."))}</p>`;
    try {
      minglMessagesUnsubscribe = db.collection("chatMessages")
        .where("roomId", "==", activeMinglRoomId)
        .where("participants", "array-contains", currentUser.uid)
        .onSnapshot(snap => renderMinglMessages(snap.docs.map(doc => ({id:doc.id, ...doc.data()}))), () => {
          getCollectionSafe("chatMessages", x => x.roomId === activeMinglRoomId, 1000).then(renderMinglMessages);
        });
    } catch(e) {
      getCollectionSafe("chatMessages", x => x.roomId === activeMinglRoomId, 1000).then(renderMinglMessages);
    }
  }

  async function sendMinglMessage() {
    const input = byId("minglMessageInput");
    const body = input?.value.trim();
    const attachmentFile = minglAttachmentFile || byId("minglImageInput")?.files?.[0] || null;
    if (!currentUser || !activeMinglRoomId || (!body && !attachmentFile)) return;
    const roomSnap = await db.collection("chatRooms").doc(activeMinglRoomId).get();
    if (!roomSnap.exists || !(roomSnap.data().participants || []).includes(currentUser.uid)) {
      setStatus(L("pa.minglChatIsAvailableOnlyAfter", "Mingl chat is available only after both patrons Mingl back."));
      return;
    }
    const room = roomSnap.data();
    const unreadCounts = {...(room.unreadCounts || {})};
    (room.participants || []).forEach(uid => { if (uid !== currentUser.uid) unreadCounts[uid] = Number(unreadCounts[uid] || 0) + 1; });
    let mediaPayload = {};
    let pending = null;
    try {
      if (attachmentFile) mediaPayload = await uploadMinglAttachment(activeMinglRoomId, attachmentFile);
      if (input) input.value = "";
      clearMinglAttachment();
      highlightMinglDraft();
      pending = appendMinglBubble({body:body || "Shared a picture.", mine:true, pending:true, mediaUrl:mediaPayload.mediaUrl, mediaFileName:mediaPayload.mediaFileName});
      await db.collection("chatMessages").add({
        roomId: activeMinglRoomId,
        roomType: "mingl",
        connectionId: room.connectionId || "",
        participants: room.participants || [],
        senderUid: currentUser.uid,
        senderName: cachedUserProfile?.displayName || currentUser.displayName || currentUser.email || "Member",
        body: body || "Shared a picture.",
        ...mediaPayload,
        edited:false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await db.collection("chatRooms").doc(activeMinglRoomId).set({
        lastMessage: body || "Shared a picture.",
        unreadCounts,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      await renderMinglChats();
    } catch(e) {
      pending?.remove();
      if (input) input.value = body;
      minglAttachmentFile = attachmentFile;
      setStatus(L("pa.couldNotSendMinglMessage", "Could not send Mingl message: {detail}", {detail: minglUploadErrorMessage(e)}));
    }
  }

  async function editMinglMessage(messageId) {
    if (!currentUser || !messageId) return;
    const snap = await db.collection("chatMessages").doc(messageId).get();
    if (!snap.exists || snap.data().senderUid !== currentUser.uid) return;
    const next = prompt(L("pa.editMinglMessage", "Edit Mingl message"), snap.data().body || "");
    if (next == null || !next.trim()) return;
    await db.collection("chatMessages").doc(messageId).set({
      body:next.trim(),
      edited:true,
      editedAt:firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
  }

  async function improveMinglDraft() {
    const input = byId("minglMessageInput");
    const draft = input?.value.trim();
    if (!input || !draft) return;
    const settings = minglLanguageSettings();
    if (window.FLOQRGrammar?.suggestGrammarCorrection) {
      const result = await window.FLOQRGrammar.suggestGrammarCorrection(draft, {
        uid:currentUser?.uid || "",
        product:"mingl",
        inputType:"chat",
        preferredLanguage:settings.preferredLanguage,
        tonePreference:settings.tonePreference,
        correctionMode:settings.correctionMode
      });
      const corrected = result?.correctedText || draft;
      if (settings.correctionMode === "autoFixMinor" && Number(result?.confidence || 0) >= 0.7) {
        window.FLOQRGrammar.applyCorrectionToInput(input, corrected);
        highlightMinglDraft();
        return;
      }
      showMinglGrammarSuggestion(draft, {...result, correctedText:corrected}, input);
      return;
    }
    input.value = draft.replace(/\bi\b/g, "I").replace(/\s+/g, " ").trim();
    highlightMinglDraft();
  }

  function insertMinglEmoji(emoji) {
    const input = byId("minglMessageInput");
    if (!input) return;
    input.value = `${input.value}${emoji}`;
    highlightMinglDraft();
    input.focus();
  }

  /** Readable event date / time in the patron's language ("Sat, Jul 25", "9:30 PM"); stored eventDate stays YYYY-MM-DD. */
  function eventDateLabel(event, opts) {
    const life = window.FLOQREventLifecycle;
    const lang = window.FLOQRI18n?.getLanguage?.() || navigator.language || "en";
    return life?.displayDate ? life.displayDate(event, lang, opts) : String(event?.eventDate || event?.date || "");
  }
  function eventTimeLabel(event) {
    const life = window.FLOQREventLifecycle;
    const lang = window.FLOQRI18n?.getLanguage?.() || navigator.language || "en";
    return life?.displayTime ? life.displayTime(event, lang) : String(event?.eventTime || "");
  }

  async function renderEventGrid(grid = byId("locationGrid")) {
    const s = byId("locationSearch")?.value || "";
    const country = byId("countryFilter")?.value || "", region = byId("regionFilter")?.value || "", city = byId("cityFilter")?.value || "", genre = byId("genreFilter")?.value || "";
    const parsed = parsedListingQuery(s, "events");
    const residual = parsed ? [parsed.residual, ...parsed.when].filter(Boolean).join(" ") : s;
    const textQuery = listingSearchText(residual, null) || residual;
    const venueAction = listingVenueAction(s, byId("listingType")?.value || "events");
    // Only current or future events (floqr-event-lifecycle.js via eventsToRecords); never past, retired or removed.
    const lifecycle = window.FLOQREventLifecycle;
    const sourceRecords = window.FLOQRAISearch
      ? window.FLOQRAISearch.eventsToRecords(events)
      : Object.entries(events).filter(([, e]) => !lifecycle || lifecycle.isCurrentOrUpcoming(e)).map(([id,e]) => ({id, data:e, title:e.eventName || id}));
    const searched = window.floqrSearch ? await window.floqrSearch(textQuery, {records:sourceRecords, db, currentUser, profile:cachedUserProfile, role:"patron", source:"events"}) : sourceRecords;
    const context = await userLocationContext();
    const filtered = searched
      .map(record => [record.id, record.data || events[record.id]])
      .filter(([id,e]) => e && (!lifecycle || lifecycle.isCurrentOrUpcoming(e)) && (!country || e.country === country) && (!region || e.region === region) && (!city || e.city === city) && (!genre || (e.genres||[]).includes(genre)))
      .filter(([id,e]) => !parsed || window.FLOQRVenueQuery.matchesFilters(parsed, e, getLocation(e.locationId)?.locationName || ""));
    const coordsOfEvent = ([id,e]) => window.FLOQRGeoSearch?.recordCoordinates(e) || window.FLOQRGeoSearch?.recordCoordinates(getLocation(e.locationId)) || null;
    const matches = sortListingNearest(filtered, context, coordsOfEvent, ([id,e]) => e.eventName || id);
    grid.innerHTML = matches.length ? "" : `<div class="empty">${esc(L("pa.noMatchingEventsFound", "No matching events found."))}</div>`;
    matches.forEach(([id,e]) => {
      const loc = getLocation(e.locationId);
      const card = document.createElement("div");
      card.className = "club-option";
      const Place = window.FLOQRPlaceI18n;
      const publicLocationRaw = window.FLOQRAddress?.publicLocation?.(e) || [e.city, e.region || e.stateRegion || e.country].filter(Boolean).join(", ");
      const publicLocation = Place?.placeLine?.({ city: e.city, region: e.region || e.stateRegion, country: e.country, locationLabel: publicLocationRaw }) || publicLocationRaw;
      const genreLine = (Place?.genres?.(e.genres) || e.genres || []).join(" • ");
      const eventCta = venueAction.mode === "navigate"
        ? (window.FLOQRVenueActions?.ctaLabel?.(venueAction, (key, _vars, fallback) => tt(key, {}, fallback)) || venueAction.ctaFallback)
        : tt("listing.buyTicketShoutout", {}, "Buy Ticket / ShoutOut");
      card.innerHTML = `<div><div class="club-option-head"><div><h3>${esc(e.eventName)}</h3><p>${esc(loc.locationName || e.locationId)} • ${esc(publicLocation)}</p></div><strong>${esc(e.eventDay || "")}</strong></div><p class="dj">${esc(genreLine)}</p><div class="badge-row"><span>${esc(eventDateLabel(e, {weekday:false}))}</span><span>${esc(eventTimeLabel(e))}</span>${(e.artists||e.artistsOrDjs||[]).slice(0,2).map(a=>`<span>${esc(a)}</span>`).join("")}</div></div><button class="primary" type="button" data-venue-action="${esc(venueAction.id || "")}">${esc(eventCta)}</button>`;
      card.querySelector("button").addEventListener("click", () => {
        if (venueAction.mode === "navigate") {
          activateListingVenue(e.locationId, {event: {id, ...e}});
          return;
        }
        const msg = L("pa.ticketCheckoutWillBeConnectedIn", "Ticket checkout will be connected in the next payment integration. For now, you can throw a ShoutOut at this event location.");
        alert(msg);
        selectLocationForShoutOut(e.locationId, {event: {id, ...e}});
      });
      grid.appendChild(card);
    });
  }

  /** Product intent for listing Select CTAs (floqCast / VIP / ShoutOut) — never hardcode ShoutOut for every Select. */
  function listingVenueAction(query, listingType) {
    const VA = window.FLOQRVenueActions;
    if (!VA?.resolve) {
      return {
        id: listingType === "shoutout" ? "shoutout" : "shoutout",
        mode: listingType?.startsWith?.("club-action:") ? "club-action" : "shoutout",
        ctaKey: listingType === "shoutout" ? "listing.throwShoutoutHere" : (listingType?.startsWith?.("club-action:") ? "listing.continue" : "listing.select"),
        ctaFallback: listingType === "shoutout" ? "Throw ShoutOut Here" : (listingType?.startsWith?.("club-action:") ? "Continue" : "Select")
      };
    }
    return VA.resolve({query, listingType});
  }

  /** Nothing typed that narrows the list: only then is it cut to the nearest few. "clubs in Paris" shows every match. */
  function listingQueryIsOpen(textQuery, parsed) {
    return !String(textQuery || "").trim() && !parsed?.place && !parsed?.genres?.length;
  }

  /** A venue whose name is exactly what was typed comes first ("Le Klub" also matches every "club"). */
  function exactNameFirst(items, query, nameOf) {
    const fold = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
    const wanted = fold(query);
    if (!wanted) return items;
    const exact = items.filter(item => fold(nameOf(item)) === wanted);
    return exact.length ? [...exact, ...items.filter(item => !exact.includes(item))] : items;
  }

  function listingSearchText(query, parsed) {
    const raw = parsed ? parsed.residual : query;
    const stripped = window.FLOQRVenueActions?.stripFeatureTokens?.(raw);
    return (stripped != null && stripped !== "" ? stripped : raw) || "";
  }

  function activateListingVenue(id, {event = null} = {}) {
    const type = byId("listingType")?.value || "clubs";
    const query = byId("locationSearch")?.value || "";
    const action = listingVenueAction(query, type);
    if (action.mode === "navigate" && window.FLOQRVenueActions?.navigateToVenue?.(action, id, {from: "search"})) {
      return;
    }
    selectLocationForShoutOut(id, {event});
  }

  async function renderLocationGrid(grid = byId("locationGrid")) {
    const type = byId("listingType").value || "clubs";
    const s = byId("locationSearch")?.value || "";
    const country = byId("countryFilter")?.value || "", region = byId("regionFilter")?.value || "", city = byId("cityFilter")?.value || "", genre = byId("genreFilter")?.value || "";
    const parsed = parsedListingQuery(s, type);
    const textQuery = listingSearchText(s, parsed);
    const venueAction = listingVenueAction(s, type);
    const sourceRecords = window.FLOQRAISearch ? window.FLOQRAISearch.locationsToRecords(locations) : Object.entries(locations).map(([id,l]) => ({id, data:l, title:l.locationName || id}));
    const searched = window.floqrSearch ? await window.floqrSearch(textQuery, {records:sourceRecords, db, currentUser, profile:cachedUserProfile, role:"patron", source:"clubLocations"}) : sourceRecords;
    const context = await userLocationContext();
    const filtered = searched.map(record => [record.id, record.data || locations[record.id]]).filter(([id,l]) => {
      if (!l) return false;
      if (type === "shoutout" && shoutoutTemplateVenueIds && !shoutoutTemplateVenueIds.has(canonicalLocationId(id))) return false;
      const actionBase = byId("clubActionsPage")?.getAttribute("data-category-type") || "clubs";
      const effectiveType = type.startsWith("club-action:") ? actionBase : type;
      const typeOk =
        effectiveType === "lounges" ? (l.type === "lounge" || (l.categories||[]).includes("Lounges")) :
        effectiveType === "lounge-club" ? (l.type === "lounge-club" || (l.categories||[]).includes("Lounge-Club")) :
        effectiveType === "beach-clubs" ? (l.type === "beach-club" || (l.categories||[]).includes("Beach Clubs")) :
        effectiveType === "clubs" || effectiveType === "shoutout" ? (l.type === "club" || l.type === "lounge-club" || l.type === "beach-club" || (l.categories||[]).includes("Clubs")) :
        true;
      return l && typeOk && (!country || l.country === country) && (!region || l.region === region) && (!city || l.city === city) && (!genre || (l.genres||[]).includes(genre))
        && (!parsed || window.FLOQRVenueQuery.matchesFilters(parsed, l));
    });
    const nearest = sortListingNearest(filtered, context, ([id,l]) => window.FLOQRGeoSearch?.recordCoordinates(l) || null, ([id,l]) => l.locationName || id);
    const matches = exactNameFirst(nearest, s, ([id,l]) => l.locationName || id);
    const FL = window.FLOQRFeatureLanding;
    const emptyQuery = listingQueryIsOpen(textQuery, parsed);
    const shown = emptyQuery && FL?.NEARBY_TOP ? matches.slice(0, FL.NEARBY_TOP) : matches;
    const featureKey = type === "shoutout"
      ? (FL?.FEATURES?.SHOUTOUT || "shoutOut")
      : (venueAction?.id === "floqcast"
        ? (FL?.FEATURES?.FLOQCAST || "floqCast")
        : venueAction?.id === "vip"
          ? (FL?.FEATURES?.VIP || "vipReservations")
          : (FL?.FEATURES?.GENERAL || "general"));
    if (byId("locationRankingStatus") && FL?.statusLine && matches.length) {
      byId("locationRankingStatus").textContent = FL.statusLine({
        total: matches.length,
        shown: shown.length,
        query: textQuery,
        locationContext: context,
        featureLabel: type === "shoutout" ? L("pa.shoutoutVenues", "ShoutOut venues") : L("featureLanding.venues", "venues")
      });
    }
    grid.innerHTML = shown.length ? "" : `<div class="empty">${esc(L("pa.noMatchingResultsFound", "No matching results found."))}</div>`;
    shown.forEach(([id,l]) => {
      const card = document.createElement("div");
      card.className = "club-option feature-landing-card-host";
      const viewClubLabel = esc(tt("listing.viewClub", {}, "View Club"));
      const actionLabel = esc(
        window.FLOQRVenueActions?.ctaLabel?.(venueAction, (key, _vars, fallback) => tt(key, {}, fallback))
        || (type === "shoutout"
          ? tt("listing.throwShoutoutHere", {}, "Throw ShoutOut Here")
          : type.startsWith("club-action:")
            ? tt("listing.continue", {}, "Continue")
            : tt("listing.select", {}, "Select"))
      );
      const Place = window.FLOQRPlaceI18n;
      const placeLine = Place?.placeLine?.(l) || l.locationLabel || [l.city, l.region].filter(Boolean).join(", ");
      const countryLabel = Place?.country?.(l.country) || l.country;
      const genreLine = (Place?.genres?.(l.genres) || l.genres || []).join(" • ");
      const badges = (l.activityDates || []).slice(0, 4).map((x) => Place?.offering?.(x) || x);
      if (FL?.normalizeVenue && FL?.renderVenueCardHtml) {
        const venue = FL.normalizeVenue(id, l);
        const productBadge = featureKey === "shoutOut" ? "ShoutOut"
          : featureKey === "floqCast" ? "FloqCAST"
            : featureKey === "vipReservations" ? "VIP reserV"
              : (countryLabel || "Club");
        const actions = `<a class="buttonlike" href="./club-profile.html?location=${encodeURIComponent(id)}">${viewClubLabel}</a>`
          + `<button class="primary" type="button" data-venue-action="${esc(venueAction.id || "")}">${actionLabel}</button>`;
        card.innerHTML = FL.renderVenueCardHtml(venue, {
          feature: featureKey,
          productBadge,
          extraBadges: badges.slice(0, 3),
          actionsHtml: actions
        });
      } else {
        card.innerHTML = `<div><div class="club-option-head"><div><h3>${esc(l.locationName)}</h3><p>${esc(placeLine)}</p></div><strong>${esc(countryLabel)}</strong></div><p class="dj">${esc(genreLine)}</p><div class="badge-row">${badges.map(x => `<span>${esc(x)}</span>`).join("")}</div></div><div class="queue-actions"><a class="buttonlike" href="./club-profile.html?location=${encodeURIComponent(id)}">${viewClubLabel}</a><button class="primary" type="button" data-venue-action="${esc(venueAction.id || "")}">${actionLabel}</button></div>`;
      }
      card.querySelector("button.primary, button[data-venue-action]")?.addEventListener("click", () => activateListingVenue(id));
      grid.appendChild(card);
    });
  }

  async function loadEventById(id) {
    const key = String(id || "").trim();
    if (!key) return null;
    const known = events[key] || (window.SHOUTOUT_EVENTS || {})[key];
    if (known) return {id: key, ...known};
    try {
      const doc = await db.collection("events").doc(key).get();
      if (doc.exists && String(doc.data()?.status || "active").toLowerCase() !== "deleted") {
        events[doc.id] = {id: doc.id, ...doc.data()};
        return events[doc.id];
      }
    } catch (e) {
      console.warn("Event deep link lookup failed", e?.message || e);
    }
    return null;
  }

  /** Club / event public page, club website and BOT DEE links: the same path as picking that venue on Search. */
  async function openDirectVenueShoutout() {
    if (directVenueShoutoutOpened) return;
    directVenueShoutoutOpened = true;
    const event = await loadEventById(pendingDirectEvent);
    const requested = pendingDirectLocation || event?.locationId || event?.clubLocationId || "";
    const venueId = requested ? await resolveLocationAlias(requested) : "";
    if (venueId) await loadLocationById(venueId);
    const venue = venueId ? (locations[venueId] || (window.SHOUTOUT_CLUB_LOCATIONS || {})[venueId]) : null;
    if (!venue || !visibleLocationEntry([venueId, venue])) {
      pendingDirectLocation = "";
      pendingDirectEvent = "";
      showPage("categoryPage");
      setStatus(tt("app.directShoutoutUnavailable", {}, "That venue isn't available for ShoutOuts right now. Search for another venue below."));
      return;
    }
    pendingDirectLocation = venueId;
    selectedLocationId = venueId;
    showAdSplash("shoutout", () => selectLocationForShoutOut(venueId, {event}), {venue: true});
  }

  async function selectLocationForShoutOut(id, {event = null} = {}) {
    selectedLocationId = await resolveLocationAlias(id);
    const loc = await loadLocationById(selectedLocationId);
    setText("selectedClubTitle", loc.locationName);
    const Place = window.FLOQRPlaceI18n;
    const metaPlace = Place?.placeLine?.(loc) || loc.locationLabel || "";
    const metaGenres = (Place?.genres?.(loc.genres) || loc.genres || []).join(" / ");
    const eventLine = event ? [event.eventName || event.title, eventDateLabel(event), eventTimeLabel(event)].filter(Boolean).join(" · ") : "";
    setText("selectedClubMeta", [eventLine, `${metaPlace} • ${metaGenres}`].filter(Boolean).join(" • "));
    const draft = readReuseShoutoutDraft();
    selectedTemplate = draft?.template || qs("template") || "blackwhite";
    shoutoutTemplateChosen = !!(draft?.template || qs("template"));
    selectedScreenFormatId = draft?.screenFormatId
      || loc.primaryDisplayScreenFormatId
      || loc.displayScreenFormatIds?.[0]
      || "led-96x48";
    selectedTemplateVariant = null;
    await loadTemplateVariants();
    const templateQuery = pendingTemplateQuery;
    pendingTemplateQuery = "";
    shoutoutTemplateVenueIds = null;
    if (byId("templateSearch")) byId("templateSearch").value = templateQuery;
    byId("templateSearchPanel")?.classList.remove("hidden");
    renderTemplates(); updateTemplateSummary();
    // Saved / reuse resume: skip template picker and open the editor with fields restored.
    if (draft?.openEditor || draft?.resumeMode === "saved" || qs("savedId") || qs("from") === "portal-saved") {
      goToEditor();
      return;
    }
    showPage("templateSelectPage");
  }
  function showTemplateSelection(){ renderTemplates(); updateTemplateSummary(); showPage("templateSelectPage"); }
  let venueTemplateTags = {locationId:"", map:{}};
  async function ensureVenueTemplateTags() {
    const id = locationId();
    if (venueTemplateTags.locationId === id) return venueTemplateTags.map;
    let map = {};
    try { map = await window.FLOQRTemplateTags?.loadVenueTags?.(db, id) || {}; }
    catch (error) { console.warn("Venue template tags unavailable", error?.code || "", error?.message || error); }
    venueTemplateTags = {locationId:id, map};
    return map;
  }
  function venueTagsFor(t = {}) {
    return venueTemplateTags.locationId === locationId() ? (venueTemplateTags.map[t.id] || []) : [];
  }
  function publicTagsForTemplate(t = {}) {
    if ((t.sport === "soccer" || t.sport === "nfl") && t.defaultBackgroundUrl) return jerseyPublicTags(t);
    const TT = window.FLOQRTemplateTags;
    if (TT?.publicTagsFor) return TT.publicTagsFor(t, venueTagsFor(t), locationId()).slice(0, 12);
    return Array.from(new Set([...venueTagsFor(t), ...(t.tags || [])])).slice(0, 12);
  }
  function templateSearchText(t) {
    const popular = t.id === "blackwhite" || t.isDefault || Number(t.popularity || t.usageCount || 0) > 0
      ? `popular trending top ${t.popularity || t.usageCount || ""}`
      : "";
    const howBlob = t.howitWorks && typeof t.howitWorks === "object"
      ? Object.values(t.howitWorks).join(" ")
      : (t.howitWorks || "");
    return `${venueTagsFor(t).join(" ")} ${t.name || ""} ${t.category || ""} ${t.scope || ""} ${t.mediaMode || ""} ${t.description || ""} ${howBlob} ${(t.tags || []).join(" ")} ${(t.searchKeywords || []).join(" ")} ${(t.searchAliases || []).join(" ")} ${popular} ${t.supportsMedia || t.supportsImage || t.supportsVideo ? "image video photo media placeholder upload" : "no image no video classic text only"}`.toLowerCase();
  }
  function primaryTemplateFormat(template = {}) {
    const loc = getLocation() || {};
    const primary = selectedScreenFormatId || loc.primaryDisplayScreenFormatId || loc.displayScreenFormatIds?.[0] || "led-96x48";
    const formats = window.FLOQRTemplatePreview?.formatsFor?.(template, loc) || window.FLOQRScreenDatapoints?.overlappingFormatIds?.(template, loc) || [];
    if (formats.includes(primary)) return primary;
    return formats[0] || primary;
  }
  function formatDimLabel(formatId = "") {
    const labels = {"led-96x48": "96×48", "led-64x48": "64×48", "led-64x32": "64×32"};
    return labels[formatId] || String(formatId || "").replace(/^led-/, "") || "—";
  }
  function templateLedPreviewHtml(template = {}, options = {}) {
    const loc = getLocation() || {};
    const formatId = options.formatId || primaryTemplateFormat(template);
    const dim = formatDimLabel(formatId);
    let src = "";
    try {
      if (window.FLOQRTemplatePreview?.previewUrl) {
        const url = new URL(window.FLOQRTemplatePreview.previewUrl(template, {
          locationId: locationId(),
          location: loc,
          formatId
        }));
        if (options.backgroundUrl) url.searchParams.set("backgroundUrl", options.backgroundUrl);
        if (options.backgroundColor) url.searchParams.set("backgroundColor", options.backgroundColor);
        if (options.backgroundGradient) url.searchParams.set("backgroundGradient", options.backgroundGradient);
        // Cap classic/full stock text to the board's max when layout caps exist
        const caps = window.FLOQRTextLayout?.resolve?.(template, formatId);
        const main = url.searchParams.get("main") || "";
        if (caps?.maxMainCharacters && main.length > caps.maxMainCharacters) {
          url.searchParams.set("main", main.slice(0, caps.maxMainCharacters));
        }
        src = url.href;
      }
    } catch (error) {
      console.warn("template LED preview url", error?.message || error);
    }
    return `<div class="template-select-led floqr-board-frame" data-board-host="${esc(formatId)}">
      <iframe class="template-select-frame" title="${esc(tt("template.ledPreviewTitle", {name: template.name || "", dim}, "LED preview {name} ({dim})"))}" data-board-format="${esc(formatId)}" src="${esc(src)}" loading="lazy" tabindex="-1"></iframe>
    </div>`;
  }
  function mountTemplateLedPreviews(root) {
    if (!root || !window.FLOQRBoardFrame?.mount) return;
    root.querySelectorAll("iframe.template-select-frame[data-board-format]").forEach(frame => {
      window.FLOQRBoardFrame.mount(frame, frame.dataset.boardFormat, {maxHeight: "min(42vh, 280px)"});
      frame.style.pointerEvents = "none";
    });
  }
  function templateContextQuery() {
    const explicitContext = window.FLOQR_TEMPLATE_CONTEXT_QUERY || document.body?.dataset?.templateContextQuery || "";
    return String(explicitContext || "").trim().toLowerCase();
  }
  function variantSearchText(variant = {}) {
    return `${variant.variantName || ""} ${variant.baseTemplateName || ""} ${variant.ownerDisplayName || ""} ${(variant.tags||[]).join(" ")} ${(variant.searchKeywords||[]).join(" ")} ${variant.promptShared ? variant.aiPrompt || "" : ""}`.toLowerCase();
  }
  function clubAllowsPatronBackgroundEditing() {
    return getLocation()?.patronTemplateBackgroundEditingEnabled !== false;
  }
  function templateBackgroundCanBeCustomized(template = {}) {
    if (window.FLOQRTemplateFlags?.isModifiable) {
      return clubAllowsPatronBackgroundEditing() && window.FLOQRTemplateFlags.isModifiable(template);
    }
    if (template.IsModifiable === 0 || template.IsModifiable === false) return false;
    return clubAllowsPatronBackgroundEditing() && template.backgroundEditable !== false;
  }
  function patronVariantAllowedAtClub(variant = {}) {
    const base = getTemplate(variant.baseTemplateId || "blackwhite");
    return templateBackgroundCanBeCustomized(base);
  }
  async function openStudioForTemplate(template) {
    if (!clubAllowsPatronBackgroundEditing()) {
      alert(L("pa.thisClubHasDisabledPatronBackground", "This club has disabled patron background customization. You can still use the original and club-curated templates."));
      return;
    }
    if (template.backgroundEditable === false) {
      alert(L("pa.thisTemplateBackgroundIsLockedYou", "This template background is locked. You can still use its original approved design."));
      return;
    }
    if (!window.FLOQRStudio) {
      alert(L("pa.floqrStudioIsNotLoaded", "FLOQR Studio is not loaded."));
      return;
    }
    await window.FLOQRStudio.openFloqrTemplateStudio({
      db,
      storage,
      currentUser,
      baseTemplateId:template.id,
      baseTemplate:template,
      onSaved:async variant => {
        await loadTemplateVariants();
        selectedTemplate = variant.baseTemplateId || template.id;
        selectedTemplateVariant = variant;
        renderTemplates();
        updateTemplateSummary();
      }
    });
  }
  function jerseyMiniPreview(template) {
    const bgCss = window.FLOQRSafeRender?.cssUrl(template.defaultBackgroundUrl) || "";
    if (bgCss && (template.sport === "soccer" || template.sport === "nfl" || template.layout === "soccer-jersey")) {
      return `<div class="template-mini-preview jersey-shoutout-preview" style="${esc(`background-image:${bgCss}`)}"><span class="jersey-preview-name">${esc(template.defaultMain || "NYX")}</span><span class="jersey-preview-num">${esc(template.defaultSub || "99")}</span></div>`;
    }
    return `<div class="template-mini-preview"><strong>${esc(template.defaultMain || "SHOUTOUT")}</strong><span>${esc(template.defaultSub || template.category || "")}</span></div>`;
  }
  function jerseyPublicTags(template) {
    const team = template.teamName || String(template.name || "").replace(/\s+Jersey$/i, "");
    const sportTag = template.sport === "nfl" ? "NFL" : "Soccer";
    const kind = template.league === "National teams" ? L("pa.kindCountry", "Country") : (template.sport === "soccer" ? L("pa.kindClub", "Club") : template.league || "");
    return Array.from(new Set([sportTag, "Jersey", kind, team].filter(Boolean))).slice(0, 4);
  }
  function allowedSoccerTeamIds() {
    const ids = getLocation()?.soccerJerseyTeamIds;
    return Array.isArray(ids) && ids.length ? ids.map(String) : null;
  }
  function matchingSoccerPhotoTeams(query) {
    const q = String(query || "").trim().toLowerCase();
    const allowed = allowedSoccerTeamIds();
    const photos = (window.FLOQRSoccerPhotoTeams?.() || []).filter(team => !allowed || allowed.includes(team.id));
    if (!q) return [];
    if (/^(soccer|jersey|football|kit|jerseys|soccer jersey)$/i.test(q) || (/\bjersey\b/.test(q) && /\b(soccer|football)\b/.test(q))) {
      return photos;
    }
    return photos.filter(team => {
      const hay = `${team.id} ${team.name} ${team.teamName} ${team.league} ${(team.tags || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }
  function templateCard(template, options = {}) {
    const selected = !selectedTemplateVariant && (template.id === selectedTemplate || (selectedTemplate === "soccerJersey" && template.id === (byId("soccerTeamId")?.value || "")));
    const formatId = primaryTemplateFormat(template);
    const dim = formatDimLabel(formatId);
    const venueFormats = window.FLOQRScreenDatapoints?.overlappingFormatIds?.(template, getLocation() || {}) || getLocation()?.displayScreenFormatIds || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || [];
    const supportedFormats = venueFormats.filter(id => window.FLOQRTextLayout?.resolve?.(template, id)?.supported !== false);
    const sizeChips = supportedFormats.map(id => formatDimLabel(id)).filter((label, i, arr) => arr.indexOf(label) === i).slice(0, 3);
    const letterChips = supportedFormats.map(id => {
      const caps = window.FLOQRTextLayout?.resolve?.(template, id);
      if (!caps?.supported || !caps.lineCount || !caps.perLine) return "";
      const dim = formatDimLabel(id);
      return `${dim}: ${caps.lineCount}×${caps.perLine}=${caps.main}`;
    }).filter(Boolean).slice(0, 3);
    const tags = publicTagsForTemplate(template);
    const mediaLine = template.sport === "nfl" && template.defaultBackgroundUrl
      ? L("pa.nflJerseyLeague", "NFL \u00b7 Jersey \u00b7 {league}", {league: template.league || "NFL"})
      : (template.sport === "soccer" && template.defaultBackgroundUrl ? L("pa.soccerJerseyKind", "Soccer · Jersey · {kind}", {kind: template.league === "National teams" ? L("pa.kindCountry", "Country") : L("pa.kindClub", "Club")}) : (template.mediaMode || (template.supportsMedia ? tt("template.mediaPlaceholder", {}, "Image/video placeholder") : tt("template.noMedia", {}, "No image/video"))));
    const desc = String(window.FLOQRTemplateCopy?.description?.(template) || template.description || mediaLine || "").trim();
    const how = String(window.FLOQRTemplateCopy?.howitWorks?.(template, formatId) || "").trim();
    const descLabel = tt("template.descriptionLabel", {}, "Description");
    const howLabel = tt("template.howItWorks", {}, "How it works");
    const tagLabel = tt("template.tagLabel", {}, "Tag");
    const chars = [
      template.category,
      template.priceCents ? (template.priceLabel || `$${(Number(template.priceCents) / 100).toFixed(2)}`) : null,
      template.scope,
      Number(template.popularity || template.usageCount || 0) > 0 ? tt("template.popular", {}, "Popular") : null
    ].filter(Boolean);
    return `<article class="template template-select-card ${esc(template.className || "neon")} ${selected ? "selected" : ""}" data-template-id="${esc(template.id)}" data-soccer-team-id="${esc(template.sport === "soccer" && template.id !== "soccerJersey" ? template.id : "")}">
      <header class="template-select-head">
        <h4 class="name">${esc(template.name)}</h4>
        <span class="template-select-dim" title="${esc(tt("template.renderDimHint", {}, "Primary venue LED size"))}">${esc(dim)}</span>
      </header>
      ${templateLedPreviewHtml(template, {formatId})}
      <div class="template-select-copy">
        ${desc ? `<p class="template-select-desc"><span class="template-copy-label">${esc(descLabel)}:</span> ${esc(desc)}</p>` : ""}
        ${how ? `<p class="template-select-howitworks"><span class="template-copy-label">${esc(howLabel)}:</span> ${esc(how)}</p>` : ""}
        <div class="template-select-tags-line"><span class="template-copy-label">${esc(tagLabel)}:</span><div class="tag-row template-select-tag-chips">${tags.length ? tags.map(tag => `<span>${esc(tag)}</span>`).join("") : `<span class="template-tag-empty">${esc(tt("template.noTags", {}, "None"))}</span>`}</div></div>
      </div>
      <div class="tag-row template-select-meta">${chars.map(c => `<span>${esc(c)}</span>`).join("")}${sizeChips.map(label => `<span>${esc(label)}</span>`).join("")}${letterChips.map(label => `<span title="${esc(tt("template.letterFitHint", {}, "Max letters for ~1–3 m viewing on this LED size"))}">${esc(label)}</span>`).join("")}</div>
      <div class="button-row template-card-actions">
        <button type="button" class="primary" data-template-open="${esc(template.id)}">${esc(tt("template.use", {}, "Use"))}</button>
        ${templateBackgroundCanBeCustomized(template) ? `<button type="button" data-template-customize="${esc(template.id)}">${esc(tt("template.customizeBackground", {}, "Customize Background"))}</button>` : ""}
      </div>
    </article>`;
  }
  function variantCard(variant = {}, scope = "community") {
    const base = getTemplate(variant.baseTemplateId || "blackwhite");
    const selected = selectedTemplateVariant && (selectedTemplateVariant.id || selectedTemplateVariant.variantId) === (variant.id || variant.variantId);
    const formatId = primaryTemplateFormat(base);
    const dim = formatDimLabel(formatId);
    const scopeLabel = scope === "mine"
      ? tt("template.variantScopeMine", {}, "Personal")
      : scope === "club"
        ? tt("template.variantScopeClub", {}, "Club approved")
        : (variant.ownerDisplayName || tt("template.variantScopeCommunity", {}, "Community"));
    const baseDesc = String(window.FLOQRTemplateCopy?.description?.(base) || base.description || "").trim();
    const desc = [variant.baseTemplateName || base.name, scopeLabel, baseDesc].filter(Boolean).join(" · ");
    const how = String(window.FLOQRTemplateCopy?.howitWorks?.(base, formatId) || "").trim();
    const tags = Array.from(new Set([...(variant.tags || []), ...publicTagsForTemplate(base)])).slice(0, 12);
    const descLabel = tt("template.descriptionLabel", {}, "Description");
    const howLabel = tt("template.howItWorks", {}, "How it works");
    const tagLabel = tt("template.tagLabel", {}, "Tag");
    return `<article class="template template-select-card ${esc(base.className || "neon")} ${selected ? "selected" : ""}" data-variant-id="${esc(variant.id || variant.variantId || "")}" data-base-template-id="${esc(variant.baseTemplateId || base.id)}">
      <header class="template-select-head">
        <h4 class="name">${esc(variant.variantName || tt("template.variantSavedBackground", {}, "Saved Background"))}</h4>
        <span class="template-select-dim">${esc(dim)}</span>
      </header>
      ${templateLedPreviewHtml(base, {
        formatId,
        backgroundUrl: variant.backgroundUrl || "",
        backgroundColor: variant.backgroundColor || "",
        backgroundGradient: variant.backgroundGradient || ""
      })}
      <div class="template-select-copy">
        ${desc ? `<p class="template-select-desc"><span class="template-copy-label">${esc(descLabel)}:</span> ${esc(desc)}</p>` : ""}
        ${how ? `<p class="template-select-howitworks"><span class="template-copy-label">${esc(howLabel)}:</span> ${esc(how)}</p>` : ""}
        <div class="template-select-tags-line"><span class="template-copy-label">${esc(tagLabel)}:</span><div class="tag-row template-select-tag-chips">${tags.length ? tags.map(tag => `<span>${esc(tag)}</span>`).join("") : `<span class="template-tag-empty">${esc(tt("template.noTags", {}, "None"))}</span>`}</div></div>
      </div>
      <div class="tag-row template-select-meta"><span>${esc(scopeLabel)}</span></div>
      <div class="button-row template-card-actions">
        <button type="button" class="primary" data-variant-open="${esc(variant.id || variant.variantId || "")}">${esc(tt("template.use", {}, "Use"))}</button>
      </div>
    </article>`;
  }
  async function renderTemplates() {
    const grid = byId("templateGrid"); if (!grid) return; grid.innerHTML = "";
    await ensureVenueTemplateTags();
    const query = (byId("templateSearch")?.value || "").trim().toLowerCase();
    const discoveryQuery = query || templateContextQuery();
    const locationFormats = getLocation().displayScreenFormatIds || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || ["led-96x48"];
    const location = getLocation() || {};
    const venueSpecificIds = Object.values(templates || {}).filter(template => (template.venueIds || []).includes(locationId())).map(template => template.id).filter(Boolean);
    const standardTemplateIds = location.restrictTemplatesToLocationSet
      ? (window.SHOUTOUT_STANDARD_TEMPLATE_IDS || []).filter(id => String(id).startsWith("soccer") || getTemplate(id)?.seasonal === true)
      : (window.SHOUTOUT_STANDARD_TEMPLATE_IDS || []);
    const alwaysInclude = location.restrictTemplatesToLocationSet ? [] : ["blackwhite"];
    const ids = Array.from(new Set([...alwaysInclude, ...(location.templates || []), ...venueSpecificIds, ...standardTemplateIds]))
      .map(id => (/^soccer/i.test(id) && id !== "soccerJersey" ? "soccerJersey" : id));
      const official = ids.map(id => ({id, data:getTemplate(id), title:getTemplate(id).name, searchText:templateSearchText(getTemplate(id)), visibility:"public", type:"officialTemplate", sourceType:"approvedShoutOut"}))
      .filter((record, index, arr) => arr.findIndex(row => row.id === record.id) === index)
      .filter(record => String(record.data.status || "active") === "active" && window.FLOQRScreenDatapoints?.templateFitsVenue?.(record.data, location) !== false)
      .filter(record => record.data?.masterAdminOnly !== true || isMasterAdminViewer());
    const soccerPhotoHits = matchingSoccerPhotoTeams(query || discoveryQuery);
    if (soccerPhotoHits.length) {
      const extra = soccerPhotoHits
        .filter(team => !official.some(row => row.id === team.id))
        .map(team => ({id: team.id, data: team, title: team.name, searchText: templateSearchText(team), visibility: "public", type: "officialTemplate", sourceType: "approvedShoutOut"}));
      official.splice(0, 0, ...extra);
    }
    // If search matches a soccer club/nation, ensure Soccer Jersey appears once.
    if (query) {
      const teamHits = window.FLOQRFindSoccerTeamsMatching?.(query) || [];
      if (teamHits.length && !official.some(row => row.id === "soccerJersey" || row.data?.consolidatedTemplateId === "soccerJersey")) {
        const soccer = getTemplate("soccerJersey");
        if (soccer && !soccerPhotoHits.length) official.unshift({id:"soccerJersey", data:soccer, title:soccer.name, searchText:templateSearchText(soccer), visibility:"public", type:"officialTemplate", sourceType:"approvedShoutOut"});
      }
    }
    const club = (templateVariants.club || []).filter(x => String(x.status || "active") === "active");
    const mine = (templateVariants.mine || []).filter(x => String(x.status || "active") === "active" && patronVariantAllowedAtClub(x));
    const community = (templateVariants.community || []).filter(x => String(x.visibility || "") === "public" && String(x.status || "active") === "active" && x.ownerUid !== currentUser?.uid && patronVariantAllowedAtClub(x));
    const allVariants = [...club, ...mine, ...community];
    const rankTemplate = (record) => {
      const data = record.data || {};
      const q = discoveryQuery;
      const name = String(data.name || data.variantName || record.title || "").toLowerCase();
      let score = Number(data.popularity || data.usageCount || 0);
      if (data.id === "blackwhite" || data.isDefault) score += 50;
      if (q && name.startsWith(q)) score += 40;
      else if (q && name.includes(q)) score += 20;
      if (q && (data.tags || []).some(tag => String(tag).toLowerCase().includes(q))) score += 15;
      if ((data.venueIds || []).includes(locationId())) score += 10;
      return score;
    };
    if (!discoveryQuery) {
      const defaultRecord = official.find(record => record.id === "blackwhite") || official.find(record => !record.data.priceCents) || official[0];
      const exclusiveRecords = official.filter(record => record !== defaultRecord && (record.data.venueIds || []).includes(locationId()));
      const seasonalRecords = official.filter(record => record !== defaultRecord && record.data.seasonal === true && !exclusiveRecords.includes(record));
      const venueName = location.brandName || location.locationName || "";
      grid.innerHTML = `
        <section class="template-section template-section-default">
          <div class="section-heading-row template-heading-row">
            <h3 data-floqr-help-id="help-default-template">${esc(tt("template.defaultSection", {}, "Default Template"))}</h3>
          </div>
          <div class="template-grid template-select-grid">${defaultRecord ? templateCard(defaultRecord.data) : `<div class="empty">${esc(tt("template.noDefaultAvailable", {}, "No default template is available."))}</div>`}</div>
        </section>
        ${exclusiveRecords.length ? `<section class="template-section template-section-exclusive">
          <h3>${esc(tt("template.venueExclusive", {venue: venueName}, `Exclusive at ${venueName}`))}</h3>
          <div class="template-grid template-select-grid">${exclusiveRecords.map(record => templateCard(record.data)).join("")}</div>
        </section>` : ""}
        ${seasonalRecords.length ? `<section class="template-section template-section-seasonal">
          <h3>${esc(tt("template.seasonalSection", {}, "Seasonal"))}</h3>
          <div class="template-grid template-select-grid">${seasonalRecords.map(record => templateCard(record.data)).join("")}</div>
        </section>` : ""}
        ${club.length ? `<section class="template-section"><h3>${esc(tt("template.clubApproved", {}, "Club-Approved Backgrounds"))}</h3><p class="sub small" data-keep-visible="true">${esc(tt("template.clubApprovedHint", {}, "Customized by this club's admins."))}</p><div class="template-grid template-select-grid">${club.map(variant => variantCard(variant, "club")).join("")}</div></section>` : ""}
        ${clubAllowsPatronBackgroundEditing() ? "" : `<p class="template-background-policy-note">${esc(tt("template.clubCustomizationPolicy", {}, "This club has disabled patron background customization. Original and club-approved templates remain available."))}</p>`}`;
      window.FLOQRBotDee?.ensureTemplateMode?.();
    } else {
      const [officialRecords, clubRecords, mineRecords, communityRecords] = window.floqrSearch ? await Promise.all([
        window.floqrSearch(discoveryQuery, {records:official, db, currentUser, profile:cachedUserProfile, role:"patron", source:"templates"}),
        window.floqrSearch(discoveryQuery, {records:club.map(x => ({id:x.id, data:x, title:x.variantName, searchText:variantSearchText(x), visibility:"club", ownerUid:x.ownerUid, type:"clubTemplateVariant", sourceType:"clubTemplateVariant"})), db, currentUser, profile:cachedUserProfile, role:"patron", source:"templates"}),
        window.floqrSearch(discoveryQuery, {records:mine.map(x => ({id:x.id, data:x, title:x.variantName, searchText:variantSearchText(x), visibility:"private", ownerUid:x.ownerUid, type:"publicTemplateVariant", sourceType:"publicTemplateVariant"})), db, currentUser, profile:cachedUserProfile, role:"patron", source:"templates"}),
        window.floqrSearch(discoveryQuery, {records:community.map(x => ({id:x.id, data:x, title:x.variantName, searchText:variantSearchText(x), visibility:"public", ownerUid:x.ownerUid, type:"publicTemplateVariant", sourceType:"publicTemplateVariant"})), db, currentUser, profile:cachedUserProfile, role:"patron", source:"templates"})
      ]) : [official.filter(record => record.searchText.includes(discoveryQuery)), club.filter(x => variantSearchText(x).includes(discoveryQuery)).map(x => ({id:x.id, data:x})), mine.filter(x => variantSearchText(x).includes(discoveryQuery)).map(x => ({id:x.id, data:x})), community.filter(x => variantSearchText(x).includes(discoveryQuery)).map(x => ({id:x.id, data:x}))];
      const sortHits = rows => [...rows].sort((a, b) => rankTemplate(b) - rankTemplate(a));
      const officialHtml = sortHits(officialRecords)
        .filter(record => !(soccerPhotoHits.length && record.id === "soccerJersey"))
        .map(record => templateCard(record.data)).join("");
      const clubHtml = sortHits(clubRecords).map(record => variantCard(record.data, "club")).join("");
      const mineHtml = sortHits(mineRecords).map(record => variantCard(record.data, "mine")).join("");
      const communityHtml = sortHits(communityRecords).map(record => variantCard(record.data, "community")).join("");
      grid.innerHTML = `
        <section class="template-section"><h3>${esc(tt("template.matchingOfficial", {}, "Matching Official FLOQR Templates"))}</h3><div class="template-grid template-select-grid">${officialHtml || `<div class="empty">${esc(tt("template.noOfficialMatch", {}, "No official templates matched."))}</div>`}</div></section>
        ${clubHtml ? `<section class="template-section"><h3>${esc(tt("template.matchingClubApproved", {}, "Matching Club-Approved Backgrounds"))}</h3><div class="template-grid template-select-grid">${clubHtml}</div></section>` : ""}
        ${mineHtml ? `<section class="template-section"><h3>${esc(tt("template.myMatchingBackgrounds", {}, "My Matching Backgrounds"))}</h3><div class="template-grid template-select-grid">${mineHtml}</div></section>` : ""}
        ${communityHtml ? `<section class="template-section"><h3>${esc(tt("template.matchingCommunity", {}, "Matching Community Backgrounds"))}</h3><div class="template-grid template-select-grid">${communityHtml}</div></section>` : ""}
        ${clubAllowsPatronBackgroundEditing() ? "" : `<p class="template-background-policy-note">${esc(tt("template.clubCustomizationPolicyNote", {}, "This club has disabled patron background customization."))}</p>`}`;
    }
    window.FLOQRHelpAttach?.mountAll?.(grid);
    mountTemplateLedPreviews(grid);
    grid.querySelectorAll("[data-template-open]").forEach(btn => btn.addEventListener("click", event => {
      event.stopPropagation();
      const query = (byId("templateSearch")?.value || "").trim();
      selectedTemplate = normalizeSoccerTemplateSelection(btn.dataset.templateOpen, query);
      selectedTemplateVariant = null;
      if (selectedTemplate === "soccerJersey") {
        const teamId = btn.closest("[data-soccer-team-id]")?.dataset.soccerTeamId || btn.dataset.templateOpen;
        const hit = (window.FLOQRFindSoccerTeamsMatching?.(query) || [])[0];
        populateSoccerTeamSelect((/^soccer/i.test(teamId) && teamId !== "soccerJersey" ? teamId : "") || hit?.id || byId("soccerTeamId")?.value || "");
      }
      updateTemplateSummary();
      goToEditor();
    }));
    // s3.5.057: patrons open FLOQR Studio (Design Background with AI) from a template card.
    grid.querySelectorAll("[data-template-customize]").forEach(btn => btn.addEventListener("click", async event => {
      event.stopPropagation();
      const template = getTemplate(btn.dataset.templateCustomize);
      if (!template) return;
      await openStudioForTemplate(template);
    }));
    grid.querySelectorAll("[data-variant-open]").forEach(btn => btn.addEventListener("click", event => {
      event.stopPropagation();
      const variant = allVariants.find(x => (x.id || x.variantId) === btn.dataset.variantOpen);
      if (!variant) return;
      selectedTemplate = variant.baseTemplateId || "blackwhite";
      selectedTemplateVariant = variant;
      updateTemplateSummary();
      goToEditor();
    }));
  }
  function updateTemplateSummary() {
    const t = getTemplate();
    document.body.dataset.selectedTemplate = t.id || selectedTemplate;
    document.body.classList.toggle("template-media-unavailable", !currentTemplateSupportsMedia());
    const variant = selectedTemplateVariant;
    const venueFormats = getLocation()?.displayScreenFormatIds || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || [];
    const supportedFormats = window.FLOQRTextLayout?.supportedFormatIds?.(t, venueFormats) || venueFormats;
    const textCompatibility = L("pa.ofVenueDisplaySizesSupportedThe", "{supported} of {total} venue display sizes supported; the exact text limit updates after you choose the display.", {supported: supportedFormats.length, total: venueFormats.length});
    const backgroundLabel = variant?.variantScope === "club" ? L("pa.clubApprovedBackground", "Club-approved background") : t.backgroundEditable === false ? L("pa.backgroundLocked", "Background locked") : clubAllowsPatronBackgroundEditing() ? L("pa.backgroundEditable", "Background editable") : L("pa.originalBackgroundOnly", "Original background only");
    const formatId = primaryTemplateFormat(t);
    const desc = variant
      ? L("pa.lockedOfficialLayout", "Locked official layout: {layout}. Background customized by {owner}.", {layout: variant.baseTemplateName || t.name, owner: variant.ownerDisplayName || L("pa.you", "you")})
      : (window.FLOQRTemplateCopy?.description?.(t) || t.description || L("pa.templateSelected", "Template selected."));
    const how = window.FLOQRTemplateCopy?.howitWorks?.(t, formatId) || "";
    const tags = publicTagsForTemplate(t);
    const descLabel = tt("template.descriptionLabel", {}, "Description");
    const howLabel = tt("template.howItWorks", {}, "How it works");
    const tagLabel = tt("template.tagLabel", {}, "Tag");
    byId("selectedTemplateSummary").innerHTML = `<h3>${esc(variant?.variantName || t.name)}</h3>
      <div class="template-select-copy">
        <p class="template-select-desc"><span class="template-copy-label">${esc(descLabel)}:</span> ${esc(desc)}</p>
        ${how ? `<p class="template-select-howitworks"><span class="template-copy-label">${esc(howLabel)}:</span> ${esc(how)}</p>` : ""}
        <div class="template-select-tags-line"><span class="template-copy-label">${esc(tagLabel)}:</span><div class="tag-row template-select-tag-chips">${tags.length ? tags.map(tag => `<span>${esc(tag)}</span>`).join("") : `<span class="template-tag-empty">${esc(tt("template.noTags", {}, "None"))}</span>`}</div></div>
      </div>
      <p class="sub small">${esc(textCompatibility)}</p>
      <div class="badge-row"><span>${esc(t.category || L("pa.shared", "Shared"))}</span><span>${esc(t.mediaMode || (t.supportsMedia ? tt("template.mediaPlaceholder", {}, "Image/video placeholder") : tt("template.noMedia", {}, "No image/video")))}</span>${t.priceCents ? `<span>${esc(t.priceLabel || `$${(Number(t.priceCents) / 100).toFixed(2)}`)}</span>` : ""}<span>${esc(backgroundLabel)}</span>${variant ? `<span>${esc(variant.visibility || L("pa.private", "private"))}</span>` : ""}</div>`;
    updateMediaEditorForTemplate();
  }
  function displayUrl(payload, id=locationId()) {
    const url = new URL("./display.html", window.location.href);
    url.searchParams.set("location", id);
    if(payload){
      url.searchParams.set("main",payload.mainText||"");
      url.searchParams.set("sub",payload.subText||"");
      url.searchParams.set("template",payload.template||"neon");
      url.searchParams.set("media",payload.mediaUrl||"");
      url.searchParams.set("mediaType",payload.mediaType||"");
      url.searchParams.set("mediaFit",payload.mediaFit||"contain");
      url.searchParams.set("screenFormatId",payload.screenFormatId||"");
      url.searchParams.set("selectedMediaVersion",payload.selectedMediaVersion||"");
      url.searchParams.set("trimStart",payload.trimStart||"");
      url.searchParams.set("trimEnd",payload.trimEnd||"");
      url.searchParams.set("trimmedDuration",payload.trimmedDuration||"");
      url.searchParams.set("backgroundUrl",payload.backgroundUrl||"");
      if (payload.backgroundFit) url.searchParams.set("backgroundFit", payload.backgroundFit);
      url.searchParams.set("backgroundColor",payload.backgroundColor||"");
      url.searchParams.set("backgroundGradient",payload.backgroundGradient||"");
      if (payload.jerseyTeamId) url.searchParams.set("jerseyTeamId", payload.jerseyTeamId);
      if (payload.jerseyTeamLabel) url.searchParams.set("jerseyTeamLabel", payload.jerseyTeamLabel);
      if (payload.jerseyPrimary) url.searchParams.set("jerseyPrimary", payload.jerseyPrimary);
      if (payload.jerseySecondary) url.searchParams.set("jerseySecondary", payload.jerseySecondary);
      if (payload.jerseyAccent) url.searchParams.set("jerseyAccent", payload.jerseyAccent);
      if (payload.jerseyPlateInk) url.searchParams.set("jerseyPlateInk", payload.jerseyPlateInk);
      if (payload.jerseyOverlayWordmark) url.searchParams.set("jerseyOverlayWordmark", "1");
      if (payload.jerseyCssBack != null) url.searchParams.set("jerseyCssBack", payload.jerseyCssBack ? "1" : "0");
      if (payload.attribution) url.searchParams.set("attribution", payload.attribution);
      if (payload.includeAttribution) url.searchParams.set("includeAttribution", "1");
      if (payload.attributionChoice) url.searchParams.set("attributionChoice", payload.attributionChoice);
      if (payload.jerseyPatronName) url.searchParams.set("jerseyPatronName", payload.jerseyPatronName);
      if (payload.nflDualLayout) url.searchParams.set("nflDualLayout", "1");
      if (payload.nbaDualFaces) url.searchParams.set("nbaDualFaces", "1");
      if (payload.nbaJerseyPair) url.searchParams.set("nbaJerseyPair", "1");
      if (payload.frontBackgroundUrl) url.searchParams.set("frontBackgroundUrl", payload.frontBackgroundUrl);
      if (payload.backBackgroundUrl) url.searchParams.set("backBackgroundUrl", payload.backBackgroundUrl);
      if (payload.jerseyColorway) url.searchParams.set("jerseyColorway", payload.jerseyColorway);
      if (payload.overlayInk) url.searchParams.set("overlayInk", payload.overlayInk);
      if (payload.overlayOutline) url.searchParams.set("overlayOutline", payload.overlayOutline);
      if (payload.pairMessageTheme) url.searchParams.set("pairMessageTheme", payload.pairMessageTheme);
      if (payload.sport) url.searchParams.set("sport", payload.sport);
      if (payload.soccerNameSource) url.searchParams.set("soccerNameSource", payload.soccerNameSource);
      if (payload.ballerCard) url.searchParams.set("ballerCard", "1");
      if (payload.ballerAlert) url.searchParams.set("ballerAlert", "1");
      if (payload.ballerFaceScale != null) url.searchParams.set("ballerFaceScale", String(payload.ballerFaceScale));
      if (payload.ballerFaceObjectPositionY != null) url.searchParams.set("ballerFaceObjectPositionY", String(payload.ballerFaceObjectPositionY));
      url.searchParams.set("preview", "1");
      if (Array.isArray(payload.teamMembers) && payload.teamMembers.length) url.searchParams.set("teamMembers", JSON.stringify(payload.teamMembers));
      if (payload.stadiumMessage) url.searchParams.set("stadiumMessage", payload.stadiumMessage);
    }
    return url.href;
  }
  function updatePreview() {
    const frame=byId("previewFrame");
    const mediaField = byId("shoutoutMediaUrl");
    // Prefer cutout/Storage URL; fall back to local object URL so the selected photo shows immediately.
    const mediaUrl = mediaField?.value.trim()
      || mediaField?.dataset.previewUrl
      || lastValidBallerFace?.previewUrl
      || byId("mediaUrl")?.value.trim()
      || "";
    const mediaType = byId("shoutoutMediaType")?.value.trim() || (mediaUrl ? "image" : "");
    const textCaps = templateDisplayCaps();
    const themePayload = isFootballTeamIntro() ? footballThemePayload() : {};
    const backgroundPayload = isFootballTeamIntro() ? footballBackgroundPayload() : {};
    const jerseyPayload = soccerJerseyPayloadFields();
    const ballerPayload = ballerCardPayloadFields();
    const previewPayload = {
      mainText:fitTemplateText((ballerPayload.mainText || byId("mainText")?.value.trim()||"SHOUTOUT!"), "main"),
      subText:fitTemplateText((ballerPayload.subText || byId("subText")?.value.trim()||""), "sub"),
      mediaUrl,
      mediaType,
      mediaFit:byId("shoutoutMediaFit")?.value || (isBallerAlertTemplate() ? "cover" : "contain"),
      screenFormatId:byId("shoutoutScreenFormat")?.value || selectedScreenFormatId,
      selectedMediaVersion:byId("aiSelectedMediaVersion")?.value || "",
      trimStart:byId("aiTrimStart")?.value || "",
      trimEnd:byId("aiTrimEnd")?.value || "",
      trimmedDuration:byId("aiTrimmedDuration")?.value || "",
      template:jerseyPayload.template || selectedTemplate,
      textLayoutVersion:window.FLOQRTextLayout?.version || "",
      maxMainCharacters:textCaps.main,
      maxSubCharacters:textCaps.sub,
      lineCount:textCaps.lineCount,
      maxCharactersPerLine:textCaps.perLine,
      mainTextSizePercent:textCaps.mainTextSizePercent,
      subTextSizePercent:textCaps.subTextSizePercent,
      backgroundUrl:ballerPayload.backgroundUrl || jerseyPayload.backgroundUrl || (isFootballTeamIntro() ? (backgroundPayload.backgroundUrl || selectedTemplateVariant?.backgroundUrl || "") : (selectedTemplateVariant?.backgroundUrl || "")),
      backgroundFit: jerseyPayload.backgroundUrl
        ? ""
        : ((selectedTemplateVariant?.backgroundUrl || backgroundPayload.backgroundUrl) ? (byId("shoutoutMediaFit")?.value || "contain") : ""),
      backgroundColor:isFootballTeamIntro() ? (backgroundPayload.backgroundColor || selectedTemplateVariant?.backgroundColor || "") : (selectedTemplateVariant?.backgroundColor || ""),
      backgroundGradient:selectedTemplateVariant?.backgroundGradient || "",
      teamMembers:isFootballTeamIntro() ? footballTeamDraftMembers() : [],
      animationDurationSeconds:isFootballTeamIntro() ? 20 : null,
      stadiumMessage:isFootballTeamIntro() ? String(byId("footballTeamMessage")?.value || "").trim().slice(0, Number(textCaps.maxStadiumCharacters || 54)) : "",
      skipFinaleLineup:!!textCaps.skipFinaleLineup,
      aiPortraitMotion:!!byId("footballAiTreatment")?.checked,
      ...themePayload,
      ...jerseyPayload,
      ...ballerPayload
    };
    if (isSoccerJerseyTemplate() && !isNflDualJerseyTemplate()) {
      const typedName = graphemes(String(soccerNameFromSource() || "").toUpperCase()).slice(0, 8).join("");
      const typedMark = glyphCap(byId("soccerJerseyNumber")?.value || "", 2);
      const typedState = getTemplate()?.jerseyStateField
        ? String(byId("jerseyState")?.value || "").toUpperCase().replace(/[^A-Z0-9 '&-]/g, "").slice(0, 16)
        : "";
      if (typedName) previewPayload.mainText = typedName;
      if (typedMark) previewPayload.subText = typedMark;
      if (typedState) previewPayload.jerseyTeamLabel = typedState;
      previewPayload.jerseyPatronName = typedName || previewPayload.jerseyPatronName || "";
    }
    if (isUseShoutOutPlaceholder(previewPayload.mainText) && previewPayload.jerseyPatronName) {
      previewPayload.mainText = String(previewPayload.jerseyPatronName).toUpperCase();
    }
    if(frame) {
      const format = window.FLOQR_DISPLAY_FORMATS?.[previewPayload.screenFormatId];
      if (window.FLOQRBoardFrame) {
        window.FLOQRBoardFrame.mount(frame, previewPayload.screenFormatId);
      } else if (format) {
        frame.style.aspectRatio = `${format.pixelWidth} / ${format.pixelHeight}`;
        frame.style.height = "auto";
      }
      const paint = () => {
        try { frame.contentWindow?.renderShoutOutDisplay?.(previewPayload); } catch (error) {}
      };
      frame.onload = paint;
      // Blob previews must be painted via renderShoutOutDisplay — query-string media can be dropped by safeUrl length/host checks.
      const nextSrc = displayUrl(previewPayload, locationId());
      if (frame.getAttribute("src") === nextSrc) {
        paint();
      } else {
        frame.src = nextSrc;
        // Immediate paint when the same display.html document is still live.
        paint();
      }
    }
  }
  window.updatePreview = updatePreview;
  window.isBallerAlertTemplate = isBallerAlertTemplate;
  window.isBallerCardTemplate = isBallerCardTemplate;
  window.syncBallerCardFields = syncBallerCardFields;
  window.processBallerFaceSelection = processBallerFaceSelection;
  window.setBallerFaceStatus = setBallerFaceStatus;
  window.retryBallerPortraitMask = retryBallerPortraitMask;
  Object.defineProperty(window, "lastValidBallerFace", {
    configurable: true,
    get() { return lastValidBallerFace; },
    set(value) { lastValidBallerFace = value; }
  });
  Object.defineProperty(window, "ballerFaceRequestSeq", {
    configurable: true,
    get() { return ballerFaceRequestSeq; },
    set(value) { ballerFaceRequestSeq = Number(value) || 0; }
  });

  let shoutoutPreviewTimer = null;
  function closeShoutoutPreviewModal() {
    const modal = byId("shoutoutPreviewModal");
    if (shoutoutPreviewTimer) clearTimeout(shoutoutPreviewTimer);
    shoutoutPreviewTimer = null;
    if (modal) {
      modal.classList.add("hidden");
      modal.setAttribute("aria-hidden", "true");
    }
  }

  function openShoutoutPreviewModal() {
    const modal = byId("shoutoutPreviewModal");
    if (!modal) return;
    updatePreview();
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
    byId("closeShoutoutPreviewBtn")?.focus?.();
    if (shoutoutPreviewTimer) clearTimeout(shoutoutPreviewTimer);
    shoutoutPreviewTimer = setTimeout(closeShoutoutPreviewModal, isFootballTeamIntro() ? 20000 : 5000);
  }

  function clearConfirmationTimers() {
    if (confirmationReturnTimer) clearTimeout(confirmationReturnTimer);
    if (confirmationCountdownTimer) clearInterval(confirmationCountdownTimer);
    confirmationReturnTimer = null;
    confirmationCountdownTimer = null;
  }

  function returnToMainFromConfirmation() {
    clearConfirmationTimers();
    if (pendingCheckoutUrl) {
      const url = pendingCheckoutUrl;
      pendingCheckoutUrl = "";
      let destHost = "";
      try { destHost = new URL(url, window.location.href).host; } catch (_) { destHost = "checkout"; }
      logShoutoutPageCall("checkoutRedirect", {
        force: true,
        destHost,
        locationId: chosenShoutoutLocationId(),
        template: chosenShoutoutTemplateId() || selectedTemplate || "",
        sourcePage: "confirmationPage"
      });
      window.location.assign(url);
      return;
    }
    resetShoutoutTrail();
    showPage("categoryPage");
  }

  function goToMinglFromConfirmation() {
    clearConfirmationTimers();
    setText("confirmationRedirectStatus", L("pa.openingMingl", "Opening Mingl..."));
    showMinglLanding();
  }

  function goToBartrFromConfirmation() {
    clearConfirmationTimers();
    window.location.href = "./commerce.html?from=search";
  }

  function editSubmittedShoutout() {
    clearConfirmationTimers();
    pendingCheckoutUrl = "";
    setText("confirmationRedirectStatus", "");
    goToEditor();
  }

  function showShoutoutConfirmation(payload, location, template, options = {}) {
    const loc = location || {};
    const formatId = payload.screenFormatId || selectedScreenFormatId || "";
    const formatLabel = payload.screenFormatLabel
      || window.FLOQR_DISPLAY_FORMATS?.[formatId]?.label
      || formatId
      || "—";
    const address = payload.fullAddress
      || payload.locationAddress
      || window.FLOQRAddress?.fullAddress?.(loc)
      || [loc.streetAddress, [loc.city, loc.region].filter(Boolean).join(", "), loc.postalCode, loc.country].filter(Boolean).join(", ")
      || "—";
    setText("confirmRef", payload.referenceNumber);
    setText("confirmClub", loc.locationName || payload.locationName || loc.brandName || "—");
    setText("confirmAddress", address || "—");
    setText("confirmScreenSize", formatLabel);
    setText("confirmTemplate", template?.name || payload.templateName || "—");
    const paidBlock = byId("confirmPaidBlock");
    if (paidBlock) {
      const showPaid = !!options.paidAtIso || !!payload.paidAtIso;
      paidBlock.classList.toggle("hidden", !showPaid);
      if (showPaid) {
        setText("confirmPaidAt", options.paidAtIso || payload.paidAtIso || "—");
        setText("confirmInvoice", options.invoiceNumber || payload.invoiceNumber || "—");
        const cents = Number(options.amountCents ?? payload.amountCents ?? 0);
        setText("confirmPaidTotal", cents ? `$${(cents / 100).toFixed(2)}` : "—");
      }
    }
    const redirectMs = Math.max(0, Number(options.redirectMs ?? 15000));
    const redirectLabel = options.redirectLabel || L("pa.returningToSearch", "Returning to Search");
    const onRedirect = typeof options.onRedirect === "function" ? options.onRedirect : returnToMainFromConfirmation;
    let secondsRemaining = Math.max(1, Math.round(redirectMs / 1000));
    setText("confirmationCountdown", String(secondsRemaining));
    setText("confirmationRedirectStatus", L("pa.inSeconds", "{action} in {seconds} seconds...", {action: redirectLabel, seconds: secondsRemaining}));
    showPage("confirmationPage");
    clearConfirmationTimers();
    if (redirectMs <= 0) {
      onRedirect();
      return;
    }
    confirmationCountdownTimer = setInterval(() => {
      secondsRemaining -= 1;
      setText("confirmationCountdown", String(Math.max(secondsRemaining, 0)));
      setText("confirmationRedirectStatus", L("pa.inSeconds", "{action} in {seconds} seconds...", {action: redirectLabel, seconds: Math.max(secondsRemaining, 0)}));
      if (secondsRemaining <= 0) onRedirect();
    }, 1000);
    confirmationReturnTimer = setTimeout(onRedirect, redirectMs);
  }

  async function uploadShoutoutPhoto(referenceNumber) {
    if (!currentTemplateSupportsMedia()) return {};
    const file = byId("shoutoutPhoto")?.files?.[0];
    if (!file) return {};
    if (!storage) throw new Error(L("pa.firebaseStorageIsNotInitializedAdd", "Firebase Storage is not initialized. Add firebase-storage-compat.js and enable Storage."));
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(L("pa.onlyJpgPngAndWebpImages", "Only JPG, PNG, and WEBP images are allowed."));
    if (file.size > 8 * 1024 * 1024) throw new Error(L("pa.imageMustBe8mbOrSmaller", "Image must be 8MB or smaller."));
    setText("uploadStatus", L("pa.uploadingPhoto", "Uploading photo..."));
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `shoutouts/${currentUser.uid}/${referenceNumber || Date.now()}/original/${Date.now()}-${safeName}`;
    const ref = storage.ref().child(path);
    const snap = await ref.put(file, { contentType: file.type, customMetadata: { uploadedBy: currentUser.uid, referenceNumber } });
    const url = await snap.ref.getDownloadURL();
    setText("uploadStatus", L("pa.photoUploaded", "Photo uploaded."));
    return {
      mediaUrl: url,
      mediaType: "image",
      mediaFileName: file.name,
      mediaStoragePath: path,
      mediaUploadedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
  }

  async function uploadShoutoutMedia(referenceNumber) {
    if (!currentTemplateSupportsMedia()) return {};
    if (window.jadzUploadSelectedShoutoutMedia && byId("shoutoutMediaUpload")?.files?.[0]) {
      setText("uploadStatus", L("pa.uploadingMedia", "Uploading media..."));
      const media = await window.jadzUploadSelectedShoutoutMedia(referenceNumber);
      if (media?.mediaUrl) {
        setText("uploadStatus", `${media.mediaType === "video" ? "Video" : "Image"} uploaded.`);
        return media;
      }
    }
    return uploadShoutoutPhoto(referenceNumber);
  }

  function splitSuggestionValues(value) {
    if (Array.isArray(value)) return value.flatMap(splitSuggestionValues);
    if (value && typeof value === "object") return Object.values(value).flatMap(splitSuggestionValues);
    return String(value || "").split(/[,;|/]+/).map(x => x.trim()).filter(Boolean);
  }

  function profileSuggestionSignals() {
    const profile = cachedUserProfile || {};
    return {
      displayName:profile.displayName || currentUser?.displayName || "",
      city:profile.city || profile.locationCity || "",
      country:profile.country || "",
      interests:unique(splitSuggestionValues([profile.interests, profile.hobbies, profile.musicGenres, profile.favoriteMusic, profile.eventInterests, profile.favoriteBeverages, profile.priorTravels, profile.travelInterests, profile.futureTravelDestinations, profile.favoriteVenueTypes])).slice(0, 12)
    };
  }

  async function getPastShoutOutMemory() {
    if (!currentUser) return [];
    if (!pastShoutoutMemoryPromise) {
      pastShoutoutMemoryPromise = (async () => {
        try {
          const snap = await db.collection("shoutouts").where("submittedByUid", "==", currentUser.uid).limit(60).get();
          const rows = snap.docs.map(d => ({id:d.id, ...d.data()}))
            .sort((a, b) => Number(b.submittedAt?.seconds || b.paidAt?.seconds || 0) - Number(a.submittedAt?.seconds || a.paidAt?.seconds || 0));
          return rows.slice(0, 12).map(item => ({
            mainText:item.mainText || "",
            subText:item.subText || "",
            tone:item.tone || item.aiTone || "",
            template:item.templateName || item.template || "",
            location:item.locationName || item.clubName || ""
          }));
        } catch (error) {
          // Do not permanently cache a failed/empty load — auth race or rules denial must retry.
          pastShoutoutMemoryPromise = null;
          return window.FLOQRAccessNotice?.report("shoutouts", error) || [];
        }
      })();
    }
    return pastShoutoutMemoryPromise;
  }

  function templateDisplayCaps(template = getTemplate()) {
    const t = template || {};
    const formatId = byId("shoutoutScreenFormat")?.value || selectedScreenFormatId || getLocation()?.primaryDisplayScreenFormatId || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS?.[0] || "led-96x48";
    const resolved = window.FLOQRTextLayout?.resolve?.(t, formatId);
    if (resolved) return resolved;
    const cap = t.displayCaps || t.characterCaps || {};
    const isClassic = (t.id || selectedTemplate) === "blackwhite";
    const supportsMedia = !!(t.supportsMedia || t.supportsImage || t.supportsVideo);
    const main = Number(t.maxMainCharacters || cap.mainText || cap.main || (isClassic ? 45 : supportsMedia ? 48 : 60));
    const sub = Number(t.maxSubCharacters ?? cap.subText ?? cap.sub ?? (isClassic ? 15 : supportsMedia ? 42 : 60));
    const total = Number(t.maxMainCharacters || cap.total || (main + sub));
    return { supported:true, main, sub, total, lineCount:Number(t.lineCount || 1), perLine:Number(t.maxCharactersPerLine || main), maxMainCharacters:main, maxSubCharacters:sub, maxCharactersPerLine:Number(t.maxCharactersPerLine || main), mainTextSizePercent:Number(t.mainTextSizePercent || 20.8), subTextSizePercent:Number(t.subTextSizePercent || 7.8), formatId };
  }

  function cleanRecommendationText(value = "") {
    return String(value || "")
      .replace(/\b(?:tone|style)\s*:\s*[a-z0-9 /-]+\b/ig, "")
      .replace(/^\s*(?:tone|style)\s*[-:]\s*/i, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isClassicBlackWhiteTemplate(template = getTemplate()) {
    return String(template?.id || selectedTemplate || "") === "blackwhite";
  }

  function normalizeClassicBoardText(value = "") {
    return String(value || "")
      .normalize("NFC")
      .toUpperCase()
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Classic board look with emoji kept (e.g. Classic Halloween): uppercase letters, grapheme caps.
  function isEmojiClassicBoardTemplate(template = getTemplate()) {
    return template?.allowEmoji === true && window.FLOQRTextLayout?.profileId?.(template) === "classicBoard";
  }

  function fitTemplateText(value = "", type = "main") {
    const caps = templateDisplayCaps();
    const limit = Number(type === "sub" ? caps.sub : caps.main);
    const recommended = cleanRecommendationText(value);
    const cleaned = type === "main" && isEmojiClassicBoardTemplate() ? normalizeClassicBoardText(recommended) : recommended;
    if (caps.supported === false || limit <= 0) return "";
    if (isSoccerJerseyTemplate() && type === "sub") {
      // Soccer jersey mark: keep any characters, hard-cap at 2 glyphs.
      return glyphCap(cleaned, Math.min(2, limit));
    }
    if (isSoccerJerseyTemplate() && type === "main") {
      // NFL / PHILA pair: mainText is optional shoutout copy (emoji OK). Other soccer/NBA: jersey name.
      if (isJerseyShoutDualTemplate()) return glyphCap(cleaned, limit);
      return glyphCap(cleaned.toUpperCase(), limit);
    }
    if (isClassicBlackWhiteTemplate() && type === "main") {
      const normalized = normalizeClassicBoardText(cleaned);
      if (caps.lineCount <= 1) return graphemes(normalized).slice(0, limit).join("");
      const availableLines = caps.lineCount;
      const visibleLimit = Math.min(limit, caps.perLine * availableLines);
      const sourceLimit = visibleLimit + Math.max(0, availableLines - 1);
      const words = normalized.slice(0, sourceLimit).split(/\s+/).filter(Boolean);
      const rows = [];
      let line = "";
      words.forEach(word => {
        const chunks = [];
        for (let i = 0; i < word.length; i += caps.perLine) chunks.push(word.slice(i, i + caps.perLine));
        chunks.forEach(chunk => {
          const next = line ? `${line} ${chunk}` : chunk;
          if (next.length <= caps.perLine) line = next;
          else {
            if (line && rows.length < caps.lineCount) rows.push(line);
            line = chunk;
          }
        });
      });
      if (line && rows.length < caps.lineCount) rows.push(line);
      return rows.slice(0, caps.lineCount).join("\n");
    }
    if (type !== "main" || caps.lineCount <= 1) return glyphCap(cleaned, limit);
    const availableLines = caps.lineCount;
    const visibleLimit = Math.min(limit, caps.perLine * availableLines);
    const sourceLimit = visibleLimit + Math.max(0, availableLines - 1);
    const words = glyphCap(cleaned, sourceLimit).split(/\s+/).filter(Boolean);
    const rows = [];
    let lineGlyphs = [];
    words.forEach(word => {
      const wordGlyphs = graphemes(word);
      for (let i = 0; i < wordGlyphs.length; i += caps.perLine) {
        const chunk = wordGlyphs.slice(i, i + caps.perLine);
        const nextLen = lineGlyphs.length ? lineGlyphs.length + 1 + chunk.length : chunk.length;
        if (nextLen <= caps.perLine) {
          if (lineGlyphs.length) lineGlyphs.push(" ");
          lineGlyphs.push(...chunk);
        } else {
          if (lineGlyphs.length && rows.length < caps.lineCount) rows.push(lineGlyphs.join(""));
          lineGlyphs = chunk.slice();
        }
      }
    });
    if (lineGlyphs.length && rows.length < caps.lineCount) rows.push(lineGlyphs.join(""));
    return rows.slice(0, caps.lineCount).join("\n");
  }

  // Live typing must NOT run fitTemplateText: it trims and re-wraps, which deletes
  // spaces (and mid-word typing) on every keystroke. Only clamp raw length here.
  function clampMainTextWhileTyping(value = "") {
    const caps = templateDisplayCaps();
    if (caps.supported === false) return String(value || "");
    const maxRaw = Number(caps.main || 0) + Math.max(0, Number(caps.lineCount || 1) - 1);
    if (maxRaw <= 0) return String(value || "");
    if (isClassicBlackWhiteTemplate()) return String(value || "").slice(0, maxRaw);
    return graphemes(value).slice(0, maxRaw).join("");
  }

  function applyFittedMainText(input) {
    if (!input) return;
    const selectionStart = input.selectionStart;
    const selectionEnd = input.selectionEnd;
    const fitted = fitTemplateText(input.value, "main");
    if (input.value === fitted) return;
    input.value = fitted;
    if (typeof selectionStart === "number" && typeof selectionEnd === "number") {
      const cursor = Math.min(fitted.length, selectionStart);
      try { input.setSelectionRange(cursor, Math.min(fitted.length, selectionEnd)); } catch (_) {}
    }
  }

  function updateTemplateCharacterCapHint() {
    const hint = byId("templateCharacterCapHint");
    if (!hint) return;
    const caps = templateDisplayCaps();
    const t = getTemplate();
    const format = window.FLOQR_DISPLAY_FORMATS?.[caps.formatId] || {};
    const visibleCount = Array.from(String(byId("mainText")?.value || "").replace(/\r?\n/g, "")).length;
    if (caps.supported === false) {
      hint.textContent = L("pa.displayNotRecommended", "{display}: not recommended for {template}. {advice}", {display: format.label || caps.formatId, template: t.name || L("pa.thisTemplate", "this template"), advice: caps.advice || L("pa.chooseAnotherDisplaySize", "Choose another display size.")});
      hint.classList.add("text-limit-warning");
      return;
    }
    hint.classList.remove("text-limit-warning");
    hint.textContent = L("pa.displayCharacterHint", "{display}: {count}/{max} visible main-message characters. Lines: up to {lines}, about {perLine} characters per line; attribution/subtext allows {sub}. Words wrap automatically and recommendations use the same limits. Minimum planned letter height: {height} px.", {display: format.label || caps.formatId, count: visibleCount, max: caps.main, lines: caps.lineCount, perLine: caps.perLine, sub: caps.sub, height: caps.minimumFontPixels || L("pa.reviewed", "reviewed")});
  }

  function suggestionEventContext() {
    const selected = byId("shoutoutEventType")?.value || "";
    const loc = getLocation() || {};
    const text = `${byId("mainText")?.value || ""} ${byId("subText")?.value || ""}`.toLowerCase();
    if (selected) return selected;
    if (/birthday|bday/.test(text)) return "birthday";
    if (/vip|table|bottle/.test(text)) return "vip-table";
    if (/(r&b|rnb|soul)/.test(text) || (loc.genres || []).some(g => /r&b|rnb|soul/i.test(g))) return "rnb";
    if (/afro|afrobeats|fufu/.test(text) || (loc.genres || []).some(g => /afro/i.test(g))) return "afrobeats";
    if (/latin|reggaeton|salsa|bachata/.test(text) || (loc.genres || []).some(g => /latin|reggaeton|salsa|bachata/i.test(g))) return "latin-reggaeton";
    return loc.type || "general-party";
  }

  function buildFallbackPersonalizedSuggestions(context = {}) {
    const tone = String(context.tone || "party").toLowerCase();
    const main = String(context.mainText || "").trim();
    const sub = String(context.subText || "").trim();
    const profile = context.profileSignals || {};
    const name = (profile.displayName || "").split(/\s+/)[0] || "";
    const venue = getLocation()?.locationName || "tonight";
    const genres = (getLocation()?.genres || []).join(" ");
    const eventType = String(context.eventType || suggestionEventContext()).toLowerCase();
    const interests = (profile.interests || []).slice(0, 3).join(", ");
    const past = (context.pastShoutouts || []).find(item => item.mainText || item.subText) || {};
    const occasion = /birthday|bday/i.test(`${main} ${sub} ${eventType}`) ? "birthday" : /r&b|rnb|soul/.test(`${eventType} ${genres}`.toLowerCase()) ? "rnb" : /afro|fufu/.test(`${main} ${sub} ${eventType} ${genres}`.toLowerCase()) ? "afrobeats" : /latin|reggaeton|salsa|bachata/.test(`${eventType} ${genres}`.toLowerCase()) ? "latin" : /romantic|love/i.test(`${tone} ${eventType}`) ? "romantic" : /graduation|grad/i.test(`${tone} ${eventType}`) ? "graduation" : /vip|classy|table/i.test(`${tone} ${eventType}`) ? "vip" : "party";
    const seed = main || past.mainText || (occasion === "birthday" ? `HAPPY BIRTHDAY${name ? ` ${name.toUpperCase()}` : ""}!` : occasion === "graduation" ? "CONGRATS GRAD!" : occasion === "romantic" ? "LOVE IS IN THE ROOM" : "BIG ShoutOut TONIGHT!");
    const linesByOccasion = {
      birthday:[seed, `BIRTHDAY ENERGY FOR ${name ? name.toUpperCase() : "THE STAR"}!`, "MAKE THIS BIRTHDAY UNFORGETTABLE!", "VIP BIRTHDAY MOMENT!", "TONIGHT BELONGS TO THE BIRTHDAY STAR!"],
      rnb:[seed, "SLOW GROOVE. BIG MOOD.", "R&B LIGHTS FOR THE TABLE", "LOVE SONGS AND VIP MOMENTS", "THIS GROOVE IS OURS"],
      afrobeats:[seed, "AFROBEATS ENERGY ALL NIGHT", "FUFU, FRIENDS, AND BIG VIBES", "THE RHYTHM HAS ARRIVED", "FROM THE TABLE TO THE DANCE FLOOR"],
      latin:[seed, "LATIN HEAT ON THE FLOOR", "REGGAETON NIGHT. BIG ENERGY.", "SALSA STEPS AND VIP LIGHTS", "THIS NIGHT MOVES WITH US"],
      romantic:[seed, "LOVE, LIGHTS, AND A PERFECT NIGHT", "A ROMANTIC ShoutOut FOR TWO", "THIS MOMENT IS ALL LOVE", "SOFT LIGHTS. BIG LOVE."],
      graduation:[seed, "THE FUTURE STARTS TONIGHT!", "CONGRATS ON THE BIG WIN!", "GRADUATION ENERGY ALL NIGHT", "NEXT LEVEL STARTS NOW!"],
      vip:[seed, "VIP MOMENT. VIP ENERGY.", "THE TABLE EVERYONE SEES TONIGHT", "LUXURY ENERGY ALL NIGHT", "MAKE ROOM FOR VIP"],
      party:[seed, "BIG ShoutOut ENERGY ALL NIGHT", "TONIGHT BELONGS TO THIS CREW", "LOUD NIGHT. BRIGHT MOMENT.", "FLOQR PUT THIS ON THE BOARD"]
    };
    const subBase = sub || (interests ? `${interests} at ${venue}` : `Live at ${venue}`);
    return (linesByOccasion[occasion] || linesByOccasion.party).map((line, index) => ({
      mainText:fitTemplateText(line, "main"),
      subText:fitTemplateText(index === 0 ? subBase : index === 1 ? `${venue} audience match` : "Celebrate loud. Keep it classy.", "sub"),
      providerMode:window.FLOQR_AI_ENABLED ? "gemini-contextual-or-fallback" : "local-personalized-fallback"
    }));
  }

  async function buildPersonalizedShoutOutSuggestions(toneOverride = "") {
    const caps = templateDisplayCaps();
    const context = {
      mainText:byId("mainText")?.value || "",
      subText:byId("subText")?.value || "",
      templateId:selectedTemplate,
      clubLocationId:locationId(),
      eventType:suggestionEventContext(),
      tone:toneOverride || byId("shoutoutTone")?.value || "party",
      mainLimit:caps.main,
      subLimit:caps.sub,
      displayCaps:caps,
      venueGenres:getLocation()?.genres || [],
      profileSignals:profileSuggestionSignals(),
      pastShoutouts:await getPastShoutOutMemory()
    };
    const fallback = buildFallbackPersonalizedSuggestions(context);
    try {
      const ai = window.floqrSuggestShoutOutAsync ? await window.floqrSuggestShoutOutAsync(context) : null;
      const first = ai ? [{...fallback[0], ...ai}] : [];
      const seen = new Set();
      return [...first, ...fallback].filter(item => {
        item.mainText = fitTemplateText(item.mainText || item.main || "", "main");
        item.subText = fitTemplateText(item.subText || item.sub || "", "sub");
        const key = `${item.mainText}|${item.subText}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 5);
    } catch (error) {
      return fallback.slice(0, 5);
    }
  }

  function applySuggestionItem(item = {}) {
    const mainInput = byId("mainText");
    if (mainInput) mainInput.value = fitTemplateText(item.mainText || item.main || "", "main");
    const subInput = byId("subText");
    if (subInput && item.subText && !byId("includeAttribution")?.checked) subInput.value = fitTemplateText(item.subText || "", "sub");
    syncAttribution();
    const box = byId("shoutoutSuggestionBox");
    if (box) {
      box.classList.remove("hidden");
      box.innerHTML = `<strong>${esc(L("pa.improveMyShoutout", "Improve My ShoutOut"))}</strong><p>${esc(item.mainText || item.main || "")} - ${esc(item.subText || item.sub || "")}</p><small>${esc(providerModeLabel(item.providerMode || item.provider || "contextual"))}</small>`;
    }
    updatePreview();
  }

  function renderSuggestionButtons(targetId, suggestions = [], emptyText = "") {
    const list = byId(targetId);
    if (!list) return;
    const caps = templateDisplayCaps();
    list.innerHTML = suggestions.length ? suggestions.map((item, index) => `<button type="button" class="ghost ai-suggestion personalized-ai-suggestion" data-suggestion-target="${esc(targetId)}" data-suggestion-index="${index}"><strong>${esc(item.mainText || item.main || "")}</strong><span>${esc(item.subText || item.sub || "")}</span><small>${esc(providerModeLabel(item.providerMode || item.provider || "contextual"))} - ${esc(L("pa.fitsLinesMax", "fits {lines} x {perLine}, {max} max", {lines: caps.lineCount, perLine: caps.perLine, max: caps.main}))}</small></button>`).join("") : `<p class='sub small' data-keep-visible='true'>${esc(emptyText)}</p>`;
    list.querySelectorAll("[data-suggestion-index]").forEach(button => {
      button.addEventListener("click", () => applySuggestionItem(suggestions[Number(button.dataset.suggestionIndex)]));
    });
  }

  function buildTrendingShoutOutSuggestions() {
    const venue = getLocation()?.locationName || "tonight";
    return [
      {mainText:fitTemplateText("VIP ENERGY ALL NIGHT", "main"), subText:fitTemplateText(`Trending at ${venue}`, "sub"), providerMode:"trending"},
      {mainText:fitTemplateText("THIS CREW RUNS TONIGHT", "main"), subText:fitTemplateText("Selected by patrons", "sub"), providerMode:"trending"},
      {mainText:fitTemplateText("BIG MOMENT. BIG LIGHTS.", "main"), subText:fitTemplateText("Popular recommendation", "sub"), providerMode:"trending"}
    ];
  }

  async function loadApprovedRecommendationLibrary() {
    if (!approvedRecommendationLibraryPromise) {
      approvedRecommendationLibraryPromise = getCollectionSafe(
        "shoutoutRecommendations",
        item => String(item.status || "").toLowerCase() === "approved" && !!String(item.mainText || item.main || "").trim(),
        250
      ).then(rows => {
        approvedRecommendationLibrary = rows;
        return rows;
      }).catch(() => {
        approvedRecommendationLibrary = [];
        return [];
      });
    }
    return approvedRecommendationLibraryPromise;
  }

  function buildApprovedShoutOutSuggestions() {
    const eventType = String(suggestionEventContext() || "").toLowerCase();
    const venueGenres = (getLocation()?.genres || []).join(" ").toLowerCase();
    const wantsRnb = /r&b|rnb|hip hop|hiphop/.test(`${eventType} ${venueGenres}`);
    const wantsAfrobeats = /afro|amapiano/.test(`${eventType} ${venueGenres}`);
    const prioritized = approvedRecommendationLibrary
      .map(item => ({
        ...item,
        relevance:item.genre === "rnb-hiphop" && wantsRnb ? 2 : item.genre === "afrobeats" && wantsAfrobeats ? 2 : 1
      }))
      .sort((a,b) => b.relevance - a.relevance || String(a.sourceArtist || "").localeCompare(String(b.sourceArtist || "")) || String(a.mainText || "").localeCompare(String(b.mainText || "")));
    return prioritized.slice(0, 6).map(item => ({
      mainText:fitTemplateText(item.mainText || item.main || "", "main"),
      subText:fitTemplateText(item.subText || item.sub || "", "sub"),
      providerMode:`Master Admin approved${item.genre ? ` ${item.genre}` : ""}`,
      recommendationId:item.id || "",
      sourceArtist:item.sourceArtist || "",
      sourceTrack:item.sourceTrack || ""
    })).filter(item => item.mainText);
  }

  function buildGenericShoutOutSuggestions() {
    const now = new Date();
    const monthDay = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const profile = cachedUserProfile || {};
    const birthMonth = String(profile.birthMonth || "").padStart(2, "0");
    const birthDay = String(profile.birthDay || "").padStart(2, "0");
    const isBirthday = birthMonth && birthDay && `${birthMonth}-${birthDay}` === monthDay;
    const items = [
      {mainText:fitTemplateText(isBirthday ? "HAPPY BIRTHDAY TO ME!" : "BIG ShoutOut TONIGHT!", "main"), subText:fitTemplateText(isBirthday ? "Birthday energy activated" : "Live on FLOQR", "sub"), providerMode:isBirthday ? "birthday context" : "generic"},
      {mainText:fitTemplateText("CELEBRATE THIS MOMENT", "main"), subText:fitTemplateText("Friends, lights, memories", "sub"), providerMode:"generic"},
      {mainText:fitTemplateText("TONIGHT IS OUR NIGHT", "main"), subText:fitTemplateText("Make it unforgettable", "sub"), providerMode:"generic"}
    ];
    return items;
  }

  async function refreshPersonalizedShoutOutRecommendations(options = {}) {
    const list = byId("aiSuggestionList");
    if (!list) return;
    const caps = templateDisplayCaps();
    if (caps.supported === false) {
      renderSuggestionButtons("aiSuggestionList", [], L("pa.chooseASupportedDisplaySizeTo", "Choose a supported display size to receive recommendations."));
      renderSuggestionButtons("trendingSuggestionList", [], L("pa.thisTemplateAndDisplayCombinationIs", "This template and display combination is not recommended."));
      renderSuggestionButtons("genericSuggestionList", [], L("pa.selectAnotherDisplaySize", "Select another display size."));
      return;
    }
    list.innerHTML = `<p class='sub small' data-keep-visible='true'>${esc(L("pa.buildingPersonalizedIdeas", "Building personalized ShoutOut ideas..."))}</p>`;
    const [suggestions] = await Promise.all([
      buildPersonalizedShoutOutSuggestions(options.toneOverride || ""),
      loadApprovedRecommendationLibrary()
    ]);
    renderSuggestionButtons("aiSuggestionList", suggestions.map(item => ({...item, providerMode:`${item.providerMode || item.provider || "contextual"} - ${suggestionEventContext()}`})), L("pa.typeAMessageOrChooseRecommendation", "Type a message or choose recommendation context to generate suggestions."));
    renderSuggestionButtons("trendingSuggestionList", [...buildApprovedShoutOutSuggestions(), ...buildTrendingShoutOutSuggestions()].slice(0, 8), L("pa.masterAdminApprovedAndTrendingShoutouts", "Master Admin-approved and trending ShoutOuts will appear here."));
    renderSuggestionButtons("genericSuggestionList", buildGenericShoutOutSuggestions(), L("pa.genericOccasionIdeasWillAppearHere", "Generic occasion ideas will appear here."));
    if (options.applyFirst && suggestions[0]) applySuggestionItem(suggestions[0]);
  }

  function schedulePersonalizedShoutOutRecommendations() {
    if (personalizedSuggestionTimer) clearTimeout(personalizedSuggestionTimer);
    personalizedSuggestionTimer = setTimeout(() => refreshPersonalizedShoutOutRecommendations(), 500);
  }
  window.refreshPersonalizedShoutOutRecommendations = refreshPersonalizedShoutOutRecommendations;

  async function applyAiSuggestion(toneOverride = "") {
    await refreshPersonalizedShoutOutRecommendations({
      applyFirst:true,
      toneOverride:typeof toneOverride === "string" ? toneOverride : ""
    });
    return;
    const requestedTone = typeof toneOverride === "string" ? toneOverride : "";
    const fallbackSuggestion = () => window.floqrSuggestShoutOut ? window.floqrSuggestShoutOut({
      mainText:byId("mainText")?.value || "",
      subText:byId("subText")?.value || "",
      templateId:selectedTemplate,
      clubLocationId:locationId(),
      eventType:getLocation()?.type || "",
      tone:requestedTone || byId("shoutoutTone")?.value || "party",
      mainLimit:Number(byId("mainText")?.maxLength || 36)
    }) : null;
    let suggestion = null;
    try {
      suggestion = window.floqrSuggestShoutOutAsync ? await window.floqrSuggestShoutOutAsync({
        mainText:byId("mainText")?.value || "",
        subText:byId("subText")?.value || "",
        templateId:selectedTemplate,
        clubLocationId:locationId(),
        eventType:getLocation()?.type || "",
        tone:requestedTone || byId("shoutoutTone")?.value || "party",
        mainLimit:Number(byId("mainText")?.maxLength || 36)
      }) : fallbackSuggestion();
    } catch(e) {
      suggestion = fallbackSuggestion();
    }
    const pool = window.SHOUTOUT_AI_SUGGESTIONS || [];
    const item = suggestion || pool[Math.floor(Math.random() * pool.length)] || {main:"SHOUTOUT!", sub:"VIP vibes tonight."};
    const mainInput = byId("mainText");
    if (mainInput) mainInput.value = fitTemplateText(item.mainText || item.main || "", "main");
    syncAttribution();
    const box = byId("shoutoutSuggestionBox");
    if (box) {
      box.classList.remove("hidden");
      box.innerHTML = `<strong>${esc(L("pa.improveMyShoutout", "Improve My ShoutOut"))}</strong><p>${esc(item.mainText || item.main)} - ${esc(item.subText || item.sub || "")}</p><small>${esc(providerModeLabel(item.providerMode || item.provider || "curated-fallback"))}</small>`;
      updatePreview();
      return;
    }
    if (box) { box.classList.remove("hidden"); box.innerHTML = `<strong>${esc(L("pa.aiSuggestion", "AI Suggestion"))}</strong><p>${esc(item.main)} — ${esc(item.sub)}</p>`; }
    updatePreview();
  }

  async function loadPastShoutoutsForReuse() {
    const box = byId("shoutoutSuggestionBox");
    if (!box || !currentUser) return;
    box.classList.remove("hidden");
    box.innerHTML = esc(L("pa.loadingPastShoutouts", "Loading past ShoutOuts..."));
    try {
      const email = String(currentUser.email || "").trim().toLowerCase();
      const phone = String(currentUser.phoneNumber || "").trim();
      const queries = [
        db.collection("shoutouts").where("submittedByUid", "==", currentUser.uid).limit(20).get()
      ];
      if (email) queries.push(db.collection("shoutouts").where("submittedBy", "==", email).limit(20).get());
      if (phone) queries.push(db.collection("shoutouts").where("submittedBy", "==", phone).limit(20).get());
      const snaps = await Promise.all(queries.map(p => p.catch(() => null)));
      const byIdMap = new Map();
      snaps.forEach(snap => {
        if (!snap) return;
        snap.forEach(doc => byIdMap.set(doc.id, {id:doc.id, ...doc.data()}));
      });
      const rows = Array.from(byIdMap.values())
        .sort((a, b) => Number(b.submittedAt?.seconds || 0) - Number(a.submittedAt?.seconds || 0))
        .slice(0, 10);
      if (!rows.length) { box.innerHTML = `<p>${esc(L("pa.noPreviousShoutoutsYet", "No previous ShoutOuts found yet."))}</p>`; return; }
      box.innerHTML = rows.map((s,i)=>`<button type="button" class="reuse-shoutout" data-i="${i}">${esc(s.mainText||"ShoutOut")} — ${esc(s.subText||s.attribution||"")}</button>`).join("");
      box.querySelectorAll(".reuse-shoutout").forEach(btn => btn.addEventListener("click", () => {
        const s = rows[Number(btn.dataset.i)];
        const pastTemplate = String(s.template || s.templateId || "");
        const pastIsJersey = isSoccerJerseyTemplate(pastTemplate)
          || /^(soccer|nba|nfl)/i.test(pastTemplate)
          || ["soccer", "nba", "nfl"].includes(String(s.sport || "").toLowerCase());
        if (pastIsJersey) {
          // Restore name + inputted number onto jersey fields (never treat mark as attribution).
          const pastNflDual = isNflDualJerseyTemplate(pastTemplate)
            || !!s.nflDualLayout
            || String(s.sport || "").toLowerCase() === "nfl";
          // Soccer/NBA kits use #mainText as the jersey name — never overwrite with NFL shout copy.
          // NFL dual (and classic / non-jersey editors) may take the stored frame-2 shout in #mainText.
          const currentNameOnMain = isSoccerJerseyTemplate() && !isNflDualJerseyTemplate();
          const applyNflShoutCopy = pastNflDual && !currentNameOnMain;
          if (byId("soccerNameSource")) byId("soccerNameSource").value = "manual";
          if (byId("soccerManualName")) {
            // NFL dual: mainText is frame-2 shout copy; jersey name lives on jerseyPatronName.
            byId("soccerManualName").value = String(
              s.jerseyPatronName || s.jerseyName || (pastNflDual ? "" : s.mainText) || ""
            ).trim();
          }
          if (byId("soccerJerseyNumber")) {
            byId("soccerJerseyNumber").value = String(s.subText || s.jerseyNumber || "").trim();
          }
          if (byId("jerseyState") && (s.jerseyTeamLabel || s.jerseyPlateLabel)) {
            byId("jerseyState").value = String(s.jerseyTeamLabel || s.jerseyPlateLabel || "").trim();
            byId("jerseyState").dataset.ready = "1";
          }
          if (byId("includeAttribution")) {
            byId("includeAttribution").checked = !!(s.includeAttribution && (s.attribution || s.attributionChoice));
          }
          if (applyNflShoutCopy && byId("mainText")) {
            byId("mainText").value = fitTemplateText(s.mainText || "", "main");
          }
          syncSoccerJerseyFields();
          syncAttribution();
          // NFL dual keeps #mainText as shout copy — re-apply after sync so it is not left blank.
          if (applyNflShoutCopy && byId("mainText") && s.mainText) {
            byId("mainText").value = fitTemplateText(s.mainText || "", "main");
          }
        } else {
          const mainInput = byId("mainText");
          if (mainInput) mainInput.value = fitTemplateText(s.mainText || "", "main");
          if (byId("includeAttribution")) byId("includeAttribution").checked = !!s.subText || !!s.attribution || s.includeAttribution === true;
          syncAttribution();
        }
        if (s.mediaUrl) byId("mediaUrl").value = s.mediaUrl;
        if (s.mediaUrl && byId("shoutoutMediaUrl")) byId("shoutoutMediaUrl").value = s.mediaUrl;
        if (s.mediaType && byId("shoutoutMediaType")) byId("shoutoutMediaType").value = s.mediaType;
        updatePreview();
      }));
    } catch(e) { box.innerHTML = `<p>${esc(e.message)}</p>`; }
  }

  async function saveShoutoutDraft() {
    return commitShoutout({mode: "saved"});
  }

  async function submitShoutout() {
    return commitShoutout({mode: "submit"});
  }

  let shoutoutCommitUnlock = null;

  function releaseShoutoutCommitLock() {
    try { shoutoutCommitUnlock?.(); } catch (_) {}
    shoutoutCommitUnlock = null;
  }

  async function commitShoutout({mode = "submit"} = {}) {
    const saveOnly = mode === "saved";
    const status=byId("submitStatus");
    const submitBtn = byId("submitShoutoutBtn");
    const saveBtn = byId("saveShoutoutDraftBtn");
    if (submitBtn?.dataset.criticalBusy === "1" || saveBtn?.dataset.criticalBusy === "1") return;
    const priced = Math.max(0, Math.round(Number(getTemplate()?.priceCents || 0))) > 0;
    const busyLabel = saveOnly
      ? tt("page.shoutout.savingDraft", null, "Saving ShoutOut draft…")
      : priced
        ? tt("page.shoutout.openingCheckout", null, "Opening checkout…")
        : tt("page.shoutout.submitting", null, "Submitting…");
    const locker = window.FLOQRPayments?.lockCriticalButton;
    const unlock = typeof locker === "function"
      ? locker(saveOnly ? saveBtn : submitBtn, {busyLabel, also: [submitBtn, saveBtn]})
      : null;
    if (unlock === null && (submitBtn?.dataset.criticalBusy === "1" || saveBtn?.dataset.criticalBusy === "1")) return;
    shoutoutCommitUnlock = unlock;
    const trail = ensureShoutoutTrail(saveOnly ? "save" : "submit");
    const correlationId = trail.correlationId;
    let stayLocked = false;
    try {
      if(!currentUser){ status.textContent=L("pa.signInFirst", "Sign in first."); return; }
      if(!selectedLocationId){ status.textContent=L("pa.selectALocationFirst", "Select a location first."); return; }
      const g = window.FLOQRFeatureGates;
      if (g && !g.patronMayUse("shoutOut", currentUser, cachedUserProfile)) {
        status.textContent = L("pa.shoutoutIsCurrentlyDisabledForPatrons", "ShoutOut is currently disabled for patrons.");
        return;
      }
      if (g) {
        const clubRow = await g.loadVenueRecord(db, locationId());
        if (!g.venueMayUse("shoutOut", clubRow)) {
          status.textContent = L("pa.shoutoutIsDisabledForThisVenue", "ShoutOut is disabled for this venue.");
          return;
        }
      }
      const l=getLocation(), t=getTemplate();
      const caps = templateDisplayCaps(t);
      if (caps.supported === false) throw new Error(caps.advice || L("pa.chooseASupportedDisplaySizeFor", "Choose a supported display size for this template."));
      const footballIntro = isFootballTeamIntro();
      if (footballIntro && !footballIntroAllowedHere()) throw new Error(L("pa.thisAdvancedFootballTemplateIsAvailable", "This advanced football template is available only at Zebbies Garden DC, Heist Washington DC, and Aurelia."));
      if (window.FLOQRLog) {
        window.FLOQRLog.write({
          level: "info",
          category: "shoutout",
          action: saveOnly ? "save_draft_start" : "submit_start",
          message: `${saveOnly ? "Saving" : "Submitting"} ${selectedTemplate || "shoutout"} for ${locationId()}`,
          correlationId,
          details: {
            shoutoutTrailId: correlationId,
            template: selectedTemplate,
            locationId: locationId(),
            screenFormatId: caps.formatId || selectedScreenFormatId,
            footballIntro: !!footballIntro,
            paymentModel: Number(t.priceCents || 0) > 0 ? "floqr-platform" : "free",
            mode: saveOnly ? "saved" : "submit",
            pageTrail: (trail.pages || []).slice(-20)
          }
        });
      }
      const referenceNumber = `SO-${Date.now().toString().slice(-7)}`;
      const footballTeamMembers = footballIntro ? await uploadFootballTeamMembers(referenceNumber) : [];
      const themePayload = footballIntro ? footballThemePayload() : {};
      const backgroundPayload = footballIntro ? footballBackgroundPayload() : {};
      if (isBallerCardTemplate()) syncBallerCardFields();
      if (isBallerAlertTemplate() && !saveOnly) {
        const existingFace = window.FLOQRSafeRender?.safeUrl(byId("shoutoutMediaUrl")?.value || byId("mediaUrl")?.value, {allowBlob: true})
          || lastValidBallerFace?.uploadResult?.mediaUrl
          || lastValidBallerFace?.previewUrl
          || "";
        const hasFile = !!(byId("shoutoutMediaUpload")?.files?.[0]);
        if (!existingFace && !hasFile) {
          status.textContent = L("pa.ballerSAlertNeedsAClear", "Baller's Alert needs a clear face photo for the medallion.");
          byId("shoutoutMediaUpload")?.focus?.();
          return;
        }
      }
      if (isBallerCardTemplate() && !saveOnly) {
        const nameCheck = ballerNameFromSource();
        if (!nameCheck) {
          status.textContent = L("pa.enterANameOrHandleFor", "Enter a name or @handle for the metal card.");
          (byId("ballerManualName") || byId("ballerNameSource"))?.focus?.();
          return;
        }
        // Company may be blank — finished card leaves that row empty (no placeholder).
        const nameLimit = Math.max(1, Number(templateDisplayCaps().main || 28));
        if (nameCheck.length > nameLimit) {
          status.textContent = L("pa.nameHandleIsTooLongFor", "Name / @handle is too long for this LED (max {max} characters). Shorten it so it stays readable.", {max: nameLimit});
          (byId("ballerManualName") || byId("ballerNameSource"))?.focus?.();
          return;
        }
        const companyCheck = ballerCompanyFromFields();
        if (companyCheck.length > BALLER_COMPANY_MAX) {
          status.textContent = L("pa.companyNameIsTooLongMax", "Company name is too long (max {max} characters).", {max: BALLER_COMPANY_MAX});
          (byId("ballerCustomCompany") || byId("ballerCompanyPreset"))?.focus?.();
          return;
        }
        if (getTemplate()?.masterAdminOnly === true && !isMasterAdminViewer()) {
          status.textContent = L("pa.thisPrivateBallerSExpressPreview", "This private Baller's Express preview template is Master Admin only.");
          return;
        }
      }
      let uploadedMedia = {};
      if (!footballIntro && currentTemplateSupportsMedia()) {
        // Reuse the face already uploaded + masked on select (preview path).
        if (isBallerAlertTemplate() && lastValidBallerFace?.uploadResult?.mediaStoragePath) {
          uploadedMedia = {...lastValidBallerFace.uploadResult};
        } else {
          uploadedMedia = await uploadShoutoutMedia(referenceNumber);
        }
      }
      if (isBallerAlertTemplate() && uploadedMedia?.mediaStoragePath && !uploadedMedia.aiEnhancementApplied) {
        status.textContent = L("pa.preparingFaceMedallion", "Preparing face medallion…");
        uploadedMedia = await maybeEnhanceBallerFace(uploadedMedia, referenceNumber);
      }
      const existingMediaUrl = window.FLOQRSafeRender?.safeUrl(byId("shoutoutMediaUrl")?.value || byId("mediaUrl")?.value) || "";
      const existingMediaType = byId("shoutoutMediaType")?.value.trim() || "";
      const mediaPayload = footballIntro ? {
        mediaUrl:footballTeamMembers[0]?.mediaUrl || "",
        mediaType:"team-intro",
        mediaFit:"cover",
        mediaFileName:"four-player-lineup",
        mediaStoragePath:footballTeamMembers[0]?.mediaStoragePath || "",
        originalMediaStoragePath:footballTeamMembers[0]?.originalMediaStoragePath || "",
        enhancedMediaStoragePath:footballTeamMembers[0]?.enhancedMediaStoragePath || "",
        originalMediaUrl:footballTeamMembers[0]?.originalMediaUrl || "",
        enhancedMediaUrl:footballTeamMembers[0]?.enhancedMediaUrl || "",
        selectedMediaVersion:footballTeamMembers.some(member => member.selectedMediaVersion === "enhanced") ? "enhanced" : "original",
        aiEnhancementApplied:footballTeamMembers.some(member => member.aiEnhancementApplied),
        aiEnhancementType:byId("footballAiTreatment")?.checked ? "football-portrait-motion" : "none",
        aiEnhancementProvider:footballTeamMembers.some(member => member.aiEnhancementProvider === "gemini") ? "gemini" : "",
        aiEnhancementModel:footballTeamMembers.find(member => member.aiEnhancementModel)?.aiEnhancementModel || "",
        aiMediaSafetyStatus:footballTeamMembers.every(member => member.aiMediaSafetyStatus === "passed") ? "passed" : "original-fallback-allowed",
        aiMediaSafetyNotes:"Each roster image remains subject to club approval.",
        originalMediaUploaded:true,
        teamMembers:footballTeamMembers,
        animationDurationSeconds:20,
        collaborationMode:"four-person-roster",
        stadiumMessage:String(byId("footballTeamMessage")?.value || "TONIGHT, WE TAKE THE FIELD TOGETHER").trim().slice(0, Number(caps.maxStadiumCharacters || 54)),
        photoPermissionConfirmed:true,
        skipFinaleLineup:!!caps.skipFinaleLineup,
        aiPortraitMotion:!!byId("footballAiTreatment")?.checked,
        ...themePayload,
        ...backgroundPayload,
        priceCents:3000,
        mediaUploadedAt:null
      } : currentTemplateSupportsMedia() ? {
        mediaUrl: uploadedMedia.mediaUrl || existingMediaUrl,
        mediaType: uploadedMedia.mediaType || existingMediaType || "",
        mediaFit: (selectedTemplate === "christine" || getTemplate()?.id === "christine") ? "contain" : (byId("shoutoutMediaFit")?.value || "contain"),
        mediaFileName: uploadedMedia.mediaFileName || "",
        mediaStoragePath: uploadedMedia.mediaStoragePath || "",
        originalMediaStoragePath: uploadedMedia.originalMediaStoragePath || "",
        enhancedMediaStoragePath: uploadedMedia.enhancedMediaStoragePath || "",
        originalMediaUrl: uploadedMedia.originalMediaUrl || uploadedMedia.mediaUrl || existingMediaUrl,
        enhancedMediaUrl: uploadedMedia.enhancedMediaUrl || "",
        trimmedMediaUrl: uploadedMedia.trimmedMediaUrl || "",
        selectedMediaVersion: uploadedMedia.selectedMediaVersion || "original",
        aiEnhancementApplied: !!uploadedMedia.aiEnhancementApplied,
        aiEnhancementType: uploadedMedia.aiEnhancementType || "none",
        aiEnhancementPrompt: uploadedMedia.aiEnhancementPrompt || "",
        aiEnhancementProvider: uploadedMedia.aiEnhancementProvider || "",
        aiEnhancementModel: uploadedMedia.aiEnhancementModel || "",
        originalDuration: uploadedMedia.originalDuration || null,
        trimmedDuration: uploadedMedia.trimmedDuration || null,
        trimStart: uploadedMedia.trimStart || null,
        trimEnd: uploadedMedia.trimEnd || null,
        trimProcessingMode: uploadedMedia.trimProcessingMode || "",
        trimWarning: uploadedMedia.trimWarning || "",
        originalMediaUploaded: uploadedMedia.originalMediaUploaded !== false,
        aiMediaSafetyStatus: uploadedMedia.aiMediaSafetyStatus || "notChecked",
        aiMediaSafetyNotes: uploadedMedia.aiMediaSafetyNotes || "",
        maskMediaUrl: uploadedMedia.maskMediaUrl || lastValidBallerFace?.uploadResult?.maskMediaUrl || "",
        maskMediaStoragePath: uploadedMedia.maskMediaStoragePath || lastValidBallerFace?.uploadResult?.maskMediaStoragePath || "",
        mediaUploadedAt: uploadedMedia.mediaUploadedAt || null
      } : { mediaUrl:"", mediaType:"", mediaFileName:"", mediaStoragePath:"", mediaUploadedAt:null };
      const variantPayload = selectedTemplateVariant ? {
        templateVariantId:selectedTemplateVariant.id || selectedTemplateVariant.variantId || "",
        templateVariantName:selectedTemplateVariant.variantName || "",
        lockedBaseTemplateId:selectedTemplateVariant.baseTemplateId || selectedTemplate,
        backgroundType:selectedTemplateVariant.backgroundType || "",
        backgroundUrl:selectedTemplateVariant.backgroundUrl || "",
        backgroundFit: selectedTemplateVariant.backgroundUrl ? (byId("shoutoutMediaFit")?.value || "contain") : "",
        backgroundColor:selectedTemplateVariant.backgroundColor || "",
        backgroundGradient:selectedTemplateVariant.backgroundGradient || "",
        backgroundStoragePath:selectedTemplateVariant.backgroundStoragePath || "",
        templateVariantScope:selectedTemplateVariant.variantScope || "patron",
        backgroundSource:selectedTemplateVariant.variantScope === "club" ? "clubAdminVariant" : "patronVariant"
      } : {};
      syncSoccerJerseyFields();
      if (isNameOnlyTemplate() && !String(byId("mainText")?.value || "").trim()) {
        status.textContent = tt("nameShoutout.required", null, "Enter a name or pick an @handle first.");
        byId("nameShoutoutInput")?.focus?.();
        return;
      }
      const jerseyFields = soccerJerseyPayloadFields();
      if (isConsolidatedSoccerTemplate() && !jerseyFields.jerseyTeamId) {
        status.textContent = L("pa.selectASoccerTeamOrClub", "Select a soccer team or club before submitting.");
        byId("soccerTeamId")?.focus?.();
        return;
      }
      if (isNflDualJerseyTemplate()) {
        const shoutCopy = String(byId("mainText")?.value || "").trim();
        if (!shoutCopy) {
          status.textContent = L("pa.enterYourShoutoutTextForFrame", "Enter your ShoutOut text for frame 2 / the side panel (jersey name is separate above).");
          byId("mainText")?.focus?.();
          return;
        }
        if (byId("includeAttribution")?.checked && !currentAttributionValue()) {
          status.textContent = L("pa.floqrCardIsCheckedButThe", "FloqR card is checked, but the chosen handle is empty. Add Instagram in My Profile or pick Display name.");
          byId("attributionChoice")?.focus?.();
          return;
        }
      }
      if (isNbaJerseyPairTemplate() && byId("includeAttribution")?.checked && !currentAttributionValue()) {
        status.textContent = L("pa.floqrCardIsCheckedButThe", "FloqR card is checked, but the chosen handle is empty. Add Instagram in My Profile or pick Display name.");
        byId("attributionChoice")?.focus?.();
        return;
      }
      const ballerFields = ballerCardPayloadFields();
      const canonicalTemplateId = jerseyFields.template || selectedTemplate;
      const canonicalTemplate = getTemplate(canonicalTemplateId);
      const shoutDualSubmit = isJerseyShoutDualTemplate();
      const mainRaw = (ballerFields.mainText || byId("mainText").value.trim());
      try { await window.FLOQRClientIp?.ensure?.(); } catch (_) {}
      const sessionIp = window.FLOQRClientIp?.current?.() || {};
      const payload={ location:locationId(), club:locationId(), clubLocationId:locationId(), brandName:l.brandName, locationName:l.locationName, clubName:l.locationName, country:l.country, region:l.region, city:l.city, streetAddress:l.streetAddress || l.addressLine1 || "", postalCode:l.postalCode || "", fullAddress:l.fullAddress || window.FLOQRAddress?.fullAddress?.(l) || "", locationAddress:l.fullAddress || window.FLOQRAddress?.fullAddress?.(l) || "", locationLabel:l.locationLabel, template:canonicalTemplateId, templateName:jerseyFields.templateName || canonicalTemplate.name || t.name, templateClassName:canonicalTemplate.className || t.className || "neon", templateSupportsMedia:!!(footballIntro || t.supportsMedia || t.supportsImage || t.supportsVideo), screenFormatId:caps.formatId || byId("shoutoutScreenFormat")?.value || selectedScreenFormatId, screenFormatLabel:(window.FLOQR_DISPLAY_FORMATS?.[caps.formatId || byId("shoutoutScreenFormat")?.value || selectedScreenFormatId]?.label) || (caps.formatId || byId("shoutoutScreenFormat")?.value || selectedScreenFormatId || ""), textLayoutVersion:window.FLOQRTextLayout?.version || "", textProfileId:caps.profileId || t.textProfileId || "full", maxMainCharacters:caps.main, maxSubCharacters:isSoccerJerseyTemplate() ? 2 : caps.sub, lineCount:caps.lineCount, maxCharactersPerLine:caps.perLine, minimumFontPixels:caps.minimumFontPixels || 0, mainTextSizePercent:caps.mainTextSizePercent, subTextSizePercent:caps.subTextSizePercent, ...variantPayload, ...jerseyFields, ...ballerFields, mainText:fitTemplateText(shoutDualSubmit ? mainRaw : (mainRaw||"SHOUTOUT!"),"main"), subText:fitTemplateText(ballerFields.subText || (isSoccerJerseyTemplate() ? String(byId("soccerJerseyNumber")?.value || byId("subText")?.value || "").trim() : byId("subText").value.trim()) || "","sub"), ...mediaPayload, status: saveOnly ? "saved" : "pending", editable:true, submittedByUid:currentUser.uid, submittedBy:safeUser(), submittedAt:firebase.firestore.FieldValue.serverTimestamp(), savedAt: saveOnly ? firebase.firestore.FieldValue.serverTimestamp() : null, referenceNumber, clientIp: sessionIp.clientIp || "", ipSource: sessionIp.clientIp ? (sessionIp.ipSource || "session-cache") : "" };
      if (saveOnly) {
        status.textContent = tt("page.shoutout.savingDraft", null, "Saving ShoutOut draft…");
        const shoutoutRef = await db.collection("shoutouts").add({
          ...payload,
          paymentRequired: false,
          paymentStatus: "unpaid",
          draft: true
        });
        payload.shoutoutId = shoutoutRef.id;
        payload.modifyLink = `./patron-portal.html?tab=shoutouts&pane=saved&ref=${encodeURIComponent(payload.referenceNumber)}&id=${encodeURIComponent(shoutoutRef.id)}`;
        await db.collection("shoutoutAudit").add({
          shoutoutId: shoutoutRef.id,
          action: "saved",
          referenceNumber: payload.referenceNumber,
          ownerUid: currentUser.uid,
          actorUid: currentUser.uid,
          actorEmail: safeUser(),
          clientIp: payload.clientIp || "",
          ipSource: payload.ipSource || "",
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        status.textContent = tt("page.shoutout.savedDraft", null, "Saved. Open Feature & Orders → My ShoutOuts → Saved to finish later.");
        showShoutoutConfirmation(payload, l, t, {
          redirectMs: 2200,
          redirectLabel: tt("page.shoutout.openSaved", null, "Opening Saved ShoutOuts"),
          onRedirect: () => {
            clearConfirmationTimers();
            window.location.assign(window.FLOQRNav?.portalLink?.("./patron-portal.html", {tab: "shoutouts", pane: "saved", id: shoutoutRef.id})
              || `./patron-portal.html?tab=shoutouts&pane=saved&id=${encodeURIComponent(shoutoutRef.id)}`);
          }
        });
        resetShoutoutTrail();
        stayLocked = true;
        return;
      }
      const priceCents = Math.max(0, Math.round(Number(canonicalTemplate.priceCents || t.priceCents || mediaPayload.priceCents || 0)));
      if (priceCents > 0) {
        const checkoutPayload = {...payload, priceCents, submittedAt:null, mediaUploadedAt:null};
        status.textContent = footballIntro
          ? L("pa.zebbiesFourPlayerFootballIntroFloqr", "Zebbies four-player football intro: ${price} FloqR checkout required.", {price: (priceCents / 100).toFixed(0)})
          : L("pa.paidShoutoutFloqrCheckoutRequired", "Paid ShoutOut: ${price} FloqR checkout required.", {price: (priceCents / 100).toFixed(2)});
        const checkout = await window.FLOQRPayments.startCheckout({
          orderType:"shoutout",
          payload:{clubLocationId:locationId(), shoutout:checkoutPayload, priceCents},
          status:message => { status.textContent = message; },
          redirect:false
        });
        pendingCheckoutUrl = checkout.checkoutUrl || "";
        // Temp receipt matches unpaid confirmation (Reference / Location / Template / Pending Location Approval).
        showShoutoutConfirmation(payload, l, {name: payload.templateName || canonicalTemplate.name || t.name}, {
          redirectMs: 2500,
          redirectLabel: L("pa.openingSecureStripeCheckout", "Opening secure Stripe checkout"),
          onRedirect: () => {
            clearConfirmationTimers();
            const url = pendingCheckoutUrl || checkout.checkoutUrl;
            pendingCheckoutUrl = "";
            let destHost = "";
            try { destHost = new URL(url, window.location.href).host; } catch (_) { destHost = "checkout"; }
            logShoutoutPageCall("checkoutRedirect", {
              force: true,
              destHost,
              locationId: chosenShoutoutLocationId(),
              template: chosenShoutoutTemplateId() || selectedTemplate || "",
              screenFormatId: selectedScreenFormatId || "",
              sourcePage: "confirmationPage"
            });
            window.location.assign(url);
          }
        });
        stayLocked = true;
        return;
      }
      const shoutoutRef = await db.collection("shoutouts").add(payload);
      payload.shoutoutId = shoutoutRef.id;
      payload.modifyLink = `./patron-portal.html?tab=shoutouts&ref=${encodeURIComponent(payload.referenceNumber)}&id=${encodeURIComponent(shoutoutRef.id)}`;
      await db.collection("shoutoutAudit").add({shoutoutId:shoutoutRef.id, action:"submitted", referenceNumber:payload.referenceNumber, ownerUid:currentUser.uid, actorUid:currentUser.uid, actorEmail:safeUser(), clientIp:payload.clientIp || "", ipSource:payload.ipSource || "", createdAt:firebase.firestore.FieldValue.serverTimestamp()});
      try {
        const stamped = await firebase.app().functions("us-central1").httpsCallable("stampShoutoutActorContext")({shoutoutId: shoutoutRef.id});
        const stampedIp = stamped?.data?.clientIp || "";
        if (stampedIp) window.FLOQRClientIp?.writeCache?.(stampedIp, "callable");
      } catch (stampErr) {
        console.warn("stampShoutoutActorContext skipped", stampErr?.message || stampErr);
      }
      try { await db.collection("shoutoutRecommendations").add({source:"submission", sourceType:"patron-submission", status:"pending", rightsStatus:"review-required", rightsNote:"Patron-submitted wording; Master Admin review is required before reuse.", uid:currentUser.uid, template:payload.template, mainText:payload.mainText, subText:payload.subText, createdAt:firebase.firestore.FieldValue.serverTimestamp()}); } catch(e) {}
      if (window.createShoutOutSubmissionNotification) await window.createShoutOutSubmissionNotification(payload);
      showShoutoutConfirmation(payload, l, t);
      resetShoutoutTrail();
      stayLocked = true;
    } catch(e) {
      status.textContent=e.message;
      if (window.FLOQRLog) {
        window.FLOQRLog.fromError(e, {
          category: "shoutout",
          action: "submit_failed",
          correlationId,
          details: {
            template: selectedTemplate,
            locationId: selectedLocationId || locationId?.() || "",
            screenFormatId: selectedScreenFormatId || ""
          }
        });
      }
    } finally {
      if (!stayLocked) releaseShoutoutCommitLock();
    }
  }
  function startAnother(){ releaseShoutoutCommitLock(); resetShoutoutTrail(); selectedTemplateVariant=null; byId("mainText").value=""; if(byId("includeAttribution"))byId("includeAttribution").checked=false; if(byId("soccerJerseyNumber"))byId("soccerJerseyNumber").value=""; if(byId("soccerManualName"))byId("soccerManualName").value=""; if(byId("soccerNameSource"))byId("soccerNameSource").value="displayName"; if(byId("soccerTeamId"))byId("soccerTeamId").value=""; if(byId("jerseyColorway"))byId("jerseyColorway").value=getTemplate()?.defaultJerseyColorway||"white"; if(byId("nameShoutoutInput"))byId("nameShoutoutInput").value=""; syncAttribution(); syncSoccerJerseyFields(); byId("mediaUrl").value=""; if(byId("shoutoutMediaUrl")) byId("shoutoutMediaUrl").value=""; if(byId("shoutoutMediaType")) byId("shoutoutMediaType").value=""; if(byId("shoutoutPhoto")) byId("shoutoutPhoto").value=""; if(byId("shoutoutMediaUpload")) byId("shoutoutMediaUpload").value=""; resetFootballTeamEditor(); showTemplateSelection(); }

  function updateMediaEditorForTemplate() {
    const t = getTemplate();
    const footballIntro = isFootballTeamIntro(t.id || selectedTemplate);
    const allowsMedia = currentTemplateSupportsMedia();
    const accepts = currentTemplateAccepts();
    const mainInput = byId("mainText");
    const caps = templateDisplayCaps(t);
    if (mainInput) {
      // HTML maxlength counts UTF-16 units and blocks emoji; emoji boards rely on the grapheme cap in fitTemplateText.
      if (isEmojiClassicBoardTemplate(t)) mainInput.removeAttribute("maxlength");
      else mainInput.maxLength = caps.main + Math.max(0, caps.lineCount - 1);
      mainInput.rows = Math.max(2, caps.lineCount || 2);
      mainInput.placeholder = caps.supported === false ? L("pa.chooseASupportedDisplaySize", "Choose a supported display size") : L("pa.enterShoutoutHereMaximumVisibleCharacters", "Enter ShoutOut Here - maximum {max} visible characters", {max: caps.main});
      if (footballIntro && !mainInput.value.trim()) mainInput.value = footballIntroDefaultMain();
      mainInput.value = fitTemplateText(mainInput.value, "main");
    }
    const subInput = byId("subText");
    if (subInput) {
      subInput.maxLength = isSoccerJerseyTemplate(t.id || selectedTemplate) ? Math.min(2, caps.sub || 2) : caps.sub;
      if (isSoccerJerseyTemplate(t.id || selectedTemplate)) subInput.value = glyphCap(subInput.value, subInput.maxLength);
      else if (subInput.value.length > subInput.maxLength) subInput.value = subInput.value.slice(0, subInput.maxLength);
    }
    syncSoccerJerseyFields();
    document.querySelectorAll("[data-football-team-identity-value]").forEach(input => {
      input.maxLength = Math.max(1, Number(caps.maxPlayerNameCharacters || 14));
      if (input.value.length > input.maxLength) input.value = input.value.slice(0, input.maxLength);
    });
    const stadiumInput = byId("footballTeamMessage");
    if (stadiumInput) {
      stadiumInput.maxLength = Math.max(1, Number(caps.maxStadiumCharacters || 54));
      if (stadiumInput.value.length > stadiumInput.maxLength) stadiumInput.value = stadiumInput.value.slice(0, stadiumInput.maxLength);
    }
    if (byId("footballTextCapHint") && footballIntro) byId("footballTextCapHint").textContent = L("pa.footballDisplayHint", "For this display: {lines} stadium-message lines, about {perLine} characters per line, {total} total; player names up to {names} characters.", {lines: caps.stadiumLineCount || 3, perLine: caps.stadiumCharactersPerLine || 18, total: caps.maxStadiumCharacters || 54, names: caps.maxPlayerNameCharacters || 14});
    updateTemplateCharacterCapHint();
    document.body.dataset.selectedTemplate = t.id || selectedTemplate;
    document.body.classList.toggle("template-media-unavailable", !allowsMedia);
    byId("footballTeamIntroCard")?.classList.toggle("hidden", !footballIntro);
    if (byId("submitShoutoutBtn") && byId("submitShoutoutBtn").dataset.criticalBusy !== "1") {
      const priced = Math.max(0, Math.round(Number(t.priceCents || 0))) > 0;
      byId("submitShoutoutBtn").textContent = footballIntro
        ? L("pa.continueTo30FloqrCheckout", "Continue to $30 FloqR Checkout")
        : priced
          ? L("pa.continueToFloqrCheckout", "Continue to ${price} FloqR Checkout", {price: (Number(t.priceCents) / 100).toFixed(2)})
          : L("pa.submitForApproval", "Submit for Approval");
      byId("submitShoutoutBtn").disabled = caps.supported === false;
    }
    if (byId("previewDurationHint")) byId("previewDurationHint").textContent = footballIntro ? L("pa.previewPlaysTheComplete20Second", "Preview plays the complete 20-second stadium introduction.") : L("pa.previewOpensInAPopoutAnd", "Preview opens in a popout and closes automatically after 5 seconds.");
    const photoWrap = byId("shoutoutPhotoWrap");
    const photoInput = byId("shoutoutPhoto");
    if (photoWrap) photoWrap.classList.toggle("hidden", !allowsMedia);
    if (photoInput) {
      photoInput.accept = accepts || "image/jpeg,image/png,image/webp";
      if (!allowsMedia) photoInput.value = "";
    }
    const mediaInput = byId("shoutoutMediaUpload");
    const mediaCard = mediaInput?.closest(".media-upload-card") || mediaInput?.closest(".card");
    if (mediaInput) {
      mediaInput.accept = accepts;
      if (!allowsMedia) mediaInput.value = "";
    }
    if (mediaCard) mediaCard.classList.toggle("hidden", footballIntro || !allowsMedia);
    const mediaUrl = byId("shoutoutMediaUrl"), mediaType = byId("shoutoutMediaType"), legacyUrl = byId("mediaUrl");
    if (!allowsMedia) {
      if (mediaUrl) mediaUrl.value = "";
      if (mediaType) mediaType.value = "";
      if (legacyUrl) legacyUrl.value = "";
    }
    const fitEl = byId("shoutoutMediaFit");
    if (fitEl && allowsMedia) {
      const preferredFit = String(t.defaultMediaFit || "").toLowerCase() === "cover" ? "cover" : (fitEl.value || "contain");
      if ((t.id || selectedTemplate) === "christine") fitEl.value = "contain";
      else if ((t.id || selectedTemplate) === "birthdayMedia") fitEl.value = "cover";
      else if (!fitEl.value) fitEl.value = preferredFit;
    }
    if (window.jadzEnsureSingleMediaUploader) setTimeout(() => window.jadzEnsureSingleMediaUploader(), 0);
  }

  function configureTemplateScreenFormats(screenSelect, template, location) {
    const venue = window.FLOQRScreenDatapoints?.applyVenue?.(location) || location;
    const templateRow = window.FLOQRScreenDatapoints?.applyTemplate?.({...template}) || template;
    const venueFormats = window.FLOQRScreenDatapoints?.overlappingFormatIds?.(templateRow, venue) || venue.displayScreenFormatIds || window.FLOQR_DEFAULT_DISPLAY_FORMAT_IDS || ["led-96x48"];
    const preferred = (isFootballTeamIntro(template.id) || template.id === "christine")
      ? (template.preferredFormatIds || template.preferredP125FormatIds || []).map(id => window.FLOQRScreenDatapoints?.canonicalFormatId?.(id) || String(id).replace(/^p125-/, "led-"))
      : [];
    const available = Array.from(new Set([...preferred, ...venueFormats])).filter(id => venueFormats.includes(id));
    const supported = available.filter(id => window.FLOQRTextLayout?.resolve?.(templateRow, id)?.supported !== false);
    screenSelect.innerHTML = available.map(id => {
      const format = window.FLOQR_DISPLAY_FORMATS?.[id] || {label:id,pixelWidth:"?",pixelHeight:"?"};
      const caps = window.FLOQRTextLayout?.resolve?.(template, id);
      const disabled = caps?.supported === false;
      const suffix = disabled ? " - " + L("pa.notSuitableForThisTemplate", "not suitable for this template") : " - " + L("pa.linesCharacters", "{lines} lines / {max} characters", {lines: caps?.lineCount || 1, max: caps?.main || template.maxMainCharacters || 60});
      return `<option value="${esc(id)}"${disabled ? " disabled" : ""}>${esc(format.label)} - ${esc(format.pixelWidth)} x ${esc(format.pixelHeight)} px${esc(suffix)}</option>`;
    }).join("");
    selectedScreenFormatId = supported.includes(selectedScreenFormatId) ? selectedScreenFormatId : supported.includes(location.primaryDisplayScreenFormatId) ? location.primaryDisplayScreenFormatId : supported[0] || available[0];
    if (template.id === "christine") {
      selectedScreenFormatId = supported.find(id => /64x48/i.test(id)) || supported[0] || selectedScreenFormatId;
    }
    screenSelect.value = selectedScreenFormatId;
    screenSelect.disabled = !supported.length;
  }

  function editorFieldIsVisible(el) {
    if (!el || el.disabled) return false;
    const type = String(el.type || "").toLowerCase();
    if (["hidden", "file", "button", "submit", "checkbox", "radio", "reset", "image"].includes(type)) return false;
    let node = el;
    while (node && node !== document.documentElement) {
      if (node.hidden) return false;
      if (node.classList?.contains("hidden")) return false;
      node = node.parentElement;
    }
    return true;
  }

  function firstEditorInput(page) {
    if (!page) return null;
    const main = page.querySelector("#mainText") || byId("mainText");
    if (main && editorFieldIsVisible(main)) return main;
    const nodes = page.querySelectorAll("textarea, input, select");
    for (const el of nodes) {
      if (editorFieldIsVisible(el)) return el;
    }
    return null;
  }

  function focusFirstEditorInput() {
    const page = byId("editorPage");
    const target = firstEditorInput(page);
    const jump = resetPageScroll();
    if (!target) return;
    try { target.focus({ preventScroll: true }); }
    catch (_) { try { target.focus(); } catch (_) { /* ignore */ } }
    jump();
  }

  function goToEditor() {
    shoutoutTemplateChosen = true;
    const l=getLocation(), t=getTemplate();
    const screenSelect = byId("shoutoutScreenFormat");
    if (screenSelect) configureTemplateScreenFormats(screenSelect, t, l);
    setText("editorClubTitle", l.locationName);
    setText("editorTemplateMeta", `${l.locationLabel} - Template: ${selectedTemplateVariant?.variantName || t.name}`);
    updateMediaEditorForTemplate();
    if (typeof isConsolidatedSoccerTemplate === "function" && isConsolidatedSoccerTemplate()) {
      populateSoccerTeamSelect(byId("soccerTeamId")?.value || "");
    }
    if (typeof syncSoccerJerseyFields === "function") syncSoccerJerseyFields();
    syncAttribution();
    applyReuseShoutoutDraft({ clear: true });
    updatePreview();
    showPage("editorPage");
    const focus = () => focusFirstEditorInput();
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(focus));
    else setTimeout(focus, 0);
    try { window.FLOQRClientIp?.ensure?.(); } catch (_) {}
  }


  function ensureProfileMenuEnhancements(user) {
    const host = byId("userDropdown");
    if (!host || !user) return;
    document.querySelectorAll("#userMenu > [data-patron-menu], #userMenu > a.profile-menu-link, #userMenu > .profile-menu-line").forEach(node => node.remove());

    const signOutButton = host.querySelector("#dropdownSignOutBtn")
      || host.querySelector("[data-patron-logout]")
      || host.querySelector("[data-i18n='app.signOut']");

    function upsert(key, tag, className) {
      let el = host.querySelector(`[data-patron-menu='${key}']`);
      if (!el) {
        el = document.createElement(tag);
        el.dataset.patronMenu = key;
        el.className = className;
        if (signOutButton) host.insertBefore(el, signOutButton);
        else host.appendChild(el);
      }
      return el;
    }

    const portalLink = upsert("portal", "a", "profile-menu-link");
    portalLink.href = window.FLOQRNav?.portalHome() || "./patron-portal.html";
    portalLink.textContent = tt("portal.title", {}, "My Profile and Settings");

    const level = upsert("level", "div", "profile-menu-line");
    if (!level.dataset.levelValue) level.dataset.levelValue = "Patron";
    level.textContent = tt("profile.menu.memberLevel", { level: level.dataset.levelValue }, `Member Type: ${level.dataset.levelValue}`);

    const messages = upsert("messages", "a", "profile-menu-link");
    messages.href = window.FLOQRNav?.portalHome({ tab: "inbox" }) || "./patron-portal.html?tab=inbox";
    if (!messages.dataset.count) messages.dataset.count = "0/0";
    messages.textContent = `${tt("nav.inbox", {}, "FloqR Inbox")} (${messages.dataset.count})`;

    const chats = upsert("chats", "a", "profile-menu-link");
    chats.href = window.FLOQRNav?.portalLink("./mingl-chat.html") || "./mingl-chat.html?from=portal";
    if (!chats.dataset.count) chats.dataset.count = "0/0";
    chats.textContent = `${tt("nav.minglChat", {}, "Mingl Chat")} (${chats.dataset.count})`;
    chats.dataset.floqrFeatureLink = "mingl";
    chats.classList.add("hidden");
    chats.hidden = true;
    chats.setAttribute("aria-hidden", "true");

    const featureItems = [
      ["bartr", window.FLOQRNav?.stampCurrentVersion?.("./commerce.html", {from: "search"}) || "./commerce.html?from=search", tt("nav.bartr", {}, "BartR")],
      ["rydr", window.FLOQRNav?.stampCurrentVersion?.("./rydr.html", {from: "search"}) || "./rydr.html?from=search", tt("cat.rydr", {}, "RydR")],
      ["floqCast", window.FLOQRNav?.stampCurrentVersion?.("./floqcast-search.html", {from: "search"}) || "./floqcast-search.html?from=search", tt("cat.floqcast", {}, "FloqCAST")],
      ["vipReservations", window.FLOQRNav?.stampCurrentVersion?.("./vip.html", {from: "search"}) || "./vip.html?from=search", tt("cat.vipreserv", {}, "VIP reserV")],
      ["sinema", window.FLOQRNav?.stampCurrentVersion?.("./sinema.html", {from: "search"}) || "./sinema.html?from=search", tt("cat.sinema", {}, "Si-nema")],
      ["botDee", window.FLOQRNav?.intentSearchHome?.() || "./?start=intent", tt("cat.botdee", {}, "dj BOT")]
    ];
    featureItems.forEach(([key, href, label]) => {
      const el = upsert(`feature-${key}`, "a", "profile-menu-link");
      el.href = href;
      el.textContent = label;
      el.dataset.floqrFeatureLink = key;
      el.classList.add("hidden");
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
    });

    updateProfileMenuCounts(user.uid);
    applyMenuFeatureLinks(user);
  }

  async function updateProfileMenuCounts(uid) {
    try {
      const profileDoc = await db.collection("users").doc(uid).get();
      const profile = profileDoc.exists ? profileDoc.data() : {};
      cachedUserProfile = profile;
      updateUserMenu(currentUser || {uid, email: profile.email}, profile);
      const levelEl = document.querySelector("#userDropdown [data-patron-menu='level']");
      if (levelEl) {
        const level = profile.memberType || profile.memberLevel || "Patron";
        levelEl.dataset.levelValue = level;
        levelEl.textContent = tt("profile.menu.memberLevel", { level }, `Member Type: ${level}`);
      }

      // Match portal / global-profile-status: recipientUid only, exclude soft-deleted, dedupe by id.
      let totalMessages = 0, unreadMessages = 0, totalChats = 0, unreadChats = 0;
      const seen = new Set();
      const tallyInboxDoc = (doc) => {
        if (!doc?.id || seen.has(doc.id)) return;
        const data = doc.data() || {};
        if (data.deleted) return;
        seen.add(doc.id);
        totalMessages += 1;
        if (!data.read) unreadMessages += 1;
      };
      try {
        const noteSnap = await db.collection("inboxNotifications").where("recipientUid", "==", uid).limit(80).get();
        noteSnap.forEach(tallyInboxDoc);
      } catch(e) {}
      try {
        const msgSnap = await db.collection("messages").where("recipientUid", "==", uid).limit(80).get();
        msgSnap.forEach(tallyInboxDoc);
      } catch(e) {}

      try {
        const chatSnap = await db.collection("chatRooms").where("participants", "array-contains", uid).limit(80).get();
        totalChats = chatSnap.size;
        chatSnap.forEach(d => {
          const unread = d.data().unreadCounts && d.data().unreadCounts[uid] ? Number(d.data().unreadCounts[uid]) : 0;
          unreadChats += unread;
        });
      } catch(e) {}

      const msgEl = document.querySelector("#userDropdown [data-patron-menu='messages']");
      if (msgEl) {
        msgEl.dataset.count = `${unreadMessages}/${totalMessages}`;
        msgEl.textContent = `${tt("nav.inbox", {}, "FloqR Inbox")} (${msgEl.dataset.count})`;
      }

      const chatEl = document.querySelector("#userDropdown [data-patron-menu='chats']");
      if (chatEl) {
        chatEl.dataset.count = `${unreadChats}/${totalChats}`;
        chatEl.textContent = `${tt("nav.minglChat", {}, "Mingl Chat")} (${chatEl.dataset.count})`;
      }
      applyMenuFeatureLinks({uid});
    } catch(e) {
      console.warn("Could not update profile menu counts", e);
    }
  }

  function applyMenuFeatureLinks(user) {
    const fs = window.FLOQRFeatureServices;
    const host = byId("userDropdown");
    const authUser = user?.uid ? user : (auth.currentUser || user);
    if (!fs?.ensureLoaded || !host || !authUser?.uid) return;
    // Fail-closed for every patron: mint links hidden, then reveal only what Features & Services allows.
    host.querySelectorAll("[data-floqr-feature-link]").forEach(el => {
      el.classList.add("hidden");
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
    });
    fs.ensureLoaded({db, user: authUser, profile: cachedUserProfile})
      .then(() => fs.applyFeatureLinks(host))
      .catch(error => console.warn("Profile menu feature links", error?.message || error));
  }


  document.addEventListener("DOMContentLoaded", function(){
    window.FLOQRAdCampaigns?.loadFirestoreSpotAds?.(db).catch(() => {});
    detectRenderContext();
    window.FLOQRI18n?.init?.({}).then(() => window.FLOQRI18n?.applyDom?.()).catch(() => {});
    window.addEventListener("resize", detectRenderContext);
    window.addEventListener("orientationchange", detectRenderContext);
    setStatus("");
    auth.getRedirectResult().then(async result => {
      let pending = "";
      try {
        pending = sessionStorage.getItem(AUTH_REDIRECT_PENDING_KEY) || "";
        sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY);
      } catch (_) {}
      if (result?.user) {
        setStatus(L("pa.signedInAs", "Signed in as {account}", {account: result.user.email || result.user.displayName || result.user.uid}));
        return;
      }
      // Redirect may hydrate via onAuthStateChanged a tick later — wait briefly before failing.
      if (pending) {
        const waited = await new Promise(resolve => {
          if (auth.currentUser) { resolve(auth.currentUser); return; }
          let done = false;
          const finish = (user) => {
            if (done) return;
            done = true;
            try { unsub(); } catch (_) {}
            resolve(user || null);
          };
          const unsub = auth.onAuthStateChanged(user => { if (user) finish(user); });
          setTimeout(() => finish(auth.currentUser || null), 2500);
        });
        if (waited) {
          setStatus(L("pa.signedInAs", "Signed in as {account}", {account: waited.email || waited.displayName || waited.uid}));
          return;
        }
        /* Redirect restored no session (common on iOS ITP + GitHub Pages). Prefer popup next. */
        try { sessionStorage.setItem(AUTH_PREFER_POPUP_KEY, "1"); } catch (_) {}
        setStatus(L("pa.fullPageSignInCouldNot", "{provider} full-page sign-in could not finish on this browser. Tap Continue with {provider} again and allow the popup, or use Email / SMS OTP.", {provider: pending}));
      }
    }).catch(e => {
      try { sessionStorage.removeItem(AUTH_REDIRECT_PENDING_KEY); } catch (_) {}
      try { sessionStorage.setItem(AUTH_PREFER_POPUP_KEY, "1"); } catch (_) {}
      setStatus(oauthAuthErrorMessage(e, "Sign-in"));
    });
    setTimeout(() => document.documentElement.classList.remove("floqr-auth-resolving"), 8000);
    let hadSignedInUser = false;
    auth.onAuthStateChanged(async user => {
      const wasSignedIn = hadSignedInUser;
      currentUser = user;
      updateLoginUI(user);
      rememberSignedInHint(user);
      if (user) {
        window.FLOQRDoohFeed?.prefetchAll?.();
        window.FLOQRGamTest?.reset?.(); // a different user never inherits the previous user's slot
        window.FLOQRGamTest?.refresh?.();
      }
      if (!user) {
        closeUserDropdown();
        window.FLOQRDoohFeed?.reset?.();
        window.FLOQRGamTest?.reset?.();
        try { window.FLOQRChromeScheme?.syncFromStorage?.({force: true}); } catch (_) { /* ignore */ }
        // Only soft-route to login after a real sign-out — not the initial null before session restore.
        if (wasSignedIn && !byId("landingPage")?.classList.contains("active")) showPage("landingPage");
        hadSignedInUser = false;
        const gateParams = new URLSearchParams(window.location.search);
        const conflictMessage = window.FLOQRAccountUnifier?.takeSignInConflictMessage?.() || "";
        if (conflictMessage) {
          setStatus(conflictMessage);
        } else if (gateParams.get("phoneInUse") === "1") {
          setStatus(tt("profile.phone.inUse", null, "This mobile is already on a FLOQR account. Sign in with that account. Same phone means the same person."));
        } else if (gateParams.get("accountMerged") === "1") {
          setStatus(tt("profile.phone.merged", null, "This sign-in was merged into another FLOQR account. Sign in with that account."));
        } else if (safeReturnTo(pendingReturnTo)) setStatus(tt("app.signInToContinue", null, "Sign in to continue to the page you opened."));
        return;
      }
      const signInGuard = await window.FLOQRAccountUnifier?.checkSignInConflict?.();
      if (signInGuard?.conflict) {
        if (signInGuard.relinked) return; // linked by the owner: the new sign-in event continues
        currentUser = null;
        updateLoginUI(null);
        window.FLOQRAccountUnifier?.takeSignInConflictMessage?.();
        closeUserDropdown();
        showPage("landingPage");
        setStatus(signInGuard.message);
        return;
      }
      hadSignedInUser = true;
      if (byId("landingPage")?.classList.contains("active")) {
        if (isShoutoutDeepLink()) byId("landingPage").classList.remove("active");
        else if (safeReturnTo(pendingReturnTo)) {
          // Provider buttons stay hidden (botdee-search.css) so a second tap cannot start another sign-in.
          document.documentElement.classList.add("floqr-auth-returning");
          setStatus(tt("app.returningToPage", null, "Signed in. Taking you back to the page you opened…"));
        }
        else showPage("categoryPage");
      }
      try {
        await afterLogin();
      } finally {
        document.documentElement.classList.remove("floqr-auth-returning");
      }
        applyMenuFeatureLinks(currentUser);
    });
    bindCategoryBotDee();
    window.addEventListener("floqr:location-updated", () => {
      resetUserLocationContext();
      if (byId("listingPage")?.classList.contains("active")) renderGrid();
    });
    bind("googleLoginBtn", loginGoogle); bind("facebookLoginBtn", loginFacebook); bind("microsoftLoginBtn", loginMicrosoft); bind("showEmailOtpBtn", showEmailOtpPanel); bind("requestEmailOtpBtn", requestEmailOtp); bind("emailOtpHaveCodeBtn", useExistingEmailOtpCode); bind("verifyEmailOtpBtn", verifyEmailOtp); bind("emailOtpSentCloseBtn", closeEmailOtpSentModal); bind("emailOtpSentCloseX", closeEmailOtpSentModal); bind("showWhatsAppOtpBtn", showWhatsAppOtpPanel); bind("requestWhatsAppOtpBtn", requestWhatsAppOtp); bind("verifyWhatsAppOtpBtn", verifyWhatsAppOtp); bind("showSmsOtpBtn", showSmsOtpPanel); bind("sendOtpBtn", sendPhoneCode); bind("verifyOtpBtn", verifyPhoneCode);
    bind("dropdownSignInBtn", () => {
      byId("userDropdown")?.classList.add("hidden");
      showPage("landingPage");
      setStatus(L("pa.pleaseSignInOrSignUp", "Please Sign-In or Sign-Up:"));
    });
    ["logoutBtn1","logoutBtn2","logoutBtn3","logoutBtn4","logoutBtn5","logoutBtn6","logoutBtnClubActions"].forEach(id => bind(id, logout));
    bind("eventsBtn", () => openCategory("events")); bind("clubsBtn", () => openCategory("clubs")); bind("loungesBtn", () => openCategory("lounges")); bind("loungeClubBtn", () => openCategory("lounge-club")); bind("beachClubsBtn", () => openCategory("beach-clubs")); bind("shoutoutBtn", () => openCategory("shoutout"));
    bind("shoutoutBtnCard", (event) => { event?.preventDefault?.(); showShoutoutLanding(); }); bind("minglBtnCard", () => showAdSplash("mingl", () => showMinglLanding()));
    const settingsCard = byId("settingsBtnCard");
    if (settingsCard) {
      settingsCard.href = window.FLOQRNav?.portalHome?.({from: "search", tab: "appearance"})
        || "./patron-portal.html?from=search&tab=appearance";
    }
    /* s3.4.069: the page before this one is often a protected page that sent the patron here, so
       history.back() would bounce straight back. Back goes to Search when the profile is done, else Welcome. */
    bind("backToWelcomeFromProfileBtn", () => {
      pendingReturnTo = "";
      try {
        const url = new URL(window.location.href);
        ["profileRequired", "returnTo"].forEach(k => url.searchParams.delete(k));
        history.replaceState(null, "", url.toString());
      } catch (_) {}
      /* A signed-in patron never goes back to the Welcome sign-in card (it flashed the old FloqR mark and
         asked them to sign in again). Only a signed-out visitor sees Welcome. */
      if (currentUser || profileAlreadySaved(cachedUserProfile)) continueToMainCategories();
      else showPage("landingPage");
    });
    bind("backToWelcomeBtn", () => floqrHistoryBackOr(() => showPage("landingPage")));
    bind("backToCategoriesFromMinglBtn", () => showPage("categoryPage"));
    byId("minglSearch")?.addEventListener("input", renderMinglPeople);
    profileHeightCtl = window.FLOQRProfileLocale?.bindHeightFields?.({
      unit: "profileHeightUnit",
      height: "profileHeight",
      hint: "profileHeightHint",
      locale: currentProfileLocale
    }) || null;
    profileGeoCtl = window.FLOQRGeoCatalog?.bind?.({
      countryEl: byId("profileCountry"),
      regionEl: byId("profileTaxiRegion"),
      regionTextEl: byId("profileTaxiRegionText"),
      regionLabelEl: byId("profileTaxiRegionLabel"),
      dialEl: byId("profilePhoneDial"),
      nationalEl: byId("profilePhoneNational"),
      hiddenEl: byId("profilePhone"),
      onCountry: () => {
        applyProfileHeightUnit({fromCountry: true});
        profilePickupCtl?.paintPostal?.();
        profilePickupCtl?.validate?.(false);
      }
    }) || null;
    profilePickupCtl = window.FLOQRProfileLocale?.bindPickupFields?.({
      ids: {
        streetNumber: "profileTaxiStreetNumber",
        streetName: "profileTaxiStreetName",
        city: "profileTaxiCity",
        region: "profileTaxiRegion",
        regionText: "profileTaxiRegionText",
        postal: "profileTaxiPostal",
        postalLabel: "profileTaxiPostalLabel",
        composed: "profileTaxiPickupAddress",
        hint: "profileTaxiHint"
      },
      locale: currentProfileLocale
    }) || null;
    window.FLOQRProfileLocale?.resolveIpCountry?.().then(hint => {
      profileLocaleHint = hint || {};
      if (!byId("profileCountry")?.value && (hint.ipCountryCode || hint.ipCountry)) {
        profileGeoCtl?.setCountry?.(hint.ipCountryCode || hint.ipCountry, {silent: true});
      }
      residenceCtl?.suggestIp(hint.ipCountryCode || hint.ipCountry);
      applyProfileHeightUnit();
    }).catch(() => {});
    byId("profileCountry")?.addEventListener("change", () => applyProfileHeightUnit({fromCountry: true}));
    applyProfileHeightUnit();
    byId("sendMinglMessageBtn")?.addEventListener("click", sendMinglMessage);
    byId("improveMinglMessageBtn")?.addEventListener("click", improveMinglDraft);
    byId("minglMessageInput")?.addEventListener("input", highlightMinglDraft);
    byId("minglMessageInput")?.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        sendMinglMessage();
      }
    });
    updateMinglGrammarControls();
    document.querySelectorAll("[data-mingl-emoji]").forEach(button => {
      button.addEventListener("click", () => insertMinglEmoji(button.dataset.minglEmoji || ""));
    });
    byId("minglRequestStatusBtn")?.addEventListener("click", event => {
      event.stopPropagation();
      byId("minglRequestStatusPopout")?.classList.toggle("hidden");
    });
    document.addEventListener("click", event => {
      if (!event.target.closest("#minglRequestStatusPopout") && !event.target.closest("#minglRequestStatusBtn")) {
        byId("minglRequestStatusPopout")?.classList.add("hidden");
      }
      if (event.target.closest(".profile-datapoint")) return;
      document.querySelectorAll(".profile-datapoint[open]").forEach(detail => detail.removeAttribute("open"));
    });
    bind("backFromAdBtn", cancelAdSplash);
    bind("backToCategoriesFromActionsBtn", () => showPage("categoryPage"));
    bind("clubShoutoutBtn", () => showAdSplash("shoutout", () => openCategoryAfterAd("shoutout"), { venue: true }));
    bind("backToCategoriesBtn", () => showPage("categoryPage"));
    bind("backToCategoriesFromActionsBtn", () => showPage("categoryPage"));
    bind("reserveTableBtn", () => showAdSplash("clubs", () => openCategoryAfterAd("club-action:reserve-a-table"), { venue: true }));
    bind("joinGuestListBtn", () => showAdSplash("events", () => openCategoryAfterAd("club-action:join-guest-list"), { venue: true }));
    bind("payVipEntryBtn", () => showAdSplash("lounge-club", () => openCategoryAfterAd("club-action:pay-vip-entry"), { venue: true }));
    bind("payEventEntryBtn", () => showAdSplash("events", () => openCategoryAfterAd("club-action:pay-event-entry"), { venue: true }));
    bind("payStdEntryBtn", () => showAdSplash("clubs", () => openCategoryAfterAd("club-action:pay-std-entry"), { venue: true })); bind("backToListingBtn", () => showListing()); bind("backToTemplatesBtn", showTemplateSelection); bind("goToEditorBtn", goToEditor); bind("previewShoutoutBtn", openShoutoutPreviewModal); bind("closeShoutoutPreviewBtn", closeShoutoutPreviewModal); bind("saveShoutoutDraftBtn", saveShoutoutDraft); bind("submitShoutoutBtn", submitShoutout); bind("aiSuggestBtn", () => applyAiSuggestion()); bind("pastShoutoutsBtn", loadPastShoutoutsForReuse); bind("editSubmittedShoutoutBtn", editSubmittedShoutout); bind("confirmGoMinglBtn", goToMinglFromConfirmation); bind("confirmGoBartrBtn", goToBartrFromConfirmation); bind("skipConfirmationBtn", returnToMainFromConfirmation); bind("minglQuickChatBtn", openMinglChatShortcut); bind("minglQuickSearchBtn", focusMinglPeopleSearch);
    document.querySelectorAll("[data-ai-tone]").forEach(btn => btn.addEventListener("click", () => applyAiSuggestion(btn.dataset.aiTone || "")));
    bind("userMenuBtn", toggleUserDropdown);
    bind("dropdownSignOutBtn", logout);
    byId("userDropdown")?.addEventListener("click", closeUserDropdownOnNavClick);
    window.addEventListener("pageshow", (ev) => {
      closeUserDropdown();
      try { window.FLOQRChromeScheme?.syncFromStorage?.({force: !!ev?.persisted}); } catch (_) { /* ignore */ }
    });
    window.addEventListener("popstate", () => closeUserDropdown());
    window.addEventListener("floqr-chrome-change", () => {
      try { window.FLOQRChromeScheme?.syncFromStorage?.({force: true}); } catch (_) { /* ignore */ }
    });
    bind("saveProfileBtn", saveProfile);
    floqrId().bindInstagramInput?.(byId("profileInstagram"));
    floqrId().bindFloqrHandleInput?.(byId("profileUsername"));
    byId("templateSearch")?.addEventListener("input", () => { renderTemplates(); });
    byId("templateSearchForm")?.addEventListener("submit", event => {
      event.preventDefault();
      renderTemplates();
    });
    byId("minglImageInput")?.addEventListener("change", renderMinglAttachmentPreview);
    byId("includeAttribution")?.addEventListener("change", () => { syncAttribution(); schedulePersonalizedShoutOutRecommendations(); });
    byId("attributionChoice")?.addEventListener("change", () => { syncAttribution(); schedulePersonalizedShoutOutRecommendations(); });
    byId("soccerNameSource")?.addEventListener("change", () => { syncSoccerJerseyFields(); updatePreview(); schedulePersonalizedShoutOutRecommendations(); });
    byId("ballerNameSource")?.addEventListener("change", () => { syncBallerCardFields(); updatePreview(); schedulePersonalizedShoutOutRecommendations(); });
    byId("ballerManualName")?.addEventListener("input", () => { syncBallerCardFields(); updatePreview(); schedulePersonalizedShoutOutRecommendations(); });
    byId("ballerCompanyPreset")?.addEventListener("change", () => { syncBallerCardFields(); updatePreview(); schedulePersonalizedShoutOutRecommendations(); });
    byId("ballerCustomCompany")?.addEventListener("input", () => {
      const el = byId("ballerCustomCompany");
      if (el) {
        const next = ballerCompanyNormalize(el.value);
        if (el.value !== next) el.value = next;
      }
      syncBallerCardFields();
      updatePreview();
      schedulePersonalizedShoutOutRecommendations();
    });
    byId("ballerFaceScale")?.addEventListener("input", () => { updatePreview(); });
    byId("ballerFacePosY")?.addEventListener("input", () => { updatePreview(); });
    byId("soccerTeamId")?.addEventListener("change", () => { syncSoccerJerseyFields(); updatePreview(); });
    byId("jerseyColorway")?.addEventListener("change", () => { syncSoccerJerseyFields(); updatePreview(); });
    byId("soccerManualName")?.addEventListener("input", () => { syncSoccerJerseyFields(); updatePreview(); schedulePersonalizedShoutOutRecommendations(); });
    byId("jerseyState")?.addEventListener("input", () => { syncSoccerJerseyFields(); updatePreview(); });
    byId("soccerJerseyNumber")?.addEventListener("input", event => {
      // Any character allowed; hard-cap at 2 glyphs for soccer templates.
      const next = glyphCap(event.currentTarget.value, 2);
      if (event.currentTarget.value !== next) event.currentTarget.value = next;
      syncSoccerJerseyFields();
      updatePreview();
      schedulePersonalizedShoutOutRecommendations();
    });
    byId("shoutoutTone")?.addEventListener("change", schedulePersonalizedShoutOutRecommendations);
    byId("shoutoutEventType")?.addEventListener("change", schedulePersonalizedShoutOutRecommendations);
    byId("shoutoutPreviewModal")?.addEventListener("click", event => {
      if (event.target?.id === "shoutoutPreviewModal") closeShoutoutPreviewModal();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") closeShoutoutPreviewModal();
    });
    document.addEventListener("click", closeUserDropdownOnOutsideClick);
    ["mainText","subText"].forEach(id => byId(id)?.addEventListener("input", schedulePersonalizedShoutOutRecommendations));
    byId("mainText")?.addEventListener("input", event => {
      if (isSoccerJerseyTemplate() && !isNflDualJerseyTemplate()) {
        syncSoccerJerseyFields();
        updatePreview();
        updateTemplateCharacterCapHint();
        return;
      }
      if (isUseShoutOutPlaceholder(event.currentTarget.value)) event.currentTarget.value = "";
      const next = clampMainTextWhileTyping(event.currentTarget.value);
      if (event.currentTarget.value !== next) event.currentTarget.value = next;
      updateTemplateCharacterCapHint();
    });
    byId("mainText")?.addEventListener("blur", event => {
      applyFittedMainText(event.currentTarget);
      updateTemplateCharacterCapHint();
      updatePreview();
    });
    byId("shoutoutScreenFormat")?.addEventListener("change", event => { selectedScreenFormatId = event.currentTarget.value; updateMediaEditorForTemplate(); schedulePersonalizedShoutOutRecommendations(); updatePreview(); });
    ["mainText","subText","mediaUrl","shoutoutMediaUrl","shoutoutMediaType","shoutoutMediaFit"].forEach(id => byId(id)?.addEventListener("input", updatePreview));
    bindFootballTeamEditor();
    window.FLOQRIntentSearch?.bindIntentSearch({
      onShoutout: () => showShoutoutLanding(),
      onMingl: () => showMinglLanding()
    });
    const botDeePanel = byId("botDeeSearchPanel");
    const botDeeHelpBtn = byId("botDeeHelpBtn");
    const botDeeHelpPop = byId("botDeeHelpPopout");
    const botDeeHelpClose = byId("botDeeHelpClose");
    function setBotDeeHelpOpen(open) {
      if (!botDeeHelpPop || !botDeeHelpBtn) return;
      botDeeHelpPop.classList.toggle("hidden", !open);
      botDeeHelpPop.setAttribute("aria-hidden", open ? "false" : "true");
      botDeeHelpBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }
    botDeeHelpBtn?.addEventListener("click", event => {
      event.stopPropagation();
      setBotDeeHelpOpen(botDeeHelpPop?.classList.contains("hidden"));
    });
    botDeeHelpClose?.addEventListener("click", () => setBotDeeHelpOpen(false));
    document.addEventListener("click", event => {
      if (!botDeeHelpPop || botDeeHelpPop.classList.contains("hidden")) return;
      if (botDeeHelpPop.contains(event.target) || botDeeHelpBtn?.contains(event.target)) return;
      setBotDeeHelpOpen(false);
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") setBotDeeHelpOpen(false);
    });
    window.FLOQRBotDee?.bindBotDee({
      onOpenSearch() {
        if (botDeePanel) {
          botDeePanel.classList.add("open");
          botDeePanel.setAttribute("aria-hidden", "false");
        }
      }
    });
    window.FLOQRNav?.applyStartPage(showPage);
    window.addEventListener("floqr:ui-language", () => {
      if (currentUser) ensureProfileMenuEnhancements(currentUser);
      const minglPage = byId("minglLandingPage");
      if (currentUser && minglPage?.classList.contains("active")) {
        void loadMingl();
      }
      const listingPage = byId("listingPage");
      if (listingPage?.classList.contains("active")) {
        populateFilters();
        renderGrid();
      }
    });
  });

  auth.onAuthStateChanged(user => {
    if (user) setTimeout(() => ensureProfileMenuEnhancements(user), 500);
  });

})();



/* v28.4 override: patron menu + guest-list routing */
(function(){
  function byId(id){ return document.getElementById(id); }
  function esc(v){ return String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c])); }
  function initials(user){
    const n = user?.displayName || user?.email || "Patron";
    return n.split(/[ @._-]+/).filter(Boolean).slice(0,2).map(x => x[0]).join("").toUpperCase() || "P";
  }
  function selectedLocationId(){
    return window.selectedLocationId || window.locationId?.() || new URL(location.href).searchParams.get("location") || new URL(location.href).searchParams.get("club") || "zebbies-garden-washington-dc";
  }
  window.openGuestListForLocation = function(locationId){
    const url = new URL("./guest-list.html", location.href);
    url.searchParams.set("location", locationId || selectedLocationId());
    const promoter = new URL(location.href).searchParams.get("promoter");
    if (promoter) url.searchParams.set("promoter", promoter);
    location.href = url.toString();
  };

  async function counts(uid){
    const out = {tm:0, um:0, tc:0, uc:0};
    const seen = new Set();
    const tally = (doc) => {
      if (!doc?.id || seen.has(doc.id)) return;
      const data = doc.data() || {};
      if (data.deleted) return;
      seen.add(doc.id);
      out.tm += 1;
      if (!data.read) out.um += 1;
    };
    try{
      const db = firebase.firestore();
      const ns = await db.collection("inboxNotifications").where("recipientUid","==",uid).limit(80).get();
      ns.forEach(tally);
    }catch(e){}
    try{
      const db = firebase.firestore();
      const ms = await db.collection("messages").where("recipientUid","==",uid).limit(80).get();
      ms.forEach(tally);
    }catch(e){}
    try{
      const db = firebase.firestore();
      const cs = await db.collection("chatRooms").where("participants","array-contains",uid).limit(80).get();
      out.tc = cs.size; cs.forEach(d => { out.uc += Number((d.data().unreadCounts || {})[uid] || 0); });
    }catch(e){}
    return out;
  }

  async function enhanceMenu(user){
    if(!user) return;
    document.querySelectorAll("#userMenu > [data-patron-menu], #userMenu > a.profile-menu-link, #userMenu > .profile-menu-line").forEach(node => node.remove());
    const host = byId("userDropdown");
    if(!host) return;
    if (host.querySelector("[data-patron-menu='portal']")) return;
    const c = await counts(user.uid);
    if (host.querySelector("[data-patron-menu='portal']")) return;
    const signOut = host.querySelector("#dropdownSignOutBtn") || host.querySelector("[data-patron-logout]") || host.querySelector("[data-i18n='app.signOut']");
    const t = (key, fallback, vars) => {
      try {
        const out = window.FLOQRI18n?.t?.(key, vars || {});
        if (out && out !== key) return out;
      } catch (_) {}
      return fallback;
    };
    const block = document.createElement("div");
    block.innerHTML = `
      <a class="profile-menu-link" data-patron-menu="portal" href="${window.FLOQRNav?.portalHome() || "./patron-portal.html"}">${esc(t("portal.title", "My Profile and Settings"))}</a>
      <div class="profile-menu-line" data-patron-menu="level">${esc(t("profile.menu.memberLevel", "Member Type: Patron", { level: "Patron" }))}</div>
      <a class="profile-menu-link" data-patron-menu="messages" href="${window.FLOQRNav?.portalHome({ tab: "inbox" }) || "./patron-portal.html?tab=inbox"}">${esc(t("nav.inbox", "FloqR Inbox"))} (${esc(c.um)}/${esc(c.tm)})</a>
      <a class="profile-menu-link hidden" hidden aria-hidden="true" data-patron-menu="chats" data-floqr-feature-link="mingl" href="${window.FLOQRNav?.portalLink("./mingl-chat.html") || "./mingl-chat.html?from=portal"}">${esc(t("nav.mingl", "Mingl"))} (${esc(c.uc)}/${esc(c.tc)})</a>`;
    while (block.firstChild) {
      if (signOut) host.insertBefore(block.firstChild, signOut);
      else host.appendChild(block.firstChild);
    }
  }

  document.addEventListener("click", function(e){
    if(e.target.closest("[data-patron-logout]")){
      e.preventDefault();
      e.stopPropagation();
      if(window.jadzPatronLogout) window.jadzPatronLogout();
      else if(window.firebase && firebase.auth) firebase.auth().signOut().then(()=>{location.href="./";});
      return;
    }
    const el = e.target.closest("button,a,[role='button']");
    if(!el) return;
    const text = String(el.textContent || el.getAttribute("aria-label") || "").toLowerCase();
    if(text.includes("guest list") || text.includes("join guest")){
      window.__jadzActionMode = "guest-list";
    }
    if(window.__jadzActionMode === "guest-list" && text.trim() === "continue"){
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      window.openGuestListForLocation();
    }
  }, true);

  const waitAuth = setInterval(function(){
    try{
      if(window.firebase && firebase.auth){
        clearInterval(waitAuth);
        firebase.auth().onAuthStateChanged(user => {
          if (!user) return;
          setTimeout(async () => {
            await enhanceMenu(user);
            const menu = byId("userDropdown");
            const fs = window.FLOQRFeatureServices;
            if (!fs?.ensureLoaded || !menu) return;
            fs.ensureLoaded({db: firebase.firestore(), user})
              .then(() => fs.applyFeatureLinks(menu))
              .catch(error => console.warn("Profile menu feature links", error?.message || error));
          }, 350);
        });
      }
    }catch(e){}
  }, 250);
})();

/* v28.4 override: club service isolation + inbox notification */
(function(){
function qs(n){return new URL(location.href).searchParams.get(n)||"";}
function currentLoc(){return window.selectedLocationId||window.locationId?.()||qs("location")||qs("club")||"zebbies-garden-washington-dc";}
const L = FLOQR_PATRON_L;
window.getEnabledServicesForLocation=function(id){return (window.SHOUTOUT_LOCATION_SERVICES||{})[id]||window.SHOUTOUT_DEFAULT_LOCATION_SERVICES||["shoutout","guestList"];};
window.openServiceForLocation=function(service,id){id=id||currentLoc();if(service==="guestList"){let u=new URL("./guest-list.html",location.href);u.searchParams.set("location",id);let pr=qs("promoter");if(pr)u.searchParams.set("promoter",pr);location.href=u.toString();return;} if(service!=="shoutout"){alert(L("pa.serviceNotYetEnabled", "{service} is not yet enabled in this demo workflow.", {service: (window.SHOUTOUT_SERVICE_LABELS||{})[service]||service}));}};
async function note(payload){try{let u=firebase.auth().currentUser;if(!u)return;await firebase.firestore().collection("inboxNotifications").add({recipientUid:u.uid,recipientEmail:u.email||"",read:false,createdAt:firebase.firestore.FieldValue.serverTimestamp(),...payload});}catch(e){}}
window.createShoutOutSubmissionNotification=async function(s){const link=s.modifyLink||`./patron-portal.html?tab=shoutouts&ref=${encodeURIComponent(s.referenceNumber||"")}`;await note({type:"shoutoutSubmitted",title:"ShoutOut Submitted",body:`Your ShoutOut was submitted for ${s.locationName||s.clubName||s.clubLocationId||"the selected venue"}.\n\nModify ShoutOut: ${link}`,referenceNumber:s.referenceNumber||"",shoutoutId:s.shoutoutId||"",clubLocationId:s.clubLocationId||s.location||currentLoc(),status:s.status||"pending",link});};
document.addEventListener("click",function(e){let b=e.target.closest("[data-service]");if(b){e.preventDefault();e.stopPropagation();window.openServiceForLocation(b.dataset.service,currentLoc());return;}let el=e.target.closest("button,a,[role='button']");if(!el)return;let t=String(el.textContent||el.getAttribute("aria-label")||"").toLowerCase();if(t.includes("guest list")||t.includes("join guest"))window.__jadzActionMode="guest-list";if(window.__jadzActionMode==="guest-list"&&t.trim()==="continue"){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();window.openServiceForLocation("guestList",currentLoc());}},true);
})();

/* v28.5 media upload templates override */
(function(){
"use strict";
const L = FLOQR_PATRON_L;
function byId(id){return document.getElementById(id);}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));}
function templateAllowsMedia(){const id=document.body?.dataset.selectedTemplate||"blackwhite";const t=(window.SHOUTOUT_TEMPLATES||{})[id]||{};return !!(t.supportsMedia||t.supportsImage||t.supportsVideo);}
function templateAcceptsMedia(){const id=document.body?.dataset.selectedTemplate||"blackwhite";const t=(window.SHOUTOUT_TEMPLATES||{})[id]||{};if(t.supportsVideo||t.supportsMedia)return "image/*,video/mp4,video/quicktime,video/webm";if(t.supportsImage)return "image/*";return "";}
function templateUploadLabel(){const id=document.body?.dataset.selectedTemplate||"blackwhite";const t=(window.SHOUTOUT_TEMPLATES||{})[id]||{};return (t.supportsVideo||t.supportsMedia)?L("pa.uploadImageOrVideo", "Upload Image or Video"):L("pa.uploadImage", "Upload Image");}
function editorHost(){return byId("editorPage")||byId("screenEditor")||document.querySelector("#editor,.editor-page,[data-screen='editor']");}
function templateHost(){return byId("templateList")||byId("templatesList")||document.querySelector(".template-list");}
function ensureMediaEditor(){
 const host=editorHost(); if(!host||byId("shoutoutMediaUpload")||!templateAllowsMedia())return;
 const box=document.createElement("div"); box.className="card media-upload-card"; box.innerHTML=`<h2>${esc(L("pa.mediaUpload", "Media Upload"))}</h2><p class="sub small">${esc(L("pa.addMediaOnlyWhenSupported", "Add media only when this template supports it."))}</p><label>${esc(templateUploadLabel())}<input id="shoutoutMediaUpload" type="file" accept="${templateAcceptsMedia()}"></label><div id="shoutoutMediaPreview" class="media-preview-box hidden"></div><input id="shoutoutMediaUrl" type="hidden"><input id="shoutoutMediaType" type="hidden">`; host.appendChild(box);
 byId("shoutoutMediaUpload").addEventListener("change",e=>{const f=e.target.files&&e.target.files[0],prev=byId("shoutoutMediaPreview"); if(!f||!prev)return; const url=URL.createObjectURL(f); const isV=f.type.startsWith("video/"); prev.classList.remove("hidden"); prev.innerHTML=isV?`<video src="${url}" controls playsinline muted loop></video><p>${esc(f.name)}</p>`:`<img src="${url}" alt=""><p>${esc(f.name)}</p>`;});
}
async function uploadSelectedMedia(referenceNumber){
 const input=byId("shoutoutMediaUpload"), file=input&&input.files&&input.files[0]; if(!file)return {mediaUrl:"",mediaType:""};
 if(!firebase.storage){alert(L("pa.firebaseStorageSdkNotLoaded", "Firebase Storage SDK is not loaded."));return {mediaUrl:"",mediaType:""};}
 const user=firebase.auth().currentUser; if(!user)throw new Error(L("pa.signInFirst", "Sign in first."));
 const safeName=((referenceNumber||Date.now())+"-"+file.name).replace(/[^a-zA-Z0-9._-]/g,"_");
 const storagePath=`shoutouts/${user.uid}/${referenceNumber||Date.now()}/original/${safeName}`;
 const ref=firebase.storage().ref().child(storagePath);
 await ref.put(file,{contentType:file.type}); const mediaUrl=await ref.getDownloadURL(); const mediaType=file.type.startsWith("video/")?"video":"image";
 byId("shoutoutMediaUrl").value=mediaUrl; byId("shoutoutMediaType").value=mediaType; return {mediaUrl,mediaType,mediaFileName:file.name,mediaStoragePath:storagePath,mediaUploadedAt:firebase.firestore.FieldValue.serverTimestamp()};
}
function ensureTemplates(){
 const host=templateHost(); if(!host||host.dataset.v285==="1")return; host.dataset.v285="1";
 const lib=window.SHOUTOUT_MEDIA_TEMPLATE_LIBRARY||{};
 const wrap=document.createElement("div"); wrap.className="media-template-grid";
 wrap.innerHTML=Object.values(lib).map(t=>`<button class="media-template-card" data-template-id="${esc(t.id)}" type="button"><div class="template-preview-board tpl-${esc(t.previewStyle)}">${t.supportsVideo?`<div class="video-placeholder">${esc(L("pa.videoCaps", "VIDEO"))}</div>`:''}${t.supportsImage?`<div class="photo-placeholder">${esc(L("pa.photoCaps", "PHOTO"))}</div>`:''}<div><strong>${esc(t.mainText||t.name)}</strong><span>${esc(t.subText||t.category)}</span></div></div><h3>${esc(t.name)}</h3><p class="sub small">${esc(t.description||"")}</p></button>`).join("");
 host.prepend(wrap);
 wrap.addEventListener("click",e=>{const c=e.target.closest("[data-template-id]"); if(!c)return; wrap.querySelectorAll(".selected").forEach(x=>x.classList.remove("selected")); c.classList.add("selected"); window.selectedTemplate=c.dataset.templateId;});
}
function ensureSuggestions(){
 const host=editorHost(); if(!host||byId("aiSuggestionsBox")||byId("aiSuggestionList"))return;
 const box=document.createElement("div"); box.id="aiSuggestionsBox"; box.className="card"; box.innerHTML=`<h2 data-floqr-help-id="help-shoutout-recommendations" data-floqr-help-title="${esc(L("pa.shoutoutRecommendations", "ShoutOut Recommendations"))}" data-floqr-help-body="Pick a style and an event type, then tap Improve My ShoutOut for ideas that fit your template and display size. Tap any idea to put it in your message, then edit it if you like. Use Past ShoutOut brings back one of your earlier messages.">${esc(L("pa.shoutoutRecommendations", "ShoutOut Recommendations"))}</h2><div id="aiSuggestionList" class="dynamic-recommendation-list"><p class="sub small" data-keep-visible="true">${esc(L("pa.typeMessageOrChooseTone", "Type a message or choose a tone to generate personalized ideas."))}</p></div>`; host.appendChild(box);
 if(typeof window.refreshPersonalizedShoutOutRecommendations==="function") window.refreshPersonalizedShoutOutRecommendations();
}
window.jadzUploadSelectedShoutoutMedia=uploadSelectedMedia;
document.addEventListener("DOMContentLoaded",()=>{setTimeout(()=>{ensureTemplates();ensureMediaEditor();ensureSuggestions();},1000);setInterval(()=>{ensureTemplates();ensureMediaEditor();ensureSuggestions();},2500);});
})();


/* v28.6 single media input and live preview fix */
(function(){
  "use strict";
  const L = FLOQR_PATRON_L;
function byId(id){return document.getElementById(id);}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));}
  function templateAllowsMedia(){const id=document.body?.dataset.selectedTemplate||"blackwhite";const t=(window.SHOUTOUT_TEMPLATES||{})[id]||{};return !!(t.supportsMedia||t.supportsImage||t.supportsVideo);}
  function templateAcceptsMedia(){const id=document.body?.dataset.selectedTemplate||"blackwhite";const t=(window.SHOUTOUT_TEMPLATES||{})[id]||{};if(t.supportsVideo||t.supportsMedia)return "image/*,video/mp4,video/quicktime,video/webm";if(t.supportsImage)return "image/*";return "";}
  function templateUploadLabel(){const id=document.body?.dataset.selectedTemplate||"blackwhite";const t=(window.SHOUTOUT_TEMPLATES||{})[id]||{};return (t.supportsVideo||t.supportsMedia)?L("pa.uploadImageOrVideo", "Upload Image or Video"):L("pa.uploadImage", "Upload Image");}
  function findTextInput(){return byId("mainText")||byId("shoutoutText")||byId("messageText")||document.querySelector("textarea[name='mainText']")||document.querySelector("textarea")||document.querySelector("input[name='mainText']");}
  function findSubTextInput(){return byId("subText")||byId("shoutoutSubText")||document.querySelector("input[name='subText']")||document.querySelector("textarea[name='subText']");}
  function findEditor(){return byId("editorPage")||byId("screenEditor")||document.querySelector("#editor,.editor-page,[data-screen='editor']");}
  function controlsCard(){return byId("editorPage")?.querySelector(".composer > .card:not(.preview)")||byId("editorPage")?.querySelector(".composer .card")||findEditor();}
  function infoPopout(label,text,extraClass){
    return `<details class="info-popout ${extraClass||""}"><summary>${esc(label)}</summary><div class="info-popout-bubble">${esc(text)}</div></details>`;
  }
  function setVideoNotice(text,label){
    const notice=byId("videoTrimNotice");
    if(!notice)return;
    notice.innerHTML=text?infoPopout(label||L("pa.videoTrimWarning", "Video trim warning"),text,"warning-popout"):"";
  }
  function placeMediaCard(card){
    const host=controlsCard(); if(!host||!card)return;
    const panel=byId("aiMediaPanel"), submit=byId("submitShoutoutBtn"), status=byId("submitStatus");
    const anchor=(panel&&panel.parentElement===host)?panel:(submit&&submit.parentElement===host)?submit:(status&&status.parentElement===host)?status:null;
    if(card.parentElement!==host||card.nextElementSibling!==anchor) host.insertBefore(card, anchor||null);
  }
  function clearSelectedMedia(){
    const input=byId("shoutoutMediaUpload"), preview=byId("shoutoutMediaPreview");
    if(input) input.value="";
    if(preview){preview.classList.add("hidden");preview.innerHTML="";}
    ["shoutoutMediaUrl","shoutoutMediaType","mediaUrl","aiSelectedMediaVersion","aiEnhancementType","aiEnhancementPrompt","aiOriginalDuration","aiTrimmedDuration","aiTrimStart","aiTrimEnd"].forEach(id=>{const el=byId(id);if(el){el.value=id==="aiTrimStart"?"0":"";if(id==="shoutoutMediaUrl")delete el.dataset.previewUrl;el.dispatchEvent(new Event("input",{bubbles:true}));}});
    if("lastValidBallerFace" in window) window.lastValidBallerFace = null;
    if("ballerFaceRequestSeq" in window) window.ballerFaceRequestSeq = Number(window.ballerFaceRequestSeq || 0) + 1;
    if(typeof window.setBallerFaceStatus==="function") window.setBallerFaceStatus("");
    setVideoNotice("");
    const status=byId("uploadStatus"); if(status)status.textContent=L("pa.mediaRemoved", "Media removed.");
    if(window.FLOQRAIMedia?.resetSelection) window.FLOQRAIMedia.resetSelection();
    if(typeof window.updatePreview==="function") window.updatePreview();
  }
  function hideLegacyPhotoInput(){
    const legacy=byId("shoutoutPhotoWrap");
    if(legacy) legacy.classList.add("hidden");
  }
  function removeDuplicateMediaInputs(){
    const fileInputs=Array.from(document.querySelectorAll("input[type='file']")).filter(i=>!i.matches("[data-football-team-photo]")&&/image|photo|video|media|upload/i.test(((i.closest("label")||{}).textContent||"")+" "+(i.id||"")+" "+(i.name||"")));
    if(fileInputs.length<=1)return;
    let keep=byId("shoutoutMediaUpload")||fileInputs[0];
    keep.id="shoutoutMediaUpload";
    keep.accept="image/*,video/mp4,video/quicktime,video/webm";
    fileInputs.forEach(input=>{if(input!==keep){const wrap=input.closest("label")||input.parentElement;if(wrap)wrap.style.display="none";}});
  }
  function ensureSingleMediaUploader(){
    const editor=findEditor(); if(!editor)return;
    const existingCard=(byId("shoutoutMediaUpload")?.closest(".media-upload-card"))||byId("shoutoutMediaCard");
    if(!templateAllowsMedia()){
      removeDuplicateMediaInputs();
      if(existingCard) existingCard.classList.add("hidden");
      setVideoNotice("");
      return;
    }
    removeDuplicateMediaInputs();
    hideLegacyPhotoInput();
    let input=byId("shoutoutMediaUpload");
    let card=input?.closest(".media-upload-card")||byId("shoutoutMediaCard");
    if(!input){
      card=document.createElement("div");
      card.className="media-upload-card";
      card.innerHTML=`<h2>${esc(L("pa.mediaUpload", "Media Upload"))}</h2><p class="single-media-upload-note">${esc(L("pa.addMediaOnlyWhenSupported", "Add media only when this template supports it."))}</p><label>${esc(templateUploadLabel())}<input id="shoutoutMediaUpload" type="file" accept="${templateAcceptsMedia()}"></label><div class="button-row"><button id="removeShoutoutMediaBtn" type="button">${esc(L("pa.removeFile", "Remove file"))}</button></div><div id="shoutoutMediaPreview" class="media-preview-box hidden"></div><input id="shoutoutMediaUrl" type="hidden"><input id="shoutoutMediaType" type="hidden">`;
      placeMediaCard(card);
      input=byId("shoutoutMediaUpload");
    }
    if(card) card.classList.remove("hidden");
    if(!(typeof window.isBallerAlertTemplate==="function" && window.isBallerAlertTemplate())){
      const note=card?.querySelector(".single-media-upload-note");
      if(note) note.textContent=L("pa.addImageOrVideoHint", "Add an image or video for this media-capable template. Long videos warn and use only the first 7 seconds.");
      const label=card?.querySelector(".file-upload-label")||input?.closest("label");
      if(label){
        label.classList.remove("hidden");
        label.classList.remove("baller-file-input-host");
        label.removeAttribute("aria-hidden");
        if(label.firstChild) label.firstChild.textContent=`${templateUploadLabel()} `;
      }
      byId("ballerFaceActions")?.classList.add("hidden");
    }
    if(card&&!byId("removeShoutoutMediaBtn")){
      const row=document.createElement("div");
      row.className="button-row";
      row.innerHTML=`<button id="removeShoutoutMediaBtn" type="button">${esc(L("pa.removeFile", "Remove file"))}</button>`;
      const preview=byId("shoutoutMediaPreview");
      card.insertBefore(row, preview||null);
    }
    if(card) placeMediaCard(card);
    const ballerAlert = typeof window.isBallerAlertTemplate==="function" && window.isBallerAlertTemplate();
    input.accept=ballerAlert ? "image/*" : templateAcceptsMedia();
    if(!ballerAlert) input.removeAttribute("capture");
    input.onchange=renderLiveMediaPreview;
    const removeBtn=byId("removeShoutoutMediaBtn");
    if(removeBtn&&!removeBtn.dataset.bound){removeBtn.dataset.bound="1";removeBtn.addEventListener("click",clearSelectedMedia);}
    // Re-apply Baller's Alert dual Upload/Take actions after the generic uploader refresh.
    if(typeof window.isBallerAlertTemplate==="function" && window.isBallerAlertTemplate() && typeof window.syncBallerCardFields==="function"){
      window.syncBallerCardFields();
    }
  }
  function getCurrentText(){
    const main=findTextInput(), sub=findSubTextInput();
    return {mainText:main?main.value.trim():"", subText:sub?sub.value.trim():""};
  }
  function renderLiveMediaPreview(){
    const input=byId("shoutoutMediaUpload");
    const file=input&&input.files&&input.files[0];
    const preview=byId("shoutoutMediaPreview")||byId("liveShoutoutPreview");
    // Cancel / empty picker: keep the previous valid portrait (do not clear).
    if(!file){
      if(input) input.removeAttribute("capture");
      return;
    }
    setVideoNotice("");
    // After Take photo, drop capture so a later native picker is not camera-locked.
    input.removeAttribute("capture");
    // Baller's Alert: immediate local preview + upload + Gemini mask (do not wait for Submit).
    if(typeof window.isBallerAlertTemplate==="function" && window.isBallerAlertTemplate()){
      if(typeof window.processBallerFaceSelection==="function"){
        window.processBallerFaceSelection(file).catch(err => console.warn("baller face select", err?.message || err));
      }
      return;
    }
    if(!preview)return;
    const url=URL.createObjectURL(file);
    const isVideo=file.type.startsWith("video/");
    const text=getCurrentText();
    const mediaUrlField=byId("shoutoutMediaUrl");
    if(mediaUrlField)mediaUrlField.dataset.previewUrl=url;
    const mediaTypeField=byId("shoutoutMediaType");
    if(mediaTypeField)mediaTypeField.value=isVideo?"video":"image";
    preview.classList.remove("hidden");
    preview.innerHTML=`<div class="media-preview-stage">${isVideo?`<video src="${url}" autoplay muted loop playsinline controls></video>`:`<img src="${url}" alt="">`}<div class="media-preview-overlay"><strong>${esc(text.mainText||L("pa.yourShoutoutCaps", "YOUR SHOUTOUT"))}</strong><span>${esc(text.subText||L("pa.liveOnTheDisplayCaps", "LIVE ON THE DISPLAY"))}</span></div></div>${infoPopout(L("pa.mediaDetails", "Media details"),`${file.name} - ${isVideo?L("pa.videoPreview", "Video preview"):L("pa.imagePreview", "Image preview")}`,"media-details-popout")}`;
    if(typeof window.updatePreview==="function") window.updatePreview();
    if(isVideo){
      const video=preview.querySelector("video");
      video?.addEventListener("loadedmetadata",()=>{
        const duration=Number(video.duration||0);
        const trimEnd=Math.min(duration||7,7);
        const original=byId("aiOriginalDuration"), trimmed=byId("aiTrimmedDuration"), start=byId("aiTrimStart"), end=byId("aiTrimEnd"), version=byId("aiSelectedMediaVersion"), type=byId("aiEnhancementType"), prompt=byId("aiEnhancementPrompt");
        if(original)original.value=duration?String(duration):"";
        if(start)start.value="0";
        if(end)end.value=String(trimEnd);
        if(duration>7){
          if(trimmed)trimmed.value="7";
          if(version)version.value="trimmed";
          if(type)type.value="trim";
          if(prompt)prompt.value="Trim Video to 7 Seconds";
          setVideoNotice(L("pa.videoTooLongWarning", "Warning: this video is {seconds} seconds. FLOQR will cut and use only the first 7 seconds.", {seconds: duration.toFixed(1)}));
          video.addEventListener("timeupdate",()=>{if(video.currentTime>=7){try{video.currentTime=0;}catch(e){} video.play?.().catch(()=>{});}});
        }else{
          if(trimmed)trimmed.value=duration?String(duration):"";
          if(version)version.value="original";
          setVideoNotice(duration?L("pa.videoDurationReady", "Video duration {seconds} seconds. Ready.", {seconds: duration.toFixed(1)}):L("pa.videoReady", "Video ready."),L("pa.videoDetails", "Video details"));
        }
        if(typeof window.updatePreview==="function") window.updatePreview();
      });
    }
  }
  function refreshPreviewText(){
    const preview=byId("shoutoutMediaPreview")||byId("liveShoutoutPreview");
    if(!preview||preview.classList.contains("hidden"))return;
    const text=getCurrentText();
    const strong=preview.querySelector(".media-preview-overlay strong");
    const span=preview.querySelector(".media-preview-overlay span");
    if(strong)strong.textContent=text.mainText||L("pa.yourShoutoutCaps", "YOUR SHOUTOUT");
    if(span)span.textContent=text.subText||L("pa.liveOnTheDisplayCaps", "LIVE ON THE DISPLAY");
  }
  function patchAISuggestionButtons(){
    document.addEventListener("click",function(e){
      const btn=e.target.closest(".ai-suggestion,[data-ai-suggestion]");
      if(!btn)return;
      if(btn.classList.contains("personalized-ai-suggestion"))return;
      const input=findTextInput();
      if(input){
        input.value=btn.textContent.trim();
        input.dispatchEvent(new Event("input",{bubbles:true}));
        input.dispatchEvent(new Event("change",{bubbles:true}));
        refreshPreviewText();
      }
    },true);
  }
  function bindTextPreviewRefresh(){
    const main=findTextInput(), sub=findSubTextInput();
    if(main&&!main.dataset.v286Bound){main.dataset.v286Bound="1";main.addEventListener("input",refreshPreviewText);main.addEventListener("change",refreshPreviewText);}
    if(sub&&!sub.dataset.v286Bound){sub.dataset.v286Bound="1";sub.addEventListener("input",refreshPreviewText);sub.addEventListener("change",refreshPreviewText);}
  }
  async function uploadSingleSelectedMedia(referenceNumber){
    if(!templateAllowsMedia())return {mediaUrl:"",mediaType:""};
    const input=byId("shoutoutMediaUpload");
    const file=input&&input.files&&input.files[0];
    if(!file)return {mediaUrl:"",mediaType:""};
    if(!firebase.storage){alert(L("pa.firebaseStorageSdkNotLoaded", "Firebase Storage SDK is not loaded."));return {mediaUrl:"",mediaType:""};}
    const user=firebase.auth().currentUser;
    if(!user)throw new Error(L("pa.signInBeforeUploadingMedia", "Please sign in before uploading media."));
    const safeName=((referenceNumber||Date.now())+"-"+file.name).replace(/[^a-zA-Z0-9._-]/g,"_");
    const storagePath=`shoutouts/${user.uid}/${referenceNumber||Date.now()}/original/${safeName}`;
    const ref=firebase.storage().ref().child(storagePath);
    await ref.put(file,{contentType:file.type});
    const mediaUrl=await ref.getDownloadURL();
    const mediaType=file.type.startsWith("video/")?"video":"image";
    const mediaUrlInput=byId("shoutoutMediaUrl"), mediaTypeInput=byId("shoutoutMediaType");
    if(mediaUrlInput)mediaUrlInput.value=mediaUrl;
    if(mediaTypeInput)mediaTypeInput.value=mediaType;
    const duration = byId("aiOriginalDuration")?.value || "";
    const trimmedDuration = byId("aiTrimmedDuration")?.value || "";
    const trimStart = byId("aiTrimStart")?.value || "";
    const trimEnd = byId("aiTrimEnd")?.value || "";
    const selectedMediaVersion = byId("aiSelectedMediaVersion")?.value || (mediaType==="video" && Number(duration)>7 ? "trimmed" : "original");
    return {
      mediaUrl,
      mediaType,
      mediaFileName:file.name,
      mediaStoragePath:storagePath,
      originalMediaUrl:mediaUrl,
      selectedMediaVersion,
      aiEnhancementApplied:selectedMediaVersion==="trimmed",
      aiEnhancementType:selectedMediaVersion==="trimmed" ? "trim" : "none",
      aiEnhancementPrompt:selectedMediaVersion==="trimmed" ? "Trim Video to 7 Seconds" : "",
      originalDuration:duration ? Number(duration) : null,
      trimmedDuration:trimmedDuration ? Number(trimmedDuration) : null,
      trimStart:trimStart ? Number(trimStart) : 0,
      trimEnd:trimEnd ? Number(trimEnd) : null,
      trimProcessingMode:selectedMediaVersion==="trimmed" ? "metadata-first-seven-seconds" : "",
      trimWarning:selectedMediaVersion==="trimmed" ? "FLOQR will cut and use only the first 7 seconds." : "",
      mediaUploadedAt:firebase.firestore.FieldValue.serverTimestamp()
    };
  }
  window.jadzUploadSelectedShoutoutMedia=uploadSingleSelectedMedia;
  window.jadzEnsureSingleMediaUploader=ensureSingleMediaUploader;
  window.jadzRefreshShoutoutMediaPreview=refreshPreviewText;
  document.addEventListener("DOMContentLoaded",()=>{
    patchAISuggestionButtons();
    setInterval(()=>{ensureSingleMediaUploader();bindTextPreviewRefresh();removeDuplicateMediaInputs();},1000);
  });
})();
