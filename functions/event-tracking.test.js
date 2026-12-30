"use strict";
// s3.6.067 (ADR 0054): an event leaves only with a yes, for people 18 or over, with listed fields.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const core = require("./event-tracking");

const NOW = Date.parse("2026-12-29T12:00:00Z");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const VISITOR = "0f8fad5b-d9cb-469f-a165-70867728950e";
const ADULT = {ageBand: "21+", ageBandSetAtMs: NOW, analyticsConsent: true};

const lives = code => ({residenceCountry: code, residenceConfirmedAtMs: NOW});

function setup({settings = {on: true}, users = {}, key = "wk", status = 200} = {}) {
  const stores = {trackingSettings: new Map([["global", settings]]), users: new Map(Object.entries(users)), trackingIds: new Map(), adClicks: new Map()};
  const db = {
    collection: name => {
      const rows = stores[name];
      const ref = id => ({
        id, get: async () => ({id, ref: ref(id), exists: rows.has(id), data: () => rows.get(id)}),
        set: async (row, options) => { rows.set(id, options?.merge ? {...rows.get(id), ...row} : row); }, delete: async () => { rows.delete(id); }
      });
      return {doc: ref, where: (field, op, value) => ({limit: () => ({get: async () => ({docs: await Promise.all([...rows].filter(([, row]) => row[field] === value).map(([id]) => ref(id).get()))})})})};
    },
    runTransaction: fn => fn({get: ref => ref.get(), set: (ref, row) => ref.set(row)})
  };
  const sent = [];
  const logs = [];
  const tracker = core.createTracker({
    db, writeKey: () => key, now: () => NOW, log: {warn: (...args) => logs.push(args)},
    fetchImpl: async (url, options) => { sent.push({url, ...options, message: JSON.parse(options.body).batch[0]}); return {ok: status === 200, status}; }
  });
  return {db, stores, sent, logs, ...tracker};
}
const page = {event: "Page Viewed", properties: {route: "home"}};

test("no answer means no outside the US, and only 18 or over is ever counted", async () => {
  for (const [profile, reason] of [
    [undefined, "age"], [{analyticsConsent: true}, "age"], [{...ADULT, ageBand: "under18"}, "age"],
    [{...ADULT, analyticsConsent: undefined}, "country"], [{...ADULT, analyticsConsent: false}, "no"],
    [{...ADULT, analyticsConsent: undefined, countryCode: "US", country: "United States"}, "country"],
    [{...ADULT, analyticsConsent: undefined, residenceCountry: "US"}, "country"], [{...ADULT, analyticsConsent: undefined, ...lives("FR")}, "unanswered"],
    [{...ADULT, ...lives("US"), analyticsConsent: false}, "no"], [{...ADULT, ...lives("US"), ageBand: "under18", analyticsConsent: undefined}, "age"],
    [{...ADULT, ...lives("CN")}, "blocked"], [{...ADULT, countryCode: "CN"}, "blocked"], [{...ADULT, deletedAt: 1}, "blocked"]
  ]) {
    const t = setup({users: profile ? {ana: profile} : {}});
    assert.deepEqual(await t.track({...page, uid: "ana"}), {sent: false, reason});
    assert.equal(t.sent.length + t.stores.trackingIds.size, 0);
  }
  const t = setup();
  for (const visitor of [undefined, {analytics: true}, {analytics: true, id: "ana@example.com"}, {analytics: false, id: VISITOR}, {analytics: "true", id: VISITOR}]) {
    assert.equal((await t.track({...page, visitor})).sent, false);
  }
  assert.equal((await t.track({...page, visitor: {analytics: true, id: VISITOR}})).sent, true);
});

test("a signed-in patron's saved choice wins over what the page says", async () => {
  const t = setup({users: {ana: {...ADULT, analyticsConsent: false}}});
  assert.equal((await t.track({...page, uid: "ana", visitor: {analytics: true, id: VISITOR}})).reason, "no");
});

