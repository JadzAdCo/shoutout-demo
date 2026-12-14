/* FLOQR required-profile access guard v29.04. Include on every protected page. */
(function () {
  "use strict";

  if (window.FLOQR_PROFILE_GUARD_DISABLED || /(?:^|\/)display\.html$/i.test(window.location.pathname)) return;
  // Patron portal owns its own sign-in card; do not bounce already-routed patrons to index.
  const isPatronPortal = /(?:^|\/)patron-portal\.html$/i.test(window.location.pathname);

  const blocker = document.createElement("div");
  blocker.id = "floqrProfileAccessBlocker";
  blocker.className = "floqr-profile-access-blocker";
  blocker.innerHTML = '<div><strong>Checking your FLOQR profile…</strong><p>Every FLOQR member must complete a patron profile before continuing.</p></div>';
  document.body.appendChild(blocker);

  function returnPath() {
    const file = window.location.pathname.split("/").pop() || "index.html";
    const query = new URLSearchParams(window.location.search);
    query.delete("v");
    const search = query.toString();
    return `${file}${search ? `?${search}` : ""}${window.location.hash}`;
  }

  function redirect(reason) {
    if (/\/(?:index\.html)?$/i.test(window.location.pathname)) return;
    if (isPatronPortal && reason === "sign-in") {
      blocker.remove();
      return;
    }
    const query = new URLSearchParams({profileRequired: reason, returnTo: returnPath()});
    window.location.replace(`./?${query.toString()}`);
  }

  function release(profile) {
    blocker.remove();
    window.FLOQRProfileAccess = {verified:true, profile};
    window.dispatchEvent(new CustomEvent("floqr:profile-access-ready", {detail:{profile}}));
  }

  async function start() {
    if (!window.firebaseConfig || !window.firebase?.auth || !window.firebase?.firestore) {
      blocker.querySelector("strong").textContent = "FLOQR profile check unavailable";
      blocker.querySelector("p").textContent = "Refresh the page. If this continues, return to FLOQR and sign in again.";
      return;
    }
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(window.firebaseConfig);
    const auth = firebase.auth(app);
    const db = firebase.firestore(app);
    auth.onAuthStateChanged(async user => {
      if (!user) { redirect("sign-in"); return; }
      try {
        const snap = await db.collection("users").doc(user.uid).get();
        const profile = snap.exists ? snap.data() : {};
        if (profile.mergedInto || profile.accountStatus === "merged") {
          try { await auth.signOut(); } catch (_) {}
          redirect("sign-in");
          return;
        }
        // s3.4.069: same rule as Search (floqr-profile-status.js), so the two pages never send a patron back and forth.
        const complete = window.FLOQRProfileStatus ? window.FLOQRProfileStatus.isComplete(snap.exists ? profile : null) : profile.profileCompleted === true;
        if (!snap.exists || !complete) { redirect("create-profile"); return; }
        release(profile);
      } catch (error) {
        blocker.querySelector("strong").textContent = "We could not verify your profile";
        blocker.querySelector("p").textContent = "Return to FLOQR and sign in again. Your existing profile data was not changed.";
      }
    });
  }

  start();
})();
