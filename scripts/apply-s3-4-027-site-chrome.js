/* s3.4.027: put every page listed in scripts/site-chrome-pages.js onto the shared site chrome.
   Adds what is missing and nothing else: the early paint snippet before </head>, then
   floqr-chrome-scheme.js + floqr-chrome-audit.js (and floqr-i18n.js where the page had no language
   handling) in front of the page's first local script. Idempotent. */
"use strict";
const fs = require("fs");
const path = require("path");
const {FULL, POPOUT, EARLY_PAINT} = require("./site-chrome-pages");

const ROOT = path.join(__dirname, "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "functions", "package.json"), "utf8")).version;
const tag = file => `<script src="./${file}?v=s${VERSION}"></script>`;

// A page with only inline scripts: load the chrome before the first one in <body>.
function firstBodyScript(html) {
  const body = html.search(/<body\b/i);
  const at = html.slice(body).search(/<script\b/i);
  return at >= 0 ? body + at : html.search(/<\/body>/i);
}

function apply(name, {nav}) {
  const file = path.join(ROOT, name);
  const raw = fs.readFileSync(file, "utf8");
  const crlf = raw.includes("\r\n");
  let html = raw.replace(/\r\n/g, "\n");
  const added = [];
  if (!/floqr\.isSiteChrome/.test(html)) {
    html = html.replace(/<\/head>/i, m => `${EARLY_PAINT}${m}`);
    added.push("early paint");
  }
  const want = ["floqr-chrome-scheme.js", "floqr-chrome-audit.js", "floqr-i18n.js"].filter(f => !html.includes(`/${f}`));
  if (nav && !html.includes("/floqr-nav.js")) want.push("floqr-nav.js");
  if (want.length) {
    const first = html.search(/<script src="\.\/(?!firebase-config)[^"]+"/);
    const firstLocal = html.search(/<script src="\.\//);
    const at = html.includes("/floqr-chrome-scheme.js")
      ? html.indexOf("\n", html.indexOf("/floqr-chrome-scheme.js")) + 1
      : (first >= 0 ? first : firstLocal >= 0 ? firstLocal : firstBodyScript(html));
    html = html.slice(0, at) + want.map(f => `${tag(f)}\n`).join("") + html.slice(at);
    added.push(...want);
  }
  if (added.length) fs.writeFileSync(file, crlf ? html.replace(/\n/g, "\r\n") : html);
  return added;
}

function run() {
  const out = {};
  for (const name of FULL) { const a = apply(name, {nav: true}); if (a.length) out[name] = a; }
  for (const name of POPOUT) { const a = apply(name, {nav: false}); if (a.length) out[name] = a; }
  return out;
}

if (require.main === module) console.log(run());
module.exports = {run};