test("ads need their own yes; Do Not Sell and the browser signal overrule it", () => {
  const ads = (row, options) => core.patronConsent({...ADULT, ...row}, {nowMs: NOW, ...options}).ads;
  assert.equal(ads({}), false);
  assert.equal(ads({dataSharingConsent: true}), true);
  assert.equal(ads({dataSharingConsent: true, doNotSellOrShare: true}), false);
  assert.equal(ads({dataSharingConsent: true}, {gpc: true}), false);
  assert.equal(core.visitorConsent({analytics: true, id: VISITOR, ads: true, gpc: true}).ads, false);
});

test("a patron who confirmed they live in the US is counted until they opt out", async () => {
  const row = {...ADULT, analyticsConsent: undefined, ...lives("US")};
  const t = setup({users: {ana: row}});
  assert.equal((await t.track({...page, uid: "ana"})).sent, true);
  const ads = (extra, options) => core.patronConsent({...row, ...extra}, {nowMs: NOW, ...options}).ads;
  assert.equal(ads({}), true);
  for (const extra of [{dataSharingConsent: false}, {doNotSellOrShare: true}, {analyticsConsent: false}, lives("FR")]) assert.equal(ads(extra), false);
  assert.equal(ads({}, {gpc: true}), false);
});

test("a US patron on a European connection is asked first, and the trip leaves no mark on the account", async () => {
  const row = {...ADULT, analyticsConsent: undefined, ...lives("US")};
  const click = {uid: "ana", param: "gclid", value: "Cj0KCQiA_test-123"};
  const t = setup({users: {ana: row}});
  assert.equal((await t.track({...page, uid: "ana", europe: null})).reason, "connection", "the page has to say");
  assert.equal((await t.saveClick({...click, europe: null})).reason, "connection");
  assert.equal(t.sent.length + t.stores.users.size, 1);
  assert.equal((await t.track({...page, uid: "ana", europe: false})).sent, true);
  assert.equal((await t.track({...page, uid: "ana", europe: true})).reason, "unanswered");
  assert.equal((await t.saveClick({...click, europe: true})).saved, false);
  assert.deepEqual([...t.stores.users.values()], [row], "the trip leaves nothing on the account");
  assert.deepEqual([...t.stores.trackingIds].find(([id]) => id === "pause_ana")[1], {expireAt: new Date(NOW + 86400000), expireAtMs: NOW + 86400000}, "no place or address is kept");
  assert.equal((await t.track(core.fromReservation(booking()))).reason, "unanswered", "saved records wait too");
  assert.equal((await core.exportTracking(t.db, "ana")).pausedUntilMs, NOW + 86400000);
  assert.equal((await t.track({...page, uid: "ana", europe: false})).sent, true, "back home, the US rule applies again");
  assert.equal(t.stores.trackingIds.has("pause_ana"), false);
  assert.equal((await t.track(core.fromReservation(booking()))).sent, true);
  t.stores.trackingIds.set("pause_ana", {expireAtMs: NOW - 1});
  assert.equal((await t.track(core.fromReservation(booking()))).sent, true, "a day later the pause is over");
  await core.eraseTracking(t.db, "ana");
  assert.equal(t.stores.trackingIds.size, 0);
  for (const [analyticsConsent, sent] of [[true, true], [false, false]]) {
    t.stores.users.set("ana", {...row, analyticsConsent});
    for (const europe of [true, false]) assert.equal((await t.track({...page, uid: "ana", europe})).sent, sent, "their own answer holds everywhere");
  }
  const fr = setup({users: {ana: {...row, ...lives("FR")}}});
  assert.equal((await fr.track({...page, uid: "ana", europe: true})).reason, "unanswered");
  assert.equal(fr.stores.trackingIds.size, 0);
});

