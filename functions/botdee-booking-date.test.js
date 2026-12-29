/* "January 7" with no year (s3.6.037): BOT DEE asks "Do you mean January 7, 2027?" before he uses it. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const reserv = require("./botdee-reservation-room");
const door = require("./botdee-door-pass");
const NOW = Date.parse("2026-12-28T20:00:00Z");
const ASK = "reserve a table at Aurelia on January 7 at 10pm for 4";
const turn = (raw, previousDraft, said) => reserv.buildReservationRoomSession(raw, {previousDraft, nowMs: NOW, history: said ? [{role: "model", text: said}] : []});

test("a day that has passed this year is asked about, not booked and not called invalid", () => {
  const first = turn(ASK);
  assert.equal(first.reply, "Do you mean January 7, 2027?");
  assert.equal(first.facts.night, "");
  assert.equal(first.facts.nightInvalid, false);
  assert.equal(first.facts.dateAsk, "2027-01-07");
  assert.equal(first.smartViews[0].facts.nightInvalid, false);
});

test("yes books that night and keeps the club, time and party", () => {
  const first = turn(ASK);
  for (const yes of ["Yes", "oui", "sí", "да", "نعم"]) {
    const next = turn(yes, reserv.clipReservationDraft(first.facts), first.reply);
    assert.equal(next.facts.night, "2027-01-07", yes);
    assert.equal(next.facts.clubLocationId, first.facts.clubLocationId);
    assert.equal(next.facts.partySize, 4);
    assert.equal(next.facts.eventTime, "22:00");
    assert.equal(next.facts.dateAsk, "");
    assert.match(next.reply, /^Great, January 7, 2027\. /);
  }
});

test("no asks for the date, and the next date is used", () => {
  const first = turn(ASK);
  const no = turn("No, thanks", reserv.clipReservationDraft(first.facts), first.reply);
  assert.equal(no.reply, "No problem. Which date would you like?");
  assert.equal(no.facts.night, "");
  const again = turn("December 30", reserv.clipReservationDraft(no.facts), no.reply);
  assert.equal(again.facts.night, "2026-12-30");
  assert.equal(again.facts.clubLocationId, first.facts.clubLocationId);
  assert.match(again.reply, /^Great, December 30, 2026\. /);
  const instead = turn("no, January 9", reserv.clipReservationDraft(first.facts), first.reply);
  assert.equal(instead.reply, "Do you mean January 9, 2027?");
});

test("a later yes to something else never sets the night", () => {
  const draft = reserv.clipReservationDraft(turn(ASK).facts);
  assert.equal(turn("yes", draft, "Want to see a Place SMARTview for Miami?").handled, false);
  assert.equal(turn("yes", draft).handled, false);
});

test("nothing is asked when the date is clear", () => {
  const night = raw => { const f = reserv.parseReservationFacts(raw, NOW); return [f.night, f.nightInvalid, f.dateAsk]; };
  assert.deepEqual(night("table at Aurelia December 31"), ["2026-12-31", false, ""]);
  assert.deepEqual(night("table at Aurelia January 7, 2027"), ["2027-01-07", false, ""]);
  assert.deepEqual(night("table at Aurelia January 7, 2026"), ["2026-01-07", true, ""]);
  assert.deepEqual(night("table at Aurelia February 30"), ["", true, ""]);
});

test("a venue question first keeps the date question for the next turn", () => {
  const first = turn("reserve a VIP table on January 7");
  const draft = {...reserv.clipReservationDraft(first.facts), awaitingVenue: true};
  const next = turn("Aurelia", draft, "Which venue would you like?");
  assert.equal(next.facts.dateAsk, "2027-01-07");
  assert.equal(next.reply, "Do you mean January 7, 2027?");
});

test("the VIP Door Pass asks first, and shows the year when it is not this year", async () => {
  const run = (prompt, draft) => door.run(prompt, {nowMs: NOW, draft, resolveClub: async () => "c1", venueInfo: async () => ({name: "Aurelia", priceCents: 2000, currency: "usd"})});
  const first = await run("2 VIP door passes at Aurelia January 7");
  assert.equal(first.reply, "Do you mean January 7, 2027?");
  assert.match((await run("yes", first.draft)).reply, /Thursday, Jan 7, 2027/);
  assert.match((await run("2 VIP door passes at Aurelia December 31")).reply, /Thursday, Dec 31, \$/);
});

test("wiring: history reaches the booking turn, the buttons show, 11 languages", () => {
  const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const server = read("functions/bot-dee-functions.js");
  assert.match(server, /previousDraft: previousResDraft,\s*history,\s*lang: dateOpts\.lang,\s*nowMs: receivedAtMs/);
  assert.match(server, /outcome\.offer = \{kind: "bookingDate"/);
  assert.match(read("bot-dee-chat.js"), /if \(askDate && !quietVip\) appendYesNoChips/);
  const packs = read("floqr-i18n.js");
  for (const key of ["dateAsk", "dateNo", "dateWhich", "dateYes", "dateYesMode"]) assert.equal(packs.split(`"botdee.rsv.${key}":`).length - 1, 11, key);
});
