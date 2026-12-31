/* BOT DEE guest alerts, test only (ADR 0071). Rules: ./guest-alerts-core.js. Page: guest-alerts.html.
 * Orders are made up, or read from a made-up shop in Clover's own test system (sandbox). Nobody is texted or phoned. */
"use strict";
const crypto = require("node:crypto");
const admin = require("firebase-admin");
const {Timestamp} = require("firebase-admin/firestore");
const {onCall, HttpsError} = require("firebase-functions/v2/https");
const {defineSecret} = require("firebase-functions/params");
const {isServerAdminAuth} = require("./admin-trust");
const core = require("./guest-alerts-core");

if (!admin.apps.length) admin.initializeApp();
const db = admin.firestore();
const BOARDS = "guestAlertBoards";
const ALERTS = "guestAlerts";
const OPTS = {region: "us-central1", cors: true, maxInstances: 5};

const expiry = nowMs => Timestamp.fromMillis(nowMs + core.KEEP_MS);
const refuse = (code, message) => { throw new HttpsError(code, message); };

function assertTest() {
  if (!core.isTestProject(process.env)) refuse("failed-precondition", "Guest alerts are only on the test site.");
}

async function boardAt(boardId) {
  const id = core.text(boardId, 40);
  const snap = /^[a-f0-9]{16}$/.test(id) ? await db.collection(BOARDS).doc(id).get() : null;
  const board = snap?.exists ? snap.data() : null;
  if (!board || board.expireAt.toMillis() < Date.now()) refuse("not-found", "This board has ended.");
  return {...board, id, ref: snap.ref};
}

async function alertsOf(boardId) {
  const snap = await db.collection(ALERTS).where("boardId", "==", boardId).get();
  return snap.docs.map(doc => ({...doc.data(), id: doc.id}));
}

/** Adds one alert, or returns the one already there (Clover repeats its messages). */
async function add(board, {kind, number, source, externalId = "", lang = "en"}) {
  const nowMs = Date.now();
  const id = externalId ? crypto.createHash("sha256").update(`${board.id}|${externalId}`).digest("hex").slice(0, 24) : core.newKey();
  const ref = db.collection(ALERTS).doc(id);
  return db.runTransaction(async tx => {
    const [snap, boardSnap] = [await tx.get(ref), await tx.get(board.ref)];
    if (snap.exists) return {id, key: snap.data().key, number: snap.data().number};
    const live = boardSnap.data();
    if (live.count >= core.MAX_ALERTS) refuse("resource-exhausted", "This test board is full.");
    const counter = kind === "table" ? {nextParty: live.nextParty + 1} : {};
    const alert = {
      boardId: board.id, kind, source, number: kind === "table" ? String(live.nextParty) : core.text(number, 12), state: "waiting",
      key: core.newKey(), lang: core.lang(lang), createdAtMs: nowMs, readyAtMs: 0, expireAt: live.expireAt
    };
    tx.set(ref, alert);
    tx.update(board.ref, {count: live.count + 1, ...counter});
    return {id, key: alert.key, number: alert.number};
  });
}

/** Clover's message, then the order it names. The real order would come from Clover's Orders API. */
async function takeCloverMessage(board, payload, orderOf, source = "cloverSample") {
  const added = [];
  for (const event of core.cloverOrderEvents(payload)) {
    if (event.merchantId !== board.merchantId) continue;
    if (event.type === "DELETE") {
      const id = crypto.createHash("sha256").update(`${board.id}|${event.orderId}`).digest("hex").slice(0, 24);
      const ref = db.collection(ALERTS).doc(id);
      if ((await ref.get()).exists) await ref.update({state: "done"});
      continue;
    }
    const order = orderOf(event.orderId);
    added.push(await add(board, {kind: "order", number: order.number, source, externalId: event.orderId}));
  }
  return added;
}

async function setState(board, alertId, state) {
  const ref = db.collection(ALERTS).doc(core.text(alertId, 40) || "none");
  await db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().boardId !== board.id) refuse("not-found", "That alert has gone.");
    const alert = snap.data();
    if (state === "ready" && (alert.kind === "open" || alert.state !== "waiting")) refuse("failed-precondition", "That one can't be marked ready.");
    tx.update(ref, state === "ready" ? {state, readyAtMs: Date.now()} : {state});
  });
  return {ok: true};
}

const STAFF = {
  async add({board, data}) {
    if (data.kind === "table") return add(board, {kind: "table", source: "host"});
    const number = core.text(data.number, 12);
    if (!/^[A-Za-z0-9-]{1,12}$/.test(number)) refuse("invalid-argument", "Use up to 12 letters or numbers.");
    return add(board, {kind: "order", number, source: "typed"});
  },
  async sampleOrder({board}) {
    const orderId = crypto.randomBytes(7).toString("hex").slice(0, 13).toUpperCase();
    const number = String(crypto.randomInt(100, 1000));
    const payload = {appId: "SAMPLEAPP", merchants: {[board.merchantId]: [{objectId: `O:${orderId}`, type: "CREATE", ts: Date.now()}]}};
    return (await takeCloverMessage(board, payload, () => ({number})))[0];
  },
  ready: ({board, data}) => setState(board, data.alertId, "ready"),
  done: ({board, data}) => setState(board, data.alertId, "done"),
  async tableOpened({board}) {
    await board.ref.update({offer: {atMs: Date.now(), takenBy: ""}});
    return {ok: true};
  },
  async list({board}) {
    const alerts = (await alertsOf(board.id)).filter(one => one.state !== "done").sort((a, b) => a.createdAtMs - b.createdAtMs);
    const offer = board.offer && Date.now() - board.offer.atMs <= core.OFFER_MS ? {taken: !!board.offer.takenBy} : null;
    return {
      name: board.name, tvKey: board.tvKey, joinKey: board.joinKey, offer,
      alerts: alerts.map(({id, key, kind, number, state, source, coming}) => ({id, key, kind, number, state, source, coming: !!coming}))
    };
  }
};

