"use strict";

/* The provider form from private link to live page, with Firestore, Gemini, email and Storage replaced by small fakes. */
const test = require("node:test");
const assert = require("node:assert/strict");
const {createService, imageType} = require("./page-update-service");
const {ensureEntitySlug} = require("./entity-page-store");

const NOW = Date.parse("2026-12-26T12:00:00Z");
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60)]).toString("base64");

function fakeDb() {
  const docs = new Map();
  const apply = (old, data) => {
    const out = structuredClone(old || {});
    for (const [path, value] of Object.entries(data)) {
      const keys = path.split(".");
      const last = keys.pop();
      keys.reduce((at, key) => (at[key] = at[key] && typeof at[key] === "object" ? at[key] : {}), out)[last] = value;
    }
    return out;
  };
  const write = {
    set: (path, data) => docs.set(path, structuredClone(data)),
    update: (path, data) => { assert.ok(docs.has(path), `update of a missing document: ${path}`); docs.set(path, apply(docs.get(path), data)); }
  };
  const snap = path => ({id: path.split("/")[1], ref: ref(path), exists: docs.has(path), data: () => (docs.has(path) ? structuredClone(docs.get(path)) : undefined)});
  const ref = path => ({
    path, id: path.split("/")[1], get: async () => snap(path), set: async data => write.set(path, data), update: async data => write.update(path, data), delete: async () => docs.delete(path)
  });
  const tests = {"==": (a, b) => a === b, ">=": (a, b) => a >= b, "<=": (a, b) => a <= b, "array-contains": (a, b) => Array.isArray(a) && a.includes(b)};
  const query = (name, filters = []) => ({
    doc: id => ref(`${name}/${id}`),
    where: (field, op, value) => query(name, [...filters, row => tests[op](row[field], value)]),
    limit: () => query(name, filters),
    get: async () => ({docs: [...docs.keys()].filter(path => path.startsWith(`${name}/`) && filters.every(keep => keep(docs.get(path)))).map(snap)})
  });
  return {
    docs, rows: name => [...docs].filter(([path]) => path.startsWith(`${name}/`)).map(([, row]) => row),
    collection: name => query(name),
    runTransaction: async fn => {
      const writes = [];
      const out = await fn({
        get: async target => { assert.equal(writes.length, 0, "Firestore needs every read before the first write"); return target.get(); },
        set: (target, data) => writes.push(() => write.set(target.path, data)),
        update: (target, data) => writes.push(() => write.update(target.path, data))
      });
      writes.forEach(done => done());
      return out;
    }
  };
}

const CLUB = {
  locationName: "Le Phare", city: "Paris", country: "France", officialWebsite: "https://www.lephare.fr", email: "info@lephare.fr", telephone: "+33 1 42 00 00 00",
  genres: ["House", "Italo"], description: "Old words", status: "active", timeZone: "Europe/Paris"
};

async function setup({clubs = {phare: CLUB}, ask} = {}) {
  const db = fakeDb();
  const mails = [];
  const stored = new Map();
  const world = {failMail: false};
  let clock = NOW;
  const service = createService({
    db, now: () => clock, siteOrigin: () => "https://site.test", pageOrigin: () => "https://entity.test",
    ask: ask || (async prompt => ({items: JSON.parse(prompt.split("\n").at(-1)).items.map(item => ({id: item.id, english: `EN ${item.text}`}))})),
    mail: async message => {
      if (world.failMail) throw new Error("401");
      mails.push(message);
      await world.whileSending?.();
    },
    files: {
      save: async (path, buffer) => { stored.set(path, buffer); return `https://files.test/${path}`; },
      copy: async (from, to) => { assert.ok(stored.has(from)); stored.set(to, stored.get(from)); return `https://files.test/${to}`; },
      remove: async path => { stored.delete(path); },
      removeAll: async prefix => { [...stored.keys()].filter(path => path.startsWith(prefix)).forEach(path => stored.delete(path)); },
      foldersOlderThan: async prefix => [...new Set([...stored.keys()].filter(path => path.startsWith(prefix)).map(path => path.split("/")[1]))]
    }
  });
  for (const [id, club] of Object.entries(clubs)) {
    db.docs.set(`clubLocations/${id}`, structuredClone(club));
    await ensureEntitySlug(db, {type: "venue", id, name: club.locationName, city: club.city, country: club.country});
  }
  return Object.assign(world, {db, mails, stored, ...service, later: ms => { clock += ms; }});
}

