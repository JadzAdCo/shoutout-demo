/**
 * s3.5.090 (ADR 0034): one screen to send passes. People are added one at a time (SMS, WhatsApp,
 * Email or FloqR mail), collect in a "To" box, and one Send button sends each by their own method.
 * API: FLOQRPassSend.mount(host, {t, call, max, single, sendLabel, onSend(people)})
 */
(function (global) {
  "use strict";

  const METHODS = ["sms", "whatsapp", "email", "friend"];
  // Flag and dial code; the codes need no translation.
  const DIAL = [
    ["🇺🇸", "1"], ["🇨🇦", "1"], ["🇬🇧", "44"], ["🇮🇪", "353"], ["🇫🇷", "33"], ["🇩🇪", "49"], ["🇪🇸", "34"], ["🇮🇹", "39"],
    ["🇳🇱", "31"], ["🇧🇪", "32"], ["🇵🇹", "351"], ["🇬🇷", "30"], ["🇵🇱", "48"], ["🇷🇺", "7"], ["🇦🇪", "971"], ["🇸🇦", "966"],
    ["🇪🇬", "20"], ["🇳🇬", "234"], ["🇬🇭", "233"], ["🇰🇪", "254"], ["🇿🇦", "27"], ["🇨🇲", "237"], ["🇲🇽", "52"], ["🇧🇷", "55"],
    ["🇦🇷", "54"], ["🇨🇴", "57"], ["🇨🇱", "56"], ["🇩🇴", "1"], ["🇯🇲", "1"], ["🇮🇳", "91"], ["🇹🇭", "66"], ["🇸🇬", "65"]
  ];

  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"}[c]));

  /** The full number for a method, or "" when what was typed cannot be one. SMS is US and Canada only. */
  function phoneFor(method, dial, typed) {
    let digits = String(typed || "").replace(/\D/g, "");
    if (method === "sms") {
      if (digits.length === 11 && digits[0] === "1") digits = digits.slice(1);
      return /^[2-9]\d{9}$/.test(digits) ? `+1${digits}` : "";
    }
    digits = digits.replace(/^0+/, "");
    return digits.length >= 6 && digits.length <= 14 ? `+${dial}${digits}` : "";
  }

  const emailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());

  function mount(host, opts) {
    const {t, call, max, single} = opts;
    const label = {
      sms: "SMS", whatsapp: "WhatsApp", email: t("portal.passes.email", "Email"), friend: t("portal.vault.mail", "FloqR mail")
    };
    let method = "sms";
    let people = [];
    let groups = [];
    let patron = null;
    let timer = 0;

    host.innerHTML =
      `<div class="pass-send-tabs" role="tablist">${METHODS.map(m => `<button type="button" role="tab" value="${m}">${esc(label[m])}</button>`).join("")}</div>` +
      `<div class="pass-send-add" data-add></div>` +
      `<p class="sub small" data-say role="status"></p>` +
      `<strong class="pass-send-to-label">${esc(t("portal.vault.to", "To"))}</strong>` +
      `<div class="pass-send-to" data-to></div>` +
      `<button type="button" class="buttonlike pass-send-go" data-go>${esc(opts.sendLabel || t("portal.vault.send", "Send"))}</button>` +
      (single ? "" : `<div class="pass-send-groups"><select data-groups aria-label="${esc(t("portal.vault.savedGroups", "Saved groups"))}"></select>` +
        `<input data-group-name maxlength="60" placeholder="${esc(t("portal.vault.groupName", "Group name"))}"/>` +
        `<button type="button" class="buttonlike" data-save-group>${esc(t("portal.vault.saveGroup", "Save group"))}</button></div>`);

    const q = sel => host.querySelector(sel);
    const say = text => { q("[data-say]").textContent = text || ""; };
    const full = () => people.length >= max;

    function drawTo() {
      q("[data-to]").innerHTML = people.map((p, i) =>
        `<span class="pass-send-chip">${esc(p.name)} <small>${esc(label[p.method])}</small><button type="button" data-drop="${i}" aria-label="${esc(t("portal.vault.remove", "Remove"))}">×</button></span>`).join("");
      q("[data-go]").disabled = !people.length;
      host.querySelectorAll("[data-drop]").forEach(b => b.addEventListener("click", () => { people.splice(Number(b.dataset.drop), 1); drawTo(); say(""); }));
    }

    function add(person) {
      if (single) people = [];
      if (full()) return say(t("portal.vault.tooMany", "Choose no more people than tickets: {n}.").replace("{n}", max));
      people.push(person);
      say("");
      drawMethod();
      drawTo();
      return null;
    }

    function drawMethod() {
      patron = null;
      host.querySelectorAll(".pass-send-tabs button").forEach(b => b.setAttribute("aria-selected", String(b.value === method)));
      const box = q("[data-add]");
      const addBtn = `<button type="button" class="buttonlike" data-add-one>${esc(t("portal.vault.add", "Add"))}</button>`;
      const name = `<input data-name maxlength="120" autocomplete="off" placeholder="${esc(t("portal.vault.name", "Name"))}"/>`;
      if (method === "friend") {
        box.innerHTML = `<input data-search autocomplete="off" placeholder="${esc(t("portal.vault.searchHint", "Name, display name, Mingl or Instagram handle"))}"/><div data-results></div>`;
        const input = box.querySelector("[data-search]");
        input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => search(input.value.trim()), 350); });
        return;
      }
      if (method === "email") {
        box.innerHTML = `${name}<input data-email type="email" maxlength="160" autocomplete="off" placeholder="${esc(t("portal.passes.email", "Email"))}"/>${addBtn}`;
      } else {
        const code = method === "sms" ? `<span class="pass-send-code">+1</span>`
          : `<select data-dial aria-label="${esc(t("portal.vault.country", "Country code"))}">${DIAL.map(([flag, c]) => `<option value="${c}">${flag} +${c}</option>`).join("")}</select>`;
        box.innerHTML = `${name}<div class="pass-send-phone">${code}<input data-phone type="tel" inputmode="tel" maxlength="20" autocomplete="off" placeholder="${esc(t("portal.vault.phone", "Phone number"))}"/></div>${addBtn}` +
          (method === "sms" ? `<p class="sub small">${esc(t("portal.vault.smsNote", "SMS works in the US and Canada only."))}</p>` : "");
      }
      box.querySelector("[data-add-one]").addEventListener("click", () => {
        const who = box.querySelector("[data-name]").value.trim();
        if (!who) return say(t("portal.passes.needName", "Add the guest's name."));
        if (method === "email") {
          const email = box.querySelector("[data-email]").value.trim();
          return emailOk(email) ? add({method, name: who, email, phone: "", uid: ""}) : say(t("portal.passes.needTo", "Add a phone number or email."));
        }
        const phone = phoneFor(method, box.querySelector("[data-dial]")?.value || "1", box.querySelector("[data-phone]").value);
        return phone ? add({method, name: who, phone, email: "", uid: ""}) : say(t("portal.vault.badPhone", "Check the phone number."));
      });
    }

    async function search(text) {
      const out = q("[data-results]");
      if (!out || text.length < 3) { if (out) out.innerHTML = ""; return; }
      try {
        const rows = (await call("passTransfer")({action: "search", q: text})).data?.patrons || [];
        if (q("[data-search]")?.value.trim() !== text) return;
        out.innerHTML = rows.length
          ? rows.map((r, i) => `<div class="pass-send-hit"><span><strong>${esc(r.name)}</strong><small>${esc([r.handle && `@${r.handle}`, r.instagram && `Instagram @${r.instagram}`].filter(Boolean).join(" · "))}</small></span><button type="button" class="buttonlike" data-pick="${i}">${esc(t("portal.vault.add", "Add"))}</button></div>`).join("")
          : `<p class="sub small">${esc(t("portal.vault.noMatch", "No public profile matches."))}</p>`;
        out.querySelectorAll("[data-pick]").forEach(b => b.addEventListener("click", () => {
          patron = rows[Number(b.dataset.pick)];
          add({method: "friend", name: patron.name, uid: patron.uid, phone: "", email: ""});
        }));
      } catch (error) {
        say(error?.message || String(error));
      }
    }

    function drawGroups() {
      const select = q("[data-groups]");
      if (!select) return;
      select.innerHTML = `<option value="">${esc(t("portal.vault.savedGroups", "Saved groups"))}</option>` +
        groups.map((g, i) => `<option value="${i}">${esc(g.name)} (${g.people.length})</option>`).join("");
    }

    host.querySelectorAll(".pass-send-tabs button").forEach(b => b.addEventListener("click", () => { method = b.value; say(""); drawMethod(); }));
    q("[data-go]").addEventListener("click", async () => {
      if (!people.length) return;
      q("[data-go]").disabled = true;
      try {
        await opts.onSend(people.slice(), say);
      } catch (error) {
        say(error?.message || String(error));
        q("[data-go]").disabled = false;
      }
    });
    q("[data-groups]")?.addEventListener("change", event => {
      const group = groups[Number(event.target.value)];
      if (event.target.value === "" || !group) return;
      people = group.people.slice(0, max);
      q("[data-group-name]").value = group.name;
      drawTo();
    });
    q("[data-save-group]")?.addEventListener("click", async () => {
      const name = q("[data-group-name]").value.trim();
      if (!name) return say(t("portal.vault.needGroupName", "Name the group first."));
      try {
        // Saving an empty "To" box under a group's name removes that group.
        groups = (await call("passTransfer")({action: "saveGroup", name, people})).data?.groups || [];
        drawGroups();
        say(t("portal.vault.saved", "Saved."));
      } catch (error) {
        say(error?.message || String(error));
      }
      return null;
    });
    drawMethod();
    drawTo();
    if (!single) {
      call("passTransfer")({action: "groups"}).then(r => { groups = r.data?.groups || []; drawGroups(); }).catch(() => drawGroups());
      drawGroups();
    }
  }

  global.FLOQRPassSend = {mount, phoneFor, emailOk};
  if (typeof module !== "undefined") module.exports = global.FLOQRPassSend;
})(typeof window !== "undefined" ? window : globalThis);
