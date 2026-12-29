/* Ask BOT DEE quick panel. Same engine as the full BOT DEE chat (executeBotSession), with light cards. */
(function () {
  "use strict";

  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
  const IDEA_KEY = "floqr.studioIdea";
  const OPEN_PLACE_KEY = "floqr.openPlace.v1";

  let mounted = false;
  let db = null;
  let auth = null;
  let conversationId = "";
  let busy = false;

  function t(key, fallback, vars) {
    const found = window.FLOQRI18n?.t?.(key, vars);
    let text = found && found !== key ? found : fallback;
    Object.entries(vars || {}).forEach(([name, value]) => { text = String(text).split(`{${name}}`).join(value); });
    return text;
  }

  const language = () => String(window.FLOQRI18n?.getLanguage?.() || "en").split(/[-_]/)[0] || "en";
  const listOf = value => [].concat(value || []).flatMap(item => String(item || "").split(",")).map(item => item.trim()).filter(Boolean);
  const imageUrl = value => {
    const url = String(value || "").trim();
    return /^https:\/\//i.test(url) || /^(\.\/)?(images|assets)\//.test(url) ? url : "";
  };

  async function profileFor(user) {
    if (!db || !user) return {};
    try {
      const snap = await db.collection("users").doc(user.uid).get();
      return snap.exists ? snap.data() : {};
    } catch (e) {
      return {};
    }
  }

  function venueShown(id, row = {}) {
    const gates = window.FLOQRFeatureGates;
    if ((window.FLOQR_OBSOLETE_LOCATION_IDS || []).includes(String(id))) return false;
    return !gates || gates.entityIsPubliclyVisible({id, ...row});
  }

  function localRecords() {
    const search = window.FLOQRAISearch;
    if (!search) return [];
    const venues = Object.fromEntries(Object.entries(window.SHOUTOUT_CLUB_LOCATIONS || {}).filter(([id, row]) => venueShown(id, row)));
    const events = Object.fromEntries(Object.entries(window.SHOUTOUT_EVENTS || {})
      .filter(([, row]) => !(window.FLOQR_OBSOLETE_LOCATION_IDS || []).includes(String(row?.locationId || row?.clubLocationId || ""))));
    return [...search.locationsToRecords(venues), ...search.eventsToRecords(events)];
  }

  /* Three suggestions from what the patron already told FLOQR (profile city and music). No behaviour tracking. */
  function suggestions(profile = {}, now = new Date()) {
    const city = String(profile.city || "").split(",")[0].trim();
    const genre = listOf(profile.musicInterests || profile.favoriteGenres)[0] || "";
    const weekend = [0, 5, 6].includes(now.getDay());
    const first = genre && city
      ? t("ask.suggest.genreCity", "{genre} tonight in {city}", {genre, city})
      : genre
        ? t("ask.suggest.genre", "{genre} tonight", {genre})
        : city
          ? t("ask.suggest.city", "Clubs tonight in {city}", {city})
          : t("ask.suggest.clubs", "Clubs tonight");
    const second = weekend
      ? t("ask.suggest.weekend", "This weekend's events")
      : t("ask.suggest.week", "Events this week");
    const why = city && genre
      ? t("ask.why.cityMusic", "Why these? Your city and saved music.")
      : city
        ? t("ask.why.city", "Why these? Your city.")
        : genre ? t("ask.why.music", "Why these? Your saved music.") : "";
    return {items: [first, second, t("ask.suggest.birthday", "Birthday ShoutOut")], why};
  }

  /* The background idea inside "create a floral tattoo background for my ShoutOut" ("floral tattoo"). */
  function backgroundIdea(query) {
    const text = String(query || "").trim();
    if (!/\bbackground\b/i.test(text)) return null;
    const before = text.match(/^(.*?)\s*\bbackground\b/i)?.[1] || "";
    const idea = before
      .replace(/^.*?\b(?:create|make|design|generate|want|need|add|get|use|have)\b/i, "")
      .replace(/^\s*(?:me\s+)?(?:a|an|the|my|some)\b/i, "")
      .trim();
    const after = text.match(/\bbackground\b.*?\b(?:with|of)\s+(.+?)(?:\s+for\s+.*)?[.!?]*$/i)?.[1] || "";
    return {idea: (idea || after).slice(0, 80)};
  }

  const shoutoutStart = () => window.FLOQRNav?.shoutoutHome?.() || "./shoutout-search.html";

  /* One venue card from a BOT DEE venue view or mini; the built-in venue record fills any gap. */
  function venueCard(view) {
    const full = view?.placeView || view || {};
    if (!["venue", "botDeeVenueMini"].includes(view?.kind) && full.kind !== "venue") return null;
    const data = full.floqrPublicData || {};
    const id = String(full.canonicalFloqrPageId || "");
    const row = (window.SHOUTOUT_CLUB_LOCATIONS || {})[id] || {};
    if (id && !venueShown(id, row)) return null;
    const name = String(full.title || view.title || row.locationName || "").trim();
    if (!name) return null;
    const music = listOf(data.genres || row.genres).slice(0, 2).join(", ");
    return {
      id,
      name,
      photo: imageUrl(data.venueHeroUrl || view.heroUrl || row.heroImage || row.imageUrl || row.photoURL || data.venueLogoUrl),
      line: [data.city || row.city, music].filter(Boolean).join(" · "),
      // s3.6.054 (issue 3): a venue card opens its Place SMARTview, never the ShoutOut flow.
      placeView: id ? full : null,
      href: id ? `./botdee.html?openPlace=${encodeURIComponent(id)}` : "./botdee.html"
    };
  }

  function personCard(view, genre = "") {
    const full = view?.peopleView || view || {};
    const people = full.floqrPublicData?.peopleV2;
    if (!people) return null;
    const name = String(people.displayName || full.title || "").trim();
    if (!name) return null;
    const handle = String(people.handle || "").replace(/^@/, "");
    return {
      name,
      photo: people.photo?.kind === "video" ? "" : imageUrl(people.photo?.url),
      line: [people.city, genre || (handle ? `@${handle}` : "")].filter(Boolean).join(" · "),
      href: `./botdee.html?q=${encodeURIComponent(`Who is ${handle ? `@${handle}` : name}?`)}`
    };
  }

  function recordCard(item) {
    if (item.type !== "clubLocation" && item.type !== "event") return null;
    const data = item.data || {};
    const shoutoutLink = target => window.FLOQRNav?.shoutoutLink?.(target) || "./";
    return {
      name: String(item.title || data.locationName || data.eventName || item.id),
      photo: imageUrl(data.heroImage || data.imageUrl || data.photoURL),
      line: [data.city, listOf(data.genres).slice(0, 2).join(", ")].filter(Boolean).join(" · "),
      href: item.type === "event" ? shoutoutLink({eventId:item.id}) : `./club-profile.html?location=${encodeURIComponent(item.id)}`
    };
  }

  /* One short sentence above the cards: stop before the reply starts naming them. */
  function leadLine(reply, cards) {
    const text = String(reply || "").trim();
    if (!cards.length) return text;
    const firstName = Math.min(...cards.map(card => text.indexOf(card.name)).filter(at => at >= 0), text.length);
    const lead = text.slice(0, firstName).split(/(?<=[.!?:])\s/)[0].replace(/[\s,;:.\-–]+$/, "");
    return lead.length >= 8 ? `${lead}:` : t("ask.lead", "Here is what matches:");
  }

  async function askAssistant(query, user, profile) {
    const lower = String(query || "").toLowerCase();
    if (/notify|notification|guest list/.test(lower)) {
      return {
        reply: t("ask.notify", "You can set this under Settings, AI Notification Preferences."),
        actions: [{label: t("ask.openSettings", "Open Settings"), href: "./patron-portal.html?tab=ai-notifications"}]
      };
    }
    const studio = backgroundIdea(query);
    if (studio) {
      return {
        reply: studio.idea
          ? t("ask.studio.idea", "{idea} it is. Pick the venue, and I'll have that idea ready on the template.",
            {idea: studio.idea.charAt(0).toUpperCase() + studio.idea.slice(1)})
          : t("ask.studio", "Pick the venue, then a template, then Customize Background."),
        idea: studio.idea,
        actions: [{label: t("ask.pickVenue", "Pick venue"), href: shoutoutStart()}]
      };
    }
    if (/birthday/.test(lower) && /shout/.test(lower)) {
      return {
        reply: t("ask.birthday", "Pick the venue, then a birthday template."),
        actions: [{label: t("ask.pickVenue", "Pick venue"), href: shoutoutStart()}]
      };
    }
    try {
      const callable = window.firebase.app().functions("us-central1").httpsCallable("executeBotSession");
      const data = (await callable({message: query, uiLanguage: language(), conversationId: conversationId || undefined}))?.data || {};
      conversationId = data.conversationId || conversationId;
      const views = Array.isArray(data.smartViews) ? data.smartViews : [];
      const people = views.map(view => personCard(view, data.replyVars?.genre)).filter(Boolean);
      const cards = people.length ? people : views.map(venueCard).filter(Boolean);
      const reply = data.replyKey ? t(data.replyKey, data.reply || "", data.replyVars) : String(data.reply || "");
      const unshown = views.length > cards.length;
      return {
        reply: leadLine(reply, cards),
        cards,
        offer: data.offer?.kind === "place",
        actions: unshown && !cards.length
          ? [{label: t("ask.continueInChat", "Continue in BOT DEE chat"), href: "./botdee.html"}]
          : []
      };
    } catch (error) {
      console.warn("Ask BOT DEE unavailable, using local search", error?.message || error);
      const context = {records: localRecords(), db, currentUser: user, profile, source: "assistant"};
      const found = window.floqrSearch ? await window.floqrSearch(query, context) : [];
      const cards = found.map(recordCard).filter(Boolean).slice(0, 5);
      return {reply: cards.length ? t("ask.lead", "Here is what matches:") : t("ask.none", "I did not find a match yet."), cards};
    }
  }

  function cardHtml(card) {
    const initial = esc(card.name.charAt(0).toUpperCase());
    return `<a class="ai-card" href="${esc(card.href)}"${card.placeView ? ` data-open-place="${esc(card.placeView.canonicalFloqrPageId || "")}"` : ""}>
      ${card.photo ? `<img class="ai-card-photo" src="${esc(card.photo)}" alt="" loading="lazy"/>` : `<span class="ai-card-photo" aria-hidden="true">${initial}</span>`}
      <span class="ai-card-text"><strong>${esc(card.name)}</strong>${card.line ? `<span>${esc(card.line)}</span>` : ""}</span>
      <span class="ai-card-arrow" aria-hidden="true">›</span>
    </a>`;
  }

  function renderAnswer(result) {
    const cards = result.cards || [];
    return `
      <p class="ai-lead">${esc(result.reply)}</p>
      ${cards.length ? `<div class="ai-cards">${cards.map(cardHtml).join("")}</div>` : ""}
      ${result.offer ? `<div class="button-row"><button type="button" data-ai-say="yes">${esc(t("botdee.offer.yes", "Yes"))}</button><button type="button" data-ai-say="no">${esc(t("botdee.offer.no", "No"))}</button></div>` : ""}
      ${(result.actions || []).length ? `<div class="button-row">${result.actions.map(action => `<a class="buttonlike primary" data-ai-action href="${esc(action.href)}">${esc(action.label)}</a>`).join("")}</div>` : ""}`;
  }

  async function mountForUser(user) {
    if (!user || mounted || window.FLOQR_AI_ASSISTANT_ENABLED !== true) return;
    mounted = true;
    const profile = await profileFor(user);
    const shell = document.createElement("div");
    shell.id = "floqrAssistantShell";
    shell.className = "floqr-assistant-shell";
    const askLabel = t("ask.title", "Ask BOT DEE");
    const starters = suggestions(profile);
    shell.innerHTML = `
      <button id="floqrAssistantToggle" class="floqr-assistant-toggle" type="button">${esc(askLabel)}</button>
      <aside id="floqrAssistantPanel" class="floqr-assistant-panel hidden" aria-live="polite">
        <div class="floqr-assistant-head">
          <h2>${esc(askLabel)}</h2>
          <button id="floqrAssistantClose" type="button" aria-label="${esc(t("botdee.web.close", "Close"))}">×</button>
        </div>
        <form id="floqrAssistantForm" class="ai-ask">
          <input id="floqrAssistantInput" autocomplete="off" aria-label="${esc(askLabel)}" placeholder="${esc(t("ask.placeholder", "Ask about tonight…"))}"/>
          <button id="floqrAssistantAsk" type="submit" aria-label="${esc(t("ask.send", "Send"))}"><span aria-hidden="true">➤</span></button>
        </form>
        <div id="floqrAssistantSuggestions">
          <div class="tag-row">${starters.items.map(x => `<button type="button" class="ai-example">${esc(x)}</button>`).join("")}</div>
          ${starters.why ? `<p class="sub small">${esc(starters.why)}</p>` : ""}
        </div>
        <div id="floqrAssistantAnswer"></div>
        <p class="sub small"><a href="./botdee.html">${esc(t("ask.openFull", "Open the full BOT DEE chat"))}</a></p>
      </aside>`;
    document.body.appendChild(shell);
    const panel = byId("floqrAssistantPanel");
    const toggle = byId("floqrAssistantToggle");
    const setOpen = open => {
      panel.classList.toggle("hidden", !open);
      toggle.classList.toggle("hidden", open);
      if (open) byId("floqrAssistantInput").focus();
      else toggle.focus();
    };
    toggle.addEventListener("click", () => setOpen(true));
    byId("floqrAssistantClose").addEventListener("click", () => setOpen(false));
    panel.addEventListener("keydown", event => { if (event.key === "Escape") setOpen(false); });

    const ask = async query => {
      if (!query || busy) return;
      busy = true;
      const answer = byId("floqrAssistantAnswer");
      byId("floqrAssistantSuggestions").classList.add("hidden");
      byId("floqrAssistantInput").value = "";
      answer.innerHTML = `<p class="ai-question">${esc(query)}</p><p class="sub small">${esc(t("botdee.chatThinking", "BOT DEE is thinking…"))}</p>`;
      try {
        const result = await askAssistant(query, user, profile);
        answer.innerHTML = `<p class="ai-question">${esc(query)}</p>${renderAnswer(result)}`;
        answer.querySelectorAll("[data-ai-say]").forEach(btn => btn.addEventListener("click", () => ask(btn.dataset.aiSay)));
        // s3.6.054 (issue 3): hand the venue's public view to the BOT DEE page so it opens the Place SMARTview.
        answer.querySelectorAll("[data-open-place]").forEach(link => link.addEventListener("click", () => {
          const card = (result.cards || []).find(c => c.placeView && String(c.placeView.canonicalFloqrPageId || "") === link.dataset.openPlace);
          try {
            if (card) window.sessionStorage.setItem(OPEN_PLACE_KEY, JSON.stringify({id: link.dataset.openPlace, view: card.placeView, at: Date.now()}));
          } catch (e) { /* storage blocked: BOT DEE opens without the card */ }
        }));
        answer.querySelector("[data-ai-action]")?.addEventListener("click", () => {
          try {
            if (result.idea) window.sessionStorage.setItem(IDEA_KEY, result.idea);
          } catch (e) { /* storage blocked: the patron types the idea again */ }
        });
      } finally {
        busy = false;
      }
    };
    byId("floqrAssistantForm").addEventListener("submit", event => {
      event.preventDefault();
      ask(byId("floqrAssistantInput").value.trim());
    });
    shell.querySelectorAll(".ai-example").forEach(btn => btn.addEventListener("click", () => ask(btn.textContent)));
  }

  function boot() {
    if (window.FLOQR_AI_ASSISTANT_ENABLED !== true) return;
    const timer = setInterval(() => {
      if (!window.firebase?.apps?.length) return;
      clearInterval(timer);
      auth = firebase.auth();
      db = firebase.firestore();
      auth.onAuthStateChanged(user => mountForUser(user));
    }, 300);
  }

  window.FLOQRAIAssistant = {boot, mountForUser, suggestions, backgroundIdea, leadLine, venueCard, personCard};
  document.addEventListener("DOMContentLoaded", boot);
})();
