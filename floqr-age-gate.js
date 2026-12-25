/* Age check (s3.4.026) — window.FLOQRAgeGate.ensureAdult().
 * s3.5.078: asks the patron to confirm they are of age (their country's minimum, never below 18) once; the answer is kept
 * on their profile (users/{uid}.ageBand "18+"), so they are not asked again. No date of birth is asked here. Resolves true when the patron meets their country's minimum age (Master Admin → Legal &
 * Retention → Age Rules, s3.4.083), false otherwise. Used by Translate and My Likeness. */
(function (global) {
  "use strict";

  function t(key, fallback, vars) {
    const s = global.FLOQRI18n?.t?.(key, vars);
    const out = s && s !== key ? s : fallback;
    return vars ? String(out).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : out;
  }
  function fn(name) {
    return global.firebase.app().functions("us-central1").httpsCallable(name);
  }

  let cached = null; // {allowed, minAge} once the server has said the patron meets the minimum

  function sheet() {
    let el = document.getElementById("floqrAgeGate");
    if (el) return el;
    el = document.createElement("div");
    el.id = "floqrAgeGate";
    el.className = "floqr-age-gate";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "floqrAgeGateTitle");
    // s3.5.078: a confirmation, not a date of birth. Asked once; the answer is kept on the profile.
    el.innerHTML = `
      <form class="floqr-age-gate-body">
        <h2 id="floqrAgeGateTitle"></h2>
        <p class="floqr-age-gate-sub"></p>
        <label class="floqr-age-gate-label floqr-age-gate-check"><input type="checkbox" required/><span></span></label>
        <p class="floqr-age-gate-msg" role="status" aria-live="polite"></p>
        <div class="floqr-age-gate-row">
          <a class="buttonlike floqr-age-gate-back" href="./"></a>
          <button type="button" class="buttonlike floqr-age-gate-under"></button>
          <button type="submit" class="buttonlike floqr-age-gate-ok"></button>
        </div>
      </form>`;
    document.body.appendChild(el);
    el.querySelector("h2").textContent = t("ageGate.title", "How old are you?");
    el.querySelector(".floqr-age-gate-back").textContent = t("ageGate.back", "Back to Search");
    el.querySelector(".floqr-age-gate-ok").textContent = t("ageGate.ok", "Continue");
    return el;
  }

  /** The age the person confirms: their country's minimum, never below 18. */
  function certifiedAge(minAge) {
    return Math.max(18, Number(minAge) || 18);
  }

  function paintAsk(el, minAge) {
    const n = certifiedAge(minAge);
    el.querySelector(".floqr-age-gate-sub").textContent = t("ageGate.certSub", "This feature is for people {age} and over. Please confirm your age to continue.", {age: n});
    el.querySelector(".floqr-age-gate-check span").textContent = t("ageGate.certCheck", "I confirm that I am {age} or older.", {age: n});
    el.querySelector(".floqr-age-gate-under").textContent = t("ageGate.certUnder", "I am under {age}", {age: n});
  }

  let lastMinAge = 18;

  function blockedText(minAge) {
    const n = Number(minAge) || lastMinAge || 18;
    return n === 18
      ? t("ageGate.under18", "This feature is for people 18 and over.")
      : t("ageGate.underMin", "This feature is for people {age} and over in your country.", {age: n});
  }

  function blocked(el, minAge, review) {
    lastMinAge = Number(minAge) || lastMinAge;
    el.querySelector(".floqr-age-gate-label")?.remove();
    el.querySelector(".floqr-age-gate-ok")?.remove();
    el.querySelector(".floqr-age-gate-under")?.remove();
    el.querySelector(".floqr-age-gate-sub").textContent = blockedText(minAge);
    // s3.5.079: a blocked patron can ask FLOQR to review their age.
    if (global.FLOQRAgeReview && !el.querySelector(".floqr-age-gate-review")) {
      const host = document.createElement("div");
      host.className = "floqr-age-gate-review";
      el.querySelector("form").insertBefore(host, el.querySelector(".floqr-age-gate-msg"));
      global.FLOQRAgeReview.paint(host, review || null);
    }
    el.classList.remove("hidden");
  }

  /** @returns {Promise<boolean>} */
  async function ensureAdult() {
    if (cached?.allowed) return true;
    let out = {};
    try {
      out = (await fn("getAgeBand")({})).data || {};
    } catch (_) {}
    if (out.allowed) {
      cached = out;
      return true;
    }
    const el = sheet();
    if (out.ageBand) {
      blocked(el, out.minAge, out.review);
      return false;
    }
    paintAsk(el, out.minAge);
    el.classList.remove("hidden");
    return new Promise(resolve => {
      const form = el.querySelector("form");
      const msg = el.querySelector(".floqr-age-gate-msg");
      async function answer(certify) {
        msg.textContent = "";
        try {
          const saved = (await fn("setAgeBand")({certify})).data || {};
          if (saved.allowed) {
            cached = saved;
            el.classList.add("hidden");
            resolve(true);
          } else {
            blocked(el, saved.minAge || out.minAge, saved.review);
            resolve(false);
          }
        } catch (err) {
          msg.textContent = String(err?.message || "").includes("age_locked")
            ? t("ageGate.locked", "Your age was already set. Contact FLOQR support to change it.")
            : t("ageGate.retry", "Something went wrong. Try again.");
        }
      }
      form.addEventListener("submit", e => {
        e.preventDefault();
        if (form.querySelector("input[type=checkbox]").checked) answer(true);
      });
      el.querySelector(".floqr-age-gate-under").addEventListener("click", () => answer(false));
    });
  }

  global.FLOQRAgeGate = {ensureAdult, blockedText, certifiedAge};
})(window);
