/**
 * s3.4.021 site-wide i18n regression: a visitor on a non-English site (Spain → Spanish) must not
 * see English on Search/home, Pickup, Privacy, Mingl Chat or the VIP reserV pages, nor in the
 * "Help:" pop-up labels or the live status lines that pickup-app.js and mingl-chat-app.js write.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const {ROOT, loadPacks, untaggedStrings} = require("./i18n-page-scan");
const {KEYS, FIXES, ORDER} = require(path.join(ROOT, "scripts", "add-s3-4-021-pages-i18n.js"));

const PACKS = loadPacks();
const read = name => fs.readFileSync(path.join(ROOT, name), "utf8");

// Brand names, sample input and venue names that stay as written on every page.
const ALLOWED = new Set([
  "FloqR", "FLOQR", "BOT DEE", "Mingl", "VIP", "Instagram", "RX", "FLOQR · FloqR", "FloqR · Mingl handle",
  "@FloqMedia", "www.floqmedia.com", "sales@floqmedia.com", "+1 (888) WE-FLOQQ",
  "WE'RE OUTSIDE LLC", "BAD BOY INC.", "BADDB$CHES CORP", "Decades", "Lima Twist Club",
  "https://www.floqr.com", "https://www.floqr.com/privacy.html",
  // BOT DEE commands are typed in English; the examples must match what BOT DEE understands.
  "“I want to be able to…”", "Onboarding", "make me a superstar", "create a schedule", "publish schedule",
  "website ingest", "staff calendar"
]);
// Elements whose text or placeholder the page script writes at runtime, or that hold sample input.
const RUNTIME_IDS = {
  "index.html": ["dropdownUserName", "dropdownUserEmail", "emailOtpAddress", "emailOtpStatus", "profileUsername",
    "profileTaxiStreetName", "profileTaxiCity", "profileGenres", "profileInstagram", "profileX", "botDeeHelpText",
    "intentSearchInput", "splashClubLogoFallback", "splashFloqrLogoFallback", "selectedClubTitle", "jerseyState",
    "soccerManualName", "soccerJerseyNumber", "templateCharacterCapHint", "footballBackgroundUrl", "footballTextCapHint",
    "previewDurationHint", "footballTeamMessage", "confirmationRedirectStatus", "botDeeAgent"],
  "pickup.html": ["pickupStatus", "pickupVehicleName", "pickupEta", "pickupVehicleTag", "pickupVehicleDistance",
    "pickupVehicleLocation", "pickupTripEta", "pickupRange", "pickupStreetName", "pickupAdBadge", "pickupAdTitle",
    "pickupAdBody", "pickupPaymentPlan", "pickupMatchingStatus", "pickupRideTitle", "pickupRideStage"],
  "privacy.html": [],
  "mingl-chat.html": ["minglStandaloneTitle", "minglStandaloneRoomStatus"],
  "vip.html": ["vipNight"],
  "vip-door.html": [],
  "vip-terms.html": []
};
const PAGES = Object.keys(RUNTIME_IDS);

// Spelled the same as English in that language (cognates, brand terms, product names).
const SAME_AS_ENGLISH_OK = new Set([
  "pg.pickup.rydrRobotaxi", "pg.pickup.robotaxi", "pg.pickup.club", "pg.pickup.destination", "pg.privacy.googleFirebaseAuthFirestore",
  "pg.privacy.twilioSmsWhatsapp", "pg.privacy.globalPrivacyControlGpc", "pg.privacy.contact", "pg.index.nigeria234",
  "pg.index.ghana233", "pg.index.china86", "pg.index.india91", "pg.index.australia61", "pg.index.japan81", "pg.index.thailand66",
  "pg.index.portugal351", "pg.index.monaco377", "pg.index.peru51", "pg.index.chile56", "pg.index.colombia57",
  "pg.index.argentina54", "pg.index.kenya254", "pg.index.malaysia60", "pg.index.indonesia62", "pg.index.israel972",
  "pg.index.netherlands31", "pg.index.singapore65", "pg.index.france33", "pg.index.facebookInstagram",
  "pg.index.quarterback", "pg.index.runningBack", "pg.index.wideReceiver", "pg.index.linebacker", "pg.index.sushiTapasSteakhouse",
  "pg.index.champagneTequilaMocktails", "pg.index.clubsLoungesBeachClubs", "pg.index.position", "pg.index.romantic",
  "pg.index.trendingShoutouts", "pg.index.status", "pg.index.total", "pg.index.vipTable", "pg.index.becomeADj",
  "pg.index.andSocialOs", "pg.index.classy", "pg.index.or", "pg.vip.tables", "pg.minglChat.chats", "pg.pickup.seats",
  "minglChat.autofix", "minglChat.party", "pg.privacy.cookiesAndConsentMode", "rydr.simulationStage", "rydr.paymentStatus",
  "rydr.detail.farePaid", "pg.pickup.aAddress", "pg.pickup.dMatch", "page.vipDoor.noShow", "page.vipTerms.hNoShow",
  "page.vip.confirmStatusLabel", "page.vipTerms.hPrivacy", "pg.index.instagramHandle", "rydr.status.inTrip"
]);

test("every visible string on the translated pages is tagged", () => {
  const found = {};
  for (const page of PAGES) {
    const left = untaggedStrings(read(page), {allowed: ALLOWED, runtimeIds: new Set(RUNTIME_IDS[page])});
    if (left.length) found[page] = left;
  }
  assert.deepEqual(found, {});
});

test("every key the pages and scripts ask for exists in all 11 languages", () => {
  const keys = new Set();
  for (const page of PAGES) {
    for (const m of read(page).matchAll(/data-i18n(?:-placeholder|-aria|-tooltip)?="([^"]+)"/g)) keys.add(m[1]);
  }
  for (const script of ["pickup-app.js", "mingl-chat-app.js"]) {
    for (const m of read(script).matchAll(/\bT\(\s*"([\w.]+)"/g)) keys.add(m[1]);
  }
  for (const m of read("pickup-app.js").matchAll(/(?:titleKey|messageKey):"([\w.]+)"/g)) keys.add(m[1]);
  assert.ok(keys.size > 600, `only ${keys.size} keys found`);
  const missing = [];
  for (const key of keys) for (const lang of ORDER) if (!(key in (PACKS[lang] || {}))) missing.push(`${lang}:${key}`);
  assert.deepEqual(missing, []);
});

test("new page strings and VIP reserV keys are really translated, not English copies", () => {
  const leaks = [];
  for (const key of Object.keys({...KEYS, ...FIXES})) {
    if (key === "page.vip.title" || SAME_AS_ENGLISH_OK.has(key)) continue;
    for (const lang of ORDER.slice(1)) {
      // Only flag strings with real words: short brand/number labels may legitimately match.
      if (PACKS[lang][key] === PACKS.en[key] && /[a-z]{3,}\s+[a-z]{3,}/i.test(PACKS.en[key])) leaks.push(`${lang}:${key}`);
    }
  }
  assert.deepEqual(leaks, []);
  // Spanish spot checks for the reported case.
  assert.equal(PACKS.es["page.vip.sub"], "Busca un club VIP reserV, elige una noche en el plano, reserva una mesa, acepta los Términos y paga el depósito.");
  assert.equal(PACKS.es["pg.privacy.whoWeAre"], "Quiénes somos");
  assert.equal(PACKS.es["rydr.ready"].startsWith("Listo."), true);
  assert.equal(PACKS.es["minglChat.selectChat"], "Selecciona un chat de Mingl");
});

test("placeholders like {n} survive translation in every language", () => {
  const vars = s => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(",");
  const bad = [];
  for (const key of Object.keys(KEYS)) {
    for (const lang of ORDER.slice(1)) if (vars(PACKS[lang][key]) !== vars(PACKS.en[key])) bad.push(`${lang}:${key}`);
  }
  assert.deepEqual(bad, []);
});

test("the Privacy page loads the translator", () => {
  assert.match(read("privacy.html"), /<script src="\.\/floqr-i18n\.js\?v=[^"]+"><\/script>/);
});

test("pickup and Mingl Chat scripts fall back to English before the packs load", () => {
  for (const script of ["pickup-app.js", "mingl-chat-app.js"]) {
    const src = read(script);
    const start = src.indexOf("const T = (key, fallback, vars) => {");
    assert.ok(start > 0, `${script} has no T() helper`);
    const body = src.slice(start, src.indexOf("};", start) + 2);
    const T = vm.runInNewContext(`(function(){ ${body} return T; })()`, {window: {}, String, Object});
    assert.equal(T("rydr.unknown", "Ride {ref}", {ref: "AB12"}), "Ride AB12");
  }
});

test("help pop-up labels use the UI language", () => {
  assert.equal(PACKS.es["help.ariaLabel"], "Ayuda: {title}");
  assert.equal(PACKS.es["help.aboutTitle"], "Acerca de {title}");
  assert.match(read("help-attach.js"), /t\("help\.ariaLabel", \{ title \}\)/);
  assert.match(read("helper-popouts.js"), /t\("help\.aboutTitle", \{ title \}\)/);
  assert.match(read("floqr-i18n-help.js"), /summary\.setAttribute\("aria-label", helpAriaLabel\(title\)\)/);
});

test("help ids declared on a page ship their translations in that page's help pack", () => {
  const src = read("floqr-help-pack-patron.js");
  const packs = JSON.parse(src.match(/const packs = (\{.*\});\n/)[1]);
  for (const id of ["help-archived-shoutouts", "help-app-language", "help-staff-worksheet", "help-service-members"]) {
    assert.ok(packs.es[id], `patron pack has no Spanish ${id}`);
  }
  assert.equal(packs.es["help-service-members"].title, "Servicios y miembros de servicio");
  assert.match(read("patron-portal.html"), /data-floqr-help-id="help-archived-shoutouts"/);
});

test("VIP guest-pass form and pass status chip on My Profile use the UI language", () => {
  const app = read("patron-portal-app.js");
  const keys = [...new Set([...app.matchAll(/\bpt\("(portal\.passes\.[\w.]+)"/g)].map(m => m[1]))];
  assert.ok(keys.length >= 15, `found ${keys.length} guest-pass keys`);
  for (const key of keys) {
    for (const lang of ORDER) assert.ok(PACKS[lang]?.[key], `${lang} ${key}`);
  }
  assert.doesNotMatch(app, /p\.guestName \|\| "Guest"/);
  assert.doesNotMatch(app, /<option value="email">Email<\/option>/);
  assert.equal(PACKS.es["portal.passes.guestSend"], "Enviar pase de invitado");
  assert.equal(PACKS.es["portal.passes.guestHint"], "Envía a cada invitado su propio pase. Grupo de {n}.");
  for (const state of ["unused", "used", "revoked", "expired"]) {
    const key = `pass.state.${state}`;
    for (const lang of ORDER.filter(l => l !== "en")) assert.notEqual(PACKS[lang][key], PACKS.en[key], `${lang} ${key}`);
  }
});
