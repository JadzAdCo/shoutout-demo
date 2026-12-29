/* Pass strip timer (s3.6.041): the paid "Pass ready" strip goes after 30 seconds and the pass shows on Search as a SMARTnotification. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.join(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function loadView(store) {
  const win = {
    document: {readyState: "complete", getElementById: () => null, querySelector: () => null, addEventListener() {}},
    location: {search: ""},
    localStorage: {getItem: key => store[key] ?? null, setItem() {}}
  };
  win.window = win;
  const sandbox = {window: win, document: win.document, fetch: () => Promise.resolve({ok: false}), console, URLSearchParams, Date, Promise, setTimeout, clearTimeout, sessionStorage: {getItem: () => null, setItem() {}}};
  vm.runInNewContext(read("smartvisuals-view.js"), sandbox);
  return win.FLOQRSmartVisuals;
}

test("the strip lives 30 seconds, is retired without forgetting the stored pass, and a reload does not restart the clock", () => {
  const src = read("botdee-smartview.js");
  assert.match(src, /const PASS_STRIP_MS = 30 \* 1000;/);
  const retire = src.slice(src.indexOf("function retirePassStrip"), src.indexOf("function forgetVipCard"));
  assert.doesNotMatch(retire, /forgetVipCard|removeItem/);
  assert.match(retire, /classList\.remove\("botdee-vip-dock-open"\)/);
  assert.match(src, /passSeenAtMs/);
  assert.match(src, /vipPassKey\(prev\.view\) === vipPassKey\(view\)/);
  assert.match(src, /passStripLeftMs\(row, nowMs\) <= 0\) return false/);
  assert.match(src, /passStripLeftMs\(readVipRow\(\)\) \+ 50/);
});

test("the pass SMARTnotification appears only after the 30 seconds, for the right patron, while the pass is live", () => {
  const src = read("smartvisuals-view.js");
  assert.match(src, /passRows\(user\.uid\)/);
  const now = Date.now();
  const row = (extra = {}) => JSON.stringify({uid: "u1", expiresAtMs: now + 3600000, passSeenAtMs: now - 31000, view: {mode: "pass", venueName: "Aurelia", sectionLabel: "Table 4", night: "2027-01-08"}, ...extra});
  const html = loadView({"floqr.botdee.vipCard.v1": row()}).renderPassNotification({venueName: "Aurelia <x>", table: "Table 4", night: "2027-01-08"});
  assert.match(html, /Pass ready/);
  assert.match(html, /Aurelia &lt;x&gt;, Table 4, 2027-01-08/);
  assert.match(html, /data-sv-join>Open pass/);
  /* the row logic itself, cut out of the source so it runs against fake storage */
  const body = src.slice(src.indexOf("function passRows"), src.indexOf("function passLine"));
  const make = stored => new Function("root", "PASS_CARD_KEY", "PASS_STRIP_MS", `${body}; return passRows;`)({localStorage: {getItem: () => stored}}, "k", 30000);
  assert.equal(make(row())("u1").length, 1);
  assert.equal(make(row({passSeenAtMs: now - 5000}))("u1").length, 0, "still inside the 30 seconds");
  assert.equal(make(row())("u2").length, 0, "another patron");
  assert.equal(make(row({expiresAtMs: now - 1}))("u1").length, 0, "night over");
  assert.equal(make(row({view: {mode: "hold"}}))("u1").length, 0, "not a pass");
  assert.equal(make(null)("u1").length, 0);
});

test("the new strings exist in all 11 languages", () => {
  const i18n = read("floqr-i18n.js");
  for (const key of ["sv.passTitle", "sv.passOpen", "sv.passMini"]) assert.equal(i18n.split(`"${key}":`).length - 1, 11, key);
});
