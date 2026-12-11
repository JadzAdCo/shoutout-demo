#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const {stripPageLinkVersions} = require("./strip-page-link-versions.js");
const NEXT = "s3.4.032";
const NEXT_NUM = "3.4.032";
const NOTE = "Data governance for Translate: invites now expire with their room, Download My Data and account deletion now cover Translate rooms, what you said and your age check (and the export now includes your Inbox), privacy notice updated in 11 languages, record of processing and Translate ADR with Lucidchart data-flow diagram, and a standing GDPR rule for every storage decision, plus receipt tokenization on account deletion (receipts kept for tax without name, email, card digits or IP, for a retention period set in privacySettings/retention), ADR 0002 and a data-retention setup guide";
const EXEMPT = ["admin-scheduling.js", "functions/ai-discovery-functions.js"];
const ASSET_REF = /((?:src|href)\s*=\s*["']\.?\/?[^"'?#\s]+\.(?:js|mjs|css|png|jpe?g|gif|svg|webp|avif|ico|json|webmanifest|woff2?)\?v=)[^"'&#\s]*/gi;
function transformHtml(src) {
  return stripPageLinkVersions(src).replace(ASSET_REF, `$1${NEXT}`);
}
function run(root) {
  const at = file => path.join(root, file);
  const edit = (file, fn) => {
    const before = fs.readFileSync(at(file), "utf8");
    const after = fn(before);
    if (after !== before) { fs.writeFileSync(at(file), after); console.log("bumped", file); }
  };
  edit("floqr-nav.js", src => src.replace(/const APP_V = "[^"]+";/, `const APP_V = "${NEXT}";`));
  edit("floqr-chrome-scheme.js", src => {
    if (!/const ICON_V = "[^"]+";/.test(src)) return src;
    return src.replace(/const ICON_V = "[^"]+";/, `const ICON_V = "${NEXT}";`);
  });
  for (const file of fs.readdirSync(root).filter(name => name.endsWith(".html") && !name.includes("botdee-photo-popout-demo") && !name.startsWith("_qa-"))) {
    edit(file, transformHtml);
  }
  const servedJs = [
    ...fs.readdirSync(root).filter(name => name.endsWith(".js")),
    ...fs.readdirSync(at("functions")).filter(name => name.endsWith(".js") && !name.endsWith(".test.js")).map(name => `functions/${name}`)
  ].filter(file => !EXEMPT.includes(file));
  for (const file of servedJs) edit(file, stripPageLinkVersions);
  edit("floqr-i18n.js", src => src.replace(/const VERSION\s*=\s*"[^"]+"/, `const VERSION = "${NEXT}"`));
  edit("floqr-i18n-help.js", src => src.replace(/const VERSION\s*=\s*"[^"]+"/, `const VERSION = "${NEXT}"`));
  edit("floqr-i18n-help-runtime.js", src => src.replace(/const VERSION\s*=\s*"[^"]+"/, `const VERSION = "${NEXT}"`));
  edit("ai-diagnostics-service.js", src => src
    .replace(/PREVIEW_LINKS_PACKAGE = "s3\.\d+\.\d+"/, `PREVIEW_LINKS_PACKAGE = "${NEXT}"`)
    .replace(/CURRENT_DIAGNOSTICS_PACKAGE_VERSION = "s3\.\d+\.\d+"/, `CURRENT_DIAGNOSTICS_PACKAGE_VERSION = "${NEXT}"`));
  edit("functions/package.json", src => src.replace(/"version": "[^"]+"/, `"version": "${NEXT_NUM}"`));
  const {analyze} = require("./i18n-coverage-report.js");
  const enKeys = analyze().chrome.enKeys;
  edit("functions/i18n-coverage.test.js", src => src
    .replace(/floqr-i18n and help VERSION are s3\.\d+\.\d+/g, `floqr-i18n and help VERSION are ${NEXT}`)
    .replace(/const VERSION\\s\*=\\s\*"s3\.\d+\.\d+"/g, `const VERSION\\s*=\\s*"${NEXT}"`)
    .replace(/assert\.equal\(chrome\.enKeys, \d+\)[^\n]*/, `assert.equal(chrome.enKeys, ${enKeys}); // ${NEXT} privacy notice Translate + age check`)
    .replace(/assert\.equal\(help\.canonical, \d+\)[^\n]*/, () => {
      const n = analyze().help.canonical;
      return `assert.equal(help.canonical, ${n}); // ${NEXT} help ids`;
    }));
  edit("bot-dee-chat.js", src => src.replace(/return "s3\.\d+\.\d+";/, `return "${NEXT}";`));
  edit("functions/botdee-version-changelog.json", src => {
    const rows = JSON.parse(src);
    if (rows[0] && rows[0].id === NEXT) return src;
    rows.unshift({
      id: NEXT,
      text: `${NEXT}: ${NOTE}`,
      audiences: ["botDee"],
      whatsNewText: `${NEXT}: ${NOTE}`
    });
    return `${JSON.stringify(rows, null, 2)}\n`;
  });
  edit("README.md", src => {
    let next = src.replace(/# CURRENT PACKAGE: FLOQR ShoutOut s3\.\d+\.\d+/, `# CURRENT PACKAGE: FLOQR ShoutOut ${NEXT}`);
    const bullet = `- ${NEXT}: ${NOTE}`;
    if (!next.includes(bullet)) {
      next = next.replace(/^(# CURRENT PACKAGE:.*\n)\n/, `$1\n${bullet}\n`);
    }
    return next;
  });
  console.log(`bumped to ${NEXT} (chrome.enKeys=${enKeys})`);
}
run(path.resolve(__dirname, ".."));