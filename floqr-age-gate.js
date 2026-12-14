/* Age check (s3.4.026) — window.FLOQRAgeGate.ensureAdult().
 * Asks the date of birth once, sends it to setAgeBand, and the server keeps only the band (under18 | 18-20 | 21+).
 * Resolves true for 18+, false otherwise. Used by Translate; BOT DEE and My Likeness next. */
(function (global) {
  "use strict";

  function t(key, fallback) {
    const s = global.FLOQRI18n?.t?.(key);
    return s && s !== key ? s : fallback;
  }
  function fn(name) {
    return global.firebase.app().functions("us-central1").httpsCallable(name);
  }

  let cached = "";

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
    el.querySelector(".floqr-age-gate-sub").textContent = t("ageGate.sub", "Enter your date of birth once. We only keep whether you're 18+ or 21+, never the date.");
    el.querySelector(".floqr-age-gate-label span").textContent = t("ageGate.label", "Date of birth");
    el.querySelector(".floqr-age-gate-back").textContent = t("ageGate.back", "Back to Search");
    el.querySelector(".floqr-age-gate-ok").textContent = t("ageGate.ok", "Continue");
    return el;
  }

  function blocked(el) {
    el.querySelector(".floqr-age-gate-label").remove();
    el.querySelector(".floqr-age-gate-ok").remove();
    el.querySelector(".floqr-age-gate-sub").textContent = t("ageGate.under18", "This feature is for people 18 and over.");
    el.classList.remove("hidden");
  }

  /** @returns {Promise<boolean>} */
  async function ensureAdult() {
    if (cached === "18-20" || cached === "21+") return true;
    let band = "";
    try {
      band = (await fn("getAgeBand")({})).data?.ageBand || "";
    } catch (_) {}
    cached = band;
    if (band === "18-20" || band === "21+") return true;
    const el = sheet();
    if (band === "under18") {
      blocked(el);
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
          const out = (await fn("setAgeBand")({birthDate: value})).data || {};
          cached = out.ageBand || "";
          if (cached === "18-20" || cached === "21+") {
            el.classList.add("hidden");
            resolve(true);
          } else {
            blocked(el);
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

  global.FLOQRAgeGate = {ensureAdult};
})(window);