async function staffHandler(request) {
  assertTest();
  if (!request.auth?.uid) refuse("unauthenticated", "Sign in first.");
  if (!isServerAdminAuth(request.auth)) refuse("permission-denied", "Only a Master Admin can run this test.");
  const data = request.data || {};
  if (data.action === "create") {
    const nowMs = Date.now();
    const id = crypto.randomBytes(8).toString("hex");
    await db.collection(BOARDS).doc(id).set({
      name: core.text(data.name, 40) || "Test restaurant", merchantId: `SAMPLE${id.slice(0, 7).toUpperCase()}`, tvKey: core.newKey(), joinKey: core.newKey(),
      nextParty: 1, count: 0, offer: null, createdAtMs: nowMs, expireAt: expiry(nowMs)
    });
    return {boardId: id};
  }
  const act = Object.hasOwn(STAFF, String(data.action)) ? STAFF[data.action] : refuse("invalid-argument", "Unknown action.");
  return act({board: await boardAt(data.boardId), data});
}

const CLOVER_TEST_API = "https://apisandbox.dev.clover.com/v3/merchants";

/** Reads the newest orders from a shop in Clover's test system. login: "<merchant id>:<that shop's test API token>". */
async function cloverHandler(request, {login, fetchImpl = fetch}) {
  assertTest();
  if (!request.auth?.uid) refuse("unauthenticated", "Sign in first.");
  if (!isServerAdminAuth(request.auth)) refuse("permission-denied", "Only a Master Admin can run this test.");
  const [, merchantId, token] = /^([A-Z0-9]{13}):(\S+)$/.exec(String(login || "").trim()) || [];
  if (!token) refuse("failed-precondition", "Clover's test shop isn't connected yet.");
  const board = await boardAt(request.data?.boardId);
  const query = new URLSearchParams({filter: `createdTime>=${board.createdAtMs}`, limit: "50"});
  const reply = await fetchImpl(`${CLOVER_TEST_API}/${merchantId}/orders?${query}`, {
    headers: {authorization: `Bearer ${token}`, accept: "application/json", "user-agent": "guest-alerts-test"},
    signal: AbortSignal.timeout(10000)
  }).catch(() => null);
  if (!reply?.ok) refuse("unavailable", `Clover's test system didn't answer${reply ? ` (${reply.status})` : ""}. Try again.`);
  const {payload, numbers} = core.cloverOrdersAsMessage(merchantId, (await reply.json()).elements, board.createdAtMs);
  const added = await takeCloverMessage({...board, merchantId}, payload, id => ({number: numbers.get(id)}), "cloverTest");
  return {found: added.length};
}

async function ownAlert(data) {
  const id = core.text(data.alertId, 40);
  const ref = db.collection(ALERTS).doc(id || "none");
  const snap = await ref.get();
  if (!snap.exists || !core.sameKey(data.key, snap.data().key)) refuse("not-found", "This page has ended.");
  return {id, ref, alert: snap.data(), board: await boardAt(snap.data().boardId)};
}

const GUEST = {
  async tv(data) {
    const board = await boardAt(data.boardId);
    if (!core.sameKey(data.key, board.tvKey)) refuse("permission-denied", "This screen's key isn't right.");
    return {name: board.name, joinKey: board.joinKey, ...core.tvView(await alertsOf(board.id))};
  },
  async follow(data) {
    const {ref, alert, board} = await ownAlert(data);
    const lang = core.lang(data.lang);
    if (lang !== alert.lang) await ref.update({lang});
    return core.guestView(alert, board, Date.now());
  },
  async askForTable(data) {
    const board = await boardAt(data.boardId);
    if (!core.sameKey(data.key, board.joinKey)) refuse("permission-denied", "Scan the code again.");
    const {id, key} = await add(board, {kind: "open", number: "", source: "guest", lang: data.lang});
    return {alertId: id, key};
  },
  /** The guest answered BOT DEE's call with "I'm on my way". */
  async coming(data) {
    const {ref, alert, board} = await ownAlert(data);
    const {state} = core.guestView(alert, board, Date.now());
    if (state === "ready" || state === "accepted") await ref.update({coming: true});
    return {ok: true};
  },
  async takeTable(data) {
    const {id, ref, board} = await ownAlert(data);
    return db.runTransaction(async tx => {
      const [mine, live] = [(await tx.get(ref)).data(), (await tx.get(board.ref)).data()];
      const view = core.guestView(mine, live, Date.now());
      if (view.state !== "offered") return view;
      tx.update(board.ref, {offer: {...live.offer, takenBy: id}});
      tx.update(ref, {state: "accepted"});
      return {...view, state: "accepted"};
    });
  }
};

async function guestHandler(request) {
  assertTest();
  const data = request.data || {};
  const act = Object.hasOwn(GUEST, String(data.action)) ? GUEST[data.action] : refuse("invalid-argument", "Unknown action.");
  return act(data);
}

exports.guestAlertsStaff = onCall(OPTS, staffHandler);
exports.guestAlertsGuest = onCall(OPTS, guestHandler);
// Added only in the test project, so the live project is never asked for this key.
if (core.isTestProject(process.env)) {
  const login = defineSecret("CLOVER_TEST_LOGIN");
  exports.guestAlertsClover = onCall({...OPTS, secrets: [login]}, request => cloverHandler(request, {login: login.value()}));
}
exports.__test = {cloverHandler, staffHandler, guestHandler, takeCloverMessage, boardAt};
