"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("./shoutout-evidence-core");
const privacy = require("./shoutout-evidence-privacy");
const {trustedClientIp} = require("./trusted-client-ip");
const {TTL_GROUPS} = require("./retention-settings-core");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const T0 = Date.UTC(2027, 0, 31, 12);
const SENT = {
  eventKey: "write|1", shoutoutId: "s1", action: "submitted", ownerUid: "pat", occurredAtMs: T0,
  content: {mainText: "HAPPY BDAY", subText: "@sam", clubLocationId: "club-a"},
  actor: {uid: "pat", type: "person", confirmed: true, email: "Pat@Example.com"}, ip: "203.0.113.9", browser: "Test Browser"
};
const stored = built => ({...built.entry, expireAt: "x"});

function chain(n) {
  const rows = [];
  for (let i = 0; i < n; i += 1) rows.push(stored(core.buildEntry({...SENT, eventKey: `e${i}`}, rows[i - 1] || null, {nowMs: T0 + i})));
  return rows;
}

test("the linked entry holds no name, contact, text or IP address", () => {
  const {entry, details, source} = core.buildEntry(SENT, null, {nowMs: T0});
  const plain = JSON.stringify(entry);
  for (const secret of ["pat", "example.com", "HAPPY", "@sam", "203.0.113.9", "Test Browser"]) assert.ok(!plain.toLowerCase().includes(secret.toLowerCase()), secret);
  assert.equal(details.actorEmail, "pat@example.com");
  assert.equal(details.content.mainText, "HAPPY BDAY");
  assert.equal(source.ip, "203.0.113.9");
  assert.ok(!JSON.stringify(details).includes("203.0.113.9"));
});

test("evidence is kept 7 years and the IP address 12 months", () => {
  const {entry, details, source} = core.buildEntry(SENT, null, {nowMs: T0});
  assert.equal(new Date(entry.retainUntilMs).toISOString().slice(0, 10), "2034-01-31");
  assert.equal(details.retainUntilMs, entry.retainUntilMs);
  assert.equal(new Date(source.retainUntilMs).toISOString().slice(0, 10), "2028-01-31");
  assert.equal(new Date(core.addMonths(Date.UTC(2028, 1, 29), 12)).toISOString().slice(0, 10), "2029-02-28");
});

test("deleting the IP address or the details on time leaves the entry provable", () => {
  const {entry, details, source} = core.buildEntry(SENT, null, {nowMs: T0});
  assert.deepEqual(core.checkEntry(stored({entry}), {...details, expireAt: "x"}, {...source, held: true}), {entry: "ok", details: "ok", source: "ok"});
  assert.deepEqual(core.checkEntry(entry, null, null), {entry: "ok", details: "deleted", source: "deleted"});
  assert.equal(core.checkEntry(core.buildEntry({...SENT, ip: "", browser: ""}).entry, details, null).source, "none");
});

test("any later change shows", () => {
  const {entry, details, source} = core.buildEntry(SENT, null, {nowMs: T0});
  assert.equal(core.checkEntry({...entry, action: "approved"}, details, source).entry, "changed");
  assert.equal(core.checkEntry(entry, {...details, actorUid: "someone-else"}, source).details, "changed");
  assert.equal(core.checkEntry(entry, details, {...source, ip: "198.51.100.1"}).source, "changed");
});

test("the chain shows an edited, removed, reordered or cut-off entry", () => {
  const rows = chain(5);
  const head = {hash: rows[4].hash, seq: 5};
  assert.equal(core.verifyRun(rows, head).ok, true);
  assert.equal(core.verifyRun(rows.slice(2), head).ok, true, "old entries may have been deleted on time");
  assert.equal(core.verifyRun(rows.map((r, i) => (i === 2 ? {...r, statusTo: "approved"} : r)), head).ok, false);
  assert.equal(core.verifyRun(rows.filter((_, i) => i !== 2), head).ok, false);
  assert.equal(core.verifyRun([rows[1], rows[0], ...rows.slice(2)], head).ok, false);
  assert.equal(core.verifyRun(rows.slice(0, 4), head).issue, "head");
  assert.equal(core.verifyRun([], head).issue, "missing");
});

