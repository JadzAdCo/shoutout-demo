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

  async function submit(clubId, title, body) {
    const user = root.firebase.auth().currentUser;
    if (!user) throw new Error("Sign in first.");
    const blob = await renderImage(title, body);
    const path = `adMedia/${user.uid}/${Date.now()}-club-ad.jpg`;
    await root.firebase.storage().ref().child(path).put(blob, {contentType: "image/jpeg"});
    const call = root.firebase.app().functions("us-central1").httpsCallable("createClubAd");
    return (await call({clubId, title, body, mediaStoragePath: path}))?.data || {};
  }

  function money(cents) {
    return `$${(Math.max(0, Number(cents) || 0) / 100).toFixed(2).replace(/\.00$/, "")}`;
  }

  /** The line under the fields, from the server's quote for this club: free at launch, free ads left, or the price. */
  function priceNote({paid = false, freeLeft = 0, priceCents = 0} = {}) {
    if (paid) return T("clubAd.priceLine", "{price} for 14 days, paid by card. FLOQR approves it after payment.").replace("{price}", money(priceCents));
    if (freeLeft) return T("clubAd.freeLeft", "Free ads left: {n}. FLOQR approves it first.").replace("{n}", String(freeLeft));
    return T("clubAd.freeLaunch", "Free during launch. FLOQR approves it first.");
  }

  /** One button. Tap: the draft opens with the headline and text editable. Submit sends it for approval, or to card checkout when paid. */
  function mount(host, {clubId, club, quote = {}}) {
    if (!host) return;
    if (quote.ready === false) {
      host.innerHTML = `<p class="status">${esc(T("clubAd.paidNow", "Club ads are paid now. Use the ad form below."))}</p>`;
      return;
    }
    const d = draft(club);
    host.innerHTML = `<button type="button" data-club-ad-make>${esc(T("clubAd.make", "Make an ad"))}</button>
      <div data-club-ad-panel hidden>
        <label>${esc(T("clubAd.headline", "Headline"))}<input data-club-ad-title maxlength="80" value="${esc(d.title)}"></label>
        <label>${esc(T("clubAd.text", "Text"))}<textarea data-club-ad-body maxlength="240" rows="2">${esc(d.body)}</textarea></label>
        <p class="small">${esc(T("clubAd.shownIn", "Shown in Translate, ShoutOut and VIP reserV"))}. ${esc(priceNote(quote))}</p>
        <button type="button" data-club-ad-send>${esc(T("clubAd.submit", "Submit for approval"))}</button>
        <p class="status" data-club-ad-status></p>
      </div>`;
    const panel = host.querySelector("[data-club-ad-panel]");
    const status = host.querySelector("[data-club-ad-status]");
    host.querySelector("[data-club-ad-make]").addEventListener("click", () => { panel.hidden = !panel.hidden; });
    host.querySelector("[data-club-ad-send]").addEventListener("click", async event => {
      const button = event.currentTarget;
      button.disabled = true;
      status.textContent = "";
      try {
        const result = await submit(clubId, host.querySelector("[data-club-ad-title]").value, host.querySelector("[data-club-ad-body]").value);
        if (result.checkoutUrl) {
          status.textContent = T("ads.c.redirecting", "Opening secure checkout…");
          root.location.assign(result.checkoutUrl);
          return;
        }
        status.textContent = T("clubAd.sent", "Sent. FLOQR will review your ad.");
        panel.querySelectorAll("input,textarea").forEach(el => { el.disabled = true; });
      } catch (error) {
        status.textContent = String(error?.message || "").replace(/^.*?:\s(?=[A-Z])/, "") || T("clubAd.failed", "The ad could not be sent. Try again.");
        button.disabled = false;
      }
    });
  }

  root.FLOQRClubAd = {draft, renderImage, submit, mount, money, priceNote, WIDTH, HEIGHT};
})(window);
