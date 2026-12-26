/**
 * s3.5.090 (ADR 0034): "Buy a VIP Door Pass" on VIP reserV and the guest list. The venue sets the price
 * on the server; with no price set the venue is not selling them.
 * API: FLOQRDoorPass.mount(host, {t, call, clubLocationId, venueName, night, linkId})
 * s3.6.003 (owner, Dec 25 2026): the offer shows only for a chosen club that sells the pass, with a link to copy.
 */
(function (global) {
  "use strict";

  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c]));
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  function money(cents, currency) {
    try {
      return (cents / 100).toLocaleString(global.FLOQRI18n?.getLanguage?.() || "en", {style: "currency", currency: String(currency || "usd").toUpperCase()});
    } catch (_) {
      return (cents / 100).toFixed(2);
    }
  }

  let latest = 0;
  async function mount(host, opts) {
    if (!host) return;
    const {t, call, clubLocationId, venueName, night, linkId} = opts;
    const load = String(++latest);
    host.dataset.load = load;
    // No club, or a club that is not selling: nothing is drawn.
    const hide = () => { host.classList.add("hidden"); host.innerHTML = ""; };
    hide();
    if (!clubLocationId) return;
    let price = null;
    try {
      price = (await call("passTransfer")({action: "doorPass", clubLocationId})).data;
    } catch (error) {
      console.warn("doorPass price", error?.message || error);
    }
    if (host.dataset.load !== load) return;
    if (!price?.priceCents) return;
    const title = `<strong>VIP Door Pass · ${esc(money(price.priceCents, price.currency))}${venueName ? ` · ${esc(venueName)}` : ""}</strong>`;
    const buyLabel = n => t("portal.vault.doorBuyN", "Buy {n} · {total}").replace("{n}", n).replace("{total}", money(price.priceCents * n, price.currency));
    host.classList.remove("hidden");
    host.innerHTML = `${title}<span class="sub small">${esc(t("portal.vault.doorNote", "Optional entry pass, separate from a table."))}</span>` +
      `<input type="date" data-door-night min="${today()}" value="${esc((typeof night === "function" ? night() : night) || today())}" aria-label="${esc(t("portal.vault.dDate", "Date"))}"/>` +
      `<select data-door-qty aria-label="${esc(t("portal.vault.quantity", "Quantity"))}">${Array.from({length: 10}, (_, i) => `<option>${i + 1}</option>`).join("")}</select>` +
      `<button type="button" class="buttonlike" data-door-buy>${esc(buyLabel(1))}</button>` +
      `<button type="button" class="door-link" data-door-link>${esc(t("portal.vault.doorLink", "Copy link to this offer"))}</button>` +
      `<p class="status" role="status" data-door-status></p>`;
    const buy = host.querySelector("[data-door-buy]");
    host.querySelector("[data-door-qty]").addEventListener("change", e => { buy.textContent = buyLabel(Number(e.target.value)); });
    host.querySelector("[data-door-link]").addEventListener("click", async () => {
      const url = new URL(`vip.html?location=${encodeURIComponent(linkId || clubLocationId)}`, global.location.href).href;
      const status = host.querySelector("[data-door-status]");
      try {
        await global.navigator.clipboard.writeText(url);
        status.textContent = t("portal.vault.doorLinked", "Link copied.");
      } catch (_) {
        status.textContent = url;
      }
    });
    buy.addEventListener("click", async () => {
      const status = host.querySelector("[data-door-status]");
      buy.disabled = true;
      status.textContent = "";
      try {
        const result = (await call("createFloqrCheckoutSession")({
          orderType: "vipDoorPass",
          payload: {clubLocationId, night: host.querySelector("[data-door-night]").value, quantity: Number(host.querySelector("[data-door-qty]").value)},
          returnBase: new URL(".", global.location.href).href
        })).data || {};
        if (!result.checkoutUrl) throw new Error("Stripe checkout did not return a secure payment link.");
        global.location.assign(result.checkoutUrl);
      } catch (error) {
        status.textContent = error?.message || String(error);
        buy.disabled = false;
      }
    });
  }

  global.FLOQRDoorPass = {mount};
})(window);
