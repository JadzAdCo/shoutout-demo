/* Ad invoice view (ADR 0043). getAdInvoice decides who may open it.
   ?t=<token>            a texted ad, by its private link
   ?n=<number>           signed in: the person billed, an admin of the club, or Master Admin (?invoice= in emails before s3.6.014)
   ?n=<number>#t=<token> an outside company, by its private link */
(function () {
  "use strict";

  if (!firebase.apps.length) firebase.initializeApp(window.firebaseConfig);

  const {T, esc, money, date, statusText} = window.FLOQRAdInvoices;
  const params = new URLSearchParams(location.search);
  const token = params.get("t") || "";
  const number = params.get("n") || params.get("invoice") || "";
  const companyToken = new URLSearchParams(location.hash.slice(1)).get("t") || "";
  let invoice = null;

  const byId = id => document.getElementById(id);
  const setStatus = message => { byId("adInvoiceStatus").textContent = message || ""; };

  function render() {
    if (!invoice) return;
    const inv = invoice;
    const how = {subscription: T("adinvoice.paySub", "Subscription, by card"), invoice: T("adinvoice.payInvoice", "By invoice")}[inv.paymentMode] || T("adinvoice.payCard", "Card");
    const rows = [
      [T("adinvoice.number", "Invoice"), inv.invoiceNumber],
      [T("adinvoice.issued", "Issued"), date(inv.issuedAtMs)],
      [T("adinvoice.from", "From"), inv.issuer],
      [T("adinvoice.billTo", "Billed to"), [inv.billToName, inv.billToEmail, inv.billToPhoneMasked].filter(Boolean).join(" · ")],
      [T("adinvoice.item", "Ad"), [inv.title, inv.itemName].filter(Boolean).join(" · ")],
      [T("adinvoice.period", "Period"), inv.periodEndMs ? `${date(inv.periodStartMs)} – ${date(inv.periodEndMs)}` : ""],
      [T("adinvoice.contract", "Contract"), inv.contractRef],
      [T("adinvoice.payment", "Payment"), how],
      [T("adinvoice.state", "Status"), statusText(inv)],
      [T("adinvoice.reference", "Payment reference"), inv.paymentReference],
      [T("adinvoice.total", "Total"), money(inv.amountCents, inv.currency)]
    ].filter(([, value]) => value);
    byId("adInvoiceRows").innerHTML = rows.map(([label, value]) => `<div><span>${esc(label)}</span><strong><bdi>${esc(value)}</bdi></strong></div>`).join("");
    byId("adInvoiceNotes").textContent = [inv.noRefund ? T("adinvoice.noRefund", "Payments for ads are not refunded, except where the law requires it.") : "",
      T("adinvoice.confidential", "Confidential: billing data for the billed account only.")].filter(Boolean).join(" ");
    byId("adInvoiceCard").classList.remove("hidden");
    setStatus("");
  }

  async function fetchInvoice(data) {
    setStatus(T("adinvoice.loading", "Loading invoice…"));
    try {
      invoice = (await firebase.app().functions("us-central1").httpsCallable("getAdInvoice")(data))?.data || null;
      render();
    } catch (error) {
      setStatus(error?.code === "functions/not-found" ? T("adinvoice.notFound", "Invoice not found.")
        : String(error?.message || "").replace(/^.*?:\s(?=[A-Z])/, "") || T("adinvoice.notFound", "Invoice not found."));
    }
  }

  function start() {
    byId("adInvoicePrintBtn").addEventListener("click", () => window.print());
    window.addEventListener("floqr:ui-language", render);
    if (token) { fetchInvoice({token}); return; }
    if (!number) { setStatus(T("adinvoice.notFound", "Invoice not found.")); return; }
    if (companyToken) { fetchInvoice({invoiceNumber: number, companyToken}); return; }
    setStatus(T("adinvoice.signIn", "Restoring your session…"));
    // This page is public (private links open it), so the shell's automatic move to sign-in is off here.
    // With no private link, a signed-out visitor goes to the main FLOQR sign-in page (every provider and the
    // code option) and comes back to this invoice afterwards (issue 11, s3.6.047).
    const signInHref = () => window.FLOQRSessionShell?.loginHref?.() || "./?profileRequired=sign-in";
    const link = byId("adInvoiceSignInBtn");
    if (link) link.setAttribute("href", signInHref());
    firebase.auth().onAuthStateChanged(user => {
      byId("adInvoiceSignIn").classList.toggle("hidden", !!user);
      if (user) { fetchInvoice({invoiceNumber: number}); return; }
      setStatus(T("adinvoice.signInNeeded", "Sign in to FLOQR to view this invoice."));
      window.location.replace(signInHref());
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
