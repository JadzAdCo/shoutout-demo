/**
 * HTML pre-cleaning for Gemini extraction (AI Crawling).
 *
 * Strips noise (script, style, svg, noscript, iframe, template, head, cookie banners), turns the
 * remaining page into Markdown with Turndown so links survive ([Instagram](https://instagram.com/x),
 * mailto:, tel:), makes relative links absolute, and caps the size to keep tokens low.
 * JSON-LD is read separately by discovery-crawl-core.js before this runs.
 */

"use strict";

const TurndownService = require("turndown");

const MAX_PAGE_CHARS = 12000;
const MAX_TOTAL_CHARS = 30000;
const NOISE_TAGS = ["script", "style", "noscript", "svg", "iframe", "template", "head", "canvas", "video", "audio", "picture", "source", "object", "embed"];

let service = null;
function turndown() {
  if (service) return service;
  service = new TurndownService({headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced"});
  service.remove(NOISE_TAGS.concat(["button", "select", "input", "textarea", "form"]));
  // Images add tokens and no contacts; keep alt text only when it names something.
  service.addRule("imgAlt", {filter: "img", replacement: (_c, node) => {
    const alt = String(node.getAttribute && node.getAttribute("alt") || "").trim();
    return alt && alt.length <= 80 ? ` ${alt} ` : "";
  }});
  return service;
}

function stripNoise(html = "") {
  let out = String(html || "");
  NOISE_TAGS.forEach(tag => {
    out = out.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi"), " ");
    out = out.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi"), " ");
  });
  out = out.replace(/<!--[\s\S]*?-->/g, " ");
  // Cookie / consent banners: a block whose id or class names them.
  out = out.replace(/<(div|section|aside)\b[^>]*(?:id|class)=["'][^"']*(?:cookie|consent|gdpr|onetrust|didomi|axeptio|tarteaucitron)[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi, " ");
  const body = out.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  return body ? body[1] : out;
}

function absolutize(html = "", baseUrl = "") {
  if (!baseUrl) return html;
  return html.replace(/\b(href)\s*=\s*(["'])([^"']+)\2/gi, (match, attr, quote, value) => {
    if (/^(?:https?:|mailto:|tel:|sms:|whatsapp:|#|javascript:)/i.test(value)) return match;
    try {
      return `${attr}=${quote}${new URL(value, baseUrl).href}${quote}`;
    } catch (_e) {
      return match;
    }
  });
}

/** One page → compact Markdown. */
function htmlToMarkdown(html = "", baseUrl = "", {maxChars = MAX_PAGE_CHARS} = {}) {
  const cleaned = absolutize(stripNoise(html), baseUrl);
  let md = "";
  try {
    md = turndown().turndown(cleaned);
  } catch (_e) {
    md = cleaned.replace(/<[^>]+>/g, " ");
  }
  md = md
    .replace(/\[\s*\]\([^)]*\)/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (md.length <= maxChars) return md;
  // Contact details live in headers and footers: keep both ends of a long page.
  const half = Math.floor(maxChars / 2);
  return `${md.slice(0, half)}\n\n[…]\n\n${md.slice(-half)}`;
}

/** Several fetched pages → one Markdown document with a heading per URL. */
function pagesToMarkdown(pages = [], {maxTotal = MAX_TOTAL_CHARS} = {}) {
  const parts = [];
  let total = 0;
  for (const page of pages) {
    if (!page || !page.html) continue;
    const remaining = maxTotal - total;
    if (remaining < 500) break;
    const md = htmlToMarkdown(page.html, page.url, {maxChars: Math.min(MAX_PAGE_CHARS, remaining)});
    if (!md) continue;
    const block = `## Page: ${page.url || "unknown"}\n\n${md}`;
    parts.push(block);
    total += block.length;
  }
  return parts.join("\n\n");
}

module.exports = {
  MAX_PAGE_CHARS,
  MAX_TOTAL_CHARS,
  stripNoise,
  htmlToMarkdown,
  pagesToMarkdown
};
