/* Age check (s3.4.026) — window.FLOQRAgeGate.ensureAdult().
 * Asks the date of birth once and sends it to setAgeBand; the server keeps the band and the age in whole years (up to
 * 25), never the date. Resolves true when the patron meets their country's minimum age (Master Admin → Legal &
 * Retention → Age Rules, s3.4.072), false otherwise. Used by Translate and My Likeness. */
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
    el.innerHTML = `
      <form class="floqr-age-gate-body">
        <h2 id="floqrAgeGateTitle"></h2>
        <p class="floqr-age-gate-sub"></p>
        <label class="floqr-age-gate-label"><span></span><input type="date" required autocomplete="bday"/></label>
        <p class="floqr-age-gate-msg" role="status" aria-live="polite"></p>
        <div class="floqr-age-gate-row">
          <a class="buttonlike floqr-age-gate-back" href="./"></a>
          <button type="submit" class="buttonlike floqr-age-gate-ok"></button>
        </div>
      </form>`;
    document.body.appendChild(el);
    el.querySelector("h2").textContent = t("ageGate.title", "How old are you?");
    el.querySelector(".floqr-age-gate-sub").textContent = t("ageGate.sub", "Enter your date of birth once. We keep only your age in years (up to 25) to apply your country's age rules, never the date.");
    el.querySelector(".floqr-age-gate-label span").textContent = t("ageGate.label", "Date of birth");
    el.querySelector(".floqr-age-gate-back").textContent = t("ageGate.back", "Back to Search");
    el.querySelector(".floqr-age-gate-ok").textContent = t("ageGate.ok", "Continue");
    return el;
  }

  let lastMinAge = 18;

  function blockedText(minAge) {
    const n = Number(minAge) || lastMinAge || 18;
    return n === 18
      ? t("ageGate.under18", "This feature is for people 18 and over.")
      : t("ageGate.underMin", "This feature is for people {age} and over in your country.", {age: n});
  }

  function blocked(el, minAge) {
    lastMinAge = Number(minAge) || lastMinAge;
    el.querySelector(".floqr-age-gate-label")?.remove();
    el.querySelector(".floqr-age-gate-ok")?.remove();
    el.querySelector(".floqr-age-gate-sub").textContent = blockedText(minAge);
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
      blocked(el, out.minAge);
      return false;
    }
    el.classList.remove("hidden");
    return new Promise(resolve => {
      const form = el.querySelector("form");
      const msg = el.querySelector(".floqr-age-gate-msg");
      form.addEventListener("submit", async e => {
        e.preventDefault();
        const value = form.querySelector("input").value;
        msg.textContent = "";
        try {
          const saved = (await fn("setAgeBand")({birthDate: value})).data || {};
          if (saved.allowed) {
            cached = saved;
            el.classList.add("hidden");
            resolve(true);
          } else {
            blocked(el, saved.minAge);
            resolve(false);
          }
        } catch (err) {
          msg.textContent = String(err?.message || "").includes("age_locked")
            ? t("ageGate.locked", "Your age was already set. Contact FLOQR support to change it.")
            : t("ageGate.bad", "Check the date and try again.");
        }
      });
    });
  }

  global.FLOQRAgeGate = {ensureAdult, blockedText};
})(window);
