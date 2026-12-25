/**
 * s3.5.090 (ADR 0034): "Buy a VIP Door Pass" on VIP reserV and the guest list. The venue sets the price
 * on the server; with no price set the venue is not selling them.
 * API: FLOQRDoorPass.mount(host, {t, call, clubLocationId, venueName, night, always})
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
    const {t, call, clubLocationId, venueName, night, always} = opts;
    const load = String(++latest);
    host.dataset.load = load;
    const title = `<strong>${esc(t("portal.vault.doorBuy", "Buy a VIP Door Pass"))}${venueName ? ` · ${esc(venueName)}` : ""}</strong>`;
    // On VIP reserV the offer is always at the top; elsewhere it shows only when the venue sells.
    const note = line => {
      host.classList.toggle("hidden", !always);
      host.innerHTML = always ? `${title}<span class="sub small">${esc(line)}</span>` : "";
    };
    if (!clubLocationId) return note(t("portal.vault.doorChoose", "Choose a venue below to see the price."));
    let price = null;
    try {
      price = (await call("passTransfer")({action: "doorPass", clubLocationId})).data;
    } catch (error) {
      console.warn("doorPass price", error?.message || error);
    }
    if (host.dataset.load !== load) return;
    if (!price?.priceCents) return note(t("portal.vault.doorOff", "This venue is not selling VIP Door Passes yet."));
    host.classList.remove("hidden");
    host.innerHTML = `${title}<span class="sub small">${esc(t("portal.vault.doorNote", "Optional entry pass, separate from a table."))} ${esc(money(price.priceCents, price.currency))}</span>` +
      `<input type="date" data-door-night min="${today()}" value="${esc(night || today())}" aria-label="${esc(t("portal.vault.dDate", "Date"))}"/>` +
      `<select data-door-qty aria-label="${esc(t("portal.vault.quantity", "Quantity"))}">${Array.from({length: 10}, (_, i) => `<option>${i + 1}</option>`).join("")}</select>` +
      `<button type="button" class="buttonlike" data-door-buy>${esc(t("portal.vault.doorBuy", "Buy a VIP Door Pass"))}</button><p class="status" role="status" data-door-status></p>`;
    const buy = host.querySelector("[data-door-buy]");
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
