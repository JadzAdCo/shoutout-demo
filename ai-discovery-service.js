/* FLOQR AI Discovery review tools. Public-source queue, datapoint validation, approval, and soft-delete tools. */
/* Design notes: .cursor/rules/design-notes-ai-discovery-crawl.mdc */
(function () {
  "use strict";

  const DEFAULT_SOURCES = [
    {sourceName:"Ticketmaster Discovery API", sourceType:"api", sourceUrl:"https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/", enabled:true, crawlFrequency:"every4Hours", allowedCategories:["event","concert","comedyShow","nightclub","daytimeEvent","fleaMarket","festival"]},
    {sourceName:"Eventbrite API", sourceType:"api", sourceUrl:"https://www.eventbrite.com/platform/api", enabled:true, crawlFrequency:"every4Hours", allowedCategories:["event","brunchParty","poolParty","comedyShow","daytimeEvent","fleaMarket","farmersMarket","festival"]},
    {sourceName:"Ticket resale partners", sourceType:"api", sourceUrl:"partner-config-required", enabled:false, crawlFrequency:"every4Hours", allowedCategories:["event","ticketResaleEvent"]},
    {sourceName:"Official venue websites and feeds", sourceType:"website", sourceUrl:"manual-source-list", enabled:true, crawlFrequency:"every6Hours", allowedCategories:["nightclub","beachClub","lounge","event","summerParty","comedyShow","daytimeEvent","fleaMarket","festival","communityMarket"]}
  ];

  const DEFAULT_CRITERIA = {
    active:true,
    criteriaName:"Default Nightlife Rating",
    weights:{
      venueRelevance:20,
      eventQuality:20,
      brandFit:20,
      locationValue:15,
      sourceCredibility:15,
      patronInterestMatch:10
    },
    importGates: (window.FLOQRDiscoveryGates && window.FLOQRDiscoveryGates.defaultImportGates()) || {venue:{}, event:{}},
    publishingRules: (window.FLOQRDiscoveryGates && window.FLOQRDiscoveryGates.defaultPublishingRules()) || {},
    pastEventPolicy: (window.FLOQRDiscoveryGates && window.FLOQRDiscoveryGates.DEFAULT_PAST_EVENT_POLICY) || {ignoreOnCrawl:1, retireAfterDays:14, removeAfterDays:14},
    notes:"Editable by Super Admin"
  };

  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const splitCSV = value => String(value || "").split(",").map(x => x.trim()).filter(Boolean);
  const slug = value => String(value || "floqr-listing").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 90);
  let db = null;
  let auth = null;
  let queueRows = [];
  let allQueueRows = [];
  let listingRows = [];
  let countryFilter = "all";
  let importGates = DEFAULT_CRITERIA.importGates;
  let publishingRules = DEFAULT_CRITERIA.publishingRules;
  let pastEventPolicy = DEFAULT_CRITERIA.pastEventPolicy;
  let activePublishType = "nightclub";
  let csvFileText = "";

  function nowField() {
    return firebase.firestore.FieldValue.serverTimestamp();
  }

  function formatCollectedAt(item = {}) {
    const raw = item.collectedAtIso || item.collectedAtLabel || item.collectedAt || item.createdAt;
    if (!raw) return "";
    try {
      const date = raw.toDate ? raw.toDate() : (raw.seconds ? new Date(raw.seconds * 1000) : new Date(raw));
      if (Number.isNaN(date.getTime())) return String(raw);
      return date.toLocaleString(undefined, {dateStyle: "medium", timeStyle: "short"});
    } catch (_e) {
      return String(raw);
    }
  }

  function crawlScopeBadge(item = {}) {
    const bits = [];
    if (item.duplicateFlag) {
      const why = (item.duplicateReasons || []).join(", ") || "same establishment";
      const who = item.duplicateMatch?.matchName || item.duplicateMatch?.matchId || "another listing";
      bits.push(`<span class="status-pill dup">Possible duplicate · ${esc(why)} · ${esc(who)}</span>`);
    }
    if (item.crawlScope === "updates-only" || item.discoveryMode === "onboarded-update-scan") {
      bits.push(`<span class="status-pill">Updates only · already onboarded</span>`);
    } else if (item.crawlScope === "full-new-listing") {
      bits.push(`<span class="status-pill">New listing crawl</span>`);
    }
    return bits.join(" ");
  }

  /** Status as the pages use it: a record marked duplicate counts as "duplicate" even if it was marked before that status existed. */
  function queueStatus(item = {}) {
    return window.FLOQRDiscoveryGates?.isConfirmedDuplicate?.(item) ? "duplicate" : String(item.status || "pendingReview");
  }

  function isOpenStatus(item = {}) {
    return ["pendingReview", "needsResearch"].includes(queueStatus(item));
  }

  function countryKey(item = {}) {
    return String(item.country || "").trim() || "Unspecified";
  }

  function renderCountryTabs(rows = []) {
    const wrap = byId("aiDiscoveryCountryTabs");
    if (!wrap) return;
    const counts = new Map();
    rows.forEach(row => {
      const key = countryKey(row);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const countries = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
    const tabs = [
      {id: "all", label: `All countries (${rows.length})`},
      ...countries.map(name => ({id: name, label: `${name} (${counts.get(name)})`}))
    ];
    if (!tabs.some(tab => tab.id === countryFilter)) countryFilter = "all";
    wrap.innerHTML = tabs.map(tab =>
      `<button type="button" class="admin-subtab${tab.id === countryFilter ? " active" : ""}" data-discovery-country="${esc(tab.id)}">${esc(tab.label)}</button>`
    ).join("");
    wrap.querySelectorAll("[data-discovery-country]").forEach(button => {
      button.addEventListener("click", () => {
        countryFilter = button.dataset.discoveryCountry || "all";
        renderQueueCards();
        renderCountryTabs(allQueueRows);
      });
    });
  }

  function simpleRows(rows) {
    return `<div class="report-table">${rows.map(([k,v]) => `<div><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
  }

  function clean(value) {
    return String(value || "").trim();
  }

  function isVenueRecord(item = {}) {
    return /club|venue|lounge|bar|beach/i.test(`${item.proposedType || ""} ${item.categories || ""}`);
  }

  function isComedyRecord(item = {}) {
    return /comedy/i.test(`${item.proposedType || ""} ${item.proposedTitle || ""} ${item.categories || ""}`);
  }

  function isDaytimeRecord(item = {}) {
    const hay = `${item.proposedType || ""} ${item.proposedTitle || ""} ${(item.categories || []).join(" ")} ${(item.genres || []).join(" ")}`;
    return /daytime|flea|farmers?\s*market|community\s*market|fall\s*festival|day\s*festival|street\s*fair|outdoor\s*market|harvest/i.test(hay);
  }

  function recordKind(item = {}) {
    if (item.kindLabel) return item.entityKind === "event" ? `Event · ${item.kindLabel}` : `Club · ${item.kindLabel}`;
    const classified = window.FLOQRDiscoveryGates?.classifyEntity?.(item);
    if (classified?.kindLabel) {
      return classified.entityKind === "event" ? `Event · ${classified.kindLabel}` : `Club · ${classified.kindLabel}`;
    }
    const text = String(item.proposedType || "").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
    if (/rooftop/i.test(text) && /bar/i.test(text)) return "Club · Rooftop Bar";
    if (/rooftop/i.test(text)) return "Club · Rooftop Lounge";
    if (/beach/i.test(text)) return "Club · Beach Club";
    if (/lounge/i.test(text)) return "Club · Lounge";
    if (/club/i.test(text)) return "Club · Nightclub";
    if (isComedyRecord(item)) return "Event · Comedy Show";
    if (isDaytimeRecord(item)) {
      if (/flea/i.test(text + (item.proposedTitle || ""))) return "Event · Flea Market";
      if (/farmers/i.test(text + (item.proposedTitle || ""))) return "Event · Farmers Market";
      if (/festival/i.test(text + (item.proposedTitle || ""))) return "Event · Festival";
      return "Event · Daytime Event";
    }
    return "Event";
  }

  function queueText(item, field) {
    if (field === "description") return item.proposedDescription || item.aiSummary || "";
    if (field === "name") return item.proposedTitle || item.proposedLocationName || "";
    if (field === "phone") return item.telephone || item.phone || "";
    if (field === "website") return item.officialWebsite || item.website || "";
    return item[field] || "";
  }

  function hasAny(value) {
    if (Array.isArray(value)) return value.length > 0;
    return clean(value).length > 0;
  }

  function hasArtistsOrDjs(item = {}) {
    return hasAny(item.artistsOrDjs || item.artists || item.djs);
  }

  function hasPromoters(item = {}) {
    return hasAny(item.promoters || item.promotionGroup);
  }

  function hasInstagram(item = {}) {
    return clean(item.socialMediaHandles?.instagram || item.instagramHandle);
  }

  function artistsOrDjsDisplay(item = {}) {
    const val = item.artistsOrDjs || item.artists || item.djs;
    return Array.isArray(val) ? val.join(", ") : String(val || "");
  }

  function promotersDisplay(item = {}) {
    const val = item.promoters || item.promotionGroup;
    return Array.isArray(val) ? val.join(", ") : String(val || "");
  }

  function requiredDatapoints(item = {}) {
    const api = window.FLOQRDiscoveryGates;
    const catalog = api?.IMPORT_GATE_FIELDS || [];
    const event = api?.isEventRecord ? api.isEventRecord(item) : isDaytimeRecord(item) || isComedyRecord(item);
    const rule = api?.publishingRuleFor ? api.publishingRuleFor(item, gateBundle()) : null;
    const map = rule?.fields || (event ? (importGates.event || {}) : (importGates.venue || {}));
    const rows = catalog.filter(field => {
      if (field.appliesTo === "venue" && event) return false;
      if (field.appliesTo === "event" && !event) return false;
      if (field.key === "phone" || field.key === "email") return false;
      return map[field.key] === 1;
    }).map(field => {
      const ok = api?.datapointPresent ? api.datapointPresent(item, field.key) : false;
      const label = event && field.key === "promoters" ? "Organizer(s) / Promoter(s)" : field.label;
      return [field.key, label, ok];
    });
    const contactMode = rule?.contactMode || "phoneOrEmail";
    if (contactMode === "phoneOrEmail") {
      const ok = !!(api?.datapointPresent?.(item, "phone") || api?.datapointPresent?.(item, "email"));
      rows.push(["contact", "Phone or Email", ok]);
    } else if (contactMode === "phone" || contactMode === "email") {
      const key = contactMode;
      rows.push([key, key === "phone" ? "Phone" : "Email", !!api?.datapointPresent?.(item, key)]);
    }
    return rows;
  }

  function gateBundle() {
    return {publishingRules, ...importGates};
  }

  function missingDatapoints(item = {}) {
    if (window.FLOQRDiscoveryGates?.missingDatapoints) {
      return window.FLOQRDiscoveryGates.missingDatapoints(item, gateBundle());
    }
    return requiredDatapoints(item).filter(([, , ok]) => !ok).map(([, label]) => label);
  }

  function writeDiscoveryLog(action, message, details) {
    window.FLOQRLog?.write?.({
      category: "aiCrawl",
      action,
      message,
      details: details || null,
      source: "master-admin"
    });
  }

  function datapointChecklist(item = {}) {
    const rows = requiredDatapoints(item);
    return `<div class="tag-row">${rows.map(([, label, ok]) => `<span>${ok ? "Pass" : "Missing"}: ${esc(label)}</span>`).join("")}</div>`;
  }

  function discoverySortMs(item = {}) {
    const created = item.createdAt;
    const createdMs = created && typeof created.toMillis === "function"
      ? created.toMillis()
      : (created && created.seconds ? created.seconds * 1000 : Number(item.createdAtMs || 0));
    const collected = Date.parse(item.collectedAtIso || item.collectedAtLabel || "") || 0;
    return Number(createdMs || collected || 0);
  }

  async function getCollectionSafe(name, limit = 500, orderByField = "") {
    try {
      let query = db.collection(name);
      if (orderByField) query = query.orderBy(orderByField, "desc");
      const snap = await query.limit(limit).get();
      const rows = snap.docs.map(d => ({id:d.id, ...d.data()}));
      /* orderBy skips docs missing that field and returns [] without throwing. */
      if (orderByField && !rows.length) {
        const fallback = await db.collection(name).limit(limit).get();
        return fallback.docs.map(d => ({id:d.id, ...d.data()}))
          .sort((a, b) => discoverySortMs(b) - discoverySortMs(a));
      }
      return rows;
    } catch(e) {
      // Unordered limit returns document-id order and hides recent crawl writes.
      if (orderByField) {
        console.warn(`Ordered read failed for ${name} (${orderByField}); falling back unordered:`, e.message);
        try {
          const snap = await db.collection(name).limit(limit).get();
          return snap.docs.map(d => ({id:d.id, ...d.data()}))
            .sort((a, b) => discoverySortMs(b) - discoverySortMs(a));
        } catch (fallbackError) {
          console.warn(`Could not read ${name}:`, fallbackError.message);
          return [];
        }
      }
      console.warn(`Could not read ${name}:`, e.message);
      return [];
    }
  }

  async function ensureDiscoveryDefaults() {
    if (!db) return;
    try {
      const criteriaRef = db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating");
      const criteriaSnap = await criteriaRef.get();
      if (!criteriaSnap.exists) {
        await criteriaRef.set({...DEFAULT_CRITERIA, createdAt:nowField(), updatedAt:nowField()});
      } else {
        const data = criteriaSnap.data() || {};
        const patch = {};
        if (!data.importGates) patch.importGates = DEFAULT_CRITERIA.importGates;
        if (!data.publishingRules) patch.publishingRules = DEFAULT_CRITERIA.publishingRules;
        if (!data.pastEventPolicy) patch.pastEventPolicy = DEFAULT_CRITERIA.pastEventPolicy;
        if (Object.keys(patch).length) await criteriaRef.set({...patch, updatedAt:nowField()}, {merge:true});
      }
      for (const source of DEFAULT_SOURCES) {
        const id = slug(source.sourceName);
        await db.collection("aiDiscoverySources").doc(id).set({
          ...source,
          createdAt:nowField(),
          updatedAt:nowField()
        }, {merge:true});
      }
    } catch(e) {
      console.warn("Discovery defaults skipped:", e.message);
    }
  }

  function queueField(item, field, label, wide, valueOverride) {
    const value = valueOverride !== undefined
      ? valueOverride
      : (Array.isArray(item[field]) ? item[field].join(", ") : queueText(item, field));
    return `<label class="${wide ? "wide-field" : ""}">${esc(label)}<input data-queue-field="${esc(field)}" value="${esc(value)}"/></label>`;
  }

  function sourceConfirmationsHtml(item = {}) {
    const sc = item.sourceConfirmations;
    if (!sc || typeof sc !== "object") return "";
    const flags = [];
    if (sc.googlePlaces) flags.push("Google Places");
    if (sc.publicPage) flags.push("Public page");
    if (sc.eventbrite) flags.push("Eventbrite");
    const tm = sc.ticketmaster;
    if (tm === true) flags.push("Ticketmaster");
    else if (tm === "later") flags.push("Ticketmaster (later)");
    if (!flags.length) return "";
    return `<p class="sub small"><strong>Source confirmation:</strong> ${esc(flags.join(" · "))}</p>`;
  }

  function queueTextArea(item, field, label) {
    return `<label class="wide-field">${esc(label)}<textarea data-queue-field="${esc(field)}" rows="3">${esc(queueText(item, field))}</textarea></label>`;
  }

  function sourceLinksHtml(item = {}) {
    const links = Array.isArray(item.sourceSearchLinks) ? item.sourceSearchLinks : [];
    if (!links.length) return "";
    return `<div class="queue-actions">${links.map(link => `<a class="buttonlike" target="_blank" href="${esc(link.href)}">${esc(link.label || "Open source")}</a>`).join("")}</div>`;
  }

  function parsedDataFallback(item = {}) {
    return {
      proposedType:item.proposedType || "",
      proposedTitle:item.proposedTitle || item.proposedLocationName || "",
      proposedDescription:item.proposedDescription || item.aiSummary || "",
      proposedDate:item.proposedDate || "",
      proposedTime:item.proposedTime || "",
      proposedLocationName:item.proposedLocationName || "",
      proposedAddress:item.proposedAddress || item.address || "",
      streetAddress:item.streetAddress || item.addressLine1 || String(item.proposedAddress || item.address || "").split(",")[0].trim(),
      city:item.city || "",
      stateRegion:item.stateRegion || item.region || "",
      postalCode:item.postalCode || item.zipCode || "",
      country:item.country || "",
      telephone:item.telephone || item.phone || "",
      officialWebsite:item.officialWebsite || item.website || "",
      email:item.email || "",
      sourceUrl:item.sourceUrl || "",
      ticketUrl:item.ticketUrl || "",
      categories:item.categories || [],
      genres:item.genres || [],
      artistsOrDjs:item.artistsOrDjs || item.artists || item.djs || [],
      promoters:item.promoters || [],
      promotionGroup:item.promotionGroup || "",
      socialMediaHandles:item.socialMediaHandles || {instagram:"", x:"", tiktok:"", facebook:"", floqrHandle:""},
      sourceConfirmations:item.sourceConfirmations || {},
      amenities:item.amenities || [],
      agePolicy:item.agePolicy || "",
      dressCode:item.dressCode || "",
      cuisine:item.cuisine || "",
      tagline:item.tagline || "",
      hours:item.hours || "",
      hoursStructured:item.hoursStructured || null,
      timeZone:item.timeZone || "",
      menuUrl:item.menuUrl || "",
      reservationsUrl:item.reservationsUrl || "",
      contactUrl:item.contactUrl || "",
      missingDatapoints:item.missingDatapoints || [],
      crawlResultStatus:item.crawlResultStatus || "",
      venueDatapointsCaptured:item.venueDatapointsCaptured || null
    };
  }

  function auditDetailsHtml(item = {}) {
    const raw = item.rawCrawlInput || item.initialCrawlData || {
      note:"No source snapshot was saved on this older record.",
      sourceUrl:item.sourceUrl || "",
      searchQuery:item.searchQuery || "",
      discoveryMode:item.discoveryMode || ""
    };
    const parsed = item.parsedData || parsedDataFallback(item);
    return `<div class="profile-grid">
      <details class="admin-detail wide-field">
        <summary>Advanced: source snapshot</summary>
        <pre class="diagnostic-json">${esc(JSON.stringify(raw, null, 2))}</pre>
      </details>
      <details class="admin-detail wide-field">
        <summary>Advanced: what FLOQR understood</summary>
        <pre class="diagnostic-json">${esc(JSON.stringify(parsed, null, 2))}</pre>
      </details>
    </div>`;
  }

  function readinessBanner(item = {}, missing = []) {
    const status = String(item.status || "pendingReview");
    if (status === "needsResearch") {
      return `<p class="sub small"><strong>Needs research.</strong> Someone still needs to look up: ${esc((item.missingDatapoints || missing).join(", ") || "contact or lineup details")}.</p>`;
    }
    if (missing.length) {
      return `<p class="sub small"><strong>Still need:</strong> ${esc(missing.join(", "))} — fill the fields below, or choose Needs research.</p>`;
    }
    return `<p class="sub small"><strong>Ready to publish</strong> after a final source check.</p>`;
  }

  function queueCard(item, index) {
    item = {...parsedDataFallback(item), ...item};
    const missing = missingDatapoints(item);
    const duplicateBlocks = item.duplicateFlag && item.crawlScope !== "updates-only";
    const ready = missing.length === 0 && !duplicateBlocks && String(item.status || "pendingReview") !== "approved";
    const collected = formatCollectedAt(item);
    return `<div class="queue-item ai-discovery-item${item.duplicateFlag ? " is-duplicate" : ""}" data-queue-index="${index}" data-queue-id="${esc(item.id || "")}" data-onboard-ready="${ready ? "1" : "0"}">
      <div class="club-option-head">
        <div>
          <label class="consent-line"><input type="checkbox" data-onboard-select ${ready ? "" : "disabled"} aria-label="Select for mass onboard"/> ${ready ? "Ready — select to onboard" : "Not ready to onboard"}</label>
          <strong>${esc(item.proposedTitle || item.proposedLocationName || "Untitled discovery")}</strong>
          <p>${esc(recordKind(item))} - ${esc(window.FLOQRAddress?.publicLocation(item) || [item.city, item.country].filter(Boolean).join(", "))}</p>
          <p class="discovery-meta">${collected ? `Collected ${esc(collected)}` : "Collected time unavailable"}${item.socialPagesFetched?.length ? ` · Social pages checked: ${esc(item.socialPagesFetched.length)}` : ""}</p>
          ${duplicateBlocks ? `<p class="sub small"><strong>Do not import as a new club.</strong> Same establishment as ${esc(item.duplicateMatch?.matchName || item.duplicateMatch?.matchId || "an existing listing")} (${esc((item.duplicateReasons || []).join(", ") || "address, name, or phone")}). Use Updates only or Mark Duplicate.</p>` : ""}
          ${missing.length ? `<p class="sub small"><strong>Missing datapoints:</strong> ${esc(missing.join(", "))}</p>` : `<p class="sub small"><strong>Onboard ready</strong> — import datapoints Master Admin selected are present.</p>`}
        </div>
        <div>
          <span class="status-pill">${esc(item.aiStarRating || 3)} stars / ${esc(Math.round(Number(item.aiConfidenceScore || 0) * 100))}%</span>
          ${crawlScopeBadge(item)}
        </div>
      </div>
      <p>${esc(item.proposedDescription || item.aiSummary || "No description yet.")}</p>
      ${readinessBanner(item, missing)}
      ${sourceConfirmationsHtml(item)}
      ${datapointChecklist(item)}
      ${item.venueDatapointsCaptured ? `<p class="sub small"><strong>Venue public-profile datapoints captured:</strong> ${esc(item.venueDatapointsCaptured.capturedCount || 0)} / ${(window.FLOQRVenueDatapoints?.VENUE_PUBLIC_PROFILE_DATAPOINTS || []).length || 40}</p>` : ""}
      ${window.FLOQRVenueDatapoints?.checklistHtml ? window.FLOQRVenueDatapoints.checklistHtml() : ""}
      ${sourceLinksHtml(item)}
      <div class="profile-grid">
        ${queueField(item, "proposedType", "Type")}
        ${queueField(item, "proposedTitle", "Name")}
        ${queueTextArea(item, "description", "Description")}
        ${queueField(item, "tagline", "Tagline")}
        ${queueField(item, "proposedDate", "Date")}
        ${queueField(item, "proposedTime", "Time")}
        ${queueField(item, "proposedLocationName", "Location name")}
        ${queueField(item, "streetAddress", "Street address", true)}
        ${queueField(item, "phone", "Phone")}
        ${queueField(item, "website", "Official website")}
        ${queueField(item, "email", "Email")}
        ${queueField(item, "city", "City")}
        ${queueField(item, "stateRegion", "State / region")}
        ${queueField(item, "postalCode", "Postal code")}
        ${queueField(item, "country", "Country")}
        ${queueField(item, "categories", "Categories", true)}
        ${queueField(item, "genres", "Genres", true)}
        ${queueField(item, "artistsOrDjs", "DJ(s)/Artist(s)", true, artistsOrDjsDisplay(item))}
        ${queueField(item, "promoters", "Promoter(s)", true, promotersDisplay(item))}
        ${queueField(item, "instagram", "Instagram", false, item.socialMediaHandles?.instagram || item.instagramHandle || "")}
        ${queueField(item, "facebook", "Facebook", false, item.socialMediaHandles?.facebook || "")}
        ${queueField(item, "tiktok", "TikTok", false, item.socialMediaHandles?.tiktok || "")}
        ${queueField(item, "x", "X / Twitter", false, item.socialMediaHandles?.x || "")}
        ${queueField(item, "amenities", "Amenities", true, Array.isArray(item.amenities) ? item.amenities.join(", ") : item.amenities || "")}
        ${queueField(item, "agePolicy", "Age policy")}
        ${queueField(item, "dressCode", "Dress code")}
        ${queueField(item, "cuisine", "Cuisine / concept")}
        ${queueField(item, "hours", "Hours summary", true)}
        ${queueField(item, "timeZone", "Time zone")}
        ${queueField(item, "menuUrl", "Menu URL", true)}
        ${queueField(item, "reservationsUrl", "Reservations URL", true)}
        ${queueField(item, "contactUrl", "Contact URL", true)}
        ${queueField(item, "sourceUrl", "Source URL", true)}
        ${queueField(item, "ticketUrl", "Ticket URL", true)}
      </div>
      ${auditDetailsHtml(item)}
      ${item.aiRatingReasons?.length ? `<div class="tag-row">${item.aiRatingReasons.map(x => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
      <div class="queue-actions">
        <button type="button" class="primary" data-discovery-action="publish"${(missing.length || duplicateBlocks) ? " disabled" : ""}>Publish</button>
        <button type="button" data-discovery-action="save">Save</button>
        <button type="button" data-discovery-action="needs-research">Needs research</button>
        <button type="button" data-discovery-action="reject">Reject</button>
        <button type="button" data-discovery-action="duplicate">Mark Duplicate</button>
        <button type="button" data-discovery-action="delete">Delete</button>
        ${item.sourceUrl || item.website ? `<button type="button" data-discovery-action="gemini-fill">Fill missing with Gemini</button>` : ""}
        ${item.sourceUrl ? `<a class="buttonlike" target="_blank" href="${esc(item.sourceUrl)}">Open source</a>` : ""}
      </div>
    </div>`;
  }

  function renderOnboardReport(rows = []) {
    const wrap = byId("aiDiscoveryOnboardReport");
    if (!wrap) return;
    const pending = rows.filter(isOpenStatus);
    if (!pending.length) {
      wrap.innerHTML = "<p class='sub'>No pending discovery records in this filter.</p>";
      return;
    }
    const scored = pending.map(item => {
      const merged = {...parsedDataFallback(item), ...item};
      const missing = missingDatapoints(merged);
      return {
        item: merged,
        missing,
        ready: missing.length === 0 && !(merged.duplicateFlag && merged.crawlScope !== "updates-only"),
        country: merged.country || "—",
        city: merged.city || "—",
        genre: Array.isArray(merged.genres) ? merged.genres.join(", ") : String(merged.genres || "—"),
        name: merged.proposedTitle || merged.proposedLocationName || "Untitled",
        type: recordKind(merged),
        collected: formatCollectedAt(merged) || "—"
      };
    }).sort((a, b) =>
      a.country.localeCompare(b.country) ||
      a.city.localeCompare(b.city) ||
      a.genre.localeCompare(b.genre) ||
      a.name.localeCompare(b.name)
    );
    const readyN = scored.filter(r => r.ready).length;
    const missingFreq = {};
    scored.forEach(r => r.missing.forEach(m => { missingFreq[m] = (missingFreq[m] || 0) + 1; }));
    const freqRows = Object.entries(missingFreq).sort((a, b) => b[1] - a[1])
      .map(([label, count]) => `<tr><td>${esc(label)}</td><td>${esc(count)}</td></tr>`).join("");
    wrap.innerHTML = `
      <p class="sub small"><strong>Onboard readiness:</strong> ${esc(readyN)} ready · ${esc(scored.length - readyN)} missing datapoints · ${esc(scored.length)} pending shown</p>
      ${freqRows ? `<details class="admin-detail"><summary>Missing datapoint frequency</summary><div class="discovery-queue-table-wrap"><table class="discovery-queue-table is-compact"><thead><tr><th>Datapoint</th><th>Count</th></tr></thead><tbody>${freqRows}</tbody></table></div></details>` : ""}
      <div class="discovery-queue-table-wrap">
        <table class="discovery-queue-table">
          <thead>
            <tr>
              <th>Country</th>
              <th>City</th>
              <th>Genre</th>
              <th>Name</th>
              <th>Type</th>
              <th>Collected</th>
              <th>Ready</th>
              <th>Missing</th>
            </tr>
          </thead>
          <tbody>
            ${scored.slice(0, 150).map(r => `<tr class="${r.ready ? "is-ready" : ""}">
              <td>${esc(r.country)}</td>
              <td>${esc(r.city)}</td>
              <td>${esc(r.genre)}</td>
              <td class="discovery-name">${esc(r.name)}</td>
              <td>${esc(r.type)}</td>
              <td>${esc(r.collected)}</td>
              <td>${r.ready ? "Yes" : "No"}</td>
              <td class="discovery-missing">${esc(r.missing.join(", ") || "—")}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>${scored.length > 150 ? `<p class="sub small">First 150 of ${esc(scored.length)} shown. Use the City or Onboard readiness filter to narrow the list.</p>` : ""}`;
  }

  function renderQueueCards() {
    const wrap = byId("aiDiscoveryQueueList");
    if (!wrap) return;
    const readiness = byId("aiDiscoveryReadinessFilter")?.value || "all";
    queueRows = allQueueRows.filter(item => {
      if (countryFilter !== "all" && countryKey(item) !== countryFilter) return false;
      // Possible duplicates wait on the Duplicates page, not among the records to fill in.
      if (readiness === "all") return !(item.duplicateFlag && isOpenStatus(item));
      const merged = {...parsedDataFallback(item), ...item};
      if (readiness === "duplicates") return !!merged.duplicateFlag;
      const missing = missingDatapoints(merged);
      const duplicateBlocks = merged.duplicateFlag && merged.crawlScope !== "updates-only";
      if (readiness === "ready") return missing.length === 0 && !duplicateBlocks;
      if (readiness === "notReady") return missing.length > 0 || duplicateBlocks;
      return true;
    });
    renderOnboardReport(allQueueRows);
    const shown = queueRows.slice(0, queuePageSize);
    const more = queueRows.length - shown.length;
    const held = readiness === "all"
      ? allQueueRows.filter(item => item.duplicateFlag && isOpenStatus(item) && (countryFilter === "all" || countryKey(item) === countryFilter)).length
      : 0;
    const heldNote = held
      ? `<p class="sub small">${esc(held)} possible duplicate(s) are not listed here. <button type="button" data-ai-crawl-open="duplicates">Check duplicates</button></p>`
      : "";
    wrap.innerHTML = heldNote + (queueRows.length
      ? shown.map(queueCard).join("") + (more > 0
        ? `<p class="queue-actions"><button type="button" data-queue-more>Show ${esc(Math.min(QUEUE_PAGE, more))} more (${esc(more)} not shown)</button></p>`
        : "")
      : "<p class='sub'>No discovery records matched.</p>");
    wrap.querySelector("[data-queue-more]")?.addEventListener("click", () => {
      queuePageSize += QUEUE_PAGE;
      renderQueueCards();
    });
    wrap.querySelectorAll("[data-discovery-action]").forEach(button => {
      const card = button.closest(".ai-discovery-item");
      const item = queueRows[Number(card.dataset.queueIndex)];
      button.addEventListener("click", async () => {
        const action = button.dataset.discoveryAction;
        if (action === "publish" || action === "approve") return approveQueueItem(card, item);
        if (action === "save") return saveQueueItem(card, item);
        if (action === "needs-research") return markNeedsResearch(card, item);
        if (action === "reject") return setQueueStatus(item, "rejected");
        if (action === "duplicate") return markDuplicate(item);
        if (action === "gemini-fill") return geminiFillFromSource(item);
        if (action === "delete" && confirm("Remove this discovery card from active review?")) return setQueueStatus(item, "deleted");
      });
    });
  }

  function readEditedQueueItem(card, original) {
    const next = {...original};
    card.querySelectorAll("[data-queue-field]").forEach(input => {
      const field = input.dataset.queueField;
      const value = input.value.trim();
      if (["categories", "genres", "artistsOrDjs", "promoters", "amenities"].includes(field)) next[field] = splitCSV(value);
      else if (field === "instagram" || field === "facebook" || field === "tiktok" || field === "x") {
        next.socialMediaHandles = {...(next.socialMediaHandles || {}), [field]: value};
        if (field === "instagram") next.instagramHandle = value;
      } else if (field === "description") {
        next.proposedDescription = value;
        next.aiSummary = value || next.aiSummary;
      } else if (field === "name") {
        next.proposedTitle = value;
      } else if (field === "phone") {
        next.telephone = value;
        next.phone = value;
      } else if (field === "website") {
        next.officialWebsite = value;
        next.website = value;
      } else {
        next[field] = value;
      }
    });
    next.missingDatapoints = missingDatapoints(next);
    const addressRecord = {streetAddress:next.streetAddress || next.proposedAddress || "", city:next.city || "", stateRegion:next.stateRegion || "", postalCode:next.postalCode || "", country:next.country || ""};
    next.streetAddress = addressRecord.streetAddress;
    next.proposedAddress = window.FLOQRAddress?.fullAddress(addressRecord) || [addressRecord.streetAddress, addressRecord.city, addressRecord.stateRegion, addressRecord.postalCode, addressRecord.country].filter(Boolean).join(", ");
    next.fullAddress = next.proposedAddress;
    next.locationLabel = window.FLOQRAddress?.publicLocation(addressRecord) || [addressRecord.city, addressRecord.country].filter(Boolean).join(", ");
    next.crawlResultStatus = next.missingDatapoints.length ? "missing-required-datapoints" : "ready-for-approval";
    return next;
  }

  /** Same rule as functions/discovery-auto-approve.js protectLiveClub — keep the two in step. */
  const LIVE_CLUB_PROTECTED_FIELDS = [
    "clubOwnershipStatus", "status", "active", "visibility", "publicProfileType", "publicProfilePublished",
    "publicProfileSections", "subscriptionRequiredForPublicProfileEdits", "requiredProfileDatapointsComplete",
    "autoApproved", "publishConfidence", "approvedFromDiscoveryQueueId", "locationId", "createdAt"
  ];
  const LIVE_CLUB_DYNAMIC_FIELDS = ["artistsOrDjs", "promoters", "promotionGroup", "genres", "publicSearchKeywords", "activityStatus", "updatedAt"];
  function protectLiveClub(payload = {}, existing = {}) {
    const out = {};
    Object.entries(payload).forEach(([key, value]) => {
      if (LIVE_CLUB_PROTECTED_FIELDS.includes(key)) return;
      // Values the venue itself confirmed on its update form.
      if (key === "ownerConfirmedFields" || (existing.ownerConfirmedFields || []).includes(key)) return;
      if (LIVE_CLUB_DYNAMIC_FIELDS.includes(key)) {
        if (!(Array.isArray(value) && !value.length) && value !== "") out[key] = value;
        return;
      }
      const current = existing[key];
      const empty = current == null || current === "" || (Array.isArray(current) && !current.length)
        || (typeof current === "object" && !Array.isArray(current) && !Object.keys(current).length);
      if (empty) out[key] = value;
    });
    return out;
  }

  /** Live club for a queue row: the onboarded listing, else the club with the same Google Places id. */
  async function liveClubIdFor(edited = {}) {
    if (edited.crawlScope === "updates-only" && edited.onboardedListingId) return edited.onboardedListingId;
    if (edited.locationId) return edited.locationId;
    const placesId = String(edited.parentPlacesId || edited.placesId || "").replace(/^places\//i, "");
    if (!placesId) return "";
    try {
      const snap = await db.collection("clubLocations").where("placesId", "==", placesId).limit(1).get();
      return snap.empty ? "" : snap.docs[0].id;
    } catch (error) {
      return "";
    }
  }

  /**
   * Canonical event dates from what the reviewer sees: local date + time at the venue.
   * Keeps the crawler's eventStartIso when the reviewer did not change the date or time.
   */
  function reviewedEventDates(edited = {}, original = {}) {
    const life = window.FLOQREventLifecycle;
    const date = String(edited.proposedDate || "").trim();
    const time = String(edited.proposedTime || "").trim();
    const unchanged = date === String(original.proposedDate || "").trim() && time === String(original.proposedTime || "").trim();
    if (unchanged && edited.eventStartIso && edited.eventDate && edited.eventTimeZone) {
      return {
        eventDate: edited.eventDate, eventTime: edited.eventTime || "", eventDay: edited.eventDay || "",
        eventTimeZone: edited.eventTimeZone, eventStartIso: edited.eventStartIso, eventEndIso: edited.eventEndIso || ""
      };
    }
    // Older queue rows stored the time as "22:00 UTC": keep their instant, show it in venue-local time.
    if (unchanged && time && edited.eventStartIso && life?.instantDateFields) {
      const fromInstant = life.instantDateFields(edited.eventStartIso, life.zoneFor(edited), edited.eventEndIso || "");
      if (fromInstant) return fromInstant;
    }
    const fields = life?.localDateFields ? life.localDateFields(date, time, life.zoneFor(edited)) : null;
    return fields || {eventDate: date, eventTime: time, eventDay: "", eventTimeZone: "", eventStartIso: "", eventEndIso: ""};
  }

  function eventStartedLongAgo(dates = {}) {
    const life = window.FLOQREventLifecycle;
    return !!(life && life.lifecycle(dates) === "past");
  }

  async function publishDiscoveryRecord(edited, itemId, original = {}) {
    const api = window.FLOQRDiscoveryGates;
    const decision = api?.publishBlockers ? api.publishBlockers(edited, gateBundle()) : {
      ok: !missingDatapoints(edited).length && !(edited.duplicateFlag && edited.crawlScope !== "updates-only"),
      blockers: missingDatapoints(edited)
    };
    if (!decision.ok) {
      writeDiscoveryLog("publish_blocked", `Blocked ${edited.proposedTitle || itemId}`, {blockers: decision.blockers, id: itemId});
      return { ok: false, missing: decision.blockers || decision.missing || [] };
    }
    const proposedType = String(edited.proposedType || "").toLowerCase();
    const isVenue = edited.entityKind === "venue" || /club|venue|lounge|beach|bar|rooftop/.test(proposedType);
    const liveClubId = await liveClubIdFor(edited);
    const dates = isVenue ? {} : reviewedEventDates(edited, original);
    const artists = api?.artistNames ? api.artistNames(edited.artistsOrDjs || []) : (edited.artistsOrDjs || []);
    if (!isVenue && eventStartedLongAgo(dates)) {
      writeDiscoveryLog("publish_blocked", `Blocked past event ${edited.proposedTitle || itemId}`, {id: itemId, eventDate: dates.eventDate});
      return {ok: false, missing: ["Date is in the past (only current or future events can be published)"]};
    }
    // Venues: an existing club with the same Google Places id keeps its id (no second listing).
    // Events: the date is part of the id so a weekly night never overwrites last week's.
    const id = isVenue
      ? (liveClubId || slug(`${edited.proposedTitle || edited.proposedLocationName || "listing"}-${edited.city || ""}-${edited.country || ""}`))
      : slug(`${edited.proposedTitle || "event"}-${edited.city || ""}-${dates.eventDate || edited.country || ""}`);
    const venueType = proposedType.includes("beach") ? "beach-club" : proposedType.includes("rooftop") ? (proposedType.includes("bar") ? "rooftop-bar" : "rooftop-lounge") : proposedType.includes("lounge") ? "lounge" : proposedType.includes("bar") ? "bar" : "club";
    const enriched = window.FLOQRVenueDatapoints?.enrichVenueRecord?.(edited, {html: "", text: `${edited.proposedDescription || ""} ${edited.hours || ""}`}) || edited;
    const venueCore = window.FLOQRVenueDatapoints?.clubLocationPayloadFromDiscovery?.(enriched, {type: venueType}) || {};
    const payload = isVenue ? {
      ...venueCore,
      locationLabel:window.FLOQRAddress?.publicLocation(enriched) || [enriched.city, enriched.country].filter(Boolean).join(", "),
      activityStatus:"Approved from AI discovery",
      active:true,
      status:"active",
      visibility:"public",
      clubOwnershipStatus:"unclaimed",
      publicProfileType:"club",
      subscriptionRequiredForPublicProfileEdits:true,
      requiredProfileDatapointsComplete:true,
      publicSearchKeywords:[enriched.proposedTitle, enriched.proposedLocationName, enriched.city, enriched.country, ...(enriched.categories || []), ...(enriched.genres || []), ...(enriched.amenities || [])].filter(Boolean),
      approvedFromDiscoveryQueueId:itemId,
      sourceUrl:enriched.sourceUrl || "",
      updatedAt:nowField()
    } : {
      eventName:edited.proposedTitle || id,
      eventDate:dates.eventDate || "",
      eventTime:dates.eventTime || "",
      eventDay:dates.eventDay || "",
      eventTimeZone:dates.eventTimeZone || "",
      eventStartIso:dates.eventStartIso || "",
      eventEndIso:dates.eventEndIso || "",
      lifecycleStatus:"upcoming",
      locationId:liveClubId || "",
      clubLocationId:liveClubId || "",
      artistsOrDjs:artists,
      artists,
      promoters:edited.promoters || [],
      placesId:String(edited.parentPlacesId || edited.placesId || "").replace(/^places\//i, ""),
      locationName:edited.proposedLocationName || "",
      description:edited.proposedDescription || edited.aiSummary || "",
      address:edited.proposedAddress || "",
      streetAddress:edited.streetAddress || edited.proposedAddress || "",
      addressLine1:edited.streetAddress || edited.proposedAddress || "",
      fullAddress:edited.fullAddress || edited.proposedAddress || "",
      postalCode:edited.postalCode || "",
      city:edited.city || "",
      region:edited.stateRegion || "",
      stateRegion:edited.stateRegion || "",
      country:edited.country || "",
      officialWebsite:edited.officialWebsite || "",
      website:edited.officialWebsite || "",
      email:edited.email || "",
      telephone:edited.telephone || "",
      phone:edited.telephone || "",
      categories:edited.categories || [],
      category:/comedy/i.test([edited.proposedTitle, edited.categories].flat().join(" ")) ? "Comedy" : "Event",
      genres:edited.genres || [],
      ticketProvider:edited.ticketProvider || "Ticketmaster/Eventbrite/resale partner ready",
      ticketUrl:edited.ticketUrl || edited.sourceUrl || "",
      ticketResalePartner:edited.ticketResalePartner || "",
      sourceUrl:edited.sourceUrl || "",
      active:true,
      status:"active",
      visibility:"public",
      approvedFromDiscoveryQueueId:itemId,
      updatedAt:nowField()
    };
    // A club that is already live (same Places id or onboarded) keeps its owner (claimed /
    // unclaimed), status, profile switches and every field it already has; publish only fills gaps.
    let writePayload = payload;
    if (isVenue) {
      const liveSnap = await db.collection("clubLocations").doc(id).get();
      if (liveSnap.exists) writePayload = protectLiveClub(payload, liveSnap.data() || {});
    }
    await db.collection(isVenue ? "clubLocations" : "events").doc(id).set(writePayload, {merge:true});
    await db.collection("aiDiscoveryQueue").doc(itemId).set({
      ...edited,
      status:"approved",
      missingDatapoints:[],
      crawlResultStatus:"approved",
      reviewedByUid:auth.currentUser?.uid || "",
      reviewedAt:nowField(),
      approvedCollection:isVenue ? "clubLocations" : "events",
      approvedRecordId:id,
      updatedAt:nowField()
    }, {merge:true});
    if (window.FLOQRAIIndex) {
      const indexRecord = isVenue ? window.FLOQRAIIndex.clubLocationIndexRecord(id, payload) : window.FLOQRAIIndex.eventIndexRecord(id, payload);
      await window.FLOQRAIIndex.upsertAiIndex(db, `${indexRecord.sourceType}_${id}`, indexRecord);
    }
    writeDiscoveryLog("publish", `Published ${payload.locationName || payload.eventName || id}`, {
      collection: isVenue ? "clubLocations" : "events",
      id,
      crawlType: edited.proposedType || ""
    });
    return { ok: true, approvedRecordId: id, collection: isVenue ? "clubLocations" : "events" };
  }

  async function approveQueueItem(card, item) {
    const edited = readEditedQueueItem(card, item);
    const result = await publishDiscoveryRecord(edited, item.id, item);
    if (!result.ok) {
      await db.collection("aiDiscoveryQueue").doc(item.id).set({
        ...edited,
        missingDatapoints: result.missing,
        crawlResultStatus: "missing-required-datapoints",
        updatedAt:nowField()
      }, {merge:true});
      setStatus(`Cannot publish yet. Still need: ${result.missing.join(", ")}. Save your edits, or use Needs research if you will come back later.`);
      alert(`Cannot publish yet.\n\nStill need: ${result.missing.join(", ")}\n\nSave keeps the card in review. Fill those fields, then Publish.`);
      invalidateCrawlData();
    await loadDiscoveryQueue();
      return;
    }
    setStatus("Published discovery record.");
    invalidateCrawlData();
    await loadDiscoveryQueue();
  }

  async function saveQueueItem(card, item) {
    const edited = readEditedQueueItem(card, item);
    const missing = missingDatapoints(edited);
    const duplicateBlocks = edited.duplicateFlag && edited.crawlScope !== "updates-only";
    const status = String(item.status || "pendingReview");
    const keepStatus = status === "needsResearch" ? "needsResearch" : "pendingReview";
    await db.collection("aiDiscoveryQueue").doc(item.id).set({
      ...edited,
      status: keepStatus,
      missingDatapoints: missing,
      crawlResultStatus: duplicateBlocks
        ? "possible-duplicate"
        : (missing.length ? "missing-required-datapoints" : "ready-for-approval"),
      lastSavedByUid: auth.currentUser?.uid || "",
      lastSavedAt: nowField(),
      updatedAt: nowField()
    }, {merge: true});
    writeDiscoveryLog("queue_write", `Saved ${edited.proposedTitle || item.id} without publishing`, {
      id: item.id,
      missing,
      status: keepStatus
    });
    setStatus(missing.length
      ? `Saved. Still need: ${missing.join(", ")} — not published.`
      : "Saved. Card is ready — Publish when you want it live.");
    invalidateCrawlData();
    await loadDiscoveryQueue();
  }

  function selectedOnboardCards() {
    const wrap = byId("aiDiscoveryQueueList");
    if (!wrap) return [];
    return [...wrap.querySelectorAll(".ai-discovery-item")].filter(card => {
      const box = card.querySelector("[data-onboard-select]");
      return box && box.checked && !box.disabled;
    });
  }

  function selectAllReadyForOnboard() {
    const wrap = byId("aiDiscoveryQueueList");
    if (!wrap) return;
    wrap.querySelectorAll("[data-onboard-select]:not(:disabled)").forEach(box => { box.checked = true; });
    setStatus(`Selected ${wrap.querySelectorAll("[data-onboard-select]:checked").length} ready discovery card(s).`);
  }

  function clearOnboardSelection() {
    const wrap = byId("aiDiscoveryQueueList");
    if (!wrap) return;
    wrap.querySelectorAll("[data-onboard-select]").forEach(box => { box.checked = false; });
    setStatus("Cleared mass-onboard selection.");
  }

  async function massOnboardSelected() {
    const cards = selectedOnboardCards();
    if (!cards.length) {
      setStatus("Select one or more ready discovery cards first.");
      alert("Select one or more ready discovery cards first.");
      return;
    }
    if (!confirm(`Onboard ${cards.length} ready club/event record(s) to live listings?`)) return;
    let ok = 0;
    const blocked = [];
    for (const card of cards) {
      const item = queueRows[Number(card.dataset.queueIndex)];
      if (!item?.id) continue;
      const edited = readEditedQueueItem(card, item);
      const result = await publishDiscoveryRecord(edited, item.id, item);
      if (result.ok) ok += 1;
      else blocked.push(`${edited.proposedTitle || item.id}: ${result.missing.join(", ")}`);
    }
    setStatus(ok
      ? `Mass onboard complete: ${ok} published${blocked.length ? `; ${blocked.length} skipped (still missing datapoints)` : ""}.`
      : `Mass onboard skipped. Still missing datapoints on selected cards.`);
    if (blocked.length) alert(`Skipped ${blocked.length} card(s):\n\n${blocked.slice(0, 12).join("\n")}${blocked.length > 12 ? "\n…" : ""}`);
    invalidateCrawlData();
    await loadDiscoveryQueue();
  }

  async function markNeedsResearch(card, item) {
    const edited = readEditedQueueItem(card, item);
    const missing = missingDatapoints(edited);
    await db.collection("aiDiscoveryQueue").doc(item.id).set({
      ...edited,
      status: "needsResearch",
      missingDatapoints: missing,
      crawlResultStatus: "needs-research",
      followUpRequestedAt: nowField(),
      followUpRequestedByUid: auth.currentUser?.uid || "",
      reviewedByUid: auth.currentUser?.uid || "",
      reviewedAt: nowField(),
      updatedAt: nowField()
    }, {merge:true});
    setStatus(missing.length
      ? `Marked for research. Still need: ${missing.join(", ")}.`
      : "Marked for research.");
    invalidateCrawlData();
    await loadDiscoveryQueue();
  }

  async function setQueueStatus(item, status, extra = {}) {
    await db.collection("aiDiscoveryQueue").doc(item.id).set({
      status,
      reviewedByUid:auth.currentUser?.uid || "",
      reviewedAt:nowField(),
      updatedAt:nowField(),
      ...extra
    }, {merge:true});
    setStatus(`Discovery record ${status}.`);
    invalidateCrawlData();
    await loadDiscoveryQueue();
  }

  /* ---------- AI Portal → Review & import → Duplicates ----------
   * Possible duplicates side by side with the record they match. "Keep out" gives the row the status
   * "duplicate"; the crawl (discovery-gates-core.js) and CSV import then never bring it back. */
  const DUPLICATE_REASON_LABELS = {
    "same-places-id": "same Google Places id", "same-name": "same name", "similar-name": "similar name",
    "same-address": "same address", "same-phone": "same phone", "same-email": "same email",
    "same-website": "same website", "same-instagram": "same Instagram", "same-event-title": "same event name",
    "same-day": "same day", "marked-duplicate": "marked duplicate before"
  };
  const DUPLICATE_PAGE = 25;
  let duplicateShowLimit = DUPLICATE_PAGE;
  let duplicateMarkedLimit = DUPLICATE_PAGE;
  let duplicateRows = [];
  let duplicateMarkedRows = [];
  let duplicateLookup = new Map();
  let duplicatesBound = false;

  function duplicateReasonText(item = {}) {
    return (item.duplicateReasons || []).map(reason => DUPLICATE_REASON_LABELS[reason] || reason).join(", ") || "same establishment";
  }

  function duplicatePatch(item = {}) {
    const match = item.duplicateMatch;
    return {
      status: "duplicate",
      duplicateMarked: true,
      duplicateFlag: true,
      duplicateOf: match?.matchId && match.matchId !== item.id
        ? {id: match.matchId, collection: match.collection || "", name: match.matchName || ""}
        : (item.duplicateOf || null),
      crawlResultStatus: "marked-duplicate",
      aiRatingReasons: [...new Set([...(item.aiRatingReasons || []), "Marked duplicate by Super Admin"])],
      reviewedByUid: auth.currentUser?.uid || "",
      reviewedAt: nowField(),
      updatedAt: nowField()
    };
  }

  function notDuplicatePatch(item = {}) {
    const ids = [...new Set([...(item.notDuplicateOf || []), ...(item.duplicateCandidateIds || []), item.duplicateOf?.id].filter(Boolean).map(String))];
    return {
      status: "pendingReview",
      duplicateMarked: false,
      duplicateFlag: false,
      duplicateOf: null,
      duplicateMatch: null,
      duplicateCandidateIds: [],
      duplicateReasons: [],
      notDuplicateOf: ids,
      crawlScope: "full-new-listing",
      onboardedListingId: "",
      aiRatingReasons: (item.aiRatingReasons || []).filter(reason => !/^(Possible duplicate|Marked duplicate)/.test(reason)),
      reviewedByUid: auth.currentUser?.uid || "",
      reviewedAt: nowField(),
      updatedAt: nowField()
    };
  }

  async function afterDuplicateChange(message) {
    setStatus(message);
    invalidateCrawlData();
    importRows = [];
    await loadDiscoveryQueue();
    await loadDuplicates();
  }

  async function markDuplicate(item) {
    await db.collection("aiDiscoveryQueue").doc(item.id).set(duplicatePatch(item), {merge: true});
    const name = item.proposedTitle || item.proposedLocationName || item.id;
    writeDiscoveryLog("duplicate_marked", `Marked ${name} as a duplicate`, {id: item.id, match: item.duplicateMatch || null});
    await afterDuplicateChange(`${name} is kept out as a duplicate. Later crawls will not bring it back.`);
  }

  async function markNotDuplicate(item) {
    await db.collection("aiDiscoveryQueue").doc(item.id).set(notDuplicatePatch(item), {merge: true});
    const name = item.proposedTitle || item.proposedLocationName || item.id;
    writeDiscoveryLog("duplicate_cleared", `${name} is not a duplicate`, {id: item.id, clearedOf: item.duplicateCandidateIds || []});
    await afterDuplicateChange(`${name} is back in the Review queue and will not be matched to the same record again.`);
  }

  /** Pure: the sure matches to keep out together. Of copies that only match each other, one always stays. Exposed for tests. */
  function sureToKeepOut(rows = []) {
    const out = new Set();
    return rows.filter(item => {
      const match = item.duplicateMatch;
      if (!match?.sure || (match.kind !== "live" && out.has(String(match.matchId)))) return false;
      out.add(String(item.id));
      return true;
    });
  }

  async function keepOutAllSure() {
    const sure = sureToKeepOut(duplicateRows);
    if (!sure.length) {
      setStatus("There are no sure matches to keep out.");
      return;
    }
    if (!confirm(`Keep out ${sure.length} record(s) that match by name or Google Places id? You can put any of them back from Kept out.`)) return;
    for (let i = 0; i < sure.length; i += 400) {
      const batch = db.batch();
      sure.slice(i, i + 400).forEach(item => batch.set(db.collection("aiDiscoveryQueue").doc(item.id), duplicatePatch(item), {merge: true}));
      await batch.commit();
    }
    writeDiscoveryLog("duplicate_marked", `Marked ${sure.length} sure matches as duplicates`, {count: sure.length});
    await afterDuplicateChange(`${sure.length} duplicate(s) kept out. Later crawls will not bring them back.`);
  }

  function duplicateCompareRows(item = {}, other = {}) {
    const social = row => row.socialMediaHandles?.instagram || row.instagramHandle || "";
    const event = window.FLOQRDiscoveryGates?.isEventRecord?.(item);
    return [
      ["Name", item.proposedTitle || item.proposedLocationName, other.eventName || other.locationName || other.brandName || other.proposedTitle, ["same-name", "similar-name", "same-event-title"]],
      ...(event ? [
        ["Venue", item.proposedLocationName, other.locationName || other.proposedLocationName, ["same-name", "similar-name"]],
        ["Date", item.eventDate || item.proposedDate, other.eventDate || other.proposedDate, ["same-day"]]
      ] : []),
      ["Address", item.proposedAddress || item.fullAddress || item.streetAddress, other.fullAddress || other.address || other.streetAddress || other.proposedAddress, ["same-address"]],
      ["City", item.city, other.city, []],
      ["Phone", item.telephone || item.phone, other.telephone || other.phone, ["same-phone"]],
      ["Email", item.email, other.email, ["same-email"]],
      ["Website", item.officialWebsite || item.website, other.officialWebsite || other.website, ["same-website"]],
      ["Instagram", social(item), social(other), ["same-instagram"]]
    ];
  }

  function duplicateCard(item, index) {
    const match = item.duplicateMatch || {};
    const other = duplicateLookup.get(`${match.collection}/${match.matchId}`) || {};
    const reasons = item.duplicateReasons || [];
    const where = match.kind === "live" ? "Already in FloqR" : "Also in the queue";
    return `<div class="queue-item is-duplicate ai-dup-card" data-duplicate-index="${index}">
      <div class="club-option-head">
        <div><strong>${esc(item.proposedTitle || item.proposedLocationName || "Untitled discovery")}</strong>
          <p>${esc(recordKind(item))} - ${esc([item.city, item.country].filter(Boolean).join(", "))}</p></div>
        <span class="status-pill dup">${match.sure ? "Sure match" : "Possible match"} · ${esc(match.score ?? 0)}%</span>
      </div>
      <p class="sub small"><strong>Matches ${esc(match.matchName || match.matchId || "another listing")}</strong> on ${esc(duplicateReasonText(item))}.${match.sure ? "" : " The names are different, so these may be two venues that share a building or a phone."}</p>
      <div class="discovery-queue-table-wrap"><table class="discovery-queue-table is-compact ai-dup-compare">
        <thead><tr><th></th><th>Crawled record</th><th>${esc(where)}</th></tr></thead>
        <tbody>${duplicateCompareRows(item, other).map(([label, a, b, keys]) => {
          const same = keys.some(key => reasons.includes(key));
          return `<tr><td>${esc(label)}${same ? " <strong>(match)</strong>" : ""}</td><td>${esc(a || "—")}</td><td>${esc(b || "—")}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
      <div class="queue-actions">
        <button type="button" class="primary" data-duplicate-action="keep-out">Duplicate, keep out</button>
        <button type="button" data-duplicate-action="clear">Not a duplicate</button>
      </div>
    </div>`;
  }

  function renderDuplicates() {
    const possible = byId("aiDuplicatesPossible");
    const marked = byId("aiDuplicatesMarked");
    const more = (left, kind) => left > 0 ? `<p class="queue-actions"><button type="button" data-duplicate-more="${kind}">Show more (${esc(left)} not shown)</button></p>` : "";
    if (possible) {
      const sureN = duplicateRows.filter(item => item.duplicateMatch?.sure).length;
      possible.innerHTML = duplicateRows.length
        ? `<p class="sub small"><strong>${esc(sureN)}</strong> sure · <strong>${esc(duplicateRows.length - sureN)}</strong> possible</p>`
          + duplicateRows.slice(0, duplicateShowLimit).map(duplicateCard).join("") + more(duplicateRows.length - duplicateShowLimit, "possible")
        : "<p class='sub'>No possible duplicates are waiting.</p>";
    }
    if (marked) {
      marked.innerHTML = duplicateMarkedRows.length
        ? duplicateMarkedRows.slice(0, duplicateMarkedLimit).map((item, index) => `<div class="queue-item employee-row" data-duplicate-marked-index="${index}">
            <div><strong>${esc(item.proposedTitle || item.proposedLocationName || item.id)}</strong>
              <p>${esc([item.city, item.country].filter(Boolean).join(", "))}${item.duplicateOf?.name || item.duplicateMatch?.matchName ? ` · duplicate of ${esc(item.duplicateOf?.name || item.duplicateMatch?.matchName)}` : ""}</p></div>
            <div class="queue-actions"><button type="button" data-duplicate-action="restore">Not a duplicate, put back</button></div>
          </div>`).join("") + more(duplicateMarkedRows.length - duplicateMarkedLimit, "marked")
        : "<p class='sub'>Nothing has been marked duplicate yet.</p>";
    }
  }

  function bindDuplicates() {
    const page = document.querySelector('.ai-crawl-page[data-ai-crawl-page="duplicates"]');
    if (duplicatesBound || !page) return;
    duplicatesBound = true;
    byId("aiDuplicatesRefreshBtn")?.addEventListener("click", () => loadDuplicates({force: true}));
    byId("aiDuplicatesKeepOutAllBtn")?.addEventListener("click", event => withBusyButton(event.currentTarget, keepOutAllSure, "Keeping out…"));
    page.addEventListener("click", event => {
      const moreBtn = event.target?.closest?.("[data-duplicate-more]");
      if (moreBtn) {
        if (moreBtn.dataset.duplicateMore === "marked") duplicateMarkedLimit += DUPLICATE_PAGE;
        else duplicateShowLimit += DUPLICATE_PAGE;
        renderDuplicates();
        return;
      }
      const button = event.target?.closest?.("[data-duplicate-action]");
      if (!button) return;
      const card = button.closest("[data-duplicate-index]");
      const row = button.closest("[data-duplicate-marked-index]");
      const item = card ? duplicateRows[Number(card.dataset.duplicateIndex)] : duplicateMarkedRows[Number(row?.dataset.duplicateMarkedIndex)];
      if (!item) return;
      const work = button.dataset.duplicateAction === "keep-out" ? markDuplicate : markNotDuplicate;
      withBusyButton(button, () => work(item).catch(error => setStatus(error?.message || "Could not save. Try again.")), "Saving…");
    });
  }

  /** Pure: open rows that match another record, best matches first, and the rows already marked. Exposed for tests. */
  function buildDuplicateLists(rows = [], universe = []) {
    const stamped = rows.filter(row => isOpenStatus(row) || queueStatus(row) === "duplicate")
      .map(row => applyClientDiscoveryStamp({...parsedDataFallback(row), ...row}, universe));
    return {
      possible: stamped.filter(row => isOpenStatus(row) && row.duplicateFlag && row.lifecycleStatus !== "past")
        .sort((a, b) => (b.duplicateMatch?.score || 0) - (a.duplicateMatch?.score || 0)),
      marked: stamped.filter(row => queueStatus(row) === "duplicate")
    };
  }

  async function loadDuplicates(options = {}) {
    bindDuplicates();
    if (!db || !byId("aiDuplicatesPossible")) return;
    const data = await crawlData(options);
    await yieldToBrowser();
    const universe = crawlUniverse(data.rows, data.clubs, data.events);
    duplicateLookup = new Map();
    // A merged club shares its primary's id here: show the primary's own details.
    universe.filter(row => !row.mergedCopy).forEach(row => duplicateLookup.set(`${row.collection}/${row.id}`, row));
    ({possible: duplicateRows, marked: duplicateMarkedRows} = buildDuplicateLists(data.rows, universe));
    renderDuplicates();
  }

  /* ---------- AI Mgmt Portal → Review & import → Import to FloqR ----------
   * Crawled clubs, venues and events, normalized and checked, picked one by one or by group,
   * then written to the FloqR inventory through publishDiscoveryRecord (same rules as Publish).
   * Past events and duplicates (already in FloqR, or found twice in the crawl) are never imported. */
  const IMPORT_OPEN_STATUSES = new Set(["pendingReview", "needsResearch"]);
  const IMPORT_KIND_LABELS = {club: "Club", venue: "Venue", event: "Event"};
  const IMPORT_STATUS_LABELS = {ready: "Ready", live: "Already live", missing: "Missing details", past: "Past event", duplicate: "Duplicate"};
  const IMPORT_PAGE = 150;
  let importShowLimit = IMPORT_PAGE;
  let importRows = [];
  let importLoading = null;
  let importBound = false;
  const importSelected = new Set();

  /** Same venue-or-event split as publishDiscoveryRecord, so the preview matches what Import writes. */
  function publishIsVenue(row = {}) {
    const type = String(row.proposedType || "").toLowerCase();
    return row.entityKind === "venue" || /club|venue|lounge|beach|bar|rooftop/.test(type);
  }

  function importKind(row = {}) {
    if (!publishIsVenue(row)) return "event";
    const type = `${row.proposedType || ""} ${row.venueCategory || ""} ${row.kindLabel || ""}`.toLowerCase();
    return /night|club|beach/.test(type) ? "club" : "venue";
  }

  function importTitleKey(value) {
    return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/\bthe\b/g, " ").replace(/[^a-z0-9]+/g, "");
  }

  function sameEventTitle(a, b) {
    const x = importTitleKey(a);
    const y = importTitleKey(b);
    if (!x || !y) return false;
    if (x === y) return true;
    return Math.min(x.length, y.length) >= 6 && (x.includes(y) || y.includes(x));
  }

  function importCityKey(row = {}) {
    const gates = window.FLOQRDiscoveryGates;
    const city = String(row.city || "");
    return String(gates?.cityCanonical ? gates.cityCanonical(city) : city).toLowerCase().trim();
  }

  /** Venue identifiers a row or live event may carry; each kind is only compared with the same kind. */
  function importVenueKeys(row = {}) {
    return {
      places: String(row.parentPlacesId || row.placesId || "").replace(/^places\//i, ""),
      club: String(row.locationId || row.clubLocationId || ""),
      name: importTitleKey(row.proposedLocationName || row.locationName || "")
    };
  }

  /**
   * Same night at the same place. When both sides carry the same kind of venue id, that id decides
   * (different ids = different venues). Only when no id kind is shared does the same city count.
   */
  function sameEventPlace(a = {}, b = {}) {
    const x = importVenueKeys(a);
    const y = importVenueKeys(b);
    let compared = false;
    for (const kind of ["places", "club", "name"]) {
      if (!x[kind] || !y[kind]) continue;
      if (x[kind] === y[kind]) return true;
      compared = true;
    }
    if (compared) return false;
    const cx = importCityKey(a);
    return !!cx && cx === importCityKey(b);
  }

  function importDayOf(dates = {}, row = {}) {
    return String(dates.eventDate || row.eventDate || row.proposedDate || "").slice(0, 10);
  }

  function importRank(v) {
    return [v.missing.length, v.row.eventStartIso ? 0 : 1, v.row.sourceUrl ? 0 : 1, String(v.row.id || "")];
  }

  function betterImportRow(a, b) {
    const x = importRank(a);
    const y = importRank(b);
    for (let i = 0; i < x.length; i += 1) {
      if (x[i] < y[i]) return a;
      if (x[i] > y[i]) return b;
    }
    return a;
  }

  /** Pure: queue rows + live clubs/events → one verdict per open queue row. Exposed for tests. */
  function buildImportRows(queue = [], clubs = [], events = [], nowMs = Date.now(), sharedUniverse = null) {
    const life = window.FLOQREventLifecycle;
    const universe = sharedUniverse || [
      ...liveClubRows(clubs).map(row => ({...row, collection: "clubLocations"})),
      ...events.map(row => ({...row, collection: "events", entityKind: row.entityKind || "event"})),
      ...queue.map(row => ({...row, collection: "aiDiscoveryQueue"}))
    ];
    const liveByDay = new Map();
    events.forEach(ev => {
      if (life && life.lifecycle(ev, nowMs) === "hidden") return;
      const day = life?.localDay ? life.localDay(ev) : String(ev.eventDate || "").slice(0, 10);
      if (!day) return;
      if (!liveByDay.has(day)) liveByDay.set(day, []);
      liveByDay.get(day).push(ev);
    });
    const clubsById = new Map(clubs.map(club => [club.id, club]));
    const clubsByPlaces = new Map();
    clubs.forEach(club => {
      const places = String(club.placesId || "").replace(/^places\//i, "");
      if (places) clubsByPlaces.set(places, club);
    });
    const verdicts = queue
      .filter(row => IMPORT_OPEN_STATUSES.has(queueStatus(row)))
      .map(raw => applyClientDiscoveryStamp({...parsedDataFallback(raw), ...raw}, universe))
      // The same record as one marked duplicate before: never offered again.
      .filter(row => queueStatus(row) !== "duplicate")
      .map(row => {
        const kind = importKind(row);
        const places = String(row.parentPlacesId || row.placesId || "").replace(/^places\//i, "");
        const v = {
          id: row.id,
          row,
          kind,
          missing: missingDatapoints(row),
          dates: null,
          status: "ready",
          reason: "",
          liveClub: clubsById.get(row.locationId) || clubsById.get(row.onboardedListingId) || (places && clubsByPlaces.get(places)) || null
        };
        if (kind === "event") {
          v.dates = reviewedEventDates(row, row);
          const stored = String(row.lifecycleStatus || "").toLowerCase();
          const lifeNow = life ? life.lifecycle({...v.dates, status: "active"}, nowMs) : "";
          if (stored === "retired" || stored === "removed" || lifeNow === "past") {
            v.status = "past";
            v.reason = "Past event: only today's and future events go into FloqR";
            return v;
          }
          const day = importDayOf(v.dates, row);
          const publishId = slug(`${row.proposedTitle || "event"}-${row.city || ""}-${day || row.country || ""}`);
          const live = day ? (liveByDay.get(day) || []).find(ev =>
            !(row.notDuplicateOf || []).includes(ev.id) && (ev.id === publishId || sameEventPlace(row, ev) && sameEventTitle(row.proposedTitle, ev.eventName || ev.title))) : null;
          if (live) {
            v.status = "duplicate";
            v.reason = `Already in FloqR: ${live.eventName || live.title || live.id}`;
            v.duplicateOf = live.id;
          }
        } else if (row.duplicateMatch?.kind === "live" && !row.duplicateMatch.sure) {
          v.status = "duplicate";
          v.reason = `Possible duplicate of ${row.duplicateMatch.matchName || row.duplicateMatch.matchId} (${duplicateReasonText(row)}). Check it on the Duplicates page.`;
          v.duplicateOf = row.duplicateMatch.matchId;
        } else if (row.duplicateMatch?.kind === "live" || row.crawlScope === "updates-only") {
          v.status = "live";
          v.reason = `Already live in FloqR (${row.duplicateMatch?.matchName || row.onboardedListingId || "same club"}). Import only fills its empty fields.`;
        }
        return v;
      });

    // Found twice in this crawl: keep the most complete row, mark the others.
    const open = verdicts.filter(v => v.status === "ready");
    const byId = new Map(open.map(v => [v.id, v]));
    const crawlEvents = open.filter(v => v.kind === "event");
    for (let i = 0; i < crawlEvents.length; i += 1) {
      const a = crawlEvents[i];
      if (a.status !== "ready") continue;
      for (let j = i + 1; j < crawlEvents.length; j += 1) {
        const b = crawlEvents[j];
        if (b.status !== "ready") continue;
        const dayA = importDayOf(a.dates, a.row);
        if (!dayA || dayA !== importDayOf(b.dates, b.row)) continue;
        if (!sameEventPlace(a.row, b.row) || !sameEventTitle(a.row.proposedTitle, b.row.proposedTitle)) continue;
        const keep = betterImportRow(a, b);
        const drop = keep === a ? b : a;
        drop.status = "duplicate";
        drop.reason = `Found twice in this crawl. Keeping "${keep.row.proposedTitle || keep.id}".`;
        drop.duplicateOf = keep.id;
        if (drop === a) break;
      }
    }
    open.filter(v => v.kind !== "event" && v.status === "ready" && v.row.duplicateFlag && v.row.duplicateMatch?.kind === "queue").forEach(v => {
      const rivals = (v.row.duplicateMatch.sureIds || []).map(id => byId.get(id)).filter(r => r && r !== v && r.status === "ready");
      const keep = rivals.reduce((best, r) => betterImportRow(best, r), v);
      if (keep !== v) {
        v.status = "duplicate";
        v.reason = `Found twice in this crawl. Keeping "${keep.row.proposedTitle || keep.id}".`;
        v.duplicateOf = keep.id;
      }
    });
    verdicts.forEach(v => {
      if (v.status === "ready" && v.missing.length) {
        v.status = "missing";
        v.reason = `Missing: ${v.missing.join(", ")}`;
      }
    });
    return verdicts;
  }

  function importWhen(v) {
    if (v.kind !== "event") return "—";
    const life = window.FLOQREventLifecycle;
    const event = {...v.row, ...v.dates};
    const date = life?.displayDate ? life.displayDate(event, "en-US", {year: true}) : (v.dates?.eventDate || "");
    const time = life?.displayTime ? life.displayTime(event, "en-US") : (v.dates?.eventTime || "");
    return [date || "No date", time].filter(Boolean).join(" · ");
  }

  function importNormalized(v) {
    const row = v.row;
    if (v.kind === "event") {
      const zone = v.dates?.eventTimeZone ? ` (${v.dates.eventTimeZone})` : "";
      const club = v.liveClub ? `Linked to ${v.liveClub.locationName || v.liveClub.brandName || v.liveClub.id}` : "No live club yet: saved without a club link";
      return `${club}${zone}`;
    }
    return [row.proposedAddress || row.fullAddress || row.streetAddress, row.telephone || row.phone, row.email].filter(Boolean).join(" · ") || "—";
  }

  function importGroupKey(v, mode) {
    if (mode === "none") return "All records";
    if (mode === "kind") return `${IMPORT_KIND_LABELS[v.kind]}s`;
    if (mode === "venue") return v.liveClub?.locationName || v.row.proposedLocationName || (v.kind === "event" ? "Unknown venue" : (v.row.proposedTitle || "Unnamed"));
    if (mode === "date") return v.kind === "event" ? (importWhen(v).split(" · ")[0] || "No date") : "Clubs and venues (no date)";
    return [v.row.city, v.row.country].filter(Boolean).join(", ") || "Unknown city";
  }

  function importFilters() {
    return {
      kind: byId("aiImportKind")?.value || "all",
      readiness: byId("aiImportReadiness")?.value || "ready",
      group: byId("aiImportGroup")?.value || "city",
      city: String(byId("aiImportCity")?.value || "").trim().toLowerCase(),
      hidePast: byId("aiImportHidePast")?.checked !== false,
      hideDuplicates: byId("aiImportHideDuplicates")?.checked !== false
    };
  }

  function importVisible(v, f) {
    if (f.kind !== "all" && v.kind !== f.kind) return false;
    if (f.city && !`${v.row.city || ""} ${v.row.country || ""}`.toLowerCase().includes(f.city)) return false;
    if (f.hidePast && v.status === "past") return false;
    // Already-live clubs stay visible (never auto-selected) so they can be ticked on purpose to fill empty fields.
    if (f.hideDuplicates && v.status === "duplicate") return false;
    const ok = v.status === "ready" || v.status === "live";
    if (f.readiness === "ready") return ok;
    if (f.readiness === "blocked") return !ok;
    return true;
  }

  function renderImportInventory() {
    const wrap = byId("aiImportList");
    if (!wrap) return;
    const f = importFilters();
    const counts = {ready: 0, live: 0, missing: 0, past: 0, duplicate: 0};
    importRows.forEach(v => { counts[v.status] = (counts[v.status] || 0) + 1; });
    const allVisible = importRows.filter(v => importVisible(v, f));
    // Render a page of rows at a time; Show more adds the next page (selection is kept).
    const visible = allVisible.slice(0, importShowLimit);
    [...importSelected].forEach(id => {
      const v = importRows.find(r => r.id === id);
      if (!v || (v.status !== "ready" && v.status !== "live")) importSelected.delete(id);
    });
    const summary = byId("aiImportSummary");
    if (summary) {
      summary.innerHTML = `<span class="ai-import-pill is-ready"><strong>${esc(counts.ready)}</strong> ready</span>
        <span class="ai-import-pill is-live"><strong>${esc(counts.live)}</strong> already live</span>
        <span class="ai-import-pill is-missing"><strong>${esc(counts.missing)}</strong> missing details</span>
        <span class="ai-import-pill is-past"><strong>${esc(counts.past)}</strong> past events filtered</span>
        <span class="ai-import-pill is-duplicate"><strong>${esc(counts.duplicate)}</strong> duplicates filtered</span>
        <span class="ai-import-pill is-selected"><strong id="aiImportSelectedCount">${esc(importSelected.size)}</strong> selected</span>`;
    }
    if (!importRows.length) {
      wrap.innerHTML = "<p class='sub'>No crawled records are waiting. Run a crawl on Find → Run &amp; schedule, or add data on Find → Add data.</p>";
      return;
    }
    if (!visible.length) {
      wrap.innerHTML = "<p class='sub'>Nothing matches these filters. Set Readiness to “Ready and blocked” or untick the hide boxes to see why records are held back.</p>";
      return;
    }
    const groups = new Map();
    visible.forEach(v => {
      const key = importGroupKey(v, f.group);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(v);
    });
    const keys = [...groups.keys()].sort((a, b) => a.localeCompare(b));
    wrap.innerHTML = keys.map((key, gi) => {
      const rows = groups.get(key).sort((a, b) =>
        (a.dates?.eventStartIso || a.dates?.eventDate || "~").localeCompare(b.dates?.eventStartIso || b.dates?.eventDate || "~")
        || String(a.row.proposedTitle || "").localeCompare(String(b.row.proposedTitle || "")));
      const readyN = rows.filter(v => v.status === "ready").length;
      return `<section class="ai-import-group" data-import-group-index="${gi}">
        <label class="ai-import-group-head"><input type="checkbox" data-import-group="${gi}" ${readyN ? "" : "disabled"} aria-label="Select every ready record in ${esc(key)}"/>
          <strong>${esc(key)}</strong> <span class="sub small">${esc(rows.length)} shown · ${esc(readyN)} ready</span></label>
        <div class="discovery-queue-table-wrap">
          <table class="discovery-queue-table ai-import-table">
            <thead><tr><th></th><th>Name</th><th>Type</th><th>When</th><th>Where</th><th>Goes into FloqR as</th><th>Status</th></tr></thead>
            <tbody>
              ${rows.map(v => {
                const selectable = v.status === "ready" || v.status === "live";
                const checked = importSelected.has(v.id) ? "checked" : "";
                const where = [v.row.proposedLocationName && v.kind === "event" ? v.row.proposedLocationName : "", v.row.city, v.row.country].filter(Boolean).join(", ");
                return `<tr class="ai-import-row is-${esc(v.status)}">
                  <td><input type="checkbox" data-import-id="${esc(v.id)}" data-import-status="${esc(v.status)}" ${selectable ? "" : "disabled"} ${checked} aria-label="Select ${esc(v.row.proposedTitle || v.id)}"/></td>
                  <td class="discovery-name">${esc(v.row.proposedTitle || v.row.proposedLocationName || v.id)}</td>
                  <td>${esc(IMPORT_KIND_LABELS[v.kind])}</td>
                  <td>${esc(importWhen(v))}</td>
                  <td>${esc(where || "—")}</td>
                  <td>${esc(importNormalized(v))}</td>
                  <td><span class="ai-import-status is-${esc(v.status)}">${esc(IMPORT_STATUS_LABELS[v.status])}</span>${v.reason ? `<div class="sub small">${esc(v.reason)}</div>` : ""}${v.status === "missing" ? `<button type="button" class="ai-import-fix" data-ai-crawl-open="review">Fix in Review queue</button>` : ""}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </section>`;
    }).join("");
    if (allVisible.length > visible.length) {
      wrap.insertAdjacentHTML("beforeend", `<p class="queue-actions"><button type="button" data-import-more>Show ${esc(Math.min(IMPORT_PAGE, allVisible.length - visible.length))} more (${esc(allVisible.length - visible.length)} not shown)</button></p>`);
    }
    wrap._importGroups = keys.map(key => groups.get(key));
  }

  function updateImportSelectedCount() {
    const el = byId("aiImportSelectedCount");
    if (el) el.textContent = String(importSelected.size);
  }

  function bindImportInventory() {
    if (importBound) return;
    const wrap = byId("aiImportList");
    if (!wrap) return;
    importBound = true;
    wrap.addEventListener("click", event => {
      if (!event.target?.closest?.("[data-import-more]")) return;
      importShowLimit += IMPORT_PAGE;
      renderImportInventory();
    });
    wrap.addEventListener("change", event => {
      const box = event.target;
      if (box?.matches?.("[data-import-id]")) {
        if (box.checked) importSelected.add(box.dataset.importId);
        else importSelected.delete(box.dataset.importId);
        updateImportSelectedCount();
        return;
      }
      if (box?.matches?.("[data-import-group]")) {
        const rows = (wrap._importGroups || [])[Number(box.dataset.importGroup)] || [];
        rows.filter(v => v.status === "ready").forEach(v => {
          if (box.checked) importSelected.add(v.id);
          else importSelected.delete(v.id);
        });
        renderImportInventory();
      }
    });
    ["aiImportKind", "aiImportReadiness", "aiImportGroup", "aiImportHidePast", "aiImportHideDuplicates"].forEach(id => {
      byId(id)?.addEventListener("change", renderImportInventory);
    });
    byId("aiImportCity")?.addEventListener("input", renderImportInventory);
    byId("aiImportRefreshBtn")?.addEventListener("click", () => loadImportInventory({force: true}));
    byId("aiImportSelectAllBtn")?.addEventListener("click", () => {
      const f = importFilters();
      importRows.filter(v => v.status === "ready" && importVisible(v, f)).forEach(v => importSelected.add(v.id));
      renderImportInventory();
    });
    byId("aiImportClearBtn")?.addEventListener("click", () => {
      importSelected.clear();
      renderImportInventory();
    });
    byId("aiImportRunBtn")?.addEventListener("click", event => withBusyButton(event.currentTarget, importSelectedToFloqr, "Importing…"));
  }

  async function loadImportInventory(options = {}) {
    bindImportInventory();
    if (!db || !byId("aiImportList")) return;
    if (importLoading) return importLoading;
    if (importRows.length && !options.force) {
      renderImportInventory();
      return;
    }
    importLoading = (async () => {
      const wrap = byId("aiImportList");
      if (wrap && !importRows.length) wrap.innerHTML = "<p class='sub'>Loading crawled clubs, venues and events…</p>";
      const data = await crawlData({force: !!options.force});
      await yieldToBrowser();
      importRows = buildImportRows(data.rows, data.clubs, data.events, Date.now(), crawlUniverse(data.rows, data.clubs, data.events));
      importShowLimit = IMPORT_PAGE;
      renderImportInventory();
    })().finally(() => { importLoading = null; });
    return importLoading;
  }

  async function importSelectedToFloqr() {
    const picked = importRows.filter(v => importSelected.has(v.id) && (v.status === "ready" || v.status === "live"));
    if (!picked.length) {
      setStatus("Select one or more ready records on Import to FloqR first.");
      alert("Select one or more ready records first. Tick a row, tick a group header, or press Select all ready.");
      return;
    }
    const byKind = picked.reduce((acc, v) => { acc[v.kind] = (acc[v.kind] || 0) + 1; return acc; }, {});
    const what = Object.entries(byKind).map(([kind, n]) => `${n} ${IMPORT_KIND_LABELS[kind].toLowerCase()}${n === 1 ? "" : "s"}`).join(", ");
    if (!confirm(`Import ${what} into the FloqR inventory? They go live on FloqR search.`)) return;
    const done = {club: 0, venue: 0, event: 0};
    const skipped = [];
    for (const v of picked) {
      const edited = {...v.row};
      if (v.kind === "event") {
        // This page already checked the event against live events and the rest of the crawl by day.
        edited.duplicateFlag = false;
        edited.duplicateMatch = null;
        if (String(edited.lifecycleStatus || "").toLowerCase() === "past") edited.lifecycleStatus = "upcoming";
      } else if (v.status === "ready" && edited.duplicateMatch?.kind === "queue") {
        edited.duplicateFlag = false;
      }
      try {
        const result = await publishDiscoveryRecord(edited, v.id, v.row);
        if (result.ok) {
          done[v.kind] += 1;
          importSelected.delete(v.id);
        } else {
          skipped.push(`${edited.proposedTitle || v.id}: ${(result.missing || []).join(", ")}`);
        }
      } catch (error) {
        skipped.push(`${edited.proposedTitle || v.id}: ${error?.message || "write failed"}`);
      }
    }
    const total = done.club + done.venue + done.event;
    writeDiscoveryLog("inventory_import", `Imported ${total} record(s) into FloqR from Import to FloqR`, {
      clubs: done.club, venues: done.venue, events: done.event, skipped: skipped.length
    });
    const report = byId("aiImportReport");
    if (report) {
      report.innerHTML = `<p class="sub small"><strong>Imported ${esc(total)}</strong>: ${esc(done.club)} club(s), ${esc(done.venue)} venue(s), ${esc(done.event)} event(s).${skipped.length ? ` Skipped ${esc(skipped.length)}.` : ""}</p>${skipped.length ? `<ul class="ai-crawl-steps">${skipped.slice(0, 20).map(line => `<li>${esc(line)}</li>`).join("")}</ul>` : ""}`;
    }
    setStatus(`Imported ${total} record(s) into FloqR${skipped.length ? `; ${skipped.length} skipped` : ""}.`);
    invalidateCrawlData();
    await loadImportInventory({force: true});
    await loadDiscoveryQueue();
  }

  /* AI Mgmt Portal: five areas, each with one to three pages (cards). Old page keys keep working. */
  const CRAWL_GROUPS = {
    home: {label: "Home", pages: ["overview"]},
    find: {label: "Find", pages: ["run", "import"]},
    review: {label: "Review & import", pages: ["review", "duplicates", "inventory", "handoff", "updates", "messages"]},
    rules: {label: "Rules", pages: ["rules", "freshness"]},
    insights: {label: "Insights", pages: ["insights", "contacts"]}
  };
  const CRAWL_PAGE_LABELS = {
    overview: "Overview",
    run: "Run & schedule",
    import: "Add data",
    review: "Review queue",
    duplicates: "Duplicates",
    inventory: "Import to FloqR",
    handoff: "Club Admin handoff",
    updates: "Page updates",
    messages: "First messages",
    rules: "Scoring & publishing",
    freshness: "Past events & Gemini",
    insights: "Collected data",
    contacts: "Contacts & listings"
  };
  const CRAWL_PAGE_ALIASES = {schedule: "run", csv: "import", extract: "import", queue: "review", publish: "inventory", onboard: "inventory", past: "freshness", gemini: "freshness", listings: "contacts"};
  const QUEUE_STATUS_LABELS = {
    pendingReview: "Pending review",
    needsResearch: "Needs research",
    approved: "Approved",
    rejected: "Rejected",
    deleted: "Deleted",
    duplicate: "Marked duplicate",
    all: "All"
  };

  function crawlGroupOf(page) {
    return Object.keys(CRAWL_GROUPS).find(key => CRAWL_GROUPS[key].pages.includes(page)) || "home";
  }

  function lastPageOfGroup(group) {
    const pages = CRAWL_GROUPS[group]?.pages || ["overview"];
    let last = "";
    try { last = sessionStorage.getItem(`floqr.aiCrawlPage.${group}`) || ""; } catch (_e) { last = ""; }
    return pages.includes(last) ? last : pages[0];
  }

  function showAiCrawlPage(page) {
    const asked = CRAWL_PAGE_ALIASES[page] || page;
    const next = CRAWL_PAGE_LABELS[asked] ? asked : "overview";
    const group = crawlGroupOf(next);
    document.querySelectorAll("#aiCrawling .ai-crawl-page").forEach(el => {
      const on = el.getAttribute("data-ai-crawl-page") === next;
      el.hidden = !on;
      el.classList.toggle("hidden", !on);
    });
    document.querySelectorAll("#aiCrawling .ai-crawl-groups [data-ai-crawl-group]").forEach(btn => {
      const on = btn.getAttribute("data-ai-crawl-group") === group;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll("#aiCrawling .ai-crawl-pages [data-ai-crawl-page]").forEach(btn => {
      const on = btn.getAttribute("data-ai-crawl-page") === next;
      const inGroup = btn.getAttribute("data-ai-crawl-group") === group;
      btn.hidden = !inGroup;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    const pagesRow = document.querySelector("#aiCrawling .ai-crawl-pages");
    if (pagesRow) pagesRow.classList.toggle("is-single", (CRAWL_GROUPS[group]?.pages || []).length < 2);
    const crumb = byId("aiPortalCrumb");
    if (crumb) crumb.textContent = `AI Mgmt Portal › ${CRAWL_GROUPS[group].label} › ${CRAWL_PAGE_LABELS[next]}`;
    try {
      sessionStorage.setItem("floqr.aiCrawlPage", next);
      sessionStorage.setItem(`floqr.aiCrawlPage.${group}`, next);
    } catch (_e) { /* ignore */ }
    if (next === "inventory") loadImportInventory();
    if (next === "duplicates") loadDuplicates();
    if (next === "updates" || next === "messages") window.FLOQRMasterPageUpdates?.mount(next);
    return next;
  }

  function bindAiCrawlPages() {
    const root = byId("aiCrawling");
    if (!root) return;
    const tabs = root.querySelector(".ai-crawl-pages");
    tabs?.classList.remove("hidden");
    if (!bindAiCrawlPages.bound) {
      bindAiCrawlPages.bound = true;
      root.querySelector(".ai-portal-nav")?.addEventListener("click", event => {
        const pageBtn = event.target?.closest?.(".ai-crawl-pages [data-ai-crawl-page]");
        if (pageBtn) {
          event.preventDefault();
          showAiCrawlPage(pageBtn.getAttribute("data-ai-crawl-page"));
          return;
        }
        const groupBtn = event.target?.closest?.(".ai-crawl-groups [data-ai-crawl-group]");
        if (!groupBtn) return;
        event.preventDefault();
        showAiCrawlPage(lastPageOfGroup(groupBtn.getAttribute("data-ai-crawl-group")));
      });
      root.addEventListener("click", event => {
        const open = event.target?.closest?.("[data-ai-crawl-open]");
        if (!open) return;
        event.preventDefault();
        const page = showAiCrawlPage(open.getAttribute("data-ai-crawl-open"));
        if (page === "run") byId("runInstantCrawlBtn")?.focus();
        if (page === "review") byId("aiDiscoveryQueueList")?.scrollIntoView({behavior: "smooth", block: "start"});
      });
    }
    let initial = "review";
    try { initial = sessionStorage.getItem("floqr.aiCrawlPage") || "review"; } catch (_e) { initial = "review"; }
    showAiCrawlPage(initial);
  }

  function jumpToStatus(status) {
    showAiCrawlPage("review");
    const sel = byId("aiDiscoveryStatusFilter");
    if (sel && status) sel.value = status;
    const label = QUEUE_STATUS_LABELS[status] || status || "Pending review";
    setStatus(`Showing ${label}.`);
    byId("aiDiscoveryQueueList")?.scrollIntoView({behavior: "smooth", block: "start"});
    return loadDiscoveryQueue();
  }

  async function geminiFillFromSource(item = {}) {
    const url = String(item.sourceUrl || item.website || item.eventsUrl || "").trim();
    showAiCrawlPage("import");
    if (byId("sourceExtractUrl") && url) byId("sourceExtractUrl").value = url;
    byId("sourceExtractUrl")?.scrollIntoView({behavior: "smooth", block: "center"});
    if (!url) {
      setStatus("This card has no source URL. Add one, Save, then try Fill missing with Gemini.");
      return;
    }
    setStatus("Gemini can read this official page for DJ, promoter, and contact. It must not invent names. Press Extract details, review, then Save on the card.");
    const extract = window.FLOQRDiagnostics?.extractSourceDetails;
    if (typeof extract === "function") {
      try { await extract(); } catch (error) {
        setStatus(error?.message || "Gemini extract did not run. Use Extract details on Import.");
      }
    }
  }

  function applyClientDiscoveryStamp(item, universe) {
    const api = window.FLOQRDiscoveryGates;
    if (!api) return item;
    const classified = api.classifyEntity ? api.classifyEntity(item) : {};
    let next = {
      ...item,
      entityKind: item.entityKind || classified.entityKind,
      venueCategory: item.venueCategory || classified.venueCategory,
      eventCategory: item.eventCategory || classified.eventCategory,
      kindLabel: item.kindLabel || classified.kindLabel,
      listingClass: item.listingClass || classified.listingClass,
      proposedType: item.proposedType || classified.proposedType
    };
    if (api.findDuplicates && api.applyDuplicateStamp) {
      next = api.applyDuplicateStamp(next, api.findDuplicates(next, universe));
    }
    next.missingDatapoints = missingDatapoints(next);
    // Past = the event has ended (floqr-event-lifecycle.js), not merely started: tonight's party stays current.
    const life = window.FLOQREventLifecycle;
    const start = Date.parse(next.eventStartIso || `${next.proposedDate || ""}T${next.proposedTime || "12:00"}`);
    const ended = life
      ? life.lifecycle({eventStartIso: next.eventStartIso, eventEndIso: next.eventEndIso, eventDate: next.eventDate || next.proposedDate, status: "active"}) === "past"
      : (Number.isFinite(start) && start < Date.now());
    if (ended && (next.entityKind === "event" || next.proposedDate)) {
      next.lifecycleStatus = next.lifecycleStatus === "retired" ? "retired" : "past";
    }
    if (next.duplicateFlag && next.crawlScope !== "updates-only") {
      next.crawlResultStatus = "possible-duplicate";
    } else if (next.lifecycleStatus === "past") {
      next.crawlResultStatus = "past-event";
    } else {
      next.crawlResultStatus = next.missingDatapoints.length ? "missing-required-datapoints" : "ready-for-approval";
    }
    return next;
  }

  function renderQueuePreview(rows = []) {
    const el = byId("aiCrawlQueuePreview");
    if (!el) return;
    const work = rows.filter(isOpenStatus).slice(0, 6);
    if (!rows.length) {
      el.innerHTML = "<p class='sub'>No clubs or events in the discovery queue yet. Open <strong>Run &amp; schedule</strong> and press Instant Crawl Now, or import a CSV on Import.</p>";
      return;
    }
    if (!work.length) {
      el.innerHTML = `<p class='sub'>Queue has ${esc(rows.length)} record(s), but none are pending review. Open Review queue and set Status to All.</p>`;
      return;
    }
    el.innerHTML = `<p class="sub small"><strong>${esc(work.length)}</strong> awaiting review (of ${esc(rows.length)} in Firestore). Cards live on Review queue.</p>
      <ul class="ai-crawl-steps">${work.map(item => `<li><strong>${esc(item.proposedTitle || item.proposedLocationName || item.id)}</strong> — ${esc(item.city || "—")}, ${esc(item.country || "—")} · ${esc(item.status || "pendingReview")}</li>`).join("")}</ul>`;
  }

  /* Performance (s3.5.055): Firestore reads are shared for 2 minutes between the Review queue and
     Import to FloqR (Refresh forces a new read), stamping yields to the browser every few rows,
     and cards render a page at a time. */
  const CRAWL_DATA_TTL_MS = 2 * 60 * 1000;
  const STAMP_BATCH = 40;
  const QUEUE_PAGE = 25;
  let crawlDataCache = null;
  let crawlDataLoading = null;
  let queuePageSize = QUEUE_PAGE;

  const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 0));

  async function crawlData(options = {}) {
    if (!options.force && crawlDataCache && Date.now() - crawlDataCache.atMs < CRAWL_DATA_TTL_MS) return crawlDataCache;
    if (crawlDataLoading) return crawlDataLoading;
    crawlDataLoading = (async () => {
      const [recent, clubs, events, marked] = await Promise.all([
        getCollectionSafe("aiDiscoveryQueue", 500, "createdAt"),
        getCollectionSafe("clubLocations", 800),
        getCollectionSafe("events", 1000),
        markedDuplicateRows()
      ]);
      const rows = [...new Map([...recent, ...marked].map(row => [row.id, row])).values()];
      crawlDataCache = {rows, clubs, events, universe: null, atMs: Date.now()};
      return crawlDataCache;
    })().finally(() => { crawlDataLoading = null; });
    return crawlDataLoading;
  }

  /** Every row marked duplicate, however old: these must be known to keep copies out. */
  async function markedDuplicateRows() {
    try {
      const snap = await db.collection("aiDiscoveryQueue").where("duplicateMarked", "==", true).limit(2000).get();
      return snap.docs.map(d => ({id: d.id, ...d.data()}));
    } catch (error) {
      console.warn("Could not read marked duplicates:", error.message);
      return [];
    }
  }

  function liveClubRows(clubs = []) {
    return window.FLOQRDiscoveryGates?.withMergedClubs?.(clubs) || clubs;
  }

  /** One shared array per data load, so the duplicate key index is built once and reused. */
  function crawlUniverse(rows, clubs, events) {
    if (crawlDataCache && crawlDataCache.rows === rows && crawlDataCache.universe) return crawlDataCache.universe;
    const universe = [
      ...liveClubRows(clubs).map(row => ({...row, collection: "clubLocations"})),
      ...events.map(row => ({...row, collection: "events", entityKind: row.entityKind || "event"})),
      ...rows.map(row => ({...row, collection: "aiDiscoveryQueue"}))
    ];
    if (crawlDataCache && crawlDataCache.rows === rows) crawlDataCache.universe = universe;
    return universe;
  }

  function invalidateCrawlData() {
    crawlDataCache = null;
  }

  async function loadDiscoveryQueue(options = {}) {
    if (!options || typeof options !== "object" || options.type) options = {};
    bindAiCrawlPages();
    const status = byId("aiDiscoveryStatusFilter")?.value || "pendingReview";
    const city = String(byId("aiDiscoveryCityFilter")?.value || "").toLowerCase();
    const wrap = byId("aiDiscoveryQueueList");
    if (wrap && !wrap.dataset.loaded) wrap.innerHTML = "<p class='sub'>Loading clubs and events from Firestore…</p>";
    let rows = [];
    let clubs = [];
    let events = [];
    try {
      ({rows, clubs, events} = await crawlData(options));
    } catch (error) {
      const message = error?.message || "Could not read the discovery queue from Firestore.";
      if (wrap) wrap.innerHTML = `<p class='sub'>${esc(message)} Confirm Master Admin sign-in. Rules allow Master Admin read of aiDiscoveryQueue.</p>`;
      setStatus(message);
      return;
    }
    const universe = crawlUniverse(rows, clubs, events);
    const picked = rows.filter(item => {
      const rowStatus = queueStatus(item);
      if (status === "pendingReview") {
        if (rowStatus !== "pendingReview" && rowStatus !== "needsResearch") return false;
      } else if (status !== "all" && rowStatus !== status) {
        return false;
      }
      if (city && !String(item.city || "").toLowerCase().includes(city)) return false;
      return true;
    });
    // Stamp in small batches and give the browser a turn between them, so the page never locks up.
    const stamped = [];
    for (let i = 0; i < picked.length; i += STAMP_BATCH) {
      picked.slice(i, i + STAMP_BATCH).forEach(item => stamped.push(applyClientDiscoveryStamp(item, universe)));
      if (i + STAMP_BATCH < picked.length) await yieldToBrowser();
    }
    // Rows that match one marked duplicate before drop out of review here too.
    const wantsOpen = status === "pendingReview" || status === "needsResearch";
    allQueueRows = wantsOpen ? stamped.filter(isOpenStatus) : stamped;
    queuePageSize = QUEUE_PAGE;
    if (wrap) wrap.dataset.loaded = "1";
    renderQueuePreview(rows);
    renderCountryTabs(allQueueRows);
    renderQueueCards();
    const label = QUEUE_STATUS_LABELS[status] || status;
    if (!rows.length) {
      setStatus("Firestore returned 0 aiDiscoveryQueue documents. Run a crawl or import CSV — this is not a missing tab.");
    } else if (!allQueueRows.length) {
      setStatus(`Loaded ${rows.length} from Firestore, but none match ${label}. Set Status to All.`);
    } else {
      setStatus(`Showing ${allQueueRows.length} club/event card(s) · ${label} · ${rows.length} in Firestore.`);
    }
  }

  function listingSearchText(item = {}) {
    return [item.id, item.locationName, item.brandName, item.eventName, item.city, item.country, item.status].filter(Boolean).join(" ").toLowerCase();
  }

  async function loadListingDeleteTool() {
    const [clubs, events] = await Promise.all([getCollectionSafe("clubLocations", 1000), getCollectionSafe("events", 1000)]);
    const includeDeleted = byId("listingIncludeDeleted")?.checked;
    const q = String(byId("listingDeleteSearch")?.value || "").toLowerCase();
    listingRows = [
      ...clubs.map(x => ({...x, collection:"clubLocations", label:x.locationName || x.brandName || x.id})),
      ...events.map(x => ({...x, collection:"events", label:x.eventName || x.title || x.id}))
    ].filter(item => (includeDeleted || String(item.status || "active") !== "deleted") && (!q || listingSearchText(item).includes(q))).slice(0, 80);
    const wrap = byId("listingDeleteResults");
    if (!wrap) return;
    wrap.innerHTML = listingRows.length ? listingRows.map((item, index) => `<div class="queue-item employee-row" data-listing-index="${index}">
      <div>
        <strong>${esc(item.label)}</strong>
        <p>${esc(item.collection)} - ${esc(item.city || "")}, ${esc(item.country || "")}</p>
        <small>Status: ${esc(item.status || "active")}</small>
      </div>
      <div class="queue-actions">
        ${String(item.status || "active") === "deleted"
          ? `<button type="button" data-listing-action="restore">Restore</button>`
          : `<button type="button" data-listing-action="delete">Soft Delete</button>`}
      </div>
    </div>`).join("") : "<p class='sub'>No listings matched.</p>";
    wrap.querySelectorAll("[data-listing-action]").forEach(button => {
      const item = listingRows[Number(button.closest("[data-listing-index]").dataset.listingIndex)];
      button.addEventListener("click", () => button.dataset.listingAction === "restore" ? restoreListing(item) : softDeleteListing(item));
    });
  }

  async function softDeleteListing(item) {
    const reason = prompt("Delete reason (optional):", "Super Admin soft delete") || "";
    if (!confirm("This will delete the listing from FLOQR. This action may affect searches and user access.")) return;
    await db.collection(item.collection).doc(item.id).set({
      status:"deleted",
      active:false,
      deletedAt:nowField(),
      deletedByUid:auth.currentUser?.uid || "",
      deleteReason:reason
    }, {merge:true});
    setStatus("Listing soft-deleted.");
    await loadListingDeleteTool();
  }

  async function restoreListing(item) {
    await db.collection(item.collection).doc(item.id).set({
      status:"active",
      active:true,
      restoredAt:nowField(),
      restoredByUid:auth.currentUser?.uid || ""
    }, {merge:true});
    setStatus("Listing restored.");
    await loadListingDeleteTool();
  }

  function syncCriteriaWeightsToForm(weights = {}) {
    const merged = {...DEFAULT_CRITERIA.weights, ...(weights || {})};
    document.querySelectorAll("[data-weight-key]").forEach(input => {
      const key = input.dataset.weightKey;
      if (key && merged[key] != null) input.value = String(merged[key]);
    });
    const jsonEl = byId("aiDiscoveryCriteriaJson");
    if (jsonEl) jsonEl.value = JSON.stringify(merged, null, 2);
  }

  function readCriteriaWeightsFromForm() {
    const weights = {...DEFAULT_CRITERIA.weights};
    document.querySelectorAll("[data-weight-key]").forEach(input => {
      const key = input.dataset.weightKey;
      if (!key) return;
      const num = Number(input.value);
      weights[key] = Number.isFinite(num) ? num : weights[key];
    });
    const jsonEl = byId("aiDiscoveryCriteriaJson");
    if (jsonEl) jsonEl.value = JSON.stringify(weights, null, 2);
    return weights;
  }

  function renderPublishingRuleForm() {
    const api = window.FLOQRDiscoveryGates;
    const catalog = api?.CRAWL_TYPE_CATALOG || [];
    const modes = api?.CONTACT_MODES || [];
    const fields = api?.IMPORT_GATE_FIELDS || [];
    publishingRules = api?.normalizePublishingRules ? api.normalizePublishingRules(publishingRules) : publishingRules;
    const typeSel = byId("aiDiscoveryPublishType");
    const modeSel = byId("aiDiscoveryContactMode");
    if (typeSel && !typeSel.options.length) {
      typeSel.innerHTML = catalog.map(type => `<option value="${esc(type.key)}">${esc(type.label)} (${type.family})</option>`).join("");
    }
    if (typeSel) typeSel.value = activePublishType;
    if (modeSel && !modeSel.options.length) {
      modeSel.innerHTML = modes.map(mode => `<option value="${esc(mode.key)}">${esc(mode.label)}</option>`).join("");
    }
    const rule = publishingRules[activePublishType] || publishingRules.nightclub;
    if (modeSel) modeSel.value = rule?.contactMode || "phoneOrEmail";
    const wrap = byId("aiDiscoveryPublishGates");
    if (wrap) {
      const family = catalog.find(type => type.key === activePublishType)?.family || "venue";
      wrap.innerHTML = fields.filter(field => field.appliesTo === "both" || field.appliesTo === family).map(field => {
        if (field.key === "phone" || field.key === "email") return "";
        const checked = rule?.fields?.[field.key] === 1 ? " checked" : "";
        return `<label><input type="checkbox" data-publish-gate="${esc(field.key)}"${checked}/> ${esc(field.label)}</label>`;
      }).join("");
    }
    const hint = byId("aiDiscoveryPublishRuleHint");
    if (hint) {
      const label = catalog.find(type => type.key === activePublishType)?.label || activePublishType;
      hint.textContent = `${label}: ticked fields plus the contact rule must be filled before Publish, Onboard, or auto-publish. Save keeps the card in review. Promoter(s) and Instagram stay optional unless ticked.`;
    }
  }

  function readPublishingRuleFromForm() {
    const api = window.FLOQRDiscoveryGates;
    publishingRules = api?.normalizePublishingRules ? api.normalizePublishingRules(publishingRules) : publishingRules;
    const type = byId("aiDiscoveryPublishType")?.value || activePublishType;
    activePublishType = type;
    const fields = {...(publishingRules[type]?.fields || {})};
    document.querySelectorAll("[data-publish-gate]").forEach(input => {
      if (!input.dataset.publishGate) return;
      fields[input.dataset.publishGate] = input.checked ? 1 : 0;
    });
    publishingRules[type] = {
      fields,
      contactMode: byId("aiDiscoveryContactMode")?.value || "phoneOrEmail"
    };
    importGates = api?.defaultImportGates ? api.defaultImportGates() : importGates;
    if (publishingRules.nightclub?.fields) importGates.venue = {...publishingRules.nightclub.fields};
    if (publishingRules.daytimeEvent?.fields) importGates.event = {...publishingRules.daytimeEvent.fields};
    return publishingRules;
  }

  function renderImportGateCheckboxes(gates = DEFAULT_CRITERIA.importGates) {
    const api = window.FLOQRDiscoveryGates;
    importGates = api?.normalizeImportGates ? api.normalizeImportGates(gates) : gates;
    renderPublishingRuleForm();
  }

  function readImportGatesFromForm() {
    readPublishingRuleFromForm();
    return importGates;
  }

  async function loadCriteria() {
    const snap = await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").get();
    const criteria = snap.exists ? snap.data() : DEFAULT_CRITERIA;
    const api = window.FLOQRDiscoveryGates;
    syncCriteriaWeightsToForm(criteria.weights || DEFAULT_CRITERIA.weights);
    if (byId("aiDiscoveryCriteriaNotes")) byId("aiDiscoveryCriteriaNotes").value = criteria.notes || "";
    publishingRules = api?.normalizePublishingRules
      ? api.normalizePublishingRules(criteria.publishingRules || DEFAULT_CRITERIA.publishingRules)
      : (criteria.publishingRules || DEFAULT_CRITERIA.publishingRules);
    pastEventPolicy = api?.normalizePastEventPolicy
      ? api.normalizePastEventPolicy(criteria.pastEventPolicy || DEFAULT_CRITERIA.pastEventPolicy)
      : (criteria.pastEventPolicy || DEFAULT_CRITERIA.pastEventPolicy);
    if (byId("aiDiscoveryIgnorePast")) byId("aiDiscoveryIgnorePast").checked = pastEventPolicy.ignoreOnCrawl !== 0;
    if (byId("aiDiscoveryRetireDays")) byId("aiDiscoveryRetireDays").value = String(pastEventPolicy.retireAfterDays ?? 14);
    if (byId("aiDiscoveryRemoveDays")) byId("aiDiscoveryRemoveDays").value = String(pastEventPolicy.removeAfterDays ?? 14);
    if (byId("aiDiscoveryGeminiOn")) byId("aiDiscoveryGeminiOn").checked = criteria.geminiExtraction?.enabled !== false;
    if (byId("ticketmasterOn")) byId("ticketmasterOn").checked = criteria.ticketmaster?.enabled !== false;
    loadTicketmasterStatus();
    renderImportGateCheckboxes(criteria.importGates || DEFAULT_CRITERIA.importGates);
  }

  async function saveCriteria() {
    const weights = readCriteriaWeightsFromForm();
    const gates = readImportGatesFromForm();
    await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").set({
      active:true,
      criteriaName:"Default Nightlife Rating",
      weights,
      importGates: gates,
      publishingRules,
      pastEventPolicy,
      notes:byId("aiDiscoveryCriteriaNotes")?.value || "",
      updatedAt:nowField()
    }, {merge:true});
    setStatus("AI discovery rating criteria and publishing rules saved.");
    renderQueueCards();
  }

  async function saveImportGates() {
    readPublishingRuleFromForm();
    await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").set({
      importGates,
      publishingRules,
      updatedAt:nowField()
    }, {merge:true});
    setStatus("Publishing rule saved. Publish / Onboard / auto-publish now use this crawl type.");
    renderQueueCards();
  }

  function downloadTextFile(filename, text, mime = "text/csv;charset=utf-8") {
    const blob = new Blob([text], {type: mime});
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function downloadSampleCsv() {
    const api = window.FLOQRDiscoveryGates;
    const csv = api?.sampleDiscoveryCsv ? api.sampleDiscoveryCsv() : "";
    downloadTextFile("floqr-discovery-template.csv", csv);
    writeDiscoveryLog("csv_template", "Downloaded AI Crawling CSV template");
    setStatus("Downloaded the AI Crawling CSV template. Import uses the same headers.");
  }

  function unpublishedQueueRows() {
    return (allQueueRows.length ? allQueueRows : queueRows).filter(isOpenStatus);
  }

  function exportUnpublishedCsv() {
    const api = window.FLOQRDiscoveryGates;
    const rows = unpublishedQueueRows();
    const csv = api?.serializeDiscoveryCsv ? api.serializeDiscoveryCsv(rows) : "";
    downloadTextFile(`floqr-discovery-unpublished-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    writeDiscoveryLog("csv_export", `Exported ${rows.length} unpublished discovery row(s)`, {count: rows.length});
    const report = byId("aiDiscoveryCsvReport");
    if (report) report.innerHTML = simpleRows([["Exported unpublished rows", String(rows.length)], ["Template", api?.csvHeaderRow?.() || ""]]);
    setStatus(`Exported ${rows.length} unpublished discovery row(s) using the shared CSV template.`);
  }

  async function importDiscoveryCsv() {
    const api = window.FLOQRDiscoveryGates;
    if (!api?.parseDiscoveryCsv) {
      setStatus("CSV parser is not loaded.");
      return;
    }
    if (!csvFileText) {
      setStatus("Choose a CSV file that uses the sample template first.");
      return;
    }
    const parsed = api.parseDiscoveryCsv(csvFileText);
    const report = byId("aiDiscoveryCsvReport");
    if (!parsed.templateMatch) {
      if (report) report.innerHTML = `<p class="sub">${esc(parsed.errors.join(" "))}</p>`;
      setStatus("CSV headers must match the sample template.");
      return;
    }
    const {clubs, events, rows: queue} = await crawlData({force: true});
    const universe = [
      ...liveClubRows(clubs).map(row => ({...row, collection: "clubLocations"})),
      ...events.map(row => ({...row, collection: "events", entityKind: row.entityKind || "event"})),
      ...queue.map(row => ({...row, collection: "aiDiscoveryQueue"}))
    ];
    let written = 0;
    let skippedPast = 0;
    let skippedDuplicates = 0;
    const blocked = [];
    for (const record of parsed.records) {
      let next = applyClientDiscoveryStamp(record, universe);
      if (pastEventPolicy.ignoreOnCrawl !== 0 && String(next.lifecycleStatus || "") === "past") {
        skippedPast += 1;
        continue;
      }
      if (queueStatus(next) === "duplicate") {
        skippedDuplicates += 1;
        continue;
      }
      const decision = api.publishBlockers ? api.publishBlockers(next, gateBundle()) : {ok: !missingDatapoints(next).length};
      const id = slug(`csv-${next.proposedTitle || "listing"}-${next.city || ""}-${Date.now()}-${written}`);
      await db.collection("aiDiscoveryQueue").doc(id).set({
        ...next,
        discoveryMode: "csv-import",
        status: "pendingReview",
        crawlResultStatus: decision.ok ? "ready-for-approval" : (next.duplicateFlag ? "possible-duplicate" : "missing-required-datapoints"),
        collectedAtIso: new Date().toISOString(),
        collectedAt: nowField(),
        createdAt: nowField(),
        updatedAt: nowField()
      }, {merge: true});
      universe.push({...next, id, collection: "aiDiscoveryQueue"});
      written += 1;
      if (!decision.ok) blocked.push(`${next.proposedTitle || id}: ${(decision.blockers || []).join(", ")}`);
    }
    writeDiscoveryLog("csv_import", `Imported ${written} CSV row(s)`, {written, skippedPast, skippedDuplicates, blocked: blocked.length});
    if (report) {
      report.innerHTML = simpleRows([
        ["Imported to queue", String(written)],
        ["Skipped past events", String(skippedPast)],
        ["Skipped, marked duplicate before", String(skippedDuplicates)],
        ["Need review / blocked from live publish", String(blocked.length)]
      ]) + (blocked.length ? `<p class="sub small">${esc(blocked.slice(0, 8).join(" · "))}</p>` : "");
    }
    setStatus(`Imported ${written} CSV row(s). Duplicates and incomplete rows stay in review — they are not live.`);
    invalidateCrawlData();
    await loadDiscoveryQueue();
  }

  function readPastEventPolicyFromForm() {
    const api = window.FLOQRDiscoveryGates;
    pastEventPolicy = api?.normalizePastEventPolicy ? api.normalizePastEventPolicy({
      ignoreOnCrawl: byId("aiDiscoveryIgnorePast")?.checked ? 1 : 0,
      retireAfterDays: Number(byId("aiDiscoveryRetireDays")?.value || 14),
      removeAfterDays: Number(byId("aiDiscoveryRemoveDays")?.value || 14)
    }) : pastEventPolicy;
    return pastEventPolicy;
  }

  async function savePastEventPolicy() {
    readPastEventPolicyFromForm();
    await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").set({
      pastEventPolicy,
      updatedAt: nowField()
    }, {merge: true});
    setStatus("Past-event policy saved. The crawler ignores past dates when Ignore is on.");
  }

  /** Master Admin → AI Crawling → Rules: Gemini reads venue pages on every crawl run (on by default since s3.5.053: features ship on). */
  async function saveGeminiExtractionSetting() {
    const enabled = !!byId("aiDiscoveryGeminiOn")?.checked;
    await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").set({
      geminiExtraction: {enabled, model: "gemini-3.8-flash", updatedByUid: auth.currentUser?.uid || ""},
      updatedAt: nowField()
    }, {merge: true});
    writeDiscoveryLog("gemini_setting", `Gemini on crawl runs ${enabled ? "on" : "off"}`, {enabled});
    setStatus(enabled
      ? "Gemini is on: the next crawl run reads venue pages with Gemini 3.8 Flash (up to 40 venues per run)."
      : "Gemini is off for crawl runs. Fill missing with Gemini still works on a single card.");
  }

  /** Master Admin → AI Mgmt Portal → Find → Run & schedule → Ticketmaster (ADR 0067). */
  function setTicketmasterStatus(text) {
    if (byId("ticketmasterStatus")) byId("ticketmasterStatus").textContent = text;
  }

  async function loadTicketmasterStatus() {
    if (!byId("ticketmasterStatus")) return;
    try {
      const snap = await db.collection("aiCrawlerSchedules").doc("ticketmaster").get();
      const state = snap.exists ? snap.data() || {} : {};
      const at = state.updatedAt?.toDate?.();
      setTicketmasterStatus(state.message ? `${at ? `${at.toLocaleString()}: ` : ""}${state.message}` : "No import has run yet.");
    } catch (error) {
      setTicketmasterStatus(`Could not read the last import: ${error.message}`);
    }
  }

  async function saveTicketmasterSetting() {
    const enabled = !!byId("ticketmasterOn")?.checked;
    try {
      await db.collection("aiDiscoveryRatingCriteria").doc("defaultNightlifeRating").set({
        ticketmaster: {enabled, updatedByUid: auth.currentUser?.uid || ""},
        updatedAt: nowField()
      }, {merge: true});
      setTicketmasterStatus(enabled ? "Saved. The Ticketmaster import is on." : "Saved. The Ticketmaster import is off.");
    } catch (error) {
      setTicketmasterStatus(`Not saved: ${error.message}`);
    }
  }

  async function runTicketmasterNow() {
    setTicketmasterStatus("Reading Ticketmaster. This can take up to 15 minutes, and it goes on if you leave this page.");
    try {
      const call = firebase.app().functions("us-central1").httpsCallable("runTicketmasterImport", {timeout: 910000});
      setTicketmasterStatus((await call({})).data?.message || "Import finished.");
    } catch (error) {
      setTicketmasterStatus(error.message || "The import did not finish.");
    }
  }

  async function withBusyButton(button, work, busyText) {
    if (!button) return work();
    if (button.classList.contains("is-busy")) return;
    const original = button.textContent;
    button.disabled = true;
    button.classList.add("is-busy");
    button.setAttribute("aria-busy", "true");
    button.textContent = busyText || "Working…";
    try { return await work(); }
    finally {
      button.disabled = false;
      button.classList.remove("is-busy");
      button.removeAttribute("aria-busy");
      button.textContent = original;
    }
  }

  async function cleanPastEventsNow() {
    const button = byId("aiDiscoveryCleanPastBtn");
    return withBusyButton(button, async () => {
    readPastEventPolicyFromForm();
    const hours = Math.max(0, Number(pastEventPolicy.removeAfterDays || 0) * 24);
    try {
      setStatus("Clean past events sent. Waiting for the function…");
      const callable = firebase.functions().httpsCallable("retirePastCrawledEvents");
      const result = await callable({mode: "remove", olderThanHours: hours, limit: 400});
      const summary = result.data || {};
      writeDiscoveryLog("past_event_cleaned", "Master Admin cleaned past events", summary);
      setStatus(`Cleaned past events. Removed ${summary.removed || 0}, retired ${summary.retired || 0}.`);
    } catch (error) {
      setStatus(error?.message || "Could not clean past events. Functions deploy may still be pending.");
      writeDiscoveryLog("past_event_cleaned", error?.message || "clean failed", {error: error?.message || String(error)});
    }
    }, "Cleaning — function received…");
  }

  function setStatus(value) {
    const el = byId("aiDiscoveryStatus");
    if (el) el.textContent = value || "";
  }

  let masterPanelBound = false;
  let masterPanelLoading = null;
  async function mountMasterAdminPanel(options = {}) {
    db = options.db || db;
    auth = options.auth || auth;
    if (!db || !auth || !byId("aiCrawling")) return;
    if (masterPanelLoading) return masterPanelLoading;
    masterPanelLoading = (async () => {
      await ensureDiscoveryDefaults();
      /* Crawl run buttons live in diagnostics JS; bind them here so Instant Crawl works without opening Diagnostics. */
      window.FLOQRDiagnostics?.ensureCrawlReady?.({db, auth});
      if (!window.FLOQRDiagnostics?.runInstantCrawl && !bindAiCrawlPages.instantFallback) {
        bindAiCrawlPages.instantFallback = true;
        byId("aiCrawling")?.addEventListener("click", event => {
          const instant = event.target?.closest?.("[data-ai-crawl-action='instant'], #runInstantCrawlBtn");
          if (!instant || instant.classList.contains("is-busy")) return;
          instant.disabled = true;
          instant.classList.add("is-busy");
          instant.setAttribute("aria-busy", "true");
          instant.textContent = "Sending Instant Crawl…";
          setStatus("Instant Crawl is not wired — hard-refresh so ai-diagnostics-service.js loads, then click again.");
        });
      }
      /* Counts live in #aiCrawlingSummary from masterAdminRollups; keep operator how-to here. */
      bindAiCrawlPages();
      showAiCrawlPage("review");
      byId("aiDiscoverySummary").innerHTML = `<ol class="ai-crawl-steps">
        <li><strong>Run</strong> — Instant Crawl or the saved schedule searches Google Places and official pages.</li>
        <li><strong>Review</strong> — Fill missing fields. Save keeps a draft. Publish only when the rule passes and it is not a duplicate.</li>
        <li><strong>Live</strong> — Published listings appear on Search. Auto-publish emails Master Admin. Logs are under Diagnostics → AI Crawling.</li>
      </ol>
      <p class="sub small">The same or nearly the same club name is one club (Monaco = Monte Carlo). A shared address, phone, email, website or Instagram under another name is checked on the Duplicates page. Nightclubs need Name, Genre, DJ(s), Address, City, Country, and a Phone or Email.</p>`;
      window.FLOQRMasterAdminRollup?.paintForPanel?.("aiCrawling");
      if (!masterPanelBound) {
        masterPanelBound = true;
        byId("aiDiscoveryRefreshBtn")?.addEventListener("click", () => loadDiscoveryQueue({force: true}));
        byId("aiDiscoveryStatusFilter")?.addEventListener("change", () => loadDiscoveryQueue());
        byId("aiDiscoveryReadinessFilter")?.addEventListener("change", renderQueueCards);
        let cityTimer = 0;
        byId("aiDiscoveryCityFilter")?.addEventListener("input", () => {
          clearTimeout(cityTimer);
          cityTimer = setTimeout(() => loadDiscoveryQueue(), 350);
        });
        byId("aiDiscoverySelectReadyBtn")?.addEventListener("click", selectAllReadyForOnboard);
        byId("aiDiscoveryClearSelectionBtn")?.addEventListener("click", clearOnboardSelection);
        byId("aiDiscoveryMassOnboardBtn")?.addEventListener("click", massOnboardSelected);
        byId("saveAiDiscoveryCriteriaBtn")?.addEventListener("click", saveCriteria);
        byId("saveAiDiscoveryImportGatesBtn")?.addEventListener("click", saveImportGates);
        byId("aiDiscoveryPublishType")?.addEventListener("change", () => {
          const next = byId("aiDiscoveryPublishType")?.value || "nightclub";
          const typeSel = byId("aiDiscoveryPublishType");
          if (typeSel) typeSel.value = activePublishType;
          readPublishingRuleFromForm();
          activePublishType = next;
          if (typeSel) typeSel.value = next;
          renderPublishingRuleForm();
        });
        byId("aiDiscoveryContactMode")?.addEventListener("change", readPublishingRuleFromForm);
        byId("aiDiscoveryCsvTemplateBtn")?.addEventListener("click", downloadSampleCsv);
        byId("aiDiscoveryCsvExportBtn")?.addEventListener("click", exportUnpublishedCsv);
        byId("aiDiscoveryCsvFile")?.addEventListener("change", async event => {
          const file = event.target.files?.[0];
          csvFileText = file ? await file.text() : "";
          setStatus(file ? `CSV ready: ${file.name}` : "No CSV selected.");
        });
        byId("aiDiscoveryCsvImportBtn")?.addEventListener("click", importDiscoveryCsv);
        byId("saveAiDiscoveryPastPolicyBtn")?.addEventListener("click", savePastEventPolicy);
        byId("saveAiDiscoveryGeminiBtn")?.addEventListener("click", saveGeminiExtractionSetting);
        byId("aiDiscoveryCleanPastBtn")?.addEventListener("click", cleanPastEventsNow);
        byId("saveTicketmasterBtn")?.addEventListener("click", saveTicketmasterSetting);
        byId("runTicketmasterBtn")?.addEventListener("click", event => withBusyButton(event.currentTarget, runTicketmasterNow, "Importing…"));
        byId("aiDiscoveryCriteriaJson")?.addEventListener("change", () => {
          try {
            syncCriteriaWeightsToForm(JSON.parse(byId("aiDiscoveryCriteriaJson").value || "{}"));
          } catch (_e) { /* keep form values if advanced dump is invalid */ }
        });
        document.querySelectorAll("[data-weight-key]").forEach(input => {
          input.addEventListener("input", readCriteriaWeightsFromForm);
        });
        byId("listingDeleteSearch")?.addEventListener("input", loadListingDeleteTool);
        byId("listingIncludeDeleted")?.addEventListener("change", loadListingDeleteTool);
      }
      await loadCriteria();
      invalidateCrawlData();
    await loadDiscoveryQueue();
      await loadListingDeleteTool();
    })().finally(() => { masterPanelLoading = null; });
    return masterPanelLoading;
  }

  window.FLOQRAIDiscovery = {
    DEFAULT_SOURCES,
    DEFAULT_CRITERIA,
    mountMasterAdminPanel,
    // Callers outside this file (crawl runs, source extract) just wrote new rows: always re-read.
    loadDiscoveryQueue: options => loadDiscoveryQueue({force: true, ...(options && typeof options === "object" && !options.type ? options : {})}),
    jumpToStatus,
    showAiCrawlPage,
    loadListingDeleteTool,
    loadImportInventory,
    loadDuplicates,
    buildDuplicateLists,
    sureToKeepOut,
    buildImportRows
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindAiCrawlPages, {once: true});
  } else {
    bindAiCrawlPages();
  }
})();