test("off until switched on and given a key; one event can be blocked", async () => {
  for (const options of [{settings: {}}, {settings: {on: "true"}}, {settings: {on: true, blockedEvents: ["Page Viewed"]}}, {key: "not-configured"}, {key: ""}]) {
    const t = setup({users: {ana: ADULT}, ...options});
    assert.equal((await t.track({...page, uid: "ana"})).reason, "off");
    assert.equal(t.sent.length, 0);
  }
});

test("Segment gets a random id and listed fields only", async () => {
  const t = setup({users: {ana: ADULT}});
  await t.track({event: "Event Searched", uid: "ana", key: "x", properties: {query_type: "event", result_count_bucket: "1_5", query: "call 202 555 0123"}});
  await t.track({event: "Event Searched", uid: "ana", key: "x", properties: {query_type: "event", result_count_bucket: "1_5"}});
  const [{message, url, headers, body}, again] = t.sent;
  assert.equal(url, "https://api.segment.io/v1/batch");
  assert.equal(headers.authorization, `Basic ${Buffer.from("wk:").toString("base64")}`);
  assert.match(message.userId, /^fq_[0-9a-f]{32}$/);
  assert.equal(again.message.userId, message.userId);
  assert.equal(again.message.messageId, message.messageId, "a resend is the same message");
  assert.ok(message.messageId.length < 100);
  assert.equal(message.context.ip, "0.0.0.0");
  assert.deepEqual(message.properties, {query_type: "event", result_count_bucket: "1_5", schema_version: 1});
  assert.ok(!body.includes("555") && !body.includes("ana"));
  assert.ok(!JSON.stringify(t.logs).includes("555"), "logs name the field, never the value");
});

test("a wrong required value refuses the event; no field takes free text", async () => {
  const t = setup({users: {ana: ADULT}});
  assert.equal((await t.track({event: "Page Viewed", uid: "ana", properties: {route: "ana@example.com"}})).reason, "refused");
  assert.equal((await t.track({event: "Nope", uid: "ana"})).reason, "unknown_event");
  assert.equal((await t.track({event: "constructor", uid: "ana"})).reason, "unknown_event");
  for (const [name, spec] of Object.entries(core.EVENTS)) {
    for (const [field, ok] of Object.entries(spec.fields)) {
      for (const bad of ["ana@example.com", "+1 202 555 0123", "2025550123", "10.0.0.1", "Meet me at 9", {}, []]) assert.equal(ok(bad), false, `${name}.${field} took ${bad}`);
    }
  }
});

test("a temporary Segment failure is thrown for the retry, a refusal is not", async () => {
  await assert.rejects(setup({users: {ana: ADULT}, status: 503}).track({...page, uid: "ana"}));
  assert.equal((await setup({users: {ana: ADULT}, status: 400}).track({...page, uid: "ana"})).sent, false);
});

test("ad clicks: kept with an ads yes, joined to a paid booking, exported and erased", async () => {
  const click = {param: "gclid", value: "Cj0KCQiA_test-123"};
  const no = setup({users: {ana: ADULT}});
  assert.equal((await no.saveClick({uid: "ana", ...click})).saved, false);
  assert.equal(no.stores.adClicks.size, 0);
  const t = setup({users: {ana: {...ADULT, dataSharingConsent: true}}});
  for (const bad of [{param: "utm_term", value: "aaaaaaaaaaaa"}, {param: "gclid", value: "ana@example.com"}, {param: "constructor", value: "aaaaaaaaaaaa"}]) assert.equal((await t.saveClick({uid: "ana", ...bad})).saved, false);
  await t.saveClick({uid: "ana", ...click});
  await t.saveClick({uid: "ana", ...click});
  assert.equal(t.stores.adClicks.size, 1);
  const [[clickId, row]] = [...t.stores.adClicks];
  assert.equal(row.expireAt.getTime(), NOW + 90 * 86400000);
  await t.track(core.fromReservation(booking()));
  assert.equal(t.sent[0].message.properties.click_id, clickId);
  assert.ok(!t.sent[0].body.includes("Cj0K"), "the network's own id stays in FloqR");
  assert.equal((await core.exportTracking(t.db, "ana")).adClicks.length, 1);
  await core.eraseTracking(t.db, "ana");
  assert.equal(t.stores.adClicks.size + t.stores.trackingIds.size, 0);
});