test("each write is named for what it did, and unrelated writes add nothing", () => {
  const base = {status: "pending", mainText: "A", clientIp: "203.0.113.9"};
  assert.equal(core.describeChange(null, base).action, "submitted");
  assert.equal(core.describeChange(null, {...base, status: "saved"}).action, "saved");
  assert.equal(core.describeChange(base, {...base, mainText: "B"}).action, "edited");
  assert.equal(core.describeChange(base, {...base, status: "approved"}).action, "approved");
  assert.equal(core.describeChange(base, null).action, "deleted");
  assert.equal(core.describeChange(base, {status: "pending", mainText: "A", updatedAt: 1}), null);
});

test("the writer comes from Firestore, not from the record", () => {
  assert.deepEqual(core.writerOf({authType: "api_key", authId: "mgr"}), {type: "person", uid: "mgr", confirmed: true, authType: "api_key"});
  assert.equal(core.writerOf({authType: "service_account", authId: "sa"}).uid, "");
  assert.equal(core.writerOf({authType: "unauthenticated"}).confirmed, false);
  assert.equal(core.namedActor("approved", {approvedByUid: "other"}), "other");
});

test("the content fingerprint covers media and every line on the board", () => {
  const a = core.contentFingerprint(SENT.content);
  assert.equal(a.length, 64);
  assert.equal(core.contentFingerprint({...SENT.content, updatedAt: 5, status: "approved"}), a);
  for (const key of ["mainText", "subText", "mediaUrl", "jerseyName"]) assert.notEqual(core.contentFingerprint({...SENT.content, [key]: "other"}), a, key);
});

