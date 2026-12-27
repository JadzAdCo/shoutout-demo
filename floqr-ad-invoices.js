/* FLOQR advertising invoices (ADR 0043): the list under the ad forms and on the advertising page, and the wording the
   invoice page shares. The server decides which invoices the viewer may see (listAdInvoices, getAdInvoice). */
(function (root) {
  "use strict";
  const SHOWN = 5;

  function T(key, english, vars = {}) {
    const found = root.FLOQRI18n?.t?.(key);
    return String(found && found !== key ? found : english).replace(/\{(\w+)\}/g, (m, name) => (name in vars ? vars[name] : m));
  }

  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[ch]));
  const locale = () => root.FLOQRI18n?.getLanguage?.() || undefined;
  const date = ms => (ms ? new Date(Number(ms)).toLocaleDateString(locale(), {year: "numeric", month: "short", day: "numeric"}) : "");

  function money(cents, currency = "usd") {
    return new Intl.NumberFormat(locale(), {style: "currency", currency: String(currency || "usd").toUpperCase()}).format((Number(cents) || 0) / 100);
  }

  function statusText(inv) {
    if (inv.paymentStatus === "invoiced") return T("adinvoice.dueBy", "Due {date}", {date: date(inv.dueAtMs)});
    if (inv.paymentStatus === "partially-refunded") return T("adinvoice.partly", "Paid, {amount} refunded", {amount: money(inv.refundedCents, inv.currency)});
    if (inv.paymentStatus === "refunded") return T("adinvoice.refunded", "Refunded");
    if (inv.paymentStatus === "void") return T("adinvoice.void", "Cancelled, nothing due");
    return T("adinvoice.paid", "Paid");
  }

  const rowsHtml = (rows, token) => `<ul class="ad-invoice-list">${rows.map(inv => `<li>
    <a href="./ad-invoice.html?n=${encodeURIComponent(inv.invoiceNumber)}${token ? `#t=${encodeURIComponent(token)}` : ""}">
      <span>${esc(date(inv.issuedAtMs))} · ${esc(inv.title || inv.itemName || inv.invoiceNumber)}</span>
      <span>${esc(money(inv.amountCents, inv.currency))} · ${esc(statusText(inv))}</span></a></li>`).join("")}</ul>`;

  /** clubId: a club's invoices. token: an outside company. Neither: the signed-in person's own. */
  async function mount(host, {clubId = "", token = ""} = {}) {
    if (!host) return;
    const paint = body => {
      host.innerHTML = `<h3 data-floqr-help-id="help-ad-invoices" data-floqr-help-title="${esc(T("adinvoice.list", "Invoices"))}" data-floqr-help-search="invoice|ad invoice|receipt|billing|due date|renewal"
        data-floqr-help-body="Every advertising payment has an invoice: single ads, monthly ads, advertising subscriptions and Si-nema listings. Each renewal gets its own. It is emailed as a PDF and stays here. You see the invoices you paid and those of clubs you manage. Nobody else can open them.">${esc(T("adinvoice.list", "Invoices"))}</h3>${body}`;
      root.FLOQRHelpAttach?.mountAll?.(host);
    };
    try {
      const call = root.firebase.app().functions("us-central1").httpsCallable("listAdInvoices");
      const {invoices = []} = (await call(token ? {token} : clubId ? {clubId} : {}))?.data || {};
      const older = invoices.slice(SHOWN);
      paint(invoices.length ? `${rowsHtml(invoices.slice(0, SHOWN), token)}${older.length
        ? `<details><summary>${esc(T("adinvoice.older", "Older invoices"))} (${older.length})</summary>${rowsHtml(older, token)}</details>` : ""}`
        : `<p class="sub small">${esc(T("adinvoice.none", "No invoices yet."))}</p>`);
    } catch (error) {
      paint(`<p class="sub small">${esc(T("adinvoice.failed", "Invoices could not be loaded. Reload the page."))}</p>`);
    }
  }

  root.FLOQRAdInvoices = {mount, statusText, money, date, T, esc};
})(window);
