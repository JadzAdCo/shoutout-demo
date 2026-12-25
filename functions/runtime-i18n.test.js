/**
 * s3.4.023 runtime i18n regression: on a non-English site the home page's live status lines
 * (patron-app.js), the door pass page (pass.html + pass-app.js), the Search help cards
 * (intent-search.js) and the "?" help pop-ups must not fall back to English.
 *
 * A new English line written by patron-app.js or pass-app.js without L("key", "English") fails the
 * scan below; add the key to scripts/i18n-data and run scripts/add-s3-4-023-i18n.js (or the next
 * release's script) so every language has it.
 */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const {ROOT, loadPacks} = require("./i18n-page-scan");
const {untranslatedJsStrings, requestedKeys} = require("./i18n-js-scan");
const {KEYS, HELP, ORDER} = require(path.join(ROOT, "scripts", "add-s3-4-023-i18n.js"));
const {pageHelpIds} = require(path.join(ROOT, "scripts", "build-help-audience-packs.js"));

const PACKS = loadPacks();
const LANGS = ORDER.slice(1);
const read = name => fs.readFileSync(path.join(ROOT, name), "utf8");
const vars = s => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(",");

// Words that stay as written in every language (products, roles, venues, template names).
const NAMES = [
  "ShoutOuts", "ShoutOut", "Mingl Room SMARTnotification", "Mingl Chat", "Mingl", "RydR", "BartR", "BOT DEE", "FloqR", "FLOQR",
  "FloqCAST", "VIP reserV", "Room SMARTview", "Version SMARTview", "Features SMARTview", "SMARTviews", "SMARTview",
  "SMARTvisual Studio", "SMARTpreview", "Club Admin", "Master Admin", "Venue Command Center", "Shiloh",
  "Baller's Alert", "Tengo muchos dólares", "Classic Halloween", "Football Intro", "Si-nema", "Stripe", "WhatsApp", "SMS"
];
// Spelled the same in some languages (cognates and feature names kept in English there).
const COGNATES = new Set(["Original", "Club", "Gender", "Events", "contextual", "trending", "VIDEO", "PHOTO", "Mobile",
  "Onboarding", "Master Admin Discovery", "Aurelia Club Admin VIP reserV", "Display 1 (Xibo)", "BOT DEE Research Library",
  "BOT DEE Privacy Assistant", "In-app marketing"]);
const namesOnly = s => COGNATES.has(String(s).trim())
  || !/[A-Za-z]{2}/.test(NAMES.reduce((out, name) => out.split(name).join(" "), String(s)));

/* English that patron-app.js writes on purpose: Firestore content other patrons read (inbox
   notices, chat system lines), LED board copy, AI prompts, sponsor ads, sample input and storage
   paths. Anything else the scan finds is a UI line that skipped translation. */
