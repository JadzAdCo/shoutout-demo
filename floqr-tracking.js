/* Page views, searches and the ad that brought someone here (ADR docs/adr/0054-event-tracking.md).
 * Nothing runs until trackingSettings/global has on: true. Nothing is kept on the device or sent before a yes,
 * except for a signed-in patron who confirmed they live in the US: the server counts them until they say no,
 * unless their connection is in Europe. Then they are asked first too.
 * The server (trackEvent, saveAdClick) checks every answer again and removes anything that is not on its list. */
(function (root) {
  "use strict";

  const KEY = "floqrTracking:v1";
  const DAY_MS = 24 * 60 * 60 * 1000;
  const ANSWER_MS = 180 * DAY_MS;
  const CLICK_MS = 90 * DAY_MS;
  const PAUSE_MS = 10 * 60 * 1000;
  const PAGES = {index: "home", "patron-portal": "patron-portal", translate: "translate", vip: "vip", pickup: "pickup", rydr: "rydr"};
  const ASK_ON = ["home", "patron-portal"];
  // EU, EEA, UK and Switzerland, and the rest of Europe: asking first is right there too.
  const EUROPE = new Set(("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH "
    + "AX GP GF MQ RE YT MF GG JE IM GI FO SJ AD AL BA BY MC MD ME MK RS RU SM TR UA VA XK").split(" "));
  const AD_PARAMS = ["gclid", "gbraid", "wbraid", "fbclid", "msclkid", "ttclid"];

  const read = (store, key) => { try { return JSON.parse(root[store].getItem(key)) || null; } catch (_) { return null; } };
  const write = (store, key, value) => { try { value ? root[store].setItem(key, JSON.stringify(value)) : root[store].removeItem(key); } catch (_) { /* private mode */ } };
  const gpc = () => root.navigator?.globalPrivacyControl === true;

  function t(key, fallback) {
    const s = root.FLOQRI18n?.t ? root.FLOQRI18n.t(key) : "";
    return s && s !== key ? s : fallback;
  }

  function pageName(pathname) {
    const file = String(pathname || "").split("/").pop().replace(/\.html$/, "") || "index";
    return Object.hasOwn(PAGES, file) ? PAGES[file] : "";
  }

  /** The kind of site someone came from. The address itself is never sent. */
  function referrerType(referrer, host, hasAdClick) {
    if (hasAdClick) return "ad";
    let from = "";
    try { from = new URL(referrer).hostname.replace(/^www\./, ""); } catch (_) { return "direct"; }
    const is = domain => from === domain || from.endsWith(`.${domain}`);
    if (from === String(host || "").replace(/^www\./, "") || is("floqr.app")) return "floqr";
    if (is("freeshoutouts.app")) return "freeshoutouts";
    if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|baidu)\./.test(from)) return "search";
    if (["instagram.com", "facebook.com", "tiktok.com", "x.com", "t.co", "youtube.com", "linkedin.com", "snapchat.com", "threads.net", "reddit.com"].some(is)) return "social";
    return "other";
  }

  function adClickFrom(search, nowMs) {
    const params = new URLSearchParams(search || "");
    const param = AD_PARAMS.find(name => /^[A-Za-z0-9_.-]{10,500}$/.test(params.get(name) || ""));
    return param ? {param, value: params.get(param), at: nowMs} : null;
  }

  const countBucket = n => (n <= 0 ? "0" : n <= 5 ? "1_5" : n <= 20 ? "6_20" : "over_20");

  // Read now, before the page tidies its own address. Held in memory only.
  const landed = adClickFrom(root.location?.search, Date.now());
  let on = false;
  let user = null;
  let searchTimer = null;
  let europe; // true, false, or undefined until the server needs to know
  let looking = null;

  /** The answer given on this device by someone who was not signed in. */
  function answer() {
    const row = read("localStorage", KEY);
    if (!row) return null;
    if (Date.now() - Number(row.at || 0) < ANSWER_MS) return row;
    write("localStorage", KEY, null);
    return null;
  }

  const call = (name, data) => root.firebase.app().functions("us-central1").httpsCallable(name)(data).then(result => result.data || {}).catch(() => ({reason: "failed"}));

  /** Is this connection in Europe? The country of the internet address, or the device's time zone if that can't be read. */
  function inEurope() {
    looking = looking || Promise.resolve(root.FLOQRGeoSearch?.ipLocation?.({})).catch(() => null).then(place => {
      if (place?.countryCode) return EUROPE.has(place.countryCode);
      let zone = "";
      try { zone = root.Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (_) { /* unknown */ }
      return !zone || /^(Europe\/|Atlantic\/(Azores|Canary|Faroe|Madeira|Reykjavik)|Asia\/(Nicosia|Famagusta)|Africa\/Ceuta|Arctic\/)/.test(zone);
    });
    return looking;
  }

  /** The server says "connection" when the answer depends on where the patron is connecting from. Looked up only then. */
  async function callAsPatron(name, data) {
    const send = () => call(name, {...data, ...(europe === undefined ? {} : {europe})});
    const result = await send();
    if (result.reason !== "connection") return result;
    europe = await inEurope();
    return send();
  }

  const pauseKey = () => `floqrTrackingPause:${user ? user.uid : "visitor"}`;

  async function track(event, properties) {
    if (!on) return;
    const said = user ? null : answer();
    if (!user && said?.analytics !== true) {
      if (!said) ask();
      return;
    }
    if (Number(read("sessionStorage", pauseKey()) || 0) > Date.now()) return;
    const result = user
      ? await callAsPatron("trackEvent", {event, properties, gpc: gpc()})
      : await call("trackEvent", {event, properties, gpc: gpc(), visitor: {id: said.id, analytics: true, ads: said.ads === true, gpc: gpc()}});
    if (result.sent || !["no", "age", "blocked", "country", "unanswered"].includes(result.reason)) return;
    // Ask the server again in ten minutes, so a change in My Privacy is picked up.
    write("sessionStorage", pauseKey(), Date.now() + PAUSE_MS);
    // "country": the patron is asked where they live first (floqr-residence.js), then recheck() comes back here.
    if (result.reason === "unanswered") ask();
  }

  function pageViewed() {
    const route = pageName(root.location.pathname);
    if (route) return track("Page Viewed", {route, referrer_type: referrerType(root.document.referrer, root.location.hostname, !!landed), has_ad_click: !!landed});
  }

  /** Signed in: the server keeps it if My Privacy allows. Not signed in: kept here after a yes, until they sign in. */
  async function adClick() {
    const said = answer();
    if (!user) {
      if (landed && said?.ads && !gpc()) write("localStorage", KEY, {...said, click: landed});
      return;
    }
    const kept = said?.click && Date.now() - said.click.at < CLICK_MS ? said.click : null;
    const click = landed || kept;
    if (!click) return;
    const result = await callAsPatron("saveAdClick", {param: click.param, value: click.value, gpc: gpc()});
    if (said?.click && result.reason !== "failed") write("localStorage", KEY, {...said, click: undefined});
  }

  /** Called by the search code. Waits until typing stops; the words are never passed in. */
  function searched(source, resultCount) {
    const type = {events: "event", clubLocations: "venue"}[source];
    if (!on || !type) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => track("Event Searched", {query_type: type, result_count_bucket: countBucket(resultCount)}), 2000);
  }

  async function saveAnswer(analytics, ads) {
    if (!user) {
      write("localStorage", KEY, analytics ? {analytics, ads, id: root.crypto.randomUUID(), at: Date.now()} : {analytics, ads: false, at: Date.now()});
    } else {
      const db = root.firebase.firestore();
      const at = root.firebase.firestore.FieldValue.serverTimestamp();
      // An earlier answer about sharing stays unless this one adds a yes.
      const choice = {analyticsConsent: analytics, ...(ads ? {dataSharingConsent: true} : {})};
      await db.collection("users").doc(user.uid).set({...choice, privacyUpdatedAt: at}, {merge: true});
      await db.collection("privacyConsents").add({uid: user.uid, type: "trackingChoice", ...choice, source: "question", createdAt: at});
      write("sessionStorage", pauseKey(), null);
    }
    if (analytics) await Promise.all([pageViewed(), adClick()]);
  }

  /** One question at the bottom of Search and My Profile. Saying no takes one tap, like saying yes. */
  function ask() {
    const doc = root.document;
    if (!ASK_ON.includes(pageName(root.location.pathname)) || doc.getElementById("floqrTrackingAsk")) return;
    const box = doc.createElement("section");
    box.id = "floqrTrackingAsk";
    box.setAttribute("aria-labelledby", "floqrTrackingAskText");
    box.style.cssText = "position:fixed;inset-inline:12px;bottom:12px;z-index:900;max-width:560px;margin-inline:auto;padding:16px;border-radius:16px;background:#14141c;color:#fff;border:1px solid #4a4a5e;box-shadow:0 8px 32px rgba(0,0,0,.5);font-size:15px;line-height:1.45;max-height:80vh;overflow:auto";
    const add = (parent, tag, text, style) => {
      const el = doc.createElement(tag);
      if (text) el.textContent = text;
      if (style) el.style.cssText = style;
      parent.appendChild(el);
      return el;
    };
    const line = add(box, "p", t("track.ask", "May FLOQR count the pages and features you use, to improve the app? Our provider Twilio Segment handles the counts. Your name, contact details and what you type are never included. For people 18 or over."), "margin:0 0 10px");
    line.id = "floqrTrackingAskText";
    let ads = null;
    if (!gpc()) {
      const label = add(box, "label", "", "display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;min-height:24px;color:#fff;font-weight:400");
      ads = add(label, "input", "", "width:20px;height:20px;margin:0;flex:none");
      ads.type = "checkbox";
      add(label, "span", t("track.askAds", "Also remember which ad brought me here, and allow sharing with ad partners"));
    }
    const row = add(box, "div", "", "display:flex;flex-wrap:wrap;gap:10px;align-items:stretch");
    const button = "flex:1 1 130px;min-height:44px;border-radius:12px;border:1px solid #fff;background:#fff;color:#14141c;font:inherit;font-weight:600;cursor:pointer";
    const no = add(row, "button", t("track.no", "No thanks"), button);
    const yes = add(row, "button", t("track.yes", "I'm 18 or over, allow"), button);
    const link = add(row, "a", t("app.privacyPolicy", "Privacy Policy"), "color:#fff;text-decoration:underline;padding:10px 0");
    link.href = "./privacy.html";
    [[no, false], [yes, true]].forEach(([el, analytics]) => {
      el.type = "button";
      el.addEventListener("click", () => {
        const agreed = analytics && ads?.checked === true;
        box.remove();
        saveAnswer(analytics, agreed).catch(error => console.warn("FLOQR tracking choice was not saved", error?.message || error));
      });
    });
    doc.body.appendChild(box);
  }

  /** After the patron confirms a country: the rule may have changed, so ask the server again now. */
  function recheck() {
    if (!read("sessionStorage", pauseKey())) return;
    write("sessionStorage", pauseKey(), null);
    root.document.getElementById("floqrTrackingAsk")?.remove();
    return Promise.all([pageViewed(), adClick()]);
  }

  /** privacy.html: someone without an account can take back a yes on this device. */
  function bindStop(button, done) {
    if (!button || !done || answer()?.analytics !== true) return;
    button.hidden = false;
    button.addEventListener("click", () => {
      write("localStorage", KEY, {analytics: false, ads: false, at: Date.now()});
      button.hidden = true;
      done.hidden = false;
    });
  }

  async function start() {
    if (!root.firebase?.apps?.length || !root.firebase.firestore || !root.firebase.auth) return;
    const cached = read("sessionStorage", "floqrTrackingOn");
    if (cached && cached.until > Date.now()) on = cached.on;
    else {
      try {
        const snap = await root.firebase.firestore().collection("trackingSettings").doc("global").get();
        on = snap.data()?.on === true;
      } catch (_) { on = false; }
      write("sessionStorage", "floqrTrackingOn", {on, until: Date.now() + PAUSE_MS});
    }
    if (!on) return;
    let seen;
    root.firebase.auth().onAuthStateChanged(next => {
      const uid = next?.uid || "";
      if (uid === seen) return;
      const first = seen === undefined;
      seen = uid;
      user = next;
      root.document.getElementById("floqrTrackingAsk")?.remove();
      if (first) pageViewed();
      adClick();
    });
  }

  root.FLOQRTracking = {searched, recheck, bindStop, pageName, referrerType, adClickFrom, countBucket};
  if (root.document?.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start);
  else if (root.document) start();
})(window);