const contact = {name: "Ana", role: "Manager", email: "ana@lephare.fr", phone: {country: "FR", number: "01 42 00 00 01"}};
const refused = (promise, message) => assert.rejects(promise, error => { assert.equal(error.message, message); return true; });

async function sent(world, {values = {}, ...more} = {}, open = {page: "le-phare"}) {
  const {token} = await world.form.start(open);
  const got = await world.form.get({token, lang: "en"});
  await world.form.submit({token, form: got.form, values: {...got.answers, ...values}, lang: "en", contact, allowed: true, ...more});
  const {rows} = await world.admin.list();
  return {token, row: rows.at(-1)};
}

test("the form opens with what is live, and sending it unchanged asks for no change", async () => {
  const world = await setup();
  const {token} = await world.form.start({page: "le-phare"});
  const got = await world.form.get({token, lang: "fr"});
  assert.equal(got.answers.name, "Le Phare");
  assert.deepEqual(got.answers.phone, {country: "FR", number: "01 42 00 00 00"});
  assert.equal(got.words.City, "Ville");
  assert.equal(got.proof.domain, "lephare.fr");
  await world.form.submit({token, values: got.answers, lang: "en", contact, allowed: true});
  assert.deepEqual((await world.admin.list()).rows[0].changes, []);
  await refused(world.form.submit({token, values: got.answers, contact, allowed: true}), "Thank you, we have it");
});

test("nothing goes live before Master Admin ticks it, and only what is ticked does", async () => {
  const world = await setup();
  const {row} = await sent(world, {values: {about: "Un club", dressCode: "Chic", genres: ["Techno"]}, lang: "fr", english: {about: {english: "A club", how: "gemini"}}});
  assert.equal(world.db.docs.get("clubLocations/phare").description, "Old words");
  const result = await world.admin.decide({id: row.id, approve: true, fields: ["about", "genres"]}, "admin1");
  const live = world.db.docs.get("clubLocations/phare");
  assert.equal(live.description, "A club");
  assert.deepEqual(live.pageText.about, {lang: "fr", text: "Un club"});
  assert.deepEqual(live.genres, ["Techno", "Italo"], "a style the form does not list is kept");
  assert.equal(live.pageDetails, undefined, "the dress code was not ticked");
  assert.ok(live.ownerConfirmedFields.includes("description"));
  assert.equal(result.page, "https://entity.test/le-phare");
  assert.match(world.mails[0].text, /https:\/\/entity\.test\/le-phare/);
  await refused(world.admin.decide({id: row.id, approve: true, fields: ["about"]}), "This update was already decided.");
});

test("a value that changed on the live page in the meantime is not overwritten", async () => {
  const world = await setup();
  const {row} = await sent(world, {values: {about: "New words", dressCode: "Chic"}});
  world.db.docs.get("clubLocations/phare").description = "Changed by an admin";
  const result = await world.admin.decide({id: row.id, approve: true, fields: ["about", "dressCode"]});
  assert.deepEqual(result.stale, ["about"]);
  assert.equal(world.db.docs.get("clubLocations/phare").description, "Changed by an admin");
  assert.equal(world.db.docs.get("clubLocations/phare").pageDetails.dressCode, "Chic");
});

test("a code goes only to the domain on the live page, and five wrong tries lock it", async () => {
  const world = await setup();
  const {token} = await world.form.start({page: "le-phare"});
  await refused(world.form.sendCode({token, email: "me@other.fr"}), "Use an address at {domain}.");
  assert.equal(world.mails.length, 0);
  await world.form.sendCode({token, email: "ana@lephare.fr", lang: "fr"});
  const code = /\d{6}/.exec(world.mails[0].text)[0];
  const wrong = code === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i += 1) await refused(world.form.verifyCode({token, code: wrong}), "That code is not right.");
  await refused(world.form.verifyCode({token, code}), "That code no longer works. Ask for a new one.");
  await world.form.sendCode({token, email: "ana@lephare.fr"});
  await world.form.verifyCode({token, code: /\d{6}/.exec(world.mails[1].text)[0]});
  const got = await world.form.get({token});
  assert.equal(got.proof.emailConfirmed, true);
  await world.form.submit({token, values: got.answers, contact, allowed: true});
  assert.equal((await world.admin.list()).rows[0].proof.method, "domainEmail");
});

