/* Free ShoutOuts at bars (ADR 0059): the changing code in the corner of the bar's screen. Loaded by display.html only.
 * The server gives half an hour of codes at a time, so the corner keeps working through a short internet drop.
 * Nothing shows until Master Admin has turned the bar on, or on a preview, or on a screen without its display key. */
(function (root) {
  "use strict";
  const SITE = "https://freeshoutouts.app";
  const REFILL_MS = 10 * 60 * 1000;
  const SMALL = 150; // LED boards this low are too coarse for a QR code
  let codes = [];
  let host = null;
  let shown = "";
  let clubId = "";
  let key = "";
  let drift = 0; // the TV stick's clock can be wrong; the server's time decides

  const scanUrl = code => `${SITE}/s/${encodeURIComponent(clubId)}?h=${encodeURIComponent(code)}`;

  function paint() {
    const now = Date.now() + drift;
    const code = codes.find(row => row.untilMs > now)?.code || "";
    const small = root.innerHeight < SMALL;
    const want = code && `${code}${small}`;
    if (want === shown) return;
    shown = want;
    if (!host) {
      host = document.createElement("aside");
      host.className = "free-shoutout-corner";
      document.body.appendChild(host);
    }
    host.hidden = !code;
    host.classList.toggle("is-small", small);
    host.textContent = "";
    if (!code) return;
    if (!small) {
      const qr = document.createElement("div");
      host.appendChild(qr);
      root.FLOQRQr.render(qr, scanUrl(code), {size: 240});
      const lead = document.createElement("span");
      lead.textContent = "Free ShoutOut";
      host.appendChild(lead);
    }
    const letters = document.createElement("strong");
    letters.textContent = code;
    host.appendChild(letters);
  }

  async function refill() {
    try {
      const result = (await root.firebase.app().functions("us-central1").httpsCallable("getFreeShoutoutScreenCodes")({clubLocationId: clubId, key})).data || {};
      codes = result.open ? result.codes || [] : [];
      if (result.nowMs) drift = result.nowMs - Date.now();
      paint();
    } catch (error) {
      console.warn("[free ShoutOut code]", error?.message || error); // the codes it already has keep working
    }
  }

  /** Called once by display-app.js, after the board has passed Display Security. */
  function start(locationId, accessKey) {
    if (clubId || !locationId || !accessKey) return;
    clubId = locationId;
    key = accessKey;
    refill();
    setInterval(refill, REFILL_MS);
    setInterval(paint, 1000);
  }

  root.FLOQRFreeShoutoutCode = {start, scanUrl};
})(window);
