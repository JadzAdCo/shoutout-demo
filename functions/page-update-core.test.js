"use strict";

/* Page updates from commercial entities: proof, codes, and approval before anything goes live. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const core = require("./page-update-core");
const {protectLiveClub} = require("./discovery-auto-approve");

test("only a mailbox at the entity's own website proves anything", () => {
  assert.equal(core.emailProvesEntity("info@omnia.example", "https://www.omnia.example/menu"), true);
  assert.equal(core.emailProvesEntity("bookings@mail.omnia.example", "omnia.example"), true);
  for (const [email, site] of [
    ["info@notomnia.example", "https://omnia.example"],
    ["info@omnia.example.evil.example", "https://omnia.example"],
    ["me@gmail.com", "https://gmail.com"],
    ["me@google.com", "https://maps.google.com/?cid=1"],
    ["me@google.fr", "https://www.google.fr/maps"],
    ["me@omnia.wixsite.com", "https://omnia.wixsite.com"],
    ["a@b@omnia.example", "https://omnia.example"],
    ["info@omnia.example", ""]
  ]) assert.equal(core.emailProvesEntity(email, site), false, `${email} ${site}`);
});

test("a code works once per address and page, for 15 minutes and 5 tries", () => {
  const who = {email: "info@omnia.example", type: "venue", targetId: "a"};
  const {code, record} = core.newCode(who, 0);
  assert.match(code, /^\d{6}$/);
  assert.deepEqual(Object.keys(record), ["salt", "hash", "tries", "expireAt"], "the code itself is not stored");
  assert.equal(core.checkCode(record, {...who, code}, 1), "ok");
  assert.equal(core.checkCode(record, {...who, email: "INFO@omnia.example ", code}, 1), "ok");
  assert.equal(core.checkCode(record, {...who, targetId: "b", code}, 1), "wrong");
  assert.equal(core.checkCode(record, {...who, email: "x@omnia.example", code}, 1), "wrong");
  assert.equal(core.checkCode({...record, tries: 5}, {...who, code}, 1), "locked");
  assert.equal(core.checkCode(record, {...who, code}, 15 * 60000), "expired");
  assert.equal(core.checkCode(null, {...who, code}), "expired");
});

test("the private link is stored only as a hash and lasts 30 days", () => {
  const {token, id, record} = core.newLink({type: "venue", targetId: "a"}, 0);
  assert.equal(id, core.sha(token));
  assert.ok(!JSON.stringify(record).includes(token));
  assert.equal(record.expireAt.getTime(), 30 * 86400000);
  assert.equal(record.sentToOfficialContact, false);
});

test("proof falls back to Master Admin", () => {
  assert.equal(core.proofOf({link: {sentToOfficialContact: true}}).method, "officialLink");
  assert.equal(core.proofOf({codeEmail: "info@omnia.example", liveWebsite: "https://omnia.example"}).method, "domainEmail");
  assert.deepEqual(core.proofOf({link: {}, codeEmail: "me@gmail.com", liveWebsite: "https://omnia.example"}), {method: "manual", verified: false});
});

test("Master Admin sees real changes only, and fields outside the form are ignored", () => {
  const live = {name: "Omnia", hours: "", genres: ["House"], adminUids: ["x"]};
  const sent = {name: "Omnia", hours: "22-05", genres: ["House"], city: "", adminUids: ["me"]};
  assert.deepEqual(core.changesOf(live, sent, ["name", "hours", "genres", "city"]), [{field: "hours", before: "", after: "22-05"}]);
});

test("approving some fields writes only those, and never over a newer live value", () => {
  const changes = [{field: "hours", before: "", after: "22-05"}, {field: "phone", before: "1", after: "2"}, {field: "name", before: "A", after: "B"}];
  const out = core.applyApproval({live: {hours: "", phone: "3", name: "A", ownerConfirmedFields: ["city"]}, changes, approved: ["hours", "phone"]});
  assert.deepEqual(out, {patch: {hours: "22-05", ownerConfirmedFields: ["city", "hours"]}, stale: ["phone"]});
  assert.deepEqual(core.applyApproval({live: {}, changes, approved: []}), {patch: {}, stale: []});
});

test("a later crawl keeps what the owner confirmed (server and Master Admin import)", () => {
  const live = {hours: "22-05", dressCode: "", genres: ["House"], ownerConfirmedFields: ["genres", "dressCode"]};
  const crawl = {hours: "x", dressCode: "Smart", genres: ["Techno"], promoters: ["Elrow"], ownerConfirmedFields: []};
  const source = fs.readFileSync(path.join(__dirname, "../ai-discovery-service.js"), "utf8");
  const block = source.slice(source.indexOf("const LIVE_CLUB_PROTECTED_FIELDS"), source.indexOf("/** Live club for a queue row"));
  const browserRule = new Function(`${block}; return protectLiveClub;`)();
  for (const rule of [protectLiveClub, browserRule]) assert.deepEqual(rule(crawl, live), {promoters: ["Elrow"]});
});

test("proposals are deleted after a set time", () => {
  assert.equal(core.keepUntil("rejected", 0).getTime(), 90 * 86400000);
  assert.equal(core.keepUntil("approved", 0).getTime(), 730 * 86400000);
});
