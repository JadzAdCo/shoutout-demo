/* My Profile · Your age (s3.5.078). Shows the age FLOQR holds for the signed-in patron and lets them add an optional
 * year of birth (never a full date). Wired to the same server check as the Translate age gate: getAgeBand reads
 * users/{uid}.ageBand / ageYears / ageBandSetAtMs and setAgeBand({birthYear}) writes them. The age check itself is a
 * one-time confirmation ("I am 18 or older") kept on the profile; a birth year only ever raises what is on record, and
 * a patron who said they are under age cannot change it here (FLOQR support only). Renders into #profileAgeBox. */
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

  function minText(minAge) {
    const n = Number(minAge) || 18;
    return n === 18
      ? t("ageGate.under18", "This feature is for people 18 and over.")
      : t("ageGate.underMin", "This feature is for people {age} and over in your country.", {age: n});
  }

  /** What to show for a getAgeBand answer: pure, so it can be tested. */
  function plan(data) {
    const d = data || {};
    if (!d.ageBand) return {mode: "enter"};
    if (!d.allowed) return {mode: "blocked", minAge: d.minAge, review: d.review || null};
    return {mode: "recorded", years: Number.isInteger(d.ageYears) ? d.ageYears : null};
  }

  function yearForm() {
    return `<label class="profile-age-field"><span>${esc(t("profile.age.yearLabel", "Year of birth (optional)"))}</span>
      <input type="text" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" id="profileAgeYear" autocomplete="off" placeholder="YYYY"/></label>
      <button type="button" class="buttonlike" id="profileAgeSave">${esc(t("profile.age.save", "Save year"))}</button>
      <p class="field-hint">${esc(t("profile.age.yearHint", "Optional. Only the year is asked, never a full date of birth. We use it to apply your country's age rules."))}</p>
      <p class="field-hint" id="profileAgeMsg" role="status" aria-live="polite"></p>`;
  }

  function paint(box, data) {
    const p = plan(data);
    const title = `<span class="profile-age-title">${esc(t("profile.age.title", "Your age"))}</span>`;
    let body = "";
    if (p.mode === "blocked") {
      body = `<p class="field-hint profile-age-blocked">${esc(minText(p.minAge))}</p><p class="field-hint">${esc(t("ageGate.locked", "Your age was already set. Contact FLOQR support to change it."))}</p>`;
    } else {
      if (p.mode === "recorded") {
        const age = p.years === null ? "18" : String(p.years);
        const text = t("profile.age.orOlder", "{age} or older", {age});
        body += `<p class="profile-age-line">${esc(t("profile.age.onRecord", "Age on record: {age}", {age: text}))}</p>`;
      }
      body += yearForm();
    }
    box.innerHTML = title + body;
    if (p.mode === "blocked" && global.FLOQRAgeReview) {
      const host = document.createElement("div");
      box.appendChild(host);
      global.FLOQRAgeReview.paint(host, p.review);
    }
    const save = box.querySelector("#profileAgeSave");
    if (save) save.addEventListener("click", () => submit(box));
  }

  async function submit(box) {
    const msg = box.querySelector("#profileAgeMsg");
    const value = (box.querySelector("#profileAgeYear")?.value || "").trim();
    if (!/^\d{4}$/.test(value)) { if (msg) msg.textContent = t("profile.age.badYear", "Enter a four-digit year."); return; }
    try {
      const out = (await fn("setAgeBand")({birthYear: Number(value)})).data || {};
      await load(box);
      const again = box.querySelector("#profileAgeMsg");
      if (out.undecided && again) again.textContent = t("profile.age.undecided", "The year alone can't settle your age, so Translate will ask you to confirm it.");
    } catch (err) {
      if (msg) {
        msg.textContent = String(err?.message || "").includes("age_locked")
          ? t("ageGate.locked", "Your age was already set. Contact FLOQR support to change it.")
          : t("profile.age.badYear", "Enter a four-digit year.");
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