const PATRON_ALLOWED = new Set([
  // Club action map and provider modes keep English defaults; clubActionTitle()/providerModeLabel() translate them.
  "Join Guest List", "Pay VIP Entry", "Pay Event Entry", "Pay Std Entry", "Advertise Here", "Master Admin approved",
  // Developer error and stored audit fields.
  "firebase-config.js missing window.firebaseConfig.", "Segment primary person for Baller's Alert face oval.",
  "Mask response incomplete.", "Original face photo retained.", "Portrait motion completed.", "Original retained:",
  "Timed out; originals retained.", "Each roster image remains subject to club approval.",
  "Patron-submitted wording; Master Admin review is required before reuse.",
  // Template names, sample LED text and default values stored with the ShoutOut.
  "FOOTBALL INTRO", "WE'RE OUTSIDE LLC", "BAD BOY INC.", "BADDB$CHES CORP", "Soccer Jersey", "Team Member",
  "Sushi, Tapas, Steakhouse", "Champagne, Tequila, Mocktails", "Throw ShoutOut Here", "Beach Clubs", "VIP reserV",
  "National teams", "Live at", "Trending at", "Selected by patrons", "Popular recommendation", "Celebrate loud. Keep it classy.",
  "Birthday energy activated", "Live on FLOQR", "Friends, lights, memories", "Make it unforgettable", "VIP vibes tonight.",
  "Trim Video to 7 Seconds", "FLOQR will cut and use only the first 7 seconds.",
  // Sponsor ads (brand copy supplied in English).
  "Gran Coramino Tequila", "Sponsored Lounge-Club Moment", "Gucci Fragrances",
  "Luxury fragrance energy for a night out. Own the room before the first song drops.", "Sponsored Club Moment",
  "Nike Air Max", "Step into the night with Nike energy. Built for movement, style, and the next event.",
  "Sponsored Event Moment", "Teremana Tequila", "Dwayne Johnson's tequila brand brings a premium toast to the lounge experience.",
  "Sponsored Lounge Moment", "Beach club audiences are premium, social, and ready to discover your brand.", "Beach Club Media Slot",
  "Put your brand in front of patrons right before they create a live LED ShoutOut.", "ShoutOut Media Slot",
  "Reach social patrons right before they browse Mingl people and Gist stories.", "Mingl Media Slot",
  "Your brand can own this moment before patrons browse nightlife.", "FLOQR Media Slot",
  // Inbox notices and Mingl Chat system lines stored in Firestore for the other patron.
  "Service role", "accepted a Friend or Mingl Request with", "sent a Friend or Mingl Request to",
  "Matched on shared interests ( areas).", "Shared interests were matched by the Mingl algorithm.",
  "Both patrons must approve before full Mingl Chat opens.", "Friend or Mingl Request", "Mingl Member",
  "Friend or Mingl Request Update", "declined the Friend or Mingl Request.", "Mingl Chat", "System Message",
  "Message unsent.", "Message deleted after read.", "ShoutOut Submitted", "Your ShoutOut was submitted for . Modify ShoutOut:",
  "tabindex=\"0\" data-own-message=\"1\"", "text: - x px"
]);
// Paths, data URLs and all-caps LED board copy.
const PATRON_ALLOWED_RE = [/^data:image\//, /^(?:shoutouts|mingl-chat)\//, /^baller-face- \.jpg$/, /^Subtle cinematic portrait motion/];
const ledCopy = s => !/[a-z]/.test(s.replace(/ShoutOut/g, ""));

function patronLeaks() {
  return untranslatedJsStrings(read("patron-app.js")).filter(item => {
    const text = item.replace(/^line \d+: /, "");
    const bare = text.replace(/^(?:text|alt|title|aria-label|placeholder): /, "");
    return !PATRON_ALLOWED.has(text) && !PATRON_ALLOWED.has(bare) && !PATRON_ALLOWED_RE.some(re => re.test(bare)) && !ledCopy(bare);
  });
}

test("the home page script writes no English status line without a translation key", () => {
  assert.deepEqual(patronLeaks(), []);
});

test("the door pass script writes no English without a translation key", () => {
  assert.deepEqual(untranslatedJsStrings(read("pass-app.js")), []);
});

test("every key the home page and pass page ask for exists in all 11 languages", () => {
  const keys = new Set([...requestedKeys(read("patron-app.js")), ...requestedKeys(read("pass-app.js"))]);
  for (const m of read("pass.html").matchAll(/data-i18n(?:-placeholder|-aria|-tooltip)?="([^"]+)"/g)) keys.add(m[1]);
  // Keys built at runtime: profile datapoints, club actions, provider modes and splash ads.
  for (const key of Object.keys(PACKS.en)) if (/^pa\.(?:datapoint|clubAction|mode|ad)\./.test(key)) keys.add(key);
  assert.ok(keys.size > 300, `only ${keys.size} keys found`);
  const missing = [];
  for (const key of keys) for (const lang of ORDER) if (!(key in (PACKS[lang] || {}))) missing.push(`${lang}:${key}`);
  assert.deepEqual(missing, []);
});

test("the new strings are translated, not English copies, and keep their {placeholders}", () => {
  const copies = [];
  const placeholders = [];
  for (const [key, values] of Object.entries(KEYS)) {
    ORDER.forEach((lang, i) => assert.equal(PACKS[lang][key], values[i], `${lang}:${key} differs from the data file`));
    for (const lang of LANGS) {
      if (PACKS[lang][key] === PACKS.en[key] && !namesOnly(PACKS.en[key])) copies.push(`${lang}:${key}`);
      if (vars(PACKS[lang][key]) !== vars(PACKS.en[key])) placeholders.push(`${lang}:${key}`);
    }
  }
  assert.deepEqual(copies, []);
  assert.deepEqual(placeholders, []);
  assert.match(PACKS.es["pa.nameOnJerseyMax"], /camiseta.*\{max\}/);
  assert.equal(PACKS.fr["pass.page.revoked"], "Ce pass a été révoqué. Demandez-en un nouveau au titulaire de la table ou à l'établissement.");
});

test("home page and pass page text falls back to English before the packs load", () => {
  const src = read("patron-app.js");
  const start = src.indexOf("var FLOQR_PATRON_L = ");
  const body = src.slice(start, src.indexOf("\n};", start) + 3);
  const L = vm.runInNewContext(`(function(){ ${body} return FLOQR_PATRON_L; })()`, {window: {}, String, Object});
  assert.equal(L("pa.missing", "Party of {n}", {n: 4}), "Party of 4");
  const es = vm.runInNewContext(`(function(){ ${body} return FLOQR_PATRON_L; })()`, {
    window: {FLOQRI18n: {t: key => PACKS.es[key] || key}}, String, Object
  });
  assert.equal(es("pa.nameOnJerseyMax", "Name on jersey (max {max})"), PACKS.es["pa.nameOnJerseyMax"]);
});

/** Runs pass-app.js against a tiny DOM and returns the visible text. */
function renderPass(lang, {row, fail} = {}) {
  const els = {};
  const el = id => (els[id] = els[id] || {id, textContent: "", innerHTML: "", classList: {toggle() {}}});
  ["passTitle", "passMeta", "passStatus", "passOwner", "passChip", "passQr", "passToken"].forEach(el);
  const listeners = {};
  const state = {lang};
  const win = {
    location: {href: "https://www.floqr.app/pass.html?t=tok123"},
    FLOQRI18n: {getLanguage: () => state.lang, t: (key, v = {}) => String((PACKS[state.lang] || {})[key] || key).replace(/\{(\w+)\}/g, (m, n) => (n in v ? String(v[n]) : m))},
    addEventListener: (name, fn) => { listeners[name] = fn; },
    firebaseConfig: {},
    console: {warn() {}}
  };
  const firebase = {
    apps: [1],
    app: () => ({functions: () => ({httpsCallable: () => async () => {
      if (fail) throw new Error("Pass not found");
      return {data: row};
    }})})
  };
  const document = {readyState: "complete", getElementById: id => els[id] || null, addEventListener() {}};
  vm.runInNewContext(read("pass-app.js"), {window: win, document, firebase, location: win.location, URL, console: win.console});
  return {els, listeners, state};
}

test("the door pass page shows every line in the UI language and redraws on a language change", async () => {
  const row = {venueName: "Aurelia", night: "2026-12-12", partySize: 4, ownerName: "Ana", guestName: "Ben"};
  const {els, listeners, state} = renderPass("es", {row});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(els.passMeta.textContent, `${new Date("2026-12-12T00:00:00Z").toLocaleDateString("es", {weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC"})} · ${PACKS.es["pass.page.partyOf"].replace("{n}", "4")}`);
  assert.equal(els.passOwner.textContent,
    `${PACKS.es["pass.page.tableOwner"].replace("{name}", "Ana")} · ${PACKS.es["pass.page.guest"].replace("{name}", "Ben")}`);
  assert.equal(els.passStatus.textContent, PACKS.es["pass.page.showAtDoor"]);
  state.lang = "de";
  listeners["floqr:ui-language"]();
  assert.equal(els.passStatus.textContent, PACKS.de["pass.page.showAtDoor"]);

  const failed = renderPass("fr", {fail: true});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(failed.els.passStatus.textContent, PACKS.fr["pass.page.loadFailed"]);
});

test("the pass page loads the translator and tags its fixed text", () => {
  const html = read("pass.html");
  assert.ok(html.indexOf("floqr-i18n.js") > 0 && html.indexOf("floqr-i18n.js") < html.indexOf("pass-app.js"));
  for (const key of ["pass.page.docTitle", "pass.page.eyebrow", "pass.page.homeAria", "pass.page.qrAria", "nav.backShort"]) {
    assert.match(html, new RegExp(`data-i18n(?:-aria)?="${key.replace(/\./g, "\\.")}"`));
  }
});

/** intent-search.js + the help repository in a sandbox whose UI language is `lang`. */
function loadSearch(lang) {
  const win = {
    FLOQRNav: {appVersion: "test"},
    location: {href: "https://www.floqr.app/", pathname: "/", search: ""},
    localStorage: {getItem: key => (key === "floqr.uiLanguage" ? lang : null), setItem() {}},
    navigator: {language: lang, languages: [lang]},
    addEventListener() {},
    dispatchEvent() {},
    document: {readyState: "complete", addEventListener() {}, getElementById: () => null, querySelectorAll: () => [],
      querySelector: () => null, documentElement: {lang, getAttribute: () => lang}},
    URLSearchParams, URL, console, setTimeout
  };
  win.window = win;
  win.FLOQRI18n = {t: key => PACKS[lang][key] || PACKS.en[key] || key, getLanguage: () => lang, current: lang};
  const ctx = vm.createContext(win);
  for (const file of ["floqr-i18n-help.js", "botdee-help-repository.js", "intent-search.js"]) vm.runInContext(read(file), ctx);
  win.FLOQRHelpRepository.setViewerAccessFlags({IsPatron: 1, IsServiceMember: 1, IsVenueAdmin: 1, IsMasterAdmin: 0});
  return win;
}

function cardLeaks(win, en, lang) {
  const IS = win.FLOQRIntentSearch;
  const leaks = [];
  const compare = (id, card, base) => {
    if (card.label === base.label && !namesOnly(card.label)) leaks.push(`${lang}:${id} label`);
    if (card.blurb === base.blurb && !namesOnly(card.blurb)) leaks.push(`${lang}:${id} blurb`);
    card.steps.forEach((step, i) => { if (step === base.steps[i]) leaks.push(`${lang}:${id} step${i + 1}`); });
    card.links.forEach((link, i) => {
      if (link.label === base.links[i].label && !namesOnly(link.label)) leaks.push(`${lang}:${id} link ${link.label}`);
    });
  };
  for (const intent of IS.INTENTS) {
    const base = en.FLOQRIntentSearch.INTENTS.find(row => row.id === intent.id);
    compare(intent.id, IS.localizedCard({...intent, sourceId: `intent:${intent.id}`}),
      en.FLOQRIntentSearch.localizedCard({...base, sourceId: `intent:${intent.id}`}));
  }
  const english = Object.fromEntries(en.FLOQRHelpRepository.toSearchIntents().map(row => [row.id, row]));
  for (const intent of win.FLOQRHelpRepository.toSearchIntents()) {
    if ((intent.audiences || []).every(a => /master/i.test(a)) || !english[intent.id]) continue;
    compare(intent.id, IS.localizedCard({...intent, sourceId: `help:${intent.id}`}),
      en.FLOQRIntentSearch.localizedCard({...english[intent.id], sourceId: `help:${intent.id}`}));
  }
  return leaks;
}

test("Search help cards show their title, text, steps and links in every language", () => {
  const en = loadSearch("en");
  assert.ok(en.FLOQRIntentSearch.INTENTS.length > 50);
  const leaks = [];
  for (const lang of LANGS) leaks.push(...cardLeaks(loadSearch(lang), en, lang));
  assert.deepEqual(leaks, []);
});

function helpPacks() {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.runInNewContext(read("floqr-i18n-help.js"), sandbox);
  return sandbox.FLOQRI18nHelp.packs;
}

test("every help pop-up outside Master Admin has a translated title and text in all 10 languages", () => {
  const packs = helpPacks();
  const english = JSON.parse(read("scripts/_help-en.json"));
  const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const script = {ru: /[Ѐ-ӿ]/g, el: /[Ͱ-Ͽἀ-῿]/g, ar: /[؀-ۿ]/g};
  const ids = new Set();
  for (const [audience, list] of Object.entries(pageHelpIds())) if (!/master/i.test(audience)) list.forEach(id => ids.add(id));
  Object.keys(HELP.NEW).forEach(id => ids.add(id));
  assert.ok(ids.size > 60, `only ${ids.size} help ids found`);
  const problems = [];
  for (const id of ids) {
    for (const lang of LANGS) {
      const row = packs[lang] && packs[lang][id];
      if (!row || !row.title || !row.body) { problems.push(`${lang}:${id} missing`); continue; }
      const en = english[id];
      if (!en) { problems.push(`${id} missing from _help-en.json`); continue; }
      if (same(row.body, en.body)) problems.push(`${lang}:${id} body is English`);
      if (same(row.title, en.title) && !namesOnly(en.title)) problems.push(`${lang}:${id} title is English`);
      if (script[lang]) {
        // Mostly Latin letters in a Cyrillic / Greek / Arabic pack means the text was left in English.
        const native = (row.body.match(script[lang]) || []).length;
        const latin = (row.body.match(/[A-Za-z]/g) || []).length;
        if (native < 0.2 * (native + latin)) problems.push(`${lang}:${id} body is mostly English`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test("help pop-ups attached by page scripts ship in that page's help pack", () => {
  const packOf = file => JSON.parse(read(file).match(/const packs = (\{.*\});\n/)[1]);
  const venue = packOf("floqr-help-pack-venue-admin.js");
  const patron = packOf("floqr-help-pack-patron.js");
  for (const id of ["help-staff-schedule-grid", "help-staff-calendar-week", "help-schedule-shift-audit", "help-staff-scheduling-admin",
    "help-vip-club-admin"]) {
    assert.ok(venue.es[id], `venue admin pack has no Spanish ${id}`);
  }
  for (const id of ["help-floqcast-go-live", "help-floqcast-preview", "help-floqcast-choose-venue"]) {
    assert.ok(patron.es[id], `patron pack has no Spanish ${id}`);
  }
  for (const page of ["floqcast-search.html", "floqcast-preview.html"]) {
    assert.match(read(page), /floqr-help-loader\.js[^"]*" data-floqr-help-audience="patron"/);
  }
});

test("help pop-ups find their translation by data-floqr-help-id and drop English rich text", () => {
  assert.match(read("floqr-i18n-help.js"), /node\.getAttribute\?\.\("data-floqr-help-id"\)/);
  const win = {localStorage: {getItem: () => "es"}, document: {addEventListener() {}}};
  win.window = win;
  win.FLOQRI18n = {t: key => PACKS.es[key] || key, getLanguage: () => "es"};
  const ctx = vm.createContext(win);
  vm.runInContext(read("floqr-i18n-help.js"), ctx);
  vm.runInContext(read("help-attach.js"), ctx);
  const packs = win.FLOQRI18nHelp.packs;
  const out = win.FLOQRHelpAttach.resolveHelpCopy({
    id: "help-staff-schedule-grid",
    title: "Scheduler",
    body: JSON.parse(read("scripts/_help-en.json"))["help-staff-schedule-grid"].body,
    bodyHtml: "<ol><li>English guide</li></ol>"
  });
  assert.equal(out.title, packs.es["help-staff-schedule-grid"].title);
  assert.equal(out.body, packs.es["help-staff-schedule-grid"].body);
  assert.equal(out.bodyHtml, "");
  win.FLOQRI18n.getLanguage = () => "en";
  const english = win.FLOQRHelpAttach.resolveHelpCopy({id: "help-staff-schedule-grid", title: "Scheduler", body: "x", bodyHtml: "<b>x</b>"});
  assert.equal(english.bodyHtml, "<b>x</b>");
});

/* ---- s3.4.027: pages moved onto the shared site chrome, help button names, shifted VIP block ---- */
const S027 = require(path.join(ROOT, "scripts", "add-s3-4-027-i18n.js"));
const {untaggedStrings: untagged027} = require("./i18n-page-scan");
const HELP_PACKS_027 = (() => {
  const win = {document: {addEventListener() {}}};
  win.window = win;
  vm.runInContext(read("floqr-i18n-help.js"), vm.createContext(win));
  return win.FLOQRI18nHelp.packs;
})();
const inlineJs = html => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");

// Words that stay as written on these pages: brand eyebrow, protected brand, and the translation
// policy's own examples (each one is already in the language it shows).
const PAGES_027 = {
  "sms-consent.html": ["FLOQR · Social OS"],
  "translation-policy.html": ["Envoyer un ShoutOut", "Einen ShoutOut senden", "Invia un ShoutOut", "Enviar un ShoutOut", "Een ShoutOut sturen"],
  // s3.4.038: the pop-out script names Close (BOT DEE's own label, else the pack's) after i18n runs.
  "botdee-vip-popout.html": ["Close"],
  "botdee-photo-popout.html": ["Close"],
  "suprstar-live-popout.html": []
};

test("s3.4.027 pages show no untagged English and their scripts write none", () => {
  const found = {};
  for (const [page, allowed] of Object.entries(PAGES_027)) {
    const html = read(page);
    const left = [
      ...untagged027(html, {allowed: new Set(allowed)}),
      ...untranslatedJsStrings(inlineJs(html)).filter(s => !/: VIP reserV$/.test(s))
    ];
    if (left.length) found[page] = left;
  }
  const smsLeft = untranslatedJsStrings(read("sms-consent-app.js"));
  if (smsLeft.length) found["sms-consent-app.js"] = smsLeft;
  assert.deepEqual(found, {});
});

test("s3.4.027 keys exist in all 11 languages, translated, with their {placeholders}", () => {
  const keys = new Set(Object.keys(S027.KEYS));
  for (const page of Object.keys(PAGES_027)) {
    for (const m of read(page).matchAll(/data-i18n(?:-aria)?="([^"]+)"|\bL\("([\w.]+)"/g)) keys.add(m[1] || m[2]);
  }
  for (const m of read("sms-consent-app.js").matchAll(/\bL\("([\w.]+)"/g)) keys.add(m[1]);
  // Spelled the same as English in that language.
  const same = new Set(["floqcast.livePop.live:de", "floqcast.livePop.live:nl", "page.vip.title:*", "pg.vip.tables:fr"]);
  const problems = [];
  for (const key of keys) {
    for (const lang of ORDER) {
      const value = PACKS[lang]?.[key];
      if (!value) { problems.push(`${lang} ${key} missing`); continue; }
      if (lang !== "en" && value === PACKS.en[key] && !same.has(`${key}:${lang}`) && !same.has(`${key}:*`) && !namesOnly(value)) {
        problems.push(`${lang} ${key} is English`);
      }
      if (vars(value) !== vars(PACKS.en[key])) problems.push(`${lang} ${key} placeholders`);
    }
  }
  assert.deepEqual(problems, []);
});

test("SMS consent status lines follow the page language and redraw when it changes", () => {
  const app = read("sms-consent-app.js");
  assert.match(app, /floqr:ui-language/);
  assert.doesNotMatch(app, /setStatus\(\s*["'`]/, "status text must go through L(key, English)");
  // Carrier keywords stay STOP / HELP in every language.
  for (const lang of ORDER) {
    assert.match(PACKS[lang]["pg.smsConsent.stopHelp"], /STOP/);
    assert.match(PACKS[lang]["pg.smsConsent.stopHelp"], /HELP/);
  }
});

test("help pop-ups name buttons and tabs by the label the page shows in that language", () => {
  const table = S027.labelTable();
  const left = [];
  for (const [lang, pack] of Object.entries(HELP_PACKS_027)) {
    for (const [id, entry] of Object.entries(pack)) {
      for (const field of ["title", "body"]) {
        const {count} = S027.relabel(entry[field], lang, table);
        if (count) left.push(`${lang} ${id} ${field}`);
      }
    }
  }
  assert.deepEqual(left, []);
  // Spot check: the French ShoutOut tips name the French buttons.
  assert.match(HELP_PACKS_027.fr["help-shoutout-recommendations"].body, /Améliorer mon ShoutOut/);
  assert.doesNotMatch(HELP_PACKS_027.fr["help-shoutout-recommendations"].body, /Improve My ShoutOut/);
});

test("no chrome string sits in another language's pack (VIP reserV block shift)", () => {
  const scripts = {ru: /[\u0400-\u04FF]/, el: /[\u0370-\u03FF]/, ar: /[\u0600-\u06FF]/};
  const wrong = [];
  for (const lang of ORDER) {
    for (const [key, value] of Object.entries(PACKS[lang])) {
      if (typeof value !== "string") continue;
      for (const [owner, re] of Object.entries(scripts)) {
        if (owner !== lang && re.test(value.replace(/β/g, ""))) wrong.push(`${lang} ${key}`);
      }
    }
  }
  assert.deepEqual(wrong, []);
  assert.equal(PACKS.de["page.vip.floorMap"], "Saalplan");
  assert.equal(PACKS.fr["page.vip.floorMap"], "Plan de salle");
  assert.equal(PACKS.it["page.vip.explore3d"], "Esplora tour 3D");
  assert.equal(PACKS.ru["page.vip.explore3d"], "Открыть 3D-тур");
});

/* ---- s3.4.028: Club Admin and the smaller site-chrome pages ---- */
const S028 = require(path.join(ROOT, "scripts", "add-s3-4-028-i18n.js"));
const {scan: scan028} = require(path.join(ROOT, "scripts", "s3-4-028-page-tagger.js"));
const {SAME_AS_ENGLISH: SAME_028} = require(path.join(ROOT, "scripts", "i18n-data", "s3-4-028-keep.js"));
const KEEP_028 = new Set(S028.KEEP.map(k => k.text));

test("s3.4.028: every site-chrome page except Master Admin shows no untagged English", () => {
  // Master Admin is the only page left out; anything else that is added to site-chrome-pages.js is checked.
  const chrome = require(path.join(ROOT, "scripts", "site-chrome-pages.js"));
  assert.deepEqual([...chrome.FULL, ...chrome.POPOUT].filter(p => !S028.PAGES.includes(p)), ["master-admin.html"]);
  const found = {};
  for (const page of S028.PAGES) {
    const {items} = scan028(read(page), {skipInside: new Set(S028.SKIP_INSIDE[page] || []), runtimeIds: new Set(S028.RUNTIME_IDS[page] || [])});
    const left = [...new Set(items.map(i => `${i.kind}: ${i.english}`))].filter(s => !KEEP_028.has(s.replace(/^[^:]+: /, "")));
    if (left.length) found[page] = left;
  }
  assert.deepEqual(found, {}, "tag the text (scripts/add-s3-4-028-i18n.js) or list it with a reason in scripts/i18n-data/s3-4-028-keep.js");
});

test("s3.4.028: every key those pages use exists in all 11 languages with its {placeholders}", () => {
  const problems = [];
  for (const page of S028.PAGES) {
    for (const m of read(page).matchAll(/data-i18n(?:-placeholder|-aria|-tooltip)?="([^"]+)"/g)) {
      const key = m[1];
      for (const lang of ORDER) {
        const value = PACKS[lang]?.[key];
        if (!value) problems.push(`${page} ${lang} ${key} missing`);
        else if (vars(value) !== vars(PACKS.en[key])) problems.push(`${page} ${lang} ${key} placeholders`);
      }
    }
  }
  assert.deepEqual([...new Set(problems)], []);
});

test("s3.4.028: new keys are translated, not copied from English", () => {
  const english = [];
  for (const [key, values] of Object.entries(S028.KEYS)) {
    ORDER.forEach((lang, i) => {
      if (i === 0) return;
      assert.equal(PACKS[lang][key], values[i], `${lang} ${key} not in floqr-i18n.js`);
      if (values[i] === values[0] && !(SAME_028[key] || []).includes(lang) && !namesOnly(values[i])) english.push(`${lang} ${key}`);
    });
  }
  assert.deepEqual(english, []);
});

test("s3.4.028: page text keeps its markup and has no mojibake", () => {
  // A translated label with markup inside its key would be cut short at the first tag.
  assert.doesNotMatch(read("floqcast-preview.html"), /data-i18n="page\.floqcastPreview\.sub">[^<]*<strong>/);
  // No mojibake (UTF-8 read as Windows-1252) left on these pages.
  for (const page of S028.PAGES) assert.doesNotMatch(read(page), /Â·|â€[™¦”“œ]/, page);
});

test("s3.4.039: the beta agreement is translated and says the English text governs", () => {
  const beta = read("beta-invite.html");
  const start = beta.indexOf('id="betaAgreementBody"');
  const body = beta.slice(start, beta.indexOf("</article>", start));
  // Every heading, label and paragraph of the Agreement is tagged (the page-wide scan above fails on untagged English).
  const keys = [...body.matchAll(/data-i18n="(pg\.betaAg\.[^"]+)"/g)].map(m => m[1]);
  assert.ok(keys.length >= 49, `only ${keys.length} agreement keys tagged`);
  assert.ok(keys.includes("pg.betaAg.governs"), "the governing-language notice is inside the Agreement");
  assert.match(beta, /data-i18n="pg\.betaAg\.sub"[^>]*>[^<]*English text governs/);
  assert.doesNotMatch(beta, /Agreement text is in English/);
  // Each language's notice names English as the governing text.
  const english = {fr: /anglais/, de: /englisch/i, es: /inglés/, nl: /Engels/, ru: /английск/, it: /inglese/, pt: /inglês/, el: /αγγλικ/, pl: /angielsk/, ar: /الإنجليزي/};
  for (const [lang, re] of Object.entries(english)) {
    assert.match(PACKS[lang]["pg.betaAg.governs"], re, `${lang} governs`);
    assert.match(PACKS[lang]["pg.betaAg.sub"], re, `${lang} sub`);
  }
  // Translated, not copied: every agreement key differs from English in every language.
  const copied = [];
  for (const key of new Set(keys)) for (const lang of ORDER.slice(1)) if (PACKS[lang][key] === PACKS.en[key]) copied.push(`${key}:${lang}`);
  assert.deepEqual(copied, []);
});

test("s3.4.028: repaired older keys no longer show English in other languages", () => {
  const packs = loadPacks();
  const bad = [];
  for (const key of Object.keys(S028.REPAIR)) {
    for (const lang of S028.ORDER.slice(1)) {
      const en = packs.en && packs.en[key];
      const v = packs[lang] && packs[lang][key];
      if (!v) bad.push(`${key}:${lang} missing`);
      else if (v === en && S028.REPAIR[key][S028.ORDER.indexOf(lang)] !== en) bad.push(`${key}:${lang}`);
    }
  }
  assert.deepEqual(bad, []);
});

/* ---- s3.4.038: pages and scripts added by the s3.4.029–037 builds ---- */
// Patron-facing scripts those builds added. A new English UI line in any of them fails here; wrap it in
// L()/T()/t("key", "English") and add the key to scripts/i18n-data/s3-4-038-*.js.
const S038_SCRIPTS = ["legal-app.js", "botdee-portrait-app.js", "translate-audio.js", "floqr-age-gate.js"];
// translate-app.js keeps its language menu in each language's own name and the product name.
// translate-audio.js: the JPEG data-URL prefix is a format marker, not text.
const S038_ALLOWED = {"translate-app.js": new Set(["Español", "Français", "Pidgin (Naijá)", "FLOQR Translate",
  // s3.5.033: the shared background's dark overlay is a CSS value, not UI text.
  'linear-gradient(rgba(7,12,32,.55),rgba(7,12,32,.7)), url(" ")',
  "data:image/jpeg;base64,",
  // s3.5.032: the full-search pop-up's window features and its style sheet are CSS and browser flags, not UI text.
  "popup=yes,width=480,height=720,toolbar=no,location=no,menubar=no,status=no,scrollbars=yes,resizable=yes",
  "html,body{margin:0;background:#0b1020;color:#f2f4ff;font:16px/1.55 system-ui,-apple-system,sans-serif}",
  "main{padding:62px 18px 30px;max-width:720px;margin:0 auto}h1{font-size:18px;margin:0 0 14px}",
  "p{white-space:pre-wrap;margin:0 0 18px;overflow-wrap:anywhere}h2{font-size:14px;margin:0 0 8px;opacity:.8}",
  "ul{padding-left:20px;margin:0}li{margin:0 0 8px;overflow-wrap:anywhere}a{color:#8fd3ff}"]), "translate-audio.js": new Set(["data:image/jpeg;base64,"])};

test("s3.4.038: new patron scripts write no English without a translation key", () => {
  const found = {};
  for (const file of [...S038_SCRIPTS, "translate-app.js"]) {
    const allow = S038_ALLOWED[file] || new Set();
    const left = untranslatedJsStrings(read(file)).map(s => s.replace(/^line \d+: /, "")).filter(s => !allow.has(s.replace(/^[a-z-]+: /, "")));
    if (left.length) found[file] = left;
  }
  assert.deepEqual(found, {});
});

test("s3.4.038: every key the Legal page and new scripts ask for exists in all 11 languages", () => {
  const missing = [];
  for (const file of S038_SCRIPTS) {
    for (const m of read(file).matchAll(/\b(?:L|T|t)\("([\w.]+)"/g)) {
      for (const lang of ORDER) {
        const v = PACKS[lang]?.[m[1]];
        if (!v) missing.push(`${file} ${lang} ${m[1]}`);
        else if (vars(v) !== vars(PACKS.en[m[1]])) missing.push(`${file} ${lang} ${m[1]} placeholders`);
      }
    }
  }
  assert.deepEqual([...new Set(missing)], []);
  // The Legal and portrait pages are on the site chrome and checked by the s3.4.028 page scan above.
  assert.ok(S028.PAGES.includes("legal.html") && S028.PAGES.includes("botdee-portrait.html") && S028.PAGES.includes("translate.html"));
});

test("s3.4.038: the Legal page title falls back to the document title, not the page label, after a language switch", () => {
  const app = read("legal-app.js");
  assert.match(app, /removeAttribute\("data-i18n"\)/);
  assert.match(read("legal.html"), /id="legalTitle"[^>]*>(?:<span data-i18n="pg\.legal\.title">|[^<]*)/);
});

test("s3.4.038: a translated <option> keeps a fixed English value (saved roles and categories stay English)", () => {
  // Without value="", option.value is the visible label, so admin roles (workerRoles, roleElectionType)
  // and BartR categories were saved and compared in the user's language.
  const bad = [];
  for (const page of fs.readdirSync(ROOT).filter(f => f.endsWith(".html"))) {
    for (const m of read(page).matchAll(/<option\b[^>]*\bdata-i18n=[^>]*>/g)) {
      if (!/\bvalue\s*=/.test(m[0])) bad.push(`${page}: ${m[0]}`);
    }
  }
  assert.deepEqual(bad, []);
  assert.match(read("admin.html"), /<option value="Club Admin" data-i18n="pp\.role\.clubAdmin">/);
  assert.match(read("commerce.html"), /<option value="Apparel" data-i18n="pp\.bartr\.cat\.apparel">/);
});

test("s3.4.038: pop-out titles, Close buttons and live lines follow the language without losing the caller's text", () => {
  for (const page of ["botdee-photo-popout.html", "botdee-vip-popout.html"]) {
    const html = read(page);
    assert.doesNotMatch(html, /<title data-i18n/, `${page}: applyDom would overwrite the caller's title`);
    assert.doesNotMatch(html, /id="botDee(?:Photo|Vip)(?:Close|X)"[^>]*data-i18n/, `${page}: Close is named by the script`);
  }
  // The VIP pop-out draws after floqr-i18n.js reports the language (with an English fallback).
  const vip = read("botdee-vip-popout.html");
  assert.match(vip, /addEventListener\("floqr:ui-language", go, \{once: true\}\)/);
  // FloqCAST live status and badge keep their key, so the i18n pass redraws them.
  const live = read("suprstar-live-popout.html");
  assert.doesNotMatch(live, /removeAttribute\("data-i18n"\)/);
  assert.match(live, /el\.setAttribute\("data-i18n", key\)/);
});

test("s3.4.038: SMS keywords STOP and HELP stay literal in every language", () => {
  for (const lang of ORDER) {
    const v = PACKS[lang]["pg.smsConsent.stopHelp"];
    assert.ok(v && v.includes("STOP") && v.includes("HELP"), `${lang} pg.smsConsent.stopHelp`);
    assert.ok(PACKS[lang]["pg.smsConsent.agree"].includes("STOP"), `${lang} pg.smsConsent.agree`);
  }
});
