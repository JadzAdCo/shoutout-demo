"use strict";
/* s3.5.080 (ADR 0033): Passes Vault. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8").replace(/\r\n/g, "\n");

const app = read("patron-portal-app.js");
const grab = name => app.match(new RegExp(` {2}function ${name}\\([\\s\\S]*?\\n {2}\\}\\n`))[0];
const core = require("./passes-core");
const {vaultItems, vaultSeats, vaultGroups} = new Function(`${grab("vaultItems")}${grab("vaultSeats")}${grab("vaultGroups")} return {vaultItems, vaultSeats, vaultGroups};`)();

test("the vault holds the patron's own passes and booked tables, not passes sent to others", () => {
  const passes = [
    {passId: "t", patronUid: "me", sourceReservationId: "r1"},
    {passId: "g", patronUid: "friend", issuedByUid: "me", parentPassId: "t"},
    {passId: "f", patronUid: "me", kind: "vipGuest"}
  ];
  const tables = [
    {reservationId: "r1", status: "confirmed"},
    {reservationId: "r2", status: "confirmed", night: "2030-01-01"},
    {reservationId: "r3", status: "cancelled"}
  ];
  const items = vaultItems(passes, tables, "me");
  assert.deepEqual(items.map(p => p.passId || p.sourceReservationId), ["t", "f", "r2"]);
});

test("every patron gets the vault tab, and pass links land on it", () => {
  const html = read("patron-portal.html");
  const tab = html.match(/<button[^>]*data-fo-pane="foPassesPane"[^>]*>/)[0];
  assert.doesNotMatch(tab, /hidden|data-floqr-feature-link/);
  assert.match(html, /id="passVaultList"/);
  assert.match(app, /\["passes", "pass", "door-pass", "doorpass"\]\.includes\(tab\) \|\| sub === "passes"\) \{\n\s+showFeatureOrdersPane\("foPassesPane"\)/);
  assert.equal(require("../floqr-portal-tabs.js").subForFoPane("foPassesPane"), "passes");
});

test("a table for 10 is 10 tickets; a revoked guest frees the seat", () => {
  const table = {passId: "t", kind: "vipReservation", partySize: 10, venueName: "Aurelia"};
  const seats = vaultSeats(table, [
    {passId: "a", parentPassId: "t", status: "active", createdAtMs: 1},
    {passId: "b", parentPassId: "t", status: "void", createdAtMs: 2}
  ]);
  assert.equal(seats.length, 10);
  assert.deepEqual(seats.slice(0, 3).map(p => p?.passId || null), ["t", "a", null]);
  assert.equal(vaultSeats({kind: "guestEntry", partySize: 4}, []).length, 1);
});

test("bookings are grouped under the venue name, then the event date", () => {
  const booking = (venueName, night, n) => ({pass: {venueName, night}, seats: Array(n).fill(null)});
  const groups = vaultGroups([booking("Aurelia", "2026-12-26", 10), booking("Other", "2026-12-26", 1), booking("Aurelia", "2026-12-31", 6)]);
  assert.deepEqual(groups.map(g => [g.name, g.tickets, g.dates.map(d => [d.night, d.tickets])]),
    [["Aurelia", 16, [["2026-12-26", 10], ["2026-12-31", 6]]], ["Other", 1, [["2026-12-26", 1]]]]);
});

test("reassigning keeps the old pass until the new one exists, and the QR is in one place only", () => {
  const src = read("functions/passes-functions.js");
  const body = src.slice(src.indexOf("exports.distributePass"));
  assert.ok(body.indexOf("await writePass(") < body.indexOf('revokeReason: "Reassigned"'));
  assert.doesNotMatch(src, /parentPassId", "==", [\w.]+\)\.limit\(40\)/);
  assert.doesNotMatch(app, /data-vip-pass="/);
});

const vaultParsePeople = new Function(`${grab("vaultParsePeople")} return vaultParsePeople;`)();

test("a group list is one person per line, and one bad line stops the whole send", () => {
  assert.deepEqual(vaultParsePeople("Sam, +1 555 010 0100\n\nKim, Jr, 5550101234", "sms"),
    [{guestName: "Sam", to: "+1 555 010 0100"}, {guestName: "Kim, Jr", to: "5550101234"}]);
  assert.equal(vaultParsePeople("Sam, sam@x.co\nKim", "email"), null);
  assert.deepEqual(vaultParsePeople("Sam\nKim", "link").map(p => p.guestName), ["Sam", "Kim"]);
});

test("a pass has one code that can be rebuilt, and it differs per pass, key and version", () => {
  const code = core.passQrToken("k1", "pass_a");
  assert.equal(code, core.passQrToken("k1", "pass_a", 0));
  assert.match(code, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(new Set([code, core.passQrToken("k1", "pass_b"), core.passQrToken("k2", "pass_a"), core.passQrToken("k1", "pass_a", 1)]).size, 4);
  assert.throws(() => core.passQrToken("", "pass_a"));
});

test("showing or re-sending a pass keeps its code, and the key stays server-only", () => {
  const fns = read("functions/passes-functions.js");
  for (const name of ["revealPass", "sharePass"]) {
    const body = fns.split(`exports.${name} = `)[1].split("\nexports.")[0];
    assert.match(body, /passQrToken\(await passQrKey\(\), passId/);
    assert.doesNotMatch(body, /newQrToken\(/);
  }
  assert.doesNotMatch(read("firestore.rules"), /serverSecrets[\s\S]{0,80}if true/);
  assert.equal(core.publicPass("x", {qrStable: true}).qrStable, true);
});

test("ticket transfers are on unless the venue turns them off (ADR 0033)", () => {
  const fs = require("fs");
  const path = require("path");
  const src = fs.readFileSync(path.join(__dirname, "passes-functions.js"), "utf8");
  // No settings row means on: only an explicit off flag or listed date stops a transfer.
  assert.match(src, /off: data\.off === true/);
  assert.match(src, /!rules\.off && !rules\.offNights\.includes/);
  assert.match(src, /if \(replaced && !transfers\) throw/);
  assert.match(src, /requireClubIssuer\(request\.auth, clubLocationId, \{promoterOk: false\}\)/);
  assert.match(src, /Only the ticket holder can ask to hand it on/);
});
