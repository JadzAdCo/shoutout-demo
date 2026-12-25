"use strict";

const test = require("node:test");
const assert = require("node:assert");
const core = require("./pass-retention-core");
const {euAiState} = require("./eu-ai-core");
const settings = require("./retention-settings-core");

const DAY = 86400000;
const ts = ms => ({toMillis: () => ms});
const admin = {firestore: {FieldPath: {documentId: () => "__name__"}, Timestamp: {fromMillis: ts}}};

/** Just enough of Firestore for restampPasses and stampDoorCheckIn. */
function fakeDb(passes, orders, {failOrders = false} = {}) {
  const ref = (store, id) => ({
    update: async patch => {
      if (store === orders && failOrders) throw Object.assign(new Error("unavailable"), {code: 14});
      if (!store[id]) throw Object.assign(new Error("missing"), {code: 5});
      Object.assign(store[id], patch);
    }
  });
  const query = {
    orderBy: () => query, limit: () => query, startAfter: () => query,
    get: async () => ({docs: Object.keys(passes).map(id => ({id, data: () => passes[id], ref: ref(passes, id)}))})
  };
  return {collection: name => name === "passes" ? query : {doc: id => ref(orders, id)}};
}

test("days kept: the default, and only values inside the limits", () => {
  assert.strictEqual(core.keepDaysOf(null), 30);
  assert.strictEqual(core.keepDaysOf({passKeepDays: 90}), 90);
  assert.strictEqual(core.keepDaysOf({passKeepDays: 1}), 30);
  assert.strictEqual(core.keepDaysOf({passKeepDays: 400}), 30);
});

test("a pass is deleted that many days after it ends, whenever it is checked", () => {
  assert.strictEqual(core.passDeleteAtMs({expiresAtMs: 1000}, 30, 9e12), 1000 + 30 * DAY);
  assert.strictEqual(core.passDeleteAtMs({createdAtMs: 500, kind: "guestEntry"}, 10), 500 + 375 * DAY);
  assert.strictEqual(core.passDeleteAtMs({createdAtMs: 500, kind: "vipGuest"}, 10), 500 + 10 * DAY);
});

test("existing passes are given a delete date, and a door check-in is copied to the order first", async () => {
  const passes = {
    pass_a: {kind: "vipReservation", expiresAtMs: 1000},
    pass_b: {kind: "vipDoor", expiresAtMs: 1000, checkedInAtMs: 900, sourceReservationId: "order:o1"}
  };
  const orders = {o1: {}};
  const out = await core.restampPasses(fakeDb(passes, orders), admin, 30);
  assert.deepStrictEqual(out, {checked: 2, updated: 2, failed: 0});
  assert.strictEqual(passes.pass_a.expireAt.toMillis(), 1000 + 30 * DAY);
  assert.strictEqual(passes.pass_b.checkInStamped, true);
  assert.strictEqual(orders.o1["doorCheckIns.pass_b"], 900);
  assert.strictEqual((await core.restampPasses(fakeDb(passes, orders), admin, 30)).updated, 0);
});

test("a door pass gets no new delete date while its check-in cannot be copied", async () => {
  const passes = {pass_b: {kind: "vipDoor", expiresAtMs: 1000, checkedInAtMs: 900, sourceReservationId: "order:o1"}};
  const out = await core.restampPasses(fakeDb(passes, {o1: {}}, {failOrders: true}), admin, 30);
  assert.strictEqual(out.failed, 1);
  assert.strictEqual(passes.pass_b.expireAt, undefined);
});

test("a deleted order does not block the pass", async () => {
  const row = {kind: "vipDoor", sourceReservationId: "order:gone"};
  assert.strictEqual(await core.stampDoorCheckIn(fakeDb({}, {}), "pass_c", row, 900), true);
});

test("EU AI features stay locked until the server confirms an EU endpoint", () => {
  assert.strictEqual(euAiState({euAiReady: true}).ready, false);
  assert.strictEqual(euAiState({euAiReady: true}, true).ready, true);
  assert.strictEqual(euAiState({}, true).ready, false);
});

test("Master Admin saves the pass period only inside the limits", () => {
  const save = passKeepDays => settings.validateSave(
    {receiptRetentionYears: 7, passKeepDays, reason: "owner decision"}, {name: "Admin", uid: "u1"});
  assert.strictEqual(save(45).doc.passKeepDays, 45);
  assert.strictEqual(save(undefined).doc.passKeepDays, undefined);
  assert.ok(save(3).errors.length);
  assert.ok(save(30.5).errors.length);
});

test("a data download includes door check-in times kept on the patron's orders", async () => {
  const {exportPasses} = require("./passes-privacy");
  const rows = list => ({docs: list});
  const query = list => ({where: () => query(list), limit: () => query(list), get: async () => rows(list)});
  const orders = [{id: "o1", data: () => ({doorCheckIns: {pass_b: 900}})}, {id: "o2", data: () => ({})}];
  const db = {collection: name => name === "serviceOrders" ? query(orders)
    : {...query([]), doc: () => ({get: async () => ({exists: false})})}};
  assert.deepStrictEqual(await exportPasses(db, "u1"), [{orderId: "o1", doorCheckIns: {pass_b: 900}}]);
});