const booking = (extra = {}) => ({
  patronUid: "ana", bookedByType: "patron", paymentConfirmed: 1, clubLocationId: "zebbies_dc", night: "2027-01-02", createdAtMs: NOW, partySize: 6,
  leadGuestName: "Ana", contactEmail: "ana@example.com", amounts: {chargedCents: 45000, currency: "usd"}, stripe: {checkoutSessionId: "cs_test_1"}, ...extra
});
test("saved records: only what happened, never who or what was typed", () => {
  assert.deepEqual(core.fromReservation(booking()).properties, {venue_id: "zebbies_dc", value: 450, currency: "USD", lead_time_bucket: "1_7d", is_test: true});
  for (const extra of [{paymentConfirmed: 0}, {bookedByType: "clubAdmin"}, {patronUid: ""}, {amounts: {chargedCents: 0}}]) assert.equal(core.fromReservation(booking(extra)), null);
  const shoutout = {submittedByUid: "ana", template: "heistVaultNight", mainText: "Happy birthday Ana", clubLocationId: "zebbies_dc", priceCents: 500};
  assert.deepEqual(core.fromShoutout(shoutout).properties, {template: "heist-vault-night", is_paid: true, venue_id: "zebbies_dc"});
  assert.equal(core.fromShoutout({...shoutout, template: "happy birthday Ana"}).properties.template, "other");
  assert.equal(core.fromShoutout({...shoutout, status: "saved"}), null);
  assert.deepEqual(core.fromRide({ownerUid: "ana", simulation: true, pickupAddress: "1 Main St"}).properties, {is_simulated: true, venue_id: undefined});
  const open = {status: "open", hostUid: "ana", createdAtMs: NOW, turnCount: 4, members: {ana: {hearLanguage: "en", name: "Ana"}, bo: {hearLanguage: "fr", name: "Bo"}}};
  const ended = {...open, status: "ended", endedAtMs: NOW + 90000};
  assert.deepEqual(core.fromTranslateRoom(open, ended).properties, {source_language: "en", target_language: "fr", duration_bucket: "30s_2m", turn_count: 4, participant_count: 2});
  assert.equal(core.fromTranslateRoom(ended, ended), null, "once per room");
  assert.equal(core.fromTranslateRoom(open, {...ended, turnCount: 0}), null);
  for (const made of [core.fromReservation(booking()), core.fromShoutout(shoutout), core.fromTranslateRoom(open, ended)]) assert.ok(core.clean(made.event, made.properties).properties, made.event);
});

test("Mingl is a city count of ten or more, with nobody in it", async () => {
  const rows = core.minglCounts([...Array(10).fill("Washington, DC"), ...Array(9).fill("Baltimore"), undefined], NOW);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].properties, {city: "washington-dc", hour_start: "2026-12-29T12:00:00Z", connection_count: 10});
  const t = setup();
  await t.track(rows[0]);
  assert.equal(t.sent[0].message.anonymousId, "floqr-city-counts");
});

/* ---------- the page ---------- */

