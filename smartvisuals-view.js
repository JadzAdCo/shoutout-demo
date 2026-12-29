/* SMARTvisuals renderer — Search SMARTnotification + Room SMARTview.
   Scenic art via <img>. Stencils via <img> (currentColor not inherited on img — CSS filter).
   Ads: labeled mock fill from authorized tags via getSmartVisualAdPolicy / resolver.selectAd.
   AdSense is never loaded. */
(function (root) {
  "use strict";
  if (root.FLOQRSmartVisuals) return;

  const t = (key, fallback, vars) => {
    try {
      const out = root.FLOQRI18n?.t?.(key, vars);
      if (out && out !== key) return out;
    } catch (_) {}
    let text = fallback;
    if (vars && typeof vars === "object") {
      Object.keys(vars).forEach(name => {
        text = String(text).replace(new RegExp("\\{" + name + "\\}", "g"), String(vars[name]));
      });
    }
    return text;
  };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  }[c]));

  const DEMO_QUERY = "smartvisualInvite";
  const ADS_ENABLED = false;

  function resolver() {
    return root.FLOQRSmartVisualsResolver;
  }

  function catalog() {
    return root.FLOQRSmartVisualsCatalog || resolver()?.loadCatalog?.();
  }

  function ensureCatalog() {
    if (root.FLOQRSmartVisualsCatalog) return Promise.resolve(root.FLOQRSmartVisualsCatalog);
    return fetch("./smartvisuals/catalog.json", {credentials: "same-origin"})
      .then(res => {
        if (!res.ok) throw new Error("catalog");
        return res.json();
      })
      .then(data => {
        root.FLOQRSmartVisualsCatalog = data;
        return data;
      })
      .catch(() => null);
  }

  function syntheticCancun() {
    return {
      demo: true,
      sourceKind: "authorized-room",
      title: "Cancun Trip",
      description: t("sv.cancunBlurb", "Let's plan our Cancun trip together with BOT-DEE."),
      hostName: "Damon",
      hostInitials: "D",
      inviteeLine: t("sv.invitedYou", "{name} invited you to join a Mingl Room.").replace("{name}", "Damon"),
      scheduledLabel: t("sv.todayTime", "Today, 7:00 PM ET"),
      participantCount: 5,
      liveInRoom: true,
      capabilities: ["itinerary", "reservations", "tickets", "friends", "services"],
      participants: [
        {name: "Damon", initials: "D", status: "accepted", you: false},
        {name: t("sv.you", "You"), initials: "Y", status: "live", you: true},
        {name: "Lisa K.", initials: "LK", status: "accepted"},
        {name: "Mike T.", initials: "MT", status: "pending"},
        {name: "Sarah J.", initials: "SJ", status: "declined"}
      ]
    };
  }

  function statusLabel(status) {
    const map = {
      accepted: t("sv.statusAccepted", "Accepted"),
      live: t("sv.statusLive", "Live"),
      pending: t("sv.statusPending", "Pending"),
      declined: t("sv.statusDeclined", "Declined")
    };
    return map[status] || status;
  }

  function resolveVisual(payload) {
    const r = resolver();
    if (!r) {
      return {
        backgroundUrl: "./smartvisuals/backgrounds/mingl-room.svg",
        stencilUrl: "./smartvisuals/stencils/people.svg",
        backgroundId: "bg-mingl-room",
        stencilId: "st-people",
        tags: [],
        reasonCode: "resolver-missing",
        modelCalls: 0
      };
    }
    const selection = r.resolve({
      title: payload.title,
      description: payload.description,
      sourceKind: payload.sourceKind || "authorized-room",
      override: payload.override
    }, catalog());
    const urls = r.urlsFor(selection, catalog());
    const bust = url => {
      if (!url || /[?&]v=/.test(url)) return url;
      return `${url}${url.includes("?") ? "&" : "?"}v=s3.3.072`;
    };
    urls.backgroundUrl = bust(urls.backgroundUrl);
    urls.stencilUrl = bust(urls.stencilUrl);
    return {...selection, ...urls};
  }

  function looksLikeRoomPrompt(raw) {
    const s = String(raw || "").trim().toLowerCase();
    if (!s) return false;
    return /^(open|create|start|make|launch|show)\b/.test(s) || /\broom smart(?:view|\s*card)\b/.test(s);
  }

  function displayTitle(payload, visual) {
    const raw = String((payload && payload.title) || "").trim();
    const placeId = visual && Array.isArray(visual.placeIds) ? visual.placeIds[0] : "";
    const fashionOrEvent = visual && (visual.category === "fashion" || visual.category === "event");
    if (placeId && looksLikeRoomPrompt(raw) && !fashionOrEvent) {
      const label = resolver()?.humanizePlace?.(placeId);
      if (label) return label;
    }
    return raw || t("sv.untitled", "Mingl Room");
  }

  function displayDescription(payload, title) {
    const raw = String((payload && payload.description) || "").trim();
    if (!raw || !title || !looksLikeRoomPrompt(raw) || looksLikeRoomPrompt(title)) return raw;
    return /\breserv/.test(raw.toLowerCase())
      ? `Let's plan reservations in ${title} with BOT DEE.`
      : `Let's plan in ${title} with BOT DEE.`;
  }

  function pillHtml(visual, payload) {
    const tags = Array.isArray(visual.tags) ? visual.tags : [];
    const hay = `${(payload && payload.title) || ""} ${(payload && payload.description) || ""}`.toLowerCase();
    const show = [];
    const push = (label, icon) => {
      if (!label || show.some(row => String(row.label).toLowerCase() === String(label).toLowerCase())) return;
      show.push({label, icon});
    };
    const placeIds = Array.isArray(visual.placeIds) ? visual.placeIds : [];
    placeIds.slice(0, 2).forEach(id => {
      const label = resolver()?.humanizePlace?.(id);
      push(label, visual.stencilUrl || "./smartvisuals/stencils/location.svg");
    });
    if (visual.category === "travel" || tags.includes("travel")) {
      push(t("sv.tagTravel", "Travel"), visual.stencilUrl || "./smartvisuals/stencils/flight.svg");
    }
    if (visual.category === "fashion" || tags.includes("fashion")) {
      push(t("sv.tagFashion", "Fashion"), "./smartvisuals/stencils/fashion.svg");
    }
    if (tags.includes("planning") || visual.category === "travel") {
      push(t("sv.tagPlanning", "Planning"), "./smartvisuals/stencils/calendar.svg");
    }
    if (tags.includes("reservation") || tags.includes("reservations") || /\breserv/.test(hay)) {
      push(t("sv.tagReservations", "Reservations"), "./smartvisuals/stencils/reservation.svg");
    }
    if (!show.length) {
      push(t("sv.tagRoom", "Mingl Room"), "./smartvisuals/stencils/people.svg");
    }
    return show.slice(0, 3).map(row => (
      `<span class="sv-pill"><img src="${esc(row.icon)}" alt=""/>${esc(row.label)}</span>`
    )).join("");
  }

  function placeCardsFor(payload, visual) {
    const given = Array.isArray(payload && payload.placeCards) ? payload.placeCards : [];
    if (given.length) return given.slice(0, 4);
    const ids = visual && Array.isArray(visual.placeIds) ? visual.placeIds : [];
    const r = resolver();
    if (!r || !ids.length) return [];
    return ids.slice(0, 2).map(id => {
      const title = r.humanizePlace?.(id) || id;
      return {
        kind: "venue",
        title,
        summary: `${title} · Place SMARTview`,
        floqrPublicData: {
          city: title,
          smartBackgroundId: visual.backgroundId || "",
          smartStencilId: visual.stencilId || "",
          smartTags: Array.isArray(visual.tags) ? visual.tags : []
        }
      };
    });
  }

  function renderPlaceNotifyCard(card) {
    const r = resolver();
    const visual = r && typeof r.resolvePlaceCard === "function"
      ? r.resolvePlaceCard(card, catalog())
      : {backgroundId: "", stencilId: "", tags: []};
    const urls = r && typeof r.urlsFor === "function"
      ? r.urlsFor({
        backgroundId: visual.backgroundId,
        stencilId: visual.stencilId
      }, catalog())
      : {};
    const tags = Array.isArray(visual.tags) && visual.tags.length
      ? visual.tags
      : (card.floqrPublicData && Array.isArray(card.floqrPublicData.smartTags) ? card.floqrPublicData.smartTags : []);
    const tagList = tags.slice(0, 4);
    const tagAttr = tagList.length ? ` data-sv-place-tag-list="${esc(JSON.stringify(tagList))}"` : "";
    const bg = urls.backgroundUrl
      ? ` style="--sv-place-bg:url('${esc(urls.backgroundUrl)}')"`
      : "";
    const stencil = urls.stencilUrl
      ? `<img class="sv-place-stencil" src="${esc(urls.stencilUrl)}" alt="" width="22" height="22"/>`
      : "";
    return `<article class="sv-place-card" data-kind="${esc(card.kind || "venue")}" data-sv-bg="${esc(visual.backgroundId || "")}" data-sv-st="${esc(visual.stencilId || "")}"${tagAttr}${bg}>
      <p class="sv-place-kind">Place SMARTview</p>
      <h3>${esc(card.title || "")}</h3>
      ${card.summary ? `<p class="sv-place-blurb">${esc(card.summary)}</p>` : ""}
      ${stencil}
    </article>`;
  }

  function placeCardsHtml(payload, visual) {
    const cards = placeCardsFor(payload, visual);
    if (!cards.length) return "";
    return `<div class="sv-place-cards" data-sv-place-cards>${cards.map(renderPlaceNotifyCard).join("")}</div>`;
  }

  function peopleHtml(payload) {
    const people = Array.isArray(payload.participants) ? payload.participants : [];
    if (!people.length) {
      return `<p class="sv-blurb">${esc(t("sv.noParticipants", "Participant names appear only for room members."))}</p>`;
    }
    return `<div class="sv-people">${people.map(p => `
      <div class="sv-person" data-status="${esc(p.status || "pending")}">
        <div class="sv-avatar" aria-hidden="true">${p.photoUrl ? `<img src="${esc(p.photoUrl)}" alt=""/>` : esc(p.initials || "?")}</div>
        <span>${esc(p.name || "")}</span>
        <span class="sv-status">${esc(statusLabel(p.status))}</span>
      </div>`).join("")}</div>`;
  }

  function capabilityHtml() {
    const chips = [
      {id: "itinerary", label: t("sv.capItinerary", "Plan Itinerary"), icon: "calendar"},
      {id: "reservations", label: t("sv.capReservations", "Make Reservations"), icon: "reservation"},
      {id: "tickets", label: t("sv.capTickets", "Get Tickets"), icon: "ticket"},
      {id: "friends", label: t("sv.capFriends", "Coordinate with Friends"), icon: "people"},
      {id: "services", label: t("sv.capServices", "Execute More Services"), icon: "route"}
    ];
    return `<div class="sv-chips">${chips.map(c => `
      <button type="button" class="sv-chip" data-sv-cap="${esc(c.id)}" disabled>
        <img src="./smartvisuals/stencils/${esc(c.icon)}.svg" alt=""/>
        ${esc(c.label)}
      </button>`).join("")}</div>`;
  }

  function packagedAdPolicy() {
    return resolver()?.adPolicy?.() || {
      adsEnabled: false,
      adsenseApproved: false,
      mockFill: true,
      emptyWhen: ["private-source-denied", "prompt-injection-ignored", "private-chat", "privateChat"]
    };
  }

  function selectAdFor(visual, payload) {
    const r = resolver();
    const policy = (payload && payload.adPolicy) || packagedAdPolicy();
    if (!r || typeof r.selectAd !== "function") {
      return {fill: false, reasonCode: "ad-resolver-missing", mock: true, liveInventory: false, advertiser: null};
    }
    return r.selectAd(visual || {}, policy);
  }

  function adSlotHtml(payload, visual, opts) {
    if (payload && payload.hideAd === true) return "";
    const ad = selectAdFor(visual, payload);
    const compact = opts && opts.compact === true;
    if (!ad || ad.fill !== true) {
      return `<aside class="sv-ad is-empty" data-sv-ad data-sv-ad-reason="${esc(ad && ad.reasonCode || "ad-policy-empty")}" hidden>
        <span class="sv-ad-label">${esc(t("sv.adLabel", "Ad"))}</span>
      </aside>`;
    }
    const urls = resolver()?.urlsFor?.({
      backgroundId: ad.backgroundId || (visual && visual.backgroundId),
      stencilId: ad.stencilId || (visual && visual.stencilId)
    }, catalog()) || {};
    const kicker = t(ad.kickerKey, ad.category === "travel" ? t("sv.adTravelPartner", "Travel partner") : "Mingl Room");
    const headline = t(ad.headlineKey, ad.placeLabel ? `Fly to ${ad.placeLabel}` : "Plan together", ad.headlineVars);
    const sub = t(ad.subKey, "Exclusive Mingl Room Deals");
    const disclaimer = t(ad.disclaimerKey, "Sample placement — not a live offer or booked inventory.");
    const thumb = urls.backgroundUrl || (visual && visual.backgroundUrl) || "./smartvisuals/backgrounds/mingl-room.svg";
    const stencil = urls.stencilUrl || "./smartvisuals/stencils/people.svg";
    return `<aside class="sv-ad${compact ? " is-compact" : ""}" data-sv-ad data-sv-ad-reason="${esc(ad.reasonCode || "")}" data-sv-ad-cat="${esc(ad.category || "")}" aria-label="${esc(t("sv.adLabel", "Ad"))}">
      <span class="sv-ad-label">${esc(t("sv.adLabel", "Ad"))}</span>
      <div class="sv-ad-art" aria-hidden="true">
        <img class="sv-ad-bg" src="${esc(thumb)}" alt=""/>
        <img class="sv-ad-stencil" src="${esc(stencil)}" alt=""/>
      </div>
      <div class="sv-ad-body">
        <span class="sv-ad-kicker">${esc(kicker)}</span>
        <strong class="sv-ad-headline">${esc(headline)}</strong>
        <span class="sv-ad-sub">${esc(sub)}</span>
        <small class="sv-ad-disclaimer">${esc(disclaimer)}</small>
      </div>
    </aside>`;
  }

  function renderNotification(payload) {
    const visual = resolveVisual(payload);
    const count = Number(payload.participantCount) || (payload.participants || []).length || 0;
    const title = displayTitle(payload, visual);
    const description = displayDescription(payload, title);
    /* Compact Search card matches the original phone SMARTnotification:
       header, thumbnail + title/blurb, time/participants, View Invitation / Not Now.
       Destination rooms attach compact Place SMARTview cards (Miami / catalog city).
       No labeled Ad on this compact card (Room overlay keeps it). Damon is demo-only. */
    return `<article class="sv-notify" data-sv="notification" data-reason="${esc(visual.reasonCode || "")}" data-bg="${esc(visual.backgroundId || "")}">
      <div class="sv-notify-head">
        <div class="sv-kicker">
          <span class="sv-people-mark" aria-hidden="true">
            <img class="sv-icon" src="./smartvisuals/stencils/people.svg" alt=""/>
          </span>
          <div>
            <div class="sv-kicker-title">${esc(t("sv.notifyTitle", "Mingl Room Invitation"))}</div>
            <span class="sv-kicker-sub">${esc(payload.inviteeLine || t("sv.youAreInvited", "You are invited to join a Mingl Room."))}</span>
          </div>
        </div>
        <button type="button" class="sv-close" data-sv-dismiss aria-label="${esc(t("sv.dismiss", "Close"))}">×</button>
      </div>
      ${payload.demo ? `<p class="sv-demo-flag sv-demo-flag-compact">${esc(t("sv.demoFlag", "Demo / synthetic — not a live invitation"))}</p>` : ""}
      <div class="sv-notify-body">
        <div class="sv-hero">
          <img class="sv-bg" src="${esc(visual.backgroundUrl)}" alt="${esc(t("sv.scenicAlt", "Scenic illustration for this room. Not a photograph."))}"/>
          <div class="sv-hero-scrim" aria-hidden="true"></div>
          <div class="sv-hero-copy">
            <div class="sv-pills">${pillHtml(visual, payload)}</div>
            <h2 class="sv-title">${esc(title)}</h2>
          </div>
        </div>
        <div class="sv-notify-copy">
          <p class="sv-blurb">${esc(description)}</p>
          ${placeCardsHtml(payload, visual)}
        </div>
      </div>
      <div class="sv-meta">
        <span class="sv-meta-item"><img src="./smartvisuals/stencils/calendar.svg" alt=""/><b>${esc(payload.scheduledLabel || t("sv.unscheduled", "Time to be confirmed"))}</b></span>
        <span class="sv-meta-item"><img src="./smartvisuals/stencils/people.svg" alt=""/><b>${esc(String(count))} ${esc(t("sv.participants", "Participants"))}</b></span>
      </div>
      <div class="sv-actions">
        <button type="button" class="sv-btn sv-btn-primary" data-sv-view>${esc(t("sv.viewInvitation", "View Invitation"))} →</button>
        <button type="button" class="sv-btn sv-btn-ghost" data-sv-later>${esc(t("sv.notNow", "Not Now"))}</button>
      </div>
    </article>`;
  }

  /**
   * Search SMARTnotification for a scheduled Translate room (s3.4.057): the host sees their room, an invited
   * friend sees the invite. "Chat now" invites never come here; they link straight into the room.
   */
  function renderTranslateNotification(payload) {
    const host = payload.hostName || t("sv.host", "Host");
    const mine = payload.viewerRole === "host";
    const when = (() => {
      try {
        return new Date(payload.scheduledStartMs).toLocaleString(undefined, {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
      } catch (_) { return ""; }
    })();
    const line = mine
      ? t("sv.translateMine", "You scheduled a Translate conversation.")
      : t("sv.translateInvite", "{name} invited you to a Translate conversation.", {name: host});
    const cta = payload.started
      ? t("sv.translateJoinNow", "Join now")
      : (mine ? t("sv.translateOpenRoom", "Open the room") : t("sv.translateView", "View invitation"));
    return `<article class="sv-notify" data-sv="translate-notification">
      <div class="sv-notify-head">
        <div class="sv-kicker">
          <span class="sv-people-mark" aria-hidden="true">
            <img class="sv-icon" src="./smartvisuals/stencils/people.svg" alt=""/>
          </span>
          <div>
            <div class="sv-kicker-title">${esc(t("sv.translateTitle", "Translate conversation"))}</div>
            <span class="sv-kicker-sub">${esc(line)}</span>
          </div>
        </div>
        <button type="button" class="sv-close" data-sv-dismiss aria-label="${esc(t("sv.dismiss", "Close"))}">×</button>
      </div>
      <div class="sv-meta">
        <span class="sv-meta-item"><img src="./smartvisuals/stencils/calendar.svg" alt=""/><b>${esc(when)}</b></span>
        <span class="sv-meta-item"><img src="./smartvisuals/stencils/people.svg" alt=""/><b>${esc(String(payload.participantCount || 1))} ${esc(t("sv.participants", "Participants"))}</b></span>
      </div>
      <div class="sv-actions">
        <button type="button" class="sv-btn sv-btn-primary" data-sv-join>${esc(cta)} →</button>
        <button type="button" class="sv-btn sv-btn-ghost" data-sv-later>${esc(t("sv.notNow", "Not Now"))}</button>
      </div>
    </article>`;
  }

  /* ---- Search SMARTnotification for a paid pass (s3.6.041) -------------------------------------------------
     BOT DEE's "Pass ready" strip shows for 30 seconds; after that the pass appears here until the night is over.
     It reads the card BOT DEE already keeps on this device (same key as botdee-smartview.js); nothing new is stored. */
  const PASS_CARD_KEY = "floqr.botdee.vipCard.v1";
  const PASS_STRIP_MS = 30 * 1000;
  const PASS_HREF = "./patron-portal.html?tab=feature-orders&sub=passes";

  function passRows(uid) {
    let row = null;
    try { row = JSON.parse(root.localStorage?.getItem(PASS_CARD_KEY) || "null"); } catch (_) { row = null; }
    const now = Date.now();
    if (!row || typeof row !== "object" || !uid || row.uid !== uid) return [];
    const view = row.view && typeof row.view === "object" ? row.view : {};
    if (String(view.mode || "") !== "pass") return [];
    if (!(Number(row.expiresAtMs) > now)) return [];
    if (!(Number(row.passSeenAtMs) > 0) || now < Number(row.passSeenAtMs) + PASS_STRIP_MS) return [];
    return [{
      venueName: String(view.venueName || view.clubName || view.locationName || "").slice(0, 80),
      table: String(view.sectionLabel || "").slice(0, 60),
      night: /^\d{4}-\d{2}-\d{2}$/.test(String(view.night || "")) ? String(view.night) : ""
    }];
  }

  function passLine(payload) {
    return [payload.venueName, payload.table, payload.night].filter(Boolean).join(", ");
  }

  function renderPassNotification(payload) {
    return `<article class="sv-notify" data-sv="pass-notification">
      <div class="sv-notify-head">
        <div class="sv-kicker">
          <span class="sv-people-mark" aria-hidden="true">
            <img class="sv-icon" src="./smartvisuals/stencils/calendar.svg" alt=""/>
          </span>
          <div>
            <div class="sv-kicker-title">${esc(t("sv.passTitle", "Pass ready"))}</div>
            <span class="sv-kicker-sub">${esc(passLine(payload))}</span>
          </div>
        </div>
        <button type="button" class="sv-close" data-sv-dismiss aria-label="${esc(t("sv.dismiss", "Close"))}">\u00d7</button>
      </div>
      <div class="sv-actions">
        <button type="button" class="sv-btn sv-btn-primary" data-sv-join>${esc(t("sv.passOpen", "Open pass"))} \u2192</button>
        <button type="button" class="sv-btn sv-btn-ghost" data-sv-later>${esc(t("sv.notNow", "Not Now"))}</button>
      </div>
    </article>`;
  }

  function mountPassPayload(host, payload) {
    host.innerHTML = renderPassNotification(payload);
    bindCard(host, payload, {
      onDismiss() { rememberDismiss(); host.hidden = true; host.innerHTML = ""; },
      onJoin() { location.href = PASS_HREF; }
    });
    host.hidden = false;
  }

  /* ---- Search SMARTnotification for an assigned shift (s3.6.039) --------------------------------------------
     A service member who is assigned a shift sees it on Search at once, with Approve and Decline. The shift,
     its status and who may answer all stay on the server (listScheduleShifts mineOnly, respondToScheduleShift);
     nothing is stored here. */
  function scheduleDay(ms) {
    try { return new Date(ms).toLocaleDateString(undefined, {weekday: "short", month: "short", day: "numeric"}); } catch (_) { return ""; }
  }

  function scheduleTime(ms) {
    try { return new Date(ms).toLocaleTimeString(undefined, {hour: "numeric", minute: "2-digit"}); } catch (_) { return ""; }
  }

  function scheduleLine(payload) {
    return t("sv.scheduleLine", "Shift: {venue}, {day}, {start}\u2013{end}", {
      venue: payload.venueName || payload.roleLabel || "",
      day: scheduleDay(payload.startsAtMs),
      start: scheduleTime(payload.startsAtMs),
      end: scheduleTime(payload.endsAtMs)
    });
  }

  function scheduleHref(payload) {
    const q = new URLSearchParams({tab: "work-calendar", shift: String(payload.id || ""), from: "search"});
    if (payload.ownerKey) q.set("owner", String(payload.ownerKey));
    return `./patron-portal.html?${q.toString()}`;
  }

  function renderScheduleNotification(payload) {
    return `<article class="sv-notify" data-sv="schedule-notification">
      <div class="sv-notify-head">
        <div class="sv-kicker">
          <span class="sv-people-mark" aria-hidden="true">
            <img class="sv-icon" src="./smartvisuals/stencils/calendar.svg" alt=""/>
          </span>
          <div>
            <div class="sv-kicker-title">${esc(t("sv.scheduleTitle", "Shift to confirm"))}</div>
            <span class="sv-kicker-sub">${esc(scheduleLine(payload))}</span>
          </div>
        </div>
        <button type="button" class="sv-close" data-sv-dismiss aria-label="${esc(t("sv.dismiss", "Close"))}">\u00d7</button>
      </div>
      <div class="sv-actions">
        <button type="button" class="sv-btn sv-btn-primary" data-sv-approve>${esc(t("sv.scheduleApprove", "Approve"))}</button>
        <button type="button" class="sv-btn sv-btn-ghost" data-sv-decline>${esc(t("sv.scheduleDecline", "Decline"))}</button>
      </div>
      <p class="sv-kicker-sub" data-sv-schedule-status role="status" aria-live="polite"></p>
    </article>`;
  }

  function scheduleRespond(host, payload, decision) {
    const fns = functionsForNotify();
    const call = fns?.httpsCallable?.("respondToScheduleShift");
    const status = host.querySelector("[data-sv-schedule-status]");
    if (!call) return;
    host.querySelectorAll("[data-sv-approve],[data-sv-decline]").forEach(b => { b.disabled = true; });
    call({shiftId: payload.id, decision, from: "search"}).then(() => {
      if (status) status.textContent = decision === "approve" ? t("sv.scheduleConfirmed", "Shift confirmed.") : t("sv.scheduleDeclined", "Shift declined.");
      host.querySelectorAll("[data-sv-approve],[data-sv-decline]").forEach(b => b.remove());
      setTimeout(() => { host.hidden = true; host.innerHTML = ""; }, 2500);
    }).catch(() => {
      host.querySelectorAll("[data-sv-approve],[data-sv-decline]").forEach(b => { b.disabled = false; });
      if (status) status.textContent = t("sv.scheduleError", "Couldn't save your answer. Try again.");
    });
  }

  function mountSchedulePayload(host, payload) {
    host.innerHTML = renderScheduleNotification(payload);
    bindCard(host, payload, {onDismiss() { rememberDismiss(); host.hidden = true; host.innerHTML = ""; }});
    host.querySelector("[data-sv-approve]")?.addEventListener("click", () => scheduleRespond(host, payload, "approve"));
    host.querySelector("[data-sv-decline]")?.addEventListener("click", () => scheduleRespond(host, payload, "decline"));
    host.hidden = false;
  }

  /** Pending, upcoming shifts for the signed-in assignee, as card payloads. */
  function scheduleRows(res) {
    const shifts = Array.isArray(res?.data?.shifts) ? res.data.shifts : [];
    const now = Date.now();
    return shifts
      .filter(row => row && String(row.status || "").toLowerCase() === "pending" && Number(row.endsAtMs || 0) > now)
      .map(row => ({
        id: String(row.id || ""),
        ownerKey: String(row.ownerKey || ""),
        venueName: String(row.venueName || row.ownerName || ""),
        roleLabel: String(row.roleLabel || ""),
        startsAtMs: Number(row.startsAtMs || 0),
        endsAtMs: Number(row.endsAtMs || 0)
      }))
      .filter(row => row.id && row.startsAtMs);
  }

  function renderRoom(payload) {
    const visual = resolveVisual(payload);
    const host = payload.hostName || t("sv.host", "Host");
    const count = Number(payload.participantCount) || (payload.participants || []).length || 0;
    const title = displayTitle(payload, visual);
    const description = displayDescription(payload, title);
    return `<article class="sv-room" data-sv="room" data-reason="${esc(visual.reasonCode || "")}" data-bg="${esc(visual.backgroundId || "")}">
      <div class="sv-room-head">
        <div class="sv-kicker">
          <img class="sv-icon" src="./smartvisuals/stencils/people.svg" alt=""/>
          <div>
            <div class="sv-kicker-title">${esc(t("sv.roomTitle", "BOT DEE Room Invitation"))}</div>
            <span class="sv-kicker-sub">${esc(t("sv.youAreInvited", "You are invited to join a BOT DEE session."))}</span>
          </div>
        </div>
        <button type="button" class="sv-close" data-sv-dismiss aria-label="${esc(t("sv.dismiss", "Close"))}">×</button>
      </div>
      ${payload.demo ? `<p class="sv-demo-flag">${esc(t("sv.demoFlag", "Demo / synthetic — not a live invitation"))}</p>` : ""}
      <div class="sv-hero">
        <img class="sv-bg" src="${esc(visual.backgroundUrl)}" alt="${esc(t("sv.scenicAlt", "Scenic illustration for this room. Not a photograph."))}"/>
        <img class="sv-stencil" src="${esc(visual.stencilUrl)}" alt=""/>
        <div class="sv-hero-scrim" aria-hidden="true"></div>
        <div class="sv-hero-copy">
          <div class="sv-pills">${pillHtml(visual, payload)}
            ${payload.liveInRoom ? "" : `<span class="sv-pill"><img src="./smartvisuals/stencils/calendar.svg" alt=""/>${esc(t("sv.scheduled", "Scheduled"))}</span>`}
          </div>
          <h2 class="sv-title">${esc(title)}</h2>
          <p class="sv-blurb">${esc([t("sv.tagPlanning", "Planning"), t("sv.tagReservations", "Reservations"), t("sv.tagItinerary", "Itinerary")].join(" · "))}</p>
        </div>
      </div>
      ${placeCardsHtml(payload, visual)}
      <div class="sv-room-invitee">
        <div class="sv-avatar">${esc(payload.hostInitials || host.slice(0, 1))}</div>
        <div class="sv-invitee-copy">
          <b>${esc(host)} ${esc(t("sv.isInviting", "is inviting you to a BOT DEE session."))}</b>
          <span>${esc(description)}</span>
        </div>
      </div>
      <div class="sv-part-head">
        <h3>${esc(t("sv.participants", "Participants"))} (${esc(String(count))})</h3>
        ${payload.liveInRoom ? `<span class="sv-live">${esc(t("sv.liveInRoom", "Live in Room"))}</span>` : ""}
        <button type="button" class="sv-btn sv-btn-ghost" data-sv-invite disabled>${esc(t("sv.invite", "Invite"))}</button>
      </div>
      ${peopleHtml(payload)}
      <section class="sv-botdee">
        <div class="sv-botdee-head">
          <img src="./smartvisuals/stencils/ai.svg" width="22" height="22" alt=""/>
          ${esc(t("sv.botdeePrompt", "Use BOT DEE to:"))}
        </div>
        ${capabilityHtml()}
      </section>
      <div class="sv-join-row">
        <button type="button" class="sv-btn sv-btn-primary" data-sv-join>${esc(t("sv.joinNow", "Join Now"))}</button>
        ${payload.liveInRoom || !payload.scheduledLabel ? "" : `<span class="sv-join-or">${esc(t("sv.or", "or"))}</span>
        <span class="sv-scheduled">📅 ${esc(t("sv.joinScheduled", "Join at Scheduled Time"))}<br>${esc(payload.scheduledLabel || "")}</span>`}
      </div>
      ${adSlotHtml(payload, visual)}
    </article>`;
  }

  function bindCard(rootEl, payload, handlers) {
    if (!rootEl) return;
    const h = handlers || {};
    rootEl.querySelector("[data-sv-dismiss]")?.addEventListener("click", () => h.onDismiss?.(payload));
    rootEl.querySelector("[data-sv-later]")?.addEventListener("click", () => h.onDismiss?.(payload));
    rootEl.querySelector("[data-sv-view]")?.addEventListener("click", () => h.onView?.(payload));
    rootEl.querySelector("[data-sv-join]")?.addEventListener("click", () => h.onJoin?.(payload));
  }

  function mountNotification(host, payload, handlers) {
    if (!host) return null;
    host.innerHTML = renderNotification(payload);
    bindCard(host, payload, handlers);
    host.hidden = false;
    return host.querySelector(".sv-notify");
  }

  function mountRoom(host, payload, handlers) {
    if (!host) return null;
    host.innerHTML = renderRoom(payload);
    host.hidden = false;
    bindCard(host, payload, handlers);
    return host.querySelector(".sv-room");
  }

  function dismissKey() {
    try { return sessionStorage.getItem("floqr.smartvisual.notifyDismissed") === "1"; }
    catch (_) { return false; }
  }

  function rememberDismiss() {
    try { sessionStorage.setItem("floqr.smartvisual.notifyDismissed", "1"); }
    catch (_) {}
  }

  function requestedDemo() {
    try {
      const q = new URLSearchParams(location.search);
      const hash = String(location.hash || "").replace(/^#/, "");
      const val = String(q.get(DEMO_QUERY) || q.get("smartvisual") || "").toLowerCase();
      if (val === "cancun" || val === "1" || hash === "smartvisual-cancun") return "cancun";
      if (sessionStorage.getItem("floqr.smartvisual.preview") === "cancun") return "cancun";
    } catch (_) {}
    return "";
  }

  function openRoomOverlay(payload) {
    let overlay = document.getElementById("smartvisualRoomHost");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "smartvisualRoomHost";
      overlay.className = "sv-room-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", t("sv.roomTitle", "BOT DEE Room Invitation"));
      document.body.appendChild(overlay);
    }
    overlay.hidden = false;
    mountRoom(overlay, payload, {
      onDismiss() { overlay.hidden = true; overlay.innerHTML = ""; },
      onJoin() {
        overlay.hidden = true;
        overlay.innerHTML = "";
        const room = payload && payload.roomId ? String(payload.roomId) : "";
        const token = payload && payload.token ? String(payload.token) : "";
        const explicit = payload && payload.joinHref ? String(payload.joinHref) : "";
        let href = explicit;
        if (!href && room) {
          href = root.FLOQRNav?.pageUrl?.("./botdee.html", token ? {room, t: token} : {room})
            || `./botdee.html?room=${encodeURIComponent(room)}${token ? `&t=${encodeURIComponent(token)}` : ""}`;
        }
        if (!href) {
          href = root.FLOQRNav?.pageUrl?.("./botdee.html", {from: "smartvisual"}) || "./botdee.html?from=smartvisual";
        }
        if (/mingl-chat\.html/i.test(href)) {
          href = root.FLOQRNav?.pageUrl?.("./botdee.html", {from: "smartvisual"}) || "./botdee.html?from=smartvisual";
        }
        location.href = href;
      }
    });
  }

  function notificationHandlers(host, payload) {
    return {
      onDismiss() {
        rememberDismiss();
        host.hidden = true;
        host.innerHTML = "";
      },
      onView() { openRoomOverlay(payload); }
    };
  }

  function functionsForNotify() {
    try {
      const app = root.firebase?.app?.();
      return app?.functions?.("us-central1")
        || root.firebase?.functions?.("us-central1")
        || root.firebase?.functions?.()
        || null;
    } catch (_) {
      return null;
    }
  }

  function translateWhen(payload) {
    try {
      return new Date(payload.scheduledStartMs).toLocaleString(undefined, {weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit"});
    } catch (_) { return ""; }
  }

  function translateJoin(payload) {
    const href = String(payload.joinHref || "");
    if (/^\.\/translate\.html\?(room|invite)=[A-Za-z0-9_%-]+$/.test(href)) location.href = href;
  }

  /** One scheduled Translate room as the full card. */
  function mountTranslatePayload(host, payload) {
    host.innerHTML = renderTranslateNotification(payload);
    bindCard(host, payload, {
      onDismiss() {
        rememberDismiss();
        host.hidden = true;
        host.innerHTML = "";
      },
      onJoin(p) { translateJoin(p); }
    });
    host.hidden = false;
  }

  /* ---- Mini Search SMARTnotifications (s3.4.059) ------------------------------------------------------------
     Used when the Search page has more than one SMARTnotification. Sizes come from FLOQRSmartMini.layout():
     the free space above the feature icons is shared out, so a few cards are roomy and many cards are one line. */
  function miniTitle(item) {
    const p = item.payload;
    if (item.type === "translate") {
      return p.viewerRole === "host"
        ? t("sv.translateMiniMine", "Translate: you scheduled a chat")
        : t("sv.translateMini", "Translate with {name}", {name: p.hostName || t("sv.host", "Host")});
    }
    if (item.type === "schedule") return t("sv.scheduleMini", "Shift: {venue}", {venue: p.venueName || p.roleLabel || ""});
    if (item.type === "pass") return t("sv.passMini", "Pass ready: {venue}", {venue: p.venueName || ""});
    return t("sv.roomTitle", "BOT DEE Room Invitation");
  }

  function miniSub(item) {
    const p = item.payload;
    if (item.type === "pass") return passLine(p);
    if (item.type === "schedule") return `${scheduleDay(p.startsAtMs)}, ${scheduleTime(p.startsAtMs)}\u2013${scheduleTime(p.endsAtMs)}`;
    return item.type === "translate" ? translateWhen(p) : String(p.scheduledLabel || "");
  }

  function renderMiniCard(item, index, level, height) {
    const title = miniTitle(item);
    const sub = miniSub(item);
    const open = level === "full"
      ? `<button type="button" class="sv-mini-open" data-sv-mini-open="${index}">${esc(t("sv.miniOpen", "Open"))}</button>`
      : `<button type="button" class="sv-mini-go" data-sv-mini-open="${index}" aria-label="${esc(t("sv.miniOpen", "Open"))}: ${esc(title)}">›</button>`;
    return `<article class="sv-mini" data-sv="mini" data-level="${esc(level)}" style="--sv-mini-h:${Number(height)}px">
      <img class="sv-mini-icon" src="./smartvisuals/stencils/people.svg" alt=""/>
      <div class="sv-mini-copy"><b class="sv-mini-title">${esc(title)}</b>${sub && level !== "tight" ? `<span class="sv-mini-sub">${esc(sub)}</span>` : ""}</div>
      ${open}
    </article>`;
  }

  function renderMiniStack(items, lay, expanded) {
    const shown = items.slice(0, lay.shown);
    const more = lay.hidden
      ? `<button type="button" class="sv-mini-more" data-sv-mini-more>${esc(t("sv.miniMore", "+{n} more", {n: lay.hidden}))}</button>`
      : (expanded && items.length > 3 ? `<button type="button" class="sv-mini-more" data-sv-mini-less>${esc(t("sv.miniLess", "Show less"))}</button>` : "");
    return `<section class="sv-mini-stack" data-sv="mini-stack" aria-label="${esc(t("sv.miniCount", "{n} notifications", {n: items.length}))}">
      <div class="sv-mini-head"><span>${esc(t("sv.miniCount", "{n} notifications", {n: items.length}))}</span>
        <button type="button" class="sv-mini-clear" data-sv-mini-clear aria-label="${esc(t("sv.dismiss", "Close"))}">×</button></div>
      ${shown.map((item, i) => renderMiniCard(item, i, lay.level, lay.height)).join("")}
      ${more}
    </section>`;
  }

  function mountMiniStack(host, items) {
    const mini = root.FLOQRSmartMini;
    if (!mini || !host) return false;
    let list = items.slice();
    let expanded = false;
    const paint = () => {
      if (!list.length) {
        host.hidden = true;
        host.innerHTML = "";
        return;
      }
      host.hidden = false;
      const grid = document.querySelector(".category-grid");
      const top = host.getBoundingClientRect().top + (root.scrollY || 0);
      const avail = mini.availableSpace(root.innerHeight || 0, top - (root.scrollY || 0), grid ? grid.offsetHeight : 0) - 28;
      const lay = expanded ? mini.layout(list.length * (mini.MAX_H + mini.GAP), list.length) : mini.layout(avail, list.length);
      host.innerHTML = renderMiniStack(list, lay, expanded);
    };
    host.onclick = ev => {
      const el = ev.target && ev.target.closest ? ev.target.closest("button") : null;
      if (!el) return;
      if (el.hasAttribute("data-sv-mini-clear")) {
        rememberDismiss();
        list = [];
        paint();
      } else if (el.hasAttribute("data-sv-mini-more")) {
        expanded = true;
        paint();
      } else if (el.hasAttribute("data-sv-mini-less")) {
        expanded = false;
        paint();
      } else if (el.hasAttribute("data-sv-mini-open")) {
        const item = list[Number(el.getAttribute("data-sv-mini-open"))];
        if (!item) return;
        if (item.type === "translate") translateJoin(item.payload);
        else if (item.type === "schedule") location.href = scheduleHref(item.payload);
        else if (item.type === "pass") location.href = PASS_HREF;
        else openRoomOverlay(item.payload);
      }
    };
    if (host._svMiniResize) root.removeEventListener("resize", host._svMiniResize);
    let timer = null;
    host._svMiniResize = () => { clearTimeout(timer); timer = setTimeout(paint, 150); };
    root.addEventListener("resize", host._svMiniResize);
    paint();
    return true;
  }

  function mountLiveNotifications(host) {
    if (!host || requestedDemo() || dismissKey()) return;
    const run = user => {
      if (!user) return;
      /* Server assertFeatureAccess is the control. Do not fail-closed on
         FLOQRFeatureServices before load() — that hid real scheduled rooms. */
      const fns = functionsForNotify();
      const botCall = fns?.httpsCallable?.("listBotDeeRoomNotifications");
      if (!botCall) return;
      const shiftCall = fns?.httpsCallable?.("listScheduleShifts");
      const trCall = fns?.httpsCallable?.("listTranslateNotifications");
      const rows = res => (Array.isArray(res?.data?.notifications) ? res.data.notifications : []);
      /* A worker with no BOT DEE access still sees an assigned shift, so a refused BOT DEE call is only empty. */
      const bot = botCall({}).then(rows).catch(() => []);
      const shifts = shiftCall ? shiftCall({mineOnly: true}).then(scheduleRows).catch(() => []) : Promise.resolve([]);
      /* Not in the Translate beta? The call is refused and that part is empty. */
      const tr = trCall ? trCall({}).then(rows).catch(() => []) : Promise.resolve([]);
      Promise.all([bot, tr, shifts]).then(([botRows, trRows, shiftRows]) => {
        if (dismissKey()) return;
        const items = [
          ...botRows.filter(row => row && row.demo !== true && Number(row.smartNotification) === 1).map(payload => ({type: "room", payload})),
          ...passRows(user.uid).map(payload => ({type: "pass", payload})),
          ...shiftRows.map(payload => ({type: "schedule", payload})),
          ...trRows.filter(row => row && row.kind === "translate" && Number(row.smartNotification) === 1).map(payload => ({type: "translate", payload}))
        ];
        if (!items.length) return;
        if (items.length > 1 && mountMiniStack(host, items)) return;
        const first = items[0];
        if (first.type === "pass") {
          mountPassPayload(host, first.payload);
          return;
        }
        if (first.type === "schedule") {
          mountSchedulePayload(host, first.payload);
          return;
        }
        if (first.type === "translate") {
          mountTranslatePayload(host, first.payload);
          return;
        }
        ensureCatalog().then(() => {
          mountNotification(host, first.payload, notificationHandlers(host, first.payload));
        });
      }).catch(err => {
        console.warn("BOT DEE Search SMARTnotification failed", err?.message || err);
      });
    };
    let tries = 0;
    const boot = () => {
      let auth;
      try { auth = root.firebase?.auth?.(); } catch (_) { auth = null; }
      if (!auth) {
        if (tries < 20) {
          tries += 1;
          setTimeout(boot, 250);
        }
        return;
      }
      if (auth.currentUser) run(auth.currentUser);
      else {
        const unsub = auth.onAuthStateChanged(user => {
          if (typeof unsub === "function") unsub();
          run(user);
        });
      }
    };
    boot();
  }

  function bootSearch() {
    refreshSearchNotifications();
  }

  function refreshSearchNotifications() {
    const host = document.getElementById("smartvisualNotificationHost");
    if (!host) return;
    const demo = requestedDemo();
    if (demo && !dismissKey()) {
      ensureCatalog().then(() => {
        const payload = syntheticCancun();
        mountNotification(host, payload, notificationHandlers(host, payload));
      });
      return;
    }
    mountLiveNotifications(host);
  }

  root.FLOQRSmartVisuals = {
    DEMO_QUERY,
    ADS_ENABLED,
    ensureCatalog,
    syntheticCancun,
    resolveVisual,
    selectAdFor,
    packagedAdPolicy,
    adSlotHtml,
    renderAdSlot: adSlotHtml,
    renderNotification,
    renderTranslateNotification,
    renderScheduleNotification,
    renderPassNotification,
    renderRoom,
    mountNotification,
    mountRoom,
    openRoomOverlay,
    bootSearch,
    refreshSearchNotifications
  };

  /* Catalog is required on BOT DEE Room SMARTview as well as Search.
     Fetch immediately — do not wait for #smartvisualNotificationHost. */
  ensureCatalog();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootSearch);
  } else {
    bootSearch();
  }
})(typeof window !== "undefined" ? window : this);
