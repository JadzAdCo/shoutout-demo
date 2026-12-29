/* BOT DEE standalone page — chat via executeBotSession.
   Design notes: .cursor/rules/design-notes-botdee-page.mdc */
(function () {
  "use strict";
  const byId = id => document.getElementById(id);
  const nav = () => window.FLOQRNav;
  const access = () => window.FLOQRBotDeeAccess;

  function ensureFirebase() {
    try {
      if (window.firebase && !firebase.apps.length && window.firebaseConfig) firebase.initializeApp(window.firebaseConfig);
    } catch (error) {
      console.warn("BOT DEE could not start Firebase", error?.message || error);
    }
  }

  /* s3.6.054 (issue 3): the Ask panel's venue card hands over the venue's public view; open its Place SMARTview. */
  function openPlaceFromAsk() {
    const id = new URL(location.href).searchParams.get("openPlace");
    if (!id) return;
    let saved = null;
    try {
      saved = JSON.parse(window.sessionStorage.getItem("floqr.openPlace.v1") || "null");
      window.sessionStorage.removeItem("floqr.openPlace.v1");
    } catch (e) { saved = null; }
    if (!saved || saved.id !== id || !saved.view || Date.now() - Number(saved.at || 0) > 10 * 60 * 1000) return;
    const sv = window.FLOQRBotDeeSmartView;
    if (!sv?.renderPlaceCard || !sv?.openSessionPopout) return;
    const shell = document.createElement("div");
    shell.innerHTML = sv.renderPlaceCard(saved.view);
    const card = shell.firstElementChild;
    if (card) sv.openSessionPopout({kind: "place", card});
  }

  document.addEventListener("DOMContentLoaded", () => {
    ensureFirebase();
    access()?.activate?.();
    access()?.requireUsage?.();
    nav()?.applyGlobalBack?.("floqrGlobalBack");
    window.FLOQRChromeScheme?.applyDocument?.();
    window.showShoutoutLanding = () => { location.href = nav()?.searchHome?.() || "./?start=search"; };
    window.FLOQRBotDeeChat?.bind({});
    const q = new URL(location.href).searchParams.get("q");
    if (q) {
      const chatInput = byId("botDeeChatInput");
      if (chatInput) {
        chatInput.value = q.slice(0, 2000);
        window.FLOQRBotDeeComposer?.resize?.(chatInput);
        chatInput.focus();
      }
    }
    openPlaceFromAsk();
    window.firebase?.auth?.().onAuthStateChanged(user => {
      access()?.reset?.();
      if (user) access()?.requireUsage?.();
    });
  });
})();