function browser({pathname = "/index.html", search = "", on = true, reply = {sent: true}, gpc = false, user = null, device = {}, place, zone = "America/New_York"} = {}) {
  const store = initial => { const rows = new Map(Object.entries(initial)); return {rows, getItem: key => rows.get(key) ?? null, setItem: (key, value) => rows.set(key, value), removeItem: key => rows.delete(key)}; };
  const calls = [];
  const writes = [];
  const lookups = {n: 0};
  const byId = {};
  const element = tag => {
    const el = {tag, style: {}, children: [], attrs: {}, on: {}, setAttribute: (key, value) => { el.attrs[key] = value; }, appendChild: child => { el.children.push(child); if (child.id) byId[child.id] = child; return child; }, addEventListener: (name, fn) => { el.on[name] = fn; }, remove: () => { delete byId[el.id]; }};
    return el;
  };
  const doc = {set: async row => writes.push(row), get: async () => ({data: () => ({on})})};
  const firestore = Object.assign(() => ({collection: () => ({doc: () => doc, add: async row => writes.push(row)})}), {FieldValue: {serverTimestamp: () => "now"}});
  const window = {
    location: {pathname, search, hostname: "floqr.app"}, navigator: {globalPrivacyControl: gpc}, localStorage: store(device), sessionStorage: store({}),
    FLOQRGeoSearch: {ipLocation: async () => { lookups.n += 1; return place; }}, Intl: {DateTimeFormat: () => ({resolvedOptions: () => ({timeZone: zone})})},
    crypto: {randomUUID: () => VISITOR}, document: {readyState: "complete", referrer: "", body: element("body"), createElement: element, getElementById: id => byId[id] || null},
    firebase: {apps: [{}], firestore, auth: () => ({onAuthStateChanged: fn => fn(user)}), app: () => ({functions: () => ({httpsCallable: name => async data => { calls.push({name, ...JSON.parse(JSON.stringify(data))}); return {data: typeof reply === "function" ? reply(data) : reply}; }})})}
  };
  vm.runInNewContext(read("floqr-tracking.js"), {window, URL, URLSearchParams, console, setTimeout, clearTimeout});
  const settle = () => new Promise(resolve => setImmediate(resolve));
  const find = (el, test) => [el, ...el.children.flatMap(child => find(child, test))].filter(test);
  return {window, reply: next => { reply = next; }, calls, writes, lookups, settle, box: () => byId.floqrTrackingAsk, press: async (n, tick) => {
    const box = byId.floqrTrackingAsk;
    if (tick) find(box, el => el.type === "checkbox")[0].checked = true;
    find(box, el => el.tag === "button")[n].on.click();
    await settle();
  }};
}

test("page: switched off, it asks nothing, sends nothing and keeps nothing", async () => {
  const b = browser({on: false, search: "?gclid=Cj0KCQiA_test-123"});
  await b.settle();
  assert.equal(b.box(), undefined);
  assert.equal(b.calls.length + b.window.localStorage.rows.size, 0);
});

test("page: a visitor is asked first; no is remembered; yes sends", async () => {
  const b = browser({search: "?gclid=Cj0KCQiA_test-123"});
  await b.settle();
  assert.ok(b.box());
  assert.equal(b.calls.length + b.window.localStorage.rows.size, 0, "nothing before an answer");
  await b.press(0);
  assert.deepEqual(Object.keys(JSON.parse(b.window.localStorage.rows.get("floqrTracking:v1"))).sort(), ["ads", "analytics", "at"], "a no keeps no id");
  assert.equal(b.calls.length, 0);
  const yes = browser({search: "?gclid=Cj0KCQiA_test-123"});
  await yes.settle();
  await yes.press(1);
  assert.deepEqual(yes.calls.map(call => [call.name, call.event, call.visitor.ads]), [["trackEvent", "Page Viewed", false]]);
  assert.ok(!yes.window.localStorage.rows.get("floqrTracking:v1").includes("Cj0K"), "the ad needs its own yes");
  const both = browser({search: "?gclid=Cj0KCQiA_test-123"});
  await both.settle();
  await both.press(1, true);
  assert.ok(both.window.localStorage.rows.get("floqrTracking:v1").includes("Cj0K"));
});

test("page: the ad kept on the device moves to the account at sign-in", async () => {
  const kept = JSON.stringify({analytics: true, ads: true, id: VISITOR, at: Date.now(), click: {param: "gclid", value: "Cj0KCQiA_test-123", at: Date.now()}});
  const b = browser({user: {uid: "ana"}, device: {"floqrTracking:v1": kept}});
  await b.settle();
  assert.equal(b.calls.find(call => call.name === "saveAdClick").value, "Cj0KCQiA_test-123");
  assert.ok(!b.window.localStorage.rows.get("floqrTracking:v1").includes("Cj0K"));
});

