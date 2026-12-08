#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const HELP_JS = path.join(ROOT, "floqr-i18n-help.js");
const LANGS = ["ru", "nl", "fr", "de", "es", "it", "pt", "el", "pl", "ar"];
const IDS = ["help-smartvisuals-studio", "help-smartview-place-content"];
const PLACE_APPEND = " City-only prompts attach Place SMARTview without club listings until you ask for clubs or a venue name.";

function findObjectLiteral(source, marker) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error("Not found: " + marker);
  let i = start + marker.length;
  let depth = 0;
  let end = -1;
  for (; i < source.length; i++) {
    const c = source[i];
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error("Unbalanced after " + marker);
  return Function(`"use strict"; return (${source.slice(start + marker.length, end)});`)();
}

function formatEntry(id, row) {
  return (
    `      ${JSON.stringify(id)}: {\n` +
    `        title: ${JSON.stringify(row.title)},\n` +
    `        body: ${JSON.stringify(row.body)}\n` +
    `      }`
  );
}

function formatLocale(code, pack, ids) {
  const lines = [`    "${code}": {`];
  const keys = Object.keys(pack);
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    const comma = i < keys.length - 1 ? "," : "";
    lines.push(formatEntry(id, pack[id]) + comma);
  }
  for (const id of ids) {
    if (keys.includes(id)) continue;
    const row = pack[id];
    if (!row) throw new Error(`${code} missing ${id} in json`);
    lines[lines.length - 1] += ",";
    lines.push(formatEntry(id, row));
  }
  lines.push("    }");
  return lines.join("\n");
}

let src = fs.readFileSync(HELP_JS, "utf8");
const packs = findObjectLiteral(src, "const packs = ");
for (const code of LANGS) {
  const json = JSON.parse(fs.readFileSync(path.join(__dirname, `_help-${code}.json`), "utf8"));
  for (const id of IDS) {
    if (!json[id]) throw new Error(`_help-${code}.json missing ${id}`);
    packs[code][id] = json[id];
  }
  const place = packs[code]["help-botdee-place-search"];
  if (place?.body && !/city-only|ville seule|solo ciudad|nur Stadt|город только/i.test(place.body)) {
    place.body += PLACE_APPEND;
  }
}

const start = src.indexOf("  const packs = {");
let i = start + "  const packs = ".length;
let depth = 0;
let end = -1;
for (; i < src.length; i++) {
  const c = src[i];
  if (c === "{") depth++;
  else if (c === "}") {
    depth--;
    if (depth === 0) {
      end = i + 1;
      break;
    }
  }
}
const blocks = LANGS.map((code) => {
  const keys = Object.keys(packs[code]);
  const lines = [`    "${code}": {`];
  keys.forEach((id, idx) => {
    const comma = idx < keys.length - 1 ? "," : "";
    lines.push(formatEntry(id, packs[code][id]) + comma);
  });
  lines.push("    }");
  return lines.join("\n");
});
const newPacks = "  const packs = {\n" + blocks.join(",\n") + "\n  }";
src = src.slice(0, start) + newPacks + src.slice(end);
fs.writeFileSync(HELP_JS, src);
console.log("patched floqr-i18n-help.js packs for", IDS.join(", "));