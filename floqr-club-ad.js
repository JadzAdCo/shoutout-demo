/* FLOQR club ads (s3.5.100, ADR 0040): one tap in Club Admin drafts an ad from the club record.
   The picture is drawn here on a canvas, uploaded to adMedia/<uid>/, and createClubAd queues the ad for Master Admin approval.
   It runs in Translate, ShoutOut and VIP reserV through the normal ad chain (floqr-ad-sources.js). */
(function (root) {
  "use strict";
  const WIDTH = 1280;
  const HEIGHT = 720;

  function T(key, fallback) {
    const text = root.FLOQRI18n?.t?.(key);
    return text && text !== key ? text : fallback;
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  }

  function clean(value, max) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, max);
  }

  function list(value) {
    return Array.isArray(value) ? value.map(v => clean(v, 40)).filter(Boolean) : [];
  }

  /** Headline and text from the club record. Pure: the same record always gives the same draft. */
  function draft(club = {}) {
    const name = clean(club.brandName || club.locationName, 60) || T("clubAd.tonight", "Tonight");
    const nights = list(club.activityDates).slice(0, 3);
    const genres = list(club.genres).slice(0, 3);
    const place = clean(club.city, 40);
    const parts = [];
    if (nights.length) parts.push(nights.join(" · "));
    else if (genres.length) parts.push(genres.join(" · "));
    if (place) parts.push(place);
    return {title: name, body: clean(parts.join(" — "), 240)};
  }

  function wrap(ctx, text, maxWidth) {
    const words = String(text || "").split(" ");
    const lines = [];
    let line = "";
    words.forEach(word => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; } else line = test;
    });
    if (line) lines.push(line);
    return lines.slice(0, 4);
  }

  /** The 16:9 picture the ad spaces show. Drawn locally; nothing leaves the browser until the club taps Submit. */
  function renderImage(title, body) {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    grad.addColorStop(0, "#1b1035");
    grad.addColorStop(1, "#5b1a73");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(80, 120, 120, 10);
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "top";
    ctx.font = "700 112px system-ui, sans-serif";
    let y = 170;
    wrap(ctx, title, WIDTH - 160).slice(0, 2).forEach(line => { ctx.fillText(line, 80, y); y += 128; });
    ctx.font = "500 52px system-ui, sans-serif";
    ctx.fillStyle = "#f1e6ff";
    y += 20;
    wrap(ctx, body, WIDTH - 160).slice(0, 3).forEach(line => { ctx.fillText(line, 80, y); y += 68; });
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("picture")), "image/jpeg", 0.9));
  }

  async function submit(clubId, title, body, token = "") {
    const call = root.firebase.app().functions("us-central1").httpsCallable("createClubAd");
    const user = token ? null : root.firebase.auth().currentUser;
    if (!token && !user) throw new Error("Sign in first.");
    const blob = await renderImage(title, body);
    if (token) return (await call({token, title, body, imageBase64: await base64(blob)}))?.data || {};
    const path = `adMedia/${user.uid}/${Date.now()}-club-ad.jpg`;
    await root.firebase.storage().ref().child(path).put(blob, {contentType: "image/jpeg"});
    return (await call({clubId, title, body, mediaStoragePath: path}))?.data || {};
  }

  const base64 = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("picture"));
    reader.readAsDataURL(blob);
  });

  function money(cents) {
    return `$${(Math.max(0, Number(cents) || 0) / 100).toFixed(2).replace(/\.00$/, "")}`;
  }

  const date = ms => new Date(Number(ms) || 0).toLocaleDateString(root.FLOQRI18n?.getLanguage?.() || undefined, {year: "numeric", month: "short", day: "numeric"});
  const callable = name => root.firebase.app().functions("us-central1").httpsCallable(name);
  const plain = (error, fallback) => String(error?.message || "").replace(/^.*?:\s(?=[A-Z])/, "") || fallback;

  /** The line under the fields, from the server: free, or part of the club's subscription. */
  function serviceNote({free = true, subscribed = false} = {}) {
    if (subscribed || !free) return T("clubAd.included", "Included in your subscription. FLOQR approves it first.");
    return T("clubAd.freeNow", "Free now. FLOQR approves it first.");
  }

  /** Renewal date and one command: cancel, or keep it after cancelling. */
  function subscriptionHtml({free = false, subscribed = false, canManage = false, cancelAtPeriodEnd = false, periodEndMs = 0} = {}) {
    if (!subscribed) return "";
    const line = (cancelAtPeriodEnd ? T("clubAd.ends", "Subscription ends {date}.") : T("clubAd.renews", "Subscription renews {date}.")).replace("{date}", date(periodEndMs));
    const command = !canManage || (cancelAtPeriodEnd && free) ? ""
      : cancelAtPeriodEnd ? `<button type="button" class="secondary" data-club-ad-sub="keep">${esc(T("clubAd.keep", "Keep subscription"))}</button>`
        : `<button type="button" class="secondary" data-club-ad-sub="cancel">${esc(T("clubAd.cancel", "Cancel subscription"))}</button>`;
    return `<p class="small">${esc(line)}</p>${command}`;
  }

  /** One button. Before the terms are accepted it opens the terms page (ad-service.html). After that the draft opens, with the
      headline and text editable. token: an outside company, which has no account. adHref: the ad is made on another page. */
  function mount(host, {clubId, club, service = {}, token = "", adHref = ""}) {
    if (!host) return;
    const link = href => `<a class="buttonlike primary" data-club-ad-link href="${esc(href)}">${esc(T("clubAd.make", "Make an ad"))}</a>`;
    if (service.canPost === false) {
      if (service.canManage) { host.innerHTML = link(`./ad-service.html?club=${encodeURIComponent(clubId)}`); return; }
      host.innerHTML = `<button type="button" data-club-ad-make>${esc(T("clubAd.make", "Make an ad"))}</button>
        <div data-club-ad-panel hidden><p class="small">${esc(T("clubAd.askAdmin", "Ask a club admin to subscribe to FLOQR advertising."))}</p></div>`;
      wirePanel(host);
      return;
    }
    if (adHref) {
      host.innerHTML = `${link(adHref)}${subscriptionHtml(service)}<p class="status" data-club-ad-status></p>`;
      wireSubscription(host, {clubId, club, service, token, adHref});
      return;
    }
    const d = draft(club);
    host.innerHTML = `<button type="button" data-club-ad-make>${esc(T("clubAd.make", "Make an ad"))}</button>
      <div data-club-ad-panel hidden>
        <label>${esc(T("clubAd.headline", "Headline"))}<input data-club-ad-title maxlength="80" value="${esc(d.title)}"></label>
        <label>${esc(T("clubAd.text", "Text"))}<textarea data-club-ad-body maxlength="240" rows="2">${esc(d.body)}</textarea></label>
        <p class="small">${esc(T("clubAd.shownIn", "Shown in Translate, ShoutOut and VIP reserV"))}. ${esc(serviceNote(service))}</p>
        <button type="button" data-club-ad-send>${esc(T("clubAd.submit", "Submit for approval"))}</button>
        ${subscriptionHtml(service)}
        <p class="status" data-club-ad-status></p>
      </div>`;
    const panel = host.querySelector("[data-club-ad-panel]");
    const status = host.querySelector("[data-club-ad-status]");
    wirePanel(host);
    wireSubscription(host, {clubId, club, service, token, adHref});
    host.querySelector("[data-club-ad-send]").addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      status.textContent = "";
      try {
        await submit(clubId, host.querySelector("[data-club-ad-title]").value, host.querySelector("[data-club-ad-body]").value, token);
        status.textContent = T("clubAd.sent", "Sent. FLOQR will review your ad.");
        panel.querySelectorAll("input,textarea").forEach(el => { el.disabled = true; });
      } catch (error) {
        status.textContent = plain(error, T("clubAd.failed", "The ad could not be sent. Try again."));
        button.disabled = false;
      }
    });
  }

  function wireSubscription(host, options) {
    const {clubId, service, token} = options;
    host.querySelector("[data-club-ad-sub]")?.addEventListener("click", event => {
      const cancel = event.currentTarget.dataset.clubAdSub === "cancel";
      if (cancel && !root.confirm(T("clubAd.cancelConfirm", "Cancel the subscription? You can make ads until {date}.").replace("{date}", date(service.periodEndMs)))) return;
      run(host, async () => {
        const result = (await callable("clubAdSubscriptionUpdate")({...(token ? {token} : {clubId}), cancel}))?.data || {};
        mount(host, {...options, service: result.service || service});
        const panel = host.querySelector("[data-club-ad-panel]");
        if (panel) panel.hidden = false;
      });
    });
  }

  function wirePanel(host) {
    const panel = host.querySelector("[data-club-ad-panel]");
    host.querySelector("[data-club-ad-make]").addEventListener("click", () => { panel.hidden = !panel.hidden; });
  }

  /** Runs a billing action once: buttons stay off while it works and come back with the reason if it fails. */
  async function run(host, action) {
    const status = host.querySelector("[data-club-ad-status]");
    const buttons = host.querySelectorAll("[data-club-ad-panel] button, [data-club-ad-sub]");
    buttons.forEach(el => { el.disabled = true; });
    status.textContent = "";
    try {
      await action(status);
    } catch (error) {
      status.textContent = plain(error, T("clubAd.subFailed", "That did not work. Try again."));
      buttons.forEach(el => { el.disabled = false; });
    }
  }

  root.FLOQRClubAd = {draft, renderImage, submit, mount, money, serviceNote, subscriptionHtml, WIDTH, HEIGHT};
})(window);
