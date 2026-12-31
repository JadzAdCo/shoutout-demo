/* FLOQR Beta (ADR 0068). beta.html on the live site asks the server for a one-time code; beta.html on the beta site swaps
 * it and signs the person in there. On the other beta pages (floqr-nav.js loads this) it shows a strip with the way back. */
(function (root) {
  "use strict";
  const BETA = "https://floqr-test-54ec91-web.web.app";
  const LIVE = "https://jadzadco.github.io/shoutout-demo/";
  // Set to true once the live half (issueBetaSiteCode, betaSiteExchange, beta.html) is released. Until then beta pages offer no sign-in here.
  const SIGN_IN_OPEN = false;
  const ASK_AGAIN_MS = 12 * 60 * 60 * 1000; // functions/beta-site-core.js COPY_TTL_MS
  const CONSENT_MS = 90 * 24 * 60 * 60 * 1000;
  const PENDING = "floqr.betaSignIn";
  const doc = root.document;
  const onBeta = root.location.origin === BETA;
  const byId = id => doc.getElementById(id);
  const TEXT = {
    bar: "FLOQR Beta: test version", back: "Back to FLOQR", signIn: "Sign in with your FLOQR account",
    wait: "Opening FLOQR Beta…",
    not_tester: "The beta version is for invited beta testers.",
    age: "First confirm in My Profile that you are 18 or older.",
    country: "First choose your country of residence in My Profile.",
    eu: "The beta version isn’t open in your country yet.",
    closed: "This account can’t open the beta version.",
    expired: "That took too long. Please try again.",
    unavailable: "The beta version isn’t available right now. Please try again later."
  };
  const t = key => {
    const value = root.FLOQRI18n?.t?.(`beta.site.${key}`);
    return value && value !== `beta.site.${key}` ? value : TEXT[key];
  };

  const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const random = () => encode(root.crypto.getRandomValues(new Uint8Array(32)));
  const hash = async value => encode(new Uint8Array(await root.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
  /** Only a page of this site, never another address. */
  const safePage = (value = "") => (/^([a-z0-9-]+\.html)?(\?[^#]*)?$/i.test(value) && !/^beta\.html/i.test(value) ? `./${value}` : "./");
  const claimsOf = async user => (await user.getIdTokenResult().catch(() => null))?.claims || {};
  /** True once the 12 hours are over. Accounts that didn't come through the live site are left alone. */
  const mustAsk = claims => !!claims.floqrBeta && Date.now() >= Number(claims.auth_time) * 1000 + ASK_AGAIN_MS;
  const signedInUser = () => new Promise(resolve => { const stop = fire().auth().onAuthStateChanged(user => { setTimeout(() => stop()); resolve(user); }); });

  function fire() {
    if (!root.firebase?.apps?.length && root.firebaseConfig) root.firebase.initializeApp(root.firebaseConfig);
    return root.firebase;
  }
  const call = async (name, data) => (await fire().app().functions("us-central1").httpsCallable(name)(data)).data || {};

  function say(message, busy) {
    const el = byId("betaSiteStatus");
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("is-busy", !!busy);
  }
  function fail(error) {
    const reason = TEXT[error?.message] && !["bar", "back", "signIn", "wait"].includes(error.message) ? error.message : "unavailable";
    say(t(reason));
    const again = byId("betaSiteContinue");
    byId("betaSiteCard")?.classList.toggle("hidden", !["expired", "unavailable"].includes(reason));
    if (again) again.disabled = false;
  }

  /* On the beta site. */
  async function begin(back) {
    const verifier = random();
    const state = random();
    root.sessionStorage.setItem(PENDING, JSON.stringify({verifier, state, back}));
    root.location.replace(`${LIVE}beta.html?${new URLSearchParams({challenge: await hash(verifier), state})}`);
  }
  async function finish(code, state) {
    root.history.replaceState(null, "", root.location.pathname);
    let pending = null;
    try { pending = JSON.parse(root.sessionStorage.getItem(PENDING)); } catch (_) { /* nothing was started here */ }
    root.sessionStorage.removeItem(PENDING);
    if (!pending || pending.state !== state) throw new Error("expired");
    const {customToken} = await call("betaSiteSignIn", {code, verifier: pending.verifier});
    await fire().auth().signInWithCustomToken(customToken);
    root.location.replace(safePage(pending.back));
  }

  /* On the live site. */
  const consentKey = uid => `floqr-beta-consent:${uid}`;
  function agreed(uid) {
    try { return Number(root.localStorage.getItem(consentKey(uid)) || 0) > Date.now(); } catch (_) { return false; }
  }
  async function handOver(uid, challenge, state) {
    const button = byId("betaSiteContinue");
    button.disabled = true;
    say(t("wait"), true);
    try {
      const {redirect} = await call("issueBetaSiteCode", {challenge, state});
      if (!String(redirect).startsWith(`${BETA}/beta.html?`)) throw new Error("unavailable");
      try { root.localStorage.setItem(consentKey(uid), String(Date.now() + CONSENT_MS)); } catch (_) { /* asked again next time */ }
      root.location.replace(redirect);
    } catch (error) {
      fail(error);
    }
  }

  async function page() {
    const q = new URLSearchParams(root.location.search);
    if (onBeta && !SIGN_IN_OPEN) return void say(t("unavailable"));
    if (onBeta) {
      say(t("wait"), true);
      byId("betaSiteContinue").addEventListener("click", () => begin("").catch(fail));
      try {
        if (q.has("code")) await finish(q.get("code"), q.get("state"));
        else {
          const user = await signedInUser();
          if (user && !mustAsk(await claimsOf(user))) return void root.location.replace(safePage(q.get("back") || ""));
          await begin(q.get("back") || "");
        }
      } catch (error) {
        fail(error);
      }
      return;
    }
    const challenge = q.get("challenge");
    const state = q.get("state");
    // Opened from Search: the beta site starts, so only the browser tab that asked can use the code.
    if (!challenge || !state) return void root.location.replace(`${BETA}/beta.html`);
    fire().auth().onAuthStateChanged(user => {
      if (!user) return void root.FLOQRSessionShell?.redirectToLogin?.();
      const button = byId("betaSiteContinue");
      button.onclick = () => handOver(user.uid, challenge, state);
      if (agreed(user.uid)) return void button.onclick();
      byId("betaSiteCard").classList.remove("hidden");
    });
  }

  /* The strip on every other beta page. */
  function strip() {
    if (root.self !== root.top || /(^|\/)display/i.test(root.location.pathname)) return;
    const bar = doc.createElement("div");
    bar.id = "floqrBetaStrip";
    bar.setAttribute("role", "note");
    bar.style.cssText = "display:flex;flex-wrap:wrap;gap:4px 16px;justify-content:center;align-items:center;padding:8px 14px;background:#10132a;color:#fff;font:600 14px/1.4 system-ui,sans-serif;position:relative;z-index:5";
    const name = doc.createElement("span");
    const link = doc.createElement("a");
    link.style.cssText = "color:#dfff5a;text-decoration:underline;padding:4px 0";
    bar.append(name, link);
    let signedIn = true;
    const paint = () => {
      name.textContent = t("bar");
      link.textContent = t(signedIn ? "back" : "signIn");
      link.href = signedIn ? LIVE : "./beta.html";
      link.hidden = !signedIn && !SIGN_IN_OPEN;
    };
    paint();
    doc.body.prepend(bar);
    root.addEventListener("floqr:ui-language", paint);
    const auth = root.firebase?.auth && fire()?.apps?.length ? root.firebase.auth() : null;
    auth?.onAuthStateChanged(async user => {
      signedIn = !!user;
      paint();
      if (!user || !mustAsk(await claimsOf(user))) return;
      const here = `${root.location.pathname.split("/").pop() || "index.html"}${root.location.search}`;
      root.location.replace(`./beta.html?${new URLSearchParams({back: here})}`);
    });
  }

  const start = () => {
    if (doc.body.hasAttribute("data-floqr-beta-page")) page();
    else if (onBeta) strip();
  };
  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", start);
  else start();
})(window);
