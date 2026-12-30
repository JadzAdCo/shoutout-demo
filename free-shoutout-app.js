/* Send a free ShoutOut from floqr.app, signed in (ADR 0059). The server checks the code on the bar's screen, the
 * one-an-hour limit and the words; the limit is shared with freeshoutouts.app through the person's confirmed number or email. */
(function () {
  "use strict";
  if (!firebase.apps.length) firebase.initializeApp(window.firebaseConfig);
  const {t} = window.FLOQRFreeShoutouts;
  const byId = id => document.getElementById(id);
  const locationId = String(new URLSearchParams(location.search).get("location") || "").trim();
  const KEEP = `floqr.freeShoutout.${locationId}`; // a scan lasts an hour, so a reload doesn't ask again
  const call = async (name, data) => (await firebase.app().functions("us-central1").httpsCallable(name)(data)).data || {};
  const say = message => { byId("freeStatus").textContent = message; };
  const show = id => ["freeSignIn", "freeScan", "freeSend", "freeAfter"].forEach(one => byId(one).classList.toggle("hidden", one !== id));
  const clock = ms => new Date(ms).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
  const STATES = {
    checking: () => t("stChecking", "It's being checked. You can leave this page."),
    waiting: () => t("stWaiting", "Approved. It plays when the screen is free."),
    playing: () => t("stPlaying", "It's on the screen now. Look up!"),
    played: () => t("stPlayed", "Your ShoutOut has been on the screen."),
    declined: () => t("stDeclined", "This one wasn't approved. It didn't use up your free one, so try different words."),
    dropped: () => t("stDropped", "The screen was busy for too long, so it didn't show.")
  };
  const LIVE = ["checking", "waiting", "playing"];
  let scan = null;
  let timer = 0;

  /** The server's refusal in the person's language. */
  function reason(error) {
    const {error: code, retryAtMs} = error?.details || {};
    if (code === "wait") return t("erWait", "You've used your free ShoutOut here. Your next one is free at {time}.").replace("{time}", clock(retryAtMs));
    if (["old_code", "scan_again"].includes(code)) return t("erCode", "That code has changed. Type the one on the screen now.");
    if (code === "words") return t("erWords", "Some of those words can't go on the screen.");
    if (code === "contact_details") return t("erContact", "Leave out phone numbers, links, emails and handles.");
    if (["too_long", "name_too_long"].includes(code)) return t("erLong", "That's too long for the screen.");
    if (["closed", "no_venue"].includes(code)) return t("erClosed", "This bar isn't taking free ShoutOuts right now.");
    return t("failed", "That didn't work. Try again.");
  }

  /** Runs a form's work once at a time. */
  function onSubmit(form, work) {
    byId(form).addEventListener("submit", async event => {
      event.preventDefault();
      const button = event.target.querySelector("[type=submit]");
      button.disabled = true;
      say("");
      try { await work(); } catch (error) { say(reason(error)); }
      button.disabled = false;
    });
  }

  let preview = 0;
  function paint() {
    clearTimeout(preview);
    preview = setTimeout(() => {
      const url = new URL("./display.html", location.href);
      Object.entries({location: locationId, main: byId("freeMessage").value || "…", sub: byId("freeName").value, template: byId("freeLook").value}).forEach(([key, value]) => url.searchParams.set(key, value));
      if (byId("freePreview").src !== url.href) byId("freePreview").src = url.href;
    }, 700);
  }

  function openForm() {
    const {venue} = scan;
    byId("freeVenue").textContent = venue.name;
    byId("freeMessage").maxLength = venue.maxMessage;
    byId("freeName").maxLength = venue.maxName;
    byId("freeLook").replaceChildren(...venue.templates.map(({id, name}) => new Option(name, id)));
    show("freeSend");
    paint();
  }

  function keep(value) {
    scan = value;
    try { if (value) sessionStorage.setItem(KEEP, JSON.stringify(value)); else sessionStorage.removeItem(KEEP); } catch (_) { /* private browsing: ask again after a reload */ }
  }

  async function useCode(code) {
    const got = await call("scanFreeShoutoutCode", {clubLocationId: locationId, code});
    if (!got.venue?.open) throw Object.assign(new Error("closed"), {details: {error: "closed"}});
    keep(got);
    openForm();
  }

  function follow({id, key, state}) {
    const paintState = now => {
      say((STATES[now] || STATES.played)());
      byId("freeAnother").classList.toggle("hidden", LIVE.includes(now));
      return LIVE.includes(now);
    };
    show("freeAfter");
    if (!paintState(state)) return;
    const check = async () => {
      let going = true;
      try { going = paintState((await call("getFreeShoutoutStatus", {id, key})).state); } catch (_) { /* try again on the next round */ }
      if (going) timer = setTimeout(check, 8000);
    };
    timer = setTimeout(check, 4000);
  }

  onSubmit("freeScan", () => useCode(byId("freeCode").value));
  onSubmit("freeSend", async () => {
    try {
      follow(await call("sendFreeShoutout", {
        clubLocationId: locationId, scan: scan.scan, templateId: byId("freeLook").value, message: byId("freeMessage").value, name: byId("freeName").value
      }));
      byId("freeMessage").value = "";
    } catch (error) {
      const code = error?.details?.error;
      if (code === "scan_again") { keep(null); show("freeScan"); }
      if (code === "wait") { show("freeAfter"); }
      throw error;
    }
  });
  ["freeMessage", "freeName", "freeLook"].forEach(id => byId(id).addEventListener("input", paint));
  byId("freeAnother").addEventListener("click", () => { clearTimeout(timer); say(""); if (scan?.untilMs > Date.now()) openForm(); else show("freeScan"); });
  byId("freePaid").href = window.FLOQRNav?.shoutoutLink?.({locationId}) || `./?start=shoutout&location=${encodeURIComponent(locationId)}`;
  byId("freeVenue").textContent = window.SHOUTOUT_CLUB_LOCATIONS?.[locationId]?.locationName || "FLOQR";

  firebase.auth().onAuthStateChanged(user => {
    clearTimeout(timer);
    if (!user || user.isAnonymous) { show("freeSignIn"); say(t("signIn", "Sign in to FloqR first, then open this page again.")); return; }
    if (!locationId) { location.replace("./shoutout-search.html"); return; }
    byId("freeName").value ||= String(user.displayName || "").split(" ")[0];
    try { const kept = JSON.parse(sessionStorage.getItem(KEEP)); if (kept?.untilMs > Date.now()) scan = kept; } catch (_) { /* ask for the code */ }
    if (scan) openForm(); else show("freeScan");
  });
})();
