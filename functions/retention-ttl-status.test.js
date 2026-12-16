/* s3.5.002: Master Admin → Legal & Retention → Data Retention says plainly whether automatic deletion is on,
 * and offers "Turn on" only when a collection is actually off (owner, 15 Dec 2026). */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("./retention-settings-core");

const read = f => fs.readFileSync(path.join(__dirname, f), "utf8");
const rows = states => core.TTL_GROUPS.map((g, i) => ({...g, state: states[i] || "ACTIVE"}));
const resolved = {receiptRetentionYears: 7, source: "firestore", confirmed: true, warnings: []};

test("summary lists collections that are off, still turning on, or couldn't be checked", () => {
  const n = core.TTL_GROUPS.length;
  const all = core.summarize({}, resolved, rows([]));
  assert.equal(all.ttlActive, n);
  assert.deepEqual([all.ttlOff, all.ttlTurningOn, all.ttlUnknown], [[], [], []]);
  const mixed = core.summarize({}, resolved, rows(["OFF", "CREATING", "UNKNOWN", "NEEDS_REPAIR"]));
  assert.deepEqual(mixed.ttlOff, [core.TTL_GROUPS[0].group, core.TTL_GROUPS[3].group]);
  assert.deepEqual(mixed.ttlTurningOn, [core.TTL_GROUPS[1].group]);
  assert.deepEqual(mixed.ttlUnknown, [core.TTL_GROUPS[2].group]);
  assert.equal(mixed.ttlActive, n - 4);
});

test("panel: all on → plain 'Nothing to do' and no button; off → button names how many", () => {
  const src = read("../master-data-retention.js");
  assert.match(src, /On for all \$\{total\} collections\. Nothing to do\./);
  assert.match(src, /ttlBtn\.hidden = !ttlNow\.needsButton;/);
  assert.match(src, /Turn on for \$\{\(s\.ttlOff \|\| \[\]\)\.length\} collection/);
  assert.match(src, /Switched on\. Firestore is finishing/);
  assert.match(src, /data-ttl-headline/);
  // The button starts hidden, so it never flashes before the live state loads.
  assert.match(read("../master-admin.html"), /<button id="retentionTtlBtn" type="button" hidden>/);
  // #321 Bugbot: global button styles set display, which beats the hidden attribute; this rule must win.
  assert.match(read("../admin.css"), /#retentionTtlBtn\[hidden\]\{display:none!important\}/);
  assert.ok(read("../master-admin.html").includes("./admin.css?v="), "master admin loads admin.css");
});

test("headline logic, run in isolation", () => {
  const src = read("../master-data-retention.js");
  const fnSrc = src.slice(src.indexOf("function ttlHeadline("), src.indexOf("\n  function render()"));
  const esc = v => String(v);
  const ttlHeadline = new Function("esc", `${fnSrc}; return ttlHeadline;`)(esc);
  const total = core.TTL_GROUPS.length;
  const all = ttlHeadline({ttlTotal: total, ttlActive: total, ttlOff: [], ttlTurningOn: [], ttlUnknown: []});
  assert.equal(all.needsButton, false);
  assert.equal(all.text, `On for all ${total} collections. Nothing to do.`);
  const off = ttlHeadline({ttlTotal: total, ttlActive: total - 2, ttlOff: ["adEventDedupe", "adEventThrottle"], ttlTurningOn: [], ttlUnknown: []});
  assert.equal(off.needsButton, true);
  assert.match(off.text, /Off: adEventDedupe, adEventThrottle/);
  const creating = ttlHeadline({ttlTotal: total, ttlActive: total - 1, ttlOff: [], ttlTurningOn: ["adEventDedupe"], ttlUnknown: []});
  assert.equal(creating.needsButton, false);
  assert.match(creating.text, /Nothing to do/);
  const unknown = ttlHeadline({ttlTotal: total, ttlActive: total - 1, ttlOff: [], ttlTurningOn: [], ttlUnknown: ["turns"]});
  assert.equal(unknown.needsButton, false);
  assert.match(unknown.text, /Couldn't check: turns/);
});
