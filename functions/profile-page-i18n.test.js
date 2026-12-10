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

// Load floqr-i18n.js the way the browser does, so STRINGS + CHROME are merged.
function loadPacks() {
  const src = fs.readFileSync(path.join(ROOT, "floqr-i18n.js"), "utf8");
  const win = {
    navigator: {languages: ["en"]},
    localStorage: {getItem: () => null, setItem() {}},
    dispatchEvent() {},
    CustomEvent: class {},
    document: {readyState: "loading", addEventListener() {}, querySelectorAll: () => [], querySelector: () => null, documentElement: {getAttribute: () => null}}
  };
  Function("window", "globalThis", "document", "navigator", "localStorage", "CustomEvent", src)(win, win, win.document, win.navigator, win.localStorage, win.CustomEvent);
  return win.FLOQRI18n.STRINGS;
}
const PACKS = loadPacks();

// Brand names and sample input that stay as written.
const ALLOWED_UNTAGGED = new Set([
  "BartR", "Mingl", "ShoutOut",
  "@your_handle", "K Street NW", "Hip Hop, Afro House, EDM", "https://www.mixcloud.com/you/your-show/",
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

const decode = s => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&(mdash|ndash|quot|amp|lt|gt|nbsp|rsquo|hellip);/g, (_, n) => ({mdash: "—", ndash: "–", quot: "\"", amp: "&", lt: "<", gt: ">", nbsp: " ", rsquo: "’", hellip: "…"}[n]));

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const ATTR_KEYS = {placeholder: "data-i18n-placeholder", "aria-label": "data-i18n-aria", title: "data-i18n-tooltip"};

function attrsOf(tag) {
  const out = {};
  const re = /([\w:-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|[^\s"'>]+))?/g;
  let m;
  const body = tag.replace(/^<\s*[\w-]+/, "").replace(/\/?>$/, "");
  while ((m = re.exec(body))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[2] ?? "";
  return out;
}

function untaggedStrings(source) {
  const found = [];
  const stack = [];
  const tokens = source.match(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<title\b[\s\S]*?<\/title>|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+/g) || [];
  for (const token of tokens) {
    if (/^<(!--|script|style|title)/i.test(token)) continue;
    if (token.startsWith("</")) {
      const name = token.slice(2).replace(/[\s>].*$/s, "").toLowerCase();
      while (stack.length) { if (stack.pop().name === name) break; }
      continue;
    }
    if (token.startsWith("<")) {
      const name = token.slice(1).replace(/[\s/>].*$/s, "").toLowerCase();
      const attrs = attrsOf(token);
      for (const [attr, keyAttr] of Object.entries(ATTR_KEYS)) {
        const value = decode(attrs[attr] || "").replace(/\s+/g, " ").trim();
        if (/[A-Za-z]{2}/.test(value) && !(keyAttr in attrs)) found.push(`${attr}: ${value}`);
      }
      if (!VOID.has(name) && !token.endsWith("/>")) stack.push({name, attrs, texts: 0});
      continue;
    }
    const text = decode(token).replace(/\s+/g, " ").trim();
    const top = stack[stack.length - 1];
    if (!top || !/[A-Za-z]{2}/.test(text)) continue;
    top.texts += 1;
    const parent = stack[stack.length - 2];
    const hostedByParent = /\b(i18n-text|help-label-text)\b/.test(top.attrs.class || "") && parent?.attrs["data-i18n"];
    if ((top.attrs["data-i18n"] && top.texts === 1) || hostedByParent || RUNTIME_TEXT_IDS.has(top.attrs.id)) continue;
    found.push(`text: ${text}`);
  }
  return found.filter(item => !ALLOWED_UNTAGGED.has(item.replace(/^[^:]+: /, "")));
}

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