test("mistakes come back field by field and nothing is stored", async () => {
  const world = await setup();
  const {token} = await world.form.start({page: "le-phare"});
  await assert.rejects(world.form.submit({
    token, values: {name: "", website: "lephare", phone: {country: "FR", number: "1 99 00"}, hours: {fri: {open: "25:00", close: "05:00"}}}, contact: {}, events: [{name: "Late", date: "2026-02-31"}]
  }), error => {
    assert.deepEqual(Object.keys(error.details.errors).sort(), ["allowed", "contact.email", "contact.name", "event.0.date", "hours", "name", "phone", "website"]);
    return true;
  });
  assert.equal(world.db.rows("pageUpdates").length, 0);
});

test("Gemini's English is refused when a price changed, and the number of calls is limited", async () => {
  const world = await setup({ask: async () => ({items: [{id: "about", english: "Entry 25 euros"}, {id: "dressCode", english: "Smart"}]})});
  const {token} = await world.form.start({page: "le-phare"});
  const items = [{id: "about", mode: "translate", text: "Entrée 20 euros"}, {id: "dressCode", mode: "translate", text: "Chic"}];
  assert.deepEqual((await world.form.checkEnglish({token, lang: "fr", items})).items, [{id: "about", english: "", ok: false}, {id: "dressCode", english: "Smart", ok: true}]);
  for (let i = 0; i < 14; i += 1) await world.form.checkEnglish({token, lang: "fr", items});
  assert.ok((await world.form.checkEnglish({token, lang: "fr", items})).items.every(item => !item.ok));
});

test("approved events reach the venue's page, and an event FloqR knew keeps its other details", async () => {
  const world = await setup();
  world.db.docs.set("events/new-year-paris-2026-12-31", {eventName: "New Year", artists: ["DJ Lune"], artistsOrDjs: ["DJ Lune"], ticketUrl: "https://t.test/1"});
  const {row} = await sent(world, {events: [{name: "New Year", date: "2026-12-31", time: "22:00", about: "Party"}, {name: "Not this one", date: "2027-01-02"}]});
  await world.admin.decide({id: row.id, approve: true, events: [0]});
  const event = world.db.docs.get("events/new-year-paris-2026-12-31");
  assert.equal(event.locationId, "phare");
  assert.equal(event.eventStartIso, "2026-12-31T21:00:00.000Z");
  assert.deepEqual(event.artists, ["DJ Lune"]);
  assert.equal(event.ticketUrl, "https://t.test/1");
  assert.deepEqual(event.entityKeys, ["venue_phare"]);
  assert.equal(world.db.rows("events").length, 1);
});

test("a DJ's date is public only after the DJ confirmed it and only where the club shares it", async () => {
  const world = await setup();
  const djs = {rows: [{name: "Nova", kind: "Resident", plays: "Every week", day: "fri", from: "23:00", until: "02:00"}, {name: "Sol", kind: "Guest", plays: "One date", date: "2027-01-08"}], share: ["On the DJ's page"]};
  const {row} = await sent(world, {djs, values: {dressCode: "Chic"}});
  await world.admin.decide({id: row.id, approve: true, fields: ["dressCode"], djs: [0]});
  const live = () => world.db.docs.get("clubLocations/phare");
  assert.deepEqual(live().djSchedule.rows.map(dj => dj.name), ["Nova"]);
  assert.deepEqual(live().djScheduleKeys, ["nova"]);
  const feed = require("./club-public-feed-core");
  assert.deepEqual(feed.djsView(live(), NOW), [], "not shared on the club's own website");
  assert.deepEqual(feed.djsView({djSchedule: {...live().djSchedule, share: ["On our own website"]}}, NOW).map(dj => [dj.name, dj.role]), [["Nova", "Fri · 23:00–02:00"]]);
  await world.admin.confirmDjs({id: row.id, djs: [0, 1]});
  assert.deepEqual(live().djScheduleKeys, ["nova", "sol"]);

  const quiet = await setup();
  const second = await sent(quiet, {djs: {...djs, share: []}});
  await quiet.admin.decide({id: second.row.id, approve: true, djs: [0, 1]});
  assert.equal(quiet.db.docs.get("clubLocations/phare").djSchedule, null);
});

