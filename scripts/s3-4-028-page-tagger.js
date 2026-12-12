/* s3.4.028: find and tag the English text on a page that carries no data-i18n* attribute.
   Walks the page the same way functions/i18n-page-scan.js does, so a string the scan reports is a
   string this tool can tag. Used by scripts/add-s3-4-028-i18n.js (apply) and to list what is left.

   How a text gets its key:
   - An element whose only content is that text, and that has no id (scripts do not write to it),
     gets data-i18n on the element itself. <option> and <title> always do (they cannot hold a span).
     The shared Back link (floqrGlobalBack) too: floqr-nav.js keeps data-i18n on the link itself.
   - Any other text is wrapped in <span data-i18n="…">…</span>. A script that later replaces the
     element's text also drops the span, so a language switch never writes over a live status line.
   - placeholder / aria-label / title attributes get data-i18n-placeholder / -aria / -tooltip.
   - Elements whose id is in runtimeIds have their text and labels written by the page script; they are skipped.
   - Elements whose id is in skipInside keep their own attributes checked, but nothing inside them is
     (the beta agreement, which the page says is in English). */
"use strict";

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const ATTR_KEYS = {placeholder: "data-i18n-placeholder", "aria-label": "data-i18n-aria", title: "data-i18n-tooltip"};
const OWN_ATTR = new Set(["option", "title", "textarea"]);

const decode = s => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
  .replace(/&(mdash|ndash|quot|amp|lt|gt|nbsp|rsquo|lsquo|ldquo|rdquo|hellip|times);/g, (_, n) => ({times: "×", mdash: "—", ndash: "–", quot: "\"", amp: "&", lt: "<", gt: ">", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…"}[n]));
const clean = s => decode(s).replace(/\s+/g, " ").trim();

function attrsOf(tag) {
  const out = {};
  const re = /([\w:-]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|[^\s"'>]+))?/g;
  let m;
  const body = tag.replace(/^<\s*[\w-]+/, "").replace(/\/?>$/, "");
  while ((m = re.exec(body))) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[2] ?? "";
  return out;
}

// New attributes go last, so the tag still starts the way scripts and tests look for it.
const addAttr = (tag, name, value) => tag.replace(/\s*(\/?>)$/, (end, close) => `${end.slice(0, end.length - close.length)} ${name}="${value}"${close}`);

/* Returns {items, render(keyFor)}: items are {kind: "text"|attr, english}; render(keyFor) gives the
   page back with tags added for every item keyFor(english, kind) returns a key for. */
function scan(source, {skipInside = new Set(), runtimeIds = new Set()} = {}) {
  const tokens = source.match(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<title\b[\s\S]*?<\/title>|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>|<!(?!--)[^>]*>|[^<]+|</g) || [];
  if (tokens.join("") !== source) throw new Error("tokenizer lost text");
  const items = [];
  const stack = [];
  const finish = el => {
    const texts = el.texts.filter(t => t.english);
    for (const t of texts) {
      const solo = el.name !== "#root" && texts.length === 1 && el.allTexts === 1 && !el.children
        && !el.attrs["data-i18n"] && (!el.attrs.id || OWN_ATTR.has(el.name) || el.attrs.id === "floqrGlobalBack");
      items.push({kind: "text", english: t.english, tokenIndex: t.index, host: solo || OWN_ATTR.has(el.name) ? el.open : null});
    }
  };
  tokens.forEach((token, index) => {
    if (/^<(!|script|style|title)/i.test(token) || token === "<") return;
    if (token.startsWith("</")) {
      const name = token.slice(2).replace(/[\s>].*$/s, "").toLowerCase();
      while (stack.length) {
        const el = stack.pop();
        finish(el);
        if (el.name === name) break;
      }
      return;
    }
    if (token.startsWith("<")) {
      const name = token.slice(1).replace(/[\s/>].*$/s, "").toLowerCase();
      const attrs = attrsOf(token);
      const top = stack[stack.length - 1];
      if (top) top.children += 1;
      const skip = Boolean(top?.skip);
      if (!skip && !runtimeIds.has(attrs.id)) for (const [attr, keyAttr] of Object.entries(ATTR_KEYS)) {
        const value = clean(attrs[attr] || "");
        if (/[A-Za-z]{2}/.test(value) && !(keyAttr in attrs)) items.push({kind: attr, english: value, tokenIndex: index, keyAttr});
      }
      if (!VOID.has(name) && !token.endsWith("/>")) stack.push({name, attrs, open: index, texts: [], allTexts: 0, children: 0, skip: skip || skipInside.has(attrs.id)});
      return;
    }
    const top = stack[stack.length - 1];
    const text = clean(token);
    if (top?.skip) return;
    if (!top || !/[A-Za-z]{2}/.test(text)) {
      if (top && text) top.allTexts += 1;
      return;
    }
    top.allTexts += 1;
    if (runtimeIds.has(top.attrs.id)) return;
    const parent = stack[stack.length - 2];
    const hostedByParent = /\b(i18n-text|help-label-text)\b/.test(top.attrs.class || "") && parent?.attrs["data-i18n"];
    const already = (top.attrs["data-i18n"] && top.texts.length === 0) || hostedByParent;
    top.texts.push({index, english: already ? "" : text});
  });
  while (stack.length) finish(stack.pop());

  function render(keyFor) {
    const out = tokens.slice();
    for (const item of items) {
      const key = keyFor(item.english, item.kind);
      if (!key) continue;
      if (item.kind !== "text") {
        out[item.tokenIndex] = addAttr(out[item.tokenIndex], item.keyAttr, key);
      } else if (item.host != null) {
        // s3.4.038: an <option> without a value would submit its translated label; pin the English.
        if (/^<option\b/i.test(out[item.host]) && !/\bvalue\s*=/.test(out[item.host])) {
          out[item.host] = addAttr(out[item.host], "value", item.english.replace(/"/g, "&quot;"));
        }
        out[item.host] = addAttr(out[item.host], "data-i18n", key);
      } else {
        const raw = out[item.tokenIndex];
        const lead = raw.match(/^\s*/)[0];
        const trail = raw.slice(lead.length).match(/\s*$/)[0];
        const core = raw.slice(lead.length, raw.length - trail.length);
        out[item.tokenIndex] = `${lead}<span data-i18n="${key}">${core}</span>${trail}`;
      }
    }
    return out.join("");
  }
  return {items, render};
}

module.exports = {scan, clean};