test("page: a signed-in patron without an answer is asked, and the answer goes to My Privacy", async () => {
  const b = browser({user: {uid: "ana"}, reply: {sent: false, reason: "unanswered"}});
  await b.settle();
  await b.press(1);
  assert.equal(b.writes[0].analyticsConsent, true);
  assert.ok(!("dataSharingConsent" in b.writes[0]));
  assert.equal(b.writes[1].type, "trackingChoice");
  const minor = browser({user: {uid: "kid"}, reply: {sent: false, reason: "age"}});
  await minor.settle();
  assert.equal(minor.box(), undefined, "someone under 18 is not asked");
  const signal = browser({gpc: true});
  await signal.settle();
  assert.equal(JSON.stringify(signal.box()).includes("checkbox"), false, "no ads tick with the browser opt-out signal");
});

test("page: a new country is checked at once", async () => {
  const b = browser({user: {uid: "ana"}, reply: {sent: false, reason: "unanswered"}});
  await b.settle();
  assert.ok(b.box());
  const before = b.calls.length;
  b.reply({sent: true});
  await b.window.FLOQRTracking.recheck();
  assert.equal(b.box(), undefined);
  assert.equal(b.calls.length, before + 1);
  await b.window.FLOQRTracking.recheck();
  assert.equal(b.calls.length, before + 1, "nothing is counted twice");
});

test("page: the connection is looked up only when the server needs it, and Europe means the banner", async () => {
  const server = data => (data.europe === undefined ? {sent: false, reason: "connection"} : data.europe ? {sent: false, reason: "unanswered"} : {sent: true});
  const visit = async options => {
    const b = browser({user: {uid: "ana"}, reply: server, ...options});
    for (let i = 0; i < 5; i += 1) await b.settle();
    return b;
  };
  for (const [options, asked] of [
    [{place: {countryCode: "DE"}}, true], [{place: {countryCode: "GB"}}, true], [{place: {countryCode: "CH"}}, true],
    [{place: {countryCode: "US"}, zone: "Europe/Paris"}, false], [{place: {countryCode: "AE"}}, false],
    [{place: null, zone: "Europe/Paris"}, true], [{place: null}, false], [{place: null, zone: ""}, true]
  ]) {
    const b = await visit(options);
    assert.equal(!!b.box(), asked, JSON.stringify(options));
    assert.deepEqual(b.calls.map(call => call.europe), [undefined, asked]);
    assert.equal(b.lookups.n, 1);
  }
  assert.equal((await visit({reply: {sent: true}})).lookups.n, 0);
  const visitor = await visit({user: null, place: {countryCode: "DE"}});
  assert.ok(visitor.box(), "a visitor is asked wherever they are");
  assert.equal(visitor.lookups.n, 0);
});

test("page: a visitor can take back a yes on the privacy page", () => {
  const press = saved => {
    const b = browser({on: false, pathname: "/privacy.html", device: saved ? {"floqrTracking:v1": JSON.stringify({...saved, at: Date.now()})} : {}});
    const button = {hidden: true, addEventListener: (name, fn) => { button.click = fn; }};
    const done = {hidden: true};
    b.window.FLOQRTracking.bindStop(button, done);
    return {b, button, done};
  };
  for (const saved of [null, {analytics: false}]) assert.equal(press(saved).button.hidden, true);
  const {b, button, done} = press({analytics: true, ads: true, id: VISITOR, click: {param: "gclid", value: "x"}});
  assert.equal(button.hidden, false);
  button.click();
  assert.deepEqual(Object.keys(JSON.parse(b.window.localStorage.rows.get("floqrTracking:v1"))).sort(), ["ads", "analytics", "at"]);
  assert.deepEqual([button.hidden, done.hidden], [true, false]);
});

