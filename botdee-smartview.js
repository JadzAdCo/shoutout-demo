/* BOT DEE SMARTview renderer — typed payloads only, no innerHTML from model text. */
(function (global) {
  "use strict";

  const t = (key, fallback, vars) => {
    const value = global.FLOQRI18n?.t?.(key, vars);
    return value && value !== key ? value : fallback;
  };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    }[c]));
  }

  function isDisplayPath(pathname) {
    const file = String(pathname || "").split("/").pop().toLowerCase();
    return file === "display.html" || file === "display2.html";
  }

  /** Path under the Pages project root (e.g. ./club-profile.html or ./images/foo.jpg). */
  function relativeRepoPath(pathname) {
    const path = String(pathname || "");
    const marker = "/shoutout-demo/";
    const idx = path.indexOf(marker);
    const tail = idx >= 0 ? path.slice(idx + marker.length) : path.replace(/^\//, "");
    return tail ? `./${tail}` : "";
  }

  /** Same-origin app links as ./file?query — GitHub Pages /shoutout-demo/ safe. Never ?v= on page links. */
  function resolveSameOriginHref(href) {
    const raw = String(href || "").trim();
    if (!raw || /javascript:/i.test(raw)) return "";
    if (raw.startsWith("./") && !raw.startsWith("./http")) {
      const nav = global.FLOQRNav;
      if (nav?.stampCurrentVersion && !isDisplayPath(raw)) return nav.stampCurrentVersion(raw);
      if (isDisplayPath(raw)) return nav?.stableDisplayUrl
        ? nav.stableDisplayUrl(new URL(raw, global.location.href).searchParams.get("location") || "")
        : raw.replace(/[?&]v=[^&#]+/g, "").replace(/\?&/, "?").replace(/\?$/, "");
      return raw;
    }
    try {
      const resolved = new URL(raw, global.location.href);
      if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return "";
      if (resolved.origin !== global.location.origin) return resolved.href;
      const nav = global.FLOQRNav;
      if (isDisplayPath(resolved.pathname)) {
        resolved.searchParams.delete("v");
        const loc = resolved.searchParams.get("location") || "";
        if (nav?.stableDisplayUrl) {
          const board = resolved.pathname.split("/").pop() === "display2.html" ? "secondary" : "";
          return nav.stableDisplayUrl(loc, board ? {board} : {});
        }
        const rel = relativeRepoPath(resolved.pathname);
        const search = resolved.searchParams.toString();
        return `${rel}${search ? `?${search}` : ""}${resolved.hash || ""}`;
      }
      const rel = `${relativeRepoPath(resolved.pathname)}${resolved.search || ""}${resolved.hash || ""}`;
      if (nav?.stampCurrentVersion) return nav.stampCurrentVersion(rel);
      return rel || raw;
    } catch (_) {
      return raw.startsWith("./") || raw.startsWith("/") ? raw : "";
    }
  }

  function resolveImageSrc(url) {
    const raw = String(url || "").trim();
    if (!raw || /javascript:/i.test(raw)) return "";
    if (raw.startsWith("./")) {
      const v = global.FLOQRNav?.appVersion || "";
      if (v && !/[?&]v=/.test(raw)) {
        return `${raw}${raw.includes("?") ? "&" : "?"}v=${encodeURIComponent(v)}`;
      }
      return raw;
    }
    try {
      const resolved = new URL(raw, global.location.href);
      if (resolved.origin !== global.location.origin) {
        const floqrPath = raw.replace(/^https?:\/\/[^/]+/i, "");
        if (floqrPath.startsWith("/images/")) {
          const v = global.FLOQRNav?.appVersion || "";
          return `./${floqrPath.replace(/^\//, "")}${v ? `?v=${encodeURIComponent(v)}` : ""}`;
        }
        return resolved.href;
      }
      let rel = relativeRepoPath(resolved.pathname);
      if (!rel) rel = `./${resolved.pathname.split("/").pop()}`;
      if (rel.startsWith("./images/") && !resolved.searchParams.has("v")) {
        const v = global.FLOQRNav?.appVersion || "";
        if (v) return `${rel}`;
      }
      return `${rel}${resolved.search || ""}`;
    } catch (_) {
      return raw;
    }
  }

  function wireActionLinks(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll("a[href]").forEach(anchor => {
      const fixed = resolveSameOriginHref(anchor.getAttribute("href"));
      if (fixed) anchor.setAttribute("href", fixed);
    });
  }

  const PLACE_KINDS = new Set([
    "venue", "restaurant", "hotel", "short_term_rental", "event",
    "real_estate", "product", "travel", "vehicle"
  ]);

  const KIND_LABELS = {
    venue: {key: "botdee.sv.kindVenue", label: "Venue"},
    restaurant: {key: "botdee.sv.kindRestaurant", label: "Restaurant"},
    hotel: {key: "botdee.sv.kindHotel", label: "Hotel"},
    short_term_rental: {key: "botdee.sv.kindRental", label: "Short-term rental"},
    event: {key: "botdee.sv.kindEvent", label: "Event"},
    travel: {key: "botdee.sv.kindTravel", label: "Travel"},
    vehicle: {key: "botdee.sv.kindVehicle", label: "Vehicle"},
    product: {key: "botdee.sv.kindProduct", label: "Product"},
    real_estate: {key: "botdee.sv.kindEstate", label: "Real estate"}
  };

  function isPlacePayload(payload) {
    return !!(payload && PLACE_KINDS.has(payload.kind));
  }

  function kindLabel(kind) {
    const row = KIND_LABELS[kind];
    return row ? t(row.key, row.label) : String(kind || "");
  }

  function placeVisual(payload) {
    const resolver = global.FLOQRSmartVisualsResolver;
    if (!resolver?.resolvePlaceCard) {
      return {backgroundUrl: "", backgroundId: "", stencilUrl: "", stencilId: "", tags: []};
    }
    const catalog = global.FLOQRSmartVisualsCatalog;
    const selection = resolver.resolvePlaceCard(payload, catalog);
    const publishedUrl = String(payload?.floqrPublicData?.smartBackgroundUrl || payload?.smartBackgroundUrl || "").trim();
    const urls = resolver.urlsFor
      ? resolver.urlsFor(Object.assign({}, selection, publishedUrl ? {backgroundUrl: publishedUrl} : {}), catalog)
      : {};
    const tags = Array.isArray(selection.tags)
      ? selection.tags
      : (resolver.normalizeSmartViewTags
        ? resolver.normalizeSmartViewTags(payload?.floqrPublicData?.smartTags || payload?.tags)
        : []);
    return {
      backgroundId: selection.backgroundId || "",
      backgroundUrl: urls.backgroundUrl || "",
      stencilId: selection.stencilId || "",
      stencilUrl: urls.stencilUrl || "",
      stencilName: urls.stencilName || "",
      tags
    };
  }

  function placeTagList(tags) {
    const seen = new Set();
    const list = [];
    (Array.isArray(tags) ? tags : []).forEach(tag => {
      const raw = String(tag || "");
      const next = raw.indexOf("destination:") === 0 ? raw.slice("destination:".length) : raw;
      if (!next || seen.has(next)) return;
      seen.add(next);
      list.push(next);
    });
    return list.slice(0, 8);
  }

  function placeTagHtml(tags) {
    const shown = placeTagList(tags);
    if (!shown.length) return "";
    return `<div class="botdee-sv-tags" data-sv-place-tags="1">${shown.map(tag =>
      `<span class="botdee-sv-tag">${esc(tag)}</span>`
    ).join("")}</div>`;
  }

  function hiddenPlaceTagsAttr(tags) {
    const shown = placeTagList(tags);
    if (!shown.length) return "";
    return ` data-sv-place-tag-list="${esc(JSON.stringify(shown))}"`;
  }

  function placeTabItemsFrom(payload, id) {
    const pd = payload && payload.floqrPublicData ? payload.floqrPublicData : {};
    if (id === "things" && Array.isArray(pd.thingsToDo) && pd.thingsToDo.length) {
      return pd.thingsToDo.map(title => ({title: String(title || "").trim()})).filter(row => row.title).slice(0, 8);
    }
    if (id === "security" && pd.securityDetails) {
      return String(pd.securityDetails).split(/\n+/).map(line => ({title: line.trim()})).filter(row => row.title).slice(0, 8);
    }
    const tabs = pd.placeTabs;
    const rows = tabs && Array.isArray(tabs[id]) ? tabs[id] : [];
    return rows.filter(row => row && String(row.title || "").trim()).slice(0, 6);
  }

  /* Event time in the patron's language and the venue's own time zone, e.g. "Fri, Dec 27, 10:00 PM". */
  function placeEventWhen(item) {
    const ms = Date.parse(String(item.startAt || ""));
    if (!Number.isFinite(ms)) return "";
    try {
      return new Intl.DateTimeFormat(viewerLanguage(), {
        weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
        timeZone: String(item.timeZone || "UTC")
      }).format(new Date(ms));
    } catch (_) {
      return "";
    }
  }

  function placeTabItemHtml(item) {
    const title = String(item.title || "").trim();
    if (!title) return "";
    if (item.startAt) {
      const when = placeEventWhen(item);
      const ticket = /^https:\/\//i.test(String(item.ticketUrl || ""))
        ? ` <a class="botdee-sv-place-link" href="${esc(item.ticketUrl)}" target="_blank" rel="noopener noreferrer">${esc(t("botdee.place.tickets", "Tickets"))}</a>`
        : "";
      const whenHtml = when ? `<span class="botdee-sv-place-when">${esc(when)}</span>` : "";
      const blurbHtml = item.blurb ? `<span class="botdee-sv-place-blurb">${esc(item.blurb)}</span>` : "";
      return `<li><span class="botdee-sv-place-title">${esc(title)}</span>${whenHtml}${blurbHtml}${ticket}</li>`;
    }
    const rawHref = String(item.href || "").trim();
    const allowed = /^\.\/club-profile\.html\?location=[^&]+$/.test(rawHref);
    const href = allowed ? resolveSameOriginHref(rawHref) : "";
    const label = item.labelKey
      ? `<span class="botdee-sv-place-label">${esc(t(item.labelKey, item.label || ""))}</span>`
      : "";
    const name = href
      ? `<a class="botdee-sv-place-link" href="${esc(href)}">${esc(title)}</a>`
      : `<span class="botdee-sv-place-title">${esc(title)}</span>`;
    const blurb = item.blurb ? `<span class="botdee-sv-place-blurb">${esc(item.blurb)}</span>` : "";
    return `<li>${label}${name}${blurb}</li>`;
  }

  function placeTabsHtml(payload) {
    const tabs = [
      {id: "things", key: "botdee.place.tabThings", fallback: "Things to do"},
      {id: "security", key: "botdee.place.tabSecurity", fallback: "Security"},
      {id: "commute", key: "botdee.place.tabCommute", fallback: "Commute"},
      {id: "events", key: "botdee.place.tabEvents", fallback: "Top events"},
      {id: "venues", key: "botdee.place.tabVenues", fallback: "Venues"}
    ].filter(tab => (tab.id !== "events" && tab.id !== "venues") || placeTabItemsFrom(payload, tab.id).length);
    const stub = t("botdee.place.tabStub", "Nothing here yet.");
    const buttons = tabs.map((tab, i) =>
      `<button type="button" class="botdee-sv-place-tab" role="tab" data-place-tab="${tab.id}" aria-selected="${i === 0 ? "true" : "false"}">${esc(t(tab.key, tab.fallback))}</button>`
    ).join("");
    const panels = tabs.map((tab, i) => {
      const items = placeTabItemsFrom(payload, tab.id).map(placeTabItemHtml).filter(Boolean);
      if (!items.length) {
        return `<div class="botdee-sv-place-panel is-stub" role="tabpanel" data-place-panel="${tab.id}"${i ? " hidden" : ""}>${esc(stub)}</div>`;
      }
      const moreCount = tab.id === "venues" ? Math.max(0, Number(payload?.floqrPublicData?.placeTabs?.venuesMore) || 0) : 0;
      const moreHtml = moreCount
        ? `<p class="botdee-sv-place-more">${esc(t("botdee.place.venuesMore", "+{n} more venues: ask BOT DEE to see them all.").replace("{n}", String(moreCount)))}</p>`
        : "";
      return `<div class="botdee-sv-place-panel" role="tabpanel" data-place-panel="${tab.id}"${i ? " hidden" : ""}><ul class="botdee-sv-place-list">${items.join("")}</ul>${moreHtml}</div>`;
    }).join("");
    return `<div class="botdee-sv-place-tabs" data-place-tabs="1"><div class="botdee-sv-place-tablist" role="tablist">${buttons}</div>${panels}</div>`;
  }

  function bindPlaceTabs(root) {
    (root.querySelectorAll("[data-place-tabs]") || []).forEach(host => {
      if (host.dataset.placeTabsBound === "1") return;
      host.dataset.placeTabsBound = "1";
      host.querySelectorAll("[data-staff-more]").forEach(btn => {
        btn.addEventListener("click", () => {
          const pages = Array.from(host.querySelectorAll("[data-staff-page]"));
          const current = pages.findIndex(page => !page.hidden);
          const next = btn.getAttribute("data-staff-back") === "1" || current + 1 >= pages.length ? 0 : current + 1;
          pages.forEach((page, i) => { page.hidden = i !== next; });
          const last = next + 1 >= pages.length;
          btn.setAttribute("data-staff-back", last ? "1" : "0");
          btn.textContent = last ? btn.getAttribute("data-label-back") : btn.getAttribute("data-label-more");
        });
      });
      host.querySelectorAll("[data-venue-prompt]").forEach(btn => {
        btn.addEventListener("click", () => {
          const prompt = String(btn.getAttribute("data-venue-prompt") || "").trim();
          if (!prompt) return;
          if (typeof global.FLOQRBotDeeChat?.sendMessage === "function") {
            global.FLOQRBotDeeChat.sendMessage(prompt);
            return;
          }
          const input = global.document?.getElementById("botDeeChatInput");
          const form = global.document?.getElementById("botDeeChatForm");
          if (input) {
            input.value = prompt;
            form?.dispatchEvent(new Event("submit", {bubbles: true, cancelable: true}));
          }
        });
      });
      host.querySelectorAll("[data-venue-car]").forEach(car => {
        const dots = Array.from(car.parentElement.querySelectorAll(".botdee-sv-venue-dots i"));
        car.addEventListener("scroll", () => {
          const width = car.firstElementChild ? car.firstElementChild.getBoundingClientRect().width + 8 : 0;
          const at = width ? Math.min(dots.length - 1, Math.max(0, Math.round(car.scrollLeft / width))) : 0;
          dots.forEach((dot, i) => dot.classList.toggle("is-on", i === at));
        }, {passive: true});
      });
      host.querySelectorAll("[data-place-tab]").forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-place-tab");
          host.querySelectorAll("[data-place-tab]").forEach(other => {
            other.setAttribute("aria-selected", other === btn ? "true" : "false");
          });
          host.querySelectorAll("[data-place-panel]").forEach(panel => {
            panel.hidden = panel.getAttribute("data-place-panel") !== id;
          });
        });
      });
    });
  }

  function chromeIconSrc() {
    const scheme = global.FLOQRChromeScheme;
    const url = scheme?.iconUrl?.("botDee");
    if (url) return url;
    return "./images/chrome/botdee-nightlife.jpg";
  }

  function ratingRow(row) {
    if (!row || !row.provider) return "";
    const value = Number.isFinite(Number(row.value)) ? Number(row.value).toFixed(1) : "—";
    return `<li><span class="botdee-sv-provider">${esc(row.provider)}</span> <span>${esc(value)}</span></li>`;
  }

  const PRIMARY_META = [
    {id: "Social", icon: "♧", key: "botdee.sv.social", label: "Social"},
    {id: "Dating", icon: "♡", key: "botdee.sv.dating", label: "Dating"},
    {id: "Dining", icon: "♜", key: "botdee.sv.dining", label: "Dining"},
    {id: "Future Travels", icon: "✈", key: "botdee.sv.futureTravels", label: "Future Travels"}
  ];
  const SOCIAL_SUB = [
    {id: "Music", key: "botdee.sv.music", label: "Music"},
    {id: "Nightlife", key: "botdee.sv.nightlife", label: "Nightlife"},
    {id: "Sports", key: "botdee.sv.sports", label: "Sports"},
    {id: "Events", key: "botdee.sv.events", label: "Events"}
  ];

  function peopleOf(payload) {
    return payload && payload.floqrPublicData && payload.floqrPublicData.peopleV2
      ? payload.floqrPublicData.peopleV2
      : null;
  }

  let overlaySession = null;

  function captureChatState() {
    const input = global.document?.getElementById("botDeeChatInput");
    const log = global.document?.getElementById("botDeeTranscript");
    return {
      draft: input ? input.value : "",
      scroll: log ? log.scrollTop : 0,
      active: global.document?.activeElement || null
    };
  }

  function restoreChatState(state) {
    if (!state) return;
    const input = global.document?.getElementById("botDeeChatInput");
    const log = global.document?.getElementById("botDeeTranscript");
    if (input && typeof state.draft === "string") {
      input.value = state.draft;
      global.FLOQRBotDeeComposer?.resize?.(input);
    }
    if (log && Number.isFinite(state.scroll)) log.scrollTop = state.scroll;
    try { state.active?.focus?.(); } catch (_) { /* ignore */ }
  }

  function subtabsFor(primary) {
    if (primary === "Social") return SOCIAL_SUB;
    if (primary === "Dating") {
      return [
        {id: "Preferences", key: "botdee.sv.preferences", label: "Preferences"},
        {id: "Discovery", key: "botdee.sv.discovery", label: "Discovery"}
      ];
    }
    if (primary === "Dining") {
      return [
        {id: "Cuisines", key: "botdee.sv.cuisines", label: "Cuisines"},
        {id: "Experiences", key: "botdee.sv.experiences", label: "Experiences"}
      ];
    }
    return [
      {id: "Upcoming", key: "botdee.sv.upcoming", label: "Upcoming"},
      {id: "Past", key: "botdee.sv.past", label: "Past"},
      {id: "Interests", key: "botdee.sv.interests", label: "Interests"}
    ];
  }

  function tagsForPeople(people, primary, secondary) {
    if (primary === "Dating" && !people?.datingVisible) return [];
    const group = people?.categories?.[primary];
    if (!group || typeof group !== "object") return [];
    const rows = group[secondary];
    return Array.isArray(rows)
      ? rows.map(tag => String(tag || "").trim()).filter(Boolean)
      : [];
  }

  function currentOverlaySession() {
    return overlaySession;
  }

  function rememberOverlaySession(session) {
    overlaySession = session || null;
    return overlaySession;
  }

  function overlayMediaList(session) {
    const people = session?.people || {};
    const media = people.media || {};
    if ((session?.mediaType || "photos") === "videos") {
      return Array.isArray(media.videos) ? media.videos : [];
    }
    return Array.isArray(media.photos) ? media.photos : [];
  }

  function advanceOverlayMedia(delta) {
    const session = overlaySession;
    if (!session) return null;
    const list = overlayMediaList(session);
    const len = Math.max(list.length, 1);
    session.mediaIndex = ((Number(session.mediaIndex) || 0) + Number(delta || 0) + len) % len;
    return session;
  }

  function statusLabel(summary) {
    if (!summary) return "";
    if (summary.status === "translated") return "";
    if (summary.failed) return t("botdee.sv.translationFailed", "Translation failed. Showing the source language.");
    if (summary.pending) {
      return t("botdee.sv.translationPending", "Translation pending. Showing the source language.")
        + (summary.sourceLocale ? ` (${esc(summary.sourceLocale)})` : "");
    }
    return "";
  }

  function isCompactCard(payload) {
    const people = peopleOf(payload);
    return !!(people && people.presentation === "peopleSmartCard");
  }

  function subjectUidOf(payload) {
    return peopleOf(payload)?.subjectUid || "";
  }

  function peopleHeroMedia(people) {
    const photosList = Array.isArray(people?.media?.photos) ? people.media.photos : [];
    const videosList = Array.isArray(people?.media?.videos) ? people.media.videos : [];
    const fromPhoto = people?.photo?.kind !== "video" && people?.photo?.url
      ? people.photo.url
      : (photosList[0]?.url || "");
    const fromVideo = people?.photo?.kind === "video" && people?.photo?.url
      ? people.photo.url
      : (!fromPhoto && videosList[0]?.url ? videosList[0].url : "");
    const photo = fromPhoto ? resolveImageSrc(fromPhoto) : "";
    const video = fromVideo ? resolveImageSrc(fromVideo) : "";
    const count = photosList.length + videosList.length
      || (people?.photo && people.photo.count)
      || (photo || video ? 1 : 0);
    return {photosList, videosList, photo, video, count};
  }

  function lookingToMeetOf(people) {
    const direct = String(people?.lookingToMeet || "").trim();
    if (direct) return people?.datingVisible === false ? "" : direct;
    if (people?.datingVisible === false) return "";
    const prefs = people?.categories?.Dating?.Preferences;
    return Array.isArray(prefs) && prefs[0] ? String(prefs[0]).trim() : "";
  }

  function socialNetworkLabel(row) {
    const network = String(row?.network || "").toLowerCase();
    if (network === "instagram") return t("botdee.sv.instagram", "Instagram");
    if (network === "x" || network === "twitter") return t("botdee.sv.xNetwork", "X");
    return "";
  }

  /** Line 2 handle: FLOQR handle first, else first public social handle. */
  function primaryHandleOf(people) {
    const floqr = String(people?.handle || "").trim();
    if (floqr) {
      return {label: floqr.startsWith("@") ? floqr : `@${floqr.replace(/^@+/, "")}`, href: ""};
    }
    const handles = Array.isArray(people?.handles) ? people.handles : [];
    const first = handles.find(row => row && String(row.handle || "").trim());
    if (!first) return null;
    return {label: String(first.handle).trim(), href: first.href || ""};
  }

  function peopleHandleHtml(people) {
    const handle = primaryHandleOf(people);
    if (!handle || !handle.label) return "";
    const href = resolveSameOriginHref(handle.href || "");
    if (!href) return `<span class="botdee-sv-handle">${esc(handle.label)}</span>`;
    return `<a class="botdee-sv-handle" href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(handle.label)}</a>`;
  }

  function peopleNameHtml(people, payload) {
    const name = people.displayName || payload?.title || "";
    return `${esc(name)}${people.verified ? " <span class=\"botdee-sv-tick\" aria-hidden=\"true\">◆</span>" : ""}`;
  }

  /** City / State line for the People card and minis. A city that already ends with its state ("Washington, DC") is not repeated. */
  function joinCityRegion(city, region) {
    const c = String(city || "").trim();
    const r = String(region || "").trim();
    if (!c || !r) return c || r;
    const tail = c.split(",").pop().trim().toLowerCase();
    return tail === r.toLowerCase() ? c : `${c}, ${r}`;
  }

  function peopleLocationLine(people) {
    return joinCityRegion(people && people.city, people && people.region);
  }

  function peopleMusicLine(people) {
    const direct = Array.isArray(people && people.music) ? people.music : [];
    const tagged = people && people.categories && people.categories.Social && Array.isArray(people.categories.Social.Music)
      ? people.categories.Social.Music
      : [];
    return (direct.length ? direct : tagged)
      .map(item => String(item || "").trim())
      .filter(Boolean)
      .slice(0, 4)
      .join(", ");
  }

  /** Direct data on the People card (no summary text): Age range, Gender, City / State, Music, Social media. */
  function peopleDataHtml(people) {
    const items = [
      [t("botdee.sv.ageRange", "Age range"), String((people && people.ageRange) || "").trim()],
      [t("botdee.sv.gender", "Gender"), String((people && people.gender) || "").trim()],
      [t("botdee.sv.cityState", "City / State"), peopleLocationLine(people)],
      [t("botdee.sv.music", "Music"), peopleMusicLine(people)]
    ].filter(row => row[1]);
    const grid = items.length
      ? `<dl class="botdee-sv-data">${items.map(row => `<div class="botdee-sv-data-item"><dt>${esc(row[0])}</dt><dd>${esc(row[1])}</dd></div>`).join("")}</dl>`
      : "";
    const socials = (Array.isArray(people && people.handles) ? people.handles : []).filter(row => row && String(row.handle || "").trim());
    const chips = socials.map(row => {
      const href = resolveSameOriginHref(row.href || "");
      const network = socialNetworkLabel(row);
      const label = network ? `${network} ${row.handle}` : row.handle;
      return href
        ? `<a class="botdee-sv-chip" href="${esc(href)}" rel="noopener noreferrer" target="_blank">${esc(label)}</a>`
        : `<span class="botdee-sv-chip">${esc(label)}</span>`;
    }).join("");
    const social = chips
      ? `<div class="botdee-sv-data-social"><span class="botdee-sv-data-label">${esc(t("botdee.sv.socialMedia", "Social media"))}</span><div class="botdee-sv-chips">${chips}</div></div>`
      : "";
    return grid + social;
  }

  function peopleFactsHtml(people) {
    const rows = [];
    const bio = String(people?.bio || "").trim();
    if (bio) {
      rows.push(`<dt>${esc(t("botdee.sv.bio", "Bio"))}</dt><dd>${esc(bio)}</dd>`);
    }
    const meet = lookingToMeetOf(people);
    if (meet) {
      rows.push(`<dt>${esc(t("botdee.sv.lookingToMeet", "Looking to meet"))}</dt><dd>${esc(meet)}</dd>`);
    }
    if (!rows.length) return "";
    return `<dl class="botdee-sv-facts">${rows.join("")}</dl>`;
  }

  function renderCompactPeopleCard(payload) {
    const people = peopleOf(payload);
    if (!people) return "";
    const hero = peopleHeroMedia(people);
    const summaryText = people.summary?.excerpt || people.summary?.text || "";
    const localeNote = statusLabel(people.summary);
    const name = people.displayName || payload.title || "";
    const uid = people.subjectUid || "";
    const hasMedia = !!(hero.photo || hero.video);
    const photoAlt = name || t("botdee.sc.photoAlt", "Public profile photo");
    const thumb = hero.photo
      ? `<img src="${esc(hero.photo)}" alt="${esc(photoAlt)}"/>`
      : (hero.video
        ? `<video src="${esc(hero.video)}" muted playsinline preload="metadata" aria-hidden="true"></video>`
        : `<span class="botdee-sc-thumb-empty" aria-hidden="true"></span>`);
    return `<article class="botdee-sv-people botdee-sc-card" data-kind="patron" data-presentation="peopleSmartCard" data-subject-uid="${esc(uid)}" role="button" tabindex="0" aria-label="${esc(t("botdee.sc.openSMARTview", "Open SMARTview"))}">
      <div class="botdee-sc-row">
        <div class="botdee-sc-thumb" aria-hidden="${hasMedia ? "false" : "true"}">
          ${thumb}
        </div>
        <div class="botdee-sc-body">
          <div class="botdee-sc-id botdee-sv-id">
            <div class="botdee-sc-name botdee-sv-name">${peopleNameHtml(people, payload)}</div>
            ${peopleHandleHtml(people)}
          </div>
          <p class="botdee-sc-summary">${esc(summaryText || t("botdee.sc.summaryPending", "No SMARTsummary is published yet."))}</p>
          ${localeNote ? `<span class="botdee-sv-locale">${localeNote}</span>` : ""}
        </div>
      </div>
    </article>`;
  }

  function renderPeopleCard(payload) {
    const people = peopleOf(payload);
    if (!people) return "";
    const mock = payload.sources && payload.sources.some(s => s.provider === "mock" || s.reuseRights === "unknown");
    const primary = people.defaultPrimary || "Social";
    const secondary = people.defaultSecondary || "Music";
    const tags = tagsForPeople(people, primary, secondary);
    const hero = peopleHeroMedia(people);
    const photo = hero.photo;
    const videoHero = hero.video;
    const count = hero.count;
    const profileHref = resolveSameOriginHref(people.profileHref || "./patron-portal.html?tab=profile");
    const minglHref = resolveSameOriginHref(people.minglHref || "./?start=search");
    const uid = people.subjectUid || "";
    const hasMedia = !!(photo || videoHero);
    return `<article class="botdee-sv-people" data-kind="patron" data-primary="${esc(primary)}" data-secondary="${esc(secondary)}" data-subject-uid="${esc(uid)}">
      <div class="botdee-sv-people-head">
        <strong>${esc(t("botdee.sv.person", "SMARTview — Person"))}</strong>
        ${people.verified ? `<span class="botdee-sv-verified">${esc(t("botdee.sv.verified", "Verified on FLOQR"))}</span>` : ""}
      </div>
      ${mock ? `<p class="botdee-sv-mock">${esc(t("botdee.smartviewMockBadge", "Mock / not live licensed data"))}</p>` : ""}
      <div class="botdee-sv-identity">
        ${hasMedia ? `<button type="button" class="botdee-sv-portrait" data-sv-open="media" aria-label="${esc(t("botdee.sv.openMedia", "View shared photos and videos"))}">
          ${photo ? `<img src="${esc(photo)}" alt="${esc(people.displayName || "")}"/>` : `<video src="${esc(videoHero)}" muted playsinline preload="metadata" aria-hidden="true"></video>`}
          ${count ? `<span class="botdee-sv-counter">${esc(String(Math.min(1, count)))}/${esc(String(count))}</span>` : ""}
        </button>` : `<span class="botdee-sv-portrait is-empty" aria-hidden="true">${MINI_PERSON_ICON}</span>`}
        <div class="botdee-sv-id">
          <div class="botdee-sv-name">${peopleNameHtml(people, payload)}</div>
          ${peopleHandleHtml(people)}
        </div>
      </div>
      ${peopleDataHtml(people)}
      ${peopleFactsHtml(people)}
      <div class="botdee-sv-primary" role="tablist" aria-label="${esc(t("botdee.sv.categories", "SMARTview categories"))}">${PRIMARY_META.map(tab => (
        `<button type="button" class="botdee-sv-tab" role="tab" data-sv-primary="${esc(tab.id)}" aria-selected="${tab.id === primary ? "true" : "false"}"><span class="botdee-sv-tab-ico" aria-hidden="true">${tab.icon}</span> ${esc(t(tab.key, tab.label))}</button>`
      )).join("")}</div>
      <section class="botdee-sv-details">
        <div class="botdee-sv-secondary" role="tablist" aria-label="${esc(t("botdee.sv.socialCategories", "Social categories"))}">${subtabsFor(primary).map(tab => (
          `<button type="button" class="botdee-sv-tab" role="tab" data-sv-secondary="${esc(tab.id)}" aria-selected="${tab.id === secondary ? "true" : "false"}">${esc(t(tab.key, tab.label))}</button>`
        )).join("")}</div>
        <div class="botdee-sv-tags${tags.length ? "" : " is-empty"}">${tags.map(tag => `<span class="botdee-sv-tag">${esc(tag)}</span>`).join("")}</div>
        <p class="botdee-sv-note" ${people.datingVisible || primary !== "Dating" ? "hidden" : ""}>${esc(t("botdee.sv.datingHidden", "Dating details are visible only with the patron’s explicit opt-in. No dating preferences are inferred."))}</p>
      </section>
      <div class="botdee-sv-people-actions">
        <a class="botdee-sv-action" href="${esc(profileHref)}">${esc(t("botdee.sv.viewProfile", "View Full Profile"))}</a>
        ${uid ? `<button type="button" class="botdee-sv-action botdee-sv-action-main" data-sv-invite-uid="${esc(uid)}">${esc(t("botdee.rs.invite", "Invite"))}</button>` : `<a class="botdee-sv-action botdee-sv-action-main" href="${esc(minglHref)}">${esc(t("botdee.sv.mingl", "Mingl"))}</a>`}
      </div>
    </article>`;
  }

  function isVersionPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeVersion");
  }

  function isFeaturesPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "featuresSmartView");
  }

  function renderFeaturesCard(payload) {
    return `<div class="floqr-fsv-inline-host" data-kind="featuresSmartView" data-fsv-product="${esc(payload.productId || "")}"></div>`;
  }

  function overlayFrontendPackage(payload) {
    const next = payload && typeof payload === "object" ? payload : {};
    const navV = global.FLOQRNav?.appVersion ? String(global.FLOQRNav.appVersion) : "";
    const floqr = next.floqr && typeof next.floqr === "object" ? {...next.floqr} : {};
    if (navV && !floqr.frontendPackage) floqr.frontendPackage = navV;
    return {...next, floqr};
  }

  /** Packaged default — must match functions/bot-dee-core.js TEXT_MODEL when env is unset. */
  const DEFAULT_TEXT_MODEL = "gemini-3.6-flash";

  function localVersionPayload() {
    const label = global.FLOQRNav?.appVersion ? String(global.FLOQRNav.appVersion) : "";
    const nowIso = new Date().toISOString();
    const packageOk = /^s3\./.test(label);
    return {
      schemaVersion: "floqr.botDeeVersionSmartView/1",
      kind: "botDeeVersion",
      generatedAtIso: nowIso,
      botDee: {packageLabel: label || null, packageVersion: label.replace(/^s/, "") || null},
      floqr: {backendPackage: null, frontendPackage: label || null},
      model: {
        configuredId: DEFAULT_TEXT_MODEL,
        sessionPath: "local-client",
        sessionModel: DEFAULT_TEXT_MODEL,
        usedThisTurn: false
      },
      service: {
        status: packageOk ? "degraded" : "unavailable",
        lastCheckAtIso: nowIso,
        checks: {functions: false, package: packageOk, gemini: false}
      },
      changelog: []
    };
  }

  function statusKey(payload) {
    const status = String(payload?.service?.status || "unavailable");
    if (status === "operational") return "operational";
    if (status === "degraded") return "degraded";
    return "unavailable";
  }

  function statusCopy(payload) {
    const key = statusKey(payload);
    if (key === "operational") return t("botdee.vs.statusOperational", "Operational");
    if (key === "degraded") return t("botdee.vs.statusDegraded", "Degraded");
    return t("botdee.vs.statusUnavailable", "Unavailable");
  }

  function modelCopy(payload) {
    const model = payload?.model && typeof payload.model === "object" ? payload.model : {};
    const id = String(model.sessionModel || model.configuredId || "").trim();
    if (id) return esc(id);
    return esc(t("botdee.vs.unavailable", "Unavailable"));
  }

  function formatWhen(iso) {
    if (!iso) return t("botdee.vs.unavailable", "Unavailable");
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return t("botdee.vs.unavailable", "Unavailable");
    try {
      return d.toLocaleString(undefined, {dateStyle: "medium", timeStyle: "short"});
    } catch (_) {
      return t("botdee.vs.unavailable", "Unavailable");
    }
  }

  function privilegedHtml(payload) {
    const priv = payload?.privileged;
    if (!priv || typeof priv !== "object") return "";
    const phases = Array.isArray(priv.phases) ? priv.phases : [];
    const caps = priv.capabilities && typeof priv.capabilities === "object" ? priv.capabilities : {};
    const capKeys = Object.keys(caps).slice(0, 8);
    const grounding = priv.grounding && typeof priv.grounding === "object" ? priv.grounding : null;
    const groundRows = Array.isArray(grounding?.rows) ? grounding.rows : [];
    const providers = Array.isArray(grounding?.providers) ? grounding.providers : [];
    const gates = Array.isArray(grounding?.legalGates) ? grounding.legalGates : [];
    const groundingHtml = grounding ? `<div class="botdee-sv-version-grounding">
      <h4>${esc(t("botdee.vs.groundingHeading", "Grounding settings"))}</h4>
      <p>${esc(t("botdee.vs.groundingNote", "These controls decide what BOT DEE may use to answer. Live Google Search is off."))}</p>
      ${groundRows.length ? `<ul>${groundRows.map(row => `<li><strong>${esc(row.label || row.id || "")}</strong>: ${esc(row.state || "")}${row.note ? ` — ${esc(row.note)}` : ""}</li>`).join("")}</ul>` : ""}
      ${providers.length ? `<h5>${esc(t("botdee.vs.groundingSlots", "Provider slots"))}</h5><ul>${providers.map(row => `<li>${esc(row.label || row.id || "")}: ${esc(row.mode || "mock_only")} · enabled=${row.enabled === 1 ? "1" : "0"} · secret=${row.secretPresent === 1 ? "1" : "0"} · evidence=${esc(row.legalEvidenceRef || "none")} · http=${row.httpAllowed ? "1" : "0"}</li>`).join("")}</ul>` : ""}
      ${gates.length ? `<h5>${esc(t("botdee.vs.groundingGates", "Legal gates"))}</h5><ul>${gates.map(row => `<li>${esc(row.label || row.id || "")}: ${esc(row.status || "")} / ${esc(row.mode || "")}</li>`).join("")}</ul>` : ""}
    </div>` : "";
    return `<div class="botdee-sv-version-priv">
      <h4>${esc(t("botdee.vs.privilegedHeading", "Privileged diagnostics"))}</h4>
      <p>${esc(t("botdee.vs.privilegedNote", "Master Admin only. These flags do not prove a production deploy."))}</p>
      <p>${esc(t("botdee.vs.deployedClaim", "Deployed claim"))}: ${esc(priv.deployedClaim === true ? "true" : "false")}</p>
      ${phases.length ? `<ul>${phases.map(row => `<li>${esc(row.name || "")}: ${row.deployed ? "deployed" : "not-deployed"}</li>`).join("")}</ul>` : ""}
      ${capKeys.length ? `<ul>${capKeys.map(key => `<li>${esc(key)}: ${esc(caps[key].state || "")}</li>`).join("")}</ul>` : ""}
      ${groundingHtml}
    </div>`;
  }

  function whatsNewLine(item) {
    const id = String(item && item.id || "").trim();
    const localized = id ? t(`botdee.vs.note.${id}`, "") : "";
    if (localized) return localized;
    return String((item && (item.text || item.id)) || "");
  }

  function renderVersionCard(payload) {
    const view = overlayFrontendPackage(payload);
    const unavailable = t("botdee.vs.unavailable", "Unavailable");
    const botLabel = view.botDee?.packageLabel || unavailable;
    const stamp = value => {
      const s = String(value || "").trim();
      return s && s !== unavailable ? s : "";
    };
    const backend = stamp(view.floqr?.backendPackage);
    const frontend = stamp(view.floqr?.frontendPackage);
    const floqrShown = frontend && backend && frontend !== backend
      ? `${frontend} / ${backend}`
      : (frontend || backend || unavailable);
    const changelog = Array.isArray(view.changelog) ? view.changelog : [];
    const when = formatWhen(view.generatedAtIso);
    const status = statusCopy(view);
    const openTech = !!(view.privileged && view.privileged.grounding);
    return `<article class="botdee-sv-version" data-kind="botDeeVersion" data-tab="overview">
      <h2 class="botdee-sv-version-title"><span class="botdee-sv-version-spark" aria-hidden="true">✦</span>${esc(t("botdee.vs.title", "BOT DEE — Version SMARTview"))}</h2>
      <div class="botdee-sv-version-id"><div class="botdee-sv-version-robot" aria-hidden="true">🤖</div><div class="botdee-sv-version-id-copy"><strong>${esc(t("botdee.vs.identityName", "BOT DEE"))} ✓</strong><p class="botdee-sv-version-sub">${esc(t("botdee.vs.identitySub", "System & Version Information"))}</p></div><span class="botdee-sv-version-pill" data-status="${esc(statusKey(view))}">${esc(status)}</span></div>
      <div class="botdee-sv-version-rows">
        <div class="botdee-sv-version-row"><span>${esc(t("botdee.vs.rowBotDee", "BOT DEE version"))}</span><strong>${esc(botLabel)}</strong></div>
        <div class="botdee-sv-version-row"><span>${esc(t("botdee.vs.rowFloqr", "FLOQR version"))}</span><strong>${esc(floqrShown)}</strong></div>
        <div class="botdee-sv-version-row"><span>${esc(t("botdee.vs.rowModel", "AI model"))}</span><strong>${modelCopy(view)}</strong></div>
        <div class="botdee-sv-version-row"><span>${esc(t("botdee.vs.rowStatus", "Service status"))}</span><strong>${esc(status)}</strong></div>
      </div>
      <div class="botdee-sv-version-tabs" role="tablist" aria-label="${esc(t("botdee.vs.title", "BOT DEE — Version SMARTview"))}">
        <button type="button" role="tab" class="is-active" data-vs-tab="overview" aria-selected="true"><svg class="botdee-sv-version-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="8" width="12" height="2" rx="0.6" fill="currentColor"/><rect x="2" y="11.5" width="12" height="2" rx="0.6" fill="currentColor"/><rect x="4" y="4.5" width="8" height="2" rx="0.6" fill="currentColor"/></svg>${esc(t("botdee.vs.tabOverview", "Overview"))}</button>
        <button type="button" role="tab" data-vs-tab="updates" aria-selected="false"><svg class="botdee-sv-version-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2.5" width="10" height="11" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>${esc(t("botdee.vs.tabWhatsNew", "What's New"))}</button>
        <button type="button" role="tab" data-vs-tab="help" aria-selected="false"><svg class="botdee-sv-version-tab-ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M6.4 6.4a1.7 1.7 0 1 1 2.5 1.5c-.5.3-.9.7-.9 1.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="8" cy="11.3" r="0.7" fill="currentColor"/></svg>${esc(t("botdee.vs.tabHelp", "Help"))}</button>
      </div>
      <div class="botdee-sv-version-panel" data-vs-panel="overview" role="tabpanel">
        <h3>${esc(t("botdee.vs.aboutHeading", "About BOT DEE"))}</h3>
        <p>${esc(t("botdee.vs.aboutBody", "BOT DEE is FLOQR's in-app assistant for discovery, reservations, and other authorized actions across people, venues, events, and services."))}</p>
        <button type="button" class="botdee-sv-version-expand" data-vs-expand aria-expanded="${openTech ? "true" : "false"}">${esc(t("botdee.vs.technical", "Technical Details"))} ▾</button>
        <div class="botdee-sv-version-tech" data-vs-tech ${openTech ? "" : "hidden"}>
          <p>          ${esc(t("botdee.vs.techEnv", "Deployment environment"))}: ${esc(view.environment || t("botdee.vs.unavailable", "Unavailable"))}<br/>
          ${esc(t("botdee.vs.techBuild", "Build identifier"))}: ${esc(botLabel)}<br/>
          ${esc(t("botdee.vs.frontendLabel", "FLOQR frontend"))}: ${esc(frontend || unavailable)}<br/>
          ${esc(t("botdee.vs.backendLabel", "FLOQR backend"))}: ${esc(backend || unavailable)}<br/>
          ${esc(t("botdee.vs.configuredModel", `Configured: ${view.model?.configuredId || unavailable}`, {id: view.model?.configuredId || unavailable}))}<br/>
          ${esc(t("botdee.vs.techCheck", "Last successful health check"))}: ${esc(formatWhen(view.service?.lastCheckAtIso))}</p>
          ${privilegedHtml(view)}
        </div>
      </div>
      <div class="botdee-sv-version-panel" data-vs-panel="updates" role="tabpanel" hidden>
        <h3>${esc(t("botdee.vs.whatsNewHeading", "What's New"))}</h3>
        ${changelog.length
          ? `<ul>${changelog.map(item => `<li>${esc(whatsNewLine(item))}</li>`).join("")}</ul>`
          : `<p>${esc(t("botdee.vs.whatsNewEmpty", "No BOT DEE or Gemini notes are listed for this build."))}</p>`}
      </div>
      <div class="botdee-sv-version-panel" data-vs-panel="help" role="tabpanel" hidden>
        <h3>${esc(t("botdee.vs.helpHeading", "Version command"))}</h3>
        <p>${esc(t("botdee.vs.helpBody", "Type Ver, Vers, or Version — capitals do not matter. BOT DEE shows the version card. A longer question like “what is your version?” still shows that card."))}</p>
      </div>
      <div class="botdee-sv-version-foot">
        <span>${esc(t("botdee.vs.footBrand", "FLOQR · System Information"))}</span>
        <span>${esc(t("botdee.vs.footUpdated", "Last updated: {when}", {when}))}</span>
      </div>
    </article>`;
  }

  function paintVersionTab(card, tab) {
    if (!card) return;
    const next = tab === "updates" || tab === "help" ? tab : "overview";
    card.dataset.tab = next;
    card.querySelectorAll("[data-vs-tab]").forEach(btn => {
      const on = btn.getAttribute("data-vs-tab") === next;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    card.querySelectorAll("[data-vs-panel]").forEach(panel => {
      panel.hidden = panel.getAttribute("data-vs-panel") !== next;
    });
  }

  function bindVersionCard(card) {
    if (!card || card.dataset.vsBound === "1") return;
    card.dataset.vsBound = "1";
    card.querySelectorAll("[data-vs-tab]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        paintVersionTab(card, btn.getAttribute("data-vs-tab"));
      });
    });
    const expand = card.querySelector("[data-vs-expand]");
    const tech = card.querySelector("[data-vs-tech]");
    if (expand && tech) {
      expand.addEventListener("click", event => {
        event.preventDefault();
        const open = tech.hidden;
        tech.hidden = !open;
        expand.setAttribute("aria-expanded", open ? "true" : "false");
      });
    }
    const tabs = [...card.querySelectorAll("[data-vs-tab]")];
    card.querySelector("[role='tablist']")?.addEventListener("keydown", event => {
      const keys = {ArrowLeft: -1, ArrowRight: 1, Home: "home", End: "end"};
      const move = keys[event.key];
      if (move == null) return;
      event.preventDefault();
      const current = tabs.findIndex(btn => btn.classList.contains("is-active"));
      let idx = current < 0 ? 0 : current;
      if (move === "home") idx = 0;
      else if (move === "end") idx = tabs.length - 1;
      else idx = (idx + move + tabs.length) % tabs.length;
      tabs[idx]?.focus();
      paintVersionTab(card, tabs[idx]?.getAttribute("data-vs-tab"));
    });
  }

  function isRoomPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeRoom");
  }

  function isReservationRoomPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeReservationRoom");
  }

  function isPlaceMiniPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeePlaceMini");
  }

  function isPeopleMiniPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeePeopleMini");
  }

  /* Mini cards are link buttons: no type label, a flashing arrow, a picture placeholder when there is no picture. */
  const MINI_ARROW = '<svg class="botdee-sv-mini-arrow" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 5l7 7-7 7"/></svg>';
  const MINI_PERSON_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>';
  const MINI_BUILDING_ICON = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 21V5l8-3 8 3v16"/><path d="M9 21v-5h6v5"/><path d="M9 9h.01M15 9h.01M9 13h.01M15 13h.01"/></svg>';

  function placeMiniHeroStyle(view) {
    const url = String(view.heroUrl || "").trim();
    return url ? ` style="--botdee-place-mini-bg:url('${esc(url)}')"` : "";
  }

  function renderPlaceMiniCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const place = String(view.title || view.miniLine || "").trim();
    const line = esc(view.miniLine || view.title || t("botdee.pop.placeTitle", "Place SMARTview"));
    const label = t("botdee.place.openCity", "Open Place SMARTview for {place}").replace("{place}", place || "…");
    return `<article class="botdee-sv-place-mini" data-kind="botDeePlaceMini" data-mini="place"${placeMiniHeroStyle(view)}>
      <button type="button" class="botdee-sv-place-mini-hit" data-session-open="place" aria-label="${esc(label)}">
        <span class="botdee-sv-place-mini-wash" aria-hidden="true"></span>
        <span class="botdee-sv-place-mini-line">${line}</span>
        ${MINI_ARROW}
      </button>
    </article>`;
  }

  function bindPlaceMiniCard(card, view) {
    if (!card || !view) return;
    card._placeView = view.placeView || view;
  }

  function peopleMiniHeroStyle(view) {
    const url = String(view.heroUrl || "").trim();
    return url ? ` style="--botdee-people-mini-bg:url('${esc(url)}')"` : "";
  }

  function peopleMiniTone(view) {
    const tone = String(view && view.genderTone || "").trim();
    return tone === "male" || tone === "female" ? tone : "unknown";
  }

  function renderPeopleMiniCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const name = String(view.title || view.miniLine || "").trim();
    const line = esc(view.miniLine || view.title || t("botdee.sc.cardLabel", "People SMARTcard"));
    const label = t("botdee.place.openPerson", "Open People SMARTview for {name}").replace("{name}", name || "…");
    const tone = peopleMiniTone(view);
    const photo = String(view.heroUrl || "").trim();
    const where = String(view.locationLine || "").trim();
    const avatar = photo
      ? `<span class="botdee-sv-people-mini-photo" style="background-image:url('${esc(photo)}')" aria-hidden="true"></span>`
      : `<span class="botdee-sv-people-mini-photo is-placeholder" aria-hidden="true">${MINI_PERSON_ICON}</span>`;
    return `<article class="botdee-sv-people-mini botdee-sv-mini-tone-${tone}" data-kind="botDeePeopleMini" data-mini="people" data-gender-tone="${tone}">
      <button type="button" class="botdee-sv-people-mini-hit" data-session-open="people" aria-label="${esc(label)}">
        ${avatar}
        <span class="botdee-sv-mini-text">
          <span class="botdee-sv-people-mini-line">${line}</span>
          ${where ? `<span class="botdee-sv-mini-sub">${esc(where)}</span>` : ""}
        </span>
        ${MINI_ARROW}
      </button>
    </article>`;
  }

  function bindPeopleMiniCard(card, view) {
    if (!card || !view) return;
    card._peopleView = view.peopleView || view;
  }

  /* ---- SMARTview minis beta (feature key smartViewMinis, s3.4.002) ----
     A mini is a SMARTlink: the whole card opens the full SMARTview in the frameless pop-out (X to close).
     In a BOT DEE chat reply, BOT DEE shows either one full SMARTview or minis, never both. Minis may still
     appear as links INSIDE a full SMARTview card on card types that list other SMARTviews.
     A mini that was opened is removed from the chat and kept in "Used cards" for the rest of the session. */
  const MINIS_FEATURE_KEY = "smartViewMinis";
  const USED_MINIS_KEY = "floqr.botdee.usedMinis";
  const MINI_KINDS = ["botDeePlaceMini", "botDeePeopleMini", "botDeeVenueMini", "botDeeEventMini"];

  function minisEnabled() {
    try {
      return !!global.FLOQRFeatureServices?.canAccess?.(MINIS_FEATURE_KEY);
    } catch (_) {
      return false;
    }
  }

  function isMiniPayload(payload) {
    return !!(payload && typeof payload === "object" && MINI_KINDS.includes(payload.kind));
  }

  function isVenueMiniPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeVenueMini");
  }

  function isEventMiniPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeEventMini");
  }

  function httpsUrl(value) {
    const url = String(value || "").trim();
    return /^https:\/\//i.test(url) || /^\.\/images\//.test(url) ? url : "";
  }

  function renderVenueMiniCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const name = String(view.miniLine || view.title || "").trim();
    const hero = httpsUrl(view.heroUrl);
    const logo = httpsUrl(view.logoUrl);
    const label = t("botdee.mini.openVenue", "Open Venue SMARTview for {name}").replace("{name}", name || "…");
    const style = hero ? ` style="--botdee-venue-mini-bg:url('${esc(hero)}')"` : "";
    return `<article class="botdee-sv-venue-mini" data-kind="botDeeVenueMini" data-mini="venue"${style}>
      <button type="button" class="botdee-sv-venue-mini-hit" data-session-open="venue" aria-label="${esc(label)}">
        <span class="botdee-sv-place-mini-wash" aria-hidden="true"></span>
        ${logo ? `<img class="botdee-sv-venue-mini-logo" src="${esc(logo)}" alt="" width="44" height="44" loading="lazy"/>` : `<span class="botdee-sv-venue-mini-logo is-placeholder" aria-hidden="true">${MINI_BUILDING_ICON}</span>`}
        <span class="botdee-sv-mini-text">
          <span class="botdee-sv-place-mini-line">${esc(name || t("botdee.mini.venue", "Venue SMARTview"))}</span>
          ${(view.locationLine || view.address) ? `<span class="botdee-sv-mini-sub">${esc(view.locationLine || view.address)}</span>` : ""}
        </span>
        ${MINI_ARROW}
      </button>
    </article>`;
  }

  function renderEventMiniCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const name = String(view.miniLine || view.title || "").trim();
    const hero = httpsUrl(view.heroUrl);
    const label = t("botdee.mini.openEvent", "Open Event SMARTview for {name}").replace("{name}", name || "…");
    const style = hero ? ` style="--botdee-venue-mini-bg:url('${esc(hero)}')"` : "";
    return `<article class="botdee-sv-venue-mini botdee-sv-event-mini" data-kind="botDeeEventMini" data-mini="event"${style}>
      <button type="button" class="botdee-sv-venue-mini-hit" data-session-open="event" aria-label="${esc(label)}">
        <span class="botdee-sv-place-mini-wash" aria-hidden="true"></span>
        <span class="botdee-sv-mini-text">
          <span class="botdee-sv-place-mini-line">${esc(name || t("botdee.mini.event", "Event SMARTview"))}</span>
          ${view.timeLine ? `<span class="botdee-sv-mini-sub">${esc(view.timeLine)}</span>` : ""}
          ${view.address ? `<span class="botdee-sv-mini-sub">${esc(view.address)}</span>` : ""}
        </span>
        ${MINI_ARROW}
      </button>
    </article>`;
  }

  /** Full SMARTview payload → its mini (SMARTlink), or null when the kind has no mini. */
  function miniFromFull(payload) {
    if (!payload || typeof payload !== "object" || isMiniPayload(payload)) return null;
    const pd = payload.floqrPublicData || {};
    const title = String(payload.title || "").trim();
    if (payload.kind === "venue") {
      return {
        kind: "botDeeVenueMini",
        title,
        miniLine: title,
        heroUrl: pd.venueHeroUrl || (Array.isArray(payload.images) && payload.images[0] && (payload.images[0].url || payload.images[0])) || "",
        logoUrl: pd.venueLogoUrl || "",
        address: String(pd.address || [pd.city, pd.country].filter(Boolean).join(", ")).slice(0, 180),
        locationLine: [joinCityRegion(pd.city, pd.region || pd.state), Array.isArray(pd.genres) && pd.genres[0] ? String(pd.genres[0]) : ""].filter(Boolean).join(" · ").slice(0, 120),
        placeView: payload
      };
    }
    if (payload.kind === "event") {
      const time = [pd.eventDay, pd.eventTime].filter(Boolean).join(" · ") || String(pd.startsAtLabel || pd.when || "");
      return {
        kind: "botDeeEventMini",
        title,
        miniLine: title,
        timeLine: String(time).slice(0, 80),
        address: String(pd.venueAddress || pd.address || pd.venueName || "").slice(0, 180),
        heroUrl: pd.heroUrl || pd.smartBackgroundUrl || "",
        placeView: payload
      };
    }
    if (payload.kind === "travel" || payload.kind === "place" || payload.kind === "botDeePlace") {
      return {
        kind: "botDeePlaceMini",
        title,
        miniLine: String(pd.placeFullName || title),
        heroUrl: pd.smartBackgroundUrl || pd.heroUrl || "",
        placeView: payload
      };
    }
    const people = peopleOf(payload);
    if (people) {
      return {
        kind: "botDeePeopleMini",
        title: people.displayName || title,
        miniLine: people.displayName || title,
        heroUrl: people.photo && people.photo.url ? people.photo.url : "",
        genderTone: people.genderTone || "unknown",
        locationLine: peopleLocationLine(people).slice(0, 120),
        peopleView: payload
      };
    }
    return null;
  }

  /** Chat reply rule: if the reply carries any mini, every other full SMARTview in it becomes a mini too. */
  function applyChatMiniRule(list) {
    const rows = Array.isArray(list) ? list : [];
    if (!minisEnabled()) return rows;
    const listings = rows.filter(row => row && ["venue", "event", "travel", "place", "botDeePlace"].includes(row.kind));
    if (!rows.some(isMiniPayload) && listings.length < 2) return rows;
    return rows.map(row => miniFromFull(row) || row);
  }

  function miniKey(payload) {
    if (!payload) return "";
    const inner = payload.placeView || payload.peopleView || {};
    const uid = inner.floqrPublicData && inner.floqrPublicData.peopleV2 && inner.floqrPublicData.peopleV2.subjectUid;
    const page = inner.canonicalFloqrPageId || (inner.floqrPublicData && inner.floqrPublicData.smartViewCanonicalId) || "";
    return [payload.kind, uid || page || "", String(payload.miniLine || payload.title || "").toLowerCase()].join("|");
  }

  const usedMinis = [];
  (function restoreUsedMinis() {
    try {
      const raw = global.sessionStorage && global.sessionStorage.getItem(USED_MINIS_KEY);
      const rows = raw ? JSON.parse(raw) : [];
      if (Array.isArray(rows)) rows.slice(-24).forEach(row => { if (isMiniPayload(row)) usedMinis.push(row); });
    } catch (_) { /* storage optional */ }
  })();

  function saveUsedMinis() {
    try {
      global.sessionStorage && global.sessionStorage.setItem(USED_MINIS_KEY, JSON.stringify(usedMinis.slice(-24)));
    } catch (_) { /* quota or private mode: in-memory list still works */ }
  }

  function isUsedMini(payload) {
    const key = miniKey(payload);
    return !!key && usedMinis.some(row => miniKey(row) === key);
  }

  function archiveMini(card) {
    const payload = card && card._miniPayload;
    if (!payload || !minisEnabled()) return;
    if (!isUsedMini(payload)) {
      usedMinis.push(payload);
      saveUsedMinis();
    }
    card.remove();
    paintUsedMinis();
  }

  function clearUsedMinis() {
    usedMinis.length = 0;
    saveUsedMinis();
    paintUsedMinis();
  }

  function usedMinisHost() {
    const doc = global.document;
    if (!doc) return null;
    let host = doc.getElementById("botDeeUsedMinis");
    if (host) return host;
    const form = doc.getElementById("botDeeChatForm");
    if (!form || !form.parentNode) return null;
    host = doc.createElement("div");
    host.id = "botDeeUsedMinis";
    host.className = "botdee-used-minis";
    host.hidden = true;
    form.parentNode.insertBefore(host, form);
    return host;
  }

  function paintUsedMinis() {
    const host = usedMinisHost();
    if (!host) return;
    if (!minisEnabled() || !usedMinis.length) {
      host.hidden = true;
      host.innerHTML = "";
      return;
    }
    const open = host.dataset.open === "1";
    const label = t("botdee.mini.usedCards", "Used cards ({n})").replace("{n}", String(usedMinis.length));
    host.hidden = false;
    host.innerHTML = `<button type="button" class="botdee-used-minis-toggle" aria-expanded="${open ? "true" : "false"}">${esc(label)}</button>
      <div class="botdee-used-minis-list"${open ? "" : " hidden"}>${usedMinis.slice().reverse().map(renderCard).join("")}</div>`;
    host.querySelector(".botdee-used-minis-toggle").addEventListener("click", () => {
      host.dataset.open = open ? "0" : "1";
      paintUsedMinis();
    });
    const recalled = usedMinis.slice().reverse();
    host.querySelectorAll("[data-mini]").forEach((card, index) => {
      card._miniPayload = recalled[index];
      card.dataset.miniRecall = "1";
      bindMiniPayload(card, recalled[index]);
    });
    bindSessionOpen(host);
  }

  function bindMiniPayload(card, payload) {
    if (!card || !payload) return;
    card._miniPayload = payload;
    if (payload.placeView) card._placeView = payload.placeView;
    if (payload.peopleView) card._peopleView = payload.peopleView;
  }

  if (global.addEventListener) {
    global.addEventListener("floqr-botdee-session-ended", clearUsedMinis);
  }

  function reservationHeroStyle(view) {
    // s3.4.014: heroUrl is the admin-chosen card image (venue → Master default → main photo → logo).
    // An admin "No image" arrives as cardImageFrom venue/default with an empty heroUrl: no fallback then.
    const adminNone = (view.cardImageFrom === "venue" || view.cardImageFrom === "default") && !view.heroUrl;
    const url = adminNone ? "" : String(view.heroUrl || view.clubImageUrl || view.backgroundUrl || "").trim();
    return url ? ` style="--botdee-rsv-bg:url('${esc(url)}')"` : "";
  }

  function renderReservationMiniCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const line = esc(view.miniLine || view.title || t("botdee.rsv.title", "Room SMARTreservation"));
    return `<article class="botdee-sv-rsv-mini" data-kind="botDeeReservationRoom"${reservationHeroStyle(view)}>
      <button type="button" class="botdee-sv-rsv-mini-hit" data-session-open="reservation" aria-label="${esc(t("botdee.rsv.open", "Open VIP reserV room"))}">
        <span class="botdee-sv-rsv-mini-wash" aria-hidden="true"></span>
        <span class="botdee-sv-rsv-mini-line">${line}</span>
        <span class="botdee-sv-rsv-mini-kind">${esc(t("botdee.rsv.title", "Room SMARTreservation"))}</span>
      </button>
    </article>`;
  }

  function renderReservationFactsPanel(view) {
    const f = view.facts || {};
    const night = esc(f.night || "—");
    const time = esc(f.eventTime || "—");
    const party = f.partySize ? esc(String(f.partySize)) : "—";
    const nightClass = f.nightInvalid ? " botdee-rsv-invalid" : "";
    const timeClass = f.timeInvalid ? " botdee-rsv-invalid" : "";
    const club = esc(f.venueName || t("botdee.rsv.chooseClub", "Choose a club"));
    const modeRow = view.needsBookingMode
      ? `<div class="botdee-rsv-mode">
          <p>${esc(t("botdee.rsv.bookingModeAsk", "Before booking runs, do you want VIP reserV interactive (you pick each step) or headless (BOT DEE books from the facts in the room)?"))}</p>
          <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rsv-mode="interactive">${esc(t("botdee.rsv.interactiveBtn", "Interactive"))}</button>
          <button type="button" class="botdee-sv-room-btn" data-rsv-mode="headless">${esc(t("botdee.rsv.headlessBtn", "Headless"))}</button>
        </div>`
      : "";
    return `<div class="botdee-sv-rsv-panel" data-rsv-panel${reservationHeroStyle(view)}>
      <h2 class="botdee-sv-rsv-panel-title">${esc(t("botdee.rsv.title", "Room SMARTreservation"))}</h2>
      <p class="botdee-sv-rsv-panel-sub">${esc(view.subtitle || "VIP reserV")}</p>
      <dl class="botdee-sv-rsv-facts">
        <div><dt>${esc(t("botdee.vip.chooseVenue", "Choose a venue"))}</dt><dd>${club}</dd></div>
        <div><dt>${esc(t("botdee.vip.night", "Night"))}</dt><dd class="${nightClass.trim()}">${night}</dd></div>
        <div><dt>${esc(t("botdee.rsv.time", "Time"))}</dt><dd class="${timeClass.trim()}">${time}</dd></div>
        <div><dt>${esc(t("botdee.vip.party", "Party"))}</dt><dd>${party}</dd></div>
      </dl>
      ${modeRow}
    </div>`;
  }

  /* s3.4.012: the newest Room SMARTreservation view this chat has seen. Every mini in the transcript opens
     this one, so an older mini never shows "Choose a club" or stale facts. */
  let lastRsvView = null;

  function rememberRsvView(view) {
    if (view && typeof view === "object" && isReservationRoomPayload(view)) lastRsvView = view;
    return lastRsvView;
  }

  /** VIP reserV follow-up turns (a date, a table, party size, Hold it) refresh the room without a new mini. */
  function isRoomRefreshPayload(payload) {
    return isReservationRoomPayload(payload) && payload.refresh === true;
  }

  function withoutRoomRefreshes(list) {
    const rows = Array.isArray(list) ? list : [];
    rows.forEach(row => { if (isReservationRoomPayload(row)) rememberRsvView(row); });
    return rows.filter(row => !isRoomRefreshPayload(row));
  }

  function bindReservationMiniCard(card, view) {
    if (!card) return;
    if (view && typeof view === "object") {
      rememberRsvView(view);
      card._rsvView = view;
    }
    if (card.dataset.rsvBound === "1") return;
    card.dataset.rsvBound = "1";
    card.querySelectorAll("[data-rsv-mode]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        const mode = btn.getAttribute("data-rsv-mode") || "";
        if (mode && global.FLOQRBotDeeChat?.sendMessage) {
          global.FLOQRBotDeeChat.sendMessage(mode);
        }
      });
    });
  }

  function isShoutOutPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeShoutOut");
  }

  function shoutNeedLabel(id) {
    if (id === "club") return t("botdee.so.needClub", "Which venue should this ShoutOut play on?");
    if (id === "message") return t("botdee.so.needMessage", "What should the shoutout text say on the sign?");
    if (id === "template") return t("botdee.so.needTemplate", "Choose a template");
    if (id === "handle") return t("botdee.so.needHandle", "Include your @handle?");
    if (id === "media") return t("botdee.so.needMedia", "Text only, or photo/video via compose");
    if (id === "compose") return t("botdee.so.needCompose", "Open compose for photo/video");
    if (id === "jerseyTeamId") return t("botdee.so.needJerseyTeam", "Which country or club kit should the jersey use?");
    if (id === "jerseyName") return t("botdee.so.needJerseyName", "What name goes on the jersey back?");
    if (id === "jerseyNumber") return t("botdee.so.needJerseyNumber", "What number goes on the jersey?");
    if (id === "playerName") return t("botdee.so.needPlayerName", "What name should the sign show?");
    if (id === "facePhoto") return t("botdee.so.needFacePhoto", "Baller's Alert needs a face photo — open compose or send a photo URL.");
    if (id === "teamPhotos") return t("botdee.so.needTeamPhotos", "Football Intro needs four player photos — open compose to add them.");
    if (id === "throw") return t("botdee.so.needThrow", "Reply throw it to send this ShoutOut");
    return esc(id);
  }

  function wrapShoutLines(text) {
    const perLine = 15;
    const lineCount = 3;
    const clean = String(text || "").replace(/\s+/g, " ").trim().toUpperCase();
    if (!clean) return [];
    const rows = [];
    let row = [];
    clean.split(/\s+/).filter(Boolean).forEach(word => {
      const chunks = [];
      for (let i = 0; i < word.length; i += perLine) chunks.push(word.slice(i, i + perLine));
      chunks.forEach(chunk => {
        const nextLen = row.length ? row.join("").length + 1 + chunk.length : chunk.length;
        if (nextLen <= perLine) {
          if (row.length) row.push(" ");
          row.push(chunk);
        } else if (rows.length < lineCount) {
          if (row.length) rows.push(row.join(""));
          row = [chunk];
        }
      });
    });
    if (row.length && rows.length < lineCount) rows.push(row.join(""));
    return rows.slice(0, lineCount);
  }

  function shoutBoardSkin(templateId) {
    const id = String(templateId || "blackwhite");
    if (id === "classicHalloween") return "halloween";
    if (id === "gold" || id === "vip") return "gold";
    if (id === "neon" || id === "birthday") return "neon";
    return "traditional";
  }

  const SHOUT_TEMPLATE_PROMPTS = {
    Traditional: "blackwhite",
    Neon: "neon",
    Birthday: "birthday",
    Gold: "gold",
    VIP: "vip",
    Graduation: "graduation",
    Corporate: "corporate",
    Halloween: "classicHalloween"
  };

  /** Composer LED preview only. Do not use the Xibo location-only helper (that strips template/main). Never cache-bust display URLs. */
  function sanitizeShoutOutPreviewHref(href) {
    const raw = String(href || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw, "https://floqr.local/");
      const file = String(url.pathname.split("/").pop() || "").toLowerCase();
      if (file !== "display.html") return "";
      url.searchParams.delete("v");
      url.searchParams.set("preview", "1");
      return `./display.html?${url.searchParams.toString()}`;
    } catch (_) {
      return "";
    }
  }

  function shoutOutLedSrc(view) {
    const fromHref = sanitizeShoutOutPreviewHref(view && view.previewHref);
    if (fromHref) return fromHref;
    const row = view && typeof view === "object" ? view : {};
    const params = new URLSearchParams();
    const loc = String(row.clubLocationId || "").trim();
    if (loc) params.set("location", loc);
    params.set("template", String(row.templateId || row.templateSuggestedId || "blackwhite"));
    if (row.mainText) params.set("main", String(row.mainText));
    if (row.includeAttribution || row.handleDecision === "include") {
      params.set("includeAttribution", "1");
      if (row.attribution) params.set("attribution", String(row.attribution));
    }
    if (row.screenFormatId) params.set("screen", String(row.screenFormatId));
    params.set("preview", "1");
    return `./display.html?${params.toString()}`;
  }

  function patchShoutOutLedSrc(src, patch) {
    const href = sanitizeShoutOutPreviewHref(src) || sanitizeShoutOutPreviewHref(shoutOutLedSrc({previewHref: src}));
    if (!href) return "";
    try {
      const url = new URL(href, "https://floqr.local/");
      const next = patch && typeof patch === "object" ? patch : {};
      if (next.templateId) url.searchParams.set("template", String(next.templateId));
      if (next.handle === "include") {
        url.searchParams.set("includeAttribution", "1");
        if (next.attribution) url.searchParams.set("attribution", String(next.attribution));
      } else if (next.handle === "skip") {
        url.searchParams.delete("includeAttribution");
        url.searchParams.delete("attribution");
      }
      url.searchParams.delete("v");
      url.searchParams.set("preview", "1");
      return `./display.html?${url.searchParams.toString()}`;
    } catch (_) {
      return href;
    }
  }

  function shoutStatusKey(view, needs) {
    if (view.checkoutUrl) return "pay";
    const mode = String(view.mode || "draft");
    if (mode === "submitted" || view.shoutoutId || view.portalHref) return "submitted";
    if (mode === "checkout") return "pay";
    if (!needs.length) return "ready";
    return "draft";
  }

  function shoutStatusCopy(key) {
    if (key === "ready") return t("botdee.so.statusReady", "Ready");
    if (key === "submitted") return t("botdee.so.statusSubmitted", "Submitted");
    if (key === "pay") return t("botdee.so.statusPay", "Pay");
    return t("botdee.so.statusDraft", "Draft");
  }

  function shoutChip(prompt, label, pressed) {
    const value = String(prompt || "").trim();
    if (!value) return "";
    return `<button type="button" class="botdee-so-chip" data-so-prompt="${esc(value)}" aria-pressed="${pressed ? "true" : "false"}">${esc(label || value)}</button>`;
  }

  function renderShoutOutCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const needs = Array.isArray(view.needs) ? view.needs : [];
    const templates = Array.isArray(view.templates) ? view.templates.slice(0, 8) : [];
    const compose = resolveSameOriginHref(view.composeHref || "");
    const portal = resolveSameOriginHref(view.portalHref || "");
    const checkout = String(view.checkoutUrl || "").trim();
    const mode = String(view.mode || "draft");
    const templateId = view.templateId || view.templateSuggestedId || "blackwhite";
    const skin = view.boardSkin || shoutBoardSkin(templateId);
    const handleCopy = view.handleDecision === "include"
      ? (view.attribution || t("botdee.so.handleOn", "FloqR card on"))
      : (view.handleDecision === "skip"
        ? t("botdee.so.handleOff", "No @handle")
        : t("botdee.so.handleUnset", "Not chosen yet"));
    const mediaCopy = view.mediaDecision === "compose"
      ? t("botdee.so.photoCompose", "Photo/video — compose")
      : (view.mediaDecision === "none"
        ? t("botdee.so.textOnly", "Text only")
        : (view.mediaUrl ? view.mediaUrl : t("botdee.so.mediaUnset", "Not chosen yet")));
    const templateCopy = view.templateName
      || (view.templateId
        ? view.templateId
        : t("botdee.so.templateUnset", "Not chosen yet"));
    const lines = (Array.isArray(view.previewLines) && view.previewLines.length
      ? view.previewLines
      : wrapShoutLines(view.mainText)).concat(["", "", ""]).slice(0, 3);
    const railOn = view.handleDecision === "include";
    const railAsk = view.handleDecision !== "include" && view.handleDecision !== "skip";
    const railText = railOn
      ? (view.attribution || "@")
      : (railAsk ? t("botdee.so.handleUnset", "Not chosen yet") : t("botdee.so.handleOff", "No @handle"));
    const status = shoutStatusKey(view, needs);
    const collecting = mode === "draft" || mode === "ready";
    const step = view.currentStep || needs[0] || (collecting ? "throw" : "");
    const venue = view.venueName || view.clubLocationId || "—";
    const templateChipLabel = {
      blackwhite: "Traditional",
      birthday: "Birthday",
      vip: "VIP",
      neon: "Neon",
      gold: "Gold",
      graduation: "Graduation",
      corporate: "Corporate",
      classicHalloween: "Halloween"
    };
    const templateChips = templates.map(row => shoutChip(
      templateChipLabel[row.id] || row.id,
      templateChipLabel[row.id] || row.id,
      view.templateId === row.id && !!view.templateName
    )).join("");
    const handleChips = [
      shoutChip("include my handle", "include my handle", view.handleDecision === "include"),
      shoutChip("no handle", "no handle", view.handleDecision === "skip")
    ].join("");
    const mediaChips = [
      shoutChip("text only", "text only", view.mediaDecision === "none"),
      shoutChip("with a photo", "with a photo", view.mediaDecision === "compose")
    ].join("");
    const row = (label, value) => `<div class="botdee-so-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;
    const ledSrc = shoutOutLedSrc(view);
    return `<article class="botdee-sv-shoutout" data-kind="botDeeShoutOut" data-so-mode="${esc(mode)}" data-so-step="${esc(step)}" data-so-status="${esc(status)}" data-so-surface="${esc(view.surface || "bubble")}">
      <h2 class="botdee-so-title"><span class="botdee-so-spark" aria-hidden="true">✦</span>${esc(t("botdee.so.title", "ShoutOut SMARTpreview"))}</h2>
      <div class="botdee-so-id">
        <div class="botdee-so-mark" aria-hidden="true"><span></span><span></span><span></span></div>
        <div class="botdee-so-id-copy">
          <strong>ShoutOut</strong>
          <p class="botdee-so-sub">${esc(venue)} · ${esc(t("botdee.so.subtitle", "BOT DEE collection"))}</p>
        </div>
        <span class="botdee-so-pill" data-status="${esc(status)}">${esc(shoutStatusCopy(status))}</span>
      </div>
      <div class="botdee-so-board" data-skin="${esc(skin)}" data-media="${esc(view.mediaDecision || "")}" data-template="${esc(templateId)}" role="img" aria-label="${esc(t("botdee.so.preview", "ShoutOut preview"))}">
        ${ledSrc ? `<iframe class="botdee-so-led" title="${esc(t("botdee.so.preview", "ShoutOut preview"))}" src="${esc(ledSrc)}" data-so-attribution="${esc(view.attribution || "")}" loading="eager" referrerpolicy="no-referrer" tabindex="-1"></iframe>` : ""}
        <div class="botdee-so-board-fallback">
          <div class="botdee-so-board-frame">
            <div class="botdee-so-board-plate">
              <b>${esc(lines[0] || " ")}</b>
              <b>${esc(lines[1] || " ")}</b>
              <b>${esc(lines[2] || " ")}</b>
            </div>
            <div class="botdee-so-board-rail" data-handle="${esc(railOn ? "on" : (railAsk ? "ask" : "off"))}">
              <span>FloqR</span>
              <span>${esc(railText)}</span>
            </div>
          </div>
        </div>
      </div>
      <p class="botdee-so-hint">${esc(t("botdee.so.hint", "ShoutOut SMARTpreview stays with this chat. Reply here or tap a chip. A third-party headless throw does not need this card."))}</p>
      <div class="botdee-so-rows">
        ${row(t("botdee.so.venue", "Venue"), venue)}
        ${row(t("botdee.so.message", "Message"), view.mainText || "—")}
        ${row(t("botdee.so.template", "Template"), templateCopy)}
        ${row(t("botdee.so.handle", "@handle"), handleCopy)}
        ${row(t("botdee.so.media", "Photo / video"), mediaCopy)}
      </div>
      ${needs.length ? `<div class="botdee-so-needed"><h3>${esc(t("botdee.so.stillNeeded", "Still needed"))}</h3><ol>${needs.map(id => `<li>${esc(shoutNeedLabel(id))}</li>`).join("")}</ol></div>` : ""}
      ${collecting ? `<section class="botdee-so-step${step === "template" ? " is-current" : ""}" data-step="template">
        <h3>${esc(t("botdee.so.template", "Template"))}</h3>
        <div class="botdee-so-chips" role="group">${templateChips}</div>
      </section>
      <section class="botdee-so-step${step === "handle" ? " is-current" : ""}" data-step="handle">
        <h3>${esc(t("botdee.so.floqrCard", "FloqR card"))}</h3>
        <div class="botdee-so-chips" role="group">${handleChips}</div>
      </section>
      <section class="botdee-so-step${step === "media" || step === "compose" ? " is-current" : ""}" data-step="media">
        <h3>${esc(t("botdee.so.board", "Board"))}</h3>
        <div class="botdee-so-chips" role="group">${mediaChips}</div>
      </section>` : ""}
      <div class="botdee-so-actions">
        ${collecting && !checkout ? shoutChip("throw it", t("botdee.so.throwIt", "Throw it"), false).replace("botdee-so-chip", "botdee-so-chip botdee-so-throw") : ""}
        ${checkout ? `<a class="botdee-sv-action botdee-sv-action-main" href="${esc(checkout)}" rel="noopener">${esc(t("botdee.so.pay", "Pay securely"))}</a>` : ""}
        ${portal ? `<a class="botdee-sv-action" href="${esc(portal)}">${esc(t("botdee.so.portal", "Open in My ShoutOuts"))}</a>` : ""}
        ${compose && (view.mediaDecision === "compose" || needs.includes("compose")) ? `<a class="botdee-sv-action" href="${esc(compose)}">${esc(t("botdee.so.compose", "Open compose"))}</a>` : ""}
      </div>
      <div class="botdee-so-foot">
        <span>${esc(t("botdee.so.foot", "BOT DEE · ShoutOut SMARTpreview"))}</span>
        <span>${esc(t("botdee.so.footPending", "Pending until Club Admin approves"))}</span>
      </div>
    </article>`;
  }

  function bindShoutOutCard(card) {
    if (!card || card.dataset.soBound === "1") return;
    card.dataset.soBound = "1";
    const board = card.querySelector(".botdee-so-board");
    const iframe = card.querySelector(".botdee-so-led");
    const markLedReady = () => board?.classList.add("is-led-ready");
    iframe?.addEventListener("load", markLedReady);
    card.querySelectorAll("[data-so-prompt]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        const prompt = String(btn.getAttribute("data-so-prompt") || "").trim();
        if (!prompt) return;
        const templateId = SHOUT_TEMPLATE_PROMPTS[prompt] || "";
        const handle = prompt === "include my handle" ? "include" : (prompt === "no handle" ? "skip" : "");
        if (iframe && (templateId || handle)) {
          board?.classList.remove("is-led-ready");
          const next = patchShoutOutLedSrc(iframe.getAttribute("src") || "", {
            templateId,
            handle,
            attribution: iframe.getAttribute("data-so-attribution") || ""
          });
          if (next && next !== iframe.getAttribute("src")) iframe.setAttribute("src", next);
        }
        if (typeof global.FLOQRBotDeeChat?.sendMessage === "function") {
          global.FLOQRBotDeeChat.sendMessage(prompt);
          return;
        }
        const input = global.document?.getElementById("botDeeChatInput");
        const form = global.document?.getElementById("botDeeChatForm");
        if (input) {
          input.value = prompt;
          form?.dispatchEvent(new Event("submit", {bubbles: true, cancelable: true}));
        }
      });
    });
  }

  function rememberRoomDecline(key) {
    const token = String(key || "").slice(0, 80);
    if (!token) return;
    let rows = [];
    try {
      rows = JSON.parse(global.sessionStorage?.getItem("floqr.roomSmartView.declined") || "[]");
    } catch (_) {
      rows = [];
    }
    const next = [...new Set([].concat(rows, token).map(String))].slice(-24);
    try {
      global.sessionStorage?.setItem("floqr.roomSmartView.declined", JSON.stringify(next));
    } catch (_) {}
  }

  function roomStatusCopy(payload) {
    const st = String(payload?.status || payload?.lifecycle || "created");
    if (st === "scheduled") return t("botdee.rs.statusScheduled", "Scheduled");
    if (st === "open" || st === "active") return payload?.status === "open"
      ? t("sv.liveInRoom", "Live in Room")
      : t("botdee.rs.statusActive", "Active");
    if (st === "closing") return t("botdee.rs.statusClosing", "Closing");
    if (st === "closed" || st === "ended" || st === "expired" || st === "cancelled") {
      return t("botdee.rs.statusClosed", "Closed");
    }
    if (payload?.mode === "setup" || payload?.mode === "offer") return t("botdee.rs.statusSetup", "Setup");
    return t("botdee.rs.statusCreated", "Created");
  }

  function formatScheduleLabel(ms, zone) {
    const start = Number(ms || 0);
    if (!start) return "";
    try {
      return new Date(start).toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: zone || undefined
      });
    } catch (_) {
      return new Date(start).toLocaleString();
    }
  }

  function roomIsScheduledView(view) {
    return String(view?.status || "") === "scheduled" || (Number(view?.scheduledStartMs || 0) > 0 && String(view?.status || "") !== "open");
  }

  function datetimeLocalValue(ms) {
    const start = Number(ms || 0) || Date.now() + 60 * 60 * 1000;
    const d = new Date(start);
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function askScheduleTime(currentMs) {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "botdee-sv-schedule-overlay";
      overlay.innerHTML = `<div class="botdee-sv-schedule-sheet" role="dialog" aria-modal="true">
        <h2>${esc(t("botdee.rs.setSchedule", "Set a schedule"))}</h2>
        <p>${esc(t("botdee.rs.scheduleHint", "This is when the BOT DEE room starts — not Shared Itinerary."))}</p>
        <label>${esc(t("botdee.rs.scheduleWhen", "Start time"))}
          <input type="datetime-local" data-rs-schedule-input value="${esc(datetimeLocalValue(currentMs))}"/>
        </label>
        <div class="botdee-sv-schedule-actions">
          <button type="button" class="botdee-sv-room-btn" data-rs-schedule-cancel>${esc(t("botdee.rs.notNow", "Not now"))}</button>
          <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rs-schedule-save disabled>${esc(t("botdee.rs.scheduleSave", "Save schedule"))}</button>
        </div>
      </div>`;
      const input = overlay.querySelector("[data-rs-schedule-input]");
      const save = overlay.querySelector("[data-rs-schedule-save]");
      const doc = overlay.ownerDocument || document;
      const focusable = () => [...overlay.querySelectorAll("button, input, textarea, select, a[href]")].filter(el => {
        if (!el || el.disabled || el.hidden) return false;
        if (el.closest?.("[hidden]")) return false;
        return true;
      });
      const onKey = event => {
        if (!overlay.isConnected) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close(null);
          return;
        }
        if (event.key !== "Tab") return;
        const items = focusable();
        if (!items.length) {
          event.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = doc.activeElement;
        const outside = !overlay.contains(active);
        if (event.shiftKey && (active === first || outside)) {
          event.preventDefault();
          event.stopPropagation();
          last.focus();
        } else if (!event.shiftKey && (active === last || outside)) {
          event.preventDefault();
          event.stopPropagation();
          first.focus();
        }
      };
      const close = value => {
        doc.removeEventListener("keydown", onKey, true);
        if (overlay.parentNode) overlay.remove();
        resolve(value);
      };
      doc.addEventListener("keydown", onKey, true);
      const sync = () => {
        const ms = input.value ? new Date(input.value).getTime() : 0;
        save.disabled = !(ms > Date.now() + 30 * 1000);
      };
      input.addEventListener("input", sync);
      sync();
      overlay.querySelector("[data-rs-schedule-cancel]").addEventListener("click", () => close(null));
      overlay.addEventListener("click", event => {
        if (event.target === overlay) close(null);
      });
      save.addEventListener("click", () => {
        const ms = new Date(input.value).getTime();
        if (!(ms > Date.now() + 30 * 1000)) return;
        close({
          scheduledStartMs: ms,
          scheduledTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
        });
      });
      document.body.appendChild(overlay);
      input.focus();
    });
  }

  function renderRoomFacts(payload) {
    const facts = payload?.sharePreview && Array.isArray(payload.sharePreview.facts)
      ? payload.sharePreview.facts
      : [];
    if (!facts.length) {
      return `<p class="botdee-sv-room-note">${esc(t("botdee.rs.shareEmpty", "No selected shareable facts from this message. Private chat is not copied."))}</p>`;
    }
    return `<ul class="botdee-sv-room-facts">${facts.map(fact => `<li>
      <label><input type="checkbox" data-rs-fact="${esc(fact.id || "")}" ${fact.selected === false ? "" : "checked"}/> ${esc(fact.label || "")}${fact.tentative ? ` <small>${esc(t("botdee.rs.shareTentative", "tentative"))}</small>` : ""}</label>
    </li>`).join("")}</ul>`;
  }

  function roomVisual(view) {
    const api = window.FLOQRSmartVisuals;
    if (!api || typeof api.resolveVisual !== "function") return null;
    const title = String(view && view.authorizedTitle || "").trim();
    const description = String(view && view.authorizedDescription || "").trim();
    return api.resolveVisual({
      title: title || "Mingl Room",
      description,
      sourceKind: "authorized-room"
    });
  }

  function renderRoomNeedles(payload) {
    const rows = Array.isArray(payload?.namedNeedles) ? payload.namedNeedles : [];
    if (!rows.length) return "";
    return `<p class="botdee-sv-room-note">${esc(t("botdee.rs.namedUnknown", "Named people are not looked up until they are eligible Mingl friends. FLOQR will not say whether a name has an account."))}</p>
      <ul class="botdee-sv-room-needles">${rows.map(row => `<li>${esc(row.displayName || "")} · ${esc(t("botdee.rs.unresolved", "unresolved"))}</li>`).join("")}</ul>`;
  }

  /* Room collab (s3.4.002): the host is the patron who started the Room. No voting.
     A guest can ask to be host; the host accepts or declines (not while the group is paying).
     FloorPlan + SharedPayment pop-outs open for every joined member when the host opens them. */
  function renderCollabStrip(view) {
    const collab = view && view.collab && typeof view.collab === "object" ? view.collab : null;
    if (!collab) return `<div class="botdee-sv-room-collab" data-rs-collab hidden></div>`;
    const txn = collab.sharedTransaction;
    const label = txn
      ? (txn.snapshot?.sectionLabel || txn.snapshot?.sectionId || txn.snapshot?.templateName || txn.snapshot?.venueName || txn.kind || "")
      : "";
    const isHost = collab.viewerIsHost === true;
    const paying = collab.paymentInProgress === true;
    const req = collab.hostRequest;
    const pay = collab.sharedPayment;
    const lines = [];
    lines.push(`<p class="botdee-sv-room-note">${esc(isHost
      ? t("botdee.room.youAreHost", "You are the host. You decide the Room's picks and pay last.")
      : t("botdee.room.hostDecides", "The host decides the Room's picks."))}</p>`);
    if (txn) {
      lines.push(`<p class="botdee-sv-room-note">${esc(t("botdee.room.sharedChoice", "Host picked {label}").replace("{label}", label))}</p>`);
    }
    if (isHost && req) {
      lines.push(`<div class="botdee-sv-room-request" role="status">
        <p class="botdee-sv-room-note">${esc(t("botdee.room.hostRequestIn", "A guest asked to become host. If you accept, they take over all host responsibility."))}</p>
        <div class="botdee-sv-room-controls">
          <button type="button" class="botdee-sv-room-btn" data-rs-host-answer="accept"${paying ? " disabled" : ""}>${esc(t("botdee.room.acceptHost", "Accept and transfer"))}</button>
          <button type="button" class="botdee-sv-room-btn" data-rs-host-answer="decline">${esc(t("botdee.room.declineHost", "Decline"))}</button>
        </div>
      </div>`);
    }
    const controls = [];
    if (!isHost) {
      controls.push(collab.viewerRequestedHost
        ? `<button type="button" class="botdee-sv-room-btn" disabled>${esc(t("botdee.room.hostRequestSent", "Host request sent"))}</button>`
        : `<button type="button" class="botdee-sv-room-btn" data-rs-request-host${paying ? " disabled" : ""}>${esc(t("botdee.room.requestHost", "Ask to be host"))}</button>`);
    }
    if (isHost && !(collab.floorPlan && collab.floorPlan.open)) {
      controls.push(`<button type="button" class="botdee-sv-room-btn" data-rs-floorplan-open>${esc(t("botdee.room.openFloorPlan", "Open FloorPlan"))}</button>`);
    }
    if (collab.floorPlan && collab.floorPlan.open) {
      controls.push(`<button type="button" class="botdee-sv-room-btn" data-rs-floorplan-show>${esc(t("botdee.room.showFloorPlan", "Show FloorPlan"))}</button>`);
    }
    if (isHost && txn && !(pay && pay.status === "collecting")) {
      controls.push(`<button type="button" class="botdee-sv-room-btn" data-rs-pay-start>${esc(t("botdee.room.splitPayment", "Split payment"))}</button>`);
    }
    if (pay) {
      controls.push(`<button type="button" class="botdee-sv-room-btn" data-rs-pay-show>${esc(t("botdee.room.showPayment", "Payments"))}</button>`);
    }
    if (paying) {
      lines.push(`<p class="botdee-sv-room-note">${esc(t("botdee.room.payingNoHostChange", "The group is paying. Host changes wait until payments finish."))}</p>`);
    }
    return `<div class="botdee-sv-room-collab" data-rs-collab>
      <h3>${esc(t("botdee.room.collabTitle", "Shared picks"))}</h3>
      ${lines.join("")}
      ${controls.length ? `<div class="botdee-sv-room-controls">${controls.join("")}</div>` : ""}
    </div>`;
  }

  function applyCollabToCard(card, collab, roomId, binders) {
    if (!card || !collab) return;
    if (card.getAttribute("data-kind") === "botDeeVip" || card.classList.contains("botdee-sv-vip")) {
      applyCollabToVipCard(card, collab, roomId);
      return;
    }
    const host = card.querySelector("[data-rs-collab]");
    const html = renderCollabStrip({collab, guestMode: !collab.viewerIsHost});
    if (host) host.outerHTML = html;
    else card.querySelector(".botdee-sv-room-stats")?.insertAdjacentHTML("afterend", html);
    card._rsCollab = collab;
    bindCollabActions(card, binders);
    syncRoomPopouts(collab, roomId, binders);
  }

  function bindCollabActions(card, {call, showToast, roomIdOf}) {
    const binders = {call, showToast, roomIdOf};
    const run = async (name, payload, okToast) => {
      const roomId = roomIdOf();
      if (!roomId) return null;
      try {
        const data = await call(name, {roomId, ...payload});
        if (data?.collab) applyCollabToCard(card, data.collab, roomId, binders);
        if (okToast) showToast(okToast);
        return data;
      } catch (error) {
        showToast(error?.message || t("botdee.room.collabFailed", "Could not do that right now"));
        return null;
      }
    };
    const once = (selector, handler) => card.querySelectorAll(selector).forEach(btn => {
      if (btn.dataset.rsBound === "1") return;
      btn.dataset.rsBound = "1";
      btn.addEventListener("click", event => {
        event.preventDefault();
        handler(btn);
      });
    });
    once("[data-rs-request-host]", () => run("requestBotDeeRoomHost", {}, t("botdee.room.hostRequestSent", "Host request sent")));
    once("[data-rs-host-answer]", btn => {
      const accept = btn.getAttribute("data-rs-host-answer") === "accept";
      run("respondBotDeeRoomHostRequest", {accept}, accept
        ? t("botdee.room.hostTransferred", "Host transferred")
        : t("botdee.room.hostDeclined", "Host request declined"));
    });
    once("[data-rs-floorplan-open]", () => run("setBotDeeRoomFloorPlan", {patch: {view: "2d"}}));
    once("[data-rs-floorplan-show]", () => {
      const collab = card._rsCollab;
      if (collab) openFloorPlanPopout(collab, roomIdOf(), binders, {force: true});
    });
    once("[data-rs-pay-start]", () => {
      const collab = card._rsCollab;
      if (collab) openPaymentStartPopout(collab, roomIdOf(), binders);
    });
    once("[data-rs-pay-show]", () => {
      const collab = card._rsCollab;
      if (collab) openSharedPaymentPopout(collab, roomIdOf(), binders, {force: true});
    });
  }

  /* ---------- Room pop-outs: frameless, X to close ---------- */
  const roomPopState = {floorKey: "", payKey: "", dismissedFloor: "", dismissedPay: "", names: {}};

  function roomPopout(id, title, bodyHtml) {
    const doc = global.document;
    if (!doc) return null;
    let el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement("div");
      el.id = id;
      el.className = "botdee-room-pop";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      doc.body.appendChild(el);
    }
    el.innerHTML = `<div class="botdee-room-pop-sheet">
      <header class="botdee-room-pop-head"><h2>${esc(title)}</h2>
        <button type="button" class="botdee-room-pop-x" data-room-pop-close aria-label="${esc(t("botdee.room.close", "Close"))}">×</button></header>
      <div class="botdee-room-pop-body">${bodyHtml}</div></div>`;
    el.hidden = false;
    el.querySelector("[data-room-pop-close]").addEventListener("click", () => { el.hidden = true; el.dispatchEvent(new CustomEvent("room-pop-dismiss")); });
    return el;
  }

  function closeRoomPopout(id) {
    const el = global.document && global.document.getElementById(id);
    if (el) el.hidden = true;
  }

  function moneyText(amount, currency) {
    try {
      return new Intl.NumberFormat(undefined, {style: "currency", currency: currency || "USD"}).format(Number(amount) || 0);
    } catch (_) {
      return `${currency || "USD"} ${(Number(amount) || 0).toFixed(2)}`;
    }
  }

  async function roomMemberNames(roomId, call) {
    if (roomPopState.names[roomId]) return roomPopState.names[roomId];
    try {
      const data = await call("getBotDeeRoom", {roomId});
      const map = {};
      (Array.isArray(data?.members) ? data.members : []).forEach(row => { if (row.uid) map[row.uid] = row.displayName || row.handle || ""; });
      roomPopState.names[roomId] = map;
      return map;
    } catch (_) {
      return {};
    }
  }

  function syncRoomPopouts(collab, roomId, binders) {
    const fp = collab.floorPlan;
    const fpKey = fp && fp.open ? `${roomId}|${fp.updatedAtMs}` : "";
    if (!fp || !fp.open) {
      closeRoomPopout("botDeeRoomFloorPlan");
      roomPopState.floorKey = "";
    } else if (fpKey !== roomPopState.floorKey) {
      roomPopState.floorKey = fpKey;
      openFloorPlanPopout(collab, roomId, binders, {});
    }
    const pay = collab.sharedPayment;
    const payKey = pay ? `${roomId}|${pay.status}|${(pay.lines || []).map(l => l.status).join(",")}` : "";
    if (!pay) {
      closeRoomPopout("botDeeRoomPayment");
      roomPopState.payKey = "";
    } else if (payKey !== roomPopState.payKey) {
      const first = !roomPopState.payKey.startsWith(`${roomId}|`);
      roomPopState.payKey = payKey;
      const shown = global.document && global.document.getElementById("botDeeRoomPayment") && !global.document.getElementById("botDeeRoomPayment").hidden;
      if (first || shown) openSharedPaymentPopout(collab, roomId, binders, {});
    }
  }

  /* ---------- FloorPlan SMARTview ---------- */
  const floorPlanCache = {};

  function loadFloorPlanFile(file) {
    if (!file) return Promise.resolve(null);
    if (floorPlanCache[file]) return Promise.resolve(floorPlanCache[file]);
    return fetch(`./vip-plans/${file}`, {cache: "no-store"})
      .then(res => (res.ok ? res.json() : null))
      .then(plan => { if (plan) floorPlanCache[file] = plan; return plan; })
      .catch(() => null);
  }

  function floorPlanVenues() {
    return Object.keys(VIP_PLAN_BY_CLUB).map(id => ({id, file: VIP_PLAN_BY_CLUB[id]}));
  }

  async function openFloorPlanPopout(collab, roomId, binders, {force} = {}) {
    const fp = collab.floorPlan || {};
    const isHost = collab.viewerIsHost === true;
    const key = `${roomId}|${fp.updatedAtMs}`;
    if (!force && roomPopState.dismissedFloor === key) return;
    const clubId = fp.clubLocationId || (collab.sharedTransaction && collab.sharedTransaction.snapshot && collab.sharedTransaction.snapshot.clubLocationId) || floorPlanVenues()[0].id;
    const file = vipPlanFileForClub(clubId);
    const plan = await loadFloorPlanFile(file);
    let statuses = {};
    if (fp.night && clubId) {
      try {
        const avail = await binders.call("getVipAvailability", {clubLocationId: clubId, night: fp.night});
        (Array.isArray(avail?.sections) ? avail.sections : []).forEach(row => { statuses[row.sectionId] = row.status; });
      } catch (_) { statuses = {}; }
    }
    const venueName = (plan && plan.venue && plan.venue.name) || fp.venueName || clubId;
    const image = plan && plan.image && plan.image.file ? `./${String(plan.image.file).replace(/^\.\//, "")}` : "";
    const sections = (plan && Array.isArray(plan.sections) ? plan.sections : []).filter(row => row.bookable !== false);
    const seats = sections.map(row => {
      const r = row.rect || row.bounds || {};
      const status = statuses[row.id] || (fp.night ? "available" : "unknown");
      const locked = status === "booked" || status === "closed" || status === "held";
      const selected = row.id === fp.sectionId;
      const min = row.minimumAmount && row.minimumAmount.amountCents ? moneyText(row.minimumAmount.amountCents / 100, row.minimumAmount.currency) : "";
      return `<button type="button" class="botdee-room-seat is-${esc(status)}${selected ? " is-selected" : ""}"
        style="left:${(Number(r.x) || 0) * 100}%;top:${(Number(r.y) || 0) * 100}%;width:${(Number(r.w) || 0) * 100}%;height:${(Number(r.h) || 0) * 100}%"
        data-room-seat="${esc(row.id)}" data-room-seat-label="${esc(row.label || row.id)}" data-room-seat-cap="${esc(row.maxCapacity || 0)}"
        title="${esc(`${row.label || row.id} · ${row.typeLabel || ""} · ${status}${min ? ` · min ${min}` : ""}`)}"${!isHost || locked ? " disabled" : ""}>${esc(row.label || "")}</button>`;
    }).join("");
    const selectedRow = sections.find(row => row.id === fp.sectionId);
    const venueOptions = floorPlanVenues().map(v => {
      const name = (floorPlanCache[v.file] && floorPlanCache[v.file].venue && floorPlanCache[v.file].venue.name) || v.id;
      return `<option value="${esc(v.id)}"${v.id === clubId ? " selected" : ""}>${esc(name)}</option>`;
    }).join("");
    const body = `
      <p class="botdee-room-pop-note">${esc(isHost
        ? t("botdee.room.fpHostNote", "Everyone in the Room sees this FloorPlan and your choices live.")
        : t("botdee.room.fpGuestNote", "The host is choosing. You see their choices live."))}</p>
      <div class="botdee-room-fp-controls">
        <label>${esc(t("botdee.room.fpVenue", "Venue"))}<select data-fp="clubLocationId"${isHost ? "" : " disabled"}>${venueOptions}</select></label>
        <label>${esc(t("botdee.room.fpDate", "Date"))}<input type="date" data-fp="night" value="${esc(fp.night || "")}"${isHost ? "" : " disabled"}/></label>
        <label>${esc(t("botdee.room.fpTime", "Time"))}<input type="time" data-fp="time" value="${esc(fp.time || "")}"${isHost ? "" : " disabled"}/></label>
        <label>${esc(t("botdee.room.fpParty", "Guests"))}<input type="number" min="1" max="40" data-fp="partySize" value="${esc(fp.partySize || collab.memberCount || "")}"${isHost ? "" : " disabled"}/></label>
        <div class="botdee-room-fp-views" role="group" aria-label="2D / 3D">
          <button type="button" data-fp-view="2d" class="${fp.view !== "3d" ? "is-on" : ""}"${isHost ? "" : " disabled"}>2D</button>
          <button type="button" data-fp-view="3d" class="${fp.view === "3d" ? "is-on" : ""}"${isHost ? "" : " disabled"}>3D</button>
        </div>
      </div>
      ${fp.night ? "" : `<p class="botdee-room-pop-note">${esc(t("botdee.room.fpPickDate", "Pick a date to see live availability."))}</p>`}
      <div class="botdee-room-fp-stage${fp.view === "3d" ? " is-3d" : ""}">
        <div class="botdee-room-fp-map" style="${image ? `background-image:url('${esc(image)}')` : ""}">${seats}</div>
      </div>
      <p class="botdee-room-fp-legend"><span class="is-available"></span>${esc(t("botdee.room.fpAvailable", "Available"))}
        <span class="is-held"></span>${esc(t("botdee.room.fpHeld", "Held"))} <span class="is-booked"></span>${esc(t("botdee.room.fpBooked", "Booked"))}</p>
      <p class="botdee-room-pop-note" data-fp-picked>${esc(selectedRow
        ? t("botdee.room.fpPicked", "Section: {label}").replace("{label}", `${selectedRow.label} · ${selectedRow.typeLabel || ""}`)
        : t("botdee.room.fpNoneYet", "No section chosen yet."))}${fp.confirmed ? ` · ${esc(t("botdee.room.fpConfirmed", "Sent to BOT DEE"))}` : ""}</p>
      ${isHost ? `<div class="botdee-room-controls-row">
        <button type="button" class="botdee-sv-action botdee-sv-action-main" data-fp-confirm${fp.sectionId ? "" : " disabled"}>${esc(t("botdee.room.fpConfirm", "Use this section"))}</button>
        <button type="button" class="botdee-sv-action" data-fp-close>${esc(t("botdee.room.fpCloseAll", "Close for everyone"))}</button>
      </div>` : ""}`;
    const el = roomPopout("botDeeRoomFloorPlan", `${t("botdee.room.fpTitle", "FloorPlan")} · ${venueName}`, body);
    if (!el) return;
    el.addEventListener("room-pop-dismiss", () => { roomPopState.dismissedFloor = key; }, {once: true});
    if (!isHost) return;
    const send = patch => binders.call("setBotDeeRoomFloorPlan", {roomId, patch}).catch(error => binders.showToast(error?.message || t("botdee.room.collabFailed", "Could not do that right now")));
    el.querySelectorAll("[data-fp]").forEach(input => input.addEventListener("change", () => {
      const field = input.getAttribute("data-fp");
      const patch = {[field]: field === "partySize" ? Number(input.value) : input.value};
      if (field === "clubLocationId") {
        const v = floorPlanVenues().find(row => row.id === input.value);
        const p = v && floorPlanCache[v.file];
        patch.venueName = (p && p.venue && p.venue.name) || "";
        patch.sectionId = "";
        patch.sectionLabel = "";
      }
      send(patch);
    }));
    el.querySelectorAll("[data-fp-view]").forEach(btn => btn.addEventListener("click", () => send({view: btn.getAttribute("data-fp-view")})));
    el.querySelectorAll("[data-room-seat]").forEach(btn => btn.addEventListener("click", () => send({
      clubLocationId: clubId,
      venueName,
      sectionId: btn.getAttribute("data-room-seat"),
      sectionLabel: btn.getAttribute("data-room-seat-label")
    })));
    el.querySelector("[data-fp-confirm]")?.addEventListener("click", () => send({confirm: true}).then(() => binders.showToast(t("botdee.room.fpSent", "Section sent to the BOT DEE session"))));
    el.querySelector("[data-fp-close]")?.addEventListener("click", () => send({close: true}));
  }

  /* ---------- SharedPayment SMARTview ---------- */
  function openPaymentStartPopout(collab, roomId, binders) {
    const snap = (collab.sharedTransaction && collab.sharedTransaction.snapshot) || {};
    const body = `
      <p class="botdee-room-pop-note">${esc(t("botdee.room.payStartNote", "Enter the total for {label}. Everyone gets their own pay link. The service fee is split equally. You pay last.").replace("{label}", snap.sectionLabel || snap.venueName || t("botdee.room.thePick", "the host's pick")))}</p>
      <div class="botdee-room-fp-controls">
        <label>${esc(t("botdee.room.payTotal", "Total"))}<input type="number" min="1" step="0.01" data-pay="subtotal" inputmode="decimal"/></label>
        <label>${esc(t("botdee.room.payFee", "FLOQR service fee"))}<input type="number" min="0" step="0.01" value="0" data-pay="serviceFee" inputmode="decimal"/></label>
      </div>
      <p class="botdee-room-pop-note">${esc(t("botdee.room.payRules", "Everyone must pay within 1 hour, or you pay the rest. Your button unlocks when everyone else has paid, or after 50 minutes."))}</p>
      <p class="botdee-room-pop-note is-test">${esc(t("botdee.room.payStripeTest", "Secure checkout by Stripe. Sandbox: use test card 4242 4242 4242 4242."))}</p>
      <div class="botdee-room-controls-row"><button type="button" class="botdee-sv-action botdee-sv-action-main" data-pay-go>${esc(t("botdee.room.payStart", "Send pay links"))}</button></div>`;
    const el = roomPopout("botDeeRoomPayment", t("botdee.room.payTitle", "Shared payment"), body);
    if (!el) return;
    el.querySelector("[data-pay-go]").addEventListener("click", async () => {
      const subtotal = Number(el.querySelector('[data-pay="subtotal"]').value);
      const serviceFee = Number(el.querySelector('[data-pay="serviceFee"]').value) || 0;
      if (!(subtotal > 0)) { binders.showToast(t("botdee.room.payNeedTotal", "Enter the total to split.")); return; }
      try {
        await binders.call("startBotDeeRoomSharedPayment", {roomId, subtotal, serviceFee, kind: "vip", title: snap.sectionLabel ? `${snap.venueName || ""} · ${snap.sectionLabel}` : ""});
        roomPopState.payKey = "";
      } catch (error) {
        binders.showToast(error?.message || t("botdee.room.collabFailed", "Could not do that right now"));
      }
    });
  }

  async function openSharedPaymentPopout(collab, roomId, binders, {force} = {}) {
    const pay = collab.sharedPayment;
    if (!pay) return;
    const key = `${roomId}|${pay.status}`;
    if (!force && roomPopState.dismissedPay === key) return;
    const names = await roomMemberNames(roomId, binders.call);
    const now = Date.now();
    const mine = (pay.lines || []).find(l => l.payToken);
    const minsLeft = Math.max(0, Math.ceil((pay.deadlineMs - now) / 60000));
    const statusText = st => ({
      pending: t("botdee.room.payPending", "Not paid"),
      paid: t("botdee.room.payPaid", "Paid"),
      covered_by_host: t("botdee.room.payCovered", "Covered by host"),
      refunded: t("botdee.room.payRefunded", "Refunded")
    }[st] || st);
    const rows = (pay.lines || []).map(l => `<tr${l.payToken ? ' class="is-you"' : ""}>
      <td>${esc(l.payToken ? t("botdee.room.you", "You") : (names[l.uid] || t("botdee.room.guest", "guest")))}${l.isHost ? ` · ${esc(t("botdee.room.host", "host"))}` : ""}</td>
      <td>${esc(moneyText(l.share, pay.currency))}</td><td>${esc(moneyText(l.fee, pay.currency))}</td>
      <td>${l.cover ? esc(moneyText(l.cover, pay.currency)) : "—"}</td>
      <td><b>${esc(moneyText(l.amount, pay.currency))}</b></td><td>${esc(statusText(l.status))}</td></tr>`).join("");
    let action = "";
    if (pay.status === "collecting" && mine && mine.status === "pending") {
      const locked = mine.isHost && !pay.hostCanPay;
      const dueNow = Number(mine.due != null ? mine.due : mine.amount) || 0;
      action = `<button type="button" class="botdee-sv-action botdee-sv-action-main" data-pay-mine${locked ? " disabled" : ""}>${esc(t("botdee.room.payMine", "Pay my share {amount}").replace("{amount}", moneyText(dueNow, pay.currency)))}</button>
        ${locked ? `<p class="botdee-room-pop-note">${esc(t("botdee.room.hostLast", "You pay last — after everyone else has paid, or 50 minutes after payments start."))}</p>` : ""}`;
    }
    const cancel = collab.viewerIsHost && pay.status === "collecting" && !(pay.lines || []).some(l => l.status === "paid")
      ? `<button type="button" class="botdee-sv-action" data-pay-cancel>${esc(t("botdee.room.payCancel", "Cancel payments"))}</button>` : "";
    const done = pay.status === "complete" || pay.status === "host_covered";
    const receipt = done && pay.receipt ? `<section class="botdee-room-receipt">
        <h3>${esc(t("botdee.room.receipt", "Receipt"))}</h3>
        <p>${esc(pay.receipt.title || "")}</p>
        <p>${esc(t("botdee.room.payTotal", "Total"))}: ${esc(moneyText(pay.receipt.subtotal, pay.currency))} + ${esc(t("botdee.room.payFeeShort", "fee"))} ${esc(moneyText(pay.receipt.serviceFee, pay.currency))} = <b>${esc(moneyText(pay.receipt.total, pay.currency))}</b></p>
        ${pay.receipt.yourPortion ? `<p class="botdee-room-receipt-you">${esc(t("botdee.room.yourPortion", "You paid"))}: <b>${esc(moneyText(pay.receipt.yourPortion.total, pay.currency))}</b> (${esc(moneyText(pay.receipt.yourPortion.share, pay.currency))} + ${esc(moneyText(pay.receipt.yourPortion.fee, pay.currency))}${pay.receipt.yourPortion.cover ? ` + ${esc(moneyText(pay.receipt.yourPortion.cover, pay.currency))}` : ""})</p>` : ""}
        <p class="botdee-room-pop-note">${esc(t("botdee.room.refundPolicy", "Refunds go back to the card that paid, following the venue's refund policy."))}</p>
      </section>` : "";
    const body = `
      <p class="botdee-room-pop-note is-test">${esc(t("botdee.room.payStripeTest", "Secure checkout by Stripe. Sandbox: use test card 4242 4242 4242 4242."))}</p>
      ${pay.status === "collecting" ? `<p class="botdee-room-pop-note">${esc(t("botdee.room.payDeadline", "{mins} min left. After that the host pays the rest.").replace("{mins}", String(minsLeft)))}</p>` : ""}
      <div class="botdee-room-pay-table"><table>
        <thead><tr><th></th><th>${esc(t("botdee.room.payShare", "Share"))}</th><th>${esc(t("botdee.room.payFeeShort", "fee"))}</th><th>${esc(t("botdee.room.payCover", "Cover"))}</th><th>${esc(t("botdee.room.payTotal", "Total"))}</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <div class="botdee-room-controls-row">${action}${cancel}</div>
      ${receipt}`;
    const el = roomPopout("botDeeRoomPayment", `${t("botdee.room.payTitle", "Shared payment")}${pay.title ? ` · ${pay.title}` : ""}`, body);
    if (!el) return;
    el.addEventListener("room-pop-dismiss", () => { roomPopState.dismissedPay = key; }, {once: true});
    el.querySelector("[data-pay-mine]")?.addEventListener("click", async () => {
      // FLOQR Stripe Checkout for this member's own line (orderType botDeeRoomShare). The checkout opens in a
      // small window; payment-return.html confirms with Stripe, closes, and the Room listener shows "Paid".
      let win = null;
      try { win = global.open("", "floqrRoomPay", "popup,width=520,height=780"); } catch (_) { win = null; }
      try {
        const data = await binders.call("createFloqrCheckoutSession", {
          orderType: "botDeeRoomShare",
          payload: {roomId, payToken: mine.payToken}
        });
        const url = data?.checkoutUrl || data?.url;
        if (!url) throw new Error(t("botdee.room.collabFailed", "Could not do that right now"));
        if (win && !win.closed) win.location.href = url;
        else global.location.href = url;
        binders.showToast(t("botdee.room.payOpened", "Stripe checkout opened. Your line turns Paid when Stripe confirms."));
      } catch (error) {
        try { if (win && !win.closed) win.close(); } catch (_) {}
        binders.showToast(error?.message || t("botdee.room.collabFailed", "Could not do that right now"));
      }
    });
    el.querySelector("[data-pay-cancel]")?.addEventListener("click", async () => {
      try {
        await binders.call("cancelBotDeeRoomSharedPayment", {roomId});
      } catch (error) {
        binders.showToast(error?.message || t("botdee.room.collabFailed", "Could not do that right now"));
      }
    });
  }

  function renderRoomCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const count = Number(view.participantCount) || 0;
    const cap = Number(view.participantCap) || 8;
    const status = roomStatusCopy(view);
    const confirmable = view.needsConfirmation && view.mode !== "command" && view.mode !== "deny" && view.mode !== "confirm";
    const share = view.mode === "share_preview";
    const denied = view.injectionDenied === true || view.mode === "deny";
    const joinHref = resolveSameOriginHref(view.joinHref || "");
    const scheduled = roomIsScheduledView(view);
    const liveOpen = String(view.status || "") === "open" || (view.hasActiveRoom === true && !scheduled);
    const activeRoom = liveOpen || scheduled || view.hasActiveRoom === true || view.lifecycle === "active" || !!view.roomId;
    const viewerHost = view.viewerIsHost !== false;
    const guestPending = scheduled && view.viewerIsHost === false && !view.hasActiveRoom && !view.roomId;
    const scheduleLabel = view.scheduledLabel || formatScheduleLabel(view.scheduledStartMs, view.scheduledTimeZone);
    const visual = roomVisual(view);
    const visualHero = visual ? `<div class="sv-hero botdee-sv-visual" data-sv-reason="${esc(visual.reasonCode || "neutral-fallback")}" data-sv-bg="${esc(visual.backgroundId || "")}" data-sv-st="${esc(visual.stencilId || "")}">
        <img class="sv-bg" src="${esc(visual.backgroundUrl)}" alt="${esc(t("sv.scenicAlt", "Scenic illustration for this room. Not a photograph."))}"/>
        ${placeTagHtml(visual.tags)}
      </div>` : "";
    return `<article class="botdee-sv-room" data-kind="botDeeRoom" data-rs-mode="${esc(view.mode || "")}" data-rs-decline="${esc(view.declineKey || "")}" data-rs-active="${activeRoom ? "1" : "0"}" data-rs-room="${esc(view.roomId || "")}" data-rs-status="${esc(view.status || "")}" data-rs-host="${viewerHost ? "1" : "0"}" data-rs-title="${esc(view.authorizedTitle || "")}" data-rs-desc="${esc(view.authorizedDescription || "")}">
      <h2 class="botdee-sv-room-title">${esc(t("botdee.rs.title", "Room SMARTview"))}</h2>
      <button type="button" class="botdee-sv-pop-open" data-session-open="room">${esc(t("botdee.pop.openRoom", "Open Room SMARTview"))}</button>
      ${visualHero}
      <div class="botdee-sv-room-head">
        <div class="botdee-sv-room-thumb" aria-hidden="true">♣</div>
        <div>
          <strong>${esc(t("botdee.rs.roomName", "BOT DEE group session"))}</strong>
          <div class="botdee-sv-room-sub">${esc(t("botdee.rs.subtitle", "Room SMARTview"))} · <span data-rs-status>${esc(status)}</span></div>
        </div>
      </div>
      <div class="botdee-sv-room-stats">
        <div class="botdee-sv-room-stat"><span>${esc(t("botdee.rs.participants", "Participants"))}</span><b>${esc(String((Array.isArray(view.members) && view.members.length) || count))} / ${esc(String(cap))}</b><small>${esc(t("botdee.rs.includingHost", "including host"))}</small></div>
        <div class="botdee-sv-room-stat"><span>${esc(t("botdee.rs.roomStatus", "Room status"))}</span><b data-rs-status-b>${esc(status)}</b><small>${esc(scheduled ? (scheduleLabel || t("sv.scheduled", "Scheduled")) : (liveOpen || view.roomId ? t("botdee.room.minglOnly", "Mingl friends only · host plus 7 guests") : t("botdee.rs.notLiveNote", "Group rooms are not live yet")))}</small></div>
      </div>
      ${Array.isArray(view.members) && view.members.length ? `<div class="botdee-sv-room-roster" data-rs-roster>${view.members.map(row => `<span class="botdee-sv-room-chip">${esc(row.displayName || row.handle || "Member")}</span>`).join("")}</div>` : (view.roomId ? `<div class="botdee-sv-room-roster" data-rs-roster></div>` : "")}
      ${view.roomId ? `<div class="botdee-sv-room-transcript" data-rs-transcript>${(Array.isArray(view.turns) ? view.turns : []).map(row => {
        const who = row && (row.role === "model" || row.system) ? "BOT DEE" : (row && (row.displayName || row.handle)) || "Member";
        return `<div class="botdee-sv-room-turn" data-role="${esc(row && row.role || "")}"><b>${esc(who)}</b><span>${esc(row && row.text || "")}</span></div>`;
      }).join("")}</div>` : ""}
      ${activeRoom ? renderCollabStrip(view) : ""}
      ${denied ? `<p class="botdee-sv-room-note">${esc(t("botdee.rs.injectionDenied", "I can’t use private BOT DEE history or host memory for that. Room SMARTview only uses what this group later confirms."))}</p>` : ""}
      ${renderRoomNeedles(view)}
      ${share ? `<div class="botdee-sv-room-share"><h3>${esc(t("botdee.rs.sharePreview", "Share preview"))}</h3>${renderRoomFacts(view)}<p class="botdee-sv-room-note">${esc(t("botdee.rs.privacyNote", "Private BOT DEE messages, other members’ profiles, and SMARTsummary are not included."))}</p></div>` : ""}
      <div class="botdee-sv-room-rows">
        <button type="button" class="botdee-sv-room-row" data-rs-panel="itinerary"><span>▦</span><div><b>${esc(t("botdee.rs.itinerary", "Shared Itinerary"))}</b><small>${esc(t("botdee.rs.itineraryEmpty", "No shared plans yet"))}</small></div><span>›</span></button>
        <button type="button" class="botdee-sv-room-row" data-rs-panel="tab"><span>▣</span><div><b>${esc(t("botdee.rs.sharedTab", "Shared Tab (Opt-In)"))}</b><small>${esc(t("botdee.rs.tabConsent", "Consent required before any charge"))}</small></div><span>›</span></button>
        <button type="button" class="botdee-sv-room-row" data-rs-panel="permissions"><span>⬡</span><div><b>${esc(t("botdee.rs.permissions", "Room Permissions"))}</b><small>${esc(t("botdee.rs.hostManaged", "Host managed"))}</small></div><span>›</span></button>
      </div>
      <div class="botdee-sv-room-panel" data-rs-panel-body hidden></div>
      <div class="botdee-sv-room-controls">
        <button type="button" class="botdee-sv-room-btn" data-rs-panel="invite"${view.roomId ? "" : " disabled"}>${esc(t("botdee.rs.invite", "Invite"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-panel="members">${esc(t("botdee.rs.members", "Members"))}</button>
        <button type="button" class="botdee-sv-room-btn botdee-sv-room-danger" data-rs-end${view.roomId ? "" : " disabled"}>${esc(t("botdee.rs.endRoom", "End Room"))}</button>
      </div>
      ${joinHref && liveOpen ? `<p class="botdee-sv-room-note"><a class="botdee-sv-action" href="${esc(joinHref)}">${esc(t("botdee.rs.joinLink", "Join this Room SMARTview"))}</a></p>` : ""}
      ${scheduled && scheduleLabel ? `<p class="botdee-sv-room-note" data-rs-schedule-label>📅 ${esc(scheduleLabel)}</p>` : ""}
      ${share && confirmable ? `<div class="botdee-sv-room-confirm" data-rs-confirm-row>
        <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rs-confirm>${esc(t("botdee.rs.shareApprove", "Approve selected facts"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-decline>${esc(t("botdee.rs.notNow", "Not now"))}</button>
      </div>` : ""}
      ${!share && confirmable && !view.roomId ? `<div class="botdee-sv-room-confirm botdee-sv-room-joinrow" data-rs-confirm-row>
        <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rs-join-now data-rs-confirm>${esc(t("botdee.rs.joinNow", "Join Now"))}</button>
        <span class="botdee-sv-room-or">${esc(t("sv.or", "or"))}</span>
        <button type="button" class="botdee-sv-room-btn" data-rs-set-schedule>${esc(t("botdee.rs.setSchedule", "Set a schedule"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-decline>${esc(t("botdee.rs.notNow", "Not now"))}</button>
      </div>` : ""}
      ${scheduled && viewerHost && view.roomId ? `<div class="botdee-sv-room-confirm botdee-sv-room-joinrow" data-rs-confirm-row>
        <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rs-join-now>${esc(t("botdee.rs.joinNow", "Join Now"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-change-schedule>${esc(t("botdee.rs.changeSchedule", "Change schedule"))}</button>
      </div>` : ""}
      ${guestPending ? `<div class="botdee-sv-room-confirm" data-rs-confirm-row>
        <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rs-rsvp-accept>${esc(t("botdee.rs.rsvpAccept", "Accepted"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-decline>${esc(t("botdee.rs.notNow", "Not now"))}</button>
      </div>` : ""}
      ${denied ? "" : (window.FLOQRSmartVisuals?.renderAdSlot
        ? window.FLOQRSmartVisuals.renderAdSlot({
          title: view.authorizedTitle,
          description: view.authorizedDescription,
          sourceKind: "authorized-room"
        }, visual)
        : "")}
      <p class="botdee-sv-room-toast" data-rs-toast hidden></p>
      <div class="botdee-sv-room-foot">
        <span>${esc(t("botdee.rs.foot", "BOT DEE · Room SMARTview"))}</span>
        <span>${esc(t("botdee.rs.neverCharge", "No charge without a later personal OK"))}</span>
      </div>
    </article>`;
  }

  function roomPanelCopy(name) {
    if (name === "itinerary") {
      return `<p>${esc(t("botdee.rs.itineraryEmpty", "No shared plans yet"))}</p><p class="botdee-sv-room-note">${esc(t("botdee.rs.itineraryNotCalendar", "Shared Itinerary is night-out notes, not a calendar. Set a schedule is when the BOT DEE room starts."))}</p><p class="botdee-sv-room-note">${esc(t("botdee.rs.privacyNote", "Private BOT DEE messages, other members’ profiles, and SMARTsummary are not included."))}</p>`;
    }
    if (name === "tab") {
      return `<p>${esc(t("botdee.rs.tabConsent", "Consent required before any charge"))}</p>
        <p class="botdee-sv-room-note">${esc(t("botdee.room.tabHelp", "Opt in first. Add a line. Close as one payer or split. Receipts stay on the paying uid. Club POS is later."))}</p>
        <button type="button" class="botdee-sv-room-btn botdee-sv-room-main" data-rs-tab-optin>${esc(t("botdee.room.optInTab", "Opt in to shared tab"))}</button>
        <label class="botdee-sv-room-note">${esc(t("botdee.room.lineItem", "Item"))}<input data-rs-tab-item maxlength="80" /></label>
        <label class="botdee-sv-room-note">${esc(t("botdee.room.lineAmount", "Amount (USD)"))}<input data-rs-tab-amount inputmode="decimal" /></label>
        <button type="button" class="botdee-sv-room-btn" data-rs-tab-add>${esc(t("botdee.room.addLine", "Add line"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-tab-close-one>${esc(t("botdee.room.payWholeTab", "I'll pay the tab"))}</button>
        <button type="button" class="botdee-sv-room-btn" data-rs-tab-close-split>${esc(t("botdee.room.payMyLines", "Pay my lines"))}</button>`;
    }
    if (name === "permissions") {
      return `<p>${esc(t("botdee.rs.hostManaged", "Host managed"))}</p><p class="botdee-sv-room-note">${esc(t("botdee.room.minglOnly", "Mingl friends only · host plus 7 guests"))}</p><p class="botdee-sv-room-note">${esc(t("botdee.rs.permissionsNotSchedule", "Room Permissions is host invite rules. The room stays open until the host taps End Room, about four hours after it opens, or everyone has been gone about 15 minutes. Pausing private BOT DEE chat is separate."))}</p>`;
    }
    if (name === "members") {
      return `<p>${esc(t("botdee.room.membersLive", "Members of this BOT DEE session. Display names only — no emails."))}</p><div data-rs-members-list></div>`;
    }
    if (name === "invite") {
      return `<p>${esc(t("botdee.room.commandInvite", "Invite Mingl friends into this BOT DEE session. Not a public link. Cap is host plus 7 guests."))}</p><div data-rs-friend-list>${esc(t("botdee.room.loadingFriends", "Loading Mingl friends…"))}</div>`;
    }
    return "";
  }

  function inviteErrorCopy(error) {
    const reason = error?.details?.reason || error?.details?.error || "";
    if (reason === "self") return t("botdee.room.self", "That's you — you're already in this BOT DEE session.");
    if (reason === "already_member") return t("botdee.room.alreadyMember", "That Mingl friend is already in this BOT DEE session.");
    if (reason === "invited" || reason === "used") return t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now.");
    if (reason === "full") return t("botdee.room.joinFull", "This BOT DEE session is full (host plus 7 guests).");
    if (reason === "not_friend") return t("botdee.room.notFriend", "BOT DEE session invites are Mingl friends only.");
    const msg = String(error?.message || "").trim();
    if (!msg || /^(INTERNAL|FAILED_PRECONDITION|PERMISSION_DENIED|NOT_FOUND|RESOURCE_EXHAUSTED)\b/i.test(msg)) {
      return t("botdee.room.inviteFailed", "Could not send that invite.");
    }
    return msg.replace(/^(INTERNAL|FAILED_PRECONDITION|PERMISSION_DENIED|NOT_FOUND|RESOURCE_EXHAUSTED):\s*/i, "").trim()
      || t("botdee.room.inviteFailed", "Could not send that invite.");
  }

  function invitedStorageKey(roomId) {
    return `floqr.botdeeInvited.${String(roomId || "").trim()}`;
  }

  function loadLocalInvited(roomId) {
    try {
      const rows = JSON.parse(global.sessionStorage?.getItem(invitedStorageKey(roomId)) || "[]");
      return Array.isArray(rows) ? rows.map(String).filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }

  function rememberLocalInvited(roomId, uid) {
    const id = String(uid || "").trim();
    if (!roomId || !id) return;
    const next = Array.from(new Set([...loadLocalInvited(roomId), id]));
    try { global.sessionStorage?.setItem(invitedStorageKey(roomId), JSON.stringify(next)); } catch (_) {}
  }

  function forgetLocalInvited(roomId, uid) {
    const id = String(uid || "").trim();
    const next = loadLocalInvited(roomId).filter(row => row !== id);
    try { global.sessionStorage?.setItem(invitedStorageKey(roomId), JSON.stringify(next)); } catch (_) {}
  }

  function inviteAlreadyAcked(error, result) {
    if (result && (result.alreadySent === true || result.ok === true)) return true;
    const reason = error?.details?.reason || error?.details?.error || "";
    return reason === "invited" || reason === "used" || reason === "already_member";
  }

  function chipDisplayName(btn) {
    return (btn?.getAttribute("data-rs-invite-name") || String(btn?.textContent || "").split("·")[0] || "").trim();
  }

  function markChipInvited(btn, sending) {
    if (!btn) return;
    const label = chipDisplayName(btn) || t("botdee.room.friend", "Mingl friend");
    btn.setAttribute("data-rs-invite-name", label);
    btn.classList.add("is-blocked");
    btn.disabled = true;
    btn.setAttribute("aria-disabled", "true");
    btn.setAttribute("data-rs-invite-state", "invited");
    btn.textContent = sending
      ? `${label} · ${t("botdee.room.sendingInvite", "Sending…")}`
      : `${label} · ${t("botdee.room.chipInvited", "Invite sent")}`;
  }

  function restoreChipInvite(btn) {
    if (!btn) return;
    const label = chipDisplayName(btn) || t("botdee.room.friend", "Mingl friend");
    btn.classList.remove("is-blocked");
    btn.disabled = false;
    btn.removeAttribute("aria-disabled");
    btn.setAttribute("data-rs-invite-state", "invite");
    btn.textContent = label;
  }

  function showInviteAck(host, message, kind) {
    if (!host) return;
    let ack = host.querySelector("[data-rs-invite-ack]");
    if (!ack) {
      ack = document.createElement("p");
      ack.className = "botdee-sv-room-ack";
      ack.setAttribute("data-rs-invite-ack", "1");
      host.prepend(ack);
    }
    ack.dataset.kind = kind || "ok";
    ack.textContent = message;
    if (typeof ack.scrollIntoView === "function") {
      ack.scrollIntoView({block: "nearest", behavior: "smooth"});
    }
  }

  function friendChipHtml(row, roomFull) {
    const label = row.displayName || row.handle || t("botdee.room.friend", "Mingl friend");
    const state = row.inviteState || "invite";
    const uid = row.uid || "";
    if (state === "self") {
      return `<button type="button" class="botdee-sv-room-btn is-blocked" data-rs-invite-state="self" aria-disabled="true">${esc(label)} · ${esc(t("botdee.room.chipSelf", "That's you"))}</button>`;
    }
    if (state === "already_member") {
      return `<button type="button" class="botdee-sv-room-btn is-blocked" data-rs-invite-state="already_member" aria-disabled="true">${esc(label)} · ${esc(t("botdee.room.chipMember", "Already in this session"))}</button>`;
    }
    if (state === "invited") {
      return `<button type="button" class="botdee-sv-room-btn is-blocked" data-rs-invite-uid="${esc(uid)}" data-rs-invite-name="${esc(label)}" data-rs-invite-state="invited" disabled aria-disabled="true">${esc(label)} · ${esc(t("botdee.room.chipInvited", "Invite sent"))}</button>`;
    }
    if (roomFull) {
      return `<button type="button" class="botdee-sv-room-btn is-blocked" data-rs-invite-state="full" aria-disabled="true">${esc(label)}</button>`;
    }
    return `<button type="button" class="botdee-sv-room-btn" data-rs-invite-uid="${esc(uid)}" data-rs-invite-name="${esc(label)}" data-rs-invite-state="invite">${esc(label)}</button>`;
  }

  let presenceTimer = 0;
  let presenceRoomId = "";
  let presenceBound = false;

  function functionsForPresence() {
    try {
      return global.firebase?.functions?.() || null;
    } catch (_) {
      return null;
    }
  }

  function stopRoomPresence() {
    if (presenceTimer) {
      clearInterval(presenceTimer);
      presenceTimer = 0;
    }
    presenceRoomId = "";
  }

  function touchPresence(roomId, keepalive) {
    const id = String(roomId || presenceRoomId || "").trim();
    if (!id) return;
    try {
      const fns = functionsForPresence();
      const call = fns?.httpsCallable?.("touchBotDeeRoomPresence");
      if (!call) return;
      const payload = {roomId: id};
      if (keepalive && typeof navigator !== "undefined" && navigator.sendBeacon && false) {
        return;
      }
      call(payload).catch(() => {});
    } catch (_) {}
  }

  function roomConversationId() {
    return (global.FLOQRBotDeeChat && typeof global.FLOQRBotDeeChat.getConversationId === "function"
      ? global.FLOQRBotDeeChat.getConversationId()
      : "") || "";
  }

  function bindComposerToRoom(roomId, token, attach) {
    const id = String(roomId || "").trim();
    if (!id) return Promise.resolve();
    try { global.__floqrActiveBotDeeRoomId = id; } catch (_) {}
    if (attach && typeof global.FLOQRBotDeeChat?.attachRoomSession === "function") {
      return global.FLOQRBotDeeChat.attachRoomSession(id, token || "") || Promise.resolve();
    }
    if (typeof global.FLOQRBotDeeChat?.startGroupSessionPoll === "function") {
      global.FLOQRBotDeeChat.startGroupSessionPoll(id);
    }
    return Promise.resolve();
  }

  function startRoomPresence(roomId) {
    const id = String(roomId || "").trim();
    if (!id) return;
    presenceRoomId = id;
    if (presenceTimer) clearInterval(presenceTimer);
    touchPresence(id);
    presenceTimer = setInterval(() => touchPresence(id), 30 * 1000);
    if (!presenceBound && global.document) {
      presenceBound = true;
      const onHide = () => {
        if (!presenceRoomId) return;
        touchPresence(presenceRoomId, true);
      };
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") onHide();
        else if (presenceRoomId) touchPresence(presenceRoomId);
      });
      window.addEventListener("pagehide", onHide);
    }
  }

  function bindRoomCard(card) {
    if (!card || card.dataset.rsBound === "1") return;
    card.dataset.rsBound = "1";
    card.addEventListener("click", event => {
      if (isPopoutCanvasCard(card)) return;
      if (event.target.closest("button, a, input, textarea, select, label")) return;
      openSessionPopout({kind: "room", card});
    });
    const toast = card.querySelector("[data-rs-toast]");
    const showToast = message => {
      if (!toast) return;
      toast.hidden = false;
      toast.textContent = message;
    };
    const roomIdOf = () => card.getAttribute("data-rs-room") || "";
    const call = async (name, payload) => {
      const fn = functionsCallable(name);
      if (!fn) throw new Error("offline");
      return (await fn(payload))?.data || {};
    };
    const panel = card.querySelector("[data-rs-panel-body]");
    const fillFriends = async () => {
      const host = panel?.querySelector("[data-rs-friend-list]");
      if (!host) return;
      try {
        const data = await call("listBotDeeRoomFriends", {roomId: roomIdOf()});
        const friends = Array.isArray(data.friends) ? data.friends : [];
        if (!friends.length) {
          host.textContent = t("botdee.room.noFriends", "No Mingl friends to invite yet.");
          return;
        }
        if (data.roomFull) {
          showToast(t("botdee.room.joinFull", "This BOT DEE session is full (host plus 7 guests)."));
        }
        const pending = new Set([
          ...(Array.isArray(data.pendingUids) ? data.pendingUids : []),
          ...loadLocalInvited(roomIdOf())
        ].map(String));
        friends.forEach(row => {
          if (pending.has(String(row.uid || "")) && row.inviteState === "invite") {
            row.inviteState = "invited";
          }
        });
        const invitedAck = friends.some(row => row.inviteState === "invited")
          ? `<p class="botdee-sv-room-ack" data-rs-invite-ack="1">${esc(t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now."))}</p>`
          : "";
        host.innerHTML = invitedAck + friends.map(row => friendChipHtml(row, !!data.roomFull)).join("");
        host.querySelectorAll("[data-rs-invite-state], [data-rs-invite-uid]").forEach(btn => {
          btn.addEventListener("click", async event => {
            event.preventDefault();
            event.stopPropagation();
            const roomId = roomIdOf();
            const uid = btn.getAttribute("data-rs-invite-uid") || "";
            const state = btn.getAttribute("data-rs-invite-state") || "invite";
            if (state === "self") {
              showInviteAck(host, t("botdee.room.self", "That's you — you're already in this BOT DEE session."), "ok");
              showToast(t("botdee.room.self", "That's you — you're already in this BOT DEE session."));
              return;
            }
            if (state === "already_member") {
              showInviteAck(host, t("botdee.room.alreadyMember", "That Mingl friend is already in this BOT DEE session."), "ok");
              showToast(t("botdee.room.alreadyMember", "That Mingl friend is already in this BOT DEE session."));
              return;
            }
            if (state === "invited") {
              const ack = t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now.");
              showInviteAck(host, ack, "ok");
              showToast(ack);
              return;
            }
            if (state === "full") {
              showInviteAck(host, t("botdee.room.joinFull", "This BOT DEE session is full (host plus 7 guests)."), "error");
              showToast(t("botdee.room.joinFull", "This BOT DEE session is full (host plus 7 guests)."));
              return;
            }
            if (!roomId) {
              showInviteAck(host, t("botdee.room.confirmFirst", "Confirm the session first, then invite Mingl friends."), "error");
              showToast(t("botdee.room.confirmFirst", "Confirm the session first, then invite Mingl friends."));
              return;
            }
            if (!uid) {
              showInviteAck(host, t("botdee.room.inviteFailed", "Could not send that invite."), "error");
              showToast(t("botdee.room.inviteFailed", "Could not send that invite."));
              return;
            }
            rememberLocalInvited(roomId, uid);
            markChipInvited(btn, true);
            showInviteAck(host, t("botdee.room.sendingInvite", "Sending…"), "ok");
            try {
              const sent = await call("createBotDeeRoomInvite", {roomId, targetUid: uid});
              markChipInvited(btn, false);
              const ack = t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now.");
              showInviteAck(host, ack, "ok");
              showToast(ack);
              bindComposerToRoom(roomId);
              if (sent && sent.alreadySent) {
                showInviteAck(host, ack, "ok");
              }
            } catch (error) {
              if (inviteAlreadyAcked(error)) {
                markChipInvited(btn, false);
                const ack = t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now.");
                showInviteAck(host, ack, "ok");
                showToast(ack);
                bindComposerToRoom(roomId);
                return;
              }
              forgetLocalInvited(roomId, uid);
              restoreChipInvite(btn);
              const copy = inviteErrorCopy(error);
              showInviteAck(host, copy, "error");
              showToast(copy);
            }
          });
        });
      } catch (error) {
        host.textContent = inviteErrorCopy(error);
      }
    };
    const fillMembers = async () => {
      const host = panel?.querySelector("[data-rs-members-list]");
      const roomId = roomIdOf();
      if (!host || !roomId) return;
      try {
        const data = await call("getBotDeeRoom", {roomId});
        const members = Array.isArray(data.members) ? data.members : [];
        const hostUid = data.room?.hostUid || "";
        const viewerIsHost = data.viewerIsHost === true;
        host.innerHTML = members.map(row => {
          const role = row.uid === hostUid ? t("botdee.room.host", "host") : t("botdee.room.guest", "guest");
          const kick = viewerIsHost && row.uid && row.uid !== hostUid
            ? ` <button type="button" class="botdee-sv-room-btn botdee-sv-room-danger" data-rs-kick-uid="${esc(row.uid)}">${esc(t("botdee.room.removeGuest", "Remove"))}</button>`
            : "";
          return `<div>${esc(row.displayName || row.handle || row.uid)} · ${esc(role)}${kick}</div>`;
        }).join("");
        host.querySelectorAll("[data-rs-kick-uid]").forEach(btn => {
          btn.addEventListener("click", async event => {
            event.preventDefault();
            try {
              await call("kickBotDeeRoomMember", {roomId, targetUid: btn.getAttribute("data-rs-kick-uid")});
              showToast(t("botdee.room.kicked", "Guest removed from this session."));
              fillMembers();
            } catch (error) {
              showToast(error?.message || t("botdee.room.kickFailed", "Could not remove that guest."));
            }
          });
        });
      } catch (_) {
        host.textContent = t("botdee.room.membersLive", "Members of this BOT DEE session. Display names only — no emails.");
      }
    };
    const bindTabActions = () => {
      panel?.querySelector("[data-rs-tab-optin]")?.addEventListener("click", async event => {
        event.preventDefault();
        try {
          await call("optInBotDeeRoomTab", {roomId: roomIdOf()});
          showToast(t("botdee.room.tabOptedIn", "You opted in. Lines can attach to you now. Still no charge until you pay."));
        } catch (error) {
          showToast(error?.message || t("botdee.room.tabFailed", "Could not update the shared tab."));
        }
      });
      panel?.querySelector("[data-rs-tab-add]")?.addEventListener("click", async event => {
        event.preventDefault();
        const item = panel.querySelector("[data-rs-tab-item]")?.value || "Tab item";
        const dollars = Number(panel.querySelector("[data-rs-tab-amount]")?.value || 0);
        try {
          await call("addBotDeeRoomTabLine", {roomId: roomIdOf(), item, amountCents: Math.round(dollars * 100)});
          showToast(t("botdee.room.lineAdded", "Line added as proposed. Accept it before checkout."));
        } catch (error) {
          showToast(error?.message || t("botdee.room.tabFailed", "Could not update the shared tab."));
        }
      });
      const closeTab = async mode => {
        try {
          const plan = await call("closeBotDeeRoomTab", {roomId: roomIdOf(), mode});
          const checkout = functionsCallable("createFloqrCheckoutSession");
          if (!checkout) throw new Error("offline");
          const paid = await checkout({
            orderType: "botDeeRoomTab",
            payload: plan.payload || plan
          });
          const url = paid?.data?.url || paid?.data?.checkoutUrl;
          if (url) location.href = url;
          else showToast(t("botdee.room.checkoutReady", "Checkout is ready on your account only."));
        } catch (error) {
          showToast(error?.message || t("botdee.room.tabFailed", "Could not update the shared tab."));
        }
      };
      panel?.querySelector("[data-rs-tab-close-one]")?.addEventListener("click", event => {
        event.preventDefault();
        closeTab("one_payer");
      });
      panel?.querySelector("[data-rs-tab-close-split]")?.addEventListener("click", event => {
        event.preventDefault();
        closeTab("split");
      });
    };
    card.querySelectorAll("[data-rs-panel]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        if (!panel) return;
        const name = btn.getAttribute("data-rs-panel");
        const html = roomPanelCopy(name);
        const open = panel.getAttribute("data-open") === name;
        panel.hidden = open;
        panel.setAttribute("data-open", open ? "" : name);
        panel.innerHTML = open ? "" : html;
        if (!open && name === "invite") fillFriends();
        if (!open && name === "members") fillMembers();
        if (!open && name === "tab") bindTabActions();
      });
    });
    const stampRoom = room => {
      if (!room || !room.roomId) return;
      card.setAttribute("data-rs-room", room.roomId);
      card.setAttribute("data-rs-status", room.status || "");
      card.setAttribute("data-rs-active", "1");
      try { global.__floqrActiveBotDeeRoomId = room.roomId; } catch (_) {}
      const inviteBtn = card.querySelector("[data-rs-panel='invite']");
      const endBtn = card.querySelector("[data-rs-end]");
      if (inviteBtn) inviteBtn.disabled = false;
      if (endBtn) endBtn.disabled = false;
    };
    const joinNow = async () => {
      try {
        const data = await call("startBotDeeRoom", {
          roomId: roomIdOf(),
          conversationId: roomConversationId(),
          title: card.getAttribute("data-rs-title") || "BOT DEE group session",
          authorizedTitle: card.getAttribute("data-rs-title") || "",
          authorizedDescription: card.getAttribute("data-rs-desc") || ""
        });
        stampRoom(data.room);
        startRoomPresence(data.room?.roomId);
        await bindComposerToRoom(data.room?.roomId, "", true);
        card.querySelector("[data-rs-confirm-row]")?.setAttribute("hidden", "");
        showToast(t("botdee.room.confirmedLive", "BOT DEE session is open. Invite Mingl friends, then type in this BOT DEE room. Joining does not charge anyone."));
      } catch (error) {
        showToast(error?.message || t("botdee.rs.joinFailed", "That BOT DEE invite isn't available. Ask your Mingl friend to send a new one."));
      }
    };
    const saveSchedule = async currentMs => {
      const picked = await askScheduleTime(currentMs);
      if (!picked) return;
      try {
        const roomId = roomIdOf();
        const name = roomId ? "rescheduleBotDeeRoom" : "scheduleBotDeeRoom";
        const data = await call(name, {
          roomId,
          conversationId: roomConversationId(),
          title: card.getAttribute("data-rs-title") || "BOT DEE group session",
          authorizedTitle: card.getAttribute("data-rs-title") || "",
          authorizedDescription: card.getAttribute("data-rs-desc") || "",
          scheduledStartMs: picked.scheduledStartMs,
          scheduledTimeZone: picked.scheduledTimeZone
        });
        stampRoom(data.room);
        await bindComposerToRoom(data.room?.roomId, "", true);
        const label = formatScheduleLabel(data.room?.scheduledStartMs, data.room?.scheduledTimeZone);
        let note = card.querySelector("[data-rs-schedule-label]");
        if (!note) {
          note = document.createElement("p");
          note.className = "botdee-sv-room-note";
          note.setAttribute("data-rs-schedule-label", "");
          card.querySelector("[data-rs-confirm-row]")?.before(note);
        }
        note.textContent = `📅 ${label}`;
        showToast(t("botdee.rs.scheduleSaved", "Scheduled. Search SMARTnotification is on for you and invited Mingl friends."));
        card.querySelector("[data-rs-set-schedule]")?.setAttribute("hidden", "");
      } catch (error) {
        showToast(error?.message || t("botdee.rs.schedulePast", "Pick a future time for the BOT DEE room."));
      }
    };
    card.querySelector("[data-rs-confirm]")?.addEventListener("click", event => {
      event.preventDefault();
      const share = card.getAttribute("data-rs-mode") === "share_preview";
      if (share) {
        showToast(t("botdee.rs.shareNotPublished", "Nothing was published. Selected facts stay in this preview. Shared tab charges stay off."));
        card.querySelector("[data-rs-confirm-row]")?.setAttribute("hidden", "");
        return;
      }
      if (card.querySelector("[data-rs-join-now]") && event.currentTarget.hasAttribute("data-rs-join-now")) {
        joinNow();
        return;
      }
      if (event.currentTarget.hasAttribute("data-rs-join-now")) joinNow();
    });
    const joinBtn = card.querySelector("[data-rs-join-now]");
    if (joinBtn && !joinBtn.hasAttribute("data-rs-confirm")) {
      joinBtn.addEventListener("click", event => {
        event.preventDefault();
        joinNow();
      });
    }
    card.querySelector("[data-rs-set-schedule]")?.addEventListener("click", event => {
      event.preventDefault();
      saveSchedule();
    });
    card.querySelector("[data-rs-change-schedule]")?.addEventListener("click", event => {
      event.preventDefault();
      saveSchedule();
    });
    card.querySelector("[data-rs-rsvp-accept]")?.addEventListener("click", async event => {
      event.preventDefault();
      try {
        await call("rsvpBotDeeRoomInvite", {roomId: roomIdOf(), rsvp: "accepted"});
        await bindComposerToRoom(roomIdOf(), "", true);
        showToast(t("botdee.rs.rsvpPending", "You're in. Join Now is available when the room is live."));
      } catch (error) {
        showToast(error?.message || t("botdee.rs.joinFailed", "That BOT DEE invite isn't available. Ask your Mingl friend to send a new one."));
      }
    });
    card.querySelector("[data-rs-decline]")?.addEventListener("click", event => {
      event.preventDefault();
      rememberRoomDecline(card.getAttribute("data-rs-decline"));
      if (roomIdOf() && card.getAttribute("data-rs-host") !== "1") {
        call("rsvpBotDeeRoomInvite", {roomId: roomIdOf(), rsvp: "declined"}).catch(() => {});
      }
      showToast(t("botdee.rs.declined", "OK — I won’t keep offering Room SMARTview for this."));
      card.querySelector("[data-rs-confirm-row]")?.setAttribute("hidden", "");
    });
    card.querySelector("[data-rs-end]")?.addEventListener("click", async event => {
      event.preventDefault();
      const roomId = roomIdOf();
      if (!roomId) return;
      try {
        await call("endBotDeeRoom", {roomId});
        stopRoomPresence();
        showToast(t("botdee.rs.endedLive", "This Room SMARTview is closed. Private BOT DEE chat continues here."));
        if (global.FLOQRBotDeeChat?.sendMessage) global.FLOQRBotDeeChat.sendMessage("leave the room");
      } catch (error) {
        showToast(error?.message || t("botdee.rs.endNeedsHost", "Only the host can end this Room SMARTview. Say leave the room to leave without closing it."));
      }
    });
    if (roomIdOf()) {
      try { global.__floqrActiveBotDeeRoomId = roomIdOf(); } catch (_) {}
    }
    if (card.getAttribute("data-rs-status") === "open" && roomIdOf()) {
      startRoomPresence(roomIdOf());
      bindComposerToRoom(roomIdOf());
    }
    bindCollabActions(card, {call, showToast, roomIdOf});
    const hydrateCollab = async () => {
      const roomId = roomIdOf();
      if (!roomId) return;
      try {
        const data = await call("getBotDeeRoom", {roomId});
        if (data?.collab) applyCollabToCard(card, data.collab, roomId, {call, showToast, roomIdOf});
      } catch (_) {}
    };
    hydrateCollab();
    const db = global.firebase?.firestore?.();
    if (db && roomIdOf() && !card._rsCollabUnsub) {
      try {
        card._rsCollabUnsub = db.collection("botDeeRooms").doc(roomIdOf()).onSnapshot(() => { hydrateCollab(); });
      } catch (_) {}
    }
  }

  function isVipPayload(payload) {
    return !!(payload && typeof payload === "object" && payload.kind === "botDeeVip");
  }

  /* s3.4.013: card selections (night, area, table, party) are quiet — no value-only bubbles in the chat.
     BOT DEE posts one key/value summary when night, table and party are all set. */
  function vipChip(prompt, selected, label, extraClass) {
    const cls = extraClass ? ` ${extraClass}` : "";
    return `<button type="button" class="botdee-sv-tag botdee-vip-chip${selected ? " is-on" : ""}${cls}" data-vip-prompt="${esc(prompt)}" data-vip-quiet="1">${esc(label || prompt)}</button>`;
  }

  /** Night, table and party are all chosen — Hold it can run. */
  function vipSelectionReady(view) {
    const v = view && typeof view === "object" ? view : {};
    const nights = Array.isArray(v.nights) ? v.nights : [];
    const night = String(v.night || (nights.find(row => row && row.selected) || {}).prompt || "").trim();
    const table = String(v.sectionId || v.sectionLabel || "").trim();
    const party = Math.floor(Number(v.partySize) || 0);
    return !!(night && table && party > 0);
  }

  function vipNightLabel(view) {
    const v = view && typeof view === "object" ? view : {};
    const nights = Array.isArray(v.nights) ? v.nights : [];
    const row = nights.find(item => item && (item.selected || (v.night && (item.iso === v.night || item.night === v.night))));
    return String((row && (row.label || row.prompt)) || v.night || "").trim();
  }

  /** "Night: Sat, Dec 12 · Table: B1 · Party: 4" — the one line BOT DEE posts for the patron's choices. */
  function vipSelectionSummary(view) {
    if (!vipSelectionReady(view)) return null;
    const v = view;
    const venue = String(v.venueName || "").replace(/temp-democlub-1/i, "Aurelia").trim();
    const parts = [
      `${t("botdee.vip.night", "Night")}: ${vipNightLabel(v)}`,
      `${t("botdee.vip.section", "Table")}: ${String(v.sectionLabel || v.sectionId)}`,
      `${t("botdee.vip.party", "Party")}: ${Math.floor(Number(v.partySize))}`
    ];
    if (venue) parts.unshift(`${t("botdee.vip.passVenue", "Venue")}: ${venue}`);
    return {
      key: [v.clubLocationId || venue, v.night || vipNightLabel(v), v.sectionId || v.sectionLabel, Math.floor(Number(v.partySize))].join("|"),
      text: parts.join(" · ")
    };
  }

  /* Floor map scope on the card: the selected section (default) or the whole floor with the table marked. */
  let vipMapScope = "section";
  const vipPlanCache = new Map();

  /** Live maps change when the venue admin turns one on again, so their copy is kept for a minute only. */
  const vipPlanCachedAt = new Map();
  function cachedVipPlan(planFile) {
    if (!planFile || !vipPlanCache.has(planFile)) return null;
    if (planFile.startsWith("live:") && Date.now() - (vipPlanCachedAt.get(planFile) || 0) > 60000) {
      vipPlanCache.delete(planFile);
      return null;
    }
    return vipPlanCache.get(planFile);
  }
  function rememberVipPlan(planFile, plan) {
    vipPlanCache.set(planFile, plan);
    vipPlanCachedAt.set(planFile, Date.now());
  }

  function cachedFullMap(view) {
    const planFile = vipPlanFileForView(view);
    const plan = cachedVipPlan(planFile);
    if (!plan) return view?.mapFull || null;
    return mapLiteFromPlan(plan, view, {full: true, planFile}) || view?.mapFull || null;
  }

  function loadVipPlan(view) {
    const planFile = vipPlanFileForView(view);
    if (!planFile) return Promise.resolve(null);
    const cached = cachedVipPlan(planFile);
    if (cached) return Promise.resolve(cached);
    return fetchVipPlanJson(planFile)
      .then(plan => {
        if (plan) rememberVipPlan(planFile, plan);
        return plan;
      })
      .catch(() => null);
  }

  function vipScopeHtml(scope) {
    const btn = (id, label) => `<button type="button" class="botdee-sv-tag botdee-vip-chip botdee-vip-scope-btn${scope === id ? " is-on" : ""}" role="tab" aria-selected="${scope === id ? "true" : "false"}" data-vip-scope="${id}">${esc(label)}</button>`;
    return `<div class="botdee-vip-scope" role="tablist" aria-label="${esc(t("botdee.vip.mapScope", "Floor map"))}">${
      btn("section", t("botdee.vip.scopeSection", "Section"))}${btn("full", t("botdee.vip.scopeFull", "Full floor plan"))}</div>`;
  }

  function vipSeatClass(table) {
    const status = String(table?.status || "available");
    if (table?.selected) return " is-on";
    if (status === "booked") return " is-booked";
    if (status === "held") return " is-held";
    if (status === "closed") return " is-closed";
    return "";
  }

  const VIP_PLAN_BY_CLUB = Object.freeze({
    "temp-democlub-1": "aurelia.json",
    "decades-washington-dc": "decades.json",
    "lima-twist-washington-dc": "lima-twist.json",
    "shoko-barcelona-spain": "shoko-barcelona.json"
  });

  function vipPlanFileForClub(id) {
    const key = String(id || "").trim();
    if (VIP_PLAN_BY_CLUB[key]) return VIP_PLAN_BY_CLUB[key];
    if (/aurelia/i.test(key)) return "aurelia.json";
    return "";
  }

  /** The card's plan: a venue admin's live Spatial Studio map ("live:<clubId>", s3.4.052) wins over the static file. */
  function vipPlanFileForView(view) {
    const own = String(view?.planFile || view?.map?.planFile || "").trim();
    if (own.startsWith("live:")) return own;
    return vipPlanFileForClub(view?.clubLocationId || view?.venueName) || own;
  }

  /** Static plans come from ./vip-plans; live maps come from FloqR (getVipLivePlan), drawing as a data URL. */
  function fetchVipPlanJson(planFile) {
    const file = String(planFile || "");
    if (file.startsWith("live:")) {
      const call = functionsCallable("getVipLivePlan");
      if (!call) return Promise.resolve(null);
      return call({clubLocationId: file.slice(5)}).then(res => res?.data?.plan || null).catch(() => null);
    }
    if (typeof fetch !== "function") return Promise.resolve(null);
    return fetch(`./vip-plans/${file}`, {cache: "no-store"})
      .then(res => res.ok ? res.json() : null)
      .catch(() => null);
  }

  function vipShortAreaName(name) {
    return String(name || "").replace(/^Area\s+[A-Z]\s*[·•-]\s*/i, "").trim();
  }

  function vipSectionRect(row) {
    if (!row) return null;
    if (row.rect && Number.isFinite(Number(row.rect.w))) {
      return {
        x: Number(row.rect.x) || 0,
        y: Number(row.rect.y) || 0,
        w: Number(row.rect.w) || 0,
        h: Number(row.rect.h) || 0
      };
    }
    const box = Array.isArray(row.pixelBox) ? row.pixelBox : null;
    if (box && box.length === 4) {
      const w = Number(box[2]) - Number(box[0]) + 1;
      const h = Number(box[3]) - Number(box[1]) + 1;
      const imgW = Number(row._w) || 1;
      const imgH = Number(row._h) || 1;
      return {x: Number(box[0]) / imgW, y: Number(box[1]) / imgH, w: w / imgW, h: h / imgH};
    }
    const c = row.circle;
    if (c && Number.isFinite(Number(c.cx))) {
      const rx = Number(c.rx || c.r) || 0;
      const ry = Number(c.ry || c.r) || rx;
      return {x: Number(c.cx) - rx, y: Number(c.cy) - ry, w: rx * 2, h: ry * 2};
    }
    return null;
  }

  /** Static plans name an image beside them; a live map carries its drawing as a data URL (quotes and
      brackets escaped so it stays inside CSS url('…')). */
  function vipPlanImageUrl(file) {
    const src = String(file || "");
    if (!src) return "";
    if (src.startsWith("data:image/svg+xml")) return src.replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29");
    return `./${src}`;
  }

  function mapLiteFromPlan(plan, view, opts = {}) {
    if (!plan || typeof plan !== "object") return null;
    const full = !!(opts && opts.full);
    const file = String(plan.image?.file || "").replace(/^\.\//, "");
    const areas = (Array.isArray(plan.areas) ? plan.areas : []).map(area => ({
      id: String(area.id || "").trim(),
      name: vipShortAreaName(area.name || area.defaultName || area.label),
      prompt: vipShortAreaName(area.name || area.defaultName || area.label),
      bounds: area.viewBox || area.bounds || area.rect || null
    })).filter(area => area.id && area.name);
    const sectionId = String(view?.sectionId || "").trim();
    const sectionQuery = String(view?.sectionQuery || "").trim().toLowerCase();
    let selected = null;
    if (!full) {
      if (sectionId) {
        selected = (plan.areas || []).find(area => (area.sectionIds || []).includes(sectionId)) || null;
      }
      if (!selected && sectionQuery) {
        selected = (plan.areas || []).find(area => {
          const hay = `${area.id} ${area.name} ${area.defaultName || ""} ${vipShortAreaName(area.name)}`.toLowerCase();
          return hay.includes(sectionQuery) || sectionQuery.includes(vipShortAreaName(area.name).toLowerCase());
        }) || null;
      }
    }
    const viewBox = selected
      ? (selected.viewBox || selected.bounds || selected.rect || {x: 0, y: 0, w: 1, h: 1})
      : {x: 0, y: 0, w: 1, h: 1};
    const ids = new Set(selected?.sectionIds || []);
    const tables = (Array.isArray(plan.sections) ? plan.sections : [])
      .filter(row => row && row.bookable !== false && (full || !selected || ids.has(row.id)))
      .map(row => {
        const rect = vipSectionRect(row);
        if (!rect || rect.w <= 0 || rect.h <= 0) return null;
        return {
          id: String(row.id || "").trim(),
          label: String(row.label || row.id || "").trim(),
          prompt: String(row.label || row.id || "").trim(),
          selected: row.id === sectionId,
          maxCapacity: Math.max(0, Math.floor(Number(row.maxCapacity) || 0)),
          status: "available",
          rect
        };
      })
      .filter(Boolean);
    return {
      planFile: String(opts.planFile || "").trim(),
      imageUrl: vipPlanImageUrl(file),
      selectedAreaId: String(selected?.id || "").trim(),
      selectedAreaName: selected ? vipShortAreaName(selected.name || selected.defaultName) : "",
      viewBox,
      areas,
      tables: (full || selected) ? tables : []
    };
  }

  function hydrateVipMap(view) {
    const live = view && typeof view === "object" ? view : {};
    if (live.map && live.map.imageUrl) return Promise.resolve(live);
    const planFile = vipPlanFileForView(live);
    if (!planFile) return Promise.resolve(live);
    return fetchVipPlanJson(planFile)
      .then(plan => {
        if (!plan) return live;
        if (planFile.startsWith("live:")) rememberVipPlan(planFile, plan);
        const map = mapLiteFromPlan(plan, live, {planFile});
        const mapFull = mapLiteFromPlan(plan, live, {full: true, planFile});
        if (!map || !map.imageUrl) return live;
        return {...live, map, mapFull: mapFull || map, planFile};
      })
      .catch(() => live);
  }

  function vipMapHtml(map, {interactive} = {interactive: true}) {
    if (!map || typeof map !== "object" || !map.imageUrl) return "";
    const vb = map.viewBox && typeof map.viewBox === "object" ? map.viewBox : {x: 0, y: 0, w: 1, h: 1};
    const vw = Math.max(0.08, Number(vb.w) || 1);
    const vh = Math.max(0.08, Number(vb.h) || 1);
    const sizeX = (1 / vw) * 100;
    const sizeY = (1 / vh) * 100;
    const posX = -(Number(vb.x) || 0) / vw * 100;
    const posY = -(Number(vb.y) || 0) / vh * 100;
    const tables = (Array.isArray(map.tables) ? map.tables : []).map(table => {
      const r = table.rect || {};
      const left = (Number(r.x) || 0) * 100;
      const top = (Number(r.y) || 0) * 100;
      const tw = (Number(r.w) || 0) * 100;
      const th = (Number(r.h) || 0) * 100;
      const status = String(table.status || "available");
      const locked = status === "booked" || status === "closed";
      const promptAttr = interactive && !locked
        ? ` data-vip-prompt="${esc(table.prompt || table.label)}" data-vip-quiet="1"`
        : "";
      const disabled = locked ? " disabled" : "";
      return `<button type="button" class="botdee-vip-seat${vipSeatClass(table)}" style="left:${left}%;top:${top}%;width:${tw}%;height:${th}%"${promptAttr}${disabled} title="${esc(status)}">${esc(table.label)}</button>`;
    }).join("");
    return `<div class="botdee-vip-map" role="group" aria-label="${esc(t("botdee.vip.openMap", "Open VIP reserV map"))}"><div class="botdee-vip-map-stage" style="width:${sizeX}%;height:${sizeY}%;left:${posX}%;top:${posY}%;background-image:url('${esc(map.imageUrl)}')">${tables}</div></div>`;
  }

  const VIP_POPOUT_NAME = "botdeeVipPopout";
  let vipPopoutWin = null;

  function vipPopoutFeatures() {
    const availW = window.screen?.availWidth || window.innerWidth || 980;
    const availH = window.screen?.availHeight || window.innerHeight || 860;
    const w = Math.min(980, Math.max(420, Math.round(availW * 0.72)));
    const h = Math.min(860, Math.max(480, Math.round(availH * 0.82)));
    const left = Math.max(0, Math.round((availW - w) / 2));
    const top = Math.max(0, Math.round((availH - h) / 2));
    return `popup=yes,width=${w},height=${h},left=${left},top=${top}`;
  }

  function storeVipPopoutPayload(payload) {
    try { global.__floqrBotDeeVipPopout = payload; } catch (_) {}
    const raw = JSON.stringify(payload);
    try { sessionStorage.setItem("floqr.botdeeVipPopout", raw); } catch (_) {}
    try { localStorage.setItem("floqr.botdeeVipPopout", raw); } catch (_) {}
  }

  function openVipPopout(kind, view, sourceEl) {
    const payload = {
      kind: String(kind || "map"),
      view: view && typeof view === "object" ? view : {},
      labels: {
        close: t("botdee.photoClose", "Close"),
        map: t("botdee.vip.openMap", "Open VIP reserV map"),
        terms: t("botdee.vip.termsTitle", "VIP reserV Terms"),
        pass: t("botdee.vip.passTitle", "Your VIP reserV pass"),
        pay: t("botdee.vip.pay", "Pay securely"),
        stay: t("botdee.vip.checkoutStay", "Pay in the pop-out. This BOT DEE chat stays open.")
      }
    };
    if (kind === "pay") {
      const url = String(view?.checkoutUrl || "").trim();
      if (!url) return false;
      storeVipPopoutPayload({kind: "paid", view, labels: payload.labels});
      let win = null;
      try { win = window.open(url, VIP_POPOUT_NAME, vipPopoutFeatures()); } catch (_) { win = null; }
      if (!win) {
        global.FLOQRBotDeeChat?.setStatus?.(t("botdee.vip.payPopupBlocked", "Allow pop-up windows to pay. The chat stays behind."));
        return false;
      }
      vipPopoutWin = win;
      try { win.focus(); } catch (_) {}
      return true;
    }
    storeVipPopoutPayload(payload);
    // s3.4.012: the floor map and the door pass open in a × layer over BOT DEE. A pop-up window was
    // blocked or opened behind the chat on phones, so "Open VIP reserV map" looked like it did nothing.
    if (kind === "map" || kind === "pass") {
      openCardPop(kind === "map"
        ? {kind: "vipMap", href: vipMapHref(view)}
        : {kind: "vipPass", view: view && typeof view === "object" ? view : {}}, sourceEl);
      return true;
    }
    let href = "./botdee-vip-popout.html";
    try {
      const url = new URL("botdee-vip-popout.html", location.href);
      if (kind) url.searchParams.set("kind", String(kind));
      const clubId = String(view?.clubLocationId || "").trim();
      const planFile = vipPlanFileForView(view);
      if (clubId) url.searchParams.set("location", clubId);
      if (planFile) url.searchParams.set("plan", planFile.replace(/^.*\//, ""));
      if (view?.night) url.searchParams.set("night", String(view.night));
      if (view?.map?.selectedAreaId) url.searchParams.set("area", String(view.map.selectedAreaId));
      if (view?.sectionId) url.searchParams.set("sel", String(view.sectionId));
      if (view?.guestMode) url.searchParams.set("guest", "1");
      href = url.href;
    } catch (_) {}
    let win = null;
    try { win = window.open(href, VIP_POPOUT_NAME, vipPopoutFeatures()); } catch (_) { win = null; }
    if (!win) {
      global.FLOQRBotDeeChat?.setStatus?.(t("botdee.photoPopoutBlocked", "Allow pop-up windows to enlarge the photo. The chat stays behind."));
      return false;
    }
    vipPopoutWin = win;
    try { win.focus(); } catch (_) {}
    return true;
  }

  /** Same-origin URL of the embedded VIP reserV floor map (botdee-vip-popout.html in a layer). */
  function vipMapHref(view) {
    try {
      const url = new URL("botdee-vip-popout.html", location.href);
      url.searchParams.set("kind", "map");
      url.searchParams.set("embed", "1");
      const clubId = String(view?.clubLocationId || "").trim();
      const planFile = vipPlanFileForView(view);
      if (clubId) url.searchParams.set("location", clubId);
      if (planFile) url.searchParams.set("plan", planFile.replace(/^.*\//, ""));
      if (view?.night) url.searchParams.set("night", String(view.night));
      if (view?.map?.selectedAreaId) url.searchParams.set("area", String(view.map.selectedAreaId));
      if (view?.sectionId) url.searchParams.set("sel", String(view.sectionId));
      if (view?.guestMode) url.searchParams.set("guest", "1");
      return url.href;
    } catch (_) {
      return "./botdee-vip-popout.html?kind=map&embed=1";
    }
  }

  function paintVipMapLayer(body, source) {
    const title = t("botdee.vip.openMap", "Open VIP reserV map");
    body.classList.add("botdee-vip-map-layer");
    body.innerHTML = `<iframe class="botdee-vip-map-frame" src="${esc(source.href || "")}" title="${esc(title)}" loading="eager"></iframe>`;
  }

  /** Find this patron's reservation for the docked VIP view (paid return carries an order id, not the reservation). */
  /** Pick the patron's own live reservation for this card. A hinted id (which may be a checkout
      order id after the Stripe return) only counts when it is one of the patron's reservations;
      otherwise venue + night + table must match. Never falls back to an unrelated reservation. */
  function pickVipReservation(rows, view, hintId) {
    const live = (Array.isArray(rows) ? rows : []).filter(row => row && ["confirmed", "checkedIn"].includes(row.status));
    const hint = String(hintId || "").trim();
    if (hint) {
      const exact = live.find(row => row.reservationId === hint);
      if (exact) return exact.reservationId;
    }
    const v = view && typeof view === "object" ? view : {};
    if (!v.clubLocationId) return live.length === 1 ? live[0].reservationId || "" : "";
    const same = live.filter(row => row.clubLocationId === v.clubLocationId
      && (!v.night || row.night === v.night)
      && (!v.sectionId || row.sectionId === v.sectionId));
    same.sort((a, b) => (b.confirmedAtMs || 0) - (a.confirmedAtMs || 0));
    return same[0]?.reservationId || "";
  }

  async function findVipReservationId(view) {
    const fn = functionsCallable("getMyVipReservations");
    if (!fn) return "";
    const rows = ((await fn({}))?.data?.reservations) || [];
    return pickVipReservation(rows, view, view?.reservationId);
  }

  /** s3.4.012: the door pass in a layer — venue, table, night, party and a QR code (was text only). */
  async function paintVipPassLayer(body, source) {
    const view = source.view && typeof source.view === "object" ? source.view : (lastVipView || {});
    const venue = String(view.venueName || view.clubName || "").replace(/temp-democlub-1/i, "Aurelia").trim();
    const table = String(view.sectionLabel || view.sectionId || "").trim();
    const party = Math.max(0, Math.floor(Number(view.partySize) || 0));
    const rows = [
      [t("botdee.vip.passVenue", "Venue"), venue],
      [t("botdee.vip.section", "Table"), table],
      [t("botdee.vip.night", "Night"), String(view.night || "")],
      [t("botdee.vip.party", "Party"), party ? String(party) : ""]
    ].filter(row => row[1]);
    body.innerHTML = `<section class="botdee-vip-pass-card" data-vip-pass-card>
        <h2 class="botdee-so-title">${esc(t("botdee.vip.passTitle", "Your VIP reserV pass"))}</h2>
        <p class="botdee-vip-pass-chip" data-vip-pass-chip></p>
        <dl class="botdee-vip-pass-facts">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        <div class="botdee-vip-pass-qr floqr-qr" data-vip-pass-qr aria-label="${esc(t("botdee.vip.passQr", "Door QR code"))}"></div>
        <p class="botdee-vip-pass-note" data-vip-pass-note>${esc(t("botdee.vip.passLoading", "Loading your door QR…"))}</p>
        <p class="botdee-vip-pass-link" data-vip-pass-link hidden></p>
      </section>`;
    const note = body.querySelector("[data-vip-pass-note]");
    const qr = body.querySelector("[data-vip-pass-qr]");
    const link = body.querySelector("[data-vip-pass-link]");
    try {
      const reservationId = await findVipReservationId(view);
      const fn = functionsCallable("getVipReservationPass");
      if (!reservationId || !fn) throw new Error("no-reservation");
      const pass = (await fn({reservationId}))?.data || {};
      if (!body.isConnected) return;
      // s3.4.015: Unused (Green) / Used (SkyBlue) / Revoked (Red) / Expired (Purple).
      const chipHost = body.querySelector("[data-vip-pass-chip]");
      if (chipHost && global.FLOQRPassStatus) chipHost.innerHTML = global.FLOQRPassStatus.chip(pass);
      if (pass.ownerName) {
        const facts = body.querySelector(".botdee-vip-pass-facts");
        if (facts) facts.insertAdjacentHTML("afterbegin", `<div><dt>${esc(t("botdee.vip.passOwner", "Table owner"))}</dt><dd>${esc(pass.ownerName)}</dd></div>`);
      }
      const token = String(pass.passToken || "");
      if (!token) throw new Error("no-token");
      global.FLOQRQr?.render?.(qr, token, {size: 200});
      if (note) note.textContent = t("botdee.vip.passShow", "Show this QR at the door with ID 21+.");
      if (link) {
        link.hidden = false;
        // s3.6.048 (issue 10): sending lives in the Passes Vault (one place, one consent check); the layer links straight to it.
        link.innerHTML = `<a href="./pass.html?t=${encodeURIComponent(token)}" target="_blank" rel="noopener">${esc(t("botdee.vip.passOpenFull", "Open full pass"))}</a> · <a href="./patron-portal.html?tab=passes" target="_blank" rel="noopener" data-vip-pass-send>${esc(t("botdee.vip.passSend", "Send to friends"))}</a>`;
      }
    } catch (error) {
      if (!body.isConnected) return;
      if (qr) qr.hidden = true;
      const dead = /revoked|expired|cancelled and refunded/i.exec(String(error?.message || ""));
      if (dead) {
        const chipHost = body.querySelector("[data-vip-pass-chip]");
        const word = dead[0].toLowerCase();
        const refunded = word === "cancelled and refunded";
        const state = refunded ? "revoked" : word;
        const lifecycle = refunded ? {state, reason: "cancelledRefunded"} : {state};
        if (chipHost && global.FLOQRPassStatus) chipHost.innerHTML = global.FLOQRPassStatus.chip({lifecycle});
        if (note) note.textContent = refunded
          ? t("botdee.vip.passCancelledRefunded", "This table was cancelled and refunded.")
          : state === "revoked"
            ? t("botdee.vip.passRevoked", "This pass was revoked.")
            : t("botdee.vip.passExpired", "This pass has expired.");
        return;
      }
      if (note) {
        note.textContent = t("botdee.vip.passPending",
          "Your QR appears here once the deposit confirms. You can also open it in My Profile → Guest List & reserV.");
      }
    }
  }

  function formatHoldClock(expiresAtMs) {
    const left = Math.max(0, Math.floor(((Number(expiresAtMs) || 0) - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(Math.floor(left % 60)).padStart(2, "0");
    return {text: `${mm}:${ss}`, left};
  }

  let vipHoldClock = 0;

  function stopHoldClock() {
    if (vipHoldClock) {
      clearInterval(vipHoldClock);
      vipHoldClock = 0;
    }
  }

  function startHoldClock(card, expiresAtMs) {
    stopHoldClock();
    const el = card.querySelector("[data-vip-clock]");
    if (!el || !expiresAtMs) return;
    const tick = () => {
      const live = vipPreviewHost()?.querySelector(".botdee-sv-vip") || card;
      if (!live || !live.isConnected) {
        stopHoldClock();
        return;
      }
      const {text: clock, left} = formatHoldClock(expiresAtMs);
      const clockEl = live.querySelector("[data-vip-clock]");
      if (clockEl) clockEl.textContent = t("botdee.vip.holdClock", "Hold {clock}").replace("{clock}", clock);
      if (left <= 0) {
        stopHoldClock();
        const mode = live.getAttribute("data-vip-mode") || "";
        const guest = live.getAttribute("data-guest-mode") === "1";
        if (!guest && (mode === "hold" || mode === "checkout") && global.FLOQRBotDeeChat?.sendMessage) {
          global.FLOQRBotDeeChat.sendMessage("cancel");
        }
      }
    };
    tick();
    vipHoldClock = setInterval(tick, 1000);
  }

  function renderVipCard(payload) {
    const view = payload && typeof payload === "object" ? payload : {};
    const mode = String(view.mode || "draft");
    const map = view.map && typeof view.map === "object" ? view.map : null;
    const nights = Array.isArray(view.nights) ? view.nights : [];
    const areas = Array.isArray(map?.areas) ? map.areas : [];
    const matches = Array.isArray(view.matches) ? view.matches : [];
    const venues = Array.isArray(view.venues) ? view.venues : [];
    const collapsed = !!view.collapsed && !!view.sectionId;
    const tableChips = (matches.length ? matches : (map?.tables || [])).slice(0, 8)
      .map(row => vipChip(row.label || row.prompt || row.id, row.id === view.sectionId || row.selected))
      .join("");
    const nightChips = nights.map(row => {
      const label = row.closed
        ? `${row.label || row.prompt} · ${t("botdee.vip.closedNight", "Closed")}`
        : row.label;
      return vipChip(row.prompt, !!row.selected, label, row.closed ? "is-closed" : "");
    }).join("");
    const areaChips = areas.map(row => vipChip(row.prompt, row.id === map.selectedAreaId, row.name)).join("");
    const venueChips = venues.map(row => vipChip(row.prompt || `at ${row.name}`, row.id === view.clubLocationId, row.name)).join("");
    const venue = String(view.venueName || "").replace(/temp-democlub-1/i, "Aurelia").trim();
    const cap = Math.max(0, Math.floor(Number(view.maxCapacity) || 0));
    const party = Math.max(0, Math.floor(Number(view.partySize) || 0)); // 0 = not said yet, shown as a dash
    const maxParty = cap > 0 ? cap : 40;
    const payUrl = String(view.checkoutUrl || "").trim();
    const guest = view.guestMode === true;
    const needsVote = false; // s3.4.002: host decides, no group vote
    const holdReady = vipSelectionReady(view);
    const cta = guest
      ? ""
      : (payUrl
        ? `<button type="button" class="botdee-sv-action botdee-sv-action-main" data-vip-popout="pay">${esc(t("botdee.vip.pay", "Pay securely"))}</button>`
        : (mode === "hold"
          ? `<button type="button" class="botdee-sv-action botdee-sv-action-main" data-vip-prompt="I agree">${esc(t("botdee.vip.agree", "I agree"))}</button>`
          : (mode === "pass"
            ? `<button type="button" class="botdee-sv-action botdee-sv-action-main" data-vip-popout="pass">${esc(t("botdee.vip.passTitle", "Your VIP reserV pass"))}</button>`
            : `<button type="button" class="botdee-sv-action botdee-sv-action-main" data-vip-prompt="hold it"${needsVote || !holdReady ? " disabled" : ""}>${esc(t("botdee.vip.holdIt", "Hold it"))}</button>`)));
    const voteNote = needsVote
      ? `<p class="botdee-vip-terms">${esc(t("botdee.room.holdNeedsVote", "Need 60% yes from joined members before Hold it"))}</p>`
      : (!guest && !payUrl && (mode === "draft" || mode === "ready") && !holdReady
        ? `<p class="botdee-vip-terms" data-vip-hold-needs>${esc(t("botdee.vip.holdNeeds", "Pick a night, a table and your party size, then Hold it."))}</p>`
        : "");
    const areaNav = map?.selectedAreaId
      ? `${vipChip("all areas", false, t("botdee.vip.allAreas", "All areas"))}${areaChips}`
      : areaChips;
    // s3.6.048 (issue 2): the hold clock belongs to a hold or a checkout only, never to a paid pass.
    const holdClock = view.holdExpiresAtMs && (mode === "hold" || mode === "checkout")
      ? `<p class="botdee-vip-clock" data-vip-clock></p>`
      : "";
    const terms = mode === "hold"
      ? `<p class="botdee-vip-terms">${esc(t("botdee.vip.termsHint", "I agree records VIP Terms and opens Stripe in a pop-out. BOT DEE never takes card numbers."))}</p>`
      : "";
    const needsClub = (Array.isArray(view.needs) ? view.needs : []).includes("club") || !view.clubLocationId;
    const kicker = needsClub
      ? t("botdee.vip.venuesHint", "Tap a club, then a night and table.")
      : t("botdee.vip.mapHint", "Tap a night, then an area, then a table.");
    const collapseClass = collapsed ? " is-collapsed" : "";
    // s3.4.013: with a section on screen, the patron can switch to the whole floor plan (selected table marked).
    const hasSection = !!(map && (map.selectedAreaId || view.sectionId));
    const fullMap = hasSection ? cachedFullMap(view) : null;
    const scope = hasSection && vipMapScope === "full" && fullMap ? "full" : "section";
    const mapBlock = `${hasSection ? vipScopeHtml(scope) : ""}${vipMapHtml(scope === "full" ? fullMap : map, {interactive: !guest})}`;
    const passLine = mode === "pass" || mode === "checkout"
      ? `<p class="botdee-vip-pass">${esc(t("botdee.vip.passReady", "Table {table} at {venue} — show this at the door.").replace("{table}", view.sectionLabel || view.sectionId || "").replace("{venue}", venue))}</p>`
      : "";
    return `<article class="botdee-sv-vip${collapseClass}${guest ? " is-guest" : ""}" data-kind="botDeeVip" data-vip-mode="${esc(mode)}" data-hold-expires="${esc(String(view.holdExpiresAtMs || 0))}" data-rs-room="${esc(view.roomId || "")}" data-guest-mode="${guest ? "1" : "0"}">
      <h2 class="botdee-so-title">${esc(t("botdee.vip.title", "VIP reserV"))}</h2>
      <p class="botdee-so-sub">${esc(venue || t("botdee.vip.hint", "Hold a table from this chat. Joining a room is not a payment."))}</p>
      <p class="botdee-vip-kicker">${esc(kicker)}</p>
      ${needsClub ? `<div class="botdee-vip-rail" aria-label="${esc(t("botdee.vip.chooseVenue", "Choose a venue"))}">${venueChips}</div>` : ""}
      <div class="botdee-vip-rail" aria-label="${esc(t("botdee.vip.night", "Night"))}">${nightChips || vipChip("tonight", false, t("botdee.vip.tonight", "Tonight"))}</div>
      ${needsClub ? "" : `<div class="botdee-vip-expand">${collapsed ? "" : `<div class="botdee-vip-rail" aria-label="${esc(t("botdee.vip.pickArea", "Area"))}">${areaNav}</div>${mapBlock}`}</div>`}
      <div class="botdee-so-row"><span>${esc(t("botdee.vip.section", "Table"))}</span><strong>${esc(view.sectionLabel || view.sectionId || (map?.selectedAreaName || "—"))}</strong></div>
      ${collapsed || needsClub ? "" : `<div class="botdee-sv-tags">${tableChips}</div>`}
      <div class="botdee-vip-party">
        <span>${esc(t("botdee.vip.party", "Party"))}</span>
        ${guest ? "" : `<button type="button" class="botdee-vip-step" data-vip-prompt="${Math.max(1, party - 1)} guests" data-vip-quiet="1" aria-label="-"${party > 1 ? "" : " disabled"}>−</button>`}
        <strong>${party ? esc(String(party)) : "—"}${cap ? ` <span class="botdee-vip-cap">${esc(t("botdee.vip.partyMax", "Max {n}").replace("{n}", String(cap)))}</span>` : ""}</strong>
        ${guest ? "" : `<button type="button" class="botdee-vip-step" data-vip-prompt="${Math.min(maxParty, party + 1)} guests" data-vip-quiet="1" aria-label="+">+</button>`}
      </div>
      ${holdClock}
      ${terms}
      ${voteNote}
      ${passLine}
      ${view.collab ? renderCollabStrip(view) : ""}
      <div class="botdee-sv-people-actions">
        ${cta}
        ${!guest && (mode === "hold" || mode === "checkout") ? `<button type="button" class="botdee-sv-action" data-vip-prompt="cancel">${esc(t("botdee.vip.cancelHold", "Cancel hold"))}</button>` : ""}
        ${!guest && mode === "hold" ? `<button type="button" class="botdee-sv-action" data-vip-popout="terms">${esc(t("botdee.vip.termsOpen", "Read Terms"))}</button>` : ""}
        ${!guest && collapsed ? `<button type="button" class="botdee-sv-action" data-vip-prompt="change table">${esc(t("botdee.vip.changeTable", "Change table"))}</button>` : ""}
        <button type="button" class="botdee-sv-action" data-vip-popout="map">${esc(t("botdee.vip.openMap", "Open VIP reserV map"))}</button>
      </div>
    </article>`;
  }

  function vipCollabBinders(card, view) {
    return {
      call: async (name, payload) => {
        const fn = functionsCallable(name);
        if (!fn) throw new Error("offline");
        return (await fn(payload))?.data || {};
      },
      showToast: message => {
        const note = card.querySelector(".botdee-vip-terms, .botdee-so-sub");
        if (note) note.textContent = message;
      },
      roomIdOf: () => card.getAttribute("data-rs-room") || view?.roomId || ""
    };
  }

  function applyCollabToVipCard(card, collab, roomId) {
    if (!card || !collab || !card.isConnected) return;
    const dock = vipPreviewHost();
    if (!dock || dock.hidden || !dock.contains(card)) return;
    const guest = collab.viewerIsHost !== true;
    const view = {
      ...(card._vipView || lastVipView || {}),
      collab,
      guestMode: guest,
      roomId: roomId || card.getAttribute("data-rs-room") || ""
    };
    const wasGuest = card.getAttribute("data-guest-mode") === "1";
    if (wasGuest !== guest) {
      dockVipPreview(view);
      return;
    }
    const host = card.querySelector("[data-rs-collab]");
    if (host) {
      host.outerHTML = renderCollabStrip({collab, guestMode: guest});
      bindCollabActions(card, vipCollabBinders(card, view));
    }
    const hold = card.querySelector('[data-vip-prompt="hold it"]');
    if (hold) {
      const ready = collab.canCommit === true;
      hold.disabled = guest || !ready || !vipSelectionReady(view);
    }
    card._vipView = view;
    lastVipView = view;
  }

  function stopVipRoomWatch() {
    const el = vipPreviewHost();
    if (!el || !el._rsCollabUnsub) return;
    try { el._rsCollabUnsub(); } catch (_) {}
    el._rsCollabUnsub = null;
    el._rsCollabRoomId = "";
  }

  function watchVipRoom(roomId) {
    const el = vipPreviewHost();
    const id = String(roomId || "").trim();
    if (!el || !id) return;
    if (el._rsCollabRoomId === id && el._rsCollabUnsub) return;
    stopVipRoomWatch();
    el._rsCollabRoomId = id;
    const db = global.firebase?.firestore?.();
    if (!db) return;
    try {
      el._rsCollabUnsub = db.collection("botDeeRooms").doc(id).onSnapshot(() => {
        refreshVipCollab(id);
      });
    } catch (_) {}
  }

  async function refreshVipCollab(roomId) {
    const el = vipPreviewHost();
    const card = el?.querySelector(".botdee-sv-vip");
    if (!card || !roomId) return;
    try {
      const fn = functionsCallable("getBotDeeRoom");
      if (!fn) return;
      const data = (await fn({roomId}))?.data || {};
      const live = vipPreviewHost();
      const liveCard = live?.querySelector(".botdee-sv-vip");
      if (!liveCard || !liveCard.isConnected || live.hidden) return;
      if ((liveCard.getAttribute("data-rs-room") || "") !== String(roomId)) return;
      if (data.collab) applyCollabToVipCard(liveCard, data.collab, roomId);
    } catch (_) {}
  }

  function bindVipCard(card, view) {
    if (!card || card.dataset.vipBound === "1") return;
    card.dataset.vipBound = "1";
    card._vipView = view || {};
    if (card.getAttribute("data-guest-mode") === "1") {
      card.querySelectorAll("[data-vip-prompt]").forEach(btn => { btn.disabled = true; });
    }
    card.querySelectorAll("[data-vip-prompt]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        if (btn.disabled) return;
        const prompt = btn.getAttribute("data-vip-prompt") || "";
        const quiet = btn.getAttribute("data-vip-quiet") === "1";
        if (prompt && global.FLOQRBotDeeChat?.sendMessage) global.FLOQRBotDeeChat.sendMessage(prompt, quiet ? {quiet: true} : undefined);
      });
    });
    card.querySelectorAll("[data-vip-scope]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        const next = btn.getAttribute("data-vip-scope") === "full" ? "full" : "section";
        vipMapScope = next;
        const repaint = () => {
          const host = card.parentElement;
          if (!host || !card.isConnected) return;
          const live = card._vipView || {};
          host.innerHTML = renderVipCard({...live, surface: "dock"});
          bindVipCard(host.querySelector(".botdee-sv-vip"), live);
          host.querySelector(`[data-vip-scope="${next}"]`)?.focus?.();
        };
        if (next === "full" && !cachedFullMap(card._vipView)) loadVipPlan(card._vipView).then(repaint);
        else repaint();
      });
    });
    card.querySelectorAll("[data-vip-popout]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        openVipPopout(btn.getAttribute("data-vip-popout"), card._vipView, btn);
      });
    });
    startHoldClock(card, Number(card.getAttribute("data-hold-expires") || 0));
    bindCollabActions(card, vipCollabBinders(card, view));
    watchVipRoom(card.getAttribute("data-rs-room") || view?.roomId || "");
  }

  function vipPreviewHost() {
    return global.document?.getElementById("botDeeVipPreviewDock") || null;
  }

  let lastVipView = null;

  function isLiveVipPreview(view) {
    if (!isVipPayload(view)) return false;
    const mode = String(view.mode || "draft");
    return mode !== "cancelled";
  }

  /* s3.4.016: the VIP reserV card survives a reload or a paused chat while it is still live:
     a hold lives until its 30-minute hold clock runs out, a pass until the morning after its night,
     a draft for 30 minutes after the last change. Stored per signed-in patron on this device. */
  const VIP_CARD_STORE = "floqr.botdee.vipCard.v1";
  const VIP_DRAFT_TTL_MS = 30 * 60 * 1000;
  let vipCardOwnerUid = "";

  function vipCardExpiresAtMs(view, nowMs) {
    const now = Number(nowMs) || Date.now();
    const v = view && typeof view === "object" ? view : {};
    const mode = String(v.mode || "draft");
    if ((mode === "hold" || mode === "checkout") && Number(v.holdExpiresAtMs) > 0) return Number(v.holdExpiresAtMs);
    if (mode === "pass") {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v.night || ""));
      if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]) + 34 * 3600 * 1000;
    }
    return now + VIP_DRAFT_TTL_MS;
  }

  function vipStore() {
    try { return global.localStorage || null; } catch (_) { return null; }
  }

  function currentUid() {
    try { return String(global.firebase?.auth?.().currentUser?.uid || vipCardOwnerUid || ""); } catch (_) { return vipCardOwnerUid; }
  }

  function saveVipCard(view, nowMs) {
    const store = vipStore();
    const uid = currentUid();
    if (!store || !uid || !isLiveVipPreview(view)) return false;
    const now = Number(nowMs) || Date.now();
    const slim = Object.assign({}, view);
    delete slim.map; // floor maps are re-hydrated from vip-plans
    delete slim.mapFull;
    /* s3.6.041: a paid pass strip lives for PASS_STRIP_MS, then the pass moves to a Search SMARTnotification.
       The time it was first shown is kept so a reload does not start the 30 seconds again. */
    let passSeenAtMs = 0;
    if (String(view.mode || "") === "pass") {
      const prev = readVipRow();
      passSeenAtMs = prev && prev.uid === uid && Number(prev.passSeenAtMs) > 0 && vipPassKey(prev.view) === vipPassKey(view) ? Number(prev.passSeenAtMs) : now;
    }
    try {
      store.setItem(VIP_CARD_STORE, JSON.stringify({
        uid, savedAtMs: now, expiresAtMs: vipCardExpiresAtMs(view, now), view: slim, passSeenAtMs,
        room: lastRsvView && isReservationRoomPayload(lastRsvView) ? lastRsvView : null
      }));
      return true;
    } catch (_) {
      return false;
    }
  }

  const PASS_STRIP_MS = 30 * 1000;

  function vipPassKey(view) {
    const v = view && typeof view === "object" ? view : {};
    return String(v.mode || "") === "pass" ? `${v.reservationId || ""}|${v.clubLocationId || ""}|${v.night || ""}|${v.sectionId || ""}` : "";
  }

  function readVipRow() {
    const store = vipStore();
    if (!store) return null;
    try {
      const row = JSON.parse(store.getItem(VIP_CARD_STORE) || "null");
      return row && typeof row === "object" ? row : null;
    } catch (_) { return null; }
  }

  /** Milliseconds the paid pass strip may still show (0 = it is time for the Search SMARTnotification). */
  function passStripLeftMs(row, nowMs) {
    const seen = Number(row?.passSeenAtMs) || 0;
    return seen > 0 ? Math.max(0, seen + PASS_STRIP_MS - (Number(nowMs) || Date.now())) : PASS_STRIP_MS;
  }

  /** The strip goes; the stored card stays, so Search can show the pass as a SMARTnotification. */
  function retirePassStrip() {
    if (vipDockExpiryTimer) clearTimeout(vipDockExpiryTimer);
    vipDockExpiryTimer = 0;
    stopHoldClock();
    stopVipRoomWatch();
    const el = vipPreviewHost();
    if (!el) return;
    el.hidden = true;
    el.classList.remove("is-open");
    el.innerHTML = "";
    global.document?.body?.classList.remove("botdee-vip-dock-open");
    if (cardPopShowing("vipDock")) closeAllCardPops();
  }

  function forgetVipCard() {
    try { vipStore()?.removeItem(VIP_CARD_STORE); } catch (_) {}
  }

  /** Read the stored card for this patron; drops it once expired or when another patron signs in. */
  function storedVipCard(uid, nowMs) {
    const store = vipStore();
    if (!store) return null;
    let row = null;
    try { row = JSON.parse(store.getItem(VIP_CARD_STORE) || "null"); } catch (_) { row = null; }
    if (!row || typeof row !== "object") return null;
    const now = Number(nowMs) || Date.now();
    if (!uid || row.uid !== uid || !(Number(row.expiresAtMs) > now) || !isLiveVipPreview(row.view)) {
      forgetVipCard();
      return null;
    }
    return row;
  }

  /** Called once BOT DEE knows who is signed in: bring back a live card as the one-line dock link. */
  function restoreVipCard(uid, nowMs) {
    vipCardOwnerUid = String(uid || "");
    const host = vipPreviewHost();
    if (host && !host.hidden) return false;
    const row = storedVipCard(vipCardOwnerUid, nowMs);
    if (!row) return false;
    if (String(row.view?.mode || "") === "pass" && passStripLeftMs(row, nowMs) <= 0) return false;
    if (row.room) rememberRsvView(row.room);
    return dockVipPreview(row.view);
  }

  function clearVipPreviewDock() {
    forgetVipCard();
    if (vipDockExpiryTimer) clearTimeout(vipDockExpiryTimer);
    vipDockExpiryTimer = 0;
    stopHoldClock();
    stopVipRoomWatch();
    const el = vipPreviewHost();
    if (!el) return;
    el.hidden = true;
    el.classList.remove("is-open");
    el.innerHTML = "";
    global.document?.body?.classList.remove("botdee-vip-dock-open");
    if (cardPopShowing("vipDock")) closeAllCardPops();
  }

  /* The dock link knows when its card dies, even when the card itself is not open:
     a hold whose clock ran out is cancelled (same as the card clock), a stale draft or pass is cleared. */
  let vipDockExpiryTimer = 0;

  function armVipDockExpiry(view) {
    if (vipDockExpiryTimer) clearTimeout(vipDockExpiryTimer);
    vipDockExpiryTimer = 0;
    const left = vipCardExpiresAtMs(view) - Date.now();
    if (!(left > 0) || left > 0x7fffffff) return;
    if (String(view.mode || "") === "pass") {
      vipDockExpiryTimer = setTimeout(() => {
        vipDockExpiryTimer = 0;
        if (lastVipView === view) retirePassStrip();
      }, passStripLeftMs(readVipRow()) + 50);
      return;
    }
    vipDockExpiryTimer = setTimeout(() => {
      vipDockExpiryTimer = 0;
      if (lastVipView !== view) return;
      const mode = String(view.mode || "draft");
      if (mode === "hold" || mode === "checkout") {
        if (vipHoldClock) return; // the open card's own clock is already handling it
        if (view.guestMode !== true && global.FLOQRBotDeeChat?.sendMessage) {
          global.FLOQRBotDeeChat.sendMessage("cancel");
          return;
        }
      }
      clearVipPreviewDock();
    }, left + 500);
  }

  function paintVipDock(el, view) {
    lastVipView = view;
    saveVipCard(view);
    armVipDockExpiry(view);
    // Card links: the dock is one line; the live card opens in the × layer (and repaints there while open).
    if (!isCardPopHost(el) && el.closest && !el.closest("[data-session-popout-canvas]")) {
      const status = view.mode === "pass" ? t("botdee.cardLink.vipPass", "Pass ready")
        : (view.mode === "hold" || view.holdId ? t("botdee.cardLink.vipHold", "Table on hold") : "");
      el.innerHTML = dockLinkHtml("VIP reserV", String(view.clubName || view.venueName || view.locationName || "").slice(0, 60), status);
      el.querySelector("[data-dock-link]")?.addEventListener("click", event => {
        event.preventDefault();
        openCardPop({kind: "vipDock"}, event.currentTarget);
      });
      repaintCardPop("vipDock");
      return;
    }
    el.innerHTML = renderVipCard({...view, surface: "dock"});
    bindVipCard(el.querySelector(".botdee-sv-vip"), view);
  }

  function dockVipPreview(view) {
    const el = vipPreviewHost();
    if (!el || !isLiveVipPreview(view)) {
      if (!isLiveVipPreview(view)) clearVipPreviewDock();
      return false;
    }
    if (String(view.mode || "") === "pass") {
      const row = readVipRow();
      if (row && row.uid === currentUid() && vipPassKey(row.view) === vipPassKey(view) && Number(row.passSeenAtMs) > 0 && passStripLeftMs(row) <= 0) return false;
    }
    stopHoldClock();
    el.hidden = false;
    el.classList.add("is-open");
    global.document?.body?.classList.add("botdee-vip-dock-open");
    paintVipDock(el, view);
    if (!view.map?.imageUrl) {
      const stamp = `${view.clubLocationId || ""}|${view.night || ""}|${view.sectionId || ""}`;
      hydrateVipMap(view).then(live => {
        if (!el.isConnected || el.hidden) return;
        const now = lastVipView;
        const same = now && `${now.clubLocationId || ""}|${now.night || ""}|${now.sectionId || ""}` === stamp;
        if (!same || !live.map?.imageUrl) return;
        paintVipDock(el, live);
      });
    }
    return true;
  }

  function applyVipPreviewFromViews(views) {
    const list = Array.isArray(views) ? views : [];
    const rsv = list.find(isReservationRoomPayload);
    if (rsv && rsv.vip && isLiveVipPreview(rsv.vip)) {
      dockVipPreview(rsv.vip);
    }
    const vips = list.filter(isVipPayload);
    const live = vips.find(isLiveVipPreview);
    if (live) {
      dockVipPreview(live);
      return {docked: true, inline: list.filter(row => !isVipPayload(row))};
    }
    if (vips.length) clearVipPreviewDock();
    return {
      docked: false,
      inline: list.filter(row => !isVipPayload(row))
    };
  }

  function bindVipPopoutListener() {
    if (global.__floqrVipPopoutBound || !global.addEventListener) return;
    global.__floqrVipPopoutBound = true;
    global.addEventListener("message", event => {
      if (event.origin !== location.origin) return;
      const data = event.data;
      if (!data || data.source !== "floqr-botdee-vip") return;
      if (data.kind === "close") {
        if (cardPopShowing("vipMap")) closeCardPop();
        return;
      }
      if (data.kind === "prompt" && data.prompt && global.FLOQRBotDeeChat?.sendMessage) {
        if (cardPopShowing("vipMap") && topCardLayer()?.source?.kind === "vipMap") closeCardPop();
        global.FLOQRBotDeeChat.sendMessage(String(data.prompt), {quiet: true});
        return;
      }
      if (data.kind === "paid") {
        const next = {
          ...(lastVipView || {}),
          kind: "botDeeVip",
          mode: "pass",
          checkoutUrl: "",
          reservationId: data.reservationId || data.orderId || ""
        };
        dockVipPreview(next);
        return;
      }
      if (data.kind === "payCancel") {
        dockVipPreview({...(lastVipView || {}), kind: "botDeeVip", mode: "hold", checkoutUrl: ""});
      }
    });
  }

  /* Venue SMARTview (s3.6.061): club showcase. Header (logo, name, catch line), an Hours row, then tabs
     Featured staff / Commute / DJs. A tab with no data is left out, so no card opens on an empty tab. */
  function venueStaffPerPage() {
    const width = Number(global.innerWidth) || 0;
    return width >= 700 ? 8 : 4;
  }

  function venueStaffHtml(staff) {
    const people = (Array.isArray(staff) ? staff : []).filter(row => row && String(row.name || "").trim()).slice(0, 48);
    if (!people.length) return "";
    const per = venueStaffPerPage();
    const pages = [];
    for (let i = 0; i < people.length; i += per) pages.push(people.slice(i, i + per));
    const one = row => {
      const photo = httpsUrl(row.photoUrl);
      const name = String(row.name || "").trim().slice(0, 60);
      const title = String(row.title || "").trim().slice(0, 40);
      const pic = photo
        ? `<img class="botdee-sv-venue-staff-photo" src="${esc(photo)}" alt="" width="56" height="56" loading="lazy"/>`
        : `<span class="botdee-sv-venue-staff-photo is-placeholder" aria-hidden="true">${esc(name.slice(0, 1).toUpperCase())}</span>`;
      return `<li class="botdee-sv-venue-staff">${pic}<span class="botdee-sv-venue-staff-name">${esc(name)}</span>${title ? `<span class="botdee-sv-venue-staff-title">${esc(title)}</span>` : ""}</li>`;
    };
    const lists = pages.map((page, i) =>
      `<ul class="botdee-sv-venue-staff-grid" data-staff-page="${i}" style="--botdee-staff-cols:${per}"${i ? " hidden" : ""}>${page.map(one).join("")}</ul>`
    ).join("");
    const more = pages.length > 1
      ? `<button type="button" class="botdee-sv-venue-staff-more" data-staff-more="1" data-label-more="${esc(t("botdee.venue.staffMore", "Show more staff"))}" data-label-back="${esc(t("botdee.venue.staffBack", "Back to first staff"))}">${esc(t("botdee.venue.staffMore", "Show more staff"))}</button>`
      : "";
    return `<div class="botdee-sv-venue-staff-host" data-staff-pages="${pages.length}">${lists}${more}</div>`;
  }

  function venueCommuteHtml(commute) {
    const c = commute && typeof commute === "object" ? commute : {};
    const bits = [];
    const metro = String(c.metro || "").trim().slice(0, 80);
    if (metro) {
      const walk = Number(c.walkMinutes) > 0
        ? ` · ${t("botdee.venue.walkMin", "{n} min on foot").replace("{n}", String(Math.min(180, Math.round(Number(c.walkMinutes)))))}`
        : "";
      bits.push(`<p class="botdee-sv-venue-line"><b>${esc(t("botdee.venue.metro", "Closest Metro"))}:</b> ${esc(metro)}${esc(walk)}</p>`);
    }
    const addr = String(c.address || "").trim().slice(0, 180);
    if (addr) bits.push(`<p class="botdee-sv-venue-line">${esc(addr)}</p>`);
    const rides = (Array.isArray(c.rides) ? c.rides : []).filter(row => row && row.area && row.range).slice(0, 6);
    if (rides.length) {
      bits.push(`<ul class="botdee-sv-venue-rides">${rides.map(row =>
        `<li><span>${esc(String(row.area).slice(0, 60))}</span><span>${esc(String(row.range).slice(0, 30))}</span></li>`).join("")}</ul>`);
      bits.push(`<p class="botdee-sv-venue-note">${esc(t("botdee.venue.ridesNote", "Approximate prices, not a quote."))}</p>`);
    }
    return bits.join("");
  }

  function venueDjsHtml(djs) {
    const rows = (Array.isArray(djs) ? djs : []).map(row => (typeof row === "string" ? {name: row} : row))
      .filter(row => row && String(row.name || "").trim()).slice(0, 12);
    if (!rows.length) return "";
    return `<ul class="botdee-sv-venue-rides">${rows.map(row =>
      `<li><span>${esc(String(row.name).slice(0, 60))}</span><span>${esc(String(row.when || row.genre || "").slice(0, 40))}</span></li>`).join("")}</ul>`;
  }

  function venueHoursHtml(hours) {
    const h = hours && typeof hours === "object" ? hours : {};
    const tonight = String(h.tonight || "").trim().slice(0, 120);
    const week = String(h.week || "").trim().slice(0, 400);
    if (!tonight && !week) return "";
    const status = String(h.status || "").trim().slice(0, 30);
    return `<section class="botdee-sv-venue-hours"><div class="botdee-sv-venue-hours-top"><b>${esc(t("botdee.venue.hours", "Hours"))}</b>${status ? `<span class="botdee-sv-venue-hours-status">${esc(status)}</span>` : ""}</div>`
      + (tonight ? `<p class="botdee-sv-venue-line">${esc(tonight)}</p>` : "")
      + (week && week !== tonight ? `<details class="botdee-sv-venue-week"><summary>${esc(t("botdee.venue.fullWeek", "Full week"))}</summary><p class="botdee-sv-venue-line">${esc(week)}</p></details>` : "")
      + `</section>`;
  }

  function venuePhotosHtml(photos, clubName) {
    const list = (Array.isArray(photos) ? photos : []).map(row => ({url: httpsUrl(row && row.url), title: String(row && row.title || "").slice(0, 120)})).filter(row => row.url).slice(0, 12);
    if (!list.length) return "";
    const of = t("botdee.venue.photoOf", "Photo {n} of {total}");
    const slides = list.map((row, i) =>
      `<li class="botdee-sv-venue-slide"><img src="${esc(row.url)}" alt="${esc(row.title || of.replace("{n}", String(i + 1)).replace("{total}", String(list.length)))}" loading="lazy" decoding="async"/></li>`
    ).join("");
    const dots = list.map((row, i) => `<i${i === 0 ? ' class="is-on"' : ""}></i>`).join("");
    return `<ul class="botdee-sv-venue-car" data-venue-car="1" aria-label="${esc(clubName)}">${slides}</ul><div class="botdee-sv-venue-dots" aria-hidden="true">${dots}</div>`;
  }

  /* One action tab: a headless button (BOT DEE does it in the chat) and an interactive one (opens the screen). */
  function venueActionHtml(chatLabel, prompt, openLabel, href) {
    const fixed = href ? resolveSameOriginHref(href) : "";
    return `<p class="botdee-sv-venue-hint">${esc(t("botdee.venue.actionHint", "BOT DEE can do this in the chat, or you can open the full screen."))}</p>`
      + `<div class="botdee-sv-venue-acts"><button type="button" class="buttonlike botdee-sv-action-main" data-venue-prompt="${esc(prompt)}">${esc(chatLabel)}</button>`
      + (fixed ? `<a class="buttonlike" href="${esc(fixed)}">${esc(openLabel)}</a>` : "")
      + `</div>`;
  }

  function venueTabsHtml(pd, title) {
    const name = String(title || "").slice(0, 120);
    const info = [
      {id: "staff", label: t("botdee.venue.tabStaff", "Featured staff"), html: venueStaffHtml(pd.staff)},
      {id: "commute", label: t("botdee.place.tabCommute", "Commute"), html: venueCommuteHtml(pd.commute)},
      {id: "djs", label: t("botdee.venue.tabDjs", "DJs"), html: venueDjsHtml(pd.djs)},
      {id: "photos", label: t("botdee.venue.tabPhotos", "Photos"), html: venuePhotosHtml(pd.photos, name)}
    ].filter(tab => tab.html);
    const acts = name ? [
      {id: "vip", act: true, label: t("botdee.venue.tabVip", "VIP ReserV"), html: venueActionHtml(t("botdee.venue.reserveChat", "Reserve in chat"), `Reserve a table at ${name}`, t("botdee.venue.openVip", "Open VIP ReserV"), String(pd.reserveHref || ""))},
      {id: "pass", act: true, label: t("botdee.venue.tabPass", "VIP Pass"), html: venueActionHtml(t("botdee.venue.passChat", "Show my pass in chat"), `Show my VIP pass for ${name}`, t("botdee.venue.openVault", "Open Passes Vault"), "./patron-portal.html?tab=passes")},
      {id: "guest", act: true, label: t("botdee.venue.tabGuest", "Guest List"), html: venueActionHtml(t("botdee.venue.guestChat", "Add me in chat"), `Add me to the guest list at ${name}`, t("botdee.venue.openGuest", "Open Guest List"), String(pd.guestHref || ""))}
    ] : [];
    const tabs = [...info, ...acts];
    if (!tabs.length) return "";
    const buttons = tabs.map((tab, i) =>
      `<button type="button" class="botdee-sv-place-tab${tab.act ? " is-act" : ""}" role="tab" data-place-tab="${tab.id}" aria-selected="${i === 0 ? "true" : "false"}">${esc(tab.label)}</button>`
    ).join("");
    const panels = tabs.map((tab, i) =>
      `<div class="botdee-sv-place-panel botdee-sv-venue-panel" role="tabpanel" data-place-panel="${tab.id}"${i ? " hidden" : ""}>${tab.html}</div>`
    ).join("");
    return `<div class="botdee-sv-place-tabs botdee-sv-venue-tabs" data-place-tabs="1"><div class="botdee-sv-place-tablist" role="tablist">${buttons}</div>${panels}</div>`;
  }

  function renderVenueCard(payload) {
    const pd = payload.floqrPublicData || {};
    const actions = Array.isArray(payload.actions) ? payload.actions : [];
    const visual = placeVisual(payload);
    const bgStyle = visual.backgroundUrl ? ` style="--sv-place-bg:url('${esc(visual.backgroundUrl)}')"` : "";
    const logo = httpsUrl(pd.venueLogoUrl);
    const genres = (Array.isArray(pd.genres) ? pd.genres : []).slice(0, 3).join(" · ");
    const where = [joinCityRegion(pd.city, pd.region || pd.state), genres].filter(Boolean).join(" · ");
    const actionHtml = actions.map(action => {
      const href = String(action.href || "").trim();
      if (!href || /javascript:/i.test(href)) return "";
      const fixed = resolveSameOriginHref(href);
      if (!fixed) return "";
      const label = action.id === "open-public-page" ? t("botdee.smartviewVenueOpen", "Open FLOQR Public Page") : esc(action.label || "Open");
      const main = action.id === "open-public-page" ? " botdee-sv-action-main" : "";
      return `<li><a class="buttonlike${main}" href="${esc(fixed)}">${label}</a></li>`;
    }).join("");
    return `<article class="botdee-sv-card botdee-sv-place botdee-sv-venue-card" data-kind="venue" data-sv-bg="${esc(visual.backgroundId || "")}" data-sv-st="${esc(visual.stencilId || "")}"${bgStyle}>
      <header class="botdee-sv-venue-head">
        ${logo ? `<img class="botdee-sv-venue-logo" src="${esc(logo)}" alt="" width="64" height="64"/>` : `<span class="botdee-sv-venue-logo is-placeholder" aria-hidden="true">${MINI_BUILDING_ICON}</span>`}
        <div class="botdee-sv-venue-headcopy">
          <h3>${esc(payload.title)}</h3>
          ${payload.summary ? `<p class="botdee-sv-venue-catch">${esc(payload.summary)}</p>` : ""}
          ${where ? `<p class="botdee-sv-venue-where">${esc(where)}</p>` : ""}
        </div>
      </header>
      ${venueHoursHtml(pd.venueHours)}
      ${venueTabsHtml(pd, payload.title)}
      ${actionHtml ? `<ul class="botdee-sv-actions">${actionHtml}</ul>` : ""}
    </article>`;
  }

  function renderPlaceCard(payload) {
    const mock = payload.sources && payload.sources.some(s => s.provider === "mock" || s.reuseRights === "unknown");
    const iframeOk = payload.floqrPublicData && payload.floqrPublicData.menuIframeAllowed === true;
    const ratings = Array.isArray(payload.ratings) ? payload.ratings.filter(row => row && row.provider) : [];
    const actions = Array.isArray(payload.actions) ? payload.actions : [];
    const cuisine = payload.floqrPublicData && Array.isArray(payload.floqrPublicData.cuisines)
      ? payload.floqrPublicData.cuisines
      : (payload.floqrPublicData && payload.floqrPublicData.cuisine) || [];
    const nhtsa = payload.kind === "vehicle" ? payload.floqrPublicData && payload.floqrPublicData.nhtsa : null;
    const visual = placeVisual(payload);
    const bgStyle = visual.backgroundUrl
      ? ` style="--sv-place-bg:url('${esc(visual.backgroundUrl)}')"`
      : "";
    const stencil = visual.stencilUrl
      ? `<img class="botdee-sv-place-stencil" src="${esc(visual.stencilUrl)}" alt="${esc(t("sv.stencilAlt", "SMARTstencil for this Place SMARTview. Illustration, not a photograph."))}" width="28" height="28" data-sv-st="${esc(visual.stencilId || "")}"/>`
      : "";
    const actionHtml = actions.map(action => {
      const href = String(action.href || "").trim();
      if (!href || /javascript:/i.test(href)) return "";
      const label = action.id === "open-public-page"
        ? t("botdee.smartviewVenueOpen", "Open FLOQR Public Page")
        : (action.id === "menu-external" && !iframeOk
          ? t("botdee.smartviewMenuExternal", "Menu (opens outside FLOQR)")
          : esc(action.label || "Open"));
      const fixed = resolveSameOriginHref(href);
      if (!fixed) return "";
      const main = action.id === "open-public-page" ? " botdee-sv-action-main" : "";
      return `<li><a class="buttonlike${main}" href="${esc(fixed)}">${label}</a></li>`;
    }).join("");
    return `<article class="botdee-sv-card botdee-sv-place" data-kind="${esc(payload.kind)}" data-sv-bg="${esc(visual.backgroundId || "")}" data-sv-st="${esc(visual.stencilId || "")}"${hiddenPlaceTagsAttr(visual.tags)}${bgStyle}>
      <header class="botdee-sv-place-head">
        <img class="botdee-sv-place-chrome" data-floqr-chrome-icon="botDee" src="${esc(chromeIconSrc())}" alt="${esc(t("botdee.sv.chromeAlt", "BOT DEE"))}" width="28" height="28"/>
        <div class="botdee-sv-place-copy">
          <p class="botdee-sv-kind">${esc(kindLabel(payload.kind))}</p>
          <h3>${esc(payload.title)}</h3>
        </div>
        ${stencil}
        ${mock ? `<p class="botdee-sv-mock">${esc(t("botdee.smartviewMockBadge", "Mock / not live licensed data"))}</p>` : ""}
      </header>
      <button type="button" class="botdee-sv-pop-open" data-session-open="place">${esc(t("botdee.pop.openPlace", "Open this place"))}</button>
      ${payload.summary ? `<p class="botdee-sv-summary">${esc(payload.summary)}</p>` : ""}
      ${placeTabsHtml(payload)}
      ${ratings.length ? `<ul class="botdee-sv-ratings">${ratings.map(ratingRow).join("")}</ul>` : ""}
      ${cuisine.length ? `<p class="botdee-sv-cuisine">${esc(Array.isArray(cuisine) ? cuisine.join(" · ") : cuisine)}</p>` : ""}
      ${nhtsa && nhtsa.status === "missing" ? `<p class="botdee-sv-missing">${esc(nhtsa.note || "Safety rating unavailable for this year/trim.")}</p>` : ""}
      ${actionHtml ? `<ul class="botdee-sv-actions">${actionHtml}</ul>` : ""}
    </article>`;
  }

  function renderCard(payload) {
    if (!payload || typeof payload !== "object") return "";
    if (isVersionPayload(payload)) return renderVersionCard(payload);
    if (isFeaturesPayload(payload)) return renderFeaturesCard(payload);
    if (isReservationRoomPayload(payload)) return renderReservationMiniCard(payload);
    if (isPlaceMiniPayload(payload)) return renderPlaceMiniCard(payload);
    if (isPeopleMiniPayload(payload)) return renderPeopleMiniCard(payload);
    if (isVenueMiniPayload(payload)) return renderVenueMiniCard(payload);
    if (isEventMiniPayload(payload)) return renderEventMiniCard(payload);
    if (isRoomPayload(payload)) return renderRoomCard(payload);
    if (isShoutOutPayload(payload)) return renderShoutOutCard(payload);
    if (isVipPayload(payload)) return renderVipCard(payload);
    if (isCompactCard(payload)) return renderCompactPeopleCard(payload);
    if (peopleOf(payload)) return renderPeopleCard(payload);
    if (payload.kind === "venue") return renderVenueCard(payload);
    return renderPlaceCard(payload);
  }

  function paintPeopleTabs(card, people, primary, secondary) {
    card.dataset.primary = primary;
    card.dataset.secondary = secondary;
    card.querySelectorAll("[data-sv-primary]").forEach(btn => {
      btn.setAttribute("aria-selected", btn.getAttribute("data-sv-primary") === primary ? "true" : "false");
    });
    const subHost = card.querySelector(".botdee-sv-secondary");
    if (subHost) {
      subHost.innerHTML = subtabsFor(primary).map(tab => (
        `<button type="button" class="botdee-sv-tab" role="tab" data-sv-secondary="${esc(tab.id)}" aria-selected="${tab.id === secondary ? "true" : "false"}">${esc(t(tab.key, tab.label))}</button>`
      )).join("");
    }
    const tags = tagsForPeople(people, primary, secondary);
    const tagHost = card.querySelector(".botdee-sv-tags");
    if (tagHost) {
      tagHost.innerHTML = tags.map(tag => `<span class="botdee-sv-tag">${esc(tag)}</span>`).join("");
      tagHost.classList.toggle("is-empty", !tags.length);
    }
    const note = card.querySelector(".botdee-sv-note");
    if (note) {
      const datingHidden = primary === "Dating" && !people.datingVisible;
      const empty = !tags.length && !datingHidden;
      note.hidden = !(datingHidden || empty);
      if (datingHidden) {
        note.textContent = t("botdee.sv.datingHidden", "Dating details are visible only with the patron’s explicit opt-in. No dating preferences are inferred.");
      } else if (empty) {
        note.textContent = t("botdee.sv.noShared", "No information has been shared for this category.");
      }
    }
  }

  function ensureOverlay(id, html) {
    const doc = global.document;
    if (!doc) return null;
    let el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement("div");
      el.id = id;
      el.className = "botdee-sv-overlay";
      el.hidden = true;
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.innerHTML = html;
      doc.body.appendChild(el);
    }
    return el;
  }

  function closeSmartViewOverlays(state) {
    const doc = global.document;
    if (!doc) return;
    doc.querySelectorAll(".botdee-sv-overlay").forEach(node => {
      node.hidden = true;
    });
    doc.body.classList.remove("botdee-sv-overlay-open");
    restoreChatState(state || overlaySession?.chatState);
    overlaySession = null;
  }

  function trapFocus(overlay, event) {
    if (event.key !== "Tab" || overlay.hidden) return;
    const focusable = [...overlay.querySelectorAll("button, [href], textarea, input, select")].filter(el => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && global.document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && global.document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function renderMediaFor(session, overlay) {
    if (!session || !overlay) return;
    const people = session.people || {};
    const mediaType = session.mediaType || "photos";
    overlay.querySelectorAll("[data-sv-media]").forEach(btn => {
      btn.setAttribute("aria-selected", btn.getAttribute("data-sv-media") === mediaType ? "true" : "false");
    });
    const stage = overlay.querySelector("[data-sv-stage]");
    const foot = overlay.querySelector("[data-sv-media-foot]");
    const list = overlayMediaList(session);
    const emptyCopy = mediaType === "videos"
      ? t("botdee.sv.noVideos", "No publicly shared videos.")
      : t("botdee.sv.noPhotos", "No publicly shared photos.");
    if (!list.length) {
      if (stage) stage.innerHTML = `<p class="botdee-sv-foot">${esc(emptyCopy)}</p>`;
      if (foot) foot.textContent = emptyCopy;
      return;
    }
    const mediaIndex = Math.max(0, (Number(session.mediaIndex) || 0) % list.length);
    session.mediaIndex = mediaIndex;
    const item = list[mediaIndex];
    const src = item && item.url ? resolveImageSrc(item.url) : "";
    const prevLabel = mediaType === "videos" ? t("botdee.sv.prevVideo", "Previous video") : t("botdee.sv.prev", "Previous photo");
    const nextLabel = mediaType === "videos" ? t("botdee.sv.nextVideo", "Next video") : t("botdee.sv.next", "Next photo");
    const mediaTag = mediaType === "videos"
      ? `<video src="${esc(src)}" controls playsinline preload="metadata" ${item.alt ? `aria-label="${esc(item.alt)}"` : ""}></video>`
      : `<img src="${esc(src)}" alt="${esc(item.alt || people.displayName || "")}"/>`;
    if (stage) {
      stage.innerHTML = src
        ? `<button type="button" class="botdee-sv-arrow prev" data-sv-prev aria-label="${esc(prevLabel)}">‹</button>
           ${mediaTag}
           <button type="button" class="botdee-sv-arrow next" data-sv-next aria-label="${esc(nextLabel)}">›</button>`
        : `<p class="botdee-sv-foot">${esc(emptyCopy)}</p>`;
    }
    if (foot) {
      const kicker = mediaType === "videos" ? t("botdee.sv.videoIndex", "Video") : t("botdee.sv.photoCount", "Photo");
      foot.textContent = `${kicker} ${mediaIndex + 1} / ${list.length}`;
    }
  }

  function showOverlay(session, kind) {
    const doc = global.document;
    if (!session || !doc) return;
    rememberOverlaySession(session);
    if (!session.chatState) session.chatState = captureChatState();
    const people = session.people || {};
    doc.body.classList.add("botdee-sv-overlay-open");
    if (kind === "media") {
      const overlay = ensureOverlay("botdeeSvMediaOverlay", `<div class="botdee-sv-overlay-head"><h2 id="botdeeSvMediaTitle">${esc(t("botdee.sv.mediaTitle", "Shared media"))}</h2><button type="button" class="botdee-sv-close" data-sv-close aria-label="${esc(t("botdee.sv.close", "Close"))}">×</button></div>
        <div class="botdee-sv-switch" role="tablist">
          <button type="button" data-sv-media="photos" aria-selected="true">${esc(t("botdee.sv.photos", "Photos"))}</button>
          <button type="button" data-sv-media="videos" aria-selected="false">${esc(t("botdee.sv.videos", "Videos"))}</button>
        </div>
        <div class="botdee-sv-stage" data-sv-stage></div>
        <p class="botdee-sv-foot" data-sv-media-foot></p>`);
      overlay.setAttribute("aria-labelledby", "botdeeSvMediaTitle");
      overlay.hidden = false;
      if (session.mediaType !== "videos") session.mediaType = "photos";
      if (!Number.isFinite(Number(session.mediaIndex))) session.mediaIndex = 0;
      renderMediaFor(session, overlay);
      overlay.querySelector("[data-sv-close]")?.focus();
    } else if (kind === "summary") {
      const overlay = ensureOverlay("botdeeSvSummaryOverlay", `<div class="botdee-sv-overlay-head"><h2 id="botdeeSvSummaryTitle">${esc(t("botdee.sv.smartSummary", "SMARTsummary"))}</h2><button type="button" class="botdee-sv-close" data-sv-close aria-label="${esc(t("botdee.sv.close", "Close"))}">×</button></div>
        <div class="botdee-sv-long" data-sv-long></div>`);
      overlay.setAttribute("aria-labelledby", "botdeeSvSummaryTitle");
      overlay.hidden = false;
      const long = overlay.querySelector("[data-sv-long]");
      const status = people.summary?.pending
        ? `<p class="botdee-sv-locale">${esc(t("botdee.sv.translationPending", "Translation pending. Showing the source language."))}</p>`
        : "";
      const edit = people.ownerMayEdit
        ? `<p class="botdee-sv-owner-row"><button type="button" class="botdee-sv-action" data-sv-edit>${esc(t("botdee.sv.editSummary", "Edit my SMARTsummary"))}</button></p>`
        : "";
      const conflict = people.conflictFlag
        ? `<p class="botdee-sv-locale">${esc(t("botdee.sv.conflictReview", "Your public profile changed. Review this summary — it was not overwritten."))}</p>`
        : "";
      long.innerHTML = `${edit}${conflict}${status}<p>${esc(people.summary?.text || "")}</p>
        <p class="botdee-sv-foot">${esc(t("botdee.sv.summaryFoot", "Drafted from public-within-FLOQR fields. Facts are not guaranteed. Hide or correct them in Profile visibility."))}</p>`;
      overlay.querySelector("[data-sv-close]")?.focus();
    } else if (kind === "edit" && people.ownerMayEdit) {
      const overlay = ensureOverlay("botdeeSvEditOverlay", `<div class="botdee-sv-overlay-head"><h2 id="botdeeSvEditTitle">${esc(t("botdee.sv.editSummary", "Edit my SMARTsummary"))}</h2><button type="button" class="botdee-sv-close" data-sv-close aria-label="${esc(t("botdee.sv.close", "Close"))}">×</button></div>
        <p class="botdee-sv-foot">${esc(t("botdee.sv.editHint", "Edit in your default profile language. Translations to every other language, including English, update in the background."))}</p>
        <label class="botdee-sv-edit-label">${esc(t("botdee.sv.sourceLanguage", "Default profile language"))}
          <input id="botdeeSvSourceLocale" type="text" maxlength="8" readonly/>
        </label>
        <label class="botdee-sv-edit-label">${esc(t("botdee.sv.smartSummary", "SMARTsummary"))}
          <textarea id="botdeeSvSummaryEditor" rows="8" maxlength="1400"></textarea>
        </label>
        <button type="button" class="botdee-sv-action botdee-sv-action-main" data-sv-save>${esc(t("botdee.sv.saveSummary", "Save and queue translations"))}</button>
        <p class="botdee-sv-foot" data-sv-edit-status role="status"></p>`);
      overlay.setAttribute("aria-labelledby", "botdeeSvEditTitle");
      overlay.hidden = false;
      const localeInput = overlay.querySelector("#botdeeSvSourceLocale");
      const editor = overlay.querySelector("#botdeeSvSummaryEditor");
      if (localeInput) localeInput.value = people.summary?.editLocale || people.summary?.sourceLocale || "en";
      if (editor) {
        editor.value = people.summary?.editText != null
          ? people.summary.editText
          : (people.summary?.sourceText || "");
      }
      editor?.focus();
    }
  }

  function bindOverlayDocument(doc) {
    if (!doc || typeof doc.addEventListener !== "function" || doc.__floqrSmartViewOverlayBound) return;
    doc.__floqrSmartViewOverlayBound = true;
    doc.addEventListener("click", event => {
      const overlay = event.target.closest(".botdee-sv-overlay");
      if (!overlay || overlay.hidden) return;
      const session = currentOverlaySession();
      if (!session) return;
      if (event.target.closest("[data-sv-close]")) {
        closeSmartViewOverlays(session.chatState);
        return;
      }
      if (event.target.closest("[data-sv-media]")) {
        session.mediaType = event.target.closest("[data-sv-media]").getAttribute("data-sv-media") || "photos";
        session.mediaIndex = 0;
        renderMediaFor(session, overlay);
        return;
      }
      if (event.target.closest("[data-sv-prev]") || event.target.closest("[data-sv-next]")) {
        const delta = event.target.closest("[data-sv-next]") ? 1 : -1;
        advanceOverlayMedia(delta);
        renderMediaFor(session, overlay);
        return;
      }
      if (event.target.closest("[data-sv-edit]")) {
        showOverlay(session, "edit");
        return;
      }
      if (event.target.closest("[data-sv-save]")) {
        const editor = overlay.querySelector("#botdeeSvSummaryEditor");
        const status = overlay.querySelector("[data-sv-edit-status]");
        const value = String(editor?.value || "").trim();
        if (!value) {
          if (status) status.textContent = t("botdee.sv.summaryEmpty", "Summary cannot be empty.");
          return;
        }
        if (status) status.textContent = t("botdee.sv.saving", "Saving…");
        const callable = global.firebase?.app?.()?.functions?.("us-central1")?.httpsCallable?.("saveSmartSummary");
        const locale = String(
          overlay.querySelector("#botdeeSvSourceLocale")?.value
          || session.people?.summary?.editLocale
          || session.people?.summary?.sourceLocale
          || ""
        ).trim();
        const finish = (ok, message) => {
          if (status) status.textContent = message;
          if (ok) {
            if (session.people) {
              session.people.summary = session.people.summary || {};
              session.people.summary.text = value;
              session.people.summary.editText = value;
              session.people.summary.sourceText = value;
              session.people.summary.status = "source";
              session.people.summary.pending = true;
              if (locale) {
                session.people.summary.editLocale = locale;
                session.people.summary.sourceLocale = locale;
              }
            }
            const short = session.card?.querySelector(".botdee-sv-summary-text");
            if (short) short.textContent = value;
            closeSmartViewOverlays(session.chatState);
          }
        };
        if (!callable) {
          finish(false, t("botdee.sv.saveOffline", "Sign in to save. Translations are queued on the server, not in this browser."));
          return;
        }
        callable({summary: value, locale: locale || undefined}).then(() => {
          finish(true, t("botdee.sv.savedQueued", "Saved. Translations queued."));
        }).catch(err => {
          finish(false, err?.message || t("botdee.sv.saveFailed", "Could not save the summary."));
        });
      }
    });
    doc.addEventListener("keydown", event => {
      const session = currentOverlaySession();
      const open = [...doc.querySelectorAll(".botdee-sv-overlay")].find(node => !node.hidden);
      if (!open || !session) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeSmartViewOverlays(session.chatState);
        return;
      }
      trapFocus(open, event);
      if (open.id === "botdeeSvMediaOverlay" && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
        const delta = event.key === "ArrowRight" ? 1 : -1;
        advanceOverlayMedia(delta);
        renderMediaFor(session, open);
      }
    });
  }

  function bindPeopleCard(card, payload) {
    const people = peopleOf(payload);
    if (!card || !people) return;
    bindOverlayDocument(global.document);
    const noteInvite = message => {
      let note = card.querySelector("[data-sv-invite-note]");
      if (!note) {
        note = document.createElement("p");
        note.className = "botdee-sv-room-toast";
        note.setAttribute("data-sv-invite-note", "");
        card.appendChild(note);
      }
      note.hidden = false;
      note.textContent = message;
    };
    card.addEventListener("click", event => {
      const inviteBtn = event.target.closest("[data-sv-invite-uid]");
      if (inviteBtn && card.contains(inviteBtn)) {
        event.preventDefault();
        event.stopPropagation();
        const targetUid = inviteBtn.getAttribute("data-sv-invite-uid") || "";
        const roomId = String(global.__floqrActiveBotDeeRoomId
          || document.querySelector(".botdee-sv-room[data-rs-room]")?.getAttribute("data-rs-room")
          || "").trim();
        if (!roomId) {
          noteInvite(t("botdee.room.confirmFirst", "Confirm the session first, then invite Mingl friends."));
          return;
        }
        if (!targetUid) {
          noteInvite(t("botdee.room.inviteFailed", "Could not send that invite."));
          return;
        }
        rememberLocalInvited(roomId, targetUid);
        markChipInvited(inviteBtn, true);
        const fn = functionsCallable("createBotDeeRoomInvite");
        if (!fn) {
          forgetLocalInvited(roomId, targetUid);
          restoreChipInvite(inviteBtn);
          noteInvite(t("botdee.room.inviteFailed", "Could not send that invite."));
          return;
        }
        fn({roomId, targetUid}).then(result => {
          markChipInvited(inviteBtn, false);
          noteInvite(t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now."));
          bindComposerToRoom(roomId);
          return result;
        }).catch(error => {
          if (inviteAlreadyAcked(error)) {
            markChipInvited(inviteBtn, false);
            noteInvite(t("botdee.room.inviteSentAck", "Invite sent. Type in this BOT DEE room. They tap Inbox → Review BOT DEE invite or Search → Join Now."));
            bindComposerToRoom(roomId);
            return;
          }
          forgetLocalInvited(roomId, targetUid);
          restoreChipInvite(inviteBtn);
          noteInvite(inviteErrorCopy(error));
        });
        return;
      }
      const primaryBtn = event.target.closest("[data-sv-primary]");
      if (primaryBtn && card.contains(primaryBtn)) {
        const next = primaryBtn.getAttribute("data-sv-primary");
        const first = (subtabsFor(next)[0] || {}).id || "Music";
        paintPeopleTabs(card, people, next, first);
        return;
      }
      const secondaryBtn = event.target.closest("[data-sv-secondary]");
      if (secondaryBtn && card.contains(secondaryBtn)) {
        paintPeopleTabs(card, people, card.dataset.primary || "Social", secondaryBtn.getAttribute("data-sv-secondary"));
        return;
      }
      const open = event.target.closest("[data-sv-open]");
      if (open && card.contains(open)) {
        const photosList = Array.isArray(people.media?.photos) ? people.media.photos : [];
        const videosList = Array.isArray(people.media?.videos) ? people.media.videos : [];
        const heroVideo = people.photo?.kind === "video" || (!photosList.length && videosList.length);
        rememberOverlaySession({
          people,
          card,
          mediaType: heroVideo ? "videos" : "photos",
          mediaIndex: 0,
          chatState: captureChatState()
        });
        showOverlay(currentOverlaySession(), open.getAttribute("data-sv-open"));
      }
    });
  }

  const liveByHost = new WeakMap();

  function stopLive(el) {
    el.__floqrLiveToken = (Number(el.__floqrLiveToken) || 0) + 1;
    const rows = liveByHost.get(el) || [];
    rows.forEach(fn => {
      try { fn(); } catch (_) { /* ignore */ }
    });
    liveByHost.set(el, []);
  }

  function functionsCallable(name) {
    try {
      return global.firebase?.app?.()?.functions?.("us-central1")?.httpsCallable?.(name) || null;
    } catch (_) {
      return null;
    }
  }

  function viewerLanguage() {
    return global.FLOQRI18n?.getLanguage?.() || global.FLOQRI18n?.language || "en";
  }

  function applyHostViews(el, nextViews, meta) {
    const list = Array.isArray(nextViews) ? nextViews : [];
    el.__floqrSmartViews = list;
    mount(el, list, meta);
  }

  function patchHostView(el, uid, nextPayload) {
    const current = Array.isArray(el.__floqrSmartViews) ? el.__floqrSmartViews.slice() : [];
    const idx = current.findIndex(row => subjectUidOf(row) === uid);
    if (!nextPayload) {
      if (idx < 0) return;
      current.splice(idx, 1);
      el.__floqrSmartViews = current;
      const gone = el.querySelector(`[data-subject-uid="${cssAttr(uid)}"]`);
      if (gone) gone.remove();
      return;
    }
    if (idx < 0) return;
    current[idx] = nextPayload;
    el.__floqrSmartViews = current;
    const html = renderCard(nextPayload);
    const wrap = el.ownerDocument.createElement("div");
    wrap.innerHTML = html;
    const nextCard = wrap.firstElementChild;
    if (!nextCard) return;
    const existing = el.querySelector(`[data-subject-uid="${cssAttr(uid)}"]`);
    if (existing) existing.replaceWith(nextCard);
    wireActionLinks(el);
    if (isCompactCard(nextPayload)) bindCompactCard(nextCard, nextPayload, el);
    else bindPeopleCard(nextCard, nextPayload);
  }

  function cssAttr(value) {
    return String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  function refetchSubject(uid) {
    const callable = functionsCallable("getPeopleSmartView");
    if (!callable || !uid) return Promise.resolve(null);
    return callable({subjectUid: uid, uiLanguage: viewerLanguage()}).then(res => {
      const data = res?.data || {};
      if (data.blocked || data.hidden || !Array.isArray(data.views) || !data.views.length) return null;
      return data.views[0];
    }).catch(() => null);
  }

  function pairBlockDocId(a, b) {
    return [String(a || ""), String(b || "")].filter(Boolean).sort().join("_");
  }

  function currentViewerUid() {
    try {
      return global.firebase?.auth?.()?.currentUser?.uid || "";
    } catch (_) {
      return "";
    }
  }

  function listenSubject(el, uid) {
    const db = global.firebase?.firestore?.();
    if (!db || !uid || /^mock[-_]/i.test(uid)) return () => {};
    const token = el.__floqrLiveToken;
    const applyRefetch = () => {
      refetchSubject(uid).then(view => {
        if (!el.isConnected || el.__floqrLiveToken !== token) return;
        const current = Array.isArray(el.__floqrSmartViews) ? el.__floqrSmartViews : [];
        const idx = current.findIndex(row => subjectUidOf(row) === uid);
        if (idx < 0) return;
        if (!view) {
          patchHostView(el, uid, null);
          return;
        }
        const keepCompact = isCompactCard(current[idx]);
        patchHostView(el, uid, keepCompact ? asClientCompact(view) : view);
      });
    };
    const unsubs = [];
    let sawReadable = false;
    unsubs.push(db.collection("usercharacter_analysis").doc(uid).onSnapshot(() => {
      sawReadable = true;
      applyRefetch();
    }, () => {
      /* Initial deny (unstamped / mock) keeps the search-authorized card.
         After a successful listen, hide makes the listener error — refetch.
         Missing analysis is readable for the owner; getPeopleSmartView decides. */
      if (!sawReadable) return;
      applyRefetch();
    }));
    const viewerUid = currentViewerUid();
    if (viewerUid && viewerUid !== uid) {
      unsubs.push(db.collection("userBlocks").doc(pairBlockDocId(viewerUid, uid)).onSnapshot(snap => {
        if (!el.isConnected || el.__floqrLiveToken !== token) return;
        if (snap.exists && snap.data()?.active !== false) patchHostView(el, uid, null);
      }, () => {}));
    }
    return () => {
      unsubs.forEach(fn => {
        try { fn(); } catch (_) { /* ignore */ }
      });
    };
  }

  function asClientCompact(view) {
    const people = peopleOf(view);
    if (!people) return view;
    return {
      ...view,
      floqrPublicData: {
        ...view.floqrPublicData,
        peopleV2: {
          ...people,
          presentation: "peopleSmartCard",
          summary: {
            ...(people.summary || {}),
            excerpt: people.summary?.text || "",
            clampLines: 4
          }
        }
      }
    };
  }

  function bindCompactCard(card, payload, host) {
    if (!card || !payload) return;
    const open = () => {
      const uid = subjectUidOf(payload);
      if (!uid) return;
      refetchSubject(uid).then(view => {
        if (!view || !host.isConnected) return;
        applyHostViews(host, [view], {mode: "one"});
      });
    };
    card.addEventListener("click", event => {
      if (event.target.closest("a")) return;
      event.preventDefault();
      open();
    });
    card.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      open();
    });
  }

  function bindMore(el, meta) {
    if (!meta || !meta.hasMore) return;
    const btn = el.querySelector("[data-sc-more]");
    if (!btn) return;
    btn.addEventListener("click", () => {
      const callable = functionsCallable("searchPeopleSmartCards");
      if (!callable || !meta.query) return;
      btn.disabled = true;
      callable({query: meta.query, page: (Number(meta.page) || 1) + 1, uiLanguage: viewerLanguage()}).then(res => {
        const data = res?.data || {};
        const extra = Array.isArray(data.views) ? data.views : [];
        const nextMeta = {...meta, ...(data.peopleSearch || {}), query: meta.query};
        applyHostViews(el, (el.__floqrSmartViews || []).concat(extra), nextMeta);
      }).catch(() => {
        btn.disabled = false;
      });
    });
  }

  function catalogReady() {
    return !!(window.FLOQRSmartVisualsCatalog);
  }

  function scrollTranscriptAfterPaint(el) {
    const chat = window.FLOQRBotDeeChat;
    if (chat && typeof chat.scrollTranscriptToLatest === "function") {
      chat.scrollTranscriptToLatest();
      return;
    }
    const log = (el && el.closest && el.closest("#botDeeTranscript"))
      || (typeof document !== "undefined" && document.getElementById("botDeeTranscript"));
    if (!log || (el && log.contains && !log.contains(el))) return;
    log.scrollTop = log.scrollHeight;
  }

  /* In-app session pop-out. Same transcript, composer, and session id.
     Close only puts the patron back in the inline thread. Room and Place
     cards keep every control they already have. */
  let popoutState = null;
  let pendingRoomPopout = false;

  function sessionPopoutRoot() {
    return global.document?.getElementById("botDeeSessionPopout") || null;
  }

  function sessionPopoutOpen() {
    return !!popoutState;
  }

  function parkNode(node) {
    if (!node || !node.parentNode) return null;
    const marker = global.document.createComment("floqr-session-popout");
    node.parentNode.insertBefore(marker, node);
    return {node, marker};
  }

  function unparkNode(home) {
    if (!home || !home.node || !home.marker) return;
    const parent = home.marker.parentNode;
    if (parent) parent.insertBefore(home.node, home.marker);
    home.marker.remove?.();
    if (home.marker.parentNode) home.marker.parentNode.removeChild(home.marker);
  }

  function moveParked(home, parent) {
    if (!home || !parent) return;
    parent.appendChild(home.node);
  }

  function popoutLabel(kind) {
    if (kind === "place") return t("botdee.pop.placeTitle", "Place SMARTview");
    if (kind === "people") return t("botdee.sc.cardLabel", "People SMARTcard");
    if (kind === "reservation") return t("botdee.rsv.title", "Room SMARTreservation");
    return t("botdee.rs.title", "Room SMARTview");
  }

  function selectPlaceTab(card, tabId) {
    const id = String(tabId || "").trim();
    if (!card || !id) return;
    const host = card.querySelector("[data-place-tabs]");
    if (!host) return;
    host.querySelectorAll("[data-place-tab]").forEach(btn => {
      btn.setAttribute("aria-selected", btn.getAttribute("data-place-tab") === id ? "true" : "false");
    });
    host.querySelectorAll("[data-place-panel]").forEach(panel => {
      panel.hidden = panel.getAttribute("data-place-panel") !== id;
    });
  }

  function placeCloneForPopout(card, tabId) {
    const clone = card.cloneNode(true);
    clone.classList.add("botdee-sv-place-popped");
    clone.removeAttribute("data-sv-place-pop-bound");
    clone.querySelectorAll("[data-place-tabs]").forEach(host => {
      host.removeAttribute("data-place-tabs-bound");
      if (host.dataset) delete host.dataset.placeTabsBound;
    });
    clone.querySelectorAll("[data-session-open]").forEach(btn => {
      btn.removeAttribute("data-session-open-bound");
      if (btn.dataset) delete btn.dataset.sessionOpenBound;
    });
    return {clone, tabId};
  }

  function closeSessionPopout(opts) {
    const state = popoutState;
    if (!state) return;
    const root = sessionPopoutRoot();
    const options = opts && typeof opts === "object" ? opts : {};
    if (state.placeClone && state.placeClone.parentNode) state.placeClone.parentNode.removeChild(state.placeClone);
    const homes = state.homes || [];
    for (let i = homes.length - 1; i >= 0; i -= 1) unparkNode(homes[i]);
    popoutState = null;
    // Docks parked in the session canvas showed full cards; back under the transcript they are one-line bars.
    const vipDock = vipPreviewHost();
    if (vipDock && !vipDock.hidden && lastVipView) paintVipDock(vipDock, lastVipView);
    const soDock = shoutPreviewHost();
    if (soDock && !soDock.hidden && Array.isArray(soDock.__floqrDockViews) && soDock.__floqrDockViews[0]) {
      dockShoutOutPreview(soDock.__floqrDockViews[0]);
    }
    if (root) {
      root.hidden = true;
      root.classList.remove("botdee-session-popout-rsv");
    }
    global.document?.body?.classList.remove("botdee-session-popout-open");
    const shell = global.document?.querySelector(".botdee-shell");
    if (shell) shell.inert = false;
    bindTranscriptPopouts(global.document?.getElementById("botDeeTranscript"));
    if (options.focus === false) return;
    const back = state.returnFocus;
    if (back && back.isConnected && typeof back.focus === "function") {
      try { back.focus(); return; } catch (_) { /* composer fallback */ }
    }
    try { global.document?.getElementById("botDeeChatInput")?.focus(); } catch (_) { /* ignore */ }
  }

  function openSessionPopout(detail) {
    const doc = global.document;
    const root = sessionPopoutRoot();
    const card = detail && detail.card;
    const kind = detail && detail.kind === "place"
      ? "place"
      : (detail && detail.kind === "people"
        ? "people"
        : (detail && detail.kind === "reservation" ? "reservation" : "room"));
    if (!doc || !root || !card) return false;
    if (popoutState) closeSessionPopout({focus: false});
    const canvas = root.querySelector("[data-session-popout-canvas]");
    const chat = root.querySelector("[data-session-popout-chat]");
    if (!canvas || !chat) return false;
    const homes = [];
    const take = (id, parent) => {
      const node = doc.getElementById(id);
      const home = parkNode(node);
      if (!home) return;
      homes.push(home);
      moveParked(home, parent);
    };
    const returnFocus = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    // BOT DEE Face (beta): a small floating tile over the card, so the face stays visible while a card is full screen.
    take("botDeeFace", canvas.parentNode || root);
    take("botDeeTranscript", chat);
    take("botDeeChatStatus", chat);
    take("botDeeChatForm", chat);
    let placeClone = null;
    root.classList.toggle("botdee-session-popout-rsv", kind === "reservation");
    if (kind === "reservation") {
      const view = lastRsvView || card._rsvView || detail.view || {};
      const panel = doc.createElement("div");
      panel.innerHTML = renderReservationFactsPanel(view);
      canvas.appendChild(panel.firstElementChild || panel);
      take("botDeeVipPreviewDock", canvas);
      take("botDeeShoutOutPreviewDock", canvas);
      if (view.vip) dockVipPreview(view.vip);
      bindReservationMiniCard(panel.querySelector("[data-rsv-panel]")?.parentElement || canvas, view);
    } else if (kind === "room") {
      const home = parkNode(card);
      if (home) {
        homes.push(home);
        moveParked(home, canvas);
      }
      take("botDeeVipPreviewDock", canvas);
      take("botDeeShoutOutPreviewDock", canvas);
    } else if (kind === "people") {
      const home = parkNode(card);
      if (home) {
        homes.push(home);
        moveParked(home, canvas);
      }
      if (card._peopleView) bindCompactCard(card, card._peopleView, canvas);
      take("botDeeVipPreviewDock", chat);
      take("botDeeShoutOutPreviewDock", chat);
    } else {
      const built = placeCloneForPopout(card, detail.tabId);
      placeClone = built.clone;
      canvas.appendChild(placeClone);
      bindPlaceTabs(canvas);
      selectPlaceTab(placeClone, built.tabId);
      take("botDeeVipPreviewDock", chat);
      take("botDeeShoutOutPreviewDock", chat);
    }
    const title = root.querySelector("[data-session-popout-title]");
    if (title) title.textContent = popoutLabel(kind);
    root.hidden = false;
    doc.body?.classList.add("botdee-session-popout-open");
    const shell = doc.querySelector(".botdee-shell");
    if (shell) shell.inert = true;
    const log = doc.getElementById("botDeeTranscript");
    if (log) log.scrollTop = log.scrollHeight;
    popoutState = {kind, homes, placeClone, returnFocus};
    bindTranscriptPopouts(doc.getElementById("botDeeTranscript"));
    try { root.querySelector("[data-session-popout-close]")?.focus(); } catch (_) { /* ignore */ }
    return true;
  }

  function armRoomPopout() {
    pendingRoomPopout = true;
  }

  function consumeRoomPopout(el, list) {
    if (!pendingRoomPopout) return;
    if (!Array.isArray(list) || !list.some(isRoomPayload)) return;
    const card = el?.querySelector?.(".botdee-sv-room");
    if (!card) return;
    pendingRoomPopout = false;
    openSessionPopout({kind: "room", card});
  }

  function isPopoutCanvasCard(card) {
    return !!card?.closest?.("[data-session-popout-canvas]");
  }

  function higherOverlayOpen(doc) {
    if (!doc?.querySelector) return false;
    if (doc.querySelector(".botdee-sv-schedule-overlay")) return true;
    return [...doc.querySelectorAll(".botdee-sv-overlay")].some(node => node && !node.hidden);
  }

  function bindTranscriptPopouts(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll(".botdee-sv-rsv-mini").forEach(card => {
      const view = lastRsvView || card._rsvView;
      if (view) bindReservationMiniCard(card, view);
    });
    root.querySelectorAll(".botdee-sv-room").forEach(card => bindRoomCard(card));
    bindPlacePopout(root);
    bindSessionOpen(root);
  }

  function bindSessionOpen(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll("[data-session-open]").forEach(btn => {
      if (btn.dataset.sessionOpenBound === "1") return;
      btn.dataset.sessionOpenBound = "1";
      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        const card = btn.closest(".botdee-sv-room, .botdee-sv-place, .botdee-sv-place-mini, .botdee-sv-people-mini, .botdee-sv-venue-mini, .botdee-sv-rsv-mini");
        if (!card || isPopoutCanvasCard(card)) return;
        const token = btn.getAttribute("data-session-open") || "room";
        if ((token === "venue" || token === "event") && card._placeView) {
          const shell = global.document.createElement("div");
          shell.innerHTML = renderPlaceCard(card._placeView);
          const full = shell.firstElementChild;
          if (full) {
            openSessionPopout({kind: "place", card: full});
            if (card.dataset.miniRecall !== "1") archiveMini(card);
            return;
          }
        }
        const kind = token === "place"
          ? "place"
          : (token === "people"
            ? "people"
            : (token === "reservation" ? "reservation" : "room"));
        if (kind === "place" && card.classList.contains("botdee-sv-place-mini") && card._placeView) {
          const shell = global.document.createElement("div");
          shell.innerHTML = renderPlaceCard(card._placeView);
          const full = shell.firstElementChild;
          if (full) {
            openSessionPopout({kind: "place", card: full});
            if (card.dataset.miniRecall !== "1") archiveMini(card);
            return;
          }
        }
        if (kind === "people" && card.classList.contains("botdee-sv-people-mini") && card._peopleView) {
          const shell = global.document.createElement("div");
          shell.innerHTML = renderCompactPeopleCard(card._peopleView);
          const full = shell.firstElementChild;
          if (full) {
            full._peopleView = card._peopleView;
            openSessionPopout({kind: "people", card: full});
            if (card.dataset.miniRecall !== "1") archiveMini(card);
            return;
          }
        }
        openSessionPopout({kind, card, view: card._rsvView});
      });
    });
  }

  function bindPlacePopout(root) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll(".botdee-sv-place").forEach(card => {
      if (isPopoutCanvasCard(card) || isCardPopHost(card)) return;
      if (card.dataset.svPlacePopBound === "1") return;
      card.dataset.svPlacePopBound = "1";
      if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "0");
      const openFrom = event => {
        if (event.target.closest("a, .botdee-sv-pop-open")) return;
        const tab = event.target.closest("[data-place-tab]");
        openSessionPopout({
          kind: "place",
          card,
          tabId: tab ? tab.getAttribute("data-place-tab") : ""
        });
      };
      card.addEventListener("click", openFrom);
      card.addEventListener("keydown", event => {
        if (event.target !== card) return;
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        openSessionPopout({kind: "place", card});
      });
    });
  }

  function popoutFocusable(root) {
    if (!root?.querySelectorAll) return [];
    return [...root.querySelectorAll("button, a[href], textarea, input, select")].filter(el => {
      if (!el || el.disabled || el.hidden) return false;
      if (el.closest?.("[hidden]")) return false;
      if (typeof el.offsetParent !== "undefined" && el.offsetParent === null) return false;
      return true;
    });
  }

  function bindSessionPopoutChrome() {
    const doc = global.document;
    if (!doc || doc.__floqrSessionPopoutBound || typeof doc.addEventListener !== "function") return;
    doc.__floqrSessionPopoutBound = true;
    doc.addEventListener("click", event => {
      const btn = event.target?.closest?.("[data-session-popout-close]");
      if (!btn || !popoutState) return;
      event.preventDefault();
      closeSessionPopout();
    });
    doc.addEventListener("keydown", event => {
      if (!popoutState) return;
      if (event.defaultPrevented || higherOverlayOpen(doc)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeSessionPopout();
        return;
      }
      if (event.key !== "Tab") return;
      const root = sessionPopoutRoot();
      const focusable = popoutFocusable(root);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = doc.activeElement;
      if (event.shiftKey && (active === first || !root.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !root.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  function mount(el, views, peopleSearch) {
    if (!el) return;
    const list = withoutRoomRefreshes(views);
    const paint = (resync) => {
      paintHost(el, list, peopleSearch);
      try { global.FLOQRChromeScheme?.applyDocument?.(); } catch (_) { /* ignore */ }
      if (resync) scrollTranscriptAfterPaint(el);
    };
    const needsCatalog = list.some(row => isRoomPayload(row) || isPlacePayload(row))
      && window.FLOQRSmartVisuals?.ensureCatalog;
    if (needsCatalog && !catalogReady()) {
      window.FLOQRSmartVisuals.ensureCatalog().then(() => paint(true), () => paint(true));
      return;
    }
    paint(false);
  }

  function shoutPreviewHost() {
    return global.document?.getElementById("botDeeShoutOutPreviewDock") || null;
  }

  function isLiveShoutPreview(view) {
    if (!isShoutOutPayload(view)) return false;
    const mode = String(view.mode || "draft");
    return mode === "draft" || mode === "checkout" || mode === "ready";
  }

  function clearShoutOutPreviewDock() {
    const el = shoutPreviewHost();
    if (!el) return;
    stopLive(el);
    el.hidden = true;
    el.classList.remove("is-open");
    el.innerHTML = "";
    el.__floqrSmartViews = [];
    el.__floqrDockViews = [];
    global.document?.body?.classList.remove("botdee-so-dock-open");
    if (cardPopShowing("shoutDock")) closeAllCardPops();
  }

  function dockShoutOutPreview(view) {
    const el = shoutPreviewHost();
    if (!el || !isLiveShoutPreview(view)) {
      if (!isLiveShoutPreview(view)) clearShoutOutPreviewDock();
      return false;
    }
    el.hidden = false;
    el.classList.add("is-open");
    global.document?.body?.classList.add("botdee-so-dock-open");
    el.__floqrDockViews = [{...view, surface: "dock"}];
    if (el.closest && el.closest("[data-session-popout-canvas]")) {
      mount(el, el.__floqrDockViews);
      return true;
    }
    // Card links: one-line bar above the composer; the live ShoutOut card opens in the × layer.
    stopLive(el);
    el.innerHTML = dockLinkHtml("ShoutOut", String(view.locationName || view.clubName || view.templateLabel || "").slice(0, 60), "");
    el.querySelector("[data-dock-link]")?.addEventListener("click", event => {
      event.preventDefault();
      openCardPop({kind: "shoutDock"}, event.currentTarget);
    });
    repaintCardPop("shoutDock");
    return true;
  }

  function applyShoutOutPreviewFromViews(views) {
    const list = Array.isArray(views) ? views : [];
    const shouts = list.filter(isShoutOutPayload);
    const live = shouts.find(isLiveShoutPreview);
    if (live) {
      dockShoutOutPreview(live);
      return {docked: true, inline: list.filter(row => !isShoutOutPayload(row))};
    }
    if (shouts.some(row => String(row.mode || "") === "submitted" || row.shoutoutId)) {
      clearShoutOutPreviewDock();
      return {docked: false, inline: list};
    }
    if (shouts.length) clearShoutOutPreviewDock();
    return {docked: false, inline: list};
  }

  /* ---- Card links (owner spec, Dec 10 2026): the chat transcript shows one line per SMART card;
     tapping it opens the full card in a frameless × layer above BOT DEE (same layer as web answers).
     Closing only hides the layer. Docked VIP reserV / ShoutOut previews become one-line bars too. ---- */
  function isCardPopHost(el) {
    return !!el?.closest?.("[data-card-pop]");
  }

  function isTranscriptCardHost(el) {
    if (!el?.closest || isCardPopHost(el)) return false;
    if (el.closest("[data-session-popout-canvas]")) return false;
    return !!el.closest("#botDeeTranscript");
  }

  /** Kinds that are already one-line links (minis, Room SMARTreservation) or run their own pop-out (Room). */
  function keepsInlineCard(payload) {
    return isMiniPayload(payload) || isReservationRoomPayload(payload) || isRoomPayload(payload);
  }

  function cardLinkKind(payload) {
    if (isVipPayload(payload)) return "VIP reserV";
    if (isShoutOutPayload(payload)) return "ShoutOut";
    if (isVersionPayload(payload)) return t("botdee.cardLink.version", "BOT DEE version");
    if (isFeaturesPayload(payload)) return t("botdee.cardLink.features", "FloqR features");
    if (peopleOf(payload)) return t("botdee.sc.cardLabel", "People SMARTcard");
    if (payload.kind === "venue") return t("botdee.mini.venue", "Venue SMARTview");
    if (payload.kind === "event") return t("botdee.mini.event", "Event SMARTview");
    return t("botdee.pop.placeTitle", "Place SMARTview");
  }

  function cardLinkTitle(payload) {
    const people = peopleOf(payload);
    const pd = payload.floqrPublicData || {};
    return String(
      (people && people.displayName)
      || payload.clubName || payload.venueName || payload.locationName
      || pd.placeFullName || payload.title || payload.subtitle || ""
    ).trim().slice(0, 90);
  }

  function renderCardLink(payload, index) {
    const kind = cardLinkKind(payload);
    const title = cardLinkTitle(payload);
    const open = t("botdee.cardLink.open", "Tap to open");
    return `<p class="botdee-sv-link-row"><button type="button" class="botdee-sv-link" data-card-link="${index}" aria-haspopup="dialog">
      <span class="botdee-sv-link-kind">${esc(kind)}</span>${title ? `<span class="botdee-sv-link-title">${esc(title)}</span>` : ""}
      <span class="botdee-sv-link-open">${esc(open)} ›</span></button></p>`;
  }

  /* ---- Card layers (s3.4.011) ----
     Frameless × layers over the BOT DEE chat. They stack: a multiPeople / multiVenue SMARTsearch layer lists
     minis, and a mini opens its full SMARTview in a layer above it. × or Esc closes the top layer only, so the
     patron lands back on the list, then on the chat. Closing never changes the chat turn. */
  const CARD_POP_Z = 2147483000;
  const cardLayers = [];

  function topCardLayer() {
    return cardLayers.length ? cardLayers[cardLayers.length - 1] : null;
  }

  function createCardLayer(depth) {
    const doc = global.document;
    const pop = doc.createElement("div");
    pop.className = "botdee-web-pop botdee-card-pop";
    pop.style.zIndex = String(CARD_POP_Z + depth);
    pop.setAttribute("data-card-depth", String(depth));
    pop.innerHTML = `<div class="botdee-web-pop-sheet" role="dialog" aria-modal="true">
        <button type="button" class="botdee-web-pop-x" data-card-pop-close>×</button>
        <div class="botdee-web-pop-body botdee-sv-host" data-card-pop tabindex="-1"></div>
      </div>`;
    pop.addEventListener("click", event => {
      if (event.target === pop || event.target.closest("[data-card-pop-close]")) closeCardPop();
    });
    pop.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeCardPop();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = popoutFocusable(pop);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    doc.body.appendChild(pop);
    return pop;
  }

  function searchGroupLabel(group, count) {
    return group === "venue"
      ? t("botdee.search.multiVenue", "multiVenue SMARTsearch")
      : t("botdee.search.multiPeople", "multiPeople SMARTsearch");
  }

  function searchCountLabel(group, count) {
    return (group === "venue"
      ? t("botdee.search.venueCount", "{count} venues")
      : t("botdee.search.peopleCount", "{count} people")).replace("{count}", String(count));
  }

  /** Paint a multiPeople / multiVenue SMARTsearch list of minis into a layer body. */
  function paintSearchLayer(body, source) {
    const rows = Array.isArray(source.rows) ? source.rows : [];
    body.innerHTML = `<section class="botdee-sv-search" data-search-group="${esc(source.group)}">
        <header class="botdee-sv-search-head">
          <h3 class="botdee-sv-search-title">${esc(searchGroupLabel(source.group))}</h3>
          <p class="botdee-sv-search-count">${esc(searchCountLabel(source.group, rows.length))}</p>
        </header>
        <div class="botdee-sv-search-grid">${rows.map((row, i) => searchMiniHtml(row, i)).join("")}</div>
      </section>`;
    bindSearchMinis(body, rows);
  }

  /** source: {kind:"views", views, peopleSearch} | {kind:"search", group, rows} | {kind:"vipDock"} | {kind:"shoutDock"} */
  function paintCardPop(source, layer) {
    const target = layer || topCardLayer();
    if (!target) return;
    const body = target.pop.querySelector("[data-card-pop]");
    stopLive(body);
    body.classList.remove("botdee-vip-map-layer");
    if (source.kind === "vipMap") {
      paintVipMapLayer(body, source);
      return;
    }
    if (source.kind === "vipPass") {
      paintVipPassLayer(body, source);
      return;
    }
    if (source.kind === "vipDock") {
      if (!lastVipView) return;
      body.innerHTML = renderVipCard({...lastVipView, surface: "dock"});
      bindVipCard(body.querySelector(".botdee-sv-vip"), lastVipView);
      return;
    }
    if (source.kind === "shoutDock") {
      const dock = shoutPreviewHost();
      const view = dock && Array.isArray(dock.__floqrDockViews) ? dock.__floqrDockViews[0] : null;
      if (!view) return;
      mount(body, [view]);
      return;
    }
    if (source.kind === "search") {
      paintSearchLayer(body, source);
      return;
    }
    mount(body, source.views || [], source.peopleSearch);
  }

  /**
   * Open a card layer. Opened from inside a layer, it stacks above that layer; opened from anywhere else,
   * it replaces whatever layers were showing.
   */
  function openCardPop(source, from) {
    const doc = global.document;
    const stack = !!(from && isCardPopHost(from) && cardLayers.length);
    if (!stack) closeAllCardPops({restoreFocus: false});
    const pop = createCardLayer(cardLayers.length);
    const layer = {pop, source, back: from || doc.activeElement};
    cardLayers.push(layer);
    const label = source.kind === "search" ? searchGroupLabel(source.group) : t("botdee.cardLink.dialog", "SMART card");
    pop.querySelector(".botdee-web-pop-sheet")?.setAttribute("aria-label", label);
    pop.querySelector("[data-card-pop-close]")?.setAttribute("aria-label", t("botdee.web.close", "Close"));
    paintCardPop(source, layer);
    doc.documentElement.classList.add("botdee-web-pop-open");
    try { pop.querySelector("[data-card-pop-close]").focus(); } catch (_) { /* ignore */ }
  }

  function dropCardLayer(layer) {
    const body = layer.pop.querySelector("[data-card-pop]");
    if (body) {
      stopLive(body);
      body.innerHTML = "";
    }
    if (layer.source && layer.source.kind === "vipDock") stopHoldClock();
    layer.pop.remove();
  }

  /** Dismiss only the top layer — the chat turn, its views and any live draft stay. */
  function closeCardPop() {
    const layer = cardLayers.pop();
    if (!layer) return;
    dropCardLayer(layer);
    if (!cardLayers.length) global.document.documentElement.classList.remove("botdee-web-pop-open");
    const back = layer.back;
    if (back && back.isConnected && typeof back.focus === "function") {
      try { back.focus({preventScroll: true}); } catch (_) { back.focus(); }
    }
  }

  function closeAllCardPops(opts) {
    const first = cardLayers.length ? cardLayers[0].back : null;
    while (cardLayers.length) dropCardLayer(cardLayers.pop());
    global.document.documentElement.classList.remove("botdee-web-pop-open");
    if (opts && opts.restoreFocus === false) return;
    if (first && first.isConnected && typeof first.focus === "function") {
      try { first.focus({preventScroll: true}); } catch (_) { first.focus(); }
    }
  }

  function cardPopShowing(kind) {
    return cardLayers.some(layer => layer.source && layer.source.kind === kind);
  }

  /** Repaint a showing dock layer in place (VIP hold clock, ShoutOut draft changes). */
  function repaintCardPop(kind) {
    const layer = cardLayers.find(row => row.source && row.source.kind === kind);
    if (layer) paintCardPop(layer.source, layer);
  }

  /* ---- People / venue search results in chat (s3.4.011) ----
     1–2 matches: Mini SMARTview cards inline in the reply. 3+ matches: one multiPeople / multiVenue SMARTsearch
     link that opens a layer of minis. Any mini opens its full SMARTview in a layer above. */
  const INLINE_MINI_MAX = 2;

  function searchGroupOf(payload) {
    if (!payload || typeof payload !== "object") return "";
    if (isPeopleMiniPayload(payload)) return "people";
    if (isVenueMiniPayload(payload)) return "venue";
    if (isMiniPayload(payload)) return "";
    if (isVipPayload(payload) || isShoutOutPayload(payload) || isVersionPayload(payload) || isFeaturesPayload(payload)) return "";
    if (peopleOf(payload)) return "people";
    if (payload.kind === "venue") return "venue";
    return "";
  }

  /** {mini, full} for a people/venue payload (full or mini). */
  function searchRow(payload) {
    if (isMiniPayload(payload)) return {mini: payload, full: payload.peopleView || payload.placeView || null};
    return {mini: miniFromFull(payload), full: payload};
  }

  function searchMiniHtml(row, index) {
    const mini = row && row.mini;
    if (!mini) return "";
    const html = isPeopleMiniPayload(mini) ? renderPeopleMiniCard(mini) : renderVenueMiniCard(mini);
    /* These minis open a card layer, never the session pop-out. */
    return html.replace(/data-session-open="[^"]*"/, `data-search-mini="${index}" aria-haspopup="dialog"`);
  }

  function bindSearchMinis(root, rows) {
    root.querySelectorAll("[data-search-mini]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        const row = rows[Number(btn.getAttribute("data-search-mini"))];
        if (!row || !row.full) return;
        openCardPop({kind: "views", views: [row.full]}, btn);
      });
    });
  }

  function renderSearchLink(group, count, index) {
    const open = t("botdee.cardLink.open", "Tap to open");
    return `<p class="botdee-sv-link-row"><button type="button" class="botdee-sv-link botdee-sv-search-link" data-search-link="${index}" aria-haspopup="dialog">
      <span class="botdee-sv-link-kind">${esc(searchGroupLabel(group))}</span><span class="botdee-sv-link-title">${esc(searchCountLabel(group, count))}</span>
      <span class="botdee-sv-link-open">${esc(open)} ›</span></button></p>`;
  }

  /**
   * Split a reply's views into render parts: {type:"card"|"link"|"minis"|"search", ...}.
   * Pure; exported for tests.
   */
  function planChatCards(list) {
    const rows = Array.isArray(list) ? list : [];
    const groups = {people: [], venue: []};
    rows.forEach(payload => {
      const group = searchGroupOf(payload);
      if (group) groups[group].push(searchRow(payload));
    });
    const parts = [];
    const placed = {people: false, venue: false};
    rows.forEach((payload, index) => {
      const group = searchGroupOf(payload);
      if (group) {
        if (placed[group]) return;
        placed[group] = true;
        const found = groups[group].filter(row => row.mini);
        if (!found.length) return;
        parts.push(found.length > INLINE_MINI_MAX
          ? {type: "search", group, rows: found}
          : {type: "minis", group, rows: found});
        return;
      }
      parts.push(keepsInlineCard(payload) ? {type: "card", payload, index} : {type: "link", payload, index});
    });
    return parts;
  }

  function paintCardLinks(el, list, peopleSearch) {
    stopLive(el);
    el.__floqrSmartViews = list;
    el.__floqrPeopleSearch = peopleSearch || el.__floqrPeopleSearch || null;
    const inline = [];
    const parts = planChatCards(list);
    const html = parts.map((part, partIndex) => {
      if (part.type === "card") {
        inline.push(part.payload);
        return renderCard(part.payload);
      }
      if (part.type === "link") return renderCardLink(part.payload, part.index);
      if (part.type === "search") return renderSearchLink(part.group, part.rows.length, partIndex);
      return `<div class="botdee-sv-mini-row" data-search-part="${partIndex}">${part.rows.map(searchMiniHtml).join("")}</div>`;
    }).join("");
    const meta = el.__floqrPeopleSearch || {};
    el.innerHTML = html + (meta.hasMore
      ? `<p class="botdee-sc-more"><button type="button" class="botdee-sv-action" data-sc-more>${esc(t("botdee.sc.moreResults", "Show more people"))}</button></p>`
      : "");
    bindMore(el, meta);
    el.querySelectorAll("[data-card-link]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        const payload = list[Number(btn.getAttribute("data-card-link"))];
        if (!payload) return;
        openCardPop({kind: "views", views: [payload]}, btn);
      });
    });
    el.querySelectorAll("[data-search-link]").forEach(btn => {
      btn.addEventListener("click", event => {
        event.preventDefault();
        const part = parts[Number(btn.getAttribute("data-search-link"))];
        if (part) openCardPop({kind: "search", group: part.group, rows: part.rows}, btn);
      });
    });
    el.querySelectorAll("[data-search-part]").forEach(row => {
      const part = parts[Number(row.getAttribute("data-search-part"))];
      if (part) bindSearchMinis(row, part.rows);
    });
    if (!inline.length) return;
    const rsvRows = inline.filter(isReservationRoomPayload);
    el.querySelectorAll(".botdee-sv-rsv-mini").forEach((card, i) => bindReservationMiniCard(card, rsvRows[i] || lastRsvView));
    const own = selector => [...el.querySelectorAll(selector)].filter(card => !card.querySelector("[data-search-mini]"));
    let placeMiniIndex = 0;
    const placeMinis = inline.filter(isPlaceMiniPayload);
    own(".botdee-sv-place-mini").forEach(card => {
      bindPlaceMiniCard(card, placeMinis[placeMiniIndex] || {});
      placeMiniIndex += 1;
    });
    let peopleMiniIndex = 0;
    const peopleMinis = inline.filter(isPeopleMiniPayload);
    own(".botdee-sv-people-mini").forEach(card => {
      bindPeopleMiniCard(card, peopleMinis[peopleMiniIndex] || {});
      peopleMiniIndex += 1;
    });
    const miniRows = inline.filter(isMiniPayload);
    own("[data-mini]").forEach((card, i) => bindMiniPayload(card, miniRows[i]));
    el.querySelectorAll(".botdee-sv-room").forEach(card => bindRoomCard(card));
    bindSessionOpen(el);
    if (minisEnabled()) paintUsedMinis();
    consumeRoomPopout(el, list);
  }

  function dockLinkHtml(kind, title, status) {
    const open = t("botdee.cardLink.open", "Tap to open");
    return `<button type="button" class="botdee-sv-link botdee-sv-dock-link" data-dock-link aria-haspopup="dialog">
      <span class="botdee-sv-link-kind">${esc(kind)}</span>${title ? `<span class="botdee-sv-link-title">${esc(title)}</span>` : ""}${
      status ? `<span class="botdee-sv-link-status">${esc(status)}</span>` : ""}
      <span class="botdee-sv-link-open">${esc(open)} ›</span></button>`;
  }

  function paintHost(el, list, peopleSearch) {
    if (isTranscriptCardHost(el)) {
      if (minisEnabled()) {
        list = applyChatMiniRule(list).filter(row => !(isMiniPayload(row) && isUsedMini(row)));
      }
      paintCardLinks(el, list, peopleSearch);
      return;
    }
    if (minisEnabled()) {
      list = applyChatMiniRule(list).filter(row => !(isMiniPayload(row) && isUsedMini(row)));
    }
    stopLive(el);
    el.__floqrSmartViews = list;
    el.__floqrPeopleSearch = peopleSearch || el.__floqrPeopleSearch || null;
    const meta = el.__floqrPeopleSearch || {};
    const more = meta.hasMore
      ? `<p class="botdee-sc-more"><button type="button" class="botdee-sv-action" data-sc-more>${esc(t("botdee.sc.moreResults", "Show more people"))}</button></p>`
      : "";
    el.innerHTML = list.map(renderCard).join("") + more || `<p class="sub small">${esc(t("botdee.libraryEmpty", "No saved SMARTviews yet."))}</p>`;
    wireActionLinks(el);
    bindPlaceTabs(el);
    el.querySelectorAll(".botdee-sv-version").forEach(card => bindVersionCard(card));
    const featureHosts = el.querySelectorAll(".floqr-fsv-inline-host");
    let featureIndex = 0;
    list.forEach(payload => {
      if (!isFeaturesPayload(payload)) return;
      const host = featureHosts[featureIndex];
      featureIndex += 1;
      if (host && global.FLOQRFeaturesSmartView?.mountPayload) {
        host.setAttribute("data-fsv-layout", "inline");
        global.FLOQRFeaturesSmartView.mountPayload(host, payload);
      }
    });
    const rsvRows = list.filter(isReservationRoomPayload);
    el.querySelectorAll(".botdee-sv-rsv-mini").forEach((card, i) => bindReservationMiniCard(card, rsvRows[i] || lastRsvView));
    let placeMiniIndex = 0;
    const placeMinis = list.filter(isPlaceMiniPayload);
    el.querySelectorAll(".botdee-sv-place-mini").forEach(card => {
      bindPlaceMiniCard(card, placeMinis[placeMiniIndex] || {});
      placeMiniIndex += 1;
    });
    let peopleMiniIndex = 0;
    const peopleMinis = list.filter(isPeopleMiniPayload);
    el.querySelectorAll(".botdee-sv-people-mini").forEach(card => {
      bindPeopleMiniCard(card, peopleMinis[peopleMiniIndex] || {});
      peopleMiniIndex += 1;
    });
    const miniRows = list.filter(isMiniPayload);
    el.querySelectorAll("[data-mini]").forEach((card, i) => bindMiniPayload(card, miniRows[i]));
    el.querySelectorAll(".botdee-sv-room").forEach(card => bindRoomCard(card));
    bindPlacePopout(el);
    bindSessionOpen(el);
    if (minisEnabled()) paintUsedMinis();
    el.querySelectorAll(".botdee-sv-shoutout").forEach(card => bindShoutOutCard(card));
    const vipViews = list.filter(isVipPayload);
    let vipIndex = 0;
    el.querySelectorAll(".botdee-sv-vip").forEach(card => {
      bindVipCard(card, vipViews[vipIndex] || {});
      vipIndex += 1;
    });
    const cards = el.querySelectorAll(".botdee-sv-people");
    let index = 0;
    list.forEach(payload => {
      if (!peopleOf(payload)) return;
      const card = cards[index];
      index += 1;
      if (!card) return;
      if (isCompactCard(payload)) bindCompactCard(card, payload, el);
      else bindPeopleCard(card, payload);
    });
    bindMore(el, meta);
    const unsubs = [];
    list.forEach(payload => {
      const uid = subjectUidOf(payload);
      if (uid) unsubs.push(listenSubject(el, uid));
    });
    liveByHost.set(el, unsubs);
    consumeRoomPopout(el, list);
  }

  if (global.document) bindOverlayDocument(global.document);
  bindSessionPopoutChrome();
  bindVipPopoutListener();
  if (global.document && !global.__floqrSmartViewChromeBound) {
    global.__floqrSmartViewChromeBound = true;
    global.addEventListener("floqr-chrome-change", () => {
      /* Site Chrome tokens restyle in place — do not remount or drop drafts. */
    });
  }

  global.FLOQRBotDeeSmartView = {
    renderCard,
    renderPlaceCard,
    isPlacePayload,
    renderPeopleCard,
    renderCompactPeopleCard,
    renderVersionCard,
    isFeaturesPayload,
    renderFeaturesCard,
    renderRoomCard,
    renderReservationMiniCard,
    renderVenueMiniCard,
    renderVenueCard,
    renderEventMiniCard,
    miniFromFull,
    applyChatMiniRule,
    isMiniPayload,
    usedMinis: () => usedMinis.slice(),
    clearUsedMinis,
    __roomPopouts: {renderCollabStrip, openFloorPlanPopout, openSharedPaymentPopout, openPaymentStartPopout},
    __reservation: {withoutRoomRefreshes, isRoomRefreshPayload, latestRoomView: () => lastRsvView, vipMapHref, pickVipReservation},
    vipSelectionReady,
    vipSelectionSummary,
    restoreVipCard,
    __vipCardStore: {saveVipCard, storedVipCard, forgetVipCard, vipCardExpiresAtMs, VIP_CARD_STORE},
    vipViewFromViews: views => {
      const list = Array.isArray(views) ? views : [];
      const vip = list.find(isVipPayload);
      if (vip) return vip;
      const rsv = list.find(isReservationRoomPayload);
      return rsv && rsv.vip && isVipPayload(rsv.vip) ? rsv.vip : null;
    },
    isVersionPayload,
    isRoomPayload,
    isReservationRoomPayload,
    isShoutOutPayload,
    renderShoutOutCard,
    shoutOutLedSrc,
    patchShoutOutLedSrc,
    dockShoutOutPreview,
    clearShoutOutPreviewDock,
    applyShoutOutPreviewFromViews,
    isVipPayload,
    renderVipCard,
    dockVipPreview,
    clearVipPreviewDock,
    applyVipPreviewFromViews,
    isLiveShoutPreview,
    localVersionPayload,
    peopleHeroMedia,
    isCompactCard,
    mount,
    openSessionPopout,
    closeSessionPopout,
    openCardPop,
    closeCardPop,
    closeAllCardPops,
    planChatCards,
    armRoomPopout,
    sessionPopoutOpen,
    resolveSameOriginHref,
    wireActionLinks,
    captureChatState,
    restoreChatState,
    tagsForPeople,
    currentOverlaySession,
    rememberOverlaySession,
    advanceOverlayMedia
  };
})(window);
