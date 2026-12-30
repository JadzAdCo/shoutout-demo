"use strict";

/* First messages to providers: written by FloqR, and only where the rules allow writing first. */
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./first-contact-core");

const venue = {
  type: "venue", name: "Omnia", country: "United States", email: "info@omnia.example", instagram: "@omnia",
  phone: "+1 202 555 0100", sourceUrl: "https://www.omnia.example/contact"
};
const ADDRESS = "FloqR, 1 Example Street, Example City";
const ask = over => ({contact: venue, sender: "Sam", formUrl: "https://example.com/f?u=1", stopUrl: "https://example.com/f?stop=1", privacyUrl: "https://example.com/privacy", postalAddress: ADDRESS, ...over});

test("only checked countries are written to first; the rest get a call", () => {
  const ways = (country, postalAddress = ADDRESS) => core.channelsFor({contact: {...venue, country}, postalAddress});
  assert.deepEqual(Object.values(ways("USA")).map(w => w.ok), [true, true, true]);
  assert.equal(ways("France", "").email.ok, true);
  assert.equal(ways("U.S.", "").email.reason, "noPostalAddress");
  for (const country of ["Spain", "Italy", "Greece", "United Kingdom", ""]) {
    assert.equal(ways(country).email.reason, "callFirst", country);
    assert.equal(ways(country).instagram.reason, "callFirst", country);
    assert.equal(ways(country).call.ok, true, country);
  }
});

test("someone who said no is never offered again, on any channel", () => {
  const ways = core.channelsFor({contact: venue, postalAddress: ADDRESS, optedOut: true});
  assert.ok(Object.values(ways).every(way => !way.ok && way.reason === "optedOut"));
  assert.throws(() => core.firstMessage(ask({channel: "email", optedOut: true})), /optedOut/);
});

test("an email carries the link, its source, the ad notice, a way to say no and the postal address", () => {
  const mail = core.firstMessage(ask({channel: "email"}));
  for (const part of ["https://example.com/f?u=1", "https://example.com/f?stop=1", "https://example.com/privacy", "omnia.example", "business message", "reply \"no\"", ADDRESS, "Sam"]) {
    assert.ok(mail.body.includes(part), part);
  }
  assert.throws(() => core.firstMessage(ask({channel: "email", stopUrl: ""})), /stop link/);
  assert.throws(() => core.firstMessage(ask({channel: "email", privacyUrl: ""})), /privacy policy/);
});

test("the email opens filled in, in Outlook or the mail app, with every link intact", () => {
  const mail = core.firstMessage(ask({channel: "email", formUrl: "https://example.com/f#t=a&b"}));
  const outlook = new URL(mail.outlookUrl);
  assert.equal(outlook.origin, "https://outlook.office.com");
  assert.doesNotMatch(mail.outlookUrl, /[+\s]/, "Outlook shows a plus sign as a plus sign");
  const app = new URL(mail.openUrl);
  assert.equal(decodeURIComponent(app.pathname), venue.email);
  for (const [params, subject] of [[outlook.searchParams, "subject"], [app.searchParams, "subject"]]) {
    assert.equal(params.get(subject), mail.subject);
    assert.equal(params.get("body").replace(/\r\n/g, "\n"), mail.body);
  }
  assert.equal(outlook.searchParams.get("to"), venue.email);
  assert.deepEqual([...app.searchParams.keys()], ["subject", "body"]);
});

test("an email without a known source is not offered", () => {
  assert.equal(core.channelsFor({contact: {...venue, sourceUrl: ""}, postalAddress: ADDRESS}).email.reason, "noSource");
});

test("a record can't add headers or recipients to the email", () => {
  const mail = core.firstMessage(ask({channel: "email", contact: {...venue, name: "Omnia\r\nBcc: x@example.com&cc=y@example.com"}}));
  assert.ok(!/[\r\n]/.test(mail.subject));
  assert.deepEqual([...new URL(mail.openUrl).searchParams.keys()], ["subject", "body"]);
  assert.equal(core.channelsFor({contact: {...venue, email: "a@b.example?bcc=c@d.example"}, postalAddress: ADDRESS}).email.ok, false);
});

test("every provider type has its own message in both languages, with nothing left unfilled", () => {
  for (const country of ["USA", "France"]) {
    const bodies = core.TYPES.map(type => core.firstMessage(ask({channel: "instagram", contact: {...venue, type, country}})).body);
    assert.equal(new Set(bodies).size, core.TYPES.length);
    bodies.forEach(body => assert.doesNotMatch(body, /[{}]|undefined/));
  }
  assert.match(core.firstMessage(ask({channel: "instagram", contact: {...venue, country: "France"}})).body, /^Bonjour/);
});

test("a call gives talking points and dials the number", () => {
  const call = core.firstMessage(ask({channel: "call", contact: {...venue, country: "Spain"}}));
  assert.equal(call.openUrl, "tel:+12025550100");
  assert.match(call.body, /Sam from FloqR/);
});
