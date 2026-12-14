"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "master-admin.html"), "utf8");

// Walks the divs and returns, for every BOT DEE page card, the page cards it sits inside.
function pageNesting(src) {
  const out = [];
  const stack = [];
  const re = /<div\b([^>]*)>|<\/div>/g;
  let m;
  while ((m = re.exec(src))) {
    if (m[0] === "</div>") { stack.pop(); continue; }
    const attrs = m[1] || "";
    const page = /class="[^"]*botdee-mgmt-page[^"]*"/.test(attrs) ? (/data-botdee-page="([^"]+)"/.exec(attrs) || [])[1] : null;
    if (page) out.push({page, inside: stack.filter(Boolean)});
    stack.push(page || "");
  }
  return out;
}

test("every BOT DEE admin page is its own card, never inside another page", () => {
  const pages = pageNesting(html);
  assert.ok(pages.length >= 10, "expected the BOT DEE pages");
  for (const {page, inside} of pages) {
    assert.deepEqual(inside, [], `${page} sits inside ${inside.join(", ")}, so it shows empty`);
  }
});

test("every BOT DEE subtab opens a page that exists", () => {
  const tabs = [...html.matchAll(/<button[^>]*data-botdee-page="([^"]+)"/g)].map(m => m[1]);
  const pages = new Set(pageNesting(html).map(p => p.page));
  assert.ok(tabs.length >= 10);
  for (const tab of tabs) assert.ok(pages.has(tab), `subtab ${tab} has no page`);
});
