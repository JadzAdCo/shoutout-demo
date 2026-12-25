"use strict";
/* s3.5.090 / s3.6.001 (ADR 0034): BOT DEE books a VIP Door Pass in a conversation. */
const test = require("node:test");
const assert = require("node:assert/strict");
const door = require("./botdee-door-pass");

const NOW = Date.parse("2026-12-25T20:00:00Z"); // Friday 3pm in New York

function chat(over = {}) {
  const sent = [];
  let draft = null;
  const say = async (words, extra = {}) => {
    const out = await door.run(words, {
      draft, nowMs: NOW, auth: {uid: "u"}, returnBase: "https://x/",
      resolveClub: async q => (/aurelia|democlub/i.test(q) ? "temp-democlub-1" : ""),
      venueInfo: async () => ({name: "Aurelia", priceCents: 5000, currency: "usd"}),
      checkout: async req => { sent.push(req.data); return {checkoutUrl: "https://pay"}; },
      ...over, ...extra
    });
    draft = out.draft;
    return out;
  };
  return {say, sent};
}

test("it asks for the club, night and number, confirms, then gives the link", async () => {
  const {say, sent} = chat();
  assert.match((await say("I'd like a VIP Door Pass")).reply, /Which club/);
  assert.match((await say("Aurelia")).reply, /\$50 each\. Which night\?/);
  assert.match((await say("tomorrow")).reply, /How many for Saturday, Dec 26\?/);
  assert.match((await say("4")).reply, /4 VIP Door Passes, Aurelia, Saturday, Dec 26, \$200\. Shall I/);
  assert.equal(sent.length, 0, "nothing is prepared before the patron says yes");
  const done = await say("yes");
  assert.equal(done.results[0].href, "https://pay");
  assert.equal(done.draft, null);
  assert.deepEqual(sent[0].payload, {clubLocationId: "temp-democlub-1", night: "2026-12-26", quantity: 4, botDee: true});
});

test("one line still works, and a change at the confirm step is confirmed again", async () => {
  const {say, sent} = chat();
  assert.match((await say("Buy 2 VIP door passes at Aurelia tonight")).reply, /\$100\. Shall I/);
  assert.match((await say("make it 3")).reply, /\$150\. Shall I/);
  assert.equal(sent.length, 0);
});

test("no, a new subject or an old draft forgets the order", async () => {
  const {say, sent} = chat();
  await say("Buy 2 door passes at Aurelia tonight");
  assert.equal((await say("no")).draft, null);
  await say("Buy 2 door passes at Aurelia tonight");
  const other = await say("what is the weather like");
  assert.equal(other.handled, false);
  assert.equal((await say("yes")).handled, false);
  for (const words of ["book a VIP table at Aurelia tomorrow", "who is playing at Aurelia tonight?"]) {
    await say("Buy 2 door passes at Aurelia tonight");
    assert.equal((await say(words)).handled, false, words);
  }
  await say("Buy 2 door passes at Aurelia tonight");
  assert.equal((await say("yes", {nowMs: NOW + door.DRAFT_MS + 1})).handled, false);
  assert.equal(sent.length, 0);
});

test("a club that is not selling is said at once; without a thread a full order goes straight to the link", async () => {
  const closed = chat({venueInfo: async () => ({name: "Aurelia", priceCents: 0})});
  assert.match((await closed.say("Buy a door pass at Aurelia")).reply, /not selling/);
  const bare = chat({remember: false});
  assert.equal((await bare.say("Buy 2 door passes at Aurelia tonight")).results[0].href, "https://pay");
});

test("natural dates and wording", () => {
  const night = words => door.parseDoorNight(words, NOW);
  assert.equal(night("tonight"), "2026-12-25");
  assert.equal(night("tomorrow"), "2026-12-26");
  assert.equal(night("Saturday"), "2026-12-26");
  assert.equal(night("next friday"), "2026-12-25");
  assert.equal(night("Dec 31"), "2026-12-31");
  assert.equal(night("31st of December"), "2026-12-31");
  assert.equal(night("Jan 2"), "2027-01-02");
  assert.equal(night("12/31"), "2026-12-31");
  assert.equal(night("Feb 30"), "");
  assert.equal(night("4"), "");
  assert.ok(door.isDoorPassAsk("I would like 4 VIP door passes at Aurelia"));
  assert.ok(door.isDoorPassAsk("4 door passes please"));
  assert.ok(!door.isDoorPassAsk("How do I get my door pass QR?"));
  assert.ok(!door.isDoorPassAsk("I need to see my door pass"));
  assert.ok(!door.isDoorPassAsk("book a VIP table"));
  assert.equal(door.quantityOf("get me three door passes"), 3);
  assert.equal(door.quantityOf("40 door passes"), 10);
});

test("an unfinished order is exported and erased with the patron's BOT DEE data", async () => {
  const {exportBotDee, eraseBotDee} = require("./botdee-privacy");
  const writes = [];
  const thread = {exists: true, data: () => ({headlessDoorDraft: {clubLocationId: "c", night: "2026-12-26", quantity: 4, updatedAtMs: 1}})};
  const none = {exists: false, docs: []};
  const db = {collection: name => ({
    doc: () => ({get: async () => (name === "botDeeThreads" ? thread : none), set: async row => writes.push([name, Object.keys(row)]), delete: async () => {}}),
    where: () => ({get: async () => none})
  })};
  assert.equal((await exportBotDee(db, "u")).doorPassOrderDraft.quantity, 4);
  assert.equal((await eraseBotDee(db, "u")).doorPassDraftDeleted, 1);
  assert.deepEqual(writes, [["botDeeThreads", ["headlessDoorDraft"]]]);
});
