"use strict";

/* https://entity.floqr.app/{entityname}: unique names, old links, and a page that is safe to serve. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const core = require("./entity-page-core");
const {ensureEntitySlug, resolveEntity} = require("./entity-page-store");

function fakeDb() {
  const docs = new Map();
  const snap = p => ({id: p.split("/")[1], ref: ref(p), exists: docs.has(p), data: () => docs.get(p)});
  const ref = p => ({path: p, get: async () => snap(p)});
  const query = (name, filters = []) => ({
    doc: id => ref(`${name}/${id}`),
    where: (field, _op, value) => query(name, [...filters, [field, value]]),
    limit: () => query(name, filters),
    run: () => ({docs: [...docs.keys()].filter(p => p.startsWith(`${name}/`) && filters.every(([f, v]) => docs.get(p)[f] === v)).map(snap)})
  });
  return {
    docs,
    collection: name => query(name),
    runTransaction: async fn => {
      const writes = [];
      const out = await fn({
        get: async target => {
          assert.equal(writes.length, 0, "Firestore needs every read before the first write");
          return target.run ? target.run() : target.get();
        },
        set: (r, data) => writes.push(() => docs.set(r.path, data)),
        update: (r, data) => writes.push(() => docs.set(r.path, {...docs.get(r.path), ...data}))
      });
      writes.forEach(write => write());
      return out;
    }
  };
}

const venue = (id, name, city = "Paris", country = "France") => ({type: "venue", id, name, city, country});

test("names become readable addresses", () => {
  assert.equal(core.slugify("L'Arc Paris"), "larc-paris");
  assert.equal(core.slugify("Café & Straße Łódź"), "cafe-and-strasse-lodz");
  assert.equal(core.slugify("Клуб Мир"), "klub-mir");
  assert.equal(core.slugify("Ακρόπολη"), "akropoli");
  assert.equal(core.slugify("夜店"), "");
  assert.ok(core.slugify("x".repeat(200)).length <= 60);
});

test("two venues with one name get different addresses, and FloqR's own words are never given out", async () => {
  const db = fakeDb();
  assert.equal(await ensureEntitySlug(db, venue("a", "Omnia")), "omnia");
  assert.equal(await ensureEntitySlug(db, venue("b", "OMNIA", "Las Vegas")), "omnia-las-vegas");
  assert.equal(await ensureEntitySlug(db, venue("c", "Omnia", "Las Vegas", "USA")), "omnia-las-vegas-usa");
  assert.equal(await ensureEntitySlug(db, venue("d", "Omnia", "Las Vegas", "USA")), "omnia-las-vegas-2");
  assert.equal(await ensureEntitySlug(db, venue("e", "Admin")), "admin-paris");
  assert.equal(await ensureEntitySlug(db, venue("f", "夜店")), "");
  assert.equal(await ensureEntitySlug(db, venue("a", "Omnia", "Nice")), "omnia", "a city edit keeps the address");
  await assert.rejects(ensureEntitySlug(db, {type: "patron", id: "p", name: "Someone"}));
});

test("a renamed venue keeps its old address, and nobody else can take it", async () => {
  const db = fakeDb();
  await ensureEntitySlug(db, venue("a", "Omnia"));
  assert.equal(await ensureEntitySlug(db, venue("a", "Zenith")), "zenith");
  assert.deepEqual(await resolveEntity(db, "omnia"), {slug: "zenith", type: "venue", targetId: "a", redirect: true});
  assert.equal((await resolveEntity(db, "zenith")).redirect, false);
  assert.equal(await ensureEntitySlug(db, venue("b", "Omnia")), "omnia-paris");
  assert.equal(await ensureEntitySlug(db, venue("a", "Omnia")), "omnia", "renamed back");
  assert.deepEqual(await resolveEntity(db, "zenith"), {slug: "omnia", type: "venue", targetId: "a", redirect: true});
});

test("a third name moves every older address along", async () => {
  const db = fakeDb();
  for (const name of ["One", "Two club", "Three"]) await ensureEntitySlug(db, venue("a", name));
  assert.equal((await resolveEntity(db, "one")).slug, "three");
  assert.equal((await resolveEntity(db, "two-club")).slug, "three");
});

test("a club id and capital letters reach the page; anything else is missing", async () => {
  const db = fakeDb();
  await ensureEntitySlug(db, venue("bounce_Marseille", "Bounce Club"));
  assert.equal((await resolveEntity(db, "bounce_Marseille")).slug, "bounce-club");
  assert.equal((await resolveEntity(db, "Bounce-Club")).redirect, true);
  for (const bad of ["", "../x", "a/b", "nope", "<script>"]) assert.equal(await resolveEntity(db, bad), null);
});

test("deleted, hidden and unnamed venues have no page", () => {
  assert.equal(core.venueIsPublic({locationName: "Omnia"}), true);
  for (const off of [{status: "deleted"}, {retired: true}, {locationId: "temp-democlub-2"}, {publicVisible: false}, {publicProfileEnabled: false}, {offboarded: true}, {active: false}, {locationName: ""}]) {
    assert.equal(core.venueIsPublic({locationName: "Omnia", ...off}), false, JSON.stringify(off));
  }
  assert.equal(core.venueIsPublic(null), false);
});

test("the page escapes the record, drops unsafe links and shows only coming events", () => {
  const html = core.renderEntityPage({
    live: {
      locationName: "<script>alert(1)</script>", description: "\"><img onerror=x>", city: "Paris", country: "France",
      officialWebsite: "javascript:alert(1)", logoUrl: "https://example.com/a.png\"><b>", phone: "+33 1 23"
    },
    id: "a", slug: "omnia", origin: "https://entity.floqr.app", siteOrigin: "https://www.floqr.app", lang: "fr",
    nowMs: Date.parse("2026-12-23T12:00:00Z"),
    events: [
      {id: "1", eventName: "Next", eventStartIso: "2026-12-31T21:00:00Z", ticketUrl: "https://tickets.example/x"},
      {id: "2", eventName: "Gone", eventStartIso: "2026-01-01T21:00:00Z"}
    ]
  });
  assert.doesNotMatch(html, /<script|<img onerror|javascript:|<b>/i);
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /rel="canonical" href="https:\/\/entity\.floqr\.app\/omnia"/);
  assert.match(html, /club-profile\.html\?location=a/);
  assert.match(html, /Next/);
  assert.doesNotMatch(html, /Gone/);
  assert.match(core.PAGE_HEADERS["Content-Security-Policy"], /default-src 'none'/);
});

test("a DJ's page shows the form's answers in the visitor's language, and the club's nights the DJ confirmed", () => {
  const live = {
    type: "dj", form: "dj", name: "Nova", city: "Paris", country: "France", genres: ["Techno"], description: "English bio", instagramHandle: "@nova",
    pageText: {about: {lang: "fr", text: "Bio française"}},
    pageDetails: {availableFor: ["Festivals", "<b>"], pressKit: "javascript:alert(1)", setLength: "2 hours", shareDates: ["On my FloqR page"]}
  };
  const slots = [{title: "Le Phare, Paris", day: "fri", from: "23:00", until: "02:00"}, {title: "Gone", date: "2026-12-01"}];
  const page = lang => core.renderEntityPage({type: "dj", live, id: "dj-1", slug: "nova", siteOrigin: "https://www.floqr.app", lang, slots, nowMs: Date.parse("2026-12-23T12:00:00Z")});
  assert.match(page("fr"), /Bio française/);
  assert.match(page("de"), /English bio/);
  assert.match(page("en"), /Every week, Fri · 23:00–02:00/);
  assert.match(page("en"), /page-update\.html#page=nova/);
  assert.match(page("en"), /instagram\.com\/nova\//);
  assert.doesNotMatch(page("en"), /javascript:|<b>|Gone|On my FloqR page|club-profile/);
});

test("labels exist in all 11 languages and the browser's language is used", () => {
  for (const [key, values] of Object.entries(core.LABELS)) {
    assert.equal(values.length, core.LANGS.length, key);
    assert.ok(values.every(Boolean), key);
  }
  assert.equal(core.pickLang("ja, de-AT;q=0.8, fr;q=0.9"), "fr");
  assert.equal(core.pickLang("ja"), "en");
  assert.match(core.renderMissingPage("ar"), /dir="rtl"/);
});

test("the custom address is used only once it is configured", () => {
  assert.equal(core.entityOrigin({}), "");
  assert.equal(core.entityOrigin({FLOQR_ENTITY_ORIGIN: "https://entity.floqr.app/"}), "https://entity.floqr.app");
  assert.equal(core.entityOrigin({FLOQR_ENTITY_ORIGIN: "http://entity.floqr.app"}), "");
});

test("the functions are exported and deployed", () => {
  const names = ["entityPage", "onClubLocationEntityAddress", "scheduledEntityAddressSync"];
  const mod = require("./entity-page-functions");
  const workflow = fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8");
  names.forEach(name => {
    assert.equal(typeof mod[name], "function", name);
    assert.equal(workflow.split(new RegExp(`\\b${name}\\b`)).length - 1, 2, `${name}: crawl subset and first-time list`);
  });
});

test("the address workflow creates only what is missing and prints the DNS records", async () => {
  const {connectDomain} = require("../scripts/entity-domain");
  const run = async (state, execute) => {
    const calls = [];
    const lines = [];
    await connectDomain({
      execute,
      log: line => lines.push(line),
      call: async (method, suffix) => {
        calls.push(method);
        if (method === "POST") state[suffix.includes("customDomains") ? "domain" : "site"] = {
          requiredDnsUpdates: {desired: [{records: [{type: "A", domainName: "entity.floqr.app", rdata: "192.0.2.1", requiredAction: "ADD"}]}]}
        };
        return suffix.includes("customDomains") ? state.domain : state.site;
      }
    });
    return {calls, text: lines.join("\n")};
  };
  assert.ok(!(await run({}, false)).calls.includes("POST"), "showing the state changes nothing");
  const state = {};
  assert.match((await run(state, true)).text, /ADD A entity\.floqr\.app -> 192\.0\.2\.1/);
  assert.ok(!(await run(state, true)).calls.includes("POST"), "a second run creates nothing");
});