test("photos are private uploads until approved, then copied, and the uploads are removed", async () => {
  const world = await setup();
  const {token} = await world.form.start({page: "le-phare"});
  await refused(world.form.uploadPhoto({token, kind: "photo", data: Buffer.from("<svg onload=x>").toString("base64")}), "This picture could not be added. Use a JPG or PNG photo.");
  const logo = await world.form.uploadPhoto({token, kind: "logo", data: JPG});
  const photo = await world.form.uploadPhoto({token, kind: "photo", data: JPG});
  await world.form.submit({token, values: {name: "Le Phare"}, contact, allowed: true});
  const {rows: [row]} = await world.admin.list();
  await world.admin.decide({id: row.id, approve: true, photos: [logo.id, photo.id]});
  const live = world.db.docs.get("clubLocations/phare");
  assert.match(live.logoUrl, /entity-media\/venue\/phare\//);
  assert.equal(live.publicGallery.length, 1);
  assert.ok([...world.stored.keys()].every(path => path.startsWith("entity-media/")));
  assert.equal(imageType(Buffer.from("GIF89a")), null);
});

test("a new DJ gets a page only when Master Admin creates it, and hidden dates stay off the site", async () => {
  const world = await setup();
  const values = {name: "Nova", city: "Paris", country: "FR", genres: ["Techno"]};
  const {row} = await sent(world, {values, events: [{name: "Night", date: "2027-01-08", venue: "Le Phare", city: "Paris"}]}, {form: "dj", name: "Nova", city: "Paris"});
  const tick = {id: row.id, approve: true, fields: row.changes.map(change => change.field), events: [0]};
  await refused(world.admin.decide(tick), "Choose an existing page, or create a new one.");
  const result = await world.admin.decide({...tick, createNew: true});
  assert.equal(result.page, "https://entity.test/nova");
  assert.equal(result.datesHidden, true);
  assert.equal(world.db.rows("events").length, 0);
  assert.equal(world.db.rows("entityProfiles")[0].type, "dj");

  await world.admin.confirmInstagram({id: row.id});
  const next = await sent(world, {values: {shareDates: ["On my FloqR page"]}, events: [{name: "Night", date: "2027-01-08", venue: "Le Phare", city: "Paris"}]}, {page: "nova"});
  await world.admin.decide({id: next.row.id, approve: true, fields: ["shareDates"], events: [0]});
  const [event] = world.db.rows("events");
  assert.equal(event.locationId, "", "the club's page was not ticked");
  assert.deepEqual(event.artists, ["Nova"]);
  await world.admin.removePage({id: next.row.id, reason: "The DJ asked for it"});
  assert.equal(world.db.rows("entityProfiles").length + world.db.rows("entityPageTargets").filter(page => page.type === "dj").length, 0);
});

test("a venue that is not on FloqR yet must be matched by hand", async () => {
  const world = await setup();
  const {row} = await sent(world, {values: {dressCode: "Chic"}}, {form: "nightclub", name: "Phare Paris"});
  assert.equal(row.targetId, "");
  await assert.rejects(world.admin.decide({id: row.id, approve: true, fields: ["dressCode"], createNew: true}), /Choose the venue/);
  assert.deepEqual((await world.admin.findPages({type: "venue", query: "phare"})).rows.map(found => found.id), ["phare"]);
  await world.admin.decide({id: row.id, approve: true, fields: ["dressCode"], targetId: "phare"});
  assert.equal(world.db.docs.get("clubLocations/phare").pageDetails.dressCode, "Chic");
});

test("first messages: FloqR sends nothing itself, and nobody is written to after a no", async () => {
  const world = await setup();
  const target = (await world.admin.targets({type: "venue"})).rows[0];
  assert.equal(target.channels.email.ok, true);
  await refused(world.admin.message({...target, channel: "email"}), "Fill in who the messages come from first.");
  await world.admin.saveSettings({sender: "Sam", postalAddress: "1 Test Street"});
  const written = await world.admin.message({...target, channel: "email"});
  assert.match(written.body, /https:\/\/site\.test\/privacy\.html/);
  assert.equal(world.mails.length, 0);
  assert.equal(world.admin.sendEmail, undefined, "a first email never goes through SendGrid");
  await world.admin.mark({...target, status: "declined"});
  await refused(world.admin.message({...target, channel: "email"}), "optedOut");
  await refused(world.admin.mark({...target, status: "contacted"}), "optedOut");
  const [kept] = world.db.rows("providerContacts");
  assert.deepEqual(Object.keys(kept).sort(), ["expireAt", "name", "status", "targetId", "type", "updatedAt"]);
});

const stopToken = message => /#stop=([\w-]+)/.exec(message.body)[1];

test("first emails are sent from the FloqMedia address until another one is saved", async () => {
  const world = await setup();
  assert.equal((await world.admin.settings()).sendFrom, "info@floqmedia.com");
  await refused(world.admin.saveSettings({sender: "Sam", postalAddress: "1 Test Street", sendFrom: "not an address"}), "Check the email address.");
  await world.admin.saveSettings({sender: "Sam", postalAddress: "1 Test Street", sendFrom: "Hello@site.test"});
  assert.equal((await world.admin.settings()).sendFrom, "hello@site.test");
});

test("a first email is written until it is marked as sent, then never again", async () => {
  const world = await setup();
  await world.admin.saveSettings({sender: "Sam", postalAddress: "1 Test Street"});
  const [target] = (await world.admin.targets({type: "venue"})).rows;
  const first = await world.admin.message({...target, channel: "email"});
  assert.equal((await world.admin.targets({type: "venue"})).rows[0].status, "", "written is not the same as contacted");
  await world.admin.message({...target, channel: "email"});
  const token = /#t=([\w-]+)/.exec(first.body)[1];
  assert.deepEqual((await world.form.get({token})).proof, {official: true}, "written for the address on the live page");
  await world.admin.mark({...target, status: "contacted", channel: "email"});
  const again = () => refused(world.admin.message({...target, channel: "email"}), "alreadyEmailed");
  await again();
  await world.admin.mark({...target, status: "agreed", channel: "call"});
  await again();
  await world.form.stop({token: stopToken(first)});
  const [kept] = world.db.rows("providerContacts");
  assert.equal(kept.status, "declined");
  assert.equal(kept.email, undefined);
});

test("the stop link works even when nobody marked the email as sent, also after writing it twice", async () => {
  for (const chosen of [0, 1]) {
    const world = await setup();
    await world.admin.saveSettings({sender: "Sam", postalAddress: "1 Test Street"});
    const [target] = (await world.admin.targets({type: "venue"})).rows;
    const written = [await world.admin.message({...target, channel: "email"}), await world.admin.message({...target, channel: "email"})];
    await world.form.stop({token: stopToken(written[chosen])});
    assert.equal(world.db.rows("providerContacts")[0].status, "declined");
  }
});

test("a contact who agreed on the phone stays agreed after the first email", async () => {
  const world = await setup();
  await world.admin.saveSettings({sender: "Sam", postalAddress: "1 Test Street"});
  const [target] = (await world.admin.targets({type: "venue"})).rows;
  await world.admin.mark({...target, status: "agreed", channel: "call"});
  const written = await world.admin.message({...target, channel: "email"});
  assert.equal((await world.admin.mark({...target, status: "contacted", channel: "email"})).status, "agreed");
  const [kept] = world.db.rows("providerContacts");
  assert.deepEqual([kept.status, kept.agreedVia], ["agreed", "call"]);
  await refused(world.admin.message({...target, channel: "email"}), "alreadyEmailed");
  await world.form.stop({token: stopToken(written)});
  assert.equal(world.db.rows("providerContacts")[0].status, "declined");
});

test("the consent to be contacted starts with the approval and ends with the link in the email", async () => {
  const world = await setup();
  const {row} = await sent(world, {values: {dressCode: "Chic"}, mayContact: true});
  assert.equal(world.db.rows("providerContacts").length, 0);
  await world.admin.decide({id: row.id, approve: true, fields: ["dressCode"]});
  assert.equal(world.db.rows("providerContacts")[0].status, "agreed");
  const token = /#stop=([\w-]+)/.exec(world.mails.at(-1).text)[1];
  await world.form.stop({token});
  const [kept] = world.db.rows("providerContacts");
  assert.equal(kept.status, "declined");
  assert.equal(kept.email, undefined);
});

test("a rejected update changes nothing, needs a reason and tells the sender", async () => {
  const world = await setup();
  const {row} = await sent(world, {values: {about: "New words"}, mayContact: true, lang: "fr"});
  await assert.rejects(world.admin.decide({id: row.id, approve: false}), /Write why/);
  await world.admin.decide({id: row.id, approve: false, reason: "Not the real club"});
  assert.equal(world.db.docs.get("clubLocations/phare").description, "Old words");
  assert.equal(world.db.rows("providerContacts").length, 0);
  assert.match(world.mails[0].subject, /Nous n’avons pas pu/);
});

test("links end after 30 days, forms opened per hour are limited, and forgotten photos are removed", async () => {
  const world = await setup();
  const {token} = await world.form.start({page: "le-phare"});
  await world.form.uploadPhoto({token, kind: "photo", data: JPG});
  for (let i = 0; i < 39; i += 1) await world.form.start({page: "le-phare"});
  await refused(world.form.start({page: "le-phare"}), "Too many tries. Please come back in an hour.");
  world.later(31 * 86400000);
  await assert.rejects(world.form.get({token}), /not valid or has expired/);
  assert.deepEqual(await world.cleanup(), {removed: 1});
  assert.equal(world.stored.size, 0);
});
