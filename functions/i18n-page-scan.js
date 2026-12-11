/**
 * Shared helpers for the page i18n regression tests: load the merged language packs the way the
 * browser does, and list visible strings in a page that carry no data-i18n* attribute.
 * Not a test file itself.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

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

const decode = s => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&(mdash|ndash|quot|amp|lt|gt|nbsp|rsquo|hellip|times);/g, (_, n) => ({times: "×", mdash: "—", ndash: "–", quot: "\"", amp: "&", lt: "<", gt: ">", nbsp: " ", rsquo: "’", hellip: "…"}[n]));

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

function untaggedStrings(source, {allowed = new Set(), runtimeIds = new Set()} = {}) {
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
      // Runtime-owned elements (sample input, values the page script writes) are skipped whole.
      if (!runtimeIds.has(attrs.id)) for (const [attr, keyAttr] of Object.entries(ATTR_KEYS)) {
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
    if ((top.attrs["data-i18n"] && top.texts === 1) || hostedByParent || runtimeIds.has(top.attrs.id)) continue;
    found.push(`text: ${text}`);
  }
  return found.filter(item => !allowed.has(item.replace(/^[^:]+: /, "")));
}

module.exports = {ROOT, loadPacks, untaggedStrings};
