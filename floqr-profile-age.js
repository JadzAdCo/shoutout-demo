/* My Profile · Age (s3.5.078). Shows the age FLOQR holds for the signed-in patron and lets them enter it once.
 * Wired to the same server check as the Translate age gate: getAgeBand reads users/{uid}.ageBand / ageYears /
 * ageBandSetAtMs and setAgeBand writes them (never the birth date). After the 15-minute correction window the age is
 * locked and only FLOQR support can change it, the same rule as the gate. Renders into #profileAgeBox. */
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
  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;"}[c]));
  }
  const AGE_CAP = 25;

  function minText(minAge) {
    const n = Number(minAge) || 18;
    return n === 18
      ? t("ageGate.under18", "This feature is for people 18 and over.")
      : t("ageGate.underMin", "This feature is for people {age} and over in your country.", {age: n});
  }

  /** What to show for a getAgeBand answer: pure, so it can be tested. */
  function plan(data, nowMs) {
    const d = data || {};
    if (!d.ageBand) return {mode: "enter"};
    const open = Number(d.changeUntilMs || 0) > nowMs;
    return {
      mode: open ? "recorded-editable" : "recorded-locked",
      years: Number.isInteger(d.ageYears) ? d.ageYears : null,
      allowed: !!d.allowed,
      minAge: d.minAge,
      until: Number(d.changeUntilMs || 0)
    };
  }

  function form(box, withCancel) {
    return `<label class="profile-age-field"><span>${esc(t("ageGate.label", "Date of birth"))}</span>
      <input type="date" id="profileAgeDate" autocomplete="bday"/></label>
      <button type="button" class="buttonlike" id="profileAgeSave">${esc(t("profile.age.save", "Save age"))}</button>
      <p class="field-hint" id="profileAgeMsg" role="status" aria-live="polite"></p>`;
  }

  function paint(box, data) {
    const p = plan(data, Date.now());
    const title = `<span class="profile-age-title">${esc(t("profile.age.title", "Your age"))}</span>`;
    if (p.mode === "enter") {
      box.innerHTML = `${title}<p class="field-hint">${esc(t("ageGate.sub", "Enter your date of birth once. We keep only your age in years (up to 25) to apply your country's age rules, never the date."))}</p>${form(box)}`;
    } else {
      const age = p.years === null ? "" : (p.years >= AGE_CAP ? t("profile.age.cap", "25 or older") : String(p.years));
      const line = age ? t("profile.age.onRecord", "Age on record: {age}", {age}) : t("profile.age.onRecordBand", "Your age group is on record.");
      const note = p.mode === "recorded-editable"
        ? `<p class="field-hint">${esc(t("profile.age.window", "You can correct a typo until {time}.", {time: new Date(p.until).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"})}))}</p>${form(box)}`
        : `<p class="field-hint">${esc(t("ageGate.locked", "Your age was already set. Contact FLOQR support to change it."))}</p>`;
      const blocked = p.allowed ? "" : `<p class="field-hint profile-age-blocked">${esc(minText(p.minAge))}</p>`;
      box.innerHTML = `${title}<p class="profile-age-line">${esc(line)}</p>${blocked}${note}`;
    }
    const save = box.querySelector("#profileAgeSave");
    if (save) save.addEventListener("click", () => submit(box));
  }

  async function submit(box) {
    const msg = box.querySelector("#profileAgeMsg");
    const value = box.querySelector("#profileAgeDate")?.value || "";
    if (!value) { if (msg) msg.textContent = t("ageGate.bad", "Check the date and try again."); return; }
    try {
      await fn("setAgeBand")({birthDate: value});
      await load(box);
    } catch (err) {
      if (msg) {
        msg.textContent = String(err?.message || "").includes("age_locked")
          ? t("ageGate.locked", "Your age was already set. Contact FLOQR support to change it.")
          : t("ageGate.bad", "Check the date and try again.");
      }
    }
  }

  async function load(box) {
    let data = null;
    try { data = (await fn("getAgeBand")({})).data || {}; } catch (_) { box.hidden = true; return; }
    box.hidden = false;
    paint(box, data);
  }

  function boot() {
    const box = document.getElementById("profileAgeBox");
    if (!box || !global.firebase?.auth) return;
    global.firebase.auth().onAuthStateChanged(user => { if (user) load(box); else box.hidden = true; });
  }

  global.FLOQRProfileAge = {plan, paint, minText};
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})(window);
