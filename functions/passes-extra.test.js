"use strict";
/* s3.5.090 (ADR 0034): claim codes, saved groups, patron search, guest list and door pass rules. */
const test = require("node:test");
const assert = require("node:assert/strict");
const extra = require("./passes-extra");

const id = "pass_0123456789abcdef0123";

test("a claim code belongs to one pass and one version", () => {
  const code = extra.claimCode("key", id, 0);
  const parsed = extra.parseClaimCode(code);
  assert.equal(parsed.passId, id);
  assert.ok(extra.claimMatches("key", id, 0, parsed.sig));
  assert.ok(!extra.claimMatches("key", id, 1, parsed.sig), "moving the pass kills the old code");
  assert.ok(!extra.claimMatches("other", id, 0, parsed.sig));
  assert.equal(extra.parseClaimCode("nonsense"), null);
});

test("the table owner approves a seat guest; the holder approves everything else", () => {
  assert.equal(extra.approverOf({kind: "vipGuest", issuedByUid: "owner", patronUid: "guest"}), "owner");
  assert.equal(extra.approverOf({kind: "vipDoor", issuedByUid: "x", patronUid: "holder"}), "holder");
});

test("patron search finds public profiles by name, Mingl handle or Instagram, never private ones", () => {
  const rows = [
    {uid: "a", data: {publicProfileVisibility: "public", displayName: "Ana Lima", minglHandle: "analima"}},
    {uid: "b", data: {publicProfileVisibility: "public", displayName: "Zed", instagramHandle: "nightana"}},
    {uid: "c", data: {publicProfileVisibility: "private", displayName: "Ana Hidden"}},
    {uid: "me", data: {publicProfileVisibility: "public", displayName: "Ana Me"}}
  ];
  assert.deepEqual(extra.matchPatrons(rows, "ana", "me").map(r => r.uid), ["a", "b"]);
  assert.deepEqual(extra.matchPatrons(rows, "an", "me"), [], "two letters are not enough");
});

test("a saved group keeps only what each method needs", () => {
  assert.deepEqual(extra.cleanPeople([
    {method: "sms", name: "A", phone: "+1 (202) 555-0100", email: "drop@example.com"},
    {method: "pigeon", name: "B"},
    {method: "email", name: "C"}
  ]), [{method: "sms", name: "A", phone: "+12025550100", email: "", uid: ""}]);
});

test("a guest list sign-up names each person and finds its night", () => {
  const now = Date.parse("2026-12-25T20:00:00Z"); // a Friday
  assert.equal(extra.guestListNight({eventDate: "2027-01-02"}, now), "2027-01-02");
  assert.equal(extra.guestListNight({eventOrDay: "Saturday"}, now), "2026-12-26");
  assert.equal(extra.guestListNight({eventOrDay: "Friday"}, now), "2026-12-25");
  assert.deepEqual(extra.guestListNames({fullName: "Lead One", additionalGuests: [{fullName: "Two"}, {fullName: ""}]}), ["Lead One", "Two"]);
});

test("a door pass needs a night that has not passed and at most ten passes", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  assert.equal(extra.doorRequest({night: "2026-12-20"}, now).night, "");
  assert.equal(extra.doorRequest({night: "2026-12-31", quantity: 50}, now).quantity, 10);
  assert.equal(extra.doorRequest({night: "2026-12-31"}, now).quantity, 1);
});

test("a door pass is not on sale until the venue sets a price", async () => {
  const db = data => ({collection: () => ({doc: () => ({get: async () => ({exists: !!data, data: () => data})})})});
  assert.equal((await extra.doorPrice(db(null), "c")).priceCents, 0);
  assert.equal((await extra.doorPrice(db({doorPriceCents: 10}), "c")).priceCents, 0);
  assert.deepEqual(await extra.doorPrice(db({doorPriceCents: 2500}), "c"), {priceCents: 2500, currency: "usd"});
});
