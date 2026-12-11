/**
 * Shared helper for the i18n regression tests: list English text that a page script writes to the
 * screen without going through a translation call. Not a test file itself.
 *
 * It walks every string and template literal in a script (skipping comments and regex literals),
 * ignores the arguments of translation helpers (L, tt, t, T, tr, pt, otpText) and console calls,
 * and reports:
 *   - plain literals with two or more English words that do not look like code (selectors,
 *     classes, paths, mime types, event names), and
 *   - visible text and alt / title / aria-label / placeholder values inside HTML that a template
 *     literal builds, even single words such as "Cancel".
 */
"use strict";

const TRANSLATORS = "(?:L|tt|t|T|tr|pt|otpText|FLOQR_PATRON_L)";
const KEY_ARG = new RegExp(`\\b${TRANSLATORS}\\(\\s*$`);
// fallback / English argument: T("key", "fallback"), tt("key", {}, "fallback"), L("key", "en", {...})
const FALLBACK_ARG = new RegExp(`\\b${TRANSLATORS}\\(\\s*(["'\`])[^"'\`]*\\1\\s*,\\s*(?:(?:\\{[^{}]*\\}|null|undefined)\\s*,\\s*)?$`);
const REGEX_PREV = /[(,=:[!&|?{};+\-*%<>~^]$/;
const REGEX_WORD = /\b(?:return|typeof|case|in|of|void|delete|throw|else)$/;

/** All string/template literals: {quote, start, end, parts:[static text...], exprs:[source...]} */
function literals(src) {
  const out = [];
  let i = 0;

  function readString(q) {
    const start = i;
    i += 1;
    let text = "";
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") { text += src[i] + src[i + 1]; i += 2; continue; }
      if (src[i] === "\n") break;
      text += src[i];
      i += 1;
    }
    i += 1;
    out.push({quote: q, start, end: i, parts: [text], exprs: []});
  }

  function readTemplate() {
    const start = i;
    i += 1;
    const lit = {quote: "`", start, end: 0, parts: [""], exprs: []};
    out.push(lit);
    while (i < src.length && src[i] !== "`") {
      if (src[i] === "\\") { lit.parts[lit.parts.length - 1] += src[i] + src[i + 1]; i += 2; continue; }
      if (src[i] === "$" && src[i + 1] === "{") {
        i += 2;
        const exprStart = i;
        readCode("}");
        lit.exprs.push(src.slice(exprStart, i));
        i += 1;
        lit.parts.push("");
        continue;
      }
      lit.parts[lit.parts.length - 1] += src[i];
      i += 1;
    }
    i += 1;
    lit.end = i;
  }

  function prevSignificant() {
    let j = i - 1;
    while (j >= 0 && /\s/.test(src[j])) j -= 1;
    return src.slice(Math.max(0, j - 10), j + 1);
  }

  function readRegex() {
    i += 1;
    let inClass = false;
    while (i < src.length && src[i] !== "\n") {
      const c = src[i];
      if (c === "\\") { i += 2; continue; }
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) { i += 1; break; }
      i += 1;
    }
    while (/[a-z]/i.test(src[i] || "")) i += 1;
  }

  // Reads code until an unmatched `stop` ("}" inside ${...}) or end of file.
  function readCode(stop) {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (stop && c === stop && depth === 0) return;
      if (c === "{") depth += 1;
      else if (c === "}") depth -= 1;
      if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i += 1; continue; }
      if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; continue; }
      if (c === "/") {
        const prev = prevSignificant();
        if (!prev || REGEX_PREV.test(prev) || REGEX_WORD.test(prev)) { readRegex(); continue; }
      }
      if (c === "\"" || c === "'") { readString(c); continue; }
      if (c === "`") { readTemplate(); continue; }
      i += 1;
    }
  }

  readCode(null);
  return out;
}

const decode = s => s
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\n/g, " ")
  .replace(/\\(.)/g, "$1")
  .replace(/&(mdash|ndash|quot|amp|lt|gt|nbsp|rsquo|hellip|times|#039);/g, " ");

const WORDS = /[A-Za-z]{2,}[^A-Za-z{}<>]+[A-Za-z]{2,}/;
const LOOKS_LIKE_CODE = [
  /^[\w$.:/@*-]+$/, // identifiers, keys, paths, event names, single tokens
  /^[a-z][\w-]*(?: [a-z][\w-]*)+$/, // class lists ("card media-upload-card") and lowercase data tokens
  /^[.#[]|\[[\w-]+|^(?:a|button|input|textarea|select|iframe|img|div|span|details|summary)\b[.,[:#\s]/i, // selectors
  /^(?:image|video|audio|text|application)\//, // mime types
  /^\(?(?:pointer|min|max|prefers)[\w-]*[:(]/ // media queries
];

function looksLikeCode(text) {
  const t = text.trim();
  return LOOKS_LIKE_CODE.some(re => re.test(t));
}

function htmlFindings(staticText) {
  const found = [];
  const s = staticText.replace(/\u0000/g, " ");
  for (const m of s.matchAll(/\b(alt|title|aria-label|placeholder)\s*=\s*(["'])([^"']*)\2/gi)) {
    const v = decode(m[3]).trim();
    if (/[A-Za-z]{2}/.test(v)) found.push(`${m[1]}: ${v}`);
  }
  const text = s.replace(/<[^>]*>?/g, "\u0001").replace(/^[^<\u0001]*$/, "");
  for (const chunk of text.split("\u0001")) {
    const v = decode(chunk).replace(/\s+/g, " ").trim();
    if (/[A-Za-z]{2}/.test(v)) found.push(`text: ${v}`);
  }
  return found;
}

/**
 * English UI text in `src` that skips translation. `allowed` holds exact strings that stay as
 * written (brands, sample data, stored content, AI prompts). Returns ["line N: text", ...].
 */
function untranslatedJsStrings(src, {allowed = new Set()} = {}) {
  const lineOf = pos => src.slice(0, pos).split("\n").length;
  const found = [];
  for (const lit of literals(src)) {
    const before = src.slice(Math.max(0, lit.start - 200), lit.start);
    if (KEY_ARG.test(before) || FALLBACK_ARG.test(before)) continue;
    const lineStart = src.lastIndexOf("\n", lit.start) + 1;
    if (/\bconsole\.\w+\(/.test(src.slice(lineStart, lit.start))) continue;
    const joined = lit.parts.join("\u0000");
    const isHtml = /<\/?[a-z][^>]*>/i.test(joined) || (/^\s*</.test(lit.parts[0]) && lit.quote === "`");
    const items = [];
    if (isHtml) items.push(...htmlFindings(joined));
    else {
      const flat = decode(lit.parts.join(" ")).replace(/\s+/g, " ").trim();
      if (WORDS.test(flat) && !looksLikeCode(flat)) items.push(flat);
    }
    for (const item of items) {
      const bare = item.replace(/^(?:text|alt|title|aria-label|placeholder): /, "");
      if (allowed.has(bare) || allowed.has(item)) continue;
      found.push(`line ${lineOf(lit.start)}: ${item}`);
    }
  }
  return found;
}

/** Keys that a script asks for with L("key", ...) / tt("key", ...) / T("key", ...). */
function requestedKeys(src) {
  const keys = new Set();
  const re = new RegExp(`\\b${TRANSLATORS}\\(\\s*"([\\w.-]+)"`, "g");
  for (const m of src.matchAll(re)) keys.add(m[1]);
  return keys;
}

module.exports = {literals, untranslatedJsStrings, requestedKeys};