test("page: helpers", () => {
  const {FLOQRTracking: f} = browser().window;
  assert.equal(f.pageName("/"), "home");
  assert.equal(f.pageName("/admin.html"), "");
  assert.equal(f.referrerType("", "floqr.app"), "direct");
  assert.equal(f.referrerType("https://www.google.com/", "floqr.app"), "search");
  assert.equal(f.referrerType("https://freeshoutouts.app/x?a=1", "floqr.app"), "freeshoutouts");
  assert.equal(f.referrerType("https://notfreeshoutouts.app/", "floqr.app"), "other");
  assert.deepEqual([0, 5, 20, 21].map(f.countBucket), ["0", "1_5", "6_20", "over_20"]);
});

test("wiring: pages, search, export, both delete paths, retention, deploy lists", () => {
  for (const file of ["index", "patron-portal", "translate", "vip", "pickup", "rydr"]) {
    const html = read(`${file}.html`);
    assert.ok(html.indexOf("floqr-tracking.js") > html.indexOf("firebase-config.js"), file);
  }
  assert.match(read("ai-service.js"), /FLOQRTracking\?\.searched\(context\.source, /);
  const dsar = read("functions/privacy-dsar-functions.js");
  assert.match(dsar, /eventTracking\.eraseTracking\(db, uid\)/);
  assert.match(dsar, /eventTracking\.exportTracking\(db, uid\)/);
  assert.match(dsar, /erased\.eventTracking\?\.error/);
  const groups = require("./retention-settings-core").TTL_GROUPS.map(row => row.group);
  for (const group of ["trackingIds", "adClicks"]) assert.ok(groups.includes(group));
  // The list of functions that retry is checked in deploy-skipped-functions.test.js.
  const workflow = read(".github/workflows/functions-ci.yml").replace(/for f in onShoutoutEvidenceWrite[^;]*;/, "");
  for (const name of Object.keys(require("./event-tracking-functions"))) assert.equal(workflow.match(new RegExp(`\\b${name}\\b`, "g"))?.length, 2, name);
  assert.match(workflow, /printf 'not-configured' \| firebase functions:secrets:set SEGMENT_WRITE_KEY/);
});

test("the deploy creates the Segment placeholder only when the key is missing", () => {
  const os = require("os");
  const {spawnSync} = require("child_process");
  const workflow = read(".github/workflows/functions-ci.yml");
  const script = workflow.split("- name: Ensure SEGMENT_WRITE_KEY exists")[1].split("run: |\n")[1].split("\n\n")[0].replace(/^ {10}/gm, "");
  const run = (message, status) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "segment-key-"));
    // Like firebase-tools 13, the stand-in prints its errors on stdout.
    fs.writeFileSync(path.join(dir, "firebase"), `#!/bin/bash\nif [ "$1" = "functions:secrets:set" ]; then cat > "${dir}/set"; exit 0; fi\necho "${message}"\nexit ${status}\n`, {mode: 0o755});
    const out = spawnSync("bash", ["-c", script.replaceAll("/tmp/segment-secret.err", `${dir}/err`)], {env: {...process.env, PATH: `${dir}:${process.env.PATH}`}, encoding: "utf8"});
    const saved = fs.existsSync(path.join(dir, "set")) ? fs.readFileSync(path.join(dir, "set"), "utf8") : null;
    fs.rmSync(dir, {recursive: true, force: true});
    return [out.status, saved];
  };
  assert.deepEqual(run("Version State", 0), [0, null]);
  assert.deepEqual(run("Error: Request had HTTP Error: 404, Secret [projects/1/secrets/SEGMENT_WRITE_KEY] not found.", 1), [0, "not-configured"]);
  assert.deepEqual(run("Error: Failed to make request: getaddrinfo ENOTFOUND secretmanager.googleapis.com", 1), [1, null]);
  assert.deepEqual(run("Error: Request had HTTP Error: 401, invalid authentication credentials", 1), [1, null]);
});
