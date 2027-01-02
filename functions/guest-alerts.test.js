/* BOT DEE guest alerts (ADR 0071), against an in-memory Firestore. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {store, admin} = require("./test-support/memory-firestore");
const core = require("./guest-alerts-core");
const words = require("../guest-alerts-words");
const {cloverHandler, staffHandler, guestHandler, takeCloverMessage, boardAt} = require("./guest-alerts-functions").__test;

const MASTER = {uid: "m", token: {masterAdmin: true}};
const staff = (action, data = {}, auth = MASTER) => staffHandler({auth, data: {action, ...data}});
const guest = (action, data = {}) => guestHandler({data: {action, ...data}});
const refused = (promise, code) => assert.rejects(promise, error => { assert.equal(error.code, code); return true; });

test.beforeEach(() => { store.clear(); process.env.GCLOUD_PROJECT = "floqr-test-54ec91"; });

async function board() {
  const {boardId} = await staff("create", {name: "Joe's"});
  return {boardId, ...await staff("list", {boardId})};
}
const follow = one => guest("follow", {alertId: one.id || one.alertId, key: one.key, lang: "es"});

test("only runs in the test project", async () => {
  for (const id of ["shoutoutdemo-5b402", "floqr-stage-a759cb", "", "x-floqr-test-1"]) {
    process.env.GCLOUD_PROJECT = id;
    await refused(staff("create"), "failed-precondition");
    await refused(guest("tv"), "failed-precondition");
  }
  assert.equal(store.size, 0);
});

test("staff actions need a Master Admin", async () => {
  await refused(staff("create", {}, null), "unauthenticated");
  await refused(staff("create", {}, {uid: "p", token: {}}), "permission-denied");
  await refused(staff("constructor"), "invalid-argument");
});

test("a made-up Clover order goes from being prepared to ready to done", async () => {
  const b = await board();
  const order = await staff("sampleOrder", {boardId: b.boardId});
  assert.deepEqual(await follow(order), {kind: "order", number: order.number, venue: "Joe's", state: "waiting"});
  const tv = () => guest("tv", {boardId: b.boardId, key: b.tvKey});
  assert.deepEqual((await tv()).preparing.map(one => one.number), [order.number]);
  await staff("ready", {boardId: b.boardId, alertId: order.id});
  assert.equal((await follow(order)).state, "ready");
  assert.deepEqual((await tv()).ready.map(one => [one.number, one.lang]), [[order.number, "es"]], "BOT DEE says it in the guest's language");
  await refused(staff("ready", {boardId: b.boardId, alertId: order.id}), "failed-precondition");
  await staff("done", {boardId: b.boardId, alertId: order.id});
  assert.equal((await follow(order)).state, "done");
  assert.deepEqual((await tv()).ready, []);
});

test("Clover messages: repeats add nothing, a deleted order ends, other shops and other items are ignored", async () => {
  const b = await board();
  const ref = await boardAt(b.boardId);
  const message = (type, objectId = "O:ABC123", shop = ref.merchantId) => ({appId: "A", merchants: {[shop]: [{objectId, type, ts: 1}]}});
  const take = payload => takeCloverMessage({...ref}, payload, () => ({number: "42"}));
  const [first] = await take(message("CREATE"));
  const [again] = await take(message("UPDATE"));
  assert.equal(first.id, again.id);
  assert.deepEqual(await take(message("CREATE", "O:ZZZ", "OTHERSHOP")), []);
  for (const bad of [message("CREATE", "I:ABC"), message("PAID"), null, {}, {merchants: {[ref.merchantId]: "x"}}]) assert.deepEqual(await take(bad), []);
  assert.equal((await staff("list", {boardId: b.boardId})).alerts.length, 1);
  await take(message("DELETE"));
  assert.equal((await follow(first)).state, "done");
});

test("orders in Clover's test shop arrive once each, with only their number kept", async () => {
  const b = await board();
  const made = store.get(`guestAlertBoards/${b.boardId}`).createdAtMs;
  const asked = [];
  const elements = [
    {id: "ABCD1234EFGH5", title: "A-101", createdTime: made + 5, note: "for Ana", total: 1200},
    {id: "ZZZZ1234EFGH9", createdTime: made + 6},
    {id: "OLD01234EFGH5", title: "old", createdTime: made - 1}, {id: "../x", createdTime: made + 7}, null
  ];
  const run = (more = {}, auth = MASTER) => cloverHandler({auth, data: {boardId: b.boardId}}, {
    login: "TESTSHOP12345:tok-en", fetchImpl: async (url, opts) => { asked.push([url, opts.headers.authorization]); return {ok: true, json: async () => ({elements})}; }, ...more});
  await run(); await run();
  const {alerts} = await staff("list", {boardId: b.boardId});
  assert.deepEqual(alerts.map(one => [one.number, one.source]), [["A-101", "cloverTest"], ["FGH9", "cloverTest"]]);
  assert.match(asked[0][0], /^https:\/\/apisandbox\.dev\.clover\.com\/v3\/merchants\/TESTSHOP12345\/orders\?/);
  assert.equal(asked[0][1], "Bearer tok-en");
  assert.ok(!JSON.stringify([...store]).includes("Ana"), "notes and totals are not kept");
  await refused(run({}, {uid: "p", token: {}}), "permission-denied");
  await refused(run({login: ""}), "failed-precondition");
  await refused(run({fetchImpl: async () => ({ok: false, status: 401})}), "unavailable");
  await refused(run({fetchImpl: async () => { throw new Error("tok-en leaked"); }}), "unavailable");
  process.env.GCLOUD_PROJECT = "shoutoutdemo-5b402";
  await refused(run(), "failed-precondition");
});

test("the live project never gets the Clover function or needs its key", () => {
  const names = project => JSON.parse(require("node:child_process").execFileSync(process.execPath, ["-e",
    'console.log(JSON.stringify(Object.keys(require("./guest-alerts-functions"))))'], {cwd: __dirname, env: {...process.env, FUNCTIONS_EMULATOR: "", GCLOUD_PROJECT: project}}));
  assert.ok(!names("shoutoutdemo-5b402").includes("guestAlertsClover"));
  assert.ok(names("floqr-test-54ec91").includes("guestAlertsClover"));
});

test("parties are numbered, and a table is ready when the host says so", async () => {
  const b = await board();
  const one = await staff("add", {boardId: b.boardId, kind: "table"}), two = await staff("add", {boardId: b.boardId, kind: "table"});
  assert.deepEqual([one.number, two.number], ["1", "2"]);
  await staff("ready", {boardId: b.boardId, alertId: two.id});
  assert.deepEqual([(await follow(one)).state, (await follow(two)).state], ["waiting", "ready"]);
});

test("an open table goes to the first guest who takes it", async () => {
  const b = await board();
  const join = () => guest("askForTable", {boardId: b.boardId, key: b.joinKey, lang: "fr"});
  const ana = await join(), ben = await join();
  const take = who => guest("takeTable", {alertId: who.alertId, key: who.key});
  assert.equal((await take(ana)).state, "waiting", "nothing to take yet");
  await staff("tableOpened", {boardId: b.boardId});
  assert.equal((await follow(ana)).state, "offered");
  assert.equal((await take(ben)).state, "accepted");
  assert.equal((await take(ana)).state, "missed");
  assert.equal((await staff("list", {boardId: b.boardId})).offer.taken, true);
  await staff("tableOpened", {boardId: b.boardId});
  assert.deepEqual([(await follow(ana)).state, (await follow(ben)).state], ["offered", "accepted"]);
  const late = {...store.get(`guestAlertBoards/${b.boardId}`), offer: {atMs: Date.now() - core.OFFER_MS - 1, takenBy: ""}};
  store.set(`guestAlertBoards/${b.boardId}`, late);
  assert.equal((await take(ana)).state, "waiting", "the offer has ended");
});

test("a guest who answers the call can say they are on the way, once there is something to come for", async () => {
  const b = await board();
  const order = await staff("sampleOrder", {boardId: b.boardId});
  const say = key => guest("coming", {alertId: order.id, key});
  const seen = async () => (await staff("list", {boardId: b.boardId})).alerts[0].coming;
  await say(order.key);
  assert.equal(await seen(), false);
  await staff("ready", {boardId: b.boardId, alertId: order.id});
  await refused(say("wrong"), "not-found");
  await say(order.key);
  assert.equal(await seen(), true);
});

test("keys: each page opens only its own thing, and only for a day", async () => {
  const a = await board(), b = await board();
  const order = await staff("sampleOrder", {boardId: a.boardId});
  await refused(guest("tv", {boardId: a.boardId, key: a.joinKey}), "permission-denied");
  await refused(guest("tv", {boardId: a.boardId, key: b.tvKey}), "permission-denied");
  await refused(guest("askForTable", {boardId: a.boardId, key: a.tvKey}), "permission-denied");
  await refused(guest("follow", {alertId: order.id, key: ""}), "not-found");
  await refused(guest("tv", {boardId: "../x", key: ""}), "not-found");
  await refused(staff("ready", {boardId: b.boardId, alertId: order.id}), "not-found");
  const row = store.get(`guestAlertBoards/${a.boardId}`);
  store.set(`guestAlertBoards/${a.boardId}`, {...row, expireAt: admin.firestore.Timestamp.fromMillis(Date.now() - 1)});
  await refused(follow(order), "not-found");
});

test("a board has a limit, and records hold no contact details", async () => {
  const b = await board();
  await guest("askForTable", {boardId: b.boardId, key: b.joinKey, phone: "+12025550101", name: "Ana"});
  const rows = [...store].filter(([key]) => key.startsWith("guestAlerts/")).map(([, row]) => row);
  assert.deepEqual(Object.keys(rows[0]).sort(), ["boardId", "createdAtMs", "expireAt", "key", "kind", "lang", "number", "readyAtMs", "source", "state"]);
  assert.ok(rows[0].expireAt.toMillis() <= Date.now() + core.KEEP_MS);
  store.set(`guestAlertBoards/${b.boardId}`, {...store.get(`guestAlertBoards/${b.boardId}`), count: core.MAX_ALERTS});
  await refused(guest("askForTable", {boardId: b.boardId, key: b.joinKey}), "resource-exhausted");
});

test("the words exist in all 11 languages, with the number where English has it", () => {
  assert.deepEqual(Object.keys(words.ROWS).sort(), [...core.LANGS].sort());
  assert.deepEqual(Object.keys(words.NAMES).sort(), [...core.LANGS].sort());
  for (const [lang, row] of Object.entries(words.ROWS)) {
    assert.equal(row.length, words.KEYS.length, lang);
    row.forEach((text, i) => { assert.ok(text.trim(), `${lang} ${words.KEYS[i]}`); assert.equal(text.includes("{n}"), words.ROWS.en[i].includes("{n}"), `${lang} ${words.KEYS[i]}`); });
  }
  assert.equal(words.say("de", "orderReady", "7"), "Bestellung 7 ist fertig");
});

test("release wiring: both functions are in the deploy list", () => {
  const ci = fs.readFileSync(path.join(__dirname, "../.github/workflows/functions-ci.yml"), "utf8");
  assert.match(ci, /add_fns guestAlertsStaff guestAlertsGuest/);
});
