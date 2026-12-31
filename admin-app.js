/* admin-app.js v29.09.99 - Venue Command Center; affiliated Club Admins only (no Zebbies default) */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const setText = (id, value) => {
    const el = byId(id);
    if (!el) return;
    const text = value == null ? "" : String(value);
    el.textContent = text;
    /* Do not leave idle success lines (e.g. Master Admin verified) on the header. */
    if (id === "adminStatus") el.classList.toggle("hidden", !text.trim());
  };
  function setDashboardQueueLink(cardId, count) {
    const card = byId(cardId);
    if (!card) return;
    const n = Number(count) || 0;
    card.dataset.queueCount = String(n);
    const linked = n > 1;
    card.classList.toggle("is-queue-link", linked);
    if (linked) {
      card.setAttribute("role", "link");
      card.tabIndex = 0;
    } else {
      card.removeAttribute("role");
      card.removeAttribute("tabindex");
    }
  }
  function bindDashboardQueueCards(activatePanel) {
    document.querySelectorAll("[data-queue-panel]").forEach(card => {
      if (card.dataset.queueBound === "1") return;
      card.dataset.queueBound = "1";
      const go = () => {
        if (Number(card.dataset.queueCount) > 1) activatePanel?.(card.dataset.queuePanel);
      };
      card.addEventListener("click", go);
      card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          go();
        }
      });
    });
  }
  const qs = (name, fallback = "") => new URL(window.location.href).searchParams.get(name) || fallback;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const safeUser = user => (user?.email || user?.phoneNumber || "unknown").toLowerCase();
  const money = value => new Intl.NumberFormat("en-US", {style:"currency", currency:"USD", maximumFractionDigits:0}).format(value || 0);

  if (!window.firebaseConfig) { setText("adminStatus", "firebase-config.js missing window.firebaseConfig."); return; }

  firebase.initializeApp(window.firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const storage = firebase.storage ? firebase.storage() : null;

  const requestedLocationId = canonicalStaticLocationId(qs("location", qs("club", "")));
  let locationId = requestedLocationId;
  const profileImportDraftId = qs("profileImportDraft", "");
  let loc = getStaticLocation(locationId);
  let publicClubProfile = {...loc};
  const MASTER_ADMIN_EMAILS = (window.SHOUTOUT_MASTER_ADMIN_EMAILS || window.SHOUTOUT_ADMIN_EMAILS || []).map(x => x.toLowerCase());
  let adminUsers = [];
  let adminDesignations = [];
  const featuredStaffDraft = new Map();
  let featuredStaffConsentSig = "";
  let selectedElectionUid = "";
  let pendingWorkerRows = [];
  let workerAssociationRequests = [];
  let clubMedia = [];
  let clubMediaEditTargetId = "";
  let clubMediaPreviewFile = null;
  let clubMediaPreviewObjectUrl = "";
  let clubMediaPendingExternal = null;
  let clubTemplates = {};
  let clubTemplateVariants = [];
  let guestListCampaigns = [];
  let adminMfaResolver = null;
  let adminMfaVerificationId = "";
  let adminMfaEnrollmentSession = null;
  let adminMfaRecaptcha = null;
  let clubConnectRefreshHandled = false;

  function canonicalStaticLocationId(id = "") {
    const key = String(id || "").trim().toLowerCase();
    if (!key) return "";
    const row = (window.SHOUTOUT_CLUB_LOCATIONS || {})[key] || {};
    return String(row.canonicalLocationId || row.aliasOf || row.mergedInto || key).toLowerCase();
  }

  function getStaticLocation(id = "") {
    const key = canonicalStaticLocationId(id);
    return (window.SHOUTOUT_CLUB_LOCATIONS || {})[key] || (window.SHOUTOUT_CLUB_LOCATIONS || {})[id] || { locationName: key, brand: key, genres: [], activityDates: [] };
  }

  async function resolveAdminLocationId(id = "") {
    let key = canonicalStaticLocationId(id);
    if (!key) return "";
    try {
      const alias = await db.collection("clubLocationAliases").doc(key).get();
      if (alias.exists && alias.data()?.canonicalLocationId) {
        key = String(alias.data().canonicalLocationId).toLowerCase();
      }
    } catch (e) {}
    try {
      const doc = await db.collection("clubLocations").doc(key).get();
      if (doc.exists) {
        const data = doc.data() || {};
        if (data.canonicalLocationId || data.aliasOf || data.mergedInto) {
          key = String(data.canonicalLocationId || data.aliasOf || data.mergedInto).toLowerCase();
        }
      }
    } catch (e) {}
    return canonicalStaticLocationId(key);
  }

  function stableVenueDisplayUrl(extra = {}) {
    return window.FLOQRNav?.stableDisplayUrl?.(locationId, extra) || `./display.html?location=${encodeURIComponent(locationId)}`;
  }

  function stableVenueSecondaryDisplayUrl(extra = {}) {
    return window.FLOQRNav?.stableSecondaryDisplayUrl?.(locationId, extra)
      || `./display2.html?location=${encodeURIComponent(locationId)}`;
  }

  function refreshLocationShell() {
    loc = getStaticLocation(locationId);
    setText("clubName", locationId ? (loc.locationName || locationId) : "No venue selected");
    const displayLink = byId("displayLink");
    if (displayLink) displayLink.href = stableVenueDisplayUrl();
    const display2Link = byId("display2Link");
    if (display2Link) display2Link.href = stableVenueSecondaryDisplayUrl();
    const liveFrame = byId("liveFrame");
    if (liveFrame) {
      window.FLOQRBoardFrame?.mount(liveFrame, loc?.primaryDisplayScreenFormatId || loc?.displayType || "", {maxHeight: "360px"});
      liveFrame.src = locationId ? stableVenueDisplayUrl() : "about:blank";
    }
    const publicLink = byId("clubPublicProfileLink");
    if (publicLink) publicLink.href = window.FLOQRNav?.adminLink("./club-profile.html", { location: locationId }) || `./club-profile.html?location=${encodeURIComponent(locationId)}&from=admin`;
    const roleProfilesLink = byId("adminRoleProfilesLink");
    if (roleProfilesLink) roleProfilesLink.href = window.FLOQRNav?.adminLink("./role-profiles.html") || `./role-profiles.html?from=admin&location=${encodeURIComponent(locationId)}`;
    const d1 = byId("clubDisplaySecurityDisplay1Link");
    if (d1) d1.href = stableVenueDisplayUrl();
    const d2 = byId("clubDisplaySecurityDisplay2Link");
    if (d2) d2.href = stableVenueSecondaryDisplayUrl();
    loadClubDisplaySecurityStatus();
  }

  /** Feature: Club Admin read-only Display Security status (Master Admin owns edits). */
  async function loadClubDisplaySecurityStatus() {
    const preview = byId("clubDisplaySecurityPreview");
    const noteEl = byId("clubDisplaySecurityNote");
    const statusEl = byId("clubDisplaySecurityActionStatus");
    if (!preview) return;
    preview.innerHTML = `<p class="sub small">Loading display security status…</p>`;
    if (statusEl) statusEl.textContent = "";
    try {
      const snap = await db.collection("clubLocations").doc(locationId).get();
      const data = snap.exists ? snap.data() || {} : {};
      const ips = Array.isArray(data.approvedDisplayIps) ? data.approvedDisplayIps : [];
      const ipOn = data.displayIpRestrictionEnabled === true;
      const tokenOn = data.displayTokenRequired !== false;
      const name = data.locationName || loc.locationName || locationId;
      preview.innerHTML = `
        <div class="display-security-status-row">
          <strong class="display-security-status-venue">${esc(name)}</strong>
          <span class="display-security-badge ${ipOn ? "is-on" : "is-off"}">IP restriction ${ipOn ? "ON" : "OFF"}</span>
          <span class="display-security-badge ${tokenOn ? "is-on" : "is-off"}">Token lock ${tokenOn ? "ON" : "OFF"}</span>
          <span class="display-security-badge">${ips.length} approved IP${ips.length === 1 ? "" : "s"}</span>
        </div>`;
      if (noteEl) {
        noteEl.textContent = data.displayIpNotes
          ? `Notes: ${data.displayIpNotes}`
          : "Master Admin manages allowlist IPs and board tokens. Contact Master Admin to change lock settings.";
      }
      if (statusEl) {
        statusEl.textContent = snap.exists
          ? `Display security loaded for ${locationId}.`
          : `No saved display security doc yet for ${locationId}.`;
      }
    } catch (err) {
      preview.innerHTML = `<p class="sub small">${esc(err?.message || "Could not load display security status.")}</p>`;
      if (statusEl) statusEl.textContent = err?.message || "Load failed.";
    }
  }

  async function enforceVenueFeatureGates() {
    const g = window.FLOQRFeatureGates;
    if (!g) return;
    const row = await g.loadVenueRecord(db, locationId);
    const marketingGroup = document.querySelector('.admin-tab-group[data-tab-group="marketing"]');
    const marketingParent = marketingGroup?.querySelector(".admin-tab-parent");
    const featureMgmtGroup = document.querySelector('.admin-tab-group[data-tab-group="featureMgmt"]');
    const featureMgmtParent = featureMgmtGroup?.querySelector(".admin-tab-parent");
    const shoutOutGroup = document.querySelector('.admin-tab-group[data-tab-group="featureShoutOut"]');
    const shoutOutParent = shoutOutGroup?.querySelector(".admin-subtab-parent");
    const spotCard = byId("spotAdCampaignCard");
    const spotSubtab = document.querySelector('.admin-subtab[data-panel="panelInAppMarketing"]');
    const marketingCard = byId("marketingCampaignCard");
    const marketingSubtab = document.querySelector('.admin-subtab[data-panel="panelMarketingCampaigns"]');
    const shoutoutTabs = document.querySelectorAll(
      '.admin-tab-group[data-tab-group="featureShoutOut"] .admin-subtab[data-panel], .admin-subtab-parent[data-group="featureShoutOut"]'
    );
    const floqCastTab = document.querySelector('.admin-subtab[data-panel="panelFloqCast"]');
    const vipTab = document.querySelector('.admin-subtab[data-panel="panelVipReserv"]');
    const passesTab = document.querySelector('.admin-subtab[data-panel="panelPasses"]');
    if (!g.entityIsAppEnabled(row)) {
      setText("adminStatus", `${row.locationName || locationId} is disabled or offboarded. Club Admin features are locked.`);
      byId("adminPanel")?.querySelectorAll("button, input, select, textarea").forEach(el => {
        el.disabled = true;
      });
      return;
    }
    const uberOk = g.venueMayUse("uberAds", row);
    const windowOk = g.venueMayUse("windowAds", row);
    const shoutOk = g.venueMayUse("shoutOut", row);
    const floqCastOk = g.venueMayUse("floqCast", row);
    const vipOk = g.venueMayUse("vipReservations", row);
    const passesOk = g.venueMayUse("passes", row) || vipOk;
    const bartrOk = g.venueMayUse("bartrStores", row);
    const marketingOk = uberOk || windowOk;
    const featureOk = shoutOk || floqCastOk || vipOk || passesOk;
    if (spotCard) spotCard.classList.toggle("hidden", !uberOk);
    if (spotSubtab) spotSubtab.classList.toggle("hidden", !uberOk);
    if (marketingCard) marketingCard.classList.toggle("hidden", !marketingOk);
    if (marketingSubtab) marketingSubtab.classList.toggle("hidden", !marketingOk);
    if (marketingGroup) marketingGroup.classList.toggle("hidden", !marketingOk);
    if (marketingParent) marketingParent.classList.toggle("hidden", !marketingOk);
    shoutoutTabs.forEach(el => el.classList.toggle("hidden", !shoutOk));
    if (shoutOutGroup) shoutOutGroup.classList.toggle("hidden", !shoutOk);
    if (shoutOutParent) shoutOutParent.classList.toggle("hidden", !shoutOk);
    if (floqCastTab) {
      floqCastTab.classList.toggle("hidden", !floqCastOk);
      /* Never show legacy supRstar chrome — product brand is FloqCAST. */
      floqCastTab.textContent = "FloqCAST";
    }
    if (vipTab) vipTab.classList.toggle("hidden", !vipOk);
    if (passesTab) passesTab.classList.toggle("hidden", !passesOk);
    if (featureMgmtGroup) featureMgmtGroup.classList.toggle("hidden", !featureOk);
    if (featureMgmtParent) featureMgmtParent.classList.toggle("hidden", !featureOk);
    document.querySelectorAll("[data-bartr-store-gate]").forEach(el => el.classList.toggle("hidden", !bartrOk));
  }

  function bind(id, fn) { byId(id)?.addEventListener("click", fn); }

  function actionFeedback(messages, action) {
    return window.FLOQRActionFeedback?.run ? window.FLOQRActionFeedback.run(messages, action) : action();
  }

  function publicProfileUrl() {
    return new URL(`./club-profile.html?location=${encodeURIComponent(locationId)}`, window.FLOQR_PUBLIC_BASE || window.location.href).toString();
  }

  function staticAddressDefaults(source = loc) {
    return {
      streetAddress: String(source.streetAddress || source.addressLine1 || source.address || "").trim(),
      city: String(source.city || "").trim(),
      stateRegion: String(source.stateRegion || source.region || "").trim(),
      postalCode: String(source.postalCode || source.zipCode || "").trim(),
      country: String(source.country || "").trim()
    };
  }

  function shouldReplaceStaleAddress(profile = {}, staticLoc = loc) {
    const seed = staticAddressDefaults(staticLoc);
    if (!seed.country && !seed.city) return false;
    const current = {
      streetAddress: String(profile.streetAddress || profile.addressLine1 || "").trim(),
      city: String(profile.city || "").trim(),
      stateRegion: String(profile.stateRegion || profile.region || "").trim(),
      postalCode: String(profile.postalCode || profile.postalCode || profile.zipCode || "").trim(),
      country: String(profile.country || "").trim()
    };
    if (!current.country && seed.country) return true;
    if (seed.country && current.country && seed.country !== current.country) return true;
    if (seed.city && current.city && seed.city.toLowerCase() === current.city.toLowerCase() && seed.streetAddress && current.streetAddress
      && seed.streetAddress !== current.streetAddress
      && /connecticut avenue|20036|1411 k st|washington,? dc/i.test(current.streetAddress)) {
      return true;
    }
    return false;
  }

  function resolvedClubAddress(profile = {}, staticLoc = loc) {
    const seed = staticAddressDefaults(staticLoc);
    if (shouldReplaceStaleAddress(profile, staticLoc)) return seed;
    return {
      streetAddress: String(profile.streetAddress || profile.addressLine1 || seed.streetAddress || "").trim(),
      city: String(profile.city || seed.city || "").trim(),
      stateRegion: String(profile.stateRegion || profile.region || seed.stateRegion || "").trim(),
      postalCode: String(profile.postalCode || profile.zipCode || seed.postalCode || "").trim(),
      country: String(profile.country || seed.country || "").trim()
    };
  }

  function renderClubLogoPreview(url = "") {
    window.FLOQRUrlMediaField?.renderPreview?.(byId("clubProfileLogoPreview"), url);
  }

  function parsePeopleLines(value, fallbackRole) {
    return String(value || "").split(/\r?\n/).map(line => {
      const [name, role, bio, photoUrl, instagram] = line.split("|").map(item => String(item || "").trim());
      return {name, role:role || fallbackRole, bio, photoUrl, instagram};
    }).filter(item => item.name);
  }

  function peopleLines(rows = []) {
    return (Array.isArray(rows) ? rows : []).map(item => typeof item === "string"
      ? item
      : [item.name || item.displayName, item.role || item.title, item.bio || item.description, item.photoUrl || item.imageUrl, item.instagram || item.instagramHandle].map(value => String(value || "").trim()).join(" | ")
    ).join("\n");
  }

  function publicSectionSettings() {
    return Array.from(document.querySelectorAll("[data-club-section]")).reduce((result, input) => {
      result[input.dataset.clubSection] = !!input.checked;
      return result;
    }, {});
  }

  function setInputIfMissing(id, value) {
    const el = byId(id);
    const clean = String(value || "").trim();
    if (el && clean && !String(el.value || "").trim()) el.value = clean;
  }

  function applyProfileImportDraftToForm(draft = {}, source = {}) {
    const profile = draft.publicProfile || {};
    const socials = profile.socialMediaHandles || {};
    setInputIfMissing("clubProfileStreetAddress", profile.streetAddress || profile.addressLine1 || profile.address);
    setInputIfMissing("clubProfileCity", profile.city);
    setInputIfMissing("clubProfileRegion", profile.stateRegion || profile.region || profile.state);
    setInputIfMissing("clubProfilePostalCode", profile.postalCode || profile.zipCode);
    setInputIfMissing("clubProfileCountry", profile.country);
    setInputIfMissing("clubProfileWebsite", profile.officialWebsite || profile.website);
    setInputIfMissing("clubProfileEmail", profile.email);
    setInputIfMissing("clubProfileTelephone", profile.telephone || profile.phone);
    setInputIfMissing("clubProfileInstagram", socials.instagram);
    setInputIfMissing("clubProfileFloqrHandle", socials.floqrHandle || profile.floqrHandle);
    setInputIfMissing("clubProfileX", socials.x || socials.twitter);
    setInputIfMissing("clubProfileTiktok", socials.tiktok);
    setInputIfMissing("clubProfileFacebook", socials.facebook);
    const report = byId("clubPublicProfileReport");
    if (report) {
      report.innerHTML += `<div class="queue-item">
        <strong>AI crawler profile import loaded</strong>
        <p>Review the public-source values, then click Save Public Profile if they are correct. Existing filled fields were not overwritten.</p>
        ${simpleRows([
          ["Draft", source.id || profileImportDraftId],
          ["Source", source.sourceName || profile.sourceName || "AI crawler public source"],
          ["Source URL", source.sourceUrl || profile.sourceUrl || "-"],
          ["Import mode", "Missing fields only"]
        ])}
      </div>`;
    }
    setText("adminStatus", "AI crawler profile import loaded. Review values and click Save Public Profile to apply.");
  }

  async function loadProfileImportDraft() {
    if (!profileImportDraftId) return;
    try {
      const snap = await db.collection("aiDiscoveryQueue").doc(profileImportDraftId).get();
      if (!snap.exists) {
        setText("adminStatus", "AI crawler profile import link was not found or is no longer available.");
        return;
      }
      const row = {id:snap.id, ...snap.data()};
      const draft = row.profileImport || {};
      if (draft.targetCollection && draft.targetCollection !== "clubLocations") {
        setText("adminStatus", "AI crawler profile import is not for a club profile.");
        return;
      }
      if (draft.targetId && draft.targetId !== locationId) {
        setText("adminStatus", `AI crawler profile import is for ${draft.targetId}, but this page is ${locationId}.`);
        return;
      }
      applyProfileImportDraftToForm(draft, row);
    } catch (error) {
      setText("adminStatus", `AI crawler profile import failed to load: ${error?.message || error}`);
    }
  }

  async function loadClubPublicProfile() {
    try {
      const snap = await db.collection("clubLocations").doc(locationId).get();
      publicClubProfile = snap.exists ? {id:snap.id, ...loc, ...snap.data()} : {...loc};
    } catch(e) {
      publicClubProfile = {...loc};
    }
    const socials = publicClubProfile.socialMediaHandles || publicClubProfile.socialHandles || {};
    const address = resolvedClubAddress(publicClubProfile, loc);
    if (byId("clubProfileStreetAddress")) byId("clubProfileStreetAddress").value = address.streetAddress;
    if (byId("clubProfileCity")) byId("clubProfileCity").value = address.city;
    if (byId("clubProfileRegion")) byId("clubProfileRegion").value = address.stateRegion;
    if (byId("clubProfilePostalCode")) byId("clubProfilePostalCode").value = address.postalCode;
    if (byId("clubProfileCountry")) byId("clubProfileCountry").value = address.country;
    const logoUrl = publicClubProfile.logoUrl || publicClubProfile.clubLogoUrl || "";
    if (byId("clubProfileLogoUrl")) byId("clubProfileLogoUrl").value = logoUrl;
    renderClubLogoPreview(logoUrl);
    if (byId("clubProfileTagline")) byId("clubProfileTagline").value = publicClubProfile.tagline || publicClubProfile.publicTagline || "";
    if (byId("clubProfileDescription")) byId("clubProfileDescription").value = publicClubProfile.description || publicClubProfile.publicDescription || publicClubProfile.about || "";
    if (byId("clubProfileWebsite")) byId("clubProfileWebsite").value = publicClubProfile.officialWebsite || publicClubProfile.website || "";
    if (byId("clubProfileEmail")) byId("clubProfileEmail").value = publicClubProfile.email || "";
    if (byId("clubProfileTelephone")) byId("clubProfileTelephone").value = publicClubProfile.telephone || publicClubProfile.phone || "";
    if (byId("clubProfileInstagram")) byId("clubProfileInstagram").value = socials.instagram || "";
    if (byId("clubProfileFloqrHandle")) byId("clubProfileFloqrHandle").value = socials.floqrHandle || publicClubProfile.floqrHandle || "";
    if (byId("clubProfileX")) byId("clubProfileX").value = socials.x || "";
    if (byId("clubProfileTiktok")) byId("clubProfileTiktok").value = socials.tiktok || "";
    if (byId("clubProfileFacebook")) byId("clubProfileFacebook").value = socials.facebook || "";
    if (byId("clubProfileGenres")) byId("clubProfileGenres").value = (publicClubProfile.genres || loc.genres || []).join(", ");
    if (byId("clubProfileHours")) byId("clubProfileHours").value = publicClubProfile.hours || publicClubProfile.operatingHours || "";
    if (byId("clubProfileAgePolicy")) byId("clubProfileAgePolicy").value = publicClubProfile.agePolicy || "";
    window.FLOQRAdminVenueHours?.fillFromClub?.(publicClubProfile);
    if (byId("clubProfileDressCode")) byId("clubProfileDressCode").value = publicClubProfile.dressCode || "";
    if (byId("clubProfileAmenities")) byId("clubProfileAmenities").value = (publicClubProfile.amenities || []).join(", ");
    if (byId("clubProfileServices")) byId("clubProfileServices").value = (publicClubProfile.publicServices || publicClubProfile.services || []).join(", ");
    if (byId("clubCommerceEnabled")) byId("clubCommerceEnabled").checked = !!publicClubProfile.commerceEnabled;
    if (byId("clubCommerceStoreName")) byId("clubCommerceStoreName").value = publicClubProfile.commerceStoreName || `${publicClubProfile.locationName || loc.locationName || "Club"} Shop`;
    if (byId("clubProfileFeaturedDjs")) byId("clubProfileFeaturedDjs").value = peopleLines(publicClubProfile.featuredDjs);
    featuredStaffDraft.clear();
    featuredStaffConsentSig = publicClubProfile.featuredStaffPhotoConsent?.photoSignature || "";
    renderFeaturedStaffPicker();
    loadWebsiteFeedStatus();
    if (byId("clubProfilePromotionGroups")) byId("clubProfilePromotionGroups").value = peopleLines(publicClubProfile.promotionGroups || publicClubProfile.featuredPromotionGroups);
    if (byId("clubProfilePublished")) byId("clubProfilePublished").checked = publicClubProfile.publicProfilePublished !== false;
    const sectionSettings = publicClubProfile.publicProfileSections || {};
    document.querySelectorAll("[data-club-section]").forEach(input => {
      input.checked = sectionSettings[input.dataset.clubSection] === undefined ? true : sectionSettings[input.dataset.clubSection] !== false;
    });
    const displayFlags = window.FLOQRScreenDatapoints?.applyVenue?.({
      displayScreenFormatIds: publicClubProfile.displayScreenFormatIds,
      VenueSupports96x48: publicClubProfile.VenueSupports96x48,
      VenueSupports64x48: publicClubProfile.VenueSupports64x48,
      VenueSupports64x32: publicClubProfile.VenueSupports64x32,
      primaryDisplayScreenFormatId: publicClubProfile.primaryDisplayScreenFormatId,
      secondaryDisplayScreenFormatId: publicClubProfile.secondaryDisplayScreenFormatId
    }) || {};
    const displayFormats = new Set(displayFlags.displayScreenFormatIds || publicClubProfile.displayScreenFormatIds || ["led-96x48"]);
    document.querySelectorAll("[data-club-display-format]").forEach(input => {
      input.checked = displayFormats.has(input.dataset.clubDisplayFormat);
    });
    if (byId("clubPrimaryDisplayFormat")) byId("clubPrimaryDisplayFormat").value = displayFlags.primaryDisplayScreenFormatId || publicClubProfile.primaryDisplayScreenFormatId || [...displayFormats][0] || "led-96x48";
    if (byId("clubSecondaryDisplayFormat")) byId("clubSecondaryDisplayFormat").value = displayFlags.secondaryDisplayScreenFormatId || publicClubProfile.secondaryDisplayScreenFormatId || byId("clubPrimaryDisplayFormat")?.value || [...displayFormats][0] || "led-96x48";
    if (byId("patronTemplateBackgroundEditingEnabled")) byId("patronTemplateBackgroundEditingEnabled").checked = publicClubProfile.patronTemplateBackgroundEditingEnabled !== false;
    if (byId("clubPublicProfileReport")) {
      byId("clubPublicProfileReport").innerHTML = simpleRows([
        ["Search visibility", publicClubProfile.visibility || "public"],
        ["Ownership status", publicClubProfile.clubOwnershipStatus || "unclaimed"],
        ["Subscription required for edits", publicClubProfile.subscriptionRequiredForPublicProfileEdits === false ? "No" : "Yes"],
        ["AI index", "Public profile fields only"]
        ,["Public page", publicProfileUrl()]
        ,[window.FLOQRI18n?.t?.("page.clubProfile.shoutout") || "Throw a ShoutOut", window.FLOQRNav?.shoutoutUrl?.({locationId}) || ""]
        ,["Display URL", stableVenueDisplayUrl()]
      ]);
    }
    const displayField = byId("clubDisplayUrlField");
    if (displayField) displayField.value = stableVenueDisplayUrl();
    await loadProfileImportDraft();
  }

  function connectStatusMessage(result = {}) {
    if (result.transfersReady) return `Club Stripe ready (${result.livemode ? "live mode" : "test mode"}). Paid ShoutOuts, FloqCAST, and VIP Club Stripe destination-charge this account when ready. Without Connect, FloqR still charges patrons.`;
    if (!result.connected || result.capabilityStatus === "not-started") return "Club Stripe onboarding has not started (optional). Finish it here so VIP Club Stripe and destination charges can use this venue.";
    const due = Number(result.requirementsDue || 0);
    return `Club Stripe transfer capability: ${result.capabilityStatus || "pending"}.${due ? ` ${due} requirement${due === 1 ? "" : "s"} need attention.` : ""} Patron ShoutOuts still work on FloqR Stripe until Connect is ready.`;
  }

  async function refreshClubConnectStatus() {
    const statusEl = byId("clubStripeConnectStatus");
    const button = byId("clubStripeConnectBtn");
    try {
      if (!window.FLOQRPayments?.getConnectStatus) throw new Error("Stripe Connect controls are not loaded.");
      const result = await window.FLOQRPayments.getConnectStatus({
        entityType:"club",
        entityId:locationId,
        status:value => { if (statusEl) statusEl.textContent = value; }
      });
      if (statusEl) statusEl.textContent = connectStatusMessage(result);
    if (button) {
      // s3.4.038: keep the label in the page language (and its key, so a language switch redraws it).
      const key = result.connected ? "pg.admin.stripeManage" : "pg.admin.stripeStart";
      const english = result.connected ? "Continue / manage club Stripe" : "Start club Stripe onboarding";
      const label = window.FLOQRI18n?.t?.(key);
      button.setAttribute("data-i18n", key);
      button.textContent = label && label !== key ? label : english;
    }
      return result;
    } catch (error) {
      if (statusEl) statusEl.textContent = error?.message || String(error);
      return null;
    }
  }

  async function startClubConnectOnboarding() {
    const statusEl = byId("clubStripeConnectStatus");
    try {
      await window.FLOQRPayments.startConnectOnboarding({
        entityType:"club",
        entityId:locationId,
        status:value => { if (statusEl) statusEl.textContent = value; }
      });
    } catch (error) {
      if (statusEl) statusEl.textContent = error?.message || String(error);
    }
  }

  async function handleClubConnectReturn() {
    const result = await refreshClubConnectStatus();
    if (qs("connect") === "refresh" && !clubConnectRefreshHandled) {
      clubConnectRefreshHandled = true;
      await startClubConnectOnboarding();
    }
    return result;
  }

  async function saveClubPublicProfile() {
    return actionFeedback({
      starting:"Saving club public profile…",
      wait:"FLOQR is publishing the venue profile and owner visibility choices.",
      success:"Club public profile saved",
      redirecting:"The public page and FLOQR search profile are updated.",
      returnTo:"Venue Command Center"
    }, async () => {
    const displayScreenFormatIds = Array.from(document.querySelectorAll("[data-club-display-format]:checked")).map(input => input.dataset.clubDisplayFormat);
    if (!displayScreenFormatIds.length) throw new Error("Select at least one FLOQR display screen format.");
    const primaryDisplayScreenFormatId = displayScreenFormatIds.includes(byId("clubPrimaryDisplayFormat")?.value)
      ? byId("clubPrimaryDisplayFormat").value
      : displayScreenFormatIds[0];
    const secondaryDisplayScreenFormatId = displayScreenFormatIds.includes(byId("clubSecondaryDisplayFormat")?.value)
      ? byId("clubSecondaryDisplayFormat").value
      : primaryDisplayScreenFormatId;
    const screenFlags = window.FLOQRScreenDatapoints?.venueFirestoreFields?.({
      ...(window.FLOQRScreenDatapoints?.flagsFromLedIds?.(displayScreenFormatIds, "venueKey") || {}),
      primaryDisplayScreenFormatId,
      secondaryDisplayScreenFormatId
    }) || {
      VenueSupports96x48: displayScreenFormatIds.includes("led-96x48") ? 1 : 0,
      VenueSupports64x48: displayScreenFormatIds.includes("led-64x48") ? 1 : 0,
      VenueSupports64x32: displayScreenFormatIds.includes("led-64x32") ? 1 : 0,
      displayScreenFormatIds,
      primaryDisplayScreenFormatId,
      secondaryDisplayScreenFormatId
    };
    const streetAddress = byId("clubProfileStreetAddress")?.value.trim() || loc.streetAddress || "";
    const city = byId("clubProfileCity")?.value.trim() || loc.city || "";
    const stateRegion = byId("clubProfileRegion")?.value.trim() || loc.region || loc.stateRegion || "";
    const postalCode = byId("clubProfilePostalCode")?.value.trim() || loc.postalCode || "";
    const country = byId("clubProfileCountry")?.value.trim() || loc.country || "";
    if (!streetAddress || !city || !stateRegion || !country) throw new Error("Street address, city, state/region, and country are required.");
    const addressRecord = {streetAddress, city, stateRegion, postalCode, country};
    const fullAddress = window.FLOQRAddress?.fullAddress(addressRecord) || [streetAddress, city, stateRegion, postalCode, country].filter(Boolean).join(", ");
    const locationLabel = window.FLOQRAddress?.publicLocation(addressRecord) || [city, country].filter(Boolean).join(", ");
    const floqrHandle = window.FLOQRIdentity?.normalizeFloqrHandle?.(byId("clubProfileFloqrHandle")?.value || "") || "";
    const displayUrl = stableVenueDisplayUrl();
    const featuredStaff = window.FLOQRFeaturedStaff.toFeatured(featuredStaffRows());
    const staffConsent = featuredStaffConsentPayload(featuredStaff);
    const payload = {
      logoUrl:byId("clubProfileLogoUrl")?.value.trim() || "",
      tagline:byId("clubProfileTagline")?.value.trim() || "",
      description:byId("clubProfileDescription")?.value.trim() || "",
      streetAddress,
      addressLine1:streetAddress,
      city,
      region:stateRegion,
      stateRegion,
      postalCode,
      country,
      fullAddress,
      address:fullAddress,
      locationLabel,
      officialWebsite:byId("clubProfileWebsite")?.value.trim() || "",
      email:byId("clubProfileEmail")?.value.trim() || "",
      telephone:byId("clubProfileTelephone")?.value.trim() || "",
      socialMediaHandles:{
        instagram:byId("clubProfileInstagram")?.value.trim() || "",
        floqrHandle,
        x:byId("clubProfileX")?.value.trim() || "",
        tiktok:byId("clubProfileTiktok")?.value.trim() || "",
        facebook:byId("clubProfileFacebook")?.value.trim() || ""
      },
      floqrHandle,
      genres: splitCSV(byId("clubProfileGenres")?.value || ""),
      hours:byId("clubProfileHours")?.value.trim() || "",
      ...(window.FLOQRAdminVenueHours?.collectPayload?.() || {}),
      agePolicy:byId("clubProfileAgePolicy")?.value.trim() || "",
      dressCode:byId("clubProfileDressCode")?.value.trim() || "",
      amenities:splitCSV(byId("clubProfileAmenities")?.value || ""),
      publicServices:splitCSV(byId("clubProfileServices")?.value || ""),
      commerceEnabled:!!byId("clubCommerceEnabled")?.checked,
      commerceStoreName:byId("clubCommerceStoreName")?.value.trim() || `${publicClubProfile.locationName || loc.locationName || "Club"} Shop`,
      featuredDjs:parsePeopleLines(byId("clubProfileFeaturedDjs")?.value || "", "DJ"),
      featuredStaff,
      ...staffConsent,
      promotionGroups:parsePeopleLines(byId("clubProfilePromotionGroups")?.value || "", "Promotion Group"),
      VenueSupports96x48: screenFlags.VenueSupports96x48,
      VenueSupports64x48: screenFlags.VenueSupports64x48,
      VenueSupports64x32: screenFlags.VenueSupports64x32,
      displayScreenFormatIds: screenFlags.displayScreenFormatIds || displayScreenFormatIds,
      primaryDisplayScreenFormatId: screenFlags.primaryDisplayScreenFormatId || primaryDisplayScreenFormatId,
      secondaryDisplayScreenFormatId: screenFlags.secondaryDisplayScreenFormatId || secondaryDisplayScreenFormatId,
      patronTemplateBackgroundEditingEnabled:byId("patronTemplateBackgroundEditingEnabled")?.checked !== false,
      publicProfileSections:publicSectionSettings(),
      publicProfilePublished:!!byId("clubProfilePublished")?.checked,
      visibility:"public",
      publicProfileType:"club",
      displayUrl,
      subscriptionRequiredForPublicProfileEdits:true,
      clubOwnershipStatus:publicClubProfile.clubOwnershipStatus || "unclaimed",
      publicSearchKeywords:[
        publicClubProfile.locationName || loc.locationName,
        publicClubProfile.brandName || loc.brandName,
        city,
        stateRegion,
        country,
        fullAddress,
        byId("clubProfileWebsite")?.value.trim() || ""
      ].concat(splitCSV(byId("clubProfileGenres")?.value || "")).filter(Boolean),
      updatedByUid:auth.currentUser?.uid || "",
      updatedByEmail:safeUser(auth.currentUser),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    };
    await db.collection("clubLocations").doc(locationId).set(payload, {merge:true});
    publicClubProfile = {...publicClubProfile, ...payload};
    if (window.FLOQRAIIndex) {
      const indexRecord = window.FLOQRAIIndex.clubLocationIndexRecord(locationId, publicClubProfile);
      await window.FLOQRAIIndex.upsertAiIndex(db, `clubLocation_${locationId}`, indexRecord);
    }
    setText("adminStatus", "Club public profile saved.");
    await loadClubPublicProfile();
    });
  }

  let clubVenueTemplateTags = null;
  function loadClubVenueTemplateTags() {
    if (clubVenueTemplateTags || !window.FLOQRTemplateTags) return;
    clubVenueTemplateTags = {};
    window.FLOQRTemplateTags.loadVenueTags(db, locationId)
      .then(map => { clubVenueTemplateTags = map; renderClubTemplateBackgrounds(); })
      .catch(error => console.warn("Venue template tags unavailable", error?.code || "", error?.message || error));
  }
  function templateBackgroundSearchText(template = {}) {
    const venueTags = (clubVenueTemplateTags?.[template.id] || []).join(" ").toLowerCase();
    return `${venueTags} ${window.FLOQRTemplateMatch?.templateText?.(template)
      || [template.id, template.name, template.category, template.description, ...(template.tags || [])].join(" ").toLowerCase()}`;
  }

  function templateMatchesQuery(template, query) {
    if (!query) return true;
    const text = templateBackgroundSearchText(template);
    return window.FLOQRTemplateMatch ? window.FLOQRTemplateMatch.textMatches(query, text) : text.toLowerCase().includes(query);
  }

  function clubExclusiveLabel() {
    const venue = publicClubProfile.brandName || loc.brandName || publicClubProfile.locationName || loc.locationName || "";
    return window.FLOQRI18n?.t ? window.FLOQRI18n.t("template.venueExclusive", {venue}) : `Exclusive at ${venue}`;
  }

  function renderClubTemplateBackgrounds() {
    const wrap = byId("clubTemplateBackgroundList");
    if (!wrap) return;
    loadClubVenueTemplateTags();
    const query = String(byId("clubTemplateBackgroundSearch")?.value || "").trim().toLowerCase();
    const assignedIds = new Set(publicClubProfile.templates || loc.templates || []);
    const isExclusive = template => (template.venueIds || []).includes(locationId);
    const byTemplateId = new Map();
    Object.values(clubTemplates).forEach(template => { if (template?.id && !byTemplateId.has(template.id)) byTemplateId.set(template.id, template); });
    const rank = template => isExclusive(template) ? 0 : assignedIds.has(template.id) ? 1 : 2;
    const rows = Array.from(byTemplateId.values())
      .filter(template => String(template.status || "active") === "active")
      .map(template => window.FLOQRScreenDatapoints?.applyTemplate?.({...template}) || template)
      .filter(template => window.FLOQRScreenDatapoints?.templateFitsVenue?.(template, publicClubProfile || loc) !== false)
      .filter(template => templateMatchesQuery(template, query))
      .sort((a,b) => rank(a) - rank(b) || String(a.name || a.id).localeCompare(String(b.name || b.id)));
    const exclusiveLabel = clubExclusiveLabel();
    const primaryFormat = publicClubProfile?.primaryDisplayScreenFormatId
      || loc?.primaryDisplayScreenFormatId
      || (publicClubProfile?.displayScreenFormatIds || loc?.displayScreenFormatIds || [])[0]
      || "led-96x48";
    wrap.innerHTML = rows.map(template => {
      const editable = template.backgroundEditable !== false;
      const count = clubTemplateVariants.filter(variant => variant.baseTemplateId === template.id && String(variant.status || "active") === "active").length;
      const assigned = assignedIds.has(template.id) || isExclusive(template);
      const clubOwned = isExclusive(template);
      const desc = String(window.FLOQRTemplateCopy?.description?.(template) || template.description || "").trim();
      const how = String(window.FLOQRTemplateCopy?.howitWorks?.(template, primaryFormat) || "").trim();
      const venueTags = clubVenueTemplateTags?.[template.id] || [];
      const tags = window.FLOQRTemplateTags?.publicTagsFor
        ? window.FLOQRTemplateTags.publicTagsFor(template, venueTags, locationId)
        : (clubOwned && venueTags.length ? venueTags : (template.tags || []));
      const tagNote = clubOwned
        ? (window.FLOQRI18n?.t?.("templateTags.clubOwnedEditable") || "Club-owned — edit Tag chips under Manage template tags")
        : (window.FLOQRI18n?.t?.("templateTags.sharedReadOnly") || "Shared FloqR — Tag chips read-only");
      return `<article class="template ${esc(template.className || "neon")}" data-template-id="${esc(template.id)}">
        <div class="template-mini-preview"><strong>${esc(template.defaultMain || "SHOUTOUT")}</strong><span>${esc(template.defaultSub || template.category || "")}</span></div>
        <div class="name">${esc(template.name || template.id)}</div>
        <div class="tag">${editable ? "Editable background" : "Background locked by Master Admin"}</div>
        <div class="template-select-copy club-template-mgmt-copy">
          ${desc ? `<p class="template-select-desc"><span class="template-copy-label">Description:</span> ${esc(desc)}</p>` : ""}
          ${how ? `<p class="template-select-howitworks"><span class="template-copy-label">How it works:</span> ${esc(how)}</p>` : ""}
          <div class="template-select-tags-line"><span class="template-copy-label">Tag:</span><div class="tag-row template-select-tag-chips">${(tags || []).length ? tags.map(tag => `<span>${esc(tag)}</span>`).join("") : `<span class="template-tag-empty">None</span>`}</div></div>
          <p class="sub small">${esc(tagNote)}</p>
        </div>
        <div class="tag-row">${isExclusive(template) ? `<span class="template-exclusive-tag">${esc(exclusiveLabel)}</span>` : `<span>Shared FloqR</span>`}<span>${esc(template.category || "Shared")}</span><span>${count} club background${count === 1 ? "" : "s"}</span><span>${assigned ? "Assigned" : "Not assigned"}</span></div>
        <div class="queue-actions">
          ${editable ? `<button type="button" data-club-template-customize="${esc(template.id)}">Customize for this club</button>` : '<button type="button" disabled>Use original design only</button>'}
          ${assigned ? `<button type="button" data-club-template-remove="${esc(template.id)}">Remove template</button>` : `<button type="button" data-club-template-assign="${esc(template.id)}">Assign template</button>`}
        </div>
      </article>`;
    }).join("") || '<p class="sub">No compatible templates matched.</p>';
    wrap.querySelectorAll("[data-club-template-customize]").forEach(button => button.addEventListener("click", () => openClubTemplateStudio(button.dataset.clubTemplateCustomize)));
    wrap.querySelectorAll("[data-club-template-remove]").forEach(button => button.addEventListener("click", () => removeTemplateFromClub(button.dataset.clubTemplateRemove)));
    wrap.querySelectorAll("[data-club-template-assign]").forEach(button => button.addEventListener("click", () => assignTemplateToClub(button.dataset.clubTemplateAssign)));
  }

  async function removeTemplateFromClub(templateId = "") {
    const id = String(templateId || "").trim();
    if (!id) return;
    const current = new Set(publicClubProfile.templates || loc.templates || []);
    if (!current.has(id)) return;
    current.delete(id);
    const next = Array.from(current);
    await db.collection("clubLocations").doc(locationId).set({
      templates:next,
      updatedAt:firebase.firestore.FieldValue.serverTimestamp(),
      updatedByUid:auth.currentUser?.uid || ""
    }, {merge:true});
    publicClubProfile.templates = next;
    setText("clubTemplateBackgroundStatus", `Removed ${id} from this club's template list.`);
    await loadClubTemplateControls();
  }

  async function assignTemplateToClub(templateId = "") {
    const id = String(templateId || "").trim();
    if (!id) return;
    const current = new Set(publicClubProfile.templates || loc.templates || []);
    current.add(id);
    const next = Array.from(current);
    await db.collection("clubLocations").doc(locationId).set({
      templates:next,
      updatedAt:firebase.firestore.FieldValue.serverTimestamp(),
      updatedByUid:auth.currentUser?.uid || ""
    }, {merge:true});
    publicClubProfile.templates = next;
    setText("clubTemplateBackgroundStatus", `Assigned ${id} to this club.`);
    await loadClubTemplateControls();
  }

  function renderClubTemplateVariants() {
    const wrap = byId("clubTemplateVariantList");
    if (!wrap) return;
    const rows = clubTemplateVariants.filter(item => String(item.status || "active") === "active");
    wrap.innerHTML = rows.map(item => {
      const style = window.FLOQRStudio?.variantBackgroundStyle ? window.FLOQRStudio.variantBackgroundStyle(item) : "";
      return `<div class="queue-item club-template-variant-row">
        <div class="message-envelope-head"><strong>${esc(item.variantName || "Club Background")}</strong><span>${esc(item.baseTemplateName || item.baseTemplateId || "Template")}</span></div>
        <div class="club-template-variant-swatch" style="${esc(style)}"></div>
        <small>Club-only • created by ${esc(item.ownerDisplayName || "Club Admin")}</small>
        <div class="queue-actions"><button type="button" data-club-variant-deactivate="${esc(item.id)}">Deactivate</button></div>
      </div>`;
    }).join("") || '<p class="sub">No club-specific backgrounds have been saved yet.</p>';
    wrap.querySelectorAll("[data-club-variant-deactivate]").forEach(button => button.addEventListener("click", async () => {
      await db.collection("clubTemplateVariants").doc(button.dataset.clubVariantDeactivate).set({status:"deleted", updatedAt:firebase.firestore.FieldValue.serverTimestamp(), updatedByUid:auth.currentUser?.uid || ""}, {merge:true});
      setText("clubTemplateBackgroundStatus", "Club background deactivated.");
      await loadClubTemplateControls();
    }));
  }

  async function loadClubTemplateControls() {
    clubTemplates = Object.fromEntries(Object.entries(window.SHOUTOUT_TEMPLATES || {}).map(([id, data]) => [id, {id, ...data}]));
    try {
      const snap = await db.collection("templates").limit(500).get();
      snap.forEach(doc => { clubTemplates[doc.id] = {...clubTemplates[doc.id], id:doc.id, ...doc.data()}; });
    } catch (error) {}
    clubTemplateVariants = window.FLOQRStudio?.loadClubTemplateVariants
      ? await window.FLOQRStudio.loadClubTemplateVariants({db, clubLocationId:locationId})
      : [];
    if (byId("patronTemplateBackgroundEditingEnabled")) byId("patronTemplateBackgroundEditingEnabled").checked = publicClubProfile.patronTemplateBackgroundEditingEnabled !== false;
    renderClubTemplateBackgrounds();
    renderClubTemplateVariants();
  }

  async function openClubTemplateStudio(templateId) {
    const template = clubTemplates[templateId];
    if (!template || template.backgroundEditable === false) {
      setText("clubTemplateBackgroundStatus", "This template background is locked by Master Admin.");
      return;
    }
    if (!window.FLOQRStudio) {
      setText("clubTemplateBackgroundStatus", "The background editor did not load. Refresh the page and try again.");
      return;
    }
    await window.FLOQRStudio.openFloqrTemplateStudio({
      db,
      storage,
      currentUser:auth.currentUser,
      baseTemplateId:template.id,
      baseTemplate:template,
      variantScope:"club",
      clubLocationId:locationId,
      onSaved:async () => {
        setText("clubTemplateBackgroundStatus", `${template.name || template.id} club background saved.`);
        await loadClubTemplateControls();
      }
    });
  }

  async function saveClubTemplatePolicy() {
    const enabled = byId("patronTemplateBackgroundEditingEnabled")?.checked !== false;
    await db.collection("clubLocations").doc(locationId).set({
      patronTemplateBackgroundEditingEnabled:enabled,
      templateBackgroundPolicyUpdatedByUid:auth.currentUser?.uid || "",
      templateBackgroundPolicyUpdatedByEmail:safeUser(auth.currentUser),
      templateBackgroundPolicyUpdatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    publicClubProfile.patronTemplateBackgroundEditingEnabled = enabled;
    setText("clubTemplatePolicyStatus", enabled
      ? "Patrons may customize backgrounds on templates marked editable."
      : "Patron background customization is disabled. Original and club-curated templates remain available.");
  }

  function adminAuthErrorMessage(e) {
    const code = e?.code || "error";
    const message = e?.message || String(e || "Unknown error");

    if (code === "auth/popup-closed-by-user") {
      return "Microsoft sign-in was interrupted before completion. This version uses redirect sign-in, but if you still see this, hard refresh and try again. Also verify Microsoft is enabled in Firebase Authentication.";
    }

    if (code === "auth/operation-not-allowed") {
      return "Microsoft sign-in is not enabled in Firebase Authentication. Go to Firebase Console > Authentication > Sign-in method > Microsoft and enable it.";
    }

    if (code === "auth/unauthorized-domain") {
      return `This domain is not authorized in Firebase Authentication. Add ${location.host} and your Firebase hosting domains under Authentication > Settings > Authorized domains.`;
    }

    if (code === "auth/account-exists-with-different-credential") {
      return "This email already exists with another sign-in method. Sign in with the original provider first, then link Microsoft later.";
    }

    if (code === "auth/invalid-credential" || code === "auth/invalid-oauth-client-id") {
      return "Microsoft OAuth configuration appears invalid. Verify Microsoft Client ID, Client Secret, and Firebase redirect URI in the Microsoft App Registration.";
    }

    return `${code}: ${message}`;
  }

  function buildMicrosoftProvider() {
    const p = new firebase.auth.OAuthProvider("microsoft.com");
    p.setCustomParameters({prompt:"select_account"});
    return p;
  }

  function isPopupIssue(e) {
    const code = e?.code || "";
    return code === "auth/popup-blocked" || code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request";
  }

  function showAdminMfaPanel(message = "") {
    byId("adminLogin")?.classList.add("hidden");
    byId("adminPanel")?.classList.add("hidden");
    byId("adminMfaPanel")?.classList.remove("hidden");
    setText("adminMfaStatus", message || (adminMfaResolver ? "Send a code to your enrolled mobile phone." : "Enroll the Club Admin mobile phone to continue."));
  }

  function adminMfaVerifier() {
    if (adminMfaRecaptcha) return adminMfaRecaptcha;
    adminMfaRecaptcha = new firebase.auth.RecaptchaVerifier("admin-mfa-recaptcha", {size:"normal"});
    return adminMfaRecaptcha;
  }

  function handleAdminMfaRequired(error) {
    if (error?.code !== "auth/multi-factor-auth-required" || !error.resolver) return false;
    adminMfaResolver = error.resolver;
    adminMfaEnrollmentSession = null;
    showAdminMfaPanel("This Club Admin account requires its enrolled SMS second factor. Send the verification code to continue.");
    return true;
  }

  async function sendAdminMfaCode() {
    try {
      setText("adminMfaStatus", "Preparing SMS verification...");
      const provider = new firebase.auth.PhoneAuthProvider();
      if (adminMfaResolver) {
        const hint = adminMfaResolver.hints?.find(item => item.factorId === firebase.auth.PhoneMultiFactorGenerator.FACTOR_ID) || adminMfaResolver.hints?.[0];
        if (!hint) throw new Error("No enrolled mobile factor was found for this account.");
        adminMfaVerificationId = await provider.verifyPhoneNumber({multiFactorHint:hint, session:adminMfaResolver.session}, adminMfaVerifier());
      } else {
        const user = auth.currentUser;
        if (!user) throw new Error("Sign in with the Club Admin account first.");
        const phoneNumber = String(byId("adminMfaPhone")?.value || "").trim();
        if (!/^\+[1-9]\d{7,14}$/.test(phoneNumber)) throw new Error("Enter the mobile number in international format, such as +12025550123.");
        adminMfaEnrollmentSession = await user.multiFactor.getSession();
        adminMfaVerificationId = await provider.verifyPhoneNumber({phoneNumber, session:adminMfaEnrollmentSession}, adminMfaVerifier());
      }
      setText("adminMfaStatus", "SMS code sent. Enter the six-digit code, then Verify and Continue.");
      byId("adminMfaCode")?.focus();
    } catch (error) {
      setText("adminMfaStatus", `${error.code || "mfa-error"}: ${error.message || error}`);
      adminMfaRecaptcha?.clear?.();
      adminMfaRecaptcha = null;
    }
  }

  async function verifyAdminMfaCode() {
    try {
      const code = String(byId("adminMfaCode")?.value || "").trim();
      if (!adminMfaVerificationId || !/^\d{6}$/.test(code)) throw new Error("Enter the six-digit SMS verification code.");
      const credential = firebase.auth.PhoneAuthProvider.credential(adminMfaVerificationId, code);
      const assertion = firebase.auth.PhoneMultiFactorGenerator.assertion(credential);
      if (adminMfaResolver) {
        await adminMfaResolver.resolveSignIn(assertion);
        adminMfaResolver = null;
      } else {
        await auth.currentUser.multiFactor.enroll(assertion, "Club Admin Mobile");
      }
      adminMfaVerificationId = "";
      byId("adminMfaPanel")?.classList.add("hidden");
      setText("adminStatus", "Club Admin mobile verification completed.");
      window.location.reload();
    } catch (error) {
      setText("adminMfaStatus", `${error.code || "mfa-error"}: ${error.message || error}`);
    }
  }

  async function signInWithPopupThenRedirect(provider, statusId, label) {
    try {
      setText(statusId, `Opening ${label} sign-in...`);
      await auth.signInWithPopup(provider);
    } catch (e) {
      if (handleAdminMfaRequired(e)) return;
      if (isPopupIssue(e)) {
        try {
          setText(statusId, `${label} popup was blocked or closed. Redirecting instead...`);
          await auth.signInWithRedirect(provider);
          return;
        } catch (redirectError) {
          setText(statusId, adminAuthErrorMessage ? adminAuthErrorMessage(redirectError) : `${redirectError.code || "error"}: ${redirectError.message}`);
          return;
        }
      }
      setText(statusId, adminAuthErrorMessage ? adminAuthErrorMessage(e) : `${e.code || "error"}: ${e.message}`);
    }
  }


  function displayUrl(item) {
    const url = new URL("./display.html", window.location.href);
    url.searchParams.set("location", locationId);
    if (item) {
      url.searchParams.set("main", item.mainText || "");
      url.searchParams.set("sub", item.subText || "");
      url.searchParams.set("template", item.template || "neon");
      url.searchParams.set("media", item.mediaUrl || "");
      url.searchParams.set("mediaType", item.mediaType || "");
      url.searchParams.set("backgroundUrl", item.backgroundUrl || "");
      url.searchParams.set("backgroundColor", item.backgroundColor || "");
      url.searchParams.set("backgroundGradient", item.backgroundGradient || "");
      url.searchParams.set("screenFormatId", item.screenFormatId || "");
      if (Array.isArray(item.teamMembers) && item.teamMembers.length) url.searchParams.set("teamMembers", JSON.stringify(item.teamMembers));
      if (item.stadiumMessage) url.searchParams.set("stadiumMessage", item.stadiumMessage);
    }
    return url.href;
  }

  async function loginGoogle() {
    try {
      setText("adminStatus", "Opening Google sign-in...");
      await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    } catch(e) {
      if (handleAdminMfaRequired(e)) return;
      setText("adminStatus", `${e.code || "error"}: ${e.message}`);
    }
  }
  async function loginFacebook() {
    try {
      setText("adminStatus", "Opening Facebook sign-in...");
      await auth.signInWithPopup(new firebase.auth.FacebookAuthProvider());
    } catch(e) {
      if (handleAdminMfaRequired(e)) return;
      setText("adminStatus", `${e.code || "error"}: ${e.message}`);
    }
  }
  async function loginMicrosoft() {
    const p = buildMicrosoftProvider();
    await signInWithPopupThenRedirect(p, "adminStatus", "Microsoft");
  }
  async function logout() { await auth.signOut(); window.location.reload(); }

  function demoClubIdForEmail(email = "") {
    const match = String(email || "").toLowerCase().match(/^temp_clubadmin_(\d+)@floqr-demo\.com$/);
    return match ? `temp-democlub-${Number(match[1])}` : "";
  }

  function uniqueLocationIds(values = []) {
    const out = [];
    values.forEach(value => {
      const id = canonicalStaticLocationId(value);
      if (id && !out.includes(id)) out.push(id);
    });
    return out;
  }

  async function listAffiliatedVenueIds(user) {
    if (!user) return [];
    const email = safeUser(user);
    const found = [];
    try {
      const profile = await db.collection("users").doc(user.uid).get();
      const data = profile.exists ? profile.data() || {} : {};
      found.push(
        ...(Array.isArray(data.clubAdminLocationIds) ? data.clubAdminLocationIds : []),
        ...(Array.isArray(data.approvedLocations) ? data.approvedLocations : []),
        data.clubLocationId,
        data.pendingClubLocationId
      );
    } catch (error) {}
    try {
      const snap = await db.collection("clubAdminAssignments").where("patronUid", "==", user.uid).limit(50).get();
      snap.docs.forEach(doc => {
        const row = doc.data() || {};
        if (String(row.status || "").toLowerCase() !== "active") return;
        found.push(row.clubId || row.clubLocationId || row.locationId);
      });
    } catch (error) {}
    try {
      const byEmail = await db.collection("clubLocations").where("adminEmails", "array-contains", email).limit(20).get();
      byEmail.docs.forEach(doc => found.push(doc.id));
    } catch (error) {}
    try {
      const byUid = await db.collection("clubLocations").where("adminUids", "array-contains", user.uid).limit(20).get();
      byUid.docs.forEach(doc => found.push(doc.id));
    } catch (error) {}
    const demoId = demoClubIdForEmail(email);
    if (demoId) found.unshift(demoId);
    return uniqueLocationIds(found);
  }

  function pickAffiliatedVenue(ids = [], email = "") {
    const demoId = demoClubIdForEmail(email);
    if (demoId && ids.includes(demoId)) return demoId;
    const withoutDefault = ids.filter(id => id !== "zebbies-garden-washington-dc");
    return withoutDefault[0] || ids[0] || "";
  }

  function redirectToVenue(id) {
    const next = canonicalStaticLocationId(id);
    if (!next) return false;
    const url = new URL(location.href);
    if (canonicalStaticLocationId(url.searchParams.get("location") || url.searchParams.get("club") || "") === next) {
      return false;
    }
    url.searchParams.set("location", next);
    url.searchParams.delete("club");
    url.searchParams.delete("v");
    location.replace(url.toString());
    return true;
  }

  function showVenueGate(copy) {
    byId("adminLogin")?.classList.add("hidden");
    byId("adminPanel")?.classList.add("hidden");
    const gate = byId("adminVenueGate");
    if (gate) gate.classList.remove("hidden");
    const copyEl = byId("adminVenueGateCopy");
    if (copyEl) copyEl.textContent = copy;
    setText("adminStatus", copy);
    setText("clubName", "No affiliated venue");
  }

  function hideVenueGate() {
    byId("adminVenueGate")?.classList.add("hidden");
  }

  async function requestMasterAdminAssignment(user) {
    const statusEl = byId("adminVenueGateStatus");
    const setGate = message => {
      if (statusEl) statusEl.textContent = message;
      setText("adminStatus", message);
    };
    if (!user) {
      setGate("Sign in first.");
      return;
    }
    setGate("Sending assignment request to Master Admin…");
    await db.collection("roleRequests").add({
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || "",
      roleType: "clubAdmin",
      requestKind: "masterAdminAssignment",
      publicName: user.displayName || user.email || "Club Admin",
      notes: "Unaffiliated Club Admin requested venue assignment from Master Admin (admin.html had no affiliated club).",
      status: "pending",
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    setGate("Request sent. Master Admin can assign you from Manage Entity. Demo Club Admins (temp_clubadmin_N) should already map to temp-democlub-N.");
  }

  async function hasClubAdminAccess(user) {
    if (!user) return false;
    const email = safeUser(user);
    // Master / Super Admins may open any Venue Command Center for oversight.
    // Club-entity search stays on master-admin.html only — never on this portal.
    if (MASTER_ADMIN_EMAILS.includes(email)) return true;

    // Elected Club Admin: active assignment created by Master/Super Admin.
    try {
      const assignmentId = `${locationId}_${user.uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
      const assignment = await db.collection("clubAdminAssignments").doc(assignmentId).get();
      if (assignment.exists && String(assignment.data()?.status || "").toLowerCase() === "active") return true;
    } catch (error) {}

    // Location admin roster maintained by Master Admin during onboarding / election.
    try {
      const locationSnap = await db.collection("clubLocations").doc(locationId).get();
      const locationData = locationSnap.exists ? locationSnap.data() || {} : {};
      if ((locationData.adminUids || []).includes(user.uid)) return true;
      if ((locationData.adminEmails || []).map(value => String(value).toLowerCase()).includes(email)) return true;
      if ((locationData.masterAdminUids || []).includes(user.uid)) return true;
    } catch (error) {}

    // Demo Club Admin emails are pre-wired to temp-democlub-N.
    const demoId = demoClubIdForEmail(email);
    if (demoId && locationId === demoId) return true;

    // Workers / REP designations do not unlock the full Club Admin portal.
    return false;
  }

  function setupTabs() {
    const MARKETING_PANELS = new Set([
      "panelMarketingAdPerformance",
      "panelMarketingCampaigns",
      "panelMessagingCredit",
      "panelMessagingLogs",
      "panelInAppMarketing"
    ]);
    const MARKETING_ALIASES = {
      marketing: "panelMarketingAdPerformance",
      advertising: "panelMarketingAdPerformance",
      paneladvertising: "panelMarketingAdPerformance",
      adperformance: "panelMarketingAdPerformance",
      marketingcampaigns: "panelMarketingCampaigns",
      messagingcredit: "panelMessagingCredit",
      messaginglogs: "panelMessagingLogs",
      smswhatsapplogs: "panelMessagingLogs",
      inappmarketing: "panelInAppMarketing"
    };

    const hideAllSubtabs = () => {
      document.querySelectorAll(".admin-subtabs").forEach(el => el.classList.add("hidden"));
      document.querySelectorAll(".admin-tab-parent, .admin-subtab-parent").forEach(el => {
        el.setAttribute("aria-expanded", "false");
      });
    };

    const groupDefaultPanel = group => {
      const configured = String(group?.dataset?.defaultPanel || "").trim();
      if (configured && byId(configured)) return configured;
      const nestedDefault = group?.querySelector(".admin-nested-group")?.dataset?.defaultPanel;
      if (nestedDefault && byId(nestedDefault)) return nestedDefault;
      return group?.querySelector(".admin-subtab[data-panel]:not(.hidden)")?.dataset.panel || "";
    };

    const revealAncestorsFor = (el) => {
      let node = el;
      while (node && node !== document.body) {
        if (node.classList?.contains("admin-tab-group")) {
          const parentBtn = node.querySelector(":scope > .admin-tab-parent, :scope > .admin-subtab-parent");
          const subtabs = node.querySelector(":scope > .admin-subtabs");
          parentBtn?.classList.add("active");
          parentBtn?.setAttribute("aria-expanded", "true");
          subtabs?.classList.remove("hidden");
        }
        node = node.parentElement;
      }
    };

    const activatePanel = (panelId, opts = {}) => {
      if (!panelId || !byId(panelId)) return;
      document.querySelectorAll(".admin-panel-section").forEach(x => x.classList.remove("active"));
      document.querySelectorAll(".admin-tab:not(.admin-tab-parent)").forEach(x => x.classList.remove("active"));
      document.querySelectorAll(".admin-subtab").forEach(x => x.classList.remove("active"));
      document.querySelectorAll(".admin-tab-parent, .admin-subtab-parent").forEach(x => x.classList.remove("active"));
      byId(panelId).classList.add("active");

      const sub = document.querySelector(`.admin-subtab[data-panel="${panelId}"]`);
      if (sub) {
        if (!opts.keepSubtabs) hideAllSubtabs();
        sub.classList.add("active");
        revealAncestorsFor(sub);
      } else if (!opts.keepSubtabs) {
        hideAllSubtabs();
        document.querySelector(`.admin-tab[data-panel="${panelId}"]`)?.classList.add("active");
      }

      if (panelId === "panelReconciliation") loadClubPaymentLedger();
      if (panelId === "panelTemplateBackgrounds") window.FLOQRFreeShoutouts?.mountVenue?.(locationId);
      if (panelId === "panelPasses") {
        try { window.FLOQRAdminPasses?.render?.(); } catch (_) { /* ignore */ }
      }
      try {
        if (location.hash !== `#${panelId}`) history.replaceState(null, "", `#${panelId}`);
      } catch (_) {}
    };

    document.querySelectorAll(".admin-tab[data-panel]").forEach(btn => {
      btn.addEventListener("click", () => activatePanel(btn.dataset.panel));
    });

    document.querySelectorAll(".admin-tab-parent[data-group]").forEach(btn => {
      btn.addEventListener("click", () => {
        const group = btn.closest(".admin-tab-group");
        const subtabs = group?.querySelector(":scope > .admin-subtabs");
        const target = groupDefaultPanel(group);
        hideAllSubtabs();
        subtabs?.classList.remove("hidden");
        btn.classList.add("active");
        btn.setAttribute("aria-expanded", "true");
        if (target) activatePanel(target, {keepSubtabs: true});
      });
    });

    document.querySelectorAll(".admin-subtab-parent[data-group]").forEach(btn => {
      btn.addEventListener("click", () => {
        const group = btn.closest(".admin-tab-group");
        const nested = group?.querySelector(":scope > .admin-subtabs");
        const target = groupDefaultPanel(group);
        /* Keep Feature Mgmt open; only collapse sibling nested rows. */
        document.querySelectorAll(".admin-nested-subtabs").forEach(el => {
          if (el !== nested) el.classList.add("hidden");
        });
        document.querySelectorAll(".admin-subtab-parent").forEach(el => {
          if (el !== btn) {
            el.classList.remove("active");
            el.setAttribute("aria-expanded", "false");
          }
        });
        nested?.classList.remove("hidden");
        btn.classList.add("active");
        btn.setAttribute("aria-expanded", "true");
        revealAncestorsFor(btn);
        if (target) activatePanel(target, {keepSubtabs: true});
      });
    });

    document.querySelectorAll(".admin-subtab[data-panel]").forEach(btn => {
      btn.addEventListener("click", () => activatePanel(btn.dataset.panel));
    });

    const hashPanel = String(location.hash.replace(/^#/, "") || "").trim();
    if (hashPanel && byId(hashPanel)) {
      activatePanel(hashPanel);
    }

    window.addEventListener("hashchange", () => {
      const next = String(location.hash.replace(/^#/, "") || "").trim();
      if (next && byId(next)) activatePanel(next);
    });

    const wantedRaw = String(new URL(location.href).searchParams.get("panel") || new URL(location.href).searchParams.get("tab") || "").trim();
    const wanted = wantedRaw.toLowerCase();
    const marketingPanel = MARKETING_ALIASES[wanted] || (MARKETING_PANELS.has(wantedRaw) ? wantedRaw : "");
    const FEATURE_ALIASES = {
      featuremgmt: "panelQueue",
      features: "panelQueue",
      shoutout: "panelQueue",
      shoutouts: "panelQueue",
      queuemgmt: "panelQueue",
      queue: "panelQueue",
      panelqueue: "panelQueue",
      displaymgmt: "panelDisplaySecurity",
      displaysecurity: "panelDisplaySecurity",
      paneldisplaysecurity: "panelDisplaySecurity",
      templatemgmt: "panelTemplateBackgrounds",
      templatebackgrounds: "panelTemplateBackgrounds",
      paneltemplatebackgrounds: "panelTemplateBackgrounds",
      vipreserv: "panelVipReserv",
      vip: "panelVipReserv",
      panelvipreserv: "panelVipReserv",
      passes: "panelPasses",
      panelpasses: "panelPasses"
    };
    const featurePanel = FEATURE_ALIASES[wanted] || "";
    if (marketingPanel && byId(marketingPanel)) {
      activatePanel(marketingPanel);
    } else if (featurePanel && byId(featurePanel)) {
      activatePanel(featurePanel);
    } else if (wanted === "floqcast" || wanted === "panelfloqcast" || wanted === "suprstar" || wanted === "panelsuprstar") {
      activatePanel("panelFloqCast");
    } else if (wanted === "scheduling" || wanted === "panelscheduling" || wanted === "calendar" || wanted === "scheduler" || wanted === "scheduserguide" || wanted === "schedwebsiteingest" || wanted === "schedgridheading") {
      activatePanel("panelScheduling");
      const scrollId = wanted === "schedwebsiteingest" ? "schedWebsiteIngest"
        : wanted === "scheduserguide" || wanted === "schedgridheading" ? "schedGridHeading"
        : "";
      if (scrollId) {
        setTimeout(() => byId(scrollId)?.scrollIntoView({behavior: "smooth", block: "start"}), 80);
      }
    } else if (wanted === "notifications" || wanted === "panelnotifications") {
      activatePanel("panelNotifications");
    } else if (wanted === "employees" || wanted === "panelemployees" || wanted === "workers") {
      activatePanel("panelEmployees");
    }
    if (location.hash === "#schedUserGuide" || location.hash === "#panelScheduling" || location.hash === "#schedWebsiteIngest" || location.hash === "#schedGridHeading") {
      activatePanel("panelScheduling");
      const hashId = location.hash === "#schedWebsiteIngest" ? "schedWebsiteIngest"
        : location.hash === "#schedUserGuide" || location.hash === "#schedGridHeading" ? "schedGridHeading"
        : "";
      if (hashId) {
        setTimeout(() => byId(hashId)?.scrollIntoView({behavior: "smooth", block: "start"}), 80);
      }
    }

    bindDashboardQueueCards(activatePanel);
    window.FLOQRAdminTabs = {activatePanel};
    window.FLOQRAdmin = Object.assign(window.FLOQRAdmin || {}, {
      getLocationId: () => locationId,
      get locationId() { return locationId; }
    });
  }

  let suprstarQueueUnsub = null;
  let suprstarRepairBound = false;
  async function repairFloqCastQueue() {
    try {
      setText("floqcastQueueStatus", "Repairing paid requests into the approval queue...");
      const callable = name => firebase.app().functions("us-central1").httpsCallable(name);
      const res = await callable("repairFloqCastPaidOrders")({locationId});
      const repaired = Number(res?.data?.repaired || 0);
      setText("floqcastQueueStatus", repaired
        ? ("Moved " + repaired + " paid request(s) into the queue.")
        : "No stuck paid requests found for this venue.");
    } catch (e) {
      setText("floqcastQueueStatus", e.message || String(e));
    }
  }
  function vipCallable(name) {
    return firebase.app().functions("us-central1").httpsCallable(name);
  }

  function fillVipAdminNights() {
    const nightEl = byId("vipAdminNight");
    if (!nightEl || nightEl.options.length) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 0; i < 14; i += 1) {
      const d = new Date(today.getTime() + i * 86400000);
      const opt = document.createElement("option");
      opt.value = d.toISOString().slice(0, 10);
      opt.textContent = d.toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"});
      nightEl.appendChild(opt);
    }
  }

  function moneyVip(cents) {
    return "$" + (Number(cents || 0) / 100).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
  }

  let vipPayCatalog = null;
  let vipPayState = null;

  function fillSelect(el, options, value) {
    if (!el) return;
    el.innerHTML = options.map(o => `<option value="${esc(o.id)}">${esc(o.label)}${o.preferred ? " ★" : ""}</option>`).join("");
    if (value) el.value = value;
  }

  function syncVipCollectorUi() {
    const collector = byId("vipAdminCollector")?.value || "floqrStripe";
    const meta = (vipPayCatalog?.collectors || []).find(c => c.id === collector);
    setText("vipAdminCollectorHint", meta?.summary || "");
    byId("vipAdminPosBlock")?.classList.toggle("hidden", collector !== "clubPos");
    byId("vipAdminStripeBlock")?.classList.toggle("hidden", collector !== "clubStripe" && collector !== "floqrStripe");
    if (collector === "clubStripe") {
      const st = vipPayState?.stripe;
      setText("vipAdminStripeStatus", st?.transfersReady
        ? `Club Stripe ready (${st.livemode ? "live" : "test"}).`
        : "Club Stripe Connect not ready — finish onboarding under Account / Stripe before saving Club Stripe.");
    } else if (collector === "floqrStripe") {
      setText("vipAdminStripeStatus", "Deposits charge FloqMedia (FloqR) Stripe. Billing statements track club share / Model B fees.");
    }
    const prov = byId("vipAdminPosProvider")?.value;
    const pmeta = (vipPayCatalog?.providers || []).find(p => p.id === prov);
    setText("vipAdminPosSandboxNote", pmeta?.sandbox
      ? `Sandbox available: ${pmeta.sandboxLabel || "yes"}. ${pmeta.connectHint || ""}`
      : (pmeta?.connectHint || ""));
  }

  async function loadVipAdminSettings() {
    if (!locationId) return;
    try {
      const [club, pay] = await Promise.all([
        vipCallable("getVipClubSettings")({clubLocationId: locationId}),
        vipCallable("getVipPaymentSettings")({clubLocationId: locationId})
      ]);
      const required = Number(club?.data?.settings?.depositRequired) !== 0;
      if (byId("vipAdminDepositRequired")) byId("vipAdminDepositRequired").checked = required;
      const rp = club?.data?.settings?.refundPolicy || {};
      if (byId("vipAdminCancelRefundMode")) byId("vipAdminCancelRefundMode").value = rp.clubCancelRefundMode || "full";
      if (byId("vipAdminFullRefundHours")) byId("vipAdminFullRefundHours").value = String(rp.fullRefundHoursBeforeNight ?? 24);
      if (byId("vipAdminPartialRefundHours")) byId("vipAdminPartialRefundHours").value = String(rp.partialRefundHoursBeforeNight ?? 4);
      if (byId("vipAdminPartialRefundPercent")) byId("vipAdminPartialRefundPercent").value = String(rp.partialRefundPercent ?? 50);
      vipPayState = pay?.data || {};
      vipPayCatalog = {
        collectors: vipPayState.collectors || [],
        providers: vipPayState.providers || []
      };
      fillSelect(byId("vipAdminCollector"), vipPayCatalog.collectors, vipPayState.settings?.paymentCollector || "floqrStripe");
      fillSelect(
        byId("vipAdminPosProvider"),
        (vipPayCatalog.providers || []).filter(p => Number(p.IsProviderEnabled) !== 0),
        vipPayState.settings?.posProvider || "toast"
      );
      if (byId("vipAdminPosMode")) byId("vipAdminPosMode").value = vipPayState.settings?.posMode || "sandbox";
      const conn = vipPayState.connection || {};
      setText("vipAdminPosConnState", `POS connection: ${conn.state || "disconnected"}${conn.provider ? ` · ${conn.provider}` : ""}${conn.mode ? ` · ${conn.mode}` : ""}`);
      setText("vipAdminPosCode", conn.connectionCode ? `Toast connection code: ${conn.connectionCode}` : "");
      syncVipCollectorUi();
      loadVipCardImage();
    } catch (e) {
      setText("vipAdminStatus", e.message || String(e));
    }
  }

  /* s3.4.014: Room SMARTreservation card image (this venue). Auto = main photo, then logo, unless Master set a default. */
  let vipCardImageState = null;

  function vipCardImagePreviewUrl() {
    const st = vipCardImageState || {};
    const source = byId("vipCardImageSource")?.value || "auto";
    const typed = String(byId("vipCardImageUrl")?.value || "").trim();
    if (source === "none") return "";
    if (source === "main") return st.mainImageUrl || "";
    if (source === "logo") return st.logoUrl || "";
    if (source === "url") return /^https:\/\//i.test(typed) ? typed : "";
    return source === (st.setting?.source || "auto") ? (st.previewUrl || "") : (st.mainImageUrl || st.logoUrl || "");
  }

  function paintVipCardImage() {
    const source = byId("vipCardImageSource")?.value || "auto";
    const urlRow = byId("vipCardImageUrlRow");
    if (urlRow) urlRow.hidden = source !== "url";
    const preview = byId("vipCardImagePreview");
    if (!preview) return;
    const url = vipCardImagePreviewUrl();
    preview.style.backgroundImage = url ? `url("${url.replace(/["\\]/g, "")}")` : "";
    preview.classList.toggle("is-empty", !url);
    const missing = (source === "main" && !vipCardImageState?.mainImageUrl) || (source === "logo" && !vipCardImageState?.logoUrl);
    setText("vipCardImageStatus", missing ? "Your public page has no image of that kind yet. Add one under Club Public Profile." : "");
  }

  async function loadVipCardImage() {
    if (!locationId || !byId("vipCardImageCard")) return;
    try {
      const res = await vipCallable("getReservationCardImage")({clubLocationId: locationId});
      vipCardImageState = res?.data || {};
      const setting = vipCardImageState.setting || {source: "auto"};
      if (byId("vipCardImageSource")) byId("vipCardImageSource").value = setting.source === "smartBackground" ? "auto" : setting.source;
      if (byId("vipCardImageUrl")) byId("vipCardImageUrl").value = setting.imageUrl || "";
      paintVipCardImage();
    } catch (e) {
      setText("vipCardImageStatus", e.message || String(e));
    }
  }

  async function refreshVipBilling() {
    const list = byId("vipAdminBillingList");
    if (!list || !locationId) return;
    try {
      const res = await vipCallable("listVipBillingStatements")({clubLocationId: locationId});
      const rows = res?.data?.statements || [];
      if (!rows.length) {
        list.innerHTML = "<p class='sub'>No VIP billing statements yet. They appear when Model B / FloqR settlements issue.</p>";
        return;
      }
      list.innerHTML = rows.map(s => `
        <div class="queue-item">
          <strong>${esc(s.period || s.statementId)}</strong>
          <p>${esc(s.state)} · collector ${esc(s.collector || "—")}
            · fee ${esc(moneyVip(s.feeCents))}
            · basis ${esc(moneyVip(s.feeBasisCents))}
            ${s.stripeInvoiceId ? ` · invoice ${esc(s.stripeInvoiceId)}` : ""}</p>
        </div>`).join("");
    } catch (e) {
      list.innerHTML = `<p class='sub'>${esc(e.message || String(e))}</p>`;
    }
  }

  async function refreshVipAdminList() {
    const list = byId("vipAdminList");
    const nightEl = byId("vipAdminNight");
    if (!list || !nightEl || !locationId) return;
    setText("vipAdminStatus", "Loading reservations…");
    try {
      const res = await vipCallable("listVipReservations")({
        clubLocationId: locationId,
        night: nightEl.value
      });
      const rows = res?.data?.reservations || [];
      if (!rows.length) {
        list.innerHTML = "<p class='sub'>No reservations for this night yet.</p>";
        setText("vipAdminStatus", "Ready.");
        return;
      }
      list.innerHTML = "";
      rows.forEach(r => {
        const div = document.createElement("div");
        div.className = "queue-item";
        const st = r.IsCheckedIn ? "checked in" : (r.IsNoShow ? "no-show" : (r.status || ""));
        div.innerHTML = `
          <strong>${esc(r.sectionLabel || r.sectionId)}</strong>
          <p>${esc(r.leadGuestName || "Guest")} · ${esc(String(r.partySize || "?"))} guests · ${esc(st)}
            · ${esc(moneyVip(r.amounts?.chargedCents))}
            · ${Number(r.depositRequired) === 0 ? "no deposit" : (Number(r.paymentConfirmed) === 1 ? "deposit paid" : "deposit pending")}</p>
          <div class="queue-actions">
            ${r.status === "confirmed" && !r.IsCheckedIn
              ? `<button type="button" class="approve" data-vip-check="${esc(r.reservationId)}">Check in</button>
                 <button type="button" class="reject" data-vip-noshow="${esc(r.reservationId)}">No-show</button>
                 <button type="button" data-vip-cancel="${esc(r.reservationId)}">Cancel</button>`
              : ""}
          </div>`;
        div.querySelector("[data-vip-check]")?.addEventListener("click", async () => {
          try {
            await vipCallable("checkInVipReservation")({
              clubLocationId: locationId,
              reservationId: r.reservationId,
              id21Checked: true
            });
            setText("vipAdminStatus", "Checked in.");
            refreshVipAdminList();
          } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
        });
        div.querySelector("[data-vip-noshow]")?.addEventListener("click", async () => {
          if (!confirm("Mark no-show?")) return;
          try {
            await vipCallable("markVipNoShow")({reservationId: r.reservationId});
            setText("vipAdminStatus", "Marked no-show.");
            refreshVipAdminList();
          } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
        });
        div.querySelector("[data-vip-cancel]")?.addEventListener("click", async () => {
          const processRefund = !!byId("vipAdminRefundOnCancel")?.checked;
          const msg = processRefund
            ? "Cancel this reservation, clear isBooked, and refund the FloqMedia/Club Stripe deposit per refund policy?"
            : "Cancel this reservation and clear isBooked without a Stripe refund?";
          if (!confirm(msg)) return;
          try {
            const res = await vipCallable("cancelVipReservation")({
              reservationId: r.reservationId,
              reason: "Cancelled by Club Admin",
              processRefund
            });
            const rf = res?.data?.refund || {};
            const refundNote = rf.refunded
              ? ` Refunded $${((rf.refundCents || 0) / 100).toFixed(2)} (${rf.reason || "ok"}).`
              : (rf.note ? ` ${rf.note}` : "");
            setText("vipAdminStatus", `Reservation cancelled — isBooked cleared.${refundNote}`);
            refreshVipAdminList();
          } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
        });
        list.appendChild(div);
      });
      setText("vipAdminStatus", "Ready.");
    } catch (e) {
      list.innerHTML = `<p class='sub'>${esc(e.message || String(e))}</p>`;
      setText("vipAdminStatus", e.message || String(e));
    }
  }

  function bindVipAdminPanel() {
    if (bindVipAdminPanel._bound) return;
    bindVipAdminPanel._bound = true;
    fillVipAdminNights();
    const door = byId("vipAdminDoorLink");
    if (door && locationId) {
      const base = window.FLOQRNav?.withQuery?.("./vip-door.html", {location: locationId})
        || `./vip-door.html?location=${encodeURIComponent(locationId)}`;
      door.href = base;
    }
    byId("vipCardImageSource")?.addEventListener("change", paintVipCardImage);
    byId("vipCardImageUrl")?.addEventListener("input", paintVipCardImage);
    byId("vipCardImageSave")?.addEventListener("click", async () => {
      const btn = byId("vipCardImageSave");
      try {
        if (btn) btn.disabled = true;
        await vipCallable("saveReservationCardImage")({
          clubLocationId: locationId,
          source: byId("vipCardImageSource")?.value || "auto",
          imageUrl: String(byId("vipCardImageUrl")?.value || "").trim()
        });
        setText("vipCardImageStatus", "Card image saved. New BOT DEE reservation cards use it right away.");
        await loadVipCardImage();
        setText("vipCardImageStatus", "Card image saved. New BOT DEE reservation cards use it right away.");
      } catch (e) {
        setText("vipCardImageStatus", e.message || String(e));
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    byId("vipAdminRefresh")?.addEventListener("click", () => refreshVipAdminList());
    byId("vipAdminNight")?.addEventListener("change", () => refreshVipAdminList());
    byId("vipAdminSaveSettings")?.addEventListener("click", async () => {
      try {
        const depositRequired = byId("vipAdminDepositRequired")?.checked ? 1 : 0;
        await vipCallable("saveVipClubSettings")({
          clubLocationId: locationId,
          depositRequired,
          refundPolicy: {
            clubCancelRefundMode: byId("vipAdminCancelRefundMode")?.value || "full",
            fullRefundHoursBeforeNight: Number(byId("vipAdminFullRefundHours")?.value || 24),
            partialRefundHoursBeforeNight: Number(byId("vipAdminPartialRefundHours")?.value || 4),
            partialRefundPercent: Number(byId("vipAdminPartialRefundPercent")?.value || 50),
            allowStripeRefund: 1
          }
        });
        setText("vipAdminStatus", depositRequired
          ? "Saved: deposit + refund policy (isBooked after pay; cancel clears isBooked)."
          : "Saved: no deposit required; refund policy stored for Stripe collectors.");
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminCollector")?.addEventListener("change", syncVipCollectorUi);
    byId("vipAdminPosProvider")?.addEventListener("change", syncVipCollectorUi);
    byId("vipAdminSaveCollector")?.addEventListener("click", async () => {
      try {
        await vipCallable("saveVipPaymentSettings")({
          clubLocationId: locationId,
          paymentCollector: byId("vipAdminCollector")?.value,
          posProvider: byId("vipAdminPosProvider")?.value,
          posMode: byId("vipAdminPosMode")?.value,
          depositRequired: byId("vipAdminDepositRequired")?.checked ? 1 : 0
        });
        setText("vipAdminStatus", "Payment collector saved.");
        loadVipAdminSettings();
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminPosConnect")?.addEventListener("click", async () => {
      try {
        const res = await vipCallable("beginVipPosConnect")({
          clubLocationId: locationId,
          posProvider: byId("vipAdminPosProvider")?.value,
          posMode: byId("vipAdminPosMode")?.value
        });
        const d = res?.data || {};
        setText("vipAdminStatus", d.statusMessage || "Connect started.");
        setText("vipAdminPosCode", d.connectionCode
          ? `Paste this code in Toast Integrations: ${d.connectionCode}`
          : (d.nextSteps || ""));
        loadVipAdminSettings();
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminPosConfirm")?.addEventListener("click", async () => {
      try {
        const res = await vipCallable("confirmVipPosConnected")({clubLocationId: locationId});
        setText("vipAdminStatus", res?.data?.blurb || "POS marked connected.");
        loadVipAdminSettings();
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminPosDisconnect")?.addEventListener("click", async () => {
      try {
        await vipCallable("disconnectVipPos")({clubLocationId: locationId});
        setText("vipAdminStatus", "POS disconnected.");
        loadVipAdminSettings();
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminExportCsv")?.addEventListener("click", async () => {
      try {
        const night = byId("vipAdminNight")?.value;
        const res = await vipCallable("exportVipReservationsCsv")({clubLocationId: locationId, night});
        const csv = res?.data?.csv || "";
        const blob = new Blob([csv], {type: "text/csv;charset=utf-8"});
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = res?.data?.filename || `vip-${night}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
        setText("vipAdminStatus", `Exported ${res?.data?.rowCount || 0} row(s).`);
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminBillingRefresh")?.addEventListener("click", () => refreshVipBilling());
    byId("vipAdminEnsureTables")?.addEventListener("click", async () => {
      try {
        const res = await vipCallable("ensureVipTables")({
          clubLocationId: locationId,
          nights: 14
        });
        setText("vipAdminStatus", `Ensured ${res?.data?.tablesPerNight || 0} tables × ${res?.data?.nightsEnsured || 0} nights (isBooked starts at 0).`);
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminBook")?.addEventListener("click", async () => {
      try {
        await vipCallable("adminConfirmVipReservation")({
          clubLocationId: locationId,
          night: byId("vipAdminNight")?.value,
          sectionId: byId("vipAdminSectionId")?.value?.trim(),
          partySize: Number(byId("vipAdminPartySize")?.value || 0),
          leadGuestName: byId("vipAdminLeadGuest")?.value?.trim() || "",
          note: byId("vipAdminNote")?.value?.trim() || "",
          paymentRecorded: !!byId("vipAdminPaymentRecorded")?.checked
        });
        setText("vipAdminStatus", "Table booked.");
        refreshVipAdminList();
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminBlock")?.addEventListener("click", async () => {
      try {
        await vipCallable("setVipSectionBlocked")({
          clubLocationId: locationId,
          night: byId("vipAdminNight")?.value,
          sectionId: byId("vipAdminBlockSection")?.value?.trim(),
          blocked: true
        });
        setText("vipAdminStatus", "Table blocked for this night.");
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
    byId("vipAdminUnblock")?.addEventListener("click", async () => {
      try {
        await vipCallable("setVipSectionBlocked")({
          clubLocationId: locationId,
          night: byId("vipAdminNight")?.value,
          sectionId: byId("vipAdminBlockSection")?.value?.trim(),
          blocked: false
        });
        setText("vipAdminStatus", "Table unblocked.");
      } catch (e) { setText("vipAdminStatus", e.message || String(e)); }
    });
  }

  function renderVipAdmin() {
    if (!byId("panelVipReserv")) return;
    bindVipAdminPanel();
    loadVipAdminSettings();
    refreshVipAdminList();
    refreshVipBilling();
  }

  function renderFloqCastQueue() {
    const list = byId("floqcastQueueList");
    if (!list) return;
    list.innerHTML = "<p class='sub'>Loading pending FloqCAST requests...</p>";
    if (suprstarQueueUnsub) {
      suprstarQueueUnsub();
      suprstarQueueUnsub = null;
    }
    const callable = name => firebase.app().functions("us-central1").httpsCallable(name);
    if (!suprstarRepairBound) {
      byId("floqcastRepairBtn")?.addEventListener("click", () => repairFloqCastQueue());
      suprstarRepairBound = true;
    }
    suprstarQueueUnsub = db.collection("suprstarRequests")
      .where("locationId", "==", locationId)
      .onSnapshot(snapshot => {
        const rows = snapshot.docs.map(doc => ({id: doc.id, ...doc.data()}))
          .filter(r => {
            const status = String(r.status || "");
            if (["ended", "rejected"].includes(status)) return false;
            return r.paymentStatus === "paid" || ["pending_approval", "approved", "live"].includes(status);
          })
          .sort((a, b) => (b.paidAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) - (a.paidAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0));
        const pending = rows.filter(r => r.status === "pending_approval" || (r.paymentStatus === "paid" && !["approved", "live", "ended", "rejected"].includes(String(r.status || ""))));
        const live = rows.filter(r => r.status === "live");
        setText("metricFloqCastPending", String(pending.length));
        setText("metricFloqCastLive", String(live.length));
        setText("metricFloqCastDash", String(pending.length));
        setDashboardQueueLink("metricFloqCastDashCard", pending.length);
        if (!rows.length) {
          list.innerHTML = "<p class='sub'>No paid FloqCAST requests yet. When a patron pays, it appears here for approval. If payment already happened, use Repair paid requests.</p>";
          return;
        }
        list.innerHTML = "";
        rows.forEach(item => {
          const div = document.createElement("div");
          div.className = "queue-item";
          const status = String(item.status || "");
          const paid = item.paymentStatus === "paid";
          div.innerHTML = `
            <strong>FloqCAST · ${esc(item.broadcasterEmail || item.broadcasterUid || "patron")}</strong>
            <p>Ref: ${esc(item.referenceNumber || item.id)} · Board: FloqCAST (display2)</p>
            <small>
              Status: ${esc(status)}
              · Payment: ${esc(paid ? "paid $20" : "unpaid")}
              · ${esc(item.locationName || locationId)}
            </small>
            <div class="queue-actions">
              ${status === "pending_approval" || (paid && (status === "awaiting_payment" || status === "preview")) ? `<button class="approve" type="button">Approve — allow go live</button>
              <button class="reject" type="button">Reject</button>` : ""}
              ${status === "live" ? `<span class="sub small">Live on venue FloqCAST board</span>` : ""}
              ${status === "approved" ? `<span class="sub small">Approved — waiting for patron to go live from their private preview tab</span>` : ""}
            </div>`;
          div.querySelector(".approve")?.addEventListener("click", async () => {
            try {
              setText("floqcastQueueStatus", "Approving…");
              if (status !== "pending_approval") await callable("repairFloqCastPaidOrders")({locationId});
              await callable("approveFloqCastRequest")({requestId: item.id});
              setText("floqcastQueueStatus", "Approved. Patron can go live from their preview tab.");
            } catch (e) {
              setText("floqcastQueueStatus", e.message || String(e));
            }
          });
          div.querySelector(".reject")?.addEventListener("click", async () => {
            if (!confirm("Reject this paid FloqCAST request?")) return;
            try {
              setText("floqcastQueueStatus", "Rejecting…");
              if (status !== "pending_approval") await callable("repairFloqCastPaidOrders")({locationId});
              await callable("rejectFloqCastRequest")({requestId: item.id, reason: "Rejected by venue"});
              setText("floqcastQueueStatus", "Rejected.");
            } catch (e) {
              setText("floqcastQueueStatus", e.message || String(e));
            }
          });
          list.appendChild(div);
        });
      }, e => {
        list.innerHTML = `<p class="status">${esc(e.message)}</p>`;
      });
  }

  function simpleRows(rows) {
    return `<div class="report-table">${rows.map(([k,v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }

  function splitCSV(value) {
    if (Array.isArray(value)) return value.filter(Boolean).map(String);
    return String(value || "").split(/[,;|/]+/).map(x => x.trim()).filter(Boolean);
  }

  function cleanFileName(name = "") {
    return String(name || "media").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(0, 80);
  }

  function mediaKind(file) {
    const type = String(file?.type || "");
    if (type.startsWith("video/")) return "video";
    return "image";
  }

  async function uploadClubLogo() {
    return actionFeedback({
      starting:"Uploading club logo…",
      wait:"FLOQR is saving the logo for the public club page.",
      success:"Club logo uploaded",
      redirecting:"The logo is now available on the public profile.",
      returnTo:"Club Public Profile"
    }, async () => {
      const file = byId("clubLogoFile")?.files?.[0];
      if (!storage) throw new Error("Firebase Storage SDK is not loaded.");
      if (!file || !String(file.type || "").startsWith("image/")) throw new Error("Choose an image file for the club logo.");
      const path = `clubMedia/${locationId}/logo/${Date.now()}-${cleanFileName(file.name)}`;
      const ref = storage.ref(path);
      await ref.put(file, {contentType:file.type || "image/png"});
      const url = await ref.getDownloadURL();
      await db.collection("clubLocations").doc(locationId).set({
        logoUrl:url,
        logoStoragePath:path,
        updatedByUid:auth.currentUser?.uid || "",
        updatedAt:firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
      publicClubProfile.logoUrl = url;
      if (byId("clubProfileLogoUrl")) byId("clubProfileLogoUrl").value = url;
      renderClubLogoPreview(url);
    });
  }

  async function uploadClubMedia(file, slotType) {
    if (!storage) throw new Error("Firebase Storage SDK is not loaded.");
    if (!file) throw new Error("Choose a media file first.");
    const kind = mediaKind(file);
    const path = `clubMedia/${locationId}/${slotType}/${Date.now()}-${cleanFileName(file.name)}`;
    const ref = storage.ref(path);
    await ref.put(file, {contentType:file.type || (kind === "video" ? "video/mp4" : "image/jpeg")});
    const url = await ref.getDownloadURL();
    const payload = {
      clubLocationId: locationId,
      locationName: publicClubProfile.locationName || loc.locationName || locationId,
      slotType,
      mediaType: kind,
      mediaUrl: url,
      mediaStoragePath: path,
      mediaFileName: file.name || "",
      title: byId("clubMediaTitle")?.value.trim() || "",
      relatedDjs: splitCSV(byId("clubMediaDjs")?.value || ""),
      relatedPromoters: splitCSV(byId("clubMediaPromoters")?.value || ""),
      maxVideoSeconds: kind === "video" ? 15 : null,
      uploadedByUid: auth.currentUser?.uid || "",
      uploadedByEmail: safeUser(auth.currentUser),
      uploadedAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    const id = slotType === "main" ? `${locationId}_main` : `${locationId}_${Date.now()}`;
    await db.collection("clubMedia").doc(id).set(payload, {merge: slotType === "main"});
    await db.collection("clubLocations").doc(locationId).set({
      mainMediaUrl: slotType === "main" ? url : publicClubProfile.mainMediaUrl || "",
      mainMediaType: slotType === "main" ? kind : publicClubProfile.mainMediaType || "",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    setText("adminStatus", slotType === "main" ? "Main venue media uploaded." : "Gallery media uploaded.");
    await loadClubMedia();
  }

  async function uploadMainMedia() {
    try {
      await uploadClubMedia(byId("clubMainMediaFile")?.files?.[0], "main");
    } catch (e) {
      setText("adminStatus", `Media upload failed: ${e.message || e}`);
    }
  }

  async function uploadGalleryMedia() {
    try {
      const file = byId("clubGalleryMediaFile")?.files?.[0];
      const kind = mediaKind(file);
      const existing = clubMedia.filter(x => x.slotType === "gallery" && x.mediaType === kind);
      if (kind === "image" && existing.length >= 5) throw new Error("This club already has 5 public gallery images.");
      if (kind === "video" && existing.length >= 5) throw new Error("This club already has 5 public marketing videos.");
      await uploadClubMedia(file, "gallery");
    } catch (e) {
      setText("adminStatus", `Gallery upload failed: ${e.message || e}`);
    }
  }

  const CLUB_MEDIA_FILTERS = new Set(["none", "vibrant", "warm", "cool", "monochrome", "contrast"]);

  function safeClubMediaFilter(value) {
    const key = String(value || "none").toLowerCase();
    return CLUB_MEDIA_FILTERS.has(key) ? key : "none";
  }

  function clubMediaOrder(item = {}) {
    if (Number.isFinite(Number(item.galleryOrder))) return Number(item.galleryOrder);
    return Number(item.uploadedAt?.toMillis?.() || item.updatedAt?.toMillis?.() || 0);
  }

  function clampClubMediaTrimInputs(originalDuration = null) {
    const source = Number(originalDuration);
    const startEl = byId("clubMediaTrimStart");
    const endEl = byId("clubMediaTrimEnd");
    let trimStart = Math.max(0, Number(startEl?.value || 0));
    let trimEnd = Math.max(0, Number(endEl?.value || 15));
    if (source > 0) {
      const cap = Math.min(15, source);
      if (trimStart >= source) trimStart = 0;
      if (trimEnd > source + .05 || trimEnd > 15) trimEnd = cap;
      if (trimEnd <= trimStart) trimEnd = Math.min(source, trimStart + cap);
      if (endEl) {
        endEl.max = String(source);
        endEl.value = String(Number(trimEnd.toFixed(1)));
      }
      if (startEl) startEl.value = String(Number(trimStart.toFixed(1)));
    }
    return {trimStart, trimEnd, source};
  }

  function clubVideoTrimPayload(kind, originalDuration = null) {
    if (kind !== "video") return {trimStart:null, trimEnd:null, trimmedDuration:null, maxVideoSeconds:null};
    const {trimStart, trimEnd, source} = clampClubMediaTrimInputs(originalDuration);
    if (!(trimEnd > trimStart)) throw new Error("Video trim end must be greater than the trim start.");
    if (trimEnd - trimStart > 15.0001) throw new Error("A club video clip can be no longer than 15 seconds. Shorten the trim window.");
    if (source > 0 && trimStart >= source) throw new Error(`Video trim start must be before the source ends at ${source.toFixed(1)} seconds.`);
    return {trimStart, trimEnd, trimmedDuration:Number((trimEnd - trimStart).toFixed(2)), maxVideoSeconds:15, originalDuration:source || null};
  }

  function clubMediaMetadata(kind, originalDuration = null) {
    return {
      title:byId("clubMediaTitle")?.value.trim() || "",
      relatedDjs:splitCSV(byId("clubMediaDjs")?.value || ""),
      relatedPromoters:splitCSV(byId("clubMediaPromoters")?.value || ""),
      mediaFilter:safeClubMediaFilter(byId("clubMediaFilter")?.value),
      ...clubVideoTrimPayload(kind, originalDuration),
      updatedByUid:auth.currentUser?.uid || "",
      updatedByEmail:safeUser(auth.currentUser),
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    };
  }

  async function uploadUnifiedClubMediaFile(file, slotType) {
    if (!storage) throw new Error("Firebase Storage SDK is not loaded.");
    if (!file || !/^(image|video)\//.test(String(file.type || ""))) throw new Error("Choose an image or video file.");
    const kind = mediaKind(file);
    if (slotType === "logo" && kind !== "image") throw new Error("The club logo must be an image. Videos are supported for main and gallery media.");
    const path = `clubMedia/${locationId}/${slotType}/${Date.now()}-${cleanFileName(file.name)}`;
    const ref = storage.ref(path);
    await ref.put(file, {contentType:file.type || (kind === "video" ? "video/mp4" : "image/jpeg")});
    return {mediaType:kind, mediaUrl:await ref.getDownloadURL(), mediaStoragePath:path, mediaFileName:file.name || ""};
  }

  function readClubVideoDuration(file) {
    if (!file || mediaKind(file) !== "video") return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      const url = URL.createObjectURL(file);
      const done = value => { URL.revokeObjectURL(url); video.removeAttribute("src"); resolve(value); };
      video.preload = "metadata";
      video.onloadedmetadata = () => done(Number(video.duration) || null);
      video.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Could not read the duration of ${file.name || "the selected video"}.`)); };
      video.src = url;
    });
  }

  async function updateClubMediaTrimVisibility() {
    const target = clubMedia.find(item => item.id === clubMediaEditTargetId);
    const files = Array.from(byId("clubMediaUnifiedFiles")?.files || []);
    const hasVideo = files.some(file => mediaKind(file) === "video") || (!files.length && target?.mediaType === "video");
    document.querySelectorAll("[data-club-video-trim]").forEach(el => el.classList.toggle("hidden", !hasVideo || byId("clubMediaPlacement")?.value === "logo"));
    const videoFile = files.find(file => mediaKind(file) === "video");
    if (videoFile) {
      try {
        const duration = await readClubVideoDuration(videoFile);
        clampClubMediaTrimInputs(duration);
      } catch (_) { /* preview still renders */ }
    } else if (target?.mediaType === "video") {
      clampClubMediaTrimInputs(target.originalDuration || target.trimEnd || 15);
    }
    renderClubMediaInputPreview();
  }

  function releaseClubMediaPreviewUrl() {
    if (clubMediaPreviewObjectUrl) URL.revokeObjectURL(clubMediaPreviewObjectUrl);
    clubMediaPreviewObjectUrl = "";
    clubMediaPreviewFile = null;
  }

  function renderClubMediaInputPreview() {
    const wrap = byId("clubMediaInputPreview");
    if (!wrap) return;
    const target = clubMedia.find(item => item.id === clubMediaEditTargetId);
    const files = Array.from(byId("clubMediaUnifiedFiles")?.files || []);
    const file = files[0] || null;
    if (file && file !== clubMediaPreviewFile) {
      releaseClubMediaPreviewUrl();
      clubMediaPreviewFile = file;
      clubMediaPreviewObjectUrl = URL.createObjectURL(file);
    }
    if (!file && clubMediaPreviewFile) releaseClubMediaPreviewUrl();
    const mediaUrl = file ? clubMediaPreviewObjectUrl : target?.mediaUrl || "";
    const mediaType = file ? mediaKind(file) : target?.mediaType || "";
    if (!mediaUrl) { wrap.classList.add("hidden"); wrap.innerHTML = ""; return; }
    const trimStart = Math.max(0, Number(byId("clubMediaTrimStart")?.value || target?.trimStart || 0));
    const requestedEnd = Number(byId("clubMediaTrimEnd")?.value || target?.trimEnd || trimStart + 15);
    const trimEnd = Math.min(trimStart + 15, Math.max(trimStart + .1, requestedEnd));
    const preview = {mediaUrl, mediaType, mediaFilter:safeClubMediaFilter(byId("clubMediaFilter")?.value || target?.mediaFilter), trimStart, trimEnd, title:target?.title || file?.name || "Media preview"};
    wrap.innerHTML = `<strong>Editor Preview</strong>${clubMediaPreview(preview)}<small>${mediaType === "video" ? `Playback window ${trimStart}s–${trimEnd}s (${(trimEnd - trimStart).toFixed(1)} seconds)` : "Image preview"}${files.length > 1 ? ` • plus ${files.length - 1} more selected file(s)` : ""}</small>`;
    const previewVideo = wrap.querySelector("video");
    if (previewVideo) {
      previewVideo.addEventListener("loadedmetadata", () => {
        const duration = Number(previewVideo.duration) || 0;
        if (duration > 0) clampClubMediaTrimInputs(duration);
        const start = Number(byId("clubMediaTrimStart")?.value || 0);
        const end = Number(byId("clubMediaTrimEnd")?.value || duration || 15);
        const note = wrap.querySelector("small");
        if (note) note.textContent = `Source ${duration.toFixed(1)}s • playback ${start}s–${end}s (${Math.max(0, end - start).toFixed(1)} seconds)${files.length > 1 ? ` • plus ${files.length - 1} more selected file(s)` : ""}`;
      }, {once:true});
    }
    wrap.classList.remove("hidden");
    enforceClubMediaPreviewTrims();
  }

  function resetClubMediaEditor(message = "Choose a placement and one or more files.") {
    clubMediaEditTargetId = "";
    if (byId("clubMediaPlacement")) { byId("clubMediaPlacement").disabled = false; byId("clubMediaPlacement").value = "gallery"; }
    if (byId("clubMediaUnifiedFiles")) byId("clubMediaUnifiedFiles").value = "";
    releaseClubMediaPreviewUrl();
    ["clubMediaTitle", "clubMediaDjs", "clubMediaPromoters"].forEach(id => { if (byId(id)) byId(id).value = ""; });
    if (byId("clubMediaFilter")) byId("clubMediaFilter").value = "none";
    if (byId("clubMediaTrimStart")) byId("clubMediaTrimStart").value = "0";
    if (byId("clubMediaTrimEnd")) byId("clubMediaTrimEnd").value = "15";
    if (byId("saveClubMediaBtn")) byId("saveClubMediaBtn").textContent = "Add Media";
    byId("cancelClubMediaEditBtn")?.classList.add("hidden");
    setText("clubMediaEditorStatus", message);
    updateClubMediaTrimVisibility();
  }

  function editClubMediaItem(id) {
    const item = clubMedia.find(row => row.id === id);
    if (!item) return;
    clubMediaEditTargetId = id;
    if (byId("clubMediaPlacement")) { byId("clubMediaPlacement").value = item.slotType || "gallery"; byId("clubMediaPlacement").disabled = true; }
    if (byId("clubMediaTitle")) byId("clubMediaTitle").value = item.title || "";
    if (byId("clubMediaDjs")) byId("clubMediaDjs").value = (item.relatedDjs || []).join(", ");
    if (byId("clubMediaPromoters")) byId("clubMediaPromoters").value = (item.relatedPromoters || []).join(", ");
    if (byId("clubMediaFilter")) byId("clubMediaFilter").value = safeClubMediaFilter(item.mediaFilter);
    if (byId("clubMediaTrimStart")) byId("clubMediaTrimStart").value = String(item.trimStart ?? 0);
    if (byId("clubMediaTrimEnd")) byId("clubMediaTrimEnd").value = String(item.trimEnd ?? Math.min(15, Number(item.originalDuration || 15)));
    if (byId("clubMediaUnifiedFiles")) byId("clubMediaUnifiedFiles").value = "";
    if (byId("saveClubMediaBtn")) byId("saveClubMediaBtn").textContent = "Save Media Changes";
    byId("cancelClubMediaEditBtn")?.classList.remove("hidden");
    setText("clubMediaEditorStatus", `Editing ${item.title || item.mediaFileName || item.slotType}. Choose one new file only if you want to replace the upload.`);
    updateClubMediaTrimVisibility();
    byId("clubMediaUnifiedFiles")?.focus?.();
  }

  async function removeStoredClubMedia(path) {
    if (!storage || !path) return;
    try { await storage.ref(path).delete(); } catch (error) {}
  }

  async function clearClubLocationMedia(slotType) {
    const isLogo = slotType === "logo";
    const path = isLogo ? publicClubProfile.logoStoragePath : publicClubProfile.mainMediaStoragePath;
    const payload = isLogo
      ? {logoUrl:"", logoStoragePath:""}
      : {mainMediaUrl:"", mainMediaType:"", mainMediaStoragePath:"", mainMediaFilter:"none", mainMediaTrimStart:null, mainMediaTrimEnd:null};
    await db.collection("clubLocations").doc(locationId).set({...payload, updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    Object.assign(publicClubProfile, payload);
    if (isLogo && byId("clubProfileLogoUrl")) byId("clubProfileLogoUrl").value = "";
    await removeStoredClubMedia(path);
  }

  async function deleteClubMediaItem(id) {
    const item = clubMedia.find(row => row.id === id);
    if (!item || !window.confirm(`Delete ${item.title || item.mediaFileName || "this media item"}?`)) return;
    await db.collection("clubMedia").doc(id).delete();
    if (item.slotType === "main" || item.slotType === "logo") await clearClubLocationMedia(item.slotType);
    await removeStoredClubMedia(item.mediaStoragePath);
    resetClubMediaEditor("Media deleted.");
    await loadClubMedia();
  }

  async function setClubMediaAsMain(id) {
    const selected = clubMedia.find(row => row.id === id);
    if (!selected) return;
    const gallery = clubMedia.filter(row => row.slotType === "gallery").sort((a,b) => clubMediaOrder(a) - clubMediaOrder(b));
    const batch = db.batch();
    clubMedia.filter(row => row.slotType === "main" && row.id !== id).forEach((row, index) => {
      batch.set(db.collection("clubMedia").doc(row.id), {slotType:"gallery", galleryOrder:gallery.length + index, updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    });
    batch.set(db.collection("clubMedia").doc(id), {slotType:"main", updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    batch.set(db.collection("clubLocations").doc(locationId), {
      mainMediaUrl:selected.mediaUrl || "",
      mainMediaType:selected.mediaType || "image",
      mainMediaStoragePath:selected.mediaStoragePath || "",
      mainMediaFilter:safeClubMediaFilter(selected.mediaFilter),
      mainMediaTrimStart:selected.trimStart ?? null,
      mainMediaTrimEnd:selected.trimEnd ?? null,
      updatedAt:firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    await batch.commit();
    Object.assign(publicClubProfile, {mainMediaUrl:selected.mediaUrl || "", mainMediaType:selected.mediaType || "image"});
    setText("clubMediaEditorStatus", "Main profile media changed.");
    await loadClubMedia();
  }

  async function moveClubGalleryMedia(id, direction) {
    const gallery = clubMedia.filter(row => row.slotType === "gallery").sort((a,b) => clubMediaOrder(a) - clubMediaOrder(b));
    const index = gallery.findIndex(row => row.id === id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= gallery.length) return;
    [gallery[index], gallery[nextIndex]] = [gallery[nextIndex], gallery[index]];
    const batch = db.batch();
    gallery.forEach((row, order) => batch.set(db.collection("clubMedia").doc(row.id), {galleryOrder:order, updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true}));
    await batch.commit();
    await loadClubMedia();
  }

  async function saveClubMedia() {
    const status = byId("clubMediaEditorStatus");
    try {
      const placement = byId("clubMediaPlacement")?.value || "gallery";
      const files = Array.from(byId("clubMediaUnifiedFiles")?.files || []);
      if (clubMediaEditTargetId) {
        const item = clubMedia.find(row => row.id === clubMediaEditTargetId);
        if (!item) throw new Error("The media item being edited no longer exists.");
        if (files.length > 1) throw new Error("Choose only one replacement file while editing an existing item.");
        const originalDuration = files[0] ? await readClubVideoDuration(files[0]) : item.originalDuration || null;
        const kind = files[0] ? mediaKind(files[0]) : item.mediaType || "image";
        const metadata = clubMediaMetadata(kind, originalDuration);
        const upload = files[0] ? await uploadUnifiedClubMediaFile(files[0], item.slotType) : {};
        const payload = {...metadata, ...upload};
        await db.collection("clubMedia").doc(item.id).set(payload, {merge:true});
        if (item.slotType === "main") await db.collection("clubLocations").doc(locationId).set({
          mainMediaUrl:upload.mediaUrl || item.mediaUrl || "", mainMediaType:kind,
          mainMediaStoragePath:upload.mediaStoragePath || item.mediaStoragePath || "",
          mainMediaFilter:payload.mediaFilter, mainMediaTrimStart:payload.trimStart, mainMediaTrimEnd:payload.trimEnd,
          updatedAt:firebase.firestore.FieldValue.serverTimestamp()
        }, {merge:true});
        if (item.slotType === "logo") await db.collection("clubLocations").doc(locationId).set({logoUrl:upload.mediaUrl || item.mediaUrl || "", logoStoragePath:upload.mediaStoragePath || item.mediaStoragePath || "", updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
        if (upload.mediaStoragePath && item.mediaStoragePath !== upload.mediaStoragePath) await removeStoredClubMedia(item.mediaStoragePath);
        resetClubMediaEditor("Media changes saved.");
        await loadClubPublicProfile();
        await loadClubMedia();
        return;
      }
      if (!files.length) throw new Error("Choose at least one photo or video.");
      if ((placement === "logo" || placement === "main") && files.length !== 1) throw new Error(`${placement === "logo" ? "Club logo" : "Main media"} accepts one file at a time.`);
      const newKinds = files.map(mediaKind);
      if (placement === "logo" && newKinds.some(kind => kind !== "image")) throw new Error("Club logo accepts images only.");
      if (placement === "gallery") {
        const existingImages = clubMedia.filter(row => row.slotType === "gallery" && row.mediaType === "image").length;
        const existingVideos = clubMedia.filter(row => row.slotType === "gallery" && row.mediaType === "video").length;
        if (existingImages + newKinds.filter(kind => kind === "image").length > 5) throw new Error("Public gallery allows up to 5 images.");
        if (existingVideos + newKinds.filter(kind => kind === "video").length > 5) throw new Error("Public gallery allows up to 5 videos.");
      }
      const baseOrder = Math.max(-1, ...clubMedia.filter(row => row.slotType === "gallery").map(clubMediaOrder)) + 1;
      for (let index = 0; index < files.length; index += 1) {
        const originalDuration = await readClubVideoDuration(files[index]);
        const metadata = clubMediaMetadata(mediaKind(files[index]), originalDuration);
        const upload = await uploadUnifiedClubMediaFile(files[index], placement);
        const payload = {
          clubLocationId:locationId,
          locationName:publicClubProfile.locationName || loc.locationName || locationId,
          slotType:placement,
          ...upload,
          ...metadata,
          galleryOrder:placement === "gallery" ? baseOrder + index : null,
          uploadedByUid:auth.currentUser?.uid || "",
          uploadedByEmail:safeUser(auth.currentUser),
          uploadedAt:firebase.firestore.FieldValue.serverTimestamp()
        };
        const existing = clubMedia.find(row => row.slotType === placement);
        const id = placement === "gallery" ? `${locationId}_${Date.now()}_${index}` : (existing?.id || `${locationId}_${placement}`);
        await db.collection("clubMedia").doc(id).set(payload, {merge:placement !== "gallery"});
        if (existing && placement !== "gallery" && existing.mediaStoragePath !== upload.mediaStoragePath) await removeStoredClubMedia(existing.mediaStoragePath);
        if (placement === "main") await db.collection("clubLocations").doc(locationId).set({mainMediaUrl:upload.mediaUrl, mainMediaType:upload.mediaType, mainMediaStoragePath:upload.mediaStoragePath, mainMediaFilter:payload.mediaFilter, mainMediaTrimStart:payload.trimStart, mainMediaTrimEnd:payload.trimEnd, updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
        if (placement === "logo") await db.collection("clubLocations").doc(locationId).set({logoUrl:upload.mediaUrl, logoStoragePath:upload.mediaStoragePath, updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
      }
      resetClubMediaEditor(`${files.length} media item${files.length === 1 ? "" : "s"} saved.`);
      await loadClubPublicProfile();
      await loadClubMedia();
    } catch (error) {
      if (status) status.textContent = `Media save failed: ${error.message || error}`;
    }
  }

  function clubMediaPreview(item = {}) {
    const cls = `club-media-filter-${safeClubMediaFilter(item.mediaFilter)}`;
    if (item.mediaType === "video") return `<video class="club-media-manager-preview ${cls}" src="${esc(item.mediaUrl || "")}" controls muted playsinline data-club-trim-start="${esc(item.trimStart ?? 0)}" data-club-trim-end="${esc(item.trimEnd ?? 15)}"></video>`;
    return `<img class="club-media-manager-preview ${cls}" src="${esc(item.mediaUrl || "")}" alt="${esc(item.title || "Club media")}"/>`;
  }

  function enforceClubMediaPreviewTrims() {
    document.querySelectorAll("#clubMediaReport video[data-club-trim-end], #clubMediaInputPreview video[data-club-trim-end]").forEach(video => {
      const start = Math.max(0, Number(video.dataset.clubTrimStart || 0));
      const end = Math.max(start + .1, Number(video.dataset.clubTrimEnd || start + 15));
      video.addEventListener("loadedmetadata", () => { try { video.currentTime = Math.min(start, Math.max(0, video.duration - .05)); } catch (error) {} });
      video.addEventListener("timeupdate", () => { if (video.currentTime >= end) { video.pause(); try { video.currentTime = start; } catch (error) {} } });
    });
  }

  function renderClubMedia() {
    const wrap = byId("clubMediaReport");
    if (!wrap) return;
    const main = clubMedia.find(x => x.slotType === "main");
    const logo = clubMedia.find(x => x.slotType === "logo");
    const gallery = clubMedia.filter(x => x.slotType === "gallery").sort((a,b) => clubMediaOrder(a) - clubMediaOrder(b));
    const images = gallery.filter(x => x.mediaType === "image");
    const videos = gallery.filter(x => x.mediaType === "video");
    const rows = [logo, main, ...gallery].filter(Boolean);
    wrap.innerHTML = `
      ${simpleRows([
        ["Club logo", logo || publicClubProfile.logoUrl ? "Published" : "Not uploaded"],
        ["Main media", main || publicClubProfile.mainMediaUrl ? `${main?.mediaType || publicClubProfile.mainMediaType || "image"} published` : "Not uploaded"],
        ["Public images", `${images.length}/5`],
        ["Public videos", `${videos.length}/5`],
        ["Video clip policy", "Trimmed playback window: up to 15 seconds"]
      ])}
      ${!logo && publicClubProfile.logoUrl ? `<div class="queue-item club-media-manager-row"><img class="club-media-manager-preview" src="${esc(publicClubProfile.logoUrl)}" alt="Current club logo"/><div><strong>Current Club Logo</strong><p>Legacy logo record</p><div class="queue-actions"><button type="button" data-club-replace-legacy="logo">Replace</button><button type="button" data-club-delete-legacy="logo">Delete</button></div></div></div>` : ""}
      ${!main && publicClubProfile.mainMediaUrl ? `<div class="queue-item club-media-manager-row">${clubMediaPreview({mediaUrl:publicClubProfile.mainMediaUrl,mediaType:publicClubProfile.mainMediaType,mediaFilter:publicClubProfile.mainMediaFilter,trimStart:publicClubProfile.mainMediaTrimStart,trimEnd:publicClubProfile.mainMediaTrimEnd,title:"Current main media"})}<div><strong>Current Main Media</strong><p>Legacy main-media record</p><div class="queue-actions"><button type="button" data-club-replace-legacy="main">Replace</button><button type="button" data-club-delete-legacy="main">Delete</button></div></div></div>` : ""}
      ${rows.map((item, index) => `<div class="queue-item club-media-manager-row">
        ${clubMediaPreview(item)}
        <div><strong>${esc(item.title || item.mediaFileName || item.slotType)}</strong>
        <p>${esc(item.slotType)} • ${esc(item.mediaType)} • filter: ${esc(safeClubMediaFilter(item.mediaFilter))}${item.mediaType === "video" ? ` • ${esc(item.trimStart ?? 0)}s–${esc(item.trimEnd ?? 15)}s (${esc(item.trimmedDuration ?? 15)}s max clip)` : ""}</p>
        <small>DJs: ${esc((item.relatedDjs || []).join(", ") || "-")} | Promoters: ${esc((item.relatedPromoters || []).join(", ") || "-")}</small>
        <div class="queue-actions"><button type="button" data-club-media-edit="${esc(item.id)}">Edit / Replace</button>${item.slotType === "gallery" ? `<button type="button" data-club-media-main="${esc(item.id)}">Set as Main</button><button type="button" data-club-media-up="${esc(item.id)}" ${index === (logo ? 1 : 0) + (main ? 1 : 0) ? "disabled" : ""}>Move Up</button><button type="button" data-club-media-down="${esc(item.id)}">Move Down</button>` : ""}<button type="button" data-club-media-delete="${esc(item.id)}">Delete</button></div></div>
      </div>`).join("") || '<p class="sub">No managed club media has been added yet.</p>'}`;
    wrap.querySelectorAll("[data-club-media-edit]").forEach(button => button.addEventListener("click", () => editClubMediaItem(button.dataset.clubMediaEdit)));
    wrap.querySelectorAll("[data-club-media-delete]").forEach(button => button.addEventListener("click", () => deleteClubMediaItem(button.dataset.clubMediaDelete)));
    wrap.querySelectorAll("[data-club-media-main]").forEach(button => button.addEventListener("click", () => setClubMediaAsMain(button.dataset.clubMediaMain)));
    wrap.querySelectorAll("[data-club-media-up]").forEach(button => button.addEventListener("click", () => moveClubGalleryMedia(button.dataset.clubMediaUp, -1)));
    wrap.querySelectorAll("[data-club-media-down]").forEach(button => button.addEventListener("click", () => moveClubGalleryMedia(button.dataset.clubMediaDown, 1)));
    wrap.querySelectorAll("[data-club-replace-legacy]").forEach(button => button.addEventListener("click", () => {
      if (byId("clubMediaPlacement")) byId("clubMediaPlacement").value = button.dataset.clubReplaceLegacy;
      setText("clubMediaEditorStatus", `Choose one new ${button.dataset.clubReplaceLegacy === "logo" ? "image" : "photo or video"} above, then click Add Media to replace the current ${button.dataset.clubReplaceLegacy}.`);
      updateClubMediaTrimVisibility();
      byId("clubMediaUnifiedFiles")?.focus?.();
    }));
    wrap.querySelectorAll("[data-club-delete-legacy]").forEach(button => button.addEventListener("click", async () => {
      if (!window.confirm(`Delete the current club ${button.dataset.clubDeleteLegacy}?`)) return;
      await clearClubLocationMedia(button.dataset.clubDeleteLegacy);
      await loadClubPublicProfile();
      await loadClubMedia();
    }));
    enforceClubMediaPreviewTrims();
  }

  async function loadClubMedia() {
    clubMedia = (await getCollectionSafe("clubMedia", 200)).filter(x => x.clubLocationId === locationId);
    renderClubMedia();
  }

  function normalizeSearchText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function contextualTextMatch(query, value) {
    const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    const haystack = normalizeSearchText(value);
    return !tokens.length || tokens.every(token => haystack.includes(token));
  }

  function approvedRoles(profile = {}) {
    const raw = [
      profile.memberLevel,
      profile.role,
      profile.approvedRole,
      ...(Array.isArray(profile.approvedRoles) ? profile.approvedRoles : []),
      ...(Array.isArray(profile.roles) ? profile.roles : [])
    ].filter(Boolean).map(x => String(x).toLowerCase());
    const roles = new Set();
    raw.forEach(x => {
      if (x.includes("club")) roles.add("Club Admin");
      if (x.includes("promoter")) roles.add("Promoter");
      if (x.includes("dj")) roles.add("DJ");
      if (x.includes("waiter") || x.includes("waitress") || x.includes("bottle") || x.includes("hospitality")) roles.add("Waiter / Waitress / Bottle Girl");
      if (x.includes("bus") || x.includes("security") || x.includes("busboy")) roles.add("Bus Boys or Security");
      if (x.includes("venue manager") || x.includes("venuemanager")) roles.add("Venue Manager");
      if (x.includes("bartender") || x.includes("barman")) roles.add("Bartender / Barman");
      if (/videographer|camera operator|cameraman|camera man|photographer|cinematographer/.test(x)) roles.add("Videographer / Camera Operator");
    });
    return Array.from(roles);
  }

  function promoterCompanyLabel(profile = {}) {
    return profile.promoterCompany || profile.promotionCompany || profile.companyName || profile.company || (profile.independentPromoter ? "Independent promoter" : "");
  }

  function profileLocationText(profile = {}) {
    return [
      profile.clubLocationId,
      profile.pendingClubLocationId,
      profile.requestedClubLocationId,
      ...(Array.isArray(profile.clubLocationIds) ? profile.clubLocationIds : []),
      ...(Array.isArray(profile.approvedLocations) ? profile.approvedLocations : []),
      ...(Array.isArray(profile.affiliatedClubLocationIds) ? profile.affiliatedClubLocationIds : []),
      ...(Array.isArray(profile.requestedClubLocationIds) ? profile.requestedClubLocationIds : [])
    ].filter(Boolean).join(" ");
  }

  function hasPendingWorkerRequest(profile = {}) {
    const requested = [
      profile.pendingClubLocationId,
      profile.requestedClubLocationId,
      ...(Array.isArray(profile.requestedClubLocationIds) ? profile.requestedClubLocationIds : [])
    ].filter(Boolean);
    const nested = Array.isArray(profile.clubJoinRequests)
      ? profile.clubJoinRequests.some(item => item?.clubLocationId === locationId && String(item?.status || "pending").toLowerCase() === "pending")
      : false;
    return requested.includes(locationId) || nested;
  }

  function employeeText(key, params = {}, fallback = "") {
    const fullKey = `employees.${key}`;
    const value = window.FLOQRI18n?.t ? window.FLOQRI18n.t(fullKey, params) : "";
    if (value && value !== fullKey) return value;
    return fallback.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? "");
  }

  function employeeClubName() {
    return publicClubProfile?.locationName || loc.locationName || locationId;
  }

  function employeeClubContext() {
    return {locationId, designations: adminDesignations, club: {...loc, ...publicClubProfile}};
  }

  function isLinkedToThisClub(profile = {}) {
    return !!window.FLOQREmployeeNetwork?.isLinkedToClub(profile, employeeClubContext());
  }

  function isThisClubAdmin(profile = {}) {
    const club = employeeClubContext().club;
    const uid = profile.uid || profile.id;
    const email = String(profile.email || "").toLowerCase();
    return !!((uid && (club.adminUids || []).includes(uid)) ||
      (email && (club.adminEmails || []).map(value => String(value).toLowerCase()).includes(email)));
  }

  function rolesAtThisClub(profile = {}) {
    const designation = window.FLOQREmployeeNetwork?.designationFor(profile.uid || profile.id, adminDesignations);
    const designated = designation ? approvedRoles({roles: designation.workerRoles, role: designation.roleElectionType}) : [];
    const roles = designated.length ? designated : approvedRoles(profile);
    return isThisClubAdmin(profile) && !roles.includes("Club Admin") ? ["Club Admin", ...roles] : roles;
  }

  function clubRoster() {
    return adminUsers.filter(isLinkedToThisClub).filter(profile => rolesAtThisClub(profile).length);
  }

  // Design notes: .cursor/rules/design-notes-staff-marketing-consent.mdc
  function staffConsentLabel(uid) {
    const api = window.FLOQRStaffMarketingConsent;
    if (!api || !uid) return "";
    const profile = adminUsers.find(x => (x.uid || x.id) === uid) || {};
    const designation = window.FLOQREmployeeNetwork?.designationFor(uid, adminDesignations) || null;
    return api.adminLabel(profile, designation);
  }

  function staffConsentState(uid) {
    const api = window.FLOQRStaffMarketingConsent;
    if (!api || !uid) return "none";
    const profile = adminUsers.find(x => (x.uid || x.id) === uid) || {};
    return api.statusOf(profile, window.FLOQREmployeeNetwork?.designationFor(uid, adminDesignations) || null).state;
  }

  function employeeSearchText(profile = {}) {
    return [
      profile.displayName, profile.fullName, profile.username, profile.email, profile.city, profile.country,
      promoterCompanyLabel(profile), rolesAtThisClub(profile).join(" "), profileLocationText(profile)
    ].join(" ");
  }

  function designationId(uid) {
    return `${locationId}_${uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  function isCsrRow(designation = {}) {
    return !!window.FLOQREmployeeNetwork?.isCsrDesignation(designation);
  }

  function isDesignatedCSR(uid) {
    return adminDesignations.some(x => (x.workerUid || x.uid) === uid && isCsrRow(x));
  }

  async function setCSR(profile, enabled) {
    if (!profile.uid && !profile.id) return;
    const uid = profile.uid || profile.id;
    const payload = {
      clubLocationId: locationId,
      clubLocationName: loc.locationName || locationId,
      workerUid: uid,
      workerEmail: profile.email || "",
      workerName: profile.displayName || profile.fullName || profile.username || profile.email || "Club worker",
      workerUsername: profile.username || "",
      workerRoles: approvedRoles(profile),
      isCSR: !!enabled,
      designationType: "customer_service_representative",
      updatedByUid: auth.currentUser?.uid || "",
      updatedByEmail: safeUser(auth.currentUser),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    await db.collection("clubEmployeeDesignations").doc(designationId(uid)).set(payload, {merge:true});
    try {
      await db.collection("users").doc(uid).set({
        designatedCSRLocations: enabled ? firebase.firestore.FieldValue.arrayUnion(locationId) : firebase.firestore.FieldValue.arrayRemove(locationId),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    } catch(e) {
      console.warn("CSR designation saved, but user profile mirror was not updated:", e.message);
    }
    setText("adminStatus", enabled ? "CSR designation saved." : "CSR designation removed.");
    await loadEmployeeDesignations();
  }

  function electionProfile(uid) {
    return uid ? adminUsers.find(profile => (profile.uid || profile.id) === uid) || null : null;
  }

  function electionName(profile = {}) {
    return profile.displayName || profile.fullName || profile.username || profile.email || "Patron";
  }

  function renderElectionMatches() {
    const wrap = byId("roleElectionMatches");
    const electBtn = byId("electClubRoleBtn");
    const selected = electionProfile(selectedElectionUid);
    if (electBtn) electBtn.disabled = !selected;
    if (!wrap) return;
    if (selected) {
      wrap.innerHTML = `<div class="queue-item employee-row role-election-selected">
        <div>
          <strong>${esc(employeeText("electSelected", {name: electionName(selected)}, "Selected: {name}"))}</strong>
          <p>${esc(selected.username ? `@${selected.username}` : selected.email || "")}</p>
        </div>
        <button type="button" data-election-clear>${esc(employeeText("electClear", {}, "Clear"))}</button>
      </div>`;
      wrap.querySelector("[data-election-clear]")?.addEventListener("click", () => selectElectionCandidate(""));
      return;
    }
    const query = byId("roleElectionSearch")?.value || "";
    if (!query.trim()) {
      wrap.innerHTML = "";
      return;
    }
    const candidates = window.FLOQREmployeeNetwork?.electionCandidates(adminUsers, query, {...employeeClubContext(), limit: 8}) || [];
    if (!candidates.length) {
      const tooShort = query.replace(/\s+/g, "").length < 2;
      wrap.innerHTML = `<p class="sub">${esc(tooShort
        ? employeeText("electTypeMore", {}, "Type at least 2 letters to find a patron.")
        : employeeText("electNoMatch", {}, "No patron matched. The person needs a FLOQR patron account first."))}</p>`;
      return;
    }
    wrap.innerHTML = candidates.map(candidate => `<div class="queue-item employee-row">
      <div>
        <strong>${esc(candidate.name)}</strong>
        <p>${esc(candidate.handle)}</p>
        ${candidate.linked ? `<small>${esc(employeeText("alreadyHere", {}, "Already linked to this club"))}</small>` : ""}
      </div>
      <button type="button" data-election-uid="${esc(candidate.uid)}">${esc(employeeText("electPick", {}, "Select"))}</button>
    </div>`).join("");
    wrap.querySelectorAll("[data-election-uid]").forEach(btn => btn.addEventListener("click", () => selectElectionCandidate(btn.dataset.electionUid)));
  }

  function selectElectionCandidate(uid) {
    selectedElectionUid = uid || "";
    const input = byId("roleElectionSearch");
    const profile = electionProfile(selectedElectionUid);
    if (input) input.value = profile ? electionName(profile) : "";
    renderElectionMatches();
  }

  async function electClubRole() {
    const role = byId("roleElectionRole")?.value || "Club Admin";
    const match = electionProfile(selectedElectionUid);
    if (!match) {
      setText("adminStatus", employeeText("electChooseFirst", {}, "Pick a patron from the list first."));
      renderElectionMatches();
      return;
    }
    const club = employeeClubName();
    const confirmName = electionName(match);
    if (!window.confirm(employeeText("electConfirm", {name: confirmName, role, club}, "Elect {name} as {role} for {club}?"))) {
      setText("adminStatus", employeeText("electCancelled", {}, "Election cancelled. Nothing was saved."));
      return;
    }
    const uid = match.uid || match.id;
    const payload = {
      clubLocationId: locationId,
      clubLocationName: loc.locationName || locationId,
      workerUid: uid,
      workerEmail: match.email || "",
      workerName: match.displayName || match.fullName || match.username || match.email || "Club worker",
      workerUsername: match.username || "",
      workerRoles: firebase.firestore.FieldValue.arrayUnion(role),
      roleElectionType: role,
      promoterCompany: byId("roleElectionCompany")?.value.trim() || "",
      independentPromoter: !!byId("roleElectionIndependentPromoter")?.checked,
      electedByUid: auth.currentUser?.uid || "",
      electedByEmail: safeUser(auth.currentUser),
      status: "elected",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    try {
      await db.collection("clubEmployeeDesignations").doc(designationId(uid)).set(payload, {merge:true});
    } catch (e) {
      setText("adminStatus", employeeText("electFailed", {}, "The role could not be saved. Check your Club Admin access and try again."));
      console.warn("Role election failed:", e.message);
      return;
    }
    try {
      await db.collection("users").doc(uid).set({
        approvedRoles: firebase.firestore.FieldValue.arrayUnion(role),
        approvedLocations: firebase.firestore.FieldValue.arrayUnion(locationId),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, {merge:true});
    } catch (e) {
      console.warn("Role election saved, but user profile mirror was not updated:", e.message);
    }
    setText("adminStatus", employeeText("electDone", {name: confirmName, role, club}, "{name} elected as {role} for {club}."));
    selectElectionCandidate("");
    await loadEmployeeDesignations();
  }

  function renderEmployeeDesignations() {
    const candidateWrap = byId("employeeCandidates");
    const csrWrap = byId("csrList");
    if (!candidateWrap || !csrWrap) return;
    const query = byId("employeeSearch")?.value || "";
    const roster = clubRoster();
    const workers = roster
      .filter(profile => contextualTextMatch(query, employeeSearchText(profile)))
      .slice(0, 40);
    setText("employeeRosterHint", employeeText("rosterHint", {club: employeeClubName()}, "Only people linked to {club} are listed: elected or approved here, club admins, and staff affiliated with this club."));
    candidateWrap.innerHTML = workers.length ? workers.map(profile => {
      const uid = profile.uid || profile.id;
      const checked = isDesignatedCSR(uid);
      const roles = rolesAtThisClub(profile);
      const canBeCSR = roles.some(role => role.includes("Waiter"));
      const company = promoterCompanyLabel(profile);
      return `<div class="queue-item employee-row">
        <div>
          <strong>${esc(profile.displayName || profile.fullName || profile.username || profile.email || "Club worker")}</strong>
          <p>${esc(profile.username ? `@${profile.username}` : profile.email || "")}</p>
          <small>${esc(roles.join(", ") || "Approved worker")}${company ? ` - ${esc(company)}` : ""}</small>
          <small class="staff-consent-status" data-consent-state="${esc(staffConsentState(uid))}">${esc(staffConsentLabel(uid))}</small>
        </div>
        ${canBeCSR ? `<button type="button" data-uid="${esc(uid)}" data-action="${checked ? "remove" : "add"}">${checked ? "Remove CSR" : "Designate CSR"}</button>` : `<span class="status-pill">${roles.includes("Promoter") ? "Promoter / affiliate" : roles[0] || "Worker"}</span>`}
      </div>`;
    }).join("") : `<p class='sub'>${esc(employeeText("rosterEmpty", {}, "No workers or affiliates linked to this club matched this search."))}</p>`;
    candidateWrap.querySelectorAll("button[data-uid]").forEach(btn => {
      const profile = workers.find(x => (x.uid || x.id) === btn.dataset.uid);
      btn.addEventListener("click", () => setCSR(profile, btn.dataset.action === "add"));
    });

    const roleCounts = new Map();
    roster.forEach(profile => {
      rolesAtThisClub(profile).forEach(role => roleCounts.set(role, (roleCounts.get(role) || 0) + 1));
    });
    byId("workerSummaryReport").innerHTML = simpleRows([
      ["Club admins", roleCounts.get("Club Admin") || 0],
      ["DJs / visiting DJs", roleCounts.get("DJ") || 0],
      ["Promoters / companies", roleCounts.get("Promoter") || 0],
      ["Waiters / waitresses / bottle girls", roleCounts.get("Waiter / Waitress / Bottle Girl") || 0],
      ["Videographers / camera operators", roleCounts.get("Videographer / Camera Operator") || 0],
      ["Designated CSRs", adminDesignations.filter(isCsrRow).length]
    ]);
    byId("workerRoleReport").innerHTML = workers.length ? workers.slice(0, 12).map(profile => {
      const company = promoterCompanyLabel(profile);
      return `<div class="queue-item">
        <strong>${esc(profile.displayName || profile.fullName || profile.username || profile.email || "Worker")}</strong>
        <p>${esc(rolesAtThisClub(profile).join(", ") || "Role not labeled")}</p>
        ${company ? `<small>${esc(company)}</small>` : ""}
      </div>`;
    }).join("") : "<p class='sub'>Search or approve role members to populate role groups.</p>";

    pendingWorkerRows = window.FLOQREmployeeNetwork?.pendingRequests(workerAssociationRequests, workerRoleLabel) || [];
    byId("pendingWorkerRequests").innerHTML = pendingWorkerRows.length ? pendingWorkerRows.map(row => {
      const request = row.request;
      return `<div class="queue-item">
      <strong>${esc(request.publicName || request.displayName || request.email || "Worker request")}</strong>
      <p>${esc(row.role)}</p>
      <small>${esc(request.email || "")}</small>
      <div class="queue-actions"><button type="button" data-worker-request="${esc(row.id)}" data-worker-status="approved">${esc(employeeText("approve", {}, "Approve"))}</button><button type="button" data-worker-request="${esc(row.id)}" data-worker-status="rejected">${esc(employeeText("reject", {}, "Reject"))}</button></div>
    </div>`;
    }).join("") : `<p class='sub'>${esc(employeeText("pendingEmpty", {}, "No pending worker requests for this club location yet."))}</p>`;
    byId("pendingWorkerRequests").querySelectorAll("[data-worker-request]").forEach(button => button.addEventListener("click", () => setWorkerAssociationRequest(button.dataset.workerRequest, button.dataset.workerStatus)));

    const active = adminDesignations.filter(isCsrRow);
    csrWrap.innerHTML = active.length ? active.map(item => `<div class="queue-item employee-row">
      <div>
        <strong>${esc(item.workerName || item.workerEmail || "CSR")}</strong>
        <p>${esc(item.workerUsername ? `@${item.workerUsername}` : item.workerEmail || "")}</p>
        <small>${esc(item.clubLocationName || locationId)}</small>
      </div>
      <button type="button" data-uid="${esc(item.workerUid)}">Remove CSR</button>
    </div>`).join("") : "<p class='sub'>No customer service representative designated for this location yet.</p>";
    csrWrap.querySelectorAll("button[data-uid]").forEach(btn => {
      const profile = adminUsers.find(x => (x.uid || x.id) === btn.dataset.uid) || {uid:btn.dataset.uid};
      btn.addEventListener("click", () => setCSR(profile, false));
    });
  }

  async function loadEmployeeDesignations() {
    const [users, designations, requests] = await Promise.all([
      window.FLOQRPeople?.listSafe("club", {clubLocationId:locationId}) || [],
      queryCollectionWhere("clubEmployeeDesignations", "clubLocationId", locationId, 500),
      queryCollectionWhere("workerAssociationRequests", "clubLocationId", locationId, 200)
    ]);
    adminUsers = users;
    adminDesignations = designations.filter(x => x.clubLocationId === locationId);
    workerAssociationRequests = requests;
    const teamOptions = byId("guestSupportingTeamOptions");
    if (teamOptions) teamOptions.innerHTML = adminDesignations.filter(item => String(item.status || "approved") === "approved").map(item => {
      const name = item.workerName || item.workerUsername || item.workerEmail || "Approved team member";
      const role = item.roleElectionType || (item.workerRoles || [])[0] || "Club worker";
      return `<option value="${esc(name)}">${esc(role)}</option>`;
    }).join("");
    renderEmployeeDesignations();
    renderElectionMatches();
    renderFeaturedStaffPicker();
  }

  function featuredStaffText(key, params = {}, fallback = "") {
    const fullKey = `featuredStaff.${key}`;
    const value = window.FLOQRI18n?.t ? window.FLOQRI18n.t(fullKey, params) : "";
    if (value && value !== fullKey) return value;
    return fallback.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? "");
  }

  function featuredStaffRows() {
    const api = window.FLOQRFeaturedStaff;
    const rows = api.buildRows({
      roster: clubRoster(),
      featured: publicClubProfile.featuredStaff || publicClubProfile.featuredServiceStaff || [],
      rolesOf: rolesAtThisClub
    });
    return api.applyDraft(rows, featuredStaffDraft);
  }

  function updateFeaturedStaffDraft(key, change) {
    featuredStaffDraft.set(key, {...(featuredStaffDraft.get(key) || {}), ...change});
  }

  function featuredStaffRowHtml(row) {
    const photos = row.photos.map(url => `<button type="button" class="featured-staff-photo${url === row.photoUrl ? " selected" : ""}" data-fs-photo="${esc(url)}" aria-pressed="${url === row.photoUrl}" title="${esc(featuredStaffText("photoOption", {}, "Use this photo"))}"><img src="${esc(url)}" alt="" loading="lazy"/></button>`).join("");
    const avatar = row.photoUrl
      ? `<img src="${esc(row.photoUrl)}" alt=""/>`
      : `<span>${esc(String(row.name || "?").slice(0, 1).toUpperCase())}</span>`;
    const subtitle = row.roles.length ? row.roles.join(", ") : featuredStaffText("notOnFloqr", {}, "Added by hand");
    return `<div class="featured-staff-row${row.checked ? " checked" : ""}" data-fs-key="${esc(row.key)}">
      <label class="featured-staff-pick">
        <input type="checkbox" data-fs-check ${row.checked ? "checked" : ""}/>
        <span class="featured-staff-avatar">${avatar}</span>
        <span class="featured-staff-name"><strong>${esc(row.name)}</strong><small>${esc(subtitle)}</small>${row.uid ? `<small class="staff-consent-status" data-consent-state="${esc(staffConsentState(row.uid))}">${esc(staffConsentLabel(row.uid))}</small>` : ""}</span>
      </label>
      <div class="featured-staff-details${row.checked ? "" : " hidden"}">
        <label>${esc(featuredStaffText("roleLabel", {}, "Role on the club page"))}<input data-fs-role value="${esc(row.role)}" maxlength="40"/></label>
        <div class="featured-staff-photo-label">${esc(featuredStaffText("photoLabel", {}, "Photo"))}</div>
        <div class="featured-staff-photos">
          ${photos || `<span class="sub small">${esc(featuredStaffText("noPhoto", {}, "No photos yet. Upload one."))}</span>`}
          <label class="buttonlike featured-staff-upload">${esc(featuredStaffText("upload", {}, "Upload from computer"))}<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-fs-upload hidden/></label>
        </div>
      </div>
    </div>`;
  }

  function renderFeaturedStaffPicker() {
    const wrap = byId("featuredStaffPicker");
    if (!wrap || !window.FLOQRFeaturedStaff) return;
    const rows = featuredStaffRows();
    const selected = rows.filter(row => row.checked).length;
    setText("featuredStaffCount", rows.length ? featuredStaffText("selected", {count: selected}, "{count} selected") : "");
    wrap.innerHTML = rows.length
      ? rows.map(featuredStaffRowHtml).join("")
      : `<p class="sub">${esc(featuredStaffText("empty", {}, "No staff yet. Approve or elect people in Employee / Worker Network, then tick who to feature here."))}</p>`;
    wrap.querySelectorAll("[data-fs-key]").forEach(rowEl => {
      const key = rowEl.dataset.fsKey;
      rowEl.querySelector("[data-fs-check]")?.addEventListener("change", event => {
        updateFeaturedStaffDraft(key, {checked: event.target.checked});
        renderFeaturedStaffPicker();
        setText("featuredStaffStatus", featuredStaffText("saveHint", {}, "Changes go live when you press Save Public Profile."));
      });
      rowEl.querySelector("[data-fs-role]")?.addEventListener("input", event => {
        updateFeaturedStaffDraft(key, {role: event.target.value});
      });
      rowEl.querySelectorAll("[data-fs-photo]").forEach(button => button.addEventListener("click", () => {
        updateFeaturedStaffDraft(key, {photoUrl: button.dataset.fsPhoto, photoStoragePath: ""});
        renderFeaturedStaffPicker();
      }));
      rowEl.querySelector("[data-fs-upload]")?.addEventListener("change", event => {
        const name = rowEl.querySelector(".featured-staff-name strong")?.textContent || "";
        uploadFeaturedStaffPhoto(key, name, event.target.files?.[0]);
      });
    });
    syncFeaturedStaffConsent(rows);
  }

  function featuredStaffPhotoSig(rows = featuredStaffRows()) {
    return window.FLOQRFeaturedStaff.photoSignature(window.FLOQRFeaturedStaff.toFeatured(rows));
  }

  function syncFeaturedStaffConsent(rows) {
    const box = byId("featuredStaffPhotoConsent");
    if (!box) return;
    if (!box.dataset.bound) {
      box.dataset.bound = "1";
      box.addEventListener("change", () => {
        featuredStaffConsentSig = box.checked ? featuredStaffPhotoSig() : "";
      });
    }
    const sig = featuredStaffPhotoSig(rows);
    box.checked = !!sig && sig === featuredStaffConsentSig;
    const stored = publicClubProfile.featuredStaffPhotoConsent;
    const date = stored?.confirmedAtIso ? new Date(stored.confirmedAtIso).toLocaleDateString() : "";
    setText("featuredStaffConsentRecord", stored && sig && stored.photoSignature === sig
      ? featuredStaffText("consentRecorded", {email: stored.confirmedByEmail || "", date}, "Consent confirmed by {email} on {date}.")
      : "");
  }

  function featuredStaffConsentPayload(featured) {
    const api = window.FLOQRFeaturedStaff;
    const sig = api.photoSignature(featured);
    if (!sig) return {};
    const stored = publicClubProfile.featuredStaffPhotoConsent;
    if (!api.needsPhotoConsent(featured, stored)) return {featuredStaffPhotoConsent: stored};
    if (!byId("featuredStaffPhotoConsent")?.checked || featuredStaffConsentSig !== sig) {
      throw new Error(featuredStaffText("consentRequired", {}, "Tick the photo consent box before publishing staff photos."));
    }
    return {
      featuredStaffPhotoConsent: {
        photoSignature: sig,
        photoCount: featured.filter(entry => entry.photoUrl).length,
        confirmedByUid: auth.currentUser?.uid || "",
        confirmedByEmail: safeUser(auth.currentUser),
        confirmedAtIso: new Date().toISOString()
      }
    };
  }

  // Design notes: .cursor/rules/design-notes-club-website-feed.mdc
  let websiteFeedConfigured = false;

  function websiteFeedText(key, params = {}, fallback = "") {
    const value = window.FLOQRI18n?.t?.(`websiteFeed.${key}`, params);
    return value && value !== `websiteFeed.${key}` ? value : fallback;
  }

  async function loadWebsiteFeedStatus() {
    if (!byId("websiteFeedStatus") || !locationId) return;
    try {
      const callable = firebase.app().functions("us-central1").httpsCallable("getVenueIngestEndpoints");
      const {data} = await callable({locationId});
      websiteFeedConfigured = !!data?.configured;
      setText("websiteFeedStatus", websiteFeedConfigured
        ? websiteFeedText("active", {prefix: data.secretPrefix || ""}, "Feed key active ({prefix}). Generate a new one to see the links again.")
        : websiteFeedText("none", {}, "No feed key yet."));
    } catch (error) {
      setText("websiteFeedStatus", websiteFeedText("statusFailed", {}, "Could not check the feed key. You may not have permission for this venue."));
    }
  }

  async function generateWebsiteFeed() {
    if (websiteFeedConfigured && !window.confirm(websiteFeedText("rotateWarning", {}, "Generating a new key turns off the old links, including the staff schedule links. Update your website afterwards."))) return;
    const button = byId("websiteFeedGenerateBtn");
    if (button) button.disabled = true;
    setText("websiteFeedStatus", websiteFeedText("generating", {}, "Generating…"));
    try {
      const callable = firebase.app().functions("us-central1").httpsCallable("rotateVenueIngestSecret");
      const {data} = await callable({locationId});
      const urls = data?.urls || {};
      if (!urls.clubIframe) throw new Error("Feed links missing. Functions may need a redeploy.");
      byId("websiteFeedIframe").value = data.clubIframeSnippet || `<iframe src="${urls.clubIframe}" loading="lazy" style="width:100%;min-height:640px;border:0"></iframe>`;
      byId("websiteFeedJson").value = urls.club || "";
      byId("websiteFeedRss").value = urls.eventsRss || "";
      byId("websiteFeedOutput").hidden = false;
      websiteFeedConfigured = true;
      setText("websiteFeedStatus", websiteFeedText("ready", {}, "New feed key ready. Copy the links below."));
    } catch (error) {
      setText("websiteFeedStatus", websiteFeedText("failed", {message: error.message || String(error)}, "Could not generate the feed: {message}"));
    } finally {
      if (button) button.disabled = false;
    }
  }

  async function copyWebsiteFeedIframe() {
    const value = byId("websiteFeedIframe")?.value || "";
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setText("websiteFeedStatus", websiteFeedText("copied", {}, "Iframe code copied."));
    } catch (error) {
      byId("websiteFeedIframe").select();
    }
  }

  async function uploadFeaturedStaffPhoto(key, name, file) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type || "")) {
      setText("featuredStaffStatus", featuredStaffText("notImage", {}, "Choose an image file (JPG, PNG, WebP or GIF)."));
      return;
    }
    if (!storage || file.size > 10 * 1024 * 1024) {
      setText("featuredStaffStatus", featuredStaffText("uploadFailed", {}, "The photo could not be uploaded. Try a JPG or PNG under 10 MB."));
      return;
    }
    setText("featuredStaffStatus", featuredStaffText("uploading", {}, "Uploading photo…"));
    try {
      const path = `clubMedia/${locationId}/featuredStaff/${Date.now()}-${cleanFileName(file.name)}`;
      const ref = storage.ref(path);
      await ref.put(file, {contentType: file.type});
      const url = await ref.getDownloadURL();
      const uploaded = [...(featuredStaffDraft.get(key)?.uploaded || []), url];
      updateFeaturedStaffDraft(key, {photoUrl: url, photoStoragePath: path, uploaded, checked: true});
      renderFeaturedStaffPicker();
      setText("featuredStaffStatus", featuredStaffText("uploaded", {name}, "Photo added for {name}. Save Public Profile to publish."));
    } catch (error) {
      console.warn("featured staff photo upload", error?.code || error?.message || error);
      setText("featuredStaffStatus", featuredStaffText("uploadFailed", {}, "The photo could not be uploaded. Try a JPG or PNG under 10 MB."));
    }
  }

  function workerRoleLabel(request = {}) {
    if (request.serviceSubtype) return request.serviceSubtype;
    const type = String(request.roleType || "").toLowerCase();
    if (type === "clubadmin") return "Club Admin";
    if (type === "dj") return "DJ";
    if (type === "promoter") return "Promoter";
    if (type === "bartender") return "Bartender / Barman";
    if (type === "mediacreator") return "Videographer / Camera Operator";
    if (type === "busboyorsecurity" || type === "busboy" || type === "security") return "Bus Boys or Security";
    if (type === "venuemanager") return "Venue Manager";
    return request.serviceSubtype || "Waiter / Waitress / Bottle Girl";
  }

  async function approveWorkerRequest(row, name) {
    const uid = row.uid;
    if (!uid) throw new Error("Worker request has no account id.");
    const role = row.role;
    await db.collection("clubEmployeeDesignations").doc(designationId(uid)).set({clubLocationId:locationId, clubLocationName:loc.locationName || locationId, workerUid:uid, workerEmail:row.request.email || "", workerName:name, workerRoles:firebase.firestore.FieldValue.arrayUnion(role), roleElectionType:role, ...(window.FLOQRStaffMarketingConsent?.designationStamp?.(row.request) || {}), status:"approved", approvedByUid:auth.currentUser?.uid || "", updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    // Firestore rules only let a patron update their own users doc; the designation row above is the club link.
    try {
      await db.collection("users").doc(uid).set({approvedRoles:firebase.firestore.FieldValue.arrayUnion(role), approvedLocations:firebase.firestore.FieldValue.arrayUnion(locationId), updatedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
    } catch (e) {
      console.warn("Worker approved, but user profile mirror was not updated:", e.message);
    }
    try {
      await db.collection("inboxNotifications").add({recipientUid:uid, createdByUid:firebase.auth().currentUser?.uid || "", type:"workerAssociation", title:"Club association approved", body:`${employeeClubName()} approved your ${role} association.`, clubLocationId:locationId, read:false, createdAt:firebase.firestore.FieldValue.serverTimestamp()});
    } catch (e) {
      console.warn("Worker approved, but the Inbox notice was not sent:", e.message);
    }
  }

  async function setWorkerAssociationRequest(requestId, status) {
    const row = pendingWorkerRows.find(item => item.id === requestId);
    if (!row) return;
    const name = row.request.publicName || row.request.displayName || row.request.email || "Club worker";
    const buttons = Array.from(byId("pendingWorkerRequests")?.querySelectorAll("[data-worker-request]") || [])
      .filter(button => button.dataset.workerRequest === requestId);
    buttons.forEach(button => { button.disabled = true; });
    setText("pendingWorkerStatus", employeeText("saving", {}, "Saving…"));
    try {
      if (status === "approved") await approveWorkerRequest(row, name);
      await db.collection("workerAssociationRequests").doc(row.id).set({status, reviewedByUid:auth.currentUser?.uid || "", reviewedAt:firebase.firestore.FieldValue.serverTimestamp()}, {merge:true});
      const message = status === "approved"
        ? employeeText("requestApproved", {name, role: row.role}, "{name} approved as {role}.")
        : employeeText("requestRejected", {name}, "{name}'s request was rejected.");
      setText("adminStatus", message);
      await loadEmployeeDesignations();
      setText("pendingWorkerStatus", message);
    } catch (e) {
      console.warn("Worker association update failed:", e);
      buttons.forEach(button => { button.disabled = false; });
      setText("pendingWorkerStatus", employeeText("requestFailed", {}, "The request could not be updated. Refresh and try again."));
    }
  }

  function guestCampaignPayload() {
    return {
      clubLocationId: locationId,
      locationName: publicClubProfile.locationName || loc.locationName || locationId,
      campaignName: byId("guestCampaignName")?.value.trim() || "",
      eventType: byId("guestCampaignType")?.value || "Free Admission",
      eventDate: byId("guestCampaignDate")?.value || "",
      capacity: Number(byId("guestCampaignCapacity")?.value || 0),
      promoterName: byId("guestCampaignPromoter")?.value.trim() || "",
      actionUrl: byId("guestCampaignUrl")?.value.trim() || "",
      description: byId("guestCampaignDescription")?.value.trim() || "",
      theme:byId("guestCampaignTheme")?.value || "midnight",
      mainImageUrl:byId("guestCampaignImage")?.value.trim() || "",
      supportingTeam:splitCSV(byId("guestCampaignSupportingTeam")?.value || ""),
      audienceMode:byId("guestCampaignAudience")?.value || "followers",
      targetUserCount:Number(byId("guestCampaignTargetCount")?.value || 0),
      status: "enabled",
      active: true,
      eligibleMembers: "floqr-patrons-only",
      createdByUid: firebase.auth().currentUser?.uid || "",
      createdByEmail: safeUser(auth.currentUser),
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
  }

  async function createGuestCampaign() {
    try {
      const active = guestListCampaigns.filter(x => x.active !== false && x.status !== "archived");
      if (active.length >= 6) throw new Error("This club already has 6 active guest list campaigns. Disable or archive one first.");
      const payload = guestCampaignPayload();
      if (!payload.campaignName) throw new Error("Campaign name is required.");
      const designation = adminDesignations.find(item => (item.workerUid || item.uid) === auth.currentUser?.uid);
      if (designation && !String(designation.roleElectionType || "").toLowerCase().includes("club admin")) {
        const policySnap = await db.collection("clubRolePolicies").doc(locationId).get().catch(() => null);
        const policy = policySnap?.exists ? policySnap.data()?.roles?.[designation.roleElectionType] || {} : {};
        if (designation.requireApproval !== false && policy.requireApproval !== false) {
          await db.collection("clubRoleActivity").add({clubLocationId:locationId, actionType:"guestListCampaign", payload, submittedByUid:auth.currentUser.uid, submittedByRole:designation.roleElectionType || "Club worker", status:"pendingApproval", createdAt:firebase.firestore.FieldValue.serverTimestamp()});
          setText("adminStatus", "Guest list campaign submitted for Club Admin approval.");
          return;
        }
      }
      if (payload.audienceMode === "targetedFloqr") {
        if (payload.targetUserCount < 1) throw new Error("Enter the number of targeted FloqR patrons.");
        const checkoutCampaign = {...payload, createdAt:new Date().toISOString(), updatedAt:new Date().toISOString()};
        await window.FLOQRPayments.startCheckout({orderType:"targetedGuestList", payload:{clubLocationId:locationId, campaign:checkoutCampaign, targetUserCount:payload.targetUserCount}, status:message => setText("adminStatus", message)});
        return;
      }
      const campaignRef = await db.collection("guestListCampaigns").add(payload);
      const result = await window.FLOQRPayments.publishFollowerCampaign({entityId:locationId, campaign:{title:payload.campaignName, body:payload.description || `${payload.eventType}${payload.eventDate ? ` on ${payload.eventDate}` : ""}`, link: window.FLOQRNav?.adminLink("./guest-list.html", { campaign: campaignRef.id }) || `./guest-list.html?location=${encodeURIComponent(locationId)}&campaign=${encodeURIComponent(campaignRef.id)}&from=admin`, campaignType:"guestList", sourceCampaignId:campaignRef.id}, status:message => setText("adminStatus", message)});
      await campaignRef.set({publishedAt:firebase.firestore.FieldValue.serverTimestamp(), deliveredCount:result.deliveredCount || 0}, {merge:true});
      setText("adminStatus", `Guest list campaign submitted to ${result.deliveredCount || 0} club follower(s).`);
      await loadGuestListCampaigns();
    } catch (e) {
      setText("adminStatus", `Guest list campaign failed: ${e.message || e}`);
    }
  }

  async function setGuestCampaignState(id, status) {
    const active = status === "enabled";
    await db.collection("guestListCampaigns").doc(id).set({
      status,
      active,
      archived: status === "archived",
      updatedByUid: auth.currentUser?.uid || "",
      updatedByEmail: safeUser(auth.currentUser),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:true});
    setText("adminStatus", `Guest list campaign ${status}.`);
    await loadGuestListCampaigns();
  }

  function renderGuestListCampaigns() {
    const wrap = byId("guestCampaignReport");
    if (!wrap) return;
    const active = guestListCampaigns.filter(x => x.status !== "archived");
    wrap.innerHTML = `
      ${simpleRows([
        ["Active / disabled campaigns", `${active.length}/6`],
        ["Archived reusable campaigns", guestListCampaigns.filter(x => x.status === "archived").length],
        ["Patron eligibility", "Only FLOQR Patrons can join"]
      ])}
      ${guestListCampaigns.map(item => `<div class="queue-item">
        <div class="message-envelope-head">
          <strong>${esc(item.campaignName || "Guest list campaign")}</strong>
          <span>${esc(item.status || "enabled")}</span>
        </div>
        <p>${esc(item.eventType || "")}${item.eventDate ? ` - ${esc(item.eventDate)}` : ""}</p>
        <small>${esc(item.description || "")}</small>
        <div class="queue-actions">
          <button type="button" data-id="${esc(item.id)}" data-status="enabled">Enable</button>
          <button type="button" data-id="${esc(item.id)}" data-status="disabled">Disable</button>
          <button type="button" data-id="${esc(item.id)}" data-status="archived">Archive</button>
        </div>
      </div>`).join("")}`;
    wrap.querySelectorAll("button[data-id][data-status]").forEach(btn => {
      btn.addEventListener("click", () => setGuestCampaignState(btn.dataset.id, btn.dataset.status));
    });
  }

  async function loadGuestListCampaigns() {
    guestListCampaigns = (await getCollectionSafe("guestListCampaigns", 300))
      .filter(x => x.clubLocationId === locationId)
      .sort((a,b) => String(b.createdAt?.seconds || "").localeCompare(String(a.createdAt?.seconds || "")));
    renderGuestListCampaigns();
  }

  function renderQueue() {
    const queueList = byId("queueList");
    queueList.innerHTML = "<p class='sub'>Loading pending ShoutOuts...</p>";

    db.collection("shoutouts")
      .where("clubLocationId","==",locationId)
      .where("status","==","pending")
      .onSnapshot(snapshot => {
        queueList.innerHTML = "";
        setText("metricPending", String(snapshot.size));
        setDashboardQueueLink("metricPendingCard", snapshot.size);

        if (snapshot.empty) {
          queueList.innerHTML = "<p class='sub'>No pending ShoutOuts yet.</p>";
          return;
        }

        const sortedDocs = snapshot.docs.slice().sort((a,b) => {
          const av = a.data().submittedAt?.toMillis ? a.data().submittedAt.toMillis() : 0;
          const bv = b.data().submittedAt?.toMillis ? b.data().submittedAt.toMillis() : 0;
          return bv - av;
        });

        sortedDocs.forEach(doc => {
          const item = doc.data();
          const free = item.freeShoutout === true; // decided on the server, so it waits for its turn on the screen (ADR 0059)
          const FS = window.FLOQRFreeShoutouts;
          const div = document.createElement("div");
          div.className = "queue-item";
          div.innerHTML = `
            ${free ? `<small>${esc(FS.t("free", "Free"))}</small> ` : ""}<strong>${esc(item.mainText || "")}</strong>
            <p>${esc(item.subText || "")}</p>
            <small>
              Location: ${esc(item.locationName || item.clubName || locationId)}
              • Template: ${esc(item.templateName || item.template || "neon")}
              • Ref: ${esc(item.referenceNumber || "")}
              • ${free ? esc(FS.t("guest", "Sent from the bar")) : `Submitted by: ${esc(item.submittedBy || "unknown")}`}
            </small>${free ? `<p class="sub small">${esc(FS.reviewText(item.freeReview))}</p>` : ""}
            <div class="queue-actions">
              <button class="approve" type="button">Approve & Push Live</button>
              <button class="reject" type="button">Reject</button>
              <a class="buttonlike" target="_blank" rel="noopener" href="${esc(displayUrl(item))}">Preview</a>
            </div>`;
          const decideFree = async action => {
            div.querySelectorAll("button").forEach(button => { button.disabled = true; });
            try { await FS.decide(doc.id, action); loadReports(); } catch (_) {
              div.querySelectorAll("button").forEach(button => { button.disabled = false; });
              setText("adminStatus", FS.t("failed", "That didn't work. Try again."));
            }
          };
          div.querySelector(".approve").addEventListener("click", () => (free ? decideFree("approve") : approve(doc.id, item)));
          div.querySelector(".reject").addEventListener("click", () => (free ? decideFree("reject") : reject(doc.id)));
          queueList.appendChild(div);
        });
      }, e => { queueList.innerHTML = `<p class="status">${esc(e.message)}</p>`; });
  }


  async function createStatusNotification(item, status, title) {
    try {
      const receipt = item.receipt && typeof item.receipt === "object" ? item.receipt : {};
      const descriptive = String(receipt.title || receipt.itemName || item.itemName
        || [item.templateName || item.template, item.locationName || loc.locationName].filter(Boolean).join(" @ ")
        || "ShoutOut").slice(0, 160);
      const isCompleted = status === "approved";
      const lines = [
        isCompleted
          ? `Your ShoutOut is approved and completed: ${descriptive}`
          : `Your ShoutOut status is now ${status}.`,
        receipt.invoiceNumber ? `Invoice: ${receipt.invoiceNumber}` : "",
        receipt.amountCents != null ? `Total: $${(Number(receipt.amountCents) / 100).toFixed(2)}` : "",
        receipt.cardLast4 ? `Card: ${receipt.cardBrand || "Card"} •••• ${receipt.cardLast4}` : "",
        receipt.paidAtIso ? `Paid at: ${receipt.paidAtIso}` : "",
        item.locationName || loc.locationName ? `Venue: ${item.locationName || loc.locationName}` : ""
      ].filter(Boolean);
      await db.collection("inboxNotifications").add({
        recipientUid: item.submittedByUid || "",
        recipientEmail: item.submittedBy || item.submittedByEmail || "",
        createdByUid: firebase.auth().currentUser?.uid || "",
        /* Paid receipts are server-only (rules refuse paidShoutoutReceipt from club staff). The link opens My ShoutOuts. */
        type: "shoutoutStatus",
        title: isCompleted ? (descriptive || title || "ShoutOut Approved") : (title || `ShoutOut ${status}`),
        body: lines.join("\n"),
        referenceNumber: item.referenceNumber || receipt.referenceNumber || "",
        shoutoutId: item.id || item.shoutoutId || "",
        orderId: item.serviceOrderId || receipt.orderId || "",
        invoiceNumber: receipt.invoiceNumber || item.invoiceNumber || "",
        clubLocationId: item.clubLocationId || locationId,
        locationName: item.locationName || loc.locationName || locationId,
        status,
        kind: "shoutout",
        read:false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        link:"./patron-portal.html?tab=shoutouts&pane=completed"
      });
    } catch(e) {}
  }
  /** Tells the server who did this, so the evidence log has the sign-in. Never holds up the page. */
  function recordShoutoutStep(details) {
    try { firebase.app().functions("us-central1").httpsCallable("stampShoutoutActorContext")(details).catch(() => {}); } catch (_e) {}
  }
  async function auditShoutout(id, item, action) {
    recordShoutoutStep({shoutoutId: id, action});
    try { await db.collection("shoutoutAudit").add({shoutoutId:id, action, clubLocationId:item.clubLocationId||locationId, referenceNumber:item.referenceNumber||"", actorUid:auth.currentUser?.uid||"", actorEmail:safeUser(auth.currentUser), createdAt:firebase.firestore.FieldValue.serverTimestamp()}); } catch(e) {}
  }

  function adminShoutoutTextCaps(item = {}) {
    const template = window.SHOUTOUT_TEMPLATES?.[item.template || item.templateId] || {id:item.template || item.templateId || "blackwhite", className:item.templateClassName || ""};
    const itemSport = String(item.sport || template.sport || "").toLowerCase();
    const isNflDual = item.nflDualLayout === true
      || template.nflDualLayout === true
      || template.layout === "nfl-jersey"
      || (itemSport === "nfl" && !!(item.backgroundUrl || template.defaultBackgroundUrl));
    const textTemplate = isNflDual
      ? {...template, layout:"nfl-jersey", nflDualLayout:true, sport:"nfl"}
      : template;
    const formatId = item.screenFormatId || loc.primaryDisplayScreenFormatId || "led-96x48";
    return window.FLOQRTextLayout?.resolve?.(textTemplate, formatId) || {
      supported:true,
      formatId,
      main:Number(item.maxMainCharacters || 45),
      sub:Number(item.maxSubCharacters ?? 20),
      lineCount:Number(item.lineCount || 3),
      perLine:Number(item.maxCharactersPerLine || 15),
      mainTextSizePercent:Number(item.mainTextSizePercent || 20.8),
      subTextSizePercent:Number(item.subTextSizePercent || 7.8)
    };
  }

  function adminGraphemes(value = "") {
    const text = String(value || "");
    if (typeof Intl !== "undefined" && Intl.Segmenter) return Array.from(new Intl.Segmenter(undefined, {granularity: "grapheme"}).segment(text), part => part.segment);
    return Array.from(text);
  }

  // Emoji templates (Classic Halloween): count graphemes so an emoji is one glyph and is never split.
  function fitAdminEmojiText(cleaned, caps, type, limit) {
    if (type === "sub" || caps.lineCount <= 1) return adminGraphemes(cleaned).slice(0, limit).join("");
    const perLine = Math.max(1, Number(caps.perLine || limit));
    const rows = [];
    let row = [];
    adminGraphemes(cleaned).slice(0, limit + caps.lineCount - 1).join("").split(/\s+/).filter(Boolean).forEach(word => {
      const glyphs = adminGraphemes(word);
      for (let index = 0; index < glyphs.length; index += perLine) {
        const chunk = glyphs.slice(index, index + perLine);
        const next = row.length ? [...row, " ", ...chunk] : chunk;
        if (next.length <= perLine) row = next;
        else if (rows.length < caps.lineCount) { rows.push(row.join("")); row = chunk; }
      }
    });
    if (row.length && rows.length < caps.lineCount) rows.push(row.join(""));
    return rows.slice(0, caps.lineCount).join("\n");
  }

  function fitAdminShoutoutText(value = "", caps = {}, type = "main", template = {}) {
    const limit = Math.max(0, Number(type === "sub" ? caps.sub : caps.main));
    const cleaned = String(value || "").replace(/\s+/g, " ").trim();
    if (template?.allowEmoji === true) return fitAdminEmojiText(cleaned, caps, type, limit);
    if (type === "sub" || caps.lineCount <= 1) return cleaned.slice(0, limit);
    const rows = [];
    let row = "";
    cleaned.slice(0, limit + caps.lineCount - 1).split(/\s+/).filter(Boolean).forEach(word => {
      const chunks = [];
      for (let index = 0; index < word.length; index += caps.perLine) chunks.push(word.slice(index, index + caps.perLine));
      chunks.forEach(chunk => {
        const next = row ? `${row} ${chunk}` : chunk;
        if (next.length <= caps.perLine) row = next;
        else if (rows.length < caps.lineCount) { rows.push(row); row = chunk; }
      });
    });
    if (row && rows.length < caps.lineCount) rows.push(row);
    return rows.slice(0, caps.lineCount).join("\n");
  }

  // Patron-supplied render fields land on a public board doc: only vetted URLs / colors (rules re-check the URLs).
  const boardUrl = value => window.FLOQRSafeRender?.safeUrl(value) || "";
  const boardColor = value => window.FLOQRSafeRender?.safeColor(value, "") || "";
  function boardTeamMembers(members) {
    return (Array.isArray(members) ? members.slice(0, 4) : []).map(member => ({
      ...(member && typeof member === "object" ? member : {}),
      mediaUrl: boardUrl(member?.mediaUrl),
      originalMediaUrl: boardUrl(member?.originalMediaUrl),
      enhancedMediaUrl: boardUrl(member?.enhancedMediaUrl)
    }));
  }

  async function approve(id, item) {
    const textCaps = adminShoutoutTextCaps(item);
    const packaged = window.SHOUTOUT_TEMPLATES?.[item.template || item.templateId] || {};
    const itemSport = String(item.sport || packaged.sport || "").toLowerCase();
    const isNflDual = item.nflDualLayout === true
      || packaged.nflDualLayout === true
      || packaged.layout === "nfl-jersey"
      || itemSport === "nfl"
      || String(item.template || "").toLowerCase().startsWith("nfl");
    if (textCaps.supported === false) throw new Error(textCaps.advice || "This template is not supported on the selected display size.");
    const resolvedBackgroundUrl = boardUrl(item.backgroundUrl) || boardUrl(packaged.defaultBackgroundUrl);
    // Full replace (merge:false): a new ShoutOut must wipe the previous board payload.
    // merge:true left classic-board mainText / backgrounds on Terps and other jersey kits.
    const jerseyNameOnKit = String(item.jerseyPatronName || item.jerseyName || "").trim();
    const isJerseyKit = !isNflDual && !!(
      packaged.layout === "soccer-jersey"
      || packaged.jerseyNumberField === true
      || String(item.template || "").match(/^(soccer|nba|nfl)/i)
      || jerseyNameOnKit
    );
    await db.collection("liveContent").doc(locationId).set({
      location: locationId,
      clubLocationId: locationId,
      locationName: item.locationName || loc.locationName,
      brandName: item.brandName || loc.brandName,
      template: item.template || "neon",
      templateName: item.templateName || packaged.name || "",
      templateClassName: packaged.className || item.templateClassName || "",
      identityRail: item.identityRail !== false && packaged.identityRail !== false,
      identityAnimation: item.identityAnimation || packaged.identityAnimation || "identity-loop",
      identityAnimationSeconds: item.identityAnimationSeconds || packaged.identityAnimationSeconds || 6,
      halloweenFinale: item.halloweenFinale === true || packaged.halloweenFinale === true,
      allowEmoji: item.allowEmoji === true || packaged.allowEmoji === true,
      // s3.0.44: NFL dual mainText is the shoutout copy (up to 64 chars). Never re-truncate as jersey name.
      // Jersey kits: mainText mirrors the kit name; jerseyPatronName is the source of truth on the board.
      mainText: isNflDual
        ? String(item.mainText || "SHOUTOUT!").trim().slice(0, Number(textCaps.main || 64))
        : fitAdminShoutoutText(
          (isJerseyKit && jerseyNameOnKit)
            ? jerseyNameOnKit
            : ((/^use\s*shout\s*out\b/i.test(String(item.mainText || "").trim()) && jerseyNameOnKit)
              ? jerseyNameOnKit
              : (item.mainText || "SHOUTOUT!")),
          textCaps, "main", packaged),
      subText: fitAdminShoutoutText(item.subText || "", textCaps, "sub", packaged),
      attribution: String(item.attribution || "").trim(),
      includeAttribution: item.includeAttribution === true || !!String(item.attribution || "").trim(),
      attributionChoice: item.attributionChoice || "",
      jerseyPatronName: jerseyNameOnKit,
      jerseyName: jerseyNameOnKit,
      nflDualLayout: isNflDual,
      sport: isNflDual ? "nfl" : (item.sport || packaged.sport || ""),
      layout: isNflDual ? "nfl-jersey" : (item.layout || packaged.layout || ""),
      jerseyPrimary: boardColor(item.jerseyPrimary || packaged.jerseyPrimary),
      jerseySecondary: boardColor(item.jerseySecondary || packaged.jerseySecondary),
      jerseyAccent: boardColor(item.jerseyAccent || packaged.jerseyAccent || packaged.jerseySecondary),
      jerseyTeamLabel: item.jerseyTeamLabel || packaged.jerseyTeamLabel || "",
      jerseyOverlayWordmark: item.jerseyOverlayWordmark || packaged.jerseyOverlayWordmark ? "1" : "",
      jerseyCssBack: resolvedBackgroundUrl ? false : (item.jerseyCssBack === true || packaged.jerseyCssBack === true),
      textLayoutVersion:window.FLOQRTextLayout?.version || "",
      textProfileId:textCaps.profileId || item.textProfileId || "full",
      maxMainCharacters:textCaps.main,
      maxSubCharacters:textCaps.sub,
      lineCount:textCaps.lineCount,
      maxCharactersPerLine:textCaps.perLine,
      minimumFontPixels:textCaps.minimumFontPixels || 0,
      mainTextSizePercent:textCaps.mainTextSizePercent || 20.8,
      subTextSizePercent:textCaps.subTextSizePercent || 7.8,
      mediaUrl: boardUrl(item.mediaUrl),
      mediaType: item.mediaType || "",
      mediaFileName: item.mediaFileName || "",
      mediaStoragePath: item.mediaStoragePath || "",
      originalMediaStoragePath: item.originalMediaStoragePath || "",
      enhancedMediaStoragePath: item.enhancedMediaStoragePath || "",
      originalMediaUrl: item.originalMediaUploaded === false ? "" : boardUrl(item.originalMediaUrl || item.mediaUrl),
      enhancedMediaUrl: boardUrl(item.enhancedMediaUrl),
      trimmedMediaUrl: boardUrl(item.trimmedMediaUrl),
      selectedMediaVersion: item.selectedMediaVersion || "original",
      aiEnhancementApplied: !!item.aiEnhancementApplied,
      aiEnhancementType: item.aiEnhancementType || "none",
      aiEnhancementPrompt: item.aiEnhancementPrompt || "",
      aiEnhancementProvider: item.aiEnhancementProvider || "",
      aiEnhancementModel: item.aiEnhancementModel || "",
      originalDuration: item.originalDuration || null,
      trimmedDuration: item.trimmedDuration || null,
      trimStart: item.trimStart || null,
      trimEnd: item.trimEnd || null,
      trimProcessingMode: item.trimProcessingMode || "",
      trimWarning: item.trimWarning || "",
      originalMediaUploaded: item.originalMediaUploaded !== false,
      aiMediaSafetyStatus: item.aiMediaSafetyStatus || "notChecked",
      aiMediaSafetyNotes: item.aiMediaSafetyNotes || "",
      mediaUploadedAt: item.mediaUploadedAt || null,
      teamMembers: boardTeamMembers(item.teamMembers),
      animationDurationSeconds: item.template === "zebbiesFootballTeamIntro" ? 20 : (item.animationDurationSeconds || null),
      collaborationMode: item.collaborationMode || "",
      stadiumMessage: item.template === "zebbiesFootballTeamIntro" ? String(item.stadiumMessage || "TONIGHT, WE TAKE THE FIELD TOGETHER").slice(0, Number(textCaps.maxStadiumCharacters || 54)) : "",
      photoPermissionConfirmed: item.photoPermissionConfirmed === true,
      priceCents: item.template === "zebbiesFootballTeamIntro" ? 3000 : (item.priceCents || null),
      screenFormatId: item.screenFormatId || loc.primaryDisplayScreenFormatId || "led-96x48",
      templateVariantId: item.templateVariantId || "",
      templateVariantName: item.templateVariantName || "",
      lockedBaseTemplateId: item.lockedBaseTemplateId || "",
      backgroundType: item.backgroundType || "",
      backgroundUrl: resolvedBackgroundUrl,
      backgroundColor: boardColor(item.backgroundColor),
      backgroundGradient: window.FLOQRSafeRender?.safeGradient(item.backgroundGradient) || "",
      backgroundStoragePath: item.backgroundStoragePath || "",
      status: "approved",
      idleCta: false,
      source: "clubAdminApproval",
      displayDurationSeconds: 600,
      // World-readable record: who sent and approved it stays on the private shoutouts record.
      referenceNumber: item.referenceNumber || "",
      shoutoutId: id,
      approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge:false});

    await createStatusNotification(item,"approved","ShoutOut Approved");
    await auditShoutout(id,item,"approved");
    // Keep the shoutout document so My ShoutOuts → Completed stays populated (do not delete).
    await db.collection("shoutouts").doc(id).set({
      status: "approved",
      approvedAt: firebase.firestore.FieldValue.serverTimestamp(),
      approvedBy: safeUser(auth.currentUser),
      approvedByUid: auth.currentUser?.uid || "",
      liveContentLocationId: locationId,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    loadReports();
  }

  async function resetDisplayToClubDefault() {
    const user = auth.currentUser;
    if (!user) {
      setText("adminStatus", "Please sign in first.");
      return;
    }
    const main = `Use ShoutOut @ ${loc.locationName || locationId}`;
    const screenFormatId = loc.primaryDisplayScreenFormatId || "led-96x48";
    const textCaps = window.FLOQRTextLayout?.resolve?.(window.SHOUTOUT_TEMPLATES?.blackwhite || {id:"blackwhite", className:"classic-bw"}, screenFormatId) || {main:45,sub:20,lineCount:3,perLine:15,mainTextSizePercent:20.8,subTextSizePercent:7.8};
    const payload = {
      location: locationId,
      clubLocationId: locationId,
      locationName: loc.locationName || locationId,
      brandName: loc.brandName || loc.locationName || locationId,
      template: "blackwhite",
      templateName: "Traditional Black and White ShoutOut",
      mainText: fitAdminShoutoutText(main, textCaps, "main"),
      subText: loc.defaultSub || "",
      screenFormatId,
      textLayoutVersion:window.FLOQRTextLayout?.version || "",
      textProfileId:"classicBoard",
      maxMainCharacters:textCaps.main,
      maxSubCharacters:textCaps.sub,
      lineCount:textCaps.lineCount,
      maxCharactersPerLine:textCaps.perLine,
      minimumFontPixels:textCaps.minimumFontPixels || 0,
      mainTextSizePercent:textCaps.mainTextSizePercent || 20.8,
      subTextSizePercent:textCaps.subTextSizePercent || 7.8,
      mediaUrl: "",
      mediaType: "",
      mediaFileName: "",
      mediaStoragePath: "",
      status: "default",
      idleCta: true,
      source: "clubDefaultReset",
      resetAt: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    let priorLive = {};
    try {
      const priorSnap = await db.collection("liveContent").doc(locationId).get();
      priorLive = priorSnap.exists ? (priorSnap.data() || {}) : {};
    } catch (_e) {}
    await db.collection("liveContent").doc(locationId).set(payload, {merge:false});
    try {
      const priorId = String(priorLive.shoutoutId || "").trim();
      const priorRef = String(priorLive.referenceNumber || "").trim();
      if (priorId) {
        await db.collection("shoutouts").doc(priorId).set({
          status: "ended",
          endedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, {merge: true});
      } else if (priorRef) {
        const prior = await db.collection("shoutouts").where("clubLocationId", "==", locationId).where("referenceNumber", "==", priorRef).limit(5).get();
        await Promise.all(prior.docs.map(doc => doc.ref.set({
          status: "ended",
          endedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, {merge: true})));
      }
    } catch (_e) {}
    try {
      await db.collection("shoutoutAudit").add({
        shoutoutId: `display-reset:${locationId}`,
        action:"reset-display-to-club-default",
        clubLocationId:locationId,
        actorUid:user.uid || "",
        actorEmail:safeUser(user),
        createdAt:firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch(e) {}
    recordShoutoutStep({action: "reset", clubLocationId: locationId});
    setText("adminStatus", `Display reset to club default: ${main}`);
    refreshLocationShell();
    loadReports();
  }

  async function reject(id) {
    const snap = await db.collection("shoutouts").doc(id).get();
    const item = snap.exists ? snap.data() : {};
    // Keep the document for patron Completed / history (do not delete).
    await db.collection("shoutouts").doc(id).set({
      status: "rejected",
      rejectedAt: firebase.firestore.FieldValue.serverTimestamp(),
      rejectedBy: safeUser(auth.currentUser),
      rejectedByUid: auth.currentUser?.uid || "",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, {merge: true});
    try { await createStatusNotification(item, "rejected", "ShoutOut Rejected"); } catch (_e) {}
    try { await auditShoutout(id, item, "rejected"); } catch (_e) {}
    loadReports();
  }

  async function queryCollectionWhere(name, field, value, limit = 150) {
    if (!value) return [];
    try {
      const snap = await db.collection(name).where(field, "==", value).limit(limit).get();
      return snap.docs.map(d => ({id: d.id, ...d.data()}));
    } catch (e) {
      console.warn(`Could not query ${name}:`, e.message);
      return window.FLOQRAccessNotice?.report(name, e) || [];
    }
  }

  async function getCollectionSafe(name, limit=500) {
    try {
      const snap = await db.collection(name).limit(limit).get();
      return snap.docs.map(d => ({id:d.id, ...d.data()}));
    } catch(e) {
      console.warn(`Could not read ${name}:`, e.message);
      return window.FLOQRAccessNotice?.report(name, e) || [];
    }
  }

  async function loadReports() {
    const [users, shoutouts, liveDocs, events, guestLists, templateDocs] = await Promise.all([
      window.FLOQRPeople?.listSafe("club", {clubLocationId:locationId}) || [],
      queryCollectionWhere("shoutouts", "clubLocationId", locationId, 500),
      getCollectionSafe("liveContent"),
      getCollectionSafe("events"),
      queryCollectionWhere("guestListRequests", "clubLocationId", locationId, 500),
      getCollectionSafe("templates")
    ]);

    const locationShoutouts = shoutouts.filter(x => (x.clubLocationId || x.location || x.club) === locationId);
    const locationEvents = events.filter(x => (x.locationId || x.clubLocationId || x.location) === locationId);
    const clubGuestLists = guestLists.filter(x => (x.clubLocationId || x.location) === locationId);
    const live = liveDocs.find(x => x.id === locationId);

    const estimatedShoutOutRevenue = locationShoutouts.length * 10;
    const adImpressions = Math.max(1250, locationShoutouts.length * 45 + 1250);
    const adClicks = Math.round(adImpressions * 0.035);

    setText("metricRevenue", money(estimatedShoutOutRevenue));
    setText("metricLive", live ? "1" : "0");
    setText("metricAdImpressions", adImpressions.toLocaleString());

    const venueProfile = publicClubProfile || loc;
    byId("venueSummary").innerHTML = simpleRows([
      ["Location", venueProfile.locationName || loc.locationName || locationId],
      ["City", loc.city || "—"],
      ["Region", loc.region || "—"],
      ["Country", loc.country || "—"],
      ["Genres", (loc.genres || []).join(", ") || "—"],
      ["Activity", (loc.activityDates || []).slice(0,3).join(" | ") || "—"]
    ]);

    byId("venueSummary").innerHTML = simpleRows([
      ["Location", venueProfile.locationName || loc.locationName || locationId],
      ["City", venueProfile.city || loc.city || "-"],
      ["Region", venueProfile.region || loc.region || "-"],
      ["Country", venueProfile.country || loc.country || "-"],
      ["Address", venueProfile.address || "-"],
      ["Official website", venueProfile.officialWebsite || venueProfile.website || "-"],
      ["Email", venueProfile.email || "-"],
      ["Telephone", venueProfile.telephone || venueProfile.phone || "-"],
      ["Genres", (venueProfile.genres || loc.genres || []).join(", ") || "-"],
      ["Activity", (venueProfile.activityDates || loc.activityDates || []).slice(0,3).join(" | ") || "-"]
    ]);

    const cities = {};
    users.forEach(u => { if (u.city) cities[u.city] = (cities[u.city] || 0) + 1; });
    const topCities = Object.entries(cities).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([c,n]) => `${c} (${n})`).join(", ") || "Not enough data yet";

    byId("audienceReport").innerHTML = simpleRows([
      ["Known patrons", users.length.toLocaleString()],
      ["Top patron cities", topCities],
      ["Marketing opt-ins", users.filter(u => u.marketingConsent).length.toLocaleString()],
      ["Analytics opt-ins", users.filter(u => u.analyticsConsent).length.toLocaleString()]
    ]);

    const genreCounts = {};
    users.forEach(u => (u.favoriteGenres || []).forEach(g => genreCounts[g] = (genreCounts[g] || 0) + 1));
    (loc.genres || []).forEach(g => genreCounts[g] = (genreCounts[g] || 0) + 1);
    const topGenres = Object.entries(genreCounts).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([g,n]) => `${g} (${n})`).join(", ") || "Not enough data yet";

    byId("musicReport").innerHTML = simpleRows([
      ["Top genres", topGenres],
      ["Venue genres", (loc.genres || []).join(", ") || "—"],
      ["Demand opportunity", "Compare searched genres to booked event genres"],
      ["Booking insight", "Use high-search genres to guide DJ/event bookings"]
    ]);

    byId("funnelReport").innerHTML = simpleRows([
      ["Events in system", locationEvents.length.toLocaleString()],
      ["Event views", "Placeholder until event click tracking is enabled"],
      ["Ticket clicks", "Placeholder until Ticketmaster/Eventbrite integration"],
      ["Reservation actions", "Reserve Table / VIP / Entry click tracking planned"]
    ]);

    byId("adReport").innerHTML = simpleRows([
      ["Estimated impressions", adImpressions.toLocaleString()],
      ["Estimated clicks", adClicks.toLocaleString()],
      ["Estimated CTR", `${((adClicks / adImpressions) * 100).toFixed(2)}%`],
      ["Best placements", "Splash screen, display wall, portable display"]
    ]);

    byId("sponsorReport").innerHTML = simpleRows([
      ["Alcohol / Spirits", "Tequila, champagne, cognac, vodka"],
      ["Fashion / Luxury", "Fragrance, designer apparel, watches"],
      ["Lifestyle", "Sneakers, travel, rideshare, beauty"],
      ["Local sponsors", "Restaurants, hookah lounges, promoters"]
    ]);

    const adShare = Math.round(adImpressions / 1000 * 25);

    // Prototype estimates remain as a fallback summary; live FloqR ledger is loaded separately.
    if (byId("reconciliationSummary")) {
      byId("reconciliationSummary").innerHTML = simpleRows([
        ["Payment model", "Patron pays FloqR; club accrues 20% of priced ShoutOuts"],
        ["Currently priced template", "Football Intro ($30)"],
        ["Free templates", "Traditional Black & White and other unpriced templates"],
        ["Estimated local ad share (prototype)", money(adShare)]
      ]);
    }

    const promoterCounts = {};
    clubGuestLists.forEach(x => {
      const key = x.promoterName || x.promoterId || "Unknown promoter";
      promoterCounts[key] = promoterCounts[key] || {requests:0, guests:0};
      promoterCounts[key].requests += 1;
      promoterCounts[key].guests += Number(x.totalGuestCount || x.partySize || 0);
    });

    if (byId("clubGuestListReport")) {
      byId("clubGuestListReport").innerHTML = clubGuestLists.length ? simpleRows([
        ["Total guest list requests", clubGuestLists.length.toLocaleString()],
        ["Total referred guests", clubGuestLists.reduce((s,x) => s + Number(x.totalGuestCount || x.partySize || 0), 0).toLocaleString()],
        ["Pending requests", clubGuestLists.filter(x => (x.status || "pending") === "pending").length.toLocaleString()],
        ["Enabled campaigns", guestListCampaigns.filter(x => x.status === "enabled").length.toLocaleString()]
      ]) : "<p class='sub'>No guest list requests yet.</p>";
    }

    if (byId("clubPromoterReport")) {
      const rows = Object.entries(promoterCounts)
        .sort((a,b) => b[1].requests - a[1].requests)
        .map(([promoter,v]) => [promoter, `${v.requests} requests / ${v.guests} guests`]);
      byId("clubPromoterReport").innerHTML = rows.length ? simpleRows(rows) : "<p class='sub'>No promoter guest-list data yet.</p>";
    }

    if (byId("clubTemplateCatalogReport") && window.FLOQRScreenDatapoints?.catalogReportHtml) {
      const catalog = window.FLOQRScreenDatapoints.mergeCatalog(window.SHOUTOUT_TEMPLATES, templateDocs);
      const venue = window.FLOQRScreenDatapoints.applyVenue({...(publicClubProfile || loc)});
      byId("clubTemplateCatalogReport").innerHTML = window.FLOQRScreenDatapoints.catalogReportHtml({
        templates: catalog,
        venue,
        showVenueColumn: true
      });
    }

    byId("reportsList").innerHTML = `
      <div class="report-list">
        <button type="button">Download Venue Summary CSV</button>
        <button type="button">Download ShoutOut Queue CSV</button>
        <button type="button">Download Ad Performance CSV</button>
        <button type="button">Download Reconciliation CSV</button>
      </div>
      <p class="sub small">CSV export buttons are placeholders for the next backend iteration.</p>`;

    await loadClubPaymentLedger();
  }

  function ledgerTimestamp(value) {
    if (!value) return "-";
    if (typeof value.toDate === "function") return value.toDate().toLocaleString();
    if (value.seconds) return new Date(value.seconds * 1000).toLocaleString();
    return String(value);
  }

  async function loadClubPaymentLedger() {
    const statusEl = byId("reconciliationStatus");
    const listEl = byId("reconciliationReport");
    if (!listEl) return;
    if (statusEl) statusEl.textContent = "Loading FloqR payment ledger…";
    try {
      let rows = [];
      try {
        rows = await window.FLOQRAdminScreens.rows("payments", async () => {
          const snap = await db.collection("paymentLedger").where("clubLocationId", "==", locationId).limit(200).get();
          return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        }, {clubLocationId: locationId});
      } catch (_) {
        const orderSnap = await db.collection("serviceOrders").where("clubLocationId", "==", locationId).limit(200).get();
        rows = orderSnap.docs
          .map(doc => ({ id: doc.id, ...doc.data() }))
          .filter(row => row.paymentStatus === "paid" && row.orderType === "shoutout")
          .map(row => ({
            ...row,
            clubShareCents: row.clubShareCents ?? row.venueShareCents ?? 0,
            settlementStatus: row.settlementStatus || "accrued-pending-payout"
          }));
      }
      rows.sort((a, b) => Number(b.paidAt?.seconds || b.createdAt?.seconds || 0) - Number(a.paidAt?.seconds || a.createdAt?.seconds || 0));
      const gross = rows.reduce((sum, row) => sum + Number(row.amountCents || 0), 0);
      const clubShare = rows.reduce((sum, row) => sum + Number(row.clubShareCents ?? row.venueShareCents ?? 0), 0);
      const floqrShare = rows.reduce((sum, row) => sum + Number(row.floqrShareCents || 0), 0);
      if (byId("reconGross")) byId("reconGross").textContent = money(gross);
      if (byId("reconClubShare")) byId("reconClubShare").textContent = money(clubShare);
      if (byId("reconFloqrShare")) byId("reconFloqrShare").textContent = money(floqrShare);
      if (byId("reconEntryCount")) byId("reconEntryCount").textContent = String(rows.length);
      listEl.innerHTML = rows.length
        ? rows.map(row => {
            const isTest = row.isTestPayment || row.environment === "test" || row.testPaymentMarker;
            return `<article class="queue-item">
            <div class="message-envelope-head"><strong>${esc(row.itemName || row.orderType || "Paid ShoutOut")}</strong><span>${esc(row.settlementStatus || row.paymentStatus || "paid")}${isTest ? " · <strong>TEST</strong>" : ""}</span></div>
            <p>${esc(row.invoiceNumber || row.orderId || row.id)} · Gross ${money(row.amountCents)} · Club 20% ${money(row.clubShareCents ?? row.venueShareCents)} · FloqR ${money(row.floqrShareCents)}</p>
            <small>${esc(row.customerEmail || row.ownerUid || "-")} · ${esc(ledgerTimestamp(row.paidAt || row.createdAt))} · ${esc(row.paymentModel || "floqr-platform")}${isTest ? " · TEST" : ""}</small>
          </article>`;
          }).join("")
        : `<p class="sub">No paid FloqR ShoutOut ledger entries for this club yet. Free templates do not appear here.</p>`;
      if (statusEl) statusEl.textContent = `Loaded ${rows.length} payment ledger entr${rows.length === 1 ? "y" : "ies"}.`;
    } catch (error) {
      listEl.innerHTML = `<p class="sub">${esc(error.message || "Could not load payment ledger.")}</p>`;
      if (statusEl) statusEl.textContent = error.message || "Ledger load failed.";
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    if (locationId) locationId = await resolveAdminLocationId(locationId);
    setupTabs();
    setText("adminStatus", locationId
      ? "Admin app loaded. Sign in to continue."
      : "Sign in. Club Admins are routed to their assigned venue — this page no longer defaults to Zebbies.");
    refreshLocationShell();

    bind("adminGoogleLoginBtn", loginGoogle);
    bind("adminFacebookLoginBtn", loginFacebook);
    bind("adminMicrosoftLoginBtn", loginMicrosoft);
    bind("adminLogoutBtn", logout);
    bind("requestVenueAssignmentBtn", () => requestMasterAdminAssignment(auth.currentUser).catch(error => {
      setText("adminVenueGateStatus", error?.message || String(error));
    }));
    bind("adminMfaSendBtn", sendAdminMfaCode);
    bind("adminMfaVerifyBtn", verifyAdminMfaCode);
    bind("adminMfaCancelBtn", logout);
    bind("saveClubPublicProfileBtn", saveClubPublicProfile);
    bind("websiteFeedGenerateBtn", generateWebsiteFeed);
    bind("websiteFeedCopyBtn", copyWebsiteFeedIframe);
    bind("clubStripeConnectBtn", startClubConnectOnboarding);
    bind("clubStripeConnectRefreshBtn", refreshClubConnectStatus);
    bind("refreshReconciliationBtn", loadClubPaymentLedger);
    bind("saveClubTemplatePolicyBtn", saveClubTemplatePolicy);
    bind("showDisplayUrlBtn", async () => {
      const url = stableVenueDisplayUrl();
      const wrap = byId("clubDisplayUrlWrap");
      const field = byId("clubDisplayUrlField");
      if (field) {
        field.value = url;
        field.focus();
        field.select();
      }
      wrap?.classList.remove("hidden");
      try {
        await navigator.clipboard?.writeText(url);
        window.FLOQRActionFeedback?.show("Display URL ready", "Stable venue board URL copied — no version query string.", {status:"success"});
      } catch (e) {
        window.FLOQRActionFeedback?.show("Display URL", url, {status:"success"});
      }
      window.FLOQRActionFeedback?.hide(3200);
    });
    bind("resetDisplayDefaultBtn", resetDisplayToClubDefault);
    bind("refreshClubDisplaySecurityBtn", loadClubDisplaySecurityStatus);
    bind("saveClubMediaBtn", saveClubMedia);
    bind("cancelClubMediaEditBtn", () => resetClubMediaEditor("Media edit cancelled."));
    bind("electClubRoleBtn", electClubRole);
    bind("createGuestCampaignBtn", createGuestCampaign);
    byId("employeeSearch")?.addEventListener("input", renderEmployeeDesignations);
    byId("roleElectionSearch")?.addEventListener("input", () => {
      selectedElectionUid = "";
      renderElectionMatches();
    });
    byId("clubTemplateBackgroundSearch")?.addEventListener("input", renderClubTemplateBackgrounds);
    byId("clubMediaUnifiedFiles")?.addEventListener("change", updateClubMediaTrimVisibility);
    byId("clubMediaPlacement")?.addEventListener("change", updateClubMediaTrimVisibility);
    byId("clubMediaFilter")?.addEventListener("change", renderClubMediaInputPreview);
    byId("clubMediaTrimStart")?.addEventListener("input", renderClubMediaInputPreview);
    byId("clubMediaTrimEnd")?.addEventListener("input", renderClubMediaInputPreview);
    byId("guestCampaignAudience")?.addEventListener("change", event => byId("guestCampaignTargetCountLabel")?.classList.toggle("hidden", event.currentTarget.value !== "targetedFloqr"));
    window.FLOQRUrlMediaField?.bind?.({
      urlInputId:"clubProfileLogoUrl",
      fileInputId:"clubProfileLogoFile",
      previewId:"clubProfileLogoPreview",
      statusId:"adminStatus",
      pathPrefix:`clubMedia/${locationId}/logo`,
      allowVideo:false,
      maxBytes:12 * 1024 * 1024,
      onChange: url => { publicClubProfile.logoUrl = url; }
    });
    window.FLOQRUrlMediaField?.bind?.({
      urlInputId:"guestCampaignImage",
      fileInputId:"guestCampaignImageFile",
      previewId:"guestCampaignImagePreview",
      statusId:"adminStatus",
      pathPrefix:`clubMedia/${locationId}/guest-campaigns`,
      allowVideo:false,
      maxBytes:12 * 1024 * 1024
    });
    updateClubMediaTrimVisibility();

    auth.getRedirectResult().then(result => {
      if (result?.user) setText("adminStatus", `Microsoft redirect sign-in completed: ${result.user.email || result.user.displayName || result.user.uid}`);
    }).catch(e => { if (!handleAdminMfaRequired(e)) setText("adminStatus", adminAuthErrorMessage(e)); });

    auth.onAuthStateChanged(async user => {
      const email = safeUser(user);

      if (!user) {
        hideVenueGate();
        byId("adminLogin").classList.toggle("hidden", !!adminMfaResolver);
        byId("adminPanel").classList.add("hidden");
        if (adminMfaResolver) showAdminMfaPanel();
        return;
      }

      const isMasterAdmin = MASTER_ADMIN_EMAILS.includes(email);
      const affiliated = await listAffiliatedVenueIds(user);

      if (!locationId) {
        const home = pickAffiliatedVenue(affiliated, email);
        if (home) {
          if (redirectToVenue(home)) return;
          locationId = home;
          refreshLocationShell();
        } else if (isMasterAdmin) {
          hideVenueGate();
          byId("adminLogin").classList.remove("hidden");
          byId("adminPanel").classList.add("hidden");
          setText("adminStatus", "Master Admin: open a venue from Master Admin → Venue Links. Club Admin no longer defaults to Zebbies.");
          return;
        } else {
          showVenueGate("This Club Admin account is not affiliated with a venue. Request assignment from Master Admin. Demo accounts temp_clubadmin_N@floqr-demo.com map to temp-democlub-N.");
          return;
        }
      }

      const allowedHere = await hasClubAdminAccess(user);
      if (!allowedHere) {
        const fallback = pickAffiliatedVenue(affiliated.filter(id => id !== locationId), email)
          || affiliated.find(id => id && id !== locationId);
        if (fallback && redirectToVenue(fallback)) return;
        showVenueGate(`${email || "This account"} is not an elected Club Admin for ${locationId || "this URL"}. Request Master Admin assignment, or open the club you administer.`);
        return;
      }

      hideVenueGate();
      const isDemoClubAdmin = /@floqr-demo\.com$/i.test(email);
      if (!isMasterAdmin && !isDemoClubAdmin && !(user.multiFactor?.enrolledFactors || []).length) {
        showAdminMfaPanel("First-time Club Admin setup: enroll the patron's mobile phone as the required SMS second factor.");
        return;
      }

      byId("adminLogin").classList.add("hidden");
      byId("adminMfaPanel")?.classList.add("hidden");
      byId("adminPanel").classList.remove("hidden");
      /* Access already enforced via hasClubAdminAccess (clubAdminAssignments / roster /
         Master Admin allow-list). Do not disclose privilege tier in the header. */
      setText("adminStatus", "");
      enforceVenueFeatureGates();
      renderQueue();
      renderFloqCastQueue();
      renderVipAdmin();
      try { window.FLOQRAdminPasses?.bind?.(); } catch (_) { /* ignore */ }
      loadClubPublicProfile().then(async () => {
        await Promise.all([loadReports(), loadClubTemplateControls(), handleClubConnectReturn()]);
      });
      loadEmployeeDesignations();
      loadClubMedia();
      loadGuestListCampaigns().then(loadReports);
    });
  });
})();
