/* Provider update form. The questions, their order and every word come from the server (functions/page-update-forms.js and
   page-update-text.js), so this file only draws them, keeps the answers and moves between the steps.
     #t=TOKEN      the private form link. After the hash, so it never reaches a server log.
     #page=NAME    "Is this your page?" on a public page: opens a new link for that page
     #stop=TOKEN   stop messages about working together
     nothing       choose a type and type the business name
   All text goes in through textContent; nothing on this page is built from HTML strings. */
(() => {
  "use strict";

  const LANGS = {en: "English", fr: "Français", de: "Deutsch", es: "Español", nl: "Nederlands", ru: "Русский", it: "Italiano", pt: "Português", el: "Ελληνικά", pl: "Polski", ar: "العربية"};
  const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const LANG_KEY = "floqr.pageUpdate.lang";
  const FAILED = "Something went wrong. Nothing you typed is lost. Try again.";
  const main = document.getElementById("puMain");
  const statusBar = document.getElementById("puStatus");
  const languagePicker = document.getElementById("puLanguage");

  const state = {
    token: "", step: "start", data: {}, form: "", values: {}, writes: "", show: "gemini", english: {}, events: [], djs: {rows: [], share: []}, photos: [],
    contact: {phone: {}}, allowed: false, mayContact: false, happy: false, proof: {choice: "", note: ""}, email: "", errors: {}, shown: {}
  };

  /* ---- small helpers ---- */

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key) || "";
      localStorage.setItem(key, value);
    } catch (_) { /* private mode */ }
    return "";
  }
  const uiLang = () => [store(LANG_KEY), store("floqr.uiLanguage"), navigator.language].map(value => String(value || "").slice(0, 2).toLowerCase()).find(code => LANGS[code]) || "en";
  let lang = uiLang();

  function t(english, values = {}) {
    const text = state.data.words?.[english] || english || "";
    return text.replace(/\{(\w+)\}/g, (all, key) => (values[key] == null ? all : String(values[key])));
  }
  const countryName = code => { try { return new Intl.DisplayNames([lang], {type: "region"}).of(code); } catch (_) { return code; } };
  const languageName = code => { try { return code === "other" ? t("Another language") : new Intl.DisplayNames([lang], {type: "language"}).of(code); } catch (_) { return code; } };
  const weekday = key => new Intl.DateTimeFormat(lang, {weekday: "short", timeZone: "UTC"}).format(new Date(Date.UTC(2024, 0, 1 + DAYS.indexOf(key))));
  const monthName = value => new Intl.DateTimeFormat(lang, {month: "long", timeZone: "UTC"}).format(new Date(Date.UTC(2024, Number(value) - 1, 1)));
  const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const optionText = option => (SHORT_DAYS.includes(option) ? weekday(DAYS[SHORT_DAYS.indexOf(option)]) : t(option));
  const errorText = ([text, values = {}]) => t(text, values.country ? {...values, country: countryName(values.country)} : values);

  let ids = 0;
  const newId = () => `pu${ids += 1}`;

  /** h("p", {class: "x", onclick: fn}, "text", node, …) */
  function h(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key === "value" || key === "checked" || key === "selected") node[key] = value;
      else node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children.flat(3).filter(child => child != null && child !== false && child !== ""));
    return node;
  }

  function say(text) {
    statusBar.textContent = text;
    statusBar.hidden = !text;
    clearTimeout(say.timer);
    if (text) say.timer = setTimeout(() => say(""), 7000);
  }

  let api;
  async function call(action, input = {}) {
    if (!api) {
      const {firebase} = window;
      const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(window.firebaseConfig);
      api = app.functions("us-central1").httpsCallable("pageUpdate");
    }
    return (await api({action, lang, ...(state.token ? {token: state.token} : {}), ...input})).data;
  }

  /** Runs one action with the page held still, and says what went wrong. */
  async function busy(work) {
    if (main.getAttribute("aria-busy") === "true") return undefined;
    main.setAttribute("aria-busy", "true");
    const waiting = setTimeout(() => say(t("One moment…")), 500);
    const waited = () => {
      clearTimeout(waiting);
      if (statusBar.textContent === t("One moment…")) say("");
    };
    try {
      const result = await work();
      waited();
      return result;
    } catch (error) {
      waited();
      if (error?.details?.errors) {
        state.errors = error.details.errors;
        const step = stepOf(Object.keys(state.errors)[0]);
        if (step !== state.step) await go(step, {keepErrors: true});
        else draw();
        firstError();
      } else if (String(error?.code || "").endsWith("not-found")) await expired();
      else if (/internal|unavailable|deadline|unknown/.test(error?.code || "internal")) say(t(FAILED));
      else say(t(error.message, error.details || {}));
      return undefined;
    } finally {
      main.removeAttribute("aria-busy");
    }
  }

  /* ---- fields ---- */

  const errorNode = key => h("span", {class: "pu-error", id: `error-${key}`, "data-error": key, hidden: !state.errors[key]}, state.errors[key] ? errorText(state.errors[key]) : "");
  const mark = key => ({"data-key": key, "aria-describedby": `error-${key}`, "aria-invalid": state.errors[key] ? "true" : null});

  function fieldBox(label, control, key, extra) {
    const id = newId();
    control.id = id;
    return h("div", {class: "pu-field"}, h("label", {class: "pu-label", for: id}, label), control, extra, key && errorNode(key));
  }

  function input(label, key, get, set, attrs = {}) {
    const area = attrs.type === "area";
    const control = h(area ? "textarea" : "input", {
      ...(area ? {} : {type: "text"}), ...attrs, type: area ? null : attrs.type || "text", value: get() ?? "", oninput: event => set(event.target.value), onchange: () => recheck(key), ...mark(key)
    });
    return fieldBox(label, control, key);
  }

  function select(label, key, options, get, set, first) {
    const control = h("select", {onchange: event => { set(event.target.value); recheck(key); }, ...mark(key)},
      h("option", {value: ""}, first), options.map(([value, text]) => h("option", {value}, text)));
    control.value = get() ?? "";
    return fieldBox(label, control, key);
  }

  function chips(label, options, {one = false, get, set, after}) {
    const name = newId();
    return h("fieldset", {}, h("legend", {}, label, one && h("span", {class: "pu-aside"}, ` ${t("Pick one")}`)), h("div", {class: "pu-chips"}, options.map(option => {
      const picked = one ? get() === option : (get() || []).includes(option);
      return h("label", {class: "pu-chip"}, h("input", {
        type: one ? "radio" : "checkbox", name, checked: picked, onchange: event => {
          if (one) set(option);
          else set(event.target.checked ? [...(get() || []), option] : (get() || []).filter(item => item !== option));
          after?.();
        }
      }), optionText(option));
    })));
  }

  function phone(label, key, get, set, optional) {
    const value = () => get() || {};
    const codes = (state.data.callingCodes || []).map(([code, dial]) => [code, `${countryName(code)} +${dial}`]).sort((a, b) => a[1].localeCompare(b[1], lang));
    const code = h("select", {"aria-label": `${label}: ${t("Country code")}`, onchange: event => { set({...value(), country: event.target.value}); recheck(key); }, ...mark(key)},
      h("option", {value: ""}, t("Code")), codes.map(([country, text]) => h("option", {value: country}, text)));
    code.value = value().country || "";
    const number = h("input", {type: "tel", inputmode: "tel", autocomplete: "tel-national", dir: "ltr", placeholder: t("Number"), "aria-label": `${label}: ${t("Number")}`, value: value().number || "",
      oninput: event => set({...value(), number: event.target.value}), onchange: () => recheck(key), ...mark(key)});
    return h("div", {class: "pu-field"}, h("div", {class: "pu-label"}, label, optional && h("span", {class: "pu-aside"}, ` ${t("Optional")}`)), h("div", {class: "pu-phone"}, code, number), errorNode(key),
      h("span", {class: "pu-good", "data-shown": key, hidden: !state.shown[key]}, state.shown[key] ? t("We will show it as {number}.", {number: state.shown[key]}) : ""));
  }

  function hours(field) {
    const key = field.key;
    const get = () => state.values[key] || {};
    const from = field.label === "From and until";
    const rows = DAYS.map(day => {
      const time = part => h("input", {type: "time", value: get()[day]?.[part] || "", "aria-label": `${weekday(day)}: ${t(from ? (part === "open" ? "From" : "Until") : part === "open" ? "Opens" : "Closes")}`, ...mark(key),
        oninput: event => {
          state.values[key] = {...get(), [day]: {open: "", close: "", ...get()[day], [part]: event.target.value}};
          tick.checked = true;
        }, onchange: () => recheck(key)});
      const tick = h("input", {type: "checkbox", checked: !!get()[day], "aria-label": weekday(day), onchange: event => {
        const next = {...get()};
        if (event.target.checked) next[day] = {open: open.value, close: close.value};
        else delete next[day];
        state.values[key] = next;
      }});
      const open = time("open");
      const close = time("close");
      return [h("label", {class: "pu-day"}, tick, weekday(day)), open, close];
    });
    return h("div", {class: "pu-field", role: "group", "aria-label": t(field.label)},
      h("div", {class: "pu-hours pu-label"}, h("span", {}, t("Day")), h("span", {}, t(from ? "From" : "Opens")), h("span", {}, t(from ? "Until" : "Closes"))),
      h("div", {class: "pu-hours"}, rows), errorNode(key),
      h("button", {type: "button", class: "pu-more", onclick: () => {
        const picked = DAYS.filter(day => get()[day]);
        const first = get()[picked[0]];
        if (first) state.values[key] = Object.fromEntries(picked.map(day => [day, {...first}]));
        draw();
      }}, t("Copy the first day's times to all ticked days")));
  }

  /** A smaller copy, so a phone photo uploads quickly and its location data stays on the phone. */
  async function shrink(file, logo) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, (logo ? 900 : 1800) / Math.max(bitmap.width, bitmap.height));
    const canvas = h("canvas", {});
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // A logo keeps its transparent background.
    return canvas.toDataURL(logo ? "image/png" : "image/jpeg", 0.85).split(",")[1];
  }

  function upload(text, kind, many, done) {
    return h("label", {class: "pu-upload"}, text, h("input", {type: "file", accept: "image/jpeg,image/png,image/webp,image/heic", multiple: many, "aria-label": text, onchange: event => {
      const chosen = [...event.target.files];
      busy(async () => {
        for (const file of chosen) {
          const data = await shrink(file, kind === "logo").catch(() => "");
          if (!data) {
            say(t("This picture could not be added. Use a JPG or PNG photo."));
            break;
          }
          const photo = await call("uploadPhoto", {kind, data});
          state.photos = [...state.photos.filter(row => kind !== "logo" || row.kind !== "logo"), photo];
          done?.(photo);
        }
        draw();
      });
    }}));
  }

  const photoList = rows => rows.length > 0 && h("div", {class: "pu-photos"}, rows.map(photo => h("div", {class: "pu-photo", "data-kind": photo.kind},
    h("img", {src: photo.url, alt: ""}), h("button", {type: "button", class: "pu-small", onclick: () => busy(async () => {
      await call("removePhoto", {id: photo.id});
      state.photos = state.photos.filter(row => row.id !== photo.id);
      state.events.forEach(event => { if (event.flyer === photo.id) event.flyer = ""; });
      draw();
    })}, t("Remove")))));

  function photos(field) {
    const withLogo = field.label === "Logo and photos";
    return h("div", {class: "pu-field"}, h("div", {class: "pu-label"}, t(field.label)), photoList(state.photos.filter(photo => photo.kind !== "flyer")),
      withLogo && upload(t("Add logo"), "logo", false), upload(t("Add photos"), "photo", true));
  }

  function field(def) {
    const {key, kind} = def;
    const label = t(def.label);
    const get = () => state.values[key];
    const set = value => { state.values[key] = value; };
    const hint = def.hint ? t(def.hint) : null;
    if (kind === "phone") return phone(label, key, get, set);
    if (kind === "hours") return hours(def);
    if (kind === "photos") return photos(def);
    if (kind === "many" || kind === "one") return chips(label, def.options, {one: kind === "one", get, set});
    if (kind === "country") return select(label, key, countries(), get, set, t("Choose a country"));
    if (kind === "month") return select(label, key, Array.from({length: 12}, (_, i) => String(i + 1).padStart(2, "0")).map(value => [value, monthName(value)]), get, set, t("Choose"));
    const types = {area: {type: "area"}, url: {type: "url", inputmode: "url", dir: "ltr"}, email: {type: "email", inputmode: "email", dir: "ltr"}, handle: {dir: "ltr", autocapitalize: "none"}, number: {type: "number", inputmode: "numeric", min: def.min, max: def.maxValue}};
    const shown = Array.isArray(get()) ? get().join(", ") : get();
    return input(label, key, () => shown, set, {maxlength: def.max, placeholder: hint, ...(types[kind] || {})});
  }

  const countries = () => (state.data.callingCodes || []).map(([code]) => [code, countryName(code)]).sort((a, b) => a[1].localeCompare(b[1], lang));
  const def = () => state.data.forms?.[state.form] || {sections: []};

  /* ---- checking ---- */

  const answers = () => ({form: state.form, values: state.values, events: state.events, djs: state.djs});
  const stepOf = key => (key === "happy" ? "english" : /^contact\.|^allowed$/.test(key) ? "contact" : key.startsWith("event.") ? "events" : "form");

  function showErrors() {
    main.querySelectorAll("[data-error]").forEach(node => {
      const error = state.errors[node.dataset.error];
      node.hidden = !error;
      node.textContent = error ? errorText(error) : "";
    });
    main.querySelectorAll("[data-key]").forEach(node => (state.errors[node.dataset.key] ? node.setAttribute("aria-invalid", "true") : node.removeAttribute("aria-invalid")));
    main.querySelectorAll("[data-shown]").forEach(node => {
      const number = state.shown[node.dataset.shown];
      node.hidden = !number;
      node.textContent = number ? t("We will show it as {number}.", {number}) : "";
    });
  }

  function firstError() {
    main.querySelector("[aria-invalid=true]")?.focus();
    const left = Object.keys(state.errors).filter(key => stepOf(key) === state.step).length;
    if (left) say(t("Fields that need fixing: {n}", {n: left}));
  }

  const touched = new Set();
  /** Checks a field when the person leaves it. A failed check stays quiet: Next checks again. */
  function recheck(key) {
    if (!key || !state.token) return;
    touched.add(key);
    clearTimeout(recheck.timer);
    recheck.timer = setTimeout(async () => {
      const round = recheck.round = (recheck.round || 0) + 1;
      try {
        const {errors, shown} = await call("check", {...answers(), contact: {phone: state.contact.phone}});
        if (round !== recheck.round) return;
        state.errors = Object.fromEntries(Object.entries(errors).filter(([name]) => touched.has(name)));
        state.shown = shown;
        showErrors();
      } catch (_) { /* Next checks again */ }
    }, 300);
  }

  /** True when this step has nothing left to fix. */
  async function stepIsFine() {
    clearTimeout(recheck.timer);
    recheck.round = (recheck.round || 0) + 1;
    const {errors, shown} = await call("check", answers());
    state.errors = Object.fromEntries(Object.entries(errors).filter(([key]) => stepOf(key) === state.step));
    state.shown = {...state.shown, ...shown};
    showErrors();
    if (!Object.keys(state.errors).length) return true;
    main.removeAttribute("aria-busy");
    firstError();
    return false;
  }

  const save = () => call("save", {draft: {...answers(), english: state.english, lang: state.writes, show: state.show}});

  /* ---- the steps ---- */

  const steps = () => ["form", !def().noEvents && "events", needsEnglish() && "english", "proof", "contact"].filter(Boolean);
  const NUMBER = {form: 1, events: 2, english: 2, proof: 3, contact: 4};

  async function go(step, {keepErrors = false} = {}) {
    if (step === "english") await prepareEnglish();
    state.step = step;
    say("");
    if (!keepErrors) state.errors = {};
    draw();
    window.scrollTo(0, 0);
    main.querySelector("h1")?.focus({preventScroll: true});
  }

  const nextStep = () => steps()[steps().indexOf(state.step) + 1];
  const backStep = () => steps()[steps().indexOf(state.step) - 1];

  function heading(title, intro, more) {
    return h("div", {class: "pu-intro"}, NUMBER[state.step] && !def().noEvents && h("p", {class: "pu-note"}, t("Step {n} of 4", {n: NUMBER[state.step]})),
      h("h1", {tabindex: "-1"}, title), intro && h("p", {class: "pu-note"}, intro), more);
  }

  function actions(text, next) {
    return h("div", {class: "pu-actions"}, h("button", {type: "submit", class: "pu-next"}, text), h("div", {class: "pu-row"},
      backStep() ? h("button", {type: "button", class: "pu-small", onclick: () => busy(() => go(backStep()))}, t("Back")) : h("span"),
      h("button", {type: "button", class: "pu-small", onclick: () => busy(async () => {
        await save();
        say(t("Your answers are saved. Keep this page's address to come back later."));
      })}, t("Save and finish later"))), next);
  }

  const stepForm = (onNext, ...children) => h("form", {class: "pu-form", novalidate: true, onsubmit: event => {
    event.preventDefault();
    busy(onNext);
  }}, children);

  const nextText = () => t({events: def().eventsButton || "Next: your events", english: "Next: check your English", proof: "Next: prove it is you", contact: "Next: private contact"}[nextStep()]);

  const section = (title, note, ...children) => h("section", {class: "pu-section"}, title && h("h2", {}, title), note && h("p", {class: "pu-note"}, note), children);

  function startScreen() {
    const typed = {form: "", name: "", city: ""};
    const group = newId();
    return [heading(t("Is this your page?"), t("Tell us what you do and we will open the right form for you.")),
      h("form", {class: "pu-form", onsubmit: event => {
        event.preventDefault();
        busy(async () => open((await call("start", typed)).token));
      }},
      section("", "", (state.data.forms || []).map(({key, label, summary}) => h("label", {class: "pu-option"},
        h("input", {type: "radio", name: group, required: true, onchange: () => { typed.form = key; }}), h("strong", {}, t(label)), h("span", {class: "pu-note"}, t(summary))))),
      section("", "", input(t("Name of your business"), "", () => "", value => { typed.name = value; }, {required: true, minlength: 2, maxlength: 160}),
        input(t("City"), "", () => "", value => { typed.city = value; }, {maxlength: 80})),
      h("button", {type: "submit", class: "pu-next"}, t("Start")))];
  }

  function englishSection() {
    const box = h("section", {class: "pu-section"});
    const fill = () => box.replaceChildren(h("h2", {}, t("Your words in English")), h("p", {class: "pu-note"}, t("FloqR has an English page for everyone. If you write in another language, choose what it shows.")),
      select(t("Language you write in"), "", state.data.languages.map(code => [code, languageName(code)]), () => state.writes, value => { state.writes = value || "en"; fill(); }, t("Choose")),
      state.writes === "en" ? "" : chips(t("On the English page, show"), Object.values(SHOW), {one: true, get: () => SHOW[state.show], set: text => { state.show = Object.keys(SHOW).find(key => SHOW[key] === text); }}),
      h("p", {class: "pu-note"}, t("Gemini checks the grammar of any English you write or change. You approve the result before it is sent.")));
    fill();
    return box;
  }
  const SHOW = {original: "My original words", gemini: "English by Gemini", own: "English I write myself"};

  function djSection(note) {
    const rows = state.djs.rows;
    return section(t("DJ schedule"), t(note), rows.map((dj, index) => {
      const key = name => `dj.${index}.${name}`;
      const bind = name => [() => dj[name], value => { dj[name] = value; }];
      return h("div", {class: "pu-section"},
        input(t("DJ name"), key("name"), ...bind("name"), {maxlength: 80}),
        chips(t("This DJ is"), ["Resident", "Guest"], {one: true, get: () => dj.kind, set: value => { dj.kind = value; }}),
        chips(t("Plays"), ["Every week", "One date"], {one: true, get: () => dj.plays, set: value => { dj.plays = value; }, after: draw}),
        dj.plays === "One date" ? input(t("Date"), key("date"), ...bind("date"), {type: "date", min: today()}) :
          select(t("Day"), key("day"), DAYS.map(day => [day, weekday(day)]), ...bind("day"), t("Choose")),
        h("div", {class: "pu-pair"}, input(t("From"), "", ...bind("from"), {type: "time"}), input(t("Until"), "", ...bind("until"), {type: "time"})),
        h("button", {type: "button", class: "pu-small", onclick: () => { rows.splice(index, 1); state.errors = {}; draw(); }}, t("Remove")));
    }),
    rows.length < 20 && h("button", {type: "button", class: "pu-more", onclick: () => { rows.push({name: "", kind: "Resident", plays: "Every week"}); draw(); }}, t("Add another DJ")),
    chips(t("Share this schedule"), state.data.share, {get: () => state.djs.share, set: value => { state.djs.share = value; }}),
    h("p", {class: "pu-note"}, t("A date is shared only after the DJ confirms it. Leave all three off to keep the schedule private.")));
  }

  function today() {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function formScreen() {
    const venueForms = Object.keys(state.data.forms);
    return [heading(t(def().heading), t("We filled in what we already found. Correct anything that is wrong and add what is missing."),
      state.data.page && h("a", {class: "pu-page", href: state.data.page, target: "_blank", rel: "noopener", dir: "ltr"}, state.data.page.replace(/^https:\/\//, ""))),
    stepForm(async () => {
      if (!await stepIsFine()) return;
      await save();
      await go(nextStep());
    },
    venueForms.length > 1 && h("details", {}, h("summary", {class: "pu-small"}, t("Choose another form")), h("div", {class: "pu-chips"}, venueForms.map(key => h("label", {class: "pu-chip"},
      h("input", {type: "radio", name: "form", checked: key === state.form, onchange: () => { state.form = key; draw(); }}), t(state.data.forms[key].label))))),
    def().sections.map(row => (row.kind === "english" ? englishSection() : row.kind === "djs" ? djSection(row.note) : section(t(row.title), t(row.note), row.fields.map(field)))),
    actions(nextText()))];
  }

  function eventsScreen() {
    if (!state.events.length) state.events.push({});
    return [heading(t("Your upcoming events"), t("Add up to five. We show only events that have not happened yet.")),
      stepForm(async () => {
        if (!await stepIsFine()) return;
        await save();
        await go(nextStep());
      },
      state.events.map((event, index) => {
        const key = name => `event.${index}.${name}`;
        const bind = name => [() => event[name], value => { event[name] = value; }];
        const lineup = Array.isArray(event.lineup) ? event.lineup.join(", ") : event.lineup;
        return section(t("Event {n}", {n: index + 1}), "",
          input(t("Event name"), key("name"), ...bind("name"), {maxlength: 160}),
          h("div", {class: "pu-pair"}, input(t("Date"), key("date"), ...bind("date"), {type: "date", min: today()}), input(t("Starts"), key("time"), ...bind("time"), {type: "time"})),
          h("div", {class: "pu-pair"}, input(t("Venue"), key("venue"), ...bind("venue"), {maxlength: 160}), input(t("City"), key("city"), ...bind("city"), {maxlength: 80})),
          input(t("Line-up"), key("lineup"), () => lineup, value => { event.lineup = value; }, {placeholder: t("Names, separated by commas"), maxlength: 600}),
          input(t("Ticket or guest list link"), key("link"), ...bind("link"), {type: "url", placeholder: "https://", dir: "ltr", maxlength: 500}),
          input(t("About the event"), key("about"), ...bind("about"), {type: "area", placeholder: t("What should guests expect?"), maxlength: 1200}),
          h("p", {class: "pu-note"}, t("The English page follows the language choice you made for your page.")),
          h("div", {class: "pu-field"}, h("div", {class: "pu-label"}, t("Flyer")), photoList(state.photos.filter(photo => photo.id === event.flyer)),
            !event.flyer && upload(t("Add flyer"), "flyer", false, photo => { event.flyer = photo.id; })),
          h("button", {type: "button", class: "pu-small", onclick: () => { state.events.splice(index, 1); state.errors = {}; draw(); }}, t("Remove")));
      }),
      state.events.length < state.data.maxEvents && h("button", {type: "button", class: "pu-more", onclick: () => { state.events.push({}); draw(); }}, t("Add an event")),
      actions(nextText()))];
  }

  /* ---- English ---- */

  /** Every text that needs English: {id, label, text}. */
  function proseItems() {
    const fields = def().sections.flatMap(row => row.fields).filter(row => row.prose).map(row => ({id: row.key, label: t(row.label), text: String(state.values[row.key] || "").trim()}));
    const events = def().noEvents ? [] : state.events.map((event, index) => ({id: `event:${index}`, label: `${t("Event {n}", {n: index + 1})}: ${event.name || ""}`, text: String(event.about || "").trim()}));
    return [...fields, ...events].filter(item => item.text);
  }
  const needsEnglish = () => (state.writes === "en" || state.show !== "original") && proseItems().length > 0;

  /* One text on its way to English:
       typed    what the person wrote or changed; "" while Gemini's translation is untouched
       english  the version to send   checked  Gemini's version of `typed`   how  gemini | checked | own */
  async function prepareEnglish() {
    const mode = state.writes === "en" ? "en" : state.show;
    const wanted = proseItems();
    for (const id of Object.keys(state.english)) if (!wanted.some(item => item.id === id)) delete state.english[id];
    for (const {id, text} of wanted) {
      const row = state.english[id];
      if (row?.source !== text || row.mode !== mode || row.writes !== state.writes) {
        state.english[id] = {source: text, mode, writes: state.writes, typed: mode === "en" ? text : "", english: mode === "en" ? text : "", checked: "", how: mode === "gemini" ? "gemini" : "own", failed: false, settled: ""};
      }
    }
    const items = wanted.filter(({id}) => mode === "gemini" && !state.english[id].english && !state.english[id].failed).map(({id, text}) => ({id, mode: "translate", text}));
    if (items.length) {
      (await call("checkEnglish", {lang: state.writes, items})).items.forEach(({id, english, ok}) => {
        Object.assign(state.english[id], ok ? {english} : {failed: true, how: "own"});
      });
    }
    if (mode === "en") await checkTyped();
  }

  /** Sends every changed English text to Gemini once. True when the person has something new to read. */
  async function checkTyped() {
    const items = Object.entries(state.english).filter(([, row]) => row.typed && row.typed !== row.settled).map(([id, row]) => ({id, mode: "check", text: row.typed}));
    if (!items.length) return false;
    const {items: results} = await call("checkEnglish", {lang: "en", items});
    let news = false;
    results.forEach(({id, english, ok}) => {
      const row = state.english[id];
      row.settled = row.typed;
      const changed = ok && english !== row.typed;
      Object.assign(row, {checked: changed ? english : "", english: changed ? english : row.typed, how: ok ? "checked" : "own", failed: !ok});
      news = news || changed || !ok;
    });
    return news;
  }

  function englishScreen() {
    const cards = proseItems().map(({id, label, text}) => {
      const row = state.english[id];
      if (!row) return null;
      const type = value => { Object.assign(row, {typed: value.trim(), english: value.trim(), checked: "", how: "own"}); };
      const failed = row.failed && h("p", {class: "pu-note"}, t("Gemini could not check this text. You can send it as it is."));
      if (row.checked) {
        const group = newId();
        const choose = (how, english) => h("input", {type: "radio", name: group, checked: row.how === how, onchange: () => Object.assign(row, {how, english})});
        return section(label, "", row.mode !== "en" && h("div", {class: "pu-field"}, h("div", {class: "pu-label"}, t("Your words")), h("p", {class: "pu-quote", dir: "auto"}, text)),
          h("p", {class: "pu-label"}, t("Which version should we use?")),
          h("label", {class: "pu-option"}, choose("checked", row.checked), h("strong", {}, t("The checked version")), h("span", {class: "pu-note", dir: "ltr"}, row.checked)),
          h("label", {class: "pu-option"}, choose("own", row.typed), h("strong", {}, t("My own wording")), h("span", {class: "pu-note", dir: "ltr"}, row.typed)),
          h("button", {type: "button", class: "pu-small", onclick: () => { Object.assign(row, {checked: "", typed: row.english}); draw(); }}, t("Your English")));
      }
      return section(label, "", row.mode !== "en" && h("div", {class: "pu-field"}, h("div", {class: "pu-label"}, t("Your words")), h("p", {class: "pu-quote", dir: "auto"}, text)),
        input(t(row.how === "gemini" ? "English by Gemini" : "Your English"), "", () => row.english, type, {type: "area", dir: "ltr", lang: "en", maxlength: 2400}), failed);
    });
    return [heading(t("Check your English"), t("This is how your words will read on FloqR's English page. Change anything you don't like.")),
      stepForm(async () => {
        if (await checkTyped()) {
          state.happy = false;
          draw();
          window.scrollTo(0, 0);
          return;
        }
        if (!state.happy) {
          state.errors = {happy: ["Fill this in."]};
          showErrors();
          main.querySelector("#puHappy").focus();
          return;
        }
        await save();
        await go(nextStep());
      }, cards, section("", t("We ask Gemini to keep names, addresses, prices and times as they are. Please check them."),
        tickBox("puHappy", t("I am happy with this English text on FloqR."), () => state.happy, value => { state.happy = value; }, "happy")), actions(nextText()))];
  }

  function tickBox(id, text, get, set, key) {
    return h("div", {class: "pu-field"}, h("div", {class: "pu-check"}, h("input", {type: "checkbox", id, checked: get(), onchange: event => set(event.target.checked), ...(key ? mark(key) : {})}), h("label", {for: id}, text)), key && errorNode(key));
  }

  /* ---- proof, contact, end ---- */

  function proofScreen() {
    const proof = state.data.proof;
    const next = async () => go("contact");
    const title = heading(t("Show us it is really yours"), proof.official ? "" : t("Only the real owner or team should change this page. Pick the easiest way."));
    if (proof.official) return [title, stepForm(next, section("", t("You came through our private link, so there is nothing to prove here.")), actions(t("Next: private contact")))];
    const options = [
      proof.domain && ["email", "Email at your own website", t("We send a code to an address at {domain}.", {domain: proof.domain})],
      proof.instagram && ["instagram", "Instagram", proof.instagram],
      ["manual", "Neither works for me", t("Tell us how you are connected and we will check by hand.")]
    ].filter(Boolean);
    if (!options.some(([key]) => key === state.proof.choice)) state.proof.choice = options[0][0];
    let code = "";
    const more = {
      email: () => (proof.emailConfirmed ? h("p", {class: "pu-good"}, t("Confirmed. Thank you.")) : [
        input(t("Email address"), "", () => state.email, value => { state.email = value; }, {type: "email", dir: "ltr", placeholder: `info@${proof.domain}`, autocomplete: "email"}),
        h("button", {type: "button", class: "pu-more", onclick: () => busy(async () => {
          await call("sendCode", {email: state.email});
          state.codeSent = true;
          draw();
        })}, t("Send code")),
        state.codeSent && [h("p", {class: "pu-note"}, t("We sent a code. It works for 15 minutes.")),
          input(t("6-digit code"), "", () => "", value => { code = value; }, {inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6, dir: "ltr"}),
          h("button", {type: "button", class: "pu-more", onclick: () => busy(async () => {
            await call("verifyCode", {code});
            proof.emailConfirmed = true;
            draw();
          })}, t("Confirm code"))]]),
      instagram: () => h("p", {class: "pu-note"}, t("We message the Instagram account shown on your page. Answer with this code: {code}", {code: proof.code})),
      manual: () => input(t("Neither works for me"), "", () => state.proof.note, value => { state.proof.note = value; }, {type: "area", placeholder: t("Tell us how you are connected and we will check by hand."), maxlength: 600})
    };
    return [title, stepForm(next, section("", "", options.map(([key, label, text]) => h("label", {class: "pu-option"},
      h("input", {type: "radio", name: "proof", checked: key === state.proof.choice, onchange: () => { state.proof.choice = key; draw(); }}), h("strong", {}, t(label)), h("span", {class: "pu-note"}, text)))),
    section("", "", more[state.proof.choice]()), actions(t("Next: private contact")))];
  }

  function contactScreen() {
    const {contact} = state;
    const bind = name => [() => contact[name], value => { contact[name] = value; }];
    return [heading(t("Who should we talk to?"), t("This is only for the FloqR team. It is never shown on your page.")),
      stepForm(async () => {
        await call("submit", {
          ...answers(), lang: state.writes, english: englishToSend(), contact, allowed: state.allowed, mayContact: state.mayContact, proof: state.proof
        });
        go("done");
      },
      section("", "", input(t("Your name"), "contact.name", ...bind("name"), {autocomplete: "name", maxlength: 100}), input(t("Your role"), "contact.role", ...bind("role"), {placeholder: t("Owner, manager, agent"), maxlength: 80}),
        input(t("Email"), "contact.email", ...bind("email"), {type: "email", dir: "ltr", autocomplete: "email", maxlength: 200}), phone(t("Phone"), "contact.phone", ...bind("phone"), true)),
      section(t("Staying in touch"), "", tickBox("puMayContact", t("FloqR may contact me about working together. I can stop this at any time."), () => state.mayContact, value => { state.mayContact = value; }),
        h("p", {class: "pu-note"}, t("You can leave this empty and still update your page."))),
      section("", "", tickBox("puAllowed", t("I am allowed to make changes for this business."), () => state.allowed, value => { state.allowed = value; }, "allowed"),
        h("p", {class: "pu-note"}, t("We use these details to check your request and answer you, then delete them within 2 years."), " ", h("a", {href: "./privacy.html", target: "_blank", rel: "noopener"}, t("Privacy notice")))),
      actions(t("Send for review")))];
  }

  const englishToSend = () => (needsEnglish() ? Object.fromEntries(Object.entries(state.english).filter(([, row]) => row.english).map(([id, {english, how}]) => [id, {english, how}])) : {});

  const doneScreen = () => [heading(t("Thank you, we have it"), t("FloqR checks every change before it goes live. We will email you when your page is updated.")),
    section(t("What happens next"), "", ["1. We check the changes and your proof.", "2. Your page is updated.", "3. Later automatic searches will not overwrite what you confirmed."].map(text => h("p", {class: "pu-note"}, t(text)))),
    state.data.page && h("a", {class: "pu-page", href: state.data.page}, t("See the current page"))];

  const stopScreen = () => (state.stopped ? [heading(t("Stop messages from FloqR"), t("You will not hear from us again about working together. We deleted your contact details."))] :
    [heading(t("Stop messages from FloqR")), h("button", {type: "button", class: "pu-next", onclick: () => busy(async () => {
      await call("stop", {token: state.stop});
      state.stopped = true;
      draw();
    })}, t("Stop messages from FloqR"))]);

  const SCREENS = {start: startScreen, form: formScreen, events: eventsScreen, english: englishScreen, proof: proofScreen, contact: contactScreen, done: doneScreen, stop: stopScreen};

  function draw() {
    main.replaceChildren(...SCREENS[state.step]().flat(3).filter(Boolean));
    document.title = `${main.querySelector("h1")?.textContent || "FloqR"} | FloqR`;
  }

  async function expired() {
    state.token = "";
    history.replaceState(null, "", location.pathname);
    state.data = await call("welcome").catch(() => state.data);
    if (!Array.isArray(state.data.forms)) state.data = {forms: []};
    go("start");
    say(t("This link is not valid or has expired. Ask FloqR for a new one, or start again here."));
  }

  /** Opens a form link and puts back what was saved. */
  async function open(token) {
    state.token = token;
    history.replaceState(null, "", `#t=${token}`);
    const data = await call("get");
    state.data = data;
    if (data.sent) return go("done");
    const draft = data.draft || {};
    Object.assign(state, {
      form: draft.form || data.form, values: draft.values || data.answers, english: draft.english || {}, writes: draft.lang || lang, show: draft.show || "gemini",
      events: draft.events || [], djs: {rows: draft.djs?.rows || [], share: draft.djs?.share || []}, photos: data.photos
    });
    return go("form");
  }

  async function changeLanguage(code) {
    lang = code;
    store(LANG_KEY, code);
    applyLanguage();
    const data = await call(state.token ? "get" : "welcome");
    state.data = data;
    draw();
  }

  function applyLanguage() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    languagePicker.value = lang;
    languagePicker.setAttribute("aria-label", languageName(lang));
  }

  async function begin() {
    applyLanguage();
    const hash = new URLSearchParams(location.hash.slice(1));
    if (hash.get("t")) return open(hash.get("t"));
    if (hash.get("stop")) {
      state.stop = hash.get("stop");
      state.data = await call("welcome");
      return go("stop");
    }
    if (hash.get("page")) return open((await call("start", {page: hash.get("page")})).token);
    state.data = await call("welcome");
    return go("start");
  }

  languagePicker.append(...Object.entries(LANGS).map(([code, name]) => h("option", {value: code, lang: code}, name)));
  languagePicker.addEventListener("change", () => busy(() => changeLanguage(languagePicker.value)));
  busy(begin);
})();
