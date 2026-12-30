/**
 * s3.4.017 My Profile i18n regression: a patron routed to a non-English site (Spain → Spanish)
 * must not see English on patron-portal.html. Guards three gaps that caused the mixed page:
 *   1. visible text / placeholders / aria-labels / tooltips with no data-i18n* attribute,
 *   2. keys the page or patron-portal-app.js asks for that are missing from the packs,
 *   3. pack entries that silently hold the English text.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "patron-portal.html"), "utf8");
const app = fs.readFileSync(path.join(ROOT, "patron-portal-app.js"), "utf8");
const {analyze} = require(path.join(ROOT, "scripts", "i18n-coverage-report.js"));
const {KEYS, FIXES, ORDER} = require(path.join(ROOT, "scripts", "add-s3-4-017-portal-i18n.js"));

const {loadPacks, untaggedStrings: scan} = require("./i18n-page-scan");
const PACKS = loadPacks();

// Brand names and sample input that stay as written.
const ALLOWED_UNTAGGED = new Set([
  "BartR", "Mingl", "ShoutOut",
  "@your_handle", "1411 K Street NW", "Hip Hop, Afro House, EDM", "https://www.mixcloud.com/you/your-show/",
  "watz -> what's weakend -> weekend"
]);
// Elements whose text patron-portal-app.js writes (translated there with tt()); a data-i18n
// on them would let applyDom overwrite the live text on a language switch.
const RUNTIME_TEXT_IDS = new Set([
  "saveUiAppLanguageBtn", "metricMemberLevel", "memberStripeConnectStatus", "memberStripeConnectBtn",
  "minglRequestsSummaryButton", "portalMinglChatTitle"
]);

// Words that are spelled the same as English in that language (cognates, brand terms, months).
const SAME_AS_ENGLISH_OK = {
  "pp.lang.th": ["nl"], "pp.month.4": ["de", "nl"], "pp.month.8": ["de"], "pp.month.9": ["de", "nl"],
  "pp.month.11": ["de", "nl"], "pp.month.12": ["nl"], "pp.role.promoter": ["de", "it", "pt", "el"],
  "pp.role.dj": ["fr", "de", "es", "nl", "it", "pt", "el", "pl"], "pp.role.security": ["de"],
  "pp.role.bartender": ["es", "pt"], "pp.public": ["fr"], "pp.foodPh": ["fr", "nl", "it", "pl"],
  "pp.beveragePh": ["fr", "nl"], "pp.bartr.djs": ["de", "pt"], "portal.hasMedia": ["nl", "it", "pl"],
  "portal.diagnose": ["de", "nl"], "pp.grammar.original": ["fr", "de", "es", "pt"], "pp.preview.hobbies": ["pt"],
  "pp.media.photo": ["fr"], "pp.media.position": ["fr", "de"], "pp.dp.gender": ["nl"], "pp.gl.promoter": ["de", "it", "pt", "el"]
};

const untaggedStrings = source => scan(source, {allowed: ALLOWED_UNTAGGED, runtimeIds: RUNTIME_TEXT_IDS});

test("every visible string on My Profile is tagged for translation", () => {
  assert.deepEqual(untaggedStrings(html), []);
});

test("every key My Profile asks for exists in all 11 languages", () => {
  const keys = new Set();
  for (const m of html.matchAll(/data-i18n(?:-placeholder|-aria|-tooltip)?="([^"]+)"/g)) keys.add(m[1]);
  for (const m of app.matchAll(/\btt\(\s*"([\w.]+)"/g)) keys.add(m[1]);
  assert.ok(keys.size > 300, `only ${keys.size} keys found`);
  const missing = [];
  for (const key of keys) {
    for (const lang of ORDER) if (!(key in (PACKS[lang] || {}))) missing.push(`${lang}:${key}`);
  }
  assert.deepEqual(missing, []);
});

test("My Profile strings are really translated, not English copies", () => {
  const leaks = [];
  for (const key of Object.keys({...KEYS, ...FIXES})) {
    const en = PACKS.en[key];
    for (const lang of ORDER.slice(1)) {
      if (PACKS[lang][key] === en && !(SAME_AS_ENGLISH_OK[key] || []).includes(lang)) leaks.push(`${lang}:${key}`);
    }
  }
  assert.deepEqual(leaks, []);
  // The reported case: the Spanish site must show Spanish labels on the profile form.
  assert.equal(PACKS.es["pp.saveProfile"], "Guardar perfil");
  assert.equal(PACKS.es["pp.birthdayMonth"], "Mes de cumpleaños");
  assert.equal(PACKS.es["portal.field.priorTravels"], "Viajes anteriores (ciudad o país)");
});

test("placeholders like {n} survive translation in every language", () => {
  const vars = s => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(",");
  const bad = [];
  for (const key of Object.keys(KEYS)) {
    for (const lang of ORDER.slice(1)) if (vars(PACKS[lang][key]) !== vars(PACKS.en[key])) bad.push(`${lang}:${key}`);
  }
  assert.deepEqual(bad, []);
});

test("i18n applies data-i18n-tooltip to the title attribute", () => {
  const src = fs.readFileSync(path.join(ROOT, "floqr-i18n.js"), "utf8");
  assert.match(src, /querySelectorAll\("\[data-i18n-tooltip\]"\)[\s\S]{0,200}setAttribute\("title", t\(key\)\)/);
});

test("chrome coverage stays complete after the profile strings", () => {
  const {chrome} = analyze();
  assert.equal(chrome.gaps.length, 0, JSON.stringify(chrome.gaps));
});
