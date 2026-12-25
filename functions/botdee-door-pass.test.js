"use strict";
/* s3.5.090 (ADR 0034): BOT DEE books a VIP Door Pass from one line. */
const test = require("node:test");
const assert = require("node:assert/strict");
const door = require("./botdee-door-pass");

test("BOT DEE takes a door pass order only when asked to get one", async () => {
  assert.ok(door.isDoorPassAsk("Buy 2 VIP Door Passes at Aurelia tonight"));
  assert.ok(!door.isDoorPassAsk("How do I get my door pass QR?"));
  assert.ok(!door.isDoorPassAsk("book a VIP table"));
  assert.equal(door.quantityOf("get me three door passes"), 3);
  let sent = null;
  const out = await door.run("Buy 2 VIP door passes 2030-01-05", {
    previousDraft: {clubQuery: "club1"}, auth: {uid: "u"}, returnBase: "https://x/",
    resolveClub: async q => q, checkout: async req => { sent = req.data; return {checkoutUrl: "https://pay", amountCents: 5000}; }
  });
  assert.deepEqual(sent.payload, {clubLocationId: "club1", night: "2030-01-05", quantity: 2, botDee: true});
  assert.equal(out.results[0].href, "https://pay");
});