test("the IP address is the one our server saw", () => {
  const ip = (xff, remote) => trustedClientIp({rawRequest: {headers: xff == null ? {} : {"x-forwarded-for": xff}, socket: {remoteAddress: remote}}});
  assert.equal(ip("203.0.113.9"), "203.0.113.9");
  assert.equal(ip("1.2.3.4, 203.0.113.9"), "203.0.113.9");
  assert.equal(ip("203.0.113.9, 169.254.1.1, 10.0.0.2"), "203.0.113.9");
  assert.equal(ip("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(ip("2601:14d::1"), "2601:14d::1");
  assert.equal(ip("not an address", "127.0.0.1"), "");
  assert.equal(ip(null, "203.0.113.7"), "203.0.113.7");
});

/** Just enough of Firestore for the export and the account deletion. */
function fakeDb(data) {
  const snapOf = (name, id) => ({id, exists: !!data[name]?.[id], data: () => data[name]?.[id], ref: {update: async patch => { Object.assign(data[name][id], patch); }}});
  return {collection: name => ({
    doc: id => ({get: async () => snapOf(name, id)}),
    where: (field, _op, value) => {
      const q = {limit: () => q, startAfter: () => q, get: async () => ({docs: Object.keys(data[name] || {}).filter(id => data[name][id][field] === value).map(id => snapOf(name, id))})};
      return q;
    }
  })};
}

function sample() {
  const mine = core.buildEntry(SENT, null, {nowMs: T0});
  const staff = core.buildEntry({...SENT, eventKey: "2", action: "approved", actor: {uid: "mgr", type: "person", confirmed: true, email: "mgr@example.com"}, ip: "198.51.100.7"}, mine.entry, {nowMs: T0 + 1});
  const view = core.buildEntry({...SENT, eventKey: "3", kind: "access", action: "evidence_viewed", actor: {uid: "boss", type: "person", confirmed: true}}, staff.entry, {nowMs: T0 + 2});
  const data = {[core.EVIDENCE]: {}, [core.DETAILS]: {}, [core.SOURCES]: {}};
  for (const row of [mine, staff, view]) {
    data[core.EVIDENCE][row.eventId] = row.entry;
    data[core.DETAILS][row.eventId] = {...row.details};
    data[core.SOURCES][row.eventId] = {...row.source};
  }
  return {data, mine, staff};
}

test("a person's export has their own events and never who else acted", async () => {
  const {data} = sample();
  const out = await privacy.exportEvidence(fakeDb(data), "pat");
  assert.deepEqual(out.events.map(e => [e.action, e.by, e.ipAddress]), [["submitted", "you", "203.0.113.9"], ["approved", "venue staff or FLOQR", ""]]);
  assert.equal(out.events[0].yourText.main, "HAPPY BDAY");
  assert.ok(!/mgr|198\.51|boss/.test(JSON.stringify(out)));
});

test("account deletion shortens identity, text and IP address to 90 days, and a hold keeps them", async () => {
  const {data, mine} = sample();
  data[core.DETAILS][mine.eventId].held = true;
  const Timestamp = {fromMillis: ms => ({ms})};
  const now = T0 + 5 * core.DAY_MS;
  await privacy.eraseEvidence(fakeDb(data), Timestamp, "pat", now);
  const until = now + 90 * core.DAY_MS;
  assert.equal(data[core.SOURCES][mine.eventId].expireAt.ms, until);
  assert.equal(data[core.DETAILS][mine.eventId].expireAt, undefined);
  assert.equal(data[core.DETAILS][mine.eventId].retainUntilMs, until);
  assert.deepEqual(core.checkEntry(data[core.EVIDENCE][mine.eventId], data[core.DETAILS][mine.eventId], data[core.SOURCES][mine.eventId]), {entry: "ok", details: "ok", source: "ok"});
});

test("no page or function puts an IP address on a ShoutOut or its history any more", () => {
  assert.doesNotMatch(read("patron-app.js"), /clientIp/);
  assert.doesNotMatch(read("payment-service.js"), /clientIp/);
  assert.doesNotMatch(read("index.html"), /floqr-client-ip/);
  assert.doesNotMatch(read("functions/bot-dee-tools.js"), /clientIp/);
  const paid = read("functions/commerce-functions.js");
  assert.match(paid, /receipt:\{\.\.\.finalReceipt, clientIp:""\}/);
  assert.match(read("functions/shoutout-compliance-functions.js"), /const data = withoutIp\(after\.data\(\)/);
});

test("automatic deletion, the privacy page and the deploy list cover the log", () => {
  for (const group of [core.EVIDENCE, core.DETAILS, core.SOURCES]) assert.ok(TTL_GROUPS.some(row => row.group === group), group);
  assert.match(read("privacy.html"), /pg\.privacy\.shoutoutEvidence/);
  assert.equal(read("floqr-i18n.js").split('"pg.privacy.shoutoutEvidence":').length - 1, 11);
  for (const name of ["onShoutoutEvidenceWrite", "getShoutoutEvidence", "setShoutoutLegalHold", "checkShoutoutEvidence"]) {
    assert.match(read("functions/index.js"), new RegExp(`${name}: require`));
    assert.match(read(".github/workflows/functions-ci.yml"), new RegExp(name));
  }
});

test("the IP address rule in the agent files points to the owner's decision", () => {
  for (const file of ["CLAUDE.md", ".cursor/rules/gdpr-data-residency.mdc", ".cursor/rules/data-governance-retention.mdc", ".cursor/rules/feature-data-classification-security.mdc"]) {
    const src = read(file);
    assert.match(src, /IP addresses may be stored only in protected security logs, with a time limit/, file);
    assert.match(src, /0055-shoutout-evidence-log/, file);
    assert.doesNotMatch(src, /(Never|\*\*Do not) persist client IP/, file);
  }
});
